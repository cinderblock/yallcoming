import { index, layout, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('health', 'routes/health.ts'),

  // Guests. The part of their link after the # opens their invite; `key` swaps it for a cookie. No path holds a secret.
  route('p/:party', 'routes/invite.tsx'),
  route('p/:party/party.ics', 'routes/invite-calendar.ts'),
  route('home', 'routes/guest-home.tsx'),
  route('home.webmanifest', 'routes/guest-manifest.ts'),
  route('home/push', 'routes/guest-push.ts'),
  route('home/auth/*', 'routes/guest-auth.ts'),
  route('key', 'routes/key.ts'),

  // Hosts. Every route here needs the `hostsOnly` middleware: from the layout, or its own.
  route('sign-in', 'routes/sign-in.tsx'),
  route('welcome', 'routes/welcome.tsx'),
  route('api/auth/*', 'routes/auth.ts'),
  route('host.webmanifest', 'routes/host-manifest.ts'),
  route('host/push', 'routes/host/push.ts'),
  route('host/parties/:id/page', 'routes/host/page.tsx'),
  layout('routes/host/layout.tsx', [
    route('host', 'routes/host/parties.tsx'),
    route('host/new', 'routes/host/new.tsx'),
    route('host/parties/:id', 'routes/host/party.tsx'),
    route('host/parties/:id/edit', 'routes/host/edit.tsx'),
    route('host/parties/:id/invite', 'routes/host/invite-people.tsx'),
    route('host/parties/:id/messages', 'routes/host/messages.tsx'),
    route('host/parties/:id/guests/:invite', 'routes/host/guest.tsx'),
    route('host/people', 'routes/host/people.tsx'),
    route('host/people/:id', 'routes/host/person.tsx'),
    route('host/settings', 'routes/host/settings.tsx'),
  ]),

  // Scripts, with an API key.
  route('api/people', 'routes/api-people.ts'),
] satisfies RouteConfig;
