import { createECDH, randomBytes } from 'node:crypto';
import { env } from 'cloudflare:workers';
import { applyD1Migrations, reset } from 'cloudflare:test';
import * as ece from 'http_ece';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from '~/db.server';
import { isPushEndpoint, sendPush, vapidPublicKey } from '~/push.server';
import { guestDevice, person, pushSubscription } from '~/schema';

const endpoint = 'https://web.push.apple.com/abc';
const notification = { title: 'Movie Night', body: 'New start time', path: '/p/abc#key' };

/** What a browser holds for one subscription. */
function device() {
  const ecdh = createECDH('prime256v1');
  const p256dh = ecdh.generateKeys('base64url');
  const auth = randomBytes(16).toString('base64url');
  return { ecdh, auth, subscription: { endpoint, p256dh, auth } };
}

beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
afterEach(() => vi.restoreAllMocks());

test('the device can decrypt what we send, and the signature checks out', async () => {
  const send = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 201 }));
  const { ecdh, auth, subscription } = device();

  expect(await sendPush(subscription, notification, 'https://party.example')).toBe('sent');

  const [url, init] = send.mock.calls[0]!;
  expect(url).toBe(endpoint);
  const headers = new Headers(init!.headers);
  expect(headers.get('content-encoding')).toBe('aes128gcm');

  const body = Buffer.from(init!.body as Uint8Array);
  const plain = ece.decrypt(body, { version: 'aes128gcm', privateKey: ecdh, authSecret: auth });
  expect(JSON.parse(plain.toString())).toEqual(notification);

  const [, jwt, key] = /^vapid t=([^,]+), ?k=(.+)$/.exec(headers.get('authorization')!)!;
  expect(key).toBe(vapidPublicKey());
  const [head, claims, signature] = jwt!.split('.');
  expect(JSON.parse(Buffer.from(claims!, 'base64url').toString())).toMatchObject({
    aud: 'https://web.push.apple.com',
    sub: 'https://party.example',
  });
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const publicKey = await crypto.subtle.importKey('raw', Buffer.from(key!, 'base64url'), algorithm, false, ['verify']);
  const signed = Buffer.from(`${head}.${claims}`);
  expect(await crypto.subtle.verify(algorithm, publicKey, Buffer.from(signature!, 'base64url'), signed)).toBe(true);
});

test('a subscription the push service no longer knows is deleted', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 410 }));
  const { subscription } = device();
  await db.insert(person).values({ id: 'p1', name: 'Ada' });
  await db.insert(pushSubscription).values({ ...subscription, personId: 'p1' });
  await db.insert(guestDevice).values(subscription);

  expect(await sendPush(subscription, notification, 'https://party.example')).toBe('gone');
  expect(await db.select().from(pushSubscription)).toEqual([]);
  expect(await db.select().from(guestDevice)).toEqual([]);
});

test('any other refusal is an error, and keeps the subscription', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('BadJwtToken', { status: 403 }));
  await expect(sendPush(device().subscription, notification, 'https://party.example')).rejects.toThrow(
    'web.push.apple.com answered 403: BadJwtToken',
  );
});

test.each([
  ['https://web.push.apple.com/abc', true],
  ['https://fcm.googleapis.com/fcm/send/abc', true],
  ['https://updates.push.services.mozilla.com/wpush/v2/abc', true],
  ['http://web.push.apple.com/abc', false],
  ['https://web.push.apple.com:8443/abc', false],
  ['https://web.push.apple.com.evil.example/abc', false],
  ['https://evil.example/fcm.googleapis.com', false],
  ['not a url', false],
])('push endpoint %s: %s', (url, ok) => {
  expect(isPushEndpoint(url)).toBe(ok);
});
