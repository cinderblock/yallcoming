import { createRequestHandler } from 'react-router';
import { runSchedule } from '../app/send.server';

const handler = createRequestHandler(() => import('virtual:react-router/server-build'), import.meta.env.MODE);

export default {
  async fetch(request) {
    const response = await handler(request);
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    // Personal links are credentials: keep them out of other sites' logs, caches, and search engines.
    headers.set('Referrer-Policy', 'same-origin');
    headers.set('X-Robots-Tag', 'noindex');
    if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'private, no-store');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
  scheduled: () => runSchedule(),
} satisfies ExportedHandler<Env>;
