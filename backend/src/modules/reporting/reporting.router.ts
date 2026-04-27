import { Router, Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { prisma } from '../../config/db'
import { authenticate, requireAdmin } from '../../middleware/auth'
import { sendSuccess } from '../../utils/response'

const router = Router()
router.use(authenticate, requireAdmin)

const periodSchema = z.object({
  period: z.enum(['7d', '30d', '90d', 'all']).default('30d'),
})

function getPeriodStart(period: string): Date | null {
  if (period === 'all') return null
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

// GET /api/v1/reporting/dashboard  — summary stats
router.get('/dashboard', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [
      totalItems,
      activeItems,
      lowStockItems,
      outOfStockItems,
      pendingRequests,
      approvedRequests,
    ] = await prisma.$transaction([
      prisma.item.count({ where: { deletedAt: null } }),
      prisma.item.count({ where: { deletedAt: null, stock: { gt: 0 } } }),
      // Low stock = stock > 0 AND stock <= minStock — raw query needed for column comparison
      prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM items
        WHERE deleted_at IS NULL AND stock > 0 AND stock <= min_stock
      `,
      prisma.item.count({ where: { deletedAt: null, stock: 0 } }),
      prisma.request.count({ where: { status: 'Pending' } }),
      prisma.request.count({ where: { status: 'Approved' } }),
    ])

    const totalStock = await prisma.item.aggregate({
      where: { deletedAt: null },
      _sum:  { stock: true },
    })

    sendSuccess(res, {
      totalItems,
      activeItems,
      lowStockItems:   Number((lowStockItems as any)[0].count),
      outOfStockItems,
      totalStock:      totalStock._sum.stock ?? 0,
      pendingRequests,
      approvedRequests,
    })
  } catch (err) { next(err) }
})

// GET /api/v1/reporting/consumption  — by department
router.get('/consumption', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { period } = periodSchema.parse(req.query)
    const start      = getPeriodStart(period)

    const transactions = await prisma.transaction.findMany({
      where: {
        type: 'OUT',
        ...(start ? { date: { gte: start } } : {}),
      },
      include: {
        user: { select: { department: true } },
        item: { select: { name: true, category: true } },
      },
    })

    // Group by department
    const deptMap: Record<string, number> = {}
    transactions.forEach(t => {
      const dept = t.user?.department ?? 'Unknown'
      deptMap[dept] = (deptMap[dept] ?? 0) + t.qty
    })

    // Group by item
    const itemMap: Record<string, number> = {}
    transactions.forEach(t => {
      itemMap[t.item.name] = (itemMap[t.item.name] ?? 0) + t.qty
    })

    const byDepartment = Object.entries(deptMap)
      .sort((a, b) => b[1] - a[1])
      .map(([department, qty]) => ({ department, qty }))

    const topItems = Object.entries(itemMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, qty]) => ({ name, qty }))

    sendSuccess(res, { byDepartment, topItems, period })
  } catch (err) { next(err) }
})

// GET /api/v1/reporting/stockout-risk
router.get('/stockout-risk', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.item.findMany({
      where:   { deletedAt: null, stock: { gt: 0 } },
      include: { transactions: { where: { type: 'OUT' }, orderBy: { date: 'asc' } } },
    })

    const risks = items
      .map(item => {
        const outTxns = item.transactions
        if (outTxns.length < 2) return { ...item, daysLeft: null, rate: 0, status: 'insufficient' as const }

        const first    = new Date(outTxns[0].date).getTime()
        const last     = new Date(outTxns[outTxns.length - 1].date).getTime()
        const spanDays = Math.max(1, (last - first) / (86400000 * (outTxns.length - 1)))
        const totalOut = outTxns.reduce((s, t) => s + t.qty, 0)
        const rate     = totalOut / spanDays
        const daysLeft = Math.floor(item.stock / Math.max(0.001, rate))

        return {
          id:       item.id,
          name:     item.name,
          category: item.category,
          unit:     item.unit,
          stock:    item.stock,
          daysLeft,
          rate:     Math.round(rate * 10) / 10,
          status:   daysLeft <= 3 ? 'critical' : daysLeft <= 7 ? 'warning' : 'ok' as const,
        }
      })
      .filter(i => i.daysLeft !== null)
      .sort((a, b) => (a.daysLeft as number) - (b.daysLeft as number))

    sendSuccess(res, risks)
  } catch (err) { next(err) }
})

// GET /api/v1/reporting/period-comparison
router.get('/period-comparison', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const now       = new Date()
    const thisStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const lastStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)

    const [thisTxns, lastTxns, thisReqs, lastReqs] = await prisma.$transaction([
      prisma.transaction.findMany({ where: { type: 'OUT', date: { gte: thisStart } } }),
      prisma.transaction.findMany({ where: { type: 'OUT', date: { gte: lastStart, lt: thisStart } } }),
      prisma.request.findMany({ where: { createdAt: { gte: thisStart } } }),
      prisma.request.findMany({ where: { createdAt: { gte: lastStart, lt: thisStart } } }),
    ])

    const thisQty  = thisTxns.reduce((s, t) => s + t.qty, 0)
    const lastQty  = lastTxns.reduce((s, t) => s + t.qty, 0)
    const changePct = lastQty === 0 ? 0 : Math.round(((thisQty - lastQty) / lastQty) * 100)

    sendSuccess(res, {
      thisMonth: {
        qty:      thisQty,
        txns:     thisTxns.length,
        requests: thisReqs.length,
        issued:   thisReqs.filter(r => r.status === 'Issued').length,
      },
      lastMonth: {
        qty:      lastQty,
        txns:     lastTxns.length,
        requests: lastReqs.length,
        issued:   lastReqs.filter(r => r.status === 'Issued').length,
      },
      changePct,
    })
  } catch (err) { next(err) }
})

export default router
