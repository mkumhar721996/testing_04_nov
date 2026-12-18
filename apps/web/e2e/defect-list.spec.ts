import { test, expect } from '@playwright/test';

// The Core API is stubbed at the network edge, like defect-status.spec.ts; the API's own e2e
// covers the real Postgres path.
const defect = (id: string, title: string, status: string) => ({
  id,
  key: `D-${id}`,
  title,
  description: '',
  status,
  severity: 'Major',
  componentId: null,
  componentName: null,
  componentRetired: false,
  ownerId: null,
  ownerName: null,
});

const all = [
  defect('d-1', 'Login loop on Safari', 'New'),
  defect('d-2', 'Checkout total wrong', 'Triaged'),
];

const body = (defects: unknown[]) => ({
  defects,
  counts: {
    total: 2,
    byStatus: { New: 1, Triaged: 1, 'In progress': 0, Resolved: 0, Verified: 0, Closed: 0, Rejected: 0 },
  },
  facets: { components: [], owners: [], severities: ['Major'] },
});

test('search, filter, clear and open a defect', async ({ page }) => {
  await page.route('**/defects?*', (route) => route.fulfill({ json: body(all) }));
  await page.route('**/defects', (route) => route.fulfill({ json: body(all) }));
  await page.route('**/defects?q=login*', (route) => route.fulfill({ json: body([all[0]]) }));
  await page.route('**/defects/d-1', (route) =>
    route.fulfill({
      json: { ...all[0], rowVersion: 1, comments: [], availableMoves: [], viewerName: 'Lead' },
    }),
  );

  await page.goto('/items');
  await expect(page.getByText('Checkout total wrong')).toBeVisible();

  await page.getByLabel('Search defects').fill('login');
  await expect(page.getByText('Checkout total wrong')).toBeHidden();
  await expect(page.getByText('Login loop on Safari')).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('Checkout total wrong')).toBeVisible();

  await page.getByText('Login loop on Safari').click();
  await expect(page).toHaveURL(/\/items\/d-1$/);
});

test('a failed load shows the alert and Try again lists defects', async ({ page }) => {
  let calls = 0;
  await page.route('**/defects**', (route) =>
    ++calls === 1 ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: body(all) }),
  );
  await page.goto('/items');
  await expect(page.getByRole('alert')).toContainText('The defects could not be loaded');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Login loop on Safari')).toBeVisible();
});
