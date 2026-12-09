#!/bin/bash
# Deploy en cPanel (lo ejecuta .cpanel.yml al presionar "Deploy HEAD Commit").
#   public/   → ~/public_html        (lo que ve el visitante)
#   backend/  → ~/lusan-backend      (código PHP privado, fuera de public_html)
set -e
REPO="$(cd "$(dirname "$0")" && pwd)"
HOME_DIR="${HOME:-/home/ehslusan}"
WEB="$HOME_DIR/public_html"
BACKEND="$HOME_DIR/lusan-backend"

# Conservar el bloque de versión de PHP que escribe cPanel (MultiPHP Manager) en .htaccess
HANDLER=""
if [ -f "$WEB/.htaccess" ]; then
  HANDLER="$(sed -n '/# php -- BEGIN cPanel-generated handler/,/# php -- END cPanel-generated handler/p' "$WEB/.htaccess")"
fi

/bin/cp -R "$REPO/public/." "$WEB/"

if [ -n "$HANDLER" ]; then
  printf '\n%s\n' "$HANDLER" >> "$WEB/.htaccess"
fi

/bin/mkdir -p "$BACKEND" "$WEB/uploads"
/bin/cp -R "$REPO/backend/." "$BACKEND/"
/bin/chmod 755 "$BACKEND"
