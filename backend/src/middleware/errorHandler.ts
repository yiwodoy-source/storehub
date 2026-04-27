import { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { AppError } from '../utils/response'
import { env } from '../config/env'

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  // Zod validation errors
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      code:    'VALIDATION_ERROR',
      message: 'Invalid request data',
      errors:  err.flatten().fieldErrors,
    })
    return
  }

  // Known application errors
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code:    err.code ?? 'ERROR',
      message: err.message,
      ...((err as any).data ? { data: (err as any).data } : {}),
    })
    return
  }

  // Prisma unique constraint violation
  if ((err as any)?.code === 'P2002') {
    res.status(409).json({
      success: false,
      code:    'CONFLICT',
      message: 'A record with this value already exists',
    })
    return
  }

  // Prisma record not found
  if ((err as any)?.code === 'P2025') {
    res.status(404).json({
      success: false,
      code:    'NOT_FOUND',
      message: 'Record not found',
    })
    return
  }

  // Unknown errors
  console.error('[Unhandled Error]', err)
  res.status(500).json({
    success: false,
    code:    'INTERNAL_SERVER_ERROR',
    message: env.NODE_ENV === 'production' ? 'Something went wrong' : String(err),
  })
}
