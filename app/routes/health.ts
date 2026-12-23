import { sql } from 'drizzle-orm';
import { db } from '~/db.server';
import { vapidPublicKey } from '~/push.server';

export async function loader() {
  vapidPublicKey();
  await db.get(sql`select 1`);
  return Response.json({ ok: true });
}
