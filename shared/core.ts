// Taxiapp core: ALL business rules, storage-agnostic. Used by the Node server (file-persisted JSON)
// and by the single-file browser test build (localStorage). One implementation, one test suite.
export type R = Record<string, any>
export type DB = { users: R[]; drivers: R[]; trips: R[]; posts: R[]; responses: R[]; chats: R[]; messages: R[]; notifs: R[]; expenses: R[]; otps: R; fails: R; sos?: R[]; wallet: R[]; passes: R[]; payments: R[]; referrals: R[]; reviews: R[]; shareLinks: R[]; admin?: R[] }
export type Env = {
  now(): number; id(prefix: string): string; save(): void; emit(userId: string, msg: R): void
  hash(pw: string): string; verify(pw: string, stored: string): boolean
  makeToken(userId: string): string; readToken(t: string | null | undefined): string | null
  later(fn: () => void, ms: number): void; demo: boolean; speed?: number
}
export class ApiErr extends Error { constructor(public code: number, m: string) { super(m) } }

export const VTYPES = ['bike', 'auto', 'car', 'truck'] as const
export const DEFAULT_RATE: R = { bike: [7, 30], auto: [14, 50], car: [18, 90], truck: [28, 250] }
// registration categories (from the product's driver sign-up) -> vehicle type used for pricing and map icons
export const CATEGORIES: R = { car: 'car', motorcycle: 'bike', scooty: 'bike', microvan: 'truck', auto: 'auto', medvan: 'truck', other: 'truck' }
export const HYD = { lat: 17.4126, lng: 78.4482 }
const ACTIVE = ['requested', 'accepted', 'arrived', 'started']
const DAY = 864e5
import { GEO, findPlace, searchPlaces } from './places'
export const lookup = (name: string) => { const g = findPlace(name); return g ? { lat: g.lat, lng: g.lng } : null }

const hav = (a: number, b: number, c: number, d: number) => { const r = (x: number) => (x * Math.PI) / 180, x = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)) }
const roadKm = (a: number, b: number, c: number, d: number) => Math.max(0.5, Math.round(hav(a, b, c, d) * 13) / 10)
const fareFor = (km: number, rate: number, min: number) => Math.max(Math.round(min), Math.round(km * rate))
// ---- route geometry: stops between two places, and matching a rider's A->B against a posted route
export type RPt = { name: string; lat: number; lng: number; km: number }
const kmBetween = (a: R, b: R) => hav(a.lat, a.lng, b.lat, b.lng)
/** Project p onto segment a-b (flat-earth approximation, fine at this scale): returns t in [0,1] and perpendicular distance in km. */
function projectSeg(a: R, b: R, p: R) {
  const k = Math.cos((a.lat * Math.PI) / 180), ax = a.lng * k * 111.32, ay = a.lat * 110.57, bx = b.lng * k * 111.32, by = b.lat * 110.57, px = p.lng * k * 111.32, py = p.lat * 110.57
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy, t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
  return { t, dist: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) }
}
/** Position of p along a polyline route: km from start and perpendicular distance, or null when farther than tol km. */
function alongRoute(route: R[], p: R, tol: number) {
  let best: { at: number; dist: number } | null = null, run = 0
  for (let i = 0; i < route.length - 1; i++) {
    const seg = kmBetween(route[i], route[i + 1]), pr = projectSeg(route[i], route[i + 1], p)
    if (pr.dist <= tol && (!best || pr.dist < best.dist)) best = { at: run + pr.t * seg, dist: pr.dist }
    run += seg
  }
  return best
}
export const corridorTol = (km: number) => (km > 50 ? 16 : 2.5)
export function suggestStops(from: R, to: R, max = 8): RPt[] {
  const total = kmBetween(from, to), tol = corridorTol(roadKm(from.lat, from.lng, to.lat, to.lng)), out: RPt[] = []
  for (const g of GEO) {
    if (g.name === from.name || g.name === to.name) continue
    const pr = projectSeg(from, to, g), at = pr.t * total
    if (pr.dist > tol || at < Math.min(4, total * 0.05) || total - at < Math.min(4, total * 0.05)) continue
    out.push({ name: g.name, lat: g.lat, lng: g.lng, km: Math.round(at * 1.3 * 10) / 10 })
  }
  out.sort((a, b) => a.km - b.km)
  if (out.length <= max) return out
  const big = new Set(GEO.filter((g) => g.big).map((g) => g.name)), keep = out.filter((o) => big.has(o.name)).slice(0, max)
  for (const o of out) if (keep.length < max && !keep.includes(o)) keep.push(o)
  return keep.sort((a, b) => a.km - b.km)
}
const rating = (d: R) => (d.rc ? Math.round((d.rs / d.rc) * 10) / 10 : null)
const str = (v: any, n = 80) => String(v ?? '').trim().slice(0, n)
const num = (v: any) => { const n = Number(v); if (!Number.isFinite(n)) throw new ApiErr(400, 'Invalid number'); return n }
const cleanPhone = (p: any) => { const d = String(p ?? '').replace(/\D/g, '').slice(-10); return /^[6-9]\d{9}$/.test(d) ? d : null }
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PLATE = /^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{0,3}\s?\d{4}$/

export function createCore(db: DB, env: Env) {
  const T = () => env.now()
  const user = (id: string) => db.users.find((u) => u.id === id)
  const drv = (id: string) => db.drivers.find((d) => d.user_id === id)
  // a booking made for later is not live until the driver starts the journey, so it blocks nobody
  const isLive = (t: R) => ACTIVE.includes(t.status) && !(t.status === 'requested' && t.scheduledFor)
  // Driver preferences: service range, booking mode, pickup radius and separate local / intercity rate cards.
  const prefsOf = (d: R) => {
    const p = d.prefs ?? {}, il = Math.round(d.rate_per_km * 0.85)
    return { range: p.range ?? 'flexible', mode: p.mode ?? 'both', radius: p.radius ?? 25,
      rates: { local: { min: d.min_fare, perKm: d.rate_per_km, waiting: p.rates?.local?.waiting ?? 0 }, intercity: { min: p.rates?.intercity?.min ?? il * 50, perKm: p.rates?.intercity?.perKm ?? il, waiting: p.rates?.intercity?.waiting ?? 0 } } }
  }
  const driverFare = (d: R, km: number) => { const r = prefsOf(d).rates[km >= 50 ? 'intercity' : 'local']; return fareFor(km, r.perKm, r.min) }
  /** Why this driver cannot take the booking, or null when they can. */
  const refuse = (d: R, km: number | null, scheduled: boolean, distKm: number | null) => {
    const p = prefsOf(d)
    if (km != null && p.range === 'local' && km >= 50) return 'does not take intercity trips'
    if (km != null && p.range === 'intercity' && km < 50) return 'only takes intercity trips (50 km and more)'
    if (!scheduled && p.mode === 'later') return 'only takes scheduled rides'
    if (scheduled && p.mode === 'now') return 'only takes instant rides'
    if (distKm != null && distKm > p.radius) return `pickup is outside their ${p.radius} km service area`
    return null
  }
  /** Requests reach only the drivers whose preferences fit: range, booking mode, radius and vehicle type. */
  const drvMatches = (p: R, d?: R) => {
    if (!d || d.kyc !== 'verified' || d.lat == null || p.from?.lat == null) return false
    if (p.now && !d.online) return false
    if (p.vehiclePref && p.vehiclePref !== 'any' && p.vehiclePref !== d.vehicle_type) return false
    return !refuse(d, p.km || null, !p.now, hav(p.from.lat, p.from.lng, d.lat, d.lng))
  }
  /** Instant requests expire 15 minutes after posting. Expired ones are closed and pending offers declined. */
  const sweep = () => {
    let changed = false
    for (const p of db.posts) if (p.status === 'open' && p.kind === 'request' && p.now && (p.expiresAt ?? 0) <= T()) {
      p.status = 'expired'; changed = true
      db.responses.filter((r) => r.postId === p.id && r.status === 'pending').forEach((r) => { r.status = 'declined'; notify(r.userId, 'Request expired', `${p.from.name} to ${p.to.name} is no longer open`) })
    }
    if (changed) env.save()
  }
  const busyIds = () => new Set(db.trips.filter(isLive).map((t) => t.driver_id))
  const activeFor = (id: string) => db.trips.filter((t) => (t.rider_id === id || t.driver_id === id) && isLive(t)).sort((a, b) => b.created - a.created)[0]
  const notify = (userId: string, title: string, body: string, type = 'info') => { db.notifs.push({ id: env.id('n_'), userId, title, body, type, at: T(), read: false }); env.emit(userId, { type: 'notif' }) }
  const place = (p: any) => { const lat = num(p?.lat), lng = num(p?.lng); if (lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new ApiErr(400, 'Invalid location'); return { name: str(p?.name, 120) || 'Pinned location', lat, lng } }
  const softPlace = (name: string, p?: any) => { const c = p?.lat != null && p?.lng != null ? { lat: num(p.lat), lng: num(p.lng) } : lookup(name); return { name: str(name, 80), lat: c?.lat ?? null, lng: c?.lng ?? null } }

  const drvOut = (d: R) => ({ category: d.category, vehicleType: d.vehicle_type, brand: d.brand ?? '', model: d.model ?? '', plate: d.plate ?? '', color: d.color ?? '', fuel: d.fuel ?? '', ratePerKm: d.rate_per_km, minFare: d.min_fare, online: !!d.online, kyc: d.kyc, lat: d.lat ?? null, lng: d.lng ?? null, rating: rating(d), upi: d.upi ?? '', costs: d.costs ?? null, prefs: prefsOf(d) })
  const userOut = (u: R) => { const d = drv(u.id); return { id: u.id, phone: u.phone, email: u.email ?? '', name: u.name, lang: u.lang, roles: u.roles, city: u.city ?? '', emergency: u.emergency ?? null, promoOptIn: !!u.promoOptIn, driver: d ? drvOut(d) : null } }
  function toTrip(t: R, viewer: string) {
    const d = drv(t.driver_id), du = user(t.driver_id), ru = user(t.rider_id), share = ['scheduled', 'accepted', 'arrived', 'started'].includes(t.status)
    return { id: t.id, status: t.status, vehicleType: t.vehicle_type, km: t.km, fare: t.fare, from: t.from, to: t.to, scheduledFor: t.scheduledFor ?? null,
      startOtp: viewer === t.rider_id && ['accepted', 'arrived'].includes(t.status) ? t.otp : undefined, rating: t.rating ?? null, cancelReason: t.reason ?? null, cancelFee: t.cancelFee ?? 0, cancelledBy: t.cancelledBy ?? null, stops: t.stops ?? [], createdAt: t.created, updatedAt: t.updated,
      driver: d && du && { phone: share ? du.phone : undefined, id: d.user_id, name: du.name, vehicleType: d.vehicle_type, model: d.model, plate: d.plate, color: d.color, rating: rating(d), lat: d.lat, lng: d.lng }, rider: { id: ru?.id, name: ru?.name || 'Rider', phone: share ? ru?.phone : undefined } }
  }
  const push = (t: R) => [t.rider_id, t.driver_id].forEach((id) => env.emit(id, { type: 'trip', trip: toTrip(t, id) }))

  // ---------------- demo data ----------------
  if (!db.users.length) {
    const names: [string, string, string, string][] = [['Ramesh', 'auto', 'Bajaj RE', 'TS09 UB 4521'], ['Imran', 'car', 'Maruti Swift Dzire', 'TS07 EF 8810'], ['Sana', 'bike', 'Hero Splendor', 'TS08 GH 1203'], ['Lakshmi', 'car', 'Hyundai i10', 'TS10 JK 7745'], ['Yadagiri', 'truck', 'Tata Ace', 'TS12 LM 3369'], ['Kumar', 'auto', 'Piaggio Ape', 'TS09 NP 9012'], ['Praveen', 'bike', 'Honda Shine', 'TS11 QR 6620'], ['Meena', 'auto', 'Bajaj RE', 'TS13 ST 5588'], ['Srikanth', 'car', 'Toyota Etios', 'TS06 UV 2204'], ['Anil', 'bike', 'TVS Apache', 'TS14 WX 7731']]
    names.forEach(([name, type, model, plate], i) => {
      const id = 'u_demo' + i, d = DEFAULT_RATE[type], j = () => (Math.random() - 0.5) * 0.05
      db.users.push({ id, phone: '90000000' + (10 + i), email: '', name, pwHash: '', roles: ['driver'], lang: 'en', city: 'Hyderabad', createdAt: T() })
      db.drivers.push({ user_id: id, category: type === 'bike' ? 'motorcycle' : type, vehicle_type: type, brand: '', model, plate, color: '', fuel: 'Petrol', rate_per_km: Math.round(d[0] * (0.85 + Math.random() * 0.4)), min_fare: d[1], online: 1, lat: HYD.lat + j(), lng: HYD.lng + j(), kyc: 'verified', rs: 4.2 * 40 + i, rc: 40, demo: 1 })
    })
    const day = (n: number) => new Date(T() + n * DAY).toISOString().slice(0, 10)
    db.posts.push({ id: env.id('p_'), kind: 'offer', userId: 'u_demo0', from: softPlace('Uppal'), to: softPlace('Warangal'), when: day(3) + 'T07:00', now: false, intercity: true, vehiclePref: 'car', seats: 3, price: 220, note: 'AC car, leaving 7 am', status: 'open', km: 140, created: T() })
    db.posts.push({ id: env.id('p_'), kind: 'offer', userId: 'u_demo1', from: softPlace('Kukatpally'), to: softPlace('Vijayawada'), when: day(4) + 'T06:30', now: false, intercity: true, vehiclePref: 'car', seats: 2, price: 450, note: '', status: 'open', km: 270, created: T() })
    for (const p of db.posts) { const f = findPlace(p.from.name), t2 = findPlace(p.to.name); if (f && t2) { p.from = { name: f.name, lat: f.lat, lng: f.lng }; p.to = { name: t2.name, lat: t2.lat, lng: t2.lng }; p.km = roadKm(f.lat, f.lng, t2.lat, t2.lng); p.stops = suggestStops(f, t2).filter((x) => x.km > 0).slice(0, 5) } }
    if (env.demo) db.users.push({ id: 'u_demorider', phone: '9000000001', email: 'demo@taxiapp.test', name: 'Demo Rider', pwHash: env.hash('taxiapp123'), roles: ['rider'], lang: 'en', city: 'Hyderabad', admin: true, createdAt: T() })
    env.save()
  }

  // ---------------- demo drivers behave like real ones ----------------
  const speed = env.speed ?? 1, wait = (ms: number) => new Promise<void>((r) => env.later(r, ms / speed))
  async function simulate(tripId: string) {
    const live = () => { const t = db.trips.find((x) => x.id === tripId); return t && ACTIVE.includes(t.status) ? t : null }
    const step = (status: string, rsn?: string) => { const t = live(); if (!t) return false; t.status = status; t.updated = T(); if (rsn) t.reason = rsn; env.save(); push(t); notify(t.rider_id, 'Ride update', status === 'accepted' ? `${user(t.driver_id)?.name} accepted your ride` : status === 'completed' ? 'Trip complete' : `Ride ${status}`, 'trip'); return true }
    const drive = async (to: R, ms: number) => {
      const t0 = live(); if (!t0 || to.lat == null) return !!t0
      const d = drv(t0.driver_id)!, a = d.lat, b = d.lng, n = Math.max(2, Math.round(ms / 1000))
      for (let i = 1; i <= n; i++) { await wait(1000); const t = live(); if (!t) return false; d.lat = a + ((to.lat - a) * i) / n; d.lng = b + ((to.lng - b) * i) / n; env.emit(t.rider_id, { type: 'loc', tripId, lat: d.lat, lng: d.lng }) }
      env.save(); return true
    }
    await wait(2500); if (!step('accepted')) return
    if (!(await drive(live()!.from, 7000))) return
    if (!step('arrived')) return
    await wait(5000); if (!step('started')) return
    const t = live(); if (!t || !(await drive(t.to, 12000))) return
    const t2 = live(); if (!t2) return
    const d = drv(t2.driver_id)!; if (t2.to.lat != null) { d.lat = t2.to.lat; d.lng = t2.to.lng }
    step('completed')
  }
  // Demo drivers wander along road-like paths (slight curves, not random noise)
  const wanderState = new Map<string, { angle: number; turn: number; steps: number }>()
  const wander = () => {
    const b = busyIds()
    db.drivers.forEach((d) => {
      if (!d.demo || !d.online || b.has(d.user_id)) return
      let st = wanderState.get(d.user_id)
      if (!st) { st = { angle: Math.random() * 360, turn: 0, steps: 0 }; wanderState.set(d.user_id, st) }
      // change direction gradually every few steps (road-like turns)
      if (st.steps <= 0) { st.turn = (Math.random() - 0.5) * 25; st.steps = 3 + Math.floor(Math.random() * 8) }
      st.angle += st.turn; st.steps--
      const rad = st.angle * Math.PI / 180, step = 0.0006
      d.lat += Math.cos(rad) * step; d.lng += Math.sin(rad) * step / Math.cos((d.lat || 17.4) * Math.PI / 180)
      d.heading = st.angle
    })
  }

  // ---------------- chat ----------------
  const SUPPORT = { id: 'support', name: '24/7 Support Desk' }
  const supportReply = (text: string) => { const t = text.toLowerCase()
    if (/fare|price|cost|rate/.test(t)) return 'Fares are set by each driver and shown before you book. There is no surge pricing and no commission.'
    if (/pay|money|refund/.test(t)) return 'You pay the driver directly. If something looks wrong, share the trip details here and our team will check.'
    if (/cancel/.test(t)) return 'You can cancel a ride from the ride screen before the trip starts.'
    if (/otp/.test(t)) return 'The 4-digit ride OTP appears on your ride screen once a driver accepts. Share it with the driver after you get in.'
    if (/driver|late|rude/.test(t)) return 'Sorry about that. Please share the trip and what happened, and we will follow up with the driver.'
    return 'Thanks for writing to us. A team member will reply here soon. In an emergency call 112.' }
  const addMsg = (chat: R, from: string, text: string, kind = 'text', extra: R = {}) => {
    const m = { id: env.id('m_'), chatId: chat.id, from, text: str(text, 1000), kind, ...extra, at: T(), expires: T() + DAY }
    db.messages.push(m); chat.lastAt = m.at
    for (const uid of chat.members) if (uid !== 'support' && uid !== from) env.emit(uid, { type: 'msg', chatId: chat.id, message: m })
    if (from !== 'support' && uid_isUser(from)) env.emit(from, { type: 'msg', chatId: chat.id, message: m })
    return m
  }
  const uid_isUser = (id: string) => !!user(id)
  const purge = () => { const now = T(); db.messages = db.messages.filter((m) => m.expires > now) as R[] }
  const chatFor = (a: string, b: string) => db.chats.find((c) => c.members.includes(a) && c.members.includes(b))
  function openChat(me: string, body: R) {
    if (body.support) {
      let c = chatFor(me, 'support'); if (!c) { c = { id: env.id('c_'), members: [me, 'support'], kind: 'support', lastAt: T(), read: {} }; db.chats.push(c); addMsg(c, 'support', 'Hello! Welcome to Taxiapp 24/7 Support Desk. How can our team help you with your booking, payment, or driver issues today?') }
      return c
    }
    const other = str(body.userId, 40); if (!user(other) || other === me) throw new ApiErr(400, 'Cannot chat with this user')
    let c = chatFor(me, other); if (!c) { c = { id: env.id('c_'), members: [me, other], kind: 'user', lastAt: T(), read: {} }; db.chats.push(c) }
    return c
  }
  const chatOut = (c: R, me: string) => {
    const other = c.members.find((m: string) => m !== me), u = other === 'support' ? null : user(other), d = u && drv(u.id)
    const msgs = db.messages.filter((m) => m.chatId === c.id), last = msgs[msgs.length - 1], rd = c.read?.[me] ?? 0
    return { id: c.id, kind: c.kind, title: other === 'support' ? SUPPORT.name : u?.name ?? 'User', otherId: other, role: other === 'support' ? 'Support' : d ? 'Driver' : 'Rider', online: other === 'support' || !!d?.online,
      last: last ? { text: last.kind === 'location' ? 'Shared a location' : last.text, at: last.at, mine: last.from === me } : null, unread: msgs.filter((m) => m.from !== me && m.at > rd).length, lastAt: c.lastAt }
  }

  // ---------------- request router ----------------
  function handle(method: string, path: string, q: URLSearchParams, b: R, token: string | null): any {
    const me = () => { const u = user(env.readToken(token) ?? ''); if (!u) throw new ApiErr(401, 'Please log in'); return u }
    const myDriver = () => { const u = me(), d = drv(u.id); if (!d) throw new ApiErr(403, 'Register as a driver first'); return { u, d } }
    let m: RegExpMatchArray | null
    const body = b ?? {}

    // ----- config & auth
    if (path === '/config') return { demo: env.demo, promo: 'Zero commission: drivers keep 100% of every fare.', demoLogin: env.demo ? { phone: '9000000001', password: 'taxiapp123' } : null }
    if (path === '/auth/otp' && method === 'POST') {
      const p = cleanPhone(body.phone); if (!p) throw new ApiErr(400, 'Enter a valid 10-digit mobile number')
      const o = db.otps[p]; if (o && o.sentAt > T() - 20_000) throw new ApiErr(429, 'OTP already sent. Please wait a few seconds.')
      db.otps[p] = { code: env.demo ? '123456' : String(100000 + Math.floor(Math.random() * 900000)), expires: T() + 5 * 60_000, tries: 0, sentAt: T() }; env.save()
      return { sent: true, demoCode: env.demo ? db.otps[p].code : undefined }
    }
    const checkOtp = (phone: string, code: string) => { const o = db.otps[phone]; if (!o || o.expires < T() || o.tries >= 5) throw new ApiErr(401, 'Wrong or expired OTP'); if (o.code !== code) { o.tries++; throw new ApiErr(401, 'Wrong or expired OTP') } delete db.otps[phone] }
    if (path === '/auth/signup' && method === 'POST') {
      const phone = cleanPhone(body.phone), email = str(body.email, 80).toLowerCase(), pw = String(body.password ?? '')
      if (!phone) throw new ApiErr(400, 'Enter a valid 10-digit mobile number'); if (!EMAIL.test(email)) throw new ApiErr(400, 'Enter a valid email address')
      if (pw.length < 8) throw new ApiErr(400, 'Password must be at least 8 characters'); if (!body.acceptTerms) throw new ApiErr(400, 'Please accept the Terms and Privacy Policy')
      if (!str(body.name, 50)) throw new ApiErr(400, 'Please enter your name')
      if (db.users.some((u) => u.phone === phone)) throw new ApiErr(409, 'An account with this number already exists. Please log in.')
      if (db.users.some((u) => u.email === email)) throw new ApiErr(409, 'An account with this email already exists.')
      checkOtp(phone, str(body.otp, 6))
      const em = body.emergency?.phone ? { name: str(body.emergency.name, 40), phone: cleanPhone(body.emergency.phone) } : null
      const u = { id: env.id('u_'), phone, email, name: str(body.name, 50), pwHash: env.hash(pw), roles: ['rider'], lang: body.lang === 'te' ? 'te' : 'en', city: str(body.city, 40), emergency: em && em.phone ? em : null, promoOptIn: body.promoOptIn === true, createdAt: T() }
      db.users.push(u); notify(u.id, 'Welcome to Taxiapp', 'Full fare, zero cut. Book a ride or start earning as a driver.'); env.save()
      return { token: env.makeToken(u.id), user: userOut(u) }
    }
    if (path === '/auth/login' && method === 'POST') {
      const id = str(body.id, 80).toLowerCase(), key = 'l:' + id, f = db.fails[key]
      if (f && f.n >= 5 && f.until > T()) throw new ApiErr(429, 'Too many attempts. Try again in a few minutes or reset your password.')
      const u = db.users.find((x) => x.phone === cleanPhone(id) || (x.email && x.email === id))
      if (!u || !u.pwHash || !env.verify(String(body.password ?? ''), u.pwHash)) { const n = (f && f.until > T() ? f.n : 0) + 1; db.fails[key] = { n, until: T() + 10 * 60_000 }; env.save(); throw new ApiErr(401, 'Wrong number, email or password') }
      delete db.fails[key]; return { token: env.makeToken(u.id), user: userOut(u) }
    }
    if (path === '/auth/reset' && method === 'POST') {
      const phone = cleanPhone(body.phone), pw = String(body.password ?? ''); const u = db.users.find((x) => x.phone === phone)
      if (pw.length < 8) throw new ApiErr(400, 'Password must be at least 8 characters'); if (!phone || !u) throw new ApiErr(404, 'No account with this number')
      checkOtp(phone, str(body.otp, 6)); u.pwHash = env.hash(pw); delete db.fails['l:' + phone]; env.save(); return { ok: true }
    }
    if (path === '/auth/exists' && method === 'POST') { const p = cleanPhone(body.phone); return { exists: !!p && db.users.some((u) => u.phone === p) } }
    if (path === '/me') {
      const u = me()
      if (method === 'PATCH') {
        if (body.name !== undefined) { if (!str(body.name, 50)) throw new ApiErr(400, 'Please enter your name'); u.name = str(body.name, 50) }
        if (['en', 'te'].includes(body.lang)) u.lang = body.lang
        if (body.city !== undefined) u.city = str(body.city, 40)
        if (body.emergency !== undefined) u.emergency = body.emergency?.phone && cleanPhone(body.emergency.phone) ? { name: str(body.emergency.name, 40), phone: cleanPhone(body.emergency.phone) } : null
        env.save()
      }
      return { user: userOut(u) }
    }

    // ----- driver
    if (path === '/driver/profile' && method === 'PUT') {
      const u = me(), category = str(body.category || body.vehicleType, 12), type = CATEGORIES[category] ?? (VTYPES as readonly string[]).includes(category) ? (CATEGORIES[category] ?? category) : null
      if (!type) throw new ApiErr(400, 'Choose a vehicle type')
      const rate = num(body.ratePerKm ?? DEFAULT_RATE[type][0]), min = num(body.minFare ?? DEFAULT_RATE[type][1])
      if (rate < 1 || rate > 200 || min < 0 || min > 5000) throw new ApiErr(400, 'Rate looks wrong. Check price per km and minimum fare.')
      const plate = str(body.plate, 14).toUpperCase().replace(/\s+/g, ' '); if (plate && !PLATE.test(plate)) throw new ApiErr(400, 'Number plate format looks wrong, e.g. TS09 AB 1234')
      let d = drv(u.id); if (!d) { d = { user_id: u.id, online: 0, kyc: 'pending', rs: 0, rc: 0, lat: null, lng: null }; db.drivers.push(d) }
      if (body.costs) { const c = body.costs, ok = (v: any, lo: number, hi: number) => Number.isFinite(+v) && +v >= lo && +v <= hi; if (!ok(c.mileage, 1, 200) || !ok(c.fuelPrice, 0, 500) || !ok(c.otherPerKm, 0, 100) || !ok(c.margin, 0, 300)) throw new ApiErr(400, 'Check your mileage and running costs'); d.costs = { mileage: +c.mileage, fuelPrice: +c.fuelPrice, otherPerKm: +c.otherPerKm, margin: +c.margin } }
      Object.assign(d, { category: CATEGORIES[category] ? category : type === 'bike' ? 'motorcycle' : type, vehicle_type: type, brand: str(body.brand), model: str(body.model), plate, color: str(body.color, 20), fuel: str(body.fuel, 12), rate_per_km: rate, min_fare: min })
      if (!u.roles.includes('driver')) u.roles.push('driver'); env.save(); return { user: userOut(u) }
    }
    if (path === '/driver/preferences' && method === 'PUT') {
      const { u, d } = myDriver(), b2 = body, rt = b2.rates ?? {}
      if (!['local', 'intercity', 'flexible'].includes(b2.range)) throw new ApiErr(400, 'Choose a service range')
      if (!['now', 'later', 'both'].includes(b2.mode)) throw new ApiErr(400, 'Choose a booking mode')
      const radius = Math.round(num(b2.radius)); if (radius < 1 || radius > 100) throw new ApiErr(400, 'Pickup radius must be 1 to 100 km')
      const chk = (r: R, minHi: number, kmHi: number) => { const m = num(r?.min), k = num(r?.perKm), w = num(r?.waiting ?? 0); if (m < 0 || m > minHi || k < 1 || k > kmHi || w < 0 || w > 50) throw new ApiErr(400, 'Check your rates: fare, price per km and waiting charge'); return { min: Math.round(m), perKm: Math.round(k * 10) / 10, waiting: Math.round(w * 10) / 10 } }
      const local = chk(rt.local, 5000, 200), inter = chk(rt.intercity, 100000, 200)
      d.prefs = { range: b2.range, mode: b2.mode, radius, rates: { local, intercity: inter } }; d.rate_per_km = local.perKm; d.min_fare = local.min
      env.save(); return { user: userOut(u) }
    }
    if (path === '/sos' && method === 'POST') {
      const u = me(); db.sos = db.sos ?? []
      if (db.sos.filter((x) => x.userId === u.id && x.at > T() - 10 * 60_000).length >= 3) throw new ApiErr(429, 'SOS already sent. Call 112 if you need help right now.')
      const rec = { id: env.id('s_'), userId: u.id, tripId: str(body.tripId, 40) || null, lat: Number.isFinite(+body.lat) ? +body.lat : null, lng: Number.isFinite(+body.lng) ? +body.lng : null, at: T() }; db.sos.push(rec)
      const c = u.emergency, cu = c && db.users.find((x) => x.phone === c.phone), link = rec.lat != null ? ` https://www.google.com/maps?q=${rec.lat},${rec.lng}` : ''
      if (cu) notify(cu.id, 'SOS alert', `${u.name} needs help.${link}`, 'sos')
      const t = rec.tripId ? db.trips.find((x) => x.id === rec.tripId && (x.rider_id === u.id || x.driver_id === u.id)) : null
      if (t) notify(t.rider_id === u.id ? t.driver_id : t.rider_id, 'Safety alert', `${u.name} pressed SOS during your ride.`, 'sos')
      env.save(); return { sent: true, contact: c ?? null, notifiedContact: !!cu, emergencyNumber: '112' }
    }
    if (path === '/driver/kyc' && method === 'POST') {
      const { u, d } = myDriver(); if (!str(body.licenseNo, 20) || !str(body.rcNo, 20)) throw new ApiErr(400, 'Driving licence and RC numbers are required')
      if (body.upi && !/^[\w.\-]{2,}@[\w]{2,}$/.test(str(body.upi, 60))) throw new ApiErr(400, 'UPI ID looks wrong, e.g. name@bank')
      d.upi = str(body.upi, 60); d.licenseNo = str(body.licenseNo, 20); d.rcNo = str(body.rcNo, 20); d.insurance = str(body.insuranceExpiry, 12)
      d.kyc = env.demo ? 'verified' : 'submitted'; notify(u.id, 'Verification', d.kyc === 'verified' ? 'You are verified. Go online to start earning.' : 'Documents received. We will verify them shortly.'); env.save(); return { user: userOut(u) }
    }
    if (path === '/driver/online' && method === 'PUT') { const { u, d } = myDriver(), on = !!body.online; if (on && d.kyc !== 'verified') throw new ApiErr(403, 'Complete verification before going online'); if (!on && activeFor(u.id)) throw new ApiErr(409, 'Finish your current ride first'); d.online = on ? 1 : 0; env.save(); return { online: on } }
    if (path === '/driver/location' && method === 'POST') { const { u, d } = myDriver(); d.lat = num(body.lat); d.lng = num(body.lng); env.save(); const t = activeFor(u.id); if (t && t.driver_id === u.id) env.emit(t.rider_id, { type: 'loc', tripId: t.id, lat: d.lat, lng: d.lng }); return { ok: true } }
    if (path === '/driver/inbox') { const { u } = myDriver(); return { trips: db.trips.filter((t) => t.driver_id === u.id && t.status === 'requested').map((t) => toTrip(t, u.id)) } }
    if (path === '/driver/earnings') {
      const { u } = myDriver(), day = new Date(T()); day.setHours(0, 0, 0, 0)
      const sum = (since: number) => { const l = db.trips.filter((t) => t.driver_id === u.id && t.status === 'completed' && t.updated >= since), ex = db.expenses.filter((e) => e.driverId === u.id && e.at >= since); const amount = l.reduce((s, t) => s + t.fare, 0), spent = ex.reduce((s, e) => s + e.amount, 0); return { amount, trips: l.length, expenses: spent, net: amount - spent } }
      return { today: sum(day.getTime()), week: sum(day.getTime() - 6 * DAY), commission: 0 }
    }
    if (path === '/driver/expenses') {
      const { u } = myDriver()
      if (method === 'POST') { const amount = num(body.amount); if (amount <= 0 || amount > 100000) throw new ApiErr(400, 'Enter a valid amount'); const cat = ['fuel', 'maintenance', 'toll', 'parking', 'other'].includes(body.category) ? body.category : 'other'; db.expenses.push({ id: env.id('e_'), driverId: u.id, amount, category: cat, note: str(body.note, 80), at: T() }); env.save() }
      return { expenses: db.expenses.filter((e) => e.driverId === u.id).sort((a, c) => c.at - a.at).slice(0, 50) }
    }
    if ((m = path.match(/^\/driver\/expenses\/([^/]+)$/)) && method === 'DELETE') { const { u } = myDriver(); db.expenses = db.expenses.filter((e) => !(e.id === m![1] && e.driverId === u.id)); env.save(); return { ok: true } }

    // ----- discovery
    if (path === '/quote') {
      const a = place({ lat: q.get('fromLat'), lng: q.get('fromLng') }), c = place({ lat: q.get('toLat'), lng: q.get('toLng') }), km = roadKm(a.lat, a.lng, c.lat, c.lng), bz = busyIds()
      return { km, options: VTYPES.map((type) => {
        const sch = q.get('scheduled') === '1', ds = db.drivers.filter((d) => (sch ? d.kyc === 'verified' : d.online && !bz.has(d.user_id)) && d.vehicle_type === type && d.lat != null).map((d) => ({ d, dist: hav(a.lat, a.lng, d.lat, d.lng) })).filter((x) => !refuse(x.d, km, sch, x.dist)).sort((x, y) => x.dist - y.dist)
        const f = ds.map((x) => driverFare(x.d, km)); return { type, count: ds.length, from: f.length ? Math.min(...f) : null, to: f.length ? Math.max(...f) : null, etaMin: ds[0] ? Math.max(2, Math.round((ds[0].dist / 22) * 60)) : null } }) }
    }
    if (path === '/drivers/nearby') {
      me(); const lat = num(q.get('lat') ?? HYD.lat), lng = num(q.get('lng') ?? HYD.lng), type = q.get('type'), km = q.get('km') ? num(q.get('km')) : null, bz = busyIds()
      return { drivers: db.drivers.filter((d) => (q.get('scheduled') === '1' ? d.kyc === 'verified' : d.online && !bz.has(d.user_id)) && d.lat != null && (!type || d.vehicle_type === type)).map((d) => ({ id: d.user_id, name: user(d.user_id)?.name ?? 'Driver', vehicleType: d.vehicle_type, model: d.model, plate: d.plate, lat: d.lat, lng: d.lng, ratePerKm: d.rate_per_km, minFare: d.min_fare, rating: rating(d), heading: d.heading ?? 0, distKm: Math.round(hav(lat, lng, d.lat, d.lng) * 10) / 10, fare: km ? driverFare(d, km) : null, waiting: prefsOf(d).rates[km && km >= 50 ? 'intercity' : 'local'].waiting, range: prefsOf(d).range })).filter((d) => !refuse(db.drivers.find((x) => x.user_id === d.id)!, km, q.get('scheduled') === '1', d.distKm)).sort((a, c) => a.distKm - c.distKm).slice(0, 40) }
    }

    // ----- trips
    if (path === '/trips' && method === 'POST') {
      // Direct booking: the rider picks ONE driver and books them. Nothing is broadcast to other drivers.
      const u = me(), from = place(body.from), to = place(body.to), d = drv(str(body.driverId, 40))
      const sched = body.scheduledFor ? new Date(str(body.scheduledFor, 30)).getTime() : null
      if (body.scheduledFor && (!Number.isFinite(sched) || sched! < T() + 10 * 60_000 || sched! > T() + 60 * DAY)) throw new ApiErr(400, 'Choose a time between 10 minutes and 60 days from now')
      if (!d || d.kyc !== 'verified') throw new ApiErr(409, 'Driver is not available'); if (d.user_id === u.id) throw new ApiErr(400, 'You cannot book yourself')
      if (!sched) { if (activeFor(u.id)) throw new ApiErr(409, 'You already have an active ride'); if (!d.online) throw new ApiErr(409, 'Driver is not available'); if (busyIds().has(d.user_id)) throw new ApiErr(409, 'Driver is busy with another ride') }
      else if (db.trips.some((x) => x.rider_id === u.id && x.driver_id === d.user_id && ['requested', 'scheduled'].includes(x.status) && x.scheduledFor && Math.abs(new Date(x.scheduledFor).getTime() - sched) < 2 * 3600e3)) throw new ApiErr(409, 'You already have a booking with this driver around that time')
      const km = roadKm(from.lat, from.lng, to.lat, to.lng), why = refuse(d, km, !!sched, d.lat != null ? hav(from.lat, from.lng, d.lat, d.lng) : null); if (why) throw new ApiErr(409, `${user(d.user_id)?.name ?? 'This driver'} ${why}`)
      const t = { id: env.id('t_'), rider_id: u.id, driver_id: d.user_id, vehicle_type: d.vehicle_type, from, to, km, fare: driverFare(d, km), status: 'requested', scheduledFor: sched ? new Date(sched).toISOString() : null, otp: String(1000 + Math.floor(Math.random() * 9000)), created: T(), updated: T() }
      db.trips.push(t); env.save(); push(t)
      notify(d.user_id, sched ? 'New scheduled booking' : 'New ride request', `${u.name}: ${from.name} to ${to.name}${sched ? ' · ' + new Date(sched).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''}`, 'trip')
      if (d.demo && !sched) simulate(t.id)
      else if (d.demo) env.later(() => { const x = db.trips.find((y) => y.id === t.id); if (x && x.status === 'requested') { x.status = 'scheduled'; x.updated = T(); env.save(); push(x); notify(x.rider_id, 'Booking confirmed', `${user(x.driver_id)?.name} accepted your booking`, 'trip') } }, 2500 / (env.speed ?? 1))
      return { trip: toTrip(t, u.id) }
    }
    if (path === '/trips/active') { const u = me(), t = activeFor(u.id); return { trip: t ? toTrip(t, u.id) : null } }
    if (path === '/trips' && method === 'GET') {
      const u = me(), as = q.get('as') === 'driver' ? 'driver_id' : 'rider_id', mine = db.trips.filter((t) => t[as] === u.id).sort((a, c) => c.created - a.created)
      const tabs: R = { live: mine.filter(isLive), scheduled: mine.filter((t) => t.status === 'scheduled' || (t.status === 'requested' && t.scheduledFor)), history: mine.filter((t) => ['completed', 'cancelled'].includes(t.status)) }
      const tab = q.get('tab'), pick = tabs[tab ?? ''] ?? mine
      return { trips: pick.slice(0, 60).map((t: R) => toTrip(t, u.id)), counts: { live: tabs.live.length, scheduled: tabs.scheduled.length, history: tabs.history.length } }
    }
    if ((m = path.match(/^\/trips\/([^/]+)\/(\w+)$/)) && method === 'POST' && m[2] !== 'stops') {
      const u = me(), t = db.trips.find((x) => x.id === m![1]), a = m[2]; if (!t) throw new ApiErr(404, 'Trip not found')
      const role = u.id === t.driver_id ? 'driver' : u.id === t.rider_id ? 'rider' : null; if (!role) throw new ApiErr(403, 'Not your trip')
      if (a === 'rate') {
        if (role !== 'rider') throw new ApiErr(403, 'Only the rider can rate'); if (t.status !== 'completed') throw new ApiErr(409, 'Only completed trips can be rated'); if (t.rating) throw new ApiErr(409, 'Already rated')
        const n = Number(body.rating); if (!Number.isInteger(n) || n < 1 || n > 5) throw new ApiErr(400, 'Rating must be 1 to 5'); t.rating = n; const d = drv(t.driver_id)!; d.rs += n; d.rc += 1
      } else {
        const F: R = { accept: ['driver', ['requested'], 'accepted'], reject: ['driver', ['requested'], 'cancelled'], begin: ['driver', ['scheduled'], 'accepted'], arrived: ['driver', ['accepted'], 'arrived'], start: ['driver', ['arrived'], 'started'], complete: ['driver', ['started'], 'completed'], cancel: ['both', ['requested', 'scheduled', 'accepted', 'arrived'], 'cancelled'] }, f = F[a]
        if (!f) throw new ApiErr(400, 'Unknown action'); if (f[0] !== 'both' && f[0] !== role) throw new ApiErr(403, `Only the ${f[0]} can ${a}`); if (!f[1].includes(t.status)) throw new ApiErr(409, `Cannot ${a} a ${t.status} trip`)
        if (a === 'start' && String(body.otp ?? '') !== t.otp) throw new ApiErr(400, 'Wrong ride OTP')
        if (a === 'begin' && activeFor(u.id)) throw new ApiErr(409, 'Finish your current ride first')
        t.status = a === 'accept' && t.scheduledFor ? 'scheduled' : f[2]
        if (a === 'cancel' || a === 'reject') {
          t.reason = str(body.reason, 120) || `${role} ${a}ed`; t.cancelledBy = role
          if (a === 'cancel') {
            const fee = role === 'rider' && ['arrived'].includes(f[1].find((x: string) => x === t.status) ? t.status : '') ? 50 : 0
            t.cancelFee = fee
            if (fee > 0) { const wi = db.wallet.find((x: R) => x.userId === u.id); if (wi) wi.balance = Math.max(0, (wi.balance || 0) - fee); db.wallet.push({ userId: u.id, type: 'debit', amount: fee, desc: 'Cancellation fee', at: T(), id: env.id('tx_') }) }
            if (role === 'driver') { const dd = drv(u.id); if (dd) dd.cancelStrikes = (dd.cancelStrikes || 0) + 1 }
          }
        }
        if (a === 'complete' && t.to.lat != null) { const d = drv(t.driver_id)!; d.lat = t.to.lat; d.lng = t.to.lng }
        const other = role === 'rider' ? t.driver_id : t.rider_id; notify(other, 'Ride update', a === 'accept' ? `${u.name} accepted your ${t.scheduledFor ? 'booking' : 'ride'}` : a === 'arrived' ? `${u.name} has arrived` : a === 'complete' ? 'Trip complete' : a === 'start' ? 'Trip started' : a === 'begin' ? `${u.name} is on the way` : `Ride ${f[2]}`, 'trip')
      }
      t.updated = T(); env.save(); push(t); return { trip: toTrip(t, u.id) }
    }

    // ----- places and route suggestions
    // ----- forgot password (reset via OTP)
    // ---- offline queue ----
    if (path === '/queue/push' && method === 'POST') {
      const u = me()
      const item = { id: env.id('q_'), userId: u.id, action: body.action, payload: body.payload, at: T(), processed: false }
      ;(db as any).queue = (db as any).queue ?? []
      ;(db as any).queue.push(item)
      env.save()
      return { queued: item.id }
    }
    if (path === '/queue/flush' && method === 'POST') {
      const u = me()
      ;(db as any).queue = (db as any).queue ?? []
      const pending = (db as any).queue.filter((q: any) => q.userId === u.id && !q.processed)
      const results = []
      for (const item of pending) {
        try {
          const r = handle(method, item.action.path, new URLSearchParams(), item.action.body, token)
          item.processed = true; item.result = r; results.push({ id: item.id, ok: true, result: r })
        } catch (e: any) { results.push({ id: item.id, ok: false, error: e.message }) }
      }
      env.save()
      return { results }
    }
    // ---- ride receipt ----
    if (path.match(/^\/trips\/([^/]+)\/receipt$/) && method === 'GET') {
      const u = me()
      const tid = path.split('/')[2]
      const trip = db.trips.find((t) => t.id === tid)
      if (!trip) throw new ApiErr(404, 'Trip not found')
      if (trip.riderId !== u.id && trip.driverId !== u.id) throw new ApiErr(403, 'Not your trip')
      const rider = db.users.find((u) => u.id === trip.riderId)
      const driver = db.drivers.find((d) => d.userId === trip.driverId)
      const driverUser = db.users.find((u) => u.id === trip.driverId)
      return {
        receipt: {
          id: trip.id, date: trip.completedAt ?? trip.at, status: trip.status,
          from: (trip as any).from ?? trip.pickup, to: (trip as any).to ?? trip.dest,
          distance: (trip as any).distance ?? 0, duration: (trip as any).duration ?? 0,
          fare: trip.fare ?? 0, commission: 0, total: trip.fare ?? 0,
          vehicle: driver?.vehicle ?? {}, stops: (trip as any).stops ?? [],
          rider: { name: rider?.name, phone: rider?.phone },
          driver: { name: driverUser?.name, vehicle: driver?.vehicle?.brand + ' ' + driver?.vehicle?.model },
          cancelFee: (trip as any).cancelFee ?? 0,
          paymentMode: (trip as any).paymentMode ?? 'cash',
        }
      }
    }
    // ---- referral system ----
    if (path === '/referral/generate' && method === 'POST') {
      const u = me()
      const existing = db.referrals.find((r: any) => r.ownerId === u.id && !r.usedBy)
      if (existing) return { code: (existing as any).code }
      const code = 'TAXI' + u.id.slice(-6).toUpperCase()
      const ref = { id: env.id('ref_'), ownerId: u.id, code, usedBy: null, reward: 50, at: T() }
      db.referrals.push(ref); env.save()
      return { code }
    }
    if (path === '/referral/apply' && method === 'POST') {
      const u = me()
      const code = String(body.code ?? '').toUpperCase().trim()
      const ref = db.referrals.find((r: any) => r.code === code && !r.usedBy)
      if (!ref) throw new ApiErr(404, 'Invalid or already used referral code')
      if ((ref as any).ownerId === u.id) throw new ApiErr(400, 'You cannot use your own referral code')
      if (db.referrals.some((r: any) => r.usedBy === u.id)) throw new ApiErr(400, 'You have already used a referral code')
      ;(ref as any).usedBy = u.id
      // credit both
      const reward = (ref as any).reward ?? 50
      const addCredit = (uid: string) => {
        const w = db.wallet.find((x: any) => x.userId === uid)
        if (w) { (w as any).balance = ((w as any).balance ?? 0) + reward } else db.wallet.push({ id: env.id('w_'), userId: uid, balance: reward, at: T() })
      }
      addCredit((ref as any).ownerId); addCredit(u.id)
      notify((ref as any).ownerId, 'Referral bonus!', `₹${reward} added to your wallet. ${u.name ?? 'Someone'} joined using your code.`)
      notify(u.id, 'Referral bonus!', `₹${reward} added to your wallet. Welcome to Taxiapp!`)
      env.save()
      return { ok: true, reward }
    }
    // ---- women safety ----
    if (path === '/users/safety' && method === 'POST') {
      const u = me()
      ;(u as any).womenSafety = { enabled: body.enabled === true, contacts: (body.contacts ?? []).slice(0, 3).map((c: any) => ({ name: String(c.name ?? '').slice(0,40), phone: cleanPhone(c.phone) })).filter((c: any) => c.phone) }
      env.save()
      return { ok: true }
    }
    if (path === '/users/safety' && method === 'GET') {
      const u = me()
      if (!u) throw new ApiErr(404, 'User not found')
      return { safety: (u as any).womenSafety ?? { enabled: false, contacts: [] } }
    }
    if (path === '/auth/forgot' && method === 'POST') {
      const phone = str(body.phone, 15)?.replace(/\D/g, ''); if (!phone || phone.length < 10) throw new ApiErr(400, 'Enter your phone number')
      const u = db.users.find((x: R) => x.phone === phone); if (!u) throw new ApiErr(404, 'No account with this number')
      const code = env.demo ? '123456' : String(100000 + Math.floor(Math.random() * 900000))
      db.otps[phone] = { code, expires: T() + 10 * 60_000, tries: 0, sentAt: T() }; env.save()
      return { sent: true, demo: env.demo ? code : undefined }
    }
    if (path === '/places') return { places: searchPlaces(q.get('q') ?? '', 8).map((g) => ({ name: g.name, type: g.t, lat: g.lat, lng: g.lng })) }
    // Route options: a fastest direct route and alternatives through the larger towns on the way. Demo routes; production uses a routing API.
    if (path === '/routes/options') {
      const pt = (n: string | null, la: string | null, lo: string | null) => (la && lo && Number.isFinite(+la) && Number.isFinite(+lo) ? { name: n || 'Current location', lat: +la, lng: +lo } : findPlace(n ?? ''))
      const f = pt(q.get('from'), q.get('fromLat'), q.get('fromLng')), t = pt(q.get('to'), q.get('toLat'), q.get('toLng'))
      if (!f || !t) return { known: false, options: [] }
      if (f.name === t.name) throw new ApiErr(400, 'Pickup and destination are the same')
      const km = roadKm(f.lat, f.lng, t.lat, t.lng), intercity = km > 50, spd = intercity ? 48 : 22, mins = (k: number) => Math.round((k / spd) * 60)
      const stops = suggestStops(f, t, 12), bigs = stops.filter((x) => GEO.find((g) => g.name === x.name)?.big)
      const opts: R[] = [{ id: 'direct', name: 'Fastest', km, minutes: mins(km), stops: [] }]
      for (const b of bigs.slice(0, 2)) opts.push({ id: 'via-' + b.name, name: `Via ${b.name}`, km: Math.round(km * 1.06 * 10) / 10, minutes: mins(km * 1.06) + 5, stops: [b] })
      return { known: true, from: { name: f.name, lat: f.lat, lng: f.lng }, to: { name: t.name, lat: t.lat, lng: t.lng }, km, intercity, checkpoints: stops, options: opts }
    }
    if (path === '/routes/suggest') {
      const pt = (n: string | null, la: string | null, lo: string | null) => (la && lo && Number.isFinite(+la) && Number.isFinite(+lo) ? { name: n || 'Current location', lat: +la, lng: +lo } : findPlace(n ?? ''))
      const f = pt(q.get('from'), q.get('fromLat'), q.get('fromLng')), t = pt(q.get('to'), q.get('toLat'), q.get('toLng'))
      if (!f || !t) return { known: false, km: 0, intercity: false, stops: [] }
      if (f.name === t.name && !q.get('fromLat')) throw new ApiErr(400, 'Pickup and destination are the same')
      const km = roadKm(f.lat, f.lng, t.lat, t.lng)
      return { known: true, from: { name: f.name, lat: f.lat, lng: f.lng }, to: { name: t.name, lat: t.lat, lng: t.lng }, km, intercity: km > 50, stops: suggestStops(f, t) }
    }

    // ----- market: scheduled / intercity offers and requests, matched by route
    const routePts = (p: R): RPt[] | null => (p.from.lat == null || p.to.lat == null ? null : [{ name: p.from.name, lat: p.from.lat, lng: p.from.lng, km: 0 }, ...(p.stops ?? []), { name: p.to.name, lat: p.to.lat, lng: p.to.lng, km: p.km }])
    // seat price for a part of the route (BlaBlaCar-style): proportional to distance, rounded to Rs 5
    const legPrice = (p: R, i: number, j: number, rp: RPt[]) => { if (p.price == null) return null; if (i === 0 && j === rp.length - 1) return p.price; return Math.max(10, Math.round((p.price * (rp[j].km - rp[i].km)) / Math.max(1, p.km) / 5) * 5) }
    const nearestIdx = (rp: RPt[], atRoadKm: number) => rp.reduce((best, pt, i) => (Math.abs(pt.km - atRoadKm) < Math.abs(rp[best].km - atRoadKm) ? i : best), 0)
    const resolvePt = (name: string | null, lat: string | null, lng: string | null) => { if (lat && lng && Number.isFinite(+lat) && Number.isFinite(+lng)) return { name: name ?? 'Pinned', lat: +lat, lng: +lng }; const g = name ? findPlace(name) : null; return g ? { name: g.name, lat: g.lat, lng: g.lng } : null }
    type Match = { type: 'exact' | 'via' | 'nearby' | 'onroute'; boardIdx: number; alightIdx: number; board: string; alight: string; pickupOffKm: number; dropOffKm: number; legKm: number; price: number | null }
    function matchPost(p: R, S: R | null, D: R | null, sTxt: string, dTxt: string): Match | null | undefined {
      if (!S && !D && !sTxt && !dTxt) return undefined
      const rp = routePts(p), has = (txt: string, pt: R) => !txt || pt.name.toLowerCase().includes(txt.toLowerCase()) || txt.toLowerCase().includes(pt.name.toLowerCase())
      if (!rp || (!S && sTxt) || (!D && dTxt)) {   // no coordinates: fall back to matching place names, including stops
        const names = [p.from.name, ...(p.stops ?? []).map((x: R) => x.name), p.to.name]
        const si = sTxt ? names.findIndex((n) => has(sTxt, { name: n })) : 0, di = dTxt ? names.map((n, i) => (has(dTxt, { name: n }) ? i : -1)).filter((i) => i > si).pop() ?? -1 : names.length - 1
        return si >= 0 && di > si ? { type: si === 0 && di === names.length - 1 ? 'exact' : 'via', boardIdx: si, alightIdx: di, board: names[si], alight: names[di], pickupOffKm: 0, dropOffKm: 0, legKm: p.km, price: p.price } : null
      }
      // Positions use the straight line between the two ends (the same measure the stop distances use).
      // A searched place that IS a stop snaps to it; otherwise it must lie within the corridor and snaps to the nearest stop by distance along the route.
      const tol = corridorTol(p.km), last = rp.length - 1, chord = [rp[0], rp[last]]
      const locate = (P: R) => {
        let best = 0, bd = Infinity; rp.forEach((x, i) => { const d = kmBetween(P, x); if (d < bd) { bd = d; best = i } })
        if (bd <= 1.5) return { idx: best, off: 0 }
        const pr = alongRoute(chord, P, tol); if (!pr) return null
        return { idx: nearestIdx(rp, pr.at * 1.3), off: Math.round(pr.dist * 10) / 10 }
      }
      const sp = S ? locate(S) : { idx: 0, off: 0 }, dp = D ? locate(D) : { idx: last, off: 0 }
      if (!sp || !dp || dp.idx <= sp.idx) return null
      const bi = sp.idx, ai = dp.idx
      const type: Match['type'] = bi === 0 && ai === last && sp.off <= 1.5 && dp.off <= 1.5 ? 'exact' : sp.off <= 1.5 && dp.off <= 1.5 ? 'via' : 'nearby'
      return { type, boardIdx: bi, alightIdx: ai, board: rp[bi].name, alight: rp[ai].name, pickupOffKm: sp.off, dropOffKm: dp.off, legKm: Math.round((rp[ai].km - rp[bi].km) * 10) / 10, price: legPrice(p, bi, ai, rp) }
    }
    const postOut = (p: R, viewer: string, match?: Match | null) => {
      const owner = user(p.userId), d = drv(p.userId), rs = db.responses.filter((r) => r.postId === p.id), mine = rs.find((r) => r.userId === viewer && r.status !== 'declined')
      const taken = rs.filter((r) => r.status === 'accepted').reduce((s, r) => s + (r.seats || 1), 0)
      return { id: p.id, kind: p.kind, userId: p.userId, name: owner?.name ?? 'User', rating: d ? rating(d) : null, verified: d ? d.kyc === 'verified' : false, from: p.from, to: p.to, stops: p.stops ?? [], when: p.when, now: !!p.now, intercity: !!p.intercity, vehiclePref: p.vehiclePref, seats: p.seats, seatsLeft: p.kind === 'offer' ? Math.max(0, p.seats - taken) : null, price: p.price, km: p.km, note: p.note, status: p.status,
        share: p.share ?? 'carpool', expiresAt: p.expiresAt ?? null, updated: p.updated ?? null, responses: p.userId === viewer ? rs.filter((r) => r.status === 'pending').length : undefined, myResponse: mine ? mine.status : null, vehicle: p.kind === 'offer' && d ? `${d.model || d.vehicle_type}${d.plate ? ' · ' + d.plate : ''}` : null, vehicleType: d?.vehicle_type ?? null, match: match ?? undefined }
    }
    if (path === '/posts' && method === 'GET') {
      sweep(); const u = me(), kind = q.get('kind') === 'request' ? 'request' : 'offer', scope = q.get('scope') === 'mine' ? 'mine' : 'open', s = (q.get('q') || '').toLowerCase(), ic = q.get('intercity'), date = q.get('date') || '', sort = q.get('sort') || ''
      const fromTxt = str(q.get('from'), 80), toTxt = str(q.get('to'), 80), S = resolvePt(fromTxt || null, q.get('fromLat'), q.get('fromLng')), D = resolvePt(toTxt || null, q.get('toLat'), q.get('toLng'))
      const cutoff = T() - DAY, live = (p: R) => p.status === 'open' && (p.kind === 'request' && p.now ? (p.expiresAt ?? 0) > T() : p.now || new Date(p.when).getTime() > cutoff)
      const me2 = drv(u.id)
      const open = db.posts.filter((p) => p.kind === kind && p.userId !== u.id && live(p) && (kind === 'offer' || drvMatches(p, me2))), mineAll = db.posts.filter((p) => p.userId === u.id && p.status !== 'closed')
      let rows: { p: R; m?: Match | null }[] = (scope === 'mine' ? mineAll.filter((p) => p.kind === kind) : open).map((p) => ({ p }))
      if (scope === 'open' && kind === 'offer') rows = rows.map(({ p }) => ({ p, m: matchPost(p, S, D, fromTxt, toTxt) })).filter((r) => r.m !== null)
      const dayOf = (p: R) => String(p.when).slice(0, 10)
      const shareF = q.get('share'); rows = rows.filter(({ p }) => (!shareF || shareF === 'all' || (p.share ?? 'carpool') === shareF) && (!s || (p.from.name + ' ' + p.to.name + ' ' + (p.stops ?? []).map((x: R) => x.name).join(' ')).toLowerCase().includes(s)) && (!ic || (ic === '1') === !!p.intercity) && (!date || dayOf(p) === date || (p.now && date === new Date(T()).toISOString().slice(0, 10))))
      const order = { exact: 0, via: 1, onroute: 1, nearby: 2 } as R, tm = (p: R) => (p.now ? 0 : new Date(p.when).getTime())
      rows.sort((a, c) => sort === 'price' ? (a.m?.price ?? a.p.price ?? 1e9) - (c.m?.price ?? c.p.price ?? 1e9) : sort === 'time' || !a.m || !c.m ? tm(a.p) - tm(c.p) || c.p.created - a.p.created : order[a.m.type] - order[c.m.type] || tm(a.p) - tm(c.p))
      return { posts: rows.slice(0, 100).map(({ p, m }) => postOut(p, u.id, m)), counts: { open: open.length, mine: mineAll.filter((p) => p.kind === kind).length }, searching: !!(S || D || fromTxt || toTxt) }
    }
    if (path === '/posts' && method === 'POST') {
      sweep(); const u = me(), kind = body.kind === 'request' ? 'request' : 'offer'; if (kind === 'offer' && !drv(u.id)) throw new ApiErr(403, 'Only drivers can offer rides')
      const fromN = str(body.from, 80), toN = str(body.to, 80), now = !!body.now, when = str(body.when, 30)
      if (!fromN || !toN) throw new ApiErr(400, 'From and to are required'); if (fromN.toLowerCase() === toN.toLowerCase()) throw new ApiErr(400, 'Pickup and destination are the same')
      if (kind === 'offer' && now) throw new ApiErr(400, 'Offers must be scheduled')
      if (kind === 'request' && now && db.posts.some((x) => x.userId === u.id && x.kind === 'request' && x.status === 'open' && x.now && (x.expiresAt ?? 0) > T())) throw new ApiErr(409, 'You already have an instant request open. Edit or remove it first.')
      if (!now && (!/^\d{4}-\d{2}-\d{2}/.test(when) || new Date(when).getTime() < T() - 60 * 60_000)) throw new ApiErr(400, 'Choose a date and time in the future')
      const from = softPlace(fromN, body.fromPlace), to = softPlace(toN, body.toPlace), km = from.lat != null && to.lat != null ? roadKm(from.lat, from.lng!, to.lat, to.lng!) : 0
      const intercity = body.intercity !== undefined ? !!body.intercity : km > 50
      if (kind === 'request' && (from.lat == null || to.lat == null)) throw new ApiErr(400, 'Choose places from the suggestions so drivers can see your trip')
      if (kind === 'request' && !now && (!/^\d{4}-\d{2}-\d{2}/.test(when))) throw new ApiErr(400, 'Choose a date and time')
      // chosen stops: keep only known places that really lie between the two ends, in travel order
      const stops: RPt[] = []
      if (from.lat != null && to.lat != null && Array.isArray(body.stops)) {
        const ends = [{ lat: from.lat, lng: from.lng! }, { lat: to.lat, lng: to.lng! }], tol = corridorTol(km) * 1.5
        for (const raw of body.stops.slice(0, 12)) { const g = findPlace(str(typeof raw === 'string' ? raw : raw?.name, 60)); if (!g || g.name === from.name || g.name === to.name || stops.some((x) => x.name === g.name)) continue
          const pos = alongRoute(ends, g, tol); if (pos && pos.at > 2 && pos.at < kmBetween(ends[0], ends[1]) - 2) stops.push({ name: g.name, lat: g.lat, lng: g.lng, km: Math.round(pos.at * 1.3 * 10) / 10 }) }
        stops.sort((a, b) => a.km - b.km); stops.splice(8)
      }
      const seats = Math.min(8, Math.max(1, Math.round(num(body.seats ?? 1)))), price = body.price === undefined || body.price === '' || body.price === null ? null : Math.max(0, num(body.price))
      const p = { id: env.id('p_'), kind, userId: u.id, from, to, stops, when: now ? new Date(T()).toISOString() : when, now, intercity, vehiclePref: ['any', ...VTYPES].includes(body.vehiclePref) ? body.vehiclePref : 'any', seats, price, note: str(body.note, 200), status: 'open', km, created: T(), share: ['solo', 'carpool'].includes(body.share) ? body.share : kind === 'offer' ? 'carpool' : 'solo', expiresAt: kind === 'request' && now ? T() + 15 * 60_000 : null }
      db.posts.push(p); env.save()
      if (kind === 'request') { let n = 0; for (const d of db.drivers) if (drvMatches(p, d) && n++ < 200) notify(d.user_id, 'New ride request near you', `${from.name} to ${to.name}${now ? ' · now' : ''}`, 'market') }
      return { post: postOut(p, u.id) }
    }
    if ((m = path.match(/^\/posts\/([^/]+)$/)) && method === 'PATCH') {
      sweep(); const u = me(), p = db.posts.find((x) => x.id === m![1] && x.userId === u.id); if (!p) throw new ApiErr(404, 'Post not found')
      if (p.status !== 'open') throw new ApiErr(409, 'Only open posts can be edited')
      if (body.when !== undefined) { const w = str(body.when, 30); if (!/^\d{4}-\d{2}-\d{2}/.test(w) || new Date(w).getTime() < T() - 60 * 60_000) throw new ApiErr(400, 'Choose a date and time in the future'); p.when = w; p.now = false; p.expiresAt = null }
      if (body.seats !== undefined) { const sn = Math.min(8, Math.max(1, Math.round(num(body.seats)))); const taken = db.responses.filter((r) => r.postId === p.id && r.status === 'accepted').reduce((a, r) => a + r.seats, 0); if (p.kind === 'offer' && sn < taken) throw new ApiErr(409, `${taken} seat(s) are already booked`); p.seats = sn }
      if (body.price !== undefined) p.price = body.price === '' || body.price === null ? null : Math.max(0, num(body.price))
      if (body.note !== undefined) p.note = str(body.note, 200)
      p.updated = T(); env.save(); return { post: postOut(p, u.id) }
    }
    if ((m = path.match(/^\/posts\/([^/]+)$/)) && method === 'DELETE') {
      const u = me(), p = db.posts.find((x) => x.id === m![1] && x.userId === u.id); if (p) { p.status = 'closed'; db.responses.filter((r) => r.postId === p.id && r.status === 'pending').forEach((r) => { r.status = 'declined'; notify(r.userId, 'Post removed', `${p.from.name} to ${p.to.name} was removed`) }); env.save() } return { ok: true }
    }
    const legOf = (p: R, boardName: string, alightName: string) => {
      const rp = routePts(p); if (!rp) return null
      const i = boardName ? rp.findIndex((x) => x.name === boardName) : 0, j = alightName ? rp.findIndex((x) => x.name === alightName) : rp.length - 1
      if (i < 0 || j < 0 || j <= i) throw new ApiErr(400, 'Choose a pickup stop that comes before the drop stop')
      return { rp, i, j, km: Math.round((rp[j].km - rp[i].km) * 10) / 10 }
    }
    if ((m = path.match(/^\/posts\/([^/]+)\/quote$/)) && method === 'GET') {
      me(); const p = db.posts.find((x) => x.id === m![1]); if (!p || p.kind !== 'offer') throw new ApiErr(404, 'Offer not found')
      const seats = Math.min(8, Math.max(1, Math.round(num(q.get('seats') ?? 1)))), leg = legOf(p, str(q.get('board'), 60), str(q.get('alight'), 60))
      const per = leg ? legPrice(p, leg.i, leg.j, leg.rp) : p.price
      return { perSeat: per, price: per != null ? per * seats : null, km: leg?.km ?? p.km, board: leg ? leg.rp[leg.i].name : p.from.name, alight: leg ? leg.rp[leg.j].name : p.to.name }
    }
    // A driver accepts a rider's request directly: the rider's fare idea, or the driver's own rate card when none was given.
    if ((m = path.match(/^\/posts\/([^/]+)\/accept$/)) && method === 'POST') {
      sweep(); const u = me(), p = db.posts.find((x) => x.id === m![1])
      if (!p || p.kind !== 'request' || p.status !== 'open') throw new ApiErr(404, 'This request is no longer open')
      if (p.userId === u.id) throw new ApiErr(400, 'This is your own request')
      const d = drv(u.id); if (!d) throw new ApiErr(403, 'Register as a driver to accept requests')
      if (!drvMatches(p, d)) throw new ApiErr(403, 'This request is outside your service range, booking mode or radius')
      if (db.responses.some((r) => r.postId === p.id && r.userId === u.id && r.status !== 'declined')) throw new ApiErr(409, 'You already accepted this request')
      const price = p.price ?? (p.km ? driverFare(d, p.km) : 0)
      const r = { id: env.id('r_'), postId: p.id, userId: u.id, seats: 1, price, board: null, alight: null, legKm: null, message: 'Accepted', status: 'pending', at: T() }
      db.responses.push(r); env.save()
      return handle('POST', `/responses/${r.id}/accept`, new URLSearchParams(), {}, env.makeToken(p.userId))
    }
    if ((m = path.match(/^\/posts\/([^/]+)\/responses$/)) && method === 'GET') {
      const u = me(), p = db.posts.find((x) => x.id === m![1]); if (!p || p.userId !== u.id) throw new ApiErr(404, 'Post not found')
      return { responses: db.responses.filter((r) => r.postId === p.id).map((r) => { const ru = user(r.userId), rd = drv(r.userId); return { id: r.id, userId: r.userId, name: ru?.name, rating: rd ? rating(rd) : null, vehicle: rd ? `${rd.model || rd.vehicle_type}${rd.plate ? ' · ' + rd.plate : ''}` : null, vehicleType: rd?.vehicle_type ?? null, seats: r.seats, price: r.price, message: r.message, status: r.status, board: r.board ?? null, alight: r.alight ?? null, legKm: r.legKm ?? null } }) }
    }
    if ((m = path.match(/^\/posts\/([^/]+)\/respond$/)) && method === 'POST') {
      const u = me(), p = db.posts.find((x) => x.id === m![1]); if (!p || p.status !== 'open') throw new ApiErr(404, 'This post is no longer open'); if (p.userId === u.id) throw new ApiErr(400, 'This is your own post')
      if (db.responses.some((r) => r.postId === p.id && r.userId === u.id && r.status !== 'declined')) throw new ApiErr(409, 'You already responded to this post')
      if (p.kind === 'request') {
        const d = drv(u.id); if (!d) throw new ApiErr(403, 'Register as a driver to offer on ride requests'); if (!drvMatches(p, d)) throw new ApiErr(403, 'This request is outside your service range, booking mode or radius')
        const price = body.price === undefined || body.price === '' ? (p.km ? driverFare(d, p.km) : null) : num(body.price); if (price == null || price < 0 || price > 100000) throw new ApiErr(400, 'Enter your price for this ride')
        const r = { id: env.id('r_'), postId: p.id, userId: u.id, seats: 1, price, board: null, alight: null, legKm: null, message: str(body.message, 160), status: 'pending', at: T() }
        db.responses.push(r); notify(p.userId, 'New driver offer', `${u.name} · ₹${price} · ${p.from.name} to ${p.to.name}`, 'market'); env.save(); return { response: r }
      }
      let seats = 1, price: number | null = null, board: string | null = null, alight: string | null = null, legKm: number | null = null
      if (p.kind === 'offer') {
        seats = Math.min(8, Math.max(1, Math.round(num(body.seats ?? 1)))); const taken = db.responses.filter((r) => r.postId === p.id && r.status === 'accepted').reduce((s, r) => s + r.seats, 0); if (seats > p.seats - taken) throw new ApiErr(409, `Only ${Math.max(0, p.seats - taken)} seat(s) left`)
        const leg = legOf(p, str(body.board, 60), str(body.alight, 60)); if (leg) { board = leg.rp[leg.i].name; alight = leg.rp[leg.j].name; legKm = leg.km; const per = legPrice(p, leg.i, leg.j, leg.rp); price = per != null ? per * seats : null } else price = p.price != null ? p.price * seats : null
      }
      const r = { id: env.id('r_'), postId: p.id, userId: u.id, seats, price, board, alight, legKm, message: str(body.message, 160), status: 'pending', at: T() }
      db.responses.push(r); notify(p.userId, p.kind === 'offer' ? 'Seat request' : 'New offer for your ride', `${u.name}${price != null ? ' · ₹' + price : ''} · ${board ?? p.from.name} to ${alight ?? p.to.name}`, 'market'); env.save(); return { response: r }
    }
    if ((m = path.match(/^\/responses\/([^/]+)\/(accept|decline)$/)) && method === 'POST') {
      sweep(); const u = me(), r = db.responses.find((x) => x.id === m![1]), p = r && db.posts.find((x) => x.id === r.postId); if (!r || !p || p.userId !== u.id) throw new ApiErr(404, 'Not found'); if (r.status !== 'pending') throw new ApiErr(409, 'Already answered')
      if (m[2] === 'decline') { r.status = 'declined'; notify(r.userId, 'Not this time', `${u.name} declined for ${p.from.name} to ${p.to.name}`, 'market'); env.save(); return { ok: true } }
      if (p.status !== 'open') throw new ApiErr(409, 'This post is closed')
      if (p.share === 'solo' && db.responses.some((x: R) => x.postId === p.id && x.status === 'accepted')) throw new ApiErr(409, 'This is a solo ride — already booked')
      if (p.kind === 'request' && p.now && (p.expiresAt ?? 0) <= T()) throw new ApiErr(409, 'This request has expired')
      const riderId = p.kind === 'request' ? p.userId : r.userId, driverId = p.kind === 'request' ? r.userId : p.userId, d = drv(driverId)
      if (!d) throw new ApiErr(409, 'Driver profile missing'); if (p.kind === 'offer') { const taken = db.responses.filter((x) => x.postId === p.id && x.status === 'accepted').reduce((s, x) => s + x.seats, 0); if (r.seats > p.seats - taken) throw new ApiErr(409, 'Not enough seats left') }
      const startNow = !!p.now; if (startNow && (activeFor(riderId) || busyIds().has(driverId))) throw new ApiErr(409, 'Rider or driver is already on another ride')
      const leg = p.kind === 'offer' && r.board ? legOf(p, r.board, r.alight) : null
      const tripFrom = leg ? { name: leg.rp[leg.i].name, lat: leg.rp[leg.i].lat, lng: leg.rp[leg.i].lng } : p.from, tripTo = leg ? { name: leg.rp[leg.j].name, lat: leg.rp[leg.j].lat, lng: leg.rp[leg.j].lng } : p.to
      const t = { id: env.id('t_'), rider_id: riderId, driver_id: driverId, vehicle_type: d.vehicle_type, from: tripFrom, to: tripTo, km: leg ? leg.km : p.km, fare: r.price ?? 0, status: startNow ? 'accepted' : 'scheduled', scheduledFor: startNow ? null : p.when, otp: String(1000 + Math.floor(Math.random() * 9000)), created: T(), updated: T(), postId: p.id }
      db.trips.push(t); r.status = 'accepted'
      if (p.kind === 'request') { p.status = 'booked'; db.responses.filter((x) => x.postId === p.id && x.status === 'pending').forEach((x) => { x.status = 'declined'; notify(x.userId, 'Booked with another driver', `${p.from.name} to ${p.to.name}`, 'market') }) }
      else if (p.seats - db.responses.filter((x) => x.postId === p.id && x.status === 'accepted').reduce((s, x) => s + x.seats, 0) <= 0) p.status = 'booked'
      notify(r.userId, 'Booking confirmed', `${u.name} accepted · ${tripFrom.name} to ${tripTo.name}`, 'market'); env.save(); push(t); return { trip: toTrip(t, u.id) }
    }

    // ----- fare negotiation: counter-offer
    if ((m = path.match(/^\/responses\/([^/]+)\/counter$/)) && method === 'POST') {
      const u = me(), r = db.responses.find((x: R) => x.id === m![1])
      if (!r || r.status !== 'pending') throw new ApiErr(404, 'Response not found or already handled')
      const p = db.posts.find((x: R) => x.id === r.postId); if (!p) throw new ApiErr(404, 'Post not found')
      // Both sides can counter
      const isOwner = p.userId === u.id, isResponder = r.userId === u.id
      if (!isOwner && !isResponder) throw new ApiErr(403, 'Not your negotiation')
      const price = num(body.price); if (price <= 0 || price > 100000) throw new ApiErr(400, 'Enter a valid price')
      if (!r.counters) r.counters = []
      if (r.counters.length >= 10) throw new ApiErr(400, 'Too many counter-offers')
      r.counters.push({ by: isOwner ? 'owner' : 'responder', price, at: T() })
      r.price = price
      const other = isOwner ? r.userId : p.userId
      notify(other, 'Counter-offer', `₹${price} for ${p.from.name} to ${p.to.name}`, 'market')
      env.save(); return { response: r }
    }

    if (path === '/responses/mine' && method === 'GET') {
      const u = me()
      return { responses: db.responses.filter((r) => r.userId === u.id && r.status === 'pending').map((r) => { const p = db.posts.find((x) => x.id === r.postId); return { id: r.id, seats: r.seats, price: r.price, board: r.board ?? p?.from.name, alight: r.alight ?? p?.to.name, when: p?.when, driver: user(p?.userId)?.name, driverId: p?.userId } }) }
    }

    // ----- chat
    if (path === '/chats' && method === 'GET') { const u = me(); purge(); const list = db.chats.filter((c) => c.members.includes(u.id)).map((c) => chatOut(c, u.id)).sort((a, c) => c.lastAt - a.lastAt); const f = q.get('filter'); return { chats: f && f !== 'all' ? list.filter((c) => c.role.toLowerCase() === f) : list, unread: list.reduce((s, c) => s + c.unread, 0) } }
    if (path === '/chats/open' && method === 'POST') { const u = me(), c = openChat(u.id, body); env.save(); return { chat: chatOut(c, u.id) } }
    if ((m = path.match(/^\/chats\/([^/]+)\/messages$/))) {
      const u = me(), c = db.chats.find((x) => x.id === m![1] && x.members.includes(u.id)); if (!c) throw new ApiErr(404, 'Chat not found'); purge()
      if (method === 'POST') {
        const kind = body.kind === 'location' ? 'location' : 'text', text = str(body.text, 1000); if (kind === 'text' && !text) throw new ApiErr(400, 'Type a message')
        const msg = addMsg(c, u.id, kind === 'location' ? 'Shared a location' : text, kind, kind === 'location' ? { lat: num(body.lat), lng: num(body.lng) } : {})
        const other = c.members.find((x: string) => x !== u.id); if (other !== 'support') notify(other, u.name, kind === 'location' ? 'Shared a location' : text.slice(0, 60), 'chat')
        else env.later(() => { addMsg(c, 'support', supportReply(text)); env.save() }, 1400 / (env.speed ?? 1))
        env.save(); return { message: msg }
      }
      c.read = { ...(c.read ?? {}), [u.id]: T() }; env.save()
      return { chat: chatOut(c, u.id), messages: db.messages.filter((x) => x.chatId === c.id).map((x) => ({ id: x.id, mine: x.from === u.id, text: x.text, kind: x.kind, lat: x.lat, lng: x.lng, at: x.at, expires: x.expires })) }
    }

    // ----- notifications
    if (path === '/notifications' && method === 'GET') { const u = me(), l = db.notifs.filter((n) => n.userId === u.id).sort((a, c) => c.at - a.at); return { notifications: l.slice(0, 50), unread: l.filter((n) => !n.read).length } }
    if (path === '/notifications/read' && method === 'POST') { const u = me(); db.notifs.forEach((n) => { if (n.userId === u.id) n.read = true }); env.save(); return { ok: true } }
    // ----- wallet
    if (path === '/wallet' && method === 'GET') {
      const u = me(); if (!db.wallet) db.wallet = []
      let w = db.wallet.find((x) => x.userId === u.id)
      if (!w) { w = { userId: u.id, balance: 0 }; db.wallet.push(w) }
      const txns = db.payments?.filter((x) => x.userId === u.id).sort((a: R, b: R) => b.at - a.at).slice(0, 50) ?? []
      return { balance: w.balance, transactions: txns }
    }
    if (path === '/wallet/add' && method === 'POST') {
      const u = me(); if (!db.wallet) db.wallet = []; if (!db.payments) db.payments = []
      const amount = num(body.amount); if (amount < 1 || amount > 10000) throw new ApiErr(400, 'Amount must be 1-10000')
      let w = db.wallet.find((x) => x.userId === u.id)
      if (!w) { w = { userId: u.id, balance: 0 }; db.wallet.push(w) }
      w.balance += amount
      db.payments.push({ id: env.id('pay'), userId: u.id, type: 'credit', amount, method: str(body.method, 20) || 'upi', note: 'Wallet top-up', at: T() })
      env.save(); return { balance: w.balance }
    }

    // ----- daily pass
    if (path === '/pass' && method === 'GET') {
      const u = me(); if (!db.passes) db.passes = []
      const active = db.passes.find((x) => x.userId === u.id && x.expiresAt > T())
      return { active: active ?? null, plans: [{ id: 'day', name: 'Daily Pass', price: 49, hours: 24 }, { id: 'week', name: 'Weekly Pass', price: 299, hours: 168 }, { id: 'month', name: 'Monthly Pass', price: 999, hours: 720 }] }
    }
    if (path === '/pass/buy' && method === 'POST') {
      const u = me(); if (!db.passes) db.passes = []; if (!db.wallet) db.wallet = []; if (!db.payments) db.payments = []
      const plans: R = { day: { price: 49, hours: 24 }, week: { price: 299, hours: 168 }, month: { price: 999, hours: 720 } }
      const plan = plans[str(body.plan, 10)]; if (!plan) throw new ApiErr(400, 'Invalid plan')
      let w = db.wallet.find((x) => x.userId === u.id)
      if (!w) { w = { userId: u.id, balance: 0 }; db.wallet.push(w) }
      if (w.balance < plan.price) throw new ApiErr(400, `Insufficient balance. Need ₹${plan.price}, have ₹${w.balance}`)
      w.balance -= plan.price
      const pass = { id: env.id('pass'), userId: u.id, plan: str(body.plan, 10), price: plan.price, boughtAt: T(), expiresAt: T() + plan.hours * 36e5 }
      db.passes.push(pass)
      db.payments.push({ id: env.id('pay'), userId: u.id, type: 'debit', amount: plan.price, method: 'wallet', note: `${str(body.plan, 10)} pass`, at: T() })
      env.save(); return { pass, balance: w.balance }
    }

    // ----- payments (trip payment)
    if (path === '/trip-pay' && method === 'POST') {
      const u = me(); if (!db.payments) db.payments = []; if (!db.wallet) db.wallet = []
      const trip = db.trips.find((x) => x.id === str(body.tripId, 50)); if (!trip) throw new ApiErr(404, 'Trip not found')
      if (trip.riderId !== u.id) throw new ApiErr(403, 'Not your trip')
      if (trip.paid) throw new ApiErr(400, 'Already paid')
      const method = str(body.method, 20) || 'cash'
      if (method === 'wallet') {
        let w = db.wallet.find((x) => x.userId === u.id)
        if (!w) { w = { userId: u.id, balance: 0 }; db.wallet.push(w) }
        if (w.balance < trip.fare) throw new ApiErr(400, 'Insufficient wallet balance')
        w.balance -= trip.fare
        let dw = db.wallet.find((x) => x.userId === trip.driverId)
        if (!dw) { dw = { userId: trip.driverId, balance: 0 }; db.wallet.push(dw) }
        dw.balance += trip.fare
      }
      trip.paid = true; trip.payMethod = method
      db.payments.push({ id: env.id('pay'), userId: u.id, type: 'debit', amount: trip.fare, method, note: `Trip ${trip.id}`, tripId: trip.id, at: T() })
      db.payments.push({ id: env.id('pay'), userId: trip.driverId, type: 'credit', amount: trip.fare, method, note: `Trip ${trip.id} earning`, tripId: trip.id, at: T() })
      notify(trip.driverId, 'Payment received', `₹${trip.fare} for trip to ${trip.to?.name}`, 'payment')
      env.save(); return { ok: true, method }
    }

    // ----- reviews
    if ((m = path.match(/^\/trips\/([^/]+)\/review$/)) && method === 'POST') {
      const u = me(); if (!db.reviews) db.reviews = []
      const trip = db.trips.find((x) => x.id === m![1]); if (!trip || trip.status !== 'completed') throw new ApiErr(404, 'Trip not found')
      const isRider = trip.riderId === u.id, isDriver = trip.driverId === u.id
      if (!isRider && !isDriver) throw new ApiErr(403, 'Not your trip')
      if (db.reviews.find((x) => x.tripId === trip.id && x.from === u.id)) throw new ApiErr(400, 'Already reviewed')
      const rating = num(body.rating); if (rating < 1 || rating > 5) throw new ApiErr(400, 'Rating 1-5')
      const review = { id: env.id('rev'), tripId: trip.id, from: u.id, to: isRider ? trip.driverId : trip.riderId, rating, text: str(body.text, 500) || '', at: T() }
      db.reviews.push(review)
      const toUser = db.users.find((x) => x.id === review.to)
      if (toUser) {
        const allRatings = db.reviews.filter((x) => x.to === review.to)
        toUser.rating = Math.round(allRatings.reduce((s: number, x: R) => s + x.rating, 0) / allRatings.length * 10) / 10
        toUser.ratingCount = allRatings.length
      }
      env.save(); return { ok: true }
    }
    if ((m = path.match(/^\/users\/([^/]+)\/reviews$/)) && method === 'GET') {
      if (!db.reviews) db.reviews = []
      return { reviews: db.reviews.filter((x) => x.to === m![1]).sort((a: R, b: R) => b.at - a.at).slice(0, 20).map((x: R) => { const u = db.users.find((y) => y.id === x.from); return { ...x, fromName: u?.name ?? 'User' } }) }
    }

    // ----- referrals
    if (path === '/referral' && method === 'GET') {
      const u = me(); if (!db.referrals) db.referrals = []
      if (!u.referralCode) { u.referralCode = u.id.slice(-6).toUpperCase(); env.save() }
      const refs = db.referrals.filter((x) => x.referrerId === u.id)
      return { code: u.referralCode, referrals: refs, earned: refs.filter((x) => x.rewarded).length * 50 }
    }
    if (path === '/referral/apply' && method === 'POST') {
      const u = me(); if (!db.referrals) db.referrals = []; if (!db.wallet) db.wallet = []; if (!db.payments) db.payments = []
      const code = str(body.code, 10).toUpperCase(); if (!code) throw new ApiErr(400, 'Enter a referral code')
      if (u.referralApplied) throw new ApiErr(400, 'Already used a referral code')
      const referrer = db.users.find((x) => x.referralCode === code); if (!referrer) throw new ApiErr(404, 'Invalid code')
      if (referrer.id === u.id) throw new ApiErr(400, 'Cannot use your own code')
      u.referralApplied = true
      db.referrals.push({ id: env.id('ref'), referrerId: referrer.id, refereeId: u.id, at: T(), rewarded: false })
      env.save(); return { ok: true }
    }

    // ----- share trip
    if ((m = path.match(/^\/trips\/([^/]+)\/share$/)) && method === 'POST') {
      const u = me(); if (!db.shareLinks) db.shareLinks = []
      const trip = db.trips.find((x) => x.id === m![1]); if (!trip) throw new ApiErr(404, 'Trip not found')
      if (trip.riderId !== u.id && trip.driverId !== u.id) throw new ApiErr(403, 'Not your trip')
      let link = db.shareLinks.find((x) => x.tripId === trip.id)
      if (!link) { link = { id: env.id('share'), tripId: trip.id, token: env.id('tk'), createdBy: u.id, at: T() }; db.shareLinks.push(link) }
      env.save(); return { shareToken: link.token, link: `/track/${link.token}` }
    }
    if ((m = path.match(/^\/track\/([^/]+)$/)) && method === 'GET') {
      if (!db.shareLinks) db.shareLinks = []
      const link = db.shareLinks.find((x) => x.token === m![1]); if (!link) throw new ApiErr(404, 'Link not found')
      const trip = db.trips.find((x) => x.id === link.tripId); if (!trip) throw new ApiErr(404, 'Trip not found')
      const driver = db.drivers.find((x) => x.userId === trip.driverId)
      return { trip: { id: trip.id, status: trip.status, from: trip.from, to: trip.to, fare: trip.fare, vehicle: driver?.vehicle ?? '', plate: driver?.plate ?? '', driverName: db.users.find((x) => x.id === trip.driverId)?.name ?? '', driverLat: driver?.lat, driverLng: driver?.lng, riderName: db.users.find((x) => x.id === trip.riderId)?.name ?? '' } }
    }

    // ----- saved places
    if (path === '/places' && method === 'GET') { const u = me(); return { places: u.savedPlaces ?? [] } }
    if (path === '/places' && method === 'POST') {
      const u = me(); if (!u.savedPlaces) u.savedPlaces = []
      const label = str(body.label, 20), name = str(body.name, 100), lat = num(body.lat), lng = num(body.lng)
      if (!label || !name) throw new ApiErr(400, 'Label and name required')
      u.savedPlaces = u.savedPlaces.filter((x: R) => x.label !== label)
      u.savedPlaces.push({ label, name, lat, lng })
      if (u.savedPlaces.length > 10) u.savedPlaces = u.savedPlaces.slice(-10)
      env.save(); return { ok: true }
    }
    if ((m = path.match(/^\/places\/([^/]+)$/)) && method === 'DELETE') {
      const u = me(); if (!u.savedPlaces) u.savedPlaces = []
      u.savedPlaces = u.savedPlaces.filter((x: R) => x.label !== m![1])
      env.save(); return { ok: true }
    }

    // ----- women safety mode
    if (path === '/safety-mode' && method === 'POST') {
      const u = me(); u.womenSafety = !!body.enabled
      if (body.contacts) u.emergencyContacts = (body.contacts as string[]).slice(0, 3).map((x: string) => str(x, 15))
      env.save(); return { enabled: u.womenSafety, contacts: u.emergencyContacts ?? [] }
    }
    if (path === '/safety-mode' && method === 'GET') { const u = me(); return { enabled: !!u.womenSafety, contacts: u.emergencyContacts ?? [] } }

    // ----- receipts
    if ((m = path.match(/^\/trips\/([^/]+)\/receipt$/)) && method === 'GET') {
      const u = me(); const trip = db.trips.find((x) => x.id === m![1]); if (!trip || trip.status !== 'completed') throw new ApiErr(404, 'Trip not found')
      if (trip.riderId !== u.id && trip.driverId !== u.id) throw new ApiErr(403, 'Not your trip')
      const rider = db.users.find((x) => x.id === trip.riderId), driver = db.users.find((x) => x.id === trip.driverId), drv = db.drivers.find((x) => x.userId === trip.driverId)
      return { receipt: { tripId: trip.id, from: trip.from, to: trip.to, fare: trip.fare, km: trip.km, vehicle: drv?.vehicle ?? '', plate: drv?.plate ?? '', riderName: rider?.name ?? '', driverName: driver?.name ?? '', payMethod: trip.payMethod ?? 'cash', commission: 0, startedAt: trip.startedAt, completedAt: trip.completedAt, rating: trip.rating } }
    }

    // ----- leaderboard
    if (path === '/leaderboard' && method === 'GET') {
      const period = str(q.get('period') ?? '', 10) || 'week'
      const since = T() - (period === 'month' ? 30 * DAY : 7 * DAY)
      const completed = db.trips.filter((x) => x.status === 'completed' && x.completedAt > since)
      const driverMap: R = {}
      completed.forEach((t) => { if (!driverMap[t.driverId]) driverMap[t.driverId] = { rides: 0, earned: 0 }; driverMap[t.driverId].rides++; driverMap[t.driverId].earned += t.fare })
      const board = Object.entries(driverMap).map(([id, v]) => { const u = db.users.find((x) => x.id === id); return { driverId: id, name: u?.name ?? 'Driver', rides: (v as R).rides, earned: (v as R).earned, rating: u?.rating ?? 0 } }).sort((a, b) => b.earned - a.earned).slice(0, 20)
      return { period, leaderboard: board }
    }

    // ----- admin
    if (path === '/admin/promote' && method === 'POST') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      const target = db.users.find((x) => x.phone === String(body.phone ?? '').replace(/\D/g,'') || x.id === String(body.id ?? ''))
      if (!target) throw new ApiErr(404, 'User not found')
      target.admin = true; env.save(); return { ok: true, name: target.name }
    }
    if (path === '/admin/wallet' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      return { wallets: db.users.map(x => ({ id: x.id, name: x.name, phone: x.phone, balance: x.wallet ?? 0 })).sort((a,b) => b.balance - a.balance) }
    }
    if (path === '/admin/passes' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      return { passes: db.passes.map(p => ({ ...p, userName: db.users.find(x=>x.id===p.userId)?.name })) }
    }
    if (path === '/admin/sos' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      return { sos: ((db.sos ?? []) as any).map((s: any) => ({ ...s, userName: db.users.find(x=>x.id===s.userId)?.name })).sort((a: any,b: any)=>b.at-a.at) }
    }
        if (path === '/admin/stats' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      const now = T(), today = now - DAY, week = now - 7 * DAY
      return {
        users: db.users.length, drivers: db.drivers.length, verifiedDrivers: db.drivers.filter((x) => x.verified).length,
        tripsTotal: db.trips.length, tripsToday: db.trips.filter((x) => x.createdAt > today).length, tripsWeek: db.trips.filter((x) => x.createdAt > week).length,
        completedTrips: db.trips.filter((x) => x.status === 'completed').length,
        totalRevenue: db.passes?.reduce((s: number, x: R) => s + (x.price ?? 0), 0) ?? 0,
        activePasses: db.passes?.filter((x) => x.expiresAt > now).length ?? 0,
        postsActive: db.posts.filter((x) => !x.removed).length,
        sosTotal: db.sos?.length ?? 0
      }
    }
    if (path === '/admin/users' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      return { users: db.users.map((x) => ({ id: x.id, name: x.name, phone: x.phone, role: db.drivers.find((d) => d.userId === x.id) ? 'driver' : 'rider', rating: x.rating, ratingCount: x.ratingCount, createdAt: x.createdAt, womenSafety: !!x.womenSafety })) }
    }
    if (path === '/admin/drivers' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      return { drivers: db.drivers.map((x) => ({ userId: x.userId, name: db.users.find((y) => y.id === x.userId)?.name ?? '', vehicle: x.vehicle, plate: x.plate, category: x.category, verified: x.verified, online: x.online, rating: db.users.find((y) => y.id === x.userId)?.rating ?? 0 })) }
    }
    if ((m = path.match(/^\/admin\/drivers\/([^/]+)\/verify$/)) && method === 'POST') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      const drv = db.drivers.find((x) => x.userId === m![1]); if (!drv) throw new ApiErr(404, 'Driver not found')
      drv.verified = !!body.verified; env.save(); return { ok: true }
    }
    if (path === '/admin/trips' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      return { trips: db.trips.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100).map((x) => ({ id: x.id, status: x.status, from: x.from, to: x.to, fare: x.fare, km: x.km, payMethod: x.payMethod, riderName: db.users.find((y) => y.id === x.riderId)?.name ?? '', driverName: db.users.find((y) => y.id === x.driverId)?.name ?? '', createdAt: x.createdAt, completedAt: x.completedAt })) }
    }
    if (path === '/admin/sos' && method === 'GET') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      return { alerts: (db.sos ?? []).sort((a, b) => b.at - a.at).slice(0, 50).map((x: R) => ({ ...x, userName: db.users.find((y) => y.id === x.userId)?.name ?? '' })) }
    }
    if (path === '/admin/make-admin' && method === 'POST') {
      const u = me(); if (!u.admin) throw new ApiErr(403, 'Admin only')
      const target = db.users.find((x) => x.id === str(body.userId, 50)); if (!target) throw new ApiErr(404, 'User not found')
      target.admin = true; env.save(); return { ok: true }
    }

    // ----- multi-stop rides
    if ((m = path.match(/^\/trips\/([^/]+)\/stops$/)) && method === 'POST') {
      const u = me(), t = db.trips.find((x: R) => x.id === m![1]); if (!t) throw new ApiErr(404, 'Trip not found')
      if (u.id !== t.rider_id) throw new ApiErr(403, 'Only the rider can add stops')
      if (t.status !== 'started') throw new ApiErr(409, 'Can only add stops during an active trip')
      if (!t.stops) t.stops = []
      if (t.stops.length >= 5) throw new ApiErr(400, 'Maximum 5 stops per trip')
      const name = str(body.name, 100), lat = num(body.lat), lng = num(body.lng)
      if (!name || !lat || !lng) throw new ApiErr(400, 'Stop needs name, lat and lng')
      const stop = { name, lat, lng, added: T(), reached: false }
      t.stops.push(stop)
      const extraKm = roadKm(t.to.lat, t.to.lng, lat, lng)
      t.km = (t.km || 0) + extraKm
      const d = drv(t.driver_id); if (d) t.fare = fareFor(t.km, d.rate ?? DEFAULT_RATE[d.vehicle_type]?.[0] ?? 10, d.min_fare ?? DEFAULT_RATE[d.vehicle_type]?.[1] ?? 30)
      notify(t.driver_id, 'Stop added', `${u.name} added a stop: ${name}`, 'trip')
      t.updated = T(); env.save(); push(t); return { trip: toTrip(t, u.id) }
    }
    if ((m = path.match(/^\/trips\/([^/]+)\/stops\/([0-9]+)\/reached$/)) && method === 'POST') {
      const u = me(), t = db.trips.find((x: R) => x.id === m![1]); if (!t) throw new ApiErr(404, 'Trip not found')
      if (u.id !== t.driver_id) throw new ApiErr(403, 'Only the driver can mark stops')
      const si = parseInt(m![2]); if (!t.stops || !t.stops[si]) throw new ApiErr(404, 'Stop not found')
      t.stops[si].reached = true
      notify(t.rider_id, 'Stop reached', `Driver reached ${t.stops[si].name}`, 'trip')
      t.updated = T(); env.save(); push(t); return { trip: toTrip(t, u.id) }
    }


    // ----- dark mode preference
    if (path === '/preferences/theme' && method === 'POST') {
      const u = me(); u.theme = str(body.theme, 10) === 'dark' ? 'dark' : 'light'; env.save(); return { theme: u.theme }
    }

    // ----- driver analytics
    if (path === '/driver/analytics' && method === 'GET') {
      const u = me(); const drv = db.drivers.find((x) => x.userId === u.id); if (!drv) throw new ApiErr(403, 'Not a driver')
      const myTrips = db.trips.filter((x) => x.driverId === u.id && x.status === 'completed')
      const now = T(), week = now - 7 * DAY, month = now - 30 * DAY
      const weekTrips = myTrips.filter((x) => x.completedAt > week), monthTrips = myTrips.filter((x) => x.completedAt > month)
      const hourCounts = Array(24).fill(0); myTrips.forEach((t) => { hourCounts[new Date(t.createdAt).getHours()]++ })
      const peakHour = hourCounts.indexOf(Math.max(...hourCounts))
      const routeCounts: R = {}; myTrips.forEach((t) => { const k = `${t.from?.name}-${t.to?.name}`; routeCounts[k] = (routeCounts[k] ?? 0) + 1 })
      const topRoutes = Object.entries(routeCounts).sort((a, b) => (b[1] as number) - (a[1] as number)).slice(0, 5).map(([route, count]) => ({ route, count }))
      return {
        total: { rides: myTrips.length, earned: myTrips.reduce((s, x) => s + x.fare, 0) },
        week: { rides: weekTrips.length, earned: weekTrips.reduce((s, x) => s + x.fare, 0) },
        month: { rides: monthTrips.length, earned: monthTrips.reduce((s, x) => s + x.fare, 0) },
        peakHour, topRoutes, hourCounts,
        expenses: db.expenses?.filter((x) => x.userId === u.id && x.at > month).reduce((s, x: R) => s + x.amount, 0) ?? 0
      }
    }

    throw new ApiErr(404, 'Not found')
  }
  return { handle, wander, db }
}
