import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodTypeAny } from 'zod';
import { formatZodError, ValidationDetail } from './validation';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly error: string,
    public readonly details?: ValidationDetail[],
  ) {
    super(error);
    this.name = 'AppError';
  }
}

export function parseOrThrow<T>(schema: ZodTypeAny, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new AppError(400, 'Validation failed', formatZodError(parsed.error));
  }
  return parsed.data as T;
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const body: { error: string; details?: ValidationDetail[] } = {
      error: err.error,
    };
    if (err.details) {
      body.details = err.details;
    }
    res.status(err.status).json(body);
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
}
