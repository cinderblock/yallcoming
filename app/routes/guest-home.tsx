import { guestParties, requireGuestHome } from '~/invites.server';
import { Notifications } from '~/notifications';
import { PartyCard } from '~/poster/party-card';
import { Poster, PosterTitle } from '~/poster/poster';
import styles from '~/poster/poster.module.css';
import { vapidPublicKey } from '~/push.server';
import { themes } from '~/themes';
import { dayLabel } from '~/when';
import type { Route } from './+types/guest-home';

const answers = { going: 'You’re going', maybe: 'You said maybe', no: 'You can’t go' };

export async function loader({ params }: Route.LoaderArgs) {
  const guest = await requireGuestHome(params.token);
  const { upcoming, past } = await guestParties(guest.id);
  const card = ({ token, status, party }: (typeof upcoming)[number]) => ({
    to: `/i/${token}`,
    title: party.title,
    theme: party.theme,
    day: dayLabel(party.startsAt, party.timeZone),
    note: party.cancelledAt ? 'Cancelled' : status ? answers[status] : 'Waiting for your answer',
  });
  return {
    home: `/home/${params.token}`,
    name: guest.name,
    upcoming: upcoming.map(card),
    past: past.map(row => ({ ...card(row), note: '' })),
    pushKey: vapidPublicKey(),
  };
}

export const meta = ({ loaderData }: Route.MetaArgs) => [
  { title: 'Your parties' },
  { name: 'theme-color', content: themes.porch.paper },
  ...(loaderData ? [{ tagName: 'link', rel: 'manifest', href: `${loaderData.home}/manifest.webmanifest` }] : []),
];

export default function GuestHome({ loaderData: { home, name, upcoming, past, pushKey } }: Route.ComponentProps) {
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
      <Notifications url={`${home}/push`} pushKey={pushKey} />
    </Poster>
  );
}
