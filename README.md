# Taxiapp — Full Stack

Zero-commission ride marketplace. Direct bookings, driver-set fares, instant and scheduled rides.

## Stack
- **Frontend:** React 18 + TypeScript + Vite + Leaflet (PWA)
- **Backend:** Node.js + Fastify + WebSocket
- **Database:** JSON file (dev) → Postgres (production)
- **Shared logic:** `shared/core.ts` runs on both server and browser

---

## Local development

```bash
git clone <your-repo> taxiapp-full
cd taxiapp-full

# Install
cd server && npm install && cd ..
cd web    && npm install && cd ..

# Run server (port 8787)
cd server && npx tsx src/index.ts &

# Run frontend (port 5173)
cd web && npx vite

# Open http://localhost:5173
# OTP in demo mode: 123456
```

---

## VPS deploy (Ubuntu 22.04)

### 1. Server setup
```bash
# Install Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Install git
sudo apt install -y git

# Clone your repo
git clone <your-repo> /srv/taxiapp
cd /srv/taxiapp
```

### 2. Configure environment
```bash
cp .env.example .env
nano .env
# Fill in: POSTGRES_PASSWORD, JWT_SECRET, your API keys
```

### 3. Configure Nginx
```bash
# Replace YOUR_DOMAIN in nginx/taxiapp.conf
sed -i 's/YOUR_DOMAIN/taxiapp.in/g' nginx/taxiapp.conf
```

### 4. Get SSL certificate (first time only)
```bash
# Start nginx in HTTP-only mode first
docker compose up -d nginx

# Get certificate
docker compose run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  -d taxiapp.in -d www.taxiapp.in \
  --email your@email.com --agree-tos
```

### 5. Start everything
```bash
docker compose up -d
docker compose exec app node --import=tsx/esm server/src/migrate.ts
docker compose ps
```

### 6. First admin user
```bash
# Get your user ID after logging in
docker compose exec app node --import=tsx/esm -e "
const { buildApp } = await import('./server/src/app.ts')
const app = await buildApp()
// then call POST /api/admin/make-admin with { userId: 'your-id' }
"
# Or just call the endpoint (dev mode only):
curl -X POST http://localhost:8787/api/admin/make-admin \
  -H 'Content-Type: application/json' \
  -d '{"userId":"YOUR_USER_ID"}'
```

### 7. Set up daily backup
```bash
# Edit crontab
crontab -e
# Add:
0 2 * * * /srv/taxiapp/scripts/backup.sh >> /var/log/taxiapp-backup.log 2>&1
```

### 8. Deploy updates
```bash
cd /srv/taxiapp
./scripts/deploy.sh
```

---

## Without Docker (PM2)

```bash
# Install PM2
npm install -g pm2 tsx

# Start
pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup  # run the printed command to auto-start on reboot

# Logs
pm2 logs taxiapp
```

---

## API keys needed for production

| Key | Where to get it | .env variable |
|-----|----------------|---------------|
| SMS OTP | [MSG91](https://msg91.com) or [Firebase Phone Auth](https://firebase.google.com) | `MSG91_KEY` or `FIREBASE_CREDENTIALS_PATH` |
| Maps + Places | [Google Cloud Console](https://console.cloud.google.com) → Maps + Places APIs | `GOOGLE_MAPS_KEY` |
| Payments | [Razorpay Dashboard](https://dashboard.razorpay.com) | `RAZORPAY_KEY` + `RAZORPAY_SECRET` |
| Push notifications | [Firebase Console](https://console.firebase.google.com) → Cloud Messaging | `FIREBASE_KEY` |

---

## Project structure

```
taxiapp-full/
  shared/
    core.ts          ← ALL business rules (runs server + browser)
    places.ts        ← ~100 Hyderabad GEO places
    route-geo.ts     ← Catmull-Rom spline routes, stop matching
  server/
    src/
      app.ts         ← Fastify routes, auth, rate limiting, uploads, admin
      hub.ts         ← WebSocket manager
      store.ts       ← JSON file storage (dev)
      pg-store.ts    ← Postgres storage (production)
      migrate.ts     ← Run once to create DB tables
      rate-limit.ts  ← In-memory rate limiter
      upload.ts      ← File upload handler (local or S3)
      index.ts       ← Server entry point
      api.test.ts    ← 30 server tests
  web/
    src/
      App.tsx        ← Root, routing, auth gate
      Auth.tsx       ← Login, signup, forgot password
      Rider.tsx      ← Rider home, map, on-demand booking
      Driver.tsx     ← Driver home, registration, online/offline
      Market.tsx     ← Offers, Requests, Mine tabs
      Chat.tsx       ← Conversations + Support
      Rides.tsx      ← My rides/jobs (Live, Scheduled, History)
      MapView.tsx    ← Leaflet map, vehicle tracking, routes
      styles.css     ← Design system (purple + yellow, Poppins)
      mock.ts        ← In-browser server for single-file HTML build
    public/
      landing.html   ← Marketing landing page
      vehicles/      ← Vehicle 3D images (webp)
  nginx/
    taxiapp.conf     ← Nginx reverse proxy + SSL config
  scripts/
    backup.sh        ← Daily Postgres backup
    deploy.sh        ← Git pull + docker rebuild
  docker-compose.yml ← Postgres + Redis + App + Nginx + Certbot
  ecosystem.config.cjs ← PM2 config (without Docker)
  .env.example       ← All environment variables
  taxiapp-test.html  ← Single-file browser demo (no server needed)
```

---

## Running tests

```bash
npm test          # 30 server tests
```

---

## Before going live checklist

- [ ] Real SMS OTP (MSG91 or Firebase Phone Auth)
- [ ] Real map routing (Google Maps or self-hosted OSRM)
- [ ] Real payments (Razorpay)
- [ ] Push notifications (Firebase FCM)
- [ ] HTTPS + domain configured
- [ ] `JWT_SECRET` set to a random 64-char string
- [ ] `DEMO_MODE=false` in .env
- [ ] Driver KYC reviewed (currently auto-approved)
- [ ] Privacy policy and terms page (required by Play Store + DPDP Act)
- [ ] Admin account created
