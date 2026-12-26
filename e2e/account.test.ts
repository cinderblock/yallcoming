import { expect, test } from '@playwright/test';
import { passkeys } from './passkeys';
import { script } from './script';

test('a guest’s parties stay in the browser, until an account takes them along', async ({ page, browser, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const party = () => script('demo-party', '--url', baseURL!);
  const [first, second, third] = [party(), party(), party()];
  const parties = (on: typeof page) => on.getByRole('link', { name: 'Backyard Movie Night' });
  const phoneKeys = await passkeys(page);

  // Two links, two parties, and nothing about it anywhere else.
  await page.goto(first);
  await expect(page.getByText('Hi Ada Marsh!')).toBeVisible();
  await page.goto(second);
  await expect(page.getByText('Hi Ada Marsh!')).toBeVisible();
  await page.goto('/home');
  await expect(parties(page)).toHaveCount(2);

  const context = await browser.newContext();
  const laptop = await context.newPage();
  const laptopKeys = await passkeys(laptop);
  await laptop.goto('/home');
  await expect(laptop.getByText('Got an invite?')).toBeVisible();
  await expect(laptop.getByRole('button', { name: 'Make an account' })).toBeHidden();

  // An account, and the laptop has them too.
  await page.getByRole('button', { name: 'Make an account' }).click();
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
  await phoneKeys.copyTo(laptopKeys);
  await laptop.getByRole('button', { name: 'Sign in' }).click();
  await expect(parties(laptop)).toHaveCount(2);
  await parties(laptop).first().click();
  await expect(laptop.getByText('Hi Ada Marsh!')).toBeVisible();

  // It works both ways from here on.
  await laptop.goto(third);
  await expect(laptop.getByText('Hi Ada Marsh!')).toBeVisible();
  await page.reload();
  await expect(parties(page)).toHaveCount(3);

  // None of this makes anyone a host.
  await laptop.goto('/host');
  await expect(laptop).toHaveURL('/sign-in?next=%2Fhost');
  await laptop.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(laptop.getByText('That passkey isn’t for hosting here.')).toBeVisible();

  // Signing out leaves nothing behind.
  await laptop.goto('/home');
  await laptop.getByRole('button', { name: 'Sign out' }).click();
  await laptop.getByRole('button', { name: 'Sign out' }).click();
  await expect(laptop.getByText('Got an invite?')).toBeVisible();
  await expect(parties(laptop)).toHaveCount(0);

  // Deleting the account leaves the parties in this browser only.
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('button', { name: 'Make an account' })).toBeVisible();
  await expect(parties(page)).toHaveCount(3);
  await laptop.getByRole('button', { name: 'Sign in' }).click();
  await expect(laptop.getByText('That passkey isn’t for your parties here.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('without an invite there is no account to make', async ({ request }) => {
  expect((await request.get('/home/auth/passkey/generate-register-options')).status()).toBe(400);
});
