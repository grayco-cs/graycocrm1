#!/usr/bin/env python3
"""patch BULKSIGN (owner 12/4): "when I bulk enter files they need to match well to the jobs in the CRM. Sometimes I have 30 files for a
couple jobs or the same job and they need to be read and go in the correct spot in the CRM. Contract value needs to be read, all signatures
need to be signed, the portal should work together and help everything get signed. Once the customer signs, the PM gets a notification
they signed and it's in the system. I need it easy for the PMs."

  python3 tools/patch_BULKSIGN.py [index.html]

  · <script id="gc-patch-zipimp"> (patch ZIPIMPORT, the 📦 ZIP import): tools/bulksign_part.js goes in before the sheet, and the import
    uses it — one drop → one job ("same drop as N other files for X"), each file classified and filed in the CRM's matching category
    (shown on the row), the same file (SHA-256) already on the job skipped, a signed contract → the contract-amount reader at once, one
    summary at the end ("30 files → 2 jobs: 12 papers, 4 signed contracts, 14 photos; 2 need a person"). Afterwards
    tools/zipimport_tail.js is rewritten to the page's patched script body (as patch ZIPMATCH does), so ZIPIMPORT / ZIPSCHED stay
    "already patched".
  · a new <script id="gc-patch-bulksign"> (tools/bulksign_tail.js) right after it: window._gcBulkSign (the classifier), "✍️ Needs
    signing" with "✍️ Send to portal for signing" on the job page and the GrayCo Field job page, the "✍️ Signed" cards (job page + the
    PM's Field home).
Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*BULKSIGN*/'
if MARK in src:
    print('already patched')
    sys.exit(0)
part = open(os.path.join(HERE, 'bulksign_part.js'), encoding='utf-8').read().rstrip('\n')
tail = open(os.path.join(HERE, 'bulksign_tail.js'), encoding='utf-8').read().rstrip('\n')
for name, t in (('bulksign_part.js', part), ('bulksign_tail.js', tail)):
    assert '</script' not in t.lower(), 'no </script> inside ' + name
assert part.count(MARK) == 1 and MARK not in tail

open_tag = '<script id="gc-patch-zipimp">\n'
assert src.count(open_tag) == 1, ('ZIPIMPORT script', src.count(open_tag))
assert src.count('<script id="gc-patch-bulksign">') == 0
a = src.index(open_tag) + len(open_tag)
b = src.index('\n</script>', a)
blk = src[a:b]


def rep(old, new, what):
    global blk
    assert blk.count(old) == 1, (what, blk.count(old))
    assert src.count(old) == 1, (what + ' (whole page)', src.count(old))
    blk = blk.replace(old, new)


# 0. the part itself, before the sheet
rep("/* ── the sheet ── */\nvar S = null;", part + "\n\n/* ── the sheet ── */\nvar S = null;", 'the sheet')
# 1. after the files are read and matched: read / classify / one drop → one job, before the job of each row is set
rep("  await detectScheds();   /* patch ZIPSCHED */\n  applyMode(); paint();",
    "  await detectScheds();   /* patch ZIPSCHED */\n  try { await bsAfter(); } catch (e) { warn(e); }   /* patch BULKSIGN */\n  applyMode(); paint();", 'addInputs')
# 2. the PDF words the matcher read are kept for the classifier (the company-document reader clears r._tx)
rep("r._tx = s(tx).slice(0, 20000);   /* patch CODOCS: the company reader looks too */",
    "r._tx = s(tx).slice(0, 20000); r.bsTx = r._tx;   /* patch CODOCS: the company reader looks too · patch BULKSIGN: the classifier too */", 'autoPlace text')
# 3. the spot under each file; a category a person picks stays
rep("rowHow(r) + '</small>", "rowHow(r) + bsTag(r) + '</small>", 'row line')
rep("var r = rowById(sel.getAttribute('data-zi-cat')); if (r) r.cat = sel.value; };",
    "var r = rowById(sel.getAttribute('data-zi-cat')); if (r) { r.cat = sel.value; r.catHand = true; } };", 'category pick')
rep("  schedWire(L);\n  F.querySelector('[data-zi=\"go\"]').onclick = run;",
    "  schedWire(L);\n  bsFoot(F);   /* patch BULKSIGN: the summary before anything is saved */\n  F.querySelector('[data-zi=\"go\"]').onclick = run;", 'foot')
# 4. the import: hash duplicates, the record keeps what it is, the counts
rep("var dups = docIndex(await docsNow()), waiting = waitingIndex();",
    "var bsAll = await docsNow(), dups = docIndex(bsAll), waiting = waitingIndex(), bsH = bsHashIndex(bsAll), bsCt = {};   /* patch BULKSIGN */\n"
    "  var bsItems = S.rows.filter(function(r){ return r.pid === '__skip'; }).map(function(){ return { left: true }; });", 'run start')
rep("if (r.pid === '__co') { if (!blob) blob = await r.get();", "if (r.pid === '__co') { bsItems.push({ co: true }); if (!blob) blob = await r.get();", 'run company')
rep("if ((r.pid ? dups : waiting)[key]) { skipped++;", "if ((r.pid ? dups : waiting)[key]) { skipped++; bsItems.push({ dup: true });", 'run dup')
rep("if (blob.size > MAX_FILE) { failed++;", "if (blob.size > MAX_FILE) { failed++; bsItems.push({ failed: true });", 'run too big')
rep("      if (!meta || !meta.ref) throw new Error('no reference');\n      var ent = { id: 'f' + i,",
    "      if (!meta || !meta.ref) throw new Error('no reference');\n"
    "      if (r.pid && meta.hash && bsH[String(r.pid) + '|' + meta.hash]) { skipped++; bsItems.push({ dup: true }); batch.files.push({ id: 'f' + i, name: r.name, path: r.path, size: r.size, pid: String(r.pid), skipped: 'the same file is already on this job', updatedAt: nowIso() }); continue; }   /* patch BULKSIGN: the same file (SHA-256) under another name */\n      var ent = { id: 'f' + i,",
    'run hash dup')
rep("'one job picked') : '', updatedAt: nowIso() };", "'one job picked') : '', updatedAt: nowIso() }; ent.bs = bsLog(r.bs);   /* patch BULKSIGN */", 'run entry')
rep("var rec = docRec(r.pid, ent, meta, bid, by); recs.push(rec); dups[key] = 1;",
    "var rec = docRec(r.pid, ent, meta, bid, by); bsStampF(rec, r.bs); recs.push(rec); dups[key] = 1; if (meta.hash) bsH[String(r.pid) + '|' + meta.hash] = 1;   /* patch BULKSIGN */\n"
    "        bsItems.push({ pid: String(r.pid), bs: r.bs }); if (bsBaseSigned(r.bs)) bsCt[String(r.pid)] = 1;", 'run record')
rep("} else { ent.pid = ''; ent.queued = true; waiting[key] = 1; queued++;", "} else { ent.pid = ''; ent.queued = true; waiting[key] = 1; queued++; bsItems.push({ pid: '', bs: r.bs });", 'run queued')
rep("} catch (e) { failed++; warn(e); batch.files.push({ id: 'f' + i,", "} catch (e) { failed++; bsItems.push({ failed: true }); warn(e); batch.files.push({ id: 'f' + i,", 'run failed')
rep("  if (recs.length) await addDocs(recs.splice(0));\n",
    "  if (recs.length) await addDocs(recs.splice(0));\n  var bsCtOut = []; try { bsCtOut = await bsContracts(bsCt, prog); } catch (e) { warn(e); }   /* patch BULKSIGN: a signed contract → its amount now */\n", 'run contracts')
rep("  prog.textContent = 'Saving the import log…';\n",
    "  var bsO = bsCount(bsItems); batch.summary = bsLine(bsO); batch.contractsNow = bsCtOut;   /* patch BULKSIGN */\n  prog.textContent = 'Saving the import log…';\n", 'run summary')
rep("var h = '<div class=\"sum\"><b>✓ Import finished.</b><br>'", "var h = bsDone(bsO, bsCtOut) + '<div class=\"sum\"><b>✓ Import finished.</b><br>'", 'done html')
# 5. a file placed later from ✅ Approvals keeps what it is
rep("var rec = dup ? null : docRec(pid, f, { ref: f.ref, hash: f.hash, type: f.type, size: f.storedSize || f.size }, b.id, by);",
    "var rec = dup ? null : docRec(pid, f, { ref: f.ref, hash: f.hash, type: f.type, size: f.storedSize || f.size }, b.id, by); if (rec && f.bs) bsStampF(rec, f.bs);   /* patch BULKSIGN */", 'placeOne')
# 6. styles + console (+ what each file is, in the console's state)
rep("portalRule: r.portalRule || '', subs: !!r.subs,", "portalRule: r.portalRule || '', bs: r.bs || null, subs: !!r.subs,", 'state')
rep("'.gczi .tag{display:inline-block;", "'.gczi .tag.bs{background:#f1f5f9;color:#334155;font-weight:600}.gczi .bssum{background:#f0fdf4;border:1px solid #bbf7d0;color:#14532d;border-radius:10px;padding:10px 12px;font-size:13.5px;margin:10px 0}.gczi .tag{display:inline-block;", 'css')
rep("W._gcZipImport = { open: open, openPlace: openPlace, match: match, placeByPath: placeByPath,",
    "W._gcZipImport = { open: open, openPlace: openPlace, match: match, placeByPath: placeByPath, bsLine: bsLine, bsCount: bsCount, bsConsensus: function(){ return S ? bsConsensus() : 0; },", 'console')

assert blk.count(MARK) == 1
src = src[:a] + blk + src[b:]
# the new block right after the ZIP import's script
end = src.index('\n</script>\n', src.index(open_tag)) + len('\n</script>\n')
src = src[:end] + '<script id="gc-patch-bulksign">\n' + tail + '\n</script>\n' + src[end:]
assert src.count('<script id="gc-patch-bulksign">') == 1 and src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
# keep patch ZIPIMPORT / ZIPSCHED's source file equal to the page's script
if os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html')):
    open(os.path.join(HERE, 'zipimport_tail.js'), 'w', encoding='utf-8').write(blk + '\n')
print('BULKSIGN ok')
