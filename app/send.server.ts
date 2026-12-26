import { and, eq, gt, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { db } from './db.server';
import { inviteLink } from './links';
import { type Notification, sendPush } from './push.server';
import {
  accountInvite,
  contact,
  delivery,
  deviceInvite,
  guestDevice,
  guestSession,
  invite,
  message,
  party,
  type Party,
  person,
  type Person,
  pushSubscription,
  setting,
} from './schema';
import { type Audience } from './vocabulary';
import { hoursLabel } from './when';

/** A host, or a guest about one of their invites. */
interface Recipient {
  person: Person;
  inviteId: string | null;
}

/** One way to reach people. `send` says whether it reached them; false means it has no way to. */
interface Channel {
  via: 'push' | 'email';
  send(to: Recipient, notification: Notification, origin: string): Promise<boolean>;
}

/** The browsers that opened an invite, and those signed in to an account that has it. No others may see its link. */
const devicesWith = (inviteId: string) =>
  db
    .select()
    .from(guestDevice)
    .where(
      or(
        inArray(
          guestDevice.endpoint,
          db.select({ endpoint: deviceInvite.endpoint }).from(deviceInvite).where(eq(deviceInvite.inviteId, inviteId)),
        ),
        inArray(
          guestDevice.sessionId,
          db
            .select({ id: guestSession.id })
            .from(guestSession)
            .innerJoin(accountInvite, eq(accountInvite.userId, guestSession.userId))
            .where(eq(accountInvite.inviteId, inviteId)),
        ),
      ),
    );

const push: Channel = {
  via: 'push',
  async send(to, notification, origin) {
    const devices = to.inviteId
      ? await devicesWith(to.inviteId)
      : await db.select().from(pushSubscription).where(eq(pushSubscription.personId, to.person.id));
    const results = await Promise.allSettled(devices.map(device => sendPush(device, notification, origin)));
    if (results.some(result => result.status === 'fulfilled' && result.value === 'sent')) return true;
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
    return false;
  },
};

/** Tried in order until one works. */
const channels: Channel[] = [push];

/** Tells one person something right away. For hosts: guests get messages, which are kept and retried. */
export async function notify(personId: string, notification: Notification, origin: string): Promise<void> {
  const found = await db.select().from(person).where(eq(person.id, personId)).get();
  if (!found) return;
  const to = { person: found, inviteId: null };
  for (const channel of channels) if (await channel.send(to, notification, origin)) return;
}

const audienceFilter: Record<Audience, ReturnType<typeof sql>> = {
  everyone: sql`(${invite.status} is null or ${invite.status} <> 'no')`,
  coming: sql`${invite.status} in ('going', 'maybe')`,
  unanswered: sql`${invite.status} is null`,
};

/** Queues a message for a party's guests. `sendQueued` delivers it. Returns its ID. */
export async function queueMessage(
  values: Omit<typeof message.$inferInsert, 'id'>,
  { invitedBefore = '9999' }: { invitedBefore?: string } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  await db.batch([
    db.insert(message).values({ id, ...values }),
    db.insert(delivery).select(
      db
        .select({
          messageId: sql<string>`${id}`.as('message_id'),
          inviteId: invite.id,
          state: sql<'pending'>`'pending'`.as('state'),
          attempts: sql<number>`0`.as('attempts'),
          nextAttemptAt: sql<string>`${new Date().toISOString()}`.as('next_attempt_at'),
        })
        .from(invite)
        .where(
          and(eq(invite.partyId, values.partyId), lt(invite.createdAt, invitedBefore), audienceFilter[values.audience]),
        ),
    ),
  ]);
  return id;
}

const BATCH = 20;
const MAX_ATTEMPTS = 5;
const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

/** Sends everything that is due. Safe to run twice at once: each copy is taken before it is sent. */
export async function sendQueued(origin: string): Promise<void> {
  for (;;) {
    const taken = await db
      .update(delivery)
      .set({ nextAttemptAt: minutesFromNow(5), attempts: sql`${delivery.attempts} + 1` })
      .where(
        sql`rowid in (select rowid from delivery where state = 'pending'
          and next_attempt_at <= ${new Date().toISOString()} limit ${BATCH})`,
      )
      .returning();
    await Promise.all(taken.map(row => deliver(row, origin)));
    if (taken.length < BATCH) return;
  }
}

async function deliver(row: typeof delivery.$inferSelect, origin: string): Promise<void> {
  const key = and(eq(delivery.messageId, row.messageId), eq(delivery.inviteId, row.inviteId));
  const found = await db
    .select({
      person,
      token: invite.token,
      partyId: party.id,
      title: party.title,
      body: message.body,
      sentBy: message.sentBy,
    })
    .from(delivery)
    .innerJoin(message, eq(message.id, delivery.messageId))
    .innerJoin(invite, eq(invite.id, delivery.inviteId))
    .innerJoin(person, eq(person.id, invite.personId))
    .innerJoin(party, eq(party.id, invite.partyId))
    .where(key)
    .get();
  // The guest or the party was deleted in the meantime.
  if (!found) return;

  const notification = { title: found.title, body: found.body, path: inviteLink('', found.partyId, found.token) };
  const to = { person: found.person, inviteId: row.inviteId };
  try {
    for (const channel of channels) {
      if (!(await channel.send(to, notification, origin))) continue;
      await db.batch([
        db.update(delivery).set({ state: 'sent' }).where(key),
        db.insert(contact).values({ inviteId: row.inviteId, via: channel.via, sentBy: found.sentBy }),
      ]);
      return;
    }
    await db.update(delivery).set({ state: 'unreachable' }).where(key);
  } catch (error) {
    console.error(`Delivery ${row.messageId} to ${row.inviteId}, attempt ${row.attempts}:`, error);
    await db
      .update(delivery)
      .set(row.attempts >= MAX_ATTEMPTS ? { state: 'failed' } : { nextAttemptAt: minutesFromNow(5 * row.attempts) })
      .where(key);
  }
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Automatic reminders, each sent once. They go out at the time of day the party
 * starts, which is a time people are awake. A guest invited in the last two
 * days isn't nagged yet.
 */
const reminders = [
  {
    reminder: 'week',
    daysBefore: 7,
    audience: 'unanswered',
    body: () => 'Are you coming? Your hosts would love to know.',
  },
  { reminder: 'two-days', daysBefore: 2, audience: 'unanswered', body: () => 'It’s in two days. Are you coming?' },
  {
    reminder: 'day-before',
    daysBefore: 1,
    audience: 'coming',
    body: (p: Party) => `It’s tomorrow, ${hoursLabel(p)}${p.location && `, at ${p.location}`}.`,
  },
] as const;

export async function queueReminders(now = new Date()): Promise<void> {
  for (const { reminder, daysBefore, audience, body } of reminders) {
    // Due for one day only, so a party made at the last minute skips the ones it missed.
    const from = new Date(now.getTime() + (daysBefore - 1) * DAY).toISOString();
    const until = new Date(now.getTime() + daysBefore * DAY).toISOString();
    const due = await db
      .select({ party })
      .from(party)
      .leftJoin(message, and(eq(message.partyId, party.id), eq(message.reminder, reminder)))
      .where(
        and(
          eq(party.reminders, true),
          isNull(party.cancelledAt),
          isNull(message.id),
          gt(party.startsAt, from),
          lte(party.startsAt, until),
          gt(party.startsAt, now.toISOString()),
        ),
      );
    const invitedBefore = audience === 'unanswered' ? new Date(now.getTime() - 2 * DAY).toISOString() : undefined;
    for (const { party: p } of due) {
      await queueMessage({ partyId: p.id, reminder, audience, body: body(p) }, { invitedBefore });
    }
  }
}

/** The instance's own address, noted whenever a host visits. Scheduled work has no request to read it from. */
export async function rememberOrigin(origin: string): Promise<void> {
  if (origin === remembered) return;
  await db
    .insert(setting)
    .values({ key: 'origin', value: origin })
    .onConflictDoUpdate({ target: setting.key, set: { value: origin } });
  remembered = origin;
}
let remembered: string | undefined;

/** What the cron trigger runs. */
export async function runSchedule(): Promise<void> {
  const origin = await db.select().from(setting).where(eq(setting.key, 'origin')).get();
  // No host has ever signed in, so there is nothing to send.
  if (!origin) return;
  await queueReminders();
  await sendQueued(origin.value);
}
