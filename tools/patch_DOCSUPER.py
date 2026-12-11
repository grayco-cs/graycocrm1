#!/usr/bin/env python3
"""patch DOCSUPER (owner 12/11): "archive the old documents and always use the most recent or signed documents if i add documents that
are the same again, signed is very important always have on their portal the documents they already signed and show documents needing
signature, sometimes people dont use portal so when i get new documents in i post all the job files at once" + "certified payroll stuff
can be shown to customers, other payroll shouldn't, and other money-paying-to-subs documents, no sub scopes with prices etc allowed in
portals".

  python3 tools/patch_DOCSUPER.py [index.html]

  · loads /docsuper-core.js (window.GCDocSuper — the same file the portal server uses) before bigplans-core.js;
  · <script id="gc-patch-zipimp"> (the 📦 Import files dialog): tools/docsuper_part.js goes in before the sheet, and the dialog uses it —
    "🔁 Same document, more than one version" groups with "Keep:" per group, a chip under each file, the footer count; on Import the older
    versions are archived (kept on the job, off every portal, never deleted), the job's own older versions too once the kept one is saved;
    certified payroll → portal box ON, category Certified Payroll; sub money paperwork → box off and locked; 🗄 Show archived / ↩ Restore
    on the job's Files & Docs. Afterwards tools/zipimport_tail.js is rewritten to the page's patched script body (as BULKSIGN does), so
    ZIPIMPORT stays "already patched".
The other files of this patch are edited in place (docver-core.js, netlify/functions/portal.js, portal.html).
Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*DOCSUPER*/'
if MARK in src:
    print('already patched')
    sys.exit(0)
part = open(os.path.join(HERE, 'docsuper_part.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in part.lower(), 'no </script> inside docsuper_part.js'
assert part.count(MARK) == 1

# 0. the shared rules, next to the other shared core files
CORE = '<script src="bigplans-core.js"></script>'
assert src.count(CORE) == 1 and src.count('<script src="docsuper-core.js">') == 0
src = src.replace(CORE, '<script src="docsuper-core.js"></script>   <!-- patch DOCSUPER: shared with netlify/functions/portal.js -->\n' + CORE)

open_tag = '<script id="gc-patch-zipimp">\n'
assert src.count(open_tag) == 1, ('ZIPIMPORT script', src.count(open_tag))
a = src.index(open_tag) + len(open_tag)
b = src.index('\n</script>', a)
blk = src[a:b]


def rep(old, new, what):
    global blk
    assert blk.count(old) == 1, (what, blk.count(old))
    assert src.count(old) == 1, (what + ' (whole page)', src.count(old))
    blk = blk.replace(old, new)


rep("/* ── the sheet ── */\nvar S = null;", part + "\n\n/* ── the sheet ── */\nvar S = null;", 'the sheet')
# money papers + the file's modified date, when a file is read
rep("var why = internalWhy(o.path);",
    "var dsM = dsMoney(o), why = dsM === 'certpay' ? '' : dsM === 'submoney' ? 'sub money paperwork' : internalWhy(o.path);   /* patch DOCSUPER: certified payroll may go to the customer; sub money never */", 'addRow why')
rep("get: o.get, zipName: o.zipName || '',", "get: o.get, zipName: o.zipName || '', mtime: +o.mtime || 0,", 'addRow mtime')
rep("  applyFolder(r);   /* patch PORTALFIX: the folder's instruction */",
    "  applyFolder(r);   /* patch PORTALFIX: the folder's instruction */\n  dsRowMoney(r, dsM);   /* patch DOCSUPER (after the folder: \"not for any portal\" still wins) */", 'addRow money')
rep("addRow({ path: n, name: nm, size: size, zipName: f.name, get:", "addRow({ path: n, name: nm, size: size, zipName: f.name, mtime: e.date ? +e.date : 0, get:", 'zip mtime')
rep("addRow({ path: s(f.webkitRelativePath) || f.name, name: f.name, size: f.size, type: f.type, get:",
    "addRow({ path: s(f.webkitRelativePath) || f.name, name: f.name, size: f.size, type: f.type, mtime: f.lastModified || 0, get:", 'file mtime')
rep("  try { await bsAfter(); } catch (e) { warn(e); }   /* patch BULKSIGN */\n  applyMode(); paint();",
    "  try { await bsAfter(); } catch (e) { warn(e); }   /* patch BULKSIGN */\n  try { dsAfter(); } catch (e) { warn(e); }   /* patch DOCSUPER */\n  applyMode(); paint();", 'after read')
# the preview
rep("  var h = '';\n  groups.forEach(function(g, x){", "  var h = ''; try { h = dsHtml(); } catch (e) { warn(e); }   /* patch DOCSUPER: the version groups first */\n  groups.forEach(function(g, x){", 'paint groups')
rep("rowHow(r) + bsTag(r) + '</small>", "rowHow(r) + bsTag(r) + dsTag(r) + '</small>", 'row chip')
rep("(r.portalRule === 'never' || r.portalRule === 'readme' ? ' disabled' : '')", "(r.portalRule === 'never' || r.portalRule === 'readme' || r.subMoney ? ' disabled' : '')", 'portal lock')
rep("(r.portalWhy ? '<br><span class=\"why\">' + (r.portal ? '⚠ looks like ' : 'Off: looks like ') + esc(r.portalWhy) + ' — never shown to customers' + (r.portal ? ' (you turned it on)' : '') + '</span>' : '')",
    "(r.subMoney ? '<br><span class=\"why\" data-ds-money=\"sub\">Sub money paperwork — never shown to customers</span>' : r.certPay && r.portal ? '<br><span class=\"why cp\" data-ds-money=\"cert\">Certified payroll — OK for the customer’s portal</span>' : r.portalWhy ? '<br><span class=\"why\">' + (r.portal ? '⚠ looks like ' : 'Off: looks like ') + esc(r.portalWhy) + ' — never shown to customers' + (r.portal ? ' (you turned it on)' : '') + '</span>' : '')", 'portal words')
rep("  bsFoot(F);   /* patch BULKSIGN: the summary before anything is saved */",
    "  bsFoot(F);   /* patch BULKSIGN: the summary before anything is saved */\n  try { dsWire(L); dsFoot(F); } catch (e) { warn(e); }   /* patch DOCSUPER */", 'foot')
rep("function loadDups(){ return docsNow().then(function(all){ if (S) { S.dups = docIndex(all); paint(); } }); }",
    "function loadDups(){ return docsNow().then(function(all){ if (S) { S.dups = docIndex(all); S.dsDocs = all; paint(); } }); }   /* patch DOCSUPER: the job's files for the version groups */", 'loadDups')
# the import
rep("  var bsItems = S.rows.filter(function(r){ return r.pid === '__skip'; }).map(function(){ return { left: true }; });",
    "  var bsItems = S.rows.filter(function(r){ return r.pid === '__skip'; }).map(function(){ return { left: true }; });\n  var dsRun = null; try { dsRun = dsPrep(bsAll, dups); } catch (e) { warn(e); }   /* patch DOCSUPER */", 'run start')
rep("var rec = docRec(r.pid, ent, meta, bid, by); bsStampF(rec, r.bs);", "var rec = docRec(r.pid, ent, meta, bid, by); bsStampF(rec, r.bs); dsStamp(rec, r, ent, dsRun);   /* patch DOCSUPER */", 'run record')
rep("  if (recs.length) await addDocs(recs.splice(0));\n  var bsCtOut",
    "  if (recs.length) await addDocs(recs.splice(0));\n  var dsOut = { archived: 0, back: 0, log: [] }; try { dsOut = await dsFinish(dsRun); } catch (e) { warn(e); }   /* patch DOCSUPER: the job's own older versions */\n  var bsCtOut", 'run finish')
rep("  prog.textContent = 'Saving the import log…';\n", "  batch.versions = dsOut.log;   /* patch DOCSUPER */\n  prog.textContent = 'Saving the import log…';\n", 'run log')
rep("var h = bsDone(bsO, bsCtOut) + '<div class=\"sum\">", "var h = bsDone(bsO, bsCtOut) + dsDone(dsOut) + '<div class=\"sum\">", 'done html')
# the job's Files & Docs (the 3 s local watch — no cloud request)
rep("  pdPaint();   /* patch PORTALFIX3 */", "  pdPaint();   /* patch PORTALFIX3 */\n  dsPaint();   /* patch DOCSUPER: 🗄 Show archived */", 'watch')
# console
rep("portalRule: r.portalRule || '', bs: r.bs || null,", "portalRule: r.portalRule || '', bs: r.bs || null, certPay: !!r.certPay, subMoney: !!r.subMoney, ds: S.dsIx && S.dsIx['row:' + r.id] ? S.dsIx['row:' + r.id].m.status : '',", 'state')
rep("W._gcZipImport = { open: open,", "W._gcZipImport = { open: open, ds: function(){ return S ? S.ds || [] : []; }, dsRestore: dsRestore, dsPaint: dsPaint,", 'console')

assert blk.count(MARK) == 1
src = src[:a] + blk + src[b:]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
if os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html')):
    open(os.path.join(HERE, 'zipimport_tail.js'), 'w', encoding='utf-8').write(blk + '\n')
print('DOCSUPER ok')
