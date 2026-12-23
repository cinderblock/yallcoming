import { env } from 'cloudflare:workers';
import { applyD1Migrations, reset } from 'cloudflare:test';
import { beforeEach, expect, test } from 'vitest';
import { db } from '~/db.server';
import { answerInvite, otherGuests, requireInvite } from '~/invites.server';
import { invite, party, person } from '~/schema';

beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  const people = ['Robin Vale', 'Sasha Birch', 'Ada Marsh', 'Bruno Pine', 'Chidi Okafor'];
  await db.insert(person).values(people.map((name, i) => ({ id: `p${i}`, name })));
  await db.insert(party).values({ id: 'party', title: 'T', startsAt: '2027-01-01T03:00:00Z', timeZone: 'UTC' });
  await db.insert(invite).values([
    { id: 'i2', partyId: 'party', personId: 'p2', invitedBy: 'p1', token: 'ada' },
    { id: 'i3', partyId: 'party', personId: 'p3', invitedBy: 'p0', token: 'bruno' },
    { id: 'i4', partyId: 'party', personId: 'p4', invitedBy: 'p0', token: 'chidi' },
  ]);
});

test('a guest sees the co-host who invited them', async () => {
  expect((await requireInvite('ada')).inviterName).toBe('Sasha Birch');
  expect((await requireInvite('bruno')).inviterName).toBe('Robin Vale');
});

test('an unknown link is a 404', async () => {
  await expect(requireInvite('nope')).rejects.toMatchObject({ status: 404 });
  await expect(answerInvite('nope', { status: 'going', nameDisplay: 'full' })).rejects.toMatchObject({ status: 404 });
});

test('other guests see only the name each guest chose', async () => {
  await answerInvite('ada', { status: 'going', nameDisplay: 'first' });
  await answerInvite('bruno', { status: 'maybe', nameDisplay: 'hidden' });
  expect(await otherGuests('party', 'i4')).toEqual({ going: ['Ada'], maybe: ['A guest'] });
});

test('guests who said no, or have not answered, are not listed', async () => {
  await answerInvite('ada', { status: 'no', nameDisplay: 'full' });
  expect(await otherGuests('party', 'i4')).toEqual({ going: [], maybe: [] });
});
