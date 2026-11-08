import {
  Controller,
  Get,
  HttpCode,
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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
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
  @HttpCode(204)
  @Roles('admin', 'designer')
  @ApiNoContentResponse()
  async generate(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.documents.generate(contractId, request.currentUser.id);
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

  @Post('mandatory')
  @HttpCode(204)
  @Roles('admin', 'designer')
  @ApiNoContentResponse()
  async generateMandatory(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.documents.generateMandatory(contractId, request.currentUser.id);
  }

  @Get('mandatory/latest')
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
