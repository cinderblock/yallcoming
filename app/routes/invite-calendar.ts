import { calendarFile } from '~/calendar';
import { requireInvite } from '~/invites.server';
import type { Route } from './+types/invite-calendar';

export async function loader({ request, params }: Route.LoaderArgs) {
  const { party } = await requireInvite(params.token);
  const link = `${new URL(request.url).origin}/i/${params.token}`;
  return new Response(calendarFile(party, link), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="party.ics"',
    },
  });
}
