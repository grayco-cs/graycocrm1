#!/usr/bin/env python3
"""JOBBTNS: dead taps and a page error on the phone's Job page (weekly role sweep, estimator), and desk lag.

1. ✏️ Job info (_gcOpenJobProfile) and 📈 Update Progress (_gcOpenFieldProgress) are built with fixed element ids and
   wired with document.getElementById. The phone's Home / ‹ Back leaves an earlier copy of the same screen in the page
   (hidden under the Home), so a second open wired its buttons to the OLD copy's elements: 💬 Post Update read the old
   (empty) box, 📲 Text Address got no handler, the % quick-set buttons moved the hidden copy's number. Now a new open
   takes the earlier copy of the same screen off the page first (one copy, its ids unique).
   💬 Post Update with nothing typed says so in the page (and puts the cursor in the box) instead of doing nothing;
   📲 Text Address / 📞 Call open the Messages / phone link through a real link tap (as the job page's Call / Text do).
2. ✨ New change order: the change-order form looked its box up in the page, but the ‹ Back helper takes the whole form
   off the page when it closes it, so the next open threw (innerHTML of null). It now uses its own box (put back on the
   page first).
"""
import sys
M = '/* JOBBTNS */'

R = [
  # 1a. Job info: one copy
  ("    var cemail=job.clientEmail||job.customerEmail||job.email||'';\n\n    var ov=document.createElement('div');\n",
   "    var cemail=job.clientEmail||job.customerEmail||job.email||'';\n\n"
   "    /* JOBBTNS */ Array.prototype.forEach.call(document.querySelectorAll('[data-gc-jprof]'), function(o){ try{ o.remove(); }catch(_e){} });   /* an earlier copy left under the Home: its ids would take this one's buttons */\n"
   "    var ov=document.createElement('div'); ov.setAttribute('data-gc-jprof','1');\n"),
  # 1b. Update Progress: one copy
  ("    ov.appendChild(card); document.body.appendChild(ov);\n    ov.onclick=function(e){ if(e.target===ov) ov.remove(); };\n\n    var selectedId = preselectId || null;",
   "    /* JOBBTNS */ Array.prototype.forEach.call(document.querySelectorAll('[data-gc-fprog]'), function(o){ try{ o.remove(); }catch(_e){} });   /* an earlier copy left under the Home: its ids would take this one's buttons */\n"
   "    ov.setAttribute('data-gc-fprog','1');\n"
   "    ov.appendChild(card); document.body.appendChild(ov);\n    ov.onclick=function(e){ if(e.target===ov) ov.remove(); };\n\n    var selectedId = preselectId || null;"),
  # 1c. Call: a real link tap
  ("    if(callBtn) callBtn.onclick=function(){ window.location.href='tel:'+cphone.replace(/[^0-9+]/g,''); };",
   "    function _jbLink(u){ /* JOBBTNS: a real link tap (the installed app hands tel: / sms: to the phone) */ var a=document.createElement('a'); a.href=u; a.style.display='none'; document.body.appendChild(a); try{ a.click(); }finally{ a.remove(); } }\n"
   "    if(callBtn) callBtn.onclick=function(){ _jbLink('tel:'+cphone.replace(/[^0-9+]/g,'')); };"),
  # 1d. Post Update with nothing typed
  ("        if(!t){ return; }\n        var me=''; try{ me=localStorage.getItem('grayco_user')||''; }catch(e){}\n        var u={text:t, by:me, at:new Date().toISOString()};",
   "        if(!t){ /* JOBBTNS: say so, in the page */ var bx=document.getElementById('_jpUpdateText'); if(bx){ bx.style.borderColor='#f59e0b'; bx.placeholder='Type the update here first, then tap Post Update.'; try{ bx.focus(); }catch(_e){} } var hn=document.getElementById('_jpUpdateHint'); if(!hn){ hn=document.createElement('div'); hn.id='_jpUpdateHint'; hn.setAttribute('role','status'); hn.style.cssText='color:#fbbf24;font-size:12px;margin-top:6px;'; ub.parentNode.insertBefore(hn, ub.nextSibling); } hn.textContent='Type the update first.'; return; }\n"
   "        var me=''; try{ me=localStorage.getItem('grayco_user')||''; }catch(e){}\n        var u={text:t, by:me, at:new Date().toISOString()};"),
  # 1e. Text Address: a real link tap
  ("      window.location.href='sms:'+(/(iPhone|iPad|Macintosh)/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg);",
   "      _jbLink('sms:'+(/(iPhone|iPad|Macintosh)/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg));   /* JOBBTNS */"),
  # 2. New change order: its own box
  ("  var box = document.getElementById('gc-addco-box');\n",
   "  /* JOBBTNS: its own box — the ‹ Back helper may have taken the form off the page (the page lookup then gave null) */\n"
   "  var box = overlay.querySelector('#gc-addco-box');\n"
   "  if(!box){ overlay.innerHTML = '<div id=\"gc-addco-box\"></div>'; box = overlay.firstChild; }\n"
   "  if(!overlay.isConnected) document.body.appendChild(overlay);\n"),
]


GROUPS = [('/* JOBBTNS */', R)]

# 3. Undo of a lead delete reaching the second computer (LEADCOLS "brought back by Undo on both computers", ~1 in 3)
R_LEADS = [
  # 3a. "brought back" marks learnt from the cloud are kept on this computer (they were held in memory only, so after a
  #     reload the delete mark on disk counted again and the restored record was filtered out of the start-up load)
  ("window._gcxDead = dead;",
   "/* JOBBTNS */ function saveCL(){ try{ var cs = JSON.stringify(CL); if(lsWrite(CK, cs)) lsRaw[CK] = cs; if(window.idbSet) window.idbSet(CK, Object.assign({}, CL)); }catch(e){} }   /* the “brought back” marks learnt from the cloud survive a reload */\n"
   "window._gcxDead = dead;"),
  ("      var n = absorbMap(vals[0]); if(absorbMap(vals[1], CL)) bump();",
   "      var n = absorbMap(vals[0]); if(absorbMap(vals[1], CL)){ bump(); saveCL(); }   /* JOBBTNS */"),
  ("    var cc = await cloudRow(CK); absorbMap(cc, CL);",
   "    var cc = await cloudRow(CK); if(absorbMap(cc, CL)) saveCL();   /* JOBBTNS */"),
  ("  if(k === CK){ absorbMap(v, CL); var c2; try{ c2 = await cloudRow(CK); absorbMap(c2, CL); }catch(e){} return",
   "  if(k === CK){ var _jbn = absorbMap(v, CL); var c2; try{ c2 = await cloudRow(CK); _jbn += absorbMap(c2, CL); }catch(e){} if(_jbn) saveCL(); /* JOBBTNS */ return"),
  # 3b. a lead brought back on another computer is put back here even when this computer learnt the delete only from the
  #     shared delete list (its own lead-delete record never had it, so the "brought back" note of that record never
  #     came): the shared list's "brought back" mark is enough. The lists' own pull takes what changed only, and the
  #     restored list may have arrived while the mark was not here yet (filtered then, never pulled again).
  ("every(function(){ if (document.hidden) return; if (Date.now() - lastPull > 120000) pull(true); else peekStamps(); }, 5000);",
   "every(function(){ if (document.hidden) return; if (Date.now() - lastPull > 120000) pull(true); else peekStamps(); backCleared(); }, 5000);   /* JOBBTNS: + backCleared */\n"
   "var clSeen = {}, clTries = {}, clBusy = false, T_LOAD = Date.now();\n"
   "async function backCleared(){   /* JOBBTNS: a lead the shared delete list says was brought back, missing here, taken from the cloud's list */\n"
   "  if (clBusy || bringing || typeof W._gcxClearedKeys !== 'function' || Date.now() - T_LOAD < 15000) return;\n"
   "  var ks; try { ks = W._gcxClearedKeys() || []; } catch (e) { return; }\n"
   "  var cand = []; for (var i = 0; i < ks.length; i++) { var k = String(ks[i]); if (k.indexOf('leads:') !== 0) continue; var id = k.slice(6); if (id && !clSeen[id]) cand.push(id); }\n"
   "  if (!cand.length) return;\n"
   "  var list = peek(); if (!list.length) return;   /* the list is not loaded yet */\n"
   "  var have = byId(), want = {}, n = 0;\n"
   "  cand.forEach(function(id){ if (have[id] || dead(id) || isDel(T.leads[id])) clSeen[id] = 1; else { want[id] = 1; n++; } });   /* its own delete record (not brought back yet) decides through bringBack */\n"
   "  if (!n) return;\n"
   "  clBusy = true;\n"
   "  try {\n"
   "    var cl = await cloudRow('leads'); if (!Array.isArray(cl)) return;\n"
   "    var recs = cl.filter(function(l){ return l && want[s(l.id)]; });\n"
   "    Object.keys(want).forEach(function(id){ if (!recs.some(function(r){ return s(r.id) === id; }) && (clTries[id] = (clTries[id] || 0) + 1) >= 40) clSeen[id] = 1; });   /* not in the cloud's list (yet): looked at again for a few minutes */\n"
   "    if (!recs.length) return;\n"
   "    var rids = recs.map(function(r){ return s(r.id); });\n"
   "    try { if (W._gcxRestored) W._gcxRestored('leads', rids, false); } catch (e) {}   /* not “put aside”: not an old copy */\n"
   "    await localAdd(recs); rids.forEach(function(id){ clSeen[id] = 1; }); redraw();\n"
   "    try { console.log('[GC] ' + recs.length + ' lead(s) brought back on another computer are back here.'); } catch (e) {}\n"
   "  } catch (e) {} finally { clBusy = false; }\n"
   "}"),
]
GROUPS.append(('/* JOBBTNS leads */', R_LEADS))

# 3c. the delete-for-good purge waits in a queue (one batch at a time); when it ran after the record had been brought
#     back (Undo / Restore), it wrote the delete mark again stamped with the purge's own time — later than the "brought
#     back" note, so it counted as a new delete: the restored lead went off that computer, and off the cloud's list.
R_PURGE = [
  ("    var job = { type: type, id: String(id) };",
   "    var job = { type: type, id: String(id), at: Date.now() };   /* JOBBTNS: when the delete was asked for */"),
  ("    batch.forEach(function(j){ out[j.type+':'+j.id] = []; (by[j.type] = by[j.type] || {})[j.id] = 1; });",
   "    /* JOBBTNS: a record brought back on purpose while its purge waited is not purged (the shared delete list's “brought back” mark) */\n"
   "    try{ var _ck = {}; ((window._gcxClearedKeys && window._gcxClearedKeys()) || []).forEach(function(k){ _ck[k] = 1; });\n"
   "      batch = batch.filter(function(j){ var al = j.type==='invoices' ? 'invs' : j.type; if(_ck[j.type+':'+j.id] || _ck[al+':'+j.id]){ try{ j.res([]); }catch(e){} return false; } return true; }); }catch(e){}\n"
   "    if(!batch.length) return out;\n"
   "    batch.forEach(function(j){ out[j.type+':'+j.id] = []; (by[j.type] = by[j.type] || {})[j.id] = 1; });"),
  ("        t[tombKey(j.type, j.id)] = now;\n        if(j.type==='invoices') t[tombKey('invs', j.id)] = now;\n        if(j.type==='invs')     t[tombKey('invoices', j.id)] = now;\n",
   "        var _at = j.at || now;   /* JOBBTNS: the time of the delete, not of this purge; a mark already there is kept */\n"
   "        if(!t[tombKey(j.type, j.id)]) t[tombKey(j.type, j.id)] = _at;\n        if(j.type==='invoices' && !t[tombKey('invs', j.id)]) t[tombKey('invs', j.id)] = _at;\n        if(j.type==='invs' && !t[tombKey('invoices', j.id)])     t[tombKey('invoices', j.id)] = _at;\n"),
]
GROUPS.append(('/* JOBBTNS purge */', R_PURGE))

# 3d. the computer that restored keeps sending the restored lead to the cloud for 3 minutes when another computer's list
#     (sent before it heard of the Restore) drops it — that watch was in memory only, so a reload right after the Undo
#     ended it and the lead stayed off the cloud's list (and so off both computers). It is kept across a reload now.
R_HEAL = [
  ("var HEAL = {}, healT = null;\nfunction heal(recs){\n  var until = Date.now() + 180000;\n  recs.forEach(function(r){ HEAL[s(r.id)] = { rec: r, until: until }; });\n  if (!healT) healT = every(healRun, 8000);\n}",
   "var HEAL = {}, healT = null, HEAL_T0 = Date.now();\n"
   "/* JOBBTNS: the watch survives a reload (a restore, then a reload at once, ended it) */\n"
   "function saveHeal(){ try { if (Object.keys(HEAL).length) lsSet('gcLDEL_heal', JSON.stringify(HEAL)); else W.localStorage.removeItem('gcLDEL_heal'); } catch (e) {} }\n"
   "try { var _h0 = JSON.parse(lsGet('gcLDEL_heal') || '{}') || {}, _hn = Date.now(); Object.keys(_h0).forEach(function(id){ var h = _h0[id]; if (h && h.rec && +h.until > _hn) HEAL[id] = { rec: h.rec, until: +h.until }; }); if (Object.keys(HEAL).length) healT = every(healRun, 8000); else saveHeal(); } catch (e) {}\n"
   "function heal(recs){\n  var until = Date.now() + 180000;\n  recs.forEach(function(r){ HEAL[s(r.id)] = { rec: r, until: until }; });\n  saveHeal();   /* JOBBTNS */\n  if (!healT) healT = every(healRun, 8000);\n}"),
  ("    var now = Date.now(), ids = Object.keys(HEAL).filter(function(id){ var h = HEAL[id]; if (h.until < now || isDel(T.leads[id]) || dead(id)) { delete HEAL[id]; return false; } return true; });\n    if (!ids.length) { clearInterval(healT); healT = null; return; }",
   "    if (Date.now() - HEAL_T0 < 15000) return;   /* JOBBTNS: after a reload, once the lists are loaded */\n"
   "    var now = Date.now(), n0 = Object.keys(HEAL).length, ids = Object.keys(HEAL).filter(function(id){ var h = HEAL[id]; if (h.until < now || isDel(T.leads[id]) || dead(id)) { delete HEAL[id]; return false; } return true; });\n"
   "    if (ids.length !== n0) saveHeal();   /* JOBBTNS */\n"
   "    if (!ids.length) { clearInterval(healT); healT = null; return; }"),
]
GROUPS.append(('/* JOBBTNS heal */', R_HEAL))
# 3e. a purge that waited asks the cloud's delete list first (one read per batch): a Restore made on another computer
#     in the meantime is seen, and the record is not taken off this computer and the cloud again.
R_PURGE2 = [
  ("  async function _gcPurgeBatch(batch){\n",
   "  async function _gcPurgeBatch(batch){\n"
   "    try{ if(typeof window._gcxRefreshTombs === 'function') await window._gcxRefreshTombs(); }catch(e){}   /* JOBBTNS: the latest “brought back” marks */\n"),
]
GROUPS.append(('/* JOBBTNS purge2 */', R_PURGE2))

# 4. desk lag (DESKTAPS). The profile: the same-record fold (patch J collapse) compared every invoice with every other
#    (sameInvoice x n^2) on each list write the Projects / Invoices tabs make; the duplicate check did the same three
#    times; job costing (the badge's to-do source) re-read every list once per open job. Same answers, less work.
R_PERF = [
  # 4a. collapse: a twin always has the same amount (invoices: within 1 cent), so only rows of that amount are compared
  ("  var rows=list.filter(function(r){ return r && typeof r==='object'; });\n  rows.forEach(function(r){\n",
   "  var rows=list.filter(function(r){ return r && typeof r==='object'; });\n"
   "  /* JOBBTNS: the rows kept so far by amount (cents) -> their places in out, in order; a twin has the same amount\n"
   "     (an invoice: within 1 cent), so find() looks only there and still returns the first in out (was every row x every row) */\n"
   "  var _bk=new Map(), _pc=[];\n"
   "  var _put=function(pos){ var c=cents(amtOf(out[pos])); _pc[pos]=c; var a=_bk.get(c); if(!a){ a=[]; _bk.set(c,a); } var i=a.length; while(i>0 && a[i-1]>pos) i--; a.splice(i,0,pos); };\n"
   "  var _unput=function(pos){ var a=_bk.get(_pc[pos]); if(a){ var i=a.indexOf(pos); if(i>=0) a.splice(i,1); } };\n"
   "  var _find=function(r, w, fn){ var c=cents(amtOf(r)), best=-1; for(var d=-w; d<=w; d++){ var a=_bk.get(c+d); if(!a) continue; for(var i=0;i<a.length;i++){ var p=a[i]; if(best>=0 && p>best) break; if(fn(out[p])){ best=p; break; } } } return best>=0?out[best]:undefined; };\n"
   "  rows.forEach(function(r){\n"),
  ("twin=out.find(function(x){ return x.id!==r.id && !deadAS(x) && (isClientLike",
   "twin=_find(r, 1, function(x){ return x.id!==r.id && !deadAS(x) && (isClientLike"),
  ("twin=deadAS(r) ? null : out.find(function(x){",
   "twin=deadAS(r) ? null : _find(r, 0, function(x){"),
  ("twin=_nfD(r) ? null : out.find(function(x){",
   "twin=_nfD(r) ? null : _find(r, 0, function(x){"),
  ("    if(!twin){ out.push(r); return; }",
   "    if(!twin){ out.push(r); _put(out.length-1); return; }"),
  ("    if(keep!==twin){ out[out.indexOf(twin)]=keep; }",
   "    var _tp=out.indexOf(twin);\n    if(keep!==twin){ out[_tp]=keep; }\n    _unput(_tp); _put(_tp);   /* JOBBTNS: its amount may have changed */"),
  # 4b. the duplicate check: the same groups, but a row is compared only with rows that can match it
  ("function pickKeep(g, key){",
   "/* JOBBTNS: groupBy with an index — K(row) its keys, L(row) the keys a row that matches it must have one of (same(a,b) means\n"
   "   L(a) and K(b) share a key). Rows are still taken in order and each is compared with the whole group, so the groups are\n"
   "   the same as groupBy's; only rows that cannot match are skipped. */\n"
   "function groupByIx(rows, same, K, L){\n"
   "  var ix=new Map(); rows.forEach(function(r,i){ K(r).forEach(function(k){ var a=ix.get(k); if(!a) ix.set(k, a=[]); if(a[a.length-1]!==i) a.push(i); }); });\n"
   "  var groups=[], used={};\n"
   "  for(var i=0;i<rows.length;i++){\n"
   "    if(used[i]) continue; var g=[rows[i]], cur=i, pend=[], seen={};\n"
   "    var near=function(r){ var n=0; L(r).forEach(function(k){ (ix.get(k)||[]).forEach(function(j){ if(j>cur && !seen[j]){ seen[j]=1; pend.push(j); n++; } }); }); if(n) pend.sort(function(a,b){ return a-b; }); };\n"
   "    near(rows[i]);\n"
   "    while(pend.length){ var j=pend.shift(); cur=j; if(used[j]) continue; if(g.some(function(x){ return same(x, rows[j]); })){ g.push(rows[j]); used[j]=1; near(rows[j]); } }\n"
   "    if(g.length>1) groups.push(g);\n"
   "  }\n"
   "  return groups;\n"
   "}\n"
   "/* sameInvoice: the same id, or amounts within 1 cent */\n"
   "function ixInvK(r){ var k=['c'+cents(amtOf(r))]; if(r && r.id) k.push('i'+r.id); return k; }\n"
   "function ixInvL(r){ var c=cents(amtOf(r)), k=['c'+(c-1),'c'+c,'c'+(c+1)]; if(r && r.id) k.push('i'+r.id); return k; }\n"
   "/* sameCost: the same id, one the EXP-MIG- copy of the other, or the same amount */\n"
   "function ixCostK(r){ return ['c'+cents(amtOf(r)), 'i'+s(r && (r.id||r._id))]; }\n"
   "function ixCostL(r){ var id=s(r && (r.id||r._id)), k=['c'+cents(amtOf(r)), 'i'+'EXP-MIG-'+id]; if(id) k.push('i'+id); if(/^EXP-MIG-/.test(id)) k.push('i'+id.slice(8)); return k; }\n"
   "function pickKeep(g, key){"),
  ("  groupBy(clients, function(a,b){ return sameInvoice(a,b); })",
   "  groupByIx(clients, function(a,b){ return sameInvoice(a,b); }, ixInvK, ixInvL)"),
  ("  groupBy(subsI, function(a,b){ return sameInvoice(a,b); })",
   "  groupByIx(subsI, function(a,b){ return sameInvoice(a,b); }, ixInvK, ixInvL)"),
  ("  groupBy(costs, sameCost)",
   "  groupByIx(costs, sameCost, ixCostK, ixCostL)"),
  # 4c. billed per job: the counted invoices once per pass (was the whole list once per job)
  ("      window._gcCountInvs(L).forEach(function(r){ if(r.pid!==pid) return;",
   "      var CI=w._ci; if(!CI || CI.L!==L || CI.n!==L.length){ CI=w._ci={ L:L, n:L.length, out:window._gcCountInvs(L) }; Promise.resolve().then(function(){ if(w._ci===CI) w._ci=null; }); }   /* JOBBTNS: once per pass */\n"
   "      CI.out.forEach(function(r){ if(r.pid!==pid) return;"),
  # 4d. job costing: each list read once for all open jobs
  ("function computeJob(p){",
   "/* JOBBTNS: each job's own estimates / expenses / bills / change orders, from one pass over each list (in list order) */\n"
   "function jcIndex(){\n"
   "  var c = crm(), m = new Map();\n"
   "  function add(t, k, r){ k = t + '|' + k; var a = m.get(k); if (!a) m.set(k, a = []); a.push(r); }\n"
   "  estimates().forEach(function(e){ if (!e) return; var ks = {}; [s(e.pid), s(e.projectId), s(e.jobId)].forEach(function(k){ if (k && !ks[k]) { ks[k] = 1; add('e', k, e); } }); });\n"
   "  arr(c.expenses).forEach(function(e){ if (e) add('x', s(e.pid), e); });\n"
   "  arr(c.invoices || c.invs).forEach(function(b){ if (b) add('i', s(b.pid), b); });\n"
   "  arr(c.changeOrders).forEach(function(o){ if (o) add('c', s(o.pid), o); });\n"
   "  return { get: function(t, pid){ return m.get(t + '|' + s(pid)) || []; } };\n"
   "}\n"
   "function computeJob(p, ix){"),
  ("  return CORE.compute({ p: p, estimates: estimates(), expenses: c.expenses, invoices: c.invoices || c.invs, changeOrders: c.changeOrders, billed: billed, revenue: revenue,",
   "  return CORE.compute({ p: p, estimates: ix ? ix.get('e', p.id) : estimates(), expenses: ix ? ix.get('x', p.id) : c.expenses, invoices: ix ? ix.get('i', p.id) : (c.invoices || c.invs), changeOrders: ix ? ix.get('c', p.id) : c.changeOrders, billed: billed, revenue: revenue,"),
  ("  JC.list = openJobs().map(function(p){ try { return computeJob(p); } catch (e) { warn(e); return null; } }).filter(Boolean)",
   "  var ix = null; try { ix = jcIndex(); } catch (e) { warn(e); }   /* JOBBTNS */\n"
   "  JC.list = openJobs().map(function(p){ try { return computeJob(p, ix); } catch (e) { warn(e); return null; } }).filter(Boolean)"),
]
GROUPS.append(('/* JOBBTNS perf */', R_PERF))

# 4e. 📐 PlanBuilder, the first time in a browser: PlanBuilder matches its ~640 products against the CRM's ~3,100 price
#     lines once (js/crmui.js app.crmSync: "link the clear matches once"), in one 8-13 s task on the page's one thread. The
#     CRM now does that first pass before it puts PlanBuilder on the page, in a background worker, with PlanBuilder's own
#     unchanged modules (crm.js, store.js) and the same steps, and saves the result where PlanBuilder keeps it. PlanBuilder
#     then finds it done and skips it. If the worker cannot run, PlanBuilder does it itself as before.
R_PBPREP = [
  ("  el.innerHTML = '<div class=\"mws-pb\"><div class=\"mws-pbh\"><b>📐 PlanBuilder</b><span class=\"mws-sub\">Floor plans, 3D and a priced estimate from the drawing — the same sign-in as the CRM.</span><span class=\"mws-sp\"></span><a class=\"mws-btn\" href=\"' + url + '\" target=\"_blank\" rel=\"noopener\" data-mws-pbx>Open in a new window ↗</a></div>' +\n"
   "    '<iframe src=\"' + url + '\" title=\"PlanBuilder\" allow=\"clipboard-write; fullscreen\" data-pid=\"' + esc(pid) + '\"></iframe></div>';\n}",
   "  var head = '<div class=\"mws-pb\"><div class=\"mws-pbh\"><b>📐 PlanBuilder</b><span class=\"mws-sub\">Floor plans, 3D and a priced estimate from the drawing — the same sign-in as the CRM.</span><span class=\"mws-sp\"></span><a class=\"mws-btn\" href=\"' + url + '\" target=\"_blank\" rel=\"noopener\" data-mws-pbx>Open in a new window ↗</a></div>';\n"
   "  var mount = function(){ el.innerHTML = head + '<iframe src=\"' + url + '\" title=\"PlanBuilder\" allow=\"clipboard-write; fullscreen\" data-pid=\"' + esc(pid) + '\"></iframe></div>'; };\n"
   "  if (!pbPrepNeeded()) return mount();   /* JOBBTNS */\n"
   "  el.innerHTML = head + '<div class=\"mws-empty\" data-pb-prep>Getting PlanBuilder ready in this browser (the first time only: its products are matched to the CRM prices)…</div></div>';\n"
   "  pbPrep().then(mount, mount);\n"
   "}\n"
   "/* JOBBTNS: PlanBuilder's first read of the CRM prices, done before it is on the page, off the page's thread. PlanBuilder\n"
   "   (js/crmui.js app.crmSync) links the clear matches once per browser and remembers it (pb.pref.pbest.autolinked): ~640\n"
   "   products x ~3,100 price lines in ONE task (8-13 s with the CRM frozen). Here a worker runs PlanBuilder's own modules\n"
   "   (crm.js loadCRM / autoLink, store.js loadCatalog / saveCatalog / setPref) on the same price data the CRM hands PlanBuilder\n"
   "   (_gcPBEST.priceData / priceChanges), with the same steps, and the catalog + the mark are written where PlanBuilder keeps\n"
   "   them (only if nobody saved the catalog meanwhile). Then PlanBuilder finds it done. Any problem: PlanBuilder does it. */\n"
   "var PBP = null, PB_DONE = 'pb.pref.pbest.autolinked', PB_LS = ['pb.catalog.v1', 'pb.catalog.removed.v1'];\n"
   "function pbPrepNeeded(){\n"
   "  try { return localStorage.getItem(PB_DONE) !== 'true' && !!(window._gcPBEST && typeof window._gcPBEST.priceData === 'function') && typeof Worker === 'function' && typeof Blob === 'function' && !!(window.URL && URL.createObjectURL); } catch (e) { return false; }\n"
   "}\n"
   "var PB_WORKER = [\n"
   "  'const mem = new Map(), set = {};',\n"
   "  'self.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { v = String(v); mem.set(k, v); set[k] = v; }, removeItem: k => { mem.delete(k); set[k] = null; }, key: i => ([...mem.keys()][i] ?? null), get length(){ return mem.size; } };',\n"
   "  'self.onmessage = async (e) => {',\n"
   "  '  const m = e.data || {}; Object.keys(m.ls || {}).forEach(k => mem.set(k, m.ls[k]));',\n"
   "  '  try {',\n"
   "  '    const C = await import(m.base + \"crm.js\"), store = await import(m.base + \"store.js\");',\n"
   "  '    const crm = await C.loadCRM(m.page); if (!crm.found) { postMessage({ ok: false, why: \"no prices\" }); return; }',\n"
   "  '    const catalog = store.loadCatalog();',\n"
   "  '    (m.changes || []).forEach(c => { if (c && c.status === \"approved\" && c.link && c.link.pbProductId && c.link.key && crm.byKey.has(c.link.key)) { const p = catalog.find(x => x.id === c.link.pbProductId); if (p && !(p.crm && p.crm.mat)) p.crm = { ...(p.crm || {}), mat: { key: c.link.key } }; } });',\n"
   "  '    catalog.forEach(p => { if (p.category === \"furniture\") return; [\"mat\", \"lab\"].forEach(k => { if (p.crm && p.crm[k]) return; const l = C.autoLink(p, crm, k); if (l) p.crm = { ...(p.crm || {}), [k]: l }; }); });',\n"
   "  '    store.setPref(\"pbest.autolinked\", true); store.saveCatalog(catalog);',\n"
   "  '    postMessage({ ok: true, set });',\n"
   "  '  } catch (x) { postMessage({ ok: false, why: String(x && x.message || x) }); }',\n"
   "  '};'\n"
   "].join('\\n');\n"
   "function pbPrep(){\n"
   "  if (PBP) return PBP;\n"
   "  PBP = new Promise(function(done){\n"
   "    var wk = null, url = null, tm = null, over = false;\n"
   "    var fin = function(why){ if (over) return; over = true; if (tm) clearTimeout(tm); try { if (wk) wk.terminate(); } catch (e) {} try { if (url) URL.revokeObjectURL(url); } catch (e) {} if (why) { try { console.warn('[GC] PlanBuilder first price match: left to PlanBuilder (' + why + ')'); } catch (e) {} } PBP = null; done(); };\n"
   "    tm = setTimeout(function(){ fin('took too long'); }, 120000);\n"
   "    var PBE = window._gcPBEST;\n"
   "    Promise.all([PBE.priceData(), typeof PBE.priceChanges === 'function' ? Promise.resolve(PBE.priceChanges()).catch(function(){ return []; }) : []]).then(function(r){\n"
   "      if (over) return;\n"
   "      var ls = {}; PB_LS.forEach(function(k){ var v = localStorage.getItem(k); if (v != null) ls[k] = v; });\n"
   "      url = URL.createObjectURL(new Blob([PB_WORKER], { type: 'text/javascript' }));\n"
   "      wk = new Worker(url, { type: 'module' });\n"
   "      wk.onmessage = function(e){\n"
   "        var d = e.data || {};\n"
   "        if (!d.ok) return fin(d.why || 'no answer');\n"
   "        try {\n"
   "          /* written only if PlanBuilder (another window) did not change its catalog or do this itself meanwhile */\n"
   "          var same = PB_LS.every(function(k){ return localStorage.getItem(k) === (ls[k] == null ? null : ls[k]); });\n"
   "          if (same && localStorage.getItem(PB_DONE) !== 'true') Object.keys(d.set || {}).forEach(function(k){ if (/^pb\\./.test(k)) { if (d.set[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, d.set[k]); } });\n"
   "        } catch (x) { return fin('could not save: ' + (x && x.message || x)); }\n"
   "        fin();\n"
   "      };\n"
   "      wk.onerror = function(e){ fin((e && e.message) || 'worker error'); };\n"
   "      wk.postMessage({ base: location.origin + '/planbuilder/js/', page: r[0], changes: Array.isArray(r[1]) ? r[1] : [], ls: ls });\n"
   "    }).catch(function(x){ fin(String(x && x.message || x)); });\n"
   "  });\n"
   "  return PBP;\n"
   "}"),
]
GROUPS.append(('/* JOBBTNS pbprep */', R_PBPREP))

# 4f. the ◫ Projects list: each row's contract cell (patch CAREADER cell()) found its job by copying and scanning the whole
#     job list, rebuilt the whole estimate list (_gcEST.all) twice and copied the papers list (which also threw away the
#     per-job papers index each time): x 480 rows in the tap's one task. Now once per pass (the memo lasts until the
#     running script ends: the same answers, the lists cannot change in between).
R_PERF2 = [
  ("function projById(pid){ return arr(crm().projects).filter(function(p){ return p && String(p.id) === String(pid); })[0] || null; }",
   "/* JOBBTNS: once per pass (until the running script ends) */\n"
   "var JBM = null;\n"
   "function jbm(){ if (!JBM) { JBM = {}; Promise.resolve().then(function(){ JBM = null; }); } return JBM; }\n"
   "function projById(pid){\n"
   "  var m = jbm(), P = crm().projects, n = Array.isArray(P) ? P.length : -1;\n"
   "  if (m.pP !== P || m.pN !== n) { m.pP = P; m.pN = n; m.pI = new Map(); arr(P).forEach(function(p){ if (!p) return; var k = String(p.id); if (!m.pI.has(k)) m.pI.set(k, p); }); }\n"
   "  return m.pI.get(String(pid)) || null;\n"
   "}"),
  ("function estList(){ var l = null; try {",
   "function estList(){ var m = jbm(); if (!m.est) m.est = estList0(); return m.est; }   /* JOBBTNS */\n"
   "function estList0(){ var l = null; try {"),
  ("function docsNow(){ var b = arr(crm().projectDocs), a = arr(S.docs); return a.length > b.length ? a : b; }",
   "function docsNow(){ var m = jbm(); if (!m.docs) { var b = arr(crm().projectDocs), a = arr(S.docs); m.docs = a.length > b.length ? a : b; } return m.docs; }   /* JOBBTNS */"),
]
GROUPS.append(('/* JOBBTNS perf2 */', R_PERF2))

# 4g. the Projects list's PM cell (patch NUDGE hookPmCell): each row read the whole task list out of storage and hashed
#     4,000 characters of it to see whether its index was current. Now once per pass.
R_PERF3 = [
  ("function index(){\n  var r = raw(), sig = r.length",
   "var IDXP = null;   /* JOBBTNS: the check once per pass (until the running script ends), not once per row */\n"
   "function index(){ if (IDXP && IDXP.o === IDX && IDX.sig && IDX.sig === IDXP.s) return IDX; var o = index0(); if (!IDXP) Promise.resolve().then(function(){ IDXP = null; }); IDXP = { o: o, s: o.sig }; return o; }   /* a change here (IDX.sig = '') is seen at once */\n"
   "function index0(){\n  var r = raw(), sig = r.length"),
]
GROUPS.append(('/* JOBBTNS perf3 */', R_PERF3))

# 3f. the same on this computer: Undo pressed while the purge was reading the list (its awaits) — the purge's write took the
#     lead off again (here and in the cloud) until the 3-minute watch put it back. The “brought back” marks are read again
#     right before each list is written.
R_PURGE3 = [
  ("          var k = keys[i], cur = await window.idbGet(k);",
   "          var k = keys[i], cur = await window.idbGet(k);\n"
   "          var _ck2 = {}; try{ ((window._gcxClearedKeys && window._gcxClearedKeys()) || []).forEach(function(c){ _ck2[c] = 1; }); }catch(e){}   /* JOBBTNS: brought back meanwhile: kept */"),
  ("if(by[type][s0]){ hit2[s0] = 1; return false; } return true; });",
   "if(by[type][s0] && !_ck2[type+':'+s0] && !_ck2[k+':'+s0]){ hit2[s0] = 1; return false; } return true; });"),
]
GROUPS.append(('/* JOBBTNS purge3 */', R_PURGE3))


def fix(path):
    t = open(path, encoding='utf-8').read()
    done = 0
    for mark, reps in GROUPS:
        # each group is applied once: its first new text (with its marker) shows it is in
        if reps[0][1] in t:
            print(path, mark, 'already patched'); continue
        for a, b in reps:
            n = t.count(a)
            assert n == 1, (path, a[:60], n)
        for a, b in reps:
            t = t.replace(a, b)
        done += 1; print(path, mark, 'patched')
    if done:
        open(path, 'w', encoding='utf-8').write(t)


if __name__ == '__main__':
    fix(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
