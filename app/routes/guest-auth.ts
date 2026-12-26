import { guestAuthFor } from '~/guest-auth.server';
import type { Route } from './+types/guest-auth';

export const loader = ({ request }: Route.LoaderArgs) => guestAuthFor(request).handler(request);
export const action = ({ request }: Route.ActionArgs) => guestAuthFor(request).handler(request);
