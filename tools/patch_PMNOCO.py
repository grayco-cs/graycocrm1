#!/usr/bin/env python3
"""patch PMNOCO (owner 12/23): "PMs don't see active company anything. They see their own jobs and their own personal schedules etc. Shouldn't
even have a spot for them to see the entire active company schedule or projects; they are worried about themself."
WHO (by ROLE, window._gcPMNoCo.on()): every PM kind (Project Manager, Senior / Insurance / Roofing / Mitigation PM ..., estimator-PM) and the
APM; an admin's 👁 View as ... PM too. Admins, Owners, the office, and a position the admin gave company-wide jobs: unchanged.
1. The Schedule page: no 🏢 Active Company / 👁 Everything tab; a saved or linked company tab opens 👤 My Schedule; 📋 Tentative = his bids.
   An APM's My Schedule also has the jobs he is the APM / super on.
2. 📊 Job board (page and phone), 👷 capacity, Crew Board, 🌧 Weather day, Move Job Schedule, 🖨 Print Schedule: his jobs; no "All PMs" filter.
3. The start page's Mine / 🏢 Company switch follows 👁 View as.
4. Job pick lists (Docs, Quick Add, Upload, Merge, Lead source), 📋 Scopes, the calendar feed: a PM's own jobs. ＋ Post on another job stays;
   an APM still finds every job (owner 12/11).
Test: tools/tests/test_PMNOCO.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
NC = 'window._gcPMNoCo&&window._gcPMNoCo.on()'
BLOCK = r'''<script id="gc-patch-pmnoco">
/* __GC_PATCH_PMNOCO__ — a PM / APM sees his own jobs and schedule, never the company's.   (patch PMNOCO, tools/patch_PMNOCO.py, owner 12/23)
   window._gcPMNoCo = { on() → this person (or the 👁 View-as role) is a PM / APM; jobs(list) → a PM's own jobs (an APM: every job, he may add
   info to any); sched(list) → the rows of his own jobs, naming him, or with no job; own(job) }. By role only; no timers, no cloud calls. */
(function(W){
'use strict';
if (W.__GC_PATCH_PMNOCO__) return; W.__GC_PATCH_PMNOCO__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function vas(){ try { return W._gcVAS && W._gcVAS.active() ? s(W._gcVAS.label()) : ''; } catch (e) { return ''; } }
function who(){ try { return (W._gcProjViewer && W._gcProjViewer()) || W._gcMeNow || null; } catch (e) { return W._gcMeNow || null; } }
var C = { at: 0, k: '', v: false };
function calc(){
  var MS = W._gcMyScope; try { if (MS && MS.family() === 'pm') return true; } catch (e) {}
  if (vas()) return false;
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return false; } catch (e) {}
  try { if (!W._gcProjSeesAll || W._gcProjSeesAll()) return false; } catch (e) { return false; }
  /* the admin gave this position company-wide jobs (Team access): that stands */
  try { var sc = W.GC && typeof W.GC.scope === 'function' ? s(W.GC.scope('jobs')) : ''; if (sc === 'all' || sc === 'company') return false; } catch (e) {}
  try { return !!(W._gcPostAllJobs && W._gcPostAllJobs()); } catch (e) { return false; }   /* a PM by title the profiles do not list (Mitigation PM, Environmental PM ...) */
}
function on(){
  var v = who(), k = vas() + '|' + low(v && v.email) + '|' + low(v && v.role), t = Date.now();
  if (C.k === k && t - C.at < 1000) return C.v;
  C = { at: t, k: k, v: calc() }; return C.v;
}
function apm(){ try { return !!(W._gcPostAllJobs && W._gcPostAllJobs() && !(W._gcPostOther && W._gcPostOther.on())); } catch (e) { return false; } }
function same(x, v){ x = low(x && typeof x === 'object' ? (x.email || x.name) : x); return !!x && !!v && (x === low(v.name) || x === low(v.email)); }
function own(p){
  var v = who(); if (!p || !v) return false;
  try { var f = W._gcProjVisibleOwn || W._gcProjVisible; if (f && f(p, v)) return true; } catch (e) {}
  return [p.pm, p.apm, p.assistantPm, p.super, p.superintendent, p.superName, p.fieldSuper, p.foreman].some(function(x){ return same(x, v); });
}
/* the picked "＋ Post on another job" job stays in the lists while he posts on it */
function picked(p){ try { return !!(W._gcProjScope && W._gcProjScope([p]).length); } catch (e) { return false; } }
function jobs(list){ list = arr(list); if (!on() || apm()) return list; return list.filter(function(p){ return p && (own(p) || picked(p)); }); }
var IDS = { ref: null, k: '', at: 0, m: {} };
function ids(){
  var L = arr(W._crm && W._crm.projects), v = who(), k = vas() + '|' + low(v && v.email) + '|' + low(v && v.name), t = Date.now();
  if (IDS.ref === L && IDS.k === k && t - IDS.at < 1500) return IDS.m;
  var m = {}; L.forEach(function(p){ if (p && p.id && own(p)) m[s(p.id)] = 1; }); IDS = { ref: L, k: k, at: t, m: m }; return m;
}
function sched(list){
  list = arr(list); if (!on()) return list;
  var m = ids(), v = who();
  return list.filter(function(r){
    if (!r) return false; var pid = s(r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId));
    if (!pid || m[pid]) return true;
    return [r.assignee, r.who, r.person, r.by, r.createdBy, r.owner, r.staff, r.email].concat(arr(r.crew), arr(r.people), arr(r.assignees)).some(function(x){ return same(x, v); });
  });
}
W._gcPMNoCo = { on: on, apm: apm, own: own, jobs: jobs, sched: sched };
/* every job pick list goes through _gcJOPick (patch JOBORDER's order) */
var f = W._gcJOPick;
if (typeof f === 'function' && !f.__pmnoco) {
  var K = { src: null, out: null, n: -1, at: 0 };
  var w = function(list){
    var r = f.apply(this, arguments); if (!on() || apm()) return r;
    if (K.src === r && K.n === r.length && Date.now() - K.at < 1500) return K.out;   /* the same list → the same answer: the screens' own caches hold */
    K = { src: r, out: jobs(r), n: r.length, at: Date.now() }; return K.out;
  };
  w.__pmnoco = true; W._gcJOPick = w;
}
try { console.log('[GC] 👤 PMs and APMs: their own jobs and schedule, no company view (patch PMNOCO)'); } catch (e) {}
})(window);
</script>
'''
R = [
 # 1. the Schedule page
 ('[U,Z]=ce.useState(function(){try{var h=window.__gcSchedOpen;return h&&Date.now()-h.at<15000&&h.scope||"mine"}catch(_e){return"mine"}})',
  '_ncS=!!(' + NC + '),[U0,Z]=ce.useState(function(){try{var h=window.__gcSchedOpen;return h&&Date.now()-h.at<15000&&h.scope||"mine"}catch(_e){return"mine"}}),U=_ncS&&(U0==="company"||U0==="all")?"mine":U0/* patch PMNOCO: a PM has no company tab */'),
 ('ke=(String(sr.payType||"").toLowerCase()==="owner"||sr.role==="Admin"||/office/i.test(sr.role||"")),De=w||',
  'ke=!_ncS&&(String(sr.payType||"").toLowerCase()==="owner"||sr.role==="Admin"||/office/i.test(sr.role||"")),De=w||'),
 ('var _ck=la.length+"|"+Wt.length+"|"+U+"|"+De;', 'var _ck=la.length+"|"+Wt.length+"|"+U+"|"+De,_ncL=_ncS?new Set(window._gcPMNoCo.sched(la)):null;'),
 ('window._gcSchedCache.De===De&&window._gcSchedCache.pv===_pbv)return', 'window._gcSchedCache.De===De&&window._gcSchedCache.pv===_pbv&&window._gcSchedCache.nc===_ncS)return'),
 ('val:_r,pv:_pbv};', 'val:_r,pv:_pbv,nc:_ncS};'),
 ('var _pmIds=Wt.filter(de=>de.pm===De).map(de=>de.id);', 'var _pmIds=Wt.filter(de=>de.pm===De||_ncS&&window._gcPMNoCo.own(de)).map(de=>de.id);'),
 ('U==="tentative"?(F.scope==="tentative")||(F.pid&&!!Wt.find(jb=>jb.id===F.pid&&jb.status==="bidding")):',
  'U==="tentative"?(!_ncL||_ncL.has(F))&&((F.scope==="tentative")||(F.pid&&!!Wt.find(jb=>jb.id===F.pid&&jb.status==="bidding"))):'),
 ('const W=ke?[{id:"mine",l:w?', 'const W=(ke?[{id:"mine",l:w?'),
 ('d:"Jobs we are bidding — not yet won"}];return e.jsxs(', 'd:"Jobs we are bidding — not yet won"}]).filter(_t=>!_ncS||_t.id!=="company"&&_t.id!=="all");return e.jsxs('),
 ('children:"🏢 Company-Wide"', 'children:_ncS?"👷 On the job (the office sees it too)":"🏢 Company-Wide"'),
 # 2. the schedule tools
 ("  var L = sched(), sig = L.length + ':' + L.reduce(function(a, r){ return a + s(r && r.id).length", "  var L = W._gcPMNoCo && !S.focus ? W._gcPMNoCo.sched(sched()) : sched(), sig = L.length + ':' + L.reduce(function(a, r){ return a + s(r && r.id).length"),
 ("""  if (!S.focus) h += '<select data-jb-pm aria""", """  if (!S.focus && !(window._gcPMNoCo && window._gcPMNoCo.on())) h += '<select data-jb-pm aria"""),
 ("pick 👤 My Schedule, 🏢 Active Company or 👁 Everything to see the Job board.'", "pick 👤 My Schedule' + (window._gcPMNoCo && window._gcPMNoCo.on() ? '' : ', 🏢 Active Company or 👁 Everything') + ' to see the Job board.'"),
 ("""function wxJobs(st){
  var by = {};
  sched().forEach(""", """function wxJobs(st){
  var by = {};
  (window._gcPMNoCo && !st.pid ? window._gcPMNoCo.sched(sched()) : sched()).forEach("""),
 ("function capGrid(){ if (!CV.from) CV.from = monday(today()); return CORE.grid({ schedule: window._gcSchedVisible(crm().schedule),",
  "function capRows(){ var L = window._gcSchedVisible(crm().schedule); return window._gcPMNoCo ? window._gcPMNoCo.sched(L) : L; }   /* patch PMNOCO */\nfunction capGrid(){ if (!CV.from) CV.from = monday(today()); return CORE.grid({ schedule: capRows(),"),
 ("  var G = capGrid(), wk = CORE.grid({ schedule: window._gcSchedVisible(crm().schedule),", "  var G = capGrid(), wk = CORE.grid({ schedule: capRows(),"),
 ('data.filter(function(e){return e&&e.date===day&&(e.type==="crew"||e._crew);})', '(window._gcPMNoCo?window._gcPMNoCo.sched(data):data).filter(function(e){return e&&e.date===day&&(e.type==="crew"||e._crew);})'),
 ("""'<option value="">Select job…</option>'+projects().slice()""", """'<option value="">Select job…</option>'+(window._gcPMNoCo?window._gcPMNoCo.jobs(projects()):projects()).slice()"""),
 ("    var projects=(crm.projects||[]).filter(function(p){ return p&&p.name; });\n    var sched=(crm.schedule||[]);",
  "    var projects=(window._gcPMNoCo?window._gcPMNoCo.jobs(crm.projects||[]):(crm.projects||[])).filter(function(p){ return p&&p.name; });   /* patch PMNOCO */\n    var sched=(crm.schedule||[]);"),
 ("  function schedule(){ return window._gcSchedVisible(crm().schedule || []); }\n  function subs(){ return crm().subs || []; }",
  "  function schedule(){ var L = window._gcSchedVisible(crm().schedule || []); return window._gcPMNoCo ? window._gcPMNoCo.sched(L) : L; }   /* patch PMNOCO */\n  function subs(){ return crm().subs || []; }"),
 ("""    var projOpts = projects().slice().sort(function(a,b){ return (a.name||'').localeCompare(b.name||''); })
      .map(function(p){ return '<option value="'+p.id+'">'""", """    var projOpts = (window._gcPMNoCo ? window._gcPMNoCo.jobs(projects()) : projects()).slice().sort(function(a,b){ return (a.name||'').localeCompare(b.name||''); })
      .map(function(p){ return '<option value="'+p.id+'">'"""),
 ("function ask(pid, why, info){\n  var p = proj(pid); if (!p) return false;", "function ask(pid, why, info){\n  var p = proj(pid); if (!p) return false;\n  if (W._gcPMNoCo && !W._gcPMNoCo.jobs([p]).length) return false;   /* patch PMNOCO: another PM's job asks its own PM */"),
 # 3. the start page
 ("function adminMe(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }",
  "function adminMe(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) && !(W._gcPMNoCo && W._gcPMNoCo.on()); } catch (e) { return false; } }   /* patch PMNOCO: 👁 View as PM = the PM's page */"),
 ("arr(typeof SV === 'function' ? SV(arr(C().schedule)) : C().schedule).forEach(function(x){\n    if (!x || !x.date || x.deleted || x._deleted) return;\n    var d = s(x.date).slice(0, 10); if (d < from",
  "var L0 = arr(typeof SV === 'function' ? SV(arr(C().schedule)) : C().schedule); if (W._gcPMNoCo && !sc.all) L0 = W._gcPMNoCo.sched(L0);   /* patch PMNOCO */\n  L0.forEach(function(x){\n    if (!x || !x.date || x.deleted || x._deleted) return;\n    var d = s(x.date).slice(0, 10); if (d < from"),
 ("""data-fa="alljobs">All jobs ›</button></div>';""", """data-fa="alljobs">' + (W._gcPMNoCo && W._gcPMNoCo.on() && !W._gcPMNoCo.apm() ? 'My jobs ›' : 'All jobs ›') + '</button></div>';"""),
 # 4. pick lists, scopes, the calendar feed
 ("    var projOpts = projects().slice().sort(function(a,b){ return (a.name||'').localeCompare(b.name||''); })\n      .map(function(p){ return '<option value=\"'+p.id+'\"'+(p.id===presetPid?",
  "    var projOpts = (window._gcPMNoCo ? window._gcPMNoCo.jobs(projects()).concat(projects().filter(function(p){ return p && p.id === presetPid && window._gcPMNoCo.jobs([p]).length === 0; })) : projects()).slice().sort(function(a,b){ return (a.name||'').localeCompare(b.name||''); })   /* patch PMNOCO: + the job he opened it from */\n      .map(function(p){ return '<option value=\"'+p.id+'\"'+(p.id===presetPid?"),
 ("    var projects=(crm().projects||[]).filter(function(p){ return p&&p.id&&(p.name||p.address); });\n    projects.sort(function(a,b){ return (b.leadSourceSetAt",
  "    var projects=(window._gcPMNoCo?window._gcPMNoCo.jobs(crm().projects||[]):(crm().projects||[])).filter(function(p){ return p&&p.id&&(p.name||p.address); });   /* patch PMNOCO */\n    projects.sort(function(a,b){ return (b.leadSourceSetAt"),
 ("    projs = dead;\n    if(projs.length < 2){", "    projs = window._gcPMNoCo ? window._gcPMNoCo.jobs(dead) : dead;   /* patch PMNOCO */\n    if(projs.length < 2){"),
 ("""'<div style="margin-top:10px;"><select id="_calWho" style="width""", """'<div style="margin-top:10px;' + (window._gcPMNoCo && window._gcPMNoCo.on() ? 'display:none' : '') + '"><select id="_calWho" style="width"""),
 ("""margin-top:4px;">Pick a person to get their feed link instead.</div></div>'""", """margin-top:4px;">Pick a person to get their feed link instead.</div></div>'/* patch PMNOCO: a PM gets his own feed */"""),
 ('We=Wt.filter(w=>w.scope&&w.scope.trim()).length,B=Wt.length-We,', '_ncJ=window._gcPMNoCo?window._gcPMNoCo.jobs(Wt):Wt,We=_ncJ.filter(w=>w.scope&&w.scope.trim()).length,B=_ncJ.length-We,'),
 ('hasScope:De}})})().filter(w=>{if(H==="with"&&', 'hasScope:De}})})().filter(w=>{if(window._gcPMNoCo&&!window._gcPMNoCo.jobs([w]).length)return!1;if(H==="with"&&'),
 ('children:["Scopes (",Wt.length,")"]', 'children:["Scopes (",_ncJ.length,")"]'),
 ('children:"All Projects"}),e.jsx("div",{style:{fontSize:22,fontWeight:800},children:Wt.length})', 'children:_ncJ===Wt?"All Projects":"My Projects"}),e.jsx("div",{style:{fontSize:22,fontWeight:800},children:_ncJ.length})'),
]
def run(f, must):
    t = open(f, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
    for a, b in R:
        if b in t: continue
        c = t.count(a)
        if c == 0 and not must: continue
        if c != 1: sys.exit('PMNOCO: %s: %d of: %s' % (f, c, a[:110]))
        t = t.replace(a, b); n += 1
    if must and '__GC_PATCH_PMNOCO__' not in t: t = t.rstrip('\n') + '\n' + BLOCK; n += 1
    if n: open(f, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
    return n
n = run(p, True)
if len(sys.argv) < 2:
    for f in ('jobboard.js', 'joborder.js', 'schedplus_tail.js', 'homedup_tail.js', 'schedread_tail.js', 'tentpost.js'): n += run(os.path.join(root, 'tools', f), False)
print('PMNOCO: %d edits' % n if n else 'PMNOCO: already patched')
