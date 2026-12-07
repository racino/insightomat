#!/usr/bin/env bash
# Forced command for the GitHub Actions key in /root/.ssh/authorized_keys:
# command="/usr/local/bin/insightomat-deploy-gate",restrict ssh-ed25519 ... github-actions-insightomat
# Install by hand; deploys do not update this file.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin

APP=/var/www/insightomat
ORIGIN=git@github.com-insightomat:racino/insightomat.git

if [ ! -d "$APP/.git" ]; then
  git clone "$ORIGIN" "$APP"
fi
cd "$APP"
git fetch origin
tmp="$(mktemp)"
git show origin/main:scripts/insightomat-deploy.sh > "$tmp"
install -m 755 "$tmp" /usr/local/bin/insightomat-deploy
rm -f "$tmp"
exec /usr/local/bin/insightomat-deploy
