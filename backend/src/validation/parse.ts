import type { ZodType } from 'zod';
import { AppError } from '../middlewares/errorHandler';

export function parseInput<T>(
  schema: ZodType<T>,
  input: unknown,
  message = 'Invalid request data.',
): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      message,
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}
