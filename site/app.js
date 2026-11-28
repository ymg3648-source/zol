"use strict";
/* ===== נתוני הדגמה (מוחלפים אוטומטית בנתונים האמיתיים מ-data/meta.json) ===== */
let CHAINS = [
  {id:"a", name:"רשת א׳", f:0.94},
  {id:"b", name:"רשת ב׳", f:1.00},
  {id:"c", name:"רשת ג׳", f:1.07},
  {id:"d", name:"רשת ד׳", f:0.97},
  {id:"e", name:"רשת ה׳", f:1.13},
  {id:"f", name:"רשת ו׳", f:1.03}
];
let REGIONS = {
  "צפון":["חיפה","נהריה","עכו","כרמיאל","טבריה","צפת","נצרת","עפולה","קריית שמונה","קריית אתא","קריית ביאליק","יקנעם עילית"],
  "שרון":["נתניה","כפר סבא","רעננה","הרצליה","הוד השרון","חדרה","רמת השרון"],
  "מרכז":["תל אביב-יפו","רמת גן","גבעתיים","בני ברק","פתח תקווה","ראש העין","חולון","בת ים","ראשון לציון","רחובות","נס ציונה","לוד","רמלה","מודיעין-מכבים-רעות","אור יהודה","יהוד-מונוסון"],
  "ירושלים והסביבה":["ירושלים","בית שמש","מבשרת ציון","מעלה אדומים","ביתר עילית","מודיעין עילית"],
  "שפלה ודרום":["אשדוד","אשקלון","קריית גת","קריית מלאכי","יבנה","גדרה","שדרות","נתיבות","אופקים"],
  "נגב ואילת":["באר שבע","דימונה","ערד","ירוחם","מצפה רמון","אילת"]
};
let CITIES = Object.values(REGIONS).flat();
let REGION_OF = {}; Object.entries(REGIONS).forEach(([r,cs])=>cs.forEach(c=>REGION_OF[c]=r));
let PRODUCTS = [
  ["חלב 3% קרטון 1 ליטר",7.1],["לחם אחיד פרוס",8.9],["ביצים L תריסר",13.9],["גבינה לבנה 5% 250 גר׳",5.6],
  ["קוטג׳ 5% 250 גר׳",6.3],["חמאה 200 גר׳",9.5],["יוגורט טבעי 200 גר׳",3.9],["גבינה צהובה פרוסה 200 גר׳",14.9],
  ["אורז פרסי 1 ק״ג",11.9],["פסטה ספגטי 500 גר׳",5.9],["קמח לבן 1 ק״ג",5.5],["סוכר לבן 1 ק״ג",5.9],
  ["שמן קנולה 1 ליטר",12.9],["טונה בשמן 4 יח׳",22.9],["רסק עגבניות 100 גר׳",2.9],["חומוס מוכן 400 גר׳",9.9],
  ["קפה נמס 200 גר׳",29.9],["תה 25 שקיות",9.9],["עוף שלם טרי לק״ג",22.9],["חזה עוף לק״ג",39.9],
  ["בשר טחון לק״ג",54.9],["עגבניות לק״ג",8.9],["מלפפונים לק״ג",6.9],["תפוחי אדמה לק״ג",5.9],
  ["בצל לק״ג",4.9],["בננות לק״ג",9.9],["תפוחי עץ לק״ג",11.9],["נייר טואלט 32 גלילים",39.9],
  ["אבקת כביסה 4 ק״ג",44.9],["נוזל כלים 1 ליטר",8.9],["חיתולים מידה 4",59.9],["מים מינרליים שישייה",14.9],
  ["משקה קולה 1.5 ליטר",8.5],["שוקולד חלב 100 גר׳",6.9],["דגני בוקר 750 גר׳",22.9],["שמפו 700 מ״ל",17.9]
].map(([n,p],i)=>({id:String(i),name:n,base:p}));
let P = Object.fromEntries(PRODUCTS.map(p=>[p.id,p]));
let REAL = false, META = null; const PRICE_CACHE = {};

/* מספר אקראי קבוע לפי מחרוזת – כדי שהדמו ייראה עקבי */
function rnd(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return ((h>>>0)%10000)/10000}

let BRANCHES = [];
CITIES.forEach(city=>{
  CHAINS.forEach(ch=>{
    if (rnd(city+ch.id+"has") < 0.35) return;
    const n = 1 + Math.floor(rnd(city+ch.id+"n")*2);
    for(let k=0;k<n;k++){
      const streets=["הרצל","ז׳בוטינסקי","ויצמן","בן גוריון","רוטשילד","העצמאות","הנשיא","יפו","ביאליק","סוקולוב"];
      BRANCHES.push({id:city+ch.id+k, chain:ch, city, region:REGION_OF[city], name:streets[Math.floor(rnd(city+ch.id+k+"st")*streets.length)]+" "+(1+Math.floor(rnd(city+k+ch.id)*120))});
    }
  });
});
function priceAt(branch, prod){
  if (REAL) { const m = PRICE_CACHE[prod.id]; const v = m && m.get(branch.idx); return v==null ? null : v; }
  if (rnd(branch.id+prod.id+"miss") < 0.04) return null;
  const noise = 0.9 + rnd(branch.id+"#"+prod.id)*0.2;
  const promo = rnd(branch.chain.id+"promo"+prod.id) < 0.08 ? 0.8 : 1;
  return Math.round(prod.base*branch.chain.f*noise*promo*10)/10;
}

/* ===== טעינת נתונים אמיתיים ===== */
const str = v => (typeof v === "string" ? v : String(v ?? "")).slice(0,200);
const num = v => (typeof v === "number" && isFinite(v) && v >= 0 && v < 100000) ? v : null;
async function loadReal(){
  try{
    const r = await fetch("data/meta.json", {cache:"no-cache"});
    if(!r.ok) return;
    META = await r.json();
    if(!META || !Array.isArray(META.chains) || !Array.isArray(META.stores) || !Array.isArray(META.products)) return;
  }catch(e){ return; }
  REAL = true;
  CHAINS = META.chains.map(c=>({id:str(c.id), name:str(c.name)}));
  BRANCHES = META.stores.filter(s=>Array.isArray(s) && CHAINS[s[0]])
    .map(([ci,name,city,region],idx)=>({idx, id:String(idx), chain:CHAINS[ci], name:str(name), city:str(city), region:str(region)}));
  PRODUCTS = META.products.map(([code,name])=>({id:String(code).replace(/\D/g,""), name:str(name)})).filter(p=>p.id);
  P = Object.fromEntries(PRODUCTS.map(p=>[p.id,p]));
  REGIONS = {}; BRANCHES.forEach(b=>{ (REGIONS[b.region] ||= new Set()).add(b.city); });
  Object.keys(REGIONS).forEach(r=>REGIONS[r]=[...REGIONS[r]].sort());
  CITIES = Object.values(REGIONS).flat();
  REGION_OF = {}; BRANCHES.forEach(b=>REGION_OF[b.city]=b.region);
  Object.keys(basket).forEach(id=>{ if(!P[id]) delete basket[id]; });
}
async function ensurePrices(ids){
  const need = ids.filter(id=>!PRICE_CACHE[id]);
  await Promise.all(need.map(async id=>{
    try{
      const r = await fetch(`data/p/${encodeURIComponent(id)}.json`);
      const arr = r.ok ? await r.json() : [];
      PRICE_CACHE[id] = new Map((Array.isArray(arr)?arr:[]).filter(x=>Array.isArray(x) && num(x[1])!=null).map(([i,p])=>[i,p]));
    }catch(e){ PRICE_CACHE[id] = new Map(); }
  }));
}

/* ===== מצב ===== */
let basket = {}, place = "", group = "price";
try{ const s=JSON.parse(localStorage.getItem("basket-v2")||"null");
  if(s && typeof s==="object"){
    if(s.basket && typeof s.basket==="object") for(const [k,v] of Object.entries(s.basket)){ const q=parseInt(v,10); if(q>0 && q<1000) basket[String(k)]=q; }
    if(typeof s.place==="string") place=s.place;
    if(["price","chain","region","city"].includes(s.group)) group=s.group;
  } }catch(e){}
function save(){ try{ localStorage.setItem("basket-v2", JSON.stringify({basket,place,group})) }catch(e){} }

const $ = id=>document.getElementById(id);
const fmt = n=>"₪"+n.toLocaleString("he-IL",{minimumFractionDigits:2,maximumFractionDigits:2});
const esc = s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = s=>s.replace(/[׳'״"\-]/g,"").replace(/\s+/g," ").trim();
let announceT;
function announce(msg){ clearTimeout(announceT); $("live").textContent=""; announceT=setTimeout(()=>{$("live").textContent=msg},120); }
function setUpdated(){
  $("foot").textContent = REAL ? "המחירים לפי מה שהרשתות דיווחו; מבצעים עדיין לא נכללים. כדאי לוודא בקופה." : "בגרסת ההדגמה שמות הרשתות והמחירים בדויים.";
  $("updated").textContent = REAL ? `מחירים מעודכנים · ${str(META.updated)} · ${CHAINS.length} רשתות · ${BRANCHES.length} סניפים`
    : "גרסת הדגמה · נתונים לדוגמה בלבד";
}

function match(list, q, key=x=>x){
  const words = norm(q).split(" ").filter(Boolean);
  if(!words.length) return [];
  return list.map(item=>{
    const t = norm(key(item)); let score=0;
    for(const w of words){
      const i=t.indexOf(w); if(i<0) return null;
      score += (i===0?0:(t[i-1]===" "?1:3)) + i/100;
    }
    return {item,score};
  }).filter(Boolean).sort((a,b)=>a.score-b.score).map(x=>x.item);
}
function hl(text,q){
  let out=esc(text);
  norm(q).split(" ").filter(Boolean).forEach(w=>{ const e=esc(w).replace(/[.*+?^${}()|[\]\\]/g,"\\$&"); out=out.replace(new RegExp(e),m=>`<b>${m}</b>`); });
  return out;
}

/* השלמה אוטומטית נגישה (תבנית combobox של WAI-ARIA). ההשלמה אופציונלית: Enter לוקח את ההצעה הראשונה */
function autocomplete(input, box, getItems, onPick, emptyMsg){
  let items=[], act=-1;
  input.setAttribute("role","combobox");
  input.setAttribute("aria-autocomplete","list");
  input.setAttribute("aria-expanded","false");
  input.setAttribute("aria-controls",box.id);
  box.setAttribute("role","listbox");
  const close=()=>{ box.innerHTML=""; input.setAttribute("aria-expanded","false"); input.removeAttribute("aria-activedescendant"); };
  const mark=()=>{
    [...box.children].forEach((c,i)=>{ c.classList.toggle("act",i===act); c.setAttribute("aria-selected", i===act?"true":"false"); });
    if(act>=0){ input.setAttribute("aria-activedescendant", `${box.id}-${act}`); const el=$(`${box.id}-${act}`); if(el) el.scrollIntoView({block:"nearest"}); }
    else input.removeAttribute("aria-activedescendant");
  };
  const draw=()=>{
    const q=input.value;
    items=getItems(q);
    act = items.length ? 0 : -1;
    if(!q.trim()){ close(); return; }
    box.innerHTML = items.length
      ? items.map((it,i)=>`<li class="opt" role="option" id="${box.id}-${i}" data-i="${i}" aria-selected="false"><span>${hl(it.label,q)}</span><small>${esc(it.hint||"")}</small></li>`).join("")
      : `<li class="opt" role="option" aria-disabled="true"><small>${esc(emptyMsg)}</small></li>`;
    input.setAttribute("aria-expanded","true");
    mark();
    announce(items.length ? `${items.length} הצעות. חצים למעלה ולמטה לבחירה, Enter לאישור.` : emptyMsg);
  };
  input.addEventListener("input",draw);
  input.addEventListener("focus",()=>{ if(input.value.trim()) draw(); });
  input.addEventListener("keydown",e=>{
    if(e.key==="ArrowDown"&&items.length){act=(act+1)%items.length;mark();e.preventDefault();}
    else if(e.key==="ArrowUp"&&items.length){act=(act-1+items.length)%items.length;mark();e.preventDefault();}
    else if(e.key==="Enter"){ e.preventDefault(); if(act>=0 && input.getAttribute("aria-expanded")==="true"){ const it=items[act]; close(); onPick(it); } }
    else if(e.key==="Escape"){ close(); }
  });
  box.addEventListener("mousedown",e=>{ const o=e.target.closest(".opt[data-i]"); if(o){ e.preventDefault(); const it=items[+o.dataset.i]; close(); onPick(it); }});
  input.addEventListener("blur",()=>setTimeout(close,150));
}

/* חיפוש עיר/אזור חופשי */
let PLACES = [];
function buildPlaces(){
  PLACES = [{label:"כל הארץ",value:"",hint:""},
    ...Object.keys(REGIONS).map(r=>({label:r,value:r,hint:"אזור"})),
    ...CITIES.map(c=>({label:c,value:c,hint:REGION_OF[c]}))];
  if(place && !CITIES.includes(place) && !REGIONS[place]) place="";
}
function setPlaceInput(){ $("city").value = place; $("city").placeholder = place? place : "כל הארץ · הקלידו עיר או אזור…"; }
autocomplete($("city"), $("cityres"), q=>match(PLACES,q,p=>p.label).slice(0,10),
  p=>{ place=p.value; setPlaceInput(); save(); render(); announce(`נבחר: ${p.label}`); }, "לא נמצאה עיר או אזור");
$("city").addEventListener("search",()=>{ if(!$("city").value){ place=""; setPlaceInput(); save(); render(); announce("נבחר: כל הארץ"); }});
$("city").addEventListener("blur",()=>setTimeout(setPlaceInput,160));

autocomplete($("q"), $("results"), q=>match(PRODUCTS,q,p=>p.name).slice(0,10).map(p=>({label:p.name,id:p.id,hint:basket[p.id]?`בסל: ${basket[p.id]}`:"הוספה +"})),
  it=>{ add(it.id); $("q").value=""; announce(`נוסף לסל: ${P[it.id].name}`); }, "לא נמצא מוצר כזה");

$("tabs").onclick = e=>{ const t=e.target.closest(".tab"); if(!t) return; group=t.dataset.g; save(); render(); };
$("clear").onclick = ()=>{ basket={}; save(); render(); announce("הסל נוקה"); $("q").focus(); };
$("basket").onclick = e=>{
  const b=e.target.closest("button"); if(!b) return;
  const id=b.dataset.id, name=P[id]?P[id].name:"";
  if(b.dataset.a==="+") basket[id]++;
  if(b.dataset.a==="-") basket[id]--;
  const removed = b.dataset.a==="x" || basket[id]<=0;
  if(removed) delete basket[id];
  save(); render();
  if(removed){ announce(`הוסר מהסל: ${name}`); $("q").focus(); }
  else { announce(`${name}: כמות ${basket[id]}`); const again=document.querySelector(`#basket button[data-a="${b.dataset.a}"][data-id="${CSS.escape(id)}"]`); if(again) again.focus(); }
};
function add(id){ basket[id]=(basket[id]||0)+1; save(); render(); }

function branchRow(r,i,max,dear){
  const chain=esc(r.b.chain.name), br=esc(`${r.b.name}, ${r.b.city}`);
  return `<li class="${dear?"dear":""}">
    <div class="top"><span><b>${i+1}. ${chain}</b> <span class="br">${br}</span>${r.missing.length?`<span class="miss">חסרים ${r.missing.length}</span>`:""}</span>
    <span class="price">${fmt(r.total)}</span></div>
    <div class="bar" aria-hidden="true"><i data-w="${(r.total/max*100).toFixed(1)}"></i></div>
    <details><summary>פירוט מחירים<span class="sr"> – ${chain} ${br}</span></summary><table>
      <caption class="sr">פירוט מחירים ב${chain} ${br}</caption>
      ${r.lines.map(([n,q,p])=>`<tr><td>${esc(n)}${q>1?` ×${q}`:""}</td><td>${fmt(p*q)}</td></tr>`).join("")}
      ${r.missing.map(n=>`<tr><td>${esc(n)}</td><td class="oos">לא במלאי</td></tr>`).join("")}
    </table></details></li>`;
}

function render(){
  [...$("tabs").children].forEach(t=>t.setAttribute("aria-pressed", String(t.dataset.g===group)));
  const ids = Object.keys(basket).filter(id=>P[id]);
  $("count").textContent = ids.length ? `${ids.length} מוצרים בסל` : "";
  $("basket").innerHTML = ids.length ? ids.map(id=>{ const n=esc(P[id].name), d=esc(id); return `
    <li><span class="name">${n}</span>
      <span class="qty" role="group" aria-label="כמות של ${n}"><button type="button" data-a="-" data-id="${d}" aria-label="הפחתת כמות: ${n}">−</button><output aria-label="כמות">${basket[id]}</output><button type="button" data-a="+" data-id="${d}" aria-label="הוספת כמות: ${n}">+</button></span>
      <button type="button" class="x" data-a="x" data-id="${d}" aria-label="הסרה מהסל: ${n}">✕</button></li>`; }).join("")
    : `<li class="empty blk">הסל ריק. הקלידו מוצר בשדה למעלה.</li>`;

  if(!ids.length){ $("out").innerHTML = `<div class="empty">הוסיפו מוצרים לסל כדי לראות את ההשוואה.</div>`; return; }

  if(REAL && ids.some(id=>!PRICE_CACHE[id])){
    $("out").innerHTML = `<div class="empty">טוען מחירים…</div>`;
    ensurePrices(ids).then(render); return;
  }
  const inScope = b => !place || b.city===place || b.region===place;
  let rows = BRANCHES.filter(inScope).map(b=>{
    let total=0; const missing=[], lines=[];
    ids.forEach(id=>{
      const p=priceAt(b,P[id]);
      if(p==null) missing.push(P[id].name);
      else { total+=p*basket[id]; lines.push([P[id].name, basket[id], p]); }
    });
    return {b,total,missing,lines};
  });
  rows = rows.filter(r=>r.missing.length <= ids.length/2);
  if(!rows.length){ $("out").innerHTML=`<div class="empty">לא נמצאו סניפים עם רוב המוצרים האלה באזור הזה.</div>`; return; }
  const cmp=(x,y)=> (x.missing.length>0)-(y.missing.length>0) || x.total-y.total;
  rows.sort(cmp);
  const best=rows[0], full=rows.filter(r=>!r.missing.length);
  const worst = full.length ? full[full.length-1] : rows[rows.length-1];
  const diff = worst.total-best.total;
  const max = Math.max(...rows.map(r=>r.total)) || 1;
  const where = place ? "ב"+esc(place) : "בכל הארץ";

  let body="";
  if(group==="price"){
    const shown=rows.slice(0,50);
    body = `<div class="scope">${rows.length} סניפים ${where}${rows.length>50?" · מוצגים 50 הזולים":""}</div>
      <ol class="rank" aria-label="סניפים מהזול ליקר">${shown.map((r,i)=>branchRow(r,i,max,i>=shown.length-Math.ceil(shown.length/3))).join("")}</ol>`;
  } else {
    const keyOf = {chain:r=>r.b.chain.name, region:r=>r.b.region, city:r=>r.b.city}[group];
    const groups={};
    rows.forEach(r=>(groups[keyOf(r)] ||= []).push(r));
    const ordered = Object.entries(groups).map(([k,rs])=>({k,rs:rs.sort(cmp)})).sort((a,b)=>cmp(a.rs[0],b.rs[0]));
    body = `<div class="scope">${ordered.length} ${ {chain:"רשתות",region:"אזורים",city:"ערים"}[group]} · ממוין לפי הסניף הזול בכל קבוצה</div>` +
      ordered.map((g,gi)=>`<h3 class="grp"><span>${gi===0?'<span aria-hidden="true">🏆 </span>':""}${esc(g.k)}</span><small>הכי זול: ${fmt(g.rs[0].total)} · ${g.rs.length} סניפים</small></h3>
        <ol class="rank">${g.rs.slice(0,5).map((r,i)=>branchRow(r,i,max,false)).join("")}</ol>
        ${g.rs.length>5?`<div class="more">ועוד ${g.rs.length-5} סניפים…</div>`:""}`).join("");
  }

  $("out").innerHTML = `
    <div class="winner" role="status">
      <div class="t">הסניף הכי זול ${where}</div>
      <div class="n"><span aria-hidden="true">🏆 </span>${esc(best.b.chain.name)} · ${esc(best.b.name)}, ${esc(best.b.city)}</div>
      <div class="p">${fmt(best.total)}</div>
      <div class="s">${diff>0.5 ? `חיסכון של <b>${fmt(diff)}</b> לעומת הסניף היקר ביותר` : ""}${best.missing.length?` · חסרים ${best.missing.length} מוצרים`:""}</div>
    </div>${body}`;
  $("out").querySelectorAll(".bar i[data-w]").forEach(i=>{ i.style.width = i.dataset.w + "%"; });
}

loadReal().then(()=>{
  if(!REAL && !Object.keys(basket).length){ ["0","1","2","3","21","25"].forEach(i=>basket[i]=1); }
  setUpdated(); buildPlaces(); setPlaceInput(); render();
});

/* קישור "ניהול משתמשים" מופיע רק למנהלים */
fetch("/__me",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(j=>{ if(j&&j.admin===true){ const a=document.getElementById("adminLink"); if(a) a.hidden=false; } }).catch(()=>{});
