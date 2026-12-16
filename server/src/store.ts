import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { DB } from '../../shared/core.ts'

// JSON-file persistence for development and small pilots. For production move to Postgres (+PostGIS):
// the core only needs "load all, mutate, save", so a repository layer can replace this file.
export const emptyDb = (): DB => ({ users: [], drivers: [], trips: [], posts: [], responses: [], chats: [], messages: [], notifs: [], expenses: [], otps: {}, fails: {}, wallet: [], passes: [], payments: [], referrals: [], reviews: [], shareLinks: [] })
export function openStore(file: string) {
  let db = emptyDb()
  if (file !== ':memory:' && existsSync(file)) { try { db = { ...emptyDb(), ...JSON.parse(readFileSync(file, 'utf8')) } } catch (e) { console.error('Could not read DB file, starting empty:', e) } }
  let timer: NodeJS.Timeout | null = null
  const flush = () => { timer = null; if (file === ':memory:') return; mkdirSync(dirname(file), { recursive: true }); const tmp = file + '.tmp'; writeFileSync(tmp, JSON.stringify(db)); renameSync(tmp, file) }
  return { db, save() { if (!timer) timer = setTimeout(flush, 250) }, flush }
}
