import { Status } from './workflow';

export const DEFECT_REPOSITORY = 'DEFECT_REPOSITORY';

export interface DefectRecord {
  id: string;
  key: string;
  title: string;
  status: Status;
  ownerId: string | null;
  ownerName: string | null;
  rowVersion: number;
}

export interface DefectListFilter {
  q?: string;
  status?: Status;
  componentId?: string;
  ownerId?: string;
  severity?: string;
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
  /** Whole-list counts: they ignore the search and filters. */
  counts: { total: number; byStatus: Record<Status, number> };
  facets: {
    components: { id: string; name: string; retired: boolean }[];
    owners: { id: string; name: string }[];
    severities: string[];
  };
}

export interface CommentRecord {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: Date;
}

export interface NewComment {
  authorId: string;
  authorName: string;
  body: string;
}

export interface DefectRepository {
  findById(id: string): Promise<DefectRecord | null>;
  /** Filters are ANDed; `q` is a case-insensitive substring match on title and description. */
  list(filter: DefectListFilter): Promise<DefectListResult>;
  listComments(defectId: string): Promise<CommentRecord[]>;
  /** Plain insert of a standalone comment; null when the defect does not exist. */
  addComment(defectId: string, comment: NewComment): Promise<CommentRecord | null>;
  /**
   * Atomic: updates status only if row_version still equals `expectedVersion`, bumps it, and
   * inserts the comment (when given) in the SAME transaction. Returns false when the version
   * had changed.
   */
  moveStatus(
    id: string,
    expectedVersion: number,
    to: Status,
    comment?: NewComment,
  ): Promise<boolean>;
}
