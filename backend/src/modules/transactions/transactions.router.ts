import { Router, Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { prisma } from '../../config/db'
import { authenticate, requireAdmin } from '../../middleware/auth'
import { getPagination, paginate } from '../../utils/pagination'
import { sendSuccess } from '../../utils/response'

const router = Router()
router.use(authenticate)

const txFilters = z.object({
  type:   z.enum(['all', 'IN', 'OUT']).default('all'),
  date:   z.string().optional(), // YYYY-MM-DD
  itemId: z.string().optional(),
})

const selectTransaction = {
  id:        true,
  type:      true,
  qty:       true,
  reference: true,
  date:      true,
  item: { select: { id: true, name: true, category: true, unit: true } },
  user: { select: { id: true, name: true, empId: true, department: true } },
} as const

// GET /api/v1/transactions
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pagination = getPagination(req)
    const filters    = txFilters.parse(req.query)
    const caller     = req.user!

    const where: any = {}

    // Employees only see their own transactions
    if (caller.role === 'employee') where.userId = caller.sub

    if (filters.type !== 'all') where.type   = filters.type
    if (filters.itemId)         where.itemId  = filters.itemId

    if (filters.date) {
      const start = new Date(filters.date)
      const end   = new Date(filters.date)
      end.setDate(end.getDate() + 1)
      where.date  = { gte: start, lt: end }
    }

    const [items, total] = await prisma.$transaction([
      prisma.transaction.findMany({
        where,
        select:  selectTransaction,
        orderBy: { date: 'desc' },
        skip:    (pagination.page - 1) * pagination.limit,
        take:    pagination.limit,
      }),
      prisma.transaction.count({ where }),
    ])

    // Summary for the filtered set
    const summary = await prisma.transaction.groupBy({
      by:     ['type'],
      where,
      _sum:   { qty: true },
      _count: { id: true },
    })

    const inSummary  = summary.find(s => s.type === 'IN')
    const outSummary = summary.find(s => s.type === 'OUT')

    sendSuccess(res, {
      ...paginate(items, total, pagination),
      summary: {
        totalIn:   inSummary?._sum.qty  ?? 0,
        totalOut:  outSummary?._sum.qty ?? 0,
        countIn:   inSummary?._count.id  ?? 0,
        countOut:  outSummary?._count.id ?? 0,
      },
    })
  } catch (err) { next(err) }
})

// GET /api/v1/transactions/export  (admin only — CSV data)
router.get('/export', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const transactions = await prisma.transaction.findMany({
      select:  selectTransaction,
      orderBy: { date: 'desc' },
    })

    const rows = [
      ['ID', 'Type', 'Item', 'Category', 'Unit', 'Qty', 'Reference', 'User', 'Department', 'Date'],
      ...transactions.map(t => [
        t.id,
        t.type,
        t.item.name,
        t.item.category,
        t.item.unit,
        t.qty,
        t.reference ?? '',
        t.user?.name ?? 'System',
        t.user?.department ?? '',
        new Date(t.date).toISOString(),
      ]),
    ]

    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')

    res.setHeader('Content-Type', 'text/csv')
    res.setHeader('Content-Disposition', `attachment; filename="transactions_${new Date().toISOString().split('T')[0]}.csv"`)
    res.send(csv)
  } catch (err) { next(err) }
})

export default router
