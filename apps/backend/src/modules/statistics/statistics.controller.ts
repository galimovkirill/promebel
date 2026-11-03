import { Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
import { MyStatisticsDto, MyStatisticsQueryDto } from './statistics.dto';
import { StatisticsService } from './statistics.service';

@ApiTags('statistics')
@ApiCookieAuth('session')
@Controller('statistics')
@UseGuards(SessionGuard, RolesGuard)
export class StatisticsController {
  constructor(
    @Inject(StatisticsService) private readonly statistics: StatisticsService,
  ) {}

  @Get('me')
  @Roles('designer')
  @ApiOkResponse({ type: MyStatisticsDto })
  @ApiBadRequestResponse({ description: 'Invalid statistics period.' })
  @ApiForbiddenResponse({ description: 'Available only to designers.' })
  mine(
    @Query() query: MyStatisticsQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.statistics.mine(query, request.currentUser.id);
  }
}
