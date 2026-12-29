#!/usr/bin/env python3
"""patch NEWPHONE (12/28): a brand new phone is not an old computer.
A phone's first sign-in: 10 to 20 s later the page loaded itself again and a note saved in between was gone. The fresh-start check found no mark on the
phone ("never started clean"), took everything on it for data from before the fresh start, stopped all saving, put it aside and opened again.
Now: a phone or computer that held NO company data when the CRM was opened on it the first time, after the fresh start, only gets the mark. Nothing is
emptied and nothing opens again. A real old computer (it holds data, or it was first opened before the fresh start) does what it did.
index.html only. Idempotent. usage: python3 tools/patch_NEWPHONE.py [index.html | dir]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch NEWPHONE' in t: print('index.html: already patched'); sys.exit(0)
R = [
("function safeName(ep){ return String(ep || 'x').replace(/[^0-9A-Za-z]/g, '').slice(0, 40); }\n",
"""function safeName(ep){ return String(ep || 'x').replace(/[^0-9A-Za-z]/g, '').slice(0, 40); }
/* patch NEWPHONE: a brand new phone is not an old computer. NEW = when the CRM was opened here for the first time, with nothing of the company on it.
   Everything on it since then came from the cloud or was typed by its person: when that was after the fresh start, nothing here can be old. */
var NEW = 'gc_epoch_new', newAt = 0, newKnown = (async function(){
  try {
    if (lsGet(LOCAL) || lsGet(PEND)) return 0;
    if (+lsGet(NEW)) return (newAt = +lsGet(NEW));
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^grayco_/.test(k) && !kept(k) && String(lsGet(k) || '').length > 2) return 0; }
    var dbs = ['grayco_crm', 'grayco_master', 'grayco_crm_db'];
    if (indexedDB.databases) { try { var there = (await indexedDB.databases()).map(function(d){ return d && d.name; }); dbs = dbs.filter(function(n){ return there.indexOf(n) >= 0; }); } catch (e) {} }
    for (var n = 0; n < dbs.length; n++) {
      var d = await openExisting(dbs[n]); if (!d) continue;
      try { var sts = Array.prototype.slice.call(d.objectStoreNames);
        for (var s = 0; s < sts.length; s++) { var os = d.transaction(sts[s], 'readonly').objectStore(sts[s]), rk = req(os.getAllKeys()), rv = req(os.getAll()), keys = await rk, vals = await rv;
          if (keys.some(function(key, j){ var v = vals[j]; return !idbKept(dbs[n], sts[s], key) && v != null && v !== '' && !(Array.isArray(v) && !v.length); })) return 0; }
      } finally { try { d.close(); } catch (e) {} }
    }
    lsSet(NEW, String(Date.now())); return (newAt = +lsGet(NEW) || 0);
  } catch (e) { return 0; }
})();
function newSince(ep){ var t = Date.parse(String(ep || '')); return !!newAt && isFinite(t) && newAt > t; }   /* a fresh start later than its first day: it does hold older data */
"""),
("      if (!cloudEpoch || cloudEpoch === bootLocal) { state = 'ok'; checkedAt = Date.now(); }\n",
"""      if (cloudEpoch && !bootLocal) { await newKnown; if (state === 'stale') return state; if (!bootLocal && !lsGet(PEND) && newSince(cloudEpoch) && lsSet(LOCAL, cloudEpoch)) { bootLocal = cloudEpoch; lsDel(NEW); } }   /* patch NEWPHONE: only the mark */
      if (!cloudEpoch || cloudEpoch === bootLocal) { state = 'ok'; checkedAt = Date.now(); }
"""),
("  try {\n    if ((e.key === PEND && e.newValue) || (e.key === LOCAL && e.newValue !== bootLocal)) {\n",
"""  try {
    if (e.key === LOCAL && e.newValue && !bootLocal && state !== 'stale' && newSince(e.newValue)) { bootLocal = e.newValue; checkedAt = 0; return; }   /* patch NEWPHONE: another window of this new phone got the mark */
    if ((e.key === PEND && e.newValue) || (e.key === LOCAL && e.newValue !== bootLocal)) {
"""),
]
for a, b in R:
    if t.count(a) != 1: print('NEWPHONE: the place is not there once: ' + a[:80].strip()); sys.exit(1)
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched NEWPHONE')
