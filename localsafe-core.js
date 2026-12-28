/* localsafe-core.js — patch LOCALSAFE: never lose an edit (owner 12/17: "If data isn't saving to cloud it should always save locally
   and I get an alert … when I fix it, it'll save automatically … use everyone's local data as backup … like a blockchain").
   The pure rules — no storage, no network, no clock of its own. The CRM page (localsafe.js), the server
   (netlify/functions/localsafe.js, localsafe-scheduled.js) and the tests (tools/tests/test_LOCALSAFE_fn.mjs) use this same file.

   1. An OUTBOX entry is ONE record's change: { k: list key, id, f: { field: new value }, was: { field: hash of the value the cloud had
      (the base) | null }, at: { field: when it was changed }, u: the record's save stamp, t: when it was queued, why: reason }.
      diff(list, base) makes them; addEntries() merges a second change of the same record into the first (newest field wins, the
      oldest base is kept).
   2. applyEntries(list, entries, tombs) puts queued entries onto a list (the cloud's, or this device's after a pull):
        • a field the cloud did not change since the base takes the queued value;
        • a field both sides changed: lists of entries with ids (notes, activity, call log …) are UNIONED by id (notesUnion — the
          shared helper; the newest copy of the same entry wins); anything else: the newer change wins (the field's own stamp _fe[f].at
          when there is one, else the record's save stamp);
        • a record deleted (tombstone) or archived LATER than the queued edit is never brought back (skip 'deleted-later' /
          'archived-later'); one deleted EARLIER is not brought back either — it is parked for an admin ('deleted-before').
   3. Alerts: alertPlan() — a device with changes not sent for 30 minutes, or refused by the cloud (held / auth / refused), tells the
      admins once per reason per 6 hours; caughtUp when it clears. statusOf() is the tiny scrubbed status (counts, reasons, ages,
      role, device type — never a record, a name or an address).
   4. Team backup: digestList() (count + hash of the ids), crossCheck() (the cloud has noticeably fewer records than most devices),
      restoreRows() / restoreApply() (side by side; a restore needs an admin's tap — never automatic). */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root && !root.GCLocalSafeCore) root.GCLocalSafeCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function(){
'use strict';
var META = { updatedAt: 1, updated_at: 1, savedAt: 1, updatedBy: 1, modified: 1, _fe: 1, _ls: 1 };
var HOUR = 3600e3, MIN = 60e3;
var ALERT_AGE_MS = 30 * MIN, ALERT_GAP_MS = 6 * HOUR;
var HARD = { held: 1, auth: 1, refused: 1 };
var REASON_WORDS = {
  held: 'this copy of the CRM was out of date, so the cloud held its saves',
  auth: 'the sign-in expired, so the cloud refused the saves',
  refused: 'the cloud refused the saves (not allowed / too big)',
  server: 'the cloud database answered with an error',
  timeout: 'the cloud database did not answer',
  offline: 'no internet connection'
};
var LIST_LABEL = { projects: 'Jobs', leads: 'Leads', customers: 'Customers', schedule: 'Schedule', estimates: 'Estimates', invs: 'Invoices',
  expenses: 'Expenses', subs: 'Subs', vendors: 'Vendors', cos: 'Change orders', punch: 'Punch list', logs: 'Daily logs', projectDocs: 'Photos and documents',
  bidLists: 'Bids', inspections: 'Inspections', warrs: 'Warranties', timesheets: 'Time sheets', candidates: 'Candidates', scopes: 'Scopes',
  projectPayments: 'Payments', gcAcctRegister: 'Accounting register', users: 'People' };

function s(v){ return v == null ? '' : String(v); }
function isObj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
/* the same value always gives the same text, whatever order its keys were written in */
function stable(v){
  if (v === undefined) return '\u0000u';
  if (v === null || typeof v !== 'object') { try { return JSON.stringify(v); } catch (e) { return s(v); } }
  if (Array.isArray(v)) { var a = '['; for (var i = 0; i < v.length; i++) a += (i ? ',' : '') + stable(v[i]); return a + ']'; }
  var ks = Object.keys(v).sort(), o = '{';
  for (var j = 0; j < ks.length; j++) { if (v[ks[j]] === undefined) continue; o += (o.length > 1 ? ',' : '') + JSON.stringify(ks[j]) + ':' + stable(v[ks[j]]); }
  return o + '}';
}
/* FNV-1a twice (two seeds) + the length — a fingerprint, not a secret */
function fnv(t){
  t = s(t); var h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822507) >>> 0; }
  return t.length.toString(36) + ':' + ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8);
}
function fh(v){ return fnv(stable(v)); }
function idOf(r){ if (!isObj(r)) return ''; var id = r.id != null && r.id !== '' ? r.id : r._id; return id == null ? '' : s(id); }
function stampOf(r){ return isObj(r) ? s(r.updatedAt || r.updated_at || r.savedAt || r.modified || '') : ''; }
function fieldStamp(r, f){ var fe = isObj(r) && isObj(r._fe) && r._fe[f]; return s((fe && (fe.at || fe.t)) || stampOf(r)); }
function maxS(){ var m = ''; for (var i = 0; i < arguments.length; i++) { var v = s(arguments[i]); if (v > m) m = v; } return m; }
/* archived / deleted (kept, marked): when — '' when it is not */
function archivedAt(r){
  if (!isObj(r)) return '';
  var on = r.archived === true || r.deleted === true || r._archived === true || /^(archived|deleted)$/i.test(s(r.status)) || !!r.archivedAt || !!r.deletedAt;
  if (!on) return '';
  var fe = isObj(r._fe) ? (r._fe.archived || r._fe.deleted || r._fe.status) : null;
  return maxS(r.archivedAt, r.deletedAt, fe && fe.at) || stampOf(r) || '0';
}
function fieldHashes(r){ var o = {}; Object.keys(r).forEach(function(f){ if (!META[f]) o[f] = fh(r[f]); }); return o; }
/* the base: what the cloud had, per record — { id: { h: record hash, f: { field: hash } } } */
function baseOf(list){
  var b = {};
  (Array.isArray(list) ? list : []).forEach(function(r){ var id = idOf(r); if (!id) return; var f = fieldHashes(r), h = fnv(stable(f)); b[id] = { h: h, f: f }; });
  return b;
}
function recHash(r){ return fnv(stable(fieldHashes(r))); }

/* ── notes / activity / call log: a union by id (the shared helper; fix-pmjan's note merge can call GCLocalSafeCore.notesUnion) ── */
function itemTs(x){ var t = ''; if (isObj(x)) ['updatedAt', 'editedAt', 'decidedAt', 'deletedAt', 'removedAt', 'doneAt', 'at', 'createdAt', 'date'].forEach(function(k){ var v = s(x[k]); if (v > t) t = v; }); return t; }
function isIdList(v){ if (!Array.isArray(v) || !v.length) return false; for (var i = 0; i < v.length; i++) { var x = v[i]; if (!isObj(x) || x.id == null || x.id === '') return false; } return true; }
function notesUnion(a, b){
  a = Array.isArray(a) ? a : []; b = Array.isArray(b) ? b : [];
  var at = {}, out = a.slice();
  out.forEach(function(x, i){ if (isObj(x) && x.id != null) at[s(x.id)] = i; });
  b.forEach(function(x){
    if (!isObj(x) || x.id == null) { if (out.map(stable).indexOf(stable(x)) < 0) out.push(x); return; }
    var k = s(x.id);
    if (!(k in at)) { at[k] = out.length; out.push(x); return; }
    var cur = out[at[k]];
    if (stable(cur) !== stable(x) && itemTs(x) > itemTs(cur)) out[at[k]] = x;
  });
  return out;
}

/* ── 1. what this device changed, per record ── */
/* opts: { now (ms), since (iso: with no base, the records saved after this), why } */
function diff(key, list, base, opts){
  opts = opts || {}; var now = +opts.now || Date.now(), nowI = new Date(now).toISOString();
  var since = s(opts.since || new Date(now - 24 * HOUR).toISOString());
  var out = [];
  if (!Array.isArray(list)) {   /* a whole value (a setting, the delete map): this device's copy is the newest — the entry only marks it as not sent */
    if (list === undefined || list === null) return out;
    return [{ k: key, id: '*', f: {}, was: {}, at: {}, u: nowI, t: now, why: opts.why || '', whole: true }];
  }
  list.forEach(function(r){
    var id = idOf(r); if (!id) return;
    var b = base ? base[id] : null;
    if (base && b && b.h === recHash(r)) return;
    if (!base && !(stampOf(r) > since)) return;
    var e = { k: key, id: id, f: {}, was: {}, at: {}, u: stampOf(r) || nowI, t: now, why: opts.why || '' };
    if (base && !b) e.isNew = true;
    Object.keys(r).forEach(function(f){
      if (META[f]) return;
      var h = fh(r[f]);
      if (b && b.f && b.f[f] === h) return;
      e.f[f] = r[f]; e.was[f] = b && b.f ? (b.f[f] || fh(undefined)) : null; e.at[f] = fieldStamp(r, f) || nowI;
      var w = opts.itemsWas ? itemsWas(opts.itemsWas(id, f), r[f]) : null; if (w) { e.iw = e.iw || {}; e.iw[f] = w; }
    });
    if (!Object.keys(e.f).length) return;
    if (isObj(r._fe)) { var fe = {}; Object.keys(e.f).forEach(function(f){ if (r._fe[f]) fe[f] = r._fe[f]; }); if (Object.keys(fe).length) e.fe = fe; }
    out.push(e);
  });
  return out;
}
/* a tick on one line of a list (an RFI answered, a punch item done) carries no time of its own, so against a newer copy it was taken for the older
   one and was gone: what each changed part of a line was before → { line id: { part: [hash] } } (was = the list both had) */
function itemsWas(was, v){
  if (!isIdList(was) || !isIdList(v)) return null;
  var o = null, m = {}; was.forEach(function(x){ m[s(x.id)] = x; });
  v.forEach(function(x){ var k = s(x.id), y = m[k]; if (!y) return;
    Object.keys(Object.assign({}, y, x)).forEach(function(p){ var h = fh(y[p]); if (h === fh(x[p])) return; o = o || {}; (o[k] = o[k] || {})[p] = [h]; }); });
  return o;
}
/* c = the cloud's list, v = ours: every line of both; on a line changed here, our changed parts go onto the cloud's line where the cloud still has
   what we changed (or our line is the newer one) */
function linesJoin(c, v, iw){
  var out = notesUnion(c, v), cm = {}, vm = {}; c.forEach(function(x){ cm[s(x.id)] = x; }); v.forEach(function(x){ vm[s(x.id)] = x; });
  return out.map(function(x){
    var k = s(x.id), w = iw && iw[k], a = cm[k], b = vm[k]; if (!w || !a || !b) return x;
    var newer = itemTs(b) > itemTs(a), o = Object.assign({}, a);
    Object.keys(w).forEach(function(p){ if (!newer && w[p].indexOf(fh(a[p])) < 0) return; if (b[p] === undefined) delete o[p]; else o[p] = b[p]; });
    return o;
  });
}
/* changed and changed back before it went up: that part is no change any more, or the first change would come back later. Only asked while nothing
   came in from the cloud since the entry was made (base = the same base), so what the list says is what the person made of it */
function takenBack(o, key, list, base){
  if (!base || !Array.isArray(list)) return 0; var at = {}, n = 0; list.forEach(function(r){ var id = idOf(r); if (id) at[id] = r; });
  Object.keys(o.items).forEach(function(k){
    var e = o.items[k], r = e.k === key && at[e.id], b = r && base[e.id]; if (!b || e.isNew) return;
    Object.keys(e.f).forEach(function(f){ if (!e.was || e.was[f] == null || e.was[f] !== (b.f[f] || fh(undefined)) || fh(r[f]) !== e.was[f]) return;
      delete e.f[f]; delete e.was[f]; delete e.at[f]; if (e.iw) delete e.iw[f]; if (e.fe) delete e.fe[f]; n++; });
    if (!Object.keys(e.f).length) delete o.items[k];
  });
  return n;
}
/* a second change of the same record: newest field wins, the first base and first time are kept */
function mergeEntry(p, n){
  if (!p) return n;
  var e = { k: p.k, id: p.id, f: Object.assign({}, p.f), was: Object.assign({}, p.was), at: Object.assign({}, p.at), u: maxS(p.u, n.u), t: Math.min(+p.t || +n.t, +n.t || +p.t), why: n.why || p.why };
  if (p.isNew || n.isNew) e.isNew = true;
  if (p.fe || n.fe) e.fe = Object.assign({}, p.fe || {}, n.fe || {});
  if (p.iw || n.iw) { e.iw = JSON.parse(JSON.stringify(p.iw || {})); Object.keys(n.iw || {}).forEach(function(f){ var F = e.iw[f] = e.iw[f] || {}; Object.keys(n.iw[f]).forEach(function(i){ var L = F[i] = F[i] || {}; Object.keys(n.iw[f][i]).forEach(function(k){ L[k] = (L[k] || []).concat(n.iw[f][i][k].filter(function(h){ return !(L[k] && L[k].indexOf(h) > -1); })).slice(-6); }); }); }); }
  Object.keys(n.f).forEach(function(f){
    if (!(f in e.f) || s(n.at[f]) >= s(e.at[f])) { e.f[f] = n.f[f]; e.at[f] = n.at[f]; }
    if (!(f in e.was)) e.was[f] = n.was[f];
  });
  ['tries', 'whyAt', 'reasons'].forEach(function(k){ if (p[k] != null) e[k] = p[k]; });
  return e;
}

/* ── 2. put queued entries onto a list ── */
function tombAt(tombs, key, id){
  if (!tombs) return '';
  var v = tombs[key + ':' + id]; if (v == null && key === 'invs') v = tombs['invoices:' + id];
  if (v == null || v === false) return '';
  if (v === true || v === 1) return '0';
  return typeof v === 'number' ? new Date(v).toISOString() : s(v);
}
function entryTime(e){ var m = s(e.u); Object.keys(e.at || {}).forEach(function(f){ if (s(e.at[f]) > m) m = s(e.at[f]); }); return m; }
/* patch OUTBACK: changed again later (and maybe right back): the later one stands, whatever it looks like. A job's fields carry their own time; the paid part of a bill has its history */
var PAIDPART = /^(status|paid|paidDate|lastPaidDate|openBalance|amountPaid|partialPaid|checkNo|payMethod|payInfo)$/;
function decidedLater(cur, e, f){
  var fe = isObj(cur._fe) && cur._fe[f], at = s(e.at && e.at[f]); if (!at) return false;
  if (fe && s(fe.at || fe.t) > at) return true;
  return /^inv(s|oices)$/.test(e.k) && PAIDPART.test(f) && Array.isArray(cur.payHistory) && cur.payHistory.some(function(h){ return h && /^(record|edit|undo)$/.test(s(h.kind)) && s(h.at) > at; });
}
function applyEntry(cur, e, tombs){
  var tA = tombAt(tombs, e.k, e.id), et = entryTime(e);
  if (tA) return { rec: cur, changed: false, skip: tA > et ? 'deleted-later' : 'deleted-before' };
  if (e.id === '*') return { rec: cur, changed: false };   /* a whole value: never written back over this device's newer copy */
  if (!isObj(cur)) {
    if (!e.isNew) return { rec: cur, changed: false, skip: 'gone-from-list' };   /* taken off this device's list since (a delete not seen yet): never brought back by an edit */
    var r0 = Object.assign({ id: e.id }, e.f); if (e.u) r0.updatedAt = e.u; if (e.fe) r0._fe = Object.assign({}, e.fe);
    return { rec: r0, changed: true, created: true };
  }
  var aA = archivedAt(cur);
  if (aA && aA > et) return { rec: cur, changed: false, skip: 'archived-later' };   /* archived after the edit: never brought back */
  var rec = null, took = [];
  Object.keys(e.f).forEach(function(f){
    var c = cur[f], v = e.f[f], hc = fh(c), hv = fh(v);
    if (hc === hv) return;
    var next, take = false;
    if (isIdList(c) && isIdList(v)) { next = linesJoin(c, v, e.iw && e.iw[f]); take = fh(next) !== hc; }
    else if (decidedLater(cur, e, f)) return;
    else if (e.was && e.was[f] != null && hc === e.was[f]) { next = v; take = true; }   /* the cloud did not change it since: ours */
    else if (s(e.at[f]) >= fieldStamp(cur, f)) { next = v; take = true; }              /* both changed: the newer */
    if (!take) return;
    rec = rec || Object.assign({}, cur);
    if (next === undefined) delete rec[f]; else rec[f] = next;
    took.push(f);
  });
  if (!rec) return { rec: cur, changed: false };
  var u = maxS(stampOf(cur), e.u); if (u) rec.updatedAt = u;
  if (e.fe) { var fe = Object.assign({}, isObj(cur._fe) ? cur._fe : {}); took.forEach(function(f){ if (e.fe[f]) fe[f] = e.fe[f]; }); rec._fe = fe; }
  return { rec: rec, changed: true, took: took };
}
function applyEntries(list, entries, tombs){
  var isList = Array.isArray(list), out = isList ? list.slice() : list, at = {}, applied = [], skipped = [], changed = false;
  if (isList) out.forEach(function(r, i){ var id = idOf(r); if (id && !(id in at)) at[id] = i; });
  (entries || []).forEach(function(e){
    if (!e || !e.id) return;
    if (e.id === '*') { applied.push(e.id); return; }
    if (!isList) { skipped.push({ k: e.k, id: e.id, why: list == null ? 'no-list' : 'shape' }); return; }   /* this device's list could not be read: never written over */
    var i = e.id in at ? at[e.id] : -1;
    var r = applyEntry(i > -1 ? out[i] : null, e, tombs);
    if (r.skip) { skipped.push({ k: e.k, id: e.id, why: r.skip }); return; }
    applied.push(e.id);
    if (!r.changed) return;
    changed = true;
    if (i > -1) out[i] = r.rec; else { at[e.id] = out.length; out.push(r.rec); }
  });
  return { list: out, applied: applied, skipped: skipped, changed: changed };
}
/* the list already carries the entry (nothing left to put on it) */
function reflected(list, e, tombs){ var r = applyEntries(list, [e], tombs); return !r.changed; }

/* ── the outbox: a plain object kept by the page (IndexedDB) — { v, items: { 'k|id': entry }, sent: [], parked: [], alerts: {}, open: {} } ── */
function newOutbox(){ return { v: 1, items: {}, sent: [], parked: [], alerts: {}, open: {} }; }
function okOutbox(o){ if (!isObj(o) || o.v !== 1) return newOutbox(); ['items', 'alerts', 'open'].forEach(function(k){ if (!isObj(o[k])) o[k] = {}; }); ['sent', 'parked'].forEach(function(k){ if (!Array.isArray(o[k])) o[k] = []; }); return o; }
function addEntries(o, entries, why, now){
  o = okOutbox(o); now = +now || Date.now(); var n = 0;
  (entries || []).forEach(function(e){
    if (!e || !e.k || !e.id) return;
    var k = e.k + '|' + e.id, p = o.items[k];
    e = Object.assign({}, e, { why: why || e.why || '' });
    var m = mergeEntry(p, e); m.why = why || m.why; m.whyAt = now; m.reasons = Object.assign({}, (p && p.reasons) || {}); if (m.why && !m.reasons[m.why]) m.reasons[m.why] = now;
    o.items[k] = m; n++;
  });
  return n;
}
/* the same records, a new reason (held → offline …) without a new copy of the record */
function setReason(o, key, why, now){ o = okOutbox(o); now = +now || Date.now(); var n = 0; Object.keys(o.items).forEach(function(k){ var e = o.items[k]; if (key && e.k !== key) return; e.why = why; e.whyAt = now; e.reasons = e.reasons || {}; if (!e.reasons[why]) e.reasons[why] = now; n++; }); return n; }
function pending(o, key){ o = okOutbox(o); return Object.keys(o.items).map(function(k){ return o.items[k]; }).filter(function(e){ return !key || e.k === key; }); }
function keysOf(o){ var m = {}; pending(o).forEach(function(e){ m[e.k] = 1; }); return Object.keys(m); }
/* sent: kept in a short archive (what went, when) — the record itself is in the list */
function markSent(o, key, ids, now){
  o = okOutbox(o); now = +now || Date.now(); var n = 0, want = ids ? {} : null; if (ids) ids.forEach(function(id){ want[s(id)] = 1; });
  Object.keys(o.items).forEach(function(k){ var e = o.items[k]; if (e.k !== key || (want && !want[e.id])) return; o.sent.push({ k: e.k, id: e.id, t: e.t, sentAt: now, why: e.why }); delete o.items[k]; n++; });
  if (o.sent.length > 300) o.sent = o.sent.slice(-300);
  return n;
}
/* parked: not put on the list by itself (deleted / archived later) — kept, with the change, for an admin */
function park(o, key, id, why, now){
  o = okOutbox(o); var k = key + '|' + id, e = o.items[k]; if (!e) return false;
  o.parked.push(Object.assign({}, e, { parked: why, parkedAt: +now || Date.now() })); delete o.items[k];
  if (o.parked.length > 2000) o.parked = o.parked.slice(-2000);
  return true;
}
function summary(o, now){
  o = okOutbox(o); now = +now || Date.now();
  var L = pending(o), r = {}, keys = {}, oldest = 0;
  L.forEach(function(e){
    var t = +e.t || now; if (!oldest || t < oldest) oldest = t;
    var w = e.why || 'timeout'; r[w] = r[w] || { n: 0, since: t }; r[w].n++; if (t < r[w].since) r[w].since = t;
    keys[e.k] = (keys[e.k] || 0) + 1;
  });
  return { n: L.length, oldest: oldest || 0, ageMin: oldest ? Math.floor((now - oldest) / MIN) : 0, reasons: r, keys: keys, parked: o.parked.length };
}
function classify(status, opt){
  opt = opt || {}; var st = +status || 0;
  if (opt.held) return 'held';
  if (st === 401 || /jwt|expired|sign.?in/i.test(s(opt.why))) return 'auth';
  if (st >= 400 && st < 500 && st !== 408 && st !== 429) return 'refused';
  if (st >= 500 || st === 429) return 'server';
  if (opt.online === false) return 'offline';
  return 'timeout';
}

/* ── 3. alerts ── */
/* which reasons to tell the admins about now ({ send: [reason], clear }) — o.alerts[reason] = last told (ms), o.open = told, not cleared */
function alertPlan(o, now, opts){
  o = okOutbox(o); now = +now || Date.now(); opts = opts || {};
  var age = +opts.ageMs || ALERT_AGE_MS, gap = +opts.gapMs || ALERT_GAP_MS, sm = summary(o, now), send = [];
  Object.keys(sm.reasons).forEach(function(w){
    var x = sm.reasons[w], due = HARD[w] || now - x.since >= age;
    if (!due) return;
    var last = +o.alerts[w] || 0;
    if (last && now - last < gap) return;
    send.push(w);
  });
  return { send: send, clear: sm.n === 0 && Object.keys(o.open).length > 0, summary: sm };
}
function told(o, reasons, now){ o = okOutbox(o); now = +now || Date.now(); (reasons || []).forEach(function(w){ o.alerts[w] = now; o.open[w] = now; }); }
function cleared(o){ o = okOutbox(o); o.open = {}; }
var ROLE_RX = /^[A-Za-z][A-Za-z &/-]{1,39}$/;
/* the tiny status a device sends (no record, no name, no address) */
function statusOf(o, now, who){
  who = who || {}; var sm = summary(o, now), reasons = {};
  Object.keys(sm.reasons).forEach(function(w){ if (REASON_WORDS[w]) reasons[w] = { n: sm.reasons[w].n, since: new Date(sm.reasons[w].since).toISOString() }; });
  var lists = {}; Object.keys(sm.keys).forEach(function(k){ if (/^[A-Za-z0-9_]{1,40}$/.test(k)) lists[k] = sm.keys[k]; });
  return { v: 1, n: sm.n, oldest: sm.oldest ? new Date(sm.oldest).toISOString() : '', reasons: reasons, lists: lists,
    role: ROLE_RX.test(s(who.role)) ? s(who.role) : 'Staff', kind: /^(phone|tablet|computer)$/.test(s(who.kind)) ? s(who.kind) : 'computer' };
}
function cleanStatus(b){
  if (!isObj(b)) return null;
  var n = Math.max(0, Math.min(100000, Math.floor(+b.n || 0))), reasons = {}, lists = {};
  if (isObj(b.reasons)) Object.keys(b.reasons).forEach(function(w){ var x = b.reasons[w]; if (!REASON_WORDS[w] || !isObj(x)) return; var t = Date.parse(s(x.since)); reasons[w] = { n: Math.max(0, Math.min(100000, Math.floor(+x.n || 0))), since: isFinite(t) ? new Date(t).toISOString() : '' }; });
  if (isObj(b.lists)) Object.keys(b.lists).slice(0, 60).forEach(function(k){ if (/^[A-Za-z0-9_]{1,40}$/.test(k)) lists[k] = Math.max(0, Math.min(100000, Math.floor(+b.lists[k] || 0))); });
  var t = Date.parse(s(b.oldest));
  return { n: n, oldest: isFinite(t) ? new Date(t).toISOString() : '', reasons: reasons, lists: lists,
    role: ROLE_RX.test(s(b.role)) ? s(b.role) : 'Staff', kind: /^(phone|tablet|computer)$/.test(s(b.kind)) ? s(b.kind) : 'computer' };
}
function clock(iso, now){
  var t = Date.parse(s(iso)); if (!isFinite(t)) return 'a while ago';
  try {
    var tz = 'America/Chicago', d = new Date(t);
    var day = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d), today = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(+now || Date.now()));
    var hm = d.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
    return day === today ? hm : d.toLocaleDateString('en-US', { timeZone: tz, month: 'short', day: 'numeric' }) + ' ' + hm;
  } catch (e) { return s(iso).slice(11, 16); }
}
function alertText(st, reason, now){
  var x = st.reasons && st.reasons[reason], n = x ? x.n : st.n, since = (x && x.since) || st.oldest;
  return '⚠ ' + (st.role || 'Staff') + ' on ' + (st.kind || 'computer') + ' has ' + n + ' change' + (n === 1 ? '' : 's') + ' not saved to the cloud since ' + clock(since, now) + ' — ' + (REASON_WORDS[reason] || reason);
}
function caughtUpText(st){ return '✅ caught up — ' + (st.role || 'Staff') + ' on ' + (st.kind || 'computer') + ': every change on that device is saved to the cloud'; }

/* ── 4. team backup ── */
function digestList(list){
  var L = Array.isArray(list) ? list : [], ids = [], live = 0;
  L.forEach(function(r){ var id = idOf(r); if (!id) return; ids.push(id); if (!archivedAt(r)) live++; });
  ids.sort();
  return { n: ids.length, live: live, h: fnv(ids.join('\n')) };
}
function median(a){ a = a.slice().sort(function(x, y){ return x - y; }); var m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); }
/* cloud: { key: { n } }; reports: [{ dev, at, lists: { key: { n, h } } }] → [{ key, label, cloud, devices, have, msg }] */
function crossCheck(cloud, reports, opts){
  opts = opts || {}; var now = +opts.now || Date.now(), maxAge = +opts.maxAgeMs || 3 * 24 * HOUR, minDev = +opts.minDevices || 2, out = [];
  var fresh = (reports || []).filter(function(r){ var t = Date.parse(s(r && r.at)); return r && isObj(r.lists) && isFinite(t) && now - t <= maxAge; });
  var byDev = {}; fresh.forEach(function(r){ var d = s(r.dev); if (!byDev[d] || s(r.at) > s(byDev[d].at)) byDev[d] = r; });
  var reps = Object.keys(byDev).map(function(d){ return byDev[d]; });
  Object.keys(cloud || {}).forEach(function(key){
    var c = +((cloud[key] || {}).n) || 0, have = reps.map(function(r){ return r.lists[key]; }).filter(function(x){ return isObj(x) && isFinite(+x.n); });
    if (have.length < minDev) return;
    var gapN = Math.max(+opts.minGap || 3, Math.ceil(c * (+opts.pct || 0.01))), more = have.filter(function(x){ return +x.n >= c + gapN; });
    if (more.length < minDev || more.length * 2 <= have.length) return;   /* most devices, and at least two */
    var dn = median(more.map(function(x){ return +x.n; })), label = LIST_LABEL[key] || key;
    out.push({ key: key, label: label, cloud: c, devices: more.length, have: dn, msg: '🧩 ' + label + ' list: cloud has ' + c + ', ' + more.length + ' devices have ' + dn + ' — check' });
  });
  return out;
}
/* side by side: the cloud's copy (or null: missing / deleted) and each device's copy */
function restoreRows(cloudRec, copies){
  copies = (copies || []).filter(function(c){ return c && isObj(c.rec); });
  var fs = {};
  [cloudRec].concat(copies.map(function(c){ return c.rec; })).forEach(function(r){ if (isObj(r)) Object.keys(r).forEach(function(f){ if (f !== '_fe') fs[f] = 1; }); });
  var rows = Object.keys(fs).sort(function(a, b){ return (a === 'id' ? -1 : b === 'id' ? 1 : 0) || a.localeCompare(b); }).map(function(f){
    var cv = isObj(cloudRec) ? cloudRec[f] : undefined, vals = copies.map(function(c){ return c.rec[f]; });
    var hs = [fh(cv)].concat(vals.map(fh));
    return { field: f, cloud: cv, copies: vals, differs: hs.some(function(h){ return h !== hs[0]; }) };
  });
  return { rows: rows, copies: copies.map(function(c){ return { dev: c.dev, role: c.role, kind: c.kind, at: c.at, stamp: stampOf(c.rec), archived: !!archivedAt(c.rec) }; }), cloudMissing: !isObj(cloudRec) };
}
/* a restore puts the chosen copy back — only from an admin's own tap (tap = { trusted: true, admin: true, at }) */
function restoreApply(list, rec, tap){
  if (!tap || tap.trusted !== true || tap.admin !== true) throw new Error('A restore needs an admin to tap Restore.');
  var id = idOf(rec); if (!id) throw new Error('That copy has no id.');
  var L = Array.isArray(list) ? list.slice() : [], i = -1;
  L.forEach(function(r, j){ if (idOf(r) === id && i < 0) i = j; });
  var prev = i > -1 ? L[i] : null;
  var now = new Date(+tap.at || Date.now()).toISOString();
  var put = Object.assign({}, rec, { updatedAt: maxS(stampOf(rec), stampOf(prev), now), restoredAt: now });
  if (i > -1) L[i] = put; else L.push(put);
  return { list: L, prev: prev, rec: put };
}

/* a record an admin restored stays back: the delete marks older than the restore are lifted (the CRM's delete list only ever grows,
   so every copy of it — the cloud's and each device's — has to let go of that one mark). restores = [{ key, rid, at }] */
function liftTombs(map, restores){
  if (!map || typeof map !== 'object' || Array.isArray(map)) return { map: map, lifted: [] };
  var out = null, lifted = [];
  (Array.isArray(restores) ? restores : []).forEach(function(r){
    if (!r || !r.key || !r.rid) return;
    var k = s(r.key) + ':' + s(r.rid), src = out || map; if (!(k in src)) return;
    var v = src[k], t = typeof v === 'number' ? v : Date.parse(s(v)); if (!isFinite(t)) t = 0;
    var at = Date.parse(s(r.at)); if (!isFinite(at) || t > at) return;   /* deleted again after the restore: that delete stands */
    if (!out) out = Object.assign({}, map);
    delete out[k]; lifted.push(k);
  });
  return { map: out || map, lifted: lifted };
}

/* a whole-list save made from an older copy (about 50 places save a whole list from their own copy in memory, and the last write won):
   a record that is newer on this device's disk is never put back to the older copy. Per record, by its own save stamp; a field the
   older copy changed with its own newer field stamp (_fe) still lands, a field only it has is kept, notes / logs keep both sides' entries.
   recent = { id: 1 } — records a person on this device just changed (an Undo puts back an older copy on purpose). → { list, kept: [ids] } */
function ms(v){ if (typeof v === 'number') return v; var t = s(v); if (/^\d{10,}$/.test(t)) return +t; var n = Date.parse(t); return isFinite(n) ? n : 0; }
/* join (patch PAYKEEP): bills and invoices — the kept copy first takes the payment only the other copy knows; a mix of the two (its history and check number, but "approved") is never made */
function guardList(inc, cur, recent, join){
  if (!Array.isArray(inc) || !Array.isArray(cur) || !cur.length) return { list: inc, kept: [] };
  recent = recent || {};
  var byId = {}; cur.forEach(function(r){ var id = idOf(r); if (id && !(id in byId)) byId[id] = r; });
  var out = null, kept = [];
  inc.forEach(function(r, i){
    var id = idOf(r), c = id && byId[id];
    if (!c || c === r || recent[id]) return;
    var sc = ms(stampOf(c)), si = ms(stampOf(r));
    if (!(sc > si)) return;
    if (join) { try { c = join(c, r) || c; } catch (e) {} }
    var m = Object.assign({}, c);
    Object.keys(r).forEach(function(f){
      if (META[f] || f === '_fe') return;
      if (!(f in c)) { m[f] = r[f]; return; }
      if (isIdList(c[f]) && isIdList(r[f])) { var u = notesUnion(c[f], r[f]); if (fh(u) !== fh(c[f])) m[f] = u; return; }
      var fr = isObj(r._fe) && r._fe[f], fc = isObj(c._fe) && c._fe[f];
      if (fr && ms(fr.at || fr.t) > ms(fc ? (fc.at || fc.t) : stampOf(c))) { m[f] = r[f]; if (!isObj(m._fe)) m._fe = {}; else m._fe = Object.assign({}, m._fe); m._fe[f] = fr; }
    });
    if (fh(m) === fh(r)) return;
    if (!out) out = inc.slice();
    out[i] = m; kept.push(id);
  });
  return { list: out || inc, kept: kept };
}

return { META: META, HARD: HARD, REASON_WORDS: REASON_WORDS, LIST_LABEL: LIST_LABEL, ALERT_AGE_MS: ALERT_AGE_MS, ALERT_GAP_MS: ALERT_GAP_MS,
  stable: stable, fnv: fnv, fh: fh, idOf: idOf, stampOf: stampOf, fieldStamp: fieldStamp, archivedAt: archivedAt, baseOf: baseOf, takenBack: takenBack, recHash: recHash,
  notesUnion: notesUnion, isIdList: isIdList, liftTombs: liftTombs, guardList: guardList, diff: diff, mergeEntry: mergeEntry, applyEntry: applyEntry, applyEntries: applyEntries, reflected: reflected,
  newOutbox: newOutbox, okOutbox: okOutbox, addEntries: addEntries, setReason: setReason, pending: pending, keysOf: keysOf, markSent: markSent, park: park,
  summary: summary, classify: classify, alertPlan: alertPlan, told: told, cleared: cleared, statusOf: statusOf, cleanStatus: cleanStatus,
  alertText: alertText, caughtUpText: caughtUpText, clock: clock, digestList: digestList, crossCheck: crossCheck, restoreRows: restoreRows, restoreApply: restoreApply };
});
