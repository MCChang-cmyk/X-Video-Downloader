import errors from './src/errors.js';
const postHosts = new Set(['x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com']);
const idPattern = /^[1-9][0-9]{0,19}$/;
const sourceHeaders = { Accept: 'application/json', 'User-Agent': 'XVideoDownloader/1.0' };

class ApiError extends Error {
  constructor(status, code) {
    super(errors.en[code]);
    this.code = code;
    this.status = status;
  }
}

function postId(input) {
  let url;
  try {
    if (!input || input.length > 2048) throw new Error();
    url = new URL(input);
  } catch {
    throw new ApiError(400, 'INVALID_LINK');
  }
  const match = /^\/(?:[\w]{1,15}\/status|i\/web\/status)\/([1-9][0-9]{0,19})(?:\/(?:video|photo)\/[1-9][0-9]*)?\/?$/.exec(url.pathname);
  if (!['https:', 'http:'].includes(url.protocol) || !postHosts.has(url.hostname) ||
      url.username || url.password || url.port || !match) {
    throw new ApiError(400, 'INVALID_LINK');
  }
  return match[1];
}

function trustedMedia(input, hostname) {
  try {
    const url = new URL(input);
    if (url.origin !== 'https://' + hostname || url.username || url.password) return null;
    if (hostname === 'video.twimg.com' && !/^\/(?:ext_tw_video|amplify_video|tweet_video)\/.+\.mp4$/i.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

async function fetchPost(url, signal) {
  return fetch(url, {
    headers: sourceHeaders,
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)])
  });
}

async function lookupAlternate(id, signal) {
  const response = await fetchPost('https://api.vxtwitter.com/i/status/' + id, signal);
  if ([401, 403, 404, 410].includes(response.status)) {
    await response.body?.cancel();
    throw new ApiError(404, 'UNAVAILABLE');
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError(502, 'BUSY');
  }
  const post = await response.json();
  if (String(post?.tweetID) !== id) {
    throw new ApiError(404, 'UNAVAILABLE');
  }
  return {
    text: post.text,
    author: { screen_name: post.user_screen_name },
    media: {
      videos: (Array.isArray(post.media_extended) ? post.media_extended : [])
        .filter(media => media?.type === 'video' || media?.type === 'gif')
        .map(media => ({
          url: media.url,
          thumbnail_url: media.thumbnail_url,
          width: media.size?.width,
          height: media.size?.height
        }))
    }
  };
}

async function lookupPrimary(id, signal) {
  let response;
  try {
    response = await fetchPost('https://api.fxtwitter.com/status/' + id, signal);
  } catch {
    signal.throwIfAborted();
    return null;
  }
  if ([401, 403, 410].includes(response.status)) {
    await response.body?.cancel();
    throw new ApiError(404, 'RESTRICTED');
  }
  if ([404, 408, 429].includes(response.status) || response.status >= 500) {
    await response.body?.cancel();
    return null;
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError(502, 'BUSY');
  }
  let tweet;
  try {
    ({ tweet } = await response.json());
  } catch {
    signal.throwIfAborted();
    return null;
  }
  if (!tweet) throw new ApiError(404, 'MISSING');
  return tweet;
}

async function lookup(id, signal, expectedSource) {
  const primary = await lookupPrimary(id, signal);
  signal.throwIfAborted();
  if (!primary && expectedSource === 'fx') {
    throw new ApiError(409, 'CHANGED');
  }
  const source = primary && expectedSource !== 'vx' ? 'fx' : 'vx';
  const tweet = source === 'fx' ? primary : await lookupAlternate(id, signal);
  const sources = tweet.media?.videos?.length ? tweet.media.videos : tweet.quote?.media?.videos;
  const videos = (sources ?? []).slice(0, 4).flatMap((video, index) => {
    const formats = new Map();
    for (const format of [...(video.formats ?? []), video]) {
      const url = trustedMedia(format.url, 'video.twimg.com');
      if (!url || formats.has(url)) continue;
      const size = /\/([0-9]{2,5})x([0-9]{2,5})\//.exec(new URL(url).pathname);
      const width = Number(size?.[1] ?? format.width) || 0;
      const height = Number(size?.[2] ?? format.height) || 0;
      formats.set(url, { url, width, height });
    }
    const variants = [...formats.values()].sort((a, b) => b.width * b.height - a.width * a.height || a.url.localeCompare(b.url));
    return variants.length ? [{ index, thumbnail: trustedMedia(video.thumbnail_url, 'pbs.twimg.com'), variants }] : [];
  });
  if (!videos.length) throw new ApiError(422, 'NO_MP4');
  return { title: tweet.text || '', author: tweet.author?.screen_name || '', videos, source };
}

async function download(id, clip, variant, expectedSource, signal) {
  const { videos } = await lookup(id, signal, expectedSource);
  const selected = videos.find(video => video.index === clip)?.variants[variant];
  if (!selected) throw new ApiError(404, 'VERSION');
  const upstream = await fetch(selected.url, {
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(180000)])
  });
  if (!upstream.ok || !upstream.body || !/^(?:video\/mp4|application\/octet-stream)(?:;|$)/i.test(upstream.headers.get('content-type') || '')) {
    await upstream.body?.cancel();
    throw new ApiError(502, 'DOWNLOAD');
  }
  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Content-Disposition': 'attachment; filename="x-' + id + '-' + (clip + 1) + '.mp4"',
    'Cache-Control': 'no-store'
  });
  const length = upstream.headers.get('content-length');
  if (length && !upstream.headers.has('content-encoding')) headers.set('Content-Length', length);
  return new Response(upstream.body, { headers });
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleApi(url, signal) {
  try {
    if (url.pathname === '/api/video') {
      const id = postId(url.searchParams.get('url'));
      const { videos, source, ...post } = await lookup(id, signal);
      return json({
        ...post,
        videos: videos.map(({ index, thumbnail, variants }) => ({
          thumbnail,
          preview: variants[0].url,
          formats: variants.map(({ width, height }, variant) => ({
            width, height,
            download: '/api/download/' + id + '/' + index + '/' + variant + (source === 'vx' ? '?source=vx' : '')
          }))
        }))
      });
    }
    const match = /^\/api\/download\/([^/]+)\/([0-3])\/(0|[1-9][0-9]?)$/.exec(url.pathname);
    if (match && idPattern.test(match[1])) {
      const source = url.searchParams.get('source') === 'vx' ? 'vx' : 'fx';
      return await download(match[1], Number(match[2]), Number(match[3]), source, signal);
    }
    throw new ApiError(404, 'NOT_FOUND');
  } catch (error) {
    const code = error instanceof ApiError ? error.code :
      error.name === 'TimeoutError' ? 'TIMEOUT' : 'CONNECTION';
    const lang = url.searchParams.get('lang');
    const message = Object.hasOwn(errors, lang) ? errors[lang][code] : errors.en[code];
    return json({ error: message, code }, error instanceof ApiError ? error.status : 502);
  }
}
