import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import type { AuthenticatedRequest } from '../auth/session.types';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import { BlacklistService } from './blacklist.service';
import {
  BlacklistEntryDto,
  BlacklistEntryListDto,
  BlacklistOrderOptionsDto,
  CreateBlacklistEntryDto,
  ListBlacklistEntriesDto,
  UpdateBlacklistEntryDto,
} from './blacklist.dto';

import {
  BlacklistRequestDto,
  BlacklistRequestListDto,
  BlacklistRequestSummaryDto,
  ListBlacklistRequestsDto,
  RejectBlacklistRequestDto,
} from './blacklist-request.dto';

@ApiTags('blacklist')
@ApiCookieAuth('session')
@Controller('blacklist')
@UseGuards(SessionGuard, RolesGuard)
export class BlacklistController {
  constructor(
    @Inject(BlacklistService) private readonly blacklist: BlacklistService,
  ) {}

  @Get()
  @ApiOkResponse({ type: BlacklistEntryListDto })
  list(@Query() query: ListBlacklistEntriesDto) {
    return this.blacklist.list(query);
  }

  @Get('order-options')
  @ApiOkResponse({ type: BlacklistOrderOptionsDto })
  orderOptions() {
    return this.blacklist.orderOptions();
  }

  @Get('requests/summary')
  @ApiOkResponse({ type: BlacklistRequestSummaryDto })
  requestSummary(@Req() request: AuthenticatedRequest) {
    return this.blacklist.requestSummary(request.currentUser);
  }

  @Get('requests')
  @ApiOkResponse({ type: BlacklistRequestListDto })
  listRequests(
    @Query() query: ListBlacklistRequestsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.blacklist.listRequests(query, request.currentUser);
  }

  @Post('requests')
  @Roles('designer')
  @ApiCreatedResponse({ type: BlacklistRequestDto })
  submitRequest(
    @Body() input: CreateBlacklistEntryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.blacklist.submitRequest(input, request.currentUser.id);
  }

  @Post('requests/:id/approve')
  @Roles('admin')
  @HttpCode(200)
  @ApiOkResponse({ type: BlacklistRequestDto })
  @ApiNotFoundResponse({ description: 'Заявка не найдена.' })
  @ApiConflictResponse({ description: 'Заявка уже рассмотрена.' })
  approveRequest(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.blacklist.reviewRequest(id, request.currentUser.id);
  }

  @Post('requests/:id/reject')
  @Roles('admin')
  @HttpCode(200)
  @ApiOkResponse({ type: BlacklistRequestDto })
  @ApiNotFoundResponse({ description: 'Заявка не найдена.' })
  @ApiConflictResponse({ description: 'Заявка уже рассмотрена.' })
  rejectRequest(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
    @Body() input: RejectBlacklistRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.blacklist.reviewRequest(
      id,
      request.currentUser.id,
      input.reason,
    );
  }

  @Post()
  @Roles('admin')
  @ApiCreatedResponse({ type: BlacklistEntryDto })
  create(
    @Body() input: CreateBlacklistEntryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.blacklist.create(input, request.currentUser.id);
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOkResponse({ type: BlacklistEntryDto })
  @ApiNotFoundResponse({ description: 'Blacklist entry not found.' })
  update(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
    @Body() input: UpdateBlacklistEntryDto,
  ) {
    return this.blacklist.update(id, input);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Blacklist entry not found.' })
  delete(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
  ) {
    return this.blacklist.delete(id);
  }
}
