import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import {
  CommentRecord,
  DefectRecord,
  DefectListFilter,
  DefectListResult,
  DefectRepository,
  NewComment,
} from './defect.repository';
import { STATUSES, Status } from './workflow';

@Injectable()
export class PgDefectRepository implements DefectRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async findById(id: string): Promise<DefectRecord | null> {
    if (!UUID.test(id)) return null;
    const { rows } = await this.pool.query(
      'SELECT id, key, title, status, owner_id, owner_name, row_version FROM defects WHERE id = $1',
      [id],
    );
    const r = rows[0];
    return r
      ? {
          id: r.id,
          key: r.key,
          title: r.title,
          status: r.status,
          ownerId: r.owner_id,
          ownerName: r.owner_name,
          rowVersion: r.row_version,
        }
      : null;
  }

  async list(filter: DefectListFilter): Promise<DefectListResult> {
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (clause: (n: number) => string, value: unknown) => {
      params.push(value);
      where.push(clause(params.length));
    };
    if (filter.q) {
      add(
        (n) => `(d.title ILIKE $${n} OR d.description ILIKE $${n})`,
        `%${filter.q.replace(/[\\%_]/g, '\\$&')}%`,
      );
    }
    if (filter.status) add((n) => `d.status = $${n}`, filter.status);
    if (filter.componentId) {
      if (!UUID.test(filter.componentId)) return this.withoutRows();
      add((n) => `d.component_id = $${n}`, filter.componentId);
    }
    if (filter.ownerId) add((n) => `d.owner_id = $${n}`, filter.ownerId);
    if (filter.severity) add((n) => `d.severity = $${n}`, filter.severity);

    const [rows, counts, components, owners, severities] = await Promise.all([
      this.pool.query(
        `SELECT d.id, d.key, d.title, d.description, d.status, d.severity, d.component_id,
                c.name AS component_name, (c.status = 'retired') AS component_retired,
                d.owner_id, d.owner_name
           FROM defects d LEFT JOIN components c ON c.id = d.component_id
          ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
          ORDER BY d.created_at DESC, d.id`,
        params,
      ),
      this.pool.query('SELECT status, count(*)::int AS n FROM defects GROUP BY status'),
      this.pool.query("SELECT id, name, (status = 'retired') AS retired FROM components ORDER BY lower(name), id"),
      this.pool.query(
        'SELECT DISTINCT ON (owner_id) owner_id, owner_name FROM defects WHERE owner_id IS NOT NULL ORDER BY owner_id',
      ),
      this.pool.query('SELECT DISTINCT severity FROM defects WHERE severity IS NOT NULL ORDER BY severity'),
    ]);

    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
    for (const r of counts.rows) byStatus[r.status as Status] = r.n;
    return {
      defects: rows.rows.map((r) => ({
        id: r.id,
        key: r.key,
        title: r.title,
        description: r.description,
        status: r.status,
        severity: r.severity,
        componentId: r.component_id,
        componentName: r.component_name,
        componentRetired: r.component_retired ?? false,
        ownerId: r.owner_id,
        ownerName: r.owner_name,
      })),
      counts: { total: STATUSES.reduce((sum, s) => sum + byStatus[s], 0), byStatus },
      facets: {
        components: components.rows.map((r) => ({ id: r.id, name: r.name, retired: r.retired })),
        owners: owners.rows
          .map((r) => ({ id: r.owner_id, name: r.owner_name ?? r.owner_id }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        severities: severities.rows.map((r) => r.severity),
      },
    };
  }

  /** A malformed component id matches nothing; still return the whole-list counts and facets. */
  private async withoutRows(): Promise<DefectListResult> {
    const all = await this.list({});
    return { ...all, defects: [] };
  }

  async listComments(defectId: string): Promise<CommentRecord[]> {
    const { rows } = await this.pool.query(
      'SELECT id, author_id, author_name, body, created_at FROM defect_comments WHERE defect_id = $1 ORDER BY created_at, id',
      [defectId],
    );
    return rows.map((r) => ({
      id: r.id,
      authorId: r.author_id,
      authorName: r.author_name,
      body: r.body,
      createdAt: r.created_at,
    }));
  }

  async addComment(defectId: string, comment: NewComment): Promise<CommentRecord | null> {
    if (!(await this.findById(defectId))) return null;
    const { rows } = await this.pool.query(
      'INSERT INTO defect_comments (defect_id, author_id, author_name, body) VALUES ($1, $2, $3, $4) RETURNING id, author_id, author_name, body, created_at',
      [defectId, comment.authorId, comment.authorName, comment.body],
    );
    const r = rows[0];
    return {
      id: r.id,
      authorId: r.author_id,
      authorName: r.author_name,
      body: r.body,
      createdAt: r.created_at,
    };
  }

  async moveStatus(
    id: string,
    expectedVersion: number,
    to: Status,
    comment?: NewComment,
  ): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query(
        'UPDATE defects SET status = $3, row_version = row_version + 1, updated_at = now() WHERE id = $1 AND row_version = $2',
        [id, expectedVersion, to],
      );
      if (updated.rowCount === 0) {
        await client.query('ROLLBACK');
        return false;
      }
      if (comment) {
        await client.query(
          'INSERT INTO defect_comments (defect_id, author_id, author_name, body) VALUES ($1, $2, $3, $4)',
          [id, comment.authorId, comment.authorName, comment.body],
        );
      }
      await client.query('COMMIT');
      return true;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
