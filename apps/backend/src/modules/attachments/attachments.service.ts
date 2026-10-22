import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { basename, extname, parse } from 'node:path';
import type { Readable } from 'node:stream';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AttachmentStorageService,
  InvalidAttachmentStorageReferenceError,
} from './attachment-storage.service';
import type {
  RenameAttachmentDto,
  UploadAttachmentDto,
} from './attachments.dto';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';

export const ATTACHMENT_MAX_BYTES = 50 * 1024 * 1024;

export type UploadedAttachmentFile = {
  originalname: string;
  mimetype: string;
  path: string;
  size: number;
};

const ATTACHMENT_SELECT = {
  id: true,
  orderId: true,
  displayName: true,
  originalName: true,
  mediaType: true,
  sizeBytes: true,
  createdAt: true,
  uploadedBy: { select: { id: true, ...USER_NAME_SELECT } },
} as const;

function publicAttachment(attachment: {
  id: string;
  orderId: string;
  displayName: string;
  originalName: string;
  mediaType: string | null;
  sizeBytes: bigint;
  createdAt: Date;
  uploadedBy: { id: bigint } & Parameters<typeof userDisplayName>[0];
}) {
  return {
    ...attachment,
    sizeBytes: attachment.sizeBytes.toString(),
    createdAt: attachment.createdAt.toISOString(),
    uploadedBy: {
      id: attachment.uploadedBy.id.toString(),
      name: userDisplayName(attachment.uploadedBy),
    },
  };
}

@Injectable()
export class AttachmentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AttachmentStorageService)
    private readonly storage: AttachmentStorageService,
  ) {}

  async list(orderId: string) {
    await this.requireOrder(orderId);
    const attachments = await this.prisma.orderAttachment.findMany({
      where: { orderId },
      select: ATTACHMENT_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return attachments.map(publicAttachment);
  }

  async upload(
    orderId: string,
    uploadedById: string,
    input: UploadAttachmentDto,
    file?: UploadedAttachmentFile,
  ) {
    if (!file) throw new BadRequestException('File is required.');
    try {
      if (file.size < 1) throw new BadRequestException('File is empty.');
      await this.requireOrder(orderId);
      const originalName = safeOriginalName(file.originalname);
      const displayName = validatedDisplayName(
        input.displayName || defaultDisplayName(originalName),
      );
      const contentHash = await hashFile(file.path);
      const storageReference = await this.storage.store(orderId, file.path);
      try {
        const attachment = await this.prisma.orderAttachment.create({
          data: {
            id: randomUUID(),
            orderId,
            uploadedById: BigInt(uploadedById),
            displayName,
            originalName,
            mediaType: file.mimetype?.slice(0, 255) || null,
            sizeBytes: BigInt(file.size),
            storageReference,
            contentHash,
          },
          select: ATTACHMENT_SELECT,
        });
        return publicAttachment(attachment);
      } catch (error) {
        await this.storage.delete(storageReference).catch(() => undefined);
        throw error;
      }
    } finally {
      await unlink(file.path).catch(() => undefined);
    }
  }

  async rename(
    orderId: string,
    attachmentId: string,
    input: RenameAttachmentDto,
  ) {
    const result = await this.prisma.orderAttachment.updateMany({
      where: { id: attachmentId, orderId },
      data: { displayName: validatedDisplayName(input.displayName) },
    });
    if (result.count !== 1)
      throw new NotFoundException('Attachment not found.');
    const attachment = await this.prisma.orderAttachment.findUniqueOrThrow({
      where: { id: attachmentId },
      select: ATTACHMENT_SELECT,
    });
    return publicAttachment(attachment);
  }

  async download(orderId: string, attachmentId: string) {
    const attachment = await this.prisma.orderAttachment.findFirst({
      where: { id: attachmentId, orderId },
    });
    if (!attachment) throw new NotFoundException('Attachment not found.');
    try {
      const contentHash = await this.storage.hash(attachment.storageReference);
      if (contentHash !== attachment.contentHash) {
        throw new ConflictException('Attachment integrity check failed.');
      }
      const stored = await this.storage.open(attachment.storageReference);
      if (stored.size !== Number(attachment.sizeBytes)) {
        stored.stream.destroy();
        throw new ConflictException('Attachment integrity check failed.');
      }
      return {
        ...stored,
        filename: downloadFilename(
          attachment.displayName,
          attachment.originalName,
        ),
        mediaType: attachment.mediaType ?? 'application/octet-stream',
      };
    } catch (error) {
      if (error instanceof InvalidAttachmentStorageReferenceError) {
        throw new ConflictException('Invalid attachment storage reference.');
      }
      if (
        error instanceof Error &&
        'code' in error &&
        (error as NodeJS.ErrnoException).code === 'ENOENT'
      ) {
        throw new NotFoundException('Attachment file not found.');
      }
      throw error;
    }
  }

  private async requireOrder(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true },
    });
    if (!order) throw new NotFoundException('Order not found.');
  }
}

function safeOriginalName(value: string) {
  const name = basename(value.replaceAll('\\', '/')).trim();
  if (!name || name.length > 255 || hasControlCharacter(name)) {
    throw new BadRequestException('Invalid file name.');
  }
  return name;
}

function validatedDisplayName(value: string) {
  if (hasControlCharacter(value)) {
    throw new BadRequestException('Invalid display name.');
  }
  return value;
}

function hasControlCharacter(value: string) {
  return [...value].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code <= 31 || code === 127;
  });
}

function defaultDisplayName(originalName: string) {
  return parse(originalName).name || originalName;
}

function downloadFilename(displayName: string, originalName: string) {
  const extension = extname(originalName);
  return extension &&
    !displayName.toLowerCase().endsWith(extension.toLowerCase())
    ? `${displayName}${extension}`
    : displayName;
}

async function hashFile(path: string) {
  const hash = createHash('sha256');
  const input: Readable = createReadStream(path);
  for await (const chunk of input) hash.update(chunk as Buffer);
  return hash.digest('hex');
}
