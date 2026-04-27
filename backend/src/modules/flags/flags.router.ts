import { Router, Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { prisma } from '../../config/db'
import { authenticate, requireAdmin } from '../../middleware/auth'
import { sendSuccess } from '../../utils/response'

const router = Router()
router.use(authenticate)

// GET /api/v1/flags  — all users can read flags
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const flags = await prisma.featureFlag.findMany({ orderBy: { key: 'asc' } })
    const map   = Object.fromEntries(flags.map(f => [f.key, f.enabled]))
    sendSuccess(res, map)
  } catch (err) { next(err) }
})

// PATCH /api/v1/flags/:key  — admin only
router.patch('/:key', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body)
    const flag = await prisma.featureFlag.upsert({
      where:  { key: req.params.key },
      update: { enabled },
      create: { key: req.params.key, enabled },
    })
    sendSuccess(res, flag)
  } catch (err) { next(err) }
})

export default router
