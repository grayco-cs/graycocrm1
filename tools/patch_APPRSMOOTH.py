#!/usr/bin/env python3
"""patch APPRSMOOTH — the phone ✅ Approvals tab feels like a page, not a pop-up (owner 12/8, iPhone Home-Screen app:
"Feels glitchy and like a pop up, not smooth").

  python3 tools/patch_APPRSMOOTH.py [index.html]

1. <script id="gc-patch-apprsmooth"> = tools/apprsmooth_block.js word for word (appended at the end): on a phone in the Field
   app, the My Approvals page is drawn in its final shape in one frame (no pieces arriving later and pushing the list down),
   compact cards (badges on one line, a one-line title, where it goes once, 2 lines of what it says + "More", the three
   buttons always in the card: ✅ Approve · 🔕 Approve, don't send · ✕ Don't approve), and a tap folds the card into
   "✓ Approved · ↩ Undo" for 5 s — no pop-up, no jump — before the decision goes through the same code as before.
2. Patch AP2 (the customer-e-mail approvals list): while that phone page is open, the list is redrawn only when something on
   it changed (every refresh redrew it, and the late extras then came back one by one: the flashing).
3. Patch APPRNOSEND: go(id, el, noAsk) — the phone card's own fold-with-Undo is the confirmation, so its yes / no sheet is
   skipped there (everywhere else it still asks).
4. The CRM page's sales-pitch rules (RULES-BEGIN … RULES-END) are refreshed verbatim from netlify/functions/_lib/salesguard.js
   (APPRSMOOTH adds the revenue / growth-company pitch: a website "lead" selling GrayCo more revenue is screened, never a customer).
Every anchor must occur exactly once; a second run prints "already patched" (or, on a build with an older copy of the
block, brings that copy up to tools/apprsmooth_block.js and changes nothing else).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '/* APPRSMOOTH */'
src = open(path, encoding='utf-8').read()
TAG = '<script id="gc-patch-apprsmooth">\n'
if '__GC_PATCH_APPRSMOOTH__' in src:
    # an earlier build of the block: brought up to tools/apprsmooth_block.js, word for word (the other changes stay as they are)
    js = open(os.path.join(HERE, 'apprsmooth_block.js'), encoding='utf-8').read()
    assert src.count(TAG) == 1, 'block tag count'
    i = src.index(TAG) + len(TAG); j = src.index('</script>', i)
    if src[i:j] == js:
        print('already patched'); sys.exit(0)
    src = src[:i] + js + src[j:]
    open(path, 'w', encoding='utf-8').write(src)
    print('APPRSMOOTH block updated to tools/apprsmooth_block.js'); sys.exit(0)
assert 'APPRSMOOTH' not in src, 'the mark is already used'

def once(a, b):
    global src
    n = src.count(a)
    assert n == 1, ('anchor count', n, a[:90])
    src = src.replace(a, b)

# 2. AP2: no forced redraw while the phone page is open (a real change still redraws)
once("if(force || sig !== lastSig){ lastSig = sig; document.querySelectorAll('.' + SEC).forEach(function(x){ x.__h = ''; }); }",
     "if(sig !== lastSig || (force && !(window.__gcApprSmooth && window.__gcApprSmooth.steady && window.__gcApprSmooth.steady()))){ lastSig = sig; document.querySelectorAll('.' + SEC).forEach(function(x){ x.__h = ''; }); }   " + MARK)

# 3. APPRNOSEND: the phone card's fold-with-Undo is the confirmation
once("function go(id, el){\n", "function go(id, el, noAsk){   " + MARK + "\n")
once("return askSheet(msg, '✅ Approve — don’t send').then(function(yes){ return yes ? go2() : null; });",
     "return (noAsk ? Promise.resolve(true) : askSheet(msg, '✅ Approve — don’t send')).then(function(yes){ return yes ? go2() : null; });   " + MARK)

# 4. the sales-pitch rules, verbatim from the server file
def rules(t):
    a, b = t.find('/* RULES-BEGIN'), t.find('/* RULES-END */')
    assert a >= 0 and b > a and t.count('/* RULES-BEGIN') == 1 and t.count('/* RULES-END */') == 1, 'rules block markers'
    return a, b + len('/* RULES-END */')
sg = open(os.path.join(HERE, '..', 'netlify', 'functions', '_lib', 'salesguard.js'), encoding='utf-8').read()
s0, s1 = rules(sg)
assert 'patch APPRSMOOTH' in sg[s0:s1], 'salesguard.js has no APPRSMOOTH rules'
a, b = rules(src)
src = src[:a] + sg[s0:s1] + src[b:]

# 1. the block, at the end
js = open(os.path.join(HERE, 'apprsmooth_block.js'), encoding='utf-8').read()
assert '__GC_PATCH_APPRSMOOTH__' in js and '</script' not in js
if not src.endswith('\n'):
    src += '\n'
src += '<script id="gc-patch-apprsmooth">\n' + js + '</script>\n'
assert src.count('<script id="gc-patch-apprsmooth">') == 1

open(path, 'w', encoding='utf-8').write(src)
print('patched: APPRSMOOTH (phone Approvals page, AP2 redraw, APPRNOSEND noAsk, sales rules)')
