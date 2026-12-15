import type { RequestHandler } from 'express';
import multer from 'multer';
import { IMAGE_MIME_EXTENSIONS } from '../storage/StorageService';
import { AppError } from './errorHandler';

export function createImageUpload(maxBytes: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
    fileFilter: (_req, file, callback) => {
      if (!IMAGE_MIME_EXTENSIONS[file.mimetype]) {
        callback(
          new AppError(
            400,
            'UNSUPPORTED_MEDIA_TYPE',
            'Only JPEG, PNG, and WebP images are allowed.',
          ),
        );
        return;
      }
      callback(null, true);
    },
  });

  return (req, res, next) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(
            new AppError(
              400,
              'FILE_TOO_LARGE',
              `Image exceeds maximum size of ${maxBytes} bytes.`,
            ),
          );
          return;
        }
        next(new AppError(400, 'UPLOAD_ERROR', err.message));
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  };
}
