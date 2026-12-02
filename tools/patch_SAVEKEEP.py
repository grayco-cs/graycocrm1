#!/usr/bin/env python3
"""Idempotent patch SAVEKEEP: a save the office database refuses is never lost silently (owner 12/2, found while doing
FIELDQUIET: "when a schedule cloud write is refused ... the save is lost silently and the ⚠ can't know about it").

What swallowed a refusal (every list the CRM syncs -- schedule, jobs + job notes (projects), photo / document meta
(projectDocs), receipts (expenses), leads, estimates -- goes up through the same two helpers):
 a. the sync's upload (_gcPushAll -> sbWrite -> _gcsvFail): a 401 / 403 / 404 / 413 answer ("not allowed" -- RLS -- or too big)
    RETURNED before anything was recorded ("retrying cannot help"). Nothing marked the list unsent: no retry, no "not sent"
    pill on the desk, no Field ⚠, and the next pass skipped the list (it was not written again) -- the save stayed on that one
    device for good, with every screen saying all was sent.
 b. window._supaUpsert's shrink guard: when the cloud read / merged write failed, .catch() answered {blocked:true}, and the
    save queue (SYNCQ toCloud) treats {blocked:true} as "the cloud kept its copy" = sent -> the queued save was DROPPED.
 c. the save queue (SYNCQ) for lists outside the sync (job messages, office to-dos ...): a refused write stayed in the queue
    but was re-sent every 5 s forever (no back-off, no end) and the screens only said "retrying".
 d. GrayCo Field's schedule save writes the list straight to the cloud too (_supaUpsertNow) and ignored the answer.

Fix:
 1. A refused upload is recorded like any failed one (kept on the device, "waiting": the desk's amber pill, the Field ⚠ after
    its 2 minutes) and tried again with the back-off the sync already had (8 s, 16 s, then 30 s), no new timers.
 2. After a few refusals in a row (4; window.__gcSaveKeepMax for tests) that list is no longer tried by itself: it stays on the
    device, archived (IndexedDB gc_savekeep_archive -- appended, never purged), and reported ONCE to 🆘 Problem reports
    (the admins / office are told by the staff notice). The Field ⚠ card says what and why in plain words ("Schedule — Not
    allowed to save this — the office has been told") with "Try again" (one more try) and "Send to office" (a 🆘 report
    with what was typed). The desk shows the same in its existing amber pill (two small buttons in it, no popup).
 3. What is waiting survives a reload (localStorage gc_savekeep_v1 for the synced lists; the queue's own IndexedDB for the
    rest); the reported / stopped marks too (a reload never re-reports or restarts the loop).
 4. Any write of that list that the database takes (the Field's direct write, the queue, a later push) clears it.
 5. The shrink guard's failed .catch() is now {blocked:true, failed:true, ok:false}: the queue keeps the save.
 6. The schedule de-dupe sweep (_gcSchedSweep) wrote the list straight to the cloud at an open (answer ignored): not while that
    list is stopped -- it waits for "Try again" like every other write of it.
 7. GrayCo Field's guard (every phone) held the automatic 🆘 report (no tap just before it -> an empty 201, read back as missing,
    parked in the report's own outbox): gc_problem_ rows are the device's own (append-only, merged, read back) and go up.
 Not changed: the guard's empty 201 for a shared list no person changed is by design (FIELDGUARD); a person's save marks its
 list and is sent (and now kept / retried / reported as above) until the database answers OK.
Console: _gcSaveKeep.list(), .retry(), .send(), .archive()
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* SAVEKEEP: a refused save is kept'
if MARK in src:
    print('SAVEKEEP already applied'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor found %d times' % n, old[:140])
    src = src.replace(old, new)

# ── b. window._supaUpsert (the raw write): a failed shrink-guard write is not "kept by the cloud"; every answer is seen ──
rep("""                  }).catch(function(){ return Promise.resolve({blocked:true}); });""",
    """                  }).then(function(_skR){ try{ if(window._gcSaveKeep && _skR && typeof _skR.status === 'number') window._gcSaveKeep.saw(key, _skR.status, _skR.ok); }catch(_se){} return _skR; })
                  .catch(function(){ return Promise.resolve({blocked:true, failed:true, ok:false, status:0}); });   /* SAVEKEEP: it was NOT sent (the save queue read {blocked:true} as sent and dropped it) */""")
rep("""    return fetch(u.replace(/\\/$/,"")+"/rest/v1/gc_kv?on_conflict=key",{method:"POST",headers:{"apikey":k,"Authorization":"Bearer "+k,"Content-Type":"application/json","Prefer":"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({key:key,value:value,updated_at:new Date().toISOString()})});
  }catch(e){return Promise.reject(e);}
};
window._confirmEntry""",
    """    var _skP = fetch(u.replace(/\\/$/,"")+"/rest/v1/gc_kv?on_conflict=key",{method:"POST",headers:{"apikey":k,"Authorization":"Bearer "+k,"Content-Type":"application/json","Prefer":"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({key:key,value:value,updated_at:new Date().toISOString()})});
    try{ _skP.then(function(r){ try{ if(window._gcSaveKeep && r) window._gcSaveKeep.saw(key, r.status, r.ok); }catch(_se){} }, function(){}); }catch(_se){}   /* SAVEKEEP: a direct write (GrayCo Field's schedule save) that is refused is known */
    return _skP;
  }catch(e){return Promise.reject(e);}
};
window._confirmEntry""")

# ── a. the sync's upload: a refusal is recorded, retried with the back-off, stopped after a few, kept, reported once ──
OLD_FAIL = """var _gcsvBad = {}, _gcsvT = null;
function _gcsvOk(k){ if(_gcsvBad[k]){ delete _gcsvBad[k]; try{ console.log('[GC Sync] "'+k+'" reached the cloud after '+'a failed try.'); }catch(e){} } }
function _gcsvFail(k, why){
  var st = 0; try{ st = sbWrite.lastStatus || 0; }catch(e){}
  if(st === 401 || st === 403 || st === 404 || st === 413){ return; }     /* refused for good (not allowed / too big): retrying cannot help */
  _gcsvBad[k] = { at: Date.now(), why: String(why || ''), status: st, tries: ((_gcsvBad[k] || {}).tries || 0) + 1 };
  try{ if(_spWritten) _spWritten[k] = 1; }catch(e){}
  if(!_gcsvT){
    var n = 0; try{ Object.keys(_gcsvBad).forEach(function(x){ n = Math.max(n, _gcsvBad[x].tries); }); }catch(e){}
    var ms = Math.min(30000, 8000 * Math.pow(2, Math.max(0, n - 1)));   /* 8 s, 16 s, then every 30 s */
    _gcsvT = (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ _gcsvT = null; try{ if(Object.keys(_gcsvBad).length && window._gcPushAll) window._gcPushAll(); }catch(e){} }, ms);
  }
}
"""
NEW_FAIL = MARK + r""" on this device, never dropped (owner 12/2). A 401 / 403 / 404 / 413 answer (not allowed -- RLS --
   or too big) used to RETURN here before anything was recorded: no retry, no "not sent", the next pass skipped the list -- the
   save stayed on this one device with every screen saying all was sent. Now it is "waiting" like any failed upload, tried
   again with this back-off; after a few refusals in a row (_skMax) it is not tried by itself any more: kept here, archived,
   reported once to 🆘 Problem reports; "Try again" / "Send to office" on the Field ⚠ card and the desk's amber pill. */
var _gcsvBad = {}, _gcsvT = null;
var _SKK = 'gc_savekeep_v1', _skSent = {};
function _skMax(){ var v = +window.__gcSaveKeepMax; return v > 0 ? Math.floor(v) : 4; }
function _skRefusedSt(st){ st = +st; return st === 401 || st === 403 || st === 404 || st === 413; }
function _skWait(n){ return Math.min(30000, 8000 * Math.pow(2, Math.max(0, n - 1))); }   /* the sync's back-off: 8 s, 16 s, then every 30 s */
function _skSave(){ try{ localStorage.setItem(_SKK, JSON.stringify({ bad: _gcsvBad, sent: _skSent })); }catch(e){} }
function _skDev(){ return /iPhone|iPad|Android/i.test(navigator.userAgent || '') || (window.innerWidth || 999) < 600 ? 'phone' : 'computer'; }
var _SK_LBL = { schedule: 'Schedule', projects: 'Jobs and job notes', projectDocs: 'Photos and documents', expenses: 'Receipts and expenses', leads: 'Leads', estimates: 'Estimates', __est__gc_ests_v2: 'Estimates', invs: 'Invoices', customers: 'Customers', subs: 'Subs', vendors: 'Vendors', punch: 'Punch list', timesheets: 'Time sheets', logs: 'Daily logs', gc_job_messages: 'Job messages', gc_office_tasks: 'Office to-dos', changeOrders: 'Change orders', cos: 'Change orders', inspections: 'Inspections' };
function _skLabel(k){ k = String(k || ''); return _SK_LBL[k] || (/^gc_timeclock_/.test(k) ? 'Time clock' : k.replace(/^gc_/, '').replace(/_/g, ' ')); }
function _skWords(x){
  var st = +(x.refused || x.status || 0), dv = _skDev();
  if(x.refused){
    if(st === 413) return x.stopped ? 'Too big to send — ' + (x.reported ? 'the office has been told' : 'telling the office') : 'Too big to send — trying again';
    if(x.stopped) return 'Not allowed to save this — ' + (x.reported ? 'the office has been told' : 'telling the office');
    return 'The office database refused it (not allowed) — trying again';
  }
  if(navigator.onLine === false) return 'No connection — it sends by itself when the ' + dv + ' is back online';
  if(st >= 500 || st === 429) return 'The office database is busy — it keeps trying';
  return 'The office database did not answer — it keeps trying';
}
function _skX(k, e, src){ return { key: k, label: _skLabel(k), status: +(e.status || 0), refused: +(e.refused || 0), stopped: !!e.stopped, reported: !!e.reported, sent: !!_skSent[k], tries: +(e.rtries || e.tries || 0), since: e.since || e.at || 0, words: _skWords(e), src: src || 'sync' }; }
/* the records of the list saved since the trouble began (what the person typed) */
function _skRecLabel(r){ var t = String(r.title || r.name || r.text || r.desc || r.description || r.note || r.id || '').replace(/\s+/g, ' ').trim().slice(0, 60); var d = String(r.date || r.start || '').slice(0, 10); return d ? t + ' (' + d + ')' : t; }
function _skRecs(k, since, v){
  return Promise.resolve(v !== undefined ? v : (window.idbGet ? window.idbGet(k) : null)).then(function(L){
    if(typeof L === 'string'){ try{ L = JSON.parse(L); }catch(e){ L = null; } }
    if(!Array.isArray(L)) return [];
    var cut = new Date((+since || Date.now()) - 15 * 60000).toISOString(), st = function(r){ return String(r.updatedAt || r.savedAt || r.at || r.createdAt || ''); };
    return L.filter(function(r){ return r && typeof r === 'object' && st(r) >= cut; }).sort(function(a, b){ return st(b) > st(a) ? 1 : -1; }).slice(0, 20).map(function(r){ return { label: _skRecLabel(r), rec: r }; });
  }, function(){ return []; });
}
/* archived on this device when it stops (appended, never purged) */
function _skArchive(x, recs){
  try{
    if(!window.idbGet || !window.idbSet) return;
    Promise.resolve(window.idbGet('gc_savekeep_archive')).then(function(A){
      A = Array.isArray(A) ? A : []; var id = x.key + '@' + x.since; if(A.some(function(a){ return a && a.id === id; })) return;
      A.push({ id: id, key: x.key, label: x.label, at: new Date().toISOString(), status: x.refused || x.status || 0, tries: x.tries, dev: _skDev(), recs: recs.map(function(r){ return r.rec; }) });
      return window.idbSet('gc_savekeep_archive', A);
    }).catch(function(){});
  }catch(e){}
}
/* 🆘 Problem reports (the admins / office get the staff notice); byHand = the person's "Send to office" (with what was typed) */
function _skTell(x, recs, byHand){
  var R = window._gcReportProb;
  if(!R || typeof R.auto !== 'function') return Promise.resolve({ ok: false, later: true });
  var dv = _skDev();
  var text = (byHand ? 'Sent by hand from the “not saved” card. ' : '') + x.label + ' could not be saved to the office — ' + (+x.refused === 413 ? 'too big to send' : 'not allowed (the office database refused it' + (x.refused ? ', ' + x.refused : '') + ')') + ' after ' + x.tries + ' tr' + (x.tries === 1 ? 'y' : 'ies') + '. It is kept on this ' + dv + '; nothing was deleted.' + (recs.length ? ' Waiting: ' + recs.slice(0, 8).map(function(r){ return r.label; }).join('; ') + '.' : '');
  if(byHand && recs.length){ try{ text += '\n\nWhat was saved: ' + JSON.stringify(recs.slice(0, 8).map(function(r){ return r.rec; })).slice(0, 1200); }catch(e){} }
  return Promise.resolve(R.auto(text, '💾 Not saved to the office — ' + x.label)).then(function(r){ return r && r.ok ? r : { ok: false, later: !!(r && /sign in/i.test(String(r.error || ''))) }; }, function(){ return { ok: false }; });
}
/* once: the mark is set before it goes (a reload never reports it again); no reporter yet (signing in) -> looked at again later */
function _skTellOnce(x, recs, mark, n){
  _skTell(x, recs, false).then(function(r){
    if(r && r.ok) return;
    if(r && r.later && (n || 0) < 40){ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ _skTellOnce(x, recs, mark, (n || 0) + 1); }, 30000); return; }
    try{ console.warn('[GC SAVEKEEP] could not report "' + x.key + '" to the office.'); }catch(e){}
  });
}
function _skStopped(k, e){
  var first = !e.reported; if(first){ e.reported = Date.now(); _skSave(); }   /* marked before it goes: never twice */
  var x = _skX(k, e);
  try{ console.warn('[GC SAVEKEEP] "' + k + '" refused ' + x.tries + ' times (' + x.refused + ') — kept on this device, not tried by itself any more.'); }catch(y){}
  _skRecs(k, x.since).then(function(recs){ _skArchive(x, recs); if(first) _skTellOnce(x, recs); });
}
/* what was waiting before a reload */
(function(){ try{ var o = JSON.parse(localStorage.getItem(_SKK) || 'null'); if(o && o.bad && typeof o.bad === 'object') Object.keys(o.bad).forEach(function(k){ var e = o.bad[k]; if(e && typeof e === 'object' && SYNC_KEYS.indexOf(k) >= 0 && !_gcsvBad[k]){ e.restored = 1; delete e.retry; _gcsvBad[k] = e; } }); if(o && o.sent && typeof o.sent === 'object') _skSent = o.sent; }catch(e){} })();
function _gcsvArm(ms){
  if(_gcsvT) return;
  _gcsvT = (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ _gcsvT = null; try{ if(Object.keys(_gcsvBad).some(function(x){ return !_gcsvBad[x].stopped; }) && window._gcPushAll) window._gcPushAll(); }catch(e){} }, Math.max(1000, ms || 0));
}
function _gcsvOk(k){ if(_skSent[k]){ delete _skSent[k]; _skSave(); } if(_gcsvBad[k]){ delete _gcsvBad[k]; _skSave(); try{ console.log('[GC Sync] "'+k+'" reached the cloud after '+'a failed try.'); }catch(e){} } }
function _gcsvFail(k, why){
  var st = 0; try{ st = sbWrite.lastStatus || 0; }catch(e){}
  var prev = _gcsvBad[k] || {}, now = Date.now();
  var e = { at: now, since: prev.since || now, why: String(why || ''), status: st, tries: (prev.tries || 0) + 1 };
  if(prev.reported) e.reported = prev.reported;
  if(_skRefusedSt(st)){
    e.refused = st; e.rtries = (prev.rtries || 0) + 1; e.nextAt = now + _skWait(e.rtries);
    if(prev.stopped || e.rtries >= _skMax()) e.stopped = prev.stopped || now;
  }
  /* stopped stays stopped until "Try again" or the database takes it; a refusal is not forgotten on an unclear answer (no answer,
     or sbWrite.lastStatus of another list's upload): only a busy answer (5xx / 429) is news */
  else if(prev.refused && (prev.stopped || !st || (st >= 200 && st < 300))){ e.refused = prev.refused; e.status = prev.status; e.rtries = prev.rtries || 0; e.nextAt = prev.nextAt || 0; if(prev.stopped) e.stopped = prev.stopped; }
  _gcsvBad[k] = e; _skSave();
  try{ if(_spWritten) _spWritten[k] = 1; }catch(x){}
  if(e.stopped && !prev.stopped) _skStopped(k, e);
  var n = 0; Object.keys(_gcsvBad).forEach(function(x){ if(!_gcsvBad[x].stopped) n = Math.max(n, _gcsvBad[x].tries); });
  if(n) _gcsvArm(_skWait(n));
}
/* the earlier waits go up after this open's first pull (never before it: the pull merges the cloud's copy in first) */
(function _skBoot(n){ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ try{ if(!Object.keys(_gcsvBad).some(function(x){ return !_gcsvBad[x].stopped; })) return; if(!__gcPullDoneN && n < 60){ _skBoot(n + 1); return; } _gcsvSoon(); }catch(e){} }, 5000); })(0);
window._gcSaveKeep = {
  max: _skMax, label: _skLabel,
  stopped: function(k){ var e = _gcsvBad[k]; return !!(e && e.stopped); },
  list: function(){
    var out = [];
    Object.keys(_gcsvBad).forEach(function(k){ out.push(_skX(k, _gcsvBad[k], 'sync')); });
    try{ if(window._gcSyncQ && window._gcSyncQ.waiting) window._gcSyncQ.waiting().forEach(function(q){ if(!q || !q.key || !q.refused || out.some(function(o){ return o.key === q.key; })) return; out.push(_skX(q.key, { status: q.refused, refused: q.refused, stopped: q.stopped, reported: q.reported, rtries: q.rtries, since: q.firstAt }, 'queue')); }); }catch(e){}
    return out;
  },
  /* an answer to any write of a list (the raw write): taken -> it is there; refused -> it is waiting (the retries are the sync's) */
  saw: function(k, st, ok){
    try{
      if(SYNC_KEYS.indexOf(k) < 0) return;
      if(ok){ _gcsvOk(k); return; }
      if(!_skRefusedSt(st)) return;
      var e = _gcsvBad[k]; if(e && e.refused) return;
      var now = Date.now();
      _gcsvBad[k] = { at: now, since: (e && e.since) || now, why: 'upload refused', status: +st, tries: ((e && e.tries) || 0) + 1, refused: +st, rtries: 0, nextAt: now };
      _skSave(); try{ if(_spWritten) _spWritten[k] = 1; }catch(x){}
      _gcsvArm(8000);
    }catch(x){}
  },
  /* "Try again": one more try of what was stopped (refused again -> stopped again, not reported again) */
  retry: function(k){
    var mx = _skMax(), n = 0, ps = [];
    Object.keys(_gcsvBad).forEach(function(x){ var e = _gcsvBad[x]; if((!k || x === k) && e && e.refused){ e.stopped = 0; e.rtries = mx - 1; e.nextAt = 0; e.retry = 1; n++; try{ if(_spWritten) _spWritten[x] = 1; }catch(y){} } });
    _skSave();
    try{ if(n && window._gcPushAll) ps.push(window._gcPushAll()); }catch(y){}
    try{ if(window._gcSyncQ && window._gcSyncQ.retry) ps.push(window._gcSyncQ.retry(k)); }catch(y){}
    return Promise.all(ps).then(function(){ return { tried: n }; }, function(){ return { tried: n }; });
  },
  /* "Send to office": a 🆘 report with what was saved, so the office can put it in */
  send: function(k){
    var L = this.list().filter(function(x){ return x.refused && (!k || x.key === k); });
    if(!L.length) return Promise.resolve({ ok: false, none: true });
    return Promise.all(L.map(function(x){
      var v; try{ if(x.src === 'queue' && window._gcSyncQ && window._gcSyncQ.peek) v = window._gcSyncQ.peek(x.key); }catch(e){}
      return _skRecs(x.key, x.since, v).then(function(recs){ return _skTell(x, recs, true); }).then(function(r){ if(r && r.ok){ _skSent[x.key] = Date.now(); _skSave(); } return r; });
    })).then(function(rs){ return { ok: rs.every(function(r){ return r && r.ok; }) }; });
  },
  /* the save queue (lists outside the sync): stopped -> archived, reported once (the queue keeps its own marks) */
  stoppedQ: function(k, item){
    var x = _skX(k, { status: item.refused, refused: item.refused, stopped: 1, reported: 1, rtries: item.rtries, since: item.firstAt }, 'queue');
    try{ console.warn('[GC SAVEKEEP] "' + k + '" refused ' + x.tries + ' times (' + x.refused + ') — kept on this device, not tried by itself any more.'); }catch(y){}
    _skRecs(k, x.since, item.v).then(function(recs){ _skArchive(x, recs); _skTellOnce(x, recs); });
  },
  okQ: function(k){ if(_skSent[k]){ delete _skSent[k]; _skSave(); } },
  archive: function(){ return Promise.resolve(window.idbGet ? window.idbGet('gc_savekeep_archive') : null).then(function(a){ return Array.isArray(a) ? a : []; }); },
  state: function(){ return { bad: JSON.parse(JSON.stringify(_gcsvBad)), sent: _skSent, max: _skMax(), timer: !!_gcsvT }; }
};
"""
rep(OLD_FAIL, NEW_FAIL)

# the push: what failed is always looked at (even after a reload, even when a pull marked it "known"); a refused list waits
# for its back-off, a stopped one for "Try again"
rep("      if(_look && !_look[_k]) continue;",
    "      if(_look && !_look[_k] && !_gcsvBad[_k]) continue;   /* SAVEKEEP: a failed list is looked at again */\n"
    "      var _skB = _gcsvBad[_k];   /* SAVEKEEP: refused -> its back-off; stopped -> only \"Try again\" (or a forced push) */\n"
    "      if(_skB && _skB.refused && !force && !_skB.retry && (_skB.stopped || Date.now() < (_skB.nextAt || 0))){ if(!_skB.stopped){ try{ if(_spWritten) _spWritten[_k] = 1; }catch(e){} _gcsvArm(_skB.nextAt - Date.now()); } continue; }")
rep("          if(_idbSnapshot[_k] === _sig) continue;",
    "          if(_idbSnapshot[_k] === _sig && !_gcsvBad[_k]) continue;   /* SAVEKEEP: not sent is not \"known\" */")

# ── the desk: the existing amber pill says it, with Try again / Send to office (no popup) ──
rep("""    if(el.textContent !== tShort) el.textContent = tShort;
    if(el.title !== t) el.title = t;""",
    """    var _skL = []; try{ _skL = window._gcSaveKeep ? window._gcSaveKeep.list().filter(function(x){ return x && x.refused; }) : []; }catch(e){}   /* SAVEKEEP: refused -> what and why, Try again / Send to office */
    if(_skL.length){
      var _skE = function(v){ return String(v).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
      var _skBs = 'pointer-events:auto;margin-left:6px;padding:1px 8px;border-radius:999px;border:1px solid #fde68a;background:#fff;color:#92400e;font:700 11.5px Arial,sans-serif;cursor:pointer';
      var _skAll = _skL.every(function(x){ return x.sent; }), _sk0 = _skL[0];
      var _skH = '<span>\\u26A0 ' + _skE(_skL.map(function(x){ return x.label; }).join(', ')) + ' not saved: ' + _skE(_sk0.stopped ? 'not allowed \\u2014 ' + (_sk0.reported ? 'the office has been told' : 'telling the office') : 'refused \\u2014 trying again') + '</span><button type="button" data-sk="retry" style="' + _skBs + '">Try again</button><button type="button" data-sk="office" style="' + _skBs + '"' + (_skAll ? ' disabled' : '') + '>' + (_skAll ? 'Sent to the office \\u2713' : 'Send to office') + '</button>';
      if(el.__skH !== _skH){ el.__skH = _skH; el.innerHTML = _skH; el.style.whiteSpace = 'normal'; el.style.maxWidth = 'min(460px, calc(100vw - 24px))'; }
      t = '\\u26A0 Not saved to the office: ' + _skL.map(function(x){ return x.label + ' \\u2014 ' + x.words; }).join('; ') + '. It is kept on this ' + (/iPhone|iPad|Android/i.test(navigator.userAgent || '') || (window.innerWidth || 999) < 600 ? 'phone' : 'computer') + '.';
    } else {
      if(el.__skH){ el.__skH = ''; el.style.whiteSpace = 'nowrap'; el.style.maxWidth = '260px'; }
      if(el.textContent !== tShort) el.textContent = tShort;
    }
    if(el.title !== t) el.title = t;""")
rep("""try{ window.addEventListener('online', function(){ if(Object.keys(_gcsvBad).length && window._gcPushAll)""",
    """try{ document.addEventListener('click', function(ev){   /* SAVEKEEP: the desk pill's Try again / Send to office */
  var b = ev.target && ev.target.closest ? ev.target.closest('#gc-unsent-note [data-sk]') : null; if(!b || b.disabled || !window._gcSaveKeep) return;
  ev.preventDefault(); ev.stopPropagation(); b.disabled = true;
  if(b.getAttribute('data-sk') === 'office'){ b.textContent = 'Sending\\u2026'; window._gcSaveKeep.send().then(function(r){ var el = document.getElementById('gc-unsent-note'); if(el) el.__skH = ''; if(!(r && r.ok)){ b.disabled = false; b.textContent = 'Send to office'; } }); }
  else { b.textContent = 'Trying\\u2026'; window._gcSaveKeep.retry().then(function(){ var el = document.getElementById('gc-unsent-note'); if(el) el.__skH = ''; }); }
}, true); }catch(e){}
try{ window.addEventListener('online', function(){ if(Object.keys(_gcsvBad).length && window._gcPushAll)""")

# ── b/c. the save queue (SYNCQ): {blocked, failed} is not sent; a refusal backs off, stops after a few, is reported once ──
rep("          if(res && res.blocked) return true;",
    "          if(res && res.blocked && !res.failed) return true;   /* SAVEKEEP: {blocked, failed} = the guarded write failed: not sent */")
rep("          if(res && typeof res.ok === 'boolean' && !res.ok) throw new Error('cloud answered '+res.status);",
    "          if(res && typeof res.ok === 'boolean' && !res.ok){ var _skErr = new Error('cloud answered '+res.status); _skErr.status = res.status; throw _skErr; }")
rep("      if(Q[key] && Q[key].recover && !item.recover) item.recover = false;\n",
    "      if(Q[key] && Q[key].recover && !item.recover) item.recover = false;\n"
    "      if(Q[key] && Q[key].refused){ ['refused','rtries','nextAt','stopped','reported','firstAt','tries'].forEach(function(f){ if(Q[key][f]) item[f] = Q[key][f]; }); }   /* SAVEKEEP: a newer save of a refused list keeps its count (no new loop) */\n")
rep("          var item = Q[key]; if(!item) return;",
    "          var item = Q[key]; if(!item) return;\n"
    "          if(item.refused && !item.retry && (item.stopped || (!force && Date.now() < (item.nextAt || 0)))) return;   /* SAVEKEEP: refused -> its back-off; stopped -> \"Try again\" */")
rep("          return p.then(function(){ if(Q[key] === item) delete Q[key]; done++; pushedCount++; },",
    "          return p.then(function(){ if(Q[key] === item) delete Q[key]; done++; pushedCount++; if(item.refused){ try{ if(window._gcSaveKeep) window._gcSaveKeep.okQ(key); }catch(e){} } },")
rep("function(err){ item.tries = (item.tries||0) + 1; lastErr = key + ': ' + String(err && err.message || err); });",
    "function(err){ item.tries = (item.tries||0) + 1; lastErr = key + ': ' + String(err && err.message || err); skRefused(key, item, err); });")
rep("    var kickT = null;\n    function kick(ms){",
    """    /* SAVEKEEP: refused (not allowed / too big): the back-off (8 s, 16 s, 30 s); after a few in a row it waits for "Try again" —
       kept here (this queue's own database), archived and reported once (window._gcSaveKeep) */
    function skRefused(key, item, err){
      item.retry = 0;
      var st = +(err && err.status) || +((/answered (\\d{3})/.exec(String(err && err.message || '')) || [])[1]) || 0;
      if(!(st === 401 || st === 403 || st === 404 || st === 413)) return;
      var mx = +window.__gcSaveKeepMax > 0 ? Math.floor(+window.__gcSaveKeepMax) : 4;
      item.refused = st; item.firstAt = item.firstAt || Date.now(); item.rtries = (item.rtries || 0) + 1;
      item.nextAt = Date.now() + Math.min(30000, 8000 * Math.pow(2, Math.max(0, item.rtries - 1)));
      if(item.rtries >= mx && !item.stopped){ item.stopped = Date.now(); if(!item.reported){ item.reported = Date.now(); try{ if(window._gcSaveKeep) window._gcSaveKeep.stoppedQ(key, item); }catch(e){} } }
      persist();
    }
    function skRetry(k){
      var mx = +window.__gcSaveKeepMax > 0 ? Math.floor(+window.__gcSaveKeepMax) : 4, n = 0;
      Object.keys(Q).forEach(function(x){ var it = Q[x]; if((!k || x === k) && it && it.refused){ it.stopped = 0; it.rtries = mx - 1; it.nextAt = 0; it.retry = 1; n++; } });
      if(!n) return Promise.resolve(0);
      persist(); return flush('try again', true);
    }
    var kickT = null;
    function kick(ms){""")
rep("    window._gcSyncQ = { add: add, flush:",
    "    window._gcSyncQ = { retry: skRetry, peek: function(k){ return Q[k] ? Q[k].v : undefined; }, add: add, flush:")
rep("waiting: function(){ return Object.keys(Q).map(function(k){ return { key:k, since:new Date(Q[k].at).toISOString(), tries:Q[k].tries||0 }; }); },",
    "waiting: function(){ return Object.keys(Q).map(function(k){ return { key:k, since:new Date(Q[k].at).toISOString(), tries:Q[k].tries||0, refused:Q[k].refused||0, rtries:Q[k].rtries||0, stopped:!!Q[k].stopped, reported:!!Q[k].reported, firstAt:Q[k].firstAt||0 }; }); },   /* SAVEKEEP: + refused / stopped */")

# ── d. GrayCo Field's ⚠ card: what is waiting and why, in plain words; Try again / Send to office ──
rep("""function fqWhat(){
  var out = [];
  try { if (W._gcSyncQ) arr(W._gcSyncQ.waiting()).forEach(function(x){ if (x && x.key) out.push(x.key + (x.tries ? ' (' + x.tries + ' tries)' : '')); }); } catch (e) {}
  try { if (typeof W._gcUnsent === 'function') arr(W._gcUnsent()).forEach(function(x){ if (x && x.key && out.indexOf(x.key) < 0) out.push(x.key); }); } catch (e) {}""",
    """function fqLbl(k){ try { return W._gcSaveKeep ? W._gcSaveKeep.label(k) : k; } catch (e) { return k; } }   /* SAVEKEEP: "Schedule", not "schedule" */
function fqWhat(){
  var out = [];
  try { if (W._gcSyncQ) arr(W._gcSyncQ.waiting()).forEach(function(x){ if (x && x.key) out.push(fqLbl(x.key) + (x.tries ? ' (' + x.tries + ' tries)' : '')); }); } catch (e) {}
  try { if (typeof W._gcUnsent === 'function') arr(W._gcUnsent()).forEach(function(x){ if (x && x.key && out.indexOf(fqLbl(x.key)) < 0) out.push(fqLbl(x.key)); }); } catch (e) {}""")
rep("""  var mins = FQ.since ? Math.max(1, Math.round((Date.now() - FQ.since) / 60000)) : 0, what = fqWhat();""",
    """  var mins = FQ.since ? Math.max(1, Math.round((Date.now() - FQ.since) / 60000)) : 0, what = fqWhat();
  var kept = []; try { kept = W._gcSaveKeep ? arr(W._gcSaveKeep.list()).filter(function(x){ return x && x.refused; }) : []; } catch (e) {}   /* SAVEKEEP: refused saves — what and why */
  if (kept.length) {
    var kb = 'padding:8px 12px;margin:0 6px 4px 0;border-radius:10px;border:1px solid #c2410c;background:#fff;color:#9a3412;font:700 14px Inter,sans-serif;cursor:pointer', kAll = kept.every(function(x){ return x.sent; });
    var hk = '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><b>⚠ Not saved to the office</b><button type="button" data-fq="x" aria-label="Close" style="border:none;background:none;font-size:18px;line-height:1;padding:2px 6px;cursor:pointer;color:#7c2d12">✕</button></div>' +
      kept.map(function(x){ return '<div style="margin:4px 0" data-fq-key="' + esc(x.key) + '"><b>' + esc(x.label) + '</b> — ' + esc(x.words) + '</div>'; }).join('') +
      '<div style="margin:4px 0 8px;font-size:12.5px">It is kept on this phone — nothing is lost.</div>' +
      '<button type="button" data-fq="retry" style="' + kb + '">Try again</button><button type="button" data-fq="office" style="' + kb + '"' + (kAll ? ' disabled' : '') + '>' + (kAll ? 'Sent to the office ✓' : 'Send to office') + '</button>';
    if (d.__fqH !== hk) { d.__fqH = hk; d.innerHTML = hk; }
    return;
  }""")
rep("""      if (b.getAttribute('data-fq') === 'x') { fqInfoClose(); return; }""",
    """      if (b.getAttribute('data-fq') === 'x') { fqInfoClose(); return; }
      if (b.getAttribute('data-fq') === 'office') { b.disabled = true; b.textContent = 'Sending…'; Promise.resolve(W._gcSaveKeep && W._gcSaveKeep.send()).then(function(r){ d.__fqH = ''; if (r && r.ok) fqCheck(); else { b.disabled = false; b.textContent = 'Send to office'; } }); return; }   /* SAVEKEEP */
      if (b.getAttribute('data-fq') === 'retry') { try { if (W._gcSaveKeep) W._gcSaveKeep.retry(); } catch (e) {} }   /* SAVEKEEP: one more try of what was stopped (then as Send now) */""")

# ── the schedule de-dupe sweep writes the list straight to the cloud at an open: not while that list is stopped (kept here) ──
rep("    if(cr.u && cr.k && cloudOk){",
    "    if(cr.u && cr.k && cloudOk && !(window._gcSaveKeep && window._gcSaveKeep.stopped(SK))){   /* SAVEKEEP: refused for good -> waits for \"Try again\" */")

# ── GrayCo Field's guard: a 🆘 problem report (append-only, merged and read back) is the device's own row, sent without a tap —
#    the automatic "not saved" report from a phone was held (an empty 201) and never reached the office ──
rep("var OWN = /^(gc_perfrep_|gc_bootrep_|gc_adm_dev_|gc_activity_|gc_timeclock_|_probe_|gc_fieldguard_)/;",
    "var OWN = /^(gc_perfrep_|gc_bootrep_|gc_adm_dev_|gc_activity_|gc_timeclock_|_probe_|gc_fieldguard_|gc_problem_)/;   /* SAVEKEEP: + gc_problem_ (🆘 reports) */")

# ── 🆘 Problem reports: an automatic report (the save that the office database will not take) ──
rep("W._gcReportProb = { open: function(){ return open(); }, list: list,",
    "W._gcReportProb = { open: function(){ return open(); }, list: list,\n"
    "  auto: function(text, where){ if (!signedIn()) return Promise.resolve({ ok: false, error: 'Sign in first.' }); var c = capture(); c.screen = s(where) + (c.screen ? ' — ' + c.screen : ''); return submit({ type: 'broke', text: s(text).slice(0, 1500), ctx: c, shot: '' }); },   /* patch SAVEKEEP: a save the office database refused */")

open(path, 'w', encoding='utf-8').write(src)
print('SAVEKEEP applied')
