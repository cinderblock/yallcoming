import { index, layout, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('health', 'routes/health.ts'),

  // Guests. The link says who they are.
  route('i/:token', 'routes/invite.tsx'),
  route('i/:token/party.ics', 'routes/invite-calendar.ts'),
  route('home/:token', 'routes/guest-home.tsx'),
  route('home/:token/manifest.webmanifest', 'routes/guest-manifest.ts'),
  route('home/:token/push', 'routes/guest-push.ts'),

  // Hosts. Every route here needs the `hostsOnly` middleware: from the layout, or its own.
  route('sign-in', 'routes/sign-in.tsx'),
  route('welcome/:token', 'routes/welcome.tsx'),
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
