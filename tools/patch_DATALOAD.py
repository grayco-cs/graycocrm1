#!/usr/bin/env python3
"""patch DATALOAD (owner 12/23: "we shouldn't be loading 122 mb ever, especially redownloading things 77 times; we should have a
safeguard for that"). Measured with tools/tests/test_DATALOAD.mjs (a made-up office-sized cloud).
  1. STORECUT keeps the big lists by key, not by address (tools/dataload_block.js): a version that is on this page is not downloaded
     again by any reader; what the live feed brought counts too; downloads are counted, with a cap for the background pulls.
  2. The cross-browser pull asks for the lists it uses (and first for their stamps). It asked for EVERY row that changed anywhere —
     server bookkeeping included — threw most of it away, and when this browser's storage was full (its place could not be saved)
     it read the whole database again at every tab change.
Usage: python3 tools/patch_DATALOAD.py [index.html]   A second run says "already patched"."""
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
HERE = os.path.dirname(os.path.abspath(__file__))
t = open(P, encoding='utf-8', newline='').read()
if 'patch DATALOAD' in t: print('already patched'); sys.exit(0)
def rep(a, b, n=1):
    global t
    c = t.count(a)
    if c != n: print('NOT FOUND exactly %d× (%d): %s' % (n, c, a[:90])); sys.exit(1)
    t = t.replace(a, b)
block = open(os.path.join(HERE, 'dataload_block.js'), encoding='utf-8').read()
A = '/* ── 3. a big row is downloaded again only when it changed ─────────────────────────────\n'
B = 'function shareRead(input, init, u){\n'
i, j = t.index(A), t.index(B); assert t.count(A) == 1 and t.count(B) == 1 and i < j
t = t[:i] + block + t[j:]
rep("  var vr = kvOf(u) && valueRead(u) && !hdr(input, init, 'Range');\n  p = (vr ? valueFetch(input, init, u, id) : NET(input, init)).then(function(r){",
    "  var vr = kvOf(u) && !hdr(input, init, 'Range') && !/pgrst/.test(hdr(input, init, 'Accept')) && valueRead(u);\n  p = (vr ? valueFetch(input, init, u) : NET(input, init)).then(function(r){")
rep("hiddenFor: S.hiddenSince ? Date.now() - S.hiddenSince : 0 }; },",
    "hiddenFor: S.hiddenSince ? Date.now() - S.hiddenSince : 0, meter: W._gcStoreCut.meter() }; },\n"
    "  /* patch DATALOAD: the count of full downloads; slow(key): over the cap, a background pull leaves this list for later; learn(): a row the live feed brought */\n"
    "  meter: function(){ var h = mHour(''); return { downloads: M.n, mbThisPage: Math.round(M.total / 1e4) / 100, mbLastHour: Math.round(h.mb * 100) / 100, slowed: M.slowed, reported: M.told, waited: S.waited || 0, fromDisk: S.fromDisk || 0, top: Object.keys(M.by).sort(function(a, b){ return M.by[b] - M.by[a]; }).slice(0, 8).map(function(k){ return k + ' ' + M.by[k]; }) }; },\n"
    "  slow: mSlow,\n"
    "  learn: function(k, v, at, n){ try { if (k && at && v !== undefined && n >= VC_MIN) vcPut(String(k), at, null, v, n); } catch (e) {} },\n"
    "  caps: function(n, mb){ if (n) CAP_N = n; if (mb) CAP_MB = mb; return [CAP_N, CAP_MB]; },")
rep("W.__gcDL = W.__gcDL || {}; ", "")
rep("  return NET(req, init).then(function(r){\n    if (!r || !r.ok) return r;\n    return r.clone().json().then(function(rows){", "  return valueFetch(req, init, u2).then(function(r){   /* patch DATALOAD: the kept estimates serve this too */\n    if (!r || !r.ok) return r;\n    return r.clone().json().then(function(rows){")
# the live feed's rows count as downloaded
rep("if ('value' in rec && d.length <= SP_MAXLEN) SP_KNOWN[rec.key] = { v: rec.value, s: undefined, at: now() };",
    "if ('value' in rec && window._gcStoreCut && window._gcStoreCut.learn) window._gcStoreCut.learn(rec.key, rec.value, rec.updated_at, d.length); /* patch DATALOAD */ if ('value' in rec && d.length <= SP_MAXLEN) SP_KNOWN[rec.key] = { v: rec.value, s: undefined, at: now() };")
# the main pull: over the cap a list waits its minute (it stays "changed", so the next pull takes it)
rep("    if(!__gcJobsPulledAt && !_changed.some(function(h){ return h && h.key === 'projects'; })) __gcJobsPulledAt = Date.now();",
    "    try{ var _scD = window._gcStoreCut; if(_scD && _scD.slow && __gcPullDoneN) _changed = _changed.filter(function(h){ return !_scD.slow(h.key); }); }catch(_dl){}   /* patch DATALOAD: the hourly cap */\n"
    "    if(!__gcJobsPulledAt && !_changed.some(function(h){ return h && h.key === 'projects'; })) __gcJobsPulledAt = Date.now();")
# the cross-browser pull: only its own lists, the stamps first
rep("""      var _since = 0;
      try{ _since = localStorage.getItem('gc_lastPullTs') || ''; }catch(e){}
      var _url;
      if(_since){
        _url = cr.u+'/rest/v1/gc_kv?select=key,value,updated_at&updated_at=gt.'+encodeURIComponent(_since)+'';
      } else {
        // First run: full pull to seed local data, then incremental after.
        _url = cr.u+'/rest/v1/gc_kv?select=key,value,updated_at';
      }
      var r=await fetch(_url,{headers:hdr(cr.k)});""",
"""      var _since = 0;
      try{ _since = localStorage.getItem('gc_lastPullTs') || ''; }catch(e){}
      if(_sinceMem > String(_since||'')) _since = _sinceMem;   /* patch DATALOAD: this browser's storage may be full — the place is also kept in memory */
      /* patch DATALOAD: only the lists this pull uses (it asked for every row that changed anywhere and threw the rest away), their
         time stamps first; a list this page already has in that version is not downloaded again (STORECUT) */
      var _mine = CORE.filter(function(k){ return (k!=='projectDocs' || window.__GC_FILES__) && !(window._gcPullSkip && window._gcPullSkip(k)); });
      var _url = cr.u+'/rest/v1/gc_kv?select=key,updated_at&key=in.('+_mine.map(function(k){ return '"'+k+'"'; }).join(',')+')';
      var _urlAll = _url;
      if(_since) _url += '&updated_at=gt.'+encodeURIComponent(_since);
      var r=await fetch(_url,{headers:hdr(cr.k)});""")
rep("""          r = await fetch(cr.u+'/rest/v1/gc_kv?select=key,value,updated_at', {headers:hdr(cr.k)});
        }
        if(!r.ok){ _busy=false; return; }""",
"""          _sinceMem = ''; r = await fetch(_urlAll, {headers:hdr(cr.k)});
        }
        if(!r.ok){ _busy=false; return; }""")
rep("""      // Advance our watermark to the newest updated_at we saw.
      try{
        if(Array.isArray(rows) && rows.length){""",
"""      /* patch DATALOAD: now the changed lists themselves, one at a time. One that did not come (or waits for its minute over the hourly
         cap) keeps our place where it was, so it is asked for again next time — nothing is skipped */
      var _late = false;
      if(Array.isArray(rows)){
        var _heads = rows; rows = [];
        for(var _hi=0; _hi<_heads.length; _hi++){
          var _hk = String(_heads[_hi] && _heads[_hi].key || ''); if(CORE.indexOf(_hk) < 0 || _doneAt[_hk] === _heads[_hi].updated_at) continue;   /* this very version was laid in already */
          try{
            if(window._gcStoreCut && window._gcStoreCut.slow && window._gcStoreCut.slow(_hk)){ _late = true; continue; }
            var _hr = await fetch(cr.u+'/rest/v1/gc_kv?select=key,value,updated_at&key=eq.'+encodeURIComponent(_hk), {headers:hdr(cr.k)});
            if(!_hr.ok){ _late = true; continue; }
            var _hj = await _hr.json(); if(!Array.isArray(_hj)){ _late = true; continue; }
            if(_hj[0]){ rows.push({ key:_hk, value:_hj[0].value, updated_at:_heads[_hi].updated_at }); _doneAt[_hk] = _heads[_hi].updated_at; }   /* the stamp seen first: a save in between is asked for again */
          }catch(_he){ _late = true; }
        }
      }
      // Advance our watermark to the newest updated_at we saw.
      try{
        if(_late){ /* our place stays */ }
        else if(Array.isArray(rows) && rows.length){""")
rep("          if(maxTs) localStorage.setItem('gc_lastPullTs', maxTs);\n        } else if(!_since){\n",
    "          if(maxTs){ _sinceMem = maxTs; localStorage.setItem('gc_lastPullTs', maxTs); }\n        } else if(!_since){\n")
rep("  var _busy=false, _lastPush={};\n\n  // PUSH: upload any list that changed locally", "  var _busy=false, _lastPush={}, _sinceMem='', _doneAt={};   /* patch DATALOAD */\n\n  // PUSH: upload any list that changed locally")
# a quiet way to report (counts only)
rep("    queue: function(){ return Object.keys(Q).map(", "    add: function(it){ add(it); },   /* patch DATALOAD: a page's own finding (counts only, scrubbed like every other) */\n    queue: function(){ return Object.keys(Q).map(")
# the shared job-list read under this layer (tools/fieldsimple_net.js, word for word): a question for the list's time stamp stays one — it was
# turned into a download of the whole job list; and it is asked anew each time (never the 2 s old answer)
FS = os.path.join(HERE, 'fieldsimple_net.js'); fs = open(FS, encoding='utf-8', newline='').read()
for a, b in (("return ['key', 'value', 'updated_at'].indexOf(c) < 0; })) return null;\n", "return ['key', 'value', 'updated_at'].indexOf(c) < 0; }) || cols.indexOf('value') < 0) return null;   /* patch DATALOAD: the stamp alone is never the whole list */\n"),
             ("  var cn = canonProjects(u, o), url = cn ? cn.url : u;\n", "  if (/[?&]select=(key%2C|key,)?updated_at(&|$)/.test(u)) return go(u, o);   /* patch DATALOAD: a time stamp is asked anew each time */\n  var cn = canonProjects(u, o), url = cn ? cn.url : u;\n")):
    rep(a, b)
    if b not in fs: assert fs.count(a) == 1; fs = fs.replace(a, b)
open(FS, 'w', encoding='utf-8', newline='').write(fs)
open(P, 'w', encoding='utf-8', newline='').write(t)
print('patched: DATALOAD')
