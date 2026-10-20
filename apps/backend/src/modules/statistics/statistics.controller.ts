import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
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
  @ApiOkResponse({ type: StatisticsDto })
  get(@Query() query: StatisticsQueryDto) {
    return this.statistics.get(query);
  }
}
