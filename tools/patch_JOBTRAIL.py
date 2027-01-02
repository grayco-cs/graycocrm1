#!/usr/bin/env python3
"""patch JOBTRAIL (owner 12/28): the job's paper trail, the expenses check and "Close out job".
  /jobtrail-core.js (= netlify/functions/_lib/jobtrail.js) the rule, /jobtrail.js the pages, _lib/jobtrail-srv.js the server.
In index.html:
  1. the two files are loaded after everything else;
  2. the to-do "Verify all costs" is, for the job's own PM, "Put in all expenses for <job>" from 90 % on, and opens the close-out screen;
  3. the Missing job data board, the desk card and the phone home show "Jobs with papers missing";
  4. the quick estimate made for a job that is already going says "Work already done" when the close-out screen opens it (also in tools/quickest_tail.js; 3 also in
     tools/datafull.js);
  5. the combined close-out PDF takes the ticked papers from the close-out screen (also in tools/closeout.js).
Idempotent: a second run says "already patched"."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(T)
TODO_A = "      var jpct=Math.round(job.pct||job.ccProgressPct||0);\n      if(jpct<100) return;                      // only at 100%\n"
TODO_B = """      var jpct=Math.round(job.pct||job.ccProgressPct||0);
      if(jpct>=90 && window._gcJobTrail && window._gcJobTrail.pmOwes(job)){ items.push({priority:'high', icon:'\\uD83E\\uDDFE', pid:job.id, text:'Put in all expenses for '+(job.name||'job'), sub:'Then tap \\u201CAll expenses are in\\u201D on the close-out screen.', tag:'Expenses', action:"if(window._gcJobTrail)window._gcJobTrail.closeout('"+job.id+"')"}); return; }   /* patch JOBTRAIL: the job's PM */
      if(jpct<100) return;                      // only at 100%
"""
IDX = [
 (TODO_A, TODO_B),
 ("""    '<div class="gc-df-list">' + (L.length ? L.slice(0, UI.n)""", """    (W._gcJobTrail ? W._gcJobTrail.listHtml({ mine: !full() || UI.mine }) : '') +   /* patch JOBTRAIL: jobs with papers missing */
    '<div class="gc-df-list">' + (L.length ? L.slice(0, UI.n)"""),
 ("""<button type="button" class="gc-ra-link" data-df-home="board">Open board ›</button></div><div class="cb">' + body + '</div></section>';""", """<button type="button" class="gc-ra-link" data-df-home="board">Open board ›</button></div><div class="cb">' + (W._gcJobTrail ? W._gcJobTrail.homeLine(pmMode) : '') /* patch JOBTRAIL */ + body + '</div></section>';"""),
 ("""  var h = '<div class="fh-sec gc-df-fsec"><span>🧾 '""", """  var h = (W._gcJobTrail ? W._gcJobTrail.homeLine(pmMode) : '') /* patch JOBTRAIL */ + '<div class="fh-sec gc-df-fsec"><span>🧾 '"""),
 ("  open: open, close: close, all: function(){ return all(true); }, check: checkOne, chip: chipText, fix: openFix,\n", "  open: open, close: close, all: function(){ return all(true); }, check: checkOne, chip: chipText, fix: openFix, go: openJob /* patch JOBTRAIL */,\n"),
]
QE = [
 ("  S.cur = dr && dr.quick ? fromEst(dr) : fresh({ pid: pid, leadId: s(lead && lead.id) });\n", "  S.cur = dr && dr.quick ? fromEst(dr) : fresh({ pid: pid, leadId: s(lead && lead.id) }); if (ctx.done && !(dr && dr.quick)) S.cur.workDone = true;   /* patch JOBTRAIL: made for a job that is already going */\n"),
 ("    quick: { v: 1, starter: st.starter, overview: { project: s(ov.project), location: s(ov.location), to: s(ov.to), scope: s(ov.scope) },", "    quick: { v: 1, starter: st.starter, workDone: !!st.workDone, overview: { project: s(ov.project), location: s(ov.location), to: s(ov.to), scope: doneScope(st, ov.scope) },"),
 ("lines: lines, totalCharge: total, quoteTotal: total, scopeSummary: s(ov.scope) || shortScope(secs),", "lines: lines, totalCharge: total, quoteTotal: total, scopeSummary: doneScope(st, s(ov.scope) || shortScope(secs)),"),
 ("function build(mode){\n  var st = S.cur, p = proj(st.pid), lead = leadById(st.leadId),", "/* patch JOBTRAIL: today's date stays; the estimate says that the work is done already */\nfunction doneScope(st, t){ t = s(t); return st.workDone && !/already done/i.test(t) ? 'Work already done' + (t ? ': ' + t : '') : t; }\nfunction build(mode){\n  var st = S.cur, p = proj(st.pid), lead = leadById(st.leadId),"),
 ("  return { id: s(e.id), pid: s(e.pid), leadId: s(e.leadId), nc: q.nc || { name: '', address: '' }, starter:", "  return { id: s(e.id), pid: s(e.pid), leadId: s(e.leadId), workDone: q.workDone === true, nc: q.nc || { name: '', address: '' }, starter:"),
]
CL = [
 ("  combined: function(pid, keys){ var L = S.items.filter(", "  combined: function(pid, keys){ var L = keys && keys[0] && keys[0].key ? keys : /* patch JOBTRAIL: the papers themselves, from the close-out screen */ S.items.filter("),
]
TAIL = """<!-- __GC_PATCH_JOBTRAIL__ (owner 12/28): lead, estimate, signature, invoices and expenses on every job; "Close out job" -->
<script src="jobtrail-core.js"></script>   <!-- the rule (netlify/functions/_lib/jobtrail.js is the same file) -->
<script src="jobtrail.js" id="gc-patch-jobtrail"></script>
"""
# the older question "use this estimate as the contract?" waits while the close-out screen or the signature window is open, and says "signed" only when it is
OFFER = [("function offer(p, bid){\n  if(document.getElementById('gc-est-contract-offer')) return;\n",
  "function offer(p, bid, late){\n  if(document.getElementById('gc-est-contract-offer')) return;\n  if(document.querySelector('#gc-jt-co,#gc-sf')){ ST.call(window, function(){ offer(p, bid, true); }, 1500); return; }   /* patch JOBTRAIL: never over the close-out screen */\n  if(late){ var q = ((window._crm && window._crm.projects) || []).find(function(x){ return x && x.id === p.id; }); if(!q || num(q.contract) > 0) return; }\n  var sg = true; try{ var r = window._gcSignFirst && window._gcSignFirst.papers(p.id); sg = !(r && r.ok === false); }catch(e){}\n"),
 ("esc(p.name || 'Job') + ' is signed</div>'", "esc(p.name || 'Job') + (sg ? ' is signed' : ' has no contract amount yet') + '</div>'")]
# a "Completed" an automation wrote seconds after a click was noted as typed (STAYSENT) and came back on the screen after every put-back: the close-out rule crosses the note off
FORGET = [("  waits: waits,   /* patch STAYSENT: something of this job was changed here",
  "  /* patch JOBTRAIL: field f of this record was put back by a rule: what stood there was nobody's typing, so it is not put over again */\n  forget: function(k, id, f){ try { id = String(id); var L = chOf(k, id), q = K2(f, ''); if (!L || !L.i[q]) return false; delete L.i[q]; if (!Object.keys(L.i).length) CH[k].delete(id); chSave(k, id); return true; } catch (e) { return false; } },\n  waits: waits,   /* patch STAYSENT: something of this job was changed here")]
def go(path, R, tail=''):
    t = open(path, encoding='utf-8', newline='').read(); n = 0
    for a, b in R:
        if b in t: continue
        if t.count(a) != 1: sys.exit('JOBTRAIL: %d of %r in %s' % (t.count(a), a[:80], os.path.basename(path)))
        t = t.replace(a, b); n += 1
    if tail and tail.strip('\n') not in t:
        i = t.rfind('</script>') + len('</script>'); t = t[:i] + '\n' + tail.rstrip('\n') + t[i:]; n += 1
    if n: open(path, 'w', encoding='utf-8', newline='').write(t)
    return n
n = go(os.path.join(ROOT, 'index.html'), IDX + QE + CL + OFFER + FORGET, TAIL) + go(os.path.join(T, 'quickest_tail.js'), QE) + go(os.path.join(T, 'datafull.js'), IDX[1:]) + go(os.path.join(T, 'closeout.js'), CL)
print('JOBTRAIL patched (%d)' % n if n else 'JOBTRAIL already patched')
