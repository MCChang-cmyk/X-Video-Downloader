export default {
  fetch(request) {
    const destination = new URL(request.url);
    destination.protocol = 'https:';
    destination.host = 'x-video-downloader.clipdock.workers.dev';
    return Response.redirect(destination.href, 308);
  }
};
