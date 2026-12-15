import type { Problem } from '@contracts/wire';

/**
 * Every expected failure is an AppError with a stable `code`. The HTTP layer turns it into an
 * RFC 9457 problem response in one place; nothing else decides status codes.
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
    readonly extra: { retryAfterSec?: number; errors?: Problem['errors'] } = {},
  ) {
    super(detail ?? title);
    this.name = 'AppError';
  }
}

export const badRequest = (code: string, detail: string, errors?: Problem['errors']) => new AppError(400, code, 'Invalid request', detail, { errors });
export const unauthorized = (code = 'unauthorized', detail = 'Sign in again.') => new AppError(401, code, 'Not signed in', detail);
export const forbidden = (code = 'forbidden', detail = 'You are not allowed to do that.') => new AppError(403, code, 'Not allowed', detail);
export const notFound = (code = 'not_found', detail = 'Not found.') => new AppError(404, code, 'Not found', detail);
export const conflict = (code: string, detail: string) => new AppError(409, code, 'Conflict', detail);
export const tooManyRequests = (retryAfterSec: number) =>
  new AppError(429, 'rate_limited', 'Too many requests', `Try again in ${retryAfterSec} seconds.`, { retryAfterSec });

export function toProblem(e: AppError, requestId?: string): Problem {
  return {
    type: `https://togetherwego.app/problems/${e.code}`,
    title: e.title,
    status: e.status,
    code: e.code,
    detail: e.detail,
    requestId,
    errors: e.extra.errors,
  };
}
