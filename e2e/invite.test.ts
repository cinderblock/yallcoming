import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

let link: string;
test.beforeAll(({ baseURL }) => {
  link = execFileSync('bun', ['run', '--silent', 'demo-party', '--url', baseURL!], { encoding: 'utf8' }).trim();
});

test('a guest answers from their personal link', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Backyard Movie Night');
  await expect(page.getByText('Hi Ada Marsh! Sasha Birch invited you to')).toBeVisible();

  await page.getByRole('button', { name: 'Send answer' }).click();
  await expect(page.getByText('Pick Going, Maybe, or Can’t go first.')).toBeVisible();

  await page.getByText('Maybe', { exact: true }).click();
  await page.getByRole('button', { name: 'Send answer' }).click();
  await expect(page.getByText('Saved. Sasha Birch can see it.')).toBeVisible();

  await expect(page.getByText('Ada Marsh (you)')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('radio', { name: 'Maybe' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Update answer' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the installed app opens as the same guest', async ({ request }) => {
  const manifest = await request.get(`${link}/manifest.webmanifest`);
  expect(manifest.headers()['content-type']).toBe('application/manifest+json');
  expect(await manifest.json()).toMatchObject({ start_url: new URL(link).pathname, display: 'standalone' });
  expect((await request.get('/icon-512.png')).ok()).toBe(true);
});

test('a bad link is a 404, and pages are never cached or indexed', async ({ request }) => {
  expect((await request.get('/i/nope')).status()).toBe(404);
  const headers = (await request.get(link)).headers();
  expect(headers['cache-control']).toBe('private, no-store');
  expect(headers['x-robots-tag']).toBe('noindex');
});

test('only a real push service can be subscribed', async ({ request }) => {
  const response = await request.post(`${link}/push`, {
    data: { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } },
  });
  expect(response.status()).toBe(400);
});

test('health', async ({ request }) => {
  expect(await (await request.get('/health')).json()).toEqual({ ok: true });
});
