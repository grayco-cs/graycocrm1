# LSFULL (perf reports 12/1, gc_kv gc_perfrep_<device>, build r56):
#   A) the owner's / an admin's desk (Windows Chrome, 14 cores): long tasks of 14,577 / 3,602 / 2,693 / 2,204 ms on Projects and
#      2.5-3.5 s on Dashboard, each ONE task, Long Animation Frame attribution { inv: "TimerHandler:setTimeout", pos: 8520 } =
#      RESUME's timer wrapper (gc-patch-resume, the a[0] every setTimeout >= 250 ms of an untagged script goes through), so the
#      wrapper hid the real callback. Found with the offline harness (made-up live-size data: 550 jobs, 600 open sub bills):
#      the sub-invoice router (_gcAutoRouteSubInvoices, setTimeout 12 s after EVERY open, then every 90 s) matched every sub bill
#      not yet routed against every job and every sub again, each job's / sub's names re-normalised for every bill — O(open
#      sub bills x (jobs + subs)) in one task (1.2 s for 600 bills on the harness machine; the live list is bigger), and it
#      re-stamped the same guesses on every run (a whole invoice-list save each time). The invoice job finder
#      (_gcJobMatchesForInvoice: FINDJOB's orphan-PO card on Projects + assign-by-PO every minute, JOBMERGE's re-check button
#      on Projects) re-normalised the bill's text once per JOB.
#      1. the router: each job's / sub's normalised names worked out once per record (kept while its fields are the same), a bill
#         whose matching inputs and the job / sub lists are unchanged keeps its last answer, the walk yields every ~25 ms (no long
#         task), a guess already on the bill is not stamped again. Same matches, same records.
#      2. the job finder: the bill's text normalised once per bill, each job's address key / name / customer once per job record.
#   B) iPhone (iOS Safari, ~5 MB quota = ~2.5 M characters): localStorage FULL — 1,970 refused writes in ~10 minutes,
#      gc_doc_snap refused 1,930 times (FIELDLAG2's write coalescing only starts after a SUCCESSFUL write, so a refused key went
#      to the browser — and the storage guard's full scan of localStorage — on every call), gc_ta_rec "(not saved)".
#      3. big caches out of localStorage (patch LSSIDE's IndexedDB side store, now on every device for these): gcLDEL_cache,
#         gcLDEL_rs_cache, gc_doc_snap, gc_doc_seen, gc_speedlog_v1, gc_lc_seen, gc_td2_seen, gc_pm_notif_snapshot,
#         gc_pm_assign_snapshot, gc_sched_history, gc_decisions_v1 — kept in this page's memory (localStorage.getItem returns
#         it), written to IndexedDB, moved out of localStorage once at open (IndexedDB first, removed only when IndexedDB has it).
#         A read of one before IndexedDB answered (never seen on the harness: the store is read ~0.1 s into the page) keeps that
#         key in localStorage for this open, and a write made then is merged (the decisions ledger: field by field, newest wins).
#      4. a key the browser refused is not offered to it again on every write: it backs off (30 s, doubling to 10 min); meanwhile
#         the newest value is what this page reads, and it is kept in IndexedDB (gc_lsfull / held) — a person's record
#         (gc_ta_rec, gc_admin_tasks, gc_office_tasks, approvals …) survives a reload: the next open reads it back from there and
#         writes it into localStorage when there is room. Only when IndexedDB refuses too: one small note.
# Usage: python3 tools/patch_LSFULL.py   (from the repo root; each anchor must occur exactly once)
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert '__GC_PATCH_LSFULL__' not in s, 'LSFULL is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

def block(start, end, new):
    """replace from `start` (once) up to, not including, `end` (the first after it)"""
    global s
    assert s.count(start) == 1, (s.count(start), start[:80])
    i = s.index(start); j = s.index(end, i)
    s = s[:i] + new + s[j:]

# ── A1. the sub-invoice router ──────────────────────────────────────────────────────────────────────────────────────────────
once("""  function words(s){ return String(s||'').toLowerCase().split(/\\s+/).filter(function(w){return w.length>2;}); }
""", """  function words(s){ return String(s||'').toLowerCase().split(/\\s+/).filter(function(w){return w.length>2;}); }
  /* __GC_PATCH_LSFULL__ (A): a job's / sub's normalised names, worked out once per record and kept while the fields they come from
     are the same (they were worked out again for every invoice: O(open sub bills x jobs) per run) */
  var _lfPD = typeof WeakMap === 'function' ? new WeakMap() : null, _lfSD = typeof WeakMap === 'function' ? new WeakMap() : null;
  function _lfSp(v){ return String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
  function _lfPd(p){
    var sig=String(p.name)+'\\u0001'+String(p.client)+'\\u0001'+String(p.address)+'\\u0001'+String(p.autoPO)+'\\u0001'+String(p.po);
    var d=_lfPD&&_lfPD.get(p); if(d&&d.sig===sig) return d;
    d={ sig:sig, pn:norm(p.name), pc:norm(p.client||''), pa:norm(p.address||''), pp:norm(p.autoPO||p.po||''), spn:_lfSp(p.name), spc:_lfSp(p.client),
      house:/\\d{1,6}\\s+[a-z]/i.test(String(p.address||'')), wn:words(p.name).filter(function(w){ return w.length>3; }).map(norm) };
    if(_lfPD) _lfPD.set(p, d); return d;
  }
  function _lfSd(x){
    var sig=String(x.name)+'\\u0001'+String(x.company)+'\\u0001'+String(x.companyName);
    var d=_lfSD&&_lfSD.get(x); if(d&&d.sig===sig) return d;
    d={ sig:sig, sn:norm(x.name), sc:norm(x.company||x.companyName||''), wn:words(x.name).map(norm) };
    if(_lfSD) _lfSD.set(x, d); return d;
  }
""")
once("""    var bestSub=null, bestSubScore=0;
    subs.forEach(function(s){
      if(!s) return;
      var score=0;
      var sn=norm(s.name), sc=norm(s.company||s.companyName||'');
      if(sn && searchText.indexOf(sn)>-1) score+=60;
      if(sc && searchText.indexOf(sc)>-1) score+=60;
      // word overlap
      words(s.name).forEach(function(w){ if(searchText.indexOf(norm(w))>-1) score+=15; });
      // exact name field match
      if(inv.sub && norm(inv.sub)===sn) score+=100;""", """    var bestSub=null, bestSubScore=0, _lfInvSub=inv.sub?norm(inv.sub):'';
    subs.forEach(function(s){
      if(!s) return;
      var score=0;
      var _lfS=_lfSd(s), sn=_lfS.sn, sc=_lfS.sc;   /* patch LSFULL: once per sub record */
      if(sn && searchText.indexOf(sn)>-1) score+=60;
      if(sc && searchText.indexOf(sc)>-1) score+=60;
      // word overlap
      _lfS.wn.forEach(function(w){ if(searchText.indexOf(w)>-1) score+=15; });
      // exact name field match
      if(inv.sub && _lfInvSub===sn) score+=100;""")
once("""      var pn=norm(p.name), pc=norm(p.client||''), pa=norm(p.address||''), pp=norm(p.autoPO||p.po||'');""",
     """      var _lfP=_lfPd(p), pn=_lfP.pn, pc=_lfP.pc, pa=_lfP.pa, pp=_lfP.pp;   /* patch LSFULL: once per job record */""")
once("""      if(exactAddr && !/\\d{1,6}\\s+[a-z]/i.test(String(p.address||''))) exactAddr=false;""",
     """      if(exactAddr && !_lfP.house) exactAddr=false;""")
once("""      var exactName = pn && pn.length>4 && spaced.indexOf(' '+sp(p.name)+' ')>-1;""",
     """      var exactName = pn && pn.length>4 && spaced.indexOf(' '+_lfP.spn+' ')>-1;""")
once("""      if(pc && pc.length>=4 && spaced.indexOf(' '+sp(p.client)+' ')>-1){ conf+=40; signals++; }""",
     """      if(pc && pc.length>=4 && spaced.indexOf(' '+_lfP.spc+' ')>-1){ conf+=40; signals++; }""")
once("""      words(p.name).forEach(function(w){ if(w.length>3 && jobText.indexOf(norm(w))>-1) conf+=8; });""",
     """      _lfP.wn.forEach(function(w){ if(jobText.indexOf(w)>-1) conf+=8; });""")

block("""  // Auto-apply matching when a sub invoice is added without a job/sub set
  window._gcAutoRouteSubInvoices = function(){""", """  setTimeout(window._gcAutoRouteSubInvoices, 12000);""",
"""  // Auto-apply matching when a sub invoice is added without a job/sub set
  /* patch LSFULL (A): this ran 12 s after every open and every 90 s as ONE task over every sub bill not yet routed (the desk freezes
     of 2-15 s, LoAF pos 8520). Now: a bill whose matching inputs and the job / sub lists are the same as at its last look keeps its
     last answer; the walk yields every ~25 ms; a guess already on the bill is not stamped again (it rewrote the whole invoice list
     every 90 s). Same matches, same records. Console: _gcAutoRouteSubInvoices.state() */
  var _lfRT={ memo:{}, P:null, S:null, running:false, again:false, st:{ runs:0, bills:0, matched:0, reused:0, slices:0, maxSliceMs:0, lastMs:0, applied:0 } };
  var _lfNST=window.__GC_NATIVE_SETTIMEOUT__||window.setTimeout;
  function _lfInvSig(iv){ return [iv.sub, iv.desc, iv.company, iv.vendor, iv.client, iv.address, iv.po, iv.num, iv.amt, iv.amount].map(function(x){ return x==null?'':String(x); }).join('\\u0001'); }
  window._gcAutoRouteSubInvoices = function(){
    if(window.__GC_IS_TYPING__ || document.hidden) return;
    if(_lfRT.running){ _lfRT.again=true; return; }
    var invs=(window._crm&&window._crm.invoices)||[];
    var changed=[], i=0, t0=Date.now();
    _lfRT.running=true; _lfRT.st.runs++;
    function look(iv){
      if(!iv || iv.type!=='sub') return;
      if(iv._subRouted) return;
      // only auto-route if missing a job or sub link
      if(iv.pid && iv.subId) { iv._subRouted=true; return; }
      if(iv.noAutoLink && !iv.pid) return;   /* INVMATCH: unlinked by a person in the re-check */
      _lfRT.st.bills++;
      var P=(window._crm&&window._crm.projects)||[], S=(window._crm&&window._crm.subs)||[];
      if(P!==_lfRT.P || S!==_lfRT.S){ _lfRT.memo={}; _lfRT.P=P; _lfRT.S=S; }
      var sig=_lfInvSig(iv), k=String(iv.id), mm=_lfRT.memo[k], m;
      if(mm && mm.sig===sig){ m=mm.m; _lfRT.st.reused++; }
      else { m=window._gcMatchSubInvoice(iv); _lfRT.memo[k]={ sig:sig, m:m }; _lfRT.st.matched++; }
      if((m.pid && !iv.pid) || (m.subId && !iv.subId)){
        // certain match -> auto-apply. carry confidence + guess for office if not certain.
        changed.push({id:iv.id, pid:m.pid||iv.pid, subId:m.subId||iv.subId, subName:m.subName||iv.sub,
          _jobCertain:!!m.jobCertain, _jobGuess:m.jobGuess||'', _jobGuessName:m.jobGuessName||'', _jobConf:m.jobConf||0})   /* INVMATCH: the JOB confidence (it showed the sub-name score, 205) */;
      } else if(m.jobGuess || m.jobConf){
        // no certain match but we have a guess -> stamp it so office sees the suggestion + confidence
        if(iv._jobGuess===(m.jobGuess||'') && iv._jobGuessName===(m.jobGuessName||'') && iv._jobConf===(m.jobConf||0)) return;   /* patch LSFULL: already on the bill */
        changed.push({id:iv.id, _jobGuess:m.jobGuess||'', _jobGuessName:m.jobGuessName||'', _jobConf:m.jobConf||0, _guessOnly:true});
      }
    }
    function done(){
      _lfRT.running=false; _lfRT.st.lastMs=Date.now()-t0;
      if(changed.length && window._setInvoices){
        var byId={}; changed.forEach(function(c){ if(!Object.prototype.hasOwnProperty.call(byId, c.id)) byId[c.id]=c; });
        _lfRT.st.applied+=changed.length;
        window._setInvoices(function(list){
          return (list||[]).map(function(iv){
            var hit=iv&&Object.prototype.hasOwnProperty.call(byId, iv.id)?byId[iv.id]:undefined;
            if(hit){ return Object.assign({}, iv, hit._guessOnly ? { _jobGuess:hit._jobGuess, _jobGuessName:hit._jobGuessName, _jobConf:hit._jobConf } : { pid:hit.pid, subId:hit.subId, sub:hit.subName||iv.sub, _subRouted:true, _autoRouted:true, _jobCertain:hit._jobCertain, _jobGuess:hit._jobGuess, _jobGuessName:hit._jobGuessName, _jobConf:hit._jobConf }); }
            return iv;
          });
        });
        console.log('[GC] Auto-routed '+changed.length+' sub invoice(s) to job/sub.');
      }
      if(_lfRT.again){ _lfRT.again=false; _lfNST.call(window, function(){ window._gcAutoRouteSubInvoices(); }, 50); }
    }
    function step(){
      var s0=Date.now();
      try{
        while(i<invs.length){
          if(Date.now()-s0>25){ _lfRT.st.slices++; _lfRT.st.maxSliceMs=Math.max(_lfRT.st.maxSliceMs, Date.now()-s0); _lfNST.call(window, step, 0); return; }
          look(invs[i++]);
        }
      }catch(e){ try{ console.warn('[GC] sub invoice routing', e); }catch(_){} }
      _lfRT.st.maxSliceMs=Math.max(_lfRT.st.maxSliceMs, Date.now()-s0);
      done();
    }
    step();
  };
  window._gcAutoRouteSubInvoices.state=function(){ return JSON.parse(JSON.stringify(_lfRT.st)); };

""")

# ── A2. the invoice job finder: the bill's text once per bill, each job's keys once per job record ─────────────────────────
once("""window._gcJobMatchesForInvoice = function(inv, projList){
  var out={ po:[], text:[] }; if(!inv) return out;""", """/* patch LSFULL (A): a job's address key / name / customer, worked out once per job record (kept while those fields are the same) —
   they were worked out again for every invoice, and the invoice's text normalised again for every JOB */
var _lfIM = typeof WeakMap === 'function' ? new WeakMap() : null;
function _lfImPd(p){
  var addr=p.address||p.addr||p.jobAddress, nm0=nameOf(p), cl0=p.client||p.customer||'', sig=String(addr)+'\\u0001'+nm0+'\\u0001'+String(cl0);
  var d=_lfIM&&_lfIM.get(p); if(d&&d.sig===sig) return d;
  d={ sig:sig, ak:imAddrKey(addr), nm:imName(nm0), cl:imName(cl0) };
  if(_lfIM) _lfIM.set(p, d); return d;
}
window._gcJobMatchesForInvoice = function(inv, projList){
  var out={ po:[], text:[] }; if(!inv) return out;""")
once("""  var ijKeys=window._gcInvJobStreets?window._gcInvJobStreets(text):[];   /* INVJOB: the bill's own street address(es) */
  list.forEach(function(p){
    if(!imLive(p)) return;
    var how='', st=0;
    var ak=imAddrKey(p.address||p.addr||p.jobAddress);
    if(ak && text && imAddrIn(text, ak)){ how='the address '+String(p.address||'').split(',')[0]; st=3; }""",
"""  var ijKeys=window._gcInvJobStreets?window._gcInvJobStreets(text):[];   /* INVJOB: the bill's own street address(es) */
  var _lfTw=imWords(text), _lfTa=' '+_lfTw.trim().split(' ').filter(function(x){ return !IM_SUFX.test(x); }).join(' ')+' ';   /* patch LSFULL: once per bill (imAddrIn / imPhraseIn) */
  list.forEach(function(p){
    if(!imLive(p)) return;
    var how='', st=0;
    var _lfD=_lfImPd(p), ak=_lfD.ak;
    if(ak && text && _lfTa.indexOf(' '+ak+' ')>=0){ how='the address '+String(p.address||'').split(',')[0]; st=3; }""")
once("""    var nm=imName(nameOf(p));
    if(!st && nm.length>=8 && nm.split(' ').length>=2 && imPhraseIn(text, nm)){ how='the job name'; st=2; }
    var cl=imName(p.client||p.customer||'');
    if(!st && cl.length>=6 && cl.split(' ').length>=2){
      if(invClient){ if(invClient===cl){ how='the customer'; st=1; } }
      else if(imPhraseIn(text, cl)){ how='the customer named in the text'; st=1; }
    }""", """    var nm=_lfD.nm;
    if(!st && nm.length>=8 && nm.split(' ').length>=2 && _lfTw.indexOf(' '+nm+' ')>=0){ how='the job name'; st=2; }
    var cl=_lfD.cl;
    if(!st && cl.length>=6 && cl.split(' ').length>=2){
      if(invClient){ if(invClient===cl){ how='the customer'; st=1; } }
      else if(cl && _lfTw.indexOf(' '+cl+' ')>=0){ how='the customer named in the text'; st=1; }
    }""")


# ── B1. a refused key is not offered to the browser on every write; its newest value is kept (memory + IndexedDB) ─────────────
LSFULL_JS = r"""<script id="gc-patch-lsfull">
/* __GC_PATCH_LSFULL__ (B) — a full localStorage never starts a retry storm and never drops a person's record (tools/patch_LSFULL.py).
   iPhone 12/1 (iOS Safari, ~2.5 M characters allowed): 1,970 refused writes in ~10 minutes — gc_doc_snap (157 K) refused 1,930 times
   (each refusal also ran the storage guard's scan of the whole store), gc_ta_rec (the day's activity record) "(not saved)".
   Under every other localStorage layer except the storage guard (LSGUARD), so every write that reaches the browser passes here:
   1. a write the browser refuses (after LSGUARD freed what it may) marks the key: for 30 s (doubling to 10 min) its writes are not
      offered to the browser again — they fail at once the way a full store fails (the callers' own fallbacks run as before);
   2. meanwhile the NEWEST value is what this page reads (getItem), and it is kept in IndexedDB (gc_lsfull / held, with the value
      localStorage had when it was refused): the next open (or a later retry, or the moment space is freed — LSSIDE moving the big
      caches out) writes it into localStorage; a reload in between reads it back from IndexedDB. A successful write of the key ends it;
   3. only when IndexedDB refuses too (nothing kept anywhere on this device): one small note, once per tab.
   Console: __gcLsFull.state()   Off: localStorage gc_lsfull_off = '1'. */
(function(){
'use strict';
var W = window;
try {
  if (W.__gcLsFull) return;
  var SP = W.Storage && W.Storage.prototype, LS = null; try { LS = W.localStorage; } catch (e) {}
  if (!SP || !LS || typeof SP.setItem !== 'function') return;
  var iSet = SP.setItem, iGet = SP.getItem, iRem = SP.removeItem, iClr = SP.clear, NST = W.setTimeout, NSI = W.setInterval;
  try { if (iGet.call(LS, 'gc_lsfull_off') === '1') return; } catch (e) {}
  var MIN = 30000, MAX = 600000;
  var BACK = Object.create(null), HELD = Object.create(null), WAS = Object.create(null), DIRTY = Object.create(null);
  var S = { refused: 0, skipped: 0, skippedKeys: {}, retried: 0, recovered: 0, kept: 0, keptFail: 0, restored: 0, restoredKeys: [], noted: false, idb: '' };
  function quota(e){ var n = String(e && e.name || ''); return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || !!(e && (e.code === 22 || e.code === 1014)) || /quota/i.test(n + ' ' + String(e && e.message || '')); }
  function qErr(){ try { return new DOMException('localStorage is full (this key waits — it is kept in IndexedDB).', 'QuotaExceededError'); } catch (e) { var x = new Error('QuotaExceededError'); x.name = 'QuotaExceededError'; x.code = 22; return x; } }
  function sig(v){ if (v == null) return 'null'; var h = 2166136261, n = v.length; for (var i = 0; i < n; i++) { h ^= v.charCodeAt(i); h = (h * 16777619) >>> 0; } return n + ':' + h; }
  var dbp = null;
  function db(){
    if (dbp) return dbp;
    dbp = new Promise(function(res){ try { var r = W.indexedDB.open('gc_lsfull', 1); r.onupgradeneeded = function(){ try { r.result.createObjectStore('held'); } catch (e) {} }; r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ S.idb = 'open'; res(null); }; r.onblocked = function(){ S.idb = 'blocked'; res(null); }; } catch (e) { S.idb = String(e && e.name || 'none'); res(null); } });
    return dbp;
  }
  var keepT = 0;
  function keepSoon(k){ DIRTY[k] = 1; if (!keepT) keepT = NST.call(W, keepNow, 300); }
  function keepNow(){
    keepT = 0; var ks = Object.keys(DIRTY); DIRTY = Object.create(null); if (!ks.length) return;
    db().then(function(d){
      if (!d) { ks.forEach(lost); return; }
      try {
        var tx = d.transaction('held', 'readwrite'), os = tx.objectStore('held');
        ks.forEach(function(k){ if (k in HELD) os.put({ v: HELD[k], was: WAS[k] || '', at: Date.now() }, k); else os['delete'](k); });
        tx.oncomplete = function(){ ks.forEach(function(k){ if (k in HELD) S.kept++; }); };
        tx.onerror = tx.onabort = function(){ S.idb = String(tx.error && tx.error.name || 'tx'); ks.forEach(lost); };
      } catch (e) { S.idb = String(e && e.name || e); ks.forEach(lost); }
    });
  }
  function lost(k){ if (!(k in HELD)) return; S.keptFail++; note(); }
  function note(){
    if (S.noted) return; S.noted = true;
    var tries = 0;
    (function show(){
      var D = W.document; if (!D || !D.body) { if (tries++ < 60) NST.call(W, show, 2000); return; }
      try {
        var d = D.createElement('div'); d.id = 'gc-lsfull-note'; d.setAttribute('role', 'status');
        d.textContent = "This device's storage is full — a change could not be kept on this device. It stays on this screen; keep the app open until it is sent.";
        d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;margin:0 auto;max-width:480px;z-index:2147483000;background:#7c2d12;color:#fff;padding:9px 14px;border-radius:8px;font:13px Arial,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);opacity:.96;pointer-events:none';
        D.body.appendChild(d);
        NST.call(W, function(){ try { d.parentNode && d.parentNode.removeChild(d); } catch (e) {} }, 9000);
      } catch (e) {}
    })();
  }
  function backoff(k){ var b = BACK[k] || (BACK[k] = { n: 0, next: 0, at: 0 }); b.n++; b.at = Date.now(); b.next = b.at + Math.min(MAX, MIN * Math.pow(2, b.n - 1)); }
  function hold(k, v){
    if (!(k in HELD)) { var cur = null; try { cur = iGet.call(LS, k); } catch (e) {} WAS[k] = sig(cur); }
    HELD[k] = v; keepSoon(k);
  }
  function settled(k){ delete BACK[k]; if (k in HELD) { delete HELD[k]; delete WAS[k]; keepSoon(k); } }
  SP.setItem = function(k, v){
    if (this !== LS) return iSet.apply(this, arguments);
    var key = String(k), b = BACK[key];
    if (b && Date.now() < b.next) { hold(key, String(v)); S.skipped++; S.skippedKeys[key] = (S.skippedKeys[key] || 0) + 1; throw qErr(); }
    try { var r = iSet.apply(this, arguments); if (b || key in HELD) { if (b) S.recovered++; settled(key); } return r; }
    catch (e) { if (!quota(e)) throw e; S.refused++; hold(key, String(v)); backoff(key); throw e; }
  };
  SP.getItem = function(k){ if (this === LS) { var key = String(k); if (key in HELD) return HELD[key]; } return iGet.apply(this, arguments); };
  SP.removeItem = function(k){ if (this === LS) settled(String(k)); return iRem.apply(this, arguments); };
  SP.clear = function(){ if (this === LS) Object.keys(HELD).concat(Object.keys(BACK)).forEach(settled); return iClr.apply(this, arguments); };
  /* a waiting key is offered again when its time comes, or at once when space was freed */
  function retry(all){
    Object.keys(BACK).forEach(function(k){
      var b = BACK[k]; if (!all && Date.now() < b.next) return;
      if (!(k in HELD)) { delete BACK[k]; return; }
      S.retried++;
      try { iSet.call(LS, k, HELD[k]); S.recovered++; settled(k); } catch (e) { if (quota(e)) backoff(k); }
    });
  }
  NSI.call(W, function(){ try { retry(false); } catch (e) {} }, 15000);
  try { W.addEventListener('gc-lsside-ready', function(){ NST.call(W, function(){ try { retry(true); } catch (e) {} }, 0); }); } catch (e) {}
  /* what a full store refused before the last reload: read back, written when there is room */
  db().then(function(d){
    if (!d) return;
    try {
      var tx = d.transaction('held', 'readonly'), os = tx.objectStore('held'), got = [], cur = os.openCursor();
      cur.onsuccess = function(){ var c = cur.result; if (c) { if (c.value && typeof c.value.v === 'string') got.push([String(c.key), c.value]); c['continue'](); } };
      tx.oncomplete = function(){
        got.forEach(function(x){
          var k = x[0], o = x[1]; if (k in HELD) return;          /* written (and refused) again on this page already: that is newer */
          var now = null; try { now = iGet.call(LS, k); } catch (e) {}
          if (now === o.v || sig(now) !== o.was) { HELD[k] = o.v; settled(k); return; }   /* already there, or localStorage was written since */
          S.restored++; if (S.restoredKeys.length < 20) S.restoredKeys.push(k);
          try { iSet.call(LS, k, o.v); } catch (e) { HELD[k] = o.v; WAS[k] = o.was; backoff(k); }
          if (!BACK[k]) { HELD[k] = o.v; settled(k); }
        });
      };
    } catch (e) {}
  });
  try { W.addEventListener('pagehide', function(){ if (keepT) { clearTimeout(keepT); keepNow(); } }, true); } catch (e) {}
  W.__gcLsFull = {
    state: function(){ var b = {}; Object.keys(BACK).forEach(function(k){ b[k] = { n: BACK[k].n, inMs: Math.max(0, BACK[k].next - Date.now()), held: k in HELD ? HELD[k].length : 0 }; }); return Object.assign({}, S, { waiting: b, held: Object.keys(HELD) }); },
    held: function(k){ return HELD[String(k)]; }, retry: function(){ retry(true); }
  };
} catch (e) { try { console.warn('[GC] LSFULL not installed:', e && e.message || e); } catch (x) {} }
})();
</script>
"""
once("""} catch (e) { try { console.warn('[GC] LSGUARD not installed:', e && e.message || e); } catch (x) {} }
})();
</script>
""", """} catch (e) { try { console.warn('[GC] LSGUARD not installed:', e && e.message || e); } catch (x) {} }
})();
</script>
""" + LSFULL_JS)

# ── B2. LSSIDE: the big caches of every device live in IndexedDB (memory first), merged when written before IndexedDB answered ──
once("""  var LOGK = { gc_dupes_removed: 600 };   /* log keys: merged, at most N rows */
  function side(k){ k = String(k); return LOGK.hasOwnProperty(k) || (COPY.test(k) && k !== 'gc_safenet_meta'); }
  function disk(k){ return LOGK.hasOwnProperty(k) || !PHONE; }""",
"""  var LOGK = { gc_dupes_removed: 600 };   /* log keys: merged, at most N rows */
  /* patch LSFULL (B): the big caches, on EVERY device (the owner's iPhone was full: gc_doc_snap / gcLDEL_cache / gc_decisions_v1 …):
     kept here (memory + IndexedDB), never in localStorage. The rule merges a write made before IndexedDB answered with what it held,
     and — when a reader read the key before that (it got localStorage's copy, or nothing) — every write for the rest of this open;
     '' = no rule: a key read that early stays in localStorage for this open (a later open moves it). */
  var MOVE = { gcLDEL_cache: 'ldel', gcLDEL_rs_cache: 'map', gc_decisions_v1: 'ledger', gc_sched_history: 'byid', gc_td2_seen: 'map', gc_speedlog_v1: 'speed', gc_pm_notif_snapshot: '' };
  var EARLY = Object.create(null), EARLYM = Object.create(null), NOSIDE = Object.create(null);
  function side(k){ k = String(k); if (NOSIDE[k]) return false; return LOGK.hasOwnProperty(k) || MOVE.hasOwnProperty(k) || (COPY.test(k) && k !== 'gc_safenet_meta'); }
  function disk(k){ return LOGK.hasOwnProperty(k) || MOVE.hasOwnProperty(k) || !PHONE; }
  function jo(t){ try { var v = JSON.parse(t); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
  function tsx(v){ var t = Date.parse(v == null ? '' : String(v)); return isFinite(t) ? t : 0; }
  /* base = the older copy, add = the newer write (text); a union — nothing either one holds is dropped */
  function mergeMove(k, base, add){
    var how = MOVE[k]; if (!how || base == null) return add; if (add == null) return base;
    var a = jo(base), b = jo(add); if (!a || !b) return add;
    try {
      var out;
      if (how === 'map') { out = Object.assign({}, a); Object.keys(b).forEach(function(x){ var u = out[x], v = b[x]; out[x] = (u != null && v != null && typeof u !== 'object' && typeof v !== 'object' && typeof u === typeof v) ? (v >= u ? v : u) : v; }); }
      else if (how === 'ldel') {
        out = Object.assign({}, a, b);
        ['leads', 'rs'].forEach(function(f){ var A = a[f] && typeof a[f] === 'object' ? a[f] : {}, B = b[f] && typeof b[f] === 'object' ? b[f] : {}, o = Object.assign({}, A);
          Object.keys(B).forEach(function(id){ var x = o[id], y = B[id]; if (!x || !y) { o[id] = y || x; return; }
            var tx = Math.max(tsx(x.deletedAt), tsx(x.restoredAt), tsx(x.at)), ty = Math.max(tsx(y.deletedAt), tsx(y.restoredAt), tsx(y.at)); o[id] = ty >= tx ? y : x; });
          out[f] = o; });
      }
      else if (how === 'ledger') {
        var da = a.d && typeof a.d === 'object' ? a.d : {}, db2 = b.d && typeof b.d === 'object' ? b.d : {}, d = JSON.parse(JSON.stringify(da));
        Object.keys(db2).forEach(function(L){ var SL = db2[L]; if (!SL || typeof SL !== 'object') return; var DL2 = d[L] = d[L] || {};
          Object.keys(SL).forEach(function(id){ var SR = SL[id]; if (!SR || typeof SR !== 'object') return; var DR = DL2[id] = DL2[id] || {};
            Object.keys(SR).forEach(function(f){ var e = SR[f], c = DR[f]; if (!e || typeof e !== 'object') return; if (!c) { DR[f] = e; return; }
              var pe = e.src !== 'fix', pc = c.src !== 'fix'; if (pe !== pc) { if (pe) DR[f] = e; return; } if (String(e.at || '') >= String(c.at || '')) DR[f] = e; }); }); });
        out = Object.assign({}, a, b, { d: d, dirty: !!(a.dirty || b.dirty) });
      }
      else if (how === 'byid') {
        if (!Array.isArray(a) || !Array.isArray(b)) return add;
        var have = {}; b.forEach(function(x){ if (x && x.id != null) have[String(x.id)] = 1; });
        out = a.filter(function(x){ return x && x.id != null && !have[String(x.id)]; }).concat(b);
      }
      else if (how === 'speed') {
        var la = Array.isArray(a.log) ? a.log : [], lb = Array.isArray(b.log) ? b.log : [], seen = {}, lg = [];
        la.concat(lb).forEach(function(x){ var j = JSON.stringify(x); if (seen[j]) return; seen[j] = 1; lg.push(x); });
        lg.sort(function(x, y){ return (+(x && x.at) || 0) - (+(y && y.at) || 0); });
        out = Object.assign({}, a, b, { log: lg.slice(-Math.max(la.length, lb.length, 200)) });
      }
      else return add;
      S.merged++; return JSON.stringify(out);
    } catch (e) { return add; }
  }""")
once("""  SP.getItem = function(k){
    if (this === LS && side(k) && !failed) { var ks = String(k); if (MEM[ks] !== undefined) return MEM[ks]; if (PRE[ks] !== undefined) return PRE[ks]; }
    return pGet.apply(this, arguments);
  };""", """  SP.getItem = function(k){
    if (this === LS && side(k) && !failed) { var ks = String(k); if (MEM[ks] !== undefined) return MEM[ks]; if (PRE[ks] !== undefined) return PRE[ks]; if (!ready && MOVE.hasOwnProperty(ks)) EARLY[ks] = 1; }   /* patch LSFULL: read before IndexedDB answered */
    return pGet.apply(this, arguments);
  };""")
once("""    if (!ready && disk(ks)) { PRE[ks] = vs; return; }   /* merged once IndexedDB has been read */
    MEM[ks] = vs; if (disk(ks)) mark(ks); else S.memOnly++;""", """    if (!ready && disk(ks)) { PRE[ks] = vs; return; }   /* merged once IndexedDB has been read */
    if (EARLYM[ks] && MEM[ks] != null) vs = mergeMove(ks, MEM[ks], vs);   /* patch LSFULL: its reader started from a partial copy */
    MEM[ks] = vs; if (disk(ks)) mark(ks); else S.memOnly++;""")
once("""    Object.keys(got).forEach(function(k){ if (!side(k) || !disk(k)) return; /* a phone's moved copies stay an archive (never read back stale) */ if (MEM[k] === undefined) { MEM[k] = got[k]; S.loaded++; S.loadedChars += got[k].length; } });
    /* writes made before IndexedDB was read: the log is merged, a copy is simply the newer one */
    Object.keys(PRE).forEach(function(k){ var v = PRE[k]; MEM[k] = v == null ? null : (LOGK.hasOwnProperty(k) ? mergeLog(k, MEM[k] != null ? MEM[k] : pGet.call(LS, k), v) : v); DIRTY[k] = 1; });""",
"""    /* patch LSFULL: a big cache read before IndexedDB answered: with a merge rule its writes are merged for this open; without one it
       stays in localStorage for this open (what the reader read is what it writes back) */
    Object.keys(EARLY).forEach(function(k){
      S.early = (S.early || 0) + 1;
      if (MOVE[k]) { EARLYM[k] = 1; return; }
      NOSIDE[k] = 1; delete MEM[k];
      var lv = null; try { lv = pGet.call(LS, k); } catch (e) {}
      var v = PRE[k] !== undefined ? PRE[k] : (lv != null ? lv : got[k]); delete PRE[k];
      if (v === null) { try { pRem.call(LS, k); } catch (e) {} } else if (v != null && v !== lv) { try { pSet.call(LS, k, v); } catch (e) {} }
    });
    Object.keys(got).forEach(function(k){ if (!side(k) || !disk(k)) return; /* a phone's moved copies stay an archive (never read back stale) */ if (MEM[k] === undefined) { MEM[k] = got[k]; S.loaded++; S.loadedChars += got[k].length; } });
    /* writes made before IndexedDB was read: the log is merged, a copy is simply the newer one (LSFULL: a big cache by its rule) */
    Object.keys(PRE).forEach(function(k){ var v = PRE[k]; MEM[k] = v == null ? null : (LOGK.hasOwnProperty(k) ? mergeLog(k, MEM[k] != null ? MEM[k] : pGet.call(LS, k), v) : MOVE[k] ? mergeMove(k, MEM[k] != null ? MEM[k] : pGet.call(LS, k), v) : v); DIRTY[k] = 1; });""")
once("""      if (LOGK.hasOwnProperty(k)) MEM[k] = MEM[k] != null ? mergeLog(k, MEM[k], v) : v;
      else if (MEM[k] === undefined || DIRTY[k] !== 1) MEM[k] = v;    /* localStorage holds the newest copy unless this page just wrote one */""",
"""      if (LOGK.hasOwnProperty(k)) MEM[k] = MEM[k] != null ? mergeLog(k, MEM[k], v) : v;
      else if (MOVE[k] && MEM[k] != null && v !== MEM[k]) MEM[k] = DIRTY[k] === 1 ? MEM[k] : mergeMove(k, MEM[k], v);   /* patch LSFULL: both kept (a written one already merged the stored copy) */
      else if (MEM[k] === undefined || DIRTY[k] !== 1) MEM[k] = v;    /* localStorage holds the newest copy unless this page just wrote one */""")
once("""    ready = true; S.ready = true; S.readyMs = Date.now() - t0;
    if (!put.length) {""", """    ready = true; S.ready = true; S.readyMs = Date.now() - t0;
    try { W.dispatchEvent(new CustomEvent('gc-lsside-ready', { detail: { early: Object.keys(EARLYM), kept: Object.keys(NOSIDE) } })); } catch (e) {}   /* patch LSFULL */
    if (!put.length) {""")
once("""    tx.oncomplete = function(){ put.forEach(function(p){ try { pRem.call(LS, p[0]); S.moved++; S.movedChars += p[1]; } catch (e) {} }); };""",
     """    tx.oncomplete = function(){ put.forEach(function(p){ try { pRem.call(LS, p[0]); S.moved++; S.movedChars += p[1]; } catch (e) {} }); try { W.dispatchEvent(new CustomEvent('gc-lsside-ready', { detail: { early: [], kept: [], moved: put.length } })); } catch (e) {} };   /* patch LSFULL: space freed */""")

# ── B3. the readers that read a big cache at load: take in what IndexedDB held when it answered after them ──────────────────
once("""var RSD = jparse(lsGet('gcLDEL_rs_cache'), null) || {};""", """var RSD = jparse(lsGet('gcLDEL_rs_cache'), null) || {};
/* patch LSFULL: the cache lives in IndexedDB (LSSIDE); read before it answered, the deletes it held are taken in when it does */
try { W.addEventListener('gc-lsside-ready', function(e){ try { var ea = (e && e.detail && e.detail.early) || []; if (ea.indexOf('gcLDEL_cache') < 0 && ea.indexOf('gcLDEL_rs_cache') < 0) return;
  var v = jparse(lsGet('gcLDEL_cache'), null), r = jparse(lsGet('gcLDEL_rs_cache'), null), n = 0;
  if (v && typeof v === 'object') { n += mergeMap(T.leads, v.leads); n += mergeMap(T.rs, v.rs); }
  if (r && typeof r === 'object') Object.keys(r).forEach(function(k){ if (!(k in RSD)) { RSD[k] = r[k]; n++; } });
  if (n) saveLocal(); } catch (x) {} }); } catch (e) {}""")
once("""(function load(){ var v = jparse(lsGet(LSK), null); if (isObj(v) && isObj(v.d)) { DL = v.d; DIRTY = !!v.dirty; } })();""",
     """(function load(){ var v = jparse(lsGet(LSK), null); if (isObj(v) && isObj(v.d)) { DL = v.d; DIRTY = !!v.dirty; } })();
/* patch LSFULL: the ledger lives in IndexedDB (LSSIDE); read before it answered, its decisions are taken in when it does */
try { W.addEventListener('gc-lsside-ready', function(e){ try { if (((e && e.detail && e.detail.early) || []).indexOf(LSK) < 0) return; var v = jparse(lsGet(LSK), null);
  if (isObj(v) && isObj(v.d) && mergeInto(DL, v.d)) { if (v.dirty) DIRTY = true; saveLocal(); } } catch (x) {} }); } catch (e) {}""")

# ── B4. the documents' fingerprints and stamps: IndexedDB only (they have their own IndexedDB copies already) ───────────────
once("""function _saveDocSeen(){
  try{ localStorage.setItem('gc_doc_seen', JSON.stringify(_docSeen)); }catch(e){}""", """function _saveDocSeen(){
  /* patch LSFULL: IndexedDB only (gc_doc_seen_idb below) — a full localStorage refused this on every document */""")
once("""function _saveDocSnap(){
  try{ localStorage.setItem('gc_doc_snap', JSON.stringify(_docSnap)); }catch(e){}""", """function _saveDocSnap(){
  /* patch LSFULL: IndexedDB only (gc_doc_snap_idb below) — the owner's iPhone refused this 1,930 times in 10 minutes (157 K each) */""")
once("""try{ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ try{ _docSeenIdb = Promise.resolve(idbGet('gc_doc_seen_idb')).then(function(v){ if(v && typeof v === 'object') Object.keys(v).forEach(function(k){ if(_docSeen[k] == null) _docSeen[k] = v[k]; }); }, function(){}); }catch(e){} }, 0); }catch(e){}""",
     """try{ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ try{ _docSeenIdb = Promise.resolve(idbGet('gc_doc_seen_idb')).then(function(v){ if(v && typeof v === 'object') Object.keys(v).forEach(function(k){ if(_docSeen[k] == null) _docSeen[k] = v[k]; }); _gcLfDocMove('gc_doc_seen', 'gc_doc_seen_idb', _docSeen); }, function(){}); }catch(e){} }, 0); }catch(e){}
/* patch LSFULL: the old localStorage copy goes once IndexedDB holds everything it had (read back to check) */
function _gcLfDocMove(lsKey, idbKey, mem){
  try{ if(localStorage.getItem(lsKey) == null) return; var n = Object.keys(mem).length;
    Promise.resolve(idbSet(idbKey, mem)).then(function(){ return idbGet(idbKey); }).then(function(v){ if(v && typeof v === 'object' && Object.keys(v).length >= n){ try{ localStorage.removeItem(lsKey); }catch(e){} } }, function(){});
  }catch(e){}
}""")
once("""try{ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ try{ idbGet('gc_doc_snap_idb').then(function(v){ if(v && typeof v === 'object') Object.keys(v).forEach(function(k){ if(_docSnap[k] == null) _docSnap[k] = v[k]; }); }); }catch(e){} }, 0); }catch(e){}""",
     """try{ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ try{ idbGet('gc_doc_snap_idb').then(function(v){ if(v && typeof v === 'object') Object.keys(v).forEach(function(k){ if(_docSnap[k] == null) _docSnap[k] = v[k]; }); _gcLfDocMove('gc_doc_snap', 'gc_doc_snap_idb', _docSnap); }); }catch(e){} }, 0); }catch(e){}""")

open(p, 'w', encoding='utf-8').write(s)
print('LSFULL applied')
