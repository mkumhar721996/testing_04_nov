import { beforeEach, describe, expect, it } from 'vitest';
import { DefectListService } from './defect-list.service';
import { InMemoryDefectRepository } from './in-memory-defect.repository';

describe('DefectListService', () => {
  let repo: InMemoryDefectRepository;
  let svc: DefectListService;

  beforeEach(() => {
    repo = new InMemoryDefectRepository();
    svc = new DefectListService(repo);
  });

  describe('search (AC1, AC7, AC10)', () => {
    beforeEach(() => {
      repo.seed({ status: 'New', title: 'Login loop', description: '' });
      repo.seed({ status: 'Triaged', title: 'Typo', description: 'Users hit the login page' });
      repo.seed({ status: 'Triaged', title: 'Checkout total', description: 'coupon' });
    });

    it('matches title and description, case-insensitively', async () => {
      expect((await svc.list({ q: 'login' })).defects.map((d) => d.title).sort()).toEqual([
        'Login loop',
        'Typo',
      ]);
      expect((await svc.list({ q: 'LOGIN' })).defects).toHaveLength(2);
    });

    it('combines search with a filter', async () => {
      const r = await svc.list({ q: 'login', status: 'New' });
      expect(r.defects.map((d) => d.title)).toEqual(['Login loop']);
    });

    it('treats wildcards literally', async () => {
      repo.seed({ status: 'New', title: 'a_b', description: '' });
      repo.seed({ status: 'New', title: 'axb', description: '' });
      const r = await svc.list({ q: 'a_b' });
      expect(r.defects.map((d) => d.title)).toEqual(['a_b']);
      expect((await svc.list({ q: '%' })).defects).toHaveLength(0);
    });
  });

  describe('filters (AC2)', () => {
    const compA = '11111111-1111-1111-1111-111111111111';
    const compB = '22222222-2222-2222-2222-222222222222';
    beforeEach(() => {
      repo.seedComponent({ id: compA, name: 'Billing', retired: false });
      repo.seedComponent({ id: compB, name: 'Auth', retired: false });
      repo.seed({ status: 'New', componentId: compA, ownerId: 'u1', ownerName: 'Ann', severity: 'Major' });
      repo.seed({ status: 'Triaged', componentId: compB, severity: 'Major' });
      repo.seed({ status: 'Closed', componentId: compB, severity: 'Minor' });
    });

    it('filters by status', async () => {
      expect((await svc.list({ status: 'Triaged' })).defects).toHaveLength(1);
    });
    it('filters by component', async () => {
      const r = await svc.list({ componentId: compA });
      expect(r.defects).toHaveLength(1);
      expect(r.defects.every((d) => d.componentId === compA)).toBe(true);
    });
    it('filters by owner', async () => {
      expect((await svc.list({ ownerId: 'u1' })).defects).toHaveLength(1);
    });
    it('filters by severity', async () => {
      expect((await svc.list({ severity: 'Major' })).defects).toHaveLength(2);
    });
    it('ANDs filters and treats blank values as no filter', async () => {
      expect((await svc.list({ severity: 'Major', componentId: compB })).defects).toHaveLength(1);
      expect((await svc.list({ severity: '', status: ' ', q: '  ' })).defects).toHaveLength(3);
    });
    it('refuses invalid input with 400', async () => {
      await expect(svc.list({ status: 'Bogus' })).rejects.toMatchObject({ status: 400 });
      await expect(svc.list({ q: ['a', 'b'] })).rejects.toMatchObject({ status: 400 });
    });
  });

  it('counts the whole list regardless of filters (AC8, AC9)', async () => {
    for (let i = 0; i < 2; i++) repo.seed({ status: 'New' });
    for (let i = 0; i < 3; i++) repo.seed({ status: 'Triaged' });
    const r = await svc.list({});
    expect(r.counts.total).toBe(5);
    expect(r.counts.byStatus).toMatchObject({ New: 2, Triaged: 3, Closed: 0 });
    const f = await svc.list({ status: 'New' });
    expect(f.defects).toHaveLength(2);
    expect(f.counts.total).toBe(5);
  });

  it('lists active and retired components as facets (AC14, AC15)', async () => {
    const retiredId = '33333333-3333-3333-3333-333333333333';
    const activeId = '44444444-4444-4444-4444-444444444444';
    repo.seedComponent({ id: retiredId, name: 'Legacy importer', retired: true });
    repo.seedComponent({ id: activeId, name: 'Billing', retired: false });
    repo.seed({ status: 'New', componentId: retiredId });
    const { facets, defects } = await svc.list({});
    expect(facets.components).toContainEqual({ id: retiredId, name: 'Legacy importer', retired: true });
    expect(facets.components).toContainEqual({ id: activeId, name: 'Billing', retired: false });
    expect(defects[0]).toMatchObject({ componentName: 'Legacy importer', componentRetired: true });
  });

  it('lists owners and severities present in the data', async () => {
    repo.seed({ status: 'New', ownerId: 'u1', ownerName: 'Ann', severity: 'Major' });
    repo.seed({ status: 'New' });
    const { facets } = await svc.list({});
    expect(facets.owners).toEqual([{ id: 'u1', name: 'Ann' }]);
    expect(facets.severities).toEqual(['Major']);
  });
});
