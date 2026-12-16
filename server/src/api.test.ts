import { test } from 'node:test'
import assert from 'node:assert/strict'
process.env.NODE_ENV = 'test'
const { buildApp } = await import('./app.ts')
const { app, core } = await buildApp({ dbFile: ':memory:', demo: true, speed: 1000 })
const call = async (method: string, url: string, token?: string, body?: unknown) => {
  const r = await app.inject({ method: method as any, url, headers: token ? { authorization: 'Bearer ' + token } : {}, payload: body as any })
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }
}
let n = 0
const signup = async (name: string, over: Record<string, unknown> = {}) => {
  const phone = '98765' + String(10000 + ++n), otpRes = await call('POST', '/api/auth/otp', undefined, { phone })
  assert.equal(otpRes.body.demoCode, '123456')
  const r = await call('POST', '/api/auth/signup', undefined, { phone, otp: '123456', email: `u${n}@test.in`, password: 'secret123', name, city: 'Hyderabad', acceptTerms: true, ...over })
  return { ...r, phone, token: r.body?.token as string }
}
const A = { name: 'Banjara Hills', lat: 17.4126, lng: 78.4482 }, B = { name: 'Hitech City', lat: 17.4435, lng: 78.3772 }
const mkDriver = async (name: string) => {
  const s = await signup(name)
  await call('PUT', '/api/driver/profile', s.token, { category: 'auto', model: 'Bajaj RE', plate: 'TS09 AB 1234', ratePerKm: 15, minFare: 50 })
  await call('POST', '/api/driver/kyc', s.token, { licenseNo: 'DL1', rcNo: 'RC1', upi: 'ramesh@okbank' })
  await call('PUT', '/api/driver/online', s.token, { online: true }); await call('POST', '/api/driver/location', s.token, { lat: 17.415, lng: 78.45 })
  return { ...s, id: s.body.user.id as string }
}
let rider: Awaited<ReturnType<typeof signup>>, driver: Awaited<ReturnType<typeof mkDriver>>

test('signup validates everything and never stores plain passwords', async () => {
  assert.equal((await call('POST', '/api/auth/signup', undefined, { phone: '123' })).status, 400)
  await call('POST', '/api/auth/otp', undefined, { phone: '9876599999' })
  const base = { phone: '9876599999', otp: '123456', email: 'a@b.in', password: 'secret123', name: 'X', acceptTerms: true }
  assert.equal((await call('POST', '/api/auth/signup', undefined, { ...base, password: 'short' })).status, 400)
  assert.equal((await call('POST', '/api/auth/signup', undefined, { ...base, email: 'nope' })).status, 400)
  assert.equal((await call('POST', '/api/auth/signup', undefined, { ...base, acceptTerms: false })).status, 400, 'terms required')
  assert.equal((await call('POST', '/api/auth/signup', undefined, { ...base, otp: '000000' })).status, 401)
  rider = await signup('Sana'); assert.equal(rider.status, 200); assert.equal(rider.body.user.promoOptIn, false, 'marketing consent is opt-in only')
  assert.ok(!JSON.stringify(rider.body).includes('secret123'))
  const dup = await call('POST', '/api/auth/signup', undefined, { ...base, phone: rider.phone, otp: '123456' }); assert.equal(dup.status, 409)
  assert.ok(!(core.db.users.find((u: any) => u.phone === rider.phone)!.pwHash as string).includes('secret123'))
})

test('login by phone or email, lockout after repeated failures, password reset by OTP', async () => {
  const email = rider.body.user.email
  assert.equal((await call('POST', '/api/auth/login', undefined, { id: rider.phone, password: 'secret123' })).status, 200)
  assert.equal((await call('POST', '/api/auth/login', undefined, { id: email.toUpperCase(), password: 'secret123' })).status, 200)
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/auth/login', undefined, { id: rider.phone, password: 'wrong' + i })).status, 401)
  assert.equal((await call('POST', '/api/auth/login', undefined, { id: rider.phone, password: 'secret123' })).status, 429, 'locked even with the right password')
  await call('POST', '/api/auth/otp', undefined, { phone: rider.phone })
  assert.equal((await call('POST', '/api/auth/reset', undefined, { phone: rider.phone, otp: '123456', password: 'newpass123' })).status, 200)
  assert.equal((await call('POST', '/api/auth/login', undefined, { id: rider.phone, password: 'newpass123' })).status, 200)
  assert.equal((await call('POST', '/api/auth/login', undefined, { id: '9000000001', password: 'taxiapp123' })).status, 200, 'demo account')
  assert.equal((await call('GET', '/api/me')).status, 401)
})

test('driver must be verified before going online; rates and plates validated', async () => {
  const s = await signup('Ramesh')
  assert.equal((await call('PUT', '/api/driver/profile', s.token, { category: 'auto', ratePerKm: 9999 })).status, 400)
  assert.equal((await call('PUT', '/api/driver/profile', s.token, { category: 'auto', plate: 'bad plate' })).status, 400)
  assert.equal((await call('PUT', '/api/driver/profile', s.token, { category: 'spaceship' })).status, 400)
  assert.equal((await call('PUT', '/api/driver/profile', s.token, { category: 'scooty', plate: 'TS09 AB 1234' })).body.user.driver.vehicleType, 'bike', 'scooty prices like a bike')
  assert.equal((await call('PUT', '/api/driver/online', s.token, { online: true })).status, 403)
  assert.equal((await call('POST', '/api/driver/kyc', s.token, { licenseNo: 'DL1' })).status, 400)
  assert.equal((await call('POST', '/api/driver/kyc', s.token, { licenseNo: 'DL1', rcNo: 'RC1', upi: 'bad upi' })).status, 400)
  assert.equal((await call('POST', '/api/driver/kyc', s.token, { licenseNo: 'DL1', rcNo: 'RC1', upi: 'ramesh@okbank' })).status, 200)
  driver = await mkDriver('Venkat')
})

test('quote and nearby show each driver their own price', async () => {
  const q = await call('GET', `/api/quote?fromLat=${A.lat}&fromLng=${A.lng}&toLat=${B.lat}&toLng=${B.lng}`)
  assert.ok(q.body.km > 5 && q.body.km < 15)
  const nb = await call('GET', `/api/drivers/nearby?lat=${A.lat}&lng=${A.lng}&type=auto&km=${q.body.km}`, rider.token)
  assert.equal(nb.body.drivers.find((d: any) => d.id === driver.id).fare, Math.max(50, Math.round(q.body.km * 15)))
})

test('instant trip: request, accept, arrive, OTP start, complete, rate. Driver keeps 100%', async () => {
  const t = (await call('POST', '/api/trips', rider.token, { driverId: driver.id, from: A, to: B, fare: 1 })).body.trip
  assert.ok(t.fare > 50); assert.equal(t.startOtp, undefined)
  assert.equal((await call('POST', '/api/trips', rider.token, { driverId: driver.id, from: A, to: B })).status, 409)
  assert.equal((await call('POST', `/api/trips/${t.id}/accept`, rider.token)).status, 403)
  assert.equal((await call('POST', `/api/trips/${t.id}/accept`, driver.token)).body.trip.status, 'accepted')
  const otp = (await call('GET', '/api/trips/active', rider.token)).body.trip.startOtp; assert.match(otp, /^\d{4}$/)
  assert.equal((await call('GET', '/api/trips/active', driver.token)).body.trip.startOtp, undefined)
  assert.equal((await call('POST', `/api/trips/${t.id}/start`, driver.token, { otp })).status, 409)
  await call('POST', `/api/trips/${t.id}/arrived`, driver.token)
  assert.equal((await call('POST', `/api/trips/${t.id}/start`, driver.token, { otp: '0000' })).status, 400)
  assert.equal((await call('POST', `/api/trips/${t.id}/start`, driver.token, { otp })).body.trip.status, 'started')
  assert.equal((await call('POST', `/api/trips/${t.id}/cancel`, rider.token)).status, 409)
  assert.equal((await call('POST', `/api/trips/${t.id}/complete`, driver.token)).body.trip.status, 'completed')
  assert.equal((await call('POST', `/api/trips/${t.id}/rate`, rider.token, { rating: 5 })).body.trip.rating, 5)
  assert.equal((await call('POST', `/api/trips/${t.id}/rate`, rider.token, { rating: 4 })).status, 409)
  const e = await call('GET', '/api/driver/earnings', driver.token); assert.equal(e.body.today.amount, t.fare); assert.equal(e.body.commission, 0)
  assert.equal((await call('POST', `/api/trips/${t.id}/cancel`, (await signup('Eve')).token)).status, 403)
  const h = await call('GET', '/api/trips?tab=history', rider.token); assert.equal(h.body.trips.length, 1); assert.equal(h.body.counts.history, 1)
})

test('demo driver completes a ride on its own', async () => {
  const d = (await call('GET', `/api/drivers/nearby?lat=${A.lat}&lng=${A.lng}&type=bike`, rider.token)).body.drivers[0]
  await call('POST', '/api/trips', rider.token, { driverId: d.id, from: A, to: B })
  await new Promise((r) => setTimeout(r, 400))
  assert.equal((await call('GET', '/api/trips/active', rider.token)).body.trip, null)
  assert.equal((await call('GET', '/api/trips', rider.token)).body.trips[0].status, 'completed')
})

test('seat offers: joins are counted, overbooking refused, post closes when full', async () => {
  const when = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 16)
  const post = (await call('POST', '/api/posts', driver.token, { kind: 'offer', from: 'Uppal', to: 'Warangal', when, seats: 2, price: 220, vehiclePref: 'car' })).body.post
  assert.equal((await call('POST', '/api/posts', rider.token, { kind: 'offer', from: 'A', to: 'B', when })).status, 403)
  assert.equal(post.seatsLeft, 2)
  const r2 = await signup('Joiner')
  assert.equal((await call('POST', `/api/posts/${post.id}/respond`, r2.token, { seats: 3 })).status, 409)
  const resp = (await call('POST', `/api/posts/${post.id}/respond`, r2.token, { seats: 2 })).body.response; assert.equal(resp.price, 440)
  assert.equal((await call('GET', '/api/posts?kind=offer', r2.token)).body.posts.find((p: any) => p.id === post.id).myResponse, 'pending')
  const trip = (await call('POST', `/api/responses/${resp.id}/accept`, driver.token)).body.trip
  assert.equal(trip.fare, 440); assert.equal(trip.rider.name, 'Joiner')
  assert.equal((await call('GET', '/api/posts?kind=offer&scope=mine', driver.token)).body.posts.find((p: any) => p.id === post.id).status, 'booked')
  assert.equal((await call('POST', `/api/posts/${post.id}/respond`, rider.token, { seats: 1 })).status, 404, 'full post is closed')
  await call('DELETE', `/api/posts/${post.id}`, driver.token)
})

test('chat: private, ordered, unread counts, 24h expiry, support bot', async () => {
  const c = (await call('POST', '/api/chats/open', rider.token, { userId: driver.id })).body.chat
  assert.equal((await call('POST', '/api/chats/open', rider.token, { userId: rider.body.user.id })).status, 400)
  assert.equal((await call('POST', `/api/chats/${c.id}/messages`, rider.token, { text: '  ' })).status, 400)
  await call('POST', `/api/chats/${c.id}/messages`, rider.token, { text: 'On my way' })
  await call('POST', `/api/chats/${c.id}/messages`, rider.token, { kind: 'location', lat: 17.4, lng: 78.4 })
  assert.equal((await call('GET', '/api/chats', driver.token)).body.unread, 2)
  const stranger = await signup('Nosy'); assert.equal((await call('GET', `/api/chats/${c.id}/messages`, stranger.token)).status, 404)
  const read = await call('GET', `/api/chats/${c.id}/messages`, driver.token); assert.equal(read.body.messages.length, 2); assert.equal(read.body.messages[1].kind, 'location')
  assert.equal((await call('GET', '/api/chats', driver.token)).body.unread, 0)
  core.db.messages[core.db.messages.length - 1].expires = Date.now() - 1
  assert.equal((await call('GET', `/api/chats/${c.id}/messages`, driver.token)).body.messages.length, 1, 'expired message is gone')
  const sup = (await call('POST', '/api/chats/open', rider.token, { support: true })).body.chat; assert.equal(sup.role, 'Support')
  await call('POST', `/api/chats/${sup.id}/messages`, rider.token, { text: 'What is the fare?' }); await new Promise((r) => setTimeout(r, 50))
  const sm = (await call('GET', `/api/chats/${sup.id}/messages`, rider.token)).body.messages; assert.match(sm[sm.length - 1].text, /no surge/i)
})

test('notifications and driver expenses', async () => {
  const nt = await call('GET', '/api/notifications', driver.token); assert.ok(nt.body.notifications.length > 0 && nt.body.unread > 0)
  await call('POST', '/api/notifications/read', driver.token); assert.equal((await call('GET', '/api/notifications', driver.token)).body.unread, 0)
  assert.equal((await call('POST', '/api/driver/expenses', driver.token, { amount: -5 })).status, 400)
  await call('POST', '/api/driver/expenses', driver.token, { amount: 300, category: 'fuel' })
  const e = await call('GET', '/api/driver/earnings', driver.token); assert.equal(e.body.today.expenses, 300); assert.equal(e.body.today.net, e.body.today.amount - 300)
  assert.equal((await call('POST', '/api/driver/expenses', rider.token, { amount: 5 })).status, 403, 'riders have no expenses')
  const list = (await call('GET', '/api/driver/expenses', driver.token)).body.expenses
  await call('DELETE', `/api/driver/expenses/${list[0].id}`, rider.token); assert.equal((await call('GET', '/api/driver/expenses', driver.token)).body.expenses.length, 1, "others cannot delete")
  await call('DELETE', `/api/driver/expenses/${list[0].id}`, driver.token); assert.equal((await call('GET', '/api/driver/expenses', driver.token)).body.expenses.length, 0)
})

test('empty JSON bodies are tolerated, malformed ones rejected', async () => {
  assert.equal((await app.inject({ method: 'PUT', url: '/api/driver/online', headers: { authorization: 'Bearer ' + driver.token, 'content-type': 'application/json' } })).statusCode, 200)
  assert.equal((await app.inject({ method: 'POST', url: '/api/auth/otp', headers: { 'content-type': 'application/json' }, payload: '{nope' })).statusCode, 400)
})

test('places autocomplete and stop suggestions along a route', async () => {
  const pl = await call('GET', '/api/places?q=hit'); assert.equal(pl.body.places[0].name, 'Hitech City')
  assert.ok((await call('GET', '/api/places?q=')).body.places.length > 0, 'big cities by default')
  const r = (await call('GET', '/api/routes/suggest?from=Uppal&to=Warangal')).body
  assert.equal(r.known, true); assert.equal(r.intercity, true); assert.ok(r.km > 120 && r.km < 190)
  const names = r.stops.map((s: any) => s.name); for (const n of ['Bhongir', 'Jangaon']) assert.ok(names.includes(n), n + ' lies on the way')
  assert.ok(!names.includes('Vijayawada') && !names.includes('Karimnagar'), 'no places off the route')
  assert.deepEqual(r.stops.map((s: any) => s.km), [...r.stops.map((s: any) => s.km)].sort((a: number, b: number) => a - b), 'ordered by distance')
  assert.ok(r.stops.length <= 8)
  const local = (await call('GET', '/api/routes/suggest?from=Ameerpet&to=Hitech City')).body
  assert.equal(local.intercity, false); assert.ok(local.stops.every((s: any) => s.km < local.km), 'local stops are between the ends')
  assert.equal((await call('GET', '/api/routes/suggest?from=Nowhereville&to=Warangal')).body.known, false)
  assert.equal((await call('GET', '/api/routes/suggest?from=Uppal&to=Uppal')).status, 400)
})

test('offers carry stops; riders find them by any stop, in the right direction, with a part-trip price', async () => {
  const when = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 16)
  const post = (await call('POST', '/api/posts', driver.token, { kind: 'offer', from: 'Uppal', to: 'Warangal', when, seats: 3, price: 300, stops: ['Jangaon', 'Bhongir', 'Vijayawada', 'Atlantis', 'Bhongir'] })).body.post
  assert.deepEqual(post.stops.map((s: any) => s.name), ['Bhongir', 'Jangaon'], 'unknown, off-route and duplicate stops are dropped, rest ordered')
  const find = async (qs: string) => (await call('GET', `/api/posts?kind=offer&${qs}`, rider.token)).body.posts.find((p: any) => p.id === post.id)
  const exact = await find('from=Uppal&to=Warangal'); assert.equal(exact.match.type, 'exact'); assert.equal(exact.match.price, 300)
  const via = await find('from=Bhongir&to=Warangal'); assert.equal(via.match.type, 'via'); assert.equal(via.match.board, 'Bhongir')
  assert.ok(via.match.price < 300 && via.match.price >= 10 && via.match.price % 5 === 0, 'cheaper than the full route, rounded to Rs 5'); assert.ok(via.match.legKm < exact.match.legKm)
  const mid = await find('from=Bhongir&to=Jangaon'); assert.equal(mid.match.alight, 'Jangaon'); assert.ok(mid.match.price < via.match.price)
  assert.equal(await find('from=Warangal&to=Uppal'), undefined, 'opposite direction does not match')
  assert.equal(await find('from=Jangaon&to=Bhongir'), undefined, 'stops in the wrong order do not match')
  assert.equal(await find('from=Karimnagar&to=Warangal'), undefined, 'far from the route')
  const near = await find('from=Ghatkesar&to=Warangal'); assert.ok(near, 'a nearby place on the corridor still matches'); assert.ok(near.match.pickupOffKm > 0)
  assert.ok(await find('from=Bhongir'), 'only pickup given'); assert.ok(await find('to=Jangaon'), 'only drop given')
  assert.ok(await find('q=jangaon'), 'free text finds stop names')
  const sorted = (await call('GET', '/api/posts?kind=offer&from=Bhongir&to=Warangal&sort=price', rider.token)).body.posts.map((p: any) => p.match.price); assert.deepEqual(sorted, [...sorted].sort((a: number, b: number) => a - b))
  // the quote and the booking agree on the price of the part trip
  const quote = (await call('GET', `/api/posts/${post.id}/quote?board=Bhongir&alight=Jangaon&seats=2`, rider.token)).body
  assert.equal(quote.price, quote.perSeat * 2); assert.equal(quote.perSeat, mid.match.price)
  assert.equal((await call('GET', `/api/posts/${post.id}/quote?board=Jangaon&alight=Bhongir`, rider.token)).status, 400, 'drop before pickup')
  assert.equal((await call('POST', `/api/posts/${post.id}/respond`, rider.token, { seats: 1, board: 'Jangaon', alight: 'Bhongir' })).status, 400)
  const joiner = await signup('Mid-way')
  const resp = (await call('POST', `/api/posts/${post.id}/respond`, joiner.token, { seats: 2, board: 'Bhongir', alight: 'Jangaon' })).body.response
  assert.equal(resp.price, quote.price); assert.equal(resp.board, 'Bhongir')
  const trip = (await call('POST', `/api/responses/${resp.id}/accept`, driver.token)).body.trip
  assert.equal(trip.from.name, 'Bhongir'); assert.equal(trip.to.name, 'Jangaon'); assert.equal(trip.fare, quote.price); assert.equal(trip.km, quote.km, 'the ride is only the part the rider booked')
  assert.equal((await find('from=Uppal&to=Warangal')).seatsLeft, 1, 'two of three seats taken')
  await call('DELETE', `/api/posts/${post.id}`, driver.token)
})

test('scheduled direct booking: rider books one driver for later, only that driver can accept', async () => {
  await call('PUT', '/api/driver/online', driver.token, { online: true })
  const at = (ms: number) => new Date(Date.now() + ms).toISOString()
  assert.equal((await call('POST', '/api/trips', rider.token, { driverId: driver.id, from: A, to: B, scheduledFor: at(60_000) })).status, 400, 'too soon')
  assert.equal((await call('POST', '/api/trips', rider.token, { driverId: driver.id, from: A, to: B, scheduledFor: at(90 * 864e5) })).status, 400, 'too far')
  assert.equal((await call('POST', '/api/trips', rider.token, { driverId: driver.id, from: A, to: B, scheduledFor: 'tomorrow-ish' })).status, 400)
  const t = (await call('POST', '/api/trips', rider.token, { driverId: driver.id, from: A, to: B, scheduledFor: at(26 * 3600e3), fare: 1 })).body.trip
  assert.equal(t.status, 'requested'); assert.ok(t.scheduledFor); assert.ok(t.fare > 50, 'server prices it from the driver’s own rate')
  assert.equal(t.driver.phone, undefined, 'phone numbers stay private until the driver accepts')
  assert.equal((await call('GET', '/api/trips/active', rider.token)).body.trip, null, 'a booking for later is not a live ride')
  assert.equal((await call('POST', '/api/trips', rider.token, { driverId: driver.id, from: A, to: B, scheduledFor: at(26.5 * 3600e3) })).status, 409, 'no double booking around the same time')
  const other = await signup('Third')
  assert.equal((await call('POST', `/api/trips/${t.id}/accept`, other.token)).status, 403, 'only the booked driver')
  assert.equal((await call('POST', `/api/trips/${t.id}/accept`, rider.token)).status, 403)
  assert.equal((await call('GET', '/api/driver/inbox', driver.token)).body.trips.find((x: any) => x.id === t.id).scheduledFor, t.scheduledFor)
  assert.equal((await call('GET', '/api/trips?tab=scheduled', rider.token)).body.counts.scheduled, 1, 'awaiting the driver')
  // the driver is still free for an instant ride while the later booking is pending
  const now = await call('POST', '/api/trips', other.token, { driverId: driver.id, from: A, to: B }); assert.equal(now.status, 200)
  await call('POST', `/api/trips/${now.body.trip.id}/cancel`, other.token)
  const acc = (await call('POST', `/api/trips/${t.id}/accept`, driver.token)).body.trip
  assert.equal(acc.status, 'scheduled', 'accepting a later booking schedules it instead of starting a ride')
  assert.equal(acc.rider.phone, rider.phone.slice(-10)); assert.equal((await call('GET', '/api/trips?tab=scheduled', rider.token)).body.trips[0].driver.phone.length, 10, 'phones are shared once accepted')
  assert.equal((await call('POST', `/api/trips/${t.id}/begin`, rider.token)).status, 403)
  assert.equal((await call('POST', `/api/trips/${t.id}/begin`, driver.token)).body.trip.status, 'accepted')
  assert.match((await call('GET', '/api/trips/active', rider.token)).body.trip.startOtp, /^\d{4}$/)
  await call('POST', `/api/trips/${t.id}/cancel`, rider.token)
})

test('an offline driver can be booked for later but not for now; decline frees the slot', async () => {
  const d2 = await mkDriver('Offline Ravi'); await call('PUT', '/api/driver/online', d2.token, { online: false })
  const when = new Date(Date.now() + 3 * 864e5).toISOString()
  assert.equal((await call('POST', '/api/trips', rider.token, { driverId: d2.id, from: A, to: B })).status, 409, 'instant needs an online driver')
  const near = (await call('GET', `/api/drivers/nearby?lat=${A.lat}&lng=${A.lng}&type=auto&scheduled=1`, rider.token)).body.drivers
  assert.ok(near.some((x: any) => x.id === d2.id), 'listed for scheduled bookings')
  assert.ok(!(await call('GET', `/api/drivers/nearby?lat=${A.lat}&lng=${A.lng}&type=auto`, rider.token)).body.drivers.some((x: any) => x.id === d2.id), 'not listed as nearby right now')
  const t = (await call('POST', '/api/trips', rider.token, { driverId: d2.id, from: A, to: B, scheduledFor: when })).body.trip
  assert.equal((await call('POST', `/api/trips/${t.id}/reject`, d2.token)).body.trip.status, 'cancelled')
  assert.equal((await call('POST', '/api/trips', rider.token, { driverId: d2.id, from: A, to: B, scheduledFor: when })).status, 200, 'can book again after a decline')
})

test('the driver fare calculator inputs are stored and validated', async () => {
  const costs = { mileage: 16, fuelPrice: 105, otherPerKm: 3, margin: 40 }
  const ok = await call('PUT', '/api/driver/profile', driver.token, { category: 'auto', plate: 'TS09 AB 1234', ratePerKm: 15, minFare: 50, costs })
  assert.deepEqual(ok.body.user.driver.costs, costs)
  assert.equal((await call('GET', '/api/me', driver.token)).body.user.driver.costs.mileage, 16)
  for (const bad of [{ ...costs, mileage: 0 }, { ...costs, fuelPrice: -1 }, { ...costs, margin: 999 }, { ...costs, otherPerKm: 'x' }]) assert.equal((await call('PUT', '/api/driver/profile', driver.token, { category: 'auto', plate: 'TS09 AB 1234', costs: bad })).status, 400)
})

test('riders can see their pending seat requests', async () => {
  const when = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 16)
  const post = (await call('POST', '/api/posts', driver.token, { kind: 'offer', from: 'Uppal', to: 'Warangal', when, seats: 2, price: 250 })).body.post
  await call('POST', `/api/posts/${post.id}/respond`, rider.token, { seats: 1 })
  const mine = (await call('GET', '/api/responses/mine', rider.token)).body.responses
  assert.equal(mine.length, 1); assert.equal(mine[0].driver, 'Venkat'); assert.equal(mine[0].price, 250)
  assert.equal((await call('GET', '/api/responses/mine', driver.token)).body.responses.length, 0)
})

test('driver preferences: range, booking mode, radius and separate local / intercity rates', async () => {
  const d = await mkDriver('Prefs Pavan')
  const base = { range: 'flexible', mode: 'both', radius: 25, rates: { local: { min: 40, perKm: 15, waiting: 5 }, intercity: { min: 800, perKm: 12, waiting: 10 } } }
  const put = (b: any) => call('PUT', '/api/driver/preferences', d.token, b)
  for (const bad of [{ ...base, range: 'space' }, { ...base, mode: 'sometimes' }, { ...base, radius: 0 }, { ...base, radius: 101 }, { ...base, rates: { ...base.rates, local: { min: 40, perKm: 0, waiting: 5 } } }, { ...base, rates: { ...base.rates, intercity: { min: 800, perKm: 12, waiting: 99 } } }]) assert.equal((await put(bad)).status, 400)
  assert.equal((await call('PUT', '/api/driver/preferences', rider.token, base)).status, 403, 'riders have no preferences')
  const saved = (await put(base)).body.user.driver; assert.equal(saved.prefs.radius, 25); assert.equal(saved.ratePerKm, 15, 'local rate stays in sync'); assert.equal(saved.minFare, 40)
  const from = { name: 'Uppal', lat: 17.3984, lng: 78.5583 }, local = { name: 'Secunderabad', lat: 17.4399, lng: 78.4983 }, far = { name: 'Warangal', lat: 17.9689, lng: 79.5941 }
  const listed = async (to: any, extra = '') => (await call('GET', `/api/drivers/nearby?lat=${from.lat}&lng=${from.lng}&type=auto&km=${require_km(to)}${extra}`, rider.token)).body.drivers.find((x: any) => x.id === d.id)
  const require_km = (to: any) => (to === far ? 165 : 9)
  assert.equal((await listed(far)).fare, 12 * 165 > 800 ? Math.round(165 * 12) : 800, 'intercity trips use the intercity rate card')
  assert.equal((await listed(local)).fare, Math.max(40, Math.round(9 * 15)), 'local trips use the local rate card')
  await put({ ...base, range: 'local' }); assert.equal(await listed(far), undefined, 'a local-only driver is not offered intercity trips'); assert.ok(await listed(local))
  const refused = await call('POST', '/api/trips', rider.token, { driverId: d.id, from, to: far }); assert.equal(refused.status, 409); assert.match(refused.body.error, /intercity/)
  await put({ ...base, range: 'intercity' }); assert.equal(await listed(local), undefined); assert.ok(await listed(far))
  await put({ ...base, mode: 'later' })
  assert.equal(await listed(far), undefined, 'ride-later drivers are hidden from instant lists')
  assert.ok(await listed(far, '&scheduled=1'), 'but can be booked for later')
  assert.match((await call('POST', '/api/trips', rider.token, { driverId: d.id, from, to: far })).body.error, /scheduled/)
  await put({ ...base, mode: 'now' }); assert.equal(await listed(far, '&scheduled=1'), undefined)
  await call('POST', '/api/driver/location', d.token, { lat: 17.4126, lng: 78.4482 })
  await put({ ...base, radius: 2 }); assert.equal(await listed(local), undefined, 'pickup outside the driver’s radius')
  assert.match((await call('POST', '/api/trips', rider.token, { driverId: d.id, from, to: local })).body.error, /service area/)
  await put({ ...base, radius: 100 }); assert.ok(await listed(local))
})

test('SOS alerts the emergency contact and the other party, with a rate limit', async () => {
  const contact = await signup('Contact')
  const user = await signup('Anita', { emergency: { name: 'Contact', phone: contact.phone } })
  const r1 = await call('POST', '/api/sos', user.token, { lat: 17.4, lng: 78.5 })
  assert.equal(r1.body.sent, true); assert.equal(r1.body.notifiedContact, true); assert.equal(r1.body.emergencyNumber, '112')
  const n = (await call('GET', '/api/notifications', contact.token)).body.notifications.find((x: any) => x.type === 'sos'); assert.match(n.body, /Anita needs help.*maps/)
  assert.equal((await call('POST', '/api/sos', (await signup('NoContact')).token, {})).body.notifiedContact, false)
  await call('POST', '/api/sos', user.token, {}); await call('POST', '/api/sos', user.token, {})
  assert.equal((await call('POST', '/api/sos', user.token, {})).status, 429, 'rate limited, but 112 is always available')
  assert.equal((await call('POST', '/api/sos')).status, 401)
})

const near = { lat: 17.4126, lng: 78.4482 }
const dest = { name: 'Hitech City', lat: 17.4435, lng: 78.3772 }
const postReq = (token: string, body: any) => call('POST', '/api/posts', token, { kind: 'request', from: 'Banjara Hills', to: 'Hitech City', ...body })
const reqsFor = async (token: string) => (await call('GET', '/api/posts?kind=request', token)).body.posts

test('instant requests reach only drivers whose preferences match, and expire after 15 minutes', async () => {
  const rq = await signup('Requester')
  const near1 = await mkDriver('Near Nani')                       // online, radius 25 km, flexible, both modes
  const farAway = await mkDriver('Far Farid')
  await call('POST', '/api/driver/location', farAway.token, { lat: 17.9689, lng: 79.5941 })   // Warangal, far away
  const laterOnly = await mkDriver('Later Lalitha')
  await call('PUT', '/api/driver/preferences', laterOnly.token, { range: 'flexible', mode: 'later', radius: 25, rates: { local: { min: 40, perKm: 15, waiting: 0 }, intercity: { min: 800, perKm: 12, waiting: 0 } } })
  const r = await postReq(rq.token, { now: true, seats: 1 })
  assert.equal(r.status, 200); assert.equal(r.body.post.kind, 'request'); assert.equal(r.body.post.status, 'open')
  const exp = new Date(r.body.post.expiresAt).getTime() - Date.now(); assert.ok(exp > 14 * 60e3 && exp <= 15 * 60e3 + 1000, 'expires in about 15 minutes')
  const seen = async (t: string) => (await reqsFor(t)).some((x: any) => x.id === r.body.post.id)
  assert.equal(await seen(near1.token), true, 'a matching driver sees it')
  assert.equal(await seen(farAway.token), false, 'outside the pickup radius')
  assert.equal(await seen(laterOnly.token), false, 'driver takes scheduled rides only')
  assert.equal(await seen(rq.token), false, 'riders do not browse other riders’ requests')
  assert.equal((await reqsFor(rq.token)).length, 0)
  const mine = (await call('GET', '/api/posts?kind=request&scope=mine', rq.token)).body.posts; assert.equal(mine.length, 1)
  assert.equal((await postReq(rq.token, { now: true })).status, 409, 'one instant request at a time')
  // expiry: move the clock forward on the stored post
  const stored = core.db.posts.find((x: any) => x.id === r.body.post.id)!; stored.expiresAt = Date.now() - 1000
  assert.equal(await seen(near1.token), false, 'expired requests disappear')
  assert.equal((await call('GET', '/api/posts?kind=request&scope=mine', rq.token)).body.posts[0].status, 'expired')
  assert.equal((await call('POST', `/api/posts/${r.body.post.id}/respond`, near1.token, { price: 200 })).status, 404, 'cannot answer an expired request')
})

test('scheduled requests reach drivers who take later bookings; drivers answer with a price; rider accepts and a ride is created', async () => {
  const rq = await signup('Planner')
  const d1 = await mkDriver('Priced Pooja'); const d2 = await mkDriver('Other Om')
  const when = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 16)
  const r = await postReq(rq.token, { now: false, when, price: 300 })
  assert.equal(r.status, 200); assert.equal(r.body.post.price, 300, 'rider proposes a fare')
  assert.equal(r.body.post.expiresAt, null, 'scheduled requests do not expire early')
  assert.equal((await postReq(rq.token, { from: 'Nowhere', now: false, when })).status, 400, 'places must come from the suggestions')
  assert.equal((await postReq(rq.token, { now: false, when: '2001-01-01T10:00' })).status, 400)
  const offer = (await call('POST', '/api/posts/' + r.body.post.id + '/respond', d1.token, { price: 250, message: 'AC auto' }))
  assert.equal(offer.status, 200); assert.equal(offer.body.response.price, 250)
  assert.equal((await call('POST', '/api/posts/' + r.body.post.id + '/respond', d1.token, { price: 260 })).status, 409, 'one offer per driver')
  assert.equal((await call('POST', '/api/posts/' + r.body.post.id + '/respond', rq.token, { price: 260 })).status, 400, 'no offers on your own request')
  const mine = (await call('GET', '/api/posts?kind=request&scope=mine', rq.token)).body.posts.find((x: any) => x.id === r.body.post.id)
  assert.equal(mine.responses, 1)
  const resp = (await call('GET', `/api/posts/${r.body.post.id}/responses`, rq.token)).body.responses[0]
  assert.equal(resp.price, 250)
  const second = (await call('POST', '/api/posts/' + r.body.post.id + '/respond', d2.token, { price: 240 })).body.response
  const trip = (await call('POST', `/api/responses/${resp.id}/accept`, rq.token)).body.trip
  assert.equal(trip.status, 'scheduled'); assert.equal(trip.fare, 250, 'the agreed driver price'); assert.equal(trip.driver.id, d1.id)
  assert.equal((await call('GET', `/api/posts/${r.body.post.id}/responses`, rq.token)).body.responses.find((x: any) => x.id === second.id).status, 'declined', 'others are declined')
  assert.equal((await call('GET', '/api/posts?kind=request&scope=mine', rq.token)).body.posts.find((x: any) => x.id === r.body.post.id).status, 'booked')
  assert.equal((await call('POST', `/api/responses/${resp.id}/accept`, rq.token)).status, 409)
  await call('POST', `/api/trips/${trip.id}/cancel`, rq.token)
})

test('owners can edit and delete their open posts; others cannot', async () => {
  const rq = await signup('Editor')
  const post = (await postReq(rq.token, { now: false, when: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 16), price: 200 })).body.post
  const other = await signup('Stranger')
  assert.equal((await call('PATCH', `/api/posts/${post.id}`, other.token, { price: 1 })).status, 404)
  const edited = await call('PATCH', `/api/posts/${post.id}`, rq.token, { price: 350, note: 'Can wait 5 min' })
  assert.equal(edited.body.post.price, 350); assert.equal(edited.body.post.note, 'Can wait 5 min')
  assert.equal((await call('PATCH', `/api/posts/${post.id}`, rq.token, { when: '2001-01-01T10:00' })).status, 400)
  assert.equal((await call('DELETE', `/api/posts/${post.id}`, rq.token)).status, 200)
  assert.equal((await call('GET', '/api/posts?kind=request&scope=mine', rq.token)).body.posts.length, 0)
})

test('drivers can edit their own published offers', async () => {
  const d = await mkDriver('Offer Owner')
  const when = new Date(Date.now() + 4 * 864e5).toISOString().slice(0, 16)
  const o = (await call('POST', '/api/posts', d.token, { kind: 'offer', from: 'Uppal', to: 'Warangal', when, seats: 3, price: 220 })).body.post
  const e = await call('PATCH', `/api/posts/${o.id}`, d.token, { seats: 2, price: 240 })
  assert.equal(e.body.post.seats, 2); assert.equal(e.body.post.price, 240)
  const bala = await signup('Booked Bala')
  const rr = (await call('POST', `/api/posts/${o.id}/respond`, bala.token, { seats: 2 })).body.response
  await call('POST', `/api/responses/${rr.id}/accept`, d.token)
  assert.equal((await call('PATCH', `/api/posts/${o.id}`, d.token, { seats: 1 })).status, 409, 'cannot drop below booked seats')
})

test('route options: a fastest route and alternatives through big towns', async () => {
  const r = (await call('GET', '/api/routes/options?from=Uppal&to=Warangal')).body
  assert.equal(r.known, true); assert.equal(r.options[0].name, 'Fastest'); assert.deepEqual(r.options[0].stops, [])
  assert.ok(r.options.length >= 2, 'at least one alternative'); assert.ok(r.options.slice(1).every((o: any) => o.stops.length === 1 && o.minutes > r.options[0].minutes))
  assert.ok(r.checkpoints.length > 0); assert.equal((await call('GET', '/api/routes/options?from=Nowhere&to=Warangal')).body.known, false)
})

test('drivers accept a rider request directly; the rider is not asked again', async () => {
  const rq = await signup('Direct Dev')
  const d = await mkDriver('Acceptor Anil')
  const when = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 16)
  const req = (await postReq(rq.token, { now: false, when, price: 300 })).body.post
  assert.equal((await call('POST', `/api/posts/${req.id}/accept`, rq.token)).status, 400, 'the rider cannot accept their own request')
  const res = await call('POST', `/api/posts/${req.id}/accept`, d.token)
  assert.equal(res.status, 200); assert.equal(res.body.trip.fare, 300, 'the rider’s fare idea is used'); assert.equal(res.body.trip.status, 'scheduled')
  assert.equal((await call('GET', `/api/posts?kind=request`, d.token)).body.posts.some((x: any) => x.id === req.id), false, 'no longer open')
  assert.equal((await call('POST', `/api/posts/${req.id}/accept`, d.token)).status, 404)
  const other = await mkDriver('Late Lata')
  assert.equal((await call('POST', `/api/posts/${(await postReq(rq.token, { now: false, when, price: null })).body.post.id}/accept`, other.token)).status, 200, 'no fare idea: the driver rate card applies')
  await call('POST', `/api/trips/${res.body.trip.id}/cancel`, rq.token)
})

test('solo and carpool: offers default to carpool, requests to solo, and the market filters by type', async () => {
  const rq = await signup('Solo Sid')
  const d = await mkDriver('Carpool Chandu')
  const when = new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 16)
  const solo = (await postReq(rq.token, { now: false, when, share: 'solo' })).body.post
  const pool = (await postReq(rq.token, { now: false, when: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 16), share: 'carpool' })).body.post
  assert.equal(solo.share, 'solo'); assert.equal(pool.share, 'carpool')
  const offer = (await call('POST', '/api/posts', d.token, { kind: 'offer', from: 'Uppal', to: 'Warangal', when, seats: 3, price: 200 })).body.post
  assert.equal(offer.share, 'carpool', 'offers are carpool by default')
  const req = (await call('GET', '/api/posts?kind=request&scope=mine&share=solo', rq.token)).body.posts.map((x: any) => x.id)
  assert.ok(req.includes(solo.id)); assert.ok(!req.includes(pool.id), 'filter keeps only solo')
  assert.equal((await call('GET', '/api/posts?kind=offer&share=solo', rq.token)).body.posts.length, 0)
  await call('DELETE', `/api/posts/${offer.id}`, d.token)
})

// ===== v19: new feature tests =====
test('cancellation policy: free cancel before arrived', async () => {
  const rq = await signup('CancelR1'), dq = await mkDriver('CancelD1')
  const t = (await call('POST', '/api/trips', rq.token, { driverId: dq.id, from: { name: 'A', lat: 17.4, lng: 78.4 }, to: { name: 'B', lat: 17.5, lng: 78.5 } })).body.trip
  await call('POST', `/api/trips/${t.id}/accept`, dq.token)
  const r = await call('POST', `/api/trips/${t.id}/cancel`, rq.token, { reason: 'changed mind' })
  assert.equal(r.status, 200)
  assert.equal(r.body.trip.cancelFee, 0)
})

test('solo enforcement: second booking on solo offer blocked', async () => {
  const dq = await mkDriver('SoloD')
  const pRes = await call('POST', '/api/posts', dq.token, { kind: 'offer', from: 'Banjara Hills', to: 'Hitech City', seats: 2, price: 100, share: 'solo', when: new Date(Date.now() + 3600_000).toISOString() })
  assert.equal(pRes.status, 200, 'create offer: ' + JSON.stringify(pRes.body).slice(0,200))
  const post = pRes.body.post
  const r1 = await signup('SoloR1')
  const resp1Res = await call('POST', `/api/posts/${post.id}/respond`, r1.token, { seats: 1 })
  assert.equal(resp1Res.status, 200, 'first respond: ' + JSON.stringify(resp1Res.body).slice(0,200))
  const resp1 = resp1Res.body.response
  const acc1 = await call('POST', `/api/responses/${resp1.id}/accept`, dq.token)
  assert.equal(acc1.status, 200, 'accept first')
  const r2 = await signup('SoloR2')
  const resp2Res = await call('POST', `/api/posts/${post.id}/respond`, r2.token, { seats: 1 })
  if (resp2Res.status === 200) {
    const accept2 = await call('POST', `/api/responses/${resp2Res.body.response.id}/accept`, dq.token)
    assert.equal(accept2.status, 409, 'solo ride should block second accept')
  } else {
    // Post might be closed after first accept
    assert.ok([409, 404].includes(resp2Res.status), 'second respond blocked: ' + resp2Res.status)
  }
})


test('forgot password flow', async () => {
  const rq = await signup('ForgotU')
  const r1 = await call('POST', '/api/auth/forgot', undefined, { phone: rq.phone })
  assert.equal(r1.status, 200)
  const r2 = await call('POST', '/api/auth/reset', undefined, { phone: rq.phone, otp: '123456', password: 'newpass99xx' })
  assert.equal(r2.status, 200)
  const r3 = await call('POST', '/api/auth/login', undefined, { id: rq.phone, password: 'newpass99xx' })
  assert.equal(r3.status, 200)
})

test('multi-stop during live ride', async () => {
  const rq = await signup('StopR'), dq = await mkDriver('StopD')
  const t = (await call('POST', '/api/trips', rq.token, { driverId: dq.id, from: { name: 'A', lat: 17.4, lng: 78.4 }, to: { name: 'B', lat: 17.5, lng: 78.5 } })).body.trip
  const ac = await call('POST', `/api/trips/${t.id}/accept`, dq.token)
  assert.equal(ac.status, 200, 'accept: ' + JSON.stringify(ac.body))
  const t2 = (await call('GET', '/api/trips/active', rq.token)).body.trip
  assert.ok(t2, 'active trip found')
  assert.ok(t2.startOtp, 'startOtp present, status=' + t2.status)
  const ar = await call('POST', `/api/trips/${t.id}/arrived`, dq.token)
  assert.equal(ar.status, 200, 'arrived: ' + JSON.stringify(ar.body))
  const st = await call('POST', `/api/trips/${t.id}/start`, dq.token, { otp: t2.startOtp })
  assert.equal(st.status, 200, 'start: ' + JSON.stringify(st.body))
  const r = await call('POST', `/api/trips/${t.id}/stops`, rq.token, { name: 'Stop X', lat: 17.45, lng: 78.45 })
  assert.equal(r.status, 200, 'stops: ' + JSON.stringify(r.body))
  assert.equal(r.body.trip.stops.length, 1)
  const r2 = await call('POST', `/api/trips/${t.id}/stops/0/reached`, dq.token)
  assert.equal(r2.status, 200)
})

test('fare counter-offer', async () => {
  const rq = await signup('CounterR'), dq = await mkDriver('CounterD')
  const pc = await call('POST', '/api/posts', rq.token, { kind: 'request', from: 'Banjara Hills', to: 'Hitech City', seats: 1, price: 100, now: true })
  assert.equal(pc.status, 200, 'post create: ' + JSON.stringify(pc.body))
  const post = pc.body.post
  const rc = await call('POST', `/api/posts/${post.id}/respond`, dq.token, { price: 150 })
  assert.equal(rc.status, 200, 'respond: ' + JSON.stringify(rc.body))
  const resp = rc.body.response
  const r = await call('POST', `/api/responses/${resp.id}/counter`, rq.token, { price: 120 })
  assert.equal(r.status, 200)
  assert.equal(r.body.response.price, 120)
  const r2 = await call('POST', `/api/responses/${resp.id}/counter`, dq.token, { price: 130 })
  assert.equal(r2.status, 200)
  assert.equal(r2.body.response.counters.length, 2)
})
