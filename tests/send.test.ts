import { createECDH, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from '~/db.server';
import { messagesFor } from '~/hosting.server';
import { contact, delivery, deviceInvite, guestDevice, invite, message, party } from '~/schema';
import { queueMessage, queueReminders, sendQueued } from '~/send.server';
import { freshDatabase } from './fixtures';

const ORIGIN = 'https://party.example';

beforeEach(freshDatabase);
afterEach(() => vi.restoreAllMocks());

async function turnOnPush(personId: string) {
  const endpoint = `https://web.push.apple.com/${personId}`;
  await db.insert(guestDevice).values({
    endpoint,
    p256dh: createECDH('prime256v1').generateKeys('base64url'),
    auth: randomBytes(16).toString('base64url'),
  });
  await db.insert(deviceInvite).values({ endpoint, inviteId: `i-${personId}` });
}

const pushAnswers = (status: number) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status }));

const states = async () =>
  Object.fromEntries((await db.select().from(delivery)).map(row => [row.inviteId, row.state])) as Record<
    string,
    string
  >;

const values = { partyId: 'party', sentBy: 'robin', audience: 'everyone', body: 'Bring a chair' } as const;

test('a message reaches guests with push, and hosts learn who it missed', async () => {
  await turnOnPush('ada');
  const send = pushAnswers(201);
  await queueMessage(values);
  await sendQueued(ORIGIN);
  expect(send).toHaveBeenCalledOnce();
  expect(await states()).toEqual({ 'i-ada': 'sent', 'i-bruno': 'unreachable', 'i-chidi': 'unreachable' });
  expect(await db.select().from(contact)).toMatchObject([{ inviteId: 'i-ada', via: 'push', sentBy: 'robin' }]);
  const [shown] = await messagesFor('party');
  expect(shown).toMatchObject({ sent: 1, pending: 0 });
  expect(shown!.unreached.map(guest => guest.name)).toEqual(['Bruno Pine', 'Chidi Okafor']);

  await sendQueued(ORIGIN);
  expect(send).toHaveBeenCalledOnce();
});

test('two senders at once send each copy once', async () => {
  for (const id of ['ada', 'bruno', 'chidi']) await turnOnPush(id);
  const send = pushAnswers(201);
  await queueMessage(values);
  await Promise.all([sendQueued(ORIGIN), sendQueued(ORIGIN)]);
  expect(send).toHaveBeenCalledTimes(3);
});

test('a push service that is down is tried again later, then given up on', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await turnOnPush('ada');
  const send = pushAnswers(503);
  await queueMessage(values);
  for (let i = 0; i < 7; i++) {
    await sendQueued(ORIGIN);
    await db.update(delivery).set({ nextAttemptAt: '2020-01-01T00:00:00.000Z' });
  }
  expect(send).toHaveBeenCalledTimes(5);
  expect((await states())['i-ada']).toBe('failed');
});

test.each([
  ['everyone', ['i-ada', 'i-chidi']],
  ['coming', ['i-ada']],
  ['unanswered', ['i-chidi']],
] as const)('audience: %s', async (audience, expected) => {
  await db.update(invite).set({ status: 'going' }).where(eq(invite.id, 'i-ada'));
  await db.update(invite).set({ status: 'no' }).where(eq(invite.id, 'i-bruno'));
  await queueMessage({ ...values, audience });
  expect(Object.keys(await states()).sort()).toEqual(expected);
});

/** The party starts 2027-01-01 at 03:00 UTC. */
const reminders = async () => (await db.select().from(message)).map(row => row.reminder);

test('each reminder goes out once, on time', async () => {
  await queueReminders(new Date('2026-12-25T02:59:00Z'));
  expect(await reminders()).toEqual([]);
  await queueReminders(new Date('2026-12-25T03:01:00Z'));
  await queueReminders(new Date('2026-12-25T03:06:00Z'));
  expect(await reminders()).toEqual(['week']);
  await queueReminders(new Date('2026-12-30T03:01:00Z'));
  await queueReminders(new Date('2026-12-31T03:01:00Z'));
  expect(await reminders()).toEqual(['week', 'two-days', 'day-before']);
  await queueReminders(new Date('2027-01-01T03:01:00Z'));
  expect(await reminders()).toHaveLength(3);
});

test('no reminders for a cancelled party, or one with reminders off', async () => {
  await db.update(party).set({ cancelledAt: '2026-12-20T00:00:00.000Z' });
  await queueReminders(new Date('2026-12-25T03:01:00Z'));
  await db.update(party).set({ cancelledAt: null, reminders: false });
  await queueReminders(new Date('2026-12-25T03:01:00Z'));
  expect(await reminders()).toEqual([]);
});

test('someone just invited isn’t nagged', async () => {
  await db.update(invite).set({ createdAt: '2026-12-24T00:00:00.000Z' }).where(eq(invite.id, 'i-ada'));
  await db.update(invite).set({ status: 'going' }).where(eq(invite.id, 'i-bruno'));
  await queueReminders(new Date('2026-12-25T03:01:00Z'));
  expect(Object.keys(await states())).toEqual(['i-chidi']);
});
