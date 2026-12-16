/**
 * PostgreSQL store — production replacement for store.ts (JSON file).
 * Uses the same DB shape as core.ts but persists to Postgres.
 * Run migrations with: npx tsx src/migrate.ts
 */
import pg from 'pg'
import type { DB } from '../../shared/core.ts'
import { emptyDb } from './store.ts'

const { Pool } = pg

let pool: pg.Pool | null = null

export function getPool() {
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false })
  return pool
}

// Load full DB from Postgres into memory (same pattern core.ts expects)
export async function loadDb(): Promise<DB> {
  const p = getPool()
  const db = emptyDb()
  const tbls = ['users','drivers','trips','posts','responses','chats','messages','notifs','expenses','wallet','passes','payments','referrals','reviews','shareLinks'] as const
  await Promise.all(tbls.map(async (t) => {
    const res = await p.query(`SELECT data FROM tx_${t === 'shareLinks' ? 'share_links' : t} ORDER BY created_at`)
    ;(db as any)[t] = res.rows.map((r: any) => r.data)
  }))
  const otps = await p.query('SELECT phone, code, expires FROM tx_otps')
  for (const r of otps.rows) db.otps[r.phone] = { code: r.code, expires: r.expires }
  const fails = await p.query('SELECT phone, count, until FROM tx_fails')
  for (const r of fails.rows) db.fails[r.phone] = { count: r.count, until: r.until }
  return db
}

// Save DB back to Postgres (called after every mutation via env.save)
export async function saveDb(db: DB): Promise<void> {
  const p = getPool()
  const client = await p.connect()
  try {
    await client.query('BEGIN')
    const tbls = [
      ['users', db.users], ['drivers', db.drivers], ['trips', db.trips],
      ['posts', db.posts], ['responses', db.responses], ['chats', db.chats],
      ['messages', db.messages], ['notifs', db.notifs], ['expenses', db.expenses],
      ['wallet', db.wallet], ['passes', db.passes], ['payments', db.payments],
      ['referrals', db.referrals], ['reviews', db.reviews],
    ] as const
    for (const [t, rows] of tbls) {
      await client.query(`DELETE FROM tx_${t}`)
      for (const row of rows as any[]) {
        await client.query(`INSERT INTO tx_${t} (id, created_at, data) VALUES ($1, $2, $3)`,
          [row.id ?? row.userId ?? Math.random().toString(36), row.at ?? row.created ?? Date.now(), JSON.stringify(row)])
      }
    }
    // share_links
    await client.query('DELETE FROM tx_share_links')
    for (const row of db.shareLinks as any[]) {
      await client.query('INSERT INTO tx_share_links (id, created_at, data) VALUES ($1, $2, $3)',
        [row.id, row.at ?? Date.now(), JSON.stringify(row)])
    }
    // otps + fails
    await client.query('DELETE FROM tx_otps')
    for (const [phone, v] of Object.entries(db.otps)) {
      await client.query('INSERT INTO tx_otps (phone, code, expires) VALUES ($1,$2,$3)', [phone, (v as any).code, (v as any).expires])
    }
    await client.query('DELETE FROM tx_fails')
    for (const [phone, v] of Object.entries(db.fails)) {
      await client.query('INSERT INTO tx_fails (phone, count, until) VALUES ($1,$2,$3)', [phone, (v as any).count, (v as any).until])
    }
    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK'); throw e
  } finally { client.release() }
}
