import { requireInvite } from '~/invites.server';
import type { Route } from './+types/invite-manifest';

/** Each guest installs their own link, so the installed app opens as them. */
export async function loader({ params }: Route.LoaderArgs) {
  const { party } = await requireInvite(params.token);
  const path = `/i/${params.token}`;
  return Response.json(
    {
      id: path,
      start_url: path,
      scope: '/',
      name: party.title,
      short_name: party.title,
      display: 'standalone',
      background_color: '#ffffff',
      theme_color: '#be4bdb',
      icons: [192, 512].map(size => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
    },
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
}
