#!/usr/bin/env python3
"""patch JOBFOLD (owner 12/28: "These should be buttons I can open up, it's a lot to take in right there, there is no accounts payable for residential
that is only commercial or multi family").
  1. a new block at the end (tools/apkind_core.js + tools/jobfold_tail.js, word for word): one small helper for closed rows that open in place, on the
     job page (Customer portal, Schedule, Sub portal, Davis-Bacon, Automations) and in Edit Project (window._gcEdFold).
  2. Edit Project: the secondary groups go through window._gcEdFold. Same fields, same values, same save.
  3. accounts payable (patch APEMAILS): the words and boxes only where the one rule window._gcApKind says commercial / multi-family or not known.
     Who receives an invoice (billTo, netlify/functions/_lib/apmail.js) is not changed.
  4. JOBTOOLSBTN: a closed row is not a tool (it stays in view).
Copies kept in step: tools/apemails_tail.js, tools/jobtoolsbtn.js. Tests: tools/tests/test_JOBFOLD.mjs, test_JOBFOLD_fn.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
def die(m): sys.exit('JOBFOLD: ' + m)
def rd(f): return open(f, encoding='utf-8', errors='surrogateescape', newline='').read()
def wr(f, t): open(f, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
A, B = '<script id="gc-patch-jobfold">\n', '</script>\n'
E1, E2, E3 = 'window._gcAMJobPanel?window._gcAMJobPanel(e,re,z,De):null', 'window._gcJp2GcField?window._gcJp2GcField(e,re,z,De,R):null', 'window._gcDavisField?window._gcDavisField(e,re,z,De,R):null'
EDIT = [   # (what, old, new) in Edit Project
 ('who gets the e-mail', E1 + '/* patch APEMAILS */,', '(function(x){return window._gcEdFold?window._gcEdFold("mail",e,z,x):x})(' + E1 + ')/* patch APEMAILS + JOBFOLD */,'),
 ('outside GC portal', E2 + '/* patch JOBPAGE2 */,', '(function(x){return window._gcEdFold?window._gcEdFold("gcout",e,z,x):x})(' + E2 + ')/* patch JOBPAGE2 + JOBFOLD */,'),
 ('Davis-Bacon', E3 + '/* patch DAVIS */,', '(function(x){return window._gcEdFold?window._gcEdFold("davis",e,z,x):x})(' + E3 + ')/* patch DAVIS + JOBFOLD */,'),
]
AP = [   # patch APEMAILS: (old, new), the same words in tools/apemails_tail.js
 ('function jobs(){ return arr(window._crm && window._crm.projects); }',
  'function jobs(){ return arr(window._crm && window._crm.projects); }\n/* patch JOBFOLD (owner 12/28): accounts payable only on commercial and multi-family; not known = shown. An address already kept here stays, shown as one more e-mail of the client */\nfunction apShow(p, c){ try{ return !window._gcApKind || window._gcApKind.show(p, c, jobs()); }catch(e){ return true; } }'),
 ("    function section(kind){\n      var rows = edRows(z, kind), isAp = kind === 'ap';\n",
  "    var hasAp = apShow(null, z);\n    function section(kind){\n      var isAp = kind === 'ap' && hasAp;\n"),
 ("isAp ? 'invoices, statements and past-due reminders go TO all of these' : 'everyday e-mail goes here; copied (CC) on invoices' })\n      ]});\n      var list = rows.map(function(r, i){",
  "isAp ? 'invoices, statements and past-due reminders go TO all of these' : hasAp ? 'everyday e-mail goes here; copied (CC) on invoices' : 'everyday e-mail and invoices go here' })\n      ]});\n      var lines = function(kind){ var rows = edRows(z, kind); return rows.map(function(r, i){"),
 ("          why ? e.jsx('div', { 'data-gc-ambad':kind, style:{ fontSize:11, color:/Already/.test(why) ? C.tx2 : C.bad, marginTop:2 }, children:why }) : null\n        ]}, kind + i);\n      });\n",
  "          why ? e.jsx('div', { 'data-gc-ambad':kind, style:{ fontSize:11, color:/Already/.test(why) ? C.tx2 : C.bad, marginTop:2 }, children:why }) : null\n        ]}, kind + i);\n      }); };\n      var rows = edRows(z, kind), list = lines(kind).concat(hasAp ? [] : lines('ap'));\n"),
 ("      section('client'), section('ap')\n",
  "      section('client'), hasAp ? section('ap') : null\n"),
 ("phone:'', address:'', company:'', type:'commercial', notes:''",
  "phone:'', address:'', company:'', type:base && base.home ? 'homeowner' : 'commercial', notes:''"),
 ('window._gcAMOpenCust = function(custOrName, onDone){',
  'window._gcAMOpenCust = function(custOrName, onDone, job){'),
 ("  var w = { email:base.email || '', clientEmails:base.clientEmails, gcInfo:Object.assign({}, gi(base)) };\n",
  "  var w = { email:base.email || '', clientEmails:base.clientEmails, gcInfo:Object.assign({}, gi(base)) };\n  var hasAp = apShow(job, base); if(!base.id && !hasAp) base = Object.assign({}, base, { home:true });\n"),
 ("  function sec(kind){\n    var rows = edRows(w, kind), isAp = kind === 'ap';\n",
  '  function sec(kind){\n    var isAp = kind === \'ap\' && hasAp, rows = edRows(w, kind), apToo = hasAp ? [] : edRows(w, \'ap\');\n    function lines(rows, kind){ return rows.map(function(r, i){ var why = rowProblem(rows, i);\n        return \'<div style="margin-bottom:6px"><div style="display:flex;gap:6px"><input data-am="e" data-k="\' + kind + \'" data-i="\' + i + \'" type="email" value="\' + esc(r.email) + \'" placeholder="\' + (isAp ? \'ap@theircompany.com\' : \'client@email.com\') + \'" style="\' + IS + \';flex:1 1 55%\' + (why && !/Already/.test(why) ? \';border-color:#b91c1c\' : \'\') + \'">\' +\n          \'<input data-am="n" data-k="\' + kind + \'" data-i="\' + i + \'" value="\' + esc(r.name) + \'" placeholder="label" style="\' + IS + \';flex:1 1 40%">\' +\n          \'<button type="button" data-am="x" data-k="\' + kind + \'" data-i="\' + i + \'" title="Remove" style="\' + BS + \';color:#b91c1c">✕</button></div>\' +\n          \'<div data-am="why" data-k="\' + kind + \'" data-i="\' + i + \'" style="font-size:11px;color:#b91c1c;margin-top:2px">\' + esc(why) + \'</div></div>\'; }).join(\'\'); }\n'),
 ("(isAp ? 'invoices, statements and past-due reminders go TO all of these' : 'everyday e-mail goes here; copied (CC) on invoices') + '</div>' +",
  "(isAp ? 'invoices, statements and past-due reminders go TO all of these' : hasAp ? 'everyday e-mail goes here; copied (CC) on invoices' : 'everyday e-mail and invoices go here') + '</div>' +"),
 ("      sec('client') + sec('ap') +\n",
  "      sec('client') + (hasAp ? sec('ap') : '') +\n"),
 ('    var extra = uniq(split(z.moreClientEmails));\n',
  '    var extra = uniq(split(z.moreClientEmails)), hasAp = apShow(z, c);\n'),
 ("      var l = kind === 'ap' ? L.ap : clean(clientRows(c), L.removed, {});\n",
  "      var l = kind === 'ap' ? L.ap : clean(clientRows(c).concat(hasAp ? [] : L.ap), L.removed, {});\n"),
 ("(b.to.length ? 'No accounts payable on file — invoices go to ' + b.to.join(', ')",
  "(b.to.length ? (hasAp ? 'No accounts payable on file — invoices go to ' : 'Invoices go to ') + b.to.join(', ')"),
 ("De(function(St){ return Object.assign({}, St); }); }catch(err){} }); }, children:c ? '✏️ Edit on the customer' : '＋ Add accounts payable for ' + name })",
  "De(function(St){ return Object.assign({}, St); }); }catch(err){} }, z); }, children:c ? '✏️ Edit on the customer' : (hasAp ? '＋ Add accounts payable for ' : '＋ Add e-mails for ') + name })"),
 ("color:b.ap ? C.ap : C.tx2, margin:'4px 0' }, children:sendLine })",
  "color:b.ap && hasAp ? C.ap : C.tx2, margin:'4px 0' }, children:sendLine })"),
 ("      acct('client'), acct('ap'),\n",
  "      acct('client'), hasAp ? acct('ap') : null,\n"),
 ('      (rows.length ? rows.map(function(r, i){ var why = rowProblem(rows, i);\n        return \'<div style="margin-bottom:6px"><div style="display:flex;gap:6px"><input data-am="e" data-k="\' + kind + \'" data-i="\' + i + \'" type="email" value="\' + esc(r.email) + \'" placeholder="\' + (isAp ? \'ap@theircompany.com\' : \'client@email.com\') + \'" style="\' + IS + \';flex:1 1 55%\' + (why && !/Already/.test(why) ? \';border-color:#b91c1c\' : \'\') + \'">\' +\n          \'<input data-am="n" data-k="\' + kind + \'" data-i="\' + i + \'" value="\' + esc(r.name) + \'" placeholder="label" style="\' + IS + \';flex:1 1 40%">\' +\n          \'<button type="button" data-am="x" data-k="\' + kind + \'" data-i="\' + i + \'" title="Remove" style="\' + BS + \';color:#b91c1c">✕</button></div>\' +\n          \'<div data-am="why" data-k="\' + kind + \'" data-i="\' + i + \'" style="font-size:11px;color:#b91c1c;margin-top:2px">\' + esc(why) + \'</div></div>\'; }).join(\'\')\n',
  "      (rows.length || apToo.length ? lines(rows, kind) + (kind === 'client' ? lines(apToo, 'ap') : '')\n"),
]
KEEP = [("#gcjtb-now,.gcjp2-inl,style,script';", "#gcjtb-now,.gcjp2-inl,.gcf-row,style,script';")]
def swap(t, L, where):
    for a, b in L:
        if b in t: continue
        if t.count(a) != 1: die('%s: %d places for %r' % (where, t.count(a), a[:70]))
        t = t.replace(a, b)
    return t
def cells(t):   # the four cells after End Date: draws, who sourced it, completion date | scope of work
    i = t.find('e.jsx(re,{l:"Draw Schedule",'); j = t.find('e.jsx(re,{l:"Scope of Work",s:3,', i);
    if i < 0 or j < 0 or t.count('e.jsx(re,{l:"Draw Schedule",') != 1: die('the cells of Edit Project')
    k = close(t, j)
    a, b = t[i:j].rstrip(','), t[j:k]
    g = lambda key, x: '...(function(x){return window._gcEdFold?[window._gcEdFold("%s",e,z,x)]:x})([%s])/* patch JOBFOLD */' % (key, x)
    return t[:i] + g('more', a) + ',' + g('scope', b) + t[k:]
def close(t, i):   # the end of the call that starts at i (strings skipped)
    d, q, n = 0, '', t.index('(', i)
    while n < len(t):
        c = t[n]
        if q:
            if c == '\\': n += 1
            elif c == q: q = ''
        elif c in '"\'`': q = c
        elif c in '([{': d += 1
        elif c in ')]}':
            d -= 1
            if not d: return n + 1
        n += 1
    die('the end of the scope cell')
t = t0 = rd(p); block = A + rd(os.path.join(root, 'tools', 'apkind_core.js')) + rd(os.path.join(root, 'tools', 'jobfold_tail.js')) + B
if 'window._gcEdFold("more"' not in t: t = cells(t)
t = swap(t, [(a, b) for w, a, b in EDIT], 'Edit Project'); t = swap(t, AP, 'APEMAILS'); t = swap(t, KEEP, 'JOBTOOLSBTN')
if A in t:
    i = t.index(A); j = t.index(B, i) + len(B); t = t[:i] + block + t[j:]   # the tools copy is the one to edit: kept word for word
else:
    i = t.rindex('</script>\n') + len('</script>\n'); t = t[:i] + block + t[i:]
c = 0
for f, L in (('apemails_tail.js', AP), ('jobtoolsbtn.js', KEEP)):
    q = os.path.join(root, 'tools', f); x = rd(q); y = swap(x, L, 'tools/' + f)
    if y != x: wr(q, y); c += 1
if t != t0: wr(p, t)
print('JOBFOLD: already patched' if t == t0 and not c else 'JOBFOLD: page %s, %d copies in tools' % ('changed' if t != t0 else 'the same', c))
