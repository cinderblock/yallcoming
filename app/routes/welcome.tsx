import { useEffect, useState } from 'react';
import { useFetcher } from 'react-router';
import { currentHost, hostForLink } from '~/auth.server';
import { authClient } from '~/auth-client';
import { Poster, PosterTitle } from '~/poster/poster';
import styles from '~/poster/poster.module.css';
import type { Route } from './+types/welcome';

/** The page sends the key from after the link's `#`, and hears whose it is. */
export async function action({ request }: Route.ActionArgs) {
  const token = String((await request.formData()).get('token') ?? '');
  const [invited, current] = await Promise.all([hostForLink(token), currentHost(request)]);
  return {
    token,
    name: invited?.name ?? null,
    signedInAs: current && current.id !== invited?.id ? current.name : null,
  };
}

export const meta = () => [{ title: 'Welcome, host' }, { name: 'theme-color', content: '#1b2a6b' }];

export default function Welcome() {
  const { data, submit } = useFetcher<typeof action>();
  useEffect(() => {
    void submit({ token: window.location.hash.slice(1) }, { method: 'post' });
  }, [submit]);
  if (data) return <Opened {...data} />;
  return (
    <Poster theme="porch">
      <PosterTitle>Welcome</PosterTitle>
      <p className={styles.description}>Opening your link…</p>
    </Poster>
  );
}

function Opened({ token, name, signedInAs }: { token: string; name: string | null; signedInAs: string | null }) {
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
            <button className={styles.button} onClick={create} disabled={state === 'working'}>
              Make a passkey
            </button>
            <div role="alert">{state === 'failed' && <p className={styles.error}>That didn’t work. Try again.</p>}</div>
          </div>
        </>
      )}
    </Poster>
  );
}
