#!/usr/bin/env python3
"""patch YEARACCT (follows YEARBACK; owner 12/28: old work typed in in 2027 counts in its own year): the small jobs of a running account.

  · Running accounts (follows ACCTNOW, whose form has the days): the invoice for ticked small jobs
    starts on the last day the work was done when that was in an earlier year, else today, as before.
  · The work order form on the job page has "Done on".
  · New project: "Completed" with no day at all ticks "Old job, just adding it in"; a day of this month takes it off again.
The same edits go into the word-for-word copies (tools/acctboard.js, tools/acctjob_tail.js, netlify/functions/_lib/acctjob.js); then
tools/patch_YEARBACK.py brings tools/yearback.js into the page. A re-run prints "already patched". Marker: /* patch YEARACCT */
"""
import os, subprocess, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PAGE = 'index.html'; n = []
rd = lambda f: open(os.path.join(R, f), encoding='utf-8').read()
def edit(files, pairs):
    for f in files:
        t = t0 = rd(f)
        for a, b in pairs:
            if b in t: continue
            assert t.count(a) == 1, '%s: anchor found %d times: %r' % (f, t.count(a), a[:120]); t = t.replace(a, b)
        if t != t0: open(os.path.join(R, f), 'w', encoding='utf-8').write(t); n.append(f)

edit(['netlify/functions/_lib/acctjob.js', PAGE], [
 ("/* one invoice for several small jobs: a line each,", """/* patch YEARACCT: the day of an invoice for these small jobs: the last day the work was done when that was in an earlier year, else today */
function invDay(ws, at){
  var t = ymd(at) || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), L = arr(ws).map(function(w){ return ymd(w.doneAt); }), d = L.slice().sort().pop() || '';
  return L.length && L.every(Boolean) && d.slice(0, 4) < t.slice(0, 4) ? d : t;
}
/* one invoice for several small jobs: a line each,"""),
 ("  if (ws.length === 1) return invoiceFor(p, ws[0], o);\n", "  if (ws.length === 1) return invoiceFor(p, ws[0], o);\n  o = Object.assign({}, o, { date: ymd(o.date) || invDay(ws, o.at) });   /* patch YEARACCT */\n"),
 ("invoiceForMany: invoiceForMany,", "invoiceForMany: invoiceForMany, invDay: invDay,")])

edit(['tools/acctjob_tail.js', PAGE], [
 ("  var w = AJ.clean(f, { id: id, requestedAt: today(), pm: s(p.pm),", "  f = doneOn(f, null);   /* patch YEARACCT */\n  var w = AJ.clean(f, { id: id, requestedAt: today(), pm: s(p.pm),"),
 ("/* ══ 2. work orders ═══════════════════════════════════════════════════ */\n", "/* ══ 2. work orders ═══════════════════════════════════════════════════ */\n/* patch YEARACCT: a \"Done on\" day somebody typed means it is done */\nfunction doneOn(f, w){ return f && s(f.doneAt) && s(f.doneAt).slice(0, 10) !== s(w && w.doneAt).slice(0, 10) && s(f.status) !== 'done' ? Object.assign({}, f, { status: 'done' }) : f; }\n"),
 ("  var was = s(w.status);\n  setWo(pid, woId, function(x){ var y = AJ.clean(f, x);", "  var was = s(w.status); f = doneOn(f, w);\n  setWo(pid, woId, function(x){ var y = AJ.clean(f, x);"),
 ("  var inv = AJ.invoiceFor(p, w, { at: nowIso(), by: me().name, amt: o.amt, date: o.date, num: o.num, sent: o.sent });", "  var inv = AJ.invoiceFor(p, w, { at: nowIso(), by: me().name, amt: o.amt, date: o.date || AJ.invDay([w], today()), num: o.num, sent: o.sent });"),
 ("x.status = 'done'; x.doneAt = today(); } return x; }, 'invoiced '", "x.status = 'done'; x.doneAt = inv.date; } return x; }, 'invoiced '"),
 ("  var inv = AJ.invoiceForMany(p, ws, { at: nowIso(), by: me().name, date: o.date }), ok = false;", "  var inv = AJ.invoiceForMany(p, ws, { at: nowIso(), by: me().name, date: o.date || AJ.invDay(ws, today()) }), ok = false;"),
 ("x.status = 'done'; x.doneAt = x.doneAt || today(); } return logOf(x, 'on one invoice", "x.status = 'done'; x.doneAt = x.doneAt || inv.date; } return logOf(x, 'on one invoice"),
 ("' made on this account — nothing was sent. Send it from Invoices.'; }", "' made on this account' + (r.invoice.date !== today() ? ', dated ' + day(r.invoice.date) : '') + ' — nothing was sent. Send it from Invoices.'; }")])

edit(['tools/acctboard.js'], [("status: 'Active', stage: 'Active', contract: 0,", "status: 'active', stage: 'Active', contract: 0,")])   # as the page already has it
edit(['tools/acctboard.js', PAGE], [   # the form itself (its days, invoice date) is patch ACCTNOW's
 ("    '@media(max-width:760px){.gcab{padding:12px 12px 110px}", "    '@media(min-width:761px){.gcab .add .gc-yb-h{height:0;margin:0!important}.gcab .card[data-ab-add]:has(.gc-yb-h){padding-bottom:28px}}' +\n    '@media(max-width:760px){.gcab{padding:12px 12px 110px}"),   # the hint never pushes the boxes out of line
 ("esc(S.invDate || today())", "esc(S.invDate || AJ().invDay(T.map(function(k){ return AJ().get(p, k); }), today()))"),
 ("  if (S.hi && S.hiGo && p) { S.hiGo = false; var hr = [].filter.call(el.querySelectorAll('[data-ab-wo]'), function(x){ return x.getAttribute('data-ab-wo') === S.hi; })[0]; if (hr) hr.scrollIntoView({ block: 'center' }); }\n}\nfunction say(ok, t){ S.msg = [ok, t]; ", '  if (S.hi && S.hiGo && p) { S.hiGo = false; var hr = [].filter.call(el.querySelectorAll(\'[data-ab-wo]\'), function(x){ return x.getAttribute(\'data-ab-wo\') === S.hi; })[0]; if (hr) hr.scrollIntoView({ block: \'center\' }); }\n  try { if (W._gcYB) W._gcYB.scan(); } catch (e) {}   /* patch YEARACCT: the last day used, "Counts in 2026" */\n}\nfunction say(ok, t){ S.msg = [ok, t]; ')])

edit([PAGE], [
 ("var oldT = false, oldP = function(){", "var oldT = false, oldN = function(){ if (!oldT) q('old').checked = ['start', 'end', 'signed', 'fin'].some(function(k){ var v = s(q(k).value); return W._gcYB.past(v) && v < W._gcYB.NEW && v < W._gcYB.today(); }) || (q('status').value === 'completed' && W._gcYB.today() >= W._gcYB.NEW && !['start', 'end', 'signed', 'fin'].some(function(k){ return s(q(k).value); })); oldP(); },   /* patch YEARACCT */\n          oldP = function(){"),
 ("q('status').addEventListener('change', oldP);", "q('status').addEventListener('change', oldN);"),
 ("q(k).addEventListener('change', function(){ var v = s(this.value); if (!oldT && W._gcYB.past(v) && v < W._gcYB.NEW && v < W._gcYB.today()) q('old').checked = true; oldP(); }); }); oldP();", "q(k).addEventListener('change', oldN); }); oldP();")])
out = subprocess.run([sys.executable, os.path.join(R, 'tools/patch_YEARBACK.py')], capture_output=True, text=True, check=True).stdout.strip()
if 'up to date' in out: n.append('the YEARBACK copy')
print('YEARACCT: ' + ('patched ' + ', '.join(n) if n else 'already patched'))
