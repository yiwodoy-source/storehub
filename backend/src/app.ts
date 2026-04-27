import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import morgan from 'morgan'
import rateLimit from 'express-rate-limit'

import { env } from './config/env'
import { errorHandler } from './middleware/errorHandler'

import authRouter         from './modules/auth/auth.router'
import itemsRouter        from './modules/items/items.router'
import requestsRouter     from './modules/requests/requests.router'
import transactionsRouter from './modules/transactions/transactions.router'
import usersRouter        from './modules/users/users.router'
import reportingRouter    from './modules/reporting/reporting.router'
import flagsRouter        from './modules/flags/flags.router'

const app = express()

// ── Security ────────────────────────────────────────
app.use(helmet())
app.set('trust proxy', 1)

// ── CORS ────────────────────────────────────────────
app.use(cors({
  origin:      env.CORS_ORIGIN.split(',').map(s => s.trim()),
  credentials: true,
  methods:     ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))

// ── Rate limiting ────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max:      500,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests, please try again later.' },
})

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      20, // strict on auth endpoints
  standardHeaders: true,
  legacyHeaders:   false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many login attempts, please try again later.' },
})

app.use(globalLimiter)

// ── Parsing ──────────────────────────────────────────
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))
app.use(cookieParser())
app.use(compression())

// ── Logging ──────────────────────────────────────────
if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'))
}

// ── Health check ─────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), env: env.NODE_ENV })
})

// ── Routes ────────────────────────────────────────────
app.use('/api/v1/auth',         authLimiter, authRouter)
app.use('/api/v1/items',        itemsRouter)
app.use('/api/v1/requests',     requestsRouter)
app.use('/api/v1/transactions', transactionsRouter)
app.use('/api/v1/users',        usersRouter)
app.use('/api/v1/reporting',    reportingRouter)
app.use('/api/v1/flags',        flagsRouter)

// ── 404 handler ───────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Route not found' })
})

// ── Global error handler ──────────────────────────────
app.use(errorHandler)

// ── Start ─────────────────────────────────────────────
const PORT = parseInt(env.PORT)
app.listen(PORT, () => {
  console.log(`\n🚀 StoreHub API running on port ${PORT}`)
  console.log(`   Environment : ${env.NODE_ENV}`)
  console.log(`   CORS origin : ${env.CORS_ORIGIN}`)
  console.log(`   Health      : http://localhost:${PORT}/health\n`)
})

export default app
