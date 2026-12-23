import { and, eq, inArray, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { db } from './db.server';
import { guestName } from './guest-name';
import { invite, type NameDisplay, party, person, type Status } from './schema';

const inviter = alias(person, 'inviter');

/** The invite behind a personal link, or a 404. */
export async function requireInvite(token: string) {
  const row = await db
    .select({ invite, party, guest: person, inviterName: inviter.name })
    .from(invite)
    .innerJoin(party, eq(party.id, invite.partyId))
    .innerJoin(person, eq(person.id, invite.personId))
    .innerJoin(inviter, eq(inviter.id, invite.invitedBy))
    .where(eq(invite.token, token))
    .get();
  if (!row) throw new Response('Not found', { status: 404 });
  return row;
}

/** Other guests coming or maybe coming, named the way each of them chose. */
export async function otherGuests(partyId: string, exceptInviteId: string) {
  const rows = await db
    .select({ name: person.name, status: invite.status, display: invite.nameDisplay })
    .from(invite)
    .innerJoin(person, eq(person.id, invite.personId))
    .where(and(eq(invite.partyId, partyId), ne(invite.id, exceptInviteId), inArray(invite.status, ['going', 'maybe'])))
    .orderBy(invite.answeredAt);
  const named = (status: Status) =>
    rows.filter(row => row.status === status).map(row => guestName(row.name, row.display));
  return { going: named('going'), maybe: named('maybe') };
}

export async function answerInvite(token: string, answer: { status: Status; nameDisplay: NameDisplay }) {
  const updated = await db
    .update(invite)
    .set({ ...answer, answeredAt: new Date().toISOString() })
    .where(eq(invite.token, token))
    .returning({ id: invite.id });
  if (updated.length === 0) throw new Response('Not found', { status: 404 });
}
