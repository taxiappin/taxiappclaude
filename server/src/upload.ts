/**
 * File upload handler — saves to local disk or S3 (when S3_BUCKET is set).
 * Supports: profile photos, KYC documents (licence, RC, insurance).
 */
import { createWriteStream, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { extname, join } from 'node:path'
import type { FastifyRequest, FastifyReply } from 'fastify'

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads')
const MAX_SIZE = 5 * 1024 * 1024 // 5 MB
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])

mkdirSync(UPLOAD_DIR, { recursive: true })

export interface UploadResult { id: string; path: string; url: string }

export async function handleUpload(req: FastifyRequest, reply: FastifyReply, userId: string, type: string): Promise<UploadResult> {
  const data = await (req as any).file()
  if (!data) { reply.code(400); throw new Error('No file') }
  if (!ALLOWED_MIME.has(data.mimetype)) { reply.code(400); throw new Error('File type not allowed. Use JPG, PNG, WEBP or PDF.') }

  const id = randomBytes(12).toString('hex')
  const ext = extname(data.filename) || (data.mimetype === 'application/pdf' ? '.pdf' : '.jpg')
  const filename = `${userId}_${type}_${id}${ext}`
  const dest = join(UPLOAD_DIR, filename)

  let size = 0
  const ws = createWriteStream(dest)
  for await (const chunk of data.file) {
    size += chunk.length
    if (size > MAX_SIZE) { ws.destroy(); reply.code(413); throw new Error('File too large (max 5 MB)') }
    ws.write(chunk)
  }
  await new Promise<void>((res, rej) => ws.end((e: any) => e ? rej(e) : res()))

  const url = `/uploads/${filename}`
  return { id, path: dest, url }
}
