#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin

APP="${APP:-/var/www/insightomat}"
LOG="${LOG:-/var/log/insightomat-deploy.log}"
LOCK=/var/lock/insightomat-deploy.lock
ENV_FILE="$APP/.env.local"
ORIGIN=git@github.com-insightomat:racino/nowa_webankieta.git
NEW_DIST=.next.new

mkdir -p /var/lock
touch "$LOG"
exec > >(tee -a "$LOG") 2>&1
exec 9>"$LOCK"
flock 9

echo "===== $(date -Is) deploy start app=$APP ====="

if [ ! -d "$APP/.git" ]; then
  if [ -e "$APP" ]; then
    echo "$APP exists but is not a git checkout"
    echo "===== $(date -Is) deploy FAILED (clone) ====="
    exit 1
  fi
  git clone "$ORIGIN" "$APP"
fi

cd "$APP"

if [ ! -f "$ENV_FILE" ]; then
  echo "missing $ENV_FILE"
  echo "===== $(date -Is) deploy FAILED (env) ====="
  exit 1
fi

git fetch origin
BEFORE="$(git rev-parse --short HEAD)"
AFTER="$(git rev-parse origin/main)"
AFTER_SHORT="$(git rev-parse --short origin/main)"
echo "from $BEFORE to $AFTER_SHORT"

git reset --hard origin/main

python3 - "$ENV_FILE" "$AFTER" "$AFTER_SHORT" << 'PY'
from pathlib import Path
import sys
path = Path(sys.argv[1])
values = {
    "GIT_SHA": sys.argv[2],
    "NEXT_PUBLIC_GIT_SHA": sys.argv[3],
}
text = path.read_text() if path.exists() else ""
lines = text.splitlines()
seen = set()
out = []
for line in lines:
    key = line.split("=", 1)[0] if "=" in line and not line.lstrip().startswith("#") else None
    if key in values:
        out.append(f"{key}={values[key]}")
        seen.add(key)
    else:
        out.append(line)
for key, value in values.items():
    if key not in seen:
        out.append(f"{key}={value}")
path.write_text("\n".join(out) + "\n")
PY

if ! grep -q 'NEXT_DIST_DIR' next.config.mjs; then
  echo "next.config.mjs missing distDir / NEXT_DIST_DIR; refusing to overwrite live .next"
  echo "===== $(date -Is) deploy FAILED (config) ====="
  exit 1
fi

rm -rf "$NEW_DIST"

if ! npm ci --include=dev; then
  echo "npm ci failed, leaving current .next in place"
  echo "===== $(date -Is) deploy FAILED (npm ci) ====="
  exit 1
fi

rm -rf .next/types .next/dev/types

if ! NODE_ENV=production NEXT_DIST_DIR="$NEW_DIST" npm run build; then
  echo "build failed, leaving current .next in place"
  rm -rf "$NEW_DIST"
  echo "===== $(date -Is) deploy FAILED (build) ====="
  exit 1
fi

if [ -d .next ]; then
  rm -rf .next.prev
  mv .next .next.prev
fi
mv "$NEW_DIST" .next

NODE_ENV=production pm2 startOrRestart ecosystem.config.cjs --update-env
pm2 save
install -m 755 "$APP/scripts/insightomat-subdomain.sh" /usr/local/bin/insightomat-subdomain
/usr/local/bin/insightomat-subdomain ensure
echo "===== $(date -Is) deploy ok $AFTER_SHORT ====="
