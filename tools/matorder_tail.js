/* MATORDER */
/* __GC_PATCH_MATORDER__ — 📦 ORDER MATERIALS FROM THE ESTIMATE + 🧱 THE ESTIMATE'S MATERIAL LIST (owner 12/7)
   Owner: "Order materials from the signed estimate — one tap turns the estimate's materials into a quote request or purchase order to your
   supplier." · "draft a basic email with the materials that we need." · "On the template / estimate template also have a material list the PM
   can fill out while making the estimate and decide to show it or not to the customer, but put the material list in the job's scope documents
   … Once the job is won, that material list gets notified to the PM — what they need to order — then if there's a supplier with e-mail it can
   go out to them. Have the PM be able to enter the supplier … the first entry for a material is their default. Every PM is different defaults."
   1. 🧱 Material list (the 📐 Estimates builder's bar → "🧱 Materials"): the estimate's MATERIAL lines (never labor / subs / equipment),
      the same item merged into one line (total qty, unit), + materials typed here, notes, a supplier per line (the Vendors list or
      "＋ New supplier" — name + e-mail (+ phone), added to the Vendors list once, never a duplicate by e-mail / name). "Show material list to
      the customer" (default OFF): only when on does the customer proposal / PDF / portal copy carry a "Materials" table (item, qty, unit —
      no suppliers, notes or prices). Always kept for staff on the job's documents as "Material list — <estimate>" (Specs, hidden from subs
      and the portal), updated when the estimate or the list is saved.
   2. Per-PM supplier defaults (stored per user id, gc_kv "gc_matorder_defaults__<user id>"): the first supplier a person picks for a
      material becomes THEIR default for it and pre-fills next time for them only; "⭐ My default" changes it. The last supplier used on a
      job is remembered per person too.
   3. 📦 Order materials (the job's Estimates tab on a signed / won / approved estimate, the builder's material list, the PM's to-do):
      the lines (untick, change qty), Quote or Order, "include our expected price" (off by default), delivery date (address = the job's,
      site contact = the job's PM), drop-off note. Grouped by supplier, one prepared e-mail each: "✉️ Draft e-mail" opens the CRM's own
      compose box (window._gcCompose — sent from the person's own address when THEY press Send; Gmail when compose is not available)
      pre-filled: To = the supplier, Subject "Material quote / order — <street> — GrayCo", the materials table, delivery, site contact, the
      job's PO (a new one made the CRM's own way, window.nextPO, when the job has none). Nothing is ever sent by itself. Only the job's
      street / city go to the supplier — never the customer's name, never our sell prices. Logged on the job ("Materials requested from
      <supplier> on <date>"), the draft list kept so it reopens as it was; "✓ Mark ordered" per supplier.
   4. When an estimate is WON / signed: the job's PM (else the estimator) gets a To-Do "📦 Order materials for <job>" listing what to order
      grouped by supplier (+ a phone notice through window._gcNotify unless ⏸ data-entry mode is on); it opens the order sheet (#matorder=<id>).
   Roles: admins, the office, PMs / APMs / superintendents and estimators (by role, never names; nobody while "View as").
   API: window._gcMatOrder = { materials(id), list(id), openList(id), openOrder(id, o), emailFor(id, vendorId, o), draft(id, vendorId, o),
        addSupplier(o), setDefault(uid, item, vendorId, force), defaultsOf(uid), onWin(id), section(est), syncDoc(id), canUse(), state() } */
(function(W){
'use strict';
if (W.__GC_PATCH_MATORDER__) return; W.__GC_PATCH_MATORDER__ = true;
try {
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co';
var K_LISTS = 'gc_matorder_lists', K_ORD = 'gc_matorder_orders', K_DEF = 'gc_matorder_defaults__';
function later(f, ms){ return ST.call(W, f, ms || 0); }
function every(f, ms){ return SI.call(W, f, ms); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var x = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/["”]/g, ' in ').replace(/[^a-z0-9.\/]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function uid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function money(n){ return '$' + num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function qtyTxt(n){ n = r2(n); return String(n % 1 ? n : Math.round(n)); }
function fmtDay(v){ var t = Date.parse(s(v).length === 10 ? s(v) + 'T12:00:00' : s(v)); if (!isFinite(t)) return s(v); try { return new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return s(v); } }
function fmtShort(v){ var t = Date.parse(s(v)); if (!isFinite(t)) return s(v).slice(0, 10); try { return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return s(v).slice(0, 10); } }
function warn(e){ try { console.warn('[GC MATORDER]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function toast(t, bad){
  try { var d = D.createElement('div'); d.setAttribute('role', 'status'); d.setAttribute('data-gc-keep', '1'); d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:100260;pointer-events:none;background:' + (bad ? '#991b1b' : '#14532d') + ';color:#fff;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;max-width:92vw;box-shadow:0 6px 24px rgba(0,0,0,.25)';
    D.body.appendChild(d); later(function(){ try { d.remove(); } catch (e) {} }, 4200); } catch (e) {}
}

/* ── who ── */
function auth(){ return W.__GC_AUTH__ || {}; }
function myEmail(){ try { var e = auth().email && auth().email(); if (e) return low(e); } catch (e) {} return ''; }
function users(){ return arr(crm().users); }
function meU(){ var e = myEmail(), m = users().filter(function(u){ return e && low(u.email) === e && u.active !== false; }); return m.filter(function(u){ return /\s/.test(s(u.name)); }).slice(-1)[0] || m[0] || null; }
function myName(){ var u = meU(); return u ? s(u.name) : (myEmail().split('@')[0] || 'GrayCo'); }
function myId(){ var u = meU(); return s(u && u.id) || myEmail(); }
function phoneOf(u){ var p = s(u && (u.cell || u.mobile || u.phone || u.cellPhone)).replace(/\D/g, ''); if (p.length === 11 && p[0] === '1') p = p.slice(1); return p.length === 10 ? '(' + p.slice(0, 3) + ') ' + p.slice(3, 6) + '-' + p.slice(6) : s(u && (u.cell || u.mobile || u.phone)); }
function userByName(n){ n = low(n); if (!n) return null; return users().filter(function(u){ return low(u.name) === n && u.active !== false; })[0] || users().filter(function(u){ return low(u.name) === n; })[0] || null; }
function isAdmin(){ try { if (auth().isAdmin && auth().isAdmin()) return true; } catch (e) {} var u = meU(); return !!u && (/^admin/i.test(s(u.role)) || low(u.payType) === 'owner'); }
function isOffice(){ try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {} var u = meU() || {}; return /office|admin\s*assist|reception|bookkeep/i.test([u.role, u.profile, u.title].map(s).join(' ')); }
function isPmEst(){ var u = meU() || {}; return /project\s*manager|\bpm\b|\bapm\b|superintend|\bsuper\b|estimat/i.test([u.role, u.profile, u.title].map(s).join(' ')); }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function canUse(){ return !!myEmail() && !vas() && (isAdmin() || isOffice() || isPmEst()); }
function paused(){ try { var st = W._gcPause && W._gcPause.state && W._gcPause.state(); return !!(st && (st.paused || (st.flag && st.flag.on))); } catch (e) { return false; } }

/* ── the cloud (gc_kv) ── */
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || SB).replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: SB, k: '' }; } }
function kvRead(key){
  var c = creds(), h = c.k ? { apikey: c.k, Authorization: 'Bearer ' + c.k } : {};
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: h, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(rows){ if (!Array.isArray(rows) || !rows[0]) return null; var v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; }, function(){ return null; });
}
function kvWrite(key, value){
  var c = creds(); try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('matorder ' + key); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  var h = { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; }
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: h, body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
var S = { t0: Date.now(), lists: {}, orders: {}, defs: {}, loaded: false, loading: null, base: false, docSig: {}, notified: {}, log: [] };
function note(t){ S.log.push(nowIso().slice(11, 19) + ' ' + t); if (S.log.length > 60) S.log.shift(); }
function load(force){
  if (S.loading && !force) return S.loading;
  S.loading = Promise.all([kvRead(K_LISTS), kvRead(K_ORD), myId() ? kvRead(K_DEF + myId()) : null]).then(function(r){
    S.lists = obj(r[0]); S.orders = obj(r[1]); if (myId()) S.defs[myId()] = obj(r[2]); S.loaded = true; return S;
  });
  return S.loading;
}
/* read fresh, change, write (another computer's change in the meantime is kept) */
var QUE = {};   /* one write at a time per key on this page (a draft save never overtakes the log line) */
function upd(key, fn){ var run = function(){ return kvRead(key).then(function(v){ v = obj(v); fn(v); return kvWrite(key, v).then(function(ok){ if (!ok) note('write failed ' + key); return v; }); }); };
  var p = (QUE[key] || Promise.resolve()).then(run, run); QUE[key] = p.then(function(){}, function(){}); return p; }
function updList(id, fn){ return upd(K_LISTS, function(all){ var L = obj(all[id]); fn(L); L.at = nowIso(); L.by = myName(); all[id] = L; }).then(function(all){ S.lists = all; return all[id]; }); }
function updOrder(id, fn){ return upd(K_ORD, function(all){ var O = obj(all[id]); fn(O, all); O.at = nowIso(); all[id] = O; }).then(function(all){ S.orders = all; return all[id]; }); }
function defsOf(u){ u = s(u); if (!u) return Promise.resolve({}); if (S.defs[u]) return Promise.resolve(S.defs[u]); return kvRead(K_DEF + u).then(function(v){ S.defs[u] = obj(v); return S.defs[u]; }); }
function setDefault(u, item, vendorId, force){
  u = s(u); var k = norm(item); if (!u || !k || !s(vendorId)) return Promise.resolve(false);
  var cur = obj(obj(S.defs[u]).items)[k]; if (cur && !force) return Promise.resolve(false);
  return upd(K_DEF + u, function(d){ d.items = obj(d.items); if (d.items[k] && !force) return; d.items[k] = s(vendorId); }).then(function(d){ S.defs[u] = d; return true; });
}
function setLast(pid, vendorId){ var u = myId(); if (!u || !s(pid) || !s(vendorId)) return Promise.resolve(); return upd(K_DEF + u, function(d){ d.last = obj(d.last); d.last[s(pid)] = s(vendorId); }).then(function(d){ S.defs[u] = d; }); }

/* ── estimates, jobs, vendors ── */
function stampOf(e){ var a = s(e && (e.updatedAt || e.updated_at)), b = s(e && e.savedAt); return a > b ? a : b; }
function estAll(){
  var by = {}, lists = [arr(crm().estimates)];
  try { if (W._gcEST3 && W._gcEST3.list) lists.push(arr(W._gcEST3.list())); } catch (e) {}
  lists.forEach(function(l){ l.forEach(function(e){ if (!e.id) return; var o = by[e.id]; if (!o || stampOf(e) > stampOf(o)) by[e.id] = e; }); });
  return Object.keys(by).map(function(k){ return by[k]; });
}
function estById(id){ id = s(id); if (!id) return null; return estAll().filter(function(e){ return s(e.id) === id; })[0] || null; }
function projects(){ return arr(crm().projects); }
function proj(pid){ pid = s(pid); return pid ? projects().filter(function(p){ return s(p.id) === pid; })[0] || null : null; }
function vendors(){ return arr(crm().vendors).filter(function(v){ return v.deleted !== true && v.archived !== true; }); }
function vendorById(id){ id = s(id); return id ? vendors().filter(function(v){ return s(v.id) === id; })[0] || null : null; }
function vName(v){ return s(v && (v.company || v.name)) || 'Supplier'; }
function isSupplier(v){ return !!v && (v.isSupplier === true || /supplier|supply|material|lumber|vendor/i.test(s(v.type) + ' ' + s(v.vendorType) + ' ' + s(v.category)) || v.isSub !== true); }
var WON = /^(won|signed|accepted|approved|awarded|contract|sold)/i;
function isSigned(e){ return !!e && (e.winning === true || WON.test(s(e.status)) || !!(e.signedAt || e.esignedAt || e.signed === true)); }
function jobWon(p){ return !!p && /^(approved|active|in.?progress|scheduled|contract|signed|sold|won|awarded)/i.test(s(p.status)); }
function builderEstId(){ try { var st = W._gcEST3 && W._gcEST3.status && W._gcEST3.status(); return s(st && st.session && st.session.id); } catch (e) { return ''; } }
function builderLines(){ try { return typeof lines !== 'undefined' && Array.isArray(lines) ? lines : []; } catch (e) { return []; } }   /* the builder's own page global */
function view(){ try { return localStorage.getItem('grayco_view') || ''; } catch (e) { return ''; } }

/* the estimate's MATERIAL lines (never labor, subs, equipment or man-hours) */
function matLines(e){
  if (!e) return [];
  var src = arr(e.lines), out = [];
  if (builderEstId() && builderEstId() === s(e.id) && view() === 'estbuilder' && builderLines().length) src = builderLines();
  src.forEach(function(l){ if (!/^mat/i.test(s(l.type))) return; var n = s(l.desc || l.name || l.item); if (!n) return;
    out.push({ name: n, qty: num(l.qty) || 1, unit: s(l.unit) || 'ea', cost: num(l.cost != null ? l.cost : l.price), cat: s(l.cat), supplier: s(l.supplier || l.vendor) }); });
  if (!out.length) [].concat(arr(e.mats), arr(e.materials)).forEach(function(m){ var n = s(m.name || m.desc || m.item); if (!n) return;
    out.push({ name: n, qty: num(m.qty) || 1, unit: s(m.unit) || 'ea', cost: num(m.uc != null ? m.uc : (m.cost != null ? m.cost : m.price)), cat: s(m.cat), supplier: s(m.supplier || m.vendor) }); });
  return out;
}
function keyOf(name, unit){ return norm(name) + '|' + (norm(unit) || 'ea'); }
/* the same item → one line (total qty); the expected price = the qty-weighted unit cost */
function merged(e){
  var by = {}, order = [];
  matLines(e).forEach(function(m){ var k = keyOf(m.name, m.unit), o = by[k];
    if (!o) { o = by[k] = { key: k, name: m.name, unit: m.unit, qty: 0, total: 0, cat: m.cat, supplierName: m.supplier, fromEst: true }; order.push(o); }
    o.qty += m.qty; o.total += m.qty * m.cost; if (!o.supplierName && m.supplier) o.supplierName = m.supplier; });
  order.forEach(function(o){ o.qty = r2(o.qty); o.price = o.qty ? r2(o.total / o.qty) : 0; delete o.total; });
  return order;
}
function vendorByName(n){ n = norm(n); if (!n) return null; return vendors().filter(function(v){ return norm(v.company) === n || norm(v.name) === n; })[0] || null; }
/* the material list = the estimate's lines + the ones typed in 🧱, with notes / supplier / qty set there; defs = a person's defaults */
function finalList(e, defs){
  if (!e) return [];
  var L = obj(S.lists[s(e.id)]), over = obj(L.over), out = merged(e), by = {};
  out.forEach(function(o){ by[o.key] = o; });
  arr(L.extra).forEach(function(x){ var k = s(x.key) || keyOf(x.name, x.unit); if (!s(x.name)) return;
    if (by[k] && by[k].fromEst) { return; }
    var o = { key: k, name: s(x.name), unit: s(x.unit) || 'ea', qty: num(x.qty) || 1, price: num(x.price), extra: true }; by[k] = o; out.push(o); });
  var di = obj(obj(defs).items);
  out.forEach(function(o){ var v = obj(over[o.key]);
    if (v.qty != null && v.qty !== '') o.qty = num(v.qty);
    o.notes = s(v.notes); o.removed = v.removed === true;
    var sup = s(v.supplierId) && vendorById(v.supplierId) ? s(v.supplierId) : '';
    if (!sup && o.supplierName) { var vn = vendorByName(o.supplierName); if (vn) sup = s(vn.id); }
    o.supplierSet = !!sup;
    if (!sup && di[norm(o.name)] && vendorById(di[norm(o.name)])) { sup = s(di[norm(o.name)]); o.fromDefault = true; }
    o.supplierId = sup; });
  return out;
}
function street(addr){ return s(addr).split(',')[0].trim(); }
function jobAddr(p, e){ return s(p && (p.address || p.jobAddress || p.siteAddress)) || s(e && e.address); }

/* ── ＋ New supplier: one record per supplier (by e-mail, else by name) ── */
function addSupplier(o){
  o = obj(o); var name = s(o.name), email = low(o.email), phone = s(o.phone);
  if (!name && !email) return Promise.reject(new Error('Type the supplier\'s name.'));
  if (email && !/^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(email)) return Promise.reject(new Error('Check the e-mail address.'));
  var same = function(v){ return v && ((email && low(v.email) === email) || (name && (norm(v.company) === norm(name) || norm(v.name) === norm(name)))); };
  var have = vendors().filter(same)[0], at = nowIso(), rec;
  if (have) { rec = Object.assign({}, have); if (email && !s(rec.email)) rec.email = email; if (phone && !s(rec.phone)) rec.phone = phone; if (rec.email === s(have.email) && rec.phone === s(have.phone)) return Promise.resolve(have); rec.updatedAt = at; rec.savedAt = at; }
  else rec = { id: uid('VSUP'), name: name || email, company: name || email, contact: '', email: email, phone: phone, type: 'Supplier', vendorType: 'Supplier', isSupplier: true, isSub: false, trade: 'Materials', active: true, createdAt: at, updatedAt: at, savedAt: at, addedBy: myName(), source: 'Order materials' };
  var put = function(prev){ if (!Array.isArray(prev)) return prev; var i = -1; prev.forEach(function(p, j){ if (i < 0 && p && (s(p.id) === s(rec.id) || same(p))) i = j; }); var out = prev.slice(); if (i > -1) out[i] = Object.assign({}, out[i], rec, { id: out[i].id }); else out.push(rec); return out; };
  try { if (crm().vendors) W._crm.vendors = put(arr(crm().vendors)); } catch (e) {}
  try { if (typeof W._setVendors === 'function') W._setVendors(function(prev){ return put(Array.isArray(prev) ? prev : arr(crm().vendors)); }); } catch (e) { warn(e); }
  return Promise.resolve(vendors().filter(same)[0] || rec);
}

/* ── the customer's copy: a Materials table only when "Show to the customer" is on ── */
function section(e){
  if (!e || !s(e.id)) return '';
  var L = S.lists[s(e.id)]; if (!L || L.showCustomer !== true) return '';
  var items = finalList(e).filter(function(o){ return !o.removed; }); if (!items.length) return '';
  return '<div data-gc-matlist="1" style="page-break-inside:avoid;margin:18px 0 8px;font-family:Arial,Helvetica,sans-serif;color:#1f2937">' +
    '<div style="font-size:15px;font-weight:700;margin:0 0 6px">Materials</div><table style="width:100%;border-collapse:collapse;font-size:12.5px">' +
    '<tr><th style="text-align:left;border-bottom:1px solid #cbd5e1;padding:4px 6px">Item</th><th style="text-align:right;border-bottom:1px solid #cbd5e1;padding:4px 6px">Qty</th><th style="text-align:left;border-bottom:1px solid #cbd5e1;padding:4px 6px">Unit</th></tr>' +
    items.map(function(o){ return '<tr><td style="padding:4px 6px;border-bottom:1px solid #eef2f7">' + esc(o.name) + '</td><td style="padding:4px 6px;text-align:right;border-bottom:1px solid #eef2f7">' + esc(qtyTxt(o.qty)) + '</td><td style="padding:4px 6px;border-bottom:1px solid #eef2f7">' + esc(o.unit) + '</td></tr>'; }).join('') +
    '</table></div>';
}
function addSection(html, e){
  if (typeof html !== 'string' || !html || html.indexOf('data-gc-matlist') >= 0) return html;
  var sec = section(e); if (!sec) return html;
  var i = html.lastIndexOf('</body>'); return i >= 0 ? html.slice(0, i) + sec + html.slice(i) : html + sec;
}
function wrapHtmlFn(holder, name){
  var f = holder && holder[name]; if (typeof f !== 'function' || f.__gcMatOrder) return;
  var w = function(est){ var r = f.apply(this, arguments); if (r && typeof r.then === 'function') return r.then(function(h){ return addSection(h, est); }); return addSection(r, est); };
  w.__gcMatOrder = true; try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {} holder[name] = w;
}
function wrapAll(){
  wrapHtmlFn(W, '_gcBuildGrayCoProposal'); wrapHtmlFn(W, '_gcEstimateProposalHTML'); if (W._gcEstin) wrapHtmlFn(W._gcEstin, 'proposalHtml');
  var mw = W._gcMarkEstimateWinner;
  if (typeof mw === 'function' && !mw.__gcMatOrder) { var w2 = function(id){ var r = mw.apply(this, arguments); Promise.resolve(r).then(function(){ later(function(){ if (isSigned(estById(id))) onWin(id, true); }, 800); }, function(){}); return r; }; w2.__gcMatOrder = true; W._gcMarkEstimateWinner = w2; }
  var ds = W.doSave;
  if (typeof ds === 'function' && !ds.__gcMatOrder) { var w3 = function(){ var r = ds.apply(this, arguments); later(function(){ var id = builderEstId(); if (id) syncDoc(id); }, 1800); return r; }; w3.__gcMatOrder = true; try { W.doSave = w3; } catch (e) {} }
}

/* ── the staff copy on the job's documents: "Material list — <estimate>" ── */
function docHtml(e, items){
  return '<!doctype html><html><head><meta charset="utf-8"><title>Material list</title></head><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;padding:16px">' +
    '<h2 style="margin:0 0 4px">Material list — ' + esc(e.name || 'Estimate') + '</h2><div style="color:#475569;font-size:12px;margin-bottom:10px">Staff only · updated ' + esc(fmtShort(nowIso())) + ' · ' + esc(myName()) + '</div>' +
    '<table style="width:100%;border-collapse:collapse;font-size:13px"><tr><th align="left">Item</th><th align="right">Qty</th><th align="left">Unit</th><th align="left">Supplier</th><th align="left">Notes</th></tr>' +
    items.map(function(o){ var v = vendorById(o.supplierId); return '<tr><td>' + esc(o.name) + '</td><td align="right">' + esc(qtyTxt(o.qty)) + '</td><td>' + esc(o.unit) + '</td><td>' + esc(v ? vName(v) : '') + '</td><td>' + esc(o.notes) + '</td></tr>'; }).join('') + '</table></body></html>';
}
function syncDoc(id, force){
  var e = estById(id); if (!e || !s(e.pid) || !canUse()) return Promise.resolve(null);
  var items = finalList(e, S.defs[myId()]).filter(function(o){ return !o.removed; });
  var docId = 'matlist_' + s(e.id), all0 = arr(crm().projectDocs), have = all0.filter(function(d){ return s(d.id) === docId; })[0];
  if (!items.length && !have) return Promise.resolve(null);
  var sig = JSON.stringify([s(e.pid), s(e.name), items.map(function(o){ return [o.name, o.qty, o.unit, o.supplierId, o.notes]; })]);
  if (!force && (S.docSig[docId] === sig || (have && have.sig === sig))) { S.docSig[docId] = sig; return Promise.resolve(have || null); }
  S.docSig[docId] = sig;
  var html = docHtml(e, items), at = nowIso();
  var text = items.map(function(o){ var v = vendorById(o.supplierId); return '• ' + o.name + ' — ' + qtyTxt(o.qty) + ' ' + o.unit + (v ? ' · ' + vName(v) : '') + (o.notes ? ' · ' + o.notes : ''); }).join('\n');
  var rec = Object.assign({}, have || {}, { id: docId, pid: s(e.pid), estimateId: s(e.id), name: 'Material list — ' + (s(e.name) || 'Estimate'), cat: 'Specs', scopeDoc: 'materials', materialList: true,
    type: 'text/html', data: 'data:text/html;charset=utf-8,' + encodeURIComponent(html), size: html.length, scopeText: text.slice(0, 15000), items: items.length,
    hideFromSubs: true, portalShare: false, customerVisible: false, internal: true, source: 'matorder', sig: sig, by: myName(), uploaded: at.slice(0, 10), uploadedAt: (have && have.uploadedAt) || at, savedAt: at, updatedAt: at });
  if (!items.length) rec.scopeText = '(no materials on the estimate now)';
  var put = function(L){ L = Array.isArray(L) ? L.slice() : []; var i = L.findIndex(function(d){ return d && s(d.id) === docId; }); if (i > -1) L[i] = rec; else L.push(rec); return L; };
  return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(function(v){ return v; }, function(){ return null; }).then(function(v){
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch (x) { v = null; } }
    var next = put(Array.isArray(v) ? v : all0);
    try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (x) {}
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return put(Array.isArray(prev) ? prev : next); }); } catch (x) {}
    try { if (W._crm) W._crm.projectDocs = put(arr(crm().projectDocs).length ? crm().projectDocs : next); } catch (x) {}
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (x) {}
    note('doc ' + docId + ' (' + items.length + ')'); return rec;
  });
}

/* ── PO: the job's own, else one made the CRM's way (window.nextPO) and kept on the job ── */
function ensurePO(p){
  if (!p) return Promise.resolve('');
  var have = s(p.autoPO || p.po); if (have) return Promise.resolve(have);
  var used = projects().map(function(x){ return s(x.autoPO || x.po); }).filter(Boolean), po = '';
  try { po = typeof W.nextPO === 'function' ? W.nextPO(used) : ''; } catch (e) { po = ''; }
  if (!po) return Promise.resolve('');
  p.autoPO = po;
  return Promise.resolve(typeof W._gcxPatchJob === 'function' ? W._gcxPatchJob(s(p.id), { autoPO: po }, 'PO for a materials order') : null).then(function(){ return po; }, function(){ return po; });
}

/* ── the e-mail ── */
function emailFor(id, vendorId, o){
  o = obj(o); var e = estById(id); if (!e) return null;
  var p = proj(e.pid), v = vendorById(vendorId); if (!v) return null;
  var draft = obj(obj(S.orders[s(e.id)]).draft), kind = o.kind || draft.kind || 'quote', incl = o.inclPrice != null ? !!o.inclPrice : !!draft.inclPrice;
  var on = obj(o.on || draft.on), qty = obj(o.qty || draft.qty), sup = obj(o.sup || draft.sup);
  var last = s(obj(obj(S.defs[myId()]).last)[s(e.pid)]); if (last && !vendorById(last)) last = '';
  var items = (o.items || finalList(e, S.defs[myId()])).filter(function(it){ return !it.removed && on[it.key] !== false && s(sup[it.key] || it.supplierId || last) === s(v.id); });
  var addr = jobAddr(p, e), st = street(addr), po = s(o.po != null ? o.po : (p && (p.autoPO || p.po)));
  var pmU = userByName(p && p.pm) || userByName(e.pm) || meU(), meUser = meU();
  var first = s(v.contact).split(/\s+/)[0];
  var b = [];
  b.push('Hello ' + (first || 'there') + ',', '');
  b.push(kind === 'order' ? 'Please place this order for the materials below and confirm the delivery date.' : 'Could you please send us a quote for the materials below? Please include pricing, availability and lead time.');
  b.push('');
  if (po) b.push('PO: ' + po);
  if (addr) b.push('Job site: ' + addr);
  if (po || addr) b.push('');
  b.push('Materials:');
  items.forEach(function(it){ var q = qty[it.key] != null && qty[it.key] !== '' ? num(qty[it.key]) : it.qty;
    b.push('• ' + it.name + ' — ' + qtyTxt(q) + ' ' + it.unit + (incl && it.price ? ' (our expected price ' + money(it.price) + ' / ' + it.unit + ')' : '')); });
  b.push('');
  if (addr) b.push('Delivery address: ' + addr);
  var dd = s(o.date != null ? o.date : draft.date); if (dd) b.push('Needed by: ' + fmtDay(dd));
  if (pmU) b.push('Site contact: ' + s(pmU.name) + (phoneOf(pmU) ? ', ' + phoneOf(pmU) : ''));
  var drop = s(o.drop != null ? o.drop : draft.drop); if (drop) b.push('Drop-off: ' + drop);
  var nt = s(o.note != null ? o.note : draft.note); if (nt) b.push('Note: ' + nt);
  b.push('');
  if (po) b.push('Please put PO ' + po + ' on the ' + (kind === 'order' ? 'delivery ticket and the invoice.' : 'quote, the delivery ticket and the invoice.'));
  if (o.signName === false && phoneOf(meUser)) b.push('Questions? Call or text me at ' + phoneOf(meUser) + '.');
  b.push('', 'Thank you,');
  if (o.signName !== false) { b.push(myName()); if (phoneOf(meUser)) b.push(phoneOf(meUser)); b.push('GrayCo Construction Services'); }   /* the CRM compose box signs with the name itself */
  return { to: low(v.email), subject: 'Material quote / order — ' + (st || (po ? 'PO ' + po : 'our job')) + ' — GrayCo', body: b.join('\n'), items: items, kind: kind, po: po, vendor: v };
}

/* ── ✉️ Draft e-mail: the compose box, filled — the person presses Send ── */
function draft(id, vendorId, o){
  o = obj(o); var e = estById(id); if (!e) return Promise.reject(new Error('Estimate not found.'));
  if (!canUse()) return Promise.reject(new Error('Ordering is for PMs, estimators, the office and admins.'));
  var p = proj(e.pid), v = vendorById(vendorId); if (!v) return Promise.reject(new Error('Pick a supplier.'));
  if (!s(v.email)) return Promise.reject(new Error('Add ' + vName(v) + '\'s e-mail first.'));
  return ensurePO(p).then(function(po){
    var m = emailFor(id, vendorId, Object.assign({}, o, { po: po, signName: typeof W._gcCompose !== 'function' }));
    if (!m || !m.items.length) throw new Error('No materials ticked for ' + vName(v) + '.');
    var ov = null;
    try { if (typeof W._gcCompose === 'function') ov = W._gcCompose({ to: m.to, subject: m.subject, body: m.body, pid: p ? s(p.id) : '', about: 'supplier' }); } catch (x) { warn(x); }
    if (!ov) { var m2 = emailFor(id, vendorId, Object.assign({}, o, { po: po })); try { if (typeof W._gcGmail === 'function') W._gcGmail({ to: m2.to, subject: m2.subject, body: m2.body }); } catch (x) { warn(x); } }
    var at = nowIso(), entry = { id: uid('mo_'), at: at, estId: s(e.id), supplierId: s(v.id), supplier: vName(v), kind: m.kind, items: m.items.length, po: po, by: myName(),
      text: '📦 Materials requested from ' + vName(v) + ' on ' + fmtShort(at) + ' (' + (m.kind === 'order' ? 'order' : 'quote') + ', ' + m.items.length + ' item' + (m.items.length === 1 ? '' : 's') + (po ? ', PO ' + po : '') + ') — e-mail drafted by ' + myName() };
    var dr = Object.assign({}, obj(obj(S.orders[s(e.id)]).draft), o.draft || {});
    var w = updOrder(s(e.id), function(O){ O.pid = s(e.pid); O.draft = dr; O.log = arr(O.log).concat([entry]).slice(-100); });
    if (p) { try { if (typeof W._gcxPatchJob === 'function') W._gcxPatchJob(s(p.id), { matOrders: arr(p.matOrders).concat([entry]).slice(-50), activity: arr(p.activity).concat([{ id: entry.id, type: 'materials', text: entry.text, at: at, by: myName() }]).slice(-200) }, 'materials requested'); } catch (x) { warn(x); } setLast(s(p.id), s(v.id)); }
    return w.then(function(){ return { ok: true, compose: !!ov, email: m, entry: entry }; });
  });
}

/* ── 🏆 won / signed → the PM's To-Do (+ a phone notice), grouped by supplier ── */
function tasks(){ var l = []; try { l = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'); } catch (e) {} if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } } return Array.isArray(l) ? l : []; }
function onWin(id, explicit){
  var e = estById(id); if (!e || !canUse()) return Promise.resolve(null);
  if (S.notified[s(e.id)]) return Promise.resolve(null); S.notified[s(e.id)] = 1;
  var p = proj(e.pid), pm = s(p && p.pm) || s(e.estimator) || s(e.pm), pmU = userByName(pm);
  return load(true).then(function(){
    if (obj(S.orders[s(e.id)]).notifiedAt) return null;
    return defsOf(s(pmU && pmU.id) || '').then(function(defs){
      var items = finalList(e, defs).filter(function(o){ return !o.removed; }); if (!items.length) { delete S.notified[s(e.id)]; return null; }
      var g = {}, order = [];
      items.forEach(function(o){ var k = s(o.supplierId) || '_none'; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(o); });
      order.sort(function(a, b){ return a === '_none' ? 1 : b === '_none' ? -1 : 0; });
      var groups = order.map(function(k){ var v = vendorById(k); return { supplierId: k === '_none' ? '' : k, supplier: k === '_none' ? 'No supplier yet' : vName(v), email: v ? low(v.email) : '', items: g[k].map(function(o){ return o.name + ' ×' + qtyTxt(o.qty) + ' ' + o.unit; }) }; });
      var jobNm = s(p && p.name) || s(e.name) || 'the job';
      var noteTxt = groups.map(function(x){ return x.supplier + (x.supplierId && !x.email ? ' (no e-mail yet)' : '') + ': ' + x.items.join(', '); }).join('\n');
      var tid = 'MATORDER_' + s(e.id), l = tasks();
      if (!l.some(function(t){ return t && t.id === tid; })) {
        l.push({ id: tid, kind: 'matorder', estId: s(e.id), pid: s(e.pid), assignedTo: pm || 'the office', for: pm || 'the office', link: '#matorder=' + encodeURIComponent(s(e.id)), tag: 'materials',
          label: '📦 Order materials for ' + jobNm, note: noteTxt.slice(0, 1500), groups: groups, addedBy: 'CRM (estimate won)', addedAt: nowIso(), done: false });
        try { localStorage.setItem('gc_office_tasks', JSON.stringify(l)); } catch (x) {}
        try { if (W._gcOfficeTasksPush) W._gcOfficeTasksPush(); else if (W._gcApplySync) W._gcApplySync('gc_office_tasks', l); } catch (x) {}
      }
      var pushed = false;
      if (pm && !paused() && typeof W._gcNotify === 'function') { try { W._gcNotify(pm, { kind: 'job', link: '#matorder=' + encodeURIComponent(s(e.id)), title: ('📦 Order materials for ' + jobNm).slice(0, 110), body: noteTxt.slice(0, 230) }); pushed = true; } catch (x) {} }
      return updOrder(s(e.id), function(O){ if (O.notifiedAt) return; O.pid = s(e.pid); O.notifiedAt = nowIso(); O.notifiedTo = pm; O.groups = groups; O.pushed = pushed; O.why = explicit ? 'marked won' : 'won / signed'; })
        .then(function(){ note('win ' + e.id + ' → ' + pm); return { to: pm, groups: groups, pushed: pushed }; });
    });
  });
}
/* won elsewhere (signed in the portal, another computer): the ones that were already won when this started are left alone */
function scan(){
  if (!canUse() || !S.loaded) return;
  var all = estAll(); if (!all.length) return;
  var O = S.orders, base = obj(O._base);
  if (!O._since) {
    if (S.base || Date.now() - S.t0 < 15000) return; S.base = true;   /* the lists have had time to load */
    var b = {}; all.forEach(function(e){ if (isSigned(e)) b[s(e.id)] = 1; });
    upd(K_ORD, function(v){ if (v._since) return; v._since = nowIso(); v._base = b; }).then(function(v){ S.orders = v; }); return;
  }
  all.forEach(function(e){ if (!isSigned(e) || base[s(e.id)] || obj(O[s(e.id)]).notifiedAt || S.notified[s(e.id)]) return; if (stampOf(e) && stampOf(e) < s(O._since)) return; if (!s(e.pid) || !merged(e).length && !arr(obj(S.lists[s(e.id)]).extra).length) return; onWin(e.id, false); });
}

/* ════ the sheet (🧱 Material list / 📦 Order materials) ════ */
var CSS = [
  '#gc-mo{position:fixed;inset:0;z-index:100230;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(8px + env(safe-area-inset-top,0px)) 8px calc(90px + env(safe-area-inset-bottom,0px));box-sizing:border-box;font-family:Inter,-apple-system,Arial,sans-serif}',
  '#gc-mo *{box-sizing:border-box}#gc-mo .bx{background:#fff;color:#0f172a;border-radius:14px;max-width:760px;width:100%;padding:14px 16px;box-shadow:0 12px 40px rgba(0,0,0,.25)}',
  '#gc-mo .hd{display:flex;align-items:center;gap:8px}#gc-mo .hd h3{flex:1;margin:0;font-size:17px;font-weight:800;min-width:0;overflow-wrap:anywhere}',
  '#gc-mo .lk{background:none;border:none;color:#2563eb;font-weight:700;font-size:15px;cursor:pointer;min-height:40px;padding:0 6px}',
  '#gc-mo .m{color:#475569;font-size:12.5px}#gc-mo .warn{background:#fef3c7;color:#92400e;border-radius:8px;padding:8px 10px;font-size:13px;font-weight:600;margin:8px 0}',
  '#gc-mo .sec{border-top:1px solid #e2e8f0;margin-top:10px;padding-top:10px}#gc-mo .sec>b{display:block;font-size:13px;margin-bottom:6px}',
  '#gc-mo .ln{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;padding:8px 0;border-bottom:1px solid #f1f5f9}#gc-mo .ln.off{opacity:.5}',
  '#gc-mo .ln .nm{flex:1 1 200px;min-width:0;font-weight:700;font-size:14px;overflow-wrap:anywhere}#gc-mo .ln .nm small{display:block;font-weight:500;color:#64748b;font-size:12px}',
  '#gc-mo input[type=text],#gc-mo input[type=email],#gc-mo input[type=tel],#gc-mo input[type=date],#gc-mo input[type=number],#gc-mo select,#gc-mo textarea{border:1px solid #cbd5e1;border-radius:8px;padding:8px;font:inherit;font-size:16px;min-height:40px;background:#fff;color:#0f172a;max-width:100%}',
  '#gc-mo input[type=checkbox],#gc-mo input[type=radio]{-webkit-appearance:auto!important;appearance:auto!important;display:inline-block!important;opacity:1!important;position:static!important;visibility:visible!important;width:22px!important;height:22px!important;min-width:22px;margin:0!important;flex:0 0 auto;accent-color:#2563eb}',
  '#gc-mo .q{width:84px}#gc-mo .sup{flex:1 1 180px;min-width:0}#gc-mo .nt{flex:1 1 100%}',
  '#gc-mo .b{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:9px;padding:8px 12px;font:700 14px Inter,Arial,sans-serif;min-height:44px;cursor:pointer}',
  '#gc-mo .b.p{background:#2563eb;border-color:#2563eb;color:#fff}#gc-mo .b.g{background:#15803d;border-color:#15803d;color:#fff}#gc-mo .b.s{min-height:36px;padding:5px 9px;font-size:12.5px}',
  '#gc-mo .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}#gc-mo label.ck{display:flex;gap:6px;align-items:center;font-size:14px;min-height:36px}',
  '#gc-mo .grp{border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:8px 0;background:#f8fafc}#gc-mo .grp .t{font-weight:800}#gc-mo pre{white-space:pre-wrap;font:12.5px/1.45 Inter,Arial,sans-serif;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:8px;margin:6px 0 0;overflow-wrap:anywhere}',
  '#gc-mo .ok{color:#15803d;font-weight:700;font-size:12.5px}#gc-mo .err{color:#b91c1c;font-weight:700;font-size:13px}#gc-mo .new{display:flex;flex-wrap:wrap;gap:6px;flex:1 1 100%;background:#f1f5f9;border-radius:8px;padding:8px}',
  '#gc-mo .new input{flex:1 1 160px}#gc-mo .ft{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:12px}',
  '.gc-mo-slot{display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;flex-basis:100%}.gc-mo-slot button{border:1px solid #15803d;background:#f0fdf4;color:#14532d;border-radius:7px;padding:5px 10px;font:700 12px Inter,Arial,sans-serif;cursor:pointer;min-height:32px}.gc-mo-slot .m{font-size:11px;color:#475569}',
  '#gc-est3-acts button[data-mo]{border-color:#15803d}'
].join('\n');
function css(){ if (D.getElementById('gc-mo-css')) return; var st = D.createElement('style'); st.id = 'gc-mo-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
var V = null;   /* the open sheet */
function supOptions(sel){
  var vs = vendors().slice().sort(function(a, b){ return (isSupplier(a) === isSupplier(b) ? 0 : isSupplier(a) ? -1 : 1) || vName(a).localeCompare(vName(b)); });
  var sup = vs.filter(isSupplier), oth = vs.filter(function(v){ return !isSupplier(v); });
  var opt = function(v){ return '<option value="' + esc(v.id) + '"' + (s(v.id) === s(sel) ? ' selected' : '') + '>' + esc(vName(v)) + (s(v.email) ? '' : ' (no e-mail)') + '</option>'; };
  return '<option value="">Supplier…</option>' + (sup.length ? '<optgroup label="Suppliers">' + sup.map(opt).join('') + '</optgroup>' : '') + (oth.length ? '<optgroup label="Other vendors">' + oth.map(opt).join('') + '</optgroup>' : '') + '<option value="__new">＋ New supplier…</option>';
}
function close(){ var o = D.getElementById('gc-mo'); if (o) o.remove(); V = null; }
function open(id, mode, o){
  o = obj(o); var e = estById(id);
  if (!e) { toast('Save the estimate first.', true); return Promise.resolve(null); }
  if (!canUse()) { toast('Ordering is for PMs, estimators, the office and admins.', true); return Promise.resolve(null); }
  css(); close();
  return load(true).then(function(){ return defsOf(myId()); }).then(function(defs){
    var O = obj(S.orders[s(e.id)]), dr = obj(O.draft);
    V = { id: s(e.id), mode: mode, defs: defs, newFor: '', err: '', msg: '', add: {}, nw: {},
      d: { kind: o.kind || dr.kind || 'quote', inclPrice: !!dr.inclPrice, date: s(dr.date), drop: s(dr.drop), note: s(dr.note), on: Object.assign({}, obj(dr.on)), qty: Object.assign({}, obj(dr.qty)), sup: Object.assign({}, obj(dr.sup)) } };
    var ov = D.createElement('div'); ov.id = 'gc-mo'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', mode === 'list' ? 'Material list' : 'Order materials');
    D.body.appendChild(ov); wire(ov); paint(); return ov;
  });
}
function items(){ var e = estById(V.id), last = s(obj(obj(V.defs).last)[s(e && e.pid)]); var l = finalList(e, V.defs); l.forEach(function(it){ if (V.mode !== 'order') return; if (s(V.d.sup[it.key])) it.supplierId = s(V.d.sup[it.key]); else if (!it.supplierId && last && vendorById(last)) { it.supplierId = last; it.fromLast = true; } }); return l; }
function paint(){
  var ov = D.getElementById('gc-mo'); if (!ov || !V) return;
  var e = estById(V.id), p = proj(e && e.pid), L = obj(S.lists[V.id]), O = obj(S.orders[V.id]), list = items(), addr = jobAddr(p, e);
  var pmU = userByName(p && p.pm) || userByName(e && e.pm), isList = V.mode === 'list';
  var h = '<div class="bx"><div class="hd"><button type="button" class="lk" data-a="close">‹ Back</button><h3>' + (isList ? '🧱 Material list' : '📦 Order materials') + ' — ' + esc(street(addr) || s(e && e.name) || 'Estimate') + '</h3><button type="button" class="lk" data-a="close" aria-label="Close">✕</button></div>';
  h += '<div class="m">' + esc(s(e && e.name)) + (p ? ' · Job ' + esc(s(p.name)) + (s(p.autoPO || p.po) ? ' · PO ' + esc(s(p.autoPO || p.po)) : ' · a PO is made when you draft') : ' · no job linked yet') + ' · ' + (isSigned(e) ? '✅ ' + esc(s(e.status) || 'won') : esc(s(e && e.status) || 'draft')) + '</div>';
  if (!isList && paused()) h += '<div class="warn">⏸ Data-entry mode is on — e-mails to suppliers will not go out until it is turned off.</div>';
  if (isList) h += '<div class="m" style="margin-top:6px">The estimate\'s material lines (labor and subs are left out); the same item is one line. Add what the estimate does not price, a supplier and notes. Saved on the job\'s documents for staff.</div>' +
    '<label class="ck" style="margin-top:6px"><input type="checkbox" data-f="cust"' + (L.showCustomer === true ? ' checked' : '') + '> Show material list to the customer <span class="m">(item, qty, unit on the proposal / PDF — off by default)</span></label>';
  else h += '<div class="row"><label class="ck"><input type="radio" name="gcmo-k" value="quote"' + (V.d.kind !== 'order' ? ' checked' : '') + '> Ask for a quote</label><label class="ck"><input type="radio" name="gcmo-k" value="order"' + (V.d.kind === 'order' ? ' checked' : '') + '> Place an order</label>' +
    '<label class="ck"><input type="checkbox" data-f="incl"' + (V.d.inclPrice ? ' checked' : '') + '> Include our expected price</label></div>';
  h += '<div class="sec"><b>' + (list.length ? list.length + ' material' + (list.length === 1 ? '' : 's') : 'No material lines yet') + '</b>';
  list.forEach(function(it){
    var on = isList ? !it.removed : (V.d.on[it.key] !== false && !it.removed), q = !isList && V.d.qty[it.key] != null && V.d.qty[it.key] !== '' ? V.d.qty[it.key] : it.qty, ord = obj(obj(O.ordered)[it.key]);
    if (!isList && it.removed) return;
    h += '<div class="ln' + (on ? '' : ' off') + '" data-k="' + esc(it.key) + '">' +
      (isList ? '' : '<input type="checkbox" data-f="on" aria-label="Include"' + (on ? ' checked' : '') + '>') +
      '<span class="nm">' + esc(it.name) + '<small>' + (it.extra ? 'added here' : 'from the estimate') + (it.fromDefault ? ' · your usual supplier' : '') + (it.fromLast ? ' · last used on this job' : '') + (ord.at ? ' · ✓ ordered ' + esc(fmtShort(ord.at)) : '') + '</small></span>' +
      '<input type="number" inputmode="decimal" step="any" min="0" class="q" data-f="qty" aria-label="Qty" value="' + esc(qtyTxt(q)) + '"><span class="m">' + esc(it.unit) + '</span>' +
      '<select class="sup" data-f="sup" aria-label="Supplier">' + supOptions(it.supplierId) + '</select>' +
      (it.supplierId ? '<button type="button" class="b s" data-a="mydef" title="Use this supplier for this material from now on (just for you)">⭐ My default</button>' : '') +
      (isList ? '<button type="button" class="b s" data-a="rm">' + (it.removed ? 'Put back' : (it.extra ? 'Remove' : 'Leave off')) + '</button><input type="text" class="nt" data-f="notes" placeholder="Notes (color, size, brand…)" value="' + esc(it.notes) + '">' : '') +
      (V.newFor === it.key ? '<div class="new"><input type="text" data-n="name" placeholder="Supplier name" value="' + esc(V.nw.name) + '"><input type="email" data-n="email" placeholder="E-mail" value="' + esc(V.nw.email) + '"><input type="tel" data-n="phone" placeholder="Phone (optional)" value="' + esc(V.nw.phone) + '"><button type="button" class="b g s" data-a="newsave">Add supplier</button><button type="button" class="b s" data-a="newx">Cancel</button></div>' : '') +
      '</div>';
  });
  if (isList) h += '<div class="row" style="margin-top:8px"><input type="text" data-x="name" placeholder="Add a material (e.g. 2x4x8 stud)" style="flex:1 1 200px" value="' + esc(V.add.name) + '"><input type="number" inputmode="decimal" step="any" min="0" data-x="qty" placeholder="Qty" class="q" value="' + esc(V.add.qty) + '"><input type="text" data-x="unit" placeholder="Unit" style="width:80px" value="' + esc(V.add.unit) + '"><button type="button" class="b" data-a="add">＋ Add</button></div>';
  else {
    var last = s(obj(obj(V.defs).last)[s(p && p.id)]);
    if (list.some(function(it){ return !it.supplierId && !it.removed; })) h += '<div class="row"><span class="m">Lines without a supplier →</span><select class="sup" data-f="all">' + supOptions(last) + '</select><button type="button" class="b s" data-a="all">Use for all</button></div>';
  }
  h += '</div>';
  if (!isList) {
    h += '<div class="sec"><b>Delivery</b><div class="row"><label class="m" style="flex:1 1 150px">Needed by<br><input type="date" data-f="date" value="' + esc(V.d.date) + '" style="width:100%"></label>' +
      '<div class="m" style="flex:2 1 220px">Deliver to<br><b style="color:#0f172a">' + esc(addr || 'no address on the job') + '</b><br>Site contact: <b style="color:#0f172a">' + esc(pmU ? s(pmU.name) + (phoneOf(pmU) ? ', ' + phoneOf(pmU) : '') : myName()) + '</b></div></div>' +
      '<input type="text" data-f="drop" placeholder="Drop-off instructions (e.g. driveway, call 30 min ahead)" value="' + esc(V.d.drop) + '" style="width:100%;margin:4px 0">' +
      '<textarea data-f="note" rows="2" placeholder="Note to the supplier (optional)" style="width:100%">' + esc(V.d.note) + '</textarea></div>';
    var g = {}, order = [];
    list.forEach(function(it){ if (it.removed || V.d.on[it.key] === false) return; var k = s(it.supplierId) || '_none'; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(it); });
    h += '<div class="sec"><b>E-mails to suppliers</b><div class="m">One e-mail per supplier. "✉️ Draft e-mail" opens it ready in your e-mail box — nothing goes out until you press Send there.</div>';
    order.filter(function(k){ return k !== '_none'; }).forEach(function(k){
      var v = vendorById(k), m = v ? emailFor(V.id, k, V.d) : null;
      h += '<div class="grp" data-g="' + esc(k) + '"><div class="t">' + esc(vName(v)) + ' · ' + g[k].length + ' item' + (g[k].length === 1 ? '' : 's') + '</div>' +
        (s(v && v.email) ? '<div class="m">' + esc(low(v.email)) + '</div>' : '<div class="row"><span class="err">No e-mail for ' + esc(vName(v)) + ' — add it:</span><input type="email" data-n="gemail" placeholder="orders@supplier.com" style="flex:1 1 180px"><button type="button" class="b s g" data-a="gemail">Save e-mail</button></div>') +
        '<div class="row"><button type="button" class="b p" data-a="draft"' + (s(v && v.email) ? '' : ' disabled') + '>✉️ Draft e-mail</button><button type="button" class="b" data-a="ordered">✓ Mark ordered</button></div>' +
        (m ? '<details><summary class="m">Preview the e-mail</summary><pre>' + esc('To: ' + m.to + '\nSubject: ' + m.subject + '\n\n' + m.body) + '</pre></details>' : '') + '</div>';
    });
    if (g._none) h += '<div class="grp"><div class="t">No supplier yet · ' + g._none.length + ' item' + (g._none.length === 1 ? '' : 's') + '</div><div class="m">' + esc(g._none.map(function(it){ return it.name; }).join(', ')) + ' — pick a supplier on each line above.</div></div>';
    if (!order.length) h += '<div class="m">Tick at least one material.</div>';
    h += '</div>';
    var log = arr(O.log); if (log.length) h += '<div class="sec"><b>On this job</b>' + log.slice(-8).reverse().map(function(x){ return '<div class="m">' + esc(x.text) + '</div>'; }).join('') + '</div>';
  }
  h += '<div class="err" data-msg>' + esc(V.err) + '</div><div class="ok">' + esc(V.msg) + '</div>';
  h += '<div class="ft">' + (isList ? '<button type="button" class="b g" data-a="toorder">📦 Order materials</button>' : '<button type="button" class="b" data-a="tolist">🧱 Material list</button>') + '<button type="button" class="b" data-a="close">Done</button></div></div>';
  /* a repaint (after a save) keeps what is being typed and where */
  var ae = D.activeElement, fk = null;
  if (ae && ov.contains(ae) && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && !/^(checkbox|radio)$/.test(ae.type)) { var lnA = ae.closest('[data-k]'), grA = ae.closest('[data-g]'); fk = { k: lnA ? lnA.getAttribute('data-k') : '', g: grA ? grA.getAttribute('data-g') : '', a: ['data-f', 'data-x', 'data-n'].filter(function(x){ return ae.hasAttribute(x); }).map(function(x){ return '[' + x + '="' + ae.getAttribute(x) + '"]'; })[0] || '', v: ae.value, s: ae.selectionStart }; }
  ov.innerHTML = h;
  if (fk && fk.a) { try { var sc = (fk.k ? '.ln[data-k="' + fk.k.replace(/["\\]/g, '\\$&') + '"] ' : fk.g ? '.grp[data-g="' + fk.g.replace(/["\\]/g, '\\$&') + '"] ' : '') + fk.a, el = ov.querySelector(sc); if (el) { el.value = fk.v; el.focus(); try { if (fk.s != null) el.setSelectionRange(fk.s, fk.s); } catch (x) {} } } catch (x) {} }
}
var saveT = 0;
function saveDraftSoon(){ clearTimeout(saveT); var id = V && V.id, d = V && JSON.parse(JSON.stringify(V.d)); saveT = later(function(){ if (id) updOrder(id, function(O){ O.draft = d; }); }, 700); }
function setOver(key, patch){ var id = V.id; return updList(id, function(L){ L.over = obj(L.over); L.over[key] = Object.assign({}, obj(L.over[key]), patch); }).then(function(){ paint(); syncDoc(id); }); }
function pickSup(key, vid){
  var e = estById(V.id), it = finalList(e, V.defs).filter(function(x){ return x.key === key; })[0];
  if (V.mode === 'order') { V.d.sup[key] = vid; saveDraftSoon(); paint(); }
  var pr = V.mode === 'list' ? setOver(key, { supplierId: vid }) : Promise.resolve();
  if (it && vid) setDefault(myId(), it.name, vid, false).then(function(ch){ if (ch) { V && (V.msg = '⭐ ' + vName(vendorById(vid)) + ' is now your usual supplier for ' + it.name + '.'); paint(); } });
  return pr;
}
function wire(ov){
  ov.addEventListener('input', function(ev){ var t = ev.target; if (!V || !t.getAttribute) return; if (t.hasAttribute('data-x')) V.add[t.getAttribute('data-x')] = t.value; if (t.hasAttribute('data-n') && t.getAttribute('data-n') !== 'gemail') V.nw[t.getAttribute('data-n')] = t.value; });
  ov.addEventListener('click', function(ev){
    var t = ev.target; if (t === ov) { close(); return; }
    var b = t.closest && t.closest('[data-a]'); if (!b || !V) return;
    var a = b.getAttribute('data-a'), ln = b.closest('[data-k]'), key = ln && ln.getAttribute('data-k'), gk = (b.closest('[data-g]') || { getAttribute: function(){ return ''; } }).getAttribute('data-g');
    V.err = ''; V.msg = '';
    if (a === 'close') return close();
    if (a === 'toorder') { V.mode = 'order'; paint(); return; }
    if (a === 'tolist') { V.mode = 'list'; paint(); return; }
    if (a === 'rm' && key) { var cur = finalList(estById(V.id), V.defs).filter(function(x){ return x.key === key; })[0];
      if (cur && cur.extra && !cur.removed) { updList(V.id, function(L){ L.extra = arr(L.extra).filter(function(x){ return (s(x.key) || keyOf(x.name, x.unit)) !== key; }); }).then(function(){ paint(); syncDoc(V && V.id); }); return; }
      setOver(key, { removed: !(cur && cur.removed) }); return; }
    if (a === 'mydef' && key) { var it = items().filter(function(x){ return x.key === key; })[0]; if (it && it.supplierId) setDefault(myId(), it.name, it.supplierId, true).then(function(){ V.msg = '⭐ ' + vName(vendorById(it.supplierId)) + ' is your default for ' + it.name + '.'; paint(); }); return; }
    if (a === 'newx') { V.newFor = ''; V.nw = {}; paint(); return; }
    if (a === 'newsave' && key) { var q = function(n){ var x = ln.querySelector('[data-n="' + n + '"]'); return x ? x.value : ''; };
      addSupplier({ name: q('name'), email: q('email'), phone: q('phone') }).then(function(v){ V.newFor = ''; V.nw = {}; V.msg = '✓ ' + vName(v) + ' is on the Vendors list.'; return pickSup(key, s(v.id)); }, function(er){ V.err = er.message; paint(); }); return; }
    if (a === 'add') { var nm = s((ov.querySelector('[data-x="name"]') || {}).value || V.add.name), qt = num((ov.querySelector('[data-x="qty"]') || {}).value || V.add.qty) || 1, un = s((ov.querySelector('[data-x="unit"]') || {}).value || V.add.unit) || 'ea'; V.add = {};
      if (!nm) { V.err = 'Type the material.'; paint(); return; }
      updList(V.id, function(L){ L.extra = arr(L.extra).filter(function(x){ return (s(x.key) || keyOf(x.name, x.unit)) !== keyOf(nm, un); }).concat([{ key: keyOf(nm, un), name: nm, qty: qt, unit: un, at: nowIso(), by: myName() }]); }).then(function(){ paint(); syncDoc(V && V.id); }); return; }
    if (a === 'all') { var sv = s((ov.querySelector('[data-f="all"]') || {}).value); if (!sv || sv === '__new') { V.err = 'Pick a supplier.'; paint(); return; }
      items().forEach(function(x){ if (!x.supplierId && !x.removed) V.d.sup[x.key] = sv; }); saveDraftSoon(); paint(); return; }
    if (a === 'gemail' && gk) { var em = s((b.parentNode.querySelector('[data-n="gemail"]') || {}).value), v0 = vendorById(gk);
      addSupplier({ name: vName(v0), email: em }).then(function(){ V.msg = '✓ E-mail saved for ' + vName(v0) + '.'; paint(); }, function(er){ V.err = er.message; paint(); }); return; }
    if (a === 'draft' && gk) { b.disabled = true; var d0 = JSON.parse(JSON.stringify(V.d));
      draft(V.id, gk, Object.assign({}, d0, { draft: d0 })).then(function(r){ if (!V) return; V.msg = r.compose ? '✉️ The e-mail to ' + vName(r.email.vendor) + ' is open — check it and press Send.' : '✉️ Opened in Gmail — check it and press Send.'; paint(); }, function(er){ if (!V) return; V.err = er.message; paint(); }); return; }
    if (a === 'ordered' && gk) { var keys = items().filter(function(x){ return s(x.supplierId) === gk && !x.removed && V.d.on[x.key] !== false; }).map(function(x){ return x.key; }), at = nowIso(), v1 = vendorById(gk);
      updOrder(V.id, function(O){ O.ordered = obj(O.ordered); keys.forEach(function(k){ O.ordered[k] = { at: at, supplierId: gk, by: myName() }; }); O.log = arr(O.log).concat([{ id: uid('mo_'), at: at, supplierId: gk, supplier: vName(v1), kind: 'ordered', items: keys.length, by: myName(), text: '✓ ' + keys.length + ' material' + (keys.length === 1 ? '' : 's') + ' marked ordered from ' + vName(v1) + ' on ' + fmtShort(at) + ' by ' + myName() }]).slice(-100); })
        .then(function(){ if (V) { V.msg = '✓ Marked ordered.'; paint(); } }); return; }
  });
  ov.addEventListener('change', function(ev){
    var t = ev.target, f = t.getAttribute('data-f'), ln = t.closest('[data-k]'), key = ln && ln.getAttribute('data-k'); if (!V) return;
    if (t.name === 'gcmo-k') { V.d.kind = t.value; saveDraftSoon(); paint(); return; }
    if (f === 'cust') { var on = !!t.checked, id = V.id; updList(id, function(L){ L.showCustomer = on; }).then(function(){ if (V) { V.msg = on ? 'The customer\'s proposal shows the material list.' : 'The material list stays staff-only.'; paint(); } }); return; }
    if (f === 'incl') { V.d.inclPrice = !!t.checked; saveDraftSoon(); paint(); return; }
    if (f === 'on' && key) { V.d.on[key] = !!t.checked; saveDraftSoon(); paint(); return; }
    if (f === 'qty' && key) { if (V.mode === 'list') setOver(key, { qty: num(t.value) }); else { V.d.qty[key] = num(t.value); saveDraftSoon(); paint(); } return; }
    if (f === 'notes' && key) { setOver(key, { notes: s(t.value).slice(0, 300) }); return; }
    if (f === 'sup' && key) { if (t.value === '__new') { V.newFor = key; paint(); return; } pickSup(key, s(t.value)); return; }
    if (f === 'date' || f === 'drop' || f === 'note') { V.d[f] = s(t.value); saveDraftSoon(); if (f === 'date') paint(); return; }
  });
}

/* ── where the buttons go: the job's Estimates tab (each estimate's row) and the builder's bar ── */
function slotFor(e, p){
  if (!e || !canUse()) return false;
  if (isSigned(e)) return true;
  return jobWon(p) && (s(p.estimateId) === s(e.id) || s(p._lastEstId) === s(e.id));
}
function paintSlots(){
  Array.prototype.forEach.call(D.querySelectorAll('.gcep-slot[data-est]'), function(el){
    var id = el.getAttribute('data-est'), e = estById(id), p = proj(el.getAttribute('data-pid') || (e && e.pid)), have = el.querySelector('.gc-mo-slot');
    var show = slotFor(e, p) && (merged(e).length > 0 || arr(obj(S.lists[s(id)]).extra).length > 0);
    if (!show) { if (have) have.remove(); return; }
    var log = arr(obj(S.orders[s(id)]).log).filter(function(x){ return x.kind !== 'ordered'; }).slice(-1)[0];
    var h = '<button type="button" data-mo-act="order">📦 Order materials</button>' + (log ? '<span class="m">' + esc('Materials requested from ' + s(log.supplier) + ' on ' + fmtShort(log.at)) + '</span>' : '');
    if (have && have.__h === h) return;
    css(); if (!have) { have = D.createElement('span'); have.className = 'gc-mo-slot'; el.appendChild(have); }
    have.__h = h; have.innerHTML = h;
    have.onclick = function(ev){ ev.stopPropagation(); ev.preventDefault(); var b = ev.target.closest('[data-mo-act]'); if (b) open(id, 'order'); };
  });
}
function paintBar(){
  if (view() !== 'estbuilder' || !canUse()) return;
  var acts = D.getElementById('gc-est3-acts'); if (!acts || acts.querySelector('[data-mo]')) return;
  var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-mo', 'list'); b.textContent = '🧱 Materials'; b.title = 'The estimate\'s material list — suppliers, show to the customer, order';
  b.onclick = function(ev){ ev.stopPropagation(); var id = builderEstId(); if (!id || !estById(id)) { toast('The estimate saves by itself in a moment — then open 🧱 Materials.', true); return; } open(id, 'list'); };
  var more = acts.querySelector('[data-a="more"]'); if (more) acts.insertBefore(b, more); else acts.appendChild(b);
}
function route(){
  var m = /^#matorder=([^&]+)/.exec(s(W.location && W.location.hash)); if (!m) return;
  var id = decodeURIComponent(m[1]);
  if (!myEmail() || !estById(id)) return;   /* tried again on the next tick */
  if (S.routed === id && Date.now() - S.routedAt < 5000) return; S.routed = id; S.routedAt = Date.now();
  try { W.history.replaceState(null, '', W.location.pathname + W.location.search); } catch (e) {}
  open(id, 'order', { kind: 'order' });
}
var curSig = '';
function tick(){
  if (D.hidden || !myEmail()) return;
  try { wrapAll(); } catch (e) { warn(e); }
  try { paintSlots(); paintBar(); route(); } catch (e) { warn(e); }
  try { if (S.loaded && Date.now() - (S.scanAt || 0) > 5000) { S.scanAt = Date.now(); scan(); } } catch (e) { warn(e); }
  try { var id = view() === 'estbuilder' ? builderEstId() : ''; if (id && S.loaded) { var e = estById(id), sg = e ? JSON.stringify([e.pid, merged(e)]) : ''; if (sg && sg !== curSig) { curSig = sg; syncDoc(id); } } } catch (e) { warn(e); }
}
W.addEventListener('hashchange', function(){ try { route(); } catch (e) { warn(e); } });
every(tick, 1500);
D.addEventListener('visibilitychange', function(){ if (!D.hidden && myEmail() && canUse() && Date.now() - (S.reAt || 0) > 600000) { S.reAt = Date.now(); load(true).then(scan); } });   /* no repeating cloud reads: fresh lists when the CRM comes back to the front (at most every 10 min); the win check itself runs on local estimates */
later(function(){ if (myEmail()) load(true).then(function(){ scan(); tick(); }); }, 3000);
later(function(){ if (myEmail() && canUse()) load(true).then(scan); }, 20000);

W._gcMatOrder = { est: estById, materials: function(id){ return merged(estById(id)); }, list: function(id, uidOf){ return finalList(estById(id), S.defs[s(uidOf) || myId()]); },
  openList: function(id){ return open(id, 'list'); }, openOrder: function(id, o){ return open(id, 'order', o); }, close: close,
  emailFor: emailFor, draft: draft, addSupplier: addSupplier, setDefault: setDefault, defaultsOf: defsOf, onWin: onWin, scan: scan, section: section, syncDoc: syncDoc,
  canUse: canUse, load: load, isSigned: isSigned, state: function(){ return { loaded: S.loaded, lists: S.lists, orders: S.orders, defs: S.defs, log: S.log.slice(-20), open: V ? { id: V.id, mode: V.mode, d: V.d } : null }; } };
try { console.log('[GC] 📦 Order materials from the estimate + 🧱 material list (patch MATORDER) — _gcMatOrder.state()'); } catch (e) {}
} catch (err) { try { console.warn('[GC MATORDER] not started', err); } catch (x) {} }
})(window);
