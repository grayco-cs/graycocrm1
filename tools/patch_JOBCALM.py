#!/usr/bin/env python3
"""patch JOBCALM (owner 12/23, photos of a job page and the Projects list: "Lagging bad up here with the closeout button",
"So many lags here gc paperwork button shouldn't be here at all").
What was found on a made-up copy of 260 jobs:
  1. every automatic job change (stage from progress, the residential address ...) stored the whole Projects list on the computer
     again, several times, one job after another: 15 whole-list writes a second while a batch ran. Changes that arrive together
     are now one write (window._gcxPatchJob gathers them; same stamps, same order), and the automatic stage moves go 25 at a time.
  2. the job header's Bid portal and Give to a sub buttons were put back in place every 1.5 s although they were in place.
  3. the Auto takeoff card asked the server again at once, without end, when the answer failed (autotakeoff-ui.js: waits 1 to 10 min).
  4. the GC paperwork strip of the job page was left standing on the Projects list ("loading..."): its slot has its own key now, and
     gcdocs.js shows nothing until it knows the job is for a GC, and takes a stray strip away.
Copies: tools/signboth_tail.js, tools/autostage_block.js. Run twice = nothing the second time."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
def edit(path, reps):
    f = os.path.join(ROOT, path); t = open(f, encoding='utf-8').read(); o = t
    for name, old, new in reps:
        if new in t: continue
        n = t.count(old); assert n == 1, ('JOBCALM anchor', path, name, n)
        t = t.replace(old, new)
    if t != o: open(f, 'w', encoding='utf-8').write(t); print('JOBCALM:', path, 'patched')
    else: print('JOBCALM:', path, 'already patched')

OLD_W = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
a = OLD_W.find('window._gcxPatchJob = async function(pid, patch, why){')
NEW_W = '''/* patch JOBCALM: job changes that arrive together are ONE write of the list (it was stored again for every single job) */
var PJQ = [], PJRUN = false;
window._gcxPatchJob = function(pid, patch, why){
  if(!pid || !patch || typeof patch !== 'object') return Promise.resolve(false);
  return new Promise(function(res, rej){ PJQ.push({ pid:pid, patch:patch, why:why, res:res, rej:rej }); if(!PJRUN) pjRun(); });
};
window._gcxPatchJob.__gcBatch = 1;
async function pjRun(){
  PJRUN = true;
  try{
    await null;   /* everything asked for in the same moment */
    while(PJQ.length){
      var w = (function(b){ return pjWrite(b).then(function(ok){ b.forEach(function(x){ x.res(!!ok[x.pid]); }); }, function(e){ b.forEach(function(x){ x.rej(e); }); }); })(PJQ.splice(0, PJQ.length));
      await Promise.race([w, new Promise(function(r){ ST.call(window, r, 6000); })]);   /* a stuck write holds the next one 6 s at most */
    }
  } finally { PJRUN = false; }
}
async function pjWrite(batch){
  var next = (await rawJobs()).slice(), hits = {}, at = nowISO(), by = me(), ix = {}, sc = {};
  next.forEach(function(p, i){ if(p && p.id != null) (ix[p.id] = ix[p.id] || []).push(i); });
  try{ (window._crm && window._crm.projects || []).forEach(function(x){ if(x && x.id != null && !sc[x.id]) sc[x.id] = x; }); }catch(e){}
  batch.forEach(function(q){
    var pid = q.pid, patch = q.patch, why = q.why, scr = hits[pid] ? null : sc[pid];
    (ix[pid] || []).forEach(function(i){
      var p = next[i]; if(p.id !== pid) return;
      hits[pid] = 1;
      /* patch SYNCSAFE: the screen's copy when it is newer than the disk's — never send an older job "changed now" */
      try{ if(scr && (Date.parse(scr.updatedAt || scr.savedAt || 0) || 0) > (Date.parse(p.updatedAt || p.savedAt || 0) || 0)) p = scr; }catch(e){}
      var o = Object.assign({}, p, patch), fe = Object.assign({}, p._fe || {});
      Object.keys(patch).forEach(function(f){
        if(!PFS[f] || same(p[f], patch[f])) return;
        var L = FE[pid] && FE[pid][f];
        var was = [p[f]].concat((L && L.was) || []).filter(function(x, i, arr){ return x !== undefined && !same(x, patch[f]) && arr.findIndex(function(y){ return same(y, x); }) === i; }).slice(0, 8);
        fe[f] = { v:patch[f], at:at, by:by, was:was }; (FE[pid] = FE[pid] || {})[f] = fe[f];
      });
      if(Object.prototype.hasOwnProperty.call(patch, 'notes') && window._gcNoteAdds){ try{ window._gcNoteAdds.onEdit(o, p.notes, o.notes, at, by); }catch(e){} }   /* patch PMJAN NOTEMERGE */
      o._fe = fe; o.updatedAt = at; o.updatedBy = by; if(why) o._lastEdit = String(why).slice(0, 60);
      next[i] = o;
    });
    if(hits[pid]) stats.stamped++;
  });
  if(!Object.keys(hits).length) return hits;
  saveFE();
  forced = { ids:Object.assign({}, forced && Date.now() < forced.until ? forced.ids : null, hits), until:Date.now() + 4000 };
  try{ window.__GC_MANUAL_SAVE__ = true; }catch(e){}
  try{ await window.idbSet(KEY, next); }catch(e){}
  var rec = {}; next.forEach(function(p){ if(p && hits[p.id] && !rec[p.id]) rec[p.id] = p; });
  var put = function(p){ return p && hits[p.id] ? Object.assign({}, p, rec[p.id]) : p; };
  try{ if(window._setProjects) window._setProjects(function(prev){ return Array.isArray(prev) ? prev.map(put) : prev; }); }catch(e){}
  try{ if(window._crm && Array.isArray(window._crm.projects)) window._crm.projects = window._crm.projects.map(put); }catch(e){}
  try{ if(window._gcLivePush) window._gcLivePush(KEY); }catch(e){}
  ST.call(window, function(){ try{ window.__GC_MANUAL_SAVE__ = false; }catch(e){} }, 2500);
  return hits;
}
'''
if 'async function pjWrite(batch){' not in OLD_W:
    assert a > 0 and OLD_W.count('window._gcxPatchJob = async function(pid, patch, why){') == 1
    end = OLD_W.index('\n};\n', a) + 4
    body = OLD_W[a:end]; assert 'forced.ids[pid] = 1' in body and body.count('return true;') == 1 and len(body) < 4200, len(body)
    open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(OLD_W[:a] + NEW_W + OLD_W[end:]); print('JOBCALM: one write for changes that arrive together')

SQ = ('queue', "  var f = W._gcxPatchJob; if (typeof f !== 'function' || f.__gcSBq) return;\n  var tail", "  var f = W._gcxPatchJob; if (typeof f !== 'function' || f.__gcSBq || f.__gcBatch) return;   /* patch JOBCALM: the writer keeps its own line */\n  var tail")
AS = ('autostage', "    for (var i = 0; i < L.length; i++) { try { if (await apply(L[i])) done.push(L[i]); } catch (e) { S.errs++; warn(e); } PASS = null; }",
      "    for (var i = 0; i < L.length; i += 25) { var part = L.slice(i, i + 25), ok = await Promise.all(part.map(function(o){ return apply(o).catch(function(e){ S.errs++; warn(e); return false; }); })); part.forEach(function(o, k){ if (ok[k]) done.push(o); }); PASS = null; }   /* patch JOBCALM: 25 jobs, one write */")
edit('tools/signboth_tail.js', [SQ]); edit('tools/autostage_block.js', [AS])
edit('index.html', [SQ, AS,
  ('head', "hb.__pid = p.id; if (hb.nextSibling !== ed) ed.parentNode.insertBefore(hb, ed);", "hb.__pid = p.id; var nx = hb.nextSibling; if (nx && nx.id === 'gcgs-head') nx = nx.nextSibling; if (nx !== ed) ed.parentNode.insertBefore(hb, ed);   /* patch JOBCALM: in place = left alone */"),
  ('slot', 'e.jsx("div",{"data-gcdocs-pid":j.id,style:{display:"none"}})/* patch GCDOCS */', 'e.jsx("div",{"data-gcdocs-pid":j.id,style:{display:"none"}},"gcdocs-"+j.id)/* patch GCDOCS */')])
edit('gcdocs.js', [
  ('stray', "  Array.prototype.forEach.call(D.querySelectorAll('[data-gcdocs-pid]'), function(sp){", "  Array.prototype.forEach.call(D.querySelectorAll('[data-gcgd-box]'), function(x){ if (!x.closest('[data-gcdocs-pid]')) x.remove(); });   /* patch JOBCALM: never on another page */\n  Array.prototype.forEach.call(D.querySelectorAll('[data-gcdocs-pid]'), function(sp){"),
  ('known', "    var show = !st || st.error || (st.rec", "    if (!st || st.error) { sp.style.display = 'none'; return; }   /* patch JOBCALM: nothing until it is known to be a GC job */\n    var show = (st.rec")])
edit('autotakeoff-ui.js', [
  ('wait', "    if (S.rec[pid] === undefined && !S.busy['l' + pid]) {", "    if (S.rec[pid] === undefined && !S.busy['l' + pid] && Date.now() >= ((S.fail || {})[pid] || 0)) {"),
  ('fail', "S.score = r.score || S.score; } return S.rec[jobId]; });", "S.score = r.score || S.score; }\n    if (S.rec[jobId] === undefined) { S.fail = S.fail || {}; S.fails = (S.fails || 0) + 1; S.fail[jobId] = Date.now() + Math.min(600e3, 60e3 * Math.pow(2, S.fails - 1)); } else S.fails = 0;   /* patch JOBCALM: no answer — not asked again at once */\n    return S.rec[jobId]; });")])
