import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Patch,
  Delete,
  Param,
  HttpCode,
  Query,
  UseGuards,
  ParseUUIDPipe,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
  ApiNoContentResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
} from '@nestjs/swagger';
import { SessionGuard, RolesGuard } from '../auth/session.guard';
import { Roles } from '../../common/roles';
import {
  CreateCustomerDto,
  CustomerDto,
  CustomerListDto,
  CustomerPageDto,
  CustomerPageQueryDto,
  ListCustomersDto,
  UpdateCustomerDto,
} from './customers.dto';
import { CustomersService } from './customers.service';

@ApiTags('customers')
@ApiCookieAuth('session')
@Controller('customers')
@UseGuards(SessionGuard, RolesGuard)
export class CustomersController {
  constructor(
    @Inject(CustomersService) private readonly customers: CustomersService,
  ) {}

  @Get()
  @ApiOkResponse({ type: CustomerListDto })
  list(@Query() query: ListCustomersDto) {
    return this.customers.list(query);
  }

  @Get('page')
  @ApiOkResponse({ type: CustomerPageDto })
  page(@Query() query: CustomerPageQueryDto) {
    return this.customers.page(query);
  }

  @Post()
  @ApiCreatedResponse({ type: CustomerDto })
  create(@Body() input: CreateCustomerDto) {
    return this.customers.create(input);
  }

  @Patch(':id')
  @ApiOkResponse({ type: CustomerDto })
  @ApiNotFoundResponse({ description: 'Customer not found.' })
  update(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
    @Body() input: UpdateCustomerDto,
  ) {
    return this.customers.update(id, input);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Customer not found.' })
  @ApiConflictResponse({ description: 'Customer has linked orders.' })
  delete(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
  ) {
    return this.customers.delete(id);
  }
}
