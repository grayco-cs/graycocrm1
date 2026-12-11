#!/usr/bin/env python3
"""patch DOCSHARE (owner 12/11): "when i post documents in projects click if visible on portal, email, or just in crm" + "email means
I email or text them, most will be on portal".

  python3 tools/patch_DOCSHARE.py [index.html]

  · <script id="gc-patch-docsharepick"> (tools/docshare_part.js, window._gcDocShare) goes in just before the 📦 Import files dialog's
    script: the rules (what may never be shown to a customer), the three choices 🔒 CRM only / 👁 Show on portal / 📣 Portal + let the
    customer know (✉️ E-mail / 📱 Text), "Set all files", the job's Files & Docs "Who sees this job's documents" (chips, CRM only ↔ portal)
    and the Files & Docs "📎 Upload Files" → the Import dialog on that job;
  · <script id="gc-patch-zipimp">: tools/docshare_zip.js before the sheet, and the dialog uses it (each file's choice instead of the
    portal box — the box stays, hidden, in step — "Set all files", ✉️ / 📱 at the foot, one 📣 message per job on Import, the summary);
    afterwards tools/zipimport_tail.js is rewritten to the page's patched script body (as DOCSUPER does);
  · <script id="gc-patch-portaldocs2"> (📄 Post job files): the batch control, each posted file's choice, the 📣 message per job.
netlify/functions/portal.js (action share-notice + the approved text) is edited in place.
Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*DOCSHARE*/'

# 0. (runs on its own, also on an already patched page) DOCSUPER's sub-money rule blocks only the CUSTOMER portal: a paper in a
#    "Show in Sub Portal" folder (e.g. "Drywall scope.pdf") still goes to the subs — shareSubs, hidden from the customer, not internal.
SUBFIX = [
    ("  else if (k === 'submoney') { r.subMoney = true; r.portal = false; r.portalWhy = r.portalWhy || 'sub money paperwork'; r.portalNote = ''; }",
     "  else if (k === 'submoney' && r.portalRule === 'subs') { r.subSideMoney = true; r.portal = false; }   /* patch DOCSHARE: a sub-folder paper still goes to the subs — only the customer is blocked */\n"
     "  else if (k === 'submoney') { r.subMoney = true; r.portal = false; r.portalWhy = r.portalWhy || 'sub money paperwork'; r.portalNote = ''; }"),
    ("  if (r.subMoney) { rec.subMoney = true;",
     "  if (r.subSideMoney && !r.subMoney) { rec.subSideMoney = true; rec.portalShare = false; rec.portalLive = false; rec.hideFromCustomer = true; rec.portalOffWhy = 'Sub money paperwork — sub portal only, never shown to customers'; delete rec.portalLiveAt; delete rec.portalLiveBy; }   /* patch DOCSHARE */\n"
     "  if (r.subMoney) { rec.subMoney = true;"),
]
_sub0 = src
for _o, _n in SUBFIX:
    if _n in src:
        continue
    assert src.count(_o) == 1, 'sub fix anchor: ' + _o[:60]
    src = src.replace(_o, _n)
if src != _sub0:
    open(path, 'w', encoding='utf-8').write(src)
    print('DOCSHARE sub-portal fix ok')

if MARK in src or 'id="gc-patch-docsharepick"' in src:
    print('already patched')
    sys.exit(0)
part = open(os.path.join(HERE, 'docshare_part.js'), encoding='utf-8').read().rstrip('\n')
zpart = open(os.path.join(HERE, 'docshare_zip.js'), encoding='utf-8').read().rstrip('\n')
for x in (part, zpart):
    assert '</script' not in x.lower(), 'no </script> inside the parts'
assert zpart.count(MARK) == 1 and part.count(MARK) == 0


def one(text, old, what):
    assert text.count(old) == 1, (what, text.count(old))


# 1. the shared block, before the Import dialog's script
ZTAG = '<script id="gc-patch-zipimp">\n'
one(src, ZTAG, 'zipimp tag')
src = src.replace(ZTAG, '<script id="gc-patch-docsharepick">\n' + part + '\n</script>\n' + ZTAG)


def block_of(tag):
    a = src.index(tag) + len(tag)
    b = src.index('\n</script>', a)
    return a, b


# 2. the 📦 Import files dialog
a, b = block_of(ZTAG)
blk = src[a:b]


def rep(old, new, what):
    global blk
    assert blk.count(old) == 1, (what, blk.count(old))
    assert src.count(old) == 1, (what + ' (whole page)', src.count(old))
    blk = blk.replace(old, new)


rep("/* ── the sheet ── */\nvar S = null;", zpart + "\n\n/* ── the sheet ── */\nvar S = null;", 'the sheet')
rep("  dsRowMoney(r, dsM);   /* patch DOCSUPER (after the folder: \"not for any portal\" still wins) */",
    "  dsRowMoney(r, dsM);   /* patch DOCSUPER (after the folder: \"not for any portal\" still wins) */\n  dshRow(r);   /* patch DOCSHARE: 🔒 / 👁 (never 📣 by default) */", 'addRow')
rep("'><span>Show in the customer’s portal' +", "' hidden><span>' + dshPick(r) +   /* patch DOCSHARE: the three choices (the box stays, hidden, in step) */\n        ", 'row choices')
rep("  var h = ''; try { h = dsHtml(); } catch (e) { warn(e); }   /* patch DOCSUPER: the version groups first */",
    "  var h = ''; try { h = dsHtml(); } catch (e) { warn(e); }   /* patch DOCSUPER: the version groups first */\n  try { h = dshAllHtml() + h; } catch (e) { warn(e); }   /* patch DOCSHARE: Set all files */", 'set all')
rep("  try { dsWire(L); dsFoot(F); } catch (e) { warn(e); }   /* patch DOCSUPER */",
    "  try { dsWire(L); dsFoot(F); } catch (e) { warn(e); }   /* patch DOCSUPER */\n  try { dshWire(L); dshFoot(F); } catch (e) { warn(e); }   /* patch DOCSHARE */", 'wire')
rep("if (r) { r.portal = cb.checked; paint(); }", "if (r) { r.portal = cb.checked; r.share = cb.checked ? (r.share === 'tell' ? 'tell' : 'portal') : 'crm'; paint(); }   /* patch DOCSHARE: in step */", 'box in step')
rep("  var dsRun = null; try { dsRun = dsPrep(bsAll, dups); } catch (e) { warn(e); }   /* patch DOCSUPER */",
    "  var dsRun = null; try { dsRun = dsPrep(bsAll, dups); } catch (e) { warn(e); }   /* patch DOCSUPER */\n  DSH_T = null;   /* patch DOCSHARE */", 'run start')
rep("dsStamp(rec, r, ent, dsRun);   /* patch DOCSUPER */", "dsStamp(rec, r, ent, dsRun); dshStamp(rec, r, by);   /* patch DOCSUPER · DOCSHARE */", 'run record')
rep("  var dsOut = { archived: 0, back: 0, log: [] }; try { dsOut = await dsFinish(dsRun); } catch (e) { warn(e); }   /* patch DOCSUPER: the job's own older versions */",
    "  var dsOut = { archived: 0, back: 0, log: [] }; try { dsOut = await dsFinish(dsRun); } catch (e) { warn(e); }   /* patch DOCSUPER: the job's own older versions */\n"
    "  var dshOut = []; try { dshOut = await dshSend(bid, prog); } catch (e) { warn(e); }   /* patch DOCSHARE: 📣 ONE message per job → ✅ Approvals (after the versions: an archived file is not listed) */", 'run send')
rep("  batch.versions = dsOut.log;   /* patch DOCSUPER */",
    "  batch.versions = dsOut.log;   /* patch DOCSUPER */\n  batch.told = dshOut.map(function(o){ return { pid: o.pid, files: o.n, ok: !!(o.r && o.r.ok), id: s(o.r && o.r.id), via: s(o.r && o.r.via), error: o.r && !o.r.ok ? s(o.r.error) : '' }; });   /* patch DOCSHARE */", 'run log')
rep("var h = bsDone(bsO, bsCtOut) + dsDone(dsOut) + '<div class=\"sum\">", "var h = bsDone(bsO, bsCtOut) + dsDone(dsOut) + dshDone(dshOut) + '<div class=\"sum\">", 'done html')
rep("  rcPaint();   /* patch PORTALFIX */", "  rcPaint();   /* patch PORTALFIX */\n  try { if (W._gcDocShare) W._gcDocShare.paintDocs(); } catch (e) { warn(e); }   /* patch DOCSHARE: who sees each document */", 'watch')
rep("certPay: !!r.certPay, subMoney: !!r.subMoney,", "certPay: !!r.certPay, subMoney: !!r.subMoney, share: r.share || '', shareWhy: r.shareWhy || '',", 'state')
rep("W._gcZipImport = { open: open,", "W._gcZipImport = { open: open, openFor: dshOpenFor,", 'console')
assert blk.count(MARK) == 1
src = src[:a] + blk + src[b:]
zblk = blk

# 3. 📄 Post job files
PTAG = '<script id="gc-patch-portaldocs2">\n'
one(src, PTAG, 'portaldocs2 tag')
a, b = block_of(PTAG)
blk = src[a:b]
rep("  try { if (W._gcDocUnify) { W._gcDocUnify.chooser(sh, o); W._gcDocUnify.needsJobInto(sh.body); } } catch (e) {}   /* patch DOCUNIFY: the job chooser */",
    "  try { if (W._gcDocUnify) { W._gcDocUnify.chooser(sh, o); W._gcDocUnify.needsJobInto(sh.body); } } catch (e) {}   /* patch DOCUNIFY: the job chooser */\n"
    "  try { if (W._gcDocShare) W._gcDocShare.gcpdBar(sh); } catch (e) {}   /* patch DOCSHARE: 🔒 / 👁 / 📣 for the files posted now */", 'gcpd bar')
rep("  if (rec && m.dest.customer) Object.assign(rec, { portalShare: true });",
    "  try { if (rec && W._gcDocShare) W._gcDocShare.gcpdPre(rec, m, it); } catch (e) {}   /* patch DOCSHARE: the batch choice (a blocked file stays CRM only) */\n"
    "  if (rec && m.dest.customer) Object.assign(rec, { portalShare: true });", 'gcpd pre')
rep("      try { if (W._gcDocUnify && W._gcDocUnify.chip) W._gcDocUnify.chip(card, it, p); } catch (e) {}   /* patch DOCUNIFY: the per-file job chip */",
    "      try { if (W._gcDocUnify && W._gcDocUnify.chip) W._gcDocUnify.chip(card, it, p); } catch (e) {}   /* patch DOCUNIFY: the per-file job chip */\n"
    "      try { if (W._gcDocShare && rec) W._gcDocShare.gcpdCard(card, rec); } catch (e) {}   /* patch DOCSHARE: who sees it (CRM only ↔ portal), 📣 */", 'gcpd card')
src = src[:a] + blk + src[b:]

# 4. DOCUNIFY's quiet read: a paper it cannot sort goes to 📂 Unsorted — a person's 👁 / 📣 choice stays on the portal
UTAG = '<script id="gc-patch-docunify">\n'
one(src, UTAG, 'docunify tag')
a, b = block_of(UTAG)
blk = src[a:b]
rep("q.cat = '📂 Unsorted'; q.portalShare = false; q.portalLive = false; q.shareSubs = false;",
    "q.cat = '📂 Unsorted'; if (!(q.docShare === 'portal' || q.docShare === 'tell')) { q.portalShare = false; q.portalLive = false; }   /* patch DOCSHARE: a person's 👁 / 📣 stays */ q.shareSubs = false;", 'unsorted keeps a person\'s choice')
src = src[:a] + blk + src[b:]

assert src.count(MARK) == 1 and src.count('id="gc-patch-docsharepick"') == 1
open(path, 'w', encoding='utf-8').write(src)
if os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html')):
    open(os.path.join(HERE, 'zipimport_tail.js'), 'w', encoding='utf-8').write(zblk + '\n')
print('DOCSHARE ok')
