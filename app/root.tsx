import '@mantine/core/styles.css';
import {
  Anchor,
  ColorSchemeScript,
  Container,
  createTheme,
  mantineHtmlProps,
  MantineProvider,
  Text,
  Title,
} from '@mantine/core';
import type { ReactNode } from 'react';
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router';
import type { Route } from './+types/root';

const theme = createTheme({ primaryColor: 'grape', defaultRadius: 'md' });

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/icon-192.png" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <ColorSchemeScript defaultColorScheme="auto" />
        <Meta />
        <Links />
      </head>
      <body>
        <MantineProvider theme={theme} defaultColorScheme="auto">
          <Container size="xs" py="xl" component="main">
            {children}
          </Container>
          <Container size="xs" pb="xl" component="footer">
            <Text size="sm" c="dimmed">
              Runs on <Anchor href="https://github.com/cinderblock/yallcoming">Y’all Coming</Anchor>, free software
              under the AGPL.
            </Text>
          </Container>
        </MantineProvider>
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
    <>
      <Title order={1}>{missing ? 'We can’t find that page' : 'Something broke'}</Title>
      <Text mt="sm">
        {missing
          ? 'If you followed an invite, ask your host to send the link again.'
          : 'It’s not you. Refresh the page in a minute.'}
      </Text>
    </>
  );
}
