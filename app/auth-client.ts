import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/client';

/** For hosts. */
export const authClient = createAuthClient({ plugins: [passkeyClient()] });

/** For guests who save their parties to an account. */
export const guestAuthClient = createAuthClient({ basePath: '/home/auth', plugins: [passkeyClient()] });
