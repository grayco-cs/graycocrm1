#!/usr/bin/env python3
"""Idempotent patch CUSTKEEP — an older copy of the customer list could be drawn over a newer one (found 12/11 with APPTINFO:
a PM books from a lead, the customer gets its type / ZIP, the job is made — and a moment later the customer list on the screen
went back to an older copy: the type and ZIP gone, the customer just made by ＋ A new customer gone; the CRM's own save then
wrote that older copy to the disk and the cloud).

Why: the customer list had no record-level guard. A list held by the screen-hold (ONLYYOU) is merged by __gcSafePark against the
screen AS IT WAS WHEN IT WAS HELD, so a list read before a person's save (older than that screen) looks like an edit of every field
the save changed — and its older values win; other writers (a disk read, a pull's merge) hand the React list whole arrays the same
way. Projects / leads / schedule go through __gcSafeSetter; the customer list's React setter (Jt) went straight to the state.

Root cause (12/11 trace): window._crm.customers is window._graycoCustomers after every draw, and that side copy was never set from
the CRM's own customer list (only by the code paths that wrote it, and the device read at start). The job / customer address fill
(addrRun → saveCustomers, run when a job is made) built its list from that stale copy and wrote it WHOLE to IndexedDB and the cloud
(_supaUpsertNow) — the type / ZIP just saved and the customer just made were gone; the next pull spread it.

Fix: every change of the customer list's React state (the one reducer every writer reaches: window._setCustomers, the setter
handed out as window.__gcSetCustomersNow, the screen-hold's release, the CRM's own code) passes window.__gcCustKeep(prev, next):
  · per customer, the NEWEST stamp wins (updatedAt / savedAt / modifiedAt / the newest _fe field stamp): an older copy of a customer
    never replaces a newer one — the newer one stays, and only the fields it has empty are filled from the older copy;
  · a customer is never dropped by a list that just lacks it — only a real delete (its tombstone, or the explicit-delete flag the
    delete buttons set) takes one off;
  · equal stamps: the incoming copy, as before (code that edits without a stamp still works).
Console: window._gcCustKeep.stats()
Usage: python3 tools/patch_CUSTKEEP.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_CUSTKEEP__'
if MARK in t:
    print('CUSTKEEP: already patched'); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('CUSTKEEP anchor', n, old[:100]); t = t.replace(old, new)

BLOCK = r'''<script id="gc-patch-custkeep">
/* ''' + MARK + r''' patch CUSTKEEP (12/11): the customer list's React state keeps the NEWEST copy of each customer and never loses one
   to a list that just lacks it (a real delete — its tombstone / the delete buttons' explicit flag — still removes it). */
(function(W){
'use strict';
if (W.__gcCustKeep) return;
var stats = { calls: 0, keptNewer: 0, keptMissing: 0, dropped: 0, last: null };
function s(v){ return v == null ? '' : String(v); }
function ms(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; var d = Date.parse(v); return isFinite(d) ? d : 0; }
function stamp(r){
  if (!r || typeof r !== 'object') return 0;
  var t = Math.max(ms(r.updatedAt), ms(r.savedAt), ms(r.modifiedAt));
  var fe = r._fe; if (fe && typeof fe === 'object') for (var k in fe) { var e = fe[k]; if (e && e.at) { var a = ms(e.at); if (a > t) t = a; } }
  return t;
}
function idOf(r){ return r && typeof r === 'object' ? s(r.id != null ? r.id : r._id) : ''; }
function empty(v){ return v == null || v === '' || (Array.isArray(v) && !v.length); }
function deleted(id){
  try { if (W.__GC_EXPLICIT_DELETE__ === true) return true; } catch (e) {}
  try { if (typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('customers', id)) return true; } catch (e) {}
  return false;
}
function keep(prev, next){
  if (!Array.isArray(next) || !Array.isArray(prev) || !prev.length || prev === next) return next;
  stats.calls++;
  var byId = {}, seen = {}, changed = false, newer = 0, missing = 0, dropped = 0;
  for (var i = 0; i < prev.length; i++) { var pid = idOf(prev[i]); if (pid) byId[pid] = prev[i]; }
  var out = next.map(function(n){
    var id = idOf(n); if (!id) return n; seen[id] = 1;
    var p = byId[id]; if (!p || p === n) return n;
    var sp = stamp(p), sn = stamp(n);
    if (!(sp > sn)) return n;
    /* an older copy of this customer: the newer one stays; it only takes what it has empty */
    var o = Object.assign({}, p);
    Object.keys(n).forEach(function(k){ if (empty(o[k]) && !empty(n[k])) o[k] = n[k]; });
    newer++; changed = true; return o;
  });
  for (var j = 0; j < prev.length; j++) {
    var q = prev[j], qid = idOf(q);
    if (!qid || seen[qid]) continue;
    if (deleted(qid)) { dropped++; continue; }
    out.push(q); seen[qid] = 1; missing++; changed = true;
  }
  stats.keptNewer += newer; stats.keptMissing += missing; stats.dropped += dropped;
  if (newer || missing) {
    stats.last = { at: new Date().toISOString(), newer: newer, missing: missing };
    try { console.log('[CUSTKEEP] customers: an older list was drawn — kept ' + newer + ' newer customer cop' + (newer === 1 ? 'y' : 'ies') + ' and ' + missing + ' customer(s) it lacked'); } catch (e) {}
  }
  return changed ? out : next;
}
W.__gcCustKeep = function(prev, next){ try { return keep(prev, next); } catch (e) { return next; } };
/* the side copy: window._crm.customers is window._graycoCustomers after every draw, and that copy was only set by the code that wrote
   it — never from the CRM's own list. So code that read it (the job / customer address fill, …) saw an OLD list and wrote it whole
   to the disk and the cloud. Now each draw hands it the CRM's own list, the newest copy of each customer kept. */
var LIVE = { side: null, state: null, out: null };
W.__gcCustLive = function(state){
  try {
    var side = W._graycoCustomers;
    if (!Array.isArray(state) || !state.length) return side;
    if (LIVE.side === side && LIVE.state === state && LIVE.out) return LIVE.out;
    var out = Array.isArray(side) && side.length && side !== state ? keep(side, state) : state;
    W._graycoCustomers = out; LIVE = { side: out, state: state, out: out };
    return out;
  } catch (e) { return W._graycoCustomers; }
};
/* a whole customer list written to this computer's disk or to the cloud: never an older copy of a customer than the live list has,
   never without a customer the live list has (a real delete aside) */
function onWrite(v){ var live = W._graycoCustomers; if (!Array.isArray(v) || !Array.isArray(live) || !live.length) return v; var o = keep(live, v); if (o !== v) stats.writesFixed = (stats.writesFixed || 0) + 1; return o; }
function wrapKey(name){
  var f = W[name]; if (typeof f !== 'function' || f.__gcCK) return;
  var w = function(key, val){ if (key === 'customers' && Array.isArray(val)) { var a = [].slice.call(arguments); try { a[1] = onWrite(val); } catch (e) {} return f.apply(this, a); } return f.apply(this, arguments); };
  w.__gcCK = true; W[name] = w;
}
function wrapAll(){ ['idbSet', '_supaUpsertNow', '_supaUpsert'].forEach(wrapKey); }
W.addEventListener('DOMContentLoaded', wrapAll); W.addEventListener('load', wrapAll);
W._gcCustKeep = { keep: W.__gcCustKeep, live: W.__gcCustLive, wrapAll: wrapAll, stamp: stamp, stats: function(){ return JSON.parse(JSON.stringify(stats)); } };
})(window);
</script>
'''

# 1. the guard, before the CRM's bundle draws (right after the safe-list setter block)
once("window._gcSafeListStats = function(){ return Object.assign({}, stats); };\n})();\n\n</script>\n",
     "window._gcSafeListStats = function(){ return Object.assign({}, stats); };\n})();\n\n</script>\n" + BLOCK)

# 2. the customer list's React reducer: every change of the state passes it
once('[Ot,_Jt0]=ce.useState([]),Jt=(v)=>_Jt0(p=>{const r=typeof v==="function"?v(p):v;return Array.isArray(r)?r:(Array.isArray(p)?p:[])})',
     '[Ot,_Jt0]=ce.useState([]),Jt=(v)=>_Jt0(p=>{const r=typeof v==="function"?v(p):v;return Array.isArray(r)?(window.__gcCustKeep?window.__gcCustKeep(p,r):r):(Array.isArray(p)?p:[])})/*CUSTKEEP*/')

# 3. window._crm.customers after each draw: the CRM's own list (newest copy of each customer), not the side copy alone
once('customers:window._graycoCustomers,openProject:be',
     'customers:(window.__gcCustLive?window.__gcCustLive(Ot):window._graycoCustomers)/*CUSTKEEP*/,openProject:be')

open(p, 'w', encoding='utf-8').write(t)
print('patched CUSTKEEP')
