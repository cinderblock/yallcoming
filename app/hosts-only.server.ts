import { createContext, type MiddlewareFunction, redirect } from 'react-router';
import { currentHost, type Host } from './auth.server';
import { rememberOrigin } from './send.server';

/** The signed-in host. Reading it on a route without `hostsOnly` throws. */
export const hostContext = createContext<Host>();

export const hostsOnly: MiddlewareFunction<Response> = async ({ request, context }) => {
  const host = await currentHost(request);
  const { origin, pathname } = new URL(request.url);
  if (!host) throw redirect(`/sign-in?next=${encodeURIComponent(pathname.replace(/\.data$/, ''))}`);
  await rememberOrigin(origin);
  context.set(hostContext, host);
};
