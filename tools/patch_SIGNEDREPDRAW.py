#!/usr/bin/env python3
"""patch SIGNEDREPDRAW: after a hand-tick of "✍ This is the signed copy" the "✍ Signed copies?" card kept reading "Not the signed copy"
and never showed "Which unsigned copy does this replace?", although its own state had the box ticked (test_SIGNEDREP check 20).

Cause: the "what he is typing in cannot be torn down" guard (window.__GC_HOLDFORM__) counts a checkbox change as typing. It took the
card (the nearest element with more than one box) as the panel being filled in and put a per-element innerHTML / remove guard on it for
90 s — so every redraw of the card from its state was silently refused, until some button was pressed. The card's state was right; the
screen was frozen at the first draw.

Fix (one way: state → screen, every time):
  · the guard leaves alone a panel marked data-gc-selfdraw (a card drawn from its own state whose boxes are saved the moment they
    change — there is nothing typed to lose);
  · the SIGNEDREP card and the job's "✍ Signed copies" box carry data-gc-selfdraw and draw through Element.prototype's own innerHTML
    setter, so no per-element hold can freeze them.
Also (the same check's last step, "🗄 Show archived" read from the page's list): window._gcProjectDocs — the page's copy of the
documents list, read wherever window._crm.projectDocs is missing (window._crm is rebuilt without it whenever the jobs change) — was set
only when the jobs / invoices / people changed, so after a documents-only change it kept an old list (one replaced paper instead of
three). It is now set from the app's own documents state every time that state changes (the same effect that saves it).
Edits index.html (the guard block, the app's documents effect and <script id="gc-patch-signedrep">) and the word-for-word copy
tools/signedrep_block.js.

  python3 tools/patch_SIGNEDREPDRAW.py [index.html]      (a re-run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
is_repo = os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html'))

SKIP = "if(e.target && e.target.closest && e.target.closest('[data-gc-selfdraw]')) return;   /* patch SIGNEDREPDRAW: a card drawn from its own state is not a form being typed in */ "
GUARD = [
    ("document.addEventListener('change', function(e){\n  try{ if(isField(e.target)){ root=rootOf(e.target); at=Date.now(); arm(root); } }catch(err){}",
     "document.addEventListener('change', function(e){\n  try{ " + SKIP + "if(isField(e.target)){ root=rootOf(e.target); at=Date.now(); arm(root); } }catch(err){}"),
    ("    if(a.closest && a.closest('#_gcOnePicker,._gcSelPop')) return;   /* patch PICKCLOSE: a dropdown's search box is not a form */\n",
     "    if(a.closest && a.closest('#_gcOnePicker,._gcSelPop')) return;   /* patch PICKCLOSE: a dropdown's search box is not a form */\n"
     "    if(a.closest && a.closest('[data-gc-selfdraw]')) return;   /* patch SIGNEDREPDRAW */\n"),
    ('ce.useEffect(()=>{ia.current&&ma("projectDocs",gt)},[gt])',
     'ce.useEffect(()=>{try{window._gcProjectDocs=gt}catch(_pd){}/* patch SIGNEDREPDRAW: the page\'s documents list is the current one */ia.current&&ma("projectDocs",gt)},[gt])'),
]
BLOCK = [
    ("function C(){ return W.GCSignedRep || null; }\n",
     "function C(){ return W.GCSignedRep || null; }\n"
     "/* patch SIGNEDREPDRAW: the card is drawn from its state, one way, every time — through Element.prototype's own setter, so no\n"
     "   per-element hold (the typing guard) can freeze an old drawing on screen */\n"
     "var IH = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');\n"
     "function draw(el, html){ if (IH && IH.set) IH.set.call(el, html); else el.innerHTML = html; }\n"),
    ("host.setAttribute('aria-label', 'Signed copies');",
     "host.setAttribute('aria-label', 'Signed copies'); host.setAttribute('data-gc-selfdraw', '1');"),
    ("    ST.cardN++; host.innerHTML = '<i hidden data-sr-n=\"' + ST.cardN + '\"></i>' + h;",
     "    ST.cardN++; draw(host, '<i hidden data-sr-n=\"' + ST.cardN + '\"></i>' + h);"),
    ("host.id = 'gcsr-job'; host.setAttribute('data-gc-keep', '1');",
     "host.id = 'gcsr-job'; host.setAttribute('data-gc-keep', '1'); host.setAttribute('data-gc-selfdraw', '1');"),
    ("    ST.jobN++; host.innerHTML = '<i hidden data-sr-n=\"j' + ST.jobN + '\"></i>' + h;",
     "    ST.jobN++; draw(host, '<i hidden data-sr-n=\"j' + ST.jobN + '\"></i>' + h);"),
]


def apply(text, pairs, what):
    ch = False
    for old, new in pairs:
        if new in text:
            continue
        assert text.count(old) == 1, (what, old[:60], text.count(old))
        text = text.replace(old, new); ch = True
    return text, ch


changed = False
t = open(path, encoding='utf-8').read()
t, c1 = apply(t, GUARD, 'index.html guard')
s0 = t.index('<script id="gc-patch-signedrep">'); s1 = t.index('</script>', s0)
blk, c2 = apply(t[s0:s1], BLOCK, 'index.html signedrep block')
if c1 or c2:
    open(path, 'w', encoding='utf-8').write(t[:s0] + blk + t[s1:]); changed = True; print(os.path.basename(path) + ': patched')
if is_repo:
    bp = os.path.join(HERE, 'signedrep_block.js')
    b = open(bp, encoding='utf-8').read()
    b, c3 = apply(b, BLOCK, 'signedrep_block.js')
    if c3:
        open(bp, 'w', encoding='utf-8').write(b); changed = True; print('signedrep_block.js: patched')
print('patched' if changed else 'already patched')
