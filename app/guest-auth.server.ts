/**
 * Accounts for guests who want their parties on more than one device. They are
 * separate from hosts' in every way: other tables, another cookie, another secret.
 */
import { passkey } from '@better-auth/passkey';
import { APIError } from 'better-auth/api';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { desc, eq, sql } from 'drizzle-orm';
import { authOptions, passkeyOptions, sessionSecret } from './auth-options.server';
import { browserKeys, inList, saveToAccount } from './browser-invites.server';
import { db } from './db.server';
import { guestAccount, guestPasskey, guestSession, guestUser, invite, person, verification } from './schema';

const COOKIE = 'guest';

/** The name on the newest invite this browser holds. A browser without any has nothing to save. */
async function nameInBrowser(headers: Headers | undefined): Promise<string> {
  const row = await db
    .select({ name: person.name })
    .from(invite)
    .innerJoin(person, eq(person.id, invite.personId))
    .where(sql`${invite.token} in ${inList(headers ? browserKeys(headers) : [])}`)
    .orderBy(desc(invite.createdAt))
    .get();
  if (!row) throw new APIError('BAD_REQUEST', { message: 'Open an invite first' });
  return row.name;
}

function createGuestAuth(origin: string) {
  return betterAuth({
    ...authOptions,
    baseURL: origin,
    basePath: '/home/auth',
    secret: sessionSecret('guest'),
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: { user: guestUser, session: guestSession, passkey: guestPasskey, account: guestAccount, verification },
    }),
    // Parties can be months apart.
    session: { expiresIn: 400 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    advanced: { ...authOptions.advanced, cookiePrefix: COOKIE },
    plugins: [
      passkey({
        ...passkeyOptions(origin),
        registration: {
          requireSession: false,
          async resolveUser({ ctx }) {
            // Someone who also hosts has two passkeys here, and has to tell them apart.
            const name = `${await nameInBrowser(ctx.headers)} (guest)`;
            return { id: crypto.randomUUID(), name, displayName: name };
          },
          async afterVerification({ ctx, user }) {
            const name = await nameInBrowser(ctx.headers);
            const now = new Date();
            await db
              .insert(guestUser)
              .values({ id: user.id, name, email: `${user.id}@guest.invalid`, createdAt: now, updatedAt: now })
              .onConflictDoNothing();
            await saveToAccount(user.id, browserKeys(ctx.headers!));
          },
        },
        authentication: {
          async afterVerification({ ctx, clientData }) {
            const found = await db
              .select({ userId: guestPasskey.userId })
              .from(guestPasskey)
              .where(eq(guestPasskey.credentialID, clientData.id))
              .get();
            if (found && ctx.headers) await saveToAccount(found.userId, browserKeys(ctx.headers));
          },
        },
      }),
    ],
  });
}

let latest: { origin: string; auth: ReturnType<typeof createGuestAuth> } | undefined;

export function guestAuthFor(request: Request) {
  const { origin } = new URL(request.url);
  if (latest?.origin !== origin) latest = { origin, auth: createGuestAuth(origin) };
  return latest.auth;
}

/** The guest account this browser is signed in to, or null. */
export async function currentAccount(request: Request) {
  // Most guests have none, and shouldn't wait for a check.
  if (!request.headers.get('Cookie')?.includes(`${COOKIE}.session_token=`)) return null;
  const found = await guestAuthFor(request).api.getSession({ headers: request.headers });
  return found && { id: found.user.id, sessionId: found.session.id };
}
export type Account = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
