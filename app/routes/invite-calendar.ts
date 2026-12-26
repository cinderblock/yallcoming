import { calendarFile } from '~/calendar';
import { currentGuest } from '~/guests.server';
import { findInvite, requirePublicParty } from '~/invites.server';
import { inviteLink } from '~/links';
import type { Route } from './+types/invite-calendar';

export async function loader({ request, params }: Route.LoaderArgs) {
  const [party, guest] = await Promise.all([requirePublicParty(params.party), currentGuest(request)]);
  const row = guest && (await findInvite(party.id, guest.id));
  const { origin } = new URL(request.url);
  const file = row
    ? calendarFile(party, inviteLink(origin, party.id, row.invite.token))
    : calendarFile({ ...party, description: '', location: '' }, `${origin}/p/${party.id}`);
  return new Response(file, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="party.ics"',
    },
  });
}
