import { currentGuest } from '~/guests.server';
import { homeLink } from '~/links';
import { saveSubscription } from '~/subscribe.server';
import type { Route } from './+types/guest-push';

export async function action({ request }: Route.ActionArgs) {
  const guest = await currentGuest(request);
  if (!guest) throw new Response('Open your invite first', { status: 401 });
  return saveSubscription(request, guest.id, {
    title: 'Y’all Coming',
    body: 'Notifications are on. You’ll see updates for your parties here.',
    path: homeLink(guest.homeToken),
  });
}
