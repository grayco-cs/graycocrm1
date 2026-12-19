/* scopestore-sync.js — patch SCOPESTORE (owner 12/17): the CRM page side of the storage redesign. Rules: /scopestore-core.js.
   EVERYTHING HERE IS OFF until a switch is turned on (docs/STORAGE.md has the order and how to undo each one):

     gc_senthash_on  stage 1   one "already in the cloud" fingerprint per list, shared by the three uploaders (_gcPushAll, the
                               union push next to the cross-browser pull, the live push): a list the cloud already holds is never
                               sent again.
     gc_kvpatch_on   stage 1   a changed list sends only its changed records (gc_kv_patch, docs/storage-stage1.sql) — a job note,
                               a lead note, a status: one record, not the whole list. A conflict (someone changed the same record)
                               is merged with the CRM's own union rule and sent again. Chunked lists, the people list and the
                               documents list still go whole.
     gc_ping_on      stage 1   the live feed listens to gc_kv_ping (key + time) instead of whole lists.
     gc_rec_read     stage 2b  jobs / leads / schedule / documents / estimates / invoices / change orders / expenses come from gc_rec:
                               this device keeps its own copy (IndexedDB "gc_scopestore"), opens from it, then asks only "what changed
                               after rev N" (1000 at a time) and rebuilds the same lists for the same screens (_gcApplySync). Those
                               lists are no longer downloaded whole from gc_kv. When signing in and when the app comes back to the
                               screen (no timers), a person who only sees their own work drops what they no longer have.
                               Jobs closed 90+ days ago (closedAt) and archived records load only when asked (_gcScope.loadCold).
     gc_rec_write    stage 2c  changed records are saved with gc_rec_put_many (the changed fields, merged in the database by field stamps;
                               an older build's whole-record save: base rev, a conflict is merged and sent again);
                               the three uploaders no longer send those lists whole. docs/storage-rec-writeback.sql copies every saved
                               record back into gc_kv, so old builds and the server functions see it.
     gc_bigscreen_on admin     very long lists on a screen (thousands of rows) are drawn only where they are on the screen
                               (content-visibility) — the admin's jobs / leads / schedule stay fast with the whole company in them.

   AUTOMATIC (patch PAIDCHECKS part C, owner 12/19: "Pms not named admin only see their work — that is a code not a switch"): when
   someone signs in and when the app comes back to the screen (no timers) the CRM asks the database what is installed
   (rpc gc_pm_own_work_status, from the one paste docs/pm-own-work.sql) and turns each piece on by itself:
     stage1 (gc_kv_patch + gc_kv_ping)           → gc_senthash_on, gc_kvpatch_on, gc_ping_on
     rec + writeback (gc_rec, copied back)       → gc_rec_read, gc_rec_write
     rec, for an admin or the office (by role)  → gc_bigscreen_on
   A piece that is not there stays off, silently, exactly as before. Who sees what is the database's rule (gc_me_scoped), which
   switches itself on a day after the paste (gc_scope_ready) — nothing here is by name.
   The old switches still work as an EMERGENCY OFF (and a forced ON): the company row gc_kv "gc_storage_switches"
   ({ "gc_rec_write": false, … }) and, on one device, localStorage "gc_storage_sw". A switch that is not set = automatic.
   No new timers that call the cloud. Console: _gcScope.stats(), _gcScope.switches(). */
(function(W, D){
'use strict';
if (W._gcScope) return;
var C = W.GCScopeCore;
var OFF = { on: function(){ return false; }, push: function(){ return Promise.resolve(false); }, seen: function(){}, sent: function(){}, unknown: function(){}, pullSkip: function(){ return false; }, realtimeTable: function(){ return 'gc_kv'; } };
if (!C) { W._gcScope = OFF; return; }
var SW = ['gc_senthash_on', 'gc_kvpatch_on', 'gc_ping_on', 'gc_rec_read', 'gc_rec_write', 'gc_bigscreen_on'];
var LS_DEV = 'gc_storage_sw', LS_CO = 'gc_storage_sw_co', CO_KEY = 'gc_storage_switches', MARK_KEY = 'gc_pm_own_work';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function jget(k){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
function jset(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
var stats = { pushes: 0, sameSkipped: 0, patches: 0, patchRecs: 0, patchBytes: 0, patchConflicts: 0, patchFallback: 0, recPuts: 0, recPutBytes: 0, recConflicts: 0,
  recFetches: 0, recBytesIn: 0, recRows: 0, rebuilds: 0, rebuildMs: 0, workerRebuilds: 0, openMs: 0, firstApplyMs: 0, syncMs: 0, scopeDropped: 0, scopeChecks: 0, cold: 0, errors: [] };
function oops(where, e){ try { stats.errors.push(where + ': ' + s(e && e.message || e).slice(0, 120)); if (stats.errors.length > 20) stats.errors.shift(); } catch (x) {} }

/* ── switches ── */
var coSw = jget(LS_CO) || {};
var devSw = null, devAt = 0;
var LS_AUTO = 'gc_storage_auto', auto = jget(LS_AUTO) || {};   /* PAIDCHECKS part C: what the database has (the last answer, kept for the next open) */
function autoOn(name){
  var a = auto || {};
  if (name === 'gc_senthash_on' || name === 'gc_kvpatch_on' || name === 'gc_ping_on') return a.stage1 === true;
  if (name === 'gc_rec_read' || name === 'gc_rec_write') return a.rec === true && a.writeback === true;
  if (name === 'gc_bigscreen_on') return a.rec === true && (isAdmin() || isOfficeWide());
  return false;
}
function on(name){ if (Date.now() - devAt > 1000) { devSw = jget(LS_DEV); devAt = Date.now(); } if (devSw && name in devSw && typeof devSw[name] === 'boolean') return devSw[name] === true;
  if (typeof coSw[name] === 'boolean') return coSw[name] === true;   /* a switch someone set: false = emergency OFF, true = forced on */
  return autoOn(name); }
function switches(){ var o = {}; SW.forEach(function(n){ o[n] = on(n); }); return o; }
function anyOn(){ for (var i = 0; i < SW.length; i++) if (on(SW[i])) return true; return false; }

/* ── the database ── */
function creds(){ var u = '', k = ''; try { u = s(localStorage.getItem('grayco_sb_url')).replace(/\/$/, ''); k = s(localStorage.getItem('grayco_sb_key')); } catch (e) {} return { u: u, k: k }; }
function hdr(k){ return { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }; }
async function rpc(name, body){
  var cr = creds(); if (!cr.u || !cr.k) return null;
  var b = JSON.stringify(body || {});
  var r = await W.fetch(cr.u + '/rest/v1/rpc/' + name, { method: 'POST', headers: hdr(cr.k), body: b, cache: 'no-store' });
  var t = await r.text(); var o = null; try { o = t ? JSON.parse(t) : null; } catch (e) { o = null; }
  return { ok: r.ok, status: r.status, body: o, sent: b.length, got: t.length };
}
async function rget(path){
  var cr = creds(); if (!cr.u || !cr.k) return null;
  var r = await W.fetch(cr.u + '/rest/v1/' + path, { headers: hdr(cr.k), cache: 'no-store' });
  var t = await r.text(); var o = null; try { o = t ? JSON.parse(t) : null; } catch (e) { o = null; }
  return { ok: r.ok, status: r.status, body: o, got: t.length };
}
function me(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function isOfficeWide(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; } }
var coAt = 0;
async function loadSwitches(force){
  if (!force && Date.now() - coAt < 10 * 60000) return;
  coAt = Date.now();
  try {
    /* one read: the emergency switches + the marker row docs/pm-own-work.sql leaves (gc_pm_own_work) */
    var r = await rget('gc_kv?key=in.(' + CO_KEY + ',' + MARK_KEY + ')&select=key,value');
    if (r && r.ok && Array.isArray(r.body)) {
      var row = function(k){ var x = r.body.filter(function(o){ return o && o.key === k; })[0]; var v = x && x.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' ? v : null; };
      coSw = row(CO_KEY) || {}; jset(LS_CO, coSw);
      if (!row(MARK_KEY)) { auto = { at: Date.now(), missing: true }; jset(LS_AUTO, auto); return; }   /* never pasted: ask nothing more */
    } else return;   /* no answer (offline): the last answer stands */
  } catch (e) { oops('switches', e); return; }
  await probe();
}
/* PAIDCHECKS part C: which database pieces are there (docs/pm-own-work.sql). Asked only once the paste's marker row is there.
   Odd answer → all off, as before; no answer at all (offline) → the last answer stands. */
async function probe(){
  try {
    var r = await rpc('gc_pm_own_work_status', {});
    if (!r) return;
    var b = r.body;
    if (r.ok && b && typeof b === 'object' && !Array.isArray(b) && b.v === 1) auto = { stage1: b.stage1 === true, rec: b.rec === true, writeback: b.writeback === true, scope: b.scope === true, scopeReady: b.scope_ready === true, meScoped: b.me_scoped === true, at: Date.now() };
    else if (r.status >= 400 && r.status < 500 || r.ok) auto = { at: Date.now(), missing: true };
    else return;
    jset(LS_AUTO, auto);
  } catch (e) { oops('probe', e); }
}

/* ── stage 1: what the cloud holds, per list (fingerprint + per-record base) ── */
var known = {}, base = {}, noPatch = {}, patchQ = {};
function seen(key, value){
  if (!key || value === undefined || value === null || !anyOn()) return;   /* switches off: nothing kept, nothing computed */
  try { if (typeof value === 'string' && /^\s*\[/.test(value)) value = JSON.parse(value); } catch (e) {}
  try {
    known[key] = C.listSig(value);
    if (Array.isArray(value) && C.patchable(key)) {
      /* a pull that left before our last patch landed brings older copies (lower _sv): keep what we know is newer */
      var nb = C.baseOf(value), ob = base[key];
      if (ob) Object.keys(nb).forEach(function(id){ if (ob[id] && ob[id].sv > nb[id].sv) nb[id] = ob[id]; });
      base[key] = nb;
    }
  } catch (e) { oops('seen', e); }
}
function unknown(key){ delete known[key]; delete base[key]; }
function same(key, value){ if (!on('gc_senthash_on') && !on('gc_kvpatch_on') && !on('gc_rec_write')) return false; try { return !!known[key] && known[key] === C.listSig(value); } catch (e) { return false; } }

function unionRec(key, cloudRec, localRec){
  try { if (typeof W._gcUnionMerge === 'function') { var m = W._gcUnionMerge(key, [cloudRec], [localRec]); var hit = arr(m).filter(function(r){ return r && s(r.id) === s(localRec.id); }); if (hit.length) return hit[hit.length - 1]; } } catch (e) { oops('union', e); }
  return s(localRec.updatedAt) >= s(cloudRec && cloudRec.updatedAt) ? localRec : cloudRec;
}
async function writeLocal(key, list){
  seen(key, list);   /* the cloud holds this (it came from there): the uploaders leave it alone */
  try { if (W.idbSet) await W.idbSet(key, list); } catch (e) {}
  try { if (typeof W._gcApplySync === 'function') W._gcApplySync(key, list); } catch (e) {}
}
async function kvPatch(key, list, again){
  var b = base[key]; if (!b) return false;
  var d = C.diff(b, list);
  if (d.same) { stats.sameSkipped++; known[key] = C.listSig(list); return true; }
  if (d.removed.length || d.changed.length > 200) return false;           /* a removal / a mass change: the whole list, as before */
  var pb = {}; d.changed.forEach(function(r){ var x = b[s(r.id)]; if (x) pb[s(r.id)] = { sv: x.sv, at: x.at }; });
  var res;
  try { res = await rpc('gc_kv_patch', { p_key: key, p_recs: d.changed, p_base: pb }); } catch (e) { oops('patch', e); return false; }
  if (!res || !res.ok || !res.body) return false;                          /* not reachable / not installed: the old way */
  var o = res.body;
  if (o.fallback) { noPatch[key] = 1; stats.patchFallback++; return false; }
  if (o.ok) {
    stats.patches++; stats.patchRecs += d.changed.length; stats.patchBytes += res.sent;
    var svs = o.sv || {};
    d.changed.forEach(function(r){ var nv = +svs[s(r.id)] || 0; b[s(r.id)] = { s: C.recSig(r), c: C.contentSig(r), sv: nv, at: s(r.updatedAt) }; try { if (nv) r._sv = nv; } catch (e) {} });
    known[key] = C.listSig(list);
    return true;
  }
  if (Array.isArray(o.conflicts) && o.conflicts.length && !again) {
    stats.patchConflicts++;
    var byId = {}; list.forEach(function(r, i){ if (r && r.id != null) byId[s(r.id)] = i; });
    var next = list.slice();
    o.conflicts.forEach(function(c){
      var id = s(c.id), rc = c.rec || {};
      b[id] = { s: C.recSig(rc), c: C.contentSig(rc), sv: +rc._sv || 0, at: s(rc.updatedAt) };
      if (id in byId) next[byId[id]] = unionRec(key, rc, next[byId[id]]);
    });
    try { if (W.idbSet) await W.idbSet(key, next); } catch (e) {}
    try { if (typeof W._gcApplySync === 'function') W._gcApplySync(key, next); } catch (e) {}
    return kvPatch(key, next, true);
  }
  return false;
}

/* ── stage 2: the record store ── */
var R = { outbox: {}, db: null, recs: {}, cursor: 0, who: '', started: false, ready: false, busy: null, queue: [], chan: null, lastSync: 0, lastScope: 0, coldKinds: {}, full: false, diskP: null, shown: {}, hist: {}, last: {} };
/* R.last: each record as the page itself last saved it — the copy its next change is made on (the page may not take every copy the
   store hands it; what it saved is what it holds) */
/* R.hist: the last few copies of a record the page had before (given by the store, or sent by the page and then kept out). A part of
   the page that still holds one of them may save it again: a value from such an older copy is not a new change and is not sent.
   Cleared as soon as the page saves the record as it is now. */
function remember(k, d){ if (!d) return; var h = R.hist[k] || (R.hist[k] = []); if (h[h.length - 1] !== d) h.push(d); if (h.length > 3) h.shift(); }
/* R.shown: each record as the page last got it (a save is compared with this: the store may already hold a newer copy the page has not drawn yet) */
/* R.full: this device's copy is whole enough to answer a list from it (its disk copy from an earlier open, or the first sync done) */
var DBN = 'gc_scopestore';
function idb(){
  if (R.db) return R.db;
  R.db = new Promise(function(res){
    try {
      var q = indexedDB.open(DBN, 1);
      q.onupgradeneeded = function(){ var db = q.result; if (!db.objectStoreNames.contains('rec')) db.createObjectStore('rec', { keyPath: 'k' }); if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' }); };
      q.onsuccess = function(){ res(q.result); }; q.onerror = function(){ res(null); }; q.onblocked = function(){ res(null); };
    } catch (e) { res(null); }
  });
  return R.db;
}
function txDo(store, mode, fn){
  return idb().then(function(db){ if (!db) return null; return new Promise(function(res){ try { var t = db.transaction(store, mode); fn(t.objectStore(store)); t.oncomplete = function(){ res(true); }; t.onerror = function(){ res(null); }; t.onabort = function(){ res(null); }; } catch (e) { res(null); } }); });
}
function idbAll(store){ return idb().then(function(db){ if (!db) return []; return new Promise(function(res){ try { var q = db.transaction(store, 'readonly').objectStore(store).getAll(); q.onsuccess = function(){ res(q.result || []); }; q.onerror = function(){ res([]); }; } catch (e) { res([]); } }); }); }
function idbPutMany(rows){ if (!rows.length) return Promise.resolve(true); return txDo('rec', 'readwrite', function(st){ rows.forEach(function(r){ st.put(r); }); }); }
function idbDelMany(keys){ if (!keys.length) return Promise.resolve(true); return txDo('rec', 'readwrite', function(st){ keys.forEach(function(k){ st.delete(k); }); }); }
function metaPut(k, v){ return txDo('meta', 'readwrite', function(st){ st.put({ k: k, v: v }); }); }
function metaDel(k){ return txDo('meta', 'readwrite', function(st){ st.delete(k); }); }
function metaClear(){ return Promise.all([txDo('meta', 'readwrite', function(st){ st.clear(); }), txDo('rec', 'readwrite', function(st){ st.clear(); })]); }

/* a list again, in a worker when it is big (the screen keeps moving while 10,000 records are sorted) */
var WSRC = 'onmessage=function(e){var L=e.data.rows,k=e.data.kind,o=[];for(var i=0;i<L.length;i++){var x=L[i];if(x&&x.kind===k&&!x.deleted&&!x.cold)o.push(x.data);}function key(r){return String((r&&(r.createdAt||r.addedAt||r.uploadedAt||r.date))||"")+"\\u0000"+String(r&&r.id);}o.sort(function(a,b){var p=key(a),q=key(b);return p<q?-1:p>q?1:0;});postMessage(o);};';
var worker = null;
function rebuildIn(kind, rows){
  var t0 = Date.now();
  var plain = function(){ var L = C.rebuild(kind, rows.filter(function(x){ return !x.cold; })); stats.rebuilds++; stats.rebuildMs += Date.now() - t0; return Promise.resolve(L); };
  if (rows.length < 3000 || typeof Worker !== 'function' || typeof Blob !== 'function') return plain();
  /* one job at a time on the one worker: two at once would each take the other's answer (and one would never be answered) */
  var mine = workerQ.then(function(){ return inWorker(kind, rows, t0, plain); });
  workerQ = mine.catch(function(){});
  return mine;
}
var workerQ = Promise.resolve();
function inWorker(kind, rows, t0, plain){
  try {
    if (!worker) worker = new Worker(URL.createObjectURL(new Blob([WSRC], { type: 'text/javascript' })));
    return new Promise(function(res){
      var done = false, w = worker;
      w.onmessage = function(e){ if (done) return; done = true; stats.workerRebuilds++; stats.rebuilds++; stats.rebuildMs += Date.now() - t0; res(e.data); };
      w.onerror = function(){ if (done) return; done = true; worker = null; plain().then(res); };
      w.postMessage({ kind: kind, rows: rows });
    });
  } catch (e) { return plain(); }
}
function rowsOf(kind){ var out = []; for (var k in R.recs) { var x = R.recs[k]; if (x.kind === kind) out.push(x); } return out; }
async function applyKinds(kinds){
  for (var i = 0; i < kinds.length; i++) {
    var kind = kinds[i];
    if (kind === 'leadq') { R.queue = rowsOf('leadq').filter(function(x){ return !x.deleted; }).map(function(x){ return x.data; }); continue; }
    var key = C.keyOfKind(kind); if (!key) continue;   /* the marketing kinds are read by the Marketing tools, not put in lists */
    var rows = rowsOf(kind), list = await rebuildIn(kind, rows);
    await writeLocal(key, list);
    rows.forEach(function(x){ if (x.deleted) { delete R.shown[x.k]; delete R.hist[x.k]; } else { if (R.shown[x.k] && R.shown[x.k] !== x.data) remember(x.k, R.shown[x.k]); R.shown[x.k] = x.data; } });
  }
}
function recKey(kind, id){ return kind + '|' + id; }
function take(rows){
  var changed = {}, put = [];
  rows.forEach(function(r){
    if (!r || !r.kind || r.id == null) return;
    var x = { k: recKey(r.kind, s(r.id)), kind: r.kind, id: s(r.id), data: r.data, rev: +r.rev || 0, deleted: !!r.deleted, cold: !!r.archived && !R.coldKinds[r.kind], pid: s(r.pid) };
    var old = R.recs[x.k]; if (old && old.rev >= x.rev) { if (x.rev > R.cursor) R.cursor = x.rev; return; }   /* our own save coming back, or older */
    R.recs[x.k] = x; put.push(x); changed[x.kind] = 1;
    if (x.rev > R.cursor) R.cursor = x.rev;
  });
  return { kinds: Object.keys(changed), put: put };
}
var SEL = 'select=kind,id,data,rev,deleted,archived,pid';
async function fetchChanges(){
  var t0 = Date.now(), kinds = {}, n = 0, first = !R.cursor, ok = true;
  for (var page = 0; page < 500; page++) {
    var r, full = 0;
    if (first) {
      r = await rget('gc_rec?' + SEL + '&rev=gt.' + R.cursor + '&order=rev.asc&limit=1000&archived=eq.false&deleted=eq.false'); stats.recFetches++;
      if (!r || !r.ok || !Array.isArray(r.body)) { if (r && r.status) oops('fetch', 'HTTP ' + r.status); ok = false; break; }
      stats.recBytesIn += r.got; full = r.body.length;
    } else {
      /* later syncs: first only (kind, id, rev) — the rows this device saved itself are already here at that rev — then the
         bodies of the others (a row changed again in between has a newer rev and comes next time) */
      r = await rget('gc_rec?select=kind,id,rev&rev=gt.' + R.cursor + '&order=rev.asc&limit=1000'); stats.recFetches++;
      if (!r || !r.ok || !Array.isArray(r.body)) { if (r && r.status) oops('fetch', 'HTTP ' + r.status); ok = false; break; }
      stats.recBytesIn += r.got; full = r.body.length;
      var need = [], top = R.cursor;
      r.body.forEach(function(x){ var rv = +x.rev || 0; if (rv > top) top = rv; var o = R.recs[recKey(x.kind, s(x.id))]; if (!o || o.rev < rv) need.push(rv); });
      var bodies = [];
      for (var i = 0; i < need.length; i += 150) {
        var b = await rget('gc_rec?' + SEL + '&rev=in.(' + need.slice(i, i + 150).join(',') + ')'); stats.recFetches++;
        if (!b || !b.ok || !Array.isArray(b.body)) { bodies = null; break; }
        stats.recBytesIn += b.got; bodies = bodies.concat(b.body);
      }
      if (!bodies) { ok = false; break; }   /* try again next time from the same cursor */
      r = { body: bodies }; stats.ownSkipped = (stats.ownSkipped || 0) + (full - need.length);
      if (top > R.cursor) R.cursor = top;
    }
    stats.recRows += r.body.length; n += r.body.length;
    var t = take(r.body); t.kinds.forEach(function(k){ kinds[k] = 1; });
    await idbPutMany(t.put);
    if (full < 1000) break;
  }
  await metaPut('cursor', R.cursor);
  stats.syncMs = Date.now() - t0;
  return { kinds: Object.keys(kinds), n: n, ok: ok };
}
/* what this person no longer has (a job moved to another PM): only for people who see their own work — admins and the office see all */
async function scopeCheck(){
  if (isAdmin() || isOfficeWide()) return 0;
  stats.scopeChecks++;
  var have = {}, ok = true;
  for (var page = 0; page < 200; page++) {
    var r = await rget('gc_rec?select=kind,id&deleted=eq.false&order=kind.asc,id.asc&limit=1000&offset=' + (page * 1000));
    if (!r || !r.ok || !Array.isArray(r.body)) { ok = false; break; }
    stats.recBytesIn += r.got;
    r.body.forEach(function(x){ have[recKey(x.kind, s(x.id))] = 1; });
    if (r.body.length < 1000) break;
  }
  if (!ok) return 0;
  var gone = [], kinds = {};
  for (var k in R.recs) { var x = R.recs[k]; if (!x.deleted && !have[k]) { gone.push(k); kinds[x.kind] = 1; delete R.recs[k]; delete R.shown[k]; delete R.hist[k]; delete R.last[k]; } }
  if (gone.length) {
    await idbDelMany(gone); stats.scopeDropped += gone.length;
    /* these records left this device, not the company: the page's keep-everything guards would put them straight back on the
       screen, so this one list change is marked as a deliberate removal (as the estimate fold does). Nothing is deleted in the
       cloud: the record uploader never sends a removal. */
    var ks = Object.keys(kinds);
    try {
      W.__GC_EXPLICIT_DELETE__ = true;
      for (var i = 0; i < ks.length; i++) {
        var ids = {}; gone.forEach(function(g){ if (g.indexOf(ks[i] + '|') === 0) ids[g.slice(ks[i].length + 1)] = 1; });
        try { W.__GC_MERGED_AWAY__ = { key: C.keyOfKind(ks[i]), ids: ids, at: Date.now() }; } catch (e) {}   /* exactly these rows, nothing else */
        await applyKinds([ks[i]]);
      }
    } catch (e) { oops('scope drop', e); }
    finally { setTimeout(function(){ try { W.__GC_EXPLICIT_DELETE__ = false; } catch (e) {} }, 300); }
  }
  return gone.length;
}
async function sync(why){
  if (R.busy) return R.busy;
  R.busy = (async function(){
    try {
      var ch = await fetchChanges();
      R.lastSync = Date.now();
      if (ch.ok && R.ready) { R.full = true; R.fullFailed = false; readyNow(); }   /* the copy is whole (in memory): lists can be answered from it */
      if (ch.kinds.length) await applyKinds(ch.kinds);
      if (why === 'start' || why === 'visible') { R.lastScope = Date.now(); await scopeCheck(); }
      return ch.ok;
    } catch (e) { oops('sync', e); return false; }
  })();
  try { return await R.busy; } finally { R.busy = null; }
}
function subscribe(){
  try {
    if (R.chan || !W.supabase || typeof W.supabase.createClient !== 'function') return;
    var cr = creds(); if (!cr.u || !cr.k) return;
    var cl = W.supabase.createClient(cr.u, cr.k, { realtime: { params: { eventsPerSecond: 10 } }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'gc-scope-live' } });
    var t = null;
    R.chan = cl.channel('gc-rec-live').on('postgres_changes', { event: '*', schema: 'public', table: 'gc_rec' }, function(){ if (t) return; t = ST.call(W, function(){ t = null; sync('live'); }, 600); }).subscribe();
  } catch (e) { oops('subscribe', e); }
}
async function start(){
  if (R.started || !on('gc_rec_read')) return;
  var who = me(); if (!who || typeof W._gcApplySync !== 'function') return;
  R.started = true;
  var t0 = Date.now(); try { stats.startAt = Math.round(performance.now()); } catch (e) {}
  try {
    var meta = await idbAll('meta'), mm = {}; meta.forEach(function(x){ mm[x.k] = x.v; });
    if (mm.who && mm.who !== who) { await metaClear(); mm = {}; try { localStorage.removeItem(LS_HAVE); } catch (e) {} }   /* another person signed in on this device: start clean */
    await metaPut('who', who); R.who = who;
    var rows = await diskRows(); R.diskP = null;
    rows.forEach(function(x){ R.recs[x.k] = x; if (x.rev > R.cursor) R.cursor = x.rev; });
    if (+mm.cursor > R.cursor) R.cursor = +mm.cursor;
    stats.openMs = Date.now() - t0;
    if (rows.length) { var kinds = {}; rows.forEach(function(x){ kinds[x.kind] = 1; }); await applyKinds(Object.keys(kinds)); stats.firstApplyMs = Date.now() - t0; }
    Object.keys(mm).forEach(function(k){ if (k.indexOf('outbox:') === 0 && !(k.slice(7) in R.outbox)) R.outbox[k.slice(7)] = mm[k]; });   /* left from the last time the page closed while opening */
    var before = {}; rows.forEach(function(x){ if (!x.deleted) before[x.k] = x.data; });   /* what this device knew when lists went into the outbox */
    if (rows.length && haveStore()) R.full = true;
    R.ready = true; try { stats.readyAt = Math.round(performance.now()); } catch (e) {} readyNow();
    await sync('start'); try { stats.syncedAt = Math.round(performance.now()); } catch (e) {}
    if (!R.full) { R.fullFailed = true; readyNow(true); }   /* the first download did not come: reads go to the cloud as before, no waiting */
    await flushOutbox(before);
    if (!rows.length) stats.firstApplyMs = Date.now() - t0;
    if (R.cursor > 0) { try { localStorage.setItem(LS_HAVE, who); } catch (e) {} }
    subscribe();
  } catch (e) { oops('start', e); R.started = false; R.ready = false; R.full = false; readyNow(true); try { localStorage.removeItem(LS_HAVE); } catch (e2) {} }
}

async function flushOutbox(before){
  var ks = Object.keys(R.outbox);
  for (var i = 0; i < ks.length; i++) {
    var k = ks[i], v = R.outbox[k]; delete R.outbox[k];
    try { if (on('gc_rec_write')) await recPush(k, v, before); stats.outboxSent = (stats.outboxSent || 0) + 1; } catch (e) { oops('outbox', e); }
    try { await metaDel('outbox:' + k); } catch (e) {}
  }
}
/* ── stage 2c: saving records ── */
function recOf(kind, id, data, rev){ return { k: recKey(kind, id), kind: kind, id: id, data: data, rev: +rev || 0, deleted: false, cold: false, pid: '' }; }
/* each changed record goes up with the fields this device changed against the copy it started from (before = that copy, for lists
   that waited in the outbox while the store opened); the database merges them field by field by field stamps, so a save from an
   older copy never puts back a newer value (someone else's edit, a reassignment). A record with no changed field is not sent. */
async function recPush(key, list, before){
  var kind = C.kindOfKey(key);
  if (!Array.isArray(list)) return true;
  var items = [];
  list.forEach(function(r){
    if (!r || typeof r !== 'object' || r.id == null || r.id === '') return;
    var k = recKey(kind, s(r.id)), x = R.recs[k];
    var last = R.last[k];
    if (x && !x.deleted && C.recSig(x.data) === C.recSig(r)) { R.last[k] = r; delete R.hist[k]; return; }   /* the page holds it as it is now */
    var b = (before && before[k]) || last || R.shown[k] || (x && !x.deleted ? x.data : null);
    if (!b) { if (!x || x.deleted) items.push({ kind: kind, id: s(r.id), data: r, base_rev: x ? x.rev : 0 }); return; }   /* new here (one that left this device: the database refuses it) */
    if (R.shown[k] && !C.changedFields(R.shown[k], r).length) delete R.hist[k];   /* the page holds the copy it last got */
    var hs = R.hist[k] || [], st = C.stableStr;
    var all = C.changedFields(b, r);
    if (!all.length) { R.last[k] = r; return; }
    var f = all.filter(function(fl){   /* a value from an older copy of the page's (no new field stamp) is not a change */
      var v = st(r[fl]), fe = st(r._fe && r._fe[fl]);
      return !hs.some(function(h){ return st(h[fl]) === v && st(h._fe && h._fe[fl]) === fe; });
    });
    if (!f.length) { R.last[k] = r; return; }
    items.push({ kind: kind, id: s(r.id), data: r, base_rev: x ? x.rev : null, fields: f, was: C.wasOf(b, f) });
  });
  if (!items.length) { stats.sameSkipped++; known[key] = C.listSig(list); return true; }
  var res; try { res = await rpc('gc_rec_put_many', { p_items: items }); } catch (e) { oops('put', e); return true; }   /* kept here: the next save tries again */
  if (!res || !res.ok || !Array.isArray(res.body)) { oops('put', 'HTTP ' + (res && res.status)); return true; }
  stats.recPuts += items.length; stats.recPutBytes += res.sent;
  var again = [], fresh = [], merged = false;
  res.body.forEach(function(o, i){
    var it = items[i]; if (!o || !it) return;
    if (o.ok) { var x = recOf(kind, it.id, o.rec || it.data, o.rev); R.recs[x.k] = x; R.last[x.k] = it.data; if (R.shown[x.k] && R.shown[x.k] !== it.data) remember(x.k, R.shown[x.k]); R.shown[x.k] = it.data; fresh.push(x); if (o.merged) { stats.recMerged = (stats.recMerged || 0) + 1; merged = true; } if (!it.base_rev && !it.fields) newCheck(kind, it.data); }
    else if (o.conflict) { stats.recConflicts++; again.push({ kind: kind, id: it.id, data: o.rec ? unionRec(key, o.rec, it.data) : it.data, base_rev: +o.rev || 0 }); }
  });
  if (again.length) {
    try {
      var r2 = await rpc('gc_rec_put_many', { p_items: again });
      if (r2 && r2.ok && Array.isArray(r2.body)) r2.body.forEach(function(o, i){ var it = again[i]; if (o && o.ok) { var x = recOf(kind, it.id, it.data, o.rev); R.recs[x.k] = x; fresh.push(x); } });
    } catch (e) { oops('put2', e); }
  }
  await idbPutMany(fresh);
  if (again.length || merged) await applyKinds([kind]); else known[key] = C.listSig(list);   /* the merged copies go on the screen */
  return true;
}
/* a new lead / job typed by someone who sees only their own work: is it already on file with someone else? (exists / whose only) */
var warned = {};
function newCheck(kind, rec){
  if ((kind !== 'lead' && kind !== 'job') || isAdmin() || isOfficeWide() || warned[rec.id]) return;
  warned[rec.id] = 1;
  find({ name: rec.name || rec.client, address: rec.address, phone: rec.phone || rec.clientPhone }).then(function(hits){
    var h = arr(hits).filter(function(x){ return x && s(x.id) !== s(rec.id) && !x.mine; })[0]; if (!h) return;
    var msg = '⚠️ Already on file (' + h.by + '): ' + (h.kind === 'job' ? 'a job' : 'a lead') + ' with ' + h.whose + '. The office can merge them.';
    stats.lastDupe = msg;
    try { var t = W.showToast || W._toast || W._gcToast; if (typeof t === 'function') t(msg); } catch (e) {}
  });
}
/* duplicate / caller check: with the record store on, the database answers (exists / whose / id) — a PM's device no longer holds
   everyone's records to search. Off: the records this device holds. */
async function find(q){
  q = q || {};
  if (!on('gc_rec_read')) return C.findIn(Object.keys(R.recs).map(function(k){ return R.recs[k]; }), q);
  try { var r = await rpc('gc_rec_find', { p_name: s(q.name), p_address: s(q.address), p_phone: s(q.phone) }); return r && r.ok && Array.isArray(r.body) ? r.body : []; } catch (e) { return []; }
}
async function loadCold(kind){
  if (!on('gc_rec_read') || !R.ready) return 0;
  R.coldKinds[kind] = 1;
  var n = 0;
  for (var page = 0; page < 100; page++) {
    var r = await rget('gc_rec?' + SEL + '&kind=eq.' + encodeURIComponent(kind) + '&archived=eq.true&order=id.asc&limit=1000&offset=' + (page * 1000));
    if (!r || !r.ok || !Array.isArray(r.body)) break;
    stats.recBytesIn += r.got;
    var t = take(r.body); await idbPutMany(t.put); n += r.body.length;
    if (r.body.length < 1000) break;
  }
  for (var k in R.recs) { var x = R.recs[k]; if (x.kind === kind) x.cold = false; }
  stats.cold += n;
  await applyKinds([kind]);
  return n;
}

/* ── the one hook the three uploaders call: true = handled (sent record by record, or nothing to send) ── */
async function push(key, value){
  if (!anyOn()) return false;
  stats.pushes++;
  try {
    if (on('gc_rec_write') && on('gc_rec_read') && (R.started || haveStore()) && C.kindOfKey(key)) {
      if (!R.ready) {   /* the record store is opening: the list waits in the outbox (also on disk) and goes up record by record when it is open */
        R.outbox[key] = value; stats.outboxed = (stats.outboxed || 0) + 1;
        try { await metaPut('outbox:' + key, value); } catch (e) {}
        return true;
      }
      return await recPush(key, value);
    }
    if ((on('gc_senthash_on') || on('gc_kvpatch_on')) && same(key, value)) { stats.sameSkipped++; return true; }
    if (on('gc_kvpatch_on') && !noPatch[key] && C.patchable(key) && Array.isArray(value)) {
      /* one patch per list at a time: two uploaders firing together would send the same records twice */
      var prev = patchQ[key] || Promise.resolve();
      var mine = prev.catch(function(){}).then(function(){ return kvPatch(key, value); });
      patchQ[key] = mine.catch(function(){});
      return await mine;
    }
  } catch (e) { oops('push', e); }
  return false;
}
function sent(key, value){ if (anyOn()) seen(key, value); }
/* a record that left this device's list because it is not this person's work (the store does not hold it at all): not a loss —
   the device backup (LOCALSAFE) does not keep a copy of it. A record the store holds as deleted is a real delete and is kept. */
function away(key, id){
  if (!on('gc_rec_read') || !R.ready) return false;
  var kind = C.kindOfKey(key); if (!kind) return false;
  return !R.recs[recKey(kind, s(id))];
}
/* a realtime copy whose records are exactly what we already know (only _sv moved): our own patch coming back */
function echo(key, value){
  if (!on('gc_kvpatch_on')) return false;
  try { if (typeof value === 'string' && /^\s*\[/.test(value)) value = JSON.parse(value); } catch (e) { return false; }
  if (!Array.isArray(value) || !same(key, value)) return false;
  seen(key, value); stats.echoes = (stats.echoes || 0) + 1; return true;
}
/* the record lists come from gc_rec, not whole from gc_kv: once the store is open, or (on a re-open) as soon as this
   device has filled the store for this person before — its lists are on the disk already and the store tops them up */
var LS_HAVE = 'gc_rec_have';
function haveStore(){ try { var w = me(); return !!w && localStorage.getItem(LS_HAVE) === w; } catch (e) { return false; } }
function baseKey(key){ return s(key).replace(/__(chunk\d+|manifest)$/, ''); }   /* a chunked list's pieces count as the list */
function pullSkip(key){ return on('gc_rec_read') && !!C.kindOfKey(baseKey(key)) && (R.ready || haveStore()); }
function realtimeTable(){ return on('gc_ping_on') ? 'gc_kv_ping' : 'gc_kv'; }

/* ── admin: very long lists draw only what is on the screen ── */
function bigscreen(){
  if (!on('gc_bigscreen_on') || W.__gcSSBig) return;
  W.__gcSSBig = true;
  try {
    var st = D.createElement('style'); st.textContent = '.gc-ss-virt>*{content-visibility:auto;contain-intrinsic-size:auto 64px}';
    (D.head || D.documentElement).appendChild(st);
    var pend = false, seenT = new Set();
    var mo = new MutationObserver(function(list){
      for (var i = 0; i < list.length; i++) { var t = list[i].target; if (t && t.nodeType === 1) seenT.add(t); }
      if (pend) return; pend = true;
      (W.requestAnimationFrame || ST).call(W, function(){ pend = false; seenT.forEach(function(t){ try { if (t.childElementCount > 150 && !t.classList.contains('gc-ss-virt') && !/^(TBODY|TABLE|THEAD|TR|SELECT|UL|OL)$/.test(t.tagName)) t.classList.add('gc-ss-virt'); } catch (e) {} }); seenT.clear(); });
    });
    mo.observe(D.body || D.documentElement, { childList: true, subtree: true });
  } catch (e) { oops('bigscreen', e); }
}

/* ── when: the app is up and signed in, and when it comes back to the screen — never on a repeating timer ── */
function whenUp(){
  if (!me() || typeof W._gcApplySync !== 'function') return false;
  var cr = creds(); if (!cr.u || !cr.k) return false;   /* the database address is not there yet: the next pull asks again */
  loadSwitches(true).then(function(){ bigscreen(); return start(); });
  return true;
}
/* the company sync calls appUp() at the end of each of its pulls (index.html, patch SCOPESTORE hook) — that is "signed in, the app is
   up"; a click is the other signal. No timers of our own. */
var upDone = false, upN = 0;
function appUp(){ if (upDone || upN > 60) return; upN++; if (whenUp()) upDone = true; }
D.addEventListener('click', appUp, true);
D.addEventListener('visibilitychange', function(){
  if (D.hidden) return;
  loadSwitches(false).then(function(){
    if (!R.started) { start(); return; }
    if (R.ready && Date.now() - R.lastSync > 15000) sync('visible');
  });
});

/* ── the batched list reads (start-up pull, sync status, realtime catch-up): with the record store open, the record lists and
   their chunks are left out of every multi-key read of gc_kv, so they are not downloaded at all. Single-key reads (an uploader
   checking the cloud copy before it merges) are never touched. ── */
var fetchTrim = { trimmed: 0, answered: 0, local: 0 };
function trimKeyFilter(v){
  var m = /^(not\.)?in\.\((.*)\)$/.exec(v); if (!m) return null;
  var ks = m[2].split(',').map(function(k){ try { return decodeURIComponent(k).replace(/^"|"$/g, ''); } catch (e) { return k.replace(/^"|"$/g, ''); } });
  var ex = C.explodedKeys(), isEx = function(k){ return !!C.kindOfKey(baseKey(k)); };
  if (m[1]) {   /* "everything except …": add the record lists (and their manifests) to the exceptions */
    var add = []; ex.forEach(function(k){ [k, k + '__manifest'].forEach(function(x){ if (ks.indexOf(x) < 0) add.push(x); }); });
    if (!add.length) return null;
    return { v: 'not.in.(' + ks.concat(add).map(function(k){ return '"' + k + '"'; }).join(',') + ')', none: false, extra: ex.map(function(k){ return 'key=not.like.' + k + '__chunk*'; }) };
  }
  if (ks.length < 2) return null;
  var keep = ks.filter(function(k){ return !isEx(k); });
  if (keep.length === ks.length) return null;
  return { v: keep.length ? 'in.(' + keep.map(function(k){ return '"' + k + '"'; }).join(',') + ')' : '', none: !keep.length };
}
/* resolves true when the store is open, false if it is not within ms (then the read goes to the cloud as before) */
var readyWait = [];
function fullOrLate(ms){
  if (R.ready && R.full) return Promise.resolve(true);
  return new Promise(function(res){
    var done = false, fin = function(v){ if (!done) { done = true; res(v); } };
    readyWait.push(fin); setTimeout(function(){ fin(!!(R.ready && R.full)); }, ms);   /* a local wait, no cloud call */
  });
}
/* answers the waiting reads once the copy is whole (force: the store failed to open — they go to the cloud) */
function readyNow(force){ if (!force && !(R.ready && R.full)) return; var l = readyWait; readyWait = []; l.forEach(function(fn){ try { fn(!!(R.ready && R.full)); } catch (e) {} }); }
/* this device's records on disk (one read, shared by the store's own start and an early list read) */
function diskRows(){ return R.diskP || (R.diskP = idbAll('rec')); }
function listResponse(k1, kind, rows, U){
  return rebuildIn(kind, rows).then(function(list){
    var cols = (U.searchParams.get('select') || 'key,value,updated_at').split(',');
    var row = { key: k1, value: list, updated_at: new Date(R.lastSync || Date.now()).toISOString() }, o = {};
    cols.forEach(function(c){ c = c.trim(); if (c === '*') o = row; else if (c in row) o[c] = row[c]; });
    return new Response(JSON.stringify([o]), { status: 200, headers: { 'content-type': 'application/json' } });
  });
}
(function wrapFetch(){
  var prev = W.fetch; if (typeof prev !== 'function' || prev.__gcScopeTrim) return;
  var f = function(input, init){
    try {
      var url0 = typeof input === 'string' ? input : (input && input.url) || '';
      var meth0 = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
      /* one record list asked for by name, with the store on and saving through it (the uploaders never get here for these lists:
         they are sent record by record before any cloud read):
         - the copy is whole (open, and from disk or synced): answered from it;
         - not open yet, but this device has its copy on disk from an earlier open: answered from the disk copy right away (the
           store's first sync then brings what changed onto the screen, as for every list);
         - this device's very first open: it waits for the store's first download (up to 20 s), then the cloud as before */
      if (on('gc_rec_read') && on('gc_rec_write') && /\/rest\/v1\/gc_kv\?/.test(url0) && /^(GET|HEAD)$/i.test(meth0)) {
        var U1 = new URL(url0, W.location.href), ks1 = U1.searchParams.getAll('key');
        var o1 = ks1.length === 1 ? (/^eq\.(.+)$/.exec(ks1[0]) || /^in\.\("?([^",()]+)"?\)$/.exec(ks1[0])) : null, k1 = o1 ? o1[1] : '';
        try { k1 = decodeURIComponent(k1); } catch (e) {}
        if (k1 && C.kindOfKey(baseKey(k1))) {
          var kd = C.kindOfKey(baseKey(k1)), empty = function(){ return Promise.resolve(new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })); };
          if (R.ready && R.full) { fetchTrim.local++; return k1 !== baseKey(k1) ? empty() : listResponse(k1, kd, rowsOf(kd), U1); }   /* a chunk: not chunked any more, as far as this device is concerned */
          if (haveStore()) {   /* (the page's early reads come before its sync code is there: the disk answers them all the same) */
            if (!R.started && typeof W._gcApplySync === 'function') start();
            fetchTrim.disk = (fetchTrim.disk || 0) + 1;
            if (k1 !== baseKey(k1)) return empty();
            return (R.ready ? Promise.resolve(rowsOf(kd)) : diskRows().then(function(rows){ return rows.filter(function(x){ return x && x.kind === kd; }); }))
              .then(function(rows){ return listResponse(k1, kd, rows, U1); });
          }
          if (me() && !R.fullFailed && (R.started || (creds().u && typeof W._gcApplySync === 'function'))) {   /* only when the store can open now */
            var self1 = this, args1 = arguments;
            if (!R.started) start();
            fetchTrim.waited = (fetchTrim.waited || 0) + 1;
            return fullOrLate(20000).then(function(ok){ return ok ? f.apply(self1, args1) : prev.apply(self1, args1); });
          }
          fetchTrim.miss = fetchTrim.miss || []; if (fetchTrim.miss.length < 20) fetchTrim.miss.push({ k: k1, signedIn: !!me(), failed: !!R.fullFailed, t: Math.round(performance.now()) });   /* went to the cloud (for _gcScope.fetchTrim) */
        }
      }
      if (on('gc_rec_read') && (R.ready || haveStore())) {
        var url = url0, meth = meth0;
        if (/\/rest\/v1\/gc_kv\?/.test(url) && /^(GET|HEAD)$/i.test(meth)) {
          var U = new URL(url, W.location.href), ks = U.searchParams.getAll('key'), changed = false, out = [], none = false, extra = [];
          ks.forEach(function(v){ var r = trimKeyFilter(v); if (!r) { out.push(v); return; } changed = true; if (r.none) none = true; else out.push(r.v); if (r.extra) extra = extra.concat(r.extra); });
          if (none) { fetchTrim.answered++; return Promise.resolve(new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })); }
          if (changed) {
            fetchTrim.trimmed++;
            U.searchParams.delete('key'); out.forEach(function(v){ U.searchParams.append('key', v); });
            extra.forEach(function(e){ var i = e.indexOf('='); U.searchParams.append(e.slice(0, i), e.slice(i + 1)); });
            return typeof input === 'string' ? prev.call(this, U.href, init) : prev.call(this, new Request(U.href, input), init);
          }
        }
      }
    } catch (e) { oops('fetch trim', e); }
    return prev.apply(this, arguments);
  };
  f.__gcScopeTrim = true;
  W.fetch = f;
})();

W._gcScope = { auto: function(){ return auto; }, probe: probe, fetchTrim: fetchTrim, _flush: function(){ return flushOutbox(); }, appUp: appUp, on: on, switches: switches, push: push, seen: seen, sent: sent, away: away, echo: echo, unknown: unknown, same: same, pullSkip: pullSkip, realtimeTable: realtimeTable,
  start: start, sync: function(){ return sync('manual'); }, foreground: function(){ return sync('visible'); }, scopeCheck: scopeCheck, find: find, loadCold: loadCold,
  queue: function(){ return R.queue.slice(); }, loadSwitches: loadSwitches,
  stats: function(){ var o = Object.assign({}, stats); o.records = Object.keys(R.recs).length; o.cursor = R.cursor; o.ready = R.ready; o.switches = switches(); return o; },
  _R: R };
try { console.log('[GC] storage switches (patch SCOPESTORE): _gcScope.switches() — all off unless turned on'); } catch (e) {}
})(window, document);
