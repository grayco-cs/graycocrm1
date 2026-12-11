#!/usr/bin/env python3
"""patch HOMEDUP — one row per pre-bid meeting on the company schedule, and no more back-and-forth (owner 12/11, phone, Home →
🏢 Company schedule: "Lagging back and forth and duplicates").

  python3 tools/patch_HOMEDUP.py [index.html]

Root causes (both in main):
  1. the server writes the pre-bid meeting once PER PERSON (netlify/functions/_lib/prebid.js, SCH_prebid_<bid|person>: the PM, the
     estimator, the Owner 2 seat) and every company view listed every copy;
  2. the once-a-minute duplicate sweep (window._gcSweepEverything, "dated things: same wording, same day, same job") saw those copies
     as duplicates: it took them out of the screen's list and IndexedDB, the sync's union put them straight back from the cloud — the
     list flipped between the two sizes ("lagging back and forth").
The fix:
  · the sweep's rule (sameDated): two rows for two different people, or two of the server's pre-bid rows, are not copies;
  · tools/homedup_tail.js (<script id="gc-patch-homedup"> after the PREBIDGO script): window._gcHomeDup — fold() = one row per meeting
    (people merged into the line, "✓ going: …" from PREBIDGO), a real entry for the same lead + day wins; hooked into the Home
    🏢 Company schedule (FIELDSCHEDOPEN), the field Home's company "Today", the Schedule page tabs (PREBIDSCHED mix / extra) and the
    Desk 📅 Company Schedule week;
  · the bid hub's toast (.gcsys-toast) was navy (#241968) at bottom:22px UNDER the phone's bottom bar (z-index 100001 < 100050): the
    dark bar peeking above the nav — now the house neutral white toast, above the bar.
Every step is guarded by its own marker; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src
tail = open(os.path.join(HERE, 'homedup_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert 'patch HOMEDUP' in tail
M = '/*HOMEDUP*/'
G = 'window._gcHomeDup'

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. the duplicate sweep: per-person rows / the server's pre-bid rows are not copies (the back-and-forth)
rep("function sameDated(a, b){\n  if(descKey(a) !== descKey(b)) return false;",
    "function sameDated(a, b){\n"
    "  if(a && b && a.id != null && b.id != null && String(a.id) !== String(b.id) && (String(a.source||'') === 'prebid' || String(b.source||'') === 'prebid')) return false;   /* HOMEDUP: the server writes one pre-bid row per person: not copies */\n"
    "  var _hpa = String((a && (a.assigneeEmail || a.assignee || a.schedFor)) || '').trim().toLowerCase(), _hpb = String((b && (b.assigneeEmail || b.assignee || b.schedFor)) || '').trim().toLowerCase();\n"
    "  if(_hpa && _hpb && _hpa !== _hpb) return false;   /* HOMEDUP: two people, two rows (folding them made the list flip back and forth with the sync) */\n"
    "  if(descKey(a) !== descKey(b)) return false;",
    "HOMEDUP: the server writes one pre-bid row per person")

# 2. Home (admin): 🏢 Company schedule — one row per meeting, not the ones already on my list
rep("TW.mine = M; TW.co = itemsOn(t, b, all).filter(function(x){ return !seen[s(x.id)]; });",
    "TW.mine = M; TW.co = itemsOn(t, b, all).filter(function(x){ return !seen[s(x.id)]; });\n"
    "  try { if (" + G + ") TW.co = " + G + ".co(TW.mine, TW.co); } catch (e) { warn(e); }   /* HOMEDUP: one row per pre-bid meeting */",
    G + ".co(TW.mine, TW.co)")
#    (the Home's cached build: redrawn once the fold is there — the first draw can come before this script)
rep("(W._gcApprPhone ? W._gcApprPhone.sig() : ''), TW.ex.mine, TW.ex.co];",
    "(W._gcApprPhone ? W._gcApprPhone.sig() : ''), TW.ex.mine, TW.ex.co, !!W._gcHomeDup" + M + "];",
    "TW.ex.co, !!W._gcHomeDup")
# 3. the field Home (office / everyone's schedule): the same
rep("var adm = a === 'admin', T = adm ? [] : itemsOn(t, t, all), h =",
    "var adm = a === 'admin', T = adm ? [] : itemsOn(t, t, all);\n"
    "  try { if (all && T.length && " + G + ") T = " + G + ".fold(T); } catch (e) { warn(e); }   " + M + "\n"
    "  var h =",
    "T = " + G + ".fold(T)")
# 4. the Desk 📅 Company Schedule (two weeks)
rep("var _bd={};_days.forEach(function(d){_bd[d]=_sc.filter",
    "try{if(" + G + ")_sc=" + G + ".fold(_sc);}catch(_hd){}" + M + "var _bd={};_days.forEach(function(d){_bd[d]=_sc.filter",
    "_sc=" + G + ".fold(_sc)")
# 5. the bid hub's toast: house neutral, above the phone's bottom bar (was navy, under it)
rep(".gcsys-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:#241968;color:#fff;padding:10px 16px;border-radius:10px;z-index:100001;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.25)}.gcsys-toast.bad{background:#b91c1c}",
    ".gcsys-toast{position:fixed;bottom:calc(96px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;z-index:2147483300;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}.gcsys-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}" + "/" + "*HOMEDUP toast*" + "/",
    "/*HOMEDUP toast*/")

# 6. the page code, after the PREBIDGO script
TAG = '<script id="gc-patch-homedup">\n'
if TAG in src:
    a = src.index(TAG) + len(TAG); b = src.index('\n</script>', a)
    if src[a:b] != tail:
        src = src[:a] + tail + src[b:]
else:
    pre = '<script id="gc-patch-prebidgo">\n'
    assert src.count(pre) == 1, ('PREBIDGO script', src.count(pre))
    a = src.index(pre); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + TAG + tail + '\n</script>' + src[b:]

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('HOMEDUP ok')
