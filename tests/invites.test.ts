import { beforeEach, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '~/db.server';
import { currentGuest, signInGuest } from '~/guests.server';
import { findInvite, outsideOf, partyPage, saveAnswer, saveContribution } from '~/invites.server';
import { invite, party, person } from '~/schema';
import { form, freshDatabase, PARTY } from './fixtures';

beforeEach(freshDatabase);

const inviteOf = async (who: string) => (await findInvite('party', who))!;

const answer = async (token: string, fields: Record<string, string | string[]>, answeredBy: string | null = null) =>
  saveAnswer(await inviteOf(token), form(fields), answeredBy);

const pageFor = async (token: string) => {
  const row = await inviteOf(token);
  return partyPage(row.party, { personId: row.guest.id, inviteId: row.invite.id });
};

test('a guest sees the co-host who invited them', async () => {
  expect((await inviteOf('ada')).inviterName).toBe('Sasha Birch');
  expect((await inviteOf('bruno')).inviterName).toBe('Robin Vale');
});

const browser = (cookie = '') => new Request('https://party.example/key', { headers: { Cookie: cookie } });

test('a key from an invite or an icon signs a browser in as that guest, and nothing else does', async () => {
  const signedIn = await signInGuest(browser(), 'ada');
  const cookie = signedIn.headers.get('Set-Cookie')!;
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/Secure/);
  expect(await signedIn.json()).toEqual({ same: false });
  const mine = browser(cookie.split(';')[0]);
  const guest = await currentGuest(mine);
  expect(guest).toMatchObject({ id: 'ada', name: 'Ada Marsh' });

  const icon = await signInGuest(mine, guest!.homeToken);
  expect(await icon.json()).toEqual({ same: true });

  const refused = await signInGuest(browser(), 'nope');
  expect(refused.status).toBe(404);
  expect(refused.headers.has('Set-Cookie')).toBe(false);
  expect((await signInGuest(browser(), '')).status).toBe(404);
  expect(await currentGuest(browser())).toBeNull();
  expect(await currentGuest(browser('guest=nope'))).toBeNull();
});

test('someone who isn’t invited has no invite, and the outside of a party gives nothing away', async () => {
  expect(await findInvite('party', 'robin')).toBeUndefined();
  await db.update(party).set({ location: '12 Example Lane', description: 'The gate code is 1234' });
  const { party: row } = await inviteOf('ada');
  expect(Object.keys(outsideOf(row)).sort()).toEqual(['day', 'hours', 'theme', 'title']);
});

test('other guests see only the name each guest chose, and never contact details', async () => {
  await db.update(person).set({ phone: '+14155550123', email: 'ada@mail.example' }).where(eq(person.id, 'ada'));
  await answer('ada', { status: 'going', nameDisplay: 'first', details: 'yes', note: 'No nuts please' });
  await answer('bruno', { status: 'maybe', nameDisplay: 'hidden' });
  const page = await pageFor('chidi');
  expect(page.going.guests.map(guest => guest.name)).toEqual(['Ada']);
  expect(page.maybe.guests.map(guest => guest.name)).toEqual(['A guest']);
  const everything = JSON.stringify(page);
  for (const secret of ['Marsh', 'Bruno', '5550123', 'mail.example', 'nuts']) expect(everything).not.toContain(secret);
});

test('comments and claims keep a hidden guest hidden', async () => {
  await db.update(party).set({ bringing: true });
  await answer('bruno', { status: 'going', nameDisplay: 'hidden' });
  const { party: row } = await inviteOf('bruno');
  await saveContribution(row, 'bruno', form({ intent: 'comment', body: 'Hello' }));
  await saveContribution(row, 'bruno', form({ intent: 'bring', label: 'Ice' }));
  const page = await pageFor('chidi');
  expect(page.comments).toMatchObject([{ name: 'A guest', body: 'Hello', mine: false }]);
  expect(page.items).toMatchObject([{ label: 'Ice', by: ['A guest'], mine: false }]);
});

test('guests who said no, or have not answered, are not listed', async () => {
  await answer('ada', { status: 'no' });
  const page = await pageFor('chidi');
  expect(page.going.count + page.maybe.count).toBe(0);
});

test('details: people they bring, and when they come and go', async () => {
  await db.update(party).set({ maxPlusOnes: 2 });
  const problem = await answer('ada', {
    status: 'going',
    details: 'yes',
    plusOne: [' Pat ', '', 'Kim', 'One too many'],
    arrivesAt: '2027-01-01T04:00:00.000Z',
    leavesAt: '2027-01-01T05:00:00.000Z',
  });
  expect(problem).toBeNull();
  expect((await inviteOf('ada')).invite).toMatchObject({
    plusOnes: ['Pat', 'Kim'],
    arrivesAt: '2027-01-01T04:00:00.000Z',
    leavesAt: '2027-01-01T05:00:00.000Z',
  });
  expect((await pageFor('chidi')).going.count).toBe(3);

  // Changing only the answer keeps them, and saying no drops them.
  await answer('ada', { status: 'maybe' });
  expect((await inviteOf('ada')).invite.plusOnes).toEqual(['Pat', 'Kim']);
  await answer('ada', { status: 'no' });
  expect((await inviteOf('ada')).invite).toMatchObject({ plusOnes: [], arrivesAt: null, leavesAt: null });
});

test('leaving before arriving is refused, and so is a time that is not offered', async () => {
  const times = { arrivesAt: '2027-01-01T05:00:00.000Z', leavesAt: '2027-01-01T04:00:00.000Z' };
  expect(await answer('ada', { status: 'going', details: 'yes', ...times })).toMatch(/before you arrive/);
  expect((await inviteOf('ada')).invite.status).toBeNull();
  await answer('ada', { status: 'going', details: 'yes', arrivesAt: '1999-01-01T00:00:00.000Z' });
  expect((await inviteOf('ada')).invite.arrivesAt).toBeNull();
});

test('a host’s answer is marked until the guest changes it', async () => {
  await answer('ada', { status: 'going' }, 'robin');
  expect((await inviteOf('ada')).answererName).toBe('Robin Vale');
  await answer('ada', { status: 'maybe' });
  expect((await inviteOf('ada')).answererName).toBeNull();
});

test('a guest can only touch what is theirs', async () => {
  await db.update(party).set({ bringing: true });
  const { party: row } = await inviteOf('ada');
  await saveContribution(row, 'ada', form({ intent: 'comment', body: 'Mine' }));
  const comment = (await pageFor('ada')).comments![0]!;
  await saveContribution(row, 'bruno', form({ intent: 'delete-comment', comment: comment.id }));
  expect((await pageFor('ada')).comments).toHaveLength(1);

  await saveContribution(row, 'ada', form({ intent: 'bring', label: 'Ice' }));
  const item = (await pageFor('ada')).items![0]!;
  await saveContribution(row, 'bruno', form({ intent: 'claim', item: item.id }));
  await saveContribution(row, 'ada', form({ intent: 'unclaim', item: item.id }));
  expect((await pageFor('ada')).items).toMatchObject([{ by: ['Bruno Pine'] }]);
  await saveContribution(row, 'bruno', form({ intent: 'unclaim', item: item.id }));
  expect((await pageFor('ada')).items).toMatchObject([{ by: [] }]);
});

test('an item on another party’s list can’t be claimed from here', async () => {
  await db.update(party).set({ bringing: true });
  await db.insert(party).values({ ...PARTY, id: 'other', bringing: true });
  const { party: row } = await inviteOf('ada');
  await saveContribution({ ...row, id: 'other' }, 'ada', form({ intent: 'bring', label: 'Ice' }));
  const other = await partyPage({ ...row, id: 'other' }, { personId: 'ada', inviteId: null });
  const claim = form({ intent: 'claim', item: other.items![0]!.id });
  expect(await saveContribution(row, 'bruno', claim)).toMatch(/no longer/);
});

test('a second tap on a reaction takes it back', async () => {
  const { party: row } = await inviteOf('ada');
  const heart = async () => (await pageFor('ada')).reactions!.find(one => one.emoji === '❤️');
  await saveContribution(row, 'ada', form({ intent: 'react', emoji: '❤️' }));
  expect(await heart()).toMatchObject({ count: 1, mine: true });
  await saveContribution(row, 'ada', form({ intent: 'react', emoji: '❤️' }));
  expect(await heart()).toMatchObject({ count: 0, mine: false });
});

test('parts a host turned off take nothing', async () => {
  await db.update(party).set({ comments: false });
  const { party: row } = await inviteOf('ada');
  await expect(saveContribution(row, 'ada', form({ intent: 'comment', body: 'Hi' }))).rejects.toMatchObject({
    status: 400,
  });
  expect(await db.select().from(invite)).toHaveLength(3);
});
