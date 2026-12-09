#!/usr/bin/env python3
"""patch SIGNBOTH — the portal e-signature and the hand-signed paper end in ONE signed state (owner 12/9).

  python3 tools/patch_SIGNBOTH.py [index.html]

  1. <script id="gc-patch-signboth"> (tools/signboth_tail.js) after the last patch script: window._gcPaperSigned(job, paperKey) — the one
     answer to "is this paper signed?" (portal signature, a hand-signed copy posted in the job's documents, a signed estimate / proposal,
     a person's mark) — plus the reader's decision for a posted paper (sure → marked signed like the portal; not sure → the inline
     "Looks signed? ✓ Yes / Not signed" on the job page).
  2. 📑 Paperwork / 🧭 Steps & papers (patch JOBDOCS stateOfItem): a paper is done when _gcPaperSigned says signed — the "Contract signed"
     step ticks itself from either path.
  3. 📄 Post job files / the job's documents reader (patch PORTALDOCS2 readAndGo): every paper it files is handed to
     _gcPaperSigned.onRead (a sure hand-signed copy is never sent out again for an e-signature).
  4. patch AUTO5 apply(): a portal request marked signed by a paper copy (signed.via 'paper') was already applied by this CRM — it is
     not applied again as "signed in the customer portal" (no second copy, no wrong note).
  5-10. ↩ Undo of a signed contract fill (patch CONTRACTAMT) sticks, for the portal and the paper path: the signing is archived on the
     job (contractSignUndone + contractSignUndoneLog), contractStatus / contractSigned / paperSigned.contract are cleared (person-edit
     fields, so an older copy cannot bring them back), and STATUSAUTO, CONTRACTAMT, AUTO5 and _gcPaperSigned count only a signature
     made after the undo.
Idempotent: every anchor must occur exactly once (or its patched form already be there); a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = 'patch SIGNBOTH'
src = open(path, encoding='utf-8').read()
tail = open(os.path.join(HERE, 'signboth_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert MARK in tail

R = []
# 2. Paperwork / Steps: the one answer
R.append(("  if (portalSigned(p.id, x.doc) || (x.sref && portalSigned(p.id, x.sref))) return { done: true, txt: '✅ E-signed in the portal' };\n",
          "  if (portalSigned(p.id, x.doc) || (x.sref && portalSigned(p.id, x.sref))) return { done: true, txt: '✅ E-signed in the portal' };\n"
          "  try { var __sb = W._gcPaperSigned && x.doc ? W._gcPaperSigned(p, x.doc) : null; if (__sb && __sb.signed) return { done: true, signed: true, via: __sb.via, txt: __sb.txt + (__sb.at ? ' ' + nice(String(__sb.at).slice(0, 10)) : '') }; } catch (e) {}   /* patch SIGNBOTH: the portal or the hand-signed paper — one answer */\n"))
# 3. the reader → _gcPaperSigned.onRead
R.append(("function readAndGo(card, it, force){\n",
          "/* patch SIGNBOTH: every paper this files is handed to window._gcPaperSigned.onRead (a SURE hand-signed copy is never sent out again to e-sign) */\n"
          "function sbPost(card, it, m, read){\n"
          "  var SB = W._gcPaperSigned, dec = null;\n"
          "  try { if (SB && SB.decide && m && m.job && m.job.pid) { dec = SB.decide(proj(m.job.pid), m, read, it && it.name); if (dec && dec.act === 'mark') m.needsSign = false; } } catch (e) {}\n"
          "  return Promise.resolve(postIt(card, it, m, read)).then(function(x){ if (!SB || !SB.onRead) return x; return Promise.resolve(SB.onRead(card, it, m, read)).then(function(){ return x; }, function(){ return x; }); });\n"
          "}\n"
          "function readAndGo(card, it, force){\n"))
R.append(("    if (m.certain) return postIt(card, it, m, r.read);\n",
          "    if (m.certain) return sbPost(card, it, m, r.read);   /* patch SIGNBOTH */\n"))
R.append(("function(){ return postIt(card, it, m, r.read); }",
          "function(){ return sbPost(card, it, m, r.read); }"))
# 4. AUTO5: a request signed by the paper copy is this CRM's own
R.append(("  var work = REQS.filter(function(r){ return (r.status === 'signed' && r.signed) || r.status === 'declined'; }).filter(function(r){ return !done[r.id + '|' + r.status]; });\n",
          "  var work = REQS.filter(function(r){ return (r.status === 'signed' && r.signed) || r.status === 'declined'; }).filter(function(r){ return !done[r.id + '|' + r.status]; }).filter(function(r){ return !(r.signed && r.signed.via === 'paper'); });   /* patch SIGNBOTH: signed by the paper copy — already applied here */\n"))

# 5-9. ↩ Undo of a signed contract fill sticks (portal and paper): the signing is archived on the job (contractSignUndone) and
#      nothing signed at or before that moment signs the job again — STATUSAUTO, CONTRACTAMT and AUTO5 all respect it
# 5. the person-edit fields: a newer person's change of these wins over an older copy from another computer
R.append(("'contractSignedAt', 'contractTypedAt', 'soldAt', 'estValue', 'estimateFrom'];",
          "'contractSignedAt', 'contractTypedAt', 'soldAt', 'estValue', 'estimateFrom',\n          /* patch SIGNBOTH: the signed state and its ↩ Undo */\n          'contractStatus', 'contractSignedBy', 'contractSignedVia', 'paperSigned', 'contractSignUndone', 'contractSignUndoneAt', 'contractSignUndoneLog'];"))
# 6. CONTRACTAMT: a paper / signature from before the undo is not used again by itself
R.append(("function skipped(p, x){ return arr(p.contractSkip).indexOf(srcKey(x)) >= 0; }",
          "function skipped(p, x){ var __U = p ? Math.max(Date.parse(p.contractSignUndoneAt || '') || 0, Date.parse((p.contractSignUndone && p.contractSignUndone.at) || '') || 0) : 0; if (__U && !((Date.parse(s(x.at || x.signedAt)) || 0) > __U)) return true;   /* patch SIGNBOTH: signed before an ↩ Undo */\n  return arr(p.contractSkip).indexOf(srcKey(x)) >= 0; }"))
# 7. CONTRACTAMT undo: the signing goes back too (archived, not deleted)
R.append(("    if (x.src && x.src.kind === 'marked') patch.estSigned = null;\n  }\n  patch.contractLog = L.concat(",
          "    if (x.src && x.src.kind === 'marked') patch.estSigned = null;\n"
          "    /* patch SIGNBOTH: the fill had turned the job green from the pipeline — the signing that did it is undone too: kept on the job\n"
          "       (contractSignUndone + its log), contractStatus / contractSigned / paperSigned.contract cleared, and nothing signed before now\n"
          "       signs it again by itself (STATUSAUTO, this reader, the portal pull, _gcPaperSigned) — only a new signature does */\n"
          "    if (x.was.status && PIPE.test(x.was.status) && low(x.was.contractStatus) !== 'signed' && !s(x.was.contractSignedAt)) {\n"
          "      var __arch = { at: at, by: by, of: x.id, was: { contractStatus: s(p.contractStatus), contractSigned: p.contractSigned || null, contractSignedAt: s(p.contractSignedAt), contractSignedBy: s(p.contractSignedBy), contractSignedVia: s(p.contractSignedVia), contractSignedDoc: s(p.contractSignedDoc), estSigned: p.estSigned || null, paper: (p.paperSigned && p.paperSigned.contract) || null } };\n"
          "      patch.contractSignUndone = __arch; patch.contractSignUndoneAt = at; patch.contractSignUndoneLog = arr(p.contractSignUndoneLog).concat([__arch]).slice(-10);\n"
          "      patch.contractStatus = ''; patch.contractSigned = null; patch.contractSignedAt = ''; patch.contractSignedBy = ''; patch.contractSignedVia = ''; patch.estSigned = null;\n"
          "      if (p.paperSigned && p.paperSigned.contract && !p.paperSigned.contract.undone) { patch.paperSigned = Object.assign({}, p.paperSigned); patch.paperSigned.contract = Object.assign({}, p.paperSigned.contract, { undone: { at: at, by: by } }); }\n"
          "    }\n"
          "  }\n  patch.contractLog = L.concat("))
# 8. CONTRACTAMT fill from a hand-signed paper the CRM just marked: ↩ Undo goes back to before the paper (like the portal's)
R.append(("if (t.kind === 'portal' && !p.contractFrom && p.contractSigned && p.contractSigned.was) e.was = Object.assign({}, e.was, p.contractSigned.was);",
          "if (t.kind === 'portal' && !p.contractFrom && p.contractSigned && p.contractSigned.was) e.was = Object.assign({}, e.was, p.contractSigned.was);\n"
          "    else if (t.kind === 'doc' && !p.contractFrom && p.paperSigned && p.paperSigned.contract && p.paperSigned.contract.was && !p.paperSigned.contract.undone && s(p.paperSigned.contract.docId) === s(t.docId)) e.was = Object.assign({}, e.was, p.paperSigned.contract.was);   /* patch SIGNBOTH */"))
# 9. STATUSAUTO: after an ↩ Undo only a signature made later moves the job
R.append(("function signed(p, mine){\n  if (p.contractSignedAt || low(p.contractStatus) === 'signed' || p.signedAt || p.wonAt",
          "function signed(p, mine){\n"
          "  var __U = p ? Math.max(Date.parse(p.contractSignUndoneAt || '') || 0, Date.parse((p.contractSignUndone && p.contractSignUndone.at) || '') || 0) : 0;   /* patch SIGNBOTH: the signing was undone — only a later one counts */\n"
          "  if (__U) { var af = function(t){ return !!s(t) && (Date.parse(s(t)) || 0) > __U; };\n"
          "    if (af(p.contractSignedAt) || af(p.signedAt) || af(p.wonAt)) return 'the contract was signed';\n"
          "    if (mine.some(function(e){ return af(e.contractSignedAt) || af(e.signedAt) || af(e.acceptedAt); })) return 'the estimate was signed';\n"
          "    return ''; }\n"
          "  if (p.contractSignedAt || low(p.contractStatus) === 'signed' || p.signedAt || p.wonAt"))
# 10. AUTO5: a portal signature from before the undo is not applied again (if this computer's own list of applied ones was lost)
R.append(("  if ((p.esign || {})[r.id]) return Promise.resolve(false);\n  var prevStage",
          "  if ((p.esign || {})[r.id]) return Promise.resolve(false);\n"
          "  if ((p.contractSignUndoneAt || p.contractSignUndone) && !((Date.parse(s(r.signed && r.signed.at)) || 0) > Math.max(Date.parse(p.contractSignUndoneAt || '') || 0, Date.parse((p.contractSignUndone && p.contractSignUndone.at) || '') || 0))) return Promise.resolve(false);   /* patch SIGNBOTH: signed before an ↩ Undo */\n"
          "  var prevStage"))

changed = 0
for old, new in R:
    if src.count(new) == 1:
        continue
    assert src.count(old) == 1, ('anchor', old[:90], src.count(old))
    src = src.replace(old, new); changed += 1

# 1. the script
open_tag = '<script id="gc-patch-signboth">\n'
if src.count(open_tag) == 1:
    a = src.index(open_tag) + len(open_tag); b = src.index('\n</script>', a)
    if src[a:b] != tail:
        src = src[:a] + tail + src[b:]; changed += 1
else:
    assert src.count(open_tag) == 0
    anchor = "try { console.log('[GC] 🚗 Drive mode off by default, per person · 🗺 Route · an old copy updates on open / resume (patch STALEAPP) — _gcDriveMode.state()'); } catch (e) {}\n})();\n</script>"
    assert src.count(anchor) == 1, ('STALEAPP end', src.count(anchor))
    src = src.replace(anchor, anchor + '\n' + open_tag + tail + '\n</script>'); changed += 1

if not changed:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('SIGNBOTH ok (%d change%s)' % (changed, '' if changed == 1 else 's'))
