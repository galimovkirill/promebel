import { Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
import { StatisticsDto, StatisticsQueryDto } from './statistics.dto';
import { StatisticsService } from './statistics.service';

@ApiTags('statistics')
@ApiCookieAuth('session')
@Controller('statistics')
@UseGuards(SessionGuard, RolesGuard)
export class StatisticsController {
  constructor(
    @Inject(StatisticsService) private readonly statistics: StatisticsService,
  ) {}

  @Get()
  @Roles('admin', 'designer')
  @ApiOkResponse({ type: StatisticsDto })
  get(
    @Query() query: StatisticsQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const designerId =
      request.currentUser.role === 'designer'
        ? request.currentUser.id.toString()
        : undefined;
    return this.statistics.get(
      designerId ? { ...query, createdById: designerId } : query,
      designerId,
    );
  }
}
