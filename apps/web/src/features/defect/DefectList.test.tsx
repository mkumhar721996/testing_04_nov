import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DefectListItem, DefectListResult } from '../../api/defects';
import { listDefects } from '../../api/defects';
import { DefectList } from './DefectList';

vi.mock('../../api/defects', () => ({ listDefects: vi.fn() }));
const mocked = vi.mocked(listDefects);

const item = (over: Partial<DefectListItem>): DefectListItem => ({
  id: 'd-1',
  key: 'D-101',
  title: 'Login loop on Safari',
  description: 'Signing in sends people back',
  status: 'New',
  severity: 'Major',
  componentId: 'c-1',
  componentName: 'Sign-in',
  componentRetired: false,
  ownerId: 'u-1',
  ownerName: 'Tomas Lindqvist',
  ...over,
});

const login = item({});
const checkout = item({
  id: 'd-2',
  key: 'D-103',
  title: 'Checkout total wrong after coupon',
  status: 'Triaged',
  severity: 'Critical',
  componentId: 'c-2',
  componentName: 'Checkout',
  ownerId: 'u-2',
  ownerName: 'Priya Kowalski',
});

const result = (defects: DefectListItem[], over: Partial<DefectListResult> = {}): DefectListResult => ({
  defects,
  counts: {
    total: 5,
    byStatus: { New: 2, Triaged: 3, 'In progress': 0, Resolved: 0, Verified: 0, Closed: 0, Rejected: 0 },
  },
  facets: {
    components: [
      { id: 'c-1', name: 'Sign-in', retired: false },
      { id: 'c-2', name: 'Checkout', retired: false },
      { id: 'c-3', name: 'Legacy importer', retired: true },
    ],
    owners: [
      { id: 'u-1', name: 'Tomas Lindqvist' },
      { id: 'u-2', name: 'Priya Kowalski' },
    ],
    severities: ['Critical', 'Major'],
  },
  ...over,
});

const blank = { q: '', status: '', componentId: '', ownerId: '', severity: '' };
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('DefectList', () => {
  beforeEach(() => {
    mocked.mockReset();
    mocked.mockResolvedValue(result([login, checkout]));
  });
  afterEach(() => vi.clearAllMocks());

  it('shows a loading state, then the rows', async () => {
    render(<DefectList />);
    expect(screen.getByRole('status', { name: 'Loading defects' })).toBeInTheDocument();
    expect(await screen.findByText('Login loop on Safari')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading defects' })).not.toBeInTheDocument();
    expect(mocked).toHaveBeenCalledWith(blank);
  });

  it('searches on the server and lists the matches (AC1, AC7, AC10)', async () => {
    render(<DefectList />);
    await screen.findByText('Login loop on Safari');
    mocked.mockResolvedValue(result([login]));
    change('Search defects', 'login');
    await waitFor(() => expect(mocked).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'login' })));
    await waitFor(() =>
      expect(screen.queryByText('Checkout total wrong after coupon')).not.toBeInTheDocument(),
    );
    change('Status', 'New');
    await waitFor(() =>
      expect(mocked).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'login', status: 'New' })),
    );
    expect(screen.getByText('Login loop on Safari')).toBeInTheDocument();
  });

  it.each([
    ['Status', 'Triaged', 'status'],
    ['Component', 'c-2', 'componentId'],
    ['Owner', 'u-2', 'ownerId'],
    ['Severity', 'Critical', 'severity'],
  ])('filters by %s (AC2)', async (label, value, field) => {
    render(<DefectList />);
    await screen.findByText('Login loop on Safari');
    mocked.mockResolvedValue(result([checkout]));
    change(label, value);
    await waitFor(() => expect(mocked).toHaveBeenLastCalledWith({ ...blank, [field]: value }));
    expect(await screen.findByText('Checkout total wrong after coupon')).toBeInTheDocument();
    expect(screen.queryByText('Login loop on Safari')).not.toBeInTheDocument();
  });

  it('clears the search and filters (AC3)', async () => {
    render(<DefectList />);
    await screen.findByText('Login loop on Safari');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    change('Status', 'New');
    change('Search defects', 'login');
    fireEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(mocked).toHaveBeenLastCalledWith(blank));
    expect(screen.getByLabelText('Status')).toHaveValue('');
    expect(screen.getByLabelText('Search defects')).toHaveValue('');
    expect(await screen.findByText('Checkout total wrong after coupon')).toBeInTheDocument();
  });

  it('shows the empty state with Clear filters (AC4, AC11)', async () => {
    render(<DefectList />);
    await screen.findByText('Login loop on Safari');
    mocked.mockResolvedValue(result([]));
    change('Search defects', 'zzz');
    expect(await screen.findByText('No defects match these filters')).toBeInTheDocument();
    const empty = screen.getByText('No defects match these filters').closest('.empty-state') as HTMLElement;
    expect(within(empty).getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });

  it('shows a load error and recovers on Try again (AC5, AC12, AC13)', async () => {
    mocked.mockRejectedValueOnce(new Error('failed'));
    render(<DefectList />);
    expect(await screen.findByRole('alert')).toHaveTextContent('The defects could not be loaded');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Login loop on Safari')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('opens the defect from its row (AC6)', async () => {
    const onOpen = vi.fn();
    render(<DefectList onOpen={onOpen} />);
    fireEvent.click(await screen.findByText('Login loop on Safari'));
    expect(onOpen).toHaveBeenCalledWith('d-1');
    expect(screen.getByRole('link', { name: 'Login loop on Safari' })).toHaveAttribute('href', '/items/d-1');
  });

  it('shows whole-list counts that stay after a filter (AC8, AC9)', async () => {
    render(<DefectList />);
    await screen.findByText('Login loop on Safari');
    const group = screen.getByRole('group', { name: 'Defect counts' });
    const tile = (name: string) => within(group).getByText(name).closest('.count-tile') as HTMLElement;
    expect(tile('Total defects')).toHaveTextContent('5');
    expect(tile('New')).toHaveTextContent('2');
    expect(tile('Triaged')).toHaveTextContent('3');
    mocked.mockResolvedValue(result([login]));
    change('Status', 'New');
    await waitFor(() => expect(screen.queryByText('Checkout total wrong after coupon')).not.toBeInTheDocument());
    expect(tile('Total defects')).toHaveTextContent('5');
  });

  it('marks retired components and lists active ones (AC14, AC15)', async () => {
    render(<DefectList />);
    await screen.findByText('Login loop on Safari');
    expect(screen.getByRole('option', { name: 'Legacy importer (retired)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Sign-in' })).toBeInTheDocument();
  });

  it('never lets a slow earlier response overwrite a later one', async () => {
    let resolveFirst!: (r: DefectListResult) => void;
    mocked.mockReset();
    mocked.mockReturnValueOnce(new Promise((r) => (resolveFirst = r)));
    mocked.mockResolvedValueOnce(result([checkout]));
    render(<DefectList />);
    change('Search defects', 'coupon');
    expect(await screen.findByText('Checkout total wrong after coupon')).toBeInTheDocument();
    resolveFirst(result([login, checkout]));
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByText('Login loop on Safari')).not.toBeInTheDocument();
  });
});
