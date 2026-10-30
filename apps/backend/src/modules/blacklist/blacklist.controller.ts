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

@ApiTags('blacklist')
@ApiCookieAuth('session')
@Controller('blacklist')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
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

  @Patch(':id')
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
