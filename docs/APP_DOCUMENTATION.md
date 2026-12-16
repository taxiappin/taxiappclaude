# Taxiapp — Full Application Documentation

Zero-commission ride marketplace for India. Riders book drivers directly. Drivers set their own fares. No middlemen, no surge pricing.

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [Tech Stack](#2-tech-stack)
3. [Project Structure](#3-project-structure)
4. [Core Principles](#4-core-principles)
5. [User Flows](#5-user-flows)
6. [API Reference](#6-api-reference)
7. [Data Models](#7-data-models)
8. [Business Logic](#8-business-logic)
9. [Frontend Architecture](#9-frontend-architecture)
10. [Backend Architecture](#10-backend-architecture)
11. [Security](#11-security)
12. [Production Checklist](#12-production-checklist)

---

## 1. Product Overview

Taxiapp is a direct ride marketplace. It blends Ola-style on-demand local rides with BlaBlaCar-style scheduled intercity sharing.

### What makes it different from Ola/Uber

| Feature | Ola / Uber | Taxiapp |
|---------|-----------|---------|
| Commission | 20–30% per ride | 0% |
| Fare | Platform sets fare | Driver sets fare |
| Booking | Broadcast to all nearby | Rider picks a specific driver |
| Long distance | Not available | Intercity with seat sharing |
| Pass | Not available | Daily / weekly / monthly pass |

### Supported ride types

| Type | Description |
|------|-------------|
| Instant local | On-demand, driver is nearby now |
| Scheduled local | Booked in advance for today or tomorrow |
| Intercity | City-to-city, seat sharing, BlaBlaCar style |
| Carpool | Multiple riders share the same route |
| Solo | One rider, private booking |

---

## 2. Tech Stack

### Frontend
| Layer | Technology |
|-------|-----------|
| Framework | React 18 + TypeScript strict |
| Build tool | Vite 5 |
| Map | Leaflet + OpenStreetMap tiles |
| Fonts | Poppins (English), Noto Sans Telugu |
| State | React context (AppCtx) + local useState |
| Routing | Tab-based, no React Router |
| Offline | Service worker, offline banner, request queue |
| PWA | Web app manifest, installable |

### Backend
| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 20 |
| Framework | Fastify 4 |
| WebSocket | ws (native) via hub.ts |
| Auth | JWT (jsonwebtoken) |
| Database | PostgreSQL 16 (production), JSON file (dev) |
| Cache | Redis 7 (session, driver locations) |
| File storage | Local disk (swap to S3) |
| Rate limiting | In-memory per IP |

### Infrastructure
| Component | Technology |
|-----------|-----------|
| Reverse proxy | Nginx |
| SSL | Let's Encrypt / Certbot |
| Process manager | PM2 cluster mode |
| Containers | Docker Compose |
| Backups | pg_dump + gzip, 7-day retention |

### Shared
- `shared/core.ts` — ALL business rules, runs on both server and browser
- `shared/places.ts` — ~100 Hyderabad GEO coordinates
- `shared/route-geo.ts` — Catmull-Rom spline routes, stop matching, fare calc

---

## 3. Project Structure

```
taxiapp-full/
│
├── shared/                   # Shared code (server + browser)
│   ├── core.ts               # ALL business logic — most important file
│   ├── places.ts             # Hyderabad demo places
│   └── route-geo.ts          # Route geometry and fare calculation
│
├── server/                   # Node.js backend
│   ├── src/
│   │   ├── index.ts          # Entry point
│   │   ├── app.ts            # Fastify routes, rate limiting, auth
│   │   ├── hub.ts            # WebSocket manager
│   │   ├── store.ts          # JSON file storage (dev)
│   │   ├── pg-store.ts       # PostgreSQL storage (production)
│   │   ├── migrate.ts        # Database migrations
│   │   ├── rate-limit.ts     # In-memory rate limiter
│   │   ├── upload.ts         # File upload handler
│   │   └── api.test.ts       # 30 server tests
│   ├── package.json
│   └── tsconfig.json
│
├── web/                      # React frontend
│   ├── src/
│   │   ├── App.tsx           # Root component, auth gate, tab routing
│   │   ├── Auth.tsx          # Login, signup (rider + driver 5-step)
│   │   ├── Rider.tsx         # Rider home, map, on-demand booking
│   │   ├── Driver.tsx        # Driver home, earnings, analytics
│   │   ├── Market.tsx        # Offers + Requests + Mine tabs
│   │   ├── PostForms.tsx     # Offer a ride form
│   │   ├── PostRequest.tsx   # Request a ride form
│   │   ├── Rides.tsx         # Rides/Jobs: Live, Scheduled, History
│   │   ├── Chat.tsx          # Chat: list + conversation + support
│   │   ├── MapView.tsx       # Leaflet map, markers, route polyline
│   │   ├── Features.tsx      # Wallet, Pass, Referrals, Safety, etc.
│   │   ├── Pages.tsx         # Notifications, Profile
│   │   ├── Preferences.tsx   # Driver preferences
│   │   ├── OfflineBanner.tsx # Offline indicator
│   │   ├── mock.ts           # In-browser server for single-file build
│   │   ├── api.ts            # fetch wrapper, token storage, WebSocket
│   │   ├── types.ts          # TypeScript types
│   │   ├── styles.css        # Design system
│   │   └── ui.tsx            # Shared UI components
│   ├── public/
│   │   ├── landing.html      # Marketing landing page
│   │   ├── legal.html        # Privacy policy + Terms of service
│   │   ├── manifest.json     # PWA manifest
│   │   └── sw.js             # Service worker
│   ├── package.json
│   └── vite.single.config.ts # Single-file HTML build config
│
├── nginx/
│   └── taxiapp.conf          # Nginx reverse proxy + SSL
│
├── scripts/
│   ├── backup.sh             # Daily PostgreSQL backup
│   └── deploy.sh             # One-command deploy
│
├── docs/
│   ├── VPS_INSTALL.md        # This VPS guide
│   └── APP_DOCUMENTATION.md  # This file
│
├── docker-compose.yml        # Full stack: DB + Redis + App + Nginx
├── ecosystem.config.cjs      # PM2 config
├── .env.example              # All required environment variables
├── CLAUDE.md                 # AI assistant context
└── README.md                 # Quick start
```

---

## 4. Core Principles

These rules are hard-coded in `shared/core.ts` and must never be broken:

1. **No broadcast** — a rider books one specific driver, not "any driver nearby"
2. **Zero commission** — `commission = 0` always. The receipt explicitly shows ₹0.
3. **Driver sets fare** — fare comes from the driver's rate card (`ratePerKm × distance`), never from the platform
4. **Direct marketplace** — riders and drivers connect without a middleman
5. **Instant + scheduled** — both on-demand and pre-booked rides are supported

---

## 5. User Flows

### Rider flows

#### Instant booking (main path)
1. Open app → Rider home with real map
2. Enter destination in search bar (autocomplete from places)
3. Tap FIND → nearby vehicles appear on map as icons
4. Tap a vehicle → bottom sheet with driver info, fare, ETA
5. Tap BOOK → booking sent to driver
6. Driver accepts → Rides tab opens automatically
7. Live screen: map + driver location + ETA + ride OTP
8. Driver arrives → "Driver arrived" status
9. Driver taps Start → enter rider's 4-digit OTP → trip starts
10. Trip completes → fare summary + rating screen

#### Request to market (second path)
1. Tap REQUEST in the bottom nav
2. Fill in: from, to, date/time, vehicle type, seats, note
3. Tap POST → request appears in Market
4. Drivers see it in Requests tab and can respond with a price
5. Rider sees responses in Mine tab → can accept, decline, or counter
6. Driver accepts counter → booking confirmed

#### Market browsing
- Market → Offers tab: see all driver offers (scheduled / intercity)
- Filter: All / Local / Intercity / Carpool / Solo
- Search: enter pickup and destination
- Tap an offer → details sheet → Join (select seats and board/alight stop)

### Driver flows

#### Registration (5 steps)
1. Step 1 — Vehicle: type, brand, model, year, fuel, colour, plate
2. Step 2 — Rate card: ₹/km for each vehicle category, minimum fare
3. Step 3 — Documents: licence, RC, insurance upload
4. Step 4 — UPI payout ID
5. Step 5 — Review and submit

#### Going online
1. Driver home → slide to GO ONLINE
2. Location starts broadcasting to riders
3. Instant requests appear as incoming cards (accept / decline, 30s timer)
4. Accepted ride moves to Jobs → Live tab

#### Posting an offer
1. Market → Mine tab → Post an offer
2. Enter from, to → route suggestions appear
3. Select route with checkpoints
4. Set date, time, seats, price per seat, vehicle
5. Post → offer appears in Offers tab
6. Rider requests appear under the offer card
7. Driver accepts a request → booking confirmed

---

## 6. API Reference

All endpoints are prefixed with `/api`. Auth endpoints require a Bearer JWT token in the `Authorization` header.

### Auth
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /auth/otp | No | Send OTP to phone |
| POST | /auth/verify | No | Verify OTP, get token |
| POST | /auth/signup | No | Create account |
| POST | /auth/login | No | Login with phone + password |
| POST | /auth/forgot | No | Send password reset OTP |
| POST | /auth/reset | No | Reset password with OTP |
| POST | /auth/logout | Yes | Invalidate token |

### Users
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /users/me | Yes | Get current user profile |
| PUT | /users/me | Yes | Update name, email, photo |
| GET | /users/safety | Yes | Get women safety settings |
| POST | /users/safety | Yes | Update women safety settings |

### Drivers
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /drivers/register | Yes | Register as driver (step data) |
| GET | /drivers/me | Yes | Get own driver profile |
| PUT | /drivers/me | Yes | Update rate card, preferences |
| POST | /drivers/online | Yes | Go online (send location) |
| POST | /drivers/offline | Yes | Go offline |
| GET | /drivers/nearby | Yes | Get nearby drivers (lat, lng, r) |

### Trips
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /trips | Yes | Book a ride (riderId, driverId, from, to) |
| GET | /trips | Yes | List own trips |
| GET | /trips/:id | Yes | Get trip details |
| POST | /trips/:id/action | Yes | accept, begin, arrived, start, complete, cancel |
| POST | /trips/:id/stop | Yes | Add a stop mid-trip |
| GET | /trips/:id/receipt | Yes | Get trip receipt |
| POST | /trips/:id/rate | Yes | Rate the trip (1–5 stars) |
| POST | /trips/:id/sos | Yes | Trigger SOS alert |

### Market (Posts)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /posts | Yes | List posts (kind, scope, search) |
| POST | /posts | Yes | Create offer or request |
| PUT | /posts/:id | Yes | Edit own post |
| DELETE | /posts/:id | Yes | Delete own post |
| POST | /posts/:id/respond | Yes | Respond to a post with price |
| POST | /posts/:id/accept | Yes | Accept a response |
| POST | /posts/:id/decline | Yes | Decline a response |
| POST | /posts/:id/counter | Yes | Counter-offer a price |

### Chat
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /chats | Yes | List conversations |
| POST | /chats | Yes | Start or open a chat |
| GET | /chats/:id/messages | Yes | Get messages |
| POST | /chats/:id/messages | Yes | Send a message |

### Wallet
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /wallet | Yes | Balance and transactions |
| POST | /wallet/topup | Yes | Add funds (payment gateway) |

### Pass
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /pass | Yes | Current pass status |
| POST | /pass/buy | Yes | Buy daily/weekly/monthly pass |

### Referral
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /referral/generate | Yes | Get or create referral code |
| POST | /referral/apply | Yes | Apply a referral code |

### Places & Routes
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /places?q= | No | Search places |
| GET | /routes/suggest | No | Suggest route with stops |
| GET | /routes/options | No | Get route alternatives |

### Notifications
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /notifs | Yes | List notifications |
| POST | /notifs/read | Yes | Mark all as read |

### Admin
| Method | Path | Auth | Role |
|--------|------|------|------|
| GET | /admin/stats | Yes | admin |
| GET | /admin/users | Yes | admin |
| GET | /admin/drivers | Yes | admin |
| POST | /admin/drivers/:id/verify | Yes | admin |
| GET | /admin/trips | Yes | admin |

### Offline queue
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /queue/push | Yes | Queue an action for later |
| POST | /queue/flush | Yes | Replay queued actions |

### Uploads
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /upload/:type | Yes | Upload photo, licence, rc, insurance |

---

## 7. Data Models

```typescript
User {
  id, phone, email, name, password (hashed),
  role: 'rider' | 'driver' | 'admin',
  wallet: number, referralCode,
  womenSafety: { enabled, contacts[] },
  createdAt
}

Driver {
  id, userId,
  vehicle: { type, brand, model, year, fuel, colour, plate },
  ratePerKm, minFare,
  docs: { licence, rc, insurance },
  upiId, verified, online,
  lat, lng, heading
}

Trip {
  id, riderId, driverId,
  status: 'requested' | 'accepted' | 'begun' | 'arrived' | 'started' | 'completed' | 'cancelled',
  pickup, dest, fare, otp,
  stops[], scheduledFor,
  cancelFee, paymentMode,
  rating, review,
  createdAt, completedAt
}

Post {
  id, userId, kind: 'offer' | 'request',
  from, to, stops[], km, intercity,
  when, now, vehiclePref, seats, price,
  status: 'open' | 'closed',
  responses[]
}

Chat {
  id, members[], tripId?,
  messages: { id, from, text, at, expires }[]
}

Notification {
  id, userId, title, body, type, read, at
}

Pass {
  id, userId, plan: 'daily' | 'weekly' | 'monthly',
  validFrom, validUntil, paid
}
```

---

## 8. Business Logic

All business rules live in `shared/core.ts`. Key rules:

### Fare calculation
```
fare = driver.ratePerKm × roadKm(pickup, dest)
roadKm = straightLine × 1.3  (demo; production uses routing API)
minFare = driver.minFare (default: 30)
platformFee = 0  (always)
commission = 0   (always)
```

### Cancellation policy
- Free if cancelled before driver taps "Begin journey"
- ₹50 fee after driver begins journey
- Driver gets a strike if they cancel after accepting
- 3 driver strikes in 24 hours → warning notification

### Ride OTP
- 4-digit OTP generated when rider books
- Only the rider sees it
- Driver must enter it to start the trip
- Prevents fake trip starts

### Solo rides
- A post with `carpool: false` can only have one accepted booking
- Further join attempts are rejected

### Referral
- Each user gets one code (TAXI + last 6 chars of user ID)
- Code can be used once per account
- Both referrer and referred get ₹50 wallet credit
- Cannot use your own code

### Women safety
- Up to 3 emergency contacts
- SOS during a live trip notifies all contacts with trip details
- Driver's gender filter: women-only drivers
- Setting stored on user profile

### Pass
- Driver must have an active pass to go online
- Plans: daily ₹49, weekly ₹299, monthly ₹999
- Payment deducted from wallet
- Pass auto-expires at midnight (daily), Sunday (weekly), month end (monthly)

---

## 9. Frontend Architecture

### Component hierarchy
```
App.tsx
├── Landing (not logged in)
├── Auth (login / signup)
└── Main (logged in)
    ├── TopBar (desktop nav)
    ├── OfflineBanner
    ├── Rider / DriverHome (home tab)
    │   └── MapView (Leaflet)
    ├── Market
    │   ├── OfferRide (create offer)
    │   └── RiderRequest (create request)
    ├── Rides (rider) / Jobs (driver)
    ├── Chat
    │   ├── ChatList
    │   └── ChatView
    └── Overlay (sheets, modals)
        ├── Profile
        ├── Wallet
        ├── DailyPass
        ├── WomenSafety
        ├── Referrals
        ├── Receipt
        ├── AdminPanel
        ├── Leaderboard
        ├── Analytics
        ├── SavedPlaces
        └── DarkModeToggle
```

### Context (AppCtx)
```typescript
{
  user, setUser,          // current user
  lang, t,               // language and translator
  trip, setTrip,         // current live trip
  driverLoc,             // driver location during trip
  toast,                 // show a toast notification
  mode,                  // 'rider' | 'driver'
  setMode,
  logout,
  goTab,                 // navigate to a tab
  open,                  // open an overlay sheet
  openChatWith,          // open chat with a user
  unreadChats,
  unreadNotifs,
  refreshBadges
}
```

### Layouts
- **Phone (< 700px):** full-screen app with bottom tab bar
- **Tablet (700–1200px):** full-screen with top nav bar
- **Desktop (> 1200px):** sidebar nav + main content, map takes full height

### Single-file HTML build
- `web/src/mock.ts` intercepts all `fetch('/api/...')` calls
- Routes them through `createCore()` running in-browser
- Data saved to `localStorage`
- WebSocket events use `BroadcastChannel`
- Build: `VITE_MOCK=1 npx vite build -c vite.single.config.ts`

---

## 10. Backend Architecture

### Request lifecycle
```
Client → Nginx → Fastify → rate-limit check → auth (JWT) → core.handle() → response
```

### core.handle() signature
```typescript
handle(method, path, queryParams, body, token) → data | throws ApiErr
```

### WebSocket events (hub.ts)
Events pushed to connected clients:
- `notif` — new notification
- `trip` — trip status changed
- `loc` — driver location update
- `msg` — new chat message
- `driverOnline` — driver went online/offline

### Storage (store.ts / pg-store.ts)
```typescript
// loadDb() returns
{
  users, drivers, trips, posts, responses,
  chats, messages, notifs, wallet, passes,
  referrals, otps, sos, queue, reviews, analytics
}

// saveDb(db) persists everything
```

---

## 11. Security

### Implemented
- JWT auth on every protected endpoint
- Rate limiting: 10 req/min on auth, 5 per 5min on password reset
- Security headers: X-Content-Type-Options, X-Frame-Options, X-XSS-Protection, Referrer-Policy
- CSP in Nginx config
- File upload: type check (JPG/PNG/WEBP/PDF), 5MB limit
- Admin role: separate check on every admin endpoint
- Ride OTP: 4-digit, server-generated, never sent to driver

### Still needed before launch
- Input sanitisation audit (XSS / SQL injection review)
- CSRF protection for state-changing POSTs
- Brute-force lockout (3 failed OTPs → 15 min cooldown)
- Secure session storage (Redis, not in-memory)
- Rotate JWT secret without logging out all users
- Penetration test

---

## 12. Production Checklist

### Must-have before first user
- [ ] Real SMS OTP (MSG91 or Twilio)
- [ ] Real map routing (Google Maps Directions API or OSRM)
- [ ] Real places search (Google Places API)
- [ ] Real payments (Razorpay)
- [ ] Push notifications (Firebase FCM)
- [ ] HTTPS + domain
- [ ] PostgreSQL database (not JSON file)
- [ ] Strong JWT_SECRET (64+ random characters)
- [ ] Admin password changed from default
- [ ] Privacy policy reviewed by a lawyer
- [ ] DPDP Act 2023 compliance review

### Should have before scaling
- [ ] Redis for sessions and driver locations
- [ ] Error logging (Sentry)
- [ ] Automated tests for all flows (E2E with Playwright)
- [ ] CI/CD pipeline
- [ ] Database backups verified (restore test)
- [ ] Monitoring (Grafana + Prometheus or DataDog)
- [ ] CDN for static assets
- [ ] Driver KYC manual review workflow

### Services and accounts needed
| Service | Purpose | Sign up at |
|---------|---------|-----------|
| MSG91 | SMS OTP | msg91.com |
| Google Cloud | Maps + Places | console.cloud.google.com |
| Razorpay | Payments | razorpay.com |
| Firebase | Push notifications | console.firebase.google.com |
| Sentry | Error logging | sentry.io (free tier) |
| Domain | HTTPS | namecheap.com |

---

*Last updated: December 2024*
