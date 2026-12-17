#!/usr/bin/env python3
"""patch SCHEDNEWEST (owner 12/16): "When I'm posting schedule documents whether that's schedule on contracts or in zips with documents in
them and I post them into CRM it should read what document it is and where it's supposed to go. If it's a schedule it should edit that
job's schedule to match the document ..." + (12/16) "Make sure key dates are marked key dates and yes if a schedule is on contract it stays
but a newer revised schedule can be approved to supersede it but only approved. If there is a schedule not in contract but hand written it
gets overturned by real documentation without approval as soon as document is in it overrides schedule to this document."

  python3 tools/patch_SCHEDNEWEST.py [index.html]

  · loads /schednewest-core.js (window.GCSchedNewest) next to the other shared core files;
  · the 📦 import script (<script id="gc-patch-zipimp">, kept word for word in tools/zipimport_tail.js): the reader keeps the Center /
    Site column, the section header above a row and a "milestone / key / deadline" mark, and the date printed on the file; "Revised …"
    lines are not rows; ZIPSCHED's addSched(recs) hands the rows to window._gcSchedNewest.viaAdd (the newest-wins / contract-approval
    step); DOCSCHED leaves the files SCHEDNEWEST reads; readSched is exposed; the 3-second watch also calls _gcSchedNewest.tick();
  · the schedule change history (<script id="gc-patch-schedhist">, + tools/voicesched_hist.html where the same lines are): a change the
    schedule-document step wrote itself (its schedSrc.appliedAt changed) is not recorded twice; write() is exposed;
  · <script id="gc-patch-schednewest"> (tools/schednewest_block.js) right after the SIGNEDREP script.
Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
is_repo = os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html'))
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_SCHEDNEWEST__'
if MARK in src:
    print('already patched')
    sys.exit(0)


def rep(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    return text.replace(old, new)


part = open(os.path.join(HERE, 'schednewest_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in part.lower(), 'no </script> inside schednewest_block.js'
assert part.count(MARK) == 3

# 0. the shared rule
CORE = '<script src="docsuper-core.js"></script>'
assert src.count('<script src="schednewest-core.js">') == 0
src = rep(src, CORE, '<script src="schednewest-core.js"></script>   <!-- patch SCHEDNEWEST: schedule documents, newest wins -->\n' + CORE, 'core')

# 1. the 📦 import script
open_tag = '<script id="gc-patch-zipimp">\n'
assert src.count(open_tag) == 1, ('ZIPIMPORT script', src.count(open_tag))
a = src.index(open_tag) + len(open_tag)
b = src.index('\n</script>', a)
blk = src[a:b]
Z = [
    ("  var tyC = fi([['trade', 'type', 'category']], [tC, sC, eC, duC, aC]);\n",
     "  var tyC = fi([['trade', 'type', 'category']], [tC, sC, eC, duC, aC]);\n"
     "  var siC = fi([['center', 'site', 'location', 'campus', 'building', 'facility']], [tC, sC, eC, duC, aC, tyC]);   /* patch SCHEDNEWEST: the center / site of each row */\n"),
    ("trade: tyC >= 0 ? s(row[tyC]).slice(0, 60) : '' });",
     "trade: tyC >= 0 ? s(row[tyC]).slice(0, 60) : '', site: siC >= 0 ? s(row[siC]).slice(0, 60) : '' });"),
    ("var NOT_ACT = /^(activity|task|task name|activity name|description|name|start|finish|end|duration|id|wbs|printed|print date|",
     "var NOT_ACT = /^(revised|revision|rev|updated|update|as of|issued|dated|effective|activity|task|task name|activity name|description|name|start|finish|end|duration|id|wbs|printed|print date|"),
    ("  lines.forEach(function(l){ var ds = datesIn(l); if (!ds.length || ds[0].i < 3) return; push(one, l.slice(0, ds[0].i), ds[0].d, ds[1] ? ds[1].d : ''); });\n",
     "  var sec = '';   /* patch SCHEDNEWEST: the section header above a row (\"Center A\") and a milestone / key / deadline mark */\n"
     "  lines.forEach(function(l){ var ds = datesIn(l); if (!ds.length) { if (l.length <= 80 && /[a-z]{3}/i.test(l)) sec = l; return; } if (ds[0].i < 3) return; var n0 = one.length; push(one, l.slice(0, ds[0].i), ds[0].d, ds[1] ? ds[1].d : ''); if (one.length > n0) { one[n0].sec = sec; if (/\\b(milestone|key date|deadline)\\b|\\bkey\\b/i.test(l)) one[n0].key = true; } });\n"),
    ("  return { items: items, text: text.slice(0, 4000) };\n",
     "  try { var dd = W.GCSchedNewest ? W.GCSchedNewest.docDate(text, r.name, '') : null; if (dd && dd.date) items.forEach(function(it){ it.dd = dd.date; it.ddWhy = dd.why; }); } catch (e) { warn(e); }   /* patch SCHEDNEWEST: the date printed on it */\n"
     "  return { items: items, text: text.slice(0, 4000) };\n"),
    ("source: 'zip-import', zipBatch: ctx.batch, fromFile: ctx.file, createdAt: nowIso() };\n",
     "source: 'zip-import', zipBatch: ctx.batch, fromFile: ctx.file, createdAt: nowIso(), site: s(it.site), sec: s(it.sec), keyHint: it.key === true, docDate: s(it.dd) };   /* patch SCHEDNEWEST */\n"),
    ("items: pk.map(function(x){ return { t: x.t, s: x.s, e: x.e, du: x.du, who: x.who, trade: x.trade }; }) }; }",
     "items: pk.map(function(x){ return { t: x.t, s: x.s, e: x.e, du: x.du, who: x.who, trade: x.trade, site: x.site || '', sec: x.sec || '', key: x.key === true, dd: x.dd || '' }; }) }; }"),
    ("function addSched(recs){\n  if (!recs.length) return Promise.resolve(0);\n",
     "function addSched(recs){\n  if (!recs.length) return Promise.resolve(0);\n"
     "  if (!recs.__plain && W._gcSchedNewest && typeof W._gcSchedNewest.viaAdd === 'function') return W._gcSchedNewest.viaAdd(recs, function(r2){ r2 = r2.slice(); r2.__plain = true; return addSched(r2); });   /* patch SCHEDNEWEST: newest wins, contract dates by approval */\n"),
    ("    if (isSchedDoc(d) && !zipHandled(d, 'sched') && needRead(h, 'sc|' + d.id)) sc.push(d);\n",
     "    if (isSchedDoc(d) && !zipHandled(d, 'sched') && needRead(h, 'sc|' + d.id) && !(W._gcSchedNewest && W._gcSchedNewest.owns(d))) sc.push(d);   /* patch SCHEDNEWEST reads the newer ones */\n"),
    ("  schedFromText: schedFromText, rowsToItems: rowsToItems, ymd: ymd,\n",
     "  schedFromText: schedFromText, rowsToItems: rowsToItems, ymd: ymd, readSched: readSched,   /* patch SCHEDNEWEST */\n"),
    ("  try { if (W._gcSignedRep) W._gcSignedRep.tick(); } catch (e) { warn(e); }   /* patch SIGNEDREP: a signed copy replaces its unsigned twin (local data) */\n",
     "  try { if (W._gcSignedRep) W._gcSignedRep.tick(); } catch (e) { warn(e); }   /* patch SIGNEDREP: a signed copy replaces its unsigned twin (local data) */\n"
     "  try { if (W._gcSchedNewest) W._gcSchedNewest.tick(); } catch (e) { warn(e); }   /* patch SCHEDNEWEST: schedule documents on the jobs (local data) */\n"),
]
for old, new in Z:
    assert blk.count(old) == 1 and src.count(old) == 1, ('zipimp', old[:70], blk.count(old))
    blk = blk.replace(old, new)
src = src[:a] + blk + src[b:]

# 2. the schedule change history
H = [
    ("var KEEPF = F.concat(['id', 'pid', 'groupId', 'source', 'moveNote', 'movedBy', 'updatedBy', 'by', 'tpl', 'tplTask', 'scope', 'private']);",
     "var KEEPF = F.concat(['id', 'pid', 'groupId', 'source', 'moveNote', 'movedBy', 'updatedBy', 'by', 'tpl', 'tplTask', 'scope', 'private', 'schedSrc']);   /* patch SCHEDNEWEST: + schedSrc */"),
    ("  function put(kind, x, old, ch){ ",
     "  function put(kind, x, old, ch){ if (x && x.schedSrc && s(x.schedSrc.appliedAt) && s(x.schedSrc.appliedAt) !== s(old && old.schedSrc && old.schedSrc.appliedAt)) return;   /* patch SCHEDNEWEST: the schedule-document step wrote its own entry */\n    "),
    ("pull: pull, tick: tick, diff: diff };",
     "pull: pull, tick: tick, diff: diff, write: function(items){ return write(items); } };   /* patch SCHEDNEWEST: + write */"),
]
for old, new in H:
    src = rep(src, old, new, 'schedhist ' + old[:40])
vp = os.path.join(HERE, 'voicesched_hist.html')
if is_repo and os.path.exists(vp):
    vs = open(vp, encoding='utf-8').read()
    if 'patch SCHEDNEWEST' not in vs:
        for old, new in H:
            if vs.count(old) == 1:
                vs = vs.replace(old, new)
        open(vp, 'w', encoding='utf-8').write(vs)

# 3. the page block, right after the SIGNEDREP script
sr = '<script id="gc-patch-signedrep">\n'
assert src.count(sr) == 1
end = src.index('\n</script>', src.index(sr)) + len('\n</script>')
src = src[:end] + '\n<script id="gc-patch-schednewest">\n' + part + '\n</script>' + src[end:]

assert src.count(MARK) == 3
open(path, 'w', encoding='utf-8').write(src)
if is_repo:
    open(os.path.join(HERE, 'zipimport_tail.js'), 'w', encoding='utf-8').write(blk + '\n')
print('SCHEDNEWEST ok')
