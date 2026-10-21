import { Injectable, Logger } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, stat, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, sep } from 'node:path';

export class InvalidAttachmentStorageReferenceError extends Error {}

@Injectable()
export class AttachmentStorageService {
  private readonly logger = new Logger(AttachmentStorageService.name);
  private readonly root = resolve(
    process.env.ATTACHMENT_STORAGE_DIR ??
      resolve(process.cwd(), 'storage/order-attachments'),
  );

  async store(orderId: string, temporaryPath: string) {
    const directory = resolve(this.root, orderId);
    await mkdir(directory, { recursive: true });
    const reference = `${orderId}/${randomUUID()}`;
    const destination = this.path(reference);
    await copyFile(temporaryPath, destination, 1);
    return reference;
  }

  async open(reference: string) {
    const path = this.path(reference);
    const details = await stat(path);
    return { stream: createReadStream(path), size: details.size };
  }

  async hash(reference: string) {
    const hash = createHash('sha256');
    const input = createReadStream(this.path(reference));
    for await (const chunk of input) hash.update(chunk as Buffer);
    return hash.digest('hex');
  }

  async delete(reference: string) {
    try {
      await unlink(this.path(reference));
    } catch (error) {
      if (!isMissingFile(error)) throw error;
    }
  }

  async deleteMany(references: string[]) {
    const results = await Promise.allSettled(
      references.map((reference) => this.delete(reference)),
    );
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.error(
          `Failed to delete attachment storage reference ${references[index]}.`,
          result.reason instanceof Error ? result.reason.stack : result.reason,
        );
      }
    });
  }

  private path(reference: string) {
    const path = resolve(this.root, reference);
    if (!path.startsWith(`${this.root}${sep}`)) {
      throw new InvalidAttachmentStorageReferenceError(
        'Invalid attachment storage reference.',
      );
    }
    return path;
  }
}

function isMissingFile(error: unknown): error is NodeJS.ErrnoException {
  return (
    error instanceof Error &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'ENOENT'
  );
}
