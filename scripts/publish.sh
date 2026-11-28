#!/usr/bin/env bash
# מעלה את האתר (התיקייה site + שער הכניסה functions) לענף site, שממנו Cloudflare Pages מגיש את האתר.
set -euo pipefail
: "${GH_TOKEN:?}" "${REPO:?}"
python3 src/build_css.py
rm -rf /tmp/pub && mkdir -p /tmp/pub
cp -r site /tmp/pub/site
cp -r functions /tmp/pub/functions
cd /tmp/pub
git init -q -b site
git config user.name "zol-bot"
git config user.email "zol-bot@users.noreply.github.com"
git add -A
git commit -qm "עדכון האתר $(date -u +%F)"
git push -f -q "https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git" site
echo "האתר הועלה לענף site"
