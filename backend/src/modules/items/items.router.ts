import { Router, Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { prisma } from '../../config/db'
import { authenticate, requireAdmin } from '../../middleware/auth'
import { getPagination, paginate } from '../../utils/pagination'
import {
  sendSuccess, sendCreated, sendNoContent,
  NotFoundError, ConflictError, ValidationError,
} from '../../utils/response'

const router = Router()
router.use(authenticate)

const createItemSchema = z.object({
  name:     z.string().min(1).max(120),
  category: z.string().min(1).max(60),
  unit:     z.string().min(1).max(30),
  stock:    z.number().int().min(0).default(0),
  minStock: z.number().int().min(0).default(10),
})

const updateItemSchema = z.object({
  name:     z.string().min(1).max(120).optional(),
  category: z.string().min(1).max(60).optional(),
  unit:     z.string().min(1).max(30).optional(),
  minStock: z.number().int().min(0).optional(),
})

const restockSchema = z.object({
  qty:       z.number().int().positive(),
  reference: z.string().max(200).optional(),
})

const itemFilters = z.object({
  category: z.string().optional(),
  stock:    z.enum(['all', 'low', 'ok', 'out']).default('all'),
  search:   z.string().optional(),
})

// GET /api/v1/items
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pagination = getPagination(req)
    const filters    = itemFilters.parse(req.query)

    const where: any = { deletedAt: null }

    if (filters.category && filters.category !== 'all') {
      where.category = { equals: filters.category, mode: 'insensitive' }
    }
    if (filters.search) {
      where.OR = [
        { name:     { contains: filters.search, mode: 'insensitive' } },
        { category: { contains: filters.search, mode: 'insensitive' } },
      ]
    }
    if (filters.stock === 'out') {
      where.stock = 0
    } else if (filters.stock === 'low') {
      where.AND = [{ stock: { gt: 0 } }, { stock: { lte: prisma.item.fields.minStock } }]
    } else if (filters.stock === 'ok') {
      // stock > minStock — handled post-query for simplicity since it's a column comparison
    }

    let items = await prisma.item.findMany({
      where,
      orderBy: { name: 'asc' },
      skip:  (pagination.page - 1) * pagination.limit,
      take:  pagination.limit,
    })

    // Low/ok stock filter requires column comparison — do it in memory for correctness
    if (filters.stock === 'low') {
      items = items.filter(i => i.stock > 0 && i.stock <= i.minStock)
    } else if (filters.stock === 'ok') {
      items = items.filter(i => i.stock > i.minStock)
    }

    const total = await prisma.item.count({ where })
    sendSuccess(res, paginate(items, total, pagination))
  } catch (err) { next(err) }
})

// GET /api/v1/items/categories
router.get('/categories', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const categories = await prisma.item.findMany({
      where:   { deletedAt: null },
      select:  { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    })
    sendSuccess(res, categories.map(c => c.category))
  } catch (err) { next(err) }
})

// GET /api/v1/items/:id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const item = await prisma.item.findFirst({
      where: { id: req.params.id, deletedAt: null },
    })
    if (!item) throw new NotFoundError('Item')
    sendSuccess(res, item)
  } catch (err) { next(err) }
})

// POST /api/v1/items  (admin only)
router.post('/', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = createItemSchema.parse(req.body)

    const dup = await prisma.item.findFirst({
      where: {
        name:      { equals: data.name,     mode: 'insensitive' },
        category:  { equals: data.category, mode: 'insensitive' },
        deletedAt: null,
      },
    })
    if (dup) throw new ConflictError(`Duplicate: "${dup.name}" already exists in ${dup.category}`)

    const item = await prisma.$transaction(async tx => {
      const created = await tx.item.create({ data: {
        name: data.name, category: data.category, unit: data.unit,
        stock: data.stock, minStock: data.minStock,
      }})
      if (data.stock > 0) {
        await tx.transaction.create({
          data: { itemId: created.id, type: 'IN', qty: data.stock, reference: 'Initial Stock' },
        })
      }
      return created
    })

    sendCreated(res, item)
  } catch (err) { next(err) }
})

// PATCH /api/v1/items/:id  (admin only)
router.patch('/:id', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updateItemSchema.parse(req.body)
    const item = await prisma.item.findFirst({ where: { id: req.params.id, deletedAt: null } })
    if (!item) throw new NotFoundError('Item')

    const updated = await prisma.item.update({
      where: { id: req.params.id },
      data:  { ...data, version: { increment: 1 } },
    })
    sendSuccess(res, updated)
  } catch (err) { next(err) }
})

// DELETE /api/v1/items/:id  (admin only — soft delete)
router.delete('/:id', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const item = await prisma.item.findFirst({ where: { id: req.params.id, deletedAt: null } })
    if (!item) throw new NotFoundError('Item')

    const openRequests = await prisma.request.count({
      where: { itemId: req.params.id, status: { in: ['Pending', 'Approved'] } },
    })
    if (openRequests > 0) {
      throw new ConflictError(`Cannot delete: ${openRequests} open request(s) exist`)
    }

    await prisma.item.update({
      where: { id: req.params.id },
      data:  { deletedAt: new Date() },
    })
    sendNoContent(res)
  } catch (err) { next(err) }
})

// POST /api/v1/items/:id/restock  (admin only)
router.post('/:id/restock', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { qty, reference } = restockSchema.parse(req.body)
    const item = await prisma.item.findFirst({ where: { id: req.params.id, deletedAt: null } })
    if (!item) throw new NotFoundError('Item')

    const updated = await prisma.$transaction(async tx => {
      const u = await tx.item.update({
        where: { id: req.params.id },
        data:  { stock: { increment: qty }, version: { increment: 1 } },
      })
      await tx.transaction.create({
        data: {
          itemId:    req.params.id,
          userId:    req.user!.sub,
          type:      'IN',
          qty,
          reference: reference ?? 'Restock',
        },
      })
      return u
    })

    sendSuccess(res, updated)
  } catch (err) { next(err) }
})

export default router
