import '@mantine/core/styles.layer.css';
import '@mantine/dates/styles.layer.css';
import { ColorSchemeScript, Container, MantineProvider } from '@mantine/core';
import { Link, NavLink, Outlet } from 'react-router';
import { hostsOnly } from '~/hosts-only.server';
import { hostTheme } from '~/host/ui';
import styles from '~/host/host.module.css';
import type { Route } from './+types/layout';

export const middleware: Route.MiddlewareFunction[] = [hostsOnly];

/** Without a loader here, going from page to page in the browser would skip the middleware. */
export const loader = () => null;

export const meta = () => [
  { title: 'Y’all Coming' },
  { name: 'theme-color', content: '#1b2a6b' },
  { tagName: 'link', rel: 'manifest', href: '/host.webmanifest' },
];

export default function HostLayout() {
  return (
    <MantineProvider theme={hostTheme} defaultColorScheme="auto">
      <ColorSchemeScript defaultColorScheme="auto" />
      <header className={styles.bar}>
        <Container size="sm" className={styles.barInner}>
          <Link to="/host" className={styles.brand}>
            Y’all Coming
          </Link>
          <nav className={styles.nav}>
            <NavLink to="/host" end>
              Parties
            </NavLink>
            <NavLink to="/host/people">People</NavLink>
            <NavLink to="/host/settings">Settings</NavLink>
          </nav>
        </Container>
      </header>
      <Container size="sm" component="main" py="lg" pb={64}>
        <Outlet />
      </Container>
    </MantineProvider>
  );
}
