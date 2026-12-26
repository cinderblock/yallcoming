import { themes } from './themes';

/**
 * The Home Screen icon is this instance, never one party. It opens at
 * `startUrl`, which has to say who the person is: on an iPhone, the installed
 * app doesn't share Safari's cookies. A guest's holds their key, after the `#`.
 */
const manifest = (startUrl: string) => ({
  id: startUrl,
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
