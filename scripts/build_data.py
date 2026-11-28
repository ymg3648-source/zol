#!/usr/bin/env python3
"""
Build the site's data files from the price-transparency files the chains publish.

Usage:  python scripts/build_data.py <dumps_folder> <site_folder>

Reads every Stores*/PriceFull*/Price* file (xml, .gz or .zip) under <dumps_folder>
and writes:
  <site_folder>/data/meta.json      – update time, chains, stores, product list
  <site_folder>/data/p/<code>.json  – [[store_index, price], ...] for each product
"""
import gzip, io, json, os, re, sys, zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta
import xml.etree.ElementTree as ET

MIN_CHAINS = int(os.environ.get("MIN_CHAINS", "2"))      # product must be sold in at least N chains
MAX_PRODUCTS = int(os.environ.get("MAX_PRODUCTS", "6000"))

# ---------- regions (city -> region) ----------
REGIONS = {
    "צפון": ["חיפה","נהריה","עכו","כרמיאל","טבריה","צפת","נצרת","נוף הגליל","עפולה","קריית שמונה","קריית אתא",
             "קריית ביאליק","קריית מוצקין","קריית ים","יקנעם עילית","טירת כרמל","נשר","מגדל העמק","שפרעם",
             "בית שאן","מעלות תרשיחא","זכרון יעקב","אום אל פחם","סח'נין","כפר כנא","טמרה","עראבה","קצרין","יוקנעם"],
    "שרון": ["נתניה","כפר סבא","רעננה","הרצליה","הוד השרון","חדרה","רמת השרון","כפר יונה","אבן יהודה",
             "פרדס חנה כרכור","אור עקיבא","קדימה צורן","טייבה","טירה","קלנסווה","באקה אל גרביה","תל מונד"],
    "מרכז": ["תל אביב יפו","תל אביב","רמת גן","גבעתיים","בני ברק","פתח תקווה","ראש העין","חולון","בת ים",
             "ראשון לציון","רחובות","נס ציונה","לוד","רמלה","מודיעין מכבים רעות","מודיעין","אור יהודה",
             "יהוד מונוסון","יהוד","קריית אונו","גבעת שמואל","אלעד","שוהם","גני תקווה","באר יעקב","אזור"],
    "ירושלים והסביבה": ["ירושלים","בית שמש","מבשרת ציון","מעלה אדומים","ביתר עילית","מודיעין עילית",
             "גבעת זאב","אפרת","אריאל","קריית ארבע","צור הדסה","אבו גוש"],
    "שפלה ודרום": ["אשדוד","אשקלון","קריית גת","קריית מלאכי","יבנה","גדרה","שדרות","נתיבות","אופקים",
             "גן יבנה","מזכרת בתיה","קריית עקרון"],
    "נגב ואילת": ["באר שבע","דימונה","ערד","ירוחם","מצפה רמון","אילת","רהט","עומר","להבים","מיתר","חורה",
             "כסיפה","תל שבע","ירוחם"],
}
def clean_text(s):
    s = (s or "").strip()
    s = re.sub(r"[\"'׳״\-–_.,()]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s.replace("קרית", "קריית")

def norm_city(s):
    s = clean_text(s)
    aliases = {"ת א": "תל אביב יפו", "תא": "תל אביב יפו", "תל אביב": "תל אביב יפו", "פ ת": "פתח תקווה",
               "פתח תקוה": "פתח תקווה", "ראשלצ": "ראשון לציון", "ראשל צ": "ראשון לציון", "ב ש": "באר שבע",
               "י ם": "ירושלים", "ירושלם": "ירושלים", "מודיעין": "מודיעין מכבים רעות", "יוקנעם": "יקנעם עילית"}
    return aliases.get(s, s)
REGION_OF = {norm_city(c): r for r, cs in REGIONS.items() for c in cs}

# Many chains publish a city CODE (or nothing) instead of a city name.
# Then we guess the city from the store name / address ("אשקלון בת הדר", "שלי ת"א- בן יהודה").
EXTRA_PLACES = {
    # neighbourhoods / short forms -> city
    "תלפיות": "ירושלים", "גבעת שאול": "ירושלים", "שמגר": "ירושלים", "רוממה": "ירושלים", "פסגת זאב": "ירושלים",
    "רמות": "ירושלים", "גילה": "ירושלים", "הר חוצבים": "ירושלים", "קטמון": "ירושלים", "י ם": "ירושלים",
    "ת א": "תל אביב יפו", "תא": "תל אביב יפו", "יפו": "תל אביב יפו", "רמת אביב": "תל אביב יפו",
    "פ ת": "פתח תקווה", "פתח תקוה": "פתח תקווה", "סגולה": "פתח תקווה", "ראשלצ": "ראשון לציון",
    "ראשל צ": "ראשון לציון", "ראשון": "ראשון לציון", "ב ש": "באר שבע", "עד הלום": "אשדוד",
    "טירת הכרמל": "טירת כרמל", "טירת": "טירת כרמל", "זכרון": "זכרון יעקב", "כ ס": "כפר סבא", "ק מוצקין": "קריית מוצקין",
    "ק ביאליק": "קריית ביאליק", "ק אתא": "קריית אתא", "ק גת": "קריית גת", "ק ים": "קריית ים", "קריות": "קריית ביאליק",
    "ביתר עלית": "ביתר עילית", "מודעין": "מודיעין מכבים רעות", "פרדס חנה": "פרדס חנה כרכור", "קדימה": "קדימה צורן",
    "רמת החייל": "תל אביב יפו", "יד אליהו": "תל אביב יפו", "אוסטשינסקי": "ראשון לציון", "עטרות": "ירושלים",
    "מישור אדומים": "מעלה אדומים", "חוצות המפרץ": "חיפה", "קניון הבאר": "באר שבע", "עקרון": "קריית עקרון",
    "איירפורט סיטי": "לוד", "כרמי גת": "קריית גת", "גוש עציון": "אפרת", "יגור": "נשר", "קסטרא": "חיפה",
    "פרדסיה": "פרדסיה", "צור יגאל": "כוכב יאיר", "תל חי": "קריית שמונה", "הזורע": "יקנעם עילית",
}
EXTRA_CITIES = ["ירושלים", "גבעת זאב", "פרדסיה", "צור יצחק", "כוכב יאיר", "חריש", "כפר קאסם", "ג'לג'וליה", "ג׳סר א זרקא",
    "קריית טבעון", "רמת ישי", "עתלית", "גבעת עדה", "בנימינה", "אליכין", "שלומי", "חצור הגלילית", "ראש פינה",
    "מגאר", "דאלית אל כרמל", "עספיא", "יפיע", "ריינה", "כפר ורדים", "מעלה אפרים", "קרני שומרון", "עמנואל",
    "כוכב יעקב", "תל מונד", "כפר ויתקין", "משמר השבעה", "בית דגן", "גבעת ברנר", "קריית עקרון", "באר טוביה",
    "כנות", "ניר צבי", "בני עי\"ש", "גן רווה", "שלומית", "ספיר", "קציעות", "באר מילכה"]
_PLACES = {}
for _r, _cs in REGIONS.items():
    for _c in _cs:
        _PLACES[clean_text(_c)] = norm_city(_c)
        _PLACES[norm_city(_c)] = norm_city(_c)
for _c in EXTRA_CITIES:
    _PLACES[clean_text(_c)] = norm_city(_c)
for _k, _v in EXTRA_PLACES.items():
    if _v:
        _PLACES[clean_text(_k)] = norm_city(_v)
_PLACE_KEYS = sorted(_PLACES, key=len, reverse=True)

def guess_city(*texts):
    t = " " + clean_text(" ".join(x or "" for x in texts)) + " "
    for k in _PLACE_KEYS:
        if f" {k} " in t:
            return _PLACES[k]
    return ""

# ---------- reading files ----------
def read_bytes(path):
    with open(path, "rb") as f:
        data = f.read()
    if data[:2] == b"\x1f\x8b":
        data = gzip.decompress(data)
    elif data[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            data = z.read(z.namelist()[0])
    return data

def parse_xml(data):
    # some chains publish UTF-16 or have a BOM / junk before the declaration
    for enc in ("utf-8", "utf-16"):
        try:
            text = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        text = data.decode("utf-8", "ignore")
    text = text.lstrip("﻿ \r\n\t")
    text = re.sub(r"^<\?xml[^>]*\?>", "", text)
    return ET.fromstring(text)

def low(tag):
    return tag.split("}")[-1].lower()

def child(el, *names):
    names = {n.lower() for n in names}
    for c in el:
        if low(c.tag) in names and c.text and c.text.strip():
            return c.text.strip()
    return None

def find_root_value(root, *names):
    names = {n.lower() for n in names}
    for el in root.iter():
        if low(el.tag) in names and el.text and el.text.strip():
            return el.text.strip()
    return None

FNAME = re.compile(r"(?i)^(storesfull|stores|pricefull|price|promofull|promo)(\d+)-(\d+)?-?(\d+)?")

def classify(fname):
    m = FNAME.match(fname)
    if not m:
        return None, None, None
    kind = m.group(1).lower()
    chain = m.group(2)
    g3, g4 = m.group(3), m.group(4)
    store = g4 if (g4 and len(g4) <= 4) else (g3 if kind.startswith("price") else None)
    return kind, chain, store

def clean_id(x):
    x = (x or "").strip()
    return str(int(x)) if x.isdigit() else x

# ---------- main ----------
def main(dumps, site):
    stores = {}                     # (chain, store) -> dict
    chain_names = {}
    prices = defaultdict(dict)      # code -> {(chain, store): price}
    names = defaultdict(Counter)    # code -> names
    full_seen = set()               # (chain, store) that had a PriceFull file
    price_files, store_files = [], []
    raw_cities = defaultdict(Counter)

    for dirpath, _, files in os.walk(dumps):
        folder = os.path.basename(dirpath)
        for fn in files:
            kind, chain, store = classify(fn)
            if not kind or kind.startswith("promo"):
                continue
            path = os.path.join(dirpath, fn)
            (store_files if kind.startswith("stores") else price_files).append((kind, chain, store, path, folder))

    # stores
    for kind, chain, _, path, folder in store_files:
        try:
            root = parse_xml(read_bytes(path))
        except Exception as e:
            print("skip", path, e); continue
        cname = find_root_value(root, "ChainName", "ChainNm") or folder
        chain_id = clean_id(find_root_value(root, "ChainId", "ChainID") or chain)
        chain_names.setdefault(chain_id, cname)
        for el in root.iter():
            sid = child(el, "StoreId", "StoreID")
            if not sid or not (child(el, "StoreName") or child(el, "City") or child(el, "Address")):
                continue
            city = child(el, "City") or ""
            if city.isdigit():
                city = ""          # some chains publish a city code instead of a name
            city = norm_city(city)
            raw_cities[chain_id][city or "(ריק/קוד)"] += 1
            if not city:
                city = guess_city(child(el, "StoreName"), child(el, "Address"))
            stores[(chain_id, clean_id(sid))] = {
                "chain": chain_id,
                "name": (child(el, "StoreName") or "").strip(),
                "address": (child(el, "Address") or "").strip(),
                "city": city,
            }

    # prices: PriceFull first, then partial Price files only for stores without a full file
    price_files.sort(key=lambda t: (0 if t[0] == "pricefull" else 1, t[3]))
    for kind, chain, store, path, folder in price_files:
        try:
            root = parse_xml(read_bytes(path))
        except Exception as e:
            print("skip", path, e); continue
        chain_id = clean_id(find_root_value(root, "ChainId", "ChainID") or chain)
        store_id = clean_id(find_root_value(root, "StoreId", "StoreID") or store)
        key = (chain_id, store_id)
        if kind == "price" and key in full_seen:
            continue
        if kind == "pricefull":
            full_seen.add(key)
        chain_names.setdefault(chain_id, folder)
        if key not in stores:
            stores[key] = {"chain": chain_id, "name": f"סניף {store_id}", "address": "", "city": ""}
        for el in root.iter():
            code = child(el, "ItemCode")
            price = child(el, "ItemPrice")
            if not code or not price:
                continue
            code = code.lstrip("0")
            if len(code) < 7 or not code.isdigit():       # skip internal codes (fruit/veg, deli...)
                continue
            try:
                p = round(float(price), 2)
            except ValueError:
                continue
            if p <= 0 or p > 5000:
                continue
            prices[code][key] = p
            n = child(el, "ItemName", "ItemNm", "ManufacturerItemDescription")
            if n:
                names[code][re.sub(r"\s+", " ", n).strip()] += 1

    # choose products sold in several chains
    def n_chains(code):
        return len({k[0] for k in prices[code]})
    codes = [c for c in prices if n_chains(c) >= MIN_CHAINS and names[c]]
    codes.sort(key=lambda c: (-n_chains(c), -len(prices[c])))
    codes = codes[:MAX_PRODUCTS]

    # store list (only stores that have prices)
    used = {k for c in codes for k in prices[c]}
    store_keys = sorted(used, key=lambda k: (k[0], k[1]))
    index = {k: i for i, k in enumerate(store_keys)}

    out = os.path.join(site, "data")
    os.makedirs(os.path.join(out, "p"), exist_ok=True)
    for c in codes:
        rows = sorted([index[k], p] for k, p in prices[c].items() if k in index)
        with open(os.path.join(out, "p", f"{c}.json"), "w", encoding="utf-8") as f:
            json.dump(rows, f, separators=(",", ":"))

    chains = sorted({k[0] for k in store_keys})
    meta = {
        "updated": datetime.now(timezone(timedelta(hours=2))).strftime("%Y-%m-%d %H:%M"),
        "chains": [{"id": c, "name": chain_names.get(c, c)} for c in chains],
        "stores": [[chains.index(stores[k]["chain"]),
                    stores[k]["name"] or stores[k]["address"] or f"סניף {k[1]}",
                    stores[k]["city"] or "לא ידוע",
                    REGION_OF.get(stores[k]["city"], "אחר")] for k in store_keys],
        "products": [[c, names[c].most_common(1)[0][0]] for c in codes],
    }
    with open(os.path.join(out, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))

    print(f"chains={len(chains)} stores={len(store_keys)} products={len(codes)}")
    for c in chains:
        ks = [k for k in store_keys if k[0] == c]
        known = sum(1 for k in ks if stores[k]["city"])
        print(f"  {chain_names.get(c, c)} ({c}): {len(ks)} stores, city known for {known}")
        print("     city field sample:", raw_cities[c].most_common(6))
        print("     unknown:", [stores[k]["name"] for k in ks if not stores[k]["city"]][:15])
    if not codes:
        print("WARNING: no products found – check the download step")
        sys.exit(1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
