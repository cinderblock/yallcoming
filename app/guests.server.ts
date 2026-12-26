import { and, eq, isNull } from 'drizzle-orm';
import { db } from './db.server';
import { invite, person } from './schema';
import { newToken } from './tokens.server';

/** Says which guest this browser belongs to. It holds the same key as the guest's Home Screen icon. */
function guestCookie(token: string, secure: boolean): string {
  // 400 days is the longest browsers allow.
  return `guest=${token}; Path=/; Max-Age=${400 * 24 * 60 * 60}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

const byHomeToken = (token: string) =>
  db
    .select({ id: person.id, name: person.name, homeToken: person.homeToken })
    .from(person)
    .where(eq(person.homeToken, token))
    .get();

/** The guest this browser is signed in as, or null. */
export async function currentGuest(request: Request) {
  const token = /(?:^|;\s*)guest=([\w-]+)/.exec(request.headers.get('Cookie') ?? '')?.[1];
  if (!token) return null;
  const guest = await byHomeToken(token);
  return guest ? { id: guest.id, name: guest.name, homeToken: token } : null;
}

/** The key to everything of a guest's here, made the first time it's needed. */
export async function homeTokenFor(personId: string): Promise<string> {
  const find = () => db.select({ token: person.homeToken }).from(person).where(eq(person.id, personId)).get();
  const token = (await find())?.token;
  if (token) return token;
  await db
    .update(person)
    .set({ homeToken: newToken(16) })
    .where(and(eq(person.id, personId), isNull(person.homeToken)));
  return (await find())!.token!;
}

/**
 * Signs this browser in as the guest a key belongs to: the one in any of their
 * invites, or in their Home Screen icon.
 */
export async function signInGuest(request: Request, key: string): Promise<Response> {
  const [invited, current] = await Promise.all([
    db.select({ personId: invite.personId }).from(invite).where(eq(invite.token, key)).get(),
    currentGuest(request),
  ]);
  const token = invited ? await homeTokenFor(invited.personId) : (await byHomeToken(key))?.homeToken;
  if (!token) return Response.json({ error: 'No guest has this key' }, { status: 404 });
  const secure = new URL(request.url).protocol === 'https:';
  return Response.json(
    { same: current?.homeToken === token },
    { headers: { 'Set-Cookie': guestCookie(token, secure) } },
  );
}
