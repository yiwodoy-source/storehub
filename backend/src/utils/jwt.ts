import jwt from 'jsonwebtoken'
import { env } from '../config/env'
import { AuthError } from './response'

export interface AccessTokenPayload {
  sub:        string // user id
  empId:      string
  name:       string
  role:       'admin' | 'employee'
  department: string
}

export interface RefreshTokenPayload {
  sub:       string // user id
  sessionId: string
}

export const signAccessToken = (payload: AccessTokenPayload): string =>
  jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES as jwt.SignOptions['expiresIn'] })

export const signRefreshToken = (payload: RefreshTokenPayload): string =>
  jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES as jwt.SignOptions['expiresIn'] })

export const verifyAccessToken = (token: string): AccessTokenPayload => {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload
  } catch {
    throw new AuthError('Invalid or expired access token')
  }
}

export const verifyRefreshToken = (token: string): RefreshTokenPayload => {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload
  } catch {
    throw new AuthError('Invalid or expired refresh token')
  }
}
