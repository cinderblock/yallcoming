import { bindings, defineConfig, triggers } from 'cf/config';

export const DATABASE_NAME = 'yallcoming';
/** Made up: `cf --local` insists on an ID. */
export const LOCAL_DATABASE_ID = '00000000-0000-4000-8000-000000000000';

/** Where the local database lives. The browser tests keep theirs apart. */
export const localState = () => process.env.LOCAL_STATE ?? '.cloudflare/state';

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'yallcoming',
    compatibilityDate: '2026-12-15',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: './workers/app.ts',
    // Reached only at its own domain, which is attached outside this file.
    workersDev: false,
    previewUrls: false,
    // Records CPU time per request.
    observability: { enabled: true },
    // Sends reminders, and retries messages that didn't go through.
    triggers: [triggers.scheduled({ schedule: '*/5 * * * *' })],
    env: {
      // Deployed, it is bound by name alone, so this file is the same for every instance.
      DB: bindings.d1({ name: DATABASE_NAME, ...(mode !== 'production' && { id: LOCAL_DATABASE_ID }) }),
      VAPID_PRIVATE_KEY: bindings.secret(),
    },
  },
}));
