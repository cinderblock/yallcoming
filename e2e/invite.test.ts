import { expect, test } from '@playwright/test';
import { script } from './script';

/** A guest's link, and the part of it that says nothing about them. */
let link: string;
let outside: string;
test.beforeAll(({ baseURL }) => {
  link = script('demo-party', '--url', baseURL!);
  outside = link.split('#')[0]!;
});

test('a guest answers from their personal link', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Backyard Movie Night');
  await expect(page).toHaveURL(outside);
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
  // Opening the link needs a script, once. After that the browser is signed in.
  await page.goto(link);
  await expect(page.getByText('Open the link your host sent you.')).toBeVisible();
  await context.request.post('/key', { data: { key: link.split('#')[1] } });
  await page.goto(outside);
  await page.getByRole('button', { name: 'Can’t go' }).click();
  await expect(page.getByRole('button', { name: 'Can’t go' })).toHaveAttribute('aria-pressed', 'true');
  await context.close();
});

test('the Home Screen icon opens the parties this browser knows', async ({ page, browser }) => {
  await page.goto(link);
  const href = await page.locator('link[rel=manifest][crossorigin=use-credentials]').getAttribute('href');
  const response = await page.request.get(href!);
  expect(response.headers()['content-type']).toBe('application/manifest+json');
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'Y’all Coming', display: 'standalone' });
  // An installed app on an iPhone starts without the browser's cookies.
  const app = await browser.newPage();
  await app.goto(manifest.start_url);
  await expect(app).toHaveURL('/home');
  await app.getByRole('link', { name: 'Backyard Movie Night' }).click();
  await expect(app).toHaveURL(outside);
  await expect(app.getByText('Hi Ada Marsh!')).toBeVisible();
  expect((await page.request.get('/icon-512.png')).ok()).toBe(true);
});

test('the calendar file has the address only for a guest', async ({ request }) => {
  const file = async () => {
    const response = await request.get(`${outside}/party.ics`);
    expect(response.headers()['content-type']).toContain('text/calendar');
    return response.text();
  };
  const anyone = await file();
  expect(anyone).toContain('SUMMARY:Backyard Movie Night');
  expect(anyone).not.toContain('Example Lane');
  await request.post('/key', { data: { key: link.split('#')[1] } });
  expect(await file()).toContain('LOCATION:12 Example Lane');
});

test('a party’s address alone shows only what and when', async ({ page, request }) => {
  const html = await (await request.get(outside)).text();
  expect(html).toContain('property="og:title" content="Backyard Movie Night"');
  for (const secret of ['Example Lane', 'Popcorn', 'Rossi', 'Sasha']) expect(html).not.toContain(secret);
  await page.goto(outside);
  await expect(page.getByText('Open the link your host sent you.')).toBeVisible();
  await page.goto(`${outside}#not-a-real-key-at-all`);
  await expect(page.getByText('This link doesn’t work.')).toBeVisible();
});

test('no request has a key in its address', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', request => urls.push(request.url().split('#')[0]!, request.headers()['referer'] ?? ''));
  await page.goto(link);
  await page.getByRole('button', { name: 'Maybe' }).click();
  await page.getByRole('link', { name: 'All your parties' }).click();
  await expect(page.getByRole('heading', { name: 'Your parties' })).toBeVisible();
  const { start_url } = await (await page.request.get('/home.webmanifest')).json();
  for (const key of [link, start_url as string].map(one => one.split('#')[1]!)) {
    expect(urls.filter(url => url.includes(key))).toEqual([]);
  }
});

test('a page left open can’t answer for whoever’s link came next', async ({ page, context, baseURL }) => {
  const [first, second] = script('demo-party', '--links', '2', '--url', baseURL!).split(/\s+/);
  await page.goto(first!);
  await expect(page.getByRole('button', { name: 'Going' })).toBeVisible();
  const other = await context.newPage();
  await other.goto(second!);
  await expect(other.getByText('Hi Bruno Marsh!')).toBeVisible();
  await page.getByRole('button', { name: 'Maybe' }).click();
  await expect(
    page.getByText('Another invite was opened in this browser. Open your invite link and try again.'),
  ).toBeVisible();
});

test('a bad link is a 404, and pages are never cached or indexed', async ({ request }) => {
  expect((await request.get('/p/nope')).status()).toBe(404);
  expect((await request.post('/key', { data: { key: 'nope' } })).status()).toBe(404);
  const headers = (await request.get(link)).headers();
  expect(headers['cache-control']).toBe('private, no-store');
  expect(headers['x-robots-tag']).toBe('noindex');
});

test('only a real push service can be subscribed', async ({ request }) => {
  const data = { subscription: { endpoint: 'https://evil.example/x', keys: { p256dh: 'a', auth: 'b' } } };
  expect((await request.post('/home/push', { data })).status()).toBe(401);
  await request.post('/key', { data: { key: link.split('#')[1] } });
  expect((await request.post('/home/push', { data })).status()).toBe(400);
});

test('health', async ({ request }) => {
  expect(await (await request.get('/health')).json()).toEqual({ ok: true });
});
