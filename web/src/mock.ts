// Single-file test build: the SAME core as the server (shared/core.ts) running inside the page.
// State lives in localStorage; BroadcastChannel keeps two tabs (rider + driver) in sync. Falls back to memory if storage is blocked.
import { ApiErr, createCore, type DB, type Env } from '../../shared/core'
const KEY = 'tx_mock_db_v2'
const memStore = (): Storage => { const m: Record<string, string> = {}; return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = String(v) }, removeItem: (k: string) => { delete m[k] } } as Storage }
const ls: Storage = (() => { try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage } catch { return memStore() } })()
let bc: BroadcastChannel | null = null
try { bc = new BroadcastChannel('tx_mock2') } catch { bc = null }
const empty = (): DB => ({ users: [], drivers: [], trips: [], posts: [], responses: [], chats: [], messages: [], notifs: [], expenses: [], otps: {}, fails: {}, wallet: [], passes: [], payments: [], referrals: [], reviews: [], shareLinks: [] })
const db: DB = (() => { try { const d = JSON.parse(ls.getItem(KEY) || 'null'); if (d) return { ...empty(), ...d } } catch {} return empty() })()
const refresh = () => { try { const d = JSON.parse(ls.getItem(KEY) || 'null'); if (d) Object.assign(db, { ...empty(), ...d }) } catch {} }
// Two tabs share this storage. Before writing, add any record another tab saved that this tab has not seen yet,
// so a stale tab never overwrites a newer sign-up, booking or chat message.
const KEYS = ['users', 'drivers', 'trips', 'posts', 'responses', 'chats', 'messages', 'notifs', 'expenses', 'wallet', 'passes', 'payments', 'referrals', 'reviews', 'shareLinks'] as const
const keyOf = (k: string, x: any) => (k === 'drivers' ? x.user_id : x.id)
const save = () => {
  try {
    const cur = JSON.parse(ls.getItem(KEY) || 'null')
    if (cur) for (const k of KEYS) { const have = new Set((db as any)[k].map((x: any) => keyOf(k, x))); for (const x of cur[k] ?? []) if (!have.has(keyOf(k, x))) (db as any)[k].push(x) }
    ls.setItem(KEY, JSON.stringify(db))
  } catch {}
}

// demo-only password hashing (the real server uses scrypt)
const cyrb = (s: string) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16) }
class MockWS {
  static all = new Set<MockWS>()
  readyState = 0; uid: string | null; onopen: any; onmessage: any; onclose: any
  constructor(url: string) { this.uid = (String(url).match(/[?&]token=([^&]+)/)?.[1] || '').replace('tok_', '') || null; MockWS.all.add(this); setTimeout(() => { this.readyState = 1; this.onopen?.({}) }, 30) }
  send() {} close() { this.readyState = 3; MockWS.all.delete(this); this.onclose?.({}) }
}
const deliver = (userId: string, msg: unknown) => MockWS.all.forEach((s) => s.uid === userId && s.readyState === 1 && s.onmessage?.({ data: JSON.stringify(msg) } as MessageEvent))
if (bc) bc.onmessage = (e) => deliver(e.data.userId, e.data.msg)
const env: Env = {
  now: () => Date.now(), id: (p) => p + Math.random().toString(16).slice(2, 14), save, demo: true,
  emit: (userId, msg) => { deliver(userId, msg); bc?.postMessage({ userId, msg }) },
  hash: (pw) => { const salt = Math.random().toString(16).slice(2, 10); return salt + ':' + cyrb(salt + pw) },
  verify: (pw, st) => { const [salt, h] = st.split(':'); return !!salt && cyrb(salt + pw) === h },
  makeToken: (id) => 'tok_' + id, readToken: (t) => (t && t.startsWith('tok_') ? t.slice(4) : null),
  later: (fn, ms) => { setTimeout(() => { refresh(); fn() }, ms) },
}
const core = createCore(db, env)
save()
// Only one tab at a time moves the demo vehicles, so tabs do not overwrite each other's changes in the shared storage.
const tabId = Math.random().toString(36).slice(2)
const isLeader = () => { const v = ls.getItem('tx_lead') || '', [id, ts] = v.split('|'); if (!v || Date.now() - +ts > 7000 || id === tabId) { ls.setItem('tx_lead', tabId + '|' + Date.now()); return true } return false }
const loop = () => { if (isLeader()) { refresh(); core.wander(); save() } setTimeout(loop, 3500 + Math.random() * 1000) }
loop()

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const realFetch = window.fetch.bind(window)
window.fetch = async (input: any, init: any = {}) => {
  const raw = String(typeof input === 'string' ? input : input?.url ?? '')
  const at = raw.indexOf('/api/')
  if (at < 0) return realFetch(input, init)
  const [path, query = ''] = raw.slice(at + 4).split('?')
  await sleep(80); refresh()
  const token = (init.headers?.authorization || '').replace('Bearer ', '') || null
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  try { return json(200, core.handle((init.method || 'GET').toUpperCase(), path, new URLSearchParams(query), init.body ? JSON.parse(init.body) : {}, token)) }
  catch (e: any) { if (!(e instanceof ApiErr)) console.error(e); return json(e instanceof ApiErr ? e.code : 500, { error: e instanceof ApiErr ? e.message : 'Something went wrong' }) }
}
;(window as any).WebSocket = MockWS
;(window as any).__TX_RESET = () => { ls.removeItem(KEY); try { sessionStorage.removeItem('tx_token') } catch {} location.reload() }
