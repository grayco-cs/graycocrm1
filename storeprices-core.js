/* ============================================================================
   GrayCo — SUPPLIER PRICES: the pure rules (patch STOREPRICES).   /storeprices-core.js

   Owner (2026-12-15): "Yes use Home Depot and Lowe's prices monthly" — then: Sherwin-Williams colors, roofing / siding choices,
   GMS / ABC price checks, L&W, USG, Armstrong, CertainTeed, Floor & Decor tile, "all suppliers that have online pricing anywhere we
   find it". Until the owner picks a paid price service, a public supplier page is read once a month, each price marked with its
   SOURCE + DATE. Never a guessed price; a past job's price is not our price.

   The SAME file runs on the server (netlify/functions/_lib/storeprices.js requires it) and in the CRM page (window.GCStorePrices,
   loaded by index.html; tools/tests/test_STOREPRICES_fn.mjs tests this file). No I/O here.

   ONE PLACE FOR THE SETTINGS (CONFIG below): the change that needs an admin ✅ Approval (10%), the store / ZIP context
   (Memphis / Bartlett), the polite fetch (one request per item, seconds apart, normal browser UA, timeout).

   SOURCES — one small adapter each; a new supplier is a few lines:
     { key, label, tag (the small "HD 12/1" tag), domains, kind, idLabel, idToUrl(id) | null, search(q) | null, account }
     kind: 'retail'  public price on the product page (Home Depot, Lowe's, Floor & Decor, Sherwin-Williams retail)
           'pro'     prices only for a signed-in pro account (ABC Supply, GMS, L&W Supply): the page is read; a sign-in wall is
                     marked "account needed", never guessed. account.env names the server setting (named, NOT set; no logins built)
           'catalog' manufacturers that publish catalogs, not prices (USG, Armstrong, CertainTeed, GAF, Owens Corning, James Hardie,
                     LP): they fill the CHOICES (lines, colors, specs, links) with "price from supplier" — never fetched for a price
           'msrp'    a manufacturer's list price (Delta, Kohler, Moen): stored as "MSRP (Delta) + date", NEVER used as a buy price
           'quote'   a written quote staff type (a cabinet shop's custom-cabinet price: source = shop name + date) — never fetched
           'any'     the generic adapter for any other supplier URL staff paste (JSON-LD Offer / og:price / microdata)
   parse(html, httpStatus) → { status: 'ok'|'blocked'|'login'|'noprice', price?, currency?, how?, name? }
   ========================================================================== */
(function(root){
'use strict';

var CONFIG = {
  threshold: 0.10,                 /* a change bigger than this (10%) goes to the admins' ✅ Approvals; smaller ones apply by themselves */
  storeContext: { label: 'Memphis / Bartlett, TN', zip: '38133', homedepotStore: '', lowesStore: '' },   /* store ids blank = the page's default; set here if a page needs one */
  gapMs: 4000,                     /* seconds apart between two page reads */
  timeoutMs: 15000,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  maxPrice: 100000,
  editRoles: ['admin', 'estimator', 'office']
};

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function enc(v){ return encodeURIComponent(s(v)); }

var SOURCES = [
  { key: 'homedepot', label: 'Home Depot', tag: 'HD', domains: ['homedepot.com'], kind: 'retail', idLabel: 'SKU / Internet #',
    idToUrl: function(id){ id = s(id).replace(/\D/g, ''); return id.length >= 6 ? 'https://www.homedepot.com/p/' + id : ''; },
    search: function(q){ return 'https://www.homedepot.com/s/' + enc(q); } },
  { key: 'lowes', label: "Lowe's", tag: "Lowe's", domains: ['lowes.com'], kind: 'retail', idLabel: 'Item #',
    idToUrl: null, search: function(q){ return 'https://www.lowes.com/search?searchTerm=' + enc(q); } },
  { key: 'flooranddecor', label: 'Floor & Decor', tag: 'F&D', domains: ['flooranddecor.com'], kind: 'retail', idLabel: 'Item #',
    idToUrl: null, search: function(q){ return 'https://www.flooranddecor.com/search?q=' + enc(q); } },
  { key: 'sherwin', label: 'Sherwin-Williams', tag: 'SW', domains: ['sherwin-williams.com'], kind: 'retail', idLabel: 'Product # / SW color #',
    idToUrl: null, search: function(q){ return 'https://www.sherwin-williams.com/en-us/search?q=' + enc(q); },
    account: { env: 'SW_PRO_ACCOUNT', what: 'Sherwin-Williams PRO account (contractor pricing)' } },
  { key: 'abc', label: 'ABC Supply', tag: 'ABC', domains: ['abcsupply.com'], kind: 'pro', idLabel: 'Item #',
    idToUrl: null, search: function(q){ return 'https://www.abcsupply.com/search?q=' + enc(q); },
    account: { env: 'ABC_SUPPLY_ACCOUNT', what: 'ABC Supply myABCsupply account (roofing / siding / gutters pricing)' } },
  { key: 'gms', label: 'GMS', tag: 'GMS', domains: ['gms.com'], kind: 'pro', idLabel: 'Item #',
    idToUrl: null, search: null, account: { env: 'GMS_ACCOUNT', what: 'GMS customer account (drywall / ceilings / steel framing pricing)' } },
  { key: 'lw', label: 'L&W Supply', tag: 'L&W', domains: ['lwsupply.com'], kind: 'pro', idLabel: 'Item #',
    idToUrl: null, search: null, account: { env: 'LW_SUPPLY_ACCOUNT', what: 'L&W Supply customer account (drywall / ceilings pricing)' } },
  /* cabinets: RTA / assembled online prices per SKU (public); wholesale / dealer pricing needs a trade account */
  { key: 'lilyann', label: 'Lily Ann Cabinets', tag: 'Lily Ann', domains: ['lilyanncabinets.com'], kind: 'retail', idLabel: 'Cabinet SKU (W3030, B24 …)',
    idToUrl: null, search: function(q){ return 'https://www.lilyanncabinets.com/search.php?search_query=' + enc(q); },
    account: { env: 'LILYANN_WHOLESALE_ACCOUNT', what: 'Lily Ann Cabinets contractor / wholesale pricing' } },
  /* plumbing: Ferguson's public shops (Build.com / Ferguson Home) show prices; Ferguson PRO pricing needs the trade account */
  { key: 'ferguson', label: 'Ferguson / Build.com', tag: 'Ferguson', domains: ['ferguson.com', 'build.com', 'fergusonhome.com'], kind: 'retail', idLabel: 'Model # / item #',
    idToUrl: null, search: function(q){ return 'https://www.build.com/search?term=' + enc(q); },
    account: { env: 'FERGUSON_PRO_ACCOUNT', what: 'Ferguson PRO account (trade pricing on plumbing / lighting)' } },
  /* lighting stores with public prices (the generic page reader works for them; listed only for their tag + search) */
  { key: 'lampsplus', label: 'Lamps Plus', tag: 'Lamps Plus', domains: ['lampsplus.com'], kind: 'retail', idLabel: 'Item #', idToUrl: null,
    search: function(q){ return 'https://www.lampsplus.com/s/' + enc(q) + '/'; } },
  { key: 'lumens', label: 'Lumens', tag: 'Lumens', domains: ['lumens.com'], kind: 'retail', idLabel: 'Item #', idToUrl: null,
    search: function(q){ return 'https://www.lumens.com/search?q=' + enc(q); } },
  { key: 'ylighting', label: 'YLighting', tag: 'YLighting', domains: ['ylighting.com'], kind: 'retail', idLabel: 'Item #', idToUrl: null,
    search: function(q){ return 'https://www.ylighting.com/search?q=' + enc(q); } },
  { key: 'destination', label: 'Destination Lighting', tag: 'Dest. Lighting', domains: ['destinationlighting.com'], kind: 'retail', idLabel: 'Item #', idToUrl: null, search: null },
  { key: 'bulbs1000', label: '1000Bulbs', tag: '1000Bulbs', domains: ['1000bulbs.com'], kind: 'retail', idLabel: 'Item #', idToUrl: null,
    search: function(q){ return 'https://www.1000bulbs.com/search/?q=' + enc(q); } },
  /* manufacturers that list MSRP: kept as "MSRP (Delta) + date", never as a buy price (buy prices come from Ferguson / HD / Lowe's
     links for the same model #) */
  { key: 'delta', label: 'Delta Faucet', tag: 'MSRP (Delta)', domains: ['deltafaucet.com'], kind: 'msrp', idLabel: 'Model #',
    idToUrl: function(id){ id = s(id).toUpperCase().replace(/[^A-Z0-9-]/g, ''); return id.length >= 3 ? 'https://www.deltafaucet.com/product/' + id : ''; },
    search: function(q){ return 'https://www.deltafaucet.com/search?q=' + enc(q); } },
  { key: 'kohler', label: 'Kohler', tag: 'MSRP (Kohler)', domains: ['kohler.com', 'us.kohler.com'], kind: 'msrp', idLabel: 'Model # (K-…)', idToUrl: null,
    search: function(q){ return 'https://www.kohler.com/en/search?q=' + enc(q); } },
  { key: 'moen', label: 'Moen', tag: 'MSRP (Moen)', domains: ['moen.com'], kind: 'msrp', idLabel: 'Model #', idToUrl: null,
    search: function(q){ return 'https://www.moen.com/search?q=' + enc(q); } },
  /* a cabinet shop's (or any supplier's) written quote typed by staff — never fetched, never estimated */
  { key: 'quote', label: 'Shop quote', tag: 'Quote', domains: [], kind: 'quote', idLabel: 'Shop name' },
  /* manufacturers: catalogs, not prices */
  { key: 'usg', label: 'USG', tag: 'USG', domains: ['usg.com'], kind: 'catalog' },
  { key: 'armstrong', label: 'Armstrong', tag: 'Armstrong', domains: ['armstrongceilings.com', 'armstrongflooring.com'], kind: 'catalog' },
  { key: 'certainteed', label: 'CertainTeed', tag: 'CertainTeed', domains: ['certainteed.com'], kind: 'catalog' },
  { key: 'gaf', label: 'GAF', tag: 'GAF', domains: ['gaf.com'], kind: 'catalog' },
  { key: 'owenscorning', label: 'Owens Corning', tag: 'OC', domains: ['owenscorning.com'], kind: 'catalog' },
  { key: 'hardie', label: 'James Hardie', tag: 'Hardie', domains: ['jameshardie.com'], kind: 'catalog' },
  { key: 'lp', label: 'LP Building Solutions', tag: 'LP', domains: ['lpcorp.com'], kind: 'catalog' },
  /* the generic adapter: any other supplier page */
  { key: 'other', label: 'Other supplier', tag: '', domains: [], kind: 'any', idLabel: 'Link' }
];
var BY_KEY = {}; SOURCES.forEach(function(x){ BY_KEY[x.key] = x; });
function source(key){ return BY_KEY[s(key)] || null; }

function hostOf(url){ var m = /^https:\/\/([^\/?#:]+)/i.exec(s(url)); return m ? low(m[1]) : ''; }
function onDomain(host, d){ return host === d || host.slice(-(d.length + 1)) === '.' + d; }
/* which source a pasted link belongs to ('other' for any https page; '' for a bad link) */
function sourceOfUrl(url){
  var h = hostOf(url); if (!h) return '';
  for (var i = 0; i < SOURCES.length; i++) { var x = SOURCES[i]; for (var j = 0; j < (x.domains || []).length; j++) if (onDomain(h, x.domains[j])) return x.key; }
  return 'other';
}
/* the page a stored link reads: its url, or a url made from the SKU / item # when the source can */
function urlFor(key, link){
  link = link || {}; var src = source(key); if (!src) return '';
  var u = s(link.url);
  if (u) { var k = sourceOfUrl(u); if (!k) return ''; if (key === 'other' ? (k === 'other' || source(k).kind !== 'catalog') : k === key) return u; return ''; }
  return src.idToUrl && link.id ? src.idToUrl(link.id) : '';
}
function fetchable(key){ var x = source(key); return !!x && x.kind !== 'catalog' && x.kind !== 'quote'; }
/* the tag for a host on the generic adapter: "acme 12/1" */
function shortHost(url){ var h = hostOf(url).replace(/^www\./, ''); return h.split('.').slice(0, -1).join('.') || h; }

/* ── reading a page ── */
var BLOCK_RE = /access denied|are you a (human|robot)|captcha|pardon our interruption|request unsuccessful|unusual traffic|px-captcha|bot detection|temporarily blocked|incapsula|errors\.edgesuite\.net/i;
var LOGIN_RE = /(sign|log)\s*-?\s*in\s+(to|for)\s+(see|view|get|show)?\s*(your\s+)?(pric|cost)|pric(e|es|ing)\s+(is\s+|are\s+)?(available|shown|visible)\s+(only\s+)?(after|when|once)\s+(you\s+)?(sign|log)|login\s+(required\s+)?(to|for)\s+(see\s+|view\s+)?pric|"priceVisibility"\s*:\s*"(login|hidden)"|data-price-login/i;

function num(v){
  if (typeof v === 'number') return isFinite(v) ? v : NaN;
  var t = s(v).replace(/[$,\s]/g, ''); if (!/^\d+(\.\d+)?$/.test(t)) return NaN; return parseFloat(t);
}
function okPrice(p){ return typeof p === 'number' && isFinite(p) && p > 0 && p < CONFIG.maxPrice; }
function decodeEnt(t){ return s(t).replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'); }

function typeHas(o, t){ var x = o && o['@type']; if (Array.isArray(x)) return x.some(function(y){ return low(y) === low(t); }); return low(x) === low(t); }
function offerPrice(off){
  if (!off) return NaN;
  if (Array.isArray(off)) { for (var i = 0; i < off.length; i++) { var p = offerPrice(off[i]); if (okPrice(p)) return p; } return NaN; }
  if (typeof off !== 'object') return NaN;
  var cur = s(off.priceCurrency); if (cur && cur.toUpperCase() !== 'USD') return NaN;
  var p = num(off.price); if (okPrice(p)) return p;
  p = num(off.lowPrice); if (okPrice(p)) return p;
  var ps = off.priceSpecification; if (ps) { if (Array.isArray(ps)) ps = ps[0]; p = num(ps && ps.price); if (okPrice(p)) return p; }
  if (off.offers) return offerPrice(off.offers);
  return NaN;
}
/* every Product in a JSON-LD blob (arrays, @graph, nested mainEntity) */
function products(o, out, depth){
  out = out || []; depth = depth || 0; if (!o || depth > 6) return out;
  if (Array.isArray(o)) { o.forEach(function(x){ products(x, out, depth + 1); }); return out; }
  if (typeof o !== 'object') return out;
  if (typeHas(o, 'Product') || typeHas(o, 'ProductGroup') || (typeHas(o, 'IndividualProduct'))) out.push(o);
  if (o['@graph']) products(o['@graph'], out, depth + 1);
  if (o.mainEntity) products(o.mainEntity, out, depth + 1);
  if (o.hasVariant && depth < 3) products(o.hasVariant, out, depth + 1);
  return out;
}
function fromJsonLd(html){
  var re = /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi, m, first = null;
  while ((m = re.exec(html))) {
    var j = null; try { j = JSON.parse(m[1].trim()); } catch (e) { try { j = JSON.parse(decodeEnt(m[1]).trim()); } catch (e2) { j = null; } }
    if (!j) continue;
    var ps = products(j);
    for (var i = 0; i < ps.length; i++) { var p = offerPrice(ps[i].offers); if (okPrice(p)) return Object.assign({ price: p, how: 'json-ld' }, facts(ps[i])); }
    if (ps.length && !first) first = facts(ps[0]);
  }
  return first ? Object.assign({ price: NaN, how: '' }, first) : null;
}
/* name / image / brand / sku / model / description / specs of a JSON-LD Product (what "Add from a link" keeps) */
function facts(p){
  var img = p.image; if (Array.isArray(img)) img = img[0]; if (img && typeof img === 'object') img = img.url || img.contentUrl;
  var br = p.brand; if (Array.isArray(br)) br = br[0]; if (br && typeof br === 'object') br = br.name;
  var specs = [];
  (Array.isArray(p.additionalProperty) ? p.additionalProperty : []).slice(0, 12).forEach(function(x){ if (x && s(x.name) && s(x.value)) specs.push(s(x.name).slice(0, 40) + ': ' + s(x.value).slice(0, 60)); });
  ['color', 'material', 'size', 'width', 'height', 'depth'].forEach(function(k){ var v = p[k]; if (v && typeof v !== 'object' && specs.length < 14) specs.push(k[0].toUpperCase() + k.slice(1) + ': ' + s(v).slice(0, 60)); });
  return { name: s(p.name).slice(0, 160), image: /^https:\/\//i.test(s(img)) ? s(img).slice(0, 500) : '', brand: s(br).slice(0, 80), sku: s(p.sku || p.mpn || p.productID).slice(0, 60),
    model: s(p.model && typeof p.model === 'object' ? p.model.name : p.model).slice(0, 60), description: decodeEnt(s(p.description)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400), specs: specs, color: s(p.color).slice(0, 60) };
}
function metaContent(html, prop){
  var re1 = new RegExp('<meta[^>]+(?:property|name|itemprop)\\s*=\\s*["\']' + prop.replace(/[.:]/g, '\\$&') + '["\'][^>]*>', 'i'), m = re1.exec(html);
  if (!m) return '';
  var c = /content\s*=\s*["']([^"']*)["']/i.exec(m[0]); return c ? decodeEnt(c[1]) : '';
}
function fromMeta(html){
  var cur = metaContent(html, 'product:price:currency') || metaContent(html, 'og:price:currency');
  if (cur && cur.toUpperCase() !== 'USD') return null;
  var p = num(metaContent(html, 'product:price:amount')); if (okPrice(p)) return { price: p, how: 'meta' };
  p = num(metaContent(html, 'og:price:amount')); if (okPrice(p)) return { price: p, how: 'meta' };
  return null;
}
function fromMicrodata(html){
  var m = /<[^>]+itemprop\s*=\s*["']price["'][^>]*>/i.exec(html); if (!m) return null;
  var c = /content\s*=\s*["']([^"']*)["']/i.exec(m[0]); var p = num(c ? c[1] : '');
  return okPrice(p) ? { price: p, how: 'microdata' } : null;
}
function parse(html, httpStatus){
  html = typeof html === 'string' ? html : '';
  var st = +httpStatus || 200;
  if (st === 401) return { status: 'login' };
  if (st === 403 || st === 429 || st === 503 || st === 999) return { status: 'blocked', why: 'the site answered ' + st };
  if (st >= 400) return { status: 'noprice', why: 'the site answered ' + st };
  var ld = fromJsonLd(html), hit = (ld && okPrice(ld.price) ? ld : null) || fromMeta(html) || fromMicrodata(html);
  var info = ld || {};
  var meta = { name: info.name || metaContent(html, 'og:title'), image: info.image || (/^https:\/\//i.test(metaContent(html, 'og:image')) ? metaContent(html, 'og:image').slice(0, 500) : ''),
    brand: info.brand || '', sku: info.sku || '', model: info.model || '', description: info.description || metaContent(html, 'og:description').slice(0, 400), specs: info.specs || [], color: info.color || '' };
  if (hit) return Object.assign(meta, { status: 'ok', price: Math.round(hit.price * 100) / 100, currency: 'USD', how: hit.how });
  if (LOGIN_RE.test(html)) return Object.assign(meta, { status: 'login', why: 'prices only for a signed-in account' });
  if (!ld && (BLOCK_RE.test(html) || html.length < 1500)) return { status: 'blocked', why: 'the page did not load for a robot' };
  return Object.assign(meta, { status: 'noprice', why: 'no price in the page\'s product data' });
}

/* ── the rule for a new price ── */
/* old: the last price we had (this source, else the product's own cost); nw: the new one → 'same' | 'auto' | 'review' */
function decide(old, nw, threshold){
  var t = threshold == null ? CONFIG.threshold : +threshold;
  old = +old || 0; nw = +nw || 0;
  if (!(nw > 0)) return 'none';
  if (!(old > 0)) return 'auto';
  if (Math.abs(nw - old) < 0.005) return 'same';
  return Math.abs(nw / old - 1) > t + 1e-9 ? 'review' : 'auto';
}
function pct(old, nw){ if (!(old > 0)) return ''; var p = Math.round((nw / old - 1) * 1000) / 10; return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(1) + '%'; }

/* "HD 12/1" */
function tag(key, date, url){
  var x = source(key), t = x ? x.tag : '';
  if (key === 'other' || !t) t = shortHost(url) || 'Supplier';
  if (key === 'quote' && url && !/^https?:/i.test(s(url))) t = s(url).slice(0, 24);   /* a quote's "url" holds the shop name */
  var m = /^\d{4}-(\d\d)-(\d\d)/.exec(s(date));
  return m ? t + ' ' + (+m[1]) + '/' + (+m[2]) : t;
}
/* the newest good store price of an item: { key, price, date, tag } | null */
function isMsrp(key){ var x = source(key); return !!x && x.kind === 'msrp'; }
function best(item){
  var P = (item && item.prices) || {}, out = null;
  Object.keys(P).forEach(function(k){
    var e = P[k]; if (!e || !(e.price > 0) || !e.date || isMsrp(k)) return;   /* MSRP is never a buy price */
    if (!out || s(e.date) > out.date) out = { key: k, price: e.price, date: s(e.date), url: s(e.url), tag: tag(k, e.date, e.url), status: s(e.status) };
  });
  return out;
}
/* the manufacturer's list price, kept apart: { key, price, date, tag } | null */
function msrp(item){
  var P = (item && item.prices) || {}, out = null;
  Object.keys(P).forEach(function(k){ var e = P[k]; if (!isMsrp(k) || !e || !(e.price > 0) || !e.date) return; if (!out || s(e.date) > out.date) out = { key: k, price: e.price, date: s(e.date), tag: tag(k, e.date, e.url) }; });
  return out;
}
/* a receipt (an actual paid price) wins when it is newer; the store price is the fallback.
   receipt = { price, date } (date YYYY-MM-DD) or null */
function effective(item, receipt){
  var b = best(item);
  if (receipt && receipt.price > 0 && (!b || s(receipt.date) >= b.date)) return { from: 'receipt', price: +receipt.price, date: s(receipt.date), tag: 'Receipt ' + (tag('x', receipt.date).replace(/^x\s*/, '') || '') };
  return b ? { from: 'store', price: b.price, date: b.date, tag: b.tag, key: b.key } : null;
}
/* "couldn't refresh 12/1" */
function statusText(e){
  if (!e) return '';
  var d = /^\d{4}-(\d\d)-(\d\d)/.exec(s(e.tried)); var dd = d ? (+d[1]) + '/' + (+d[2]) : '';
  if (e.status === 'login') return 'account needed — prices only for a signed-in account' + (dd ? ' (' + dd + ')' : '');
  if (e.status === 'blocked' || e.status === 'noprice' || e.status === 'error') return 'couldn\u2019t refresh ' + dd;
  return '';
}

/* who may paste links / refresh (by ROLE, never by name). who = { admin, office, preset, role, peopleRole } */
function canEdit(who){
  if (!who || who.ok === false) return false;
  if (who.marketing === true) return false;
  if (who.admin === true || /^(admin|administrator|owner)\b/.test(low(who.role))) return true;
  if (who.office === true || /^office/.test(low(who.role)) || /^office/.test(low(who.peopleRole))) return true;
  if (low(who.preset) === 'estimator' || low(who.preset) === 'office' || /estimat/.test(low(who.peopleRole)) || /estimat/.test(low(who.role))) return true;
  return false;
}
function canApprove(who){ return !!(who && who.ok !== false && who.marketing !== true && (who.admin === true || /^(admin|administrator|owner)\b/.test(low(who.role)))); }

/* the month a run belongs to (Central) */
function monthOf(day){ return s(day).slice(0, 7); }

var API = { CONFIG: CONFIG, SOURCES: SOURCES, source: source, sourceOfUrl: sourceOfUrl, urlFor: urlFor, fetchable: fetchable, hostOf: hostOf,
  parse: parse, decide: decide, isMsrp: isMsrp, msrp: msrp, pct: pct, tag: tag, best: best, effective: effective, statusText: statusText, canEdit: canEdit, canApprove: canApprove, monthOf: monthOf };
if (typeof module === 'object' && module.exports) module.exports = API;
if (root) root.GCStorePrices = API;
})(typeof window !== 'undefined' ? window : null);
