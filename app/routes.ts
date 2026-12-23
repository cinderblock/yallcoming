import { index, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('health', 'routes/health.ts'),
  route('i/:token', 'routes/invite.tsx'),
  route('i/:token/manifest.webmanifest', 'routes/invite-manifest.ts'),
  route('i/:token/push', 'routes/invite-push.ts'),
] satisfies RouteConfig;
