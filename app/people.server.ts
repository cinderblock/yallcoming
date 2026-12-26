/** The instance's own list of people. All of its hosts share it. */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from './db.server';
import { chunks } from './hosting.server';
import { cleanTag, type NewPerson } from './people';
import { invite, party, partyHost, person, personTag, user } from './schema';

export async function listPeople() {
  const [people, tags, hosts] = await db.batch([
    db
      .select()
      .from(person)
      .orderBy(asc(sql`${person.name} collate nocase`)),
    db.select().from(personTag).orderBy(asc(personTag.tag)),
    db.select({ id: user.id }).from(user),
  ]);
  const tagsOf = new Map<string, string[]>();
  for (const { personId, tag } of tags) tagsOf.set(personId, [...(tagsOf.get(personId) ?? []), tag]);
  const hostIds = new Set(hosts.map(host => host.id));
  return people.map(({ id, name, phone, email }) => ({
    id,
    name,
    phone,
    email,
    tags: tagsOf.get(id) ?? [],
    host: hostIds.has(id),
  }));
}
export type ListedPerson = Awaited<ReturnType<typeof listPeople>>[number];

export async function requirePerson(id: string) {
  const [people, tags, invites, hosts] = await db.batch([
    db.select().from(person).where(eq(person.id, id)),
    db.select({ tag: personTag.tag }).from(personTag).where(eq(personTag.personId, id)).orderBy(asc(personTag.tag)),
    db
      .select({
        partyId: party.id,
        title: party.title,
        startsAt: party.startsAt,
        timeZone: party.timeZone,
        status: invite.status,
      })
      .from(invite)
      .innerJoin(party, eq(party.id, invite.partyId))
      .where(eq(invite.personId, id))
      .orderBy(desc(party.startsAt)),
    db.select({ id: user.id }).from(user).where(eq(user.id, id)),
  ]);
  if (!people[0]) throw new Response('Not found', { status: 404 });
  return { ...people[0], tags: tags.map(row => row.tag), invites, host: hosts.length > 0 };
}

/**
 * Adds people, except where someone with the same phone or email is already on
 * the list. Returns everyone's ID, new or not, in order.
 */
export async function addPeople(entries: NewPerson[], tags: string[] = []): Promise<string[]> {
  const known = await db.select({ id: person.id, phone: person.phone, email: person.email }).from(person);
  const ids: string[] = [];
  const fresh: (NewPerson & { id: string })[] = [];
  for (const entry of entries) {
    const match = known.find(
      one => (entry.phone && one.phone === entry.phone) || (entry.email && one.email === entry.email),
    );
    const id = match?.id ?? crypto.randomUUID();
    if (!match) {
      fresh.push({ ...entry, id });
      known.push({ ...entry, id });
    }
    if (!ids.includes(id)) ids.push(id);
  }
  for (const some of chunks(fresh, 12)) await db.insert(person).values(some);
  for (const tag of tags) {
    for (const some of chunks(ids, 40)) {
      await db
        .insert(personTag)
        .values(some.map(personId => ({ personId, tag })))
        .onConflictDoNothing();
    }
  }
  return ids;
}

export async function updatePerson(id: string, values: NewPerson & { notes: string }, tags: string[]) {
  const wanted = [...new Set(tags.map(cleanTag).filter(Boolean))].slice(0, 20);
  await db.batch([
    db.update(person).set(values).where(eq(person.id, id)),
    db.update(user).set({ name: values.name }).where(eq(user.id, id)),
    db.delete(personTag).where(eq(personTag.personId, id)),
    ...wanted.map(tag => db.insert(personTag).values({ personId: id, tag })),
  ]);
}

/** Returns why someone can't be removed, or null once they are. */
export async function deletePerson(id: string): Promise<string | null> {
  const [hosting, inviting] = await db.batch([
    db.select({ id: partyHost.partyId }).from(partyHost).where(eq(partyHost.personId, id)).limit(1),
    db.select({ id: invite.id }).from(invite).where(eq(invite.invitedBy, id)).limit(1),
  ]);
  if (hosting.length > 0) return 'They host a party. Take them off it first.';
  if (inviting.length > 0) return 'They invited guests to a party, and those invites carry their name.';
  await db.delete(person).where(eq(person.id, id));
  return null;
}

/** Takes away the sign-in. The person stays on the list. */
export async function revokeHost(id: string) {
  await db.delete(user).where(and(eq(user.id, id)));
}

export async function listHosts() {
  return db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name));
}
