import { handleApi } from './video.js';

export default {
  async fetch(request) {
    if (request.method !== 'GET') {
      return new Response('Method not allowed', {
        status: 405,
        headers: { Allow: 'GET' }
      });
    }

    const response = await handleApi(new URL(request.url), request.signal);
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  }
};
