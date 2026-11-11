import { Module } from '@nestjs/common';
import { MattressesController } from './mattresses.controller';
import { MattressesService } from './mattresses.service';
import { SessionGuard, RolesGuard } from '../auth/session.guard';
@Module({
  controllers: [MattressesController],
  providers: [MattressesService, SessionGuard, RolesGuard],
})
export class MattressesModule {}
