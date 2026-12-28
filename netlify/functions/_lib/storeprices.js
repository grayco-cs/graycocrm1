/* netlify/functions/_lib/storeprices.js — patch STOREPRICES: supplier prices, read once a month on the server.

   Owner (2026-12-15): "Yes use Home Depot and Lowe's prices monthly" (+ Sherwin-Williams, Floor & Decor, ABC / GMS / L&W, Lily Ann
   cabinets, Ferguson, lighting stores, Delta / Kohler / Moen MSRP) — until a paid price service is picked.
   The rules are /storeprices-core.js (adapters, page reader, the 10% rule, tags); the choices are /choices-catalog.js.

   STORE (gc_kv):
     gc_store_prices  { v, items: { <item id>: { name, model, links: { <source>: { url, id, by, at } },
                                                 prices: { <source>: { price, date, url, how, status, tried, why, prev, pendingPrice } } } },
                        pending: { key, month, items: [{ pid, name, src, old, nw, day, url, skip }], status } | null, history: [...],
                        accounts: { <source>: { connected, by, at } }, last: { at, day, checked, auto, review, failed }, log: [...200], paused }
       item id = a Products id (P0001 … built-in, CP… / any custom id), "ch:<choice option id>" or "cab:<line>:<finish>:<SKU>".
     A price that moves a Products item also writes Products the way the Products tab does (priceEdits for P…, customProducts' cost for
     custom items) and the product's price log (gc_price_hist: [day, old, new, 'supplier:store:<source>', url]) — the 'supplier:' prefix
     keeps the monthly PPI update (price-index-monthly.js) off it for 30 days. A newer receipt / supplier-sheet price on the product is
     NOT overwritten (receipts are the better source); the store price is still kept on the item.
   THE MONTHLY RUN (netlify.toml: 1st of the month, early morning Central): every item with a link, one page read each, CONFIG.gapMs
   apart, normal UA, a timeout. Blocked / sign-in wall / no price → the last price stays, the item is marked "couldn't refresh <date>"
   (or "account needed"); nothing is guessed. A change over CONFIG.threshold (10%) → ONE ✅ Approvals card for the month listing every
   item old → new (Approve all, or untick items on 🏬 Supplier prices and approve the rest); smaller changes apply by themselves and
   are logged. MSRP (Delta / Kohler / Moen) is stored as MSRP only — it never moves a buy price.
   Never reads or writes anything but the keys above (+ the approvals card through apprinbox.addCard). */
'use strict';
const SP = require('../../../storeprices-core.js');
const CH = require('../../../choices-catalog.js');

const DOC = 'gc_store_prices', CAT_KEY = CH.KEY;
const KEYS = [DOC, 'priceEdits', 'customProducts', 'gc_price_hist', 'gc_price_check'];   /* + PRICEUPD: the tracked list (read only) */
const HIST_KEEP = 12, LOG_KEEP = 200;
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';

function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function num(v){ const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round((n + Number.EPSILON) * 100) / 100; }
function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcH(){ const k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; const h = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }; return Object.assign(h, { 'Content-Type': 'application/json' }); }
function cleanId(v){ return s(v).replace(/[^A-Za-z0-9_.:*#&-]/g, '').slice(0, 160); }

/* ── defaults (tests pass their own) ── */
const kvDefault = {
  async read(keys){ const portal = require('../portal.js'); return portal._core.kvRead(keys); },
  async put(key, value){
    const r = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign(svcH(), { Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) });
    if (!r.ok) throw new Error('gc_kv write ' + key + ' ' + r.status);
    return true;
  }
};
/* one polite page read: normal browser UA, a timeout, no retries */
async function fetchPageDefault(url){
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = ctl ? setTimeout(function(){ try { ctl.abort(); } catch (e) {} }, SP.CONFIG.timeoutMs) : null;
  try {
    const r = await require('./doorguard.js').fetchOut(url, { signal: ctl ? ctl.signal : undefined, headers: { 'User-Agent': SP.CONFIG.userAgent, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' } });
    let html = ''; try { html = (await r.text()).slice(0, 3000000); } catch (e) {}
    return { status: r.status, html: html };
  } finally { if (tm) clearTimeout(tm); }
}
function sleepDefault(ms){ return new Promise(function(res){ setTimeout(res, ms); }); }
function IB(){ return require('./apprinbox.js'); }

function blank(){ return { v: 1, items: {}, pending: null, history: [], accounts: {}, last: null, log: [], paused: false }; }
function docOf(v){ const d = Object.assign(blank(), obj(v)); d.items = obj(d.items); d.accounts = obj(d.accounts); d.log = arr(d.log); d.history = arr(d.history); return d; }
function itemOf(doc, pid, name){ const it = doc.items[pid] = obj(doc.items[pid]); it.links = obj(it.links); it.prices = obj(it.prices); if (name && !it.name) it.name = s(name).slice(0, 160); return it; }
function logIt(doc, e){ doc.log = [e].concat(arr(doc.log)).slice(0, LOG_KEEP); }

/* patch PRICEUPD: the store-price keys of the 💲 Price check's tracked items (price-book id, else the item's own id) */
function trackedKeys(v){ const out = {}; arr(obj(v).tracked).forEach(function(t){ if (t && t.removed !== true) { const k = s(t.pid) || s(t.id); if (k) out[k] = 1; } }); return out; }

/* ── the Products side ── */
function productsCtx(data, base){
  const edits = Object.assign({}, obj(data.priceEdits)), custom = arr(data.customProducts).map(function(p){ return p && typeof p === 'object' ? Object.assign({}, p) : p; });
  const baseIx = {}; arr(base).forEach(function(b){ baseIx[b[0]] = b; });
  return { edits: edits, custom: custom, hist: obj(data.gc_price_hist), baseIx: baseIx, ch: { edits: false, custom: false, hist: false } };
}
function productOf(ctx, pid){
  if (ctx.baseIx[pid]) return { kind: 'base', id: pid, name: s(ctx.baseIx[pid][3]), cost: ctx.edits[pid] != null ? num(ctx.edits[pid]) : num(ctx.baseIx[pid][2]) };
  const p = ctx.custom.find(function(x){ return x && s(x.id) === pid; });
  return p ? { kind: 'custom', id: pid, name: s(p.name), cost: num(p.cost), p: p } : null;
}
/* a receipt / supplier-sheet price on the product dated on or after `day` → that one wins */
function newerReceipt(ctx, prod, day){
  if (!prod) return false;
  if (prod.p && prod.p._priceDate && s(prod.p._src) !== 'store' && centralDay(Number(prod.p._priceDate)) >= day) return true;
  const h = arr(ctx.hist[prod.id]); const l = h.length ? h[h.length - 1] : null;
  return !!(l && /^supplier:(?!store:)|receipt/i.test(s(l[3])) && s(l[0]) >= day);
}
function applyToProduct(ctx, pid, price, src, day, url){
  const prod = productOf(ctx, pid); if (!prod) return { applied: false, why: 'not a Products item' };
  if (newerReceipt(ctx, prod, day)) return { applied: false, why: 'a newer receipt price is kept' };
  if (Math.abs(prod.cost - price) < 0.005) return { applied: false, why: 'same price' };
  ctx.hist[pid] = arr(ctx.hist[pid]).concat([[day, prod.cost || null, price, 'supplier:store:' + src, s(url).slice(0, 300)]]).slice(-HIST_KEEP); ctx.ch.hist = true;
  if (prod.kind === 'base') { ctx.edits[pid] = price; ctx.ch.edits = true; }
  else { prod.p.cost = price; prod.p._storeAt = day; prod.p._storeSrc = src; ctx.ch.custom = true; }
  return { applied: true, old: prod.cost };
}
async function writeProducts(kv, ctx){
  if (ctx.ch.hist) await kv.put('gc_price_hist', ctx.hist);
  if (ctx.ch.edits) await kv.put('priceEdits', ctx.edits);
  if (ctx.ch.custom) await kv.put('customProducts', ctx.custom);
}

/* ── the approvals card (ONE per month; refreshed while it waits) ── */
function cardFor(p){
  const n = p.items.length;
  return { key: p.key, kind: 'store_prices', title: ('🏬 Supplier prices moved more than ' + Math.round(SP.CONFIG.threshold * 100) + '%: ' + n + ' item' + (n === 1 ? '' : 's') + ' (' + p.month + ')').slice(0, 160),
    sub: p.items.slice(0, 4).map(function(x){ return s(x.name || x.pid).slice(0, 30) + ' ' + SP.pct(x.old, x.nw); }).join(' · ').slice(0, 120),
    roles: ['admin'], onApprove: 'Uses the new prices for every item not unticked on Products → 🏬 Supplier prices', where: '✅ Approvals', link: '#storeprices',
    risk: 'medium', handler: 'storeprices.js',
    meta: { month: p.month, audience: 'internal', priceChange: true, madeBy: { kind: 'system', name: 'Monthly supplier price check' }, items: p.items.map(function(x){ return { pid: x.pid, name: s(x.name).slice(0, 60), src: x.src, old: x.old, nw: x.nw }; }).slice(0, 80) } };
}
function mergePending(doc, review, day){
  if (!review.length) return null;
  let p = doc.pending && doc.pending.status === 'waiting' ? doc.pending : null;
  if (!p) {
    const month = SP.monthOf(day), used = arr(doc.history).filter(function(h){ return h && h.month === month; }).length;
    p = doc.pending = { key: 'storeprices:' + month + (used ? '-' + (used + 1) : ''), month: month, items: [], status: 'waiting', at: day };
  }
  review.forEach(function(r){ p.items = p.items.filter(function(x){ return !(x.pid === r.pid && x.src === r.src); }).concat([r]); });
  return p;
}

/* ── one item / source ── */
async function checkOne(doc, ctx, pid, key, link, o, out){
  const it = itemOf(doc, pid), url = SP.urlFor(key, link);
  const e = it.prices[key] = obj(it.prices[key]);
  if (!url) { e.status = 'noprice'; e.why = 'no page to read for this link'; e.tried = o.day; out.failed++; return; }
  let res;
  try { const pg = await o.fetchPage(url); res = SP.parse(pg && pg.html, pg && pg.status); } catch (x) { res = { status: 'error', why: 'the page did not answer' }; }
  e.tried = o.day; e.url = url; out.checked++;
  if (res.status !== 'ok') {
    e.status = res.status; e.why = s(res.why).slice(0, 120); out.failed++;
    logIt(doc, { day: o.day, pid: pid, src: key, what: res.status === 'login' ? 'account needed' : 'couldn’t refresh', why: e.why, by: o.by });
    return;
  }
  if (!it.model && res.model) it.model = res.model;
  if (SP.isMsrp(key)) { e.prev = e.price || null; e.price = res.price; e.date = o.day; e.status = 'ok'; e.how = res.how; e.why = ''; out.msrp++; return; }
  /* patch PRICEUPD: an item on the 💲 Price check's tracked list is only RECORDED here (source + date); its price-book price changes
     only when a person accepts it on the Price check — never by itself, never through this month's approvals card */
  if (o.tracked && o.tracked[pid]) {
    if (!(Math.abs((e.price || 0) - res.price) < 0.005)) e.prev = e.price || null;
    e.price = res.price; e.date = o.day; delete e.pendingPrice; delete e.pendingDate;
    logIt(doc, { day: o.day, pid: pid, src: key, what: 'for 💲 Price check', nw: res.price, by: o.by });
    out.check = (out.check || 0) + 1; return;
  }
  const prod = productOf(ctx, pid);
  const old = e.price > 0 ? e.price : (prod ? prod.cost : 0);
  /* a newer receipt on the product: it stays the price; the store price is only kept as the fallback (nothing to approve) */
  const d = prod && newerReceipt(ctx, prod, o.day) ? 'auto' : SP.decide(old, res.price, o.threshold);
  e.status = 'ok'; e.why = ''; e.how = res.how;
  if (d === 'same') { e.price = res.price; e.date = o.day; out.same++; return; }
  if (d === 'review') { e.pendingPrice = res.price; e.pendingDate = o.day; o.review.push({ pid: pid, name: it.name || (prod && prod.name) || pid, src: key, old: old, nw: res.price, day: o.day, url: url }); out.review++; return; }
  e.prev = e.price || null; e.price = res.price; e.date = o.day; delete e.pendingPrice; delete e.pendingDate;
  const ap = applyToProduct(ctx, pid, res.price, key, o.day, url);
  logIt(doc, { day: o.day, pid: pid, src: key, what: 'auto', old: old || null, nw: res.price, product: ap.applied ? 'updated' : ap.why, by: o.by });
  out.auto++;
}

/* the run: every item with a link (or one item: opts.only) */
async function run(opts){
  opts = opts || {};
  const nowMs = opts.now || Date.now(), day = centralDay(nowMs), kv = opts.kv || kvDefault;
  const data = await kv.read(KEYS);
  const doc = docOf(data[DOC]);
  const out = { ok: true, day: day, checked: 0, auto: 0, same: 0, review: 0, failed: 0, msrp: 0, card: null, skipped: '' };
  if (doc.paused && !opts.only && opts.scheduled) { out.skipped = 'paused by an admin'; return out; }
  const ctx = productsCtx(data, opts.base || require('./products-base.json'));
  const o = { day: day, fetchPage: opts.fetchPage || fetchPageDefault, threshold: opts.threshold, review: [], by: s(opts.by) || 'monthly check', tracked: trackedKeys(data.gc_price_check) };
  const sleep = opts.sleep || sleepDefault;
  const jobs = [];
  Object.keys(doc.items).forEach(function(pid){
    if (opts.only && pid !== opts.only) return;
    const it = itemOf(doc, pid);
    Object.keys(it.links).forEach(function(k){ if (SP.fetchable(k) && SP.source(k)) jobs.push([pid, k, it.links[k]]); });
  });
  for (let i = 0; i < jobs.length; i++) {
    if (i) await sleep(SP.CONFIG.gapMs);
    await checkOne(doc, ctx, jobs[i][0], jobs[i][1], jobs[i][2], o, out);
  }
  const p = mergePending(doc, o.review, day);
  doc.last = { at: new Date(nowMs).toISOString(), day: day, checked: out.checked, auto: out.auto, review: out.review, failed: out.failed, only: opts.only || undefined };
  await writeProducts(kv, ctx);
  await kv.put(DOC, doc);
  if (p) { try { const add = opts.addCard || function(c){ return IB().addCard(c); }; const r = await add(cardFor(p)); out.card = { key: p.key, ok: !!(r && r.ok), items: p.items.length }; } catch (e) { out.card = { key: p.key, ok: false }; } }
  return out;
}

/* Approve (all, or all but the unticked) / Keep old prices */
async function decide(dec, who, opts){
  opts = opts || {};
  const kv = opts.kv || kvDefault, data = await kv.read(KEYS), doc = docOf(data[DOC]);
  const p = doc.pending; if (!p || p.status !== 'waiting') return { ok: true, already: true };
  const ctx = productsCtx(data, opts.base || require('./products-base.json'));
  const day = centralDay(opts.now || Date.now()), by = s(who && (who.name || who.email)) || 'an admin', skip = {};
  arr(opts.skip).forEach(function(k){ skip[s(k)] = 1; });
  let used = 0, kept = 0;
  p.items.forEach(function(x){
    const it = itemOf(doc, x.pid), e = it.prices[x.src] = obj(it.prices[x.src]);
    const take = dec === 'approved' && !x.skip && !skip[x.pid + '|' + x.src];
    if (take) { e.prev = e.price || null; e.price = x.nw; e.date = x.day; const ap = applyToProduct(ctx, x.pid, x.nw, x.src, x.day, x.url); logIt(doc, { day: day, pid: x.pid, src: x.src, what: 'approved', old: x.old, nw: x.nw, product: ap.applied ? 'updated' : ap.why, by: by }); used++; }
    else { logIt(doc, { day: day, pid: x.pid, src: x.src, what: 'kept old price', old: x.old, nw: x.nw, by: by }); kept++; }
    delete e.pendingPrice; delete e.pendingDate;
  });
  p.status = dec === 'approved' ? 'approved' : 'declined'; p.doneAt = day; p.doneBy = by;
  doc.history = [p].concat(arr(doc.history)).slice(0, 24); doc.pending = null;   /* archived, never deleted */
  await writeProducts(kv, ctx);
  await kv.put(DOC, doc);
  if (opts.resolve) { try { await (opts.resolveCard || function(k, st, w, b){ return IB().resolveCard(k, st, w, b); })(p.key, dec === 'approved' ? 'approved' : 'rejected', 'decided on 🏬 Supplier prices', by); } catch (e) {} }
  return { ok: true, used: used, kept: kept, key: p.key };
}
/* apprinbox.act → here when the month's card is approved / rejected in ✅ Approvals */
async function onInboxDecision(card, dec, who, o){ if (dec !== 'approved' && dec !== 'rejected') return { ok: true }; return decide(dec === 'approved' ? 'approved' : 'declined', who, o || {}); }

/* ── staff actions (the handler checks the role first) ── */
function cleanLinks(v){
  const out = {}; v = obj(v);
  Object.keys(v).forEach(function(k){
    const src = SP.source(k); if (!src || src.kind === 'quote') return;
    const l = obj(v[k]), url = s(l.url).slice(0, 600), id = s(l.id).replace(/[^A-Za-z0-9#._ -]/g, '').slice(0, 40);
    if (!url && !id) { out[k] = null; return; }
    if (url) { const sk = SP.sourceOfUrl(url); if (!sk) throw new Error('A link must start with https://'); if (k !== 'other' && sk !== k) throw new Error('That link is not a ' + src.label + ' page.'); }
    out[k] = { url: url, id: id };
  });
  return out;
}
async function setLinks(body, who, opts){
  const kv = (opts && opts.kv) || kvDefault, pid = cleanId(body.pid); if (!pid) return { ok: false, error: 'Which item?' };
  const links = cleanLinks(body.links);
  const data = await kv.read([DOC]), doc = docOf(data[DOC]), it = itemOf(doc, pid, body.name), at = new Date().toISOString(), by = s(who && (who.name || who.email));
  if (body.model) it.model = s(body.model).slice(0, 60);
  Object.keys(links).forEach(function(k){ if (links[k]) it.links[k] = Object.assign(links[k], { by: by, at: at }); else if (it.links[k]) { it.links[k].archived = true; it.links[k].url = ''; it.links[k].id = ''; } });
  await kv.put(DOC, doc);
  return { ok: true, item: it };
}
/* a cabinet shop's (or any) written quote → the price log (source = shop name + date), never estimated */
async function setQuote(body, who, opts){
  const kv = (opts && opts.kv) || kvDefault, pid = cleanId(body.pid), price = r2(num(body.price)), shop = s(body.shop).slice(0, 60);
  if (!pid || !(price > 0) || !shop) return { ok: false, error: 'A quote needs the item, the price and the shop name.' };
  const data = await kv.read(KEYS), doc = docOf(data[DOC]), it = itemOf(doc, pid, body.name), day = s(body.date).match(/^\d{4}-\d\d-\d\d$/) ? s(body.date) : centralDay(Date.now());
  const ctx = productsCtx(data, (opts && opts.base) || require('./products-base.json'));
  const e = it.prices.quote = obj(it.prices.quote); e.prev = e.price || null; e.price = price; e.date = day; e.url = shop; e.status = 'ok'; e.how = 'quote'; e.by = s(who && (who.name || who.email)); e.note = s(body.note).slice(0, 200);
  const ap = applyToProduct(ctx, pid, price, 'quote', day, shop);
  logIt(doc, { day: day, pid: pid, src: 'quote', what: 'quote', nw: price, shop: shop, product: ap.applied ? 'updated' : ap.why, by: e.by });
  await writeProducts(kv, ctx); await kv.put(DOC, doc);
  return { ok: true, item: it };
}
async function setAccount(body, who, opts){
  const kv = (opts && opts.kv) || kvDefault, key = s(body.key);
  if (!CH.SUPPLIER_ACCOUNTS.some(function(a){ return a.key === key && a.needed; })) return { ok: false, error: 'Unknown supplier.' };
  const data = await kv.read([DOC]), doc = docOf(data[DOC]);
  doc.accounts[key] = { connected: body.connected === true, by: s(who && (who.name || who.email)), at: new Date().toISOString() };
  await kv.put(DOC, doc);
  return { ok: true, accounts: doc.accounts };
}
async function setPick(body, opts){
  const kv = (opts && opts.kv) || kvDefault, data = await kv.read([DOC]), doc = docOf(data[DOC]);
  if (!doc.pending) return { ok: false, error: 'Nothing is waiting.' };
  const skip = {}; arr(body.skip).forEach(function(k){ skip[s(k)] = 1; });
  doc.pending.items.forEach(function(x){ x.skip = !!skip[x.pid + '|' + x.src]; });
  await kv.put(DOC, doc);
  return { ok: true, pending: doc.pending };
}
/* "Add from a link": one page read → a choice option (name, image, specs, price + source + date) */
async function addFromLink(body, who, opts){
  opts = opts || {};
  const kv = opts.kv || kvDefault, url = s(body.url).slice(0, 600), key = SP.sourceOfUrl(url), cat = s(body.cat);
  if (!key) return { ok: false, error: 'Paste a product link that starts with https://' };
  if (!CH.CATEGORIES.some(function(c){ return c.key === cat; })) return { ok: false, error: 'Pick a category.' };
  const src = SP.source(key);
  let pg = null; try { pg = await (opts.fetchPage || fetchPageDefault)(url); } catch (e) { pg = null; }
  const res = pg ? SP.parse(pg.html, pg.status) : { status: 'error' };
  if (!s(res.name)) return { ok: false, status: res.status, error: res.status === 'blocked' ? 'That site would not show the page to the CRM (blocked). Type the item in by hand.' : 'No product name could be read from that page.' };
  const day = centralDay(opts.now || Date.now()), by = s(who && (who.name || who.email)), tier = CH.TIERS.indexOf(s(body.tier)) >= 0 ? s(body.tier) : '';
  const kind = s(body.kind).slice(0, 60), lineId = s(body.lineId) || CH.slug('links ' + cat + ' ' + kind + ' ' + tier);
  const optId = lineId + '--' + CH.slug((res.brand ? res.brand + ' ' : '') + (res.model || res.sku || res.name)).slice(0, 70);
  const data = await kv.read([DOC, CAT_KEY]), doc = docOf(data[DOC]), cdoc = obj(data[CAT_KEY]); cdoc.lines = arr(cdoc.lines);
  let line = cdoc.lines.find(function(l){ return l && l.id === lineId; });
  if (!line) { line = { id: lineId, cat: cat, kind: kind, tier: tier, maker: 'Added from links', name: (kind || CH.CATEGORIES.find(function(c){ return c.key === cat; }).label) + (tier ? ' — ' + tier : ''), options: [], addedBy: by, addedAt: day }; cdoc.lines.push(line); }
  line.options = arr(line.options).filter(function(o){ return o && o.id !== optId; }).concat([{ id: optId, name: res.name, color: res.color || '', finish: s(body.finish).slice(0, 60), image: res.image, spec: arr(res.specs).join(' · ').slice(0, 400) || s(res.description).slice(0, 400),
    url: url, model: res.model || res.sku || '', sku: s(body.sku || res.sku).slice(0, 40), addedBy: by, addedAt: day }]);
  const it = itemOf(doc, 'ch:' + optId, res.name); if (res.model || res.sku) it.model = s(res.model || res.sku).slice(0, 60);
  it.links[key] = { url: url, id: '', by: by, at: new Date().toISOString() };
  const e = it.prices[key] = obj(it.prices[key]); e.tried = day; e.url = url; e.status = res.status; e.why = s(res.why);
  if (res.status === 'ok') { e.price = res.price; e.date = day; e.how = res.how; }
  logIt(doc, { day: day, pid: 'ch:' + optId, src: key, what: 'added from a link', nw: res.status === 'ok' ? res.price : null, status: res.status, by: by });
  await kv.put(CAT_KEY, cdoc); await kv.put(DOC, doc);
  return { ok: true, option: line.options[line.options.length - 1], lineId: lineId, price: res.status === 'ok' ? { price: res.price, tag: SP.tag(key, day, url), msrp: src && src.kind === 'msrp' } : null, status: res.status };
}
/* admins: add / change a catalog line, or archive a line / option (never deleted) */
async function editCatalog(body, who, opts){
  const kv = (opts && opts.kv) || kvDefault, data = await kv.read([CAT_KEY]), cdoc = obj(data[CAT_KEY]); cdoc.lines = arr(cdoc.lines); cdoc.archived = obj(cdoc.archived);
  if (body.archive) { cdoc.archived[cleanId(body.archive)] = { by: s(who && (who.name || who.email)), at: new Date().toISOString() }; }
  else if (body.unarchive) { delete cdoc.archived[cleanId(body.unarchive)]; }
  else {
    const n = CH.normLine(body.line); if (!n) return { ok: false, error: 'A line needs a category and a name.' };
    const i = cdoc.lines.findIndex(function(l){ return l && l.id === n.id; });
    if (i >= 0) cdoc.lines[i] = Object.assign({}, cdoc.lines[i], n); else cdoc.lines.push(Object.assign(n, { addedBy: s(who && (who.name || who.email)), addedAt: new Date().toISOString() }));
  }
  await kv.put(CAT_KEY, cdoc);
  return { ok: true };
}
/* a Sherwin-Williams color number → name / number / hex / family from Sherwin-Williams' own color service (one request; kept) */
async function swColor(body, opts){
  opts = opts || {};
  const n = s(body.number).toUpperCase().replace(/[^A-Z0-9]/g, ''), m = /^(?:SW)?(\d{4})$/.exec(n);
  if (!m) return { ok: false, error: 'Type a Sherwin-Williams number like SW 7005.' };
  const num4 = 'SW' + m[1], kv = opts.kv || kvDefault;
  const data = await kv.read([CAT_KEY]), cdoc = obj(data[CAT_KEY]); cdoc.colors = obj(cdoc.colors);
  if (cdoc.colors[num4] && cdoc.colors[num4].hex) return { ok: true, color: cdoc.colors[num4], cached: true };
  let pg = null; try { pg = await (opts.fetchJson || async function(u){ const r = await fetch(u, { headers: { 'User-Agent': SP.CONFIG.userAgent, Accept: 'application/json' } }); return { status: r.status, json: r.ok ? await r.json() : null }; })('https://api.sherwin-williams.com/shared-color-service/color/byColorNumber/' + num4); } catch (e) { pg = null; }
  const j = pg && pg.json; if (!j || !s(j.name) || !/^[0-9A-F]{6}$/i.test(s(j.hex))) return { ok: false, error: 'Sherwin-Williams did not answer for ' + num4 + '.' };
  const o = CH.swOption(j); const rec = { name: o.name, number: o.number, hex: o.hex, family: arr(j.colorFamilyNames).join(', '), url: o.url, at: centralDay(Date.now()) };
  cdoc.colors[num4] = rec; await kv.put(CAT_KEY, cdoc);
  return { ok: true, color: rec };
}
/* the 🏬 panel's read: the doc + catalog edits + which account settings exist on the server (names only, never values) */
async function state(opts){
  const kv = (opts && opts.kv) || kvDefault, data = await kv.read([DOC, CAT_KEY]);
  const env = {}; CH.SUPPLIER_ACCOUNTS.forEach(function(a){ if (a.env) env[a.key] = !!process.env[a.env]; });
  return { ok: true, doc: docOf(data[DOC]), catalog: obj(data[CAT_KEY]), env: env, config: { threshold: SP.CONFIG.threshold, store: SP.CONFIG.storeContext } };
}

module.exports = { DOC, CAT_KEY, run, decide, onInboxDecision, setLinks, setQuote, setAccount, setPick, addFromLink, editCatalog, swColor, state, cardFor, applyToProduct, productsCtx, newerReceipt, centralDay, kvDefault };
