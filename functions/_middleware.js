/*
 * שער כניסה לאתר: רק מי שיש לו שם משתמש וסיסמה נכנס.
 *
 * מנהלים: מוגדרים ב-Cloudflare (הגדרות הפרויקט ← Variables and Secrets) כסוד בשם USERS:
 *   user1:password1,user2:password2
 * שינוי הסוד מנתק את כל המחוברים (מפתח החתימה נגזר ממנו). אחרי שינוי צריך פריסה מחדש.
 *
 * הרשמה: כל אחד יכול לבקש משתמש בכתובת /__register. הבקשה נשמרת במסד הנתונים החינמי
 * של Cloudflare (KV, מחובר לפרויקט בשם ZOL_KV) וממתינה. מנהל מאשר או דוחה בכתובת /__admin.
 * הסיסמאות של הנרשמים נשמרות רק כגיבוב (PBKDF2), אף פעם לא כטקסט.
 */
const COOKIE = "zol_auth";
const DAYS = 30;
const MAX_PENDING = 50;
const PUBLIC = new Set(["/site.webmanifest","/favicon.svg","/icon-192.png","/icon-512.png","/icon-maskable-512.png","/apple-touch-icon.png","/robots.txt"]);
const enc = new TextEncoder();

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")), c => c.charCodeAt(0));
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* מנקה סימני כיווניות נסתרים (נפוצים בהעתקה של עברית), מאחד צורת תווים, ושם משתמש בלי תלות באותיות גדולות/קטנות */
const clean = s => String(s || "").normalize("NFC").replace(/[​-‏‪-‮⁦-⁩﻿]/g, "").trim();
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
async function pbkdf2(pass, salt){
  const k = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  return b64u(await crypto.subtle.deriveBits({name:"PBKDF2", hash:"SHA-256", salt, iterations:100000}, k, 256));
}
function getCookie(req, name){
  const h = req.headers.get("Cookie") || "";
  for (const c of h.split(";")) { const [k, ...v] = c.trim().split("="); if (k === name) return v.join("="); }
  return null;
}
const kvKey = u => "u:" + u;
async function getMember(env, u){
  if (!env.ZOL_KV) return null;
  try { return await env.ZOL_KV.get(kvKey(u), {type:"json"}); } catch { return null; }
}

/* מחזיר {user, admin} או null */
async function session(req, env, key, admins){
  const c = getCookie(req, COOKIE); if (!c) return null;
  const [u64, exp, sig] = c.split("."); if (!u64 || !exp || !sig) return null;
  if (!(+exp > Date.now() / 1000)) return null;
  if (!(await same(sig, await sign(key, `${u64}.${exp}`)))) return null;
  let user; try { user = new TextDecoder().decode(unb64u(u64)); } catch { return null; }
  if (admins.has(user)) return {user, admin:true};
  const m = await getMember(env, user);
  return m && m.st === "ok" ? {user, admin:false} : null;
}
async function cookieFor(key, u){
  const u64 = b64u(enc.encode(u)), exp = Math.floor(Date.now() / 1000) + DAYS * 86400;
  return `${COOKIE}=${u64}.${exp}.${await sign(key, `${u64}.${exp}`)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

const SEC_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin", // עם no-referrer הדפדפן שולח Origin: null והטפסים נחסמים
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
};

function page(title, body, status = 200, wide = false){
  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${title} · איפה הכי זול?</title>
<meta name="theme-color" content="#17703d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/site.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="הכי זול">
<style>
:root{--bg:#f6f7f4;--card:#fff;--ink:#1d2a22;--muted:#56645a;--field:#8a978e;--brand:#17703d;--brand-ink:#fff;--warn:#9a4512;--ok:#17703d;--focus:#1a5fd0;--line:#e2e7e3}
@media (prefers-color-scheme: dark){:root{--bg:#121714;--card:#1b221d;--ink:#e8eee9;--muted:#a5b2a9;--field:#6d7b71;--brand:#3fbf73;--brand-ink:#0d1a12;--warn:#f0a070;--ok:#3fbf73;--focus:#8ab4ff;--line:#2c362f}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif;padding:16px}
main{width:100%;max-width:${wide ? 640 : 380}px;background:var(--card);border-radius:16px;padding:26px 22px;box-shadow:0 8px 30px rgba(0,0,0,.08)}
h1{margin:0 0 4px;font-size:1.5rem}h2{font-size:1.1rem;margin:22px 0 8px}p{margin:0 0 18px;color:var(--muted)}
label{display:block;font-size:.95rem;margin:12px 0 4px}
input,textarea{width:100%;font:inherit;padding:12px;border:1px solid var(--field);border-radius:10px;background:var(--bg);color:var(--ink)}
button{width:100%;margin-top:18px;font:inherit;font-weight:700;padding:12px;border:0;border-radius:10px;background:var(--brand);color:var(--brand-ink);cursor:pointer;min-height:46px}
button.sm{width:auto;margin:0;padding:8px 14px;min-height:40px;font-size:.95rem}
button.ghost{background:transparent;color:var(--ink);border:1px solid var(--field)}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
a{color:var(--brand)}
.err{color:var(--warn);font-weight:600;margin:0 0 6px}.ok{color:var(--ok);font-weight:600;margin:0 0 6px}
.alt{margin-top:18px;text-align:center}
.hint{font-size:.85rem;color:var(--muted);margin-top:4px}
ul.us{list-style:none;padding:0;margin:0}ul.us li{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--line)}
ul.us .who{flex:1 1 200px}ul.us .who b{display:block}ul.us .who span{font-size:.85rem;color:var(--muted)}
ul.us form{display:inline}.acts{display:flex;gap:6px}
</style></head><body><main>
<h1><span aria-hidden="true">🛒</span> איפה הכי זול?</h1>
${body}
</main></body></html>`;
  return new Response(html, {status, headers: SEC_HEADERS});
}
const note = (msg, kind = "err") => msg ? `<div class="${kind}" role="${kind === "err" ? "alert" : "status"}">${msg}</div>` : "";

function loginPage(msg, status = 200, kind = "err"){
  return page("כניסה", `<p>האתר פרטי. כדי להיכנס צריך שם משתמש וסיסמה.</p>
${note(msg, kind)}
<form method="post" action="/__login">
<label for="u">שם משתמש</label><input id="u" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="100">
<label for="p">סיסמה</label><input id="p" name="p" type="password" autocomplete="current-password" required maxlength="200">
<button type="submit">כניסה</button>
</form>
<p class="alt">אין לך משתמש? <a href="/__register">בקשת הרשמה</a></p>`, status);
}

function registerPage(msg, status = 200, v = {}){
  return page("הרשמה", `<p>ממלאים את הפרטים, ואחרי שמנהל האתר יאשר אפשר להיכנס.</p>
${note(msg)}
<form method="post" action="/__register">
<label for="u">שם משתמש</label><input id="u" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="2" maxlength="30" value="${esc(v.u || "")}" aria-describedby="uh">
<div class="hint" id="uh">2–30 תווים: אותיות בעברית או באנגלית, ספרות, נקודה, מקף או קו תחתון.</div>
<label for="n">איך קוראים לך? (כדי שהמנהל יזהה אותך)</label><input id="n" name="n" required maxlength="60" autocomplete="name" value="${esc(v.n || "")}">
<label for="p">סיסמה</label><input id="p" name="p" type="password" autocomplete="new-password" required minlength="8" maxlength="200" aria-describedby="ph">
<div class="hint" id="ph">לפחות 8 תווים.</div>
<label for="p2">סיסמה שוב</label><input id="p2" name="p2" type="password" autocomplete="new-password" required minlength="8" maxlength="200">
<button type="submit">שליחת בקשה</button>
</form>
<p class="alt"><a href="/">חזרה לכניסה</a></p>`, status);
}

async function adminPage(env, msg){
  const rows = { pending: [], ok: [] };
  let cursor;
  do {
    const r = await env.ZOL_KV.list({prefix: "u:", cursor});
    for (const k of r.keys) {
      const m = await env.ZOL_KV.get(k.name, {type:"json"}); if (!m) continue;
      (m.st === "ok" ? rows.ok : rows.pending).push({u: k.name.slice(2), ...m});
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  const when = ts => new Date(ts).toLocaleDateString("he-IL", {timeZone:"Asia/Jerusalem"});
  const btn = (u, a, label, cls = "sm") => `<form method="post" action="/__admin"><input type="hidden" name="u" value="${esc(u)}"><input type="hidden" name="a" value="${a}"><button class="${cls}" type="submit" aria-label="${label} ${esc(u)}">${label}</button></form>`;
  const li = (m, acts) => `<li><div class="who"><b>${esc(m.n || m.u)}</b><span>שם משתמש: ${esc(m.u)} · ${when(m.ts)}</span></div><div class="acts">${acts}</div></li>`;
  const pend = rows.pending.sort((a,b) => a.ts - b.ts).map(m => li(m, btn(m.u,"approve","אישור") + btn(m.u,"delete","דחייה","sm ghost"))).join("");
  const ok = rows.ok.sort((a,b) => a.ts - b.ts).map(m => li(m, btn(m.u,"block","חסימה","sm ghost"))).join("");
  return page("ניהול משתמשים", `<p>כאן מאשרים או דוחים בקשות הרשמה. <a href="/">חזרה לאתר</a></p>
${note(msg, "ok")}
<h2>ממתינים לאישור (${rows.pending.length})</h2>
${pend ? `<ul class="us">${pend}</ul>` : "<p>אין בקשות חדשות.</p>"}
<h2>משתמשים מאושרים (${rows.ok.length})</h2>
${ok ? `<ul class="us">${ok}</ul>` : "<p>עדיין אין.</p>"}
<p class="hint">חסימה מוחקת את המשתמש. מנהלים מוגדרים בסוד USERS ב-Cloudflare ולא מופיעים כאן.</p>`, 200, true);
}

const USER_RE = /^[\p{L}\p{N}._-]{2,30}$/u;
const slow = () => new Promise(r => setTimeout(r, 1200)); // מאט ניסיונות ניחוש

export async function onRequest(ctx){
  const { request, env, next } = ctx;
  const url = new URL(request.url);

  // קבצי ההתקנה כאפליקציה (סמלים ומניפסט) פתוחים: הדפדפן מוריד אותם בלי עוגיית הכניסה. אין בהם מידע.
  if (PUBLIC.has(url.pathname)) return next();

  const raw = env.USERS || "";
  const admins = parseUsers(raw);

  // אם עוד לא הוגדרו מנהלים – האתר נשאר נעול לגמרי
  if (!admins.size) return loginPage("הכניסה עדיין לא הוגדרה. יש להוסיף את הסוד USERS בהגדרות Cloudflare.", 503);

  const key = await hmacKey(raw);
  const isPost = request.method === "POST";

  // הגנה בסיסית מפני שליחת טפסים מאתר אחר
  if (isPost) {
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return loginPage("בקשה לא תקינה.", 403);
  }
  const form = async () => { try { return await request.formData(); } catch { return new FormData(); } };

  if (url.pathname === "/__logout") {
    return new Response(null, {status: 303, headers: {"Location": "/", "Cache-Control": "no-store",
      "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`}});
  }

  if (url.pathname === "/__login" && isPost) {
    const f = await form();
    const u = normUser(f.get("u")).slice(0,100), p = clean(f.get("p")).slice(0,200);
    let ok = false, pending = false;
    if (admins.has(u)) {
      ok = await same(p, admins.get(u));
    } else {
      const m = await getMember(env, u);
      if (m && m.h && m.s) {
        const good = await same(await pbkdf2(p, unb64u(m.s)), m.h);
        if (good && m.st === "ok") ok = true; else if (good) pending = true;
      } else {
        await same(p, "\u0000no-such-user\u0000");
      }
    }
    if (!ok) {
      await slow();
      return pending ? loginPage("הבקשה שלך עדיין ממתינה לאישור המנהל.", 403)
                     : loginPage("שם המשתמש או הסיסמה שגויים.", 401);
    }
    return new Response(null, {status: 303, headers: {"Location": "/", "Cache-Control": "no-store", "Set-Cookie": await cookieFor(key, u)}});
  }

  if (url.pathname === "/__register") {
    if (!env.ZOL_KV) return loginPage("ההרשמה עדיין לא הופעלה. אפשר לבקש שם משתמש ממנהל האתר.", 503);
    if (!isPost) return registerPage("");
    const f = await form();
    const u = normUser(f.get("u")), n = clean(f.get("n")).slice(0,60), p = clean(f.get("p")), p2 = clean(f.get("p2"));
    const v = {u, n};
    if (!USER_RE.test(u)) return registerPage("שם המשתמש לא תקין: 2–30 אותיות, ספרות, נקודה, מקף או קו תחתון.", 400, v);
    if (!n) return registerPage("צריך לכתוב שם, כדי שהמנהל יזהה אותך.", 400, v);
    if (p.length < 8 || p.length > 200) return registerPage("הסיסמה צריכה להיות לפחות 8 תווים.", 400, v);
    if (p !== p2) return registerPage("שתי הסיסמאות לא זהות.", 400, v);
    if (admins.has(u) || await getMember(env, u)) { await slow(); return registerPage("שם המשתמש הזה כבר תפוס. נסו שם אחר.", 409, v); }
    const list = await env.ZOL_KV.list({prefix: "u:", limit: 1000});
    let pendingCount = 0;
    for (const k of list.keys) if (k.metadata && k.metadata.st === "pending") pendingCount++;
    if (pendingCount >= MAX_PENDING) return registerPage("יש כרגע יותר מדי בקשות שממתינות. נסו שוב מאוחר יותר.", 429, v);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const rec = {n, h: await pbkdf2(p, salt), s: b64u(salt), st: "pending", ts: Date.now()};
    await env.ZOL_KV.put(kvKey(u), JSON.stringify(rec), {metadata: {st: "pending"}});
    return loginPage("הבקשה נשלחה! אחרי שהמנהל יאשר אותה, אפשר להיכנס עם שם המשתמש והסיסמה שבחרת.", 200, "ok");
  }

  const s = await session(request, env, key, admins);

  if (url.pathname === "/__me") {
    return new Response(JSON.stringify(s ? {admin: s.admin} : {}), {status: s ? 200 : 401,
      headers: {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}});
  }

  if (url.pathname === "/__admin") {
    if (!s) return loginPage("", 401);
    if (!s.admin) return page("אין הרשאה", `<p>הדף הזה מיועד למנהלי האתר בלבד. <a href="/">חזרה לאתר</a></p>`, 403);
    if (!env.ZOL_KV) return page("ניהול משתמשים", `<p>מסד הנתונים עוד לא מחובר לפרויקט (ZOL_KV), ולכן אין הרשמה.</p>`, 503);
    let msg = "";
    if (isPost) {
      const f = await form();
      const u = normUser(f.get("u")), a = String(f.get("a") || "");
      const m = await getMember(env, u);
      if (m && a === "approve") { m.st = "ok"; await env.ZOL_KV.put(kvKey(u), JSON.stringify(m), {metadata: {st: "ok"}}); msg = `המשתמש ${u} אושר.`; }
      else if (m && (a === "delete" || a === "block")) { await env.ZOL_KV.delete(kvKey(u)); msg = a === "block" ? `המשתמש ${u} נחסם.` : `הבקשה של ${u} נדחתה.`; }
      return new Response(null, {status: 303, headers: {"Location": "/__admin" + (msg ? "?m=" + encodeURIComponent(msg) : ""), "Cache-Control": "no-store"}});
    }
    const m = clean(url.searchParams.get("m")).slice(0,120);
    return adminPage(env, m ? esc(m) : "");
  }

  if (s) {
    const res = await next();
    const out = new Response(res.body, res);
    out.headers.set("X-Robots-Tag", "noindex, nofollow");
    out.headers.set("Cache-Control", "private, no-store");
    return out;
  }

  return loginPage("", 401);
}
