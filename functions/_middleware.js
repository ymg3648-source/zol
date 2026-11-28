/*
 * שער כניסה לאתר: רק מי שיש לו שם משתמש וסיסמה נכנס.
 * המשתמשים מוגדרים ב-Cloudflare (הגדרות הפרויקט ← Variables and Secrets) כסוד בשם USERS:
 *   user1:password1,user2:password2
 * שינוי הסוד מנתק את כל המחוברים (מפתח החתימה נגזר ממנו). אחרי שינוי צריך פריסה מחדש.
 */
const COOKIE = "zol_auth";
const DAYS = 30;
const PUBLIC = new Set(["/site.webmanifest","/favicon.svg","/icon-192.png","/icon-512.png","/icon-maskable-512.png","/apple-touch-icon.png","/robots.txt"]);
const enc = new TextEncoder();

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");

/* מנקה סימני כיווניות נסתרים (נפוצים בהעתקה של עברית), מאחד צורת תווים, ושם משתמש בלי תלות באותיות גדולות/קטנות */
const clean = s => String(s || "").normalize("NFC").replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").trim();
const normUser = s => clean(s).toLowerCase();

function parseUsers(raw){
  const m = new Map();
  for (const part of String(raw || "").split(",")) {
    const i = part.indexOf(":");
    if (i > 0) { const u = normUser(part.slice(0,i)), p = clean(part.slice(i+1)); if (u && p) m.set(u, p); }
  }
  return m;
}
async function hmacKey(raw){
  const seed = await crypto.subtle.digest("SHA-256", enc.encode("zol-session-v1|" + raw));
  return crypto.subtle.importKey("raw", seed, {name:"HMAC", hash:"SHA-256"}, false, ["sign","verify"]);
}
async function sign(key, data){ return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(data))); }
/* השוואה בזמן קבוע – לא מדליפה כמה תווים נכונים */
async function same(a, b){
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest("SHA-256", enc.encode(String(s)))));
  const X = new Uint8Array(x), Y = new Uint8Array(y); let d = 0;
  for (let i = 0; i < X.length; i++) d |= X[i] ^ Y[i];
  return d === 0;
}
function getCookie(req, name){
  const h = req.headers.get("Cookie") || "";
  for (const c of h.split(";")) { const [k, ...v] = c.trim().split("="); if (k === name) return v.join("="); }
  return null;
}
async function validSession(req, key, users){
  const c = getCookie(req, COOKIE); if (!c) return false;
  const [u64, exp, sig] = c.split("."); if (!u64 || !exp || !sig) return false;
  if (!(+exp > Date.now() / 1000)) return false;
  let user; try { user = decodeURIComponent(escape(atob(u64.replace(/-/g,"+").replace(/_/g,"/")))); } catch { return false; }
  if (!users.has(user)) return false;
  return same(sig, await sign(key, `${u64}.${exp}`));
}

const SEC_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin", // עם no-referrer הדפדפן שולח Origin: null וטופס הכניסה נחסם
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
};

function loginPage(msg, status = 200){
  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>כניסה · איפה הכי זול?</title>
<meta name="theme-color" content="#17703d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/site.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="הכי זול">
<style>
:root{--bg:#f6f7f4;--card:#fff;--ink:#1d2a22;--muted:#56645a;--field:#8a978e;--brand:#17703d;--brand-ink:#fff;--warn:#9a4512;--focus:#1a5fd0}
@media (prefers-color-scheme: dark){:root{--bg:#121714;--card:#1b221d;--ink:#e8eee9;--muted:#a5b2a9;--field:#6d7b71;--brand:#3fbf73;--brand-ink:#0d1a12;--warn:#f0a070;--focus:#8ab4ff}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif;padding:16px}
main{width:100%;max-width:380px;background:var(--card);border-radius:16px;padding:26px 22px;box-shadow:0 8px 30px rgba(0,0,0,.08)}
h1{margin:0 0 4px;font-size:1.5rem}p{margin:0 0 18px;color:var(--muted)}
label{display:block;font-size:.95rem;margin:12px 0 4px}
input{width:100%;font:inherit;padding:12px;border:1px solid var(--field);border-radius:10px;background:var(--bg);color:var(--ink)}
button{width:100%;margin-top:18px;font:inherit;font-weight:700;padding:12px;border:0;border-radius:10px;background:var(--brand);color:var(--brand-ink);cursor:pointer;min-height:46px}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.err{color:var(--warn);font-weight:600;margin:0 0 6px}
</style></head><body><main>
<h1><span aria-hidden="true">🛒</span> איפה הכי זול?</h1>
<p>האתר פרטי. כדי להיכנס צריך שם משתמש וסיסמה.</p>
${msg ? `<div class="err" role="alert">${msg}</div>` : ""}
<form method="post" action="/__login">
<label for="u">שם משתמש</label><input id="u" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="100">
<label for="p">סיסמה</label><input id="p" name="p" type="password" autocomplete="current-password" required maxlength="200">
<button type="submit">כניסה</button>
</form></main></body></html>`;
  return new Response(html, {status, headers: SEC_HEADERS});
}

export async function onRequest(ctx){
  const { request, env, next } = ctx;
  const url = new URL(request.url);

  // קבצי ההתקנה כאפליקציה (סמלים ומניפסט) פתוחים: הדפדפן מוריד אותם בלי עוגיית הכניסה. אין בהם מידע.
  if (PUBLIC.has(url.pathname)) return next();
  const raw = env.USERS || "";
  const users = parseUsers(raw);

  // אם עוד לא הוגדרו משתמשים – האתר נשאר נעול לגמרי
  if (!users.size) return loginPage("הכניסה עדיין לא הוגדרה. יש להוסיף את הסוד USERS בהגדרות Cloudflare.", 503);

  const key = await hmacKey(raw);

  if (url.pathname === "/__logout") {
    return new Response(null, {status: 303, headers: {"Location": "/", "Cache-Control": "no-store",
      "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`}});
  }

  if (url.pathname === "/__login" && request.method === "POST") {
    // הגנה בסיסית מפני שליחה מאתר אחר
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return loginPage("בקשה לא תקינה.", 403);
    let u = "", p = "";
    try { const f = await request.formData(); u = normUser(f.get("u")).slice(0,100); p = clean(f.get("p")).slice(0,200); } catch {}
    const expected = users.get(u);
    const ok = await same(p, expected ?? "\u0000no-such-user\u0000") && expected !== undefined;
    if (!ok) {
      await new Promise(r => setTimeout(r, 1200)); // מאט ניסיונות ניחוש
      return loginPage("שם המשתמש או הסיסמה שגויים.", 401);
    }
    const u64 = b64u(enc.encode(u)), exp = Math.floor(Date.now() / 1000) + DAYS * 86400;
    const token = `${u64}.${exp}.${await sign(key, `${u64}.${exp}`)}`;
    return new Response(null, {status: 303, headers: {"Location": "/", "Cache-Control": "no-store",
      "Set-Cookie": `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`}});
  }

  if (await validSession(request, key, users)) {
    const res = await next();
    const out = new Response(res.body, res);
    out.headers.set("X-Robots-Tag", "noindex, nofollow");
    out.headers.set("Cache-Control", "private, no-store");
    return out;
  }

  return loginPage("", 401);
}
