/* __GC_PATCH_LOCALSAFE__ — patch LOCALSAFE (owner 12/17): "If data isn't saving to cloud it should always save locally and I get an alert
   if it isn't saving to cloud. When I fix it, it'll save automatically because it's in their local data. So we can use everyone's local
   data as backup if stuff gets deleted — everyone checks everyone, like a blockchain."
   Why: r265 went live with a page build older than version.txt; the out-of-date guard (STALEGATE) held every device's job-list uploads
   for ~6 hours and nobody was told. The edits stayed in each device's own copy (IndexedDB), but nothing said so and nothing kept them
   per record.
   What this file does (the rules are in /localsafe-core.js; index.html only calls in — tools/patch_LOCALSAFE.py):
     1. OUTBOX — every save already lands in this device's IndexedDB first. When the cloud holds (out-of-date copy), refuses (401 sign-in
        expired, 4xx), errors (5xx), does not answer, or the device is offline, the change is kept per record (record id + changed fields
        + when) in its own IndexedDB database "gc_localsafe" — it survives reloads, app restarts and updates.
     2. RETRY on events only — page load (after the first pull), coming back to the app, the "online" event, a sign-in, this copy becoming
        current after an update, and any later successful save. Never a timer that calls the cloud. A retry first pulls what changed,
        puts each queued change on this device's copy field by field (newest field wins, notes unioned by id, never bringing back a record
        deleted / archived later), then the normal sync uploads it (its own merge guards stay in front).
     3. RECORD — nothing on the screen and no message to anyone (owner 12/22: "i dont want error messages in my CRM"): the device's count
        and reasons go to netlify/functions/localsafe.js, read as GET ?digest=1 (counts only — no customer data).
     4. TEAM BACKUP — on open (once per 12 h) the device reports how many records it holds per list (+ a hash of the ids) for the nightly
        cross-check; it answers an admin's "🧩 Restore from team devices" request on its next open / return with only records its
        person may see. ⚙ Admin settings → 🧩 Restore from team devices (Owners / admins, by role): ask, compare side by side, tap Restore.
   Off on this device: localStorage gc_localsafe_off = '1'.   Console: _gcLocalSafe.state() */
(function(W){
'use strict';
if (!W || W._gcLocalSafe) return;
var C = W.GCLocalSafeCore; if (!C) return;
var D = W.document, NST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, FN = '/.netlify/functions/localsafe';
function LSget(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function LSset(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
var off = LSget('gc_localsafe_off') === '1';
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function jparse(t, d){ try { var v = JSON.parse(t); return v == null ? d : v; } catch (e) { return d; } }
function nowMs(){ return Date.now(); }
function iso(t){ return new Date(t).toISOString(); }

/* the lists this keeps per record (shared record lists); other synced values are kept whole ('*') */
var TRACK = { projects: 1, leads: 1, customers: 1, schedule: 1, estimates: 1, invs: 1, expenses: 1, subs: 1, vendors: 1, cos: 1, punch: 1, logs: 1, projectDocs: 1,
  bidLists: 1, inspections: 1, warrs: 1, timesheets: 1, scopes: 1, projectPayments: 1, candidates: 1 };
var OWN = /^(gc_bootrep_|gc_perfrep_|gc_adm_dev_|gc_activity_|_probe_|gc_lead_seen__|gc_adm_dismiss__|gc_appr_seen|gc_datafull_report|gc_ls_)/;
function norm(k){ k = s(k).replace(/__(chunk\d+|manifest)$/, ''); if (!k || OWN.test(k)) return ''; var SK = W._gcSyncKeys; if (Array.isArray(SK) && SK.indexOf(k) < 0 && !TRACK[k]) return ''; return k; }
function devId(){ var d = LSget('gc_adm_device_id') || LSget('gc_localsafe_dev'); if (!d || !/^[A-Za-z0-9_-]{4,40}$/.test(d)) { d = 'L' + nowMs().toString(36) + Math.random().toString(36).slice(2, 6); LSset('gc_localsafe_dev', d); } return d; }
function kind(){ try { var k = W._gcDevice && W._gcDevice.kind ? s(W._gcDevice.kind()) : ''; if (k === 'phone' || k === 'tablet') return k; } catch (e) {} return /iPhone|Android.+Mobile/i.test(navigator.userAgent || '') ? 'phone' : /iPad|Android/i.test(navigator.userAgent || '') ? 'tablet' : 'computer'; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function role(){ var r = ''; try { if (typeof W._gcRoleOf === 'function') r = s(W._gcRoleOf(W._gcMeNow || (W._crm && W._crm.user))); } catch (e) {} if (!r) r = isAdmin() ? 'Admin' : 'Staff'; return r; }
function token(){ try { var t = W.__GC_AUTH__ && W.__GC_AUTH__.token ? W.__GC_AUTH__.token() : ''; if (t && typeof t === 'string') return t; } catch (e) {} var a = jparse(LSget('gc_auth_v1') || 'null', null); return a && a.access_token ? s(a.access_token) : ''; }
function signedIn(){ return !!token(); }
function stale(){ try { return !!(W._gcStaleGate && W._gcStaleGate.stale && W._gcStaleGate.stale()); } catch (e) { return false; } }
function mayRead(k){ try { var S = W.__GC_SEC2; if (S && S.can && S.access) { var a = S.access(); if (a && a.known) return !!S.can(k, 'read', a); } } catch (e) {} return true; }
function idbGet(k){ try { return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(v){ return typeof v === 'string' && /^[\[{]/.test(v) ? jparse(v, v) : v; }, function(){ return null; }); } catch (e) { return Promise.resolve(null); } }
function idbSet(k, v){ try { return Promise.resolve(W.idbSet ? W.idbSet(k, v) : false); } catch (e) { return Promise.resolve(false); } }
function wait(p, ms){ return Promise.race([Promise.resolve(p).catch(function(){}), new Promise(function(r){ NST.call(W, r, ms); })]); }

/* ── the outbox's own database (its own, so clearing the lists' store never takes it) ── */
var OB = C.newOutbox(), ready = null, saveP = Promise.resolve();
function db(){
  return new Promise(function(res){
    try { var q = W.indexedDB.open('gc_localsafe', 1); q.onupgradeneeded = function(){ try { q.result.createObjectStore('m'); } catch (e) {} };
      q.onsuccess = function(){ res(q.result); }; q.onerror = function(){ res(null); }; q.onblocked = function(){ res(null); }; } catch (e) { res(null); }
  });
}
function dbGet(k){ return db().then(function(d){ if (!d) return null; return new Promise(function(res){ try { var g = d.transaction('m', 'readonly').objectStore('m').get(k); g.onsuccess = function(){ res(g.result == null ? null : g.result); d.close(); }; g.onerror = function(){ res(null); d.close(); }; } catch (e) { res(null); } }); }); }
function dbPut(k, v){ return db().then(function(d){ if (!d) return false; return new Promise(function(res){ try { var tx = d.transaction('m', 'readwrite'); tx.objectStore('m').put(v, k); tx.oncomplete = function(){ res(true); d.close(); }; tx.onerror = function(){ res(false); d.close(); }; } catch (e) { res(false); } }); }); }
function load(){
  if (ready) return ready;
  ready = dbGet('ob').then(function(v){
    var mine = OB; OB = C.okOutbox(v && v.v === 1 ? v : C.newOutbox());
    if (mine !== OB) C.addEntries(OB, C.pending(mine), '', nowMs());   /* anything captured while it was loading */
    if (!v) { var bk = jparse(LSget('gc_localsafe_ob') || 'null', null); if (bk && bk.v === 1) { OB = C.okOutbox(bk); } }   /* no IndexedDB: the small copy */
  }, function(){});
  return ready;
}
function save(){
  saveP = saveP.then(function(){ var snap = JSON.parse(JSON.stringify(OB)); return dbPut('ob', snap).then(function(ok){ if (!ok) { try { if (JSON.stringify(snap).length < 400000) LSset('gc_localsafe_ob', JSON.stringify(snap)); } catch (e) {} } LSset('gc_localsafe_n', String(C.pending(OB).length)); }); });
  return saveP;
}

/* ── the base: what the cloud had, per record (set at each pull; after an upload this device's copy is the cloud's) ── */
var BASE = {}, BASEP = {}, ACK = jparse(LSget('gc_localsafe_ack') || '{}', {}) || {};
function idle(f){ try { if (W.requestIdleCallback) return W.requestIdleCallback(f, { timeout: 4000 }); } catch (e) {} return NST.call(W, f, 50); }
function setBase(key, list){
  if (!TRACK[key] || !Array.isArray(list)) return;
  BASEP[key] = new Promise(function(res){ idle(function(){ try { BASE[key] = C.baseOf(list); } catch (e) {} res(); }); });
}
/* the team backup's own copy: a record a pull takes off this device's list (deleted elsewhere, or missing from the cloud) is kept here
   first — so this device can still answer "who has a copy?" (a local backup cache: the oldest copies give way after 3000) */
var GONE = null, goneP = null;
function goneLoad(){ if (goneP) return goneP; goneP = dbGet('gone').then(function(v){ GONE = v && typeof v === 'object' ? v : {}; }); return goneP; }
function keepGone(key, recs, why){
  if (!recs.length) return;
  goneLoad().then(function(){
    var t = nowMs(); recs.forEach(function(r){ GONE[key + '|' + C.idOf(r)] = { rec: r, at: t, why: why }; });
    var ks = Object.keys(GONE); if (ks.length > 3000) ks.sort(function(a, b){ return GONE[a].at - GONE[b].at; }).slice(0, ks.length - 3000).forEach(function(k){ delete GONE[k]; });
    return dbPut('gone', GONE);
  });
}
/* every write of a record list on this device goes through idbSet: a record the new copy no longer has (taken off by a pull —
   deleted on another device — or deleted here) is kept in the backup first. Only a reference to the last copy is held. */
var LAST = {}, LOG = [], GUARDED = { n: 0, last: null };
function log(x){ LOG.push(Object.assign({ t: nowMs() }, x)); if (LOG.length > 60) LOG.shift(); }
function seenList(k, v, how){
  var old = LAST[k], cur = v.slice(); LAST[k] = cur;
  if (k === 'projects') log({ k: k, how: how || 'set', n: cur.length, was: old ? old.length : -1 });   /* a copy of the array (not the records): the CRM edits some lists in place */
  if (Array.isArray(old)) idle(function(){
    try {
      var have = {}; cur.forEach(function(r){ var id = C.idOf(r); if (id) have[id] = 1; });
      var T = tombs(), dead = function(id){ return !!(T[k + ':' + id] || (k === 'invs' && T['invoices:' + id])); };
      var away = function(id){ try { return !!(W._gcScope && W._gcScope.away && W._gcScope.away(k, id)); } catch (e) { return false; } };   /* SCOPESTORE: left this device because it is someone else's work, not lost */
      var lost = old.filter(function(r){ var id = C.idOf(r); return id && !have[id] && !away(id); })
        .concat(cur.filter(function(r){ var id = C.idOf(r); return id && dead(id) && !(GONE && GONE[k + '|' + id]); }));   /* marked deleted: the CRM's save drops it on the way to the disk */
      if (lost.length) { log({ k: k, lost: lost.map(C.idOf).slice(0, 5) }); keepGone(k, lost, 'taken off this device\u2019s list'); }
    } catch (e) {}
  });
}
var SET_ON = false;
function hookSet(){
  if (SET_ON) return true;   /* once (the CRM's other wrappers copy this one's marks onto theirs) */
  var f = W.idbSet;
  if (typeof f !== 'function') return false;
  var w = function(k, v){
    var args = arguments;
    try {
      if (TRACK[k] && Array.isArray(v)) {
        if (k === 'projects' && W._gcJobClock) W._gcJobClock(v);   /* patch JOBCLOCK: before the older copy is put back */
        if (LAST[k] && !W.__gcLsGuardOff) {
          var g = C.guardList(v, LAST[k], null, /^inv(s|oices)$/.test(k) && W.GCOneSrc && W.GCOneSrc.inv ? W.GCOneSrc.inv.join : null);   /* patch PAYKEEP */   /* the CRM's own Undo stamps a newer time, so it still wins */
          if (g.kept.length) { v = g.list; args = Array.prototype.slice.call(arguments); args[1] = v; log({ k: k, kept: g.kept.slice(0, 5) }); GUARDED.n += g.kept.length; GUARDED.last = { k: k, ids: g.kept.slice(0, 20), at: iso(nowMs()) }; }
        }
        seenList(k, v);
        if (navigator.onLine === false && signedIn()) capture(k, 'offline', v);   /* no connection: the change goes in the outbox now, not only once an upload fails */
      }
    } catch (e) {}
    return f.apply(this, args);
  };
  w.__ls = true; try { W.idbSet = w; } catch (e) { return false; } SET_ON = W.idbSet === w; return SET_ON;
}
/* no signal: many screens write their list to the device directly, not through window.idbSet. Nothing is sent then, so nothing fails either, and at the
   next signal the cloud's newer copy of that job came in over the change. Every write of a record list with no signal is looked at here */
/* a copy came in from the cloud while a change of that list still waits: the change goes onto it (at most every 5 s, never on a timer of its own) */
var againT = 0;
function again(k){
  if (againT || !firstPull || stale() || navigator.onLine === false || !C.pending(OB, k).length) return;
  againT = 1; NST.call(W, function(){ againT = 0; if (!flushing && C.pending(OB).length) flush('pull'); }, Math.max(1500, 5000 - (nowMs() - lastFlush.at)));
}
function hookPut(){
  try {
    var P = W.IDBObjectStore && W.IDBObjectStore.prototype, put = P && P.put; if (!put || put.__ls) return;
    var w = function(v, k){ try { if (this.name === 'kv' && TRACK[k] && Array.isArray(v) && navigator.onLine === false && signedIn()) capture(k, 'offline', v); } catch (e) {} return put.apply(this, arguments); };
    w.__ls = true; P.put = w;
  } catch (e) {}
}
function hookSee(){
  var f = W._gcsvSeeCloud;
  if (typeof f !== 'function' || f.__ls) return !!(f && f.__ls);
  var w = function(key, list){
    var r = f.apply(this, arguments);
    try {
      var k = s(key); setBase(k, list); onPull(); if (k === 'projects') again(k);   /* patch OUTJOBS: the job list only */
      if (TRACK[k] && LAST[k]) idbGet(k).then(function(l){ if (Array.isArray(l)) seenList(k, l, 'pull'); });   /* the pull's own write may not pass through window.idbSet */
    } catch (e) {}
    return r;
  };
  w.__ls = true; W._gcsvSeeCloud = w; return true;
}

/* ── 1. capture ── */
var CAP = {}, LASTSIG = {}, CAPB = {};   /* CAPB: the base the last capture of a list was made against */
function sigOf(v){ try { return C.fnv(JSON.stringify(v)); } catch (e) { return String(Math.random()); } }
function capture(k, why, v){
  if (off) return Promise.resolve(0);
  k = norm(k); if (!k) return Promise.resolve(0);
  var w = CAP[k];
  if (w && !w.started) { w.why = why; if (v !== undefined) w.v = v; return w.p; }
  w = CAP[k] = { why: why, v: v, started: false };
  var prev = w0(k);
  w.p = prev.then(function(){ return load(); }).then(function(){ w.started = true; return doCapture(k, w.why, w.v); }).then(function(n){ if (CAP[k] === w) delete CAP[k]; return n; }, function(){ if (CAP[k] === w) delete CAP[k]; return 0; });
  CHAIN[k] = w.p;
  return w.p;
}
var CHAIN = {};
function w0(k){ return CHAIN[k] || Promise.resolve(); }
/* the job's list as this device and the cloud both had it last (nothing while the screen has not shown all of it yet) */
function jobWas(id, f){ try { var J3 = W._gcJob3, b = J3 && J3.base(id); return b && !(J3.behind && J3.behind(id, f)) ? b[f] : null; } catch (e) { return null; } }
function doCapture(k, why, v){
  return Promise.resolve(SEEDP).then(function(){ return BASEP[k]; }).then(function(){ return v !== undefined && Array.isArray(v) ? v : idbGet(k); }).then(function(list){
    if (list == null) return 0;
    try { var tk0 = W._gcTypedKeep; if (k === 'projects' && tk0 && tk0.clean && Array.isArray(list)) list = tk0.clean(k, list); } catch (e) {}   /* patch STAYSENT: what nobody changed here and is only what the office had earlier is no change to keep */
    var now = nowMs(), sig = sigOf(list);
    if (LASTSIG[k] === sig && C.pending(OB, k).length) { C.setReason(OB, k, why, now); return save().then(function(){ after(); return 0; }); }
    var es = C.diff(k, list, BASE[k] || null, { now: now, since: ACK[k] || iso(now - 24 * 3600e3), why: why, itemsWas: k === 'projects' ? jobWas : null });
    LASTSIG[k] = sig;
    if (BASE[k] && CAPB[k] === BASE[k]) C.takenBack(OB, k, list, BASE[k]);
    CAPB[k] = BASE[k] || null;
    C.addEntries(OB, es, why, now); C.setReason(OB, k, why, now);
    return save().then(function(){ after(); return es.length; });
  });
}

/* ── hooks from index.html (STALEGATE + the sync's failed / sent marks) ── */
function held(k, v){ return capture(k, 'held', Array.isArray(v) && norm(k) === s(k) ? v : undefined); }   /* a chunk of the job list is not the list: read the device's copy */
function failed(k, why, st){ return capture(k, C.classify(st, { online: navigator.onLine !== false, why: why }), undefined); }
var lastSaveFlush = 0;
function ok(k){
  k = norm(k); if (!k) return;
  UPOK[k] = nowMs(); ACK[k] = iso(nowMs()); LSset('gc_localsafe_ack', JSON.stringify(ACK));
  delete BASE[k]; LASTSIG[k] = '';
  idle(function(){ idbGet(k).then(function(l){ if (Array.isArray(l) && TRACK[k] && !C.pending(OB, k).length) BASE[k] = C.baseOf(l); }); });   /* this device's copy is the cloud's now */
  if (firstPull && !digested) digest();
  if (flushing) return;
  load().then(function(){
    if (!C.pending(OB).length) { after(); return; }
    if (C.pending(OB, k).length) verify([k]).then(function(){ after(); });
    if (nowMs() - lastSaveFlush > 20000 && C.pending(OB).some(function(e){ return e.k !== k; })) { lastSaveFlush = nowMs(); flush('save'); }   /* any later successful save */
  });
}
function current(){ flush('current'); }

/* ── 2. retry (events only) ── */
var flushing = null, lastFlush = { at: 0, why: '' };
function tombs(){ try { return (W._gcTombstones ? W._gcTombstones() : jparse(LSget('gc_tombstones') || '{}', {})) || {}; } catch (e) { return {}; } }
function unsentMap(){ var m = {}; try { (W._gcUnsent ? W._gcUnsent() : []).forEach(function(x){ if (x && x.key) m[x.key] = x; }); } catch (e) {} try { (W._gcSending ? W._gcSending() : []).forEach(function(x){ if (x && x.key) m[x.key] = Object.assign({ sending: 1 }, m[x.key] || {}); }); } catch (e) {} return m; }
/* "sent" only when the cloud has it: an upload of that list went through since the try began (UPOK), or the cloud's copy as last read says the same.
   This device's own list carrying the change is not enough: with the signal just back a send could be skipped (a read was running), the change was
   taken off the waiting list, and the read then put the cloud's copy over it */
var UPOK = {};
function inCloud(k, e, list){
  if (k !== 'projects' || e.id === '*' || !Array.isArray(list)) return true;   /* patch OUTJOBS: the other lists as before */
  try { var tk = W._gcTypedKeep; if (tk && tk.waits && tk.waits(k, e.id)) return false; } catch (x) {}   /* patch STAYSENT: something changed on this very job is not known to be in the office: another upload of the list that went through does not say so */
  if (UPOK[k] && UPOK[k] >= (flushing ? lastFlush.at : +e.whyAt || 0)) return true;
  var b = BASE[k] && BASE[k][e.id], r = list.filter(function(x){ return C.idOf(x) === e.id; })[0];
  return !!b && !!r && Object.keys(e.f).every(function(f){ return (b.f[f] || C.fh(undefined)) === C.fh(r[f]); });
}
function waiting(k, id){ try { var tk = W._gcTypedKeep; return !!(k === 'projects' && tk && tk.waits && tk.waits(k, id)); } catch (x) { return false; } }
function verify(keys, settle){
  var U = unsentMap(), T = tombs(), now = nowMs();
  return keys.reduce(function(p, k){
    return p.then(function(){
      if (stale() && k === 'projects') { C.setReason(OB, k, 'held', now); return; }
      if (U[k] && !U[k].sending) { C.setReason(OB, k, C.classify(U[k].refused || U[k].status, { online: navigator.onLine !== false, why: U[k].why }), now); return; }
      if (U[k]) return;
      return idbGet(k).then(function(list){
        /* QUIETCRM: "nothing to change" is sent only when the list really carries it — an edit set aside (archived / deleted later, gone from the
           list) is kept in the backup, and a list that could not be read settles nothing (both were marked sent before) */
        var done = [];
        C.pending(OB, k).forEach(function(e){ var r = C.applyEntries(list, [e], T); if (r.changed) return; if (!r.skipped.length) { if (inCloud(k, e, list) || (settle && !waiting(k, e.id) && navigator.onLine !== false && (e.unsure = (+e.unsure || 0) + 1) >= 5)) done.push(e.id); return; } if (Array.isArray(list)) C.park(OB, k, e.id, r.skipped[0].why, now); });
        if (done.length) C.markSent(OB, k, done, now);
        /* LSSETTLE (owner 12/22: 381 "unsent" on 12/17, still 376 five days later): this whole list is in the cloud (nothing of it is waiting),
           yet the change still does not match — the CRM itself rewrites that field on every save. After 3 such rounds it is done: out of the
           queue, kept with its change in the backup (Restore from team devices). */
        if (settle && navigator.onLine !== false && Array.isArray(list)) C.pending(OB, k).forEach(function(e){ if (e.unsure && !C.applyEntries(list, [e], T).changed) return; e.settle = (+e.settle || 0) + 1; if (e.settle >= 3) C.park(OB, k, e.id, 'settled', now); });
      });
    });
  }, Promise.resolve()).then(save);
}
function flush(why){
  if (off) return Promise.resolve();
  return load().then(function(){
    if (!C.pending(OB).length) { after(); return; }
    if (flushing) return flushing;
    if (!signedIn()) return;
    if (stale()) { C.pending(OB).forEach(function(e){ if (e.why !== 'held') C.setReason(OB, e.k, 'held', nowMs()); }); return save().then(after); }   /* an out-of-date copy sends nothing more than before: all of it goes once it is current */
    if (navigator.onLine === false) { C.setReason(OB, null, 'offline', nowMs()); return save().then(after); }
    lastFlush = { at: nowMs(), why: why };
    flushing = (async function(){
      var keys = C.keysOf(OB);
      try { if (W._gcPullChanged && !(W._gcPullBusy && W._gcPullBusy())) await wait(W._gcPullChanged(), 20000); } catch (e) {}   /* what changed in the cloud first */
      var T = tombs(), now = nowMs();
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (stale() && k === 'projects') { C.setReason(OB, k, 'held', now); continue; }
        var list = await idbGet(k);
        if (!Array.isArray(list) && C.pending(OB, k).some(function(e){ return e.id !== '*'; })) continue;   /* not read (or not a list): left for the next try, never written over */
        var r = C.applyEntries(list, C.pending(OB, k), T);
        r.skipped.forEach(function(x){ C.park(OB, x.k, x.id, x.why, now); });
        if (r.changed) {
          try { var tk1 = W._gcTypedKeep; if (k === 'projects' && tk1 && tk1.again) { var E1 = {}, A1 = {}; C.pending(OB, k).forEach(function(e){ E1[e.id] = e; }); list.forEach(function(x){ A1[C.idOf(x)] = x; });
            tk1.again(k, list, r.list, function(id, f){ var e = E1[id], c = A1[id]; return !!(e && c && f in e.f && ((e.iw && e.iw[f]) || (e.was && e.was[f] != null && e.was[f] === C.fh(c[f])))); }); } } catch (e) {}   /* patch STAYSENT */
          var fit = /^inv(s|oices)$/.test(k) && W.GCOneSrc && W.GCOneSrc.inv && W.GCOneSrc.inv.payFit, sentPay = {}; if (fit) { C.pending(OB, k).forEach(function(e){ if (e.f && s(e.f.status).toLowerCase() === 'paid' && e.f.payHistory) sentPay[s(e.id)] = 1; }); r.list = r.list.map(function(x){ return x && sentPay[s(x.id)] ? fit(x, true) : x; }); }   /* patch PAYFIT: paid here, corrected to more elsewhere */
          var ok1 = await idbSet(k, r.list);
          if (ok1) { try { var tk = W._gcTypedKeep; if (W._gcApplySync) { var l2 = tk && tk.drop ? tk.drop(k, r.list) : r.list, dr = function(){ W._gcApplySync(k, l2); }; if (k === 'projects' && tk && tk.office) tk.office(tk.from(l2), dr); else dr(); } } catch (e) {} }   /* patch FROMOFFICE: the copy of this device was read before the office's newest came in: without what a coworker took off since */
        }
        try { if (W.__gcFG && W.__gcFG.dirty) W.__gcFG.dirty[k] = Date.now(); } catch (e) {}   /* a person's change (it was typed here): the phone's field guard lets it go */
      }
      await save();
      try { if (W._gcSyncDirty) W._gcSyncDirty(keys); } catch (e) {}
      var pushed = false; try { if (W._gcPushAll) { await wait(Promise.resolve(W._gcPushAll()).then(function(r){ pushed = true; return r; }), 180000); } } catch (e) { pushed = false; }
      await verify(keys, pushed);
    })().catch(function(){}).then(function(){ flushing = null; after(); });
    paint();   /* the chip says it is sending */
    return flushing;
  });
}

/* ── 3. nothing on the screen ── */
/* owner 12/22 ("i dont want error messages in my CRM … they just get fixed automatically"): the "N changes saved on this device" message
   is never drawn. The changes stay on the device, go by themselves, and the count goes to the server's record (GET localsafe?digest=1). */
var CHIP = 'gc-ls-chip';
function paint(){ try { var el = D && D.getElementById(CHIP); if (el) el.remove(); } catch (e) {} }
var postBusy = false;
function post(body){
  var h = { 'Content-Type': 'application/json' }, t = token(); if (t) h.Authorization = 'Bearer ' + t;
  var js = JSON.stringify(body);
  return W.fetch(FN, { method: 'POST', headers: h, body: js, keepalive: js.length < 60000, cache: 'no-store' }).then(function(r){ return r.json().catch(function(){ return { ok: r.ok }; }).then(function(j){ j = j || {}; j.status = r.status; return j; }); }, function(){ return { ok: false, status: 0 }; });
}
function get(q){
  var h = {}, t = token(); if (t) h.Authorization = 'Bearer ' + t;
  return W.fetch(FN + q, { method: 'GET', headers: h, cache: 'no-store' }).then(function(r){ return r.json().catch(function(){ return { ok: false }; }); }, function(){ return { ok: false, error: 'Could not reach the server.' }; });
}
function alerts(){
  if (off || postBusy || navigator.onLine === false) return;
  var now = nowMs(), plan = C.alertPlan(OB, now);
  if (!plan.send.length && !plan.clear) return;
  postBusy = true;
  var st = C.statusOf(OB, now, { role: role(), kind: kind() });
  post({ op: 'status', dev: devId(), build: s(W.__GC_BUILD_ID__).slice(0, 40), status: st }).then(function(j){
    postBusy = false;
    if (!j || !(j.ok || j.status === 429)) return;
    if (plan.send.length) C.told(OB, plan.send, now);
    if (plan.clear) C.cleared(OB);
    save();
  });
}
function after(){ paint(); alerts(); }

/* ── 4. team backup: the device's digest + answering a restore request ── */
var digested = false;
function digest(){
  if (off || digested || !signedIn()) return;
  var last = +LSget('gc_localsafe_dig_at') || 0; if (nowMs() - last < 12 * 3600e3) { digested = true; return; }
  digested = true;
  var keys = Object.keys(TRACK).filter(mayRead), lists = {};
  keys.reduce(function(p, k){ return p.then(function(){ return idbGet(k).then(function(l){ if (!Array.isArray(l) || !l.length) { var m = W._crm && W._crm[k]; if (Array.isArray(m)) l = m; } if (Array.isArray(l) && l.length) lists[k] = C.digestList(l); }); }); }, Promise.resolve())   /* the page's own copy when the stored one is not in yet */.then(function(){
    if (!Object.keys(lists).length || (mayRead('projects') && !lists.projects)) { digested = false; return; }   /* the lists are not in yet: at the next open / return / save */
    return post({ op: 'digest', dev: devId(), role: role(), kind: kind(), lists: lists }).then(function(j){ if (j && j.ok) LSset('gc_localsafe_dig_at', String(nowMs())); });
  });
}
/* records an admin restored: this device lets go of its own older delete mark for them (the CRM's delete list only ever grows, so
   a device that kept the mark would hide the record again) — remembered here and applied at each open, before the first pull */
function restoresKept(){ var m = jparse(LSget('gc_localsafe_restores') || '{}', {}) || {}, lim = nowMs() - 90 * 864e5, out = []; Object.keys(m).forEach(function(k){ var r = m[k]; if (r && Date.parse(r.at) > lim) out.push(r); }); return out; }
function liftLocal(rs){
  if (!rs.length) return;
  try {
    var T = tombs(), r = C.liftTombs(T, rs);
    r.lifted.forEach(function(k){ var i = k.indexOf(':'); try { if (W._gcClearTombstone) W._gcClearTombstone(k.slice(0, i), k.slice(i + 1)); } catch (e) {} });
    var raw = jparse(LSget('gc_tombstones') || '{}', {}), r2 = C.liftTombs(raw, rs);   /* the stored copy too (some readers look there directly) */
    if (r2.lifted.length) LSset('gc_tombstones', JSON.stringify(r2.map));
  } catch (e) {}
}
function heardRestores(list){
  var rs = arr(list).filter(function(r){ return r && r.key && r.rid && r.at && TRACK[r.key]; }); if (!rs.length) return;
  var m = jparse(LSget('gc_localsafe_restores') || '{}', {}) || {};
  rs.forEach(function(r){ m[r.key + '|' + r.rid] = { key: s(r.key), rid: s(r.rid), at: s(r.at) }; });
  var ks = Object.keys(m); if (ks.length > 500) ks.slice(0, ks.length - 500).forEach(function(k){ delete m[k]; });
  LSset('gc_localsafe_restores', JSON.stringify(m));
  liftLocal(rs);
}
var lastAsk = 0;
function answerAsks(){
  var gap = W.__gcLsAskMs != null ? +W.__gcLsAskMs : 30 * 60e3;
  if (off || !signedIn() || nowMs() - lastAsk < gap) return Promise.resolve();   /* at most one look every 30 minutes, at an open / a return */
  lastAsk = nowMs();
  var done = jparse(LSget('gc_localsafe_answered') || '{}', {}) || {};
  return goneLoad().then(function(){ return get('?op=ask'); }).then(function(j){
    heardRestores(j && j.restores);
    var asks = arr(j && j.asks).filter(function(a){ return a && a.id && !done[a.id] && TRACK[a.key] && mayRead(a.key); });
    return asks.reduce(function(p, a){
      return p.then(function(){
        return idbGet(a.key).then(function(l){
          if (!Array.isArray(l)) return;
          var body = { op: 'offer', ask: a.id, dev: devId(), role: role(), kind: kind(), key: a.key };
          if (a.rid) { var r = l.filter(function(x){ return C.idOf(x) === a.rid; })[0] || (GONE[a.key + '|' + a.rid] || {}).rec; if (!r) { done[a.id] = 'none'; return; } body.rid = a.rid; body.rec = r; }   /* the list, or the copy kept when a pull took it off */
          else body.ids = l.filter(function(x){ return C.idOf(x); }).slice(0, 20000).map(function(x){ return [C.idOf(x), C.recHash(x), C.archivedAt(x) ? 1 : 0]; });
          return post(body).then(function(r2){ if (r2 && (r2.ok || r2.status === 404)) done[a.id] = r2.ok ? 'sent' : 'closed'; });
        });
      });
    }, Promise.resolve());
  }).then(function(){ var ks = Object.keys(done); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function(k){ delete done[k]; }); LSset('gc_localsafe_answered', JSON.stringify(done)); }, function(){});
}

/* ── ⚙ Admin settings → 🧩 Restore from team devices (Owners / admins, by role; the server checks again) ── */
var UI = { data: null, busy: false, err: '', key: 'projects', rid: '' };
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function show(v){ if (v === undefined) return '<span style="color:#9ca3af">—</span>'; var t = typeof v === 'string' ? v : JSON.stringify(v); return esc(t.length > 140 ? t.slice(0, 139) + '…' : t); }
function when(x){ var t = Date.parse(s(x)); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(x).slice(0, 16); } }
var BTN = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer';
var BTNOK = 'border:1px solid #15803d;background:#15803d;color:#fff;border-radius:8px;padding:6px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer';
function toast(m, bad){ try { if (typeof W.showToast === 'function') return W.showToast(m, bad ? 'error' : 'success'); } catch (e) {} }
function render(box){
  if (!box) return;
  if (!isAdmin()) { box.innerHTML = '<div style="padding:12px;color:#6b7280">Only an Owner or admin can restore from team devices.</div>'; return; }
  box.__lsBox = true; UI.box = box; paintAdm(box); loadInbox(box);
}
function loadInbox(box){ UI.busy = true; UI.err = ''; paintAdm(box); return get('?op=inbox').then(function(j){ UI.busy = false; if (!j || !j.ok) { UI.err = (j && j.error) || 'Could not load.'; UI.data = null; } else UI.data = j; paintAdm(box); }); }
function listsOpts(){ return Object.keys(TRACK).filter(mayRead).map(function(k){ return '<option value="' + k + '"' + (UI.key === k ? ' selected' : '') + '>' + esc(C.LIST_LABEL[k] || k) + '</option>'; }).join(''); }
function paintAdm(box){
  var j = UI.data || {}, h = '';
  h += '<div style="font:13px/1.5 Inter,Arial,sans-serif;color:#1f2937">';
  h += '<p style="margin:0 0 10px;color:#4b5563">Every device keeps its own copy of the lists its person may see. When a record is missing or was deleted in the cloud, ask the team’s devices: each one answers the next time it opens the CRM or comes back to it. Compare the copies and tap <b>Restore</b> — nothing is restored by itself.</p>';
  var devs = arr(j.devices);
  h += '<div style="margin:0 0 12px;padding:10px;border:1px solid #fde68a;background:#fffbeb;border-radius:10px"><b>⚠ Devices with changes not saved to the cloud</b>' + (devs.length ? devs.map(function(d){ return arr(d.text).map(function(t){ return '<div class="gc-ls-alert" style="margin-top:6px">' + esc(t) + ' <span style="color:#6b7280">(last heard ' + esc(when(d.at)) + ')</span></div>'; }).join(''); }).join('') : '<div style="margin-top:6px;color:#15803d">✅ Every device has sent its changes.</div>') + '</div>';
  var fl = arr(j.flags);
  if (fl.length) h += '<div style="margin:0 0 12px;padding:10px;border:1px solid #fecaca;background:#fef2f2;border-radius:10px"><b>🧩 Nightly list check</b>' + fl.slice(-5).reverse().map(function(f){ return '<div style="margin-top:6px">' + esc(f.msg) + ' <span style="color:#6b7280">(' + esc(when(f.at)) + ')</span></div>'; }).join('') + '</div>';
  h += '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:0 0 12px"><label style="display:flex;flex-direction:column;gap:3px">List<select id="gc-ls-key" style="padding:6px;border:1px solid #cbd5e1;border-radius:8px">' + listsOpts() + '</select></label>' +
    '<label style="display:flex;flex-direction:column;gap:3px;flex:1;min-width:180px">Record id (empty = compare the whole list)<input id="gc-ls-rid" value="' + esc(UI.rid) + '" placeholder="e.g. P1024" style="padding:6px;border:1px solid #cbd5e1;border-radius:8px"></label>' +
    '<button type="button" data-ls="ask" style="' + BTNOK + '">Ask team devices</button><button type="button" data-ls="refresh" style="' + BTN + '">↻ Refresh</button></div>';
  if (UI.busy) h += '<div style="color:#6b7280">Loading…</div>';
  if (UI.err) h += '<div style="color:#b91c1c">' + esc(UI.err) + '</div>';
  var asks = arr(j.asks).slice().reverse(), offers = arr(j.offers);
  asks.forEach(function(a){
    var mine = offers.filter(function(o){ return o.ask === a.id; });
    h += '<div style="margin:0 0 12px;padding:10px;border:1px solid #e5e7eb;border-radius:10px;background:#fff"><div><b>' + esc(C.LIST_LABEL[a.key] || a.key) + (a.rid ? ' · ' + esc(a.rid) : ' · whole list') + '</b> <span style="color:#6b7280">asked ' + esc(when(a.at)) + (a.done ? ' · ✓ done' : '') + ' · ' + mine.length + ' device' + (mine.length === 1 ? '' : 's') + ' answered</span></div>';
    if (!mine.length) h += '<div style="color:#6b7280;margin-top:6px">Waiting for devices to open the CRM…</div>';
    else h += a.rid ? '<div data-ls-cmp="' + esc(a.id) + '" style="margin-top:8px">Comparing…</div>' : '<div data-ls-ids="' + esc(a.id) + '" style="margin-top:8px">Comparing…</div>';
    h += '</div>';
  });
  h += '</div>';
  box.innerHTML = h;
  asks.forEach(function(a){ var mine = offers.filter(function(o){ return o.ask === a.id; }); if (mine.length) (a.rid ? cmpRec : cmpIds)(box, a, mine); });
  if (!box.__lsWired) { box.__lsWired = true; box.addEventListener('click', onClick, false); }
}
function cmpIds(box, a, mine){
  idbGet(a.key).then(function(l){
    var have = {}; arr(l).forEach(function(r){ var id = C.idOf(r); if (id) have[id] = 1; });
    var T = tombs(), purp = {}, miss = {}; mine.forEach(function(o){ arr(o.ids).forEach(function(x){ if (!have[x[0]]) (T[a.key + ':' + x[0]] ? purp : miss)[x[0]] = 1; }); });   /* patch LSDEAD: merged, archived or deleted on purpose is not missing */
    mine.forEach(function(o){ arr(o.ids).forEach(function(x){ if (miss[x[0]]) (Array.isArray(miss[x[0]]) ? miss[x[0]] : miss[x[0]] = []).push(o.role + ' on ' + o.kind); }); });
    var ids = Object.keys(miss), el = box.querySelector('[data-ls-ids="' + a.id + '"]'); if (!el) return;
    var np = Object.keys(purp).length, note = np ? '<div class="gc-ls-purp" style="margin-top:6px;color:#4b5563">' + np + ' more ' + (np === 1 ? 'was' : 'were') + ' merged, archived or deleted on purpose. Nothing is missing there.</div>' : '';
    el.innerHTML = (ids.length ? '<div>' + ids.length + ' record' + (ids.length === 1 ? '' : 's') + ' on devices that the cloud does not have:</div>' + ids.slice(0, 50).map(function(id){ return '<div style="margin-top:4px">' + esc(id) + ' <span style="color:#6b7280">(' + esc(miss[id].slice(0, 3).join(', ')) + ')</span> <button type="button" data-ls="askrec" data-key="' + esc(a.key) + '" data-rid="' + esc(id) + '" style="' + BTN + ';padding:2px 8px">Ask for this record</button></div>'; }).join('') : '<div style="color:#15803d">✅ The cloud has every record the devices hold.</div>') + note;
  });
}
function cmpRec(box, a, mine){
  idbGet(a.key).then(function(l){
    var cur = arr(l).filter(function(r){ return C.idOf(r) === a.rid; })[0] || null, T = tombs(), dead = T[a.key + ':' + a.rid];
    var R = C.restoreRows(cur, mine.map(function(o){ return { dev: o.dk, role: o.role, kind: o.kind, at: o.at, rec: o.rec }; }));
    var el = box.querySelector('[data-ls-cmp="' + a.id + '"]'); if (!el) return;
    var th = 'padding:4px 6px;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top', h = '';
    var mk = !a.done && a.mark || null, why = mk && s(mk.why), say = why || (R.cloudMissing && (dead || mk) ? 'Somebody deleted this one on purpose' + ((dead || mk.at) ? ' (' + when(dead || mk.at) + ')' : '') + '. Restore brings it back for everyone.' : '');   /* patch LSDEAD */
    if (say) h += '<div class="gc-ls-mark" style="margin:0 0 8px;padding:8px 10px;border:1px solid #fde68a;background:#fffbeb;border-radius:8px">' + esc(say) + '</div>';
    h += '<div style="overflow-x:auto"><table class="gc-ls-cmp" style="border-collapse:collapse;min-width:100%;font-size:12.5px"><thead><tr><th style="' + th + '">Field</th><th style="' + th + '">Cloud now' + (R.cloudMissing ? ' (missing' + (dead ? ' — deleted ' + esc(when(dead)) : '') + ')' : '') + '</th>' +
      R.copies.map(function(c, i){ return '<th style="' + th + '">' + esc(c.role + ' on ' + c.kind) + '<br><span style="font-weight:400;color:#6b7280">saved ' + esc(when(c.stamp)) + '</span>' + (why ? '' : '<br><button type="button" data-ls="restore" data-ask="' + esc(a.id) + '" data-i="' + i + '" style="' + BTNOK + ';margin-top:4px;padding:3px 10px">Restore this copy</button>') + '</th>'; }).join('') + '</tr></thead><tbody>';
    R.rows.forEach(function(r){ h += '<tr style="' + (r.differs ? 'background:#fff7ed' : '') + '"><td style="' + th + ';font-weight:600">' + esc(r.field) + '</td><td style="' + th + '">' + show(r.cloud) + '</td>' + r.copies.map(function(v){ return '<td style="' + th + '">' + show(v) + '</td>'; }).join('') + '</tr>'; });
    h += '</tbody></table></div>';
    el.innerHTML = h; el.__lsOffers = mine;
  });
}
function onClick(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-ls]') : null; if (!b) return;
  var box = UI.box, act = b.getAttribute('data-ls');
  if (act === 'refresh') { loadInbox(box); return; }
  if (act === 'ask' || act === 'askrec') {
    var key = act === 'ask' ? s((box.querySelector('#gc-ls-key') || {}).value) : b.getAttribute('data-key'), rid = act === 'ask' ? s((box.querySelector('#gc-ls-rid') || {}).value).trim() : b.getAttribute('data-rid');
    UI.key = key; UI.rid = rid; b.disabled = true;
    post({ op: 'ask', key: key, rid: rid }).then(function(j){ b.disabled = false; if (j && j.ok) { toast('Asked — devices answer when they open the CRM or come back to it.'); loadInbox(box); } else toast((j && j.error) || 'Could not ask.', true); });
    return;
  }
  if (act === 'restore') {
    /* only an admin's own tap restores (never a script, never automatic) */
    if (!ev.isTrusted || !isAdmin()) return;
    var cmp = b.closest('[data-ls-cmp]'), offs = cmp && cmp.__lsOffers, o = offs && offs[+b.getAttribute('data-i')]; if (!o) return;
    b.disabled = true; b.textContent = 'Restoring…';
    post({ op: 'restored', check: true, ask: o.ask, key: o.key, rid: o.rid }).then(function(j){   /* patch LSDEAD: a merged or archived sub has its own way back: asked before anything changes here */
      return j && j.ok ? restore(o, { trusted: true, admin: true, at: nowMs() }) : { ok: false, error: (j && j.error) || 'Could not check this record. Nothing was changed, try again.' }; }, function(){ return { ok: false, error: 'Could not check this record. Nothing was changed, try again.' }; }).then(function(r){ toast(r.ok ? '✅ Restored — the record is back and saved to the cloud.' : (r.error || 'Could not restore.'), !r.ok); b.textContent = r.ok ? 'Restored ✓' : 'Restore this copy'; b.disabled = !!r.ok; });
  }
}
var SETTER = { projects: '_setProjects', invs: '_setInvoices', leads: '_setLeads', schedule: '_setSchedule', expenses: '_setExpenses', customers: '_setCustomers' };
function restore(o, tap){
  var key = o.key, rid = o.rid;
  return idbGet(key).then(function(l){
    var out; try { out = C.restoreApply(l, o.rec, tap); } catch (e) { return { ok: false, error: e.message }; }
    try { if (W._gcIsTombstoned && W._gcIsTombstoned(key, rid) && W._gcClearTombstone) W._gcClearTombstone(key, rid); } catch (e) {}
    try { if (W._gcxRestored) W._gcxRestored(key, [rid], true); } catch (e) {}   /* a person's edit here — not an old copy putting a record back */
    return dbGet('restored').then(function(A){ A = arr(A); A.push({ key: key, rid: rid, at: iso(tap.at), prev: out.prev, rec: out.rec, from: o.dk }); return dbPut('restored', A); })   /* the cloud's earlier copy is kept (archive, never purge) */
      .then(function(){
        /* the CRM's own setter for that list where it has one — the same save as a person adding the record on this screen */
        var set = SETTER[key] && W[SETTER[key]];
        if (typeof set === 'function') { try { set(function(prev){ var L = arr(prev).filter(function(r){ return C.idOf(r) !== rid; }); return L.concat([out.rec]); }); return; } catch (e) {} }
        return idbSet(key, out.list).then(function(){ try { if (W._gcApplySync) W._gcApplySync(key, out.list); } catch (e) {} });
      })
      .then(function(){ try { if (W.__gcFG && W.__gcFG.dirty) W.__gcFG.dirty[key] = Date.now(); } catch (e) {} return post({ op: 'restored', ask: o.ask, key: key, rid: rid }); })
      .then(function(j){ if (j && j.restore) heardRestores([j.restore]); try { if (W._gcSyncDirty) W._gcSyncDirty([key]); } catch (e) {} return wait(W._gcPushAll ? W._gcPushAll() : null, 120000); })   /* the cloud's delete mark is lifted first, then the record goes up */
      .then(function(){ return { ok: true, rec: out.rec }; });
  });
}
var added = false, addTries = 0;
function addSection(){
  if (added) return;
  if (typeof W._gcAdmAddSection === 'function') { added = !!W._gcAdmAddSection({ id: 'localsafe', after: 'portalhealth', ic: '🧩', t: 'Restore from team devices', d: 'Changes not saved to the cloud, the nightly list check, and records brought back from the team’s own devices', render: render }) || true; return; }
  if (++addTries < 90) NST.call(W, addSection, 1000);   /* local only: waits for ⚙ Admin settings to exist */
}

/* ── events (no timer calls the cloud) ── */
var firstPull = false;
function onPull(){ if (firstPull) return; try { if (W._gcPullsDone && W._gcPullsDone() > 0) { firstPull = true; NST.call(W, function(){ seedBases().then(function(){ flush('load'); digest(); answerAsks(); }); }, 1500); } } catch (e) {} }
/* the base before any pull: a list with nothing waiting to go up (not unsent, nothing in the outbox) is what the cloud last took
   from / gave this device — so a held / failed save at load queues only the fields a person changed. A warm open skips lists the
   cloud did not change (no pull to see them), so it is looked at again once the first pull is in. */
var SEEDP = null;
function seedBases(){
  var U = unsentMap();
  return load().then(function(){
    return Object.keys(TRACK).reduce(function(p, k){
      return p.then(function(){
        var wantBase = !(BASE[k] || BASEP[k] || U[k] || C.pending(OB, k).length);
        if (!wantBase && LAST[k]) return;
        return idbGet(k).then(function(l){ if (!Array.isArray(l)) return; if (!LAST[k]) LAST[k] = l; if (wantBase && !BASE[k]) { setBase(k, l); return BASEP[k]; } });
      });
    }, Promise.resolve());
  }).catch(function(){});
}
function startup(){
  SEEDP = seedBases();
  load().then(function(){
    paint();
    hookSee(); hookSet();
    /* the page load's retry waits for this open's first pull (so the cloud's copy is merged in first) — a bounded one-time wait */
    var n = 0; (function w(){ if (firstPull) return; hookSee(); hookSet(); try { if (W._gcPullsDone && W._gcPullsDone() > 0) { onPull(); return; } } catch (e) {} if (++n < 45) NST.call(W, w, 2000); else { firstPull = true; seedBases().then(function(){ flush('load'); }); } })();
    try { (W.__gcLSQ || []).splice(0).forEach(function(q){ try { API[q[0]].apply(API, q[1]); } catch (e) {} }); } catch (e) {}
  });
  addSection();
}
try {
  D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'visible') { flush('foreground'); answerAsks(); digest(); paint(); } });
  W.addEventListener('online', function(){ flush('online'); });
  W.addEventListener('offline', function(){ load().then(function(){ if (C.pending(OB).length) { C.setReason(OB, null, 'offline', nowMs()); save().then(after); } }); });
  W.addEventListener('storage', function(e){ if (e && e.key === 'gc_auth_v1' && e.newValue) flush('signin'); });
} catch (e) {}

var API = W._gcLocalSafe = {
  held: held, failed: failed, ok: ok, current: current, capture: capture, flush: flush, signedIn: function(){ return flush('signin'); },
  answerAsks: function(){ lastAsk = 0; return answerAsks(); }, digest: function(){ digested = false; LSset('gc_localsafe_dig_at', '0'); return digest(); },
  render: render, restore: restore, paint: paint, alerts: alerts,
  pending: function(){ return C.pending(OB); }, summary: function(){ return C.summary(OB, nowMs()); }, parked: function(){ return OB.parked.slice(); },
  state: function(){ return { off: off, n: C.pending(OB).length, summary: C.summary(OB, nowMs()), alerts: OB.alerts, open: OB.open, flushing: !!flushing, last: lastFlush, bases: Object.keys(BASE), ack: ACK }; },
  gone: function(){ return goneLoad().then(function(){ return Object.keys(GONE); }); },
  ready: function(){ return load(); }, _log: function(){ return LOG.slice(); }, guarded: function(){ return JSON.parse(JSON.stringify(GUARDED)); }, _ob: function(){ return OB; }, _base: function(k){ return BASE[k]; }
};
try { hookSee(); hookSet(); hookPut(); } catch (e) {}   /* before this open's first pull */
try { liftLocal(restoresKept()); } catch (e) {}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', startup); else startup();
})(typeof window !== 'undefined' ? window : null);
