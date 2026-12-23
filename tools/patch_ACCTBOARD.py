#!/usr/bin/env python3
"""patch ACCTBOARD (owner 12/23: "for the apartment complex and running accounts we need to be able to enter basic jobs … have a spot where i can
enter the project small scope price etc and we keep up with our invoices"): 🏢 Running accounts, in the menu after Projects and in the phone's More.
Keeps index.html's copies of _lib/acctjob.js, tools/acctjob_tail.js and tools/acctboard.js word for word. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = []
def rd(p): return open(os.path.join(R, p), encoding='utf-8').read()
def one(t, a, b, w, k=1):
    if b in t: return t
    if t.count(a) != k: sys.exit('ACCTBOARD: anchor %s found %d times' % (w, t.count(a)))
    n.append(w); return t.replace(a, b)
def body(t, start, end, new, w):
    if t.count(start) != 1: sys.exit('ACCTBOARD: block ' + w)
    i = t.index(start) + len(start); j = t.index(end, i)
    if t[i:j] == new: return t
    n.append(w); return t[:i] + new + t[j:]
TILE_A = "  maint:     { ic: '🛠', l: 'Maintenance', view: 'maint',"
TILE_B = "  accts:     { ic: '🏢', l: 'Running accounts', view: 'accts', show: function(){ try { return typeof W._gcAcctCanSee === 'function' && !!W._gcAcctCanSee(); } catch (e) { return false; } }, run: function(){ go('accts'); } },   /* patch ACCTBOARD */\n" + TILE_A
t = t0 = rd('index.html')
t = body(t, '/*ACCTJOB*/ window._gcAcctJobLib = (function(){ var module = { exports: {} };\n', '\nreturn module.exports; })();', rd('netlify/functions/_lib/acctjob.js'), 'rules')
old = t[t.index('<script id="gc-patch-acctjob">\n') + 31:]; old = old[:old.index('</script>')]
END = "try { console.log('[GC] 🏢 Account jobs"
tail = rd('tools/acctjob_tail.js').rstrip(); extra = old[old.index('})();', old.index(END)) + 5:]   # what other patches added after it stays
t = body(t, '<script id="gc-patch-acctjob">\n', '</script>', tail + extra, 'job page list')
M = '{id:"projects",l:"Projects",ic:"◫"}'
t = one(t, M, M + ',{id:"accts",l:"Running accounts",ic:"🏢"}', 'menu', 2)
t = one(t, 'g.id==="maint"?!!(window._gcMaintCanSee&&window._gcMaintCanSee()):', 'g.id==="accts"?!!(window._gcAcctCanSee&&window._gcAcctCanSee()):g.id==="maint"?!!(window._gcMaintCanSee&&window._gcMaintCanSee()):', 'who')
t = one(t, 'case"maint":return e.jsx("div",{key:"gc-view-maint"', 'case"accts":return e.jsx("div",{key:"gc-view-accts",id:"gc-ab-mount",ref:function(el){try{if(el&&window._gcAcctBoard)window._gcAcctBoard.mount(el)}catch(_x){}}});case"maint":return e.jsx("div",{key:"gc-view-maint"', 'page')
A1 = "        if (g.id === 'maint') return !!(W._gcMaintCanSee && W._gcMaintCanSee());"
B1 = "        if (g.id === 'accts') return !!(W._gcAcctCanSee && W._gcAcctCanSee());\n" + A1
t = one(t, A1, B1, 'office menu', 2)
t = one(t, TILE_A, TILE_B, 'phone')
M2 = "'money', 'match', 'maint'];"
t = one(t, M2, "'money', 'match', 'accts', 'maint'];", 'phone More')
blk = '<script id="gc-patch-acctboard">\n' + rd('tools/acctboard.js') + '</script>\n'; TAG = '<script id="gc-patch-acctboard">\n'
if TAG in t: t = body(t, TAG, '</script>', rd('tools/acctboard.js'), 'board')
else:
    k = t.rindex('</script>') + 9; n.append('board'); t = t[:k] + '\n' + blk.rstrip('\n') + t[k:]
if t != t0: open(os.path.join(R, 'index.html'), 'w', encoding='utf-8').write(t)
for f, a, b, w in (('tools/roleapps.js', TILE_A, TILE_B, 'roleapps'), ('tools/homebtns.js', M2, "'money', 'match', 'accts', 'maint'];", 'homebtns')):
    x = rd(f); y = one(x, a, b, w)
    if y != x: open(os.path.join(R, f), 'w', encoding='utf-8').write(y)
print('ACCTBOARD: ' + ('patched ' + ', '.join(n) if n else 'already patched'))
