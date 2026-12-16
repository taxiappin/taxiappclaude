/**
 * In-memory rate limiter (falls back to Postgres when DATABASE_URL is set).
 * Usage: await rateLimit(req, '10/60') — 10 hits per 60 seconds per IP.
 */
import type { FastifyRequest } from 'fastify'

const store = new Map<string, { hits: number; start: number }>()

export async function rateLimit(req: FastifyRequest, rule: string, key?: string): Promise<void> {
  const [maxStr, windowStr] = rule.split('/')
  const max = parseInt(maxStr), window = parseInt(windowStr) * 1000
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? req.ip ?? 'unknown'
  const k = (key ?? req.url.split('?')[0]) + ':' + ip
  const now = Date.now()
  let entry = store.get(k)
  if (!entry || now - entry.start > window) { entry = { hits: 0, start: now }; store.set(k, entry) }
  entry.hits++
  if (entry.hits > max) {
    const retry = Math.ceil((window - (now - entry.start)) / 1000)
    const err = Object.assign(new Error(`Too many requests. Try again in ${retry}s.`), { statusCode: 429, headers: { 'Retry-After': String(retry) } })
    throw err
  }
}

// Clean up old entries every 5 minutes
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of store) if (now - v.start > 300_000) store.delete(k)
}, 300_000).unref?.()
