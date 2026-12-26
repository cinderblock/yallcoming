import { cloudflare } from '@cloudflare/vite-plugin';
import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';
import { localState } from './cloudflare.config.ts';

// Every interface, so a phone on the same network can reach it.
const server = { host: true, port: 5280, strictPort: true };

export default defineConfig({
  plugins: [cloudflare({ viteEnvironment: { name: 'ssr' }, persistState: { path: localState() } }), reactRouter()],
  resolve: { tsconfigPaths: true },
  server,
  preview: { ...server, port: 5281 },
});
