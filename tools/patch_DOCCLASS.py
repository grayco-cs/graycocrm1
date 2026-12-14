#!/usr/bin/env python3
"""patch DOCCLASS (owner 12/14): GrayCo's own proposal was filed as a sub's scope in Sub Docs (locked off the portal); a sub's company
papers sat in "Documents that need a job"; the folder buttons were navy. The rules: /docclass-core.js (shared with
netlify/functions/_lib/docpost.js); the CRM side: /docclass-ui.js. This script only adds the hooks. Idempotent."""
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'index.html')
t = open(P, encoding='utf-8').read()
MARK = '/* patch DOCCLASS */'
if MARK in t:
    print('already patched'); sys.exit(0)
R = [
 ("cat: CAT[m.kind] || 'Other'",
  "cat: (W._gcDocClass ? W._gcDocClass.cat(m, CAT) : (CAT[m.kind] || 'Other')) " + MARK),
 ("rt.where || ('the job’s ' + (CAT[m.kind] || 'Documents'))",
  "rt.where || ('the job’s ' + (rec ? rec.cat : (CAT[m.kind] || 'Documents')))"),
 ("else if (q.kind === 'kind') f.kind = id;",
  "else if (q.kind === 'kind') f.kind = id;\n    else if (q.kind === 'doctype') { if (id === 'sub_scope') { f.kind = 'scope'; f.audience = 'sub'; } else if (id === 'contract') { f.kind = 'contract'; f.audience = 'customer'; } else f.kind = 'other'; }   /* patch DOCCLASS: Not sure — Customer contract / Sub scope / Other */"),
 ("esc(q.ask) + '</div><div class=\"gcpd-row\">' +",
  "esc(q.ask) + '</div>' + (q.why ? '<div class=\"gcpd-mut\" data-gcpd-qwhy>' + esc(q.why) + '</div>' : '') + '<div class=\"gcpd-row\">' +"),
 ("  var draw = function(v){ row.innerHTML = '<span class=\"gcpd-mut\" style=\"align-self:center\">Who sees it:</span>' + pickHtml(rec.id, v, why, tellWhy(rec.pid)); };",
  "  var draw = function(v){ row.innerHTML = '<span class=\"gcpd-mut\" style=\"align-self:center\">Who sees it:</span>' + pickHtml(rec.id, v, why, tellWhy(rec.pid)); };\n  row.__gcReWhy = function(w, v){ why = w || ''; draw(v || 'crm'); };   /* patch DOCCLASS: a folder move re-checks the lock */"),
 ("try { if (W._gcDocShare && rec) W._gcDocShare.gcpdCard(card, rec); } catch (e) {}",
  "try { if (W._gcDocShare && rec) W._gcDocShare.gcpdCard(card, rec); } catch (e) {}\n      try { if (W._gcDocClass && rec) W._gcDocClass.cardFolder(card, rec); } catch (e) {}   /* patch DOCCLASS: 📂 Folder (re-checks who sees it) */"),
 ("  if (!L.length) return;\n  var box = D.createElement('div'); box.className = 'gcdu'; box.setAttribute('data-gcdu-nojob', '');",
  "  if (!L.length) return;\n  if (W._gcDocClass && W._gcDocClass.needsJob) { try { var jo = arr(crm().projects).filter(function(p){ return p.deleted !== true; }).slice(0, 400).map(function(p){ return '<option value=\"' + esc(p.id) + '\">' + esc(p.name) + (s(p.autoPO) ? ' · PO ' + esc(p.autoPO) : '') + '</option>'; }).join('');\n    W._gcDocClass.needsJob(body, L, { jobs: jo, setDoc: setDoc, queue: queue, ensureRef: ensureRef, docName: docName }); return; } catch (e) {} }   /* patch DOCCLASS: a sub's company papers → the sub; generic names read first */\n  var box = D.createElement('div'); box.className = 'gcdu'; box.setAttribute('data-gcdu-nojob', '');"),
 (".gcdu-chip.on{background:#0F1D2F;border-color:#0F1D2F;color:#fff}",
  ".gcdu-chip.on{background:#fffbeb;border-color:#d97706;color:#1f2937;font-weight:700}"),
 ('e.jsx("button",{style:{...ht,padding:"3px 10px",fontSize:10},onClick:ut=>{ut.stopPropagation(),St(vt)},children:"📎 Upload"})',
  'e.jsx("button",{"data-gcdc-up":vt,style:{padding:"3px 10px",fontSize:10,background:"#fff",color:"#1f2937",border:"1px solid #d97706",borderRadius:8,fontWeight:700,cursor:"pointer"},onClick:ut=>{ut.stopPropagation(),St(vt)},children:"📎 Upload"})'),
 ('children:qt.map(ut=>e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"4px 0"',
  'children:qt.map(ut=>e.jsxs("div",{"data-gcdc-doc":ut.id,style:{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"4px 0"'),
 ('e.jsxs("div",{onClick:()=>F(Dt?null:vt),',
  'e.jsxs("div",{"data-gcdc-folder":vt,onClick:()=>F(Dt?null:vt),'),
 ('<script src="docsuper-core.js"></script>',
  '<script src="docsuper-core.js"></script>\n<script src="docclass-core.js"></script>   <!-- patch DOCCLASS: who a paper is from / to (shared with netlify/functions/_lib/docpost.js) -->\n<script src="docclass-ui.js" defer></script>   <!-- patch DOCCLASS: 📂 Folder / Move to… / 🔎 Re-check filing / a sub\'s company papers -->'),
]
for a, b in R:
    n = t.count(a)
    if n != 1:
        print('anchor not found once (%d): %s' % (n, a[:90])); sys.exit(1)
    t = t.replace(a, b, 1)
open(P, 'w', encoding='utf-8').write(t)
print('patched DOCCLASS (%d hooks)' % len(R))
