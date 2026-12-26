import { requireGuestHome } from '~/invites.server';
import { manifestResponse } from '~/manifest';
import type { Route } from './+types/guest-manifest';

export async function loader({ params }: Route.LoaderArgs) {
  await requireGuestHome(params.token);
  return manifestResponse(`/home/${params.token}`);
}
