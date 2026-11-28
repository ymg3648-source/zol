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

# שליחה ישירה ל-Cloudflare Pages (אם הוגדר הסוד CLOUDFLARE_API_TOKEN ב-GitHub)
if [ -n "${CLOUDFLARE_API_TOKEN:-}" ]; then
  : "${CLOUDFLARE_ACCOUNT_ID:?}" "${CF_PROJECT:?}"
  # מנקה רווחים, שורות חדשות ומירכאות שנכנסו בטעות בהדבקת המפתח
  T="$(printf '%s' "$CLOUDFLARE_API_TOKEN" | tr -cd 'A-Za-z0-9_-')"
  case "$T" in *cfut_*) T="cfut_${T#*cfut_}";; esac
  echo "בדיקת מפתח: אורך ${#T}, מתחיל ב-cfut_: $([ "${T#cfut_}" != "$T" ] && echo כן || echo לא)"
  CLOUDFLARE_API_TOKEN="$T"
  export CLOUDFLARE_API_TOKEN
  W="npx --yes wrangler@4.169.0"
  $W pages project create "$CF_PROJECT" --production-branch=main >/dev/null 2>&1 || true
  $W pages deploy site --project-name="$CF_PROJECT" --branch=main --commit-dirty=true
  echo "האתר נשלח ל-Cloudflare (פרויקט $CF_PROJECT)"
else
  echo "אין CLOUDFLARE_API_TOKEN – מדלג על שליחה ישירה ל-Cloudflare"
fi
