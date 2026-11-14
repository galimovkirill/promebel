import {
  Controller,
  Body,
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
  ApiBody,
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
import { DocumentCheckDto } from './document-check.dto';
import { GenerateDocumentDto } from './generate-document.dto';

@ApiTags('contract-documents')
@ApiCookieAuth('session')
@Controller('contracts/:contractId/documents')
@UseGuards(SessionGuard, RolesGuard)
export class DocumentsController {
  constructor(
    @Inject(DocumentsService) private readonly documents: DocumentsService,
  ) {}

  @Get('check')
  @ApiOkResponse({ type: DocumentCheckDto })
  check(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
  ) {
    return this.documents.check(id);
  }

  @Get('mandatory/check')
  @ApiOkResponse({ type: DocumentCheckDto })
  checkMandatory(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    id: string,
  ) {
    return this.documents.check(id, 'mandatory');
  }

  @Post()
  @HttpCode(204)
  @Roles('admin', 'designer')
  @ApiNoContentResponse()
  @ApiBody({ type: GenerateDocumentDto, required: false })
  async generate(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Req() request: AuthenticatedRequest,
    @Body() input: GenerateDocumentDto,
  ) {
    await this.documents.generate(
      contractId,
      request.currentUser.id,
      input?.expectedOrderVersion,
    );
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
  @ApiBody({ type: GenerateDocumentDto, required: false })
  async generateMandatory(
    @Param(
      'contractId',
      new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
    )
    contractId: string,
    @Req() request: AuthenticatedRequest,
    @Body() input: GenerateDocumentDto,
  ) {
    await this.documents.generateMandatory(
      contractId,
      request.currentUser.id,
      input?.expectedOrderVersion,
    );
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
