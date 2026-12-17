#!/usr/bin/env python3
"""patch SUBSCHED2 + SUBSIMPLE3 (owner 12/17): "Let subs schedule when they are going to do jobs on the portal so we all have a good idea
what's going on at the job. If they aren't on a job, let them write the address in and then schedule themselves, and it automatically puts
them on the job." · "Make it VERY simple."
  index.html          · a sub's days on the company schedule read "📅 Sub scheduled — <Sub company> — <task>" (was "🔨 <Sub company> — …");
                      · <script id="gc-patch-subsched2"> = tools/subsched2.js word for word: 🧰 Self-added subs in Schedule → 📅 Sub schedules
                        (📌 Place on a job · ✖ Don't place · ✖ Remove from job).
  subportal/index.html · the bid site loads the rebuilt bundle (📢 Bids · 🧰 My jobs · 👤 Profile).
Idempotent: a second run prints "already patched". Usage: python3 tools/patch_SUBSCHED.py [repo-root]"""
import os, re, sys
here = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(here)
BUNDLE = 'index-D7dT0W_-.js'   # subportal-app build (SUBSIMPLE3: three areas for subs; SUBSCHED2 labels)
TAG = '<script id="gc-patch-subsched2">'
changed = []

P = os.path.join(R, 'index.html'); src = open(P, encoding='utf-8').read(); n0 = src
for o, n in [("title: (warn ? '⚠ ' : '') + '🔨 ' + s(e.subName) + ' — ' + s(e.task)", "title: (warn ? '⚠ ' : '') + '📅 Sub scheduled — ' + s(e.subName) + ' — ' + s(e.task)"),
             ("<b>🔨 ' + esc(e.subName)", "<b>📅 Sub scheduled — ' + esc(e.subName)")]:
    if n in src: continue
    assert src.count(o) == 1, ('index.html', src.count(o), o[:80]); src = src.replace(o, n)
js = open(os.path.join(here, 'subsched2.js'), encoding='utf-8').read(); assert '</script' not in js.lower()
block = TAG + '\n' + js + '</script>\n'
if TAG in src:
    i = src.index(TAG); j = src.index('</script>', i) + len('</script>\n')
    if src[i:j] != block: src = src[:i] + block + src[j:]
else:
    src = src.rstrip('\n') + '\n' + block   # at the end, like the other patch blocks
if src != n0: open(P, 'w', encoding='utf-8').write(src); changed.append('index.html')

P2 = os.path.join(R, 'subportal', 'index.html')
if not os.path.exists(os.path.join(R, 'subportal', 'assets', BUNDLE)): sys.exit('missing subportal/assets/' + BUNDLE)
s2 = open(P2, encoding='utf-8').read()
if ('./assets/' + BUNDLE) not in s2:
    pat = re.compile(r'(<script type="module" crossorigin src="\./assets/)(index-[A-Za-z0-9_-]+\.js)(">)')
    assert len(pat.findall(s2)) == 1, 'expected one bundle script in subportal/index.html'
    s2 = pat.sub(lambda m: m.group(1) + BUNDLE + m.group(3), s2); open(P2, 'w', encoding='utf-8').write(s2); changed.append('subportal/index.html')
print('SUBSCHED: ' + ('patched ' + ', '.join(changed) if changed else 'already patched'))
