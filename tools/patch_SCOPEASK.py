#!/usr/bin/env python3
"""patch SCOPEASK: the 📋 Scopes window asks on the page (window._gcSheet) instead of three browser pop-ups: 🗑 delete a scope, ↻ regenerate a scope
that was edited by hand, and send to a sub who is not on the job yet. Idempotent."""
import os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); t = open(p, encoding='utf-8', newline='').read()
if 'patch SCOPEASK' in t: print('SCOPEASK already patched'); sys.exit(0)
def rep(a, b):
    global t
    if t.count(a) != 1: sys.exit('SCOPEASK %d of %s' % (t.count(a), a[:70]))
    t = t.replace(a, b)
rep("function srcLabel(sr){ var k = s(sr && sr.kind);", """/* patch SCOPEASK: a question on the page, over this window → Promise<the choice's value, or null for Cancel / a tap outside> */
function askOn(title, text, choices, cancel){
  if (typeof W._gcSheet !== 'function') return Promise.resolve(null);
  var r = W._gcSheet({ title: title, text: text, choices: choices, cancel: cancel || 'Cancel' }), x = D.getElementById('gc-sheet'); if (x) x.style.zIndex = '2147483400'; return r;
}
function srcLabel(sr){ var k = s(sr && sr.kind);""")
rep("""    if (a === 'del') { var d2 = byId(id); if (!d2 || !W.confirm('Delete "' + d2.title + '" and its 💲 budget? (What was already sent stays with the sub.)')) return;
      var p2 = byId(d2.pairId); d2.deleted = true; d2.updatedAt = nowIso(); if (p2) { p2.deleted = true; p2.updatedAt = d2.updatedAt; }
      return putDocs([d2, p2].filter(Boolean)).then(paint); }""",
"""    if (a === 'del') { var d2 = byId(id); if (!d2) return;
      return askOn('Delete "' + d2.title + '"?', 'Its 💲 budget goes with it. What was already sent stays with the sub.', [{ label: '🗑 Delete', value: 'yes', danger: true }]).then(function(y){ if (y !== 'yes') return;
        d2 = byId(id) || d2; var p2 = byId(d2.pairId); d2.deleted = true; d2.updatedAt = nowIso(); if (p2) { p2.deleted = true; p2.updatedAt = d2.updatedAt; }
        return putDocs([d2, p2].filter(Boolean)).then(paint); }); }""")
a0 = "    var replace = true;\n    if (edited) {\n      replace = W.confirm("
i = t.index(a0) if t.count(a0) == 1 else sys.exit('SCOPEASK replace %d' % t.count(a0))
e1 = "Cancel = keep your edits and only add the lines that are new.');\n    }\n"; j = t.index(e1, i)
end = "    return putDocs([have, bud2]).then(function(){ return { sub: have, budget: bud2, created: false, replaced: replace }; });\n"
k = t.index(end, j)
if k - i > 4500: sys.exit('SCOPEASK block')
body = t[j + len(e1):k + len(end)]
t = t[:i] + """    var ask2 = !edited ? Promise.resolve('new') : askOn('The ' + srcLabel(have.src) + ' changed', '"' + s(have.title) + '" (or its 💲 budget) was edited by hand since it was made. The budget keeps the $ of the lines that stay.',
      [{ label: 'Keep my edits, add only the new lines', value: 'keep', primary: true }, { label: 'Replace the lines with the new ones', value: 'new' }], 'Change nothing');   /* patch SCOPEASK */
    return ask2.then(function(pick){
    if (pick !== 'new' && pick !== 'keep') return { sub: have, budget: pair, created: false, same: true };
    var replace = pick === 'new';
""" + body + "    });\n" + t[k + len(end):]
rep("""if (!on) step = Promise.resolve(W.confirm(c.name + ' is not on this job yet.\\n\\nAdd them to "' + s(p && p.name) + '" as Bidding so they can see the scope in their sub portal? (Only this sub sees it.)'))""",
    """if (!on) step = askOn(c.name + ' is not on this job yet', 'Add them to "' + s(p && p.name) + '" as Bidding so they can see the scope in their sub portal? Only this sub sees it.', [{ label: 'Add and send', value: 'yes', primary: true }], 'Do not send').then(function(y){ return y === 'yes'; })""")
open(p, 'w', encoding='utf-8', newline='').write(t); print('SCOPEASK patched')
