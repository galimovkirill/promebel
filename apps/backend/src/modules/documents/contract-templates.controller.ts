import {
  Controller,
  Get,
  Body,
  Delete,
  Patch,
  Post,
  Query,
  Req,
  ParseUUIDPipe,
  ParseIntPipe,
  HttpCode,
  Inject,
  Param,
  Put,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProduces,
  ApiCreatedResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import {
  ContractTemplatesService,
  DOCX_MEDIA_TYPE,
  TEMPLATE_MAX_BYTES,
} from './contract-templates.service';

import {
  ContractTemplateDto,
  ContractVariableDto,
  CreateContractVariableDto,
  EditContractVariableDto,
  TemplateCandidateDto,
  VersionDto,
  PublishTemplateDto,
  TemplateHistoryDto,
  TemplateHistoryQueryDto,
} from './contract-templates.dto';
import type { AuthenticatedRequest } from '../auth/session.types';

@ApiTags('contract-templates')
@ApiCookieAuth('session')
@Controller('contract-templates')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class ContractTemplatesController {
  constructor(
    @Inject(ContractTemplatesService)
    private readonly templates: ContractTemplatesService,
  ) {}

  @Get()
  @ApiOkResponse({ type: ContractTemplateDto, isArray: true })
  list() {
    return this.templates.list();
  }

  @Get(':id/revisions')
  @ApiOkResponse({ type: TemplateHistoryDto })
  history(@Param('id') id: string, @Query() query: TemplateHistoryQueryDto) {
    return this.templates.history(id, query.beforeVersion);
  }

  @Get(':id/revisions/:version/content')
  @ApiProduces(DOCX_MEDIA_TYPE)
  @ApiOkResponse({
    content: {
      [DOCX_MEDIA_TYPE]: { schema: { type: 'string', format: 'binary' } },
    },
  })
  async downloadRevision(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
    @Res() response: Response,
  ) {
    const file = await this.templates.downloadRevision(id, version);
    response
      .type(DOCX_MEDIA_TYPE)
      .attachment(file.filename)
      .setHeader('Cache-Control', 'no-store');
    response.send(file.content);
  }

  @Post(':id/revisions/:version/restore')
  @HttpCode(200)
  @ApiOkResponse({ type: TemplateCandidateDto })
  restore(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.templates.restore(id, version, request.currentUser.id);
  }

  @Get(':id/content')
  @ApiProduces(DOCX_MEDIA_TYPE)
  @ApiOkResponse({
    content: {
      [DOCX_MEDIA_TYPE]: { schema: { type: 'string', format: 'binary' } },
    },
  })
  async download(@Param('id') id: string, @Res() response: Response) {
    const file = await this.templates.download(id);
    response
      .type(DOCX_MEDIA_TYPE)
      .attachment(file.filename)
      .setHeader('Cache-Control', 'no-store');
    response.send(file.content);
  }

  @Put(':id/content')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fileSize: TEMPLATE_MAX_BYTES, fields: 0 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({ type: TemplateCandidateDto })
  async prepare(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file: { originalname: string; buffer: Buffer } | undefined,
  ) {
    return this.templates.prepare(id, request.currentUser.id, file);
  }
  @Get('variables')
  @ApiOkResponse({ type: ContractVariableDto, isArray: true })
  catalog() {
    return this.templates.catalog();
  }

  @Post('variables')
  @ApiCreatedResponse({ type: ContractVariableDto })
  createVariable(@Body() input: CreateContractVariableDto) {
    return this.templates.createVariable(input);
  }

  @Patch('variables/:variableId')
  @ApiOkResponse({ type: ContractVariableDto })
  editVariable(
    @Param('variableId', new ParseUUIDPipe()) id: string,
    @Body() input: EditContractVariableDto,
  ) {
    return this.templates.editVariable(id, input);
  }

  @Delete('variables/:variableId')
  @HttpCode(204)
  @ApiNoContentResponse()
  async deleteVariable(
    @Param('variableId', new ParseUUIDPipe()) id: string,
    @Query() input: VersionDto,
  ) {
    await this.templates.deleteVariable(id, input.version);
  }

  @Post(':id/candidates/:candidateId/preview')
  @HttpCode(200)
  @ApiOkResponse({ type: TemplateCandidateDto })
  preview(
    @Param('id') id: string,
    @Param('candidateId', new ParseUUIDPipe()) candidateId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.templates.preview(id, candidateId, request.currentUser.id);
  }

  @Get(':id/candidates/:candidateId/preview')
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    content: {
      'application/pdf': { schema: { type: 'string', format: 'binary' } },
    },
  })
  async downloadPreview(
    @Param('id') id: string,
    @Param('candidateId', new ParseUUIDPipe()) candidateId: string,
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const pdf = await this.templates.downloadPreview(
      id,
      candidateId,
      request.currentUser.id,
    );
    response
      .type('application/pdf')
      .attachment(`test-${id}.pdf`)
      .setHeader('Cache-Control', 'no-store');
    response.send(pdf);
  }

  @Post(':id/candidates/:candidateId/activate')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiBody({ type: PublishTemplateDto, required: false })
  async activate(
    @Param('id') id: string,
    @Param('candidateId', new ParseUUIDPipe()) candidateId: string,
    @Req() request: AuthenticatedRequest,
    @Body() input: PublishTemplateDto,
  ) {
    await this.templates.activate(
      id,
      candidateId,
      request.currentUser.id,
      input?.changeNote,
    );
  }
}
