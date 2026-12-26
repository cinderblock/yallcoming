import { createECDH, createHmac, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { sessionSecret } from '~/auth-options.server';
import { currentHost } from '~/auth.server';
import { invitesCookie } from '~/browser-invites.server';
import { db } from '~/db.server';
import { deleteAccount, heldInvite, heldInvites, openInvites } from '~/guests.server';
import { partiesOf } from '~/invites.server';
import { accountInvite, deviceInvite, guestDevice, guestSession, guestUser, invite, party } from '~/schema';
import { queueMessage, sendQueued } from '~/send.server';
import { saveGuestDevice } from '~/subscribe.server';
import { freshDatabase, PARTY } from './fixtures';

/** Ada is also invited to a second, later party. */
beforeEach(async () => {
  await freshDatabase();
  await db.insert(party).values({ id: 'later', ...PARTY, startsAt: '2027-02-01T03:00:00.000Z' });
  await db
    .insert(invite)
    .values({ id: 'i-ada-later', partyId: 'later', personId: 'ada', invitedBy: 'robin', token: 'ada-later' });
});
afterEach(() => vi.restoreAllMocks());

const browser = (...cookies: string[]) =>
  new Request('https://party.example/key', { headers: { Cookie: cookies.join('; ') } });
const holding = (...keys: string[]) => `invites=${keys.join('.')}`;

/** Opens a link in a browser, and returns the browser as it is after. */
async function open(key: string, ...cookies: string[]) {
  const response = await openInvites(browser(...cookies), key);
  const cookie = response.headers.get('Set-Cookie')?.split(';')[0];
  return { response, cookie, browser: browser(...cookies.filter(one => !one.startsWith('invites=')), cookie ?? '') };
}

/** An account, and the cookie of a browser signed in to it. */
async function signedIn(id: string, inviteIds: string[] = []) {
  const now = new Date();
  const times = { createdAt: now, updatedAt: now };
  await db
    .insert(guestUser)
    .values({ id, name: id, email: `${id}@guest.invalid`, ...times })
    .onConflictDoNothing();
  const token = randomBytes(16).toString('hex');
  await db.insert(guestSession).values({
    id: `s-${token}`,
    userId: id,
    token,
    expiresAt: new Date(now.getTime() + 60_000_000),
    ...times,
  });
  for (const inviteId of inviteIds) await db.insert(accountInvite).values({ userId: id, inviteId });
  const signature = createHmac('sha256', sessionSecret('guest')).update(token).digest('base64');
  return `__Secure-guest.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}

const idsIn = async (request: Request) => (await heldInvites(request)).invites.map(one => one.id);
const savedTo = async (userId: string) =>
  (await db.select().from(accountInvite).where(eq(accountInvite.userId, userId))).map(row => row.inviteId).sort();

test('a link opens its own party, and none of the guest’s others', async () => {
  const { response, browser: after } = await open('ada');
  expect(response.headers.get('Set-Cookie')).toMatch(/^invites=ada; .*HttpOnly.*Secure/);
  expect(await response.json()).toEqual({ same: false });
  expect(await heldInvite(after, 'party')).toBe('i-ada');
  expect(await heldInvite(after, 'later')).toBeNull();
  expect(await idsIn(after)).toEqual(['i-ada']);
});

test('a made-up key opens nothing', async () => {
  for (const key of ['nope', '', '.', 'i-ada']) {
    const { response } = await open(key);
    expect(response.status).toBe(404);
    expect(response.headers.has('Set-Cookie')).toBe(false);
  }
  expect(await idsIn(browser(holding('nope')))).toEqual([]);
  expect(await idsIn(browser())).toEqual([]);
});

test('a browser remembers every party it opened, latest first', async () => {
  const { browser: after } = await open('ada-later', holding('ada'));
  expect(await idsIn(after)).toEqual(['i-ada-later', 'i-ada']);
  const { upcoming } = await partiesOf(await idsIn(after));
  expect(upcoming.map(row => row.party.id)).toEqual(['party', 'later']);
});

test('opening another guest’s link to the same party takes over in this browser', async () => {
  const { cookie, browser: after } = await open('bruno', holding('ada', 'ada-later'));
  expect(cookie).toBe(holding('bruno', 'ada-later'));
  expect(await heldInvite(after, 'party')).toBe('i-bruno');
});

test('an icon only adds what the browser doesn’t have', async () => {
  const { cookie } = await open('ada.ada-later', holding('bruno'));
  expect(cookie).toBe(holding('bruno', 'ada-later'));
  const { response } = await open('ada.ada-later', holding('ada', 'ada-later'));
  expect(await response.json()).toEqual({ same: true });
});

test('the cookie holds the newest 40, and is cleared when there are none', () => {
  const keys = Array.from({ length: 50 }, (_, i) => `k${i}`);
  expect(invitesCookie(keys, browser()).split(';')[0]).toBe(holding(...keys.slice(0, 40)));
  expect(invitesCookie([], browser())).toMatch(/^invites=; .*Max-Age=0/);
});

test('an account brings its parties to a browser that never opened them', async () => {
  const session = await signedIn('account', ['i-ada-later']);
  expect(await idsIn(browser(session))).toEqual(['i-ada-later']);
  expect(await heldInvite(browser(session), 'later')).toBe('i-ada-later');
  expect(await heldInvite(browser(session), 'party')).toBeNull();
  expect(await idsIn(browser(session.replace(/=.{5}/, '=xxxxx')))).toEqual([]);
});

test('links opened while signed in are saved, but never replace what the account has', async () => {
  const session = await signedIn('account', ['i-ada']);
  await open('ada-later', session);
  expect(await savedTo('account')).toEqual(['i-ada', 'i-ada-later']);
  const { browser: after } = await open('bruno', session);
  expect(await savedTo('account')).toEqual(['i-ada', 'i-ada-later']);
  // The link they just opened still counts here.
  expect(await heldInvite(after, 'party')).toBe('i-bruno');
  expect(await idsIn(after)).toEqual(['i-ada-later', 'i-bruno']);
});

test('a guest account is no host, whatever its cookie is called', async () => {
  // Even one with a host's ID.
  const session = await signedIn('robin');
  expect(await currentHost(browser(session))).toBeNull();
  expect(await currentHost(browser(session.replace('guest', 'better-auth')))).toBeNull();
});

test('deleting an account deletes its sessions and devices, and no invites', async () => {
  const session = await signedIn('account', ['i-ada']);
  const { account } = await heldInvites(browser(session));
  await subscribe(browser(session));
  await deleteAccount(account!);
  expect(await db.select().from(guestSession)).toEqual([]);
  expect(await db.select().from(guestDevice)).toEqual([]);
  expect(await db.select().from(deviceInvite)).toEqual([]);
  expect(await db.select().from(accountInvite)).toEqual([]);
  expect(await db.select().from(invite)).toHaveLength(4);
  expect(await idsIn(browser(session))).toEqual([]);
});

const keys = {
  p256dh: createECDH('prime256v1').generateKeys('base64url'),
  auth: randomBytes(16).toString('base64url'),
};

/** What a page with notifications on sends each time it opens. */
async function subscribe(from: Request, name = 'phone') {
  const { account, invites } = await heldInvites(from);
  const request = new Request('https://party.example/home/push', {
    method: 'POST',
    body: JSON.stringify({ subscription: { endpoint: `https://web.push.apple.com/${name}`, keys }, known: true }),
  });
  await saveGuestDevice(
    request,
    { sessionId: account?.sessionId ?? null, inviteIds: invites.map(one => one.id) },
    { title: '', body: '', path: '' },
  );
}

/** The devices a message to one party's guests reaches. */
async function reached(partyId: string) {
  const send = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 201 }));
  await queueMessage({ partyId, sentBy: 'robin', audience: 'everyone', body: 'Bring a chair' });
  await sendQueued('https://party.example');
  const names = send.mock.calls.map(([url]) => String(url).split('/').pop()).sort();
  send.mockRestore();
  return names;
}

test('a device hears only about invites it opened, not the guest’s others', async () => {
  await subscribe(browser(holding('ada')));
  expect(await reached('party')).toEqual(['phone']);
  expect(await reached('later')).toEqual([]);
  await subscribe(browser(holding('ada', 'ada-later')));
  expect(await reached('later')).toEqual(['phone']);
  await subscribe(browser(holding('ada-later')));
  expect(await reached('party')).toEqual([]);
});

test('a signed-in device hears about invites opened on the others, until it signs out', async () => {
  const phone = await signedIn('account');
  const laptop = await signedIn('account');
  await subscribe(browser(phone));
  await subscribe(browser(laptop), 'laptop');
  await open('ada-later', phone);
  expect(await reached('later')).toEqual(['laptop', 'phone']);
  const { account } = await heldInvites(browser(laptop));
  await db.delete(guestSession).where(eq(guestSession.id, account!.sessionId));
  expect(await reached('later')).toEqual(['phone']);
});
