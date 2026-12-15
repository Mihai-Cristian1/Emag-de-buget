import { HttpErrorResponse } from '@angular/common/http';

interface ApiErrorBody {
  error?: {
    message?: string;
  };
}

export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Unable to reach the backend API. Is the server running?';
    }
    const body = error.error as ApiErrorBody | null;
    if (body && typeof body === 'object' && typeof body.error?.message === 'string') {
      return body.error.message;
    }
  }
  return fallback;
}
