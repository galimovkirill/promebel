import { createWriteStream, mkdirSync, unlink } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import type { Readable } from 'node:stream';

type IncomingFile = {
  stream: Readable;
  path?: string;
};

type StoredFile = {
  destination: string;
  filename: string;
  path: string;
  size: number;
};

type StorageCallback = (error?: Error | null, file?: StoredFile) => void;

const destination = join(tmpdir(), 'promebel-attachment-uploads');
mkdirSync(destination, { recursive: true, mode: 0o700 });

export const attachmentUploadStorage = {
  _handleFile(
    _request: Request,
    file: IncomingFile,
    callback: StorageCallback,
  ) {
    const filename = randomUUID();
    const path = join(destination, filename);
    const output = createWriteStream(path, { flags: 'wx', mode: 0o600 });
    let size = 0;
    file.stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
    });
    file.stream.once('error', callback);
    output.once('error', callback);
    output.once('finish', () =>
      callback(null, { destination, filename, path, size }),
    );
    file.stream.pipe(output);
  },
  _removeFile(
    _request: Request,
    file: IncomingFile,
    callback: (error: NodeJS.ErrnoException | null) => void,
  ) {
    if (!file.path) return callback(null);
    unlink(file.path, callback);
  },
};
