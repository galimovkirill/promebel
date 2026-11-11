import {
  Controller,
  Get,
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
  ApiProperty,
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

class ContractTemplateDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() filename!: string;
}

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
  @HttpCode(204)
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
  @ApiNoContentResponse()
  async replace(
    @Param('id') id: string,
    @UploadedFile() file: { originalname: string; buffer: Buffer } | undefined,
  ) {
    await this.templates.replace(id, file);
  }
}
