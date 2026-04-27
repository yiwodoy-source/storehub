import { Request, Response, NextFunction } from 'express'
import { verifyAccessToken, AccessTokenPayload } from '../utils/jwt'
import { AuthError, ForbiddenError } from '../utils/response'

// Extend Express Request to carry the authenticated user
declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload
    }
  }
}

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    throw new AuthError('Missing Authorization header')
  }
  const token = authHeader.slice(7)
  req.user = verifyAccessToken(token)
  next()
}

export const requireAdmin = (req: Request, _res: Response, next: NextFunction): void => {
  if (!req.user) throw new AuthError()
  if (req.user.role !== 'admin') throw new ForbiddenError('Admin access required')
  next()
}

export const requireSelfOrAdmin = (userIdParam = 'id') => (
  req: Request, _res: Response, next: NextFunction,
): void => {
  if (!req.user) throw new AuthError()
  const targetId = req.params[userIdParam]
  if (req.user.role !== 'admin' && req.user.sub !== targetId) {
    throw new ForbiddenError()
  }
  next()
}
