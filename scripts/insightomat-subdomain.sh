#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin

DOMAIN=insightomat.com
WEBROOT=/var/www/letsencrypt
CONF_DIR=/etc/nginx/insightomat-subs
LOCK=/var/lock/insightomat-subdomain.lock
SNIPPET=/etc/nginx/snippets/insightomat-proxy.conf
HTTP_SITE=/etc/nginx/sites-available/insightomat-wildcard.conf

usage() {
  echo "usage: insightomat-subdomain add LABEL SLUG | remove LABEL | ensure" >&2
  exit 2
}

valid_label() {
  [[ "$1" =~ ^[a-z0-9]([a-z0-9-]{1,30}[a-z0-9])$ ]]
}

valid_slug() {
  [[ "$1" =~ ^[A-Za-z0-9_-]{1,64}$ ]]
}

reload_nginx() {
  nginx -t
  systemctl reload nginx
}

ensure_http() {
  mkdir -p /etc/nginx/snippets "$CONF_DIR" "$WEBROOT" /var/lock
  cat > "$SNIPPET" << 'EOF'
proxy_http_version 1.1;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header Connection "";
proxy_buffering off;
proxy_cache off;
proxy_read_timeout 3600s;
proxy_send_timeout 3600s;
EOF
  if [ ! -f "$CONF_DIR/00-keep.conf" ]; then
    printf '%s\n' "# subdomains" > "$CONF_DIR/00-keep.conf"
  fi
  cat > /etc/nginx/sites-available/insightomat-subs.conf << 'EOF'
include /etc/nginx/insightomat-subs/*.conf;
EOF
  ln -sfn /etc/nginx/sites-available/insightomat-subs.conf /etc/nginx/sites-enabled/insightomat-subs.conf
  cat > "$HTTP_SITE" << 'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name *.insightomat.com;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}
EOF
  ln -sfn "$HTTP_SITE" /etc/nginx/sites-enabled/insightomat-wildcard.conf
  reload_nginx
}

add_host() {
  local label="$1"
  local slug="$2"
  valid_label "$label" || { echo "bad label" >&2; exit 2; }
  valid_slug "$slug" || { echo "bad slug" >&2; exit 2; }
  local host="${label}.${DOMAIN}"
  local dest="$CONF_DIR/${label}.conf"
  local backup=""
  ensure_http
  certbot certonly --webroot -w "$WEBROOT" -d "$host" \
    --key-type ecdsa --non-interactive --agree-tos --keep-until-expiring
  if [ -f "$dest" ]; then
    backup="$(mktemp)"
    cp "$dest" "$backup"
  fi
  cat > "$dest" << EOF
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name ${host};

    client_max_body_size 12m;
    server_tokens off;

    ssl_certificate /etc/letsencrypt/live/${host}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${host}/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), geolocation=(), browsing-topics=()" always;
    add_header X-DNS-Prefetch-Control "off" always;

    location = / {
        proxy_pass http://127.0.0.1:3004/a/${slug};
        include ${SNIPPET};
    }

    location = /dziekujemy {
        proxy_pass http://127.0.0.1:3004/a/${slug}/dziekujemy;
        include ${SNIPPET};
    }

    location / {
        proxy_pass http://127.0.0.1:3004;
        include ${SNIPPET};
    }
}
EOF
  if ! nginx -t; then
    if [ -n "$backup" ]; then
      mv "$backup" "$dest"
    else
      rm -f "$dest"
    fi
    exit 1
  fi
  rm -f "$backup"
  systemctl reload nginx
}

remove_host() {
  local label="$1"
  valid_label "$label" || { echo "bad label" >&2; exit 2; }
  local host="${label}.${DOMAIN}"
  local dest="$CONF_DIR/${label}.conf"
  if [ -f "$dest" ]; then
    local backup
    backup="$(mktemp)"
    cp "$dest" "$backup"
    rm -f "$dest"
    if ! nginx -t; then
      mv "$backup" "$dest"
      exit 1
    fi
    rm -f "$backup"
    systemctl reload nginx
  fi
  if [ -e "/etc/letsencrypt/live/${host}" ]; then
    certbot delete --cert-name "$host" --non-interactive
  fi
}

mkdir -p /var/lock
exec 9>"$LOCK"
flock 9

cmd="${1:-}"
case "$cmd" in
  ensure)
    ensure_http
    ;;
  add)
    [ "$#" -eq 3 ] || usage
    add_host "$2" "$3"
    ;;
  remove)
    [ "$#" -eq 2 ] || usage
    remove_host "$2"
    ;;
  *)
    usage
    ;;
esac
