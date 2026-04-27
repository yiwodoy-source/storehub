import { Router, Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { prisma } from '../../config/db'
import { authenticate, requireAdmin } from '../../middleware/auth'
import { getPagination, paginate } from '../../utils/pagination'
import {
  sendSuccess, sendCreated,
  NotFoundError, ConflictError, ValidationError, ForbiddenError,
} from '../../utils/response'

const router = Router()
router.use(authenticate)

const createRequestSchema = z.object({
  itemId:   z.string().min(1),
  qty:      z.number().int().positive(),
  userId:   z.string().optional(), // admin can specify another user
})

const issueSchema = z.object({
  expectedVersion: z.number().int().positive(),
})

const requestFilters = z.object({
  status: z.enum(['all', 'Pending', 'Approved', 'Issued', 'Rejected', 'Cancelled']).default('all'),
})

const selectRequest = {
  id:       true,
  qty:      true,
  status:   true,
  createdAt: true,
  updatedAt: true,
  issuedAt: true,
  user:     { select: { id: true, name: true, empId: true, department: true } },
  item:     { select: { id: true, name: true, unit: true, stock: true, reservedQty: true, version: true } },
  issuedBy: { select: { id: true, name: true } },
} as const

// GET /api/v1/requests
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pagination = getPagination(req)
    const filters    = requestFilters.parse(req.query)
    const user       = req.user!

    const where: any = {}
    if (user.role === 'employee') where.userId = user.sub
    if (filters.status !== 'all') where.status = filters.status

    const [items, total] = await prisma.$transaction([
      prisma.request.findMany({
        where,
        select:  selectRequest,
        orderBy: { createdAt: 'desc' },
        skip:    (pagination.page - 1) * pagination.limit,
        take:    pagination.limit,
      }),
      prisma.request.count({ where }),
    ])

    sendSuccess(res, paginate(items, total, pagination))
  } catch (err) { next(err) }
})

// GET /api/v1/requests/pending-count  (for badge)
router.get('/pending-count', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await prisma.request.count({
      where: { status: { in: ['Pending', 'Approved'] } },
    })
    sendSuccess(res, { count })
  } catch (err) { next(err) }
})

// GET /api/v1/requests/:id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const request = await prisma.request.findUnique({
      where:  { id: req.params.id },
      select: selectRequest,
    })
    if (!request) throw new NotFoundError('Request')
    // Employees can only view their own requests
    if (req.user!.role === 'employee' && request.user.id !== req.user!.sub) {
      throw new ForbiddenError()
    }
    sendSuccess(res, request)
  } catch (err) { next(err) }
})

// POST /api/v1/requests
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body   = createRequestSchema.parse(req.body)
    const caller = req.user!

    // Determine the requesting user
    let targetUserId = caller.sub
    if (body.userId && caller.role === 'admin') {
      targetUserId = body.userId
    } else if (body.userId && body.userId !== caller.sub) {
      throw new ForbiddenError('Cannot submit requests on behalf of others')
    }

    const targetUser = await prisma.user.findUnique({
      where:  { id: targetUserId },
      select: { id: true, active: true, name: true, department: true },
    })
    if (!targetUser || !targetUser.active) throw new NotFoundError('User')

    const request = await prisma.$transaction(async tx => {
      const item = await tx.item.findFirst({
        where: { id: body.itemId, deletedAt: null },
      })
      if (!item) throw new NotFoundError('Item')

      const available = item.stock - item.reservedQty
      if (body.qty > available) {
        throw new ValidationError(
          `Only ${available} available (stock: ${item.stock}, reserved: ${item.reservedQty})`
        )
      }

      // Reserve stock
      await tx.item.update({
        where: { id: body.itemId },
        data:  { reservedQty: { increment: body.qty } },
      })

      return tx.request.create({
        data:   { userId: targetUserId, itemId: body.itemId, qty: body.qty },
        select: selectRequest,
      })
    })

    sendCreated(res, request)
  } catch (err) { next(err) }
})

// POST /api/v1/requests/:id/approve  (admin only)
router.post('/:id/approve', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const request = await prisma.request.findUnique({ where: { id: req.params.id } })
    if (!request) throw new NotFoundError('Request')
    if (request.status !== 'Pending') {
      throw new ConflictError(`Cannot approve a request with status: ${request.status}`)
    }
    const updated = await prisma.request.update({
      where:  { id: req.params.id },
      data:   { status: 'Approved' },
      select: selectRequest,
    })
    sendSuccess(res, updated)
  } catch (err) { next(err) }
})

// POST /api/v1/requests/:id/reject  (admin only)
router.post('/:id/reject', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const request = await prisma.request.findUnique({ where: { id: req.params.id } })
    if (!request) throw new NotFoundError('Request')
    if (!['Pending', 'Approved'].includes(request.status)) {
      throw new ConflictError(`Cannot reject a request with status: ${request.status}`)
    }
    await prisma.$transaction(async tx => {
      // Release reservation
      await tx.item.update({
        where: { id: request.itemId },
        data:  { reservedQty: { decrement: request.qty } },
      })
      await tx.request.update({
        where: { id: req.params.id },
        data:  { status: 'Rejected' },
      })
    })
    const updated = await prisma.request.findUnique({ where: { id: req.params.id }, select: selectRequest })
    sendSuccess(res, updated)
  } catch (err) { next(err) }
})

// POST /api/v1/requests/:id/cancel  (employee — own request only)
router.post('/:id/cancel', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const request = await prisma.request.findUnique({ where: { id: req.params.id } })
    if (!request) throw new NotFoundError('Request')
    if (request.userId !== req.user!.sub && req.user!.role !== 'admin') {
      throw new ForbiddenError('You can only cancel your own requests')
    }
    if (request.status !== 'Pending') {
      throw new ConflictError('Only Pending requests can be cancelled')
    }
    await prisma.$transaction(async tx => {
      await tx.item.update({
        where: { id: request.itemId },
        data:  { reservedQty: { decrement: request.qty } },
      })
      await tx.request.update({
        where: { id: req.params.id },
        data:  { status: 'Cancelled' },
      })
    })
    const updated = await prisma.request.findUnique({ where: { id: req.params.id }, select: selectRequest })
    sendSuccess(res, updated)
  } catch (err) { next(err) }
})

// POST /api/v1/requests/:id/issue  (admin only — optimistic locking)
router.post('/:id/issue', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { expectedVersion } = issueSchema.parse(req.body)
    const caller = req.user!

    const result = await prisma.$transaction(async tx => {
      const request = await tx.request.findUnique({
        where:   { id: req.params.id },
        include: { item: true },
      })
      if (!request) throw new NotFoundError('Request')
      if (request.status !== 'Approved') {
        throw new ConflictError('Request must be Approved before issuing')
      }

      const item = request.item
      // Optimistic concurrency check
      if (item.version !== expectedVersion) {
        const err = new ConflictError(
          `${item.name} was modified by another user. Current stock: ${item.stock}.`
        ) as any
        err.data = { currentStock: item.stock, currentVersion: item.version }
        throw err
      }
      if (item.stock < request.qty) {
        throw new ValidationError(`Insufficient stock: only ${item.stock} available`)
      }

      // Deduct stock, release reservation, increment version
      await tx.item.update({
        where: { id: item.id },
        data: {
          stock:       { decrement: request.qty },
          reservedQty: { decrement: request.qty },
          version:     { increment: 1 },
        },
      })

      // Mark as issued
      await tx.request.update({
        where: { id: req.params.id },
        data: {
          status:      'Issued',
          issuedAt:    new Date(),
          issuedById:  caller.sub,
        },
      })

      // Write transaction log
      await tx.transaction.create({
        data: {
          itemId:    item.id,
          userId:    caller.sub,
          type:      'OUT',
          qty:       request.qty,
          reference: `${request.id} — issued to user`,
        },
      })

      return tx.request.findUnique({ where: { id: req.params.id }, select: selectRequest })
    })

    sendSuccess(res, result)
  } catch (err) { next(err) }
})

export default router
