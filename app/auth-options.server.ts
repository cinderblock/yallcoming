/** What sign-in for hosts and sign-in for guests have in common. */
import { hkdfSync } from 'node:crypto';
import { env } from 'cloudflare:workers';

/**
 * Derived, so an instance has one secret to set up and not several. Hosts and
 * guests get different ones, so a guest's session can't pass for a host's.
 */
export const sessionSecret = (who: 'host' | 'guest') =>
  Buffer.from(
    hkdfSync('sha256', Buffer.from(env.VAPID_PRIVATE_KEY, 'base64url'), '', `yallcoming ${who} sessions`, 32),
  ).toString('base64url');

export const authOptions = {
  appName: 'Y’all Coming',
  advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
  telemetry: { enabled: false },
};

export const passkeyOptions = (origin: string) =>
  ({
    rpID: new URL(origin).hostname,
    rpName: 'Y’all Coming',
    origin,
    // The passkey is the only factor, so the device has to check it's really them.
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  }) as const;
