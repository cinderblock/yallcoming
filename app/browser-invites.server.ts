/**
 * The invites a browser has opened. They live in its cookie and nowhere else,
 * unless the guest saves them to an account.
 */
import { sql } from 'drizzle-orm';
import { db } from './db.server';
import { accountInvite, invite } from './schema';

/** Keeps the cookie, and the address in the Home Screen icon, well under what browsers allow. */
export const MAX_INVITES = 40;

/** The keys of the invites this browser has opened, latest first. */
export function browserKeys(headers: Headers): string[] {
  const value = /(?:^|;\s*)invites=([\w.-]+)/.exec(headers.get('Cookie') ?? '')?.[1];
  return value ? value.split('.').slice(0, MAX_INVITES) : [];
}

export function invitesCookie(keys: string[], request: Request): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  // 400 days is the longest browsers allow.
  const maxAge = keys.length > 0 ? 400 * 24 * 60 * 60 : 0;
  return `invites=${keys.slice(0, MAX_INVITES).join('.')}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

/** For `column in (…)` with a list of any length. D1 allows only 100 variables in a query. */
export const inList = (values: string[]) => sql`(select value from json_each(${JSON.stringify(values)}))`;

/** Adds invites to an account, except for parties it already has one for. */
export async function saveToAccount(userId: string, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await db
    .insert(accountInvite)
    .select(
      db
        .select({ userId: sql<string>`${userId}`.as('user_id'), inviteId: invite.id })
        .from(invite)
        .where(
          sql`${invite.token} in ${inList(keys)} and ${invite.partyId} not in (
            select saved.party_id from account_invite join invite saved on saved.id = account_invite.invite_id
            where account_invite.user_id = ${userId})`,
        ),
    )
    .onConflictDoNothing();
}
