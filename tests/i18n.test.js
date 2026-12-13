import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { locales, origin } from '../src/i18n/config.js';
import { handleApi } from '../video.js';

const read = path => readFileSync(path, 'utf8');
const sitemap = read('public/sitemap.xml');
const root = read('public/index.html');
const routes = root.match(/data-routes="([^"]+)"/)[1].replaceAll('&quot;', '"');
const signal = new AbortController().signal;
for (const { locale, path, og } of locales) {
  test(locale + ' static page, alternate URLs and localized errors', async () => {
    const html = read('public' + path + 'index.html');
    const copy = JSON.parse(read('src/i18n/' + locale + '.json'));
    assert.ok(html.includes('<html lang="' + locale + '"'));
    assert.ok(html.includes('<title>' + copy.title + '</title>'));
    assert.ok(html.includes('name="description" content="' + copy.description + '"'));
    assert.ok(html.includes('property="og:locale" content="' + og + '"'));
    assert.ok(html.includes('rel="canonical" href="' + origin + path + '"'));
    assert.equal(html.includes('/language.js'), path === '/');
    assert.ok(!html.includes('{{'));
    for (const value of Object.values(copy)) {
      if (typeof value === 'string') assert.ok(html.includes(value), value);
    }
    for (const selector of ['details class="languages"', 'nav class="footer-languages"']) {
      const menu = html.split('<' + selector)[1].split('</nav>')[0];
      assert.equal(menu.match(/aria-current="page"/g)?.length, 1);
      for (const other of locales) {
        const active = other.locale === locale ? ' aria-current="page"' : '';
        assert.ok(menu.includes(`href="${other.path}"${active}>${other.name}</a>`));
      }
    }
    const page = sitemap.split('<url>').find(entry => entry.includes('<loc>' + origin + path + '</loc>'));
    for (const other of [...locales, { locale: 'x-default', path: '/' }]) {
      const attrs = 'hreflang="' + other.locale + '" href="' + origin + other.path + '"';
      assert.ok(html.includes(attrs) && page.includes(attrs));
    }
    const messages = runInNewContext(read('public/i18n/' + locale + '.js') + '\nmessages');
    assert.equal(JSON.stringify(messages), JSON.stringify({ ...copy.ui, errors: copy.errors }));
    const response = await handleApi(new URL('/api/video?lang=' + locale, origin), signal);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { code: 'INVALID_LINK', error: copy.errors.INVALID_LINK });
    const download = await handleApi(new URL('/api/download/invalid?lang=' + locale, origin), signal);
    assert.equal((await download.json()).error, copy.errors.NOT_FOUND);
  });
}
function detect(path, languages, saved) {
  let result = path;
  const location = Object.assign(new URL(path, origin), { replace: next => { result = next; } });
  runInNewContext(read('public/language.js'), {
    URL, location, navigator: { languages }, document: { currentScript: { dataset: { routes } } },
    history: { replaceState: (_, __, url) => { result = url.pathname + url.search + url.hash; } },
    localStorage: { getItem() { if (saved === false) throw Error(); return saved; } }
  });
  return result;
}
test('regional preferences, priority, blocked storage and stable destinations', () => {
  for (const [tag, path] of Object.entries({
    'es-MX':'/es/', 'es-AR':'/es/', 'es-ES':'/es/', 'pt-BR':'/pt-br/', 'ja-JP':'/ja/', 'id-ID':'/id/', 'en-US':'/'
  })) {
    assert.equal(detect('/', ['th', tag, 'ja'], false), path);
    if (path !== '/') assert.equal(detect(path, ['en'], 'es'), path);
  }
  assert.equal(detect('/', ['ja'], 'en'), '/');
  assert.equal(detect('/', ['ja'], 'pt-BR'), '/pt-br/');
  for (const tag of ['zh-TW', 'zh-Hant', 'zh-HK', 'zh-Hant-TW', 'zh-MO']) {
    assert.equal(detect('/', [tag, 'en-US']), '/zh-tw/');
  }
  assert.equal(detect('/', ['zh-CN', 'en']), '/');
  assert.equal(detect('/', ['zh-Hans', 'ja']), '/ja/');
  assert.equal(detect('/', ['zh-TW'], 'en'), '/');
  assert.equal(detect('/zh-tw/', ['en'], 'es'), '/zh-tw/');
  assert.equal(detect('/', ['th'], 'unknown'), '/');
  assert.equal(detect('/?utm=1#faq', ['ja']), '/ja/?utm=1#faq');
  assert.equal(detect('/?lang=en&utm=1#faq', ['ja'], false), '/?utm=1#faq');
});
test('mocked source lookup, sorted formats, MP4 stream and localized download errors', async t => {
  const formats = ['320x180','1280x720'].map(size => ({ url: 'https://video.twimg.com/ext_tw_video/1/' + size + '/sample.mp4' }));
  t.mock.method(globalThis, 'fetch', async url => String(url).startsWith('https://video.twimg.com/')
    ? new Response('sample', { headers: { 'content-type': 'video/mp4' } })
    : Response.json({ tweet: { media: { videos: [{ formats }] } } }));
  const response = await handleApi(new URL('/api/video?url=https://x.com/user/status/123', origin), signal);
  const { videos } = await response.json();
  assert.deepEqual(videos[0].formats.map(item => item.width), [1280,320]);
  const file = await handleApi(new URL(videos[0].formats[0].download + '?lang=ja', origin), signal);
  assert.equal(file.headers.get('content-type'), 'video/mp4');
  assert.equal(await file.text(), 'sample');
  const invalid = await handleApi(new URL('/api/download/123/0/9?lang=ja', origin), signal);
  assert.equal((await invalid.json()).error, JSON.parse(read('src/i18n/ja.json')).errors.VERSION);
});
