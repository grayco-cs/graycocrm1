#!/usr/bin/env python3
"""patch PAGEASK (overnight 12/23; the owner's rule: no alert() / confirm() / prompt() in the staff app)
1. (alert() is already a note on the page for everybody: NOPOPUPS)
2. window._gcAskOne(msg, value) → Promise<text | null> and window._gcSure(msg) → Promise<true | false>: a question on the page for code that can wait for it.
   Used on the money screens that asked two or three questions in a row (payroll / cash accounts, a card payoff, the amount of an invoice, a pay date, a
   monthly overhead amount, which job a photo is for, "mark this invoice as sent").
3. confirm() → _gcOk on everyday single questions: delete / merge a job, a schedule item, all days of an item, merge customers, no longer employed.
Idempotent."""
import os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FN = '''/* patch PAGEASK: the same two questions for code that can wait: _gcAskOne → the text or null, _gcSure → true / false */
W._gcAskOne = function(msg, val){ msg = s(msg); var i = msg.search(/\\n|\\? | \\(/), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i;
  return sheet({ title: msg.slice(0, cut).trim().replace(/:$/, ''), text: msg.slice(cut).trim().replace(/:$/, ''), input: { value: s(val) }, choices: [{ label: 'Save', value: true, primary: true }] }).then(function(v){ return v == null ? null : s(v); }); };
W._gcSure = function(msg){ msg = s(msg); var i = msg.search(/\\n|\\? /), cut = i < 0 ? msg.length : msg.charAt(i) === '?' ? i + 1 : i;
  return sheet({ title: msg.slice(0, cut).trim(), text: msg.slice(cut).trim(), choices: [{ label: 'Yes', value: 'yes', primary: true }] }).then(function(v){ return v === 'yes'; }); };
'''
ANC = "/* two boxes on one sheet (a task and its detail"
B = [(ANC, FN + ANC, 1)]
A = 'await window._gcAskOne('
X = [
 ("      var ok=confirm('Mark this invoice as SENT?", "      var ok=await window._gcSure('Mark this invoice as SENT?", 1),
 ("    // 2) Confirm the send so we only mark \"sent\" when they actually intend to.\n    setTimeout(function(){", "    // 2) Confirm the send so we only mark \"sent\" when they actually intend to.\n    setTimeout(async function(){", 1),
 ("      setTimeout(function(){\n        if(confirm('Mark invoice '+invNum", "      setTimeout(async function(){\n        if(await window._gcSure('Mark invoice '+invNum", 1),
 ("if(!confirm('No customer email on file for this invoice.", "if(!(window._gcOk||window.confirm)('No customer email on file for this invoice.", 1),
 ("var entered=prompt('Invoice amount for", "var entered=" + A + "'Invoice amount for", 1),
 ("      if(_cpBtn) _cpBtn.onclick=function(){\n        var nm=prompt(", "      if(_cpBtn) _cpBtn.onclick=async function(){\n        var nm=" + A, 1),
 ("var amt=prompt('How much did you pay?", "var amt=" + A + "'How much did you pay?", 1),
 ("var dt=prompt('Payment date (YYYY-MM-DD)?'", "var dt=" + A + "'Payment date (YYYY-MM-DD)?'", 1),
 ("window._gcSetPayDate = function(invId){", "window._gcSetPayDate = async function(invId){", 1),
 ("  var v=prompt('Pay date for '", "  var v=" + A + "'Pay date for '", 1),
 ("_dn.onclick=function(){ var note=prompt('Why are you denying this invoice? (goes back to the PM)','')", "_dn.onclick=async function(){ var note=" + A + "'Why are you denying this invoice? (goes back to the PM)','')", 1),
 ("card.querySelector('#_acPay').onclick=function(){\n        var amt=prompt(", "card.querySelector('#_acPay').onclick=async function(){\n        var amt=" + A, 1),
 ("var pctStr=prompt(", "var pctStr=" + A, 1), ("var note=prompt('Note / job name (optional):','')||'Job payment';", "var note=" + A + "'Note / job name (optional):',''); if(note===null) return; note=note||'Job payment';", 1),
 ("alert('Recorded '+money(amt)+':\\\\n\\u2022 Payroll +'+money(r.toPayroll)+'\\\\n\\u2022 Cash +'", "alert('Recorded '+money(amt)+':\\n\\u2022 Payroll +'+money(r.toPayroll)+'\\n\\u2022 Cash +'", 1),
 ("card.querySelector('#_acRun').onclick=function(){\n        var amt=prompt(", "card.querySelector('#_acRun').onclick=async function(){\n        var amt=" + A, 1),
 ("var who=prompt('Who / description (e.g. \"Payroll run\" or \"Owner salary\"):','Payroll run')||'Payroll';", "var who=" + A + "'Who / description (e.g. \"Payroll run\" or \"Owner salary\"):','Payroll run'); if(who===null) return; who=who||'Payroll';", 1),
 ("card.querySelector('#_acOut').onclick=function(){\n        var amt=prompt(", "card.querySelector('#_acOut').onclick=async function(){\n        var amt=" + A, 1),
 ("var note=prompt('What for?','Operating expense')||'Cash out';", "var note=" + A + "'What for?','Operating expense'); if(note===null) return; note=note||'Cash out';", 1),
 ("card.querySelector('#_acXfer').onclick=function(){\n        var amt=prompt(", "card.querySelector('#_acXfer').onclick=async function(){\n        var amt=" + A, 1),
 ("var dir=prompt('Type \"P\"", "var dir=" + A + "'Type \"P\"", 1),
 ("    ov.querySelectorAll('[data-mamt]').forEach(function(btn){\n      btn.onclick=function(){", "    ov.querySelectorAll('[data-mamt]').forEach(function(btn){\n      btn.onclick=async function(){", 1),
 ("        var v=prompt('Monthly amount for \"'", "        var v=" + A + "'Monthly amount for \"'", 1),
 ("if(confirm('Is this the real amount? (OK = make it Fixed, Cancel = keep as estimate)'))", "if(await window._gcSure('Is this the real amount? Yes makes it Fixed, Cancel keeps it as an estimate.'))", 1),
]
O = '(window._gcOk||window.confirm)('
for q, k in (("if(!confirm('Delete this job?\\n\\n'+bits", 1), ("if(!confirm('Delete this job?\\n\\n'+(p.name", 1), ("if(!confirm('Merge '+(g.copies.length+1)", 1), ("if(!confirm('Merge '+gs.length+' job'", 1),
             ("if(!confirm('Merge \\u201C'+dropName", 1), ("if(!confirm('Merge '+checked.length", 1), ("if(!confirm('Mark '+nm+' as no longer employed?", 1),
             ('if(!confirm("Delete all "+sorted.length', 1), ('if(!confirm("Delete this schedule item"', 1)):
    X.append((q, q.replace('confirm(', O), k))
def run(name, E):
    p = os.path.join(R, name); t = open(p, encoding='utf-8', newline='').read(); n = 0; bad = []
    for a, b, k in E:
        if b in t: continue
        if t.count(a) != k: bad.append('%d of %s' % (t.count(a), a[:90])); continue
        t = t.replace(a, b); n += 1
    if bad: sys.exit('PAGEASK %s:\n  ' % name + '\n  '.join(bad))
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    return n
n = run('index.html', B + X) + run('tools/pmjan_block.js', B)
print('PAGEASK patched %d' % n if n else 'PAGEASK already patched')
