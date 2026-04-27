import { Router, Request, Response, NextFunction } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../../config/db'
import { authenticate, requireAdmin } from '../../middleware/auth'
import { constants } from '../../config/env'
import { getPagination, paginate } from '../../utils/pagination'
import {
  sendSuccess, sendCreated, sendNoContent,
  NotFoundError, ConflictError, ForbiddenError, ValidationError,
} from '../../utils/response'

const router = Router()
router.use(authenticate, requireAdmin)

const createUserSchema = z.object({
  empId:      z.string().min(2).max(20).toUpperCase(),
  name:       z.string().min(2).max(100),
  department: z.string().min(1).max(60),
  role:       z.enum(['admin', 'employee']).default('employee'),
  password:   z.string().min(6, 'Password must be at least 6 characters'),
})

const updateUserSchema = z.object({
  name:       z.string().min(2).max(100).optional(),
  department: z.string().min(1).max(60).optional(),
  role:       z.enum(['admin', 'employee']).optional(),
})

const resetPasswordSchema = z.object({
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

const selectUser = {
  id:         true,
  empId:      true,
  name:       true,
  department: true,
  role:       true,
  active:     true,
  createdAt:  true,
  _count: { select: { requests: true } },
} as const

// GET /api/v1/users
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pagination = getPagination(req)
    const search     = req.query.search as string | undefined

    const where: any = {}
    if (search) {
      where.OR = [
        { name:  { contains: search, mode: 'insensitive' } },
        { empId: { contains: search, mode: 'insensitive' } },
        { department: { contains: search, mode: 'insensitive' } },
      ]
    }

    const [items, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select:  selectUser,
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
        skip:    (pagination.page - 1) * pagination.limit,
        take:    pagination.limit,
      }),
      prisma.user.count({ where }),
    ])

    sendSuccess(res, paginate(items, total, pagination))
  } catch (err) { next(err) }
})

// GET /api/v1/users/:id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where:  { id: req.params.id },
      select: selectUser,
    })
    if (!user) throw new NotFoundError('User')
    sendSuccess(res, user)
  } catch (err) { next(err) }
})

// POST /api/v1/users
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = createUserSchema.parse(req.body)

    const existing = await prisma.user.findUnique({ where: { empId: data.empId } })
    if (existing) throw new ConflictError(`Employee ID "${data.empId}" already exists`)

    const passwordHash = await bcrypt.hash(data.password, constants.BCRYPT_ROUNDS)

    const user = await prisma.user.create({
      data:   { empId: data.empId, name: data.name, department: data.department, role: data.role, passwordHash },
      select: selectUser,
    })

    sendCreated(res, user)
  } catch (err) { next(err) }
})

// PATCH /api/v1/users/:id
router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updateUserSchema.parse(req.body)
    const user = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!user) throw new NotFoundError('User')

    // Prevent the last admin from being demoted
    if (data.role === 'employee' && user.role === 'admin') {
      const adminCount = await prisma.user.count({ where: { role: 'admin', active: true } })
      if (adminCount <= 1) throw new ValidationError('Cannot demote the last admin')
    }

    const updated = await prisma.user.update({
      where:  { id: req.params.id },
      data,
      select: selectUser,
    })
    sendSuccess(res, updated)
  } catch (err) { next(err) }
})

// POST /api/v1/users/:id/reset-password
router.post('/:id/reset-password', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { password } = resetPasswordSchema.parse(req.body)
    const user = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!user) throw new NotFoundError('User')

    const passwordHash = await bcrypt.hash(password, constants.BCRYPT_ROUNDS)
    await prisma.user.update({ where: { id: req.params.id }, data: { passwordHash } })

    // Invalidate all sessions for this user
    await prisma.session.deleteMany({ where: { userId: req.params.id } })

    sendNoContent(res)
  } catch (err) { next(err) }
})

// POST /api/v1/users/:id/toggle-active
router.post('/:id/toggle-active', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const caller = req.user!
    if (caller.sub === req.params.id) throw new ForbiddenError('Cannot deactivate yourself')

    const user = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!user) throw new NotFoundError('User')

    if (user.active) {
      // Check open requests before deactivating
      const openRequests = await prisma.request.count({
        where: { userId: req.params.id, status: { in: ['Pending', 'Approved'] } },
      })
      if (openRequests > 0) {
        throw new ConflictError(`${openRequests} open request(s) exist for this user`)
      }
      // Invalidate sessions
      await prisma.session.deleteMany({ where: { userId: req.params.id } })
    }

    const updated = await prisma.user.update({
      where:  { id: req.params.id },
      data:   { active: !user.active },
      select: selectUser,
    })
    sendSuccess(res, updated)
  } catch (err) { next(err) }
})

export default router
