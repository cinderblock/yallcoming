import { waitUntil } from 'cloudflare:workers';
import { data, Link } from 'react-router';
import { homePath, partyPage, requireInvite, rsvpData, saveAnswer, saveContribution } from '~/invites.server';
import { Notifications } from '~/notifications';
import { PartyPage } from '~/poster/party-page';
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
  const { invite, party, guest, inviterName, answererName } = await requireInvite(params.token);
  const page = await partyPage(party, { personId: guest.id, inviteId: invite.id });
  return {
    token: params.token,
    home: await homePath(guest.id),
    origin: new URL(request.url).origin,
    guestName: guest.name,
    inviterName,
    answererName,
    page,
    rsvp: rsvpData(invite, party),
    wantsNext: page.over && (await hasTag(guest.id, NEXT_PARTY)),
    pushKey: vapidPublicKey(),
  };
}

const answerText = { going: 'is going', maybe: 'might come', no: 'can’t go' };

export async function action({ request, params }: Route.ActionArgs) {
  const row = await requireInvite(params.token);
  const { party, guest, invite } = row;
  const form = await request.formData();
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
  const { page, origin, inviterName, token } = loaderData;
  return [
    { title: page.title },
    { name: 'theme-color', content: themes[page.theme].paper },
    { property: 'og:title', content: page.title },
    { property: 'og:description', content: `${page.day}, ${page.hours}. ${inviterName} invited you.` },
    { property: 'og:image', content: `${origin}/cards/${page.theme}.png` },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { tagName: 'link', rel: 'manifest', href: `${loaderData.home}/manifest.webmanifest` },
  ];
}

export default function Invite({ loaderData, actionData }: Route.ComponentProps) {
  const { page, rsvp, token, guestName, inviterName, answererName } = loaderData;
  return (
    <PartyPage
      party={page}
      intro={`Hi ${guestName}! ${inviterName} invited you to`}
      calendar={
        !page.cancelled &&
        !page.over && (
          <p className={styles.where}>
            <a href={`/i/${token}/party.ics`}>Add to calendar</a>
          </p>
        )
      }
      rsvp={
        page.over ? (
          <Over wantsNext={loaderData.wantsNext} />
        ) : page.cancelled ? null : (
          <Rsvp
            rsvp={rsvp}
            name={guestName}
            partyTitle={page.title}
            day={page.day}
            hours={page.hours}
            answererName={answererName}
            result={actionData}
          />
        )
      }
      after={
        <>
          {!page.over && <Notifications url={`${loaderData.home}/push`} pushKey={loaderData.pushKey} />}
          <Link to={loaderData.home}>All your parties</Link>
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
          <button className={styles.button} name="intent" value="next">
            Invite me to the next one
          </button>
        </form>
      )}
    </section>
  );
}
