import { Module } from '@nestjs/common';
import { ActorGuard } from './current-actor';
import { DefectListService } from './defect-list.service';
import { DEFECT_REPOSITORY } from './defect.repository';
import { DefectsController } from './defects.controller';
import { PgDefectRepository } from './pg-defect.repository';
import { StatusMoveService } from './status-move.service';

@Module({
  controllers: [DefectsController],
  providers: [
    ActorGuard,
    StatusMoveService,
    DefectListService,
    { provide: DEFECT_REPOSITORY, useClass: PgDefectRepository },
  ],
})
export class DefectsModule {}
