import type { ApiErrorCode, ApiErrorResponse } from './types';

export class ErpApiError extends Error {
  public readonly code: ApiErrorCode;
  public readonly messageAr: string;
  public readonly details?: string;
  public readonly retryable: boolean;
  public readonly isTimeoutOrNetwork: boolean;

  constructor(
    error: ApiErrorResponse['error'],
    options?: { isTimeoutOrNetwork?: boolean },
  ) {
    super(error.messageAr);
    this.name = 'ErpApiError';
    this.code = error.code;
    this.messageAr = error.messageAr;
    this.details = error.details;
    this.retryable = error.retryable;
    this.isTimeoutOrNetwork = options?.isTimeoutOrNetwork ?? false;
  }

  toApiErrorResponse(): ApiErrorResponse {
    return {
      success: false,
      error: {
        code: this.code,
        messageAr: this.messageAr,
        details: this.details,
        retryable: this.retryable,
      },
    };
  }
}

export function isErpApiError(err: unknown): err is ErpApiError {
  return err instanceof ErpApiError;
}
