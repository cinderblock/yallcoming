import { createECDH } from 'node:crypto';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { generateRequestDetails } from 'web-push';
import { db } from './db.server';
import { guestDevice, pushSubscription, type PushSubscriptionRow } from './schema';

/**
 * The push services browsers use. A guest's browser hands us the URL to post
 * to, so anything else would let a guest aim our requests elsewhere.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

export function isPushEndpoint(endpoint: string): boolean {
  if (endpoint.length > 1000 || !URL.canParse(endpoint)) return false;
  const url = new URL(endpoint);
  return url.protocol === 'https:' && url.port === '' && PUSH_HOSTS.some(host => host.test(url.hostname));
}

/** The browser needs the public half of the signing key. It is computed, so only one value is ever configured. */
export function vapidPublicKey(): string {
  const key = Buffer.from(env.VAPID_PRIVATE_KEY, 'base64url');
  if (key.length !== 32) throw new Error('VAPID_PRIVATE_KEY must be 32 bytes, base64url');
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(key);
  return ecdh.getPublicKey('base64url');
}

export interface Notification {
  title: string;
  body: string;
  /** Path opened when the notification is tapped. */
  path: string;
}

/** Sends one notification. A subscription the push service says is gone gets deleted. */
export async function sendPush(
  subscription: Pick<PushSubscriptionRow, 'endpoint' | 'p256dh' | 'auth'>,
  notification: Notification,
  origin: string,
): Promise<'sent' | 'gone'> {
  const { endpoint, p256dh, auth } = subscription;
  const request = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, JSON.stringify(notification), {
    vapidDetails: { subject: origin, publicKey: vapidPublicKey(), privateKey: env.VAPID_PRIVATE_KEY },
    contentEncoding: 'aes128gcm',
    TTL: 24 * 60 * 60,
  });
  // The runtime sets the length itself.
  const { 'Content-Length': _, ...headers } = request.headers as Record<string, string>;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: new Uint8Array(request.body),
    redirect: 'manual',
  });
  if (response.status === 404 || response.status === 410) {
    await db.batch([
      db.delete(pushSubscription).where(eq(pushSubscription.endpoint, endpoint)),
      db.delete(guestDevice).where(eq(guestDevice.endpoint, endpoint)),
    ]);
    return 'gone';
  }
  if (!response.ok) {
    throw new Error(`Push service ${new URL(endpoint).hostname} answered ${response.status}: ${await response.text()}`);
  }
  return 'sent';
}
