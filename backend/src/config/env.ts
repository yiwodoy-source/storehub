import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV:             z.enum(['development', 'production', 'test']).default('development'),
  PORT:                 z.string().default('4000'),
  DATABASE_URL:         z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET:    z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars'),
  JWT_REFRESH_SECRET:   z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars'),
  JWT_ACCESS_EXPIRES:   z.string().default('15m'),
  JWT_REFRESH_EXPIRES:  z.string().default('7d'),
  CORS_ORIGIN:          z.string().default('http://localhost:5173'),
  BCRYPT_ROUNDS:        z.string().default('12'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌  Invalid environment variables:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data

export const constants = {
  BCRYPT_ROUNDS:        parseInt(env.BCRYPT_ROUNDS),
  REFRESH_TOKEN_EXPIRY: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
  COOKIE_NAME:          'storehub_refresh',
} as const
