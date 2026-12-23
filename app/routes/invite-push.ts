import { db } from '~/db.server';
import { requireInvite } from '~/invites.server';
import { isPushEndpoint, sendPush } from '~/push.server';
import { pushSubscription } from '~/schema';
import type { Route } from './+types/invite-push';

const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

/** Saves this device's subscription and sends the first notification, which proves it works. */
export async function action({ request, params }: Route.ActionArgs) {
  const { guest, party } = await requireInvite(params.token);
  const body = (await request.json()) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = text(body?.endpoint);
  const p256dh = text(body?.keys?.p256dh);
  const auth = text(body?.keys?.auth);
  if (!endpoint || !isPushEndpoint(endpoint) || !p256dh || !auth) {
    throw new Response('Not a push subscription', { status: 400 });
  }

  const keys = { personId: guest.id, p256dh, auth };
  await db
    .insert(pushSubscription)
    .values({ endpoint, ...keys })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: keys });

  const result = await sendPush(
    { endpoint, p256dh, auth },
    {
      title: party.title,
      body: 'Notifications are on. You’ll see updates for this party here.',
      path: `/i/${params.token}`,
    },
    new URL(request.url).origin,
  );
  return Response.json({ result });
}
