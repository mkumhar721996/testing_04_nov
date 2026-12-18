import { apiFetch } from "./http";

export type Status =
  | 'New'
  | 'Triaged'
  | 'In progress'
  | 'Resolved'
  | 'Verified'
  | 'Closed'
  | 'Rejected';

export interface StatusMove {
  to: Status;
  label: string;
  requiresReason: boolean;
}

export interface DefectComment {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface DefectDetail {
  id: string;
  key: string;
  title: string;
  status: Status;
  rowVersion: number;
  ownerId: string | null;
  ownerName: string | null;
  comments: DefectComment[];
  availableMoves: StatusMove[];
  viewerName: string;
}

export type MoveResult =
  | { kind: 'ok'; defect: DefectDetail }
  | { kind: 'conflict'; defect: DefectDetail }
  | { kind: 'forbidden' }
  | { kind: 'invalid'; message: string }
  | { kind: 'error' };

const base = (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? '/';
const url = (path: string) => `${base.replace(/\/$/, '')}${path}`;

export async function getDefect(id: string): Promise<DefectDetail> {
  const res = await apiFetch(url(`/defects/${encodeURIComponent(id)}`));
  if (!res.ok) throw new Error(res.status === 404 ? 'not-found' : 'failed');
  return res.json();
}

export type CommentResult =
  | { kind: 'ok'; defect: DefectDetail }
  | { kind: 'invalid'; message: string }
  | { kind: 'error' };

export async function postComment(id: string, text: string): Promise<CommentResult> {
  try {
    const res = await fetch(url(`/defects/${encodeURIComponent(id)}/comments`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (res.ok) return { kind: 'ok', defect: await res.json() };
    if (res.status === 400) return { kind: 'invalid', message: (await res.json()).message };
    return { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}

export async function postMove(
  id: string,
  body: { to: Status; expectedVersion: number; reason?: string },
): Promise<MoveResult> {
  try {
    const res = await apiFetch(url(`/defects/${encodeURIComponent(id)}/status-moves`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return { kind: 'ok', defect: await res.json() };
    if (res.status === 409) return { kind: 'conflict', defect: (await res.json()).defect };
    if (res.status === 403) return { kind: 'forbidden' };
    if (res.status === 400) return { kind: 'invalid', message: (await res.json()).message };
    return { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}

export interface DefectListItem {
  id: string;
  key: string;
  title: string;
  description: string;
  status: Status;
  severity: string | null;
  componentId: string | null;
  componentName: string | null;
  componentRetired: boolean;
  ownerId: string | null;
  ownerName: string | null;
}

export interface DefectListResult {
  defects: DefectListItem[];
  counts: { total: number; byStatus: Record<Status, number> };
  facets: {
    components: { id: string; name: string; retired: boolean }[];
    owners: { id: string; name: string }[];
    severities: string[];
  };
}

export interface DefectListQuery {
  q: string;
  status: string;
  componentId: string;
  ownerId: string;
  severity: string;
}

export async function listDefects(query: DefectListQuery): Promise<DefectListResult> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value) params.set(name, value);
  const qs = params.toString();
  const res = await apiFetch(url(`/defects${qs ? `?${qs}` : ''}`));
  if (!res.ok) throw new Error('failed');
  return res.json();
}
