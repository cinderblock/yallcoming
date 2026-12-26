import { currentGuest } from '~/guests.server';
import { guestParties } from '~/invites.server';
import { guestManifest } from '~/manifest';
import { Notifications } from '~/notifications';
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
  const guest = await currentGuest(request);
  if (!guest) return null;
  const { upcoming, past } = await guestParties(guest.id);
  const card = ({ status, party }: (typeof upcoming)[number]) => ({
    to: `/p/${party.id}`,
    title: party.title,
    theme: party.theme,
    day: dayLabel(party.startsAt, party.timeZone),
    note: party.cancelledAt ? 'Cancelled' : status ? answers[status] : 'Waiting for your answer',
  });
  return {
    name: guest.name,
    upcoming: upcoming.map(card),
    past: past.map(row => ({ ...card(row), note: '' })),
    pushKey: vapidPublicKey(),
  };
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
      </Poster>
    );
  }
  const { name, upcoming, past, pushKey } = loaderData;
  return (
    <Poster
      theme="porch"
      lead={
        <>
          <p className={styles.from}>{name}, here are</p>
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
    </Poster>
  );
}
