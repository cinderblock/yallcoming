import { and, desc, eq, or, sql } from 'drizzle-orm';
import { browserKeys, inList, invitesCookie, saveToAccount } from './browser-invites.server';
import { db } from './db.server';
import { type Account, currentAccount } from './guest-auth.server';
import { accountInvite, guestUser, invite, party } from './schema';

const select = () => db.select({ id: invite.id, token: invite.token, partyId: invite.partyId }).from(invite);

/** Invites opened in this browser, or saved to the account it's signed in to. */
const heldBy = (keys: string[], account: Account | null) =>
  or(
    sql`${invite.token} in ${inList(keys)}`,
    account ? sql`${invite.id} in (select invite_id from ${accountInvite} where user_id = ${account.id})` : undefined,
  );

/** One invite per party. The one opened in this browser goes before the account's. */
function onePerParty<T extends { token: string; partyId: string }>(rows: T[], keys: string[]): T[] {
  const opened = new Set(rows.filter(row => keys.includes(row.token)).map(row => row.partyId));
  return rows.filter(row => keys.includes(row.token) || !opened.has(row.partyId));
}

/** The ID of the invite this browser may use at a party, or null. */
export async function heldInvite(request: Request, partyId: string): Promise<string | null> {
  const keys = browserKeys(request.headers);
  const account = await currentAccount(request);
  if (keys.length === 0 && !account) return null;
  const rows = await select().where(and(eq(invite.partyId, partyId), heldBy(keys, account)));
  return onePerParty(rows, keys)[0]?.id ?? null;
}

/** Every invite this browser may use, latest party first, and the account it's signed in to. */
export async function heldInvites(request: Request) {
  const keys = browserKeys(request.headers);
  const account = await currentAccount(request);
  if (keys.length === 0 && !account) return { account, invites: [] };
  const rows = await select()
    .innerJoin(party, eq(party.id, invite.partyId))
    .where(heldBy(keys, account))
    .orderBy(desc(party.startsAt));
  return { account, invites: onePerParty(rows, keys) };
}

/**
 * Remembers invites in this browser. `key` is one invite's, from its link, or
 * several with dots between them, from a Home Screen icon. An invite opens its
 * own party and nothing else, whoever it is for.
 */
export async function openInvites(request: Request, key: string): Promise<Response> {
  const keys = browserKeys(request.headers);
  const wanted = key.split('.').slice(0, 100);
  const [rows, account] = await Promise.all([
    select().where(sql`${invite.token} in ${inList([...wanted, ...keys])}`),
    currentAccount(request),
  ]);
  const rowsOf = (tokens: string[]) => tokens.flatMap(token => rows.find(row => row.token === token) ?? []);
  const opened = rowsOf(wanted);
  const held = rowsOf(keys);
  if (opened.length === 0) return Response.json({ error: 'No invite has this key' }, { status: 404 });

  const without = (from: typeof rows, those: typeof rows) =>
    from.filter(row => !those.some(other => other.partyId === row.partyId));
  // A link is the one they mean. An icon may be older than what the browser has opened since.
  const next = wanted.length === 1 ? [...opened, ...without(held, opened)] : [...held, ...without(opened, held)];
  const tokens = next.map(row => row.token);
  if (account) await saveToAccount(account.id, tokens);
  return Response.json(
    { same: tokens.every(token => keys.includes(token)) },
    { headers: { 'Set-Cookie': invitesCookie(tokens, request) } },
  );
}

/** Deletes a guest's account. Their invites are the hosts', and stay. */
export async function deleteAccount(account: Account): Promise<void> {
  await db.delete(guestUser).where(eq(guestUser.id, account.id));
}
