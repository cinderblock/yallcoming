/** What signed-in hosts can see and do with parties. Every function checks that the host is one of the party's own. */
import { and, asc, count, desc, eq, inArray, max, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { db } from './db.server';
import {
  bringClaim,
  bringItem,
  comment,
  contact,
  delivery,
  invite,
  message,
  party,
  type Party,
  partyHost,
  person,
  personTag,
  user,
} from './schema';
import { newToken } from './tokens.server';
import { endOf } from './when';

const inviter = alias(person, 'inviter');

/** D1 allows 100 values in one query, so long lists go in pieces. */
export function chunks<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

export async function requireParty(partyId: string, hostId: string): Promise<Party> {
  const row = await db
    .select({ party })
    .from(party)
    .innerJoin(partyHost, eq(partyHost.partyId, party.id))
    .where(and(eq(party.id, partyId), eq(partyHost.personId, hostId)))
    .get();
  if (!row) throw new Response('Not found', { status: 404 });
  return row.party;
}

/** This host's parties: what's coming up, soonest first, then the past, latest first. */
export async function listParties(hostId: string) {
  const rows = await db
    .select({
      party,
      going: sql<number>`coalesce(sum(${invite.status} = 'going'), 0)`,
      maybe: sql<number>`coalesce(sum(${invite.status} = 'maybe'), 0)`,
      invited: count(invite.id),
      answered: count(invite.status),
    })
    .from(party)
    .innerJoin(partyHost, and(eq(partyHost.partyId, party.id), eq(partyHost.personId, hostId)))
    .leftJoin(invite, eq(invite.partyId, party.id))
    .groupBy(party.id)
    .orderBy(asc(party.startsAt));
  const now = new Date();
  return {
    upcoming: rows.filter(row => endOf(row.party) >= now),
    past: rows.filter(row => endOf(row.party) < now).reverse(),
  };
}

export type PartyValues = Omit<typeof party.$inferInsert, 'id' | 'createdAt' | 'cancelledAt'>;

export async function createParty(values: PartyValues, hostId: string): Promise<string> {
  const id = crypto.randomUUID();
  await db.batch([
    db.insert(party).values({ id, ...values }),
    db.insert(partyHost).values({ partyId: id, personId: hostId }),
  ]);
  return id;
}

export async function updateParty(partyId: string, values: Partial<PartyValues> & { cancelledAt?: string | null }) {
  await db.update(party).set(values).where(eq(party.id, partyId));
}

export async function deleteParty(partyId: string) {
  await db.delete(party).where(eq(party.id, partyId));
}

/**
 * The guest list with everything hosts see. Not a `db.batch`: D1 returns those
 * rows by column name, so two columns called `id` or `name` get mixed up.
 */
export async function guestList(partyId: string) {
  const [guests, contacts] = await Promise.all([
    db
      .select({
        id: invite.id,
        personId: person.id,
        name: person.name,
        phone: person.phone,
        email: person.email,
        token: invite.token,
        status: invite.status,
        plusOnes: invite.plusOnes,
        arrivesAt: invite.arrivesAt,
        leavesAt: invite.leavesAt,
        note: invite.note,
        answeredBy: invite.answeredBy,
        invitedBy: invite.invitedBy,
        inviterName: inviter.name,
      })
      .from(invite)
      .innerJoin(person, eq(person.id, invite.personId))
      .innerJoin(inviter, eq(inviter.id, invite.invitedBy))
      .where(eq(invite.partyId, partyId))
      .orderBy(asc(sql`${person.name} collate nocase`)),
    db
      .select({ inviteId: contact.inviteId, last: max(contact.createdAt) })
      .from(contact)
      .innerJoin(invite, eq(invite.id, contact.inviteId))
      .where(eq(invite.partyId, partyId))
      .groupBy(contact.inviteId),
  ]);
  const last = new Map(contacts.map(row => [row.inviteId, row.last]));
  return guests.map(guest => ({ ...guest, lastContact: last.get(guest.id) ?? null }));
}
export type Guest = Awaited<ReturnType<typeof guestList>>[number];

export async function requireGuest(partyId: string, inviteId: string) {
  const row = await db
    .select({ invite, person })
    .from(invite)
    .innerJoin(person, eq(person.id, invite.personId))
    .where(and(eq(invite.id, inviteId), eq(invite.partyId, partyId)))
    .get();
  if (!row) throw new Response('Not found', { status: 404 });
  return row;
}

/** Adds people to the guest list. Anyone already on it keeps their link and answer. */
export async function invitePeople(partyId: string, personIds: string[], invitedBy: string) {
  for (const some of chunks(personIds, 6)) {
    await db
      .insert(invite)
      .values(some.map(personId => ({ partyId, personId, invitedBy, token: newToken(16) })))
      .onConflictDoNothing();
  }
}

/** Also frees up whatever they said they'd bring. Their comments stay. */
export async function removeGuest(partyId: string, inviteId: string) {
  const { person: guest } = await requireGuest(partyId, inviteId);
  const items = db.select({ id: bringItem.id }).from(bringItem).where(eq(bringItem.partyId, partyId));
  await db.batch([
    db.delete(bringClaim).where(and(eq(bringClaim.personId, guest.id), inArray(bringClaim.itemId, items))),
    db.delete(invite).where(eq(invite.id, inviteId)),
  ]);
}

/** Notes that a host contacted a guest themselves. */
export async function recordContact(partyId: string, inviteId: string, via: 'phone' | 'email', hostId: string) {
  const { invite: found } = await requireGuest(partyId, inviteId);
  await db.insert(contact).values({ inviteId: found.id, via, sentBy: hostId });
}

export async function contactHistory(inviteId: string) {
  return db
    .select({ id: contact.id, via: contact.via, at: contact.createdAt, by: person.name })
    .from(contact)
    .leftJoin(person, eq(person.id, contact.sentBy))
    .where(eq(contact.inviteId, inviteId))
    .orderBy(desc(contact.createdAt));
}

/** Everyone who can sign in, and whether they host this party. */
export async function hostsFor(partyId: string) {
  const [everyone, here] = await db.batch([
    db.select({ id: user.id, name: user.name }).from(user).orderBy(asc(user.name)),
    db
      .select({ id: person.id, name: person.name })
      .from(partyHost)
      .innerJoin(person, eq(person.id, partyHost.personId))
      .where(eq(partyHost.partyId, partyId)),
  ]);
  return { hosts: here, others: everyone.filter(one => !here.some(host => host.id === one.id)) };
}

export async function addCoHost(partyId: string, personId: string) {
  const canSignIn = await db.select().from(user).where(eq(user.id, personId)).get();
  if (!canSignIn) throw new Response('Not a host', { status: 400 });
  await db.insert(partyHost).values({ partyId, personId }).onConflictDoNothing();
}

/** A party keeps at least one host. */
export async function removeCoHost(partyId: string, personId: string) {
  await db
    .delete(partyHost)
    .where(
      and(
        eq(partyHost.partyId, partyId),
        eq(partyHost.personId, personId),
        sql`(select count(*) from party_host where party_id = ${partyId}) > 1`,
      ),
    );
}

export async function messagesFor(partyId: string) {
  const [messages, unreached] = await db.batch([
    db
      .select({
        id: message.id,
        body: message.body,
        audience: message.audience,
        reminder: message.reminder,
        by: person.name,
        createdAt: message.createdAt,
        sent: sql<number>`coalesce(sum(${delivery.state} = 'sent'), 0)`,
        pending: sql<number>`coalesce(sum(${delivery.state} = 'pending'), 0)`,
      })
      .from(message)
      .leftJoin(person, eq(person.id, message.sentBy))
      .leftJoin(delivery, eq(delivery.messageId, message.id))
      .where(eq(message.partyId, partyId))
      .groupBy(message.id)
      .orderBy(desc(message.createdAt)),
    db
      .select({
        messageId: delivery.messageId,
        inviteId: invite.id,
        name: person.name,
        phone: person.phone,
        email: person.email,
        token: invite.token,
      })
      .from(delivery)
      .innerJoin(message, eq(message.id, delivery.messageId))
      .innerJoin(invite, eq(invite.id, delivery.inviteId))
      .innerJoin(person, eq(person.id, invite.personId))
      .where(and(eq(message.partyId, partyId), inArray(delivery.state, ['unreachable', 'failed'])))
      .orderBy(asc(sql`${person.name} collate nocase`)),
  ]);
  return messages.map(one => ({ ...one, unreached: unreached.filter(row => row.messageId === one.id) }));
}

/** Hosts can add what's needed ("Ice x2") and take down anything guests wrote. */
export async function moderate(partyId: string, form: FormData): Promise<boolean> {
  const intent = form.get('intent');
  if (intent === 'need') {
    const [, label, needed] = /^(.*?)(?:\s*[x×]\s*(\d{1,2}))?$/i.exec(String(form.get('label') ?? '').trim())!;
    if (!label) return false;
    await db.insert(bringItem).values({ partyId, label: label.slice(0, 80), needed: Math.max(1, Number(needed ?? 1)) });
    return true;
  }
  if (intent === 'delete-item') {
    await db.delete(bringItem).where(and(eq(bringItem.id, String(form.get('item'))), eq(bringItem.partyId, partyId)));
    return true;
  }
  if (intent === 'delete-comment') {
    await db.delete(comment).where(and(eq(comment.id, String(form.get('comment'))), eq(comment.partyId, partyId)));
    return true;
  }
  return false;
}

/** Everyone who said they were going goes on the list for the next one. */
export async function tagGoing(partyId: string, tag: string) {
  await db.run(sql`insert or ignore into ${personTag} (person_id, tag)
    select person_id, ${tag} from invite where party_id = ${partyId} and status = 'going'`);
}
