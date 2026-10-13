import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

export class InvalidDocumentStorageReferenceError extends Error {}

@Injectable()
export class DocumentStorageService {
  private readonly logger = new Logger(DocumentStorageService.name);
  private readonly root = resolve(
    process.env.DOCUMENT_STORAGE_DIR ??
      resolve(process.cwd(), 'storage/contracts'),
  );

  async write(contractId: string, content: Buffer) {
    const directory = resolve(this.root, contractId);
    await mkdir(directory, { recursive: true });
    const reference = `${contractId}/${randomUUID()}.pdf`;
    await writeFile(this.path(reference), content, { flag: 'wx', mode: 0o600 });
    return reference;
  }

  async read(reference: string) {
    try {
      return await readFile(this.path(reference));
    } catch (error) {
      if (isMissingFile(error)) return null;
      throw error;
    }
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
          `Failed to delete document storage reference ${references[index]}.`,
          result.reason instanceof Error ? result.reason.stack : result.reason,
        );
      }
    });
  }

  private path(reference: string) {
    const path = resolve(this.root, reference);
    if (!path.startsWith(`${this.root}${sep}`)) {
      throw new InvalidDocumentStorageReferenceError(
        'Invalid document storage reference.',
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
