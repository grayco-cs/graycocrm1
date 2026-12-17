#!/usr/bin/env python3
"""patch APPRTRUST (owner 12/16) — index.html changes, idempotent (a second run prints "already patched").

  python3 tools/patch_APPRTRUST.py [index.html]

PART 1 — MYDAY ("Make supers and APMs fill out their calendar for the past month too … let them edit past days … Keep those notes in a
daily notes tab in projects when it's a job with apm and supers"):
  · loads /myday-core.js (window.GCMyDay, the pure rules; tools/tests/test_MYDAY_fn.mjs runs the same file in node);
  · the Site Book (patch RP's SB) gets logPut(pid, day, fn): write one day's log, made or changed, through the Site Book's own merge + sync
    (the 📒 Daily log tile, the phone log and My day share one record per job per day);
  · the job page gets a "🗒 Daily notes" tab (window._gcMyDay.tabFor(job): jobs with an APM / superintendent or with logs; the job's team,
    the office and admins) whose body is drawn by window._gcMyDay.mountNotes;
  · <script id="gc-patch-myday"> (tools/myday_block.js, word for word) at the end of the page.
Every anchor must occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src


def rep(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    return text.replace(old, new)


def block(name, mark, end):
    part = open(os.path.join(HERE, name), encoding='utf-8').read().rstrip('\n')
    assert '</script' not in part.lower(), 'no </script> inside ' + name
    assert part.count(mark) >= 2, (name, mark)
    return part


# ─── PART 1: MYDAY ───
MARK1 = '__GC_PATCH_MYDAY__'
if MARK1 in src:
    # keep the page's block word for word the same as tools/myday_block.js
    a = src.index('<script id="gc-patch-myday">\n') + len('<script id="gc-patch-myday">\n')
    b = src.index('\n</script><!-- /MYDAY -->', a)
    part = block('myday_block.js', MARK1, '')
    if src[a:b] != part:
        src = src[:a] + part + src[b:]
        print('MYDAY: block refreshed from tools/myday_block.js')
    else:
        print('MYDAY: already patched')
else:
    CORE = '<script src="signedrep-core.js"></script>'
    src = rep(src, CORE, CORE + '\n<script src="myday-core.js"></script>   <!-- patch APPRTRUST / MYDAY: My day, past days, Daily notes (window.GCMyDay) -->', 'core')
    SBA = "/*FIELDSIMPLE*/ rec: function(pid){"
    src = rep(src, SBA, "/*MYDAY: one day's log, made or changed (history is kept by the caller — myday-core.js applyEdit) */ logPut: function(pid, d, fn){ var p = proj(pid) || { id: pid }, lg = logFor(p, rec(pid), d), n = fn(lg ? JSON.parse(JSON.stringify(lg)) : null); if (!n) return null; if (!lg) { n.date = d; addTo(pid, 'logs', n); } else setIn(pid, 'logs', lg.id, function(x){ Object.keys(n).forEach(function(k){ if (k !== 'id') x[k] = n[k]; }); }); var o = logFor(p, rec(pid), d); return o ? JSON.parse(JSON.stringify(o)) : null; }, " + SBA, 'site book logPut')
    TABS = '  {id:"payments",         l:"Payments"}\n];\n'
    src = rep(src, TABS, TABS + 'try{if(window._gcMyDay&&window._gcMyDay.tabFor(j))Ar.push({id:"dailynotes",l:"\U0001F5D2 Daily notes"});}catch(_eMd){}   /* patch APPRTRUST / MYDAY */\n', 'job tabs')
    BODY = 'H==="custnotes"&&e.jsxs("div",{children:[e.jsxs("div",{style:{marginBottom:10},children:[e.jsx("b",{style:{fontSize:14},children:"\U0001F4DD Customer Notes"})'
    src = rep(src, BODY, 'H==="dailynotes"&&e.jsx("div",{"data-gc-dn":j.id,ref:function(_el){try{if(_el&&window._gcMyDay)window._gcMyDay.mountNotes(_el,j);}catch(_eMd){}}}),' + BODY, 'job tab body')
    part = block('myday_block.js', MARK1, '')
    src = src.rstrip('\n') + '\n<script id="gc-patch-myday">\n' + part + '\n</script><!-- /MYDAY -->\n'
    print('MYDAY: patched')

if src != orig:
    open(path, 'w', encoding='utf-8').write(src)
