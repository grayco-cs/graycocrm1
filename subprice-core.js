/* ============================================================================
   GrayCo — WHAT A SUB DOES + THEIR PRICES (patch SUBPRICE, owner 12/9).   /subprice-core.js
   Owner (12/9): "On the sub portal I want a description for these companies to describe what they do when they sign up, if they can add
   prices for what they do, and they also can update their profiles with pricing."

   ONE file for the server (netlify/functions/subportal.js, _lib/portalsubs.js require it), the bid site (subportal-app imports it →
   window._gcSubPrice) and the CRM page (index.html loads /subprice-core.js) — the same rules everywhere. Pure: no I/O.

   On a bid-site profile (sp_rows users):
     description      what the company does — plain text, 40–1000 characters, no HTML (tags are taken out, never rendered)
     prices           [{ id, trade, item, unit, price, call, notes, createdAt, updatedAt }] — price: a number ≥ 0 (USD) or null with
                      call: true ("call for price"); at most 100 rows
     pricesUpdatedAt  the newest row's updatedAt
     deliveryFee / minOrder   (suppliers) numbers ≥ 0 or null
   An old version of a row (changed or removed) goes to sp_rows "subprice-hist" (the sub's id) — archived, never purged.

   Who sees prices: the sub themselves, and GrayCo staff by ROLE — Owners / executives, the office, estimators, PMs (mayFromRoles).
   Never another sub, never a customer, never filled into an estimate (only shown as a reference with its source + date).
   ========================================================================== */
(function (root) {
'use strict';
var LIM = { descMin: 40, descMax: 1000, rows: 100, trade: 60, item: 120, notes: 300, unit: 20, warn: 1000000, hard: 100000000 };
var UNITS = {
  sub: ['sq ft', 'sq', 'LF', 'each', 'hour', 'day', 'lump sum', 'per job'],
  supplier: ['each', 'sq ft', 'LF', 'sq', 'sheet', 'bag', 'box', 'roll', 'gal', 'ton', 'cu yd', 'pallet', 'lump sum']
};
var UNIT_ES = { 'sq ft': 'pie²', 'sq': 'cuadro (100 pie²)', 'LF': 'pie lineal', 'each': 'c/u', 'hour': 'hora', 'day': 'día', 'lump sum': 'suma global',
  'per job': 'por trabajo', 'sheet': 'hoja', 'bag': 'bolsa', 'box': 'caja', 'roll': 'rollo', 'gal': 'galón', 'ton': 'tonelada', 'cu yd': 'yarda³', 'pallet': 'tarima' };
var ALL_UNITS = UNITS.sub.concat(UNITS.supplier).filter(function (u, i, a) { return a.indexOf(u) === i; });
var PM_PRESETS = ['pm', 'senior_pm', 'apm', 'insurance_pm', 'senior_insurance_pm'];

function s(v) { return v == null ? '' : String(v); }
function low(v) { return s(v).trim().toLowerCase(); }
function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
/* plain text only: no tags, no control characters (a new line stays), clipped */
function plain(v, n, multi) {
  var t = s(v).replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g, '');
  t = multi ? t.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : t.replace(/\s+/g, ' ');
  t = t.trim();
  return n ? t.slice(0, n).trim() : t;
}
function esc(v) { return s(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
/* → { text, err } err: '' | 'need' | 'short' | 'long' */
function descCheck(v) {
  var raw = plain(v, 0, true);
  if (!raw) return { text: '', err: 'need' };
  if (raw.length < LIM.descMin) return { text: raw, err: 'short' };
  if (raw.length > LIM.descMax) return { text: raw.slice(0, LIM.descMax).trim(), err: 'long' };
  return { text: raw, err: '' };
}
/* a dollar amount → a number ≥ 0 (2 decimals), null when blank, NaN when it is not a price */
function money(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : NaN;
  var t = s(v).replace(/[$,\s]/g, '').replace(/usd$/i, '');
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(t)) return NaN;
  var n = parseFloat(t);
  return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}
function unitOf(u) { var t = s(u).trim(); if (!t) return ''; var hit = ALL_UNITS.filter(function (x) { return low(x) === low(t); })[0]; return hit || plain(t, LIM.unit); }
function unitLabel(u, lang) { return lang === 'es' ? (UNIT_ES[u] || u) : u; }
function okId(v) { return typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v); }
function newId(now, i) { return 'p' + Date.parse(now || new Date().toISOString()).toString(36) + (i || 0).toString(36) + Math.random().toString(36).slice(2, 6); }
function sig(r) { return JSON.stringify([r.trade, r.item, r.unit, r.price, r.call === true, r.notes]); }
/* one row as typed → { row, err } (row null for a blank row); err: '' | 'item' | 'price' | 'big' */
function cleanRow(x, i, now) {
  x = x || {};
  var r = { id: okId(x.id) ? x.id : '', trade: plain(x.trade, LIM.trade), item: plain(x.item, LIM.item), unit: unitOf(x.unit), price: money(x.price), call: x.call === true || x.callForPrice === true, notes: plain(x.notes, LIM.notes) };
  if (!r.item && (r.price == null) && !r.notes && !r.call) return { row: null, err: '' };
  if (!r.item) return { row: r, err: 'item' };
  if (r.price !== r.price) return { row: r, err: 'price' };   /* NaN */
  if (r.call) r.price = null;
  if (r.price == null && !r.call) return { row: r, err: 'price' };
  if (r.price != null && r.price > LIM.hard) return { row: r, err: 'big' };
  return { row: r, err: '' };
}
/* the list as typed, against the saved one → { rows, archived, errors: [{ i, err }], warn: [{ i, warn: 'big' }] }
   a row the same as before keeps its dates; a changed one gets updatedAt = now and its old version is archived; a removed one is archived */
function cleanRows(input, old, now, by) {
  now = now || new Date().toISOString();
  var prev = {}; arr(old).forEach(function (r) { if (okId(r.id)) prev[r.id] = r; });
  var out = [], errors = [], warn = [], seen = {}, archived = [];
  var list = Array.isArray(input) ? input : [];
  if (list.length > LIM.rows * 2) list = list.slice(0, LIM.rows * 2);
  list.forEach(function (x, i) {
    var c = cleanRow(x, i, now); if (!c.row) return;
    if (c.err) { errors.push({ i: i, err: c.err }); return; }
    var r = c.row;
    if (!r.id || seen[r.id]) r.id = newId(now, i);
    seen[r.id] = 1;
    var o = prev[r.id];
    if (o && sig(o) === sig(r)) { r.createdAt = s(o.createdAt) || now; r.updatedAt = s(o.updatedAt) || now; }
    else { r.createdAt = o ? (s(o.createdAt) || now) : now; r.updatedAt = now; if (o) archived.push(Object.assign({}, o, { archivedAt: now, why: 'changed', by: s(by) })); }
    if (r.price != null && r.price > LIM.warn) warn.push({ i: i, warn: 'big' });
    out.push(r);
  });
  if (out.length > LIM.rows) errors.push({ i: LIM.rows, err: 'rows' });
  Object.keys(prev).forEach(function (id) { if (!seen[id]) archived.push(Object.assign({}, prev[id], { archivedAt: now, why: 'removed', by: s(by) })); });
  return { rows: out.slice(0, LIM.rows), archived: archived, errors: errors, warn: warn };
}
function lastUpdated(rows) { var m = ''; arr(rows).forEach(function (r) { if (s(r.updatedAt) > m) m = s(r.updatedAt); }); return m; }
/* the description / prices part of a profile save → { patch, archived, errors: [msg] }; a field not sent keeps the saved one */
var MSG = { need: 'Tell us what your company does (a short description).', short: 'The description is too short — at least ' + LIM.descMin + ' characters (2–5 sentences).',
  long: 'The description is too long — at most ' + LIM.descMax + ' characters.', item: 'Each price needs the item / work it is for.', price: 'Each price needs a dollar amount (0 or more), or tick "Call for price".',
  big: 'That price is too large to be real — check it.', rows: 'At most ' + LIM.rows + ' prices.', fee: 'The delivery fee / minimum order must be a dollar amount (0 or more).' };
function cleanProfile(x, old, opt) {
  x = x || {}; old = old || {}; opt = opt || {};
  var now = opt.now || new Date().toISOString(), patch = {}, errors = [], archived = [];
  if (x.description !== undefined) {
    var d = descCheck(x.description);
    if (d.err === 'need' && !opt.needDesc) patch.description = '';   /* cleared on purpose after sign-up: allowed (the banner asks again) */
    else if (d.err) errors.push(MSG[d.err]);
    else patch.description = d.text;
  } else if (opt.needDesc) errors.push(MSG.need);
  if (x.prices !== undefined) {
    var c = cleanRows(x.prices, old.prices, now, opt.by);
    c.errors.forEach(function (e) { if (errors.indexOf(MSG[e.err]) < 0) errors.push(MSG[e.err]); });
    patch.prices = c.rows; patch.pricesUpdatedAt = lastUpdated(c.rows) || (arr(old.prices).length && !c.rows.length ? now : s(old.pricesUpdatedAt));
    archived = c.archived;
  }
  ['deliveryFee', 'minOrder'].forEach(function (k) {
    if (x[k] === undefined) return;
    var m = money(x[k]);
    if (m !== m || (m != null && m > LIM.hard)) { if (errors.indexOf(MSG.fee) < 0) errors.push(MSG.fee); return; }
    patch[k] = m;
  });
  return { patch: patch, archived: archived, errors: errors };
}
/* staff, by role (never a name): Owners / executives, the office, estimators, PMs */
function mayFromRoles(r) { r = r || {}; return !!(r.admin || r.exec || r.office || r.estimator || r.pm || PM_PRESETS.indexOf(s(r.preset)) > -1); }
/* the CRM page: a role / position text → may see */
function mayFromText(t) { t = low(t); if (!t) return false; if (/\b(superintendent|foreman|field|laborer|technician|crew)\b/.test(t) && !/\b(owner|admin|exec|office|estimat|project manager|pm)\b/.test(t)) return false;
  return /\b(owner|admin|administrator|exec|executive|president|vp|ceo|coo|cfo|office|estimat\w*|project manager|pm|apm|senior_pm|insurance_pm|senior_insurance_pm)\b/.test(t); }
/* the price rows a staff page may show (as given), plus the trade words */
function tradeKey(t) { return low(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function tradeHit(a, b) { var x = tradeKey(a), y = tradeKey(b); if (!x || !y) return false; if (x === y) return true; return (x.length >= 4 && y.indexOf(x) > -1) || (y.length >= 4 && x.indexOf(y) > -1); }
function median(nums) { var a = nums.filter(function (n) { return typeof n === 'number' && isFinite(n); }).sort(function (p, q) { return p - q; }); if (!a.length) return null; var m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2 * 100) / 100; }
/* list: [{ id, company, prices }] → per unit for one trade: [{ unit, n, subs, low, lowCompany, median }] (a number only; "call for price" is left out) */
function stats(list, trade) {
  var by = {};
  arr(list).forEach(function (sb) {
    arr(sb.prices).forEach(function (r) {
      if (r.call || typeof r.price !== 'number' || !isFinite(r.price)) return;
      if (trade && !tradeHit(r.trade, trade)) return;
      var u = s(r.unit) || 'each', g = by[u] || (by[u] = { unit: u, vals: [], subs: {}, low: null, lowCompany: '' });
      g.vals.push(r.price); g.subs[s(sb.id) || s(sb.company)] = 1;
      if (g.low == null || r.price < g.low) { g.low = r.price; g.lowCompany = s(sb.company); }
    });
  });
  return Object.keys(by).map(function (u) { var g = by[u]; return { unit: u, n: g.vals.length, subs: Object.keys(g.subs).length, low: g.low, lowCompany: g.lowCompany, median: median(g.vals) }; })
    .sort(function (a, b) { return b.n - a.n || a.unit.localeCompare(b.unit); });
}
function tradesOf(list) { var seen = {}, out = []; arr(list).forEach(function (sb) { arr(sb.prices).forEach(function (r) { var t = plain(r.trade, LIM.trade); if (t && !seen[tradeKey(t)]) { seen[tradeKey(t)] = 1; out.push(t); } }); }); return out.sort(); }
/* an existing sub / supplier with no description or no prices sees the one-time banner (until they dismiss it) */
function needsNudge(p) { p = p || {}; if (p.role !== 'sub' && p.role !== 'supplier') return false; if (s(p.spBannerOffAt)) return false; return !s(p.description).trim() || !arr(p.prices).length || (!s(p.serviceArea) && !arr(p.serviceAreas).length && !(p.travelMiles > 0)); }   /* patch SUBTRADES: + the service area */
function usd(n) { return typeof n === 'number' && isFinite(n) ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : ''; }
/* what goes to the CRM (sync): the current rows only, plain */
function feedRows(rows) { return arr(rows).slice(0, LIM.rows).map(function (r) { return { trade: plain(r.trade, LIM.trade), item: plain(r.item, LIM.item), unit: unitOf(r.unit), price: typeof r.price === 'number' && isFinite(r.price) ? r.price : null, call: r.call === true, notes: plain(r.notes, LIM.notes), updatedAt: s(r.updatedAt).slice(0, 30) }; }); }
var API = { LIM: LIM, UNITS: UNITS, UNIT_ES: UNIT_ES, MSG: MSG, plain: plain, esc: esc, descCheck: descCheck, money: money, unitOf: unitOf, unitLabel: unitLabel, cleanRow: cleanRow, cleanRows: cleanRows,
  cleanProfile: cleanProfile, lastUpdated: lastUpdated, mayFromRoles: mayFromRoles, mayFromText: mayFromText, tradeKey: tradeKey, tradeHit: tradeHit, median: median, stats: stats, tradesOf: tradesOf,
  needsNudge: needsNudge, usd: usd, feedRows: feedRows, PM_PRESETS: PM_PRESETS };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcSubPrice = API;
})(typeof window !== 'undefined' ? window : null);
