import { signInGuest } from '~/guests.server';
import type { Route } from './+types/key';

/** `openKey` in `app/links.ts` calls this with the key from after a link's `#`. */
export async function action({ request }: Route.ActionArgs) {
  const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
  if (typeof body?.key !== 'string') return Response.json({ error: 'key is required' }, { status: 400 });
  return signInGuest(request, body.key);
}
