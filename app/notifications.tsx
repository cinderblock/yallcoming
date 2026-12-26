import { useEffect, useState } from 'react';
import styles from './poster/poster.module.css';

type State = 'checking' | 'unsupported' | 'install' | 'blocked' | 'off' | 'working' | 'on' | 'failed';

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

async function currentState(): Promise<State> {
  // iPhones offer push only to sites added to the Home Screen.
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) return isIos() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return (await currentSubscription()) ? 'on' : 'off';
}

const currentSubscription = async () =>
  (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

/** `known`: notifications were on already, so it only refreshes what's saved about this device. */
const save = (url: string, subscription: PushSubscription, known: boolean) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription, known }),
  });

/** Since the last visit they may have opened another invite, or signed in. */
async function refresh(url: string): Promise<void> {
  const subscription = await currentSubscription();
  const response = subscription && (await save(url, subscription, true));
  if (response && !response.ok) throw new Error(`Refreshing notifications: status ${response.status}`);
}

async function subscribe(url: string, pushKey: string): Promise<State> {
  // Ask first: Safari only allows the prompt directly after a tap.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: pushKey,
  });
  const response = await save(url, subscription, false);
  const saved = response.ok && ((await response.json()) as { result: string }).result === 'sent';
  if (!saved) {
    // Otherwise the next visit would say notifications are on.
    await subscription.unsubscribe();
    return 'failed';
  }
  return 'on';
}

/** This device's notification state, and a function that turns them on. `url` is where the subscription is saved. */
export function useNotifications(url: string, pushKey: string) {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    void currentState().then(now => {
      setState(now);
      if (now === 'on') refresh(url).catch(console.error);
    });
  }, [url]);

  const turnOn = () => {
    setState('working');
    subscribe(url, pushKey).then(setState, error => {
      console.error(error);
      setState('failed');
    });
  };
  return { state, turnOn };
}

export function Notifications({ url, pushKey }: { url: string; pushKey: string }) {
  const { state, turnOn } = useNotifications(url, pushKey);
  if (state === 'checking' || state === 'unsupported') return null;

  return (
    <section>
      <h2 className={styles.heading}>Get updates</h2>
      {state === 'install' && (
        <>
          <p className={styles.description}>To get notifications on an iPhone or iPad:</p>
          <ol className={styles.steps}>
            <li>Open this page in Safari, tap Share (the square with an up arrow), then “Add to Home Screen”.</li>
            <li>Open the new icon on your Home Screen.</li>
            <li>Tap “Turn on notifications”.</li>
          </ol>
        </>
      )}
      {state === 'blocked' && (
        <p className={styles.description}>
          Notifications are blocked. To turn them on, allow them for this site in your browser or phone settings.
        </p>
      )}
      {state === 'on' && <p className={styles.description}>Notifications are on for this device.</p>}
      {(state === 'off' || state === 'working' || state === 'failed') && (
        <button className={styles.button} disabled={state === 'working'} onClick={turnOn}>
          {state === 'working' ? 'Turning on…' : 'Turn on notifications'}
        </button>
      )}
      <div role="alert">{state === 'failed' && <p className={styles.error}>That didn’t work. Try again.</p>}</div>
    </section>
  );
}
