import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import { createApiKey, requireApiKey } from '~/api.server';
import { createHostLink, hostForLink } from '~/auth.server';
import { db } from '~/db.server';
import { readParty } from '~/host/party-form.server';
import {
  addCoHost,
  createParty,
  guestList,
  invitePeople,
  listParties,
  moderate,
  recordContact,
  removeCoHost,
  removeGuest,
  requireParty,
  tagGoing,
} from '~/hosting.server';
import { partyPage } from '~/invites.server';
import { parsePeople } from '~/people';
import { addPeople, deletePerson, listPeople, requirePerson, revokeHost, updatePerson } from '~/people.server';
import { apiKey, hostLink, invite, party, partyHost, person } from '~/schema';
import { NEXT_PARTY } from '~/vocabulary';
import { form, freshDatabase, PARTY } from './fixtures';

beforeEach(freshDatabase);

test('a host sees only parties they host', async () => {
  const mine = await createParty(PARTY, 'robin');
  await expect(requireParty(mine, 'sasha')).rejects.toMatchObject({ status: 404 });
  await addCoHost(mine, 'sasha');
  expect((await requireParty(mine, 'sasha')).title).toBe('Movie Night');
  await expect(addCoHost(mine, 'ada')).rejects.toMatchObject({ status: 400 });
});

test('a party never loses its last host', async () => {
  await removeCoHost('party', 'robin');
  await removeCoHost('party', 'sasha');
  expect(await db.select().from(partyHost).where(eq(partyHost.partyId, 'party'))).toHaveLength(1);
});

test('inviting someone twice keeps their link, and a long list goes through', async () => {
  const people = await addPeople(Array.from({ length: 130 }, (_, i) => ({ name: `Guest ${i}`, phone: '', email: '' })));
  await invitePeople('party', ['ada', ...people], 'robin');
  const guests = await guestList('party');
  expect(guests).toHaveLength(133);
  expect(guests.find(guest => guest.personId === 'ada')).toMatchObject({ token: 'ada', inviterName: 'Sasha Birch' });
  expect(new Set(guests.map(guest => guest.token)).size).toBe(133);
});

test('contacting a guest is noted, but not through another party', async () => {
  await recordContact('party', 'i-ada', 'phone', 'robin');
  expect((await guestList('party')).find(guest => guest.id === 'i-ada')!.lastContact).not.toBeNull();
  const other = await createParty(PARTY, 'robin');
  await expect(recordContact(other, 'i-ada', 'phone', 'robin')).rejects.toMatchObject({ status: 404 });
  await expect(removeGuest(other, 'i-ada')).rejects.toMatchObject({ status: 404 });
});

test('hosts list what is needed, with a count', async () => {
  await db.update(party).set({ bringing: true });
  await moderate('party', form({ intent: 'need', label: 'Bag of ice x2' }));
  await moderate('party', form({ intent: 'need', label: 'Xylophone' }));
  const row = await requireParty('party', 'robin');
  const page = await partyPage(row, { personId: 'robin', inviteId: null });
  expect(page.items).toMatchObject([
    { label: 'Bag of ice', needed: 2 },
    { label: 'Xylophone', needed: 1 },
  ]);
});

test('the parties list counts answers', async () => {
  await db.update(party).set({ startsAt: '2999-01-01T03:00:00.000Z' });
  await db.update(invite).set({ status: 'going' }).where(eq(invite.id, 'i-ada'));
  const { upcoming, past } = await listParties('robin');
  expect(upcoming).toMatchObject([{ going: 1, maybe: 0, invited: 3, answered: 1 }]);
  expect(past).toEqual([]);
});

test('everyone who was going goes on the next list', async () => {
  await db.update(invite).set({ status: 'going' }).where(eq(invite.id, 'i-ada'));
  await tagGoing('party', NEXT_PARTY);
  await tagGoing('party', NEXT_PARTY);
  const tagged = (await listPeople()).filter(one => one.tags.includes(NEXT_PARTY));
  expect(tagged.map(one => one.name)).toEqual(['Ada Marsh']);
});

test('the party form', () => {
  const fields = { title: 'T', timeZone: 'America/Los_Angeles', date: '2027-01-09', start: '20:00', end: '01:00' };
  expect(readParty(form(fields))).toMatchObject({
    values: { startsAt: '2027-01-10T04:00:00.000Z', endsAt: '2027-01-10T09:00:00.000Z', comments: false },
  });
  expect(readParty(form({ ...fields, end: '' }))).toMatchObject({ values: { endsAt: null } });
  expect(readParty(form({ ...fields, title: ' ' }))).toHaveProperty('error');
  expect(readParty(form({ ...fields, date: '' }))).toHaveProperty('error');
  expect(readParty(form({ ...fields, timeZone: 'Mars/Base' }))).toHaveProperty('error');
  expect(readParty(form({ ...fields, albumUrl: 'javascript:alert(1)' }))).toHaveProperty('error');
});

test('a pasted list of people', () => {
  const { people, problems } = parsePeople(
    'Fern Rossi, (415) 555-0123\nHiro Pine\tHiro@Mail.example\n\nJosé, +44 20 7946 0958, jose@mail.example\nGoldie\n415-555-0199',
  );
  expect(people).toEqual([
    { name: 'Fern Rossi', phone: '+14155550123', email: '' },
    { name: 'Hiro Pine', phone: '', email: 'hiro@mail.example' },
    { name: 'José', phone: '+442079460958', email: 'jose@mail.example' },
    { name: 'Goldie', phone: '', email: '' },
  ]);
  expect(problems).toEqual(['415-555-0199']);
});

test('someone already on the list isn’t added twice', async () => {
  const fern = { name: 'Fern', phone: '+14155550123', email: '' };
  const [first] = await addPeople([fern]);
  expect(await addPeople([{ ...fern, name: 'Fern Rossi' }], ['next party'])).toEqual([first]);
  expect((await requirePerson(first!)).tags).toEqual(['next party']);
});

test('editing a person replaces their tags', async () => {
  const values = { name: 'Ada M', phone: '', email: '', notes: 'Vegetarian' };
  await updatePerson('ada', values, ['Neighbors', ' neighbors ', '']);
  expect(await requirePerson('ada')).toMatchObject({ name: 'Ada M', notes: 'Vegetarian', tags: ['neighbors'] });
});

test('hosts and inviters can’t be deleted, and guests can', async () => {
  expect(await deletePerson('robin')).toMatch(/host/);
  expect(await deletePerson('ada')).toBeNull();
  expect(await db.select().from(person).where(eq(person.id, 'ada'))).toEqual([]);
  expect(await guestList('party')).toHaveLength(2);
});

test('host links expire, and only their hash is stored', async () => {
  const token = (await createHostLink({ id: 'ada', name: 'Ada Marsh' })).replace('/welcome#', '');
  expect(await hostForLink(token)).toEqual({ id: 'ada', name: 'Ada Marsh' });
  expect(await hostForLink('nope')).toBeUndefined();
  expect(JSON.stringify(await db.select().from(hostLink))).not.toContain(token);
  await db.update(hostLink).set({ expiresAt: '2020-01-01T00:00:00.000Z' });
  expect(await hostForLink(token)).toBeUndefined();
});

test('an API key works until it is deleted, or its host loses access', async () => {
  const request = (key: string) =>
    new Request('https://party.example/api/people', { headers: { Authorization: `Bearer ${key}` } });
  const key = await createApiKey('robin', 'Shortcut');
  await requireApiKey(request(key));
  await expect(requireApiKey(request('yc_nope'))).rejects.toMatchObject({ status: 401 });
  await expect(requireApiKey(new Request('https://party.example/'))).rejects.toMatchObject({ status: 401 });
  await revokeHost('robin');
  expect(await db.select().from(apiKey)).toEqual([]);
  await expect(requireApiKey(request(key))).rejects.toMatchObject({ status: 401 });
});
