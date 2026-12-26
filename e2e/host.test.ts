import { expect, type Page, test } from '@playwright/test';
import { script } from './script';

/** A phone's passkey storage, made up by the browser. */
async function passkeys(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  });
}

test('strangers are sent to sign in', async ({ page }) => {
  await page.goto('/host/people');
  await expect(page).toHaveURL('/sign-in?next=%2Fhost%2Fpeople');
  await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toBeVisible();
});

test('a host gets in, throws a party, and hears from a guest', async ({ page, browser, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // The database is kept between runs, so nobody here can have been in an earlier one.
  const digits = String(Date.now()).slice(-7);
  const run = digits.replace(/\d/g, digit => 'abcdefghij'[Number(digit)]!);
  const host = `Robin ${run}`;
  const guest = `Fern ${run}`;
  const link = script('add-host', host, '--url', baseURL!);
  await passkeys(page);

  // The one-time link, a passkey, and in.
  await page.goto(link);
  await page.getByRole('button', { name: 'Make a passkey' }).click();
  await expect(page.getByRole('heading', { name: 'Parties', level: 1 })).toBeVisible();

  // Out, back in with the passkey, and the link is spent.
  await page.goto('/host/settings');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(page.getByRole('heading', { name: 'Parties', level: 1 })).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'This link is used up' })).toBeVisible();

  // A party on the 15th of next month.
  // The date picker only works once the scripts run.
  await page.goto('/host/new', { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: 'What’s it called?' }).fill('Porch Supper');
  await page.getByRole('button', { name: /Date/ }).click();
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: /^15 / }).click();
  await page.getByRole('radio', { name: 'Lemonade' }).check();
  await page.getByRole('switch', { name: 'A list of what to bring' }).check();
  await page.getByRole('button', { name: 'Create party' }).click();

  await expect(page.getByRole('heading', { name: 'Invite people' })).toBeVisible();
  await page.getByRole('textbox', { name: 'New people' }).fill(`${guest}, 415${digits}, ${run}@mail.example`);
  await page.getByRole('button', { name: 'Add to the guest list' }).click();

  await expect(page.getByRole('heading', { name: 'Porch Supper' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'No answer (1)' })).toBeChecked();
  const text = page.getByRole('link', { name: 'Text' });
  const sms = decodeURIComponent((await text.getAttribute('href'))!);
  expect(sms).toContain(`sms:+1415${digits}?&body=Hi Fern! You’re invited to Porch Supper,`);
  const invite = /http\S+\/i\/\S+/.exec(sms)![0];

  // Copying is one way to reach a guest; answering for them is another.
  const phone = await browser.newPage();
  await phone.goto(invite);
  await expect(phone.getByText(`Hi ${guest}! ${host} invited you to`)).toBeVisible();

  await page.getByRole('link', { name: guest }).click();
  await page.getByText('Going', { exact: true }).click();
  await page.getByRole('button', { name: 'Save their answer' }).click();
  await expect(page.getByText('Saved. They can still change it.')).toBeVisible();
  await phone.reload();
  await expect(phone.getByText(`${host} answered for you.`)).toBeVisible();

  // A message shows on the guest's page, and the host sees who has no notifications.
  await page.goto(page.url().replace(/\/guests\/.*/, '/messages'));
  await page.getByRole('textbox', { name: 'Message' }).fill('Bring a sweater');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/1 without notifications|1 on the way/)).toBeVisible();
  await phone.reload();
  await expect(phone.getByText('Bring a sweater')).toBeVisible();

  // What the host asks for, the guest can bring.
  await page.goto(page.url().replace(/\/messages.*/, '/page'));
  await page.getByRole('textbox', { name: 'Something you need' }).fill('Ice x2');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('button', { name: 'Remove Ice' })).toBeVisible();
  await phone.reload();
  await phone.getByRole('button', { name: 'Bring Ice' }).click();
  await expect(phone.getByText(`${guest}. 1 more needed`)).toBeVisible();

  // And the list of parties adds it all up.
  await page.goto('/host');
  await expect(page.getByText('1 going, 0 maybe, 0 to hear from')).toBeVisible();
  expect(errors).toEqual([]);
});
