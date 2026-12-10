#!/usr/bin/env python3
"""patch SUBMERGE2 (owner 12/10, the invite picker showed "Uniteddrywall construction · Luis · …@gmail.com" and "… · Luis Cancino · …l.construction@gmail.com":
"same guy should've merged it better"). The rules are in /sub-match.js (relate / dupSignals / peopleOf); this patch only:
  1. the merge's old-reference fix (gc-patch-submerge refsFix) also walks invoices and project documents (a sub invoice / lien waiver / COI
     row that still names the duplicate's id → the main record)
  2. the ✉️ Invite subs picker row shows the person's other e-mail(s) (a merged sub: one row, both e-mails get the job's access)
Idempotent: every anchor must be found exactly once; a second run says "already patched". Usage: python3 tools/patch_SUBMERGE2.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch SUBMERGE2 */'
EDITS = [
  ("  [['projects', '_setProjects'], ['schedule', '_setSchedule'], ['expenses', '_setExpenses']].forEach(function(L){",
   "  [['projects', '_setProjects'], ['schedule', '_setSchedule'], ['expenses', '_setExpenses'], ['invoices', '_setInvoices'], ['projectDocs', '_setProjectDocs']].forEach(function(L){   /* patch SUBMERGE2 */ ",
   "['invoices', '_setInvoices'], ['projectDocs', '_setProjectDocs']].forEach(function(L){   /* patch SUBMERGE2 */"),
  ("esc([x.name !== x.company ? x.name : '', x.email, tradesOf(x).join(', ')].filter(Boolean).join(' · '))",
   "esc([x.name !== x.company ? x.name : '', x.email + (Array.isArray(x.alsoEmails) && x.alsoEmails.length ? ' (+ ' + x.alsoEmails.join(', ') + ')' : '') /* patch SUBMERGE2 */, tradesOf(x).join(', ')].filter(Boolean).join(' · '))",
   "(+ ' + x.alsoEmails.join(', ') + ')' : '') /* patch SUBMERGE2 */"),
  ("  var pairs = pairsOf(cur);\n  return pairs.length ? doMerge(cur, pairs, why || 'load')",
   "  cur = fullerFix(cur);   /* patch SUBMERGE2: a merged record keeps the fuller name of its person (\"Luis\" → \"Luis Cancino\") */\n  var pairs = pairsOf(cur);\n  return pairs.length ? doMerge(cur, pairs, why || 'load')",
   "  cur = fullerFix(cur);   /* patch SUBMERGE2"),
  ("function pairsOf(cur){\n",
   "function fullerFix(cur){   /* patch SUBMERGE2: once per record, idempotent (the fuller name makes it say nothing the next time); the short name kept on contactShortWas */\n"
   "  var M = SM(), fu = {}; if (!M || !M.fullerContact) return cur;\n"
   "  try { cur.forEach(function(r){ var n = r && M.fullerContact(r); if (n) fu[s(r.id)] = n; }); if (!Object.keys(fu).length) return cur;\n"
   "    var at = nowIso(), fix = function(r){ var n = r && fu[s(r.id)]; return n && M.fullerContact(r) === n ? Object.assign({}, r, { contact: n, contactShortWas: s(r.contact), updatedAt: at, savedAt: at }) : r; };\n"
   "    setList(function(prev){ return arr(prev).map(fix); }); pushList(); return cur.map(fix); } catch (e) { warn(e); return cur; }\n"
   "}\n"
   "function pairsOf(cur){\n",
   "function fullerFix(cur){   /* patch SUBMERGE2"),
]
n = 0
for old, new, mark in EDITS:
    if src.count(mark) == 1:
        continue
    assert src.count(mark) == 0, ('marker count', mark[:60])
    c = src.count(old)
    assert c == 1, ('anchor count != 1', old[:80], c)
    src = src.replace(old, new); n += 1
if n == 0:
    print('SUBMERGE2: already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('SUBMERGE2: %d edit(s) applied' % n)
