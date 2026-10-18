import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
import { ContractDocumentDto } from './documents.dto';
import { DocumentsService } from './documents.service';

@ApiTags('contract-documents')
@ApiCookieAuth('session')
@Controller('contracts/:contractId/documents')
@UseGuards(SessionGuard, RolesGuard)
export class DocumentsController {
  constructor(
    @Inject(DocumentsService) private readonly documents: DocumentsService,
  ) {}

  @Post()
  @Roles('admin', 'designer')
  @ApiCreatedResponse({ type: ContractDocumentDto })
  generate(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.documents.generate(contractId, request.currentUser.id);
  }

  @Get('latest')
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'The latest generated contract PDF.',
    content: {
      'application/pdf': { schema: { type: 'string', format: 'binary' } },
    },
  })
  async downloadLatest(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Res() response: Response,
  ) {
    const document = await this.documents.downloadLatest(contractId);
    response
      .status(HttpStatus.OK)
      .type('application/pdf')
      .attachment(document.filename)
      .send(document.pdf);
  }

  @Get('mandatory')
  @Roles('admin', 'designer')
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'The separately generated mandatory contract PDF.',
    content: {
      'application/pdf': { schema: { type: 'string', format: 'binary' } },
    },
  })
  async downloadMandatory(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Res() response: Response,
  ) {
    const document = await this.documents.downloadMandatory(contractId);
    response
      .status(HttpStatus.OK)
      .type('application/pdf')
      .attachment(document.filename)
      .send(document.pdf);
  }
}
