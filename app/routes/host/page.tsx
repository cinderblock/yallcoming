import { data, Link } from 'react-router';
import { hostContext, hostsOnly } from '~/hosts-only.server';
import { moderate, requireParty } from '~/hosting.server';
import { partyPage, saveContribution } from '~/invites.server';
import { PartyPage } from '~/poster/party-page';
import styles from '~/poster/poster.module.css';
import type { Route } from './+types/page';

export const middleware: Route.MiddlewareFunction[] = [hostsOnly];

/** The party page as guests see it. Hosts can join in, and take things down. */
export async function loader({ params, context }: Route.LoaderArgs) {
  const me = context.get(hostContext);
  const party = await requireParty(params.id, me.id);
  return { id: party.id, name: me.name, page: await partyPage(party, { personId: me.id, inviteId: null }) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const me = context.get(hostContext);
  const party = await requireParty(params.id, me.id);
  const form = await request.formData();
  if (await moderate(party.id, form)) return { error: null };
  const error = await saveContribution(party, me.id, form);
  return error ? data({ error }, { status: 400 }) : { error: null };
}

export const meta = ({ loaderData }: Route.MetaArgs) => [{ title: loaderData?.page.title ?? 'Y’all Coming' }];

export default function HostPartyPage({ loaderData: { id, name, page } }: Route.ComponentProps) {
  return (
    <>
      <nav className={styles.banner}>
        <span>This is what guests see.</span>
        <Link to={`/host/parties/${id}`}>Back to hosting</Link>
      </nav>
      <PartyPage party={page} moderating intro={`${name} invited you to`} />
    </>
  );
}
