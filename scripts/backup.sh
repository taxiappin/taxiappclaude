#!/bin/bash
# Daily Postgres backup. Add to cron:
# 0 2 * * * /path/to/scripts/backup.sh >> /var/log/taxiapp-backup.log 2>&1
set -e
BACKUP_DIR="${BACKUP_DIR:-/var/backups/taxiapp}"
KEEP_DAYS="${KEEP_DAYS:-7}"
DATE=$(date +%Y%m%d_%H%M%S)
FILE="$BACKUP_DIR/taxiapp_$DATE.sql.gz"
mkdir -p "$BACKUP_DIR"
echo "[$(date)] Backup → $FILE"
docker compose -f "$(dirname "$0")/../docker-compose.yml" exec -T postgres \
  pg_dump -U taxiapp taxiapp | gzip > "$FILE"
echo "[$(date)] Done: $(du -sh "$FILE" | cut -f1)"
find "$BACKUP_DIR" -name "taxiapp_*.sql.gz" -mtime +$KEEP_DAYS -delete
echo "[$(date)] Old backups cleaned"
