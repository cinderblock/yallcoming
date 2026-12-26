import '@fontsource/bowlby-one/400.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './app.css';
import displayFont from '@fontsource/bowlby-one/files/bowlby-one-latin-400-normal.woff2?url';
import bodyFont from '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url';
import type { ReactNode } from 'react';
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router';
import type { Route } from './+types/root';
import { openKey } from './links';
import { Poster, PosterTitle } from './poster/poster';
import styles from './poster/poster.module.css';

const preload = (href: string) =>
  ({ rel: 'preload', href, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' }) as const;

export const links: Route.LinksFunction = () => [preload(displayFont), preload(bodyFont)];

export function Layout({ children }: { children: ReactNode }) {
  return (
    // Host pages set their light or dark mode on <html> before React starts, and personal links their progress.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <script dangerouslySetInnerHTML={{ __html: openKey }} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/icon-192.png" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <Poster theme="porch">
      <PosterTitle>{missing ? 'Page not found' : 'Something went wrong'}</PosterTitle>
      <p className={styles.description}>
        {missing ? 'If you followed an invite, ask your host to send the link again.' : 'Refresh the page in a minute.'}
      </p>
    </Poster>
  );
}
