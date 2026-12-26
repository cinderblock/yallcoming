import { env } from 'cloudflare:workers';
import { applyD1Migrations, reset } from 'cloudflare:test';
import { db } from '~/db.server';
import { invite, party, partyHost, person, user } from '~/schema';

export const PARTY = { title: 'Movie Night', startsAt: '2027-01-01T03:00:00.000Z', timeZone: 'UTC' };

/** Two hosts, three guests who haven't answered, and one party. */
export async function freshDatabase() {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  const people = ['Robin Vale', 'Sasha Birch', 'Ada Marsh', 'Bruno Pine', 'Chidi Okafor'];
  const idOf = (name: string) => name.split(' ')[0]!.toLowerCase();
  await db.insert(person).values(people.map(name => ({ id: idOf(name), name })));
  const now = new Date();
  await db.insert(user).values(
    people.slice(0, 2).map(name => ({
      id: idOf(name),
      name,
      email: `${idOf(name)}@host.invalid`,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(party).values({ id: 'party', ...PARTY });
  await db.insert(partyHost).values([
    { partyId: 'party', personId: 'robin' },
    { partyId: 'party', personId: 'sasha' },
  ]);
  const createdAt = '2026-12-01T00:00:00.000Z';
  await db.insert(invite).values([
    { id: 'i-ada', partyId: 'party', personId: 'ada', invitedBy: 'sasha', token: 'ada', createdAt },
    { id: 'i-bruno', partyId: 'party', personId: 'bruno', invitedBy: 'robin', token: 'bruno', createdAt },
    { id: 'i-chidi', partyId: 'party', personId: 'chidi', invitedBy: 'robin', token: 'chidi', createdAt },
  ]);
}

export function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) for (const one of [value].flat()) data.append(name, one);
  return data;
}
