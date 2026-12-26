import { redirect } from 'react-router';
import { invitesCookie } from '~/browser-invites.server';
import { guestAuthFor } from '~/guest-auth.server';
import { deleteAccount, heldInvites } from '~/guests.server';
import { partiesOf } from '~/invites.server';
import { guestManifest } from '~/manifest';
import { Notifications } from '~/notifications';
import { SaveParties, YourAccount } from '~/poster/guest-account';
import { OpenInvite } from '~/poster/open-invite';
import { PartyCard } from '~/poster/party-card';
import { Poster, PosterTitle } from '~/poster/poster';
import styles from '~/poster/poster.module.css';
import { vapidPublicKey } from '~/push.server';
import { themes } from '~/themes';
import { dayLabel } from '~/when';
import type { Route } from './+types/guest-home';

const answers = { going: 'You’re going', maybe: 'You said maybe', no: 'You can’t go' };

export async function loader({ request }: Route.LoaderArgs) {
  const { account, invites } = await heldInvites(request);
  if (!account && invites.length === 0) return null;
  const { upcoming, past } = await partiesOf(invites.map(invite => invite.id));
  const names = new Set([...upcoming, ...past].map(row => row.guest));
  const card = ({ status, guest, party }: (typeof upcoming)[number]) => ({
    to: `/p/${party.id}`,
    title: party.title,
    theme: party.theme,
    day: dayLabel(party.startsAt, party.timeZone),
    note: party.cancelledAt ? 'Cancelled' : status ? answers[status] : 'Waiting for your answer',
    // A shared browser can hold invites for several people.
    guest: names.size > 1 ? guest : null,
  });
  return {
    name: names.size === 1 ? [...names][0]! : null,
    signedIn: account !== null,
    upcoming: upcoming.map(card),
    past: past.map(row => ({ ...card(row), note: '' })),
    pushKey: vapidPublicKey(),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const intent = (await request.formData()).get('intent');
  if (intent !== 'sign-out' && intent !== 'delete-account') throw new Response('Unknown action', { status: 400 });
  const { account, invites } = await heldInvites(request);
  if (!account) throw redirect('/home');
  const { headers } = await guestAuthFor(request).api.signOut({ headers: request.headers, returnHeaders: true });
  if (intent === 'delete-account') await deleteAccount(account);
  // Without the account, this browser is the only place that still knows them.
  const kept = intent === 'delete-account' ? invites.map(invite => invite.token) : [];
  headers.append('Set-Cookie', invitesCookie(kept, request));
  throw redirect('/home', { headers });
}

export const meta = ({ loaderData }: Route.MetaArgs) => [
  { title: 'Your parties' },
  { name: 'theme-color', content: themes.porch.paper },
  ...(loaderData ? [guestManifest] : []),
];

export default function GuestHome({ loaderData }: Route.ComponentProps) {
  if (!loaderData) {
    return (
      <Poster theme="porch" lead={<PosterTitle>Your parties</PosterTitle>}>
        <OpenInvite />
        <SaveParties parties={false} />
      </Poster>
    );
  }
  const { name, signedIn, upcoming, past, pushKey } = loaderData;
  return (
    <Poster
      theme="porch"
      lead={
        <>
          {name && <p className={styles.from}>{name}, here are</p>}
          <PosterTitle>Your parties</PosterTitle>
        </>
      }
    >
      {upcoming.length === 0 && <p className={styles.description}>Nothing coming up right now.</p>}
      {upcoming.length > 0 && (
        <div className={styles.cards}>
          {upcoming.map(party => (
            <PartyCard key={party.to} {...party} />
          ))}
        </div>
      )}
      {past.length > 0 && (
        <section>
          <h2 className={styles.heading}>Past</h2>
          <div className={styles.cards}>
            {past.map(party => (
              <PartyCard key={party.to} {...party} />
            ))}
          </div>
        </section>
      )}
      <Notifications url="/home/push" pushKey={pushKey} />
      {signedIn ? <YourAccount /> : <SaveParties parties />}
    </Poster>
  );
}
