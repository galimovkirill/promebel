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
  Req,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
  ApiNoContentResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { SessionGuard, RolesGuard } from '../auth/session.guard';
import { Roles } from '../../common/roles';
import {
  CreateOrderDto,
  ListOrdersDto,
  OrderFilterOptionsDto,
  OrderDto,
  OrderListDto,
  UpdateOrderDto,
} from './orders.dto';
import { OrdersService } from './orders.service';
import type { AuthenticatedRequest } from '../auth/session.types';

@ApiTags('orders')
@ApiCookieAuth('session')
@Controller('orders')
@UseGuards(SessionGuard, RolesGuard)
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}

  @Get()
  @ApiOkResponse({ type: OrderListDto })
  list(@Query() query: ListOrdersDto) {
    return this.orders.list(query);
  }

  @Get('filter-options')
  @ApiOkResponse({ type: OrderFilterOptionsDto })
  filterOptions() {
    return this.orders.filterOptions();
  }

  @Post()
  @Roles('admin', 'designer')
  @ApiForbiddenResponse({
    description:
      'Order creation is available only to administrators and designers.',
  })
  @ApiCreatedResponse({ type: OrderDto })
  create(@Body() input: CreateOrderDto, @Req() request: AuthenticatedRequest) {
    return this.orders.create(input, request.currentUser.id);
  }

  @Get(':id')
  @ApiOkResponse({ type: OrderDto })
  get(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
  ) {
    return this.orders.get(id);
  }

  @Post(':id/installment-schedule')
  @Roles('admin', 'designer')
  @ApiCreatedResponse({ type: OrderDto })
  generateInstallmentSchedule(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
  ) {
    return this.orders.generateInstallmentSchedule(id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: OrderDto })
  update(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
    @Body() input: UpdateOrderDto,
  ) {
    return this.orders.update(id, input);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  @ApiNoContentResponse()
  delete(
    @Param(
      'id',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
  ) {
    return this.orders.delete(id);
  }
}
