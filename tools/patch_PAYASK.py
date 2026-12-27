#!/usr/bin/env python3
"""patch PAYASK (12/27): the last browser boxes on Payroll and on gift codes. "✓ Approve all & record", "Deny" (run), "✓ Approve this check",
"✕ Deny this check", "Approve payroll for this week" and Cancel gift code asked with the browser's own confirm() / prompt(), which freezes the page and
which an installed iPhone app can swallow (then nothing happens). They now ask in the CRM's own box (_gcFoAsk / _gcFoPrompt). While that box is open the
page goes on, so the run is read again after the answer: one that changed meanwhile is not approved, the screen says so.
tools/lineappr_tail.js holds the check buttons word for word and gets the same lines. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
R = [
("""  var why=prompt('Deny this payroll run — what needs fixing?'); if(why===null) return;
""", """  var why=await window._gcFoPrompt('Deny this payroll run — what needs fixing?', '', 'Deny this run'); if(why===null) return;   /* patch PAYASK */
"""),
("""  if(!(_la&&_la.yes) && !confirm('Approve '+live.length+' check'+(live.length>1?'s':'')+' totaling '+money(t.net)+'?\\n\\n'
    +'This records every check, posts '+money(t.gross)+' of wages and '+money(t.employerTotal)+' of employer taxes to the books, and draws '+money(t.net)+' from the payroll account.')) return;
""", """  if(!(_la&&_la.yes)){   /* patch PAYASK: asked in the page; read again after the answer */
    var _was=JSON.stringify([r.status,live.length,t.net,t.gross]);
    if(!(await window._gcFoAsk('Approve '+live.length+' check'+(live.length>1?'s':'')+' totaling '+money(t.net)+'?\\n\\n'
      +'This records every check, posts '+money(t.gross)+' of wages and '+money(t.employerTotal)+' of employer taxes to the books, and draws '+money(t.net)+' from the payroll account.', '✓ Approve and record'))) return;
    all=await P.runs(); r=all.find(function(x){ return x.id===runId; }); live=((r&&r.lines)||[]).filter(function(L){ return L.status!=='denied'; }); t=totalsOf((r&&r.lines)||[]);
    if(!r || JSON.stringify([r.status,live.length,t.net,t.gross])!==_was){ alert('Not approved: this run was changed while you were reading. Look at it again.'); render(); return; }
  }
"""),
("""    if(!confirm('Approve payroll for this week?\\n\\n'+lines+'\\n\\nTotal '+money(tot)
               +'\\n\\nThe office can pay these once you approve.')) return;
    var a=window._gcApprovePayrollWeek();
""", """    return window._gcFoAsk('Approve payroll for this week?\\n\\n'+lines+'\\n\\nTotal '+money(tot)
               +'\\n\\nThe office can pay these once you approve.', '✓ Approve').then(function(yes){ if(!yes) return;   /* patch PAYASK */
    var a=window._gcApprovePayrollWeek();
"""),
("""      alert('✅ Payroll approved for the week of '+a.week+' by '+a.by+'.\\n\\nThe office can pay now.');
    }
""", """      alert('✅ Payroll approved for the week of '+a.week+' by '+a.by+'.\\n\\nThe office can pay now.');
    } });
"""),
("""  if (a === 'void') { var why = W.prompt('Cancel this gift code? It will stop working and its amount goes back to the member\\'s credit. Why?', ''); if (why === null) return; busy(api('?act=void', { id: id, reason: why }), 'Gift code cancelled — the amount is back on their credit', true).catch(function(){}); return; }
""", """  if (a === 'void') { W._gcFoPrompt('Cancel this gift code? It will stop working and its amount goes back to the member\\'s credit. Why?', '', 'Cancel the gift code').then(function(why){ if (why === null) return; busy(api('?act=void', { id: id, reason: why }), 'Gift code cancelled — the amount is back on their credit', true).catch(function(){}); }); return; }   /* patch PAYASK */
"""),
]
L = [   # also in tools/lineappr_tail.js
("""    if (!confirm('Approve only ' + s(L.name) + '\\'s check — net ' + money(L.net) + ' (gross ' + money(L.gross) + ')?\\n\\n'
""", """    var was = JSON.stringify(L), left = waiting.length; busyNow = false;   /* patch PAYASK: asked in the page; read again after the answer */
    if (!(await W._gcFoAsk('Approve only ' + s(L.name) + '\\'s check — net ' + money(L.net) + ' (gross ' + money(L.gross) + ')?\\n\\n'
"""),
("""      + 'The other ' + (waiting.length - 1) + ' check' + (waiting.length > 2 ? 's stay' : ' stays') + ' Waiting on admin.')) return;
""", """      + 'The other ' + (waiting.length - 1) + ' check' + (waiting.length > 2 ? 's stay' : ' stays') + ' Waiting on admin.', '✓ Approve this check')) || busyNow) return;
    busyNow = true; all = await p.runs(); R = find(all, runId); L = R && (R.lines || [])[idx];
    if (!L || s(R.status) !== 'pending' || JSON.stringify(L) !== was || R.lines.filter(function(x){ return x && x.status !== 'denied'; }).length !== left) { alert('Not approved: this run was changed while you were reading. Look at it again.'); rerender(); return; }
"""),
("""  var why = prompt('Deny ' + s(L.name) + '\\'s check (' + money(L.net) + ') — what is wrong?'); if (why === null) return;
""", """  var was = JSON.stringify(L), why = await W._gcFoPrompt('Deny ' + s(L.name) + '\\'s check (' + money(L.net) + ') — what is wrong?', '', 'Deny this check'); if (why === null) return;   /* patch PAYASK */
  all = await p.runs(); R = find(all, runId); L = R && (R.lines || [])[idx]; if (!L || JSON.stringify(L) !== was) { alert('Not denied: this run was changed while you were typing. Look at it again.'); rerender(); return; }
"""),
]
def put(f, pairs):
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch PAYASK' in t: print('PAYASK: already patched ' + os.path.basename(f)); return
    for a, b in pairs:
        if t.count(a) != 1: sys.exit('PAYASK: %d times in %s: %s' % (t.count(a), f, a[:80]))
        t = t.replace(a, b)
    open(f, 'w', encoding='utf-8', newline='').write(t); print('PAYASK: patched ' + os.path.basename(f))
put(P, R + L); put(os.path.join(here, 'lineappr_tail.js'), L)
