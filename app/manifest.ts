import { themes } from './themes';

/**
 * The Home Screen icon is this instance, never one party. It opens at
 * `startUrl`, which has to bring a guest's invites along, after the `#`: on an
 * iPhone, the installed app doesn't share Safari's cookies.
 */
const manifest = (startUrl: string) => ({
  // The same whatever a guest has opened, or the browser would take it for another app.
  id: startUrl.split('#')[0],
  start_url: startUrl,
  scope: '/',
  name: 'Y’all Coming',
  short_name: 'Y’all Coming',
  display: 'standalone',
  background_color: themes.porch.paper,
  theme_color: themes.porch.paper,
  icons: [192, 512].map(size => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
});

export const manifestResponse = (startUrl: string) =>
  Response.json(manifest(startUrl), { headers: { 'Content-Type': 'application/manifest+json' } });

/** Every guest page's link to it. It's different for each guest, so the browser has to send the cookie. */
export const guestManifest = {
  tagName: 'link',
  rel: 'manifest',
  href: '/home.webmanifest',
  crossOrigin: 'use-credentials',
};
