import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { readFile } from 'node:fs/promises';
import { handleApi } from './video.js';

import { locales } from './src/i18n/config.js';

const assets = new Map([
  ...locales.map(({ path }) => [path, [path.slice(1) + 'index.html', 'text/html']]),
  ...locales.map(({ locale }) => ['/i18n/' + locale + '.js', ['i18n/' + locale + '.js', 'text/javascript']]),
  ['/language.js', ['language.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/robots.txt', ['robots.txt', 'text/plain']],
  ['/sitemap.xml', ['sitemap.xml', 'application/xml']]
]);

const server = createServer(async (req, res) => {
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  try {
    const url = new URL(req.url, 'http://localhost');
    const asset = assets.get(url.pathname);
    let response;
    if (req.method !== 'GET') {
      response = new Response('Method not allowed', { status: 405, headers: { Allow: 'GET' } });
    } else if (locales.some(({ path }) => path === url.pathname + '/')) {
      response = new Response(null, { status: 308, headers: { Location: url.pathname + '/' + url.search } });
    } else if (asset) {
      const [file, type] = asset;
      const body = await readFile(new URL('./public/' + file, import.meta.url));
      response = new Response(body, { headers: { 'Content-Type': type + '; charset=utf-8' } });
    } else {
      response = await handleApi(url, controller.signal);
    }
    if (res.destroyed) {
      await response.body?.cancel();
      return;
    }
    res.writeHead(response.status, {
      ...Object.fromEntries(response.headers),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js; connect-src 'self' https://cloudflareinsights.com/cdn-cgi/rum; img-src https://pbs.twimg.com; media-src https://video.twimg.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    });
    if (response.body) await pipeline(Readable.fromWeb(response.body), res);
    else res.end();
  } catch (error) {
    if (controller.signal.aborted || res.headersSent) {
      res.destroy();
      return;
    }
    console.error(error);
    res.writeHead(500).end('Internal server error');
  }
});

const host = process.env.HOST || '127.0.0.1';
server.listen(Number(process.env.PORT || 3000), host, () => {
  console.log('X Video Downloader http://' + host + ':' + server.address().port);
});
