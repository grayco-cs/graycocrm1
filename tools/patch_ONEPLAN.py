#!/usr/bin/env python3
"""patch ONEPLAN — plans are added once and show everywhere (owner 12/23).

  python3 tools/patch_ONEPLAN.py [index.html]

  index.html:
    · loads /oneplan.js (the shared list on the project's Documents and Plans & Bidding and on the lead);
    · files dropped on a lead / project keep the folder they had in a big ZIP; the same drop tells the shared list;
    · the lead's 📐 Plans & files and the job's "Plans for this bid" get the shared list;
    · Files & Docs → Documents → 📎 Upload: a ZIP is opened with our own copy of the unpacker, its folders are kept, and a file that is
      in the folder already is not added a second time;
    · 📢 Put on bid portal says which files were left out; every way of posting refreshes the shared list;
    · 📂 Manage: files unpacked from a big ZIP keep their folder; opening it first brings the lead's / job's new plans.
  The rules: netlify/functions/_lib/oneplan.js. A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.abspath(os.path.join(HERE, '..')), 'index.html')
src = open(ipath, encoding='utf-8').read()
if 'patch ONEPLAN' in src:
    print('already patched'); sys.exit(0)

def rep(old, new, n=1):
    global src
    assert src.count(old) == n, 'anchor found %d times, not %d: %s' % (src.count(old), n, old[:80])
    src = src.replace(old, new)

# 1 · the Lead Inbox: dropped files, the job's plan rows, "Plans for this bid"
rep("cat: 'Plans/Drawings', name: d.name || 'plan.pdf', size: d.size || 0, type: d.type || 'application/pdf', data: d.ref, ref: d.ref, hash: d.hash || '', uploaded: today(), by: myName(), fromLead: leadId || '', kind: d.kind || '', updatedAt: nowIso() }; }",
    "cat: 'Plans/Drawings', name: d.name || 'plan.pdf', size: d.size || 0, type: d.type || 'application/pdf', data: d.ref, ref: d.ref, hash: d.hash || '', uploaded: today(), by: myName(), fromLead: leadId || '', kind: d.kind || '', folder: d.folder || '', fromZip: d.fromZip || '' /* patch ONEPLAN */, updatedAt: nowIso() }; }")
rep("  var out = [];\n  return Array.prototype.reduce.call(files, function(p, f){ return p.then(function(){ return window._gcStoreFile(f, { kind: 'doc', name: f.name }).then(function(r){ if (r && r.ref) out.push({ ref: r.ref,",
    "  var out = [], OP = window._gcOnePlan;\n  if (OP && !files.__op) return OP.ready(files).then(function(fs){ fs.__op = true; return storeDropped(fs); });   /* patch ONEPLAN: a big ZIP is unpacked first */\n  return Array.prototype.reduce.call(files, function(p, f){ return p.then(function(){ return window._gcStoreFile(f, { kind: 'doc', name: f.name }).then(function(r){ if (r && r.ref) out.push({ folder: s(f.gcFolder), fromZip: s(f.gcZip), ref: r.ref,")
rep("saved on the lead'); render(); return docs.length; });", "saved on the lead'); render(); if (window._gcOnePlan) window._gcOnePlan.fresh({ lead: id }); /* patch ONEPLAN */ return docs.length; });")
rep("' added to Plans & Bidding'); later(mountPlans, 300); return n; });", "' added to Plans & Bidding'); later(mountPlans, 300); if (window._gcOnePlan) window._gcOnePlan.fresh({ project: pid }); /* patch ONEPLAN */ return n; });")
rep("  if (cur.getAttribute('data-sig') === sig && cur.parentElement === row.parentElement) return;\n", "  if (window._gcOnePlan) window._gcOnePlan.look({ project: pid });   /* patch ONEPLAN */\n  if (cur.getAttribute('data-sig') === sig && cur.parentElement === row.parentElement) return;\n")
rep("  if (!docs.length) h += '<div class=\"r\"><span class=\"mini\">No plan files on this job yet.</span></div>';\n", "  h += window._gcOnePlan ? window._gcOnePlan.slot({ project: pid }) : '';   /* patch ONEPLAN: the bid job's and the lead's, and what is in a ZIP */\n  if (!docs.length) h += '<div class=\"r\"><span class=\"mini\">No plan files on this job yet.</span></div>';\n")
rep("  assign: assign, dismiss: dismiss, merge: merge, createJob: createJob,", "  dropOnLead: dropOnLead, dropOnJob: dropOnJob,   /* patch ONEPLAN */\n  assign: assign, dismiss: dismiss, merge: merge, createJob: createJob,")
# 2 · the lead's panel (both layouts)
rep("    + (!pl.files.length && !pl.links.length ? '<div class=\"note\">No plans yet.</div>' : '')\n", "    + (!pl.files.length && !pl.links.length ? '<div class=\"note\">No plans yet.</div>' : '')\n    + (W._gcOnePlan && s(l.id) ? W._gcOnePlan.slot({ lead: s(l.id) }) : '')   /* patch ONEPLAN */\n")
# 3 · Documents → Upload
rep('_s.src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";await new Promise(function(r,j){_s.onload=r;_s.onerror=j;document.head.appendChild(_s)})}var _ab=await ut.arrayBuffer()',
    '_s.src="/vendor/jszip-3.10.1.min.js"/* patch ONEPLAN: our own copy */;await new Promise(function(r,j){_s.onload=r;_s.onerror=j;document.head.appendChild(_s)})}var _ab=await ut.arrayBuffer()')
rep('nt(function(gn){return[].concat(gn,[{id:$t("DOC"),pid:j.id,cat:vt,name:_basename,size:_blob.size,type:_type,data:_dataUrl,uploaded:Lt(),by:n.name}])});_total++}',
    'var _opd={id:$t("DOC"),pid:j.id,cat:vt,name:_basename,size:_blob.size,type:_type,data:_dataUrl,uploaded:Lt(),by:n.name,folder:_fn.split("/").slice(0,-1).filter(Boolean).join(" / ").slice(0,160),fromZip:ut.name,createdAt:new Date().toISOString()},_oph=window._gcOnePlan?await window._gcOnePlan.sha(_blob):"";/* patch ONEPLAN: its folder, and never the same file twice */await new Promise(function(_opr){nt(function(gn){return window._gcOnePlan?window._gcOnePlan.join(gn,_opd,_oph):[].concat(gn,[_opd])});_opr()});_total++}')
rep('await new Promise(function(resolve){var Xt=new FileReader();Xt.onload=function(Bt){nt(function(gn){return[].concat(gn,[{id:$t("DOC"),pid:j.id,cat:vt,name:ut.name,size:ut.size,type:ut.type,data:Bt.target.result,uploaded:Lt(),by:n.name}])});_total++;resolve()};Xt.readAsDataURL(ut)})',
    'var _oph2=window._gcOnePlan?await window._gcOnePlan.sha(ut):"";await new Promise(function(resolve){var Xt=new FileReader();Xt.onload=function(Bt){var _opd={id:$t("DOC"),pid:j.id,cat:vt,name:ut.name,size:ut.size,type:ut.type,data:Bt.target.result,uploaded:Lt(),by:n.name,createdAt:new Date().toISOString()};nt(function(gn){return window._gcOnePlan?window._gcOnePlan.join(gn,_opd,_oph2):[].concat(gn,[_opd])});_total++;resolve()};Xt.readAsDataURL(ut)})')
# 3b · Files & Docs (the job's files): the shared list under it, and the same file is not added twice
rep('if(!_res.length)return;Wn(_ps=>_ps.map(_p=>_p.id===j.id?{..._p,files:[...(_p.files||[]),..._res]}:_p));_res.forEach(function(_rf){nt(',
    'if(window._gcOnePlan&&_res.length){const _opk=await window._gcOnePlan.newOnly(j,_res);if(_opk.length<_res.length)se((_res.length-_opk.length)+" already on this job");_res.length=0;_res.push(..._opk)}/* patch ONEPLAN */if(!_res.length){_ev.target.value="";return}Wn(_ps=>_ps.map(_p=>_p.id===j.id?{..._p,files:[...(_p.files||[]),..._res]}:_p));_res.forEach(function(_rf){nt(')
rep('children:"📎 Upload Files"})]})]})]}),!(j.files&&j.files.length)?',
    'children:"📎 Upload Files"})]})]})]}),e.jsx("div",{"data-op-box":"1","data-op-p":j.id,ref:function(_el){if(_el&&window._gcOnePlan)window._gcOnePlan.mountEl(_el,j.id)}},"op"+j.id)/* patch ONEPLAN: the same plans as the bid job and the lead */,!(j.files&&j.files.length)?')
# 3c · the phone's job page: 📄 Documents (both screens that open it)
rep("</div></div><div data-fs-log></div>',", "</div></div>' + (docs && W._gcOnePlan ? W._gcOnePlan.slot({ project: s(pid) }) : '') /* patch ONEPLAN */ + '<div data-fs-log></div>',")
rep("    '<div class=\"gcji-sec\">📁 All files <small>", "    (W._gcOnePlan ? W._gcOnePlan.slot({ project: s(p.id) }) : '') +   /* patch ONEPLAN */\n    '<div class=\"gcji-sec\">📁 All files <small>")
# 4 · posting
rep("  body.files = files; body.links = links;\n", "  body.files = files; body.links = links;\n  body.filesLeft = UI.files.filter(function(f){ return f && f.ref && !files.some(function(x){ return x.ref === f.ref; }); }).map(function(f){ return { ref: f.ref, name: f.name, size: f.size }; });   /* patch ONEPLAN: left out by a person → stays off */\n")
rep("(r.files ? ' · ' + r.files + ' file(s) shared' : '')", "(r.files ? ' · ' + r.files + ' file(s) shared' : '') + (r.waiting ? ' · ' + r.waiting + ' from the ZIP wait for your OK in Plans' : '') /* patch ONEPLAN */", 2)
rep("    remember(c, r);\n    JOBS.at = 0; jobs(true).then(paint);\n", "    remember(c, r);\n    if (W._gcOnePlan) W._gcOnePlan.fresh(c.pid ? { project: c.pid } : { lead: c.leadId });   /* patch ONEPLAN */\n    JOBS.at = 0; jobs(true).then(paint);\n")
rep("    return fn('bid-hub', body).then(function(){ done++; }, function(e){ fail.push(", "    return fn('bid-hub', body).then(function(){ done++; if (W._gcOnePlan) W._gcOnePlan.fresh({ lead: id }); /* patch ONEPLAN: its plans go with it */ }, function(e){ fail.push(")
rep("    try { if (p && W._gcBidEst && W._gcBidEst.link) W._gcBidEst.link(r.jobId, s(p.id)); } catch (e) { warn(e); }\n", "    try { if (p && W._gcBidEst && W._gcBidEst.link) W._gcBidEst.link(r.jobId, s(p.id)); } catch (e) { warn(e); }\n    try { if (W._gcOnePlan && (p || l)) W._gcOnePlan.fresh(p ? { project: s(p.id) } : { lead: s(l.id) }); } catch (e) { warn(e); }   /* patch ONEPLAN */\n")
rep("    if (!opts.groups) { persist(); }\n    return Object.assign({ ok: true }, r);", "    if (!opts.groups) { persist(); }\n    try { if (W._gcOnePlan && p) W._gcOnePlan.fresh({ project: s(p.id) }); } catch (e) {}   /* patch ONEPLAN */\n    return Object.assign({ ok: true }, r);")
# 5 · 📂 Manage
rep("files: fl, planSet: W.GCPlanSplit ? W.GCPlanSplit.tagOf(f) : null }); got++;", "files: fl, folder: s(f.gcFolder) /* patch ONEPLAN */, planSet: W.GCPlanSplit ? W.GCPlanSplit.tagOf(f) : null }); got++;")
rep("size: it.size, category: cat, planSet: it.planSet || null };", "size: it.size, category: cat, folder: it.folder || undefined, planSet: it.planSet || null };")
rep("if (M.jobId !== id) return; M.data = r; M.err = '';\n", "if (M.jobId !== id) return; M.data = r; M.err = '';\n    if (W._gcOnePlan && M.opd !== id) { M.opd = id; W._gcOnePlan.forJob(r.job).then(function(k){ if (k && M.jobId === id) load(); }, function(){}); }   /* patch ONEPLAN: the lead's / job's new plans are here too */\n")
# 6 · the script
src = src.rstrip('\n') + '\n<script src="oneplan.js"></script>   <!-- patch ONEPLAN: plans added once show on the bid job, the lead and the project -->\n'
open(ipath, 'w', encoding='utf-8').write(src)
print('patched')
