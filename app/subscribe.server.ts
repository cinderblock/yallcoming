import { db } from './db.server';
import { isPushEndpoint, type Notification, sendPush } from './push.server';
import { pushSubscription } from './schema';

const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

/** Saves this device's subscription and sends the first notification, which proves it works. */
export async function saveSubscription(request: Request, personId: string, welcome: Notification): Promise<Response> {
  const body = (await request.json()) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = text(body?.endpoint);
  const p256dh = text(body?.keys?.p256dh);
  const auth = text(body?.keys?.auth);
  if (!endpoint || !isPushEndpoint(endpoint) || !p256dh || !auth) {
    throw new Response('Not a push subscription', { status: 400 });
  }

  const keys = { personId, p256dh, auth };
  await db
    .insert(pushSubscription)
    .values({ endpoint, ...keys })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: keys });

  const result = await sendPush({ endpoint, p256dh, auth }, welcome, new URL(request.url).origin);
  return Response.json({ result });
}
