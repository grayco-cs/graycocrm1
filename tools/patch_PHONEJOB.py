#!/usr/bin/env python3
"""patch PHONEJOB (owner 12/19: "This looks like the app but it also looks like desktop version in the app… it doesn't look like a
real version we have. The app is simple").

On a phone, in the phone app, some real taps (the 📌 Follow-up To-Do card's Open, To-Do rows and other links that go through the
CRM's _navToJob / _openJobDetail, a Jobs view that remembered the last job) opened the DESKTOP job page inside the phone app.
tools/phonejob.js (put on the page between PHONEJOB markers, refreshed when the file changed) makes every one of them open the
simple phone job screen, and adds one clearly labeled "🖥 Open the full job page" link at the bottom of that screen. Desktop is
unchanged (the block does nothing wider than 700 px or outside the phone app); no desktop buttons are added, moved or removed.

Idempotent: a second run prints "already patched".
  python3 tools/patch_PHONEJOB.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
if os.path.isdir(path): path = os.path.join(path, 'index.html')
OPEN = '<script id="gc-patch-phonejob">'
CLOSE = '</script><!-- /PHONEJOB -->'

src = open(path, encoding='utf-8').read()
orig = src
js = open(os.path.join(HERE, 'phonejob.js'), encoding='utf-8').read().rstrip('\n')
if '</script' in js.lower(): raise SystemExit('PHONEJOB: phonejob.js holds </script>')
block = OPEN + '\n' + js + '\n' + CLOSE
i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('PHONEJOB: block end missing')
    if src[i:j + len(CLOSE)] != block: src = src[:i] + block + src[j + len(CLOSE):]
if src.count(OPEN) != 1: raise SystemExit('PHONEJOB: block found %d times' % src.count(OPEN))

if src != orig:
    open(path, 'w', encoding='utf-8').write(src); print('PHONEJOB: patched')
else:
    print('PHONEJOB: already patched')
