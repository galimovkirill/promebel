import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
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
import type { AuthenticatedRequest } from '../auth/session.types';
import {
  ContractPaymentDto,
  ContractPaymentListDto,
  CreateContractPaymentDto,
  PaymentRecipientListDto,
  ReverseContractPaymentDto,
} from './payments.dto';
import { PaymentsService } from './payments.service';

@ApiTags('contract-payments')
@ApiCookieAuth('session')
@Controller()
@UseGuards(SessionGuard, RolesGuard)
export class PaymentsController {
  constructor(
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  @Get('contracts/:contractId/payments')
  @ApiOkResponse({ type: ContractPaymentListDto })
  list(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
  ) {
    return this.payments.list(contractId);
  }

  @Post('contracts/:contractId/payments')
  @Roles('admin', 'designer')
  @ApiCreatedResponse({ type: ContractPaymentDto })
  create(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Body() input: CreateContractPaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payments.create(contractId, input, request.currentUser);
  }

  @Get('payment-recipients')
  @Roles('admin')
  @ApiOkResponse({ type: PaymentRecipientListDto })
  listRecipients() {
    return this.payments.listRecipients();
  }

  @Post('payments/:paymentId/reverse')
  @Roles('admin')
  @ApiCreatedResponse({ type: ContractPaymentDto })
  reverse(
    @Param(
      'paymentId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    paymentId: string,
    @Body() input: ReverseContractPaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payments.reverse(paymentId, input, request.currentUser.id);
  }
}
