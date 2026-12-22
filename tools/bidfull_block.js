/* __GC_PATCH_BIDFULL__ — everything a bid invitation gives, on the lead (owner 12/11: "I don't want to have to look up any
   information from these bids. All info that is given I should have in my system when we get the lead, all of it").
   tools/patch_BIDFULL.py puts this after the page's copy of netlify/functions/_lib/bidfit.js (window._gcBidFitCore — the same
   fit score the server routes with).
   - 📋 Bid info: ONE panel on the bid lead (Lead Inbox detail, the Leads drawer) and its bid job (Job → Details): Project ·
     Trades · Dates · Requirements · Documents · Original e-mail · Changes · 🎯 Fit. Empty fields are hidden; each field says where
     it was found (E-mail, <file> p.N, Link: <file> p.N); a missing due date / job-site address / scope says "not in the invite".
   - Plan-site links (BuildingConnected, PlanHub, Bonfire, Ion Wave, OpenGov, Central Bidding, plan rooms …): ONLY the Admin
     role (the sign-in's role — never a name) gets "🔐 Docs need site login: <site>" and a one-tap Open (the link is fetched from
     the server on the tap). Everyone else: "🔐 Docs on <site> — ask an admin", no link. The Lead Inbox import takes those links
     out of the shared lead for every role (the server keeps them; Admins open them from here). Never a password, never a log-in.
   - 🎯 Fit score 0–100 with ✓ / ✗ / ? reasons on every bid lead ("Scored as sub" / "Scored as prime"); 📐 Bids sorts by it,
     then the due date. The score never hides a bid. BuildingConnected under the minimum → archived "Not a fit" by the server:
     🗃 Not a fit in 📐 Bids lists them (searchable) with a one-tap ↩ Restore.
   - ⚙ Admin settings → 🎯 Bid fit profile (Admins only): As a sub / As prime tabs; gc_kv "gc_bid_fit_profile" (admin-written,
     docs/bidfit.sql), read first and written with a compare-and-swap; scores recompute on save and the server re-scores too.
   No pop-ups, no new cloud timers (the cloud is read once at start, when the section opens, and on a tap).
   Console: _gcBidFull.state() */
(function(W, D){
'use strict';
if (W.__GC_PATCH_BIDFULL__) return; W.__GC_PATCH_BIDFULL__ = true;
var F = W._gcBidFitCore; if (!F) { try { console.warn('[GC BIDFULL] bidfit.js missing'); } catch (e) {} return; }
var SITES = /*SITES*/[]/*SITES*/;
var later = (function(){ var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout; return function(f, ms){ return ST.call(W, f, ms || 0); }; })();
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clone(o){ return o == null ? o : JSON.parse(JSON.stringify(o)); }
function warn(e){ try { console.warn('[GC BIDFULL]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function toast(m){ try { if (typeof W.gcToast === 'function') return W.gcToast(m); if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} var t = D.getElementById('gcbf-toast'); if (!t) { t = D.createElement('div'); t.id = 'gcbf-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#1f2937;color:#fff;padding:9px 14px;border-radius:9px;font:600 13px Inter,Arial,sans-serif;z-index:100200;max-width:90vw'; D.body.appendChild(t); } t.textContent = m; t.style.display = 'block'; later(function(){ t.style.display = 'none'; }, 3500); }

/* ── plan-site links (the server's list, word for word) ── */
var RE = SITES.map(function(x){ return [new RegExp(x.re, x.fl), x.name]; });
var URL_RE = /https?:\/\/[^\s<>"'`)\]]+/gi;
function hostOf(u){ try { return low(new URL(u).hostname); } catch (e) { return ''; } }
function siteOf(u){ var h = hostOf(u); if (!h) return ''; for (var i = 0; i < RE.length; i++) if (RE[i][0].test(h)) return RE[i][1]; return ''; }
function scrub(v, d){
  d = d || 0; if (d > 14) return v;
  if (typeof v === 'string') return v.indexOf('http') < 0 ? v : v.replace(URL_RE, function(u){ return siteOf(u.replace(/[).,;]+$/, '')) ? '' : u; });
  if (Array.isArray(v)) return v.filter(function(x){ return !(x && typeof x === 'object' && !Array.isArray(x) && typeof x.url === 'string' && siteOf(x.url)); }).map(function(x){ return scrub(x, d + 1); });
  if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function(k){ o[k] = scrub(v[k], d + 1); }); return o; }
  return v;
}

/* ── who: an Admin by the sign-in's role (the server's word) — never a name ── */
function isAdmin(){
  try { var a = W.__GC_SEC2 && W.__GC_SEC2.access && W.__GC_SEC2.access(); if (a && a.known) return !!a.admin; } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  return false;
}
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function fnHdr(){ var h = { 'Content-Type': 'application/json' }; try { var tk = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (tk) h.Authorization = 'Bearer ' + tk; } catch (e) {} return h; }
function fn(q, body){ return W.fetch('/.netlify/functions/bid-inbox?' + q, body ? { method: 'POST', headers: fnHdr(), body: JSON.stringify(body), cache: 'no-store' } : { headers: fnHdr(), cache: 'no-store' })
  .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: t.slice(0, 160) }; } j.__status = r.status; return j; }); }, function(e){ return { error: 'Cannot reach the server', __status: 0 }; }); }

/* ── the cloud rows (the ROLEADMIN / SUBGROUPS pattern) ── */
function creds(){ var u = '', k = ''; try { u = s(localStorage.getItem('grayco_sb_url')); k = s(localStorage.getItem('grayco_sb_key')); } catch (e) {} return { u: (u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: k }; }
function hdr(c, extra){ var h = { 'Content-Type': 'application/json' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; } return Object.assign(h, extra || {}); }
function readRow(key){
  var c = creds();
  try {
    var sig = typeof AbortController === 'function' ? new AbortController().signal : undefined;
    return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value,updated_at', { headers: hdr(c), cache: 'no-store', signal: sig })
      .then(function(r){ if (!r || !r.ok) return { ok: false }; return r.json().then(function(rows){
        if (!Array.isArray(rows)) return { ok: false };
        if (!rows.length) return { ok: true, exists: false, value: null, at: '' };
        var v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return { ok: false }; } }
        return { ok: true, exists: true, value: v, at: s(rows[0].updated_at) };
      }); }).catch(function(){ return { ok: false }; });
  } catch (e) { return Promise.resolve({ ok: false }); }
}
function writeRow(key, doc, base){
  var c = creds(), at = new Date().toISOString();
  function rep(r){ if (!r) return false; if (!r.ok) return r.status === 409 ? 'conflict' : false;
    return r.text().then(function(t){ var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; } return Array.isArray(j) && !j.length ? 'conflict' : true; }, function(){ return true; }); }
  function upsert(){ return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, { Prefer: 'resolution=merge-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: doc, updated_at: at }), cache: 'no-store' }).then(rep, function(){ return false; }); }
  try {
    if (!base.exists) return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, { Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: doc, updated_at: at }), cache: 'no-store' }).then(rep, function(){ return false; });
    var u = c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + (base.at ? '&updated_at=eq.' + encodeURIComponent(base.at) : '');
    return W.fetch(u, { method: 'PATCH', headers: hdr(c, { Prefer: 'return=representation' }), body: JSON.stringify({ value: doc, updated_at: at }), cache: 'no-store' })
      .then(function(r){ if (r && !r.ok && r.status === 400) return upsert(); return rep(r); }, function(){ return false; });
  } catch (e) { return Promise.resolve(false); }
}

/* ── the 🎯 profile + what the score reads ── */
var KEY = F.KEY, LSK = 'gc_bid_fit_profile_seen';
var ST = { doc: F.clean(null), loaded: false, at: 0, loading: null, ver: 1, comp: null, ed: null, tab: 'sub', msg: '', bad: false, saving: false, nf: { open: false, items: null, q: '', busy: false, msg: '' }, open: {}, memo: {} };
try { var seen = JSON.parse(localStorage.getItem(LSK) || 'null'); if (seen && typeof seen === 'object') ST.doc = F.clean(seen); } catch (e) {}
function keep(){ try { localStorage.setItem(LSK, JSON.stringify(ST.doc)); } catch (e) {} }
function load(force){
  if (ST.loading) return ST.loading;
  if (!force && ST.loaded && Date.now() - ST.at < 60000) return Promise.resolve(ST.doc);
  ST.loading = Promise.all([readRow(KEY), ST.comp ? Promise.resolve(null) : readRow('companyCompliance')]).then(function(rr){
    ST.loading = null; var r = rr[0], c = rr[1];
    if (c && c.ok && c.value) ST.comp = c.value;
    if (!r.ok) { ST.msg = 'Could not load the 🎯 Bid fit profile — the scores use the last copy'; return ST.doc; }
    var nd = F.clean(r.value); if (JSON.stringify(nd) !== JSON.stringify(ST.doc)) { ST.doc = nd; bump(); }
    ST.loaded = true; ST.at = Date.now(); keep(); return ST.doc;
  }, function(e){ ST.loading = null; warn(e); return ST.doc; });
  return ST.loading;
}
function bump(){ ST.ver++; ST.memo = {}; try { if (W._gcLeadsHub && W._gcLeadsHub.redraw) W._gcLeadsHub.redraw(); } catch (e) {} }
function allLeads(){ var a = arr(crm().leads); try { var k = W._gcLeadsHubKit && W._gcLeadsHubKit.all && W._gcLeadsHubKit.all(); if (arr(k).length) a = arr(k).concat(a); } catch (e) {} return a; }
function compNow(){ if (ST.comp) return ST.comp; try { var v = JSON.parse(localStorage.getItem('companyCompliance') || 'null'); if (v) return v; } catch (e) {} return crm().companyCompliance || null; }
var CTX = { key: '', v: null };
function ctx(){
  var L = arr(crm().leads), I = arr(crm().invoices || crm().invs), key = [ST.ver, L.length, I.length, !!ST.comp, Math.floor(Date.now() / 600000)].join('|');
  if (CTX.key === key && CTX.v) return CTX.v;
  CTX.v = F.ctxFrom({ leads: L, invoices: I, compliance: compNow(), profile: ST.doc, now: Date.now() }); CTX.key = key; return CTX.v;
}
function isBid(l){ try { if (W._gcLeadsHub && W._gcLeadsHub.isBid && W._gcLeadsHub.isBid(l)) return true; } catch (e) {} try { if (W._gcBidRole && W._gcBidRole.isBid(l)) return true; } catch (e) {} return !!(l && (l.bidFull || s(l.inboxId) || s(l.bidDue) || /commercial|government|industrial/i.test(s(l.leadKind) + ' ' + s(l.type)))); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : NaN; var t = s(v).replace(/[$,\s]/g, ''); return /^\d+(\.\d+)?$/.test(t) ? +t : NaN; }
function fv(l, k){ var f = l && l.bidFull && l.bidFull.f; return f && f[k] ? f[k].v : undefined; }
/* a lead → what the score reads (the server's fitInput, from the lead's own fields) */
function bidOf(l){
  var bf = l.bidFull || {}, ev = fv(l, 'estValue'), bb = s(fv(l, 'bidBond')), pw = fv(l, 'prevailingWage');
  var val = ev && isFinite(+ev.n) ? +ev.n : num(l.estValue != null && l.estValue !== '' ? l.estValue : (l.value != null && l.value !== '' ? l.value : l.budget));
  var mi = bf.geo && isFinite(+bf.geo.miles) && bf.geo.miles !== null ? +bf.geo.miles : (isFinite(+l.distanceMi) && l.distanceMi !== '' && l.distanceMi != null ? +l.distanceMi : null);
  return { source: [s(l.source), arr(l.sources).join(' ')].join(' '), platform: [s(bf.platformId), arr(bf.login).map(function(x){ return x.site; }).join(' ')].join(' '), url: arr(l.plansLinks).map(function(x){ return s(x && x.url); }).join(' '),
    value: isFinite(val) && val > 0 ? val : null, trades: arr(fv(l, 'trades')).length ? fv(l, 'trades') : arr(l.trades), csi: arr(fv(l, 'csi')), state: s(l.state), miles: mi, due: s(l.bidDue),
    gc: s(l.gc || l.dueToCompany) || s(fv(l, 'gcCompany')), owner: s(l.owner) || s(fv(l, 'owner')), title: s(l.name || l.title), text: [s(l.scope), s(fv(l, 'scope')), s(l.name || l.title), s(l.owner)].join(' '), bidRole: s(l.bidRole),
    bidBondPct: (/^(\d+(?:\.\d+)?)%/.exec(bb) || [])[1], ppBond: !!fv(l, 'ppBond'), prevailingWage: !!pw && !/^no/i.test(s(pw)) };
}
function fitOf(l){
  if (!l || !isBid(l)) return null;
  var k = s(l.id) + '|' + ST.ver + '|' + s(l.updatedAt || l.inboxRev) + '|' + s(l.bidDue) + '|' + s(l.estValue);
  var m = ST.memo[s(l.id)]; if (m && m.k === k) return m.v;
  var v = null; try { v = F.score(bidOf(l), ctx()); } catch (e) { warn(e); v = null; }
  ST.memo[s(l.id)] = { k: k, v: v }; return v;
}
function dueMs(l){ var t = Date.parse(s(l && l.bidDue)); return isFinite(t) ? t : Infinity; }
/* 📐 Bids: the fit score (highest first), then the bid due (soonest first) */
function cmp(a, b){
  var fa = fitOf(a), fb = fitOf(b), x = fa && fa.score != null ? fa.score : -1, y = fb && fb.score != null ? fb.score : -1;
  if (x !== y) return y - x;
  var da = dueMs(a), db = dueMs(b); if (da !== db) return da < db ? -1 : 1;
  return 0;
}
function tone(n){ return n == null ? 'mid' : n >= 70 ? 'ok' : n >= 40 ? 'mid' : 'low'; }
function sc(f){ return f.score == null ? '?' : f.score; }
function chip(l){
  var f = fitOf(l); if (!f) return '';
  var sz = l.bidFull && l.bidFull.sizeUnknown ? ' <span class="gcbf-chip mid" title="BuildingConnected: no project value in the invite">size unknown — check</span>' : '';
  return ' <span class="gcbf-chip ' + tone(f.score) + '" title="' + esc('🎯 Fit ' + sc(f) + ' — ' + f.label + (f.avoidGc ? ' · GC on avoid list' : '')) + '">🎯 ' + sc(f) + '</span>' + sz;
}

/* ── the Lead Inbox import (index.html, before stamp(l)): what the invitation gave → the lead; plan-site links out of the shared lead ── */
function fromItem(l, it, prev){
  if (!l || !it) return;
  if (it.bidFull && typeof it.bidFull === 'object') {
    var bf = scrub(clone(it.bidFull));
    bf.login = arr(it.bidFull.login).map(function(x){ var o = { site: s(x.site), what: s(x.what) }, r = x.room; if (r && typeof r === 'object') o.room = { key: s(r.key), name: s(r.name), saved: !!r.saved, linkOnly: !!r.linkOnly }; return o; });   /* + its ⚙ 📐 Plan rooms entry (never the login) */
    if (bf.f) { delete bf.f.submitLink; Object.keys(bf.f).forEach(function(k){ var x = bf.f[k]; if (x && typeof x.text === 'string') x.text = x.text.slice(0, 300); }); }
    delete bf.pdfRead; delete bf.route;
    if (bf.email) { bf.email.body = s(bf.email.body).slice(0, 2500); }
    l.bidFull = bf;
    var red = s(bf.email && bf.email.ref);
    if (red) l.rawEmailRef = red; else if (bf.login.length) l.rawEmailRef = '';
    l.emails = arr(l.emails).map(function(e){ var src = arr(it.emails).filter(function(m){ return m && s(m.subject) === s(e.subject) && s(m.date) === s(e.date); })[0] || {}; return Object.assign({}, e, { rawRef: s(src.redRef) || (bf.login.length ? '' : s(e.rawRef)) }); });
    if (bf.geo && isFinite(+bf.geo.lat) && !(l.lat || l.geoLat)) { l.geoLat = +bf.geo.lat; l.geoLng = +bf.geo.lng; }
  }
  var c = scrub(l); Object.keys(c).forEach(function(k){ l[k] = c[k]; });
}

/* ── the 📋 Bid info panel ── */
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDay(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); if (!m) return ''; var dt = new Date(+m[1], +m[2] - 1, +m[3]); return DAYS[dt.getDay()] + ' ' + MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1]; }
function fmtTime(t){ var m = /^(\d{1,2}):(\d{2})/.exec(s(t)); if (!m) return ''; var h = +m[1], ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; }
function fmtDate(v){
  if (!v) return '';
  if (typeof v === 'string') return fmtDay(v) ? fmtDay(v) + (fmtTime(v.slice(11)) ? ' · ' + fmtTime(v.slice(11)) : '') : v;
  var d = fmtDay(v.date || v.at), t = fmtTime(v.time || s(v.at).slice(11));
  if (!d) return s(v.written);
  return d + (t ? ' · ' + t + (v.tz ? ' ' + v.tz : '') : '') + (v.tz && !t ? '' : '');
}
function money(n){ n = +n; return isFinite(n) && n > 0 ? '$' + Math.round(n).toLocaleString('en-US') : ''; }
function kb(n){ n = +n || 0; return n >= 1048576 ? (Math.round(n / 104857.6) / 10) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n ? n + ' B' : ''; }
var LBL = { projectName: 'Project', projectNumber: 'Solicitation / project #', platformId: 'Platform project id', platformRef: 'Platform reference', owner: 'Owner / agency', gcCompany: 'GC', gcContact: 'GC contact', gcEmail: 'GC e-mail', gcPhone: 'GC phone',
  address: 'Job site', scope: 'Description / scope', trades: 'Trades', csi: 'CSI divisions', bidDue: 'Bid due', rfiDue: 'RFI / questions due', preBid: 'Pre-bid meeting', siteVisit: 'Site visit', addenda: 'Addenda', start: 'Project start',
  completion: 'Completion', award: 'Award', bidBond: 'Bid bond', ppBond: 'Performance / payment bond', insurance: 'Insurance', prevailingWage: 'Prevailing wage', dbe: 'DBE / MBE / WBE', licensing: 'Licensing', submitMethod: 'How to submit',
  submitAddress: 'Submit to', estValue: 'Estimated value / budget' };
var GROUPS = [['🏗 Project', ['projectName', 'projectNumber', 'platformId', 'platformRef', 'owner', 'gcCompany', 'gcContact', 'gcEmail', 'gcPhone', 'address', 'scope']], ['🧰 Trades', ['trades', 'csi']],
  ['📅 Dates', ['bidDue', 'rfiDue', 'preBid', 'siteVisit', 'addenda', 'start', 'completion', 'award']], ['📑 Requirements', ['bidBond', 'ppBond', 'insurance', 'prevailingWage', 'dbe', 'licensing', 'submitMethod', 'submitAddress', 'estValue']]];
var MUST = { bidDue: 1, address: 1, scope: 1 };
function valHtml(k, v, l){
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (k === 'trades' || k === 'csi') return arr(v).map(function(x){ return '<span class="gcbf-tag">' + esc(x) + '</span>'; }).join(' ');
  if (k === 'insurance' || k === 'licensing') return arr(v).map(function(x){ return '<div>' + esc(x) + '</div>'; }).join('');
  if (k === 'addenda') return arr(v).map(function(a){ return '<div>' + (a.n ? 'No. ' + esc(a.n) + ' · ' : '') + esc(fmtDay(a.date) || a.date || '') + (a.text ? ' <span class="gcbf-mute">— ' + esc(s(a.text).slice(0, 140)) + '</span>' : '') + '</div>'; }).join('');
  if (k === 'preBid' || k === 'siteVisit') { if (typeof v !== 'object') return esc(v); var p = fmtDate(v.at ? { date: s(v.at).slice(0, 10), time: s(v.at).slice(11, 16), tz: v.tz } : v);
    return esc(p || s(v.written)) + (v.place ? '<div>📍 ' + esc(v.place) + '</div>' : '') + (v.mandatory === true ? ' <b class="gcbf-bad">Mandatory</b>' : v.mandatory === false ? ' <span class="gcbf-mute">Not mandatory</span>' : ''); }
  if (k === 'estValue') return typeof v === 'object' ? esc(money(v.n) + (v.hi ? ' – ' + money(v.hi) : '') || v.written) + (v.written && money(v.n) ? ' <span class="gcbf-mute">(“' + esc(s(v.written).slice(0, 80)) + '”)</span>' : '') : esc(v);
  if (k === 'address') { var mi = l && l.bidFull && l.bidFull.geo && l.bidFull.geo.miles != null ? ' <span class="gcbf-mute">· ' + esc(l.bidFull.geo.miles) + ' mi from the office</span>' : ''; return esc(v) + mi; }
  if (k === 'platformId') return esc(s(v).replace(':', ' project '));
  if (typeof v === 'object') return esc(fmtDate(v) || v.written || '');
  return esc(v);
}
function row(label, html, src, cls){ return '<div class="gcbf-row' + (cls ? ' ' + cls : '') + '"><div class="k">' + esc(label) + '</div><div class="v">' + html + (src ? ' <span class="gcbf-src" title="Where it was found">' + esc(src) + '</span>' : '') + '</div></div>'; }
function fallback(l, k){
  if (k === 'bidDue' && s(l.bidDue)) return { v: s(l.bidDue), src: 'Lead' };
  if (k === 'address' && s(l.address)) return { v: [s(l.address), s(l.city), [s(l.state), s(l.zip)].join(' ').trim()].filter(Boolean).join(', '), src: 'Lead' };
  if (k === 'scope' && s(l.scope)) return { v: s(l.scope), src: 'Lead' };
  if (k === 'projectName' && s(l.name || l.title)) return null;
  if (k === 'trades' && arr(l.trades).length) return { v: arr(l.trades), src: 'Lead' };
  if (k === 'owner' && s(l.owner)) return { v: s(l.owner), src: 'Lead' };
  if (k === 'gcCompany' && s(l.gc)) return { v: s(l.gc), src: 'Lead' };
  if (k === 'projectNumber' && s(l.bidNumber)) return { v: s(l.bidNumber), src: 'Lead' };
  if (k === 'rfiDue' && s(l.questionsDue)) return { v: s(l.questionsDue), src: 'Lead' };
  return null;
}
function fitHtml(f){
  if (!f) return '';
  var ic = function(r){ return r.ok === true ? '<b class="gcbf-ok">✓</b>' : r.ok === false ? '<b class="gcbf-bad">✗</b>' : '<b class="gcbf-mute">?</b>'; };
  return '<div class="gcbf-fit"><span class="gcbf-score ' + tone(f.score) + '">🎯 ' + sc(f) + '</span> <b>' + esc(f.label) + '</b>' + (f.roleWhy ? ' <span class="gcbf-mute">— ' + esc(f.roleWhy) + '</span>' : '')
    + (f.avoidGc ? '<div class="gcbf-bad">GC on avoid list (the bid is kept)</div>' : '')
    + '<ul>' + arr(f.reasons).map(function(r){ return '<li>' + ic(r) + ' ' + esc(s(r.text).replace(/^[✓✗?]\s+/, '')) + (r.ok === null && !r.neutral ? ' <span class="gcbf-mute">(unknown — not counted)</span>' : r.neutral ? ' <span class="gcbf-mute">(neutral — not counted)</span>' : '') + '</li>'; }).join('') + '</ul></div>';
}
function paneHtml(l){
  if (!l || !(l.bidFull || isBid(l))) return '';
  var bf = l.bidFull || { f: {} }, f = bf.f || {}, adm = isAdmin(), id = esc(l.id), open = ST.open[s(l.id)] !== false;
  var h = '';
  GROUPS.forEach(function(g){
    var rows = '';
    g[1].forEach(function(k){
      var x = f[k], src = x ? x.src : '';
      if (!x || valHtml(k, x.v, l) === '') { var fb = fallback(l, k); if (fb) { x = fb; src = fb.src; } }
      var label = (k === 'gcContact' || k === 'gcEmail' || k === 'gcPhone') && !f.gcCompany && !s(l.gc) ? LBL[k].replace('GC ', '').replace(/^e-mail$/, 'E-mail').replace(/^contact$/, 'Contact').replace(/^phone$/, 'Phone') : LBL[k];
      var vh = x ? valHtml(k, x.v, l) : '';
      if (vh) rows += row(label, vh, src);
      else if (MUST[k]) rows += row(label, '<b class="gcbf-warn">⚠ not in the invite</b>', '', 'miss');
    });
    if (rows) h += '<div class="gcbf-sec"><h5>' + g[0] + '</h5>' + rows + '</div>';
  });
  /* documents */
  var docs = '';
  arr(bf.docs).forEach(function(d){ if (!d || !d.ref) return; docs += '<div class="gcbf-doc"><a href="' + esc(d.ref) + '" data-name="' + esc(d.name) + '" title="' + esc(d.name) + '">📄 ' + esc(d.name) + '</a> <span class="gcbf-mute">' + esc(kb(d.size)) + (d.from === 'link' ? ' · from ' + esc(d.site || 'a link') : ' · attachment') + (d.addendum ? ' · addendum ' + esc(d.addendum) : '') + '</span></div>'; });
  arr(bf.big).forEach(function(b){ docs += '<div class="gcbf-doc"><a href="' + esc(b.url) + '" target="_blank" rel="noopener">🔗 ' + esc(b.label || 'Document') + ' ↗</a> <span class="gcbf-mute">' + esc(kb(b.size)) + ' — over 50 MB, kept as a link</span></div>'; });
  arr(bf.links).forEach(function(b){ docs += '<div class="gcbf-doc"><a href="' + esc(b.url) + '" target="_blank" rel="noopener">🔗 ' + esc(b.label || hostOf(b.url) || 'Link') + ' ↗</a> <span class="gcbf-mute">' + esc(s(b.why).slice(0, 90)) + '</span></div>'; });
  arr(bf.login).forEach(function(x, i){
    var rm = x.room || {}, op = '<button type="button" class="gcbf-btn" data-gcbf="open" data-id="' + id + '" data-i="' + i + '">Open ↗</button>';
    if (rm.saved) docs += '<div class="gcbf-doc gcbf-login gcbf-saved">📐 <b>' + esc(x.site) + '</b>: plan pickup signs in with the saved plan-room login and brings the documents in' + (adm ? ' ' + op : '') + '</div>';
    else if (!adm) docs += '<div class="gcbf-doc gcbf-login">🔐 Docs on <b>' + esc(x.site) + '</b> — ask an admin</div>';
    else docs += '<div class="gcbf-doc gcbf-login">🔐 Docs need site login: <b>' + esc(x.site) + '</b> ' + op
      + (rm.linkOnly ? ' <span class="gcbf-mute">link only — the CRM never signs in to ' + esc(rm.name || x.site) + '</span>' : ' <button type="button" class="gcbf-btn ghost" data-gcbf="addlogin" data-key="' + esc(rm.key) + '">＋ Add this plan room\u2019s login</button>') + '</div>';
  });
  if (docs) h += '<div class="gcbf-sec"><h5>📂 Documents</h5>' + docs + '</div>';
  /* the original e-mail */
  var e = bf.email;
  if (e && (e.subject || e.body)) {
    h += '<div class="gcbf-sec"><h5>✉ Original e-mail</h5>'
      + row('From', esc((e.fromName ? e.fromName + ' ' : '') + '<' + e.from + '>')) + (e.to ? row('To', esc(e.to)) : '') + (e.cc ? row('Cc', esc(e.cc)) : '') + (e.replyTo ? row('Reply-to', esc(e.replyTo)) : '')
      + row('Date', esc(fmtDate(s(e.date).slice(0, 16).replace(' ', 'T')) || e.date)) + row('Subject', esc(e.subject)) + (e.messageId ? row('Message-ID', '<span class="gcbf-mute">' + esc(e.messageId) + '</span>') : '')
      + (e.body ? '<details class="gcbf-body"><summary>Show the e-mail text</summary><pre>' + esc(e.body) + '</pre></details>' : '')
      + (e.ref ? '<div class="gcbf-doc"><a href="' + esc(e.ref) + '" data-name="bid e-mail.txt">📄 The whole e-mail (text)</a>' + (adm && arr(bf.login).length ? ' <button type="button" class="gcbf-btn ghost" data-gcbf="raw" data-id="' + id + '">With the plan-site links ↗</button>' : '') + '</div>' : '')
      + (arr(bf.emails).length > 1 ? '<div class="gcbf-mute">' + arr(bf.emails).length + ' e-mails on this bid: ' + arr(bf.emails).map(function(m){ return esc(s(m.subject).slice(0, 70)); }).join(' · ') + '</div>' : '')
      + '</div>';
  }
  /* changes from later e-mails */
  if (arr(bf.history).length) h += '<div class="gcbf-sec"><h5>📣 Changes (addenda / updates)</h5>' + arr(bf.history).slice(-12).reverse().map(function(x){
    var o = typeof x.old === 'object' ? fmtDate(x.old) || s(x.old && x.old.written) : s(x.old), n = typeof x.new === 'object' ? fmtDate(x.new) || s(x.new && x.new.written) : s(x.new);
    return '<div class="gcbf-hist">' + esc(fmtDay(x.at) || s(x.at).slice(0, 10)) + ' · <b>' + esc(x.label || LBL[x.k] || x.k) + '</b>: <s>' + esc(o.slice(0, 120) || '—') + '</s> → ' + esc(n.slice(0, 160)) + (x.via ? ' <span class="gcbf-src">' + esc(x.via) + '</span>' : '') + (x.note ? '<div class="gcbf-warn">' + esc(x.note) + '</div>' : '') + '</div>'; }).join('') + '</div>';
  var fit = fitOf(l);
  if (fit) h += '<div class="gcbf-sec"><h5>🎯 Fit</h5>' + fitHtml(fit) + '</div>';
  if (!h) return '';
  css();
  return '<section class="gcbf" data-gcbf-lead="' + id + '"><button type="button" class="gcbf-hd" data-gcbf="tog" data-id="' + id + '" aria-expanded="' + open + '">📋 Bid info' + (fit ? ' <span class="gcbf-score ' + tone(fit.score) + '">🎯 ' + sc(fit) + '</span>' : '') + '<span class="gcbf-car">' + (open ? '▾' : '▸') + '</span></button>'
    + (open ? '<div class="gcbf-in">' + h + '</div>' : '') + '</section>';
}
function css(){
  if (D.getElementById('gcbf-css')) return;
  var st = D.createElement('style'); st.id = 'gcbf-css';
  st.textContent = '.gcbf{border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#1f2937;margin:10px 0;font:13px/1.45 Inter,Arial,sans-serif;max-width:100%;box-sizing:border-box;overflow:hidden;overflow-wrap:anywhere}.gcbf *{box-sizing:border-box;max-width:100%}'
    + '.gcbf-hd{display:flex;align-items:center;gap:8px;width:100%;border:0;background:#f8fafc;color:#1f2937;font:800 14px Inter,Arial,sans-serif;padding:10px 12px;cursor:pointer;text-align:left;min-height:44px}.gcbf-car{margin-left:auto;color:#6b7280}'
    + '.gcbf-in{padding:4px 12px 10px}.gcbf-sec{border-top:1px solid #f1f5f9;padding:8px 0}.gcbf-sec:first-child{border-top:0}.gcbf-sec h5{margin:0 0 4px;font:800 12px Inter,Arial,sans-serif;color:#374151;text-transform:none}'
    + '.gcbf-row{display:grid;grid-template-columns:minmax(96px,34%) 1fr;gap:8px;padding:3px 0;align-items:start}.gcbf-row .k{color:#6b7280;font-size:12px}.gcbf-row .v{min-width:0;overflow-wrap:anywhere}.gcbf-row.miss .k{color:#b45309;font-weight:700}'
    + '.gcbf-src{display:inline-block;font-size:10.5px;color:#0f766e;background:#ecfdf5;border-radius:5px;padding:0 5px;margin-left:2px;white-space:nowrap}'
    + '.gcbf-tag{display:inline-block;background:#f1f5f9;border-radius:6px;padding:1px 6px;margin:1px 2px 1px 0;font-size:12px}.gcbf-mute{color:#6b7280}.gcbf-ok{color:#15803d}.gcbf-bad{color:#b91c1c}.gcbf-warn{color:#b45309}'
    + '.gcbf-doc{padding:4px 0;overflow-wrap:anywhere}.gcbf-doc a{color:#0f766e;font-weight:700;text-decoration:none}.gcbf-login{background:#fffbeb;border-radius:8px;padding:7px 9px;margin:4px 0}.gcbf-saved{background:#ecfdf5}'
    + '.gcbf-btn{border:0;background:#0f766e;color:#fff;border-radius:8px;padding:8px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:36px;margin-left:4px}.gcbf-btn.ghost{background:#fff;color:#0f766e;border:1px solid #99f6e4}'
    + '.gcbf-body pre{white-space:pre-wrap;font:12px/1.45 Inter,Arial,sans-serif;background:#f8fafc;border-radius:8px;padding:8px;max-height:320px;overflow:auto;margin:6px 0}.gcbf-body summary{cursor:pointer;color:#0f766e;font-weight:700;padding:4px 0}'
    + '.gcbf-hist{padding:3px 0;font-size:12.5px}.gcbf-hist s{color:#9ca3af}.gcbf-fit ul{margin:6px 0 0;padding:0 0 0 2px;list-style:none}.gcbf-fit li{padding:2px 0}'
    + '.gcbf-score,.gcbf-chip{display:inline-block;border-radius:999px;padding:1px 8px;font:800 12px Inter,Arial,sans-serif;white-space:nowrap}.gcbf-score.ok,.gcbf-chip.ok{background:#dcfce7;color:#166534}.gcbf-score.mid,.gcbf-chip.mid{background:#fef3c7;color:#92400e}.gcbf-score.low,.gcbf-chip.low{background:#fee2e2;color:#991b1b}'
    + '#gcbf-nf{margin:6px 0;font:13px Inter,Arial,sans-serif;color:#1f2937}#gcbf-nf .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}#gcbf-nf input{padding:7px 9px;border:1px solid #d1d5db;border-radius:8px;font:13px Inter,Arial,sans-serif;min-width:0;flex:1 1 160px}'
    + '#gcbf-nf .it{display:flex;flex-wrap:wrap;gap:6px;align-items:center;border-bottom:1px solid #f1f5f9;padding:6px 0}#gcbf-nf .it .t{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}'
    + '.gcbfp{font:13px/1.45 Inter,Arial,sans-serif;color:#1f2937;max-width:920px}.gcbfp .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.gcbfp .tabs button{border:1px solid #d1d5db;background:#fff;border-radius:999px;padding:7px 14px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;color:#374151}.gcbfp .tabs button.on{background:#0f766e;border-color:#0f766e;color:#fff}'
    + '.gcbfp .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}.gcbfp fieldset{border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;margin:0;min-width:0}.gcbfp legend{font-weight:800;font-size:12.5px;color:#374151;padding:0 4px}'
    + '.gcbfp label{display:block;font-size:12px;color:#6b7280;margin:4px 0 2px}.gcbfp input[type=number],.gcbfp input[type=text],.gcbfp select{padding:7px 8px;border:1px solid #d1d5db;border-radius:8px;font:13px Inter,Arial,sans-serif;box-sizing:border-box;max-width:100%}'
    + '.gcbfp .chips{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0}.gcbfp .chip{display:inline-flex;align-items:center;gap:4px;background:#f1f5f9;border-radius:999px;padding:3px 4px 3px 10px;font-size:12.5px}.gcbfp .chip.av{background:#fee2e2}.gcbfp .chip button{border:0;background:transparent;cursor:pointer;font-size:13px;color:#6b7280;padding:0 5px}'
    + '.gcbfp .add{display:flex;gap:5px;margin-top:4px}.gcbfp .add input{flex:1;min-width:0}.gcbfp .w{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-items:center}.gcbfp .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}.gcbfp .msg{font-weight:700}.gcbfp .msg.bad{color:#b91c1c}.gcbfp .msg.ok{color:#15803d}'
    + '@media (max-width:520px){.gcbf-row{grid-template-columns:1fr;gap:0}.gcbf-row .k{font-size:11.5px}}';
  D.head.appendChild(st);
}

/* ── painting: the Leads drawer and the bid job's Details (MutationObserver + the page heartbeat; nothing reads the cloud) ── */
function openLeadId(){ try { var u = W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui(); return s(u && u.open); } catch (e) { return ''; } }
function lead(id){ id = s(id); return id ? allLeads().filter(function(l){ return l && s(l.id) === id; })[0] || null : null; }
function put(host, boxId, h, before){
  var old = D.getElementById(boxId);
  if (!host || !h) { if (old) old.remove(); return; }
  if (old && old.__h === h && host.contains(old)) return;
  if (!old) { old = D.createElement('div'); old.id = boxId; old.setAttribute('data-gc-keep', '1'); }
  old.__h = h; old.innerHTML = h;
  if (!host.contains(old)) { if (before && before.parentNode === host) host.insertBefore(old, before.nextSibling); else host.insertBefore(old, host.firstChild); }
}
function paintLead(){
  var d = D.getElementById('gcl-drawer'); var on = d && d.isConnected && getComputedStyle(d).display !== 'none', l = on ? lead(openLeadId()) : null;
  if (!l) return put(null, 'gcbf-lead');
  var body = d.querySelector('.gcl-body, [data-gcl-body]') || d, pb = D.getElementById('gcpb-lead'), hd = body.querySelector('.hd');
  put(body, 'gcbf-lead', paneHtml(l), pb && pb.parentNode === body ? pb : hd && hd.parentNode === body ? hd : null);
}
function paintJob(){
  var host = D.querySelector('#gcsys2 [data-details]'), j = null;
  try { var st = W._gcSys2 && W._gcSys2.state && W._gcSys2.state(); j = st && st.jobId && W._gcSys2.job ? W._gcSys2.job() : null; if (j && s(j.id) !== s(st.jobId)) j = null; } catch (e) { j = null; }
  var l = j ? lead(j.crmLeadId || j.leadId) : null;
  put(host && l ? host : null, 'gcbf-job', l ? paneHtml(l) : '', D.getElementById('gcpb-job'));
}
function preset(){ try { var u = W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui(); return u && (u.preset === 'bids' || u.k === 'bids') ? 'bids' : s(u && u.preset); } catch (e) { return ''; } }   /* 📐 Bids: the old preset or the chip */
function nfHtml(){
  var N = ST.nf;
  var h = '<div class="bar"><button type="button" class="gcbf-btn ghost" data-gcbf="nf">🗃 Not a fit' + (N.items ? ' (' + N.items.length + ')' : '') + (N.open ? ' ▾' : ' ▸') + '</button><span class="gcbf-mute">BuildingConnected invites under ' + esc(F.money(ST.doc.sub.bcMin)) + ' — archived, never deleted</span></div>';
  if (!N.open) return h;
  if (N.busy && !N.items) return h + '<div class="gcbf-mute">Loading…</div>';
  var q = low(N.q), L = arr(N.items).filter(function(x){ return !q || low([x.title, x.gc, x.owner, x.city, x.state, x.why, x.source].join(' ')).indexOf(q) >= 0; });
  return h + '<div class="bar" style="margin-top:6px"><input type="search" data-gcbf-q placeholder="Search not-a-fit bids…" value="' + esc(N.q) + '" aria-label="Search not-a-fit bids"></div>'
    + (N.msg ? '<div class="gcbf-mute">' + esc(N.msg) + '</div>' : '')
    + (L.length ? L.slice(0, 80).map(function(x){ return '<div class="it"><div class="t"><b>' + esc(x.title || 'Bid') + '</b> <span class="gcbf-mute">' + esc([x.gc, x.city && x.city + (x.state ? ', ' + x.state : ''), x.bidDue && 'due ' + fmtDay(x.bidDue)].filter(Boolean).join(' · ')) + '</span><div class="gcbf-mute">' + esc(x.why) + '</div></div><button type="button" class="gcbf-btn" data-gcbf="restore" data-id="' + esc(x.id) + '">↩ Restore</button></div>'; }).join('') : '<div class="gcbf-mute" style="padding:6px 0">' + (N.items && N.items.length ? 'Nothing matches.' : 'Nothing archived as not a fit.') + '</div>');
}
function paintNf(){
  var fil = null; /* patch NOTFITBAR */ Array.from(D.querySelectorAll('#gc-leads-hub .gclu-chips')).some(function(x){ if (x.getClientRects().length) { fil = x; return true; } return false; });
  if (!fil) Array.from(D.querySelectorAll('.gcl-fil')).some(function(x){ if (x.querySelector('.gcl-preset')) { fil = x; return true; } return false; });
  if (!fil || preset() !== 'bids') return put(null, 'gcbf-nf');
  css();
  var old = D.getElementById('gcbf-nf'), h = nfHtml();
  if (old && old.__h === h && old.previousElementSibling === fil) return;
  var ae = D.activeElement, typing = ae && ae.hasAttribute && ae.hasAttribute('data-gcbf-q') && old && old.contains(ae);
  if (typing) return;
  if (!old) { old = D.createElement('div'); old.id = 'gcbf-nf'; old.setAttribute('data-gc-keep', '1'); }
  old.__h = h; old.innerHTML = h; if (old.previousElementSibling !== fil) fil.parentNode.insertBefore(old, fil.nextSibling);
}
function paint(){ try { paintLead(); } catch (e) { warn(e); } try { paintJob(); } catch (e) { warn(e); } try { paintNf(); } catch (e) { warn(e); } }
function watch(){ var d = D.getElementById('gcl-drawer'), g = D.getElementById('gcsys2'); [d, g].forEach(function(x){ if (x && !x.__gcbfMo && typeof MutationObserver === 'function') { x.__gcbfMo = 1; try { new MutationObserver(function(ms){ if (ms.every(function(r){ return r.target && r.target.closest && r.target.closest('#gcbf-lead,#gcbf-job'); })) return; paint(); }).observe(x, { childList: true, subtree: true }); } catch (e) {} } }); }
function beat(){ if (D.hidden) return; watch(); paint(); addSection(); }
try { if (typeof W.__GC_BEAT === 'function') W.__GC_BEAT('bid info panel (BIDFULL)', beat); } catch (e) { warn(e); }

/* ── taps ── */
function openSite(id, i){
  if (!isAdmin()) { toast('🔐 Ask an admin — only an Admin opens plan sites from the CRM.'); return; }
  var l = lead(id), ib = s(l && l.inboxId) || s(id), w = null;
  try { w = W.open('about:blank', '_blank'); } catch (e) { w = null; }
  fn('bidfull=1&id=' + encodeURIComponent(ib)).then(function(j){
    var x = arr(j.login)[+i || 0];
    if (!x || !x.url) { if (w) try { w.close(); } catch (e) {} toast(j.error || 'The link is not on file.'); return; }
    if (w) { try { w.opener = null; w.location.href = x.url; return; } catch (e) {} }
    toast('Your browser blocked the new tab — allow pop-ups for the CRM, then tap Open again.');
  });
}
/* ＋ Add this plan room's login (Admins): ⚙ Admin settings → 📐 Plan rooms, that plan room's own "＋ Add login" form opened */
function addLogin(key){
  if (!isAdmin()) { toast('🔐 Ask an admin — only an Admin adds a plan-room login.'); return; }
  try { W._setView('admin'); if (W._gcAdm && W._gcAdm.open) W._gcAdm.open('planpick'); } catch (e) {}
  var n = 0;
  (function look(){
    var row = key ? D.querySelector('[data-gcppl-list="adm"] [data-gcppl-site="' + key.replace(/[^A-Z0-9]/g, '') + '"]') : null, b = row ? row.querySelector('[data-gcppl="open"]') : D.querySelector('[data-gcppl-list="adm"] .rm:last-child [data-gcppl="open"]');
    if (b) { try { b.click(); (row || b).scrollIntoView({ block: 'center' }); } catch (e) {} return; }
    if (++n < 40) later(look, 250);
  })();
}
function openRaw(id){
  if (!isAdmin()) return;
  var l = lead(id), ib = s(l && l.inboxId) || s(id);
  fn('bidfull=1&id=' + encodeURIComponent(ib)).then(function(j){
    if (!j.rawRef) { toast(j.error || 'The e-mail copy is not on file.'); return; }
    var a = D.createElement('a'); a.href = j.rawRef; a.setAttribute('data-name', 'bid e-mail.txt'); a.style.display = 'none'; D.body.appendChild(a); a.click(); later(function(){ a.remove(); }, 1000);
  });
}
function nfLoad(){
  ST.nf.busy = true; paint();
  fn('bidfull=1&notfit=1').then(function(j){ ST.nf.busy = false; ST.nf.items = arr(j.items); ST.nf.msg = j.error ? j.error : ''; var o = D.getElementById('gcbf-nf'); if (o) o.__h = ''; paint(); });
}
function restore(id, btn){
  if (btn) { btn.disabled = true; btn.textContent = 'Restoring…'; }
  fn('bidfull=1', { op: 'restore', id: id }).then(function(j){
    if (!j.ok) { toast(j.error || 'Could not restore it'); if (btn) { btn.disabled = false; btn.textContent = '↩ Restore'; } return; }
    ST.nf.items = arr(ST.nf.items).filter(function(x){ return x.id !== id; }); var o = D.getElementById('gcbf-nf'); if (o) o.__h = '';
    toast('↩ Restored — it shows in 📐 Bids after the next Lead Inbox import');
    try { if (typeof W._gcLeadInboxRefresh === 'function') W._gcLeadInboxRefresh(); } catch (e) {}
    paint();
  });
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-gcbf]') : null; if (!t) return;
  var a = t.getAttribute('data-gcbf'), id = s(t.getAttribute('data-id'));
  ev.preventDefault(); ev.stopPropagation();
  if (a === 'tog') { ST.open[id] = ST.open[id] === false; var nl = lead(id); Array.from(D.querySelectorAll('section.gcbf[data-gcbf-lead="' + id + '"]')).forEach(function(n){ if (!nl) return; var w = D.createElement('div'); w.innerHTML = paneHtml(nl); if (w.firstElementChild && n.parentNode) n.parentNode.replaceChild(w.firstElementChild, n); }); return; }
  if (a === 'open') return openSite(id, t.getAttribute('data-i'));
  if (a === 'raw') return openRaw(id);
  if (a === 'addlogin') return addLogin(s(t.getAttribute('data-key')));
  if (a === 'nf') { ST.nf.open = !ST.nf.open; if (ST.nf.open && !ST.nf.items) nfLoad(); else { var o = D.getElementById('gcbf-nf'); if (o) o.__h = ''; paint(); } return; }
  if (a === 'restore') return restore(id, t);
}, true);
D.addEventListener('input', function(ev){
  var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-gcbf-q')) return;
  ev.stopPropagation(); ST.nf.q = t.value; var box = D.getElementById('gcbf-nf'); if (!box) return;
  var pos = t.selectionStart; box.__h = ''; var h = nfHtml(); box.__h = h; box.innerHTML = h; var n = box.querySelector('[data-gcbf-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
}, true);

/* ── ⚙ Admin settings → 🎯 Bid fit profile (Admins only) ── */
var FACTORS = [['size', 'Size'], ['trades', 'Trades'], ['distance', 'Distance'], ['gc', 'GC history'], ['wins', 'Win history'], ['time', 'Time to bid'], ['reqs', 'Requirements'], ['type', 'Project type']];
var SECBOX = null;
function gcNames(){ var seen = {}, out = []; arr(crm().leads).forEach(function(l){ var g = s(l && (l.dueToCompany || l.gc)); if (g && !seen[low(g)]) { seen[low(g)] = 1; out.push(g); } }); return out.sort().slice(0, 400); }
function rateTrades(){
  var out = [];
  try { var v = JSON.parse(localStorage.getItem('__est__gc_rates_v3') || 'null'); var L = Array.isArray(v) ? v : v && (v.rates || v.items || v.list) || []; arr(L).forEach(function(r){ var c = s(r && (r.cat || r.category || r.type || r.trade)); if (c && out.indexOf(c) < 0) out.push(c); }); } catch (e) {}
  return out.slice(0, 40);
}
function chips(list, k, av){ return '<div class="chips">' + arr(list).map(function(x, i){ return '<span class="chip' + (av ? ' av' : '') + '">' + esc(x) + '<button type="button" data-bfp-del="' + k + '" data-i="' + i + '" aria-label="Remove ' + esc(x) + '">✕</button></span>'; }).join('') + (arr(list).length ? '' : '<span class="gcbf-mute">none</span>') + '</div>'; }
function addRow(k, ph, dl){ return '<div class="add"><input type="text" data-bfp-new="' + k + '" placeholder="' + esc(ph) + '"' + (dl ? ' list="' + dl + '"' : '') + '><button type="button" class="gcbf-btn ghost" data-bfp-add="' + k + '">+ Add</button></div>'; }
function profHtml(){
  if (!isAdmin()) return '<div class="gcbfp"><p>🔒 Only an Admin changes the 🎯 Bid fit profile.</p></div>';
  if (!ST.ed) ST.ed = clone(ST.doc);
  var t = ST.tab, P = ST.ed[t], isSub = t === 'sub';
  var typeOpts = F.TYPE_NAMES.map(function(n){ return '<option value="' + esc(n) + '">'; }).join(''), gcOpts = gcNames().map(function(n){ return '<option value="' + esc(n) + '">'; }).join('');
  return '<div class="gcbfp">'
    + '<p class="gcbf-mute" style="margin:0 0 8px">What makes a bid a good job for us. Every bid lead gets a 0–100 fit score from this; 📐 Bids sorts by it, then the due date. The score never hides a bid. Things the CRM can\'t know are shown as “unknown” and left out of the score.</p>'
    + '<div class="tabs" role="tablist"><button type="button" role="tab" data-bfp-tab="sub" class="' + (isSub ? 'on' : '') + '" aria-selected="' + isSub + '">As a sub (to a GC)</button><button type="button" role="tab" data-bfp-tab="prime" class="' + (!isSub ? 'on' : '') + '" aria-selected="' + !isSub + '">As prime (direct to owner / public bids)</button></div>'
    + '<p class="gcbf-mute" style="margin:0 0 8px">' + (isSub ? 'Used when the invite has a GC, or comes from BuildingConnected, PlanHub or another GC platform. Can\'t tell → this one, marked “role unsure”.' : 'Used for agency / owner solicitations: city, county, schools, state portals, Bonfire, Ion Wave, OpenGov, Central Bidding …') + '</p>'
    + '<datalist id="gcbfp-types">' + typeOpts + '</datalist><datalist id="gcbfp-gcs">' + gcOpts + '</datalist>'
    + '<div class="grid">'
    + '<fieldset><legend>📍 Service area</legend><label>Miles from the office (the company address)</label><input type="number" min="1" max="3000" data-bfp="maxMiles" value="' + esc(P.maxMiles) + '"> mi'
    + '<label>Allowed states</label>' + chips(P.states, 'states') + addRow('states', 'e.g. AL') + '</fieldset>'
    + '<fieldset><legend>💲 Size &amp; bonding</legend>'
    + (isSub ? '<label>BuildingConnected minimum (under it → archived “Not a fit”)</label>$<input type="number" min="0" step="1000" data-bfp="bcMin" value="' + esc(P.bcMin) + '">'
      : '<label>Size target (under it scores partly lower — never hidden)</label>$<input type="number" min="0" step="1000" data-bfp="sizeTarget" value="' + esc(P.sizeTarget) + '">')
    + '<label>Bond capacity, single job (a job above it: “needs bond over capacity”)</label>$<input type="number" min="0" step="10000" data-bfp="bondCapacity" value="' + esc(P.bondCapacity) + '">'
    + '<label>Minimum business days to bid</label><input type="number" min="0" max="60" data-bfp="minDays" value="' + esc(P.minDays) + '"> days</fieldset>'
    + '<fieldset><legend>⭐ Preferred types</legend>' + chips(P.preferTypes, 'preferTypes') + addRow('preferTypes', 'Add a type', 'gcbfp-types') + '</fieldset>'
    + '<fieldset><legend>🚫 Avoid' + (isSub ? ' as sub' : '') + '</legend>' + chips(P.avoidTypes, 'avoidTypes', true) + addRow('avoidTypes', 'Add a type', 'gcbfp-types') + '</fieldset>'
    + '<fieldset><legend>🧰 Our trades</legend>' + chips(P.ourTrades, 'ourTrades') + addRow('ourTrades', 'Add a trade') + '<button type="button" class="gcbf-btn ghost" data-bfp-rb style="margin:6px 0 0">+ From the Rate Book</button></fieldset>'
    + '<fieldset><legend>🤝 GCs</legend><label>Preferred GCs</label>' + chips(P.preferGcs, 'preferGcs') + addRow('preferGcs', 'Pick or type a GC', 'gcbfp-gcs')
    + '<label>Avoid GCs (score 0, “on avoid list” — the bids are still kept)</label>' + chips(P.avoidGcs, 'avoidGcs', true) + addRow('avoidGcs', 'Pick or type a GC', 'gcbfp-gcs') + '</fieldset>'
    + '<fieldset><legend>⚖ Factor weights</legend><div class="w">' + FACTORS.map(function(f){ var v = P.weights[f[0]] || 'normal'; return '<span>' + esc(f[1]) + '</span><select data-bfp-w="' + f[0] + '" aria-label="' + esc(f[1]) + ' weight">' + ['low', 'normal', 'high'].map(function(x){ return '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + x.charAt(0).toUpperCase() + x.slice(1) + '</option>'; }).join('') + '</select>'; }).join('') + '</div></fieldset>'
    + '</div>'
    + '<div class="acts"><button type="button" class="gcbf-btn" data-bfp-save' + (ST.saving ? ' disabled' : '') + '>' + (ST.saving ? 'Saving…' : '💾 Save') + '</button><button type="button" class="gcbf-btn ghost" data-bfp-reset>↺ Reset to defaults</button>'
    + (ST.msg ? '<span class="msg ' + (ST.bad ? 'bad' : 'ok') + '" role="status">' + esc(ST.msg) + '</span>' : '') + (ST.doc.updatedAt ? '<span class="gcbf-mute">Last saved ' + esc(fmtDay(ST.doc.updatedAt)) + (ST.doc.by ? ' by ' + esc(ST.doc.by) : '') + '</span>' : '') + '</div></div>';
}
function paintProf(){ if (!SECBOX || !SECBOX.isConnected) return; css(); SECBOX.innerHTML = profHtml(); }
function saveProf(){
  if (!isAdmin()) { ST.msg = 'Only an Admin changes the profile.'; ST.bad = true; return paintProf(); }
  ST.saving = true; ST.msg = ''; paintProf();
  var tries = 0;
  function go(){
    return readRow(KEY).then(function(base){
      if (!base.ok) return { ok: false, msg: 'Could not reach the cloud — nothing saved. Try again.' };
      var doc = F.clean(ST.ed); doc.updatedAt = new Date().toISOString(); doc.by = myEmail();
      return writeRow(KEY, doc, base).then(function(w){
        if (w === 'conflict' && ++tries < 3) return go();
        if (w !== true) return { ok: false, msg: w === 'conflict' ? 'Someone saved at the same time — open the section again.' : 'Not saved (only an Admin can change it).' };
        return readRow(KEY).then(function(r){ if (r.ok && r.value) doc = F.clean(r.value); return { ok: true, doc: doc }; });
      });
    });
  }
  go().then(function(x){
    ST.saving = false;
    if (!x.ok) { ST.msg = x.msg; ST.bad = true; return paintProf(); }
    ST.doc = x.doc; ST.ed = clone(ST.doc); keep(); bump(); ST.bad = false; ST.msg = '✓ Saved — the scores are recomputed';
    fn('bidfull=1', { op: 'rescore' }).then(function(j){ if (j && j.ok) { ST.msg = '✓ Saved — ' + (j.rescored || 0) + ' Lead Inbox bids re-scored'; paintProf(); } });
    paintProf();
  }, function(e){ ST.saving = false; ST.msg = 'Not saved: ' + (e && e.message || e); ST.bad = true; paintProf(); });
}
function profEv(ev){
  var t = ev.target; if (!t || !SECBOX || !SECBOX.contains(t)) return;
  var P = ST.ed && ST.ed[ST.tab]; if (!P) return;
  if (ev.type === 'click') {
    var b = t.closest('button'); if (!b) return;
    if (b.hasAttribute('data-bfp-tab')) { ST.tab = b.getAttribute('data-bfp-tab') === 'prime' ? 'prime' : 'sub'; ST.msg = ''; return paintProf(); }
    if (b.hasAttribute('data-bfp-del')) { var k = b.getAttribute('data-bfp-del'); P[k] = arr(P[k]).filter(function(x, i){ return i !== +b.getAttribute('data-i'); }); ST.msg = 'Not saved yet'; ST.bad = false; return paintProf(); }
    if (b.hasAttribute('data-bfp-add')) { var k2 = b.getAttribute('data-bfp-add'), inp = SECBOX.querySelector('[data-bfp-new="' + k2 + '"]'), v = s(inp && inp.value); if (k2 === 'states') v = v.toUpperCase(); if (v && !arr(P[k2]).some(function(x){ return low(x) === low(v); })) { P[k2] = arr(P[k2]).concat([v]); ST.msg = 'Not saved yet'; ST.bad = false; } return paintProf(); }
    if (b.hasAttribute('data-bfp-rb')) { var R = rateTrades(); if (!R.length) { ST.msg = 'No Rate Book on this device yet — open the Estimate Builder once, or type the trades.'; ST.bad = true; return paintProf(); } R.forEach(function(x){ if (!arr(P.ourTrades).some(function(y){ return low(y) === low(x); })) P.ourTrades.push(x); }); ST.msg = 'Not saved yet'; ST.bad = false; return paintProf(); }
    if (b.hasAttribute('data-bfp-reset')) { ST.ed = clone(F.clean(null)); ST.msg = 'Defaults filled in — 💾 Save to keep them'; ST.bad = false; return paintProf(); }
    if (b.hasAttribute('data-bfp-save')) return saveProf();
  }
  if (ev.type === 'change' || ev.type === 'input') {
    if (t.hasAttribute('data-bfp')) { P[t.getAttribute('data-bfp')] = t.value === '' ? '' : +t.value; ST.msg = ''; }
    if (t.hasAttribute('data-bfp-w')) { P.weights[t.getAttribute('data-bfp-w')] = t.value; }
  }
  if (ev.type === 'keydown' && ev.key === 'Enter' && t.hasAttribute('data-bfp-new')) { ev.preventDefault(); var ab = SECBOX.querySelector('[data-bfp-add="' + t.getAttribute('data-bfp-new') + '"]'); if (ab) ab.click(); }
}
var SECTION_ON = false;
function addSection(){
  if (SECTION_ON || typeof W._gcAdmAddSection !== 'function') return;
  W._gcAdmAddSection({ id: 'bidfit', after: 'leads', ic: '🎯', t: 'Bid fit profile', d: 'What makes a bid a good job for us: service area, size, bonding, types, trades, GCs — the 🎯 score on every bid lead (Admins)',
    count: function(){ return isAdmin() ? (ST.doc.updatedAt ? 'saved' : 'defaults') : 'Admins only'; },
    render: function(box){
      SECBOX = box;
      if (!box.__gcbf) { box.__gcbf = 1; ['click', 'change', 'input', 'keydown'].forEach(function(k){ box.addEventListener(k, profEv); }); }
      ST.ed = null; ST.msg = ''; paintProf();
      if (isAdmin()) load(true).then(function(){ ST.ed = clone(ST.doc); paintProf(); });
    } }); SECTION_ON = true;
}
addSection();
later(function(){ load(); addSection(); }, 4000);   /* once: the profile for the scores (no timer after this) */

W._gcBidFull = { fromItem: fromItem, paneHtml: paneHtml, chip: chip, cmp: cmp, fit: fitOf, bidOf: bidOf, scrub: scrub, siteOf: siteOf, load: load, isAdmin: isAdmin, ver: function(){ return ST.ver; },
  profile: function(){ return ST.doc; }, paint: function(){ watch(); paint(); },
  state: function(){ var l = lead(openLeadId()); return { ver: ST.ver, loaded: ST.loaded, admin: isAdmin(), lead: l ? s(l.id) : '', fit: l ? fitOf(l) : null, panel: !!D.getElementById('gcbf-lead'), job: !!D.getElementById('gcbf-job'), notFit: ST.nf.items ? ST.nf.items.length : null }; } };
try { console.log('[GC] 📋 Bid info + 🎯 fit score (patch BIDFULL) — _gcBidFull.state()'); } catch (e) {}
})(window, document);
