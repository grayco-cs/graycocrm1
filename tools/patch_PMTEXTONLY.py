#!/usr/bin/env python3
"""patch PMTEXTONLY (owner 12/18): the page side of the PM text rule, the role auto-assignments and the emergency chain.
The rules run on the server (netlify/functions/_lib/pmtextonly.js, roleassign.js, emergladder.js, emerg-voice.js). This patch:
  1. refreshes the page's copy of _lib/leadsadm.js word for word (the lead-estimator suggestion's reason now says the 48-hour rule —
     the retired "theirs 24 h after it came in, at 5 PM" text is gone);
  2. Team settings → Team roles: a slot for 🚨 Emergency chain (W._gcOnCallHtml) after the safety role;
  3. tools/emergency_ui.js (⚠ Possible emergency — verify, ✅ Verified emergency, 🛑 Stop emergency, ❌ Not a real emergency, 📞 Call admin,
     the chain timeline on the lead page; On call toggles, LSA emergency screening, approved TPAs) between PMTEXTONLY markers.
Idempotent: a second run prints "already patched" (the blocks are refreshed when their source files changed)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
OPEN = '<script id="gc-patch-emergui">'
CLOSE = '</script><!-- /PMTEXTONLY -->'
MARK = '/*PMTEXTONLY*/'
LA_OPEN = '/* ── leadsadm.js (begin) ── */\n'
LA_CLOSE = '\n/* ── leadsadm.js (end) ── */'

src = open(path, encoding='utf-8').read()
orig = src

# 1. leadsadm.js, word for word
lib = open(os.path.join(ROOT, 'netlify/functions/_lib/leadsadm.js'), encoding='utf-8').read().rstrip('\n')
if src.count(LA_OPEN) != 1: raise SystemExit('PMTEXTONLY: the leadsadm.js block was found %d times' % src.count(LA_OPEN))
i = src.index(LA_OPEN) + len(LA_OPEN); j = src.find(LA_CLOSE, i)
if j < 0: raise SystemExit('PMTEXTONLY: the leadsadm.js block end is missing')
if '</script' in lib.lower(): raise SystemExit('PMTEXTONLY: leadsadm.js holds </script>')
if src[i:j] != lib: src = src[:i] + lib + src[j:]

# 2. the Team roles slot
A = "(typeof W._gcSafetyRoleHtml === 'function' ? W._gcSafetyRoleHtml() : '')"
if MARK not in src:
    if src.count(A) != 1: raise SystemExit('PMTEXTONLY: the Team roles anchor was found %d times' % src.count(A))
    src = src.replace(A, A + " + (typeof W._gcOnCallHtml === 'function' ? W._gcOnCallHtml() : '') " + MARK)

# 3. the page part
ui = open(os.path.join(HERE, 'emergency_ui.js'), encoding='utf-8').read().rstrip('\n')
if '</script' in ui.lower(): raise SystemExit('PMTEXTONLY: emergency_ui.js holds </script>')
block = OPEN + '\n' + ui + '\n' + CLOSE
k = src.find(OPEN)
if k < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'
else:
    e = src.find(CLOSE, k)
    if e < 0: raise SystemExit('PMTEXTONLY: block end missing')
    if src[k:e + len(CLOSE)] != block: src = src[:k] + block + src[e + len(CLOSE):]

if src != orig:
    open(path, 'w', encoding='utf-8').write(src)
    print('PMTEXTONLY: patched')
else:
    print('PMTEXTONLY: already patched')
