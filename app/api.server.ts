import { eq } from 'drizzle-orm';
import { db } from './db.server';
import { apiKey } from './schema';
import { hashToken, newToken } from './tokens.server';

export async function createApiKey(hostId: string, name: string): Promise<string> {
  const key = `yc_${newToken()}`;
  await db.insert(apiKey).values({ hostId, name, hash: await hashToken(key) });
  return key;
}

/** Throws a 401 unless the request carries a key that is still in Settings. */
export async function requireApiKey(request: Request): Promise<void> {
  const key = /^Bearer (yc_[\w-]+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  const found = key
    ? await db
        .update(apiKey)
        .set({ lastUsedAt: new Date().toISOString() })
        .where(eq(apiKey.hash, await hashToken(key)))
        .returning({ id: apiKey.id })
    : [];
  if (found.length === 0) {
    throw Response.json({ error: 'Send an API key: Authorization: Bearer yc_…' }, { status: 401 });
  }
}
