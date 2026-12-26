import { MAX_INVITES } from '~/browser-invites.server';
import { heldInvites } from '~/guests.server';
import { homeLink } from '~/links';
import { saveGuestDevice } from '~/subscribe.server';
import type { Route } from './+types/guest-push';

export async function action({ request }: Route.ActionArgs) {
  const { account, invites } = await heldInvites(request);
  if (!account && invites.length === 0) throw new Response('Open your invite first', { status: 401 });
  return saveGuestDevice(
    request,
    { sessionId: account?.sessionId ?? null, inviteIds: invites.map(invite => invite.id) },
    {
      title: 'Y’all Coming',
      body: 'Notifications are on. You’ll see updates for your parties here.',
      path: homeLink(invites.slice(0, MAX_INVITES).map(invite => invite.token)),
    },
  );
}
