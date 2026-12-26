import { and, eq } from 'drizzle-orm';
import { db } from './db.server';
import { personTag } from './schema';

export async function addTag(personId: string, tag: string): Promise<void> {
  await db.insert(personTag).values({ personId, tag }).onConflictDoNothing();
}

export async function removeTag(personId: string, tag: string): Promise<void> {
  await db.delete(personTag).where(and(eq(personTag.personId, personId), eq(personTag.tag, tag)));
}

export async function hasTag(personId: string, tag: string): Promise<boolean> {
  const row = await db
    .select()
    .from(personTag)
    .where(and(eq(personTag.personId, personId), eq(personTag.tag, tag)))
    .get();
  return row !== undefined;
}
