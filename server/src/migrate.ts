/**
 * Run once: npx tsx src/migrate.ts
 * Creates all Postgres tables. Safe to re-run (IF NOT EXISTS).
 */
import { getPool } from './pg-store.ts'

const tables = [
  'users','drivers','trips','posts','responses','chats',
  'messages','notifs','expenses','wallet','passes','payments',
  'referrals','reviews'
]

async function migrate() {
  const p = getPool()
  for (const t of tables) {
    await p.query(`CREATE TABLE IF NOT EXISTS tx_${t} (
      id TEXT PRIMARY KEY,
      created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT * 1000,
      data JSONB NOT NULL
    )`)
    await p.query(`CREATE INDEX IF NOT EXISTS idx_${t}_created ON tx_${t}(created_at)`)
  }
  await p.query(`CREATE TABLE IF NOT EXISTS tx_share_links (
    id TEXT PRIMARY KEY, created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT * 1000, data JSONB NOT NULL)`)
  await p.query(`CREATE TABLE IF NOT EXISTS tx_otps (
    phone TEXT PRIMARY KEY, code TEXT NOT NULL, expires BIGINT NOT NULL)`)
  await p.query(`CREATE TABLE IF NOT EXISTS tx_fails (
    phone TEXT PRIMARY KEY, count INT NOT NULL DEFAULT 0, until BIGINT NOT NULL DEFAULT 0)`)
  // admin table
  await p.query(`CREATE TABLE IF NOT EXISTS tx_admins (
    user_id TEXT PRIMARY KEY, role TEXT NOT NULL DEFAULT 'admin', created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT * 1000)`)
  // rate limit table
  await p.query(`CREATE TABLE IF NOT EXISTS tx_rate (
    key TEXT PRIMARY KEY, hits INT NOT NULL DEFAULT 0, window_start BIGINT NOT NULL)`)
  // uploads table
  await p.query(`CREATE TABLE IF NOT EXISTS tx_uploads (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL,
    path TEXT NOT NULL, mime TEXT, size INT,
    created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT * 1000)`)
  await p.query(`CREATE INDEX IF NOT EXISTS idx_uploads_user ON tx_uploads(user_id)`)
  console.log('✓ Migrations complete')
  await p.end()
}

migrate().catch((e) => { console.error(e); process.exit(1) })
