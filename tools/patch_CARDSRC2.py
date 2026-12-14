#!/usr/bin/env python3
"""patch CARDSRC2 (owner screenshot 12/14, live r228 + owner 12/14 "these are created change orders and they will be invoiced when done").

1. The ✅ Approvals file viewer (card file chips, 📎 Attachments (n), 📄 Open document, the job page 👁 lines) showed a broken-image X:
   it read only a few fields (newer uploads keep the file in `ref`, older ones a storage path / an expired signed link) and reused
   the file store's cached link that the viewer itself revokes on close. Now apxfile.js (window._gcApxFile, using filedl.js's
   resolver window._gcFileDl) finds the file in any shape, fetches it fresh for every look, shows PDFs / images, and says
   "File missing — upload again" for a file that is truly gone. A card on hold shows its banner in the viewer; Approve & send is off.
2. A change order's invoice waits for the CO work (cardsrc.js / cardsrc-core.js): its cards leave the send queue for a collapsed
   "Waiting — CO work not done yet" group (each with "CO work done → invoice now") and are left out of the counts.
Idempotent: a second run prints "already patched"."""
import sys, pathlib
P = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'index.html')
t = P.read_text(encoding='utf-8')
MARK = '<!-- patch CARDSRC2 -->'
if MARK in t:
    print('already patched'); sys.exit(0)
EDITS = [
  # the module (after cardsrc.js; filedl.js is deferred, apxfile.js reads it when a file is opened)
  ('<script src="cardsrc-core.js"></script><script src="cardsrc.js"></script>   <!-- patch CARDSRC --> Made by on every approval card; hold words stop Approve &amp; send -->\n',
   '<script src="cardsrc-core.js"></script><script src="cardsrc.js"></script>   <!-- patch CARDSRC --> Made by on every approval card; hold words stop Approve &amp; send -->\n'
   '<script src="apxfile.js"></script>   ' + MARK + ' the Approvals viewer opens every file shape fresh; "File missing — upload again"; hold banner in the viewer -->\n', 1),
  # a bare storage path ("crm-files/<sha256>.pdf") is a file too
  ("function adIsSrc(v){ return typeof v === 'string' && /^(data:|https?:|blob:|sb:)/i.test(v.trim()); }",
   "function adIsSrc(v){ return typeof v === 'string' && (/^(data:|https?:|blob:|sb:)/i.test(v.trim()) || !!(W._gcApxFile && W._gcApxFile.isRef(v))); }   /* patch CARDSRC2 */", 1),
  # attachment lists: any record shape (ref / path / signed link / nested file)
  ("var v = x.ref || x.url || x.data || x.src || x.fileData || x.href; if (adIsSrc(v))",
   "var v = (W._gcApxFile ? W._gcApxFile.srcOf(x) : '') || x.ref || x.url || x.data || x.src || x.fileData || x.href; if (adIsSrc(v))   /* patch CARDSRC2 */", 1),
  ("  var f = rec._files; if (f && typeof f === 'object') Object.keys(f).forEach(function(k){ var x = f[k]; if (x && adIsSrc(x.ref || x.url || x.data))",
   "  if (W._gcApxFile) W._gcApxFile.extra(rec, nm, out);   /* patch CARDSRC2: ref / storage path / signed link at the top of the record */\n"
   "  var f = rec._files; if (f && typeof f === 'object') Object.keys(f).forEach(function(k){ var x = f[k]; if (x && adIsSrc(x.ref || x.url || x.data))", 1),
  ("adIsSrc(d.ref || d.data || d.url)) out.push({ name: s(d.name) || 'Document', type: s(d.type), src: s(d.ref || d.data || d.url) })",
   "adIsSrc((W._gcApxFile && W._gcApxFile.srcOf(d)) || d.ref || d.data || d.url)) out.push({ name: s(d.name) || 'Document', type: s(d.type), src: s((W._gcApxFile && W._gcApxFile.srcOf(d)) || d.ref || d.data || d.url) })", 2),
  ("  var v = [d.ref, d.data, d.url, d.fileData, d.fileUrl, d.pdfUrl, d.src].filter(adIsSrc)[0];",
   "  var v = (W._gcApxFile ? W._gcApxFile.srcOf(d) : '') || [d.ref, d.data, d.url, d.fileData, d.fileUrl, d.pdfUrl, d.src].filter(adIsSrc)[0];   /* patch CARDSRC2 */", 1),
  # the viewer: the file fresh each look; a gone file says so; the hold banner; Approve & send off when held
  ("['approve', 'note', 'deny'].map(function(a){ var b = D.querySelector('[data-apx-act$=\"|' + cssq(ADV.key) + '|' + a + '\"]');",
   "['approve', 'note', 'deny'].map(function(a){ if (a === 'approve' && W._gcApxFile && W._gcApxFile.heldKey(ADV.key)) return W._gcApxFile.offBtn(ADV.key);   /* patch CARDSRC2 */ var b = D.querySelector('[data-apx-act$=\"|' + cssq(ADV.key) + '|' + a + '\"]');", 1),
  ("    + '<div class=\"apxd-body\"><div class=\"apxd-load\">Opening '",
   "    + (W._gcApxFile ? W._gcApxFile.holdBar(ADV) : '')   /* patch CARDSRC2 */\n    + '<div class=\"apxd-body\"><div class=\"apxd-load\">Opening '", 1),
  ("  adResolve(x.src).then(function(url){\n    if (!D.getElementById('apxd-view') || !body.isConnected) return;",
   "  (W._gcApxFile ? W._gcApxFile.render(body, x, ADV) : adResolve(x.src)).then(function(url){   /* patch CARDSRC2: fresh bytes, every shape, \"File missing\" */\n    if (url === false || !D.getElementById('apxd-view') || !body.isConnected) return;", 1),
  # a change order's invoice held as a draft (coWait) keeps that label: the date sweep would call a dated draft "sent"
  ("  var before = inv.status+'|'+inv.due+'|'+inv.dueDate+'|'+inv.sentDate;\n  var st=String(inv.status||'').toLowerCase();",
   "  if(inv.coWait && String(inv.status||'').toLowerCase()==='draft') return false;   /* patch CARDSRC2: a change order's invoice waits (draft) until the CO work is done */\n"
   "  var before = inv.status+'|'+inv.due+'|'+inv.dueDate+'|'+inv.sentDate;\n  var st=String(inv.status||'').toLowerCase();", 1),
  # change orders not done: out of the send queue, into their own group; out of the counts
  ("  return { scope: sc, rows: coKeep(denyFilter(out)), now: now };   /* patch COLEAK2 */",
   "  var cwS = { rows: coKeep(denyFilter(out)), wait: [] }; try { if (W._gcCardSrc && W._gcCardSrc.coWaitSplit) cwS = W._gcCardSrc.coWaitSplit(cwS.rows); } catch (e) { warn(e); }   /* patch CARDSRC2: CO work not done yet */\n"
   "  return { scope: sc, rows: cwS.rows, coWait: cwS.wait, now: now };   /* patch COLEAK2 */", 1),
  ("  h += sentBackHtml(sc);   /* APPRFAST2 + patch SENTBACK: ↩ Sent back — not sent yet */",
   "  if (B.coWait && B.coWait.length && W._gcCardSrc) h += W._gcCardSrc.coWaitGroup(B.coWait, function(r){ return rowHtml(r, now, 'cow'); });   /* patch CARDSRC2: ⏳ Waiting — CO work not done yet */\n"
   "  h += sentBackHtml(sc);   /* APPRFAST2 + patch SENTBACK: ↩ Sent back — not sent yet */", 1),
  ("return !(k && (c.open[k] || isGone(k))); });\n    if (coOn())",
   "return !(k && (c.open[k] || isGone(k) || (W._gcCardSrc && W._gcCardSrc.coWaitKey && W._gcCardSrc.coWaitKey(k)))); });   /* patch CARDSRC2: CO work not done yet — not counted */\n    if (coOn())", 1),
]
for old, new, n0 in EDITS:
    n = t.count(old)
    if n != n0:
        print('anchor count %d != %d: %r' % (n, n0, old[:100])); sys.exit(1)
    t = t.replace(old, new)
P.write_text(t, encoding='utf-8')
print('patched', P)
