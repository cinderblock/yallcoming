import { requireApiKey } from '~/api.server';
import { cleanEmail, cleanPhone, cleanTag } from '~/people';
import { addPeople, listPeople } from '~/people.server';
import type { Route } from './+types/api-people';

const refuse = (error: string, status = 400) => Response.json({ error }, { status });

/** `GET /api/people?tag=next+party` */
export async function loader({ request }: Route.LoaderArgs) {
  await requireApiKey(request);
  const tag = new URL(request.url).searchParams.get('tag');
  const people = await listPeople();
  return Response.json({ people: tag ? people.filter(one => one.tags.includes(cleanTag(tag))) : people });
}

/** `POST /api/people` with `{ name, phone?, email?, tags? }`. Someone already on the list just gets the tags. */
export async function action({ request }: Route.ActionArgs) {
  await requireApiKey(request);
  if (request.method !== 'POST') return refuse('Use GET or POST', 405);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const field = (name: string) => {
    const value = body?.[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const name = field('name').slice(0, 80);
  if (!name) return refuse('name is required');
  const phone = cleanPhone(field('phone'));
  if (field('phone') && !phone) return refuse('phone is not a phone number');
  const email = cleanEmail(field('email'));
  if (field('email') && !email) return refuse('email is not an email address');
  const tags = body?.tags ?? [];
  if (!Array.isArray(tags) || !tags.every(tag => typeof tag === 'string')) return refuse('tags is a list of words');
  const [id] = await addPeople([{ name, phone, email }], tags.map(cleanTag).filter(Boolean).slice(0, 20));
  return Response.json({ id }, { status: 201 });
}
