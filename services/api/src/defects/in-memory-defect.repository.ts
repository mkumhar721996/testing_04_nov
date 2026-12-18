import { randomUUID } from 'node:crypto';
import {
  CommentRecord,
  DefectListFilter,
  DefectListItem,
  DefectListResult,
  DefectRecord,
  DefectRepository,
  NewComment,
} from './defect.repository';
import { STATUSES, Status } from './workflow';

/** Test double for DefectRepository, with the same version-check semantics as Postgres. */
export class InMemoryDefectRepository implements DefectRepository {
  private defects = new Map<string, DefectRecord>();
  private extras = new Map<string, DefectExtras>();
  private components = new Map<string, { id: string; name: string; retired: boolean }>();
  private comments = new Map<string, CommentRecord[]>();

  seedComponent(component: { id: string; name: string; retired: boolean }) {
    this.components.set(component.id, component);
  }

  seed(defect: Partial<DefectRecord> & Partial<DefectExtras> & { status: Status }): DefectRecord {
    const { description, componentId, severity, ...base } = defect;
    const record: DefectRecord = {
      id: randomUUID(),
      key: 'DEF-1',
      title: 'Sample defect',
      ownerId: null,
      ownerName: null,
      rowVersion: 1,
      ...base,
    };
    this.defects.set(record.id, record);
    this.extras.set(record.id, {
      description: description ?? '',
      componentId: componentId ?? null,
      severity: severity ?? null,
    });
    return record;
  }

  async list(filter: DefectListFilter): Promise<DefectListResult> {
    const q = filter.q?.toLowerCase();
    const all: DefectListItem[] = [...this.defects.values()].map((d) => {
      const x = this.extras.get(d.id)!;
      const c = x.componentId ? this.components.get(x.componentId) : undefined;
      return {
        id: d.id,
        key: d.key,
        title: d.title,
        description: x.description,
        status: d.status,
        severity: x.severity,
        componentId: x.componentId,
        componentName: c?.name ?? null,
        componentRetired: c?.retired ?? false,
        ownerId: d.ownerId,
        ownerName: d.ownerName,
      };
    });
    const defects = all.filter(
      (d) =>
        (!q || d.title.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)) &&
        (!filter.status || d.status === filter.status) &&
        (!filter.componentId || d.componentId === filter.componentId) &&
        (!filter.ownerId || d.ownerId === filter.ownerId) &&
        (!filter.severity || d.severity === filter.severity),
    );
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
    for (const d of all) byStatus[d.status] += 1;
    const owners = new Map<string, string>();
    for (const d of all) if (d.ownerId) owners.set(d.ownerId, d.ownerName ?? d.ownerId);
    return {
      defects,
      counts: { total: all.length, byStatus },
      facets: {
        components: [...this.components.values()].sort((a, b) => a.name.localeCompare(b.name)),
        owners: [...owners].map(([id, name]) => ({ id, name })),
        severities: [...new Set(all.flatMap((d) => (d.severity ? [d.severity] : [])))].sort(),
      },
    };
  }

  async findById(id: string) {
    const d = this.defects.get(id);
    return d ? { ...d } : null;
  }

  async listComments(defectId: string) {
    return [...(this.comments.get(defectId) ?? [])];
  }

  async addComment(defectId: string, comment: NewComment) {
    if (!this.defects.has(defectId)) return null;
    const record = { id: randomUUID(), createdAt: new Date(), ...comment };
    this.comments.set(defectId, [...(this.comments.get(defectId) ?? []), record]);
    return record;
  }

  async moveStatus(id: string, expectedVersion: number, to: Status, comment?: NewComment) {
    const d = this.defects.get(id);
    if (!d || d.rowVersion !== expectedVersion) return false;
    d.status = to;
    d.rowVersion += 1;
    if (comment) {
      const list = this.comments.get(id) ?? [];
      list.push({ id: randomUUID(), createdAt: new Date(), ...comment });
      this.comments.set(id, list);
    }
    return true;
  }
}

interface DefectExtras {
  description: string;
  componentId: string | null;
  severity: string | null;
}
