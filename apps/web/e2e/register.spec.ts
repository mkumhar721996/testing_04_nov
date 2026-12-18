import { test, expect, type Page } from '@playwright/test';

// The Core API is stubbed at the network edge; the API's own e2e covers the real database path.
async function fillValid(page: Page) {
  await page.getByLabel('First name').fill('Maya');
  await page.getByLabel('Last name').fill('Okafor');
  await page.getByLabel('Email', { exact: true }).fill('maya@company.com');
  await page.getByLabel('Re-enter email').fill('maya@company.com');
  await page.getByLabel('New password').fill('Password1');
  await page.getByLabel('Day').selectOption('7');
  await page.getByLabel('Month').selectOption('5');
  await page.getByLabel('Year').selectOption('1990');
  await page.getByLabel('Female').check();
  await page.getByLabel(/I agree to the/).check();
}

test('Register is reachable from the sign-in page and shows the sign-up form (AC1, AC6)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'Sign up' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Date of birth' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Gender' })).toBeVisible();
});

test('a valid registration lands on the sign-in page with a notice (AC13)', async ({ page }) => {
  await page.route('**/auth/register', (route) => route.fulfill({ status: 201, json: { id: 'p-1' } }));
  await page.goto('/register');
  await fillValid(page);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Your account has been created');
});

test('Create a Page asks a signed-out visitor to sign in and then opens the page (AC7, AC8)', async ({ page }) => {
  await page.route('**/auth/login', (route) =>
    route.fulfill({
      json: { token: 'fake-token', name: 'Sam Buyer', title: 'Buyer', role: 'buyer', expiresAt: null },
    }),
  );
  await page.goto('/register');
  await page.getByRole('link', { name: 'Create a Page' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email').fill('buyer@poc.example');
  await page.getByLabel('Password').fill('test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/pages\/new$/);
  await expect(page.getByRole('heading', { name: /Create a Page/ })).toBeVisible();
});
