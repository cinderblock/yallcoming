import { requireGuestHome } from '~/invites.server';
import { saveSubscription } from '~/subscribe.server';
import type { Route } from './+types/guest-push';

export async function action({ request, params }: Route.ActionArgs) {
  const guest = await requireGuestHome(params.token);
  return saveSubscription(request, guest.id, {
    title: 'Y’all Coming',
    body: 'Notifications are on. You’ll see updates for your parties here.',
    path: `/home/${params.token}`,
  });
}
