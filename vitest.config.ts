import { builtinModules } from 'node:module';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    // Fixed values rather than cloudflare.config.ts, so a local .env can't change a result.
    cloudflareTest(async () => ({
      miniflare: {
        compatibilityDate: '2026-12-15',
        compatibilityFlags: ['nodejs_compat'],
        d1Databases: ['DB'],
        bindings: {
          VAPID_PRIVATE_KEY: 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE',
          TEST_MIGRATIONS: await readD1Migrations('./drizzle'),
        },
      },
    })),
  ],
  resolve: { tsconfigPaths: true },
  test: {
    include: ['tests/**/*.test.ts'],
    // web-push pulls in CommonJS packages the test runner can't load unbundled.
    deps: {
      optimizer: {
        ssr: { enabled: true, include: ['web-push'], rolldownOptions: { external: [/^node:/, ...builtinModules] } },
      },
    },
  },
});
