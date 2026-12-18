import { expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { migrate } from '../../src/database/migrate';

// Needs a real Postgres (DATABASE_URL) and the API started with AUTH_DEV_ACTOR=true.
const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/core_api',
});
const run = `DL-${Date.now()}`;
const lead = { Authorization: 'Bearer lead-token' };

test.beforeAll(async () => {
  await migrate(pool);
});
test.afterAll(async () => {
  await pool.query('DELETE FROM defects WHERE key LIKE $1', [`${run}%`]);
  await pool.query('DELETE FROM components WHERE name LIKE $1', [`${run}%`]);
  await pool.end();
});

let n = 0;
async function defect(f: {
  title: string;
  status?: string;
  description?: string;
  componentId?: string;
  severity?: string;
  ownerId?: string;
}): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO defects (key, title, status, description, component_id, severity, owner_id, owner_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $7) RETURNING id`,
    [
      `${run}-${n++}`,
      f.title,
      f.status ?? 'New',
      f.description ?? '',
      f.componentId ?? null,
      f.severity ?? null,
      f.ownerId ?? null,
    ],
  );
  return rows[0].id;
}

async function component(name: string, status = 'active'): Promise<string> {
  const { rows } = await pool.query(
    'INSERT INTO components (name, status) VALUES ($1, $2) RETURNING id',
    [`${run} ${name}`, status],
  );
  return rows[0].id;
}

const titles = (body: { defects: { title: string }[] }) => body.defects.map((d) => d.title).sort();

test('search matches title and description; filters AND together (AC1, AC2, AC7, AC10)', async ({
  request,
}) => {
  const comp = await component('Auth');
  await defect({ title: `${run} Login loop`, status: 'New', severity: 'Major', componentId: comp });
  await defect({ title: `${run} Typo`, status: 'Triaged', description: 'hits the login page' });
  await defect({ title: `${run} Checkout`, status: 'Triaged', ownerId: 'u-e2e' });

  const login = await (await request.get('/defects?q=LOGIN', { headers: lead })).json();
  expect(titles(login).filter((t) => t.startsWith(run))).toEqual([`${run} Login loop`, `${run} Typo`]);

  const both = await (await request.get('/defects?q=login&status=New', { headers: lead })).json();
  expect(titles(both).filter((t) => t.startsWith(run))).toEqual([`${run} Login loop`]);

  const byComp = await (await request.get(`/defects?componentId=${comp}`, { headers: lead })).json();
  expect(titles(byComp)).toEqual([`${run} Login loop`]);
  const byOwner = await (await request.get('/defects?ownerId=u-e2e', { headers: lead })).json();
  expect(titles(byOwner)).toEqual([`${run} Checkout`]);
  const bySev = await (await request.get('/defects?severity=Major&q=' + run, { headers: lead })).json();
  expect(titles(bySev)).toEqual([`${run} Login loop`]);
  expect((await request.get('/defects?status=Bogus', { headers: lead })).status()).toBe(400);
});

test('wildcards in the search are literal', async ({ request }) => {
  await defect({ title: `${run} 100% done` });
  await defect({ title: `${run} 100 x done` });
  const r = await (await request.get('/defects?q=100%25%20done', { headers: lead })).json();
  expect(titles(r)).toEqual([`${run} 100% done`]);
});

test('counts cover the whole list and ignore filters (AC8, AC9)', async ({ request }) => {
  await defect({ title: `${run} c1`, status: 'Closed' });
  const all = await (await request.get('/defects', { headers: lead })).json();
  const filtered = await (await request.get('/defects?status=Closed&q=zzz-none', { headers: lead })).json();
  expect(filtered.defects).toEqual([]);
  expect(filtered.counts).toEqual(all.counts);
  const sum = Object.values(all.counts.byStatus as Record<string, number>).reduce((a, b) => a + b, 0);
  expect(all.counts.total).toBe(sum);
});

test('retired and active components are listed as facets (AC14, AC15)', async ({ request }) => {
  const retired = await component('Legacy importer', 'retired');
  const active = await component('Billing');
  await defect({ title: `${run} old`, componentId: retired });
  const { facets, defects } = await (await request.get('/defects', { headers: lead })).json();
  expect(facets.components).toContainEqual({ id: retired, name: `${run} Legacy importer`, retired: true });
  expect(facets.components).toContainEqual({ id: active, name: `${run} Billing`, retired: false });
  const old = defects.find((d: { title: string }) => d.title === `${run} old`);
  expect(old).toMatchObject({ componentRetired: true });
});

test('a defect with only key and title still lists; migration is idempotent', async ({ request }) => {
  const { rows } = await pool.query("INSERT INTO defects (key, title) VALUES ($1, 'bare') RETURNING id", [
    `${run}-bare`,
  ]);
  const r = await (await request.get(`/defects?q=bare`, { headers: lead })).json();
  expect(r.defects.find((d: { id: string }) => d.id === rows[0].id)).toMatchObject({
    description: '',
    componentId: null,
    severity: null,
  });
  expect(await migrate(pool)).toEqual([]);
});

test('10 concurrent searches finish within 2 seconds over 500 defects (AC17)', async ({ request }) => {
  await pool.query(
    `INSERT INTO defects (key, title, description, status)
     SELECT $1 || '-bulk-' || g, 'Bulk defect ' || g, CASE WHEN g % 5 = 0 THEN 'login' ELSE '' END, 'New'
       FROM generate_series(1, 500) g`,
    [run],
  );
  const timings = await Promise.all(
    Array.from({ length: 10 }, async () => {
      const t = Date.now();
      const res = await request.get('/defects?q=login&status=New', { headers: lead });
      expect(res.status()).toBe(200);
      await res.json();
      return Date.now() - t;
    }),
  );
  for (const ms of timings) expect(ms).toBeLessThan(2000);
});
