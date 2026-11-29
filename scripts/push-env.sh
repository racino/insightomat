#!/usr/bin/env bash
set -euo pipefail

SSH_HOST="${SSH_HOST:-urlop}"
APP=/var/www/insightomat
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOCAL_FILE="$ROOT/.env.prod"

if [ ! -f "$LOCAL_FILE" ]; then
  echo "brak $LOCAL_FILE" >&2
  exit 1
fi

echo "===== env -> $APP/.env.local ====="
ssh -o BatchMode=yes "$SSH_HOST" "test -f '$APP/.env.local' && cp -a '$APP/.env.local' '$APP/.env.local.bak' || true"
scp -o BatchMode=yes "$LOCAL_FILE" "$SSH_HOST:$APP/.env.local"
ssh -o BatchMode=yes "$SSH_HOST" "chmod 600 '$APP/.env.local' && /usr/local/bin/insightomat-deploy"
