# X Video Downloader

[Open X Video Downloader](https://x-video-downloader.clipdock.workers.dev/)

Preview and download MP4 videos from public X or Twitter posts. Paste a post link and choose from the available resolutions.

## Run locally

X Video Downloader requires Node.js 22 or later and has no runtime npm dependencies.

```sh
npm start
```

Open http://127.0.0.1:3000. To deploy on a Node.js host, set `HOST=0.0.0.0` and the platform's `PORT`, and serve the site over HTTPS. The host needs outbound access to `api.fxtwitter.com`, `api.vxtwitter.com`, and `video.twimg.com`.

## Deploy to Cloudflare Workers

The Worker shares the Node.js video API and streams MP4 downloads. Cloudflare
serves the files in `public/` as static assets. Only `/api/*` goes directly
to the Worker.

```sh
npm ci
npm run dev:worker
```

For a public deployment, sign in with Wrangler using a Cloudflare account
on Workers Free, then deploy:

```sh
npx wrangler login
npm run deploy
```

Wrangler prints the public `workers.dev` URL after deployment.

## Video source

X Video Downloader looks up the post ID with FxTwitter. The service tries VXTwitter when FxTwitter cannot find the post, times out, or encounters a temporary service or connection error. Downloadable MP4s are streamed from the X media CDN. Available resolutions depend on the source. Animated clips are supported when X provides them as MP4s. The site shows an error if the post is unavailable, has no downloadable MP4, or the video source cannot be reached.

The previous `clipdock.clipdock.workers.dev` address is served by a separate
redirect Worker. Its deployment command is
`npm run deploy -- --config wrangler.redirect.jsonc`.

## Languages and search

Edit `src/index.template.html` and `src/i18n/<locale>.json`. Register a new
locale in `src/i18n/config.js` with its native name and Open Graph locale.
Regional fallback matches both language and script, so zh-Hant and zh-HK use zh-TW while zh-Hans skips it.
Keep the English key set and preserve the `{n}` placeholder for video counts.
Run `npm test` and commit the generated HTML, `public/i18n`, sitemap and
`src/errors.js` with the source changes. Build also runs before start,
dev:worker and deploy. Rebuild after editing translations during development.

Only the English root detects preferences. Explicit locale paths always win.
The selector stores the locale locally and transfers form data, completed
results and open FAQ items through session storage for one navigation
(30-second validity). The English link uses a transient lang=en parameter.
With scripts disabled, all six pages and language links remain available.

Before release, run `npm run deploy -- --dry-run`. Check header, menu,
buttons and video results at 320, 375, 430, 768 and 1440 CSS pixels.
Verify a permitted public post and MP4 download against live sources.
After deployment, check /sitemap.xml in Search Console and compare clicks,
impressions and queries by page and country. Use Cloudflare Web Analytics
paths for page views. Locale paths represent displayed language, not browser
preferences. No download events or browser language tracking are added.
