/**
 * Errors are values: anything that can go wrong for a user becomes an AppError with a stable
 * code (also the i18n key below `errors.`) and optional parameters for the message.
 */
export class AppError extends Error {
  readonly code: string;
  readonly params: Record<string, unknown>;

  constructor(code: string, message?: string, params: Record<string, unknown> = {}, options?: { cause?: unknown }) {
    super(message ?? code, options);
    this.name = 'AppError';
    this.code = code;
    this.params = params;
  }
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: AppError };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = <T = never>(error: AppError): Result<T> => ({ ok: false, error });

export function toAppError(error: unknown, code = 'unknown'): AppError {
  if (error instanceof AppError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  return new AppError(code, message, { detail: message }, { cause: error });
}
