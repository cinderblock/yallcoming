import { MAX_INVITES } from '~/browser-invites.server';
import { heldInvites } from '~/guests.server';
import { homeLink } from '~/links';
import { manifestResponse } from '~/manifest';
import type { Route } from './+types/guest-manifest';

export async function loader({ request }: Route.LoaderArgs) {
  const { invites } = await heldInvites(request);
  return manifestResponse(homeLink(invites.slice(0, MAX_INVITES).map(invite => invite.token)));
}
