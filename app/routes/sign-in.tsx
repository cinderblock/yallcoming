import { useState } from 'react';
import { redirect } from 'react-router';
import { currentHost } from '~/auth.server';
import { authClient } from '~/auth-client';
import { Poster, PosterTitle } from '~/poster/poster';
import styles from '~/poster/poster.module.css';
import { useHydrated } from '~/use-hydrated';
import type { Route } from './+types/sign-in';

/** Only host pages of ours, never another site. */
const safeNext = (next: string | null) => (next && /^\/host(\/[\w-]+)*$/.test(next) ? next : '/host');

export async function loader({ request }: Route.LoaderArgs) {
  const next = safeNext(new URL(request.url).searchParams.get('next'));
  if (await currentHost(request)) throw redirect(next);
  return { next };
}

export const meta = () => [{ title: 'Host sign-in' }, { name: 'theme-color', content: '#1b2a6b' }];

export default function SignIn({ loaderData }: Route.ComponentProps) {
  const hydrated = useHydrated();
  const [state, setState] = useState<'ready' | 'working' | 'failed' | 'guest'>('ready');
  const signIn = async () => {
    setState('working');
    const { error } = await authClient.signIn.passkey();
    if (error) setState('code' in error && error.code === 'PASSKEY_NOT_FOUND' ? 'guest' : 'failed');
    else window.location.assign(loaderData.next);
  };
  return (
    <Poster theme="porch">
      <PosterTitle>Host sign-in</PosterTitle>
      <div>
        <button className={styles.button} onClick={signIn} disabled={!hydrated || state === 'working'}>
          Sign in with a passkey
        </button>
        <div role="alert">
          {state === 'failed' && <p className={styles.error}>That didn’t work. Try again.</p>}
          {state === 'guest' && <p className={styles.error}>That passkey isn’t for hosting here. Try another one.</p>}
        </div>
      </div>
      <p className={styles.description}>
        New phone or computer? Make a sign-in link in Settings on a device that’s signed in, or ask another host for
        one.
      </p>
    </Poster>
  );
}
