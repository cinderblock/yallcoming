import { useState } from 'react';
import { guestAuthClient } from '~/auth-client';
import { useHydrated } from '~/use-hydrated';
import styles from './poster.module.css';

const canUsePasskeys = () => 'PublicKeyCredential' in window;

/** For a browser that isn't signed in. `parties`: it has some, which an account can save. */
export function SaveParties({ parties }: { parties: boolean }) {
  const hydrated = useHydrated();
  const [state, setState] = useState<'ready' | 'working'>('ready');
  const [error, setError] = useState('');
  // Browsers inside other apps often can't, and there is nothing else to offer.
  if (!hydrated || !canUsePasskeys()) return null;

  const run = async (how: () => Promise<{ error: object | null }>) => {
    setState('working');
    setError('');
    const { error: problem } = await how();
    if (!problem) return window.location.reload();
    console.error(problem);
    setState('ready');
    setError(
      'code' in problem && problem.code === 'PASSKEY_NOT_FOUND'
        ? 'That passkey isn’t for your parties here. Try another one.'
        : 'That didn’t work. Try again.',
    );
  };
  const create = () => run(() => guestAuthClient.passkey.addPasskey({ createSession: true }));
  const signIn = () => run(() => guestAuthClient.signIn.passkey());

  return (
    <section>
      <h2 className={styles.heading}>{parties ? 'See these on all your devices' : 'Already have an account?'}</h2>
      <p className={styles.description}>
        {parties
          ? 'This browser remembers your parties, so you don’t need an account. Make one if you’d like them on your other devices too. There’s no password, just a passkey: your face, fingerprint, or screen lock.'
          : 'Sign in with your passkey to see your parties here.'}
      </p>
      <div className={styles.accountButtons}>
        {parties && (
          <button className={styles.button} onClick={create} disabled={state === 'working'}>
            Make an account
          </button>
        )}
        <button className={styles.quiet} onClick={signIn} disabled={state === 'working'}>
          {parties ? 'Sign in instead' : 'Sign in'}
        </button>
      </div>
      <div role="alert">{error && <p className={styles.error}>{error}</p>}</div>
    </section>
  );
}

export function YourAccount() {
  const [asking, setAsking] = useState<'sign-out' | 'delete-account' | null>(null);
  return (
    <section>
      <h2 className={styles.heading}>Your account</h2>
      {!asking && (
        <p className={styles.description}>
          Your parties are saved. Sign in with your passkey on another device to see them there.
        </p>
      )}
      {asking ? (
        <form method="post">
          <p className={styles.description}>
            {asking === 'sign-out'
              ? 'Your parties won’t show in this browser until you sign in again. If you added Y’all Coming to your Home Screen, delete that icon too. It can still open them.'
              : 'This deletes your account. Your answers stay, and your parties stay in this browser. Your other devices will need your invite links again.'}
          </p>
          <div className={styles.accountButtons}>
            <button className={asking === 'sign-out' ? styles.button : styles.danger} name="intent" value={asking}>
              {asking === 'sign-out' ? 'Sign out' : 'Delete my account'}
            </button>
            <button type="button" className={styles.quiet} autoFocus onClick={() => setAsking(null)}>
              Never mind
            </button>
          </div>
        </form>
      ) : (
        <div className={styles.accountButtons}>
          <button className={styles.quiet} onClick={() => setAsking('sign-out')}>
            Sign out
          </button>
          <button className={styles.quiet} onClick={() => setAsking('delete-account')}>
            Delete account
          </button>
        </div>
      )}
    </section>
  );
}
