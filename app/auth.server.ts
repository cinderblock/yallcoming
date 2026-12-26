import { hkdfSync } from 'node:crypto';
import { env } from 'cloudflare:workers';
import { passkey } from '@better-auth/passkey';
import { APIError } from 'better-auth/api';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { and, eq, gt } from 'drizzle-orm';
import { db } from './db.server';
import * as schema from './schema';
import { hashToken, newToken } from './tokens.server';

const usedUp = () => new APIError('BAD_REQUEST', { message: 'This link was used already, or it expired' });

/**
 * Hosts sign in with passkeys only. The first passkey comes from a one-time
 * link, made by `bun run add-host` or by another host.
 */
function createAuth(origin: string) {
  return betterAuth({
    appName: 'Y’all Coming',
    baseURL: origin,
    // Derived, so an instance has one secret to set up and not two.
    secret: Buffer.from(
      hkdfSync('sha256', Buffer.from(env.VAPID_PRIVATE_KEY, 'base64url'), '', 'yallcoming host sessions', 32),
    ).toString('base64url'),
    database: drizzleAdapter(db, { provider: 'sqlite', schema }),
    session: { expiresIn: 60 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    telemetry: { enabled: false },
    plugins: [
      passkey({
        rpID: new URL(origin).hostname,
        rpName: 'Y’all Coming',
        origin,
        // The passkey is the only factor, so the device has to check it's really them.
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        registration: {
          requireSession: false,
          async resolveUser({ context }) {
            const host = await hostForLink(context ?? '');
            if (!host) throw usedUp();
            return { id: host.id, name: host.name, displayName: host.name };
          },
          async afterVerification({ user, context }) {
            // Deleting it is what uses it up, so two devices can't both get in with one link.
            const used = await db
              .delete(schema.hostLink)
              .where(and(eq(schema.hostLink.hash, await hashToken(context ?? '')), eq(schema.hostLink.hostId, user.id)))
              .returning();
            if (used.length === 0) throw usedUp();
          },
        },
      }),
    ],
  });
}

let latest: { origin: string; auth: ReturnType<typeof createAuth> } | undefined;

export function authFor(request: Request) {
  const { origin } = new URL(request.url);
  if (latest?.origin !== origin) latest = { origin, auth: createAuth(origin) };
  return latest.auth;
}

/** The host a one-time link was made for, while it's still good. */
export async function hostForLink(token: string) {
  const { user, hostLink } = schema;
  return db
    .select({ id: user.id, name: user.name })
    .from(hostLink)
    .innerJoin(user, eq(user.id, hostLink.hostId))
    .where(and(eq(hostLink.hash, await hashToken(token)), gt(hostLink.expiresAt, new Date().toISOString())))
    .get();
}

export const HOST_LINK_DAYS = 3;

/** Lets someone from the people list sign in as a host, or adds a device for someone who already can. */
export async function createHostLink(who: { id: string; name: string }): Promise<string> {
  const token = newToken();
  const now = new Date();
  await db.batch([
    db
      .insert(schema.user)
      .values({ id: who.id, name: who.name, email: `${who.id}@host.invalid`, createdAt: now, updatedAt: now })
      .onConflictDoNothing(),
    db.insert(schema.hostLink).values({
      hash: await hashToken(token),
      hostId: who.id,
      expiresAt: new Date(now.getTime() + HOST_LINK_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    }),
  ]);
  return `/welcome#${token}`;
}

export async function currentHost(request: Request) {
  const session = await authFor(request).api.getSession({ headers: request.headers });
  return session && { id: session.user.id, name: session.user.name };
}
export type Host = NonNullable<Awaited<ReturnType<typeof currentHost>>>;
