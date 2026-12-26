import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { db } from './db.server';
import { oneOf, text } from './form';
import { guestName } from './guest-name';
import {
  bringClaim,
  bringItem,
  comment,
  delivery,
  invite,
  type Invite,
  message,
  party,
  type Party,
  partyHost,
  person,
  reaction,
} from './schema';
import { nameDisplays, reactionEmoji, statuses } from './vocabulary';
import { newToken } from './tokens.server';
import { dayLabel, endOf, hoursLabel, stampLabel, timeChoices, timeLabel } from './when';

const inviter = alias(person, 'inviter');
const answerer = alias(person, 'answerer');

/** The invite behind a personal link, or a 404. */
export async function requireInvite(token: string) {
  const row = await db
    .select({
      invite,
      party,
      guest: { id: person.id, name: person.name },
      inviterName: inviter.name,
      answererName: answerer.name,
    })
    .from(invite)
    .innerJoin(party, eq(party.id, invite.partyId))
    .innerJoin(person, eq(person.id, invite.personId))
    .innerJoin(inviter, eq(inviter.id, invite.invitedBy))
    .leftJoin(answerer, eq(answerer.id, invite.answeredBy))
    .where(eq(invite.token, token))
    .get();
  if (!row) throw new Response('Not found', { status: 404 });
  return row;
}

/**
 * Everything on a party's page that is the same for every guest, except what
 * `viewer` marks as theirs. Names are already shown the way each guest chose,
 * and nothing here is for hosts only.
 */
export async function partyPage(party: Party, viewer: { personId: string; inviteId: string | null }) {
  const [hosts, invites, messages, comments, reactions, items, claims] = await db.batch([
    db
      .select({ id: person.id, name: person.name })
      .from(partyHost)
      .innerJoin(person, eq(person.id, partyHost.personId))
      .where(eq(partyHost.partyId, party.id))
      .orderBy(asc(person.createdAt), asc(person.name)),
    db
      .select({
        id: person.id,
        name: person.name,
        status: invite.status,
        display: invite.nameDisplay,
        plusOnes: invite.plusOnes,
      })
      .from(invite)
      .innerJoin(person, eq(person.id, invite.personId))
      .where(eq(invite.partyId, party.id))
      .orderBy(asc(invite.answeredAt)),
    // Only what was sent to this guest. Reminders are nagging, not news.
    db
      .select({ id: message.id, from: person.name, body: message.body, createdAt: message.createdAt })
      .from(message)
      .innerJoin(delivery, eq(delivery.messageId, message.id))
      .innerJoin(person, eq(person.id, message.sentBy))
      .where(and(eq(message.partyId, party.id), eq(delivery.inviteId, viewer.inviteId ?? '')))
      .orderBy(desc(message.createdAt)),
    db.select().from(comment).where(eq(comment.partyId, party.id)).orderBy(asc(comment.createdAt)).limit(500),
    db.select().from(reaction).where(eq(reaction.partyId, party.id)),
    db.select().from(bringItem).where(eq(bringItem.partyId, party.id)).orderBy(asc(bringItem.createdAt)),
    db
      .select({ itemId: bringClaim.itemId, personId: bringClaim.personId })
      .from(bringClaim)
      .innerJoin(bringItem, eq(bringItem.id, bringClaim.itemId))
      .where(eq(bringItem.partyId, party.id)),
  ]);

  const hostNames = new Map(hosts.map(host => [host.id, host.name]));
  const guestNames = new Map(invites.map(guest => [guest.id, guestName(guest.name, guest.display)]));
  /** Someone taken off the guest list after they commented has no name to show any more. */
  const nameOf = (id: string) => hostNames.get(id) ?? guestNames.get(id) ?? 'A guest';

  const list = (status: 'going' | 'maybe') => {
    const guests = invites
      .filter(guest => guest.status === status)
      .map(guest => ({ name: nameOf(guest.id), plus: guest.plusOnes.length, you: guest.id === viewer.personId }))
      .sort((a, b) => Number(b.you) - Number(a.you));
    return { guests, count: guests.reduce((sum, guest) => sum + 1 + guest.plus, 0) };
  };

  return {
    title: party.title,
    theme: party.theme,
    description: party.description,
    location: party.location,
    day: dayLabel(party.startsAt, party.timeZone),
    hours: hoursLabel(party),
    cancelled: party.cancelledAt !== null,
    over: endOf(party) < new Date(),
    albumUrl: party.albumUrl,
    hosts: hosts.map(host => host.name),
    going: list('going'),
    maybe: list('maybe'),
    updates: messages.map(({ createdAt, ...rest }) => ({ ...rest, at: stampLabel(createdAt, party.timeZone) })),
    comments: party.comments
      ? comments.map(({ id, personId, body, createdAt }) => ({
          id,
          body,
          name: nameOf(personId),
          host: hostNames.has(personId),
          mine: personId === viewer.personId,
          at: stampLabel(createdAt, party.timeZone),
        }))
      : null,
    reactions: party.comments
      ? reactionEmoji.map(emoji => {
          const those = reactions.filter(row => row.emoji === emoji);
          return { emoji, count: those.length, mine: those.some(row => row.personId === viewer.personId) };
        })
      : null,
    items: party.bringing
      ? items.map(item => {
          const by = claims.filter(claim => claim.itemId === item.id).map(claim => claim.personId);
          return {
            id: item.id,
            label: item.label,
            needed: item.needed,
            by: by.map(nameOf),
            mine: by.includes(viewer.personId),
          };
        })
      : null,
  };
}
export type PartyPageData = Awaited<ReturnType<typeof partyPage>>;

export interface Choice {
  value: string;
  label: string;
}

/** What the RSVP form needs: the guest's answer, and the times they can pick. */
export function rsvpData(invite: Invite, party: Party) {
  const { status, nameDisplay, plusOnes, arrivesAt, leavesAt, note } = invite;
  const times = timeChoices(party);
  // Keep a time picked before the hosts moved the party.
  const choices = (current: string | null): Choice[] =>
    (current && !times.includes(current) ? [current, ...times] : times).map(value => ({
      value,
      label: timeLabel(value, party.timeZone),
    }));
  return {
    status,
    nameDisplay,
    plusOnes,
    arrivesAt,
    leavesAt,
    note,
    maxPlusOnes: party.maxPlusOnes,
    arrivals: choices(arrivesAt),
    departures: choices(leavesAt),
  };
}
export type RsvpData = ReturnType<typeof rsvpData>;

/**
 * Saves an answer from a form, by the guest or by a host for them. The page's
 * first tap sends only the answer; the details can follow. Returns what's
 * wrong with it, or null.
 */
export async function saveAnswer(
  row: { invite: Invite; party: Party },
  form: FormData,
  answeredBy: string | null,
): Promise<string | null> {
  const { invite: current, party } = row;
  const status = oneOf(statuses, form.get('status')) ?? current.status;
  if (!status) return 'Pick Going, Maybe, or Can’t go first.';
  const values: Partial<Invite> = { status, answeredAt: new Date().toISOString(), answeredBy };

  const nameDisplay = oneOf(nameDisplays, form.get('nameDisplay'));
  if (nameDisplay) values.nameDisplay = nameDisplay;

  if (form.get('details') === 'yes') {
    values.note = text(form, 'note', 500);
    values.plusOnes = form
      .getAll('plusOne')
      .map(name => String(name).trim().slice(0, 60))
      .filter(name => name !== '')
      .slice(0, party.maxPlusOnes);
    const { arrivals, departures } = rsvpData(current, party);
    const pick = (choices: Choice[], name: string) =>
      choices.find(choice => choice.value === form.get(name))?.value ?? null;
    values.arrivesAt = pick(arrivals, 'arrivesAt');
    values.leavesAt = pick(departures, 'leavesAt');
    if (values.arrivesAt && values.leavesAt && values.leavesAt <= values.arrivesAt) {
      return 'You’re leaving before you arrive. Check the two times.';
    }
  }
  if (status === 'no') Object.assign(values, { plusOnes: [], arrivesAt: null, leavesAt: null });

  await db.update(invite).set(values).where(eq(invite.id, current.id));
  return null;
}

/** The parts of the page every guest can add to. Returns what's wrong, or null. */
export async function saveContribution(party: Party, personId: string, form: FormData): Promise<string | null> {
  const intent = form.get('intent');
  const itemId = String(form.get('item') ?? '');

  if (party.comments && intent === 'comment') {
    const body = text(form, 'body', 1000);
    if (!body) return 'Write something first.';
    await db.insert(comment).values({ partyId: party.id, personId, body });
    return null;
  }
  if (party.comments && intent === 'delete-comment') {
    const id = String(form.get('comment') ?? '');
    await db
      .delete(comment)
      .where(and(eq(comment.id, id), eq(comment.partyId, party.id), eq(comment.personId, personId)));
    return null;
  }
  if (party.comments && intent === 'react') {
    const emoji = oneOf(reactionEmoji, form.get('emoji'));
    if (!emoji) return 'That’s not one of the reactions.';
    const key = { partyId: party.id, personId, emoji };
    const added = await db.insert(reaction).values(key).onConflictDoNothing().returning();
    if (added.length === 0) {
      await db
        .delete(reaction)
        .where(and(eq(reaction.partyId, party.id), eq(reaction.personId, personId), eq(reaction.emoji, emoji)));
    }
    return null;
  }
  if (party.bringing && intent === 'bring') {
    const label = text(form, 'label', 80);
    if (!label) return 'Say what you’re bringing.';
    const id = crypto.randomUUID();
    await db.batch([
      db.insert(bringItem).values({ id, partyId: party.id, label, addedBy: personId }),
      db.insert(bringClaim).values({ itemId: id, personId }),
    ]);
    return null;
  }
  if (party.bringing && intent === 'claim') {
    const item = await db
      .select({ id: bringItem.id })
      .from(bringItem)
      .where(and(eq(bringItem.id, itemId), eq(bringItem.partyId, party.id)))
      .get();
    if (!item) return 'That’s no longer on the list.';
    await db.insert(bringClaim).values({ itemId, personId }).onConflictDoNothing();
    return null;
  }
  if (party.bringing && intent === 'unclaim') {
    await db.delete(bringClaim).where(and(eq(bringClaim.itemId, itemId), eq(bringClaim.personId, personId)));
    // Something a guest offered goes away with the offer, unless someone else joined in.
    const claimed = db.select({ id: bringClaim.itemId }).from(bringClaim).where(eq(bringClaim.itemId, itemId));
    if ((await claimed).length === 0) {
      await db
        .delete(bringItem)
        .where(and(eq(bringItem.id, itemId), eq(bringItem.partyId, party.id), eq(bringItem.addedBy, personId)));
    }
    return null;
  }
  throw new Response('Unknown action', { status: 400 });
}

/** The page with all of a guest's parties. Like an invite, its link is what says who they are. */
export async function homePath(personId: string): Promise<string> {
  const find = () => db.select({ token: person.homeToken }).from(person).where(eq(person.id, personId)).get();
  let token = (await find())?.token;
  if (!token) {
    await db
      .update(person)
      .set({ homeToken: newToken(16) })
      .where(and(eq(person.id, personId), isNull(person.homeToken)));
    token = (await find())!.token;
  }
  return `/home/${token}`;
}

/** The guest behind a home link, or a 404. */
export async function requireGuestHome(token: string) {
  const guest = await db
    .select({ id: person.id, name: person.name })
    .from(person)
    .where(eq(person.homeToken, token))
    .get();
  if (!guest) throw new Response('Not found', { status: 404 });
  return guest;
}

/** Every party a guest was invited to: what's coming up, soonest first, then the past, latest first. */
export async function guestParties(personId: string) {
  const rows = await db
    .select({ token: invite.token, status: invite.status, party })
    .from(invite)
    .innerJoin(party, eq(party.id, invite.partyId))
    .where(eq(invite.personId, personId))
    .orderBy(asc(party.startsAt));
  const now = new Date();
  return {
    upcoming: rows.filter(row => endOf(row.party) >= now),
    past: rows.filter(row => endOf(row.party) < now).reverse(),
  };
}
