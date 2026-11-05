import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import {
  CreateShowroomDto,
  ListShowroomsDto,
  ShowroomDto,
  ShowroomListDto,
  UpdateShowroomDto,
} from './showrooms.dto';
import { ShowroomsService } from './showrooms.service';

@ApiTags('showrooms')
@ApiCookieAuth('session')
@Controller('showrooms')
@UseGuards(SessionGuard, RolesGuard)
export class ShowroomsController {
  constructor(
    @Inject(ShowroomsService) private readonly showrooms: ShowroomsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: ShowroomListDto })
  list(@Query() query: ListShowroomsDto) {
    return this.showrooms.list(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: ShowroomDto })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.showrooms.get(id);
  }

  @Post()
  @Roles('admin')
  @ApiCreatedResponse({ type: ShowroomDto })
  create(@Body() input: CreateShowroomDto) {
    return this.showrooms.create(input);
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOkResponse({ type: ShowroomDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateShowroomDto,
  ) {
    return this.showrooms.update(id, input);
  }
}
