import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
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
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
import { attachmentUploadStorage } from './attachment-upload.storage';
import {
  OrderAttachmentDto,
  RenameAttachmentDto,
  UploadAttachmentDto,
} from './attachments.dto';
import {
  ATTACHMENT_MAX_BYTES,
  AttachmentsService,
  type UploadedAttachmentFile,
} from './attachments.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

@ApiTags('order-attachments')
@ApiCookieAuth('session')
@Controller('orders/:orderId/attachments')
@UseGuards(SessionGuard, RolesGuard)
export class AttachmentsController {
  constructor(
    @Inject(AttachmentsService)
    private readonly attachments: AttachmentsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: OrderAttachmentDto, isArray: true })
  list(@Param('orderId', uuid) orderId: string) {
    return this.attachments.list(orderId);
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: attachmentUploadStorage,
      limits: { files: 1, fileSize: ATTACHMENT_MAX_BYTES },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        displayName: { type: 'string', maxLength: 255 },
      },
    },
  })
  @ApiCreatedResponse({ type: OrderAttachmentDto })
  upload(
    @Param('orderId', uuid) orderId: string,
    @Body() input: UploadAttachmentDto,
    @UploadedFile() file: UploadedAttachmentFile | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.attachments.upload(
      orderId,
      request.currentUser.id,
      input,
      file,
    );
  }

  @Patch(':attachmentId')
  @ApiOkResponse({ type: OrderAttachmentDto })
  rename(
    @Param('orderId', uuid) orderId: string,
    @Param('attachmentId', uuid) attachmentId: string,
    @Body() input: RenameAttachmentDto,
  ) {
    return this.attachments.rename(orderId, attachmentId, input);
  }

  @Get(':attachmentId/content')
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({
    description: 'The attachment file.',
    content: {
      'application/octet-stream': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  async download(
    @Param('orderId', uuid) orderId: string,
    @Param('attachmentId', uuid) attachmentId: string,
    @Res() response: Response,
  ) {
    const attachment = await this.attachments.download(orderId, attachmentId);
    response
      .status(HttpStatus.OK)
      .type(attachment.mediaType)
      .setHeader('Content-Length', String(attachment.size))
      .attachment(attachment.filename);
    attachment.stream.pipe(response);
  }
}
