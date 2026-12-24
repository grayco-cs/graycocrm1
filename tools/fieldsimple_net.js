/* __GC_PATCH_FIELDSIMPLE_NET__ — fewer cloud reads while GrayCo Field opens (tools/patch_FIELDSIMPLE.py, owner 12/5).   (patch FIELDSIMPLE)
   Measured (the PM phone, iPhone-size, CPU x4, a 150-job world): ~11 s to Home, the company job list read 7-8 times while the app
   opened (each ~330 KB), 147-163 cloud lists read for a PM. This layer sits right above patch FIELDFAST's network layer:
   1. ONE read at a time per list: the same database read (same address, same sign-in) already on its way is shared by everyone who
      asks for it, and its answer is reused for 2 s after it came (a write to the database — any POST / PATCH / PUT / DELETE —
      forgets every kept answer at once, and a read already on its way is not shared after it). The company job list (gc_kv "projects", whatever columns a caller picked of key / value /
      updated_at) is read once with all three and each caller gets the columns it asked for.
   2. On a PM / APM phone (by ROLE — never a name; admins / owners / the office are never held): the office and accounting lists
      (cc_*, checks, cards, ACH, QuickBooks memos, the office to-do board, price changes, TV screens …) are not read while the app
      opens; they wait until the person first touches the screen (or 15 s after the first one waited, or the page is hidden) and then
      go in the order they were asked. Nothing is dropped and nothing new is asked for — the app's own reads only wait.
   No timers that reach the cloud (the one 15 s release only lets the app's own waiting reads go). Off on this device:
   localStorage gc_fieldsimple_net_off = '1'.  Console: __gcFsNet.state() */
(function(){
'use strict';
var W = window, D = document;
if (W.__gcFsNet) return;
var off = false; try { off = W.localStorage.getItem('gc_fieldsimple_net_off') === '1'; } catch (e) {}
var NF = W.fetch, nST = W.setTimeout;
var ST = { off: off, shared: 0, reused: 0, canon: 0, held: 0, released: 0, asked: 0, writes: 0, pm: null, relAt: 0, heldKeys: [] };
if (off || typeof NF !== 'function') { W.__gcFsNet = { state: function(){ return ST; } }; return; }
function s(v){ return v == null ? '' : String(v); }
function hdr(o, n){
  var h = o && o.headers; if (!h) return '';
  try { if (typeof h.get === 'function') return s(h.get(n)); } catch (e) {}
  if (Array.isArray(h)) { for (var i = 0; i < h.length; i++) if (h[i] && s(h[i][0]).toLowerCase() === n) return s(h[i][1]); return ''; }
  for (var k in h) if (Object.prototype.hasOwnProperty.call(h, k) && k.toLowerCase() === n) return s(h[k]);
  return '';
}
/* ── who: a PM / APM on a phone (the role as the CRM knows it; else what this page learned last time for this sign-in) ── */
var phAt = 0, phV = false;   /* patch BOOTCALM: asked by every request; reading the width makes the browser lay the page out, so once a second */
function phone(){ var n = Date.now(); if (n - phAt < 1000 && n >= phAt) return phV; phAt = n; var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return (phV = w > 0 && w <= 600); }
function pmPhone(){
  if (!phone()) return false;
  var r = '';
  try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return false; } catch (e) {}
  if (r) return /project\s*manager|\bapm\b|assistant\s*p/i.test(r) && !/admin|owner|office/i.test(r);
  try { var c = JSON.parse(W.localStorage.getItem('gc_fs_role') || 'null'), em = s(W.localStorage.getItem('gc_auth_last_email')).toLowerCase(); return !!(c && c.pm === true && em && c.email === em); } catch (e) { return false; }
}
/* ── the office / accounting lists a PM phone does not need while it opens ── */
var LATER = /^(cc_[A-Za-z]+|gc_ach_details|gc_card_holders|gc_check_queue|gc_checkrun_settings|gc_invoice_learn|gc_lump_payments|gc_money_rules|gc_overhead_manual|gc_qb_memo_jobs|gc_deleted_gcAcctRegister|gc_jobcost_settings|gc_supplier_pos|gc_integration_outbox|gc_integration_settings|gc_office_tasks|gc_office_cat_order|gc_health_weights|gc_tv_screens|gc_lsa_decisions|gc_claim_inbox|gc_email_log|gc_adm_force|gc_adm_msgs|gc_vendor_profiles|gc_price_changes|gc_pb_plans|gc_sub_approvals|gc_job_source|gc_bidmerge_log|gc_anniv_tips|gc_lead_inbox_sig|gc_cert_plan|gc_crew_capacity|gc_photo_checks|gc_photo_ai|gc_senior_pm|gc_samejob_no|gc_est_views|gc_estpdf_design|gc_ins_closeout)$/;
function keysOf(u){
  var q = s(u.split('?')[1]), out = [], m;
  var rx = /(?:^|&)key=(eq|in)\.([^&]*)/g;
  while ((m = rx.exec(q))) { var v = decodeURIComponent(m[2]); if (m[1] === 'eq') out.push(v); else v.replace(/^\(|\)$/g, '').split(',').forEach(function(k){ out.push(k.replace(/^"|"$/g, '')); }); }
  return out;
}
var HELD = [], timer = 0, released = false;
function release(why){
  if (!HELD.length) return; ST.relAt = Date.now(); ST.relWhy = why;
  var L = HELD; HELD = [];
  L.forEach(function(h){ ST.released++; go(h.u, h.o).then(h.res, h.rej); });
}
function releaseAll(why){ released = true; release(why); }
function hold(u, o){
  ST.held++; keysOf(u).forEach(function(k){ if (ST.heldKeys.indexOf(k) < 0 && ST.heldKeys.length < 80) ST.heldKeys.push(k); });
  if (!timer) timer = nST.call(W, function(){ releaseAll('15 s'); }, 15000);
  return new Promise(function(res, rej){ HELD.push({ u: u, o: o, res: res, rej: rej }); });
}
try {
  W.addEventListener('pointerdown', function(){ if (HELD.length || !released) releaseAll('a tap'); }, true);
  W.addEventListener('keydown', function(){ if (HELD.length || !released) releaseAll('a key'); }, true);
  D.addEventListener('visibilitychange', function(){ if (D.hidden) releaseAll('hidden'); });
  W.addEventListener('pagehide', function(){ releaseAll('pagehide'); });
} catch (e) {}

/* ── shared reads ── */
var INF = {}, DONE = {}, KEEP = 2000, GEN = 0;   /* GEN: a write since a read started → that read is neither shared nor kept */
function dbRead(u, m){ return m === 'GET' && /\/rest\/v1\/gc_kv\?/.test(u); }
function answer(x){ return new Response(x.body, { status: x.status, statusText: x.statusText, headers: x.headers }); }
function take(r){ return r.text().then(function(t){ var h = {}; try { r.headers.forEach(function(v, k){ h[k] = v; }); } catch (e) {} return { status: r.status, statusText: r.statusText, headers: h, body: t, ok: r.ok }; }); }
function go(u, o){ return NF.call(W, u, o); }
/* the company job list: one read with key, value, updated_at; each caller gets its columns */
function canonProjects(u, o){
  if (!/[?&]key=eq\.projects(&|$)/.test(u)) return null;
  if (/[?&](limit|offset|order|on_conflict)=/.test(u) || /vnd\.pgrst\.object/i.test(hdr(o, 'accept')) || hdr(o, 'range') || hdr(o, 'prefer')) return null;
  var sm = /[?&]select=([^&]*)/.exec(u), cols = (sm ? decodeURIComponent(sm[1]) : '*').split(',').map(function(c){ return c.trim(); }).filter(Boolean);
  if (!cols.length || cols.some(function(c){ return ['key', 'value', 'updated_at'].indexOf(c) < 0; }) || cols.indexOf('value') < 0) return null;   /* patch DATALOAD: the stamp alone is never the whole list */
  var base = u.split('?')[0], rest = s(u.split('?')[1]).split('&').filter(function(p){ return p && !/^select=/.test(p) && !/^key=eq\.projects$/.test(p); });
  return { url: base + '?select=key,value,updated_at&key=eq.projects' + (rest.length ? '&' + rest.join('&') : ''), cols: cols };
}
function project(x, cols){
  if (!x.ok) return x;
  try { var a = JSON.parse(x.body); if (!Array.isArray(a)) return x; return Object.assign({}, x, { body: JSON.stringify(a.map(function(r){ var o = {}; cols.forEach(function(c){ o[c] = r ? r[c] : undefined; }); return o; })) }); } catch (e) { return x; }
}
function shared(u, o){
  if (/[?&]select=(key%2C|key,)?updated_at(&|$)/.test(u)) return go(u, o);   /* patch DATALOAD: a time stamp is asked anew each time */
  var cn = canonProjects(u, o), url = cn ? cn.url : u;
  var key = url + '|' + hdr(o, 'authorization') + '|' + hdr(o, 'apikey') + '|' + hdr(o, 'accept');
  var fin = function(x){ return answer(cn ? project(x, cn.cols) : x); };
  var d = DONE[key];
  if (d && Date.now() - d.at < KEEP) { ST.reused++; return Promise.resolve(fin(d.x)); }
  if (INF[key] && INF[key].gen === GEN) { ST.shared++; if (cn) ST.canon++; return INF[key].p.then(fin); }
  if (cn) ST.canon++;
  var g = GEN, p = go(url, o).then(take), me = { p: p, gen: g };
  INF[key] = me;
  p.then(function(x){ if (INF[key] === me) delete INF[key]; if (x.ok && g === GEN) DONE[key] = { at: Date.now(), x: x }; }, function(){ if (INF[key] === me) delete INF[key]; });
  return p.then(fin);
}
W.fetch = function(input, init){
  try {
    if (typeof input !== 'string' && !(input instanceof URL)) return NF.apply(W, arguments);
    var u = s(input), m = s(init && init.method || 'GET').toUpperCase();
    if (!/\/rest\/v1\//.test(u)) return NF.apply(W, arguments);
    if (m !== 'GET' && m !== 'HEAD') { { DONE = {}; GEN++; ST.writes++; } return NF.apply(W, arguments); }
    if (!dbRead(u, m) || (init && init.signal)) return NF.apply(W, arguments);
    ST.asked++;
    if (!released) {
      var ks = keysOf(u);
      if (ks.length && ks.every(function(k){ return LATER.test(k); }) && pmPhone()) { ST.pm = true; return hold(u, init); }
    }
    return shared(u, init);
  } catch (e) { return NF.apply(W, arguments); }
};
W.__gcFsNet = { state: function(){ return Object.assign({}, ST, { waiting: HELD.length, inFlight: Object.keys(INF).length, released: released }); }, release: function(){ releaseAll('asked'); }, pmPhone: pmPhone, keysOf: keysOf, LATER: LATER };
})();
