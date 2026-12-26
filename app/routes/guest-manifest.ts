import { currentGuest } from '~/guests.server';
import { homeLink } from '~/links';
import { manifestResponse } from '~/manifest';
import type { Route } from './+types/guest-manifest';

export async function loader({ request }: Route.LoaderArgs) {
  const guest = await currentGuest(request);
  return manifestResponse(guest ? homeLink(guest.homeToken) : '/home');
}
