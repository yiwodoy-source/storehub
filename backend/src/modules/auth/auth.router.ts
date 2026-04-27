import { Router, Request, Response, NextFunction } from 'express'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { z } from 'zod'
import { prisma } from '../../config/db'
import { env, constants } from '../../config/env'
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt'
import { authenticate } from '../../middleware/auth'
import { AuthError, sendSuccess, sendNoContent } from '../../utils/response'

const router = Router()

const loginSchema = z.object({
  empId:    z.string().min(1).toUpperCase(),
  password: z.string().min(1),
})

// POST /api/v1/auth/login
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { empId, password } = loginSchema.parse(req.body)

    const user = await prisma.user.findUnique({ where: { empId } })
    if (!user || !user.active) throw new AuthError('Invalid credentials or account deactivated')

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) throw new AuthError('Invalid credentials or account deactivated')

    // Create session with hashed refresh token
    const rawRefreshToken = crypto.randomBytes(64).toString('hex')
    const refreshTokenHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex')

    const session = await prisma.session.create({
      data: {
        userId:           user.id,
        refreshTokenHash,
        expiresAt: new Date(Date.now() + constants.REFRESH_TOKEN_EXPIRY),
      },
    })

    const accessToken  = signAccessToken({
      sub: user.id, empId: user.empId, name: user.name,
      role: user.role, department: user.department,
    })
    const refreshToken = signRefreshToken({ sub: user.id, sessionId: session.id })

    // Set refresh token as httpOnly cookie
    res.cookie(constants.COOKIE_NAME, rawRefreshToken, {
      httpOnly: true,
      secure:   env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge:   constants.REFRESH_TOKEN_EXPIRY,
      path:     '/api/v1/auth',
    })

    sendSuccess(res, {
      accessToken,
      user: {
        id:         user.id,
        empId:      user.empId,
        name:       user.name,
        role:       user.role,
        department: user.department,
      },
    })
  } catch (err) { next(err) }
})

// POST /api/v1/auth/refresh
router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawToken = req.cookies?.[constants.COOKIE_NAME]
    if (!rawToken) throw new AuthError('No refresh token')

    const payload = verifyRefreshToken(rawToken)
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex')

    const session = await prisma.session.findFirst({
      where: { id: payload.sessionId, userId: payload.sub, refreshTokenHash: tokenHash },
      include: { user: true },
    })

    if (!session || session.expiresAt < new Date()) throw new AuthError('Session expired')
    if (!session.user.active) throw new AuthError('Account deactivated')

    const accessToken = signAccessToken({
      sub:        session.user.id,
      empId:      session.user.empId,
      name:       session.user.name,
      role:       session.user.role,
      department: session.user.department,
    })

    sendSuccess(res, { accessToken })
  } catch (err) { next(err) }
})

// POST /api/v1/auth/logout
router.post('/logout', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Delete all sessions for this user
    await prisma.session.deleteMany({ where: { userId: req.user!.sub } })
    res.clearCookie(constants.COOKIE_NAME, { path: '/api/v1/auth' })
    sendNoContent(res)
  } catch (err) { next(err) }
})

// GET /api/v1/auth/me
router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where:  { id: req.user!.sub },
      select: { id: true, empId: true, name: true, role: true, department: true, active: true },
    })
    if (!user || !user.active) throw new AuthError()
    sendSuccess(res, user)
  } catch (err) { next(err) }
})

export default router
