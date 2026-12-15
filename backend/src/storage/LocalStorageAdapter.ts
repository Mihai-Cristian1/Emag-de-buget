import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  IMAGE_MIME_EXTENSIONS,
  MAX_IMAGE_BYTES,
  StorageError,
  type ImageFolder,
  type StorageService,
  type StoredFile,
  type UploadInput,
} from './StorageService';

const ALLOWED_FOLDERS: ReadonlySet<ImageFolder> = new Set(['logos', 'covers']);

export interface LocalStorageOptions {
  uploadDir: string;
  publicPrefix?: string;
  maxBytes?: number;
}

export class LocalStorageAdapter implements StorageService {
  private readonly uploadDir: string;
  private readonly publicPrefix: string;
  private readonly maxBytes: number;

  constructor(options: LocalStorageOptions) {
    this.uploadDir = path.resolve(options.uploadDir);
    this.publicPrefix = (options.publicPrefix ?? '/uploads').replace(/\/+$/, '');
    this.maxBytes = options.maxBytes ?? MAX_IMAGE_BYTES;
  }

  async saveImage(input: UploadInput, folder: ImageFolder): Promise<StoredFile> {
    if (!ALLOWED_FOLDERS.has(folder)) {
      throw new StorageError('INVALID_FOLDER', `Unsupported upload folder: ${folder}`);
    }

    const extension = IMAGE_MIME_EXTENSIONS[input.mimetype];
    if (!extension) {
      throw new StorageError(
        'UNSUPPORTED_MEDIA_TYPE',
        'Only JPEG, PNG, and WebP images are allowed.',
      );
    }

    const size = input.buffer.length;
    if (size === 0 || (input.size !== undefined && input.size === 0)) {
      throw new StorageError('EMPTY_FILE', 'Uploaded file is empty.');
    }
    if (size > this.maxBytes || (input.size !== undefined && input.size > this.maxBytes)) {
      throw new StorageError(
        'FILE_TOO_LARGE',
        `Image exceeds maximum size of ${this.maxBytes} bytes.`,
      );
    }

    const folderPath = path.join(this.uploadDir, folder);
    await fs.mkdir(folderPath, { recursive: true });

    const filename = `${randomUUID()}.${extension}`;
    await fs.writeFile(path.join(folderPath, filename), input.buffer);

    return {
      url: `${this.publicPrefix}/${folder}/${filename}`,
      relativePath: `${folder}/${filename}`,
      size,
      mimeType: input.mimetype,
    };
  }

  async deleteByUrl(url: string): Promise<void> {
    const prefix = `${this.publicPrefix}/`;
    if (!url.startsWith(prefix)) {
      throw new StorageError('INVALID_PATH', 'File URL does not belong to local storage.');
    }

    let relative: string;
    try {
      relative = decodeURIComponent(url.slice(prefix.length));
    } catch {
      throw new StorageError('INVALID_PATH', 'File URL is not valid.');
    }

    const base = this.uploadDir + path.sep;
    const resolved = path.resolve(this.uploadDir, relative);
    if (!resolved.startsWith(base)) {
      throw new StorageError('INVALID_PATH', 'File path escapes the uploads directory.');
    }

    await fs.rm(resolved, { force: true });
  }
}
