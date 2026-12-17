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
BUNDLE = 'index-DWNFIset.js'   # feat-photoshare (🧰 My jobs: photos + notes from 📷 Photos) — before: index-Bdv6AsWo.js; r270 CRAWL: rebuilt on top of r269 (Drive plan links in the installed app) — before: index-BdGr56SD.js; r267b: one rebuild of the merged subportal-app (SUBSIMPLE3 / SUBSCHED2 / METALSTAIRS / SUBEST + FIELDWATCH) — before: index-CapKDQ72.js (feat-subsched alone)
TAG = '<script id="gc-patch-subsched2">'
changed = []

P = os.path.join(R, 'index.html'); src = open(P, encoding='utf-8').read(); n0 = src
# each change: the older forms it may find (oldest first) → the form it ends as (a re-run finds the final form and does nothing)
EST = "(e.est ? ' (est.)' : '')"   # patch SUBEST (owner 12/17): an estimated start → finish reads "📅 Sub scheduled — <Sub company> (est.)"
for olds, n in [(["title: (warn ? '⚠ ' : '') + '🔨 ' + s(e.subName) + ' — ' + s(e.task)", "title: (warn ? '⚠ ' : '') + '📅 Sub scheduled — ' + s(e.subName) + ' — ' + s(e.task)"],
                 "title: (warn ? '⚠ ' : '') + '📅 Sub scheduled — ' + s(e.subName) + " + EST + " + ' — ' + s(e.task)"),
                (["<b>🔨 ' + esc(e.subName) + ' — '", "<b>📅 Sub scheduled — ' + esc(e.subName) + ' — '"], "<b>📅 Sub scheduled — ' + esc(e.subName) + " + EST + " + ' — '"),
                (["function datesOf(e){ var n = arr(e.days).length; return dShort(e.start)"],
                 "function datesOf(e){ var n = arr(e.days).length; if (e.est) return 'est. ' + dShort(e.start) + ' → ' + dShort(e.end || e.start) + (e.time ? ' · from ' + t12(e.time) : ''); return dShort(e.start)"),
                (["'Structural steel & misc. metals': '🏗',"], "'Structural steel & misc. metals': '🏗', 'Metal stairs': '🪜',")]:   # patch METALSTAIRS: the CRM Subs filter icon
    if n in src: continue
    hit = [o for o in olds if src.count(o) == 1]
    assert hit, ('index.html', [src.count(o) for o in olds], olds[-1][:80]); src = src.replace(hit[-1], n)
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
