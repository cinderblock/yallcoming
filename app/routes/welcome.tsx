import { useState } from 'react';
import { currentHost, hostForLink } from '~/auth.server';
import { authClient } from '~/auth-client';
import { Poster, PosterTitle } from '~/poster/poster';
import styles from '~/poster/poster.module.css';
import { useHydrated } from '~/use-hydrated';
import type { Route } from './+types/welcome';

export async function loader({ request, params }: Route.LoaderArgs) {
  const [invited, current] = await Promise.all([hostForLink(params.token), currentHost(request)]);
  return {
    token: params.token,
    name: invited?.name ?? null,
    signedInAs: current && current.id !== invited?.id ? current.name : null,
  };
}

export const meta = () => [{ title: 'Welcome, host' }, { name: 'theme-color', content: '#1b2a6b' }];

export default function Welcome({ loaderData: { token, name, signedInAs } }: Route.ComponentProps) {
  const hydrated = useHydrated();
  const [state, setState] = useState<'ready' | 'working' | 'failed'>('ready');
  if (!name) {
    return (
      <Poster theme="porch">
        <PosterTitle>This link doesn’t work</PosterTitle>
        <p className={styles.description}>
          Each link works once, and only for a few days at most. Ask for a new one, or <a href="/sign-in">sign in</a> if
          you already have a passkey.
        </p>
      </Poster>
    );
  }
  const create = async () => {
    setState('working');
    const { error } = await authClient.passkey.addPasskey({ context: token, createSession: true });
    if (error) setState('failed');
    else window.location.assign('/host');
  };
  return (
    <Poster theme="porch">
      <PosterTitle>{`Welcome, ${name}`}</PosterTitle>
      {signedInAs ? (
        <p className={styles.description}>
          This browser is signed in as {signedInAs}. Sign out there first, or open this link on another device.
        </p>
      ) : (
        <>
          <p className={styles.description}>
            You can host parties here. Make a passkey and you’re in. It uses your face, fingerprint, or screen lock, so
            there’s no password.
          </p>
          <div>
            <button className={styles.button} onClick={create} disabled={!hydrated || state === 'working'}>
              Make a passkey
            </button>
            <div role="alert">{state === 'failed' && <p className={styles.error}>That didn’t work. Try again.</p>}</div>
          </div>
        </>
      )}
    </Poster>
  );
}
