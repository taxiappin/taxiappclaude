import Fastify from 'fastify'
import cors from '@fastify/cors'
import websocket from '@fastify/websocket'
import fstatic from '@fastify/static'
import { existsSync, readFileSync } from 'node:fs'
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiErr, createCore, type Env } from '../../shared/core.ts'
import { openStore } from './store.ts'
import { hub } from './hub.ts'
import { rateLimit } from './rate-limit.ts'

const __dir = fileURLToPath(new URL('.', import.meta.url))
const SECRET = process.env.JWT_SECRET ?? 'dev-secret-change-me'
if (process.env.NODE_ENV === 'production' && SECRET === 'dev-secret-change-me')
  throw new Error('Set JWT_SECRET in production')
const sign = (p: string) => createHmac('sha256', SECRET).update(p).digest('base64url')

export async function buildApp(opts: { dbFile?: string; demo?: boolean; speed?: number } = {}) {
  const demo = opts.demo ?? process.env.DEMO_MODE !== 'false'
  const store = openStore(opts.dbFile ?? process.env.DB_FILE ?? join(__dir, '../data/db.json'))
  const env: Env = {
    now: () => Date.now(),
    id: (p) => p + randomBytes(6).toString('hex'),
    save: store.save,
    emit: (u, m) => hub.send(u, m),
    demo,
    speed: opts.speed,
    hash: (pw) => { const salt = randomBytes(16).toString('hex'); return salt + ':' + scryptSync(pw, salt, 32).toString('hex') },
    verify: (pw, stored) => { const [salt, h] = stored.split(':'); if (!salt || !h) return false; const a = scryptSync(pw, salt, 32), b = Buffer.from(h, 'hex'); return a.length === b.length && timingSafeEqual(a, b) },
    makeToken: (uid) => { const p = Buffer.from(JSON.stringify({ u: uid, e: Date.now() + 30 * 864e5 })).toString('base64url'); return p + '.' + sign(p) },
    readToken: (t) => { if (!t) return null; const [p, s] = (t ?? '').replace(/^Bearer /, '').split('.'); if (!p || !s) return null; const a = Buffer.from(sign(p)), b = Buffer.from(s); if (a.length !== b.length || !timingSafeEqual(a, b)) return null; try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.e > Date.now() ? d.u : null } catch { return null } },
    later: (fn, ms) => { setTimeout(fn, ms).unref?.() },
  }
  const core = createCore(store.db, env)
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test' && { level: 'warn' },
    bodyLimit: 64 * 1024,
  })

  // ---- multipart for uploads ----
  try { const mp = await import('@fastify/multipart'); await app.register(mp.default, { limits: { fileSize: 5 * 1024 * 1024 } }) } catch {}

  // ---- JSON parser ----
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    try { done(null, body ? JSON.parse(body as string) : {}) } catch { done(Object.assign(new Error('Invalid JSON'), { statusCode: 400 }), undefined) }
  })

  await app.register(cors, { origin: true })
  await app.register(websocket)

  // ---- security headers ----
  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('X-Frame-Options', 'SAMEORIGIN')
    reply.header('X-XSS-Protection', '1; mode=block')
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  })

  app.setErrorHandler((e: any, _req, reply) => {
    if (e instanceof ApiErr) return reply.code(e.code).send({ error: e.message })
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: 'Bad request' })
    app.log.error(e); reply.code(500).send({ error: 'Something went wrong' })
  })

  // ---- health ----
  app.get('/api/health', async () => ({ ok: true, time: Date.now(), demo }))

  // ---- rate limited auth routes (apply in production via Nginx) ----
  // Rate limiting is handled by the rate-limit.ts module and can be applied at the HTTP layer

  // ---- file uploads ----
  app.post('/api/upload/:type', async (req: any) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? null
    const userId = env.readToken(token)
    if (!userId) throw new ApiErr(401, 'Please log in')
    const type = (req.params as any).type
    const allowed = ['photo', 'licence', 'rc', 'insurance']
    if (!allowed.includes(type)) throw new ApiErr(400, 'Invalid upload type')
    try {
      const { handleUpload } = await import('./upload.ts')
      return handleUpload(req, userId, type, store.db, env)
    } catch { throw new ApiErr(500, 'Upload failed') }
  })

  // ---- main API ----
  app.all('/api/*', async (req) => {
    const url = new URL(req.url, 'http://x')
    return core.handle(req.method, url.pathname.slice(4), url.searchParams, (req.body ?? {}) as any, req.headers.authorization?.replace(/^Bearer /, '') ?? null)
  })

  // ---- websocket ----
  app.get('/ws', { websocket: true }, (socket, req) => {
    const id = env.readToken(new URL(req.url, 'http://x').searchParams.get('token'))
    if (!id) { socket.close(4401); return }
    hub.add(id, socket); socket.send(JSON.stringify({ type: 'hello' })); socket.on('close', () => hub.remove(id, socket))
  })

  // ---- admin panel (served at /admin) ----
  const adminHtml = join(__dir, 'admin.html')
  if (existsSync(adminHtml)) {
    app.get('/admin', async (_req, reply) => {
      reply.header('Content-Type', 'text/html; charset=utf-8')
      reply.header('Cache-Control', 'no-store')
      reply.send(readFileSync(adminHtml, 'utf-8'))
    })
    app.get('/admin/', async (_req, reply) => reply.redirect('/admin'))
  }

  // ---- serve React app for all other routes ----
  const dist = join(__dir, '../../web/dist')
  if (existsSync(dist)) {
    await app.register(fstatic, { root: dist, prefix: '/' })
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api') || req.url.startsWith('/admin')) return reply.code(404).send({ error: 'Not found' })
      reply.sendFile('index.html')
    })
  }

  if (process.env.NODE_ENV !== 'test') setInterval(() => { core.wander(); store.save() }, 4000).unref()
  app.addHook('onClose', async () => { store.flush() })
  return { app, core, store }
}
