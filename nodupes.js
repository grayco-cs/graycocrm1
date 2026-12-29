/* nodupes.js — patch NODUPES on the CRM page (owner 12/17: "We should never have jobs post twice, never duplicates. If there's ever
   exactly duplicate data it should be merged, or flagged if there's still a question").   Rules: /dupes-core.js (window.GCDupes).

   1. AT CREATE TIME — every list write on this computer goes through the list setters' bottom layer (window.__gcSafeSetter: jobs,
      invoices + sub bills, expenses / card charges, schedule, leads, documents + photos; and here the customers, change orders and
      payments setters). Each record NEW in that write is checked against the live records of its kind:
        · EXACT copy, made just now (its creation stamp < 3 minutes) → not added: its notes / history / files go onto the record it is
          (the older one is kept, the newest value per field), links made in the same breath are pointed at the kept record
          (window._gcDupAlias), a small note says so. No creation stamp (it may have come from another computer) → kept, ARCHIVED
          "merged into <id>" (never deleted). A merged money copy never counts on a job's P&L (archived, not-counted status).
          So an expense imported twice, or e-mailed AND in the card CSV, posts to the job once.
        · LIKELY (same keys, something differs) → added as it is, and ONE "Possible duplicate — same …, differs in …" card goes to
          ✅ Approvals (portal approvals op 'queue', kind dup_review — the server checks "Not a duplicate" pairs first).
          A job the photo-project / one-job-per-customer guards already asked about is not asked twice.
   2. APPROVED / AUTOMATIC MERGES — the server's dup_merge changes (🔗 Merge on a card, or an exact copy the nightly sweep found)
      arrive with the automations answer the page already reads (no new timer) and are applied here: applyMerge(a).
   3. The ✅ Approvals card buttons for kind dup_review read "🔗 Merge" / "✋ Not a duplicate" (index.html patch NODUPES).
   No alert / confirm / prompt, no timer that calls the cloud. Console: _gcNoDupes.state() */
(function(W){
'use strict';
if (W._gcNoDupes) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var FRESH = 3 * 60e3;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function C(){ return W.GCDupes; }
function warn(e){ try { console.warn('[GC NODUPES]', e && e.message || e); } catch (x) {} }
function me(){ try { var u = W._gcMeNow || (W._crm && W._crm.currentUser) || {}; return s(u.name) || 'staff'; } catch (e) { return 'staff'; } }
var STATE = { merged: [], likely: [], applied: [], errors: 0 };
var ALIAS = W._gcDupAlias = W._gcDupAlias || {};
var ASKED = {};
/* which list a setter writes, and how this page reads / writes each list */
var NAME_LIST = { _setInvoices: 'invs', _setProjects: 'projects', _setExpenses: 'expenses', _setSchedule: 'schedule', _setLeads: 'leads', _setProjectDocs: 'projectDocs',
  _setCustomers: 'customers', _gcSetCOs: 'cos', _setPayments: 'projectPayments' };
var IO = {
  invs: { get: function(){ var c = W._crm || {}; return c.invoices || c.invs; }, set: '_setInvoices' },
  invoices: { get: function(){ var c = W._crm || {}; return c.invoices || c.invs; }, set: '_setInvoices' },
  projects: { get: function(){ return (W._crm || {}).projects; }, set: '_setProjects' },
  expenses: { get: function(){ return (W._crm || {}).expenses; }, set: '_setExpenses' },
  schedule: { get: function(){ return (W._crm || {}).schedule; }, set: '_setSchedule' },
  leads: { get: function(){ return W.__gcLeadsLive || (W._crm || {}).leads; }, set: '_setLeads' },
  projectDocs: { get: function(){ return W._gcProjectDocs || (W._crm || {}).projectDocs; }, set: '_setProjectDocs' },
  customers: { get: function(){ return (W._crm || {}).customers; }, set: '_setCustomers' },
  cos: { get: function(){ return (W._crm || {}).changeOrders; }, set: '_gcSetCOs' },
  changeOrders: { get: function(){ return (W._crm || {}).changeOrders; }, set: '_gcSetCOs' },
  projectPayments: { get: function(){ return (W._crm || {}).projectPayments; }, set: '_setPayments' }
};
function ms(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; var t = Date.parse(v); return isFinite(t) ? t : 0; }
function bornStamp(r){ return ms(r.createdAt) || ms(r.created) || ms(r.addedAt) || ms(r.enteredAt) || ms(r.importedAt) || ms(r.uploadedAt) || ms(r.receivedAt); }
/* made just now on this computer? (a stamp older than 3 minutes = a sync bringing an older record in: left to the nightly sweep) */
function fresh(r){ var b = bornStamp(r); return !b || (Date.now() - b < FRESH && b - Date.now() < FRESH); }
function noStamp(r){ return !bornStamp(r); }
function toast(t){
  try { if (typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {}
  try { var D = W.document, d = D.createElement('div'); d.setAttribute('role', 'status'); d.setAttribute('data-gc-nodupes-toast', '1'); d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:14px/1.4 Inter,Arial,sans-serif;max-width:92vw;box-shadow:0 6px 20px rgba(0,0,0,.25)';
    D.body.appendChild(d); ST.call(W, function(){ try { d.remove(); } catch (x) {} }, 5000); } catch (e) {}
}

/* links made in the same breath as a dropped copy (a payment for the invoice that was not added …) → the kept record */
function repointAliases(listKey, list){
  var ids = Object.keys(ALIAS); if (!ids.length || !Array.isArray(list)) return list;
  var G = C(), out = list, one = {}; one[listKey] = list;
  ids.forEach(function(from){
    var a = ALIAS[from]; if (!a || !G.LINKS[a.kind] || G.LINKS[a.kind].lists.indexOf(listKey) < 0) return;
    var r = G.repoint(one, a.kind, from, a.to); if (r.lists[listKey]) { out = r.lists[listKey]; one[listKey] = out; }
  });
  return out;
}
function repointElsewhere(kind, from, to, skipKey){
  var G = C(), L = G.LINKS[kind]; if (!L) return 0;
  var n = 0;
  L.lists.forEach(function(lk){
    if (lk === skipKey || (lk === 'invoices' && L.lists.indexOf('invs') >= 0)) return;
    var io = IO[lk]; if (!io) return;
    var cur = io.get(); if (!Array.isArray(cur)) return;
    var one = {}; one[lk] = cur; var r = G.repoint(one, kind, from, to);
    if (!r.lists[lk]) return;
    n += r.n;
    var f = W[io.set]; if (typeof f !== 'function') return;
    try { W.__GC_NODUPES_APPLYING__ = true; f(function(prev){ var o = {}; o[lk] = Array.isArray(prev) ? prev : cur; var rr = G.repoint(o, kind, from, to); return rr.lists[lk] || o[lk]; }); } catch (e) { warn(e); } finally { W.__GC_NODUPES_APPLYING__ = false; }
  });
  return n;
}

/* the likely pairs → one card each on ✅ Approvals (batched within this moment; never a timer) */
var PEND = [], SENDING = false;
function api(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function sendLikely(){
  SENDING = false; var pairs = PEND.splice(0, 10); if (!pairs.length) return;
  try {
    var p = api().call(W, '/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approval', op: 'queue', kind: 'dup_review', pairs: pairs }) });
    Promise.resolve(p).then(function(r){ return r && r.json ? r.json() : null; }).then(function(j){ STATE.lastSend = j; }, function(){});
  } catch (e) { warn(e); }
}
function slim(kind, r){ var G = C(), o = { id: s(r.id), line: G.describe(kind, r) }; ['createdAt', 'created', 'pid', 'projectId', 'jobId', 'amt', 'amount', 'total', 'contract'].forEach(function(k){ if (r[k] != null && s(r[k]) !== '' && typeof r[k] !== 'object') o[k] = r[k]; }); return o; }
function askLikely(listKey, l){
  if (ASKED[l.pairKey]) return; ASKED[l.pairKey] = 1;
  if (l.kind === 'job' && (l.b.dupQuestion || l.b.dupjobOk || l.b._dupOk)) return;   /* the job guards already asked a person */
  var G = C();
  PEND.push({ kind: l.kind, listKey: listKey, a: slim(l.kind, l.a), b: slim(l.kind, l.b), same: l.same, differs: l.differs, money: Math.max(Math.abs(G.norm.cents(l.a.amt || l.a.amount || 0)), Math.abs(G.norm.cents(l.b.amt || l.b.amount || 0))) });
  STATE.likely.push({ kind: l.kind, a: s(l.a.id), b: s(l.b.id), title: l.title, at: new Date().toISOString() }); if (STATE.likely.length > 50) STATE.likely.shift();
  if (!SENDING) { SENDING = true; Promise.resolve().then(sendLikely); }
}

/* ── 1. the guard: the list about to be written (next) against the one on screen (prev) ── */
function guardList(name, next, prev){
  var G = C(); if (!G || !Array.isArray(next) || W.__GC_NODUPES_APPLYING__) return next;
  var listKey = NAME_LIST[name] || name; if (!G.LIST_KIND[listKey]) return next;
  if (!Array.isArray(prev)) prev = IO[listKey] ? IO[listKey].get() : null;
  if (!Array.isArray(prev) || !prev.length) return repointAliases(listKey, next);   /* the first load: nothing to compare with */
  var g = G.guard(G.LIST_KIND[listKey], prev, next, { listKey: listKey, fresh: fresh, keepArchived: noStamp, by: me() + ' (duplicate guard)', at: new Date().toISOString() });
  var out = g.list;
  g.merged.forEach(function(m){
    ALIAS[m.dupId] = { to: m.keepId, kind: m.kind, at: Date.now() };
    STATE.merged.push({ kind: m.kind, keepId: m.keepId, dupId: m.dupId, same: m.same, at: new Date().toISOString() }); if (STATE.merged.length > 100) STATE.merged.shift();
    try { console.log('[GC] NODUPES: ' + m.kind + ' ' + m.dupId + ' is an exact copy of ' + m.keepId + ' (same ' + m.same.join(', ') + ') — merged, not added twice.'); } catch (e) {}
    var lab = G.LABEL[m.kind] || m.kind;
    ST.call(W, function(){ toast('Already in the CRM — this ' + lab + ' was merged into the one you have (same ' + m.same.join(', ') + '). Not added twice.'); repointElsewhere(m.kind, m.dupId, m.keepId, listKey); }, 0);
  });
  g.likely.forEach(function(l){ askLikely(listKey, l); });
  return repointAliases(listKey, out);
}
W.__gcNoDupes = function(name, next, prev){ try { return guardList(name, next, prev); } catch (e) { STATE.errors++; warn(e); return next; } };
/* the setters that do not go through __gcSafeSetter (customers, change orders, payments): wrapped when the page assigns them */
function wrapSetter(name){
  try {
    var d = Object.getOwnPropertyDescriptor(W, name); if (d && (d.get || d.configurable === false)) return;
    var raw = W[name], wrapped = null;
    var mk = function(f){ if (typeof f !== 'function' || f.__gcNoDup) return f; var w = function(v){ var self = this;
      if (typeof v === 'function') { var fv = v; return f.call(self, function(prev){ return W.__gcNoDupes(name, fv(prev), prev); }); }
      if (Array.isArray(v)) return f.call(self, W.__gcNoDupes(name, v, IO[NAME_LIST[name]] ? IO[NAME_LIST[name]].get() : null));
      return f.apply(self, arguments); }; w.__gcNoDup = true; return w; };
    wrapped = mk(raw);
    Object.defineProperty(W, name, { configurable: true, enumerable: true, get: function(){ return wrapped; }, set: function(f){ wrapped = mk(f); } });
  } catch (e) { warn(e); }
}
['_setCustomers', '_gcSetCOs', '_setPayments'].forEach(wrapSetter);

/* ── 2. an approved / automatic merge (server op dup_merge) ── */
function findIn(listKey, id){ var io = IO[listKey]; var l = io ? io.get() : null; return arr(l).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
function has(a){ var d = (a && a.data) || {}; return !!(findIn(d.listKey, d.keepId) && findIn(d.dupListKey || d.listKey, d.dupId)); }
function applyMerge(a){
  var G = C(), d = (a && a.data) || {}; if (!G) return null;
  var lk = s(d.listKey), dk = s(d.dupListKey) || lk, io = IO[lk], io2 = IO[dk];
  if (!io || !io2 || typeof W[io.set] !== 'function' || typeof W[io2.set] !== 'function') return { ok: false, note: 'that list is not on this computer' };
  var keep = findIn(lk, d.keepId), dup = findIn(dk, d.dupId);
  if (!keep || !dup) return null;                                                        /* not on this computer yet */
  if (s(dup.mergedInto) === s(keep.id)) return { ok: true, note: 'already merged' };
  if (!G.live(keep)) return { ok: false, note: 'the record to keep is archived' };
  var kind = s(d.kind) || G.kindOf(lk, keep), j1 = s(keep.pid || keep.projectId || keep.jobId), j2 = s(dup.pid || dup.projectId || dup.jobId);
  if (/^(document|photo)$/.test(kind) && j1 && j2 && j1 !== j2) return { ok: false, note: 'on two different jobs: each job keeps its own' };   /* owner 12/21: the same file on two jobs is not a duplicate */
  if (kind === 'lead' && !d.byPerson) {   /* patch LEADDUP: looked at again with today's rule; two projects are never joined, whatever waits on the list */
    var L0 = arr(io.get()), p0 = G.leadPair(keep, dup, G.sharedOf(L0)), auto = d.auto || /^duplicate guard/i.test(s(a.approvedBy));
    if (p0.v === 'two' || (auto && !G.leadSure(keep, dup, L0))) return { ok: true, note: 'not the same lead: both stay' };
  }
  if (kind === 'job' && d.auto && G.compare(kind, keep, dup).outcome !== 'exact') return { ok: true, note: 'may be two jobs: not joined by itself' };   /* patch JOBAPART */
  var m = G.merge(kind, keep, dup, { by: s(a.approvedBy) || 'Duplicate guard', why: s(d.why) || 'duplicate' });
  if (!m.ok) return { ok: false, note: m.reason };
  try {
    W.__GC_NODUPES_APPLYING__ = true;
    var put = function(setName, rec){ W[setName](function(l){ return arr(l).map(function(x){ return x && s(x.id) === s(rec.id) ? rec : x; }); }); };
    put(io.set, m.kept); put(io2.set, m.archived);
  } finally { W.__GC_NODUPES_APPLYING__ = false; }
  var n = repointElsewhere(kind, s(dup.id), s(keep.id), '');
  STATE.applied.push({ kind: kind, keepId: s(keep.id), dupId: s(dup.id), at: new Date().toISOString(), links: n }); if (STATE.applied.length > 100) STATE.applied.shift();
  return { ok: true, note: 'merged ' + s(dup.id) + ' into ' + s(keep.id) + (n ? ' (' + n + ' link' + (n === 1 ? '' : 's') + ' moved)' : '') };
}

W._gcNoDupes = { guard: W.__gcNoDupes, applyMerge: applyMerge, has: has, alias: function(){ return Object.assign({}, ALIAS); },
  state: function(){ return { merged: STATE.merged.slice(), likely: STATE.likely.slice(), applied: STATE.applied.slice(), errors: STATE.errors, lastSend: STATE.lastSend }; } };
})(window);
