# ClipDock

Preview and download MP4 videos from public X or Twitter posts. Paste a post link and choose from the available resolutions.

## Run locally

ClipDock requires Node.js 22 or later and has no npm dependencies.

```sh
npm start
```

Open http://127.0.0.1:3000. To deploy on a Node.js host, set `HOST=0.0.0.0` and the platform's `PORT`, and serve the site over HTTPS. The host needs outbound access to `api.fxtwitter.com` and `video.twimg.com`.

## Video source

ClipDock sends the public post ID to FxTwitter and streams downloadable MP4s from the X media CDN. Available resolutions depend on the source. Animated clips are supported when X provides them as MP4s. The site shows an error if the post is unavailable, has no downloadable MP4, or the video source cannot be reached.
