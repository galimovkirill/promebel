import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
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
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
import {
  CreateUserDto,
  ListUsersDto,
  UpdateUserDto,
  UserDto,
  UserListDto,
} from './users.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiCookieAuth('session')
@Controller('users')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get()
  @ApiOkResponse({ type: UserListDto })
  list(@Query() query: ListUsersDto) {
    return this.users.list(query);
  }

  @Post()
  @ApiCreatedResponse({ type: UserDto })
  create(@Body() input: CreateUserDto) {
    return this.users.create(input);
  }

  @Patch(':id')
  @ApiOkResponse({ type: UserDto })
  update(
    @Param('id') id: string,
    @Body() input: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.update(id, input, request.currentUser!.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  delete(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.users.delete(id, request.currentUser!.id);
  }
}
