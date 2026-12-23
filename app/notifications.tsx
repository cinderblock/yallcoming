import { Alert, Button, List, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';

type State = 'checking' | 'unsupported' | 'install' | 'blocked' | 'off' | 'working' | 'on' | 'failed';

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

async function currentState(): Promise<State> {
  // iPhones offer push only to sites added to the Home Screen.
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) return isIos() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? 'on' : 'off';
}

async function subscribe(token: string, pushKey: string): Promise<State> {
  // Ask first: Safari only allows the prompt directly after a tap.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: pushKey,
  });
  const response = await fetch(`/i/${token}/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription),
  });
  const saved = response.ok && ((await response.json()) as { result: string }).result === 'sent';
  if (!saved) {
    // Otherwise the next visit would say notifications are on.
    await subscription.unsubscribe();
    return 'failed';
  }
  return 'on';
}

export function Notifications({ token, pushKey }: { token: string; pushKey: string }) {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    void currentState().then(setState);
  }, []);

  if (state === 'checking' || state === 'unsupported') return null;

  const turnOn = () => {
    setState('working');
    subscribe(token, pushKey).then(setState, error => {
      console.error(error);
      setState('failed');
    });
  };

  return (
    <section>
      <Title order={2} size="h4">
        Get updates
      </Title>
      {state === 'install' && (
        <>
          <Text mt="xs">To get notifications on an iPhone or iPad:</Text>
          <List type="ordered" mt="xs">
            <List.Item>
              Open this page in Safari, tap Share (the square with an up arrow), then “Add to Home Screen”.
            </List.Item>
            <List.Item>Open the new icon on your Home Screen.</List.Item>
            <List.Item>Tap “Turn on notifications”.</List.Item>
          </List>
        </>
      )}
      {state === 'blocked' && (
        <Text mt="xs">
          Notifications are blocked. To turn them on, allow them for this site in your browser or phone settings.
        </Text>
      )}
      {state === 'on' && <Text mt="xs">Notifications are on for this device.</Text>}
      {state === 'failed' && (
        <Alert color="red" mt="xs" role="alert">
          That didn’t work. Try again.
        </Alert>
      )}
      {(state === 'off' || state === 'working' || state === 'failed') && (
        <Button variant="light" mt="xs" loading={state === 'working'} onClick={turnOn}>
          Turn on notifications
        </Button>
      )}
    </section>
  );
}
