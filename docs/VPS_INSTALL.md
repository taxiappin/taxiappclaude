# Taxiapp — VPS Installation Guide

Step-by-step guide to deploy Taxiapp on a fresh Ubuntu 22.04 VPS.

---

## Prerequisites

| Item | Minimum | Recommended |
|------|---------|-------------|
| VPS | 2 vCPU, 4 GB RAM, 40 GB SSD | 4 vCPU, 8 GB RAM, 80 GB SSD |
| OS | Ubuntu 22.04 LTS | Ubuntu 22.04 LTS |
| Domain | Any registrar | Namecheap / GoDaddy |
| Provider | DigitalOcean, Hetzner, Linode | Hetzner CX31 (8 EUR/mo) |

---

## Step 1 — Create the VPS

1. Create an Ubuntu 22.04 droplet / instance
2. Add your SSH public key during creation
3. Note the server public IP address

---

## Step 2 — Point your domain DNS

At your domain registrar add two A records:

```
@    -> <your VPS IP>
www  -> <your VPS IP>
TTL  -> 3600
```

Wait 5–30 minutes for DNS to propagate.

---

## Step 3 — Connect to the server

```bash
ssh root@<your VPS IP>
```

---

## Step 4 — Install Docker

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
systemctl enable docker && systemctl start docker
apt install docker-compose-plugin -y
docker --version && docker compose version
```

---

## Step 5 — Install Node.js 20

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install nodejs -y
node --version
```

---

## Step 6 — Upload the source code

**Option A — Git**
```bash
apt install git -y
cd /home
git clone https://github.com/YOUR_ORG/taxiapp.git taxiapp-full
cd taxiapp-full
```

**Option B — ZIP file**

From your laptop:
```bash
scp taxiapp-src.zip root@<VPS IP>:/home/
```

On the server:
```bash
cd /home && apt install unzip -y
unzip taxiapp-src.zip && cd taxiapp-full
```

---

## Step 7 — Configure environment variables

```bash
cp .env.example .env
nano .env
```

Minimum required values:

```env
DATABASE_URL=postgresql://taxiapp:CHANGE_ME@db:5432/taxiapp
JWT_SECRET=CHANGE_ME_64_RANDOM_CHARS
DOMAIN=yourdomain.com

MSG91_KEY=your_msg91_key
GOOGLE_MAPS_KEY=your_google_maps_key
RAZORPAY_KEY=rzp_live_xxxxx
RAZORPAY_SECRET=your_secret
FIREBASE_KEY=your_fcm_key

ADMIN_PHONE=9000000000
ADMIN_PASSWORD=STRONG_PASSWORD_HERE
NODE_ENV=production
```

---

## Step 8 — Update Nginx domain

```bash
nano nginx/taxiapp.conf
```

Replace every `yourdomain.com` with your real domain.

---

## Step 9 — Start all services

```bash
docker compose up -d
docker compose ps    # all should show "Up"
```

---

## Step 10 — Run database migrations

```bash
cd server && npm install
npx tsx src/migrate.ts
cd ..
```

Output: `All tables created`

---

## Step 11 — Get SSL certificate

```bash
docker compose run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  -d yourdomain.com -d www.yourdomain.com \
  --email your@email.com --agree-tos --no-eff-email

docker compose exec nginx nginx -s reload
```

---

## Step 12 — Verify

```bash
curl https://yourdomain.com/api/health
# Returns: {"ok":true,"time":...}
```

Open `https://yourdomain.com` in a browser. You should see the landing page.

---

## Step 13 — Automated daily backups

```bash
chmod +x scripts/backup.sh
crontab -e
# Add: 0 2 * * * /home/taxiapp-full/scripts/backup.sh >> /var/log/taxiapp-backup.log 2>&1
```

---

## Step 14 — Firewall

```bash
ufw allow 22 && ufw allow 80 && ufw allow 443 && ufw enable
```

---

## Deploying updates

```bash
cd /home/taxiapp-full
./scripts/deploy.sh
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| docker compose up fails | `docker compose logs` |
| SSL fails | Check DNS with `dig yourdomain.com` |
| API 502 error | `docker compose logs app` |
| Map is blank | Add Google Maps key, `docker compose restart app` |
| OTP not received | Check MSG91 key and balance |
| DB connection error | Check DATABASE_URL password matches docker-compose.yml |

