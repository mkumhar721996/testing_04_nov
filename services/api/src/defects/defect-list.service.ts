import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  DEFECT_REPOSITORY,
  DefectListFilter,
  DefectListResult,
  DefectRepository,
} from './defect.repository';
import { STATUSES, Status } from './workflow';

@Injectable()
export class DefectListService {
  constructor(@Inject(DEFECT_REPOSITORY) private readonly repo: DefectRepository) {}

  async list(query: Record<string, unknown>): Promise<DefectListResult> {
    const text = (name: string): string | undefined => {
      const v = query[name];
      if (v === undefined) return undefined;
      if (typeof v !== 'string') throw new BadRequestException(`"${name}" must be text.`);
      return v.trim() || undefined;
    };
    const status = text('status');
    if (status !== undefined && !(STATUSES as readonly string[]).includes(status))
      throw new BadRequestException('"status" must be a known status.');
    const filter: DefectListFilter = {
      q: text('q'),
      status: status as Status | undefined,
      componentId: text('componentId'),
      ownerId: text('ownerId'),
      severity: text('severity'),
    };
    return this.repo.list(filter);
  }
}
