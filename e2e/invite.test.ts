import { expect, test } from '@playwright/test';
import { script } from './script';

let link: string;
test.beforeAll(({ baseURL }) => {
  link = script('demo-party', '--url', baseURL!);
});

test('a guest answers from their personal link', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Backyard Movie Night');
  await expect(page.getByText('Hi Ada Marsh! Sasha Birch invited you to')).toBeVisible();
  // Looking is not answering.
  await expect(page.getByText('Ada Marsh (you)')).toBeHidden();

  await page.getByRole('button', { name: 'Maybe' }).click();
  await expect(page.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Ada Marsh (you)')).toBeVisible();

  await page.getByRole('button', { name: 'Going' }).click();
  await page.getByRole('textbox', { name: 'Name of guest 1' }).fill('Pat');
  await expect(page.getByText('Saved. Your hosts can see it.')).toBeHidden();
  await page.getByText('Coming late or leaving early?').click();
  await page.getByRole('group', { name: 'I’ll get there' }).getByText('8 PM').click();
  await page.getByRole('group', { name: 'On the guest list' }).getByText('Ada', { exact: true }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. Your hosts can see it.')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('radio', { name: '8 PM' }).first()).toBeChecked();
  await expect(page.getByText('Ada (you) +1')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a guest joins in: a reaction, a comment, and something to bring', async ({ page }) => {
  await page.goto(link);
  await page.getByRole('button', { name: 'Laughing, 0' }).click();
  await expect(page.getByRole('button', { name: 'Laughing, 1' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('textbox', { name: 'Comment' }).fill('See y’all there');
  await page.getByRole('button', { name: 'Post' }).click();
  await expect(page.getByText('See y’all there')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Comment' })).toHaveValue('');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('See y’all there')).toBeHidden();

  await page.getByRole('button', { name: 'Bring Folding chairs' }).click();
  await expect(page.getByRole('button', { name: 'Stop bringing Folding chairs' })).toBeVisible();
});

test('the page works before its scripts load', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(link);
  await page.getByRole('button', { name: 'Can’t go' }).click();
  await expect(page.getByRole('button', { name: 'Can’t go' })).toHaveAttribute('aria-pressed', 'true');
  await context.close();
});

test('the Home Screen icon opens all of a guest’s parties', async ({ page, request }) => {
  await page.goto(link);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const response = await request.get(href!);
  expect(response.headers()['content-type']).toBe('application/manifest+json');
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'Y’all Coming', display: 'standalone' });
  await page.goto(manifest.start_url);
  await page.getByRole('link', { name: 'Backyard Movie Night' }).click();
  await expect(page).toHaveURL(link);
  expect((await request.get('/icon-512.png')).ok()).toBe(true);
});

test('the calendar file', async ({ request }) => {
  const response = await request.get(`${link}/party.ics`);
  expect(response.headers()['content-type']).toContain('text/calendar');
  expect(await response.text()).toContain('SUMMARY:Backyard Movie Night');
});

test('a bad link is a 404, and pages are never cached or indexed', async ({ request }) => {
  expect((await request.get('/i/nope')).status()).toBe(404);
  expect((await request.get('/home/nope')).status()).toBe(404);
  const headers = (await request.get(link)).headers();
  expect(headers['cache-control']).toBe('private, no-store');
  expect(headers['x-robots-tag']).toBe('noindex');
});

test('only a real push service can be subscribed', async ({ page, request }) => {
  await page.goto(link);
  const home = await page.getByRole('link', { name: 'All your parties' }).getAttribute('href');
  const response = await request.post(`${home}/push`, {
    data: { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } },
  });
  expect(response.status()).toBe(400);
});

test('health', async ({ request }) => {
  expect(await (await request.get('/health')).json()).toEqual({ ok: true });
});
