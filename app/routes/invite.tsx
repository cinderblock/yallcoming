import { waitUntil } from 'cloudflare:workers';
import { data, Link } from 'react-router';
import { currentGuest } from '~/guests.server';
import {
  findInvite,
  outsideOf,
  partyPage,
  requirePublicParty,
  rsvpData,
  saveAnswer,
  saveContribution,
} from '~/invites.server';
import { guestManifest } from '~/manifest';
import { Notifications } from '~/notifications';
import { ActingAs, AsGuest } from '~/poster/acting-as';
import { OpenInvite } from '~/poster/open-invite';
import { PartyPage } from '~/poster/party-page';
import { Poster, PosterTitle } from '~/poster/poster';
import styles from '~/poster/poster.module.css';
import { Rsvp } from '~/poster/rsvp';
import { vapidPublicKey } from '~/push.server';
import { NEXT_PARTY } from '~/vocabulary';
import { notify } from '~/send.server';
import { addTag, hasTag } from '~/tags.server';
import { themes } from '~/themes';
import { endOf } from '~/when';
import type { Route } from './+types/invite';

export async function loader({ request, params }: Route.LoaderArgs) {
  const [found, viewer] = await Promise.all([requirePublicParty(params.party), currentGuest(request)]);
  const { origin } = new URL(request.url);
  const outside = outsideOf(found);
  const row = viewer && (await findInvite(found.id, viewer.id));
  if (!row) return { origin, outside, inside: null };

  const { invite, party, guest, inviterName, answererName } = row;
  const page = await partyPage(party, { personId: guest.id, inviteId: invite.id });
  const inside = {
    partyId: party.id,
    inviteId: invite.id,
    guestName: guest.name,
    inviterName,
    answererName,
    page,
    rsvp: rsvpData(invite, party),
    wantsNext: page.over && (await hasTag(guest.id, NEXT_PARTY)),
    pushKey: vapidPublicKey(),
  };
  return { origin, outside, inside };
}

const answerText = { going: 'is going', maybe: 'might come', no: 'can’t go' };

export async function action({ request, params }: Route.ActionArgs) {
  const viewer = await currentGuest(request);
  const row = viewer && (await findInvite(params.party, viewer.id));
  const form = await request.formData();
  // Another guest's link may have been opened in this browser since the page loaded.
  if (!row || form.get('as') !== row.invite.id) {
    return data(
      { error: 'Another invite was opened in this browser. Open your invite link and try again.', intent: '' },
      { status: 403 },
    );
  }
  const { party, guest, invite } = row;
  const intent = String(form.get('intent'));
  const origin = new URL(request.url).origin;
  const tellHost = (body: string) =>
    waitUntil(notify(invite.invitedBy, { title: party.title, body, path: `/host/parties/${party.id}` }, origin));

  let error: string | null;
  if (intent === 'next') {
    await addTag(guest.id, NEXT_PARTY);
    error = null;
  } else if (intent === 'answer' || intent === 'details') {
    if (party.cancelledAt) error = 'This party is cancelled.';
    else if (endOf(party) < new Date()) error = 'This party is over.';
    else {
      error = await saveAnswer(row, form, null);
      const status = form.get('status');
      if (!error && status && status !== invite.status) {
        tellHost(`${guest.name} ${answerText[status as keyof typeof answerText]}.`);
      }
    }
  } else {
    error = await saveContribution(party, guest.id, form);
    if (!error && intent === 'comment') tellHost(`${guest.name} left a comment.`);
  }
  return error ? data({ error, intent }, { status: 400 }) : { error: null, intent };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [{ title: 'Y’all Coming' }];
  const { outside, origin, inside } = loaderData;
  return [
    { title: outside.title },
    { name: 'theme-color', content: themes[outside.theme].paper },
    { property: 'og:title', content: outside.title },
    { property: 'og:description', content: `${outside.day}, ${outside.hours}` },
    { property: 'og:image', content: `${origin}/cards/${outside.theme}.png` },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { name: 'twitter:card', content: 'summary_large_image' },
    ...(inside ? [guestManifest] : []),
  ];
}

export default function Invite({ loaderData: { outside, inside }, actionData }: Route.ComponentProps) {
  if (inside) {
    return (
      <ActingAs value={inside.inviteId}>
        <Inside {...inside} result={actionData} />
      </ActingAs>
    );
  }
  return (
    <Poster
      theme={outside.theme}
      lead={
        <>
          <PosterTitle>{outside.title}</PosterTitle>
          <p className={styles.when}>
            {outside.day}
            <br />
            {outside.hours}
          </p>
        </>
      }
    >
      <OpenInvite />
    </Poster>
  );
}

type InsideProps = NonNullable<Route.ComponentProps['loaderData']['inside']> & {
  result: Route.ComponentProps['actionData'];
};

function Inside(props: InsideProps) {
  const { partyId, page, rsvp, guestName, inviterName, answererName, wantsNext, pushKey, result } = props;
  return (
    <PartyPage
      party={page}
      intro={`Hi ${guestName}! ${inviterName} invited you to`}
      calendar={
        !page.cancelled &&
        !page.over && (
          <p className={styles.where}>
            <a href={`/p/${partyId}/party.ics`}>Add to calendar</a>
          </p>
        )
      }
      rsvp={
        page.over ? (
          <Over wantsNext={wantsNext} />
        ) : page.cancelled ? null : (
          <Rsvp
            rsvp={rsvp}
            name={guestName}
            partyTitle={page.title}
            day={page.day}
            hours={page.hours}
            answererName={answererName}
            result={result}
          />
        )
      }
      after={
        <>
          {!page.over && <Notifications url="/home/push" pushKey={pushKey} />}
          <Link to="/home">All your parties</Link>
        </>
      }
    />
  );
}

function Over({ wantsNext }: { wantsNext: boolean }) {
  return (
    <section>
      <h2 className={styles.heading}>That’s a wrap</h2>
      {wantsNext ? (
        <p className={styles.description}>You’re on the list for the next one.</p>
      ) : (
        <form method="post">
          <AsGuest />
          <button className={styles.button} name="intent" value="next">
            Invite me to the next one
          </button>
        </form>
      )}
    </section>
  );
}
