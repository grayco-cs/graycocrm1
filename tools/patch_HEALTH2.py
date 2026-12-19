#!/usr/bin/env python3
"""patch HEALTH2 (health sweep, 12/19) — two CRM fixes found by the sweep. Idempotent: a second run prints "already patched".

  1. PM PHONE: the 👋 Welcome / Getting started card (patch PMJAN + ROLEDAY2, #_gcHelpWelcome, tools/pmjan_block.js) was a
     bottom sheet at bottom:0 on a phone, so it covered the bottom tab bar (#gc-fh-tabs) and a new PM could not tap 🏠 Home.
     Now on a phone it sits ABOVE the tab bar (measured when it is drawn, at the existing 2.5 / 3 / 8 s checks, on a resize and
     when it is opened again from "👋 Start here"). Its content is unchanged. tools/pmjan_block.js gets the same edits (the two
     stay word for word the same).
  2. ADMIN WATCH CARDS: the sign-in now says when it is done — the page's own sign-in (setMode → usable, the moment the
     whenUsable() waiters run) also fires a 'gc-signed-in' window event, once each time the page goes from signed out to signed
     in. fieldwatch-ui.js / crmwatch-ui.js listen for it (edited directly: they are their own files), so an admin who signs in
     more than 3 minutes after the page opened still gets 📡 What broke / 🩺 App problems. No new timer, no new cloud call.

  python3 tools/patch_HEALTH2.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
BLOCK = os.path.join(HERE, 'pmjan_block.js')

# the welcome card (index.html's PMJAN block AND tools/pmjan_block.js)
WELCOME = [
  ("  var lift0 = function(){ if (phone || !t.parentNode) return; try {   /* sit above a full-width bar fixed at the bottom (the Connect Google bar …), never under it (again once, 2.5 s in: such a bar can come later) */\n",
   "  var lift0 = function(){ if (!t.parentNode || t.hasAttribute('data-gc-welcome-folded')) return; try {   /* sit above a full-width bar fixed at the bottom (the Connect Google bar …), never under it (again once, 2.5 s in: such a bar can come later) */\n"
   "    if (phone) {   /* patch HEALTH2: on a phone the sheet sits ABOVE the bottom tab bar (#gc-fh-tabs) — it never covers 🏠 Home or any other tab */\n"
   "      var bar = D.getElementById('gc-fh-tabs'), up = 0, vh0 = W.innerHeight || 800;\n"
   "      if (bar && bar.getClientRects().length) { var bs = getComputedStyle(bar), br = bar.getBoundingClientRect(); if (bs.display !== 'none' && bs.visibility !== 'hidden' && br.height > 0 && br.top < vh0 && br.bottom >= vh0 - 4) up = Math.max(0, Math.round(vh0 - br.top)); }\n"
   "      t.style.bottom = up + 'px'; t.style.maxHeight = Math.round(Math.min(vh0 * 0.85, vh0 - up - 16)) + 'px'; if (up) t.style.paddingBottom = '16px';\n"
   "      return;\n"
   "    }\n"),
  ("  if (phone) [3000, 8000].forEach(function(ms){ setTimeout(function(){ try { if (!shut && !t.isConnected && D.body && !D.getElementById('_gcHelpWelcome')) D.body.appendChild(t); } catch (e) {} }, ms); });\n",
   "  if (phone) [3000, 8000].forEach(function(ms){ setTimeout(function(){ try { if (!shut && !t.isConnected && D.body && !D.getElementById('_gcHelpWelcome')) D.body.appendChild(t); if (!shut) lift0(); } catch (e) {} }, ms); });   /* patch HEALTH2: + above the tab bar (it can be drawn after the card) */\n"
   "  if (phone) W.addEventListener('resize', function(){ if (!shut) lift0(); });   /* patch HEALTH2: turned / resized → still above the tab bar */\n"),
  ("t.style.cssText = full; t.innerHTML = html; html = null; touched = true; wire(); };\n",
   "t.style.cssText = full; t.innerHTML = html; html = null; touched = true; lift0(); wire(); };   /* patch HEALTH2: lift0 — opened again: above the tab bar */\n"),
]
# the sign-in (index.html only)
SIGNIN = [
  ("function setMode(m){\n  mode = m;\n  if (m === 'online' || m === 'offline') { var w = waiters; waiters = []; w.forEach(function(f){ try { f(); } catch (e) {} }); }\n  badge();\n}\n",
   "function setMode(m){\n  var was = mode;   /* patch HEALTH2 */\n  mode = m;\n  if (m === 'online' || m === 'offline') { var w = waiters; waiters = []; w.forEach(function(f){ try { f(); } catch (e) {} }); }\n  badge();\n"
   "  if ((m === 'online' || m === 'offline') && was !== 'online' && was !== 'offline') { try { window.dispatchEvent(new Event('gc-signed-in')); } catch (e) {} }   /* patch HEALTH2: signed in (from signed out) → the cards that wait for the sign-in (📡 What broke, 🩺 App problems) try again; no timer */\n}\n"),
]

def apply(src, edits, name):
    n = 0
    for old, new in edits:
        if new in src:
            continue
        c = src.count(old)
        if c != 1:
            sys.exit('%s: anchor found %d times (want 1): %r' % (name, c, old[:90]))
        src = src.replace(old, new); n += 1
    return src, n

html = open(path, encoding='utf-8').read()
blk = open(BLOCK, encoding='utf-8').read()
OPEN, CLOSE = '<script id="gc-patch-pmjan">', '</script><!-- /PMJAN -->'
assert OPEN in html and CLOSE in html, 'patch PMJAN is not on the page (run tools/patch_PMJAN.py first)'
i = html.index(OPEN) + len(OPEN); j = html.index(CLOSE, i)
inner, n1 = apply(html[i:j], WELCOME, 'index.html PMJAN block')
rest, n2 = apply(html[j:], [], '')
head, n3 = apply(html[:i], SIGNIN, 'index.html sign-in')
blk2, n4 = apply(blk, WELCOME, 'tools/pmjan_block.js')
assert inner.strip() == blk2.strip(), 'index.html\'s PMJAN block and tools/pmjan_block.js differ'
if n1 + n3 + n4 == 0:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(head + inner + rest)
if n4: open(BLOCK, 'w', encoding='utf-8').write(blk2)
print('patched (%d welcome edits on the page, %d in tools/pmjan_block.js, %d sign-in)' % (n1, n4, n3))
