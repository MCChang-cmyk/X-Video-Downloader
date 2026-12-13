import googleVerification from './google20b2e490c9307dbd.html';
import { handleApi } from './video.js';

export default {
  async fetch(request) {
    if (request.method !== 'GET') {
      return new Response('Method not allowed', {
        status: 405,
        headers: { Allow: 'GET' }
      });
    }

    const url = new URL(request.url);
    // Serve Google's exact .html URL without static asset URL normalization.
    if (url.pathname === '/google20b2e490c9307dbd.html') {
      return new Response(googleVerification, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      });
    }

    const response = await handleApi(url, request.signal);
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  }
};
