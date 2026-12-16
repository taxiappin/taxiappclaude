#!/bin/bash
# VPS deploy script. Run after git pull.
set -e
echo "=== Taxiapp deploy $(date) ==="
cd "$(dirname "$0")/.."

# Pull latest
git pull origin main

# Build + restart
docker compose build app
docker compose up -d

# Run migrations
docker compose exec app node --import=tsx/esm server/src/migrate.ts

echo "=== Deploy complete ==="
docker compose ps
