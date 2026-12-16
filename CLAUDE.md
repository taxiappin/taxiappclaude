# Taxiapp — Developer & AI Context

Zero-commission ride marketplace for India. Riders book drivers directly, drivers set their own fares. No middlemen, no surge pricing.

## Core principles (never break these)
1. **No broadcast** — a rider books one specific driver, not "any driver"
2. **Zero commission** — platform fee is always ₹0
3. **Driver sets fare** — fare comes from driver's rate card, not platform
4. **Direct marketplace** — riders and drivers connect without middlemen
5. **Instant + scheduled** — both on-demand and pre-booked rides

## Most important file: `shared/core.ts`
ALL business logic lives here. It runs on both the server (Node.js) and in the browser (single-file HTML build). If you change a rule, change it here — not in the frontend or backend separately. This is the most critical file in the codebase.

## Architecture in one paragraph
The server (`server/src/app.ts`) is a thin Fastify wrapper. It receives HTTP requests, calls `createCore(db, env)` from `shared/core.ts`, and returns the result. The frontend (`web/src/`) calls `/api/*` endpoints. The single-file HTML build (`taxiapp-test.html`) skips the server entirely — `web/src/mock.ts` runs the same `core.ts` inside the browser using localStorage. WebSockets (`server/src/hub.ts`) push live updates (driver location, trip status, chat) to connected clients.

## File map

| File | What it does |
|------|-------------|
| `shared/core.ts` | ALL business rules — auth, trips, posts, chat, wallet, passes, admin |
| `shared/places.ts` | ~100 Hyderabad GEO coordinates for demo routing |
| `shared/route-geo.ts` | Catmull-Rom spline routes, stop matching, part-trip fare calc |
| `server/src/app.ts` | Fastify HTTP routes, rate limiting, file uploads, admin endpoints |
| `server/src/hub.ts` | WebSocket manager — sends events to connected users |
| `server/src/store.ts` | JSON file storage (dev/demo only) |
| `server/src/pg-store.ts` | Postgres storage (production) |
| `server/src/migrate.ts` | Run once to create Postgres tables |
| `server/src/rate-limit.ts` | In-memory rate limiter (10 req/min on auth) |
| `server/src/upload.ts` | File upload handler (profile photo, KYC docs) |
| `server/src/api.test.ts` | 30 server tests — run with `npm test` |
| `web/src/App.tsx` | Root component, auth gate, tab routing |
| `web/src/Auth.tsx` | Login, rider/driver signup, forgot password |
| `web/src/Rider.tsx` | Rider home, map, on-demand booking, live trip |
| `web/src/Driver.tsx` | Driver home, registration (5 steps), online/offline |
| `web/src/Market.tsx` | Offers tab, Requests tab, Mine tab |
| `web/src/Chat.tsx` | Conversations, quick replies, 24h expiry, Support |
| `web/src/Rides.tsx` | My rides/jobs — Live, Scheduled, History |
| `web/src/MapView.tsx` | Leaflet map, vehicle markers, route polyline, tracking |
| `web/src/mock.ts` | In-browser server for single-file HTML build |
| `web/src/styles.css` | Design system — Poppins font, purple #5b4be0, yellow #ffc233 |
| `web/src/api.ts` | fetch wrapper, token storage, WebSocket client |
| `web/src/types.ts` | TypeScript types (Trip, User, Driver, Post, etc.) |
| `web/public/landing.html` | Marketing landing page (standalone HTML) |

## Design system
- **Primary:** `#5b4be0` (purple)
- **Accent:** `#ffc233` (yellow)
- **Font:** Poppins (English), Noto Sans Telugu
- **Border radius:** 16px cards, 40px buttons
- **CSS variables:** `--p` (purple), `--y` (yellow), `--ink` (dark text), `--mute` (grey), `--bg` (background)

## Demo / test accounts
- **Phone:** any 10-digit number starting 6–9
- **OTP:** always `123456` in demo mode
- **Demo rider:** `9000000001` / `taxiapp123`
- **Demo drivers:** seeded automatically on first run

## What is demo-only (not production-ready)
- OTP is fixed at 123456 — needs MSG91 or Firebase Phone Auth
- Driver verification is automatic — needs manual KYC review
- Map routing is straight-line × 1.3 — needs Google Maps or OSRM
- Places are ~100 hardcoded Hyderabad locations — needs Google Places API
- Payments are fake — needs Razorpay integration
- Push notifications don't send — needs Firebase FCM
- Storage is JSON file — needs Postgres (see `server/src/pg-store.ts`)

## How to run
```bash
# Server
cd server && npm install && npx tsx src/index.ts

# Frontend
cd web && npm install && npx vite

# Tests
npm test   # from root

# Single-file HTML build
cd web && VITE_MOCK=1 npx vite build -c vite.single.config.ts
```

## How the single-file HTML build works
`web/src/mock.ts` intercepts all `fetch('/api/...')` calls and routes them through `createCore()` running in the browser. Data is saved to `localStorage`. WebSocket events use `BroadcastChannel` for cross-tab communication. Build with `VITE_MOCK=1 npx vite build -c vite.single.config.ts`, then inline with `python3 scripts/inline.py`.

## Key patterns in core.ts
```ts
// Every API call goes through handle()
const { data, status } = await core.handle(path, method, body, userId)

// Business errors use ApiErr
throw new ApiErr(400, 'Human-readable message')

// Save after every mutation
db.users.push(newUser)
env.save()

// Notify a user
notify(userId, 'Title', 'Body message')
```

## VPS deploy (quick version)
```bash
cp .env.example .env   # fill in secrets
docker compose up -d
docker compose exec app node --import=tsx/esm server/src/migrate.ts
```
See `README.md` for the full step-by-step.

## What needs your API keys before go-live
1. `MSG91_KEY` or `FIREBASE_CREDENTIALS_PATH` — SMS OTP
2. `GOOGLE_MAPS_KEY` — routing + places search
3. `RAZORPAY_KEY` + `RAZORPAY_SECRET` — payments
4. `FIREBASE_KEY` — push notifications
5. Domain + SSL — run Certbot (see README)
