import { authFor } from '~/auth.server';
import type { Route } from './+types/auth';

export const loader = ({ request }: Route.LoaderArgs) => authFor(request).handler(request);
export const action = ({ request }: Route.ActionArgs) => authFor(request).handler(request);
