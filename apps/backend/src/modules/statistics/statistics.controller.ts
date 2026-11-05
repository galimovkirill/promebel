import {
  Controller,
  Get,
  Inject,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiProduces,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
import { MyStatisticsDto, MyStatisticsQueryDto } from './statistics.dto';
import { StatisticsService } from './statistics.service';
import {
  CompanyAnalyticsFoundationDto,
  CompanyStatisticsQueryDto,
} from './company-statistics.dto';
import {
  CompanyOverviewDto,
  CompanyDetailsDto,
  CompanyDetailsQueryDto,
} from './company-overview.dto';

import { CompanyTeamDto } from './company-team.dto';

import {
  CompanyPaymentsDto,
  CompanyPaymentDetailsDto,
  CompanyPaymentDetailsQueryDto,
} from './company-payments.dto';

import {
  CompanyCompositionDto,
  CompanyBuyersDto,
  CompanyBuyersQueryDto,
} from './company-composition.dto';

import {
  CompanyTeamExportQueryDto,
  CompanyCompositionExportQueryDto,
} from './company-export.dto';

@ApiTags('statistics')
@ApiCookieAuth('session')
@Controller('statistics')
@UseGuards(SessionGuard, RolesGuard)
export class StatisticsController {
  constructor(
    @Inject(StatisticsService) private readonly statistics: StatisticsService,
  ) {}

  @Get('company/details.csv')
  @Roles('admin')
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'All matching records, UTF-8 CSV; pagination ignored.',
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'Invalid export filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  @ApiUnprocessableEntityResponse({
    description: 'More than 10,000 matching records; narrow filters.',
  })
  async companyDetailsCsv(
    @Query() query: CompanyDetailsQueryDto,
    @Res() response: Response,
  ) {
    const file = await this.statistics.exportCompanyDetails(query);
    response
      .type('text/csv; charset=utf-8')
      .attachment(file.filename)
      .setHeader('Cache-Control', 'no-store');
    response.send(file.content);
  }

  @Get('company/payment-details.csv')
  @Roles('admin')
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'All matching records, UTF-8 CSV; pagination ignored.',
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'Invalid export filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  @ApiUnprocessableEntityResponse({
    description: 'More than 10,000 matching records; narrow filters.',
  })
  async companyPaymentDetailsCsv(
    @Query() query: CompanyPaymentDetailsQueryDto,
    @Res() response: Response,
  ) {
    const file = await this.statistics.exportCompanyPaymentDetails(query);
    response
      .type('text/csv; charset=utf-8')
      .attachment(file.filename)
      .setHeader('Cache-Control', 'no-store');
    response.send(file.content);
  }

  @Get('company/buyers.csv')
  @Roles('admin')
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'All matching records, UTF-8 CSV; pagination ignored.',
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'Invalid export filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  @ApiUnprocessableEntityResponse({
    description: 'More than 10,000 matching records; narrow filters.',
  })
  async companyBuyersCsv(
    @Query() query: CompanyBuyersQueryDto,
    @Res() response: Response,
  ) {
    const file = await this.statistics.exportCompanyBuyers(query);
    response
      .type('text/csv; charset=utf-8')
      .attachment(file.filename)
      .setHeader('Cache-Control', 'no-store');
    response.send(file.content);
  }

  @Get('company/team.csv')
  @Roles('admin')
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'All matching records, UTF-8 CSV; pagination ignored.',
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'Invalid export filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  @ApiUnprocessableEntityResponse({
    description: 'More than 10,000 matching records; narrow filters.',
  })
  async companyTeamCsv(
    @Query() query: CompanyTeamExportQueryDto,
    @Res() response: Response,
  ) {
    const file = await this.statistics.exportCompanyTeam(query);
    response
      .type('text/csv; charset=utf-8')
      .attachment(file.filename)
      .setHeader('Cache-Control', 'no-store');
    response.send(file.content);
  }

  @Get('company/composition.csv')
  @Roles('admin')
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'All matching records, UTF-8 CSV; pagination ignored.',
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'Invalid export filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  @ApiUnprocessableEntityResponse({
    description: 'More than 10,000 matching records; narrow filters.',
  })
  async companyCompositionCsv(
    @Query() query: CompanyCompositionExportQueryDto,
    @Res() response: Response,
  ) {
    const file = await this.statistics.exportCompanyComposition(query);
    response
      .type('text/csv; charset=utf-8')
      .attachment(file.filename)
      .setHeader('Cache-Control', 'no-store');
    response.send(file.content);
  }

  @Get('company/composition')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyCompositionDto })
  @ApiBadRequestResponse({ description: 'Invalid analytics filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyComposition(@Query() query: CompanyStatisticsQueryDto) {
    return this.statistics.companyComposition(query);
  }

  @Get('company/buyers')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyBuyersDto })
  @ApiBadRequestResponse({ description: 'Invalid buyer filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyBuyers(@Query() query: CompanyBuyersQueryDto) {
    return this.statistics.companyBuyers(query);
  }

  @Get('company/payments')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyPaymentsDto })
  @ApiBadRequestResponse({ description: 'Invalid analytics filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyPayments(@Query() query: CompanyStatisticsQueryDto) {
    return this.statistics.companyPayments(query);
  }

  @Get('company/payment-details')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyPaymentDetailsDto })
  @ApiBadRequestResponse({ description: 'Invalid payment detail filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyPaymentDetails(@Query() query: CompanyPaymentDetailsQueryDto) {
    return this.statistics.companyPaymentDetails(query);
  }

  @Get('company/team')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyTeamDto })
  @ApiBadRequestResponse({ description: 'Invalid analytics filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyTeam(@Query() query: CompanyStatisticsQueryDto) {
    return this.statistics.companyTeam(query);
  }

  @Get('company/overview')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyOverviewDto })
  @ApiBadRequestResponse({ description: 'Invalid analytics filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyOverview(@Query() query: CompanyStatisticsQueryDto) {
    return this.statistics.companyOverview(query);
  }

  @Get('company/details')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyDetailsDto })
  @ApiBadRequestResponse({ description: 'Invalid analytics detail filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyDetails(@Query() query: CompanyDetailsQueryDto) {
    return this.statistics.companyDetails(query);
  }

  @Get('company/foundation')
  @Roles('admin')
  @ApiOkResponse({ type: CompanyAnalyticsFoundationDto })
  @ApiBadRequestResponse({ description: 'Invalid analytics filters.' })
  @ApiForbiddenResponse({ description: 'Available only to administrators.' })
  companyFoundation(@Query() query: CompanyStatisticsQueryDto) {
    return this.statistics.companyFoundation(query);
  }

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
