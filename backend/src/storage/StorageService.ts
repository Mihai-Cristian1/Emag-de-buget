export type ImageFolder = 'logos' | 'covers';

export const IMAGE_MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export interface UploadInput {
  buffer: Buffer;
  mimetype: string;
  size?: number;
}

export interface StoredFile {
  url: string;
  relativePath: string;
  size: number;
  mimeType: string;
}

export interface StorageService {
  saveImage(input: UploadInput, folder: ImageFolder): Promise<StoredFile>;
  deleteByUrl(url: string): Promise<void>;
}

export class StorageError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
  }
}
