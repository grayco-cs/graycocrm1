/* ============================================================================
   GrayCo — 🏠 HOME RECORD & SELECTIONS (patch HOMESEL).   homesel-core.js — pure: no network, no timers, no DOM.
   Shared by the staff CRM (homesel-ui.js), the customer portal (homesel-portal.js) and the server
   (netlify/functions/homesel.js).

   Owner 12/17: "Customer portals — for their house record they can choose all colors they have and colors they may want:
   floors, paint, roofing, cabinets, everything in their home record so we have record of it. That is where they make
   selections … We can also send in samples, colors and materials … for them to OK by sending in screenshots or pictures,
   and we can also have prices that default to not showing to customer … it'll go into our system as well as the system
   for choosing products … If prices are more than 6 months old for a product, have a little notification that it is to
   maybe verify or roll with it."

   BUILDS ON what was there:
     • the 📚 Product library (gc_kv "selectionLibrary", patch CH / SEL): one record per category + brand + line + color,
       price / unit / priceAt / priceBy / priceHistory — the same id rule (libId) so a product typed here IS that record;
     • the X10 🏠 My home profile (portal-home.js): the home record is the detailed, per-room list that sits beside it;
     • the portal's "🏠 My home" switch (portalshow KEYS 'myhome') turns this card off with it.

   ONE HOUSE, ONE RECORD: a home record belongs to the customer's PROPERTY, not to a job — every job at that address for
   that customer shares it (propKey). Stored one gc_kv row per property ("gc_homesel_<propKey>"), so two people editing
   two different houses can never write over each other; inside a row every entry / request merges by id (newer wins,
   archived sticks).

   PRICES ARE STAFF-ONLY. customerEntry() / customerRequest() are the ONLY shapes a customer ever gets: a price goes out
   only on an option / entry whose "Show price to customer" switch (showPrice) is on. The server uses these.
   ========================================================================== */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GCHomeSel = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ var t = s(v).replace(/[<>]/g, ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function norm(v){ return low(v).replace(/\s+/g, ' '); }
function num(v){ if (v === '' || v == null) return null; var n = Number(String(v).replace(/[$,\s]/g, '')); return isFinite(n) && n >= 0 && n < 1e7 ? Math.round(n * 100) / 100 : null; }
var ID_RE = /^[A-Za-z0-9_.:-]{1,90}$/;
var REF_RE = /^sb:crm-files\/[0-9a-f]{64}\.(jpg|jpeg|png|webp|gif|heic)$/;
function okRef(r){ return REF_RE.test(s(r)) ? s(r) : ''; }
function okId(v){ return ID_RE.test(s(v)) ? s(v) : ''; }

/* ── the categories (the owner's list) and the Product library category each one files under ── */
var CATS = [
  { key: 'floors',     en: 'Floors',             es: 'Pisos',                  lib: 'Flooring' },
  { key: 'paint',      en: 'Paint / walls',      es: 'Pintura / paredes',      lib: 'Paint' },
  { key: 'trim',       en: 'Trim',               es: 'Molduras',               lib: 'Trim' },
  { key: 'ceilings',   en: 'Ceilings',           es: 'Techos interiores',      lib: 'Paint' },
  { key: 'roofing',    en: 'Roofing',            es: 'Techo',                  lib: 'Shingles' },
  { key: 'siding',     en: 'Siding',             es: 'Revestimiento',          lib: 'Siding' },
  { key: 'cabinets',   en: 'Cabinets',           es: 'Gabinetes',              lib: 'Cabinets' },
  { key: 'counters',   en: 'Countertops',        es: 'Encimeras',              lib: 'Countertops' },
  { key: 'tile',       en: 'Backsplash / tile',  es: 'Salpicadero / azulejo',  lib: 'Tile' },
  { key: 'plumbing',   en: 'Plumbing fixtures',  es: 'Accesorios de plomería', lib: 'Plumbing fixtures' },
  { key: 'lighting',   en: 'Lighting',           es: 'Iluminación',            lib: 'Lighting' },
  { key: 'hardware',   en: 'Hardware',           es: 'Herrajes',               lib: 'Hardware' },
  { key: 'appliances', en: 'Appliances',         es: 'Electrodomésticos',      lib: 'Appliances' },
  { key: 'windows',    en: 'Windows / doors',    es: 'Ventanas / puertas',     lib: 'Windows' },
  { key: 'other',      en: 'Other',              es: 'Otro',                   lib: 'Other' }
];
var CBY = {}; CATS.forEach(function(c){ CBY[c.key] = c; });
function catKey(k){ k = low(k); return CBY[k] ? k : 'other'; }
function catLabel(k, lang){ var c = CBY[catKey(k)]; return lang === 'es' ? c.es : c.en; }
/* a Product library category → our category (for "pick from the product list") */
function catFromLib(libCat){
  var t = low(libCat);
  if (/shingle|roof|underlay|drip|ridge|skylight/.test(t)) return 'roofing';
  if (/floor|carpet|lvp|hardwood|laminate/.test(t)) return 'floors';
  if (/paint|stain/.test(t)) return 'paint';
  if (/siding|gutter/.test(t)) return 'siding';
  if (/cabinet/.test(t)) return 'cabinets';
  if (/counter|quartz|granite/.test(t)) return 'counters';
  if (/tile|backsplash/.test(t)) return 'tile';
  if (/plumb|faucet|sink|toilet|tub|shower/.test(t)) return 'plumbing';
  if (/light/.test(t)) return 'lighting';
  if (/hardware|knob|pull/.test(t)) return 'hardware';
  if (/appliance/.test(t)) return 'appliances';
  if (/window|door/.test(t)) return 'windows';
  if (/trim/.test(t)) return 'trim';
  return 'other';
}

var STATUSES = ['existing', 'wanted', 'selected', 'approved'];
var STATUS_L = {
  en: { existing: 'What we have now', wanted: 'We may want', selected: 'Selected for a job', approved: 'Approved' },
  es: { existing: 'Lo que tenemos', wanted: 'Podríamos querer', selected: 'Elegido para un trabajo', approved: 'Aprobado' }
};
function statusLabel(st, lang, jobName){
  var L = STATUS_L[lang === 'es' ? 'es' : 'en'], t = L[st] || L.existing;
  if (st === 'selected' && s(jobName)) t = (lang === 'es' ? 'Elegido para ' : 'Selected for ') + s(jobName);
  return t;
}

/* ── the Product library id rule — word for word patch CH's libId (index.html), so the same product is one record ── */
function hash(t){ var h1 = 0x811c9dc5, h2 = 0; for (var i = 0; i < t.length; i++) { h1 ^= t.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0; h2 = (h2 * 31 + t.charCodeAt(i)) >>> 0; } return h1.toString(36) + h2.toString(36); }
function libId(cat, brand, line, color){ return 'sl_' + hash([norm(cat), norm(brand), norm(line), norm(color)].join('|')); }

/* ── ONE HOUSE: the property key — the customer (e-mail, else name) + the street line of the job's site address ── */
var SUFFIX = { street: 'st', avenue: 'ave', road: 'rd', drive: 'dr', lane: 'ln', court: 'ct', cove: 'cv', boulevard: 'blvd', place: 'pl', circle: 'cir', parkway: 'pkwy', highway: 'hwy', terrace: 'ter', trail: 'trl', north: 'n', south: 's', east: 'e', west: 'w' };
function street(addr){
  var line = low(s(addr).split(',')[0]).replace(/[.#]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return line.split(' ').map(function(w){ return SUFFIX[w] || w; }).join(' ');
}
function siteOf(p){ p = p || {}; var loc = p.location && typeof p.location === 'object' ? p.location.address : ''; return s(p.address) || s(p.jobAddress) || s(p.siteAddress) || s(loc); }
function custOf(p){ p = p || {}; var e = low(p.clientEmail || p.customerEmail || p.email); if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) return 'e:' + e; var n = norm(p.client || p.customer || p.clientName); return n ? 'n:' + n : ''; }
function propKey(p){
  var st = street(siteOf(p)), cu = custOf(p);
  if (!st || !cu) return 'job_' + s(p && p.id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
  return 'h' + hash(cu + '|' + st);
}
function kvKey(pk){ return 'gc_homesel_' + s(pk).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80); }

/* ── 6-MONTH PRICE AGE (staff only) ── */
function priceStamp(r){ r = r || {}; if (r.price == null || r.price === '') return ''; return s(r.priceAt) || s(r.at) || s(r.updatedAt); }
function addMonths(iso, n){ var d = new Date(iso); if (isNaN(d)) return null; var day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); var last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d; }
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function monYear(iso){ var d = new Date(iso); if (isNaN(d)) return ''; return MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
/* → null (no price / fresh) | { stale: true, from: 'Mar 2026', label: '⏳ Price from Mar 2026 — verify or keep' } */
function priceAge(r, nowMs){
  var at = priceStamp(r); if (!at) return null;
  var lim = addMonths(at, 6); if (!lim) return null;
  if ((nowMs == null ? Date.now() : nowMs) <= lim.getTime()) return null;
  var from = monYear(at);
  return { stale: true, from: from, at: at, label: '⏳ Price from ' + from + ' — verify or keep' };
}

/* ── cleaning what comes in (everything a page sends is cleaned here, on the server too) ── */
function cleanPhotos(list, max){ var out = []; (Array.isArray(list) ? list : []).forEach(function(r){ r = okRef(r); if (r && out.indexOf(r) < 0 && out.length < (max || 6)) out.push(r); }); return out; }
function newId(pre, nowMs){ return pre + (nowMs || Date.now()).toString(36) + Math.random().toString(36).slice(2, 8); }
/* an entry of the home record. staff = true keeps the staff-only fields (price, unit, vendor, staffNote, showPrice) */
function cleanEntry(x, staff){
  x = x || {};
  var st = STATUSES.indexOf(low(x.status)) > -1 ? low(x.status) : 'existing';
  if (!staff && (st === 'selected' || st === 'approved')) st = 'wanted';   /* a customer marks what they have / may want; staff select, the customer approves */
  var e = { cat: catKey(x.cat), area: clip(x.area, 80), product: clip(x.product, 100), brand: clip(x.brand, 60), color: clip(x.color, 80), code: clip(x.code, 40),
    finish: clip(x.finish, 60), notes: clip(x.notes, 500), status: st, photos: cleanPhotos(x.photos, 6) };
  if (okId(x.id)) e.id = okId(x.id);
  if (staff) {
    if (okId(x.jobId)) e.jobId = okId(x.jobId);
    var p = num(x.price); if (p != null) e.price = p; else if (x.price === '' || x.price === null) e.price = null;
    e.unit = clip(x.unit, 20); e.vendor = clip(x.vendor, 80); e.staffNote = clip(x.staffNote, 500); e.showPrice = x.showPrice === true;
    if (okId(x.libId)) e.libId = okId(x.libId);
  }
  return e;
}
function cleanOption(x){
  x = x || {};
  var o = { id: okId(x.id) || '', cat: s(x.cat) ? catKey(x.cat) : '', label: clip(x.label, 100), brand: clip(x.brand, 60), product: clip(x.product, 100), color: clip(x.color, 80), code: clip(x.code, 40),
    finish: clip(x.finish, 60), note: clip(x.note, 300), photos: cleanPhotos(x.photos, 6), unit: clip(x.unit, 20), vendor: clip(x.vendor, 80), showPrice: x.showPrice === true,
    link: /^https:\/\/[^\s"'<>]{4,400}$/.test(s(x.link)) ? s(x.link) : '' };
  var p = num(x.price); if (p != null) o.price = p;
  if (okId(x.libId)) o.libId = okId(x.libId);
  if (!o.label) o.label = [o.brand, o.product, o.color].filter(Boolean).join(' ') || 'Option';
  return o;
}
function cleanRequest(x){
  x = x || {};
  var r = { cat: catKey(x.cat), area: clip(x.area, 80), title: clip(x.title, 120), question: clip(x.question, 600), due: /^\d{4}-\d{2}-\d{2}$/.test(s(x.due)) ? s(x.due) : '',
    options: arr(x.options).slice(0, 12).map(cleanOption) };
  if (okId(x.id)) r.id = okId(x.id);
  if (!r.title) r.title = catLabel(r.cat, 'en') + (r.area ? ' — ' + r.area : '');
  return r;
}

/* ── merging (one property row): by id, the newer save wins, archived sticks ── */
function mergeList(a, b){
  var by = {}, order = [];
  arr(a).concat(arr(b)).forEach(function(r){
    if (!okId(r.id)) return; var o = by[r.id];
    if (!o) { by[r.id] = r; order.push(r.id); return; }
    var newer = s(r.updatedAt) >= s(o.updatedAt) ? r : o, older = newer === r ? o : r, m = Object.assign({}, older, newer);
    if (r.archived || o.archived) { m.archived = true; m.archivedAt = m.archivedAt || older.archivedAt || ''; }
    by[r.id] = m;
  });
  return order.map(function(k){ return by[k]; });
}
function emptyHome(pk, p){ return { v: 1, key: s(pk), address: clip(siteOf(p), 160), entries: [], requests: [], uploads: [], pids: p && s(p.id) ? [s(p.id)] : [], updatedAt: '' }; }
function normHome(v, pk, p){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  var h = v && typeof v === 'object' && !Array.isArray(v) ? v : emptyHome(pk, p);
  h.entries = arr(h.entries); h.requests = arr(h.requests); h.uploads = Array.isArray(h.uploads) ? h.uploads.filter(okRef) : []; h.pids = Array.isArray(h.pids) ? h.pids.map(s).filter(Boolean) : [];
  if (!h.key) h.key = s(pk); if (!h.address && p) h.address = clip(siteOf(p), 160);
  if (p && s(p.id) && h.pids.indexOf(s(p.id)) < 0) h.pids.push(s(p.id));
  return h;
}
function stateOfRequest(r){ if (r && r.archived) return 'closed'; if (r && r.answer && s(r.answer.optionId)) return 'answered'; return 'open'; }

/* ── THE CUSTOMER'S SHAPES (the one whitelist; signed = { ref: url }) ── */
function photoUrls(refs, signed){ var out = []; (refs || []).forEach(function(r){ var u = signed && signed[r]; if (u && /^https:\/\//.test(u)) out.push(u); }); return out; }
function customerEntry(e, signed, lang, jobs){
  var o = { id: s(e.id), cat: catKey(e.cat), catLabel: catLabel(e.cat, lang), area: s(e.area), product: s(e.product), brand: s(e.brand), color: s(e.color), code: s(e.code), finish: s(e.finish),
    notes: s(e.notes), status: STATUSES.indexOf(e.status) > -1 ? e.status : 'existing', photos: photoUrls(e.photos, signed), mine: !!(e.by && e.by.kind === 'customer'),
    at: s(e.at), approvedAt: s(e.approvedAt), approvedBy: s(e.approvedBy) };
  var jn = jobs && e.jobId ? s(jobs[e.jobId]) : '';
  o.statusLabel = statusLabel(o.status, lang, jn);
  if (e.showPrice === true && e.price != null) { o.price = Number(e.price); if (s(e.unit)) o.unit = s(e.unit); }
  return o;
}
function customerOption(op, signed){
  var o = { id: s(op.id), label: s(op.label), brand: s(op.brand), product: s(op.product), color: s(op.color), code: s(op.code), finish: s(op.finish), note: s(op.note), photos: photoUrls(op.photos, signed) };
  if (s(op.link)) o.link = s(op.link);
  if (op.showPrice === true && op.price != null) { o.price = Number(op.price); if (s(op.unit)) o.unit = s(op.unit); }
  return o;
}
function customerRequest(r, signed, lang){
  var a = r.answer && s(r.answer.optionId) ? { optionId: s(r.answer.optionId), at: s(r.answer.at), by: s(r.answer.by) } : null;
  return { id: s(r.id), cat: catKey(r.cat), catLabel: catLabel(r.cat, lang), area: s(r.area), title: s(r.title), question: s(r.question), due: s(r.due), state: stateOfRequest(r),
    options: arr(r.options).map(function(o){ return customerOption(o, signed); }), answer: a,
    thread: arr(r.thread).slice(-30).map(function(m){ return { text: s(m.text), at: s(m.at), who: m.kind === 'customer' ? s(m.by) || 'You' : 'GrayCo' }; }) };
}
function refsOf(h){ var out = []; arr(h.entries).forEach(function(e){ out = out.concat(e.photos || []); }); arr(h.requests).forEach(function(r){ arr(r.options).forEach(function(o){ out = out.concat(o.photos || []); }); }); return out.filter(okRef); }

/* ── the Product library record an option / entry with a price makes or refreshes (staff only) ── */
function libRecord(x, who, nowIso){
  x = x || {};
  var cat = (CBY[catKey(x.cat)] || CBY.other).lib, brand = s(x.brand), line = s(x.product) || s(x.label), color = s(x.color);
  if (!brand && !line && !color) return null;
  var r = { id: okId(x.libId) || libId(cat, brand, line, color), cat: cat, brand: brand, line: line, color: color, by: s(who), at: nowIso, updatedAt: nowIso };
  var p = num(x.price); if (p != null) { r.price = p; r.priceAt = nowIso; r.priceBy = s(who); }
  if (s(x.unit)) r.unit = clip(x.unit, 20);
  if (s(x.vendor)) r.vendor = clip(x.vendor, 80);
  if (s(x.code)) r.code = clip(x.code, 40);
  if (s(x.finish)) r.finish = clip(x.finish, 60);
  var ph = cleanPhotos(x.photos, 1)[0]; if (ph) r.photo = ph;
  r.from = 'homesel';
  return r;
}
/* merge one record into the library list the way patch CH does: one record per id (or the same brand + line + color);
   the newest PRICE wins and the one it replaces goes to priceHistory (who / when); nothing is ever removed here */
function libUpsert(list, rec, nowIso){
  list = arr(list).slice(); if (!rec) return { list: list, rec: null, changed: false };
  var i = list.findIndex(function(r){ return r.id === rec.id && !r.removed; });
  if (i < 0 && (rec.line || rec.color)) i = list.findIndex(function(r){ return !r.removed && norm(r.brand) === norm(rec.brand) && norm(r.line) === norm(rec.line) && norm(r.color) === norm(rec.color); });
  if (i < 0) { if (list.some(function(r){ return r.id === rec.id; })) rec = Object.assign({}, rec, { id: rec.id + '_' + Date.parse(nowIso).toString(36) }); list.push(rec); return { list: list, rec: rec, changed: true, added: true }; }
  var old = list[i], m = Object.assign({}, old), ch = false;
  ['unit', 'vendor', 'code', 'finish', 'photo'].forEach(function(f){ if (s(rec[f]) && s(rec[f]) !== s(old[f])) { m[f] = rec[f]; ch = true; } });
  if (rec.price != null && Number(rec.price) !== Number(old.price)) {
    var hist = Array.isArray(old.priceHistory) ? old.priceHistory.slice() : [];
    if (old.price != null) hist.unshift({ price: Number(old.price), unit: s(old.unit), by: s(old.priceBy || old.by), at: priceStamp(old) });
    m.priceHistory = hist.slice(0, 50); m.price = rec.price; m.priceAt = nowIso; m.priceBy = rec.priceBy; ch = true;
  }
  if (!ch) return { list: list, rec: old, changed: false };
  m.updatedAt = nowIso; m.editedBy = rec.by; list[i] = m;
  return { list: list, rec: m, changed: true };
}
/* ✅ Keep: the price stays, its date is stamped now and who kept it is recorded */
function libKeep(list, id, who, nowIso){
  list = arr(list).slice(); var i = list.findIndex(function(r){ return r.id === id && !r.removed; });
  if (i < 0 || list[i].price == null) return { list: list, rec: null, changed: false };
  var old = list[i], m = Object.assign({}, old), keeps = Array.isArray(old.priceKeeps) ? old.priceKeeps.slice() : [];
  keeps.unshift({ by: s(who), at: nowIso, was: priceStamp(old) });
  m.priceKeeps = keeps.slice(0, 20); m.priceAt = nowIso; m.priceBy = s(who); m.priceKeptAt = nowIso; m.priceKeptBy = s(who); m.updatedAt = nowIso; m.editedBy = s(who);
  list[i] = m; return { list: list, rec: m, changed: true };
}
/* the library products whose price is over 6 months old (staff list) */
function staleProducts(list, nowMs){ return arr(list).filter(function(r){ return !r.removed && priceAge(r, nowMs); }).map(function(r){ return { rec: r, age: priceAge(r, nowMs) }; }); }

/* ── who may run the staff side (role, never a name): admin / office / estimator, or this job's PM / APM.
   Supers and crew see no money, so they do not get this screen. ── */
function canStaff(u, p){
  u = u || {}; p = p || {};
  var role = low(u.role) + ' ' + low(u.profile);
  if (/\b(super|crew|laborer|field tech)/.test(role) && !/\b(admin|owner|office)/.test(role)) return false;
  if (u.isAdmin || u.isOffice || /\b(admin|owner|office|estimat)/.test(role)) return true;
  var me = [low(u.name), low(u.email)].filter(Boolean);
  return [p.pm, p.projectManager, p.pmEmail, p.apm, p.assistantPm, p.apmEmail].some(function(v){ return low(v) && me.indexOf(low(v)) > -1; });
}

/* the 📚 product prices (✅ Keep / ✏️ Update): everyone who builds estimates — admin, office, estimators, PMs / APMs (role) */
function canPrice(u){ u = u || {}; var role = low(u.role) + ' ' + low(u.profile); if (canStaff(u, {})) return true; if (/\b(super|crew|laborer|field tech)/.test(role)) return false; return /project manager|\bapm\b|\bpm\b/.test(role); }

/* ── the portal's words ── */
var L = {
  en: { title: '🏠 Home record & selections', intro: 'Your home’s colors and materials, room by room — what you have now and what you may want. We keep it with your house for every project.',
    waiting: '{n} waiting for your OK', add: '➕ Add a color or material', edit: 'Edit', archive: 'Remove from my list', save: 'Save', cancel: 'Cancel',
    cat: 'What is it?', area: 'Room or area', areaPh: 'e.g. Kitchen, Living room, Front of house', product: 'Product', productPh: 'e.g. Duration shingles, LVP', brand: 'Brand', color: 'Color name', code: 'Color code', finish: 'Finish', notes: 'Notes',
    status: 'This is', photos: 'Photos', addPhoto: '📷 Add a photo', empty: 'Nothing here yet. Add the colors and materials in your home, or the ones you may want.',
    please: 'Please choose / please OK', ok: '✅ OK this one', ask: '💬 Question', askPh: 'Ask your project team about these choices', send: 'Send', chosen: '✓ You chose this', thanks: 'Thank you — your choice is recorded.',
    asked: 'Sent — your project team will answer here.', yourName: 'Your name', saved: 'Saved.', noConn: 'No connection — please try again.', all: 'All', mine: 'Added by you', approvedBy: 'Approved by {n}',
    due: 'Please choose by {d}', price: 'Price', upTo: 'Up to 6 photos', removed: 'Removed from your list.', view: 'View photo' },
  es: { title: '🏠 Registro del hogar y selecciones', intro: 'Los colores y materiales de su casa, cuarto por cuarto — lo que tiene ahora y lo que podría querer. Lo guardamos con su casa para cada proyecto.',
    waiting: '{n} esperando su aprobación', add: '➕ Agregar un color o material', edit: 'Editar', archive: 'Quitar de mi lista', save: 'Guardar', cancel: 'Cancelar',
    cat: '¿Qué es?', area: 'Cuarto o área', areaPh: 'p. ej. Cocina, Sala, Frente de la casa', product: 'Producto', productPh: 'p. ej. tejas Duration, LVP', brand: 'Marca', color: 'Nombre del color', code: 'Código del color', finish: 'Acabado', notes: 'Notas',
    status: 'Esto es', photos: 'Fotos', addPhoto: '📷 Agregar una foto', empty: 'Todavía no hay nada. Agregue los colores y materiales de su casa, o los que podría querer.',
    please: 'Por favor elija / apruebe', ok: '✅ Apruebo este', ask: '💬 Pregunta', askPh: 'Pregunte a su equipo sobre estas opciones', send: 'Enviar', chosen: '✓ Usted eligió este', thanks: 'Gracias — su elección quedó registrada.',
    asked: 'Enviado — su equipo le responderá aquí.', yourName: 'Su nombre', saved: 'Guardado.', noConn: 'Sin conexión — intente de nuevo.', all: 'Todo', mine: 'Agregado por usted', approvedBy: 'Aprobado por {n}',
    due: 'Por favor elija antes del {d}', price: 'Precio', upTo: 'Hasta 6 fotos', removed: 'Quitado de su lista.', view: 'Ver foto' }
};
function t(lang, k, v){ var x = (L[lang === 'es' ? 'es' : 'en'][k]) || L.en[k] || k; if (v) Object.keys(v).forEach(function(n){ x = x.split('{' + n + '}').join(String(v[n])); }); return x; }

return { CATS: CATS, STATUSES: STATUSES, catKey: catKey, catLabel: catLabel, catFromLib: catFromLib, statusLabel: statusLabel, libId: libId, hash: hash, norm: norm,
  street: street, siteOf: siteOf, custOf: custOf, propKey: propKey, kvKey: kvKey, priceStamp: priceStamp, priceAge: priceAge, addMonths: addMonths, monYear: monYear,
  cleanEntry: cleanEntry, cleanOption: cleanOption, cleanRequest: cleanRequest, cleanPhotos: cleanPhotos, okRef: okRef, okId: okId, newId: newId, num: num,
  mergeList: mergeList, emptyHome: emptyHome, normHome: normHome, stateOfRequest: stateOfRequest, customerEntry: customerEntry, customerOption: customerOption, customerRequest: customerRequest, refsOf: refsOf,
  libRecord: libRecord, libUpsert: libUpsert, libKeep: libKeep, staleProducts: staleProducts, canStaff: canStaff, canPrice: canPrice, L: L, t: t };
});
