#!/usr/bin/env python3
"""patch CAMT2 (owner 12/8, the Projects list's Contract column: "—" and "❓ check contract amount — open the file" on several jobs:
"why aren't these reading and working"; "those contracts are plain words and you can't miss").

  python3 tools/patch_CAMT2.py [index.html]

Changes the CONTRACTAMT script (<script id="gc-patch-contractamt">) in place (tools/camt2_block.js is put in it):
  · the reader: an amount in words counts only when it is one clean number right next to its figure (before it: "… Dollars and
    21/100 ($X)", or after it: "$X (… Dollars)"); words it cannot read cleanly are ignored (the figure is used) — only words that
    truly differ make "not sure". More wording: Agreement Price, Contract Total, the price for the Work, Total Due, Base Price,
    "Owner shall pay (the) Contractor $X" (never a deposit / retainage …), "shall be paid the sum of"; a heading ("2 — CONTRACT
    PRICE") over a "Total Contract Price:" cell; a label wrapped onto the next line (a second look at the paper's words as one text).
    Two different totals keep both amounts (the list offers them).
  · RV 3: every older "not sure" is read again once (a paper read before is read again on any staff computer, not only an admin's).
  · the server (netlify/functions/contract-read.js): a signed paper still not sure → read there once (a few per run, a limit per
    session; when the list is drawn, no timer); filled by itself only when it passes every check, else the candidate is offered.
  · the Projects list: the reason on screen in plain words, ✅ Use it for a candidate, an inline Enter amount (admin / office / PM):
    logged in contractLog ('typed'), ↩ Undo.
Every anchor must occur exactly once in that script. A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-contractamt">'
assert src.count(MARK) == 1, ('CONTRACTAMT script', src.count(MARK))
a0 = src.index(MARK); b0 = src.index('\n</script>', a0)
head, body, tail = src[:a0], src[a0:b0], src[b0:]
if '/* ── patch CAMT2' in body:
    print('already patched'); sys.exit(0)
assert '/*CAREADER*/' in body, 'CAREADER first'
block = open(os.path.join(HERE, 'camt2_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in block.lower(), 'no </script> inside the patch'


def rep(old, new):
    global body
    n = body.count(old)
    assert n == 1, (n, old[:140])
    body = body.replace(old, new)


# ── RV 3 ──
rep("/*CAREADER*/ var RV = 2;",
    "/*CAREADER*/ var RV = 3;   /* patch CAMT2: 3 — every older \"not sure\" is read again once by the reader below */")
# ── more wording ──
rep(r"|\b(?:the\s+)?(?:total\s+)?sum\s+of\b/i,",
    r"|\b(?:the\s+)?(?:total\s+)?sum\s+of\b|\bagreement\s+(?:price|sum|amount|total)\b|\bcontract\s+total\b|\bprice\s+for\s+the\s+(?:work|project)\b/i,   /* + CAMT2 */")
rep(r"|\bnot\s+to\s+exceed\b/i,",
    r"|\bnot\s+to\s+exceed\b|\btotal\s+(?:amount\s+)?due\b|\bbase\s+price\b|\b(?:shall|will|agrees?\s+to)\s+pay\s+(?:to\s+)?(?:the\s+)?(?:sub-?\s?)?contractor\b/i,   /* + CAMT2 */")
# ── a heading over a "Total Contract Price:" cell is a heading, not a second total ──
rep("for (var x = a; x < first; x++) if (LABELS.some(function(L){ return L.test(lines[x]); }) || BAD.test(lines[x])) return { skip: true };",
    "for (var x = a; x < first; x++) if ((LABELS.some(function(L){ return L.test(lines[x]); }) && !isHeadLine(lines[x])) || BAD.test(lines[x])) return { skip: true };   /* CAMT2: a heading line */")
# ── the reader ──
rep("function readText(text){", "function readText(text, jo){   /* CAMT2: jo = the second look (the words as one text: tiers 1–2 only) */")
rep("var tiers = [[], [], []], odd = 0, amb = 0;", "var tiers = [[], [], []], odd = 0, amb = 0, oddV = [];")
rep("for (var k = 0; k < LABELS.length; k++) {\n      var rx = new RegExp(",
    "for (var k = 0; k < (jo ? 2 : LABELS.length); k++) {\n      var rx = new RegExp(")
rep("if (BAD.test(head)) continue;",
    "if (BAD.test(head.replace(/\\b(?:shall|will|to)\\s+be\\s+paid\\b/gi, ' '))) continue;   /* CAMT2: \"the Contractor shall be paid the sum of\" */")
rep("""        var wv = good.length ? wordsNum(tail.slice(0, good[0].i)) : wordsNum(tail);
        if (good.length && wv == null && /^\\s*\\(/.test(tail.slice(good[0].end))) wv = wordsNum(tail.slice(good[0].end, good[0].end + 300));   /* "$12,300.00 (Twelve Thousand Three Hundred Dollars)" */
        if (good.length) { v = good[0].v; if (wv != null && Math.abs(wv - v) > 0.5) { odd++; continue; } }
        else if (wv != null && wv >= 100) v = wv;
        else continue;""",
    """        if (payTooEarly(m, tail, ms)) continue;   /* CAMT2: "shall pay the Contractor a deposit of $X" is not the total */
        var wq = good.length ? wordsNear(tail, good[0]) : wordsClean(tail);   /* CAMT2: only words right next to the figure that make one clean number */
        if (good.length) { v = good[0].v; if (wq && !wordsAgree(wq, v)) { odd++; oddV.push(wordsVOf(wq), v); continue; } }
        else if (wq && wq.v >= 100) v = r2(wq.v);
        else continue;""")
rep("if (odd) return { unsure: true, why: 'the amount in words and in figures differ', sig: sig };",
    "if (odd) return { unsure: true, why: 'the amount in words and in figures differ', sig: sig, cands: oddV.filter(function(x, i, a){ return a.indexOf(x) === i; }).slice(0, 4) };")
rep("return { unsure: true, why: keys.length + ' different amounts for \"' + L[0].label + '\"', sig: sig };",
    "return { unsure: true, why: keys.length + ' different amounts for \"' + L[0].label + '\"', sig: sig, cands: keys.map(Number).slice(0, 4) };")
rep("  if (amb) return { unsure: true, why: 'the totals could not be matched to their amounts', sig: sig };",
    "  if (jo) return { unsure: true, why: 'no labelled total in the file', sig: sig };\n"
    "  if (lines.length > 1) { var jr = readText(lines.join(' '), 1); if (!jr.unsure) return jr; }   /* CAMT2: a label wrapped onto the next line (\"the Contract\\nSum shall be …\") */\n"
    "  if (amb) return { unsure: true, why: 'the totals could not be matched to their amounts', sig: sig };")
# ── reading the job's papers: an older "not sure" again on any staff computer; the amounts of a "not sure" kept ──
rep("if (!budget.bf) L = L.filter(function(d){ return isNewEvent(docAt(d)); });",
    "if (!budget.bf) L = L.filter(function(d){ return isNewEvent(docAt(d)) || !!((p.contractDocReads || {})[s(d.id)]); });   /* CAMT2: or a paper read before (read again once) */")
rep("got[s(d.id)] = r.unsure ? { u: 1, w: s(r.why).slice(0, 80), sig: r.sig ? 1 : 0, at: nowIso(), v: RV, via: via } :",
    "got[s(d.id)] = r.unsure ? { u: 1, w: s(r.why).slice(0, 80), sig: r.sig ? 1 : 0, at: nowIso(), v: RV, via: via, cs: r.cands && r.cands.length ? r.cands.slice(0, 4) : undefined } :")
rep("via: rd && rd.via === 'post' ? 'post' : '' });", "via: rd && rd.via === 'post' ? 'post' : '', rd: rd || null });   /* + CAMT2: rd */")
# ── the server pass, in the same run (no timer) ──
rep("var budget = { left: o.reads != null ? o.reads : 30 }, by = o.by || myName();",
    "var budget = { left: o.reads != null ? o.reads : 30, srv: o.srv != null ? o.srv : SRV_RUN }, by = o.by || myName();   /* + CAMT2: srv */")
rep("      try { if (budget.left > 0) await readJob(p, docs, budget); } catch (e) { S.errs++; warn(e); }\n",
    "      try { if (budget.left > 0) await readJob(p, docs, budget); } catch (e) { S.errs++; warn(e); }\n"
    "      try { if (budget.srv > 0 && SV.left > 0) await srvJob(projById(jobs[i].id) || p, docs, budget); } catch (e) { S.errs++; warn(e); }   /* CAMT2: the server, a few papers per run */\n")
# ── the backfill's own runs wait for a run already going (it returned without filling, and the summary was counted too early) ──
rep("      await run({ reads: 0, by: myName() });\n      BF.counts = bfCounts(",
    "      while (S.busy) await wait(300);   /* CAMT2 */\n      await run({ reads: 0, by: myName() });\n      BF.counts = bfCounts(")
rep("    await run({ reads: 0, by: myName() });\n  } catch (e) { S.errs++; warn(e); }\n  finally {\n    BF.running = false;",
    "    while (S.busy) await wait(300);   /* CAMT2 */\n    await run({ reads: 0, by: myName() });\n  } catch (e) { S.errs++; warn(e); }\n  finally {\n    BF.running = false;")
# ── the Projects list cell ──
old_a = "  if (o.unsure) kids.push(e.jsxs('details', { 'data-gc-ca-unsure': '1',"
old_b = "whyLine(o.unsure) }) ] }));\n"
assert body.count(old_a) == 1 and body.count(old_b) == 1, 'the ❓ details'
i = body.index(old_a); j = body.index(old_b, i) + len(old_b)
body = body[:i] + "  if (o.unsure && !(c > 0)) kids.push(unsureBox(e, p, o.unsure));   /* patch CAMT2: the reason on screen, ✅ Use it, Enter amount */\n" + body[j:]
rep("if (lf && isAdmin()) kids.push(btn(e, '↩ Undo',", "if (lf && (isAdmin() || (lf.how === 'typed' && isStaffMoney()))) kids.push(btn(e, '↩ Undo',")
# ── ↩ Undo of a typed amount ──
rep("if (!L[i].undone && /^(signed|signed-no-amount|used|estimate|backfill|activated)$/.test(L[i].how)) return L[i]; } return null; }",
    "if (!L[i].undone && /^(signed|signed-no-amount|used|estimate|backfill|activated|typed)$/.test(L[i].how)) return L[i]; } return null; }   /* + CAMT2: typed */")
rep("var p = projById(pid); if (!p || !isAdmin()) return false;\n  var L = logOf(p), i = L.length - 1; while (i >= 0 && (L[i].undone || !/^(signed|signed-no-amount|used|estimate|backfill|activated)$/.test(L[i].how))) i--;",
    "var p = projById(pid); if (!p) return false; var lf0 = lastFill(p); if (!(isAdmin() || (lf0 && lf0.how === 'typed' && isStaffMoney()))) return false;   /* CAMT2: who typed it may undo it */\n"
    "  var L = logOf(p), i = L.length - 1; while (i >= 0 && (L[i].undone || !/^(signed|signed-no-amount|used|estimate|backfill|activated|typed)$/.test(L[i].how))) i--;")
rep("  if (x.how === 'estimate') { patch.estValue = x.was.estValue || 0; patch.estimateFrom = null; }\n  else {",
    "  if (x.how === 'estimate') { patch.estValue = x.was.estValue || 0; patch.estimateFrom = null; }\n  else if (x.how === 'typed') patch = undoTyped(p, x, at);   /* CAMT2 */\n  else {")
# ── the block, and the console handle ──
api = "W._gcCAmt = { RV: RV,"
rep(api, block + "\n" + api)
rep("state: function(){ return { busy: S.busy, runs: S.runs, last: S.last, errs: S.errs, lastRun: S.lastRun, docs: S.docs }; } };",
    "state: function(){ return { busy: S.busy, runs: S.runs, last: S.last, errs: S.errs, lastRun: S.lastRun, docs: S.docs }; } };\n"
    "W._gcCAmt.camt2 = { view: unsureView, use: useCand, enter: enterAmt, wordsNear: wordsNear, wordsVal: wordsVal, srv: function(){ return { left: SV.left, calls: SV.calls, pend: Object.keys(SV.pend) }; } };   /* patch CAMT2 */")
# the header comment's console line
rep("   Console: _gcCAmt.run(), .plan(job), .read(text), .state() ── */",
    "   Console: _gcCAmt.run(), .plan(job), .read(text), .state(), .camt2.srv() (patch CAMT2) ── */")

open(path, 'w', encoding='utf-8').write(head + body + tail)
print('patched CAMT2')
