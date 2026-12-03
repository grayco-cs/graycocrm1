#!/usr/bin/env python3
"""Idempotent patch SUBJOBS (owner 12/3): "When I click Subs and click the sub I should be able to click their sub portal on their
profile. I want to be able to add jobs into their sub portals if they are on the jobs from here. Also add subs from projects, and
when I add them there it adds the project in their portal."
- Sub profile (Subs -> a sub): 🔗 Sub portal (link status, Send link, Copy link), 👁 View their portal (admins / office / PMs, a
  read-only preview the server makes), 🏗 Jobs (tap -> job), ➕ Add to a job, Remove from job (archived, never deleted).
- Every way a sub goes on a job writes the same project.subs row tied by subId (window._gcSubJobs.applyAdd): 👷 Subs & portal ➕,
  the job's Subs & Vendors form (exact-name link + E-mail / Phone / Contact from the profile), the 💎 project hub's 👷 Subs tab
  (its old browser-only list migrated on read), the scope sender. Remove = status 'Removed' + removedAt / removedBy.
- Job header: 🏠 Customer portal next to 📸 Open in GrayCo Photos (login, sent / opened, welcome, messages, read-only preview).
Server side: tools/patch_SUBJOBS_fn.py. Runtime: tools/subjobs_tail.js (appended). Console: window._gcSubJobs.state()"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_SUBJOBS__'
if MARK in t: print('SUBJOBS: already patched'); sys.exit(0)
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('SUBJOBS anchor', n, old[:100]); t = t.replace(old, new)

# 1. patch SUB's helpers for the runtime (one save path: saveProjects(…, {person:true}))
once("window._gcSubHub = { open: hub, sync: sync, thread: thread, state: function(){ return ST; }, file: fileEvents, scope: scopeEditor, link: linkSheet, bidQuestions: bidQSheet, loadBidQ: loadBidQ, bidState: function(){ return BQ; }, };",
     "window._gcSubHub = { open: hub, sync: sync, thread: thread, state: function(){ return ST; }, file: fileEvents, scope: scopeEditor, link: linkSheet, bidQuestions: bidQSheet, loadBidQ: loadBidQ, bidState: function(){ return BQ; },\n"
     "  saveProjects: saveProjects, subsList: subsList, subFor: subFor, sheet: sheet, api: api, changeSub: changeSub, me: me, addSub: addSubSheet, welcome: welcomeSheet, unreadOf: unreadOf, proj: proj, toast: toast, copy: copy, };   /* patch SUBJOBS: for tools/subjobs_tail.js */")

# 2. 👷 ➕ Add a sub to this job: the one row (revives an archived one) + the "added" notice
once("    var o = {}; o[pid] = function(q){ q.subs = Array.isArray(q.subs) ? q.subs.slice() : []; if (rowIndex(q, sb.id, sb.name) > -1) return; q.subs.push(",
     "    var tr0 = sh.body.querySelector('#as-trade').value, res0 = '';   /* patch SUBJOBS: the one row (window._gcSubJobs.applyAdd) */\n"
     "    var o = {}; o[pid] = function(q){ if (window._gcSubJobs) { res0 = window._gcSubJobs.applyAdd(q, sb, tr0, { via: 'job subs sheet', by: me() }); return; } q.subs = Array.isArray(q.subs) ? q.subs.slice() : []; if (rowIndex(q, sb.id, sb.name) > -1) return; q.subs.push(")
once("    saveProjects(o, { person: true }).then(function(){ toast(sb.name + ' added'); sh.close(); });",
     "    saveProjects(o, { person: true }).then(function(){ toast(res0 === 'already' ? sb.name + ' is already on this job' : sb.name + ' added'); sh.close(); if (window._gcSubJobs && res0 !== 'already') window._gcSubJobs.added(pid, sb.id); });")
# 3. 👷 hub: an archived (Removed) row is not listed among the job's subs
once("var u = unreadOf(pid), rows = Array.isArray(p.subs) ? p.subs : [];",
     "var u = unreadOf(pid), rows = (Array.isArray(p.subs) ? p.subs : []).filter(function(r){ return !(window._gcSubJobs && window._gcSubJobs.isRemoved(r)); });   /* patch SUBJOBS */")

# 4. the scope sender: an archived row is "not on the job"; adding revives it (the same row)
once("var p = proj(pid), on = arr(p && p.subs).some(function(r){ var m = subMatch(r); return m && s(m.id) === s(c.id) && !/reject|declin/i.test(s(r.status)); });",
     "var p = proj(pid), on = arr(p && p.subs).some(function(r){ var m = subMatch(r); return m && s(m.id) === s(c.id) && !/reject|declin/i.test(s(r.status)) && !(W._gcSubJobs && W._gcSubJobs.isRemoved(r)); });   /* patch SUBJOBS */")
once("q.subs = arr(p.subs).concat([{ name: c.name, trade: c.trade || '', status: 'Bidding', subId: c.id, addedAt: at, addedBy: myName(), via: 'scope sent' }]); q.updatedAt = at; return q; });",
     "if (W._gcSubJobs) W._gcSubJobs.applyAdd(q, { id: c.id, name: c.name, trade: c.trade }, c.trade || '', { status: 'Bidding', via: 'scope sent', by: myName() }); else /* patch SUBJOBS: the one row */ q.subs = arr(p.subs).concat([{ name: c.name, trade: c.trade || '', status: 'Bidding', subId: c.id, addedAt: at, addedBy: myName(), via: 'scope sent' }]); q.updatedAt = at; return q; });")

# 5. the job page's Subs & Vendors form (React): statuses, save (tie by subId), remove (archive), the e-mail fill
once('const G=["Bidding","Awarded","In Progress","Complete","Rejected"],St={Bidding:"#f59e0b",Awarded:"#2563eb","In Progress":"#7c3aed",Complete:"#22c55e",Rejected:"#ef4444"}',
     'const G=["Bidding","Awarded","In Progress","Complete","Rejected","Removed"],St={Bidding:"#f59e0b",Awarded:"#2563eb","In Progress":"#7c3aed",Complete:"#22c55e",Rejected:"#ef4444",Removed:"#94a3b8"}/* patch SUBJOBS: + Removed (archived) */')
once('us=()=>{if(!Bt.name){se("Sub/vendor name required");return}const Ze=ut===null,nn=[...j.subs||[]],V=Ze?{...Bt,id:$t("PSB"),addedBy:n.name,addedDate:Lt()}:{...nn[ut],...Bt};if(Ze?nn.push(V):nn[ut]=V,',
     'us=()=>{if(!Bt.name){se("Sub/vendor name required");return}const __sj=window._gcSubJobs,__B=__sj?__sj.linkForm(Bt):Bt,nn=[...j.subs||[]];let __ix=ut;if(__ix===null&&__sj){const __k=__sj.findRow(nn,__B);if(__k>-1)__ix=__k}const Ze=__ix===null,__rv=!Ze&&ut===null,V=Ze?{...__B,id:$t("PSB"),addedBy:n.name,addedDate:Lt(),addedVia:"job subs & vendors"}:__sj?__sj.revive({...nn[__ix],...__B},n.name,__B.status):{...nn[__ix],...__B};/* patch SUBJOBS: tied to the Subs list by subId; a sub already on the job (or archived) is updated / revived, never twice */if(Ze?nn.push(V):nn[__ix]=V,__sj&&__sj.formSaved(j.id,V,Ze||__rv),')
once('gr=Ze=>{if(!confirm("Remove this sub/vendor from the project?"))return;const nn=[...j.subs||[]];nn.splice(Ze,1),Wn(V=>V.map(pe=>pe.id===j.id?{...pe,subs:nn}:pe)),se("Removed")}',
     'gr=Ze=>{const nn=[...j.subs||[]];if(!nn[Ze])return;nn[Ze]=window._gcSubJobs?window._gcSubJobs.archive(nn[Ze],n.name):{...nn[Ze],prevStatus:nn[Ze].status,status:"Removed",removedAt:new Date().toISOString(),removedBy:n.name},Wn(V=>V.map(pe=>pe.id===j.id?{...pe,subs:nn}:pe)),se("Removed from the job — archived (kept in the records)")}/* patch SUBJOBS: archive, never delete; no blocking dialog */')
once('Yr=(Ze,nn)=>{const V={...vt};Object.keys(vt).forEach(pe=>{Ze[pe]!==void 0&&(V[pe]=Ze[pe])}),gn(V),Xt(nn),Dt(!0)}',
     'Yr=(Ze,nn)=>{const V={...vt};Object.keys(vt).forEach(pe=>{Ze[pe]!==void 0&&(V[pe]=Ze[pe])}),gn(window._gcSubJobs?window._gcSubJobs.prefill(V,Ze):V)/* patch SUBJOBS: empty E-mail / Phone / Contact from the sub\'s profile */,Xt(nn),Dt(!0)}')
once('e.jsx("input",{style:R,list:"proj_sub_list",value:Bt.name,onChange:Ze=>gn({...Bt,name:Ze.target.value})})',
     'e.jsx("input",{style:R,list:"proj_sub_list",value:Bt.name,onChange:Ze=>gn(window._gcSubJobs?window._gcSubJobs.pick(Bt,Ze.target.value):{...Bt,name:Ze.target.value})})/* patch SUBJOBS: a picked sub fills the empty contact fields */')
once('e.jsx(re,{l:"Email",children:e.jsx("input",{style:R,type:"email",value:Bt.email,onChange:Ze=>gn({...Bt,email:Ze.target.value})})})',
     'e.jsx(re,{l:"Email",children:[e.jsx("input",{style:R,type:"email",value:Bt.email,onChange:Ze=>gn({...Bt,email:Ze.target.value})},"i"),window._gcSubJobs?e.jsx("span",{children:window._gcSubJobs.emailHint(e,Bt)},"h"):null]})/* patch SUBJOBS: no e-mail on the profile → a hint / Save to profile */')

# 6. the sub's profile (Subs → a sub): 🔗 Sub portal + 🏗 Jobs
once('dangerouslySetInnerHTML:{__html:window._gcPortalSub.detail(w)}}):null/* patch PORTALSUBS: the portal account + its papers */',
     'dangerouslySetInnerHTML:{__html:window._gcPortalSub.detail(w)}}):null/* patch PORTALSUBS: the portal account + its papers */,window._gcSubJobs?e.jsx("div",{"data-gcsj-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubJobs.profileHtml(w)}}):null/* patch SUBJOBS: 🔗 Sub portal · 🏗 Jobs */')

# 7. the 💎 project hub's 👷 Subs tab: the job's own rows (project.subs) + its old browser-only list, migrated on read
once("      hubSubs.length ? hubSubs.map(function(s,i){\n        return '<div style=\"padding:10px;border-bottom:1px solid #1e3a5f;display:flex;align-items:center;gap:10px;\">'+",
     "      window._gcSubJobs ? window._gcSubJobs.hubTabHtml(pid, hubSubs) /* patch SUBJOBS */ : hubSubs.length ? hubSubs.map(function(s,i){\n        return '<div style=\"padding:10px;border-bottom:1px solid #1e3a5f;display:flex;align-items:center;gap:10px;\">'+")
once("  addSub: function(pid){\n    var name = prompt('Subcontractor name:','');",
     "  addSub: function(pid){\n    if (window._gcSubHub && window._gcSubHub.addSub) return window._gcSubHub.addSub(pid, function(){ try { window.gcProjectHub.setTab('subs', pid); } catch (e) {} });   /* patch SUBJOBS: the 👷 add sheet — the same project.subs row, no prompts */\n    var name = prompt('Subcontractor name:','');")
once("  removeSub: function(pid,i){\n    var items = hubLoad(pid,'subs',[]); items.splice(i,1);",
     "  removeSub: function(pid,i){\n    var items = hubLoad(pid,'subs',[]); if (items[i]) items[i] = Object.assign({}, items[i], { removedAt: new Date().toISOString() });   /* patch SUBJOBS: archived, not deleted */")

# 8. job header: 🏠 Customer portal next to 📸 Open in GrayCo Photos
once("if(existing && existing.getAttribute('data-pid')===proj.id && existing.getAttribute('data-cc')===(url?'1':'0') && ",
     "var _cpOk=!!(window._gcSubJobs&&window._gcSubJobs.custOk(proj));   /* patch SUBJOBS */\n      if(existing && existing.getAttribute('data-pid')===proj.id && existing.getAttribute('data-cc')===(url?'1':'0') && existing.getAttribute('data-cp')===(_cpOk?'1':'0') && ")
once("row.setAttribute('data-pid', proj.id); row.setAttribute('data-cc', url?'1':'0');",
     "row.setAttribute('data-pid', proj.id); row.setAttribute('data-cc', url?'1':'0'); row.setAttribute('data-cp', _cpOk?'1':'0');")
once("+'font-size:12px;font-weight:800;font-family:inherit\">📸 Open in GrayCo Photos</button>'\n",
     "+'font-size:12px;font-weight:800;font-family:inherit\">📸 Open in GrayCo Photos</button>'\n        +(_cpOk?window._gcSubJobs.custBtnHtml(proj):'')   /* patch SUBJOBS: 🏠 Customer portal */\n")

# 9. the runtime
tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'subjobs_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and MARK in tail
t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('SUBJOBS: patched')
