#!/usr/bin/env python3
"""Idempotent patch WALLSTOP2 (owner 12/24: "This takeoff software has to be exact").

index.html
  · tools/wallstop2_block.js (word for word, after the PBTRADES block): the mark "From an old takeoff. Measure before you use this." on an
    open estimate's lines, and the question the STAFF member gets before a customer copy leaves with lines that are not measured.
  · PBEST: a plan line that is not proven (hold) is never put into an estimate; one that is already there is left as it is (est.pbWait lists what waits).
  · PBMANUAL: a line sent from the trades sheet carries calc.ok (it was drawn or confirmed).
  · the send, print, PDF and e-sign functions ask first (window._gcEstWait.gate).
  · Missing job data board: one line with the number of open estimates that still hold old takeoff lines (nightly check, no To-Do, no message).
Usage: python3 tools/patch_WALLSTOP2.py [index.html]
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
BLOCK = open(os.path.join(ROOT, 'tools', 'wallstop2_block.js'), encoding='utf-8').read().rstrip('\n')
MARK = '<script id="gc-patch-wallstop2">'
assert BLOCK.startswith(MARK) and BLOCK.endswith('</script>')
T = '/* patch WALLSTOP2 */'
EDITS = [
 # PBEST.mergeLines
 ("  var res = { kept: [], deleted: [], archived: [], added: 0, updated: 0 };\n  var mine = function(l){ return l && l.pb && l.pb.planId === plan.id; };",
  "  var res = { kept: [], deleted: [], archived: [], added: 0, updated: 0 }, wait = [], proven = !!(plan.est && plan.est.gate);   /* patch WALLSTOP2 */\n  var mine = function(l){ return l && l.pb && l.pb.planId === plan.id; };"),
 ("    var want = lineFrom(x, plan, mult), l = present[k], kept = [];\n    if (l) {",
  "    var want = lineFrom(x, plan, mult), l = present[k], kept = [];\n    if (x.hold) { if (l) delete l.pb.ok; else wait.push({ key: k, desc: x.desc, name: s(x.cat || x.trade || x.desc) }); return; }   /* patch WALLSTOP2: not proven: never put in; what is already there stays as it is, marked */\n    if (l) {"),
 ("    written[k] = {}; FIELDS.forEach(function(f){ written[k][f] = want[f]; });\n  });",
  "    if (proven) l.pb.ok = 1;   /* patch WALLSTOP2 */\n    written[k] = {}; FIELDS.forEach(function(f){ written[k][f] = want[f]; });\n  });"),
 ("  est.lines = lines; est.pbWritten = written; est.pbDeleted = deleted; est.pbArchived = archived;\n  return res;",
  "  est.lines = lines; est.pbWritten = written; est.pbDeleted = deleted; est.pbArchived = archived; if (wait.length || est.pbWait) est.pbWait = wait;   /* patch WALLSTOP2 */\n  arr(plan.est && plan.est.anyway).forEach(function(n){ if (n && n.at && !arr(est.sentAnyway).some(function(x){ return x.at === n.at; })) est.sentAnyway = arr(est.sentAnyway).concat([{ at: s(n.at), by: s(n.by), how: s(n.how), n: +n.n || 0, missing: (n.names || []).map(s), pb: 1 }]).slice(-40); });\n  try { if (W._gcEstWait) W._gcEstWait.seen(plan); } catch (e) {}\n  return res;"),
 ("    else if (res.locked) why = 'the estimate is ' + est.status + ': not changed';\n  }",
  "    else if (res.locked) why = 'the estimate is ' + est.status + ': not changed';\n    else if (arr(plan.est && plan.est.lines).some(function(x){ return x && x.hold; })) why = 'lines that are not proven stay as they were';   /* patch WALLSTOP2 */\n  }"),
 ("taxRate: +st.tax || 0, why: why, locked: !!res.locked, pid: est.pid || est.leadId || '' };",
  "taxRate: +st.tax || 0, why: why, locked: !!res.locked, waiting: arr(est.pbWait).length, pid: est.pid || est.leadId || '' };"),
 # an amount a person changed, also on a line from the trades sheet
 ("if (l && l.pb && FIELDS.indexOf(f) >= 0) { l.pbEdited",
  "if (l && (l.pb || (f === 'qty' && l.calc && l.calc.from === 'planbuilder')) && FIELDS.indexOf(f) >= 0) { l.pbEdited"),
 ("' archived line(s).' : '') + '</span><span style=\"flex:1\"></span><button type=\"button\" class=\"btn\" data-pb-openplan>",
  "' archived line(s).' : '') + '</span>' + (arr(e.pbWait).length ? '<span data-pb-wait style=\"color:#b45309;font-weight:700\">' + arr(e.pbWait).length + ' line' + (arr(e.pbWait).length > 1 ? 's' : '') + ' not proven, not in this estimate: measure or check the walls in the plan first.</span>' : '') + '<span style=\"flex:1\"></span><button type=\"button\" class=\"btn\" data-pb-openplan>"),
 # PBMANUAL.addLines
 ("room: s(meta.room), at: at, by: who } };\n      if (l.unit)", "room: s(meta.room), at: at, by: who } };\n      if (l.ok) n.calc.ok = 1;   /* patch WALLSTOP2: drawn or confirmed by a person */\n      if (l.unit)"),
 # the builder never turns an unknown amount of a plan line (0) into 1
 ("    l.qty=parseFloat(l.qty)||1;\n    l.cat=l.cat||'General';\n    l.type=l.type||'labor';\n    l.desc=l.desc||'(no description)';\n    const isMat",
  "    l.qty=parseFloat(l.qty)||((l.pb||(l.calc&&l.calc.from==='planbuilder'))&&+l.qty===0?0:1);   /* patch WALLSTOP2 */\n    l.cat=l.cat||'General';\n    l.type=l.type||'labor';\n    l.desc=l.desc||'(no description)';\n    const isMat"),
 # before a customer copy leaves: the staff member sees what is not measured
 ("  if (!/@grayco-cs\\.com$/.test(myEmail())) { toast('Sign in with your @grayco-cs.com account to send from the CRM.', true); return; }\n  if (!profileOk(e, function(){ openSend(estId, opts); })) return;",
  "  if (!/@grayco-cs\\.com$/.test(myEmail())) { toast('Sign in with your @grayco-cs.com account to send from the CRM.', true); return; }\n  if (W._gcEstWait && W._gcEstWait.gate(e, function(){ openSend(estId, opts); })) return;   /* patch WALLSTOP2 */\n  if (!profileOk(e, function(){ openSend(estId, opts); })) return;"),
 ("    var e = estById(estId), self = this, args = arguments;\n    if (!e) return f.apply(self, args);\n",
  "    var e = estById(estId), self = this, args = arguments;\n    if (!e) return f.apply(self, args);\n    if (W._gcEstWait && W._gcEstWait.gate(e, function(){ W._gcESignEstimate(estId, opts); })) return Promise.resolve({ ok: false, blocked: true, error: 'Some lines are not measured yet. Answer the question on the screen.' });   /* patch WALLSTOP2 */\n"),
 ("  if(o && o.current) return viewer((est.name || 'Estimate')",
  "  if(!(o && o.asked) && (o && o.current || !(await window._gcEstSentCopies(est)).length) && window._gcEstWait && window._gcEstWait.gate(est, function(){ window._gcEstPdfOpen(est, Object.assign({}, o, { asked: true })); }, 'Open anyway')) return null;   /* patch WALLSTOP2 */\n  if(o && o.current) return viewer((est.name || 'Estimate')"),
 ("function printEst(){\n", "function printEst(){\n  if(window._gcEstWait&&window._gcEstWait.gate(window._gcEstWait.open(),printEst,'Print anyway'))return;   /* patch WALLSTOP2 */\n"),
 ("function saveEstPDF(){\n  try{ saveSlotState(); }catch(e){}\n", "function saveEstPDF(){\n  try{ saveSlotState(); }catch(e){}\n  if(window._gcEstWait&&window._gcEstWait.gate(window._gcEstWait.open(),saveEstPDF,'Make the PDF anyway'))return;   /* patch WALLSTOP2 */\n"),
 ("openSend: openSend, send: send, openUpload: openUpload,", "openSend: openSend, send: send, setEst: setEst, openUpload: openUpload,"),
 # an order draft made from old lines: the staff see it, the paper does not
 ("    h += '<div class=\"pv\">' + P.html(m, { received: st !== 'draft' }) + '</div>';\n  } else if (V.mode === 'edit') h += editHtml(d);",
  "    if (W._gcEstWait) h += W._gcEstWait.poHtml(po);   /* patch WALLSTOP2 */\n    h += '<div class=\"pv\">' + P.html(m, { received: st !== 'draft' }) + '</div>';\n  } else if (V.mode === 'edit') h += (W._gcEstWait ? W._gcEstWait.poHtml(po) : '') + editHtml(d);"),
 ("(c.missingCost ? ' (' + c.missingCost + ' line(s) no cost)' : '') : '') + '</div></div><span class=\"chip ' + esc(po.statusNow)",
  "(c.missingCost ? ' (' + c.missingCost + ' line(s) no cost)' : '') : '') + '</div>' + (W._gcEstWait ? W._gcEstWait.poHtml(po, true) : '') + '</div><span class=\"chip ' + esc(po.statusNow)"),
 ("(isAdmin() || isOffice() ? ' · cost ' + esc(money(po.cost)) : '') + '</span></div><span class=\"gces-chip ' + (po.status",
  "(isAdmin() || isOffice() ? ' · cost ' + esc(money(po.cost)) : '') + '</span>' + (W._gcEstWait ? W._gcEstWait.poHtml(po, true) : '') + '</div><span class=\"gces-chip ' + (po.status"),
 # the Missing job data board
 ("+ ' Nothing here is filled in by itself.</div>' +\n",
  "+ ' Nothing here is filled in by itself.</div>' +\n    (full() && !UI.mine && rep && +rep.oldEst > 0 ? '<div class=\"gc-df-sub\" data-df-oldest=\"1\" style=\"color:#b45309;font-weight:700\">' + (+rep.oldEst) + ' open estimate' + (+rep.oldEst === 1 ? ' has' : 's have') + ' lines from an old takeoff. Measure them before you use them.</div>' : '') +   /* patch WALLSTOP2 */\n"),
]
did = 0
for a, b in EDITS:
    if b in src: continue
    assert src.count(a) == 1, (src.count(a), a[:120])
    src = src.replace(a, b); did += 1
if MARK in src:
    assert src.count(MARK) == 1
    i = src.index(MARK); j = src.index('</script>', i) + len('</script>')
    if src[i:j] != BLOCK: src = src[:i] + BLOCK + src[j:]; did += 1
else:
    p = '<script id="gc-patch-pbtrades">'; assert src.count(p) == 1
    j = src.index('</script>', src.index(p)) + len('</script>')
    src = src[:j] + '\n' + BLOCK + src[j:]; did += 1
if not did: print('WALLSTOP2: already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src); print('WALLSTOP2: patched (%d)' % did)
