import { expect, test } from '@playwright/test';
import { Pool } from 'pg';

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/core_api',
});

const valid = {
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@company.com',
  emailConfirmation: 'jane@company.com',
  password: 'Password1',
  dateOfBirth: '1990-05-17',
  gender: 'female',
  termsAccepted: true,
};

const count = async () =>
  Number((await pool.query('SELECT count(*) FROM user_profiles')).rows[0].count);

// The per-IP throttle allows 10 attempts per 10 minutes and every request here comes from
// localhost, so this file keeps to 9 requests in total.
test.beforeEach(() => pool.query('DELETE FROM user_profiles'));
test.afterAll(() => pool.end());

test('a valid registration creates one profile row with no password', async ({ request }) => {
  const res = await request.post('/auth/register', { data: valid });
  expect(res.status()).toBe(201);
  expect((await res.json()).id).toBeTruthy();
  const rows = (await pool.query('SELECT * FROM user_profiles')).rows;
  expect(rows).toHaveLength(1);
  expect(rows[0].terms_accepted_at).not.toBeNull();
  expect(Object.keys(rows[0]).some((c) => /password/i.test(c))).toBe(false);
});

test('an address that is already registered is refused with 409, whatever its case', async ({
  request,
}) => {
  expect((await request.post('/auth/register', { data: valid })).status()).toBe(201);
  const second = await request.post('/auth/register', {
    data: { ...valid, email: 'Jane@Company.com', emailConfirmation: 'Jane@Company.com' },
  });
  expect(second.status()).toBe(409);
  expect((await second.json()).errors.email).toContain('already in use');
  expect(await count()).toBe(1);
});

test('a weak password gives 422 and no row', async ({ request }) => {
  const res = await request.post('/auth/register', { data: { ...valid, password: 'weak' } });
  expect(res.status()).toBe(422);
  expect((await res.json()).errors.password).toBe('Password must be at least 8 characters.');
  expect(await count()).toBe(0);
});

test('mismatched email confirmation gives 422 and no row', async ({ request }) => {
  const res = await request.post('/auth/register', {
    data: { ...valid, emailConfirmation: 'other@x.com' },
  });
  expect(res.status()).toBe(422);
  expect((await res.json()).errors.emailConfirmation).toContain("don't match");
  expect(await count()).toBe(0);
});

test('an empty required field gives 422 and no row', async ({ request }) => {
  const res = await request.post('/auth/register', { data: { ...valid, firstName: '' } });
  expect(res.status()).toBe(422);
  expect((await res.json()).errors.firstName).toBe('Enter your first name.');
  expect(await count()).toBe(0);
});
