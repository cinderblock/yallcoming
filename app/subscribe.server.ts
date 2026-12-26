import { eq, sql } from 'drizzle-orm';
import { inList } from './browser-invites.server';
import { db } from './db.server';
import { isPushEndpoint, type Notification, sendPush } from './push.server';
import { deviceInvite, guestDevice, invite, pushSubscription } from './schema';

const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

interface Subscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface Body {
  subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  known?: unknown;
}

/**
 * Saves the subscription a page sent. A new one gets a first notification,
 * which proves it works. A page that finds notifications already on sends it
 * again with `known`, so that what is saved about it stays right.
 */
async function subscribe(
  request: Request,
  save: (subscription: Subscription) => Promise<unknown>,
  welcome: Notification,
): Promise<Response> {
  const body = (await request.json()) as Body | null;
  const endpoint = text(body?.subscription?.endpoint);
  const p256dh = text(body?.subscription?.keys?.p256dh);
  const auth = text(body?.subscription?.keys?.auth);
  if (!endpoint || !isPushEndpoint(endpoint) || !p256dh || !auth) {
    throw new Response('Not a push subscription', { status: 400 });
  }
  const subscription = { endpoint, p256dh, auth };
  await save(subscription);
  if (body?.known === true) return Response.json({ result: 'saved' });
  return Response.json({ result: await sendPush(subscription, welcome, new URL(request.url).origin) });
}

export const saveHostDevice = (request: Request, personId: string, welcome: Notification) =>
  subscribe(
    request,
    async ({ endpoint, ...keys }) =>
      db
        .insert(pushSubscription)
        .values({ endpoint, personId, ...keys })
        .onConflictDoUpdate({ target: pushSubscription.endpoint, set: { personId, ...keys } }),
    welcome,
  );

/** Links a guest's browser to the invites it holds now, and to the account it's signed in to. */
export const saveGuestDevice = (
  request: Request,
  { sessionId, inviteIds }: { sessionId: string | null; inviteIds: string[] },
  welcome: Notification,
) =>
  subscribe(
    request,
    ({ endpoint, ...keys }) =>
      db.batch([
        db
          .insert(guestDevice)
          .values({ endpoint, sessionId, ...keys })
          .onConflictDoUpdate({ target: guestDevice.endpoint, set: { sessionId, ...keys } }),
        db.delete(deviceInvite).where(eq(deviceInvite.endpoint, endpoint)),
        db.insert(deviceInvite).select(
          db
            .select({ endpoint: sql<string>`${endpoint}`.as('endpoint'), inviteId: invite.id })
            .from(invite)
            .where(sql`${invite.id} in ${inList(inviteIds)}`),
        ),
      ]),
    welcome,
  );
