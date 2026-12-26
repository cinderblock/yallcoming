import type { CDPSession, Page } from '@playwright/test';

type Credential = Awaited<ReturnType<typeof readAll>>[number];
const readAll = async (cdp: CDPSession, authenticatorId: string) =>
  (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials;

/** Gives a page a phone's passkey storage, made up by the browser. */
export async function passkeys(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  });
  return {
    /** What a phone maker's cloud does: puts this page's passkeys on another device too. */
    async copyTo(other: { add: (credential: Credential) => Promise<unknown> }) {
      for (const credential of await readAll(cdp, authenticatorId)) await other.add(credential);
    },
    add: (credential: Credential) => cdp.send('WebAuthn.addCredential', { authenticatorId, credential }),
  };
}
