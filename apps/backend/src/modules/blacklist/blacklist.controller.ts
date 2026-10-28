import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../auth/session.types';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import { BlacklistService } from './blacklist.service';
import {
  BlacklistEntryDto,
  BlacklistEntryListDto,
  BlacklistOrderOptionsDto,
  CreateBlacklistEntryDto,
  ListBlacklistEntriesDto,
} from './blacklist.dto';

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

  @Post()
  @ApiCreatedResponse({ type: BlacklistEntryDto })
  create(
    @Body() input: CreateBlacklistEntryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.blacklist.create(input, request.currentUser.id);
  }
}
