import { hostContext, hostsOnly } from '~/hosts-only.server';
import { saveSubscription } from '~/subscribe.server';
import type { Route } from './+types/push';

export const middleware: Route.MiddlewareFunction[] = [hostsOnly];

export async function action({ request, context }: Route.ActionArgs) {
  return saveSubscription(request, context.get(hostContext).id, {
    title: 'Y’all Coming',
    body: 'Notifications are on. You’ll hear when your guests answer or comment.',
    path: '/host',
  });
}
