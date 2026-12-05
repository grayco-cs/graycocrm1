#!/usr/bin/env python3
"""patch FIELDSIMPLE2 (owner 12/5, phase B): GrayCo Field on a phone — faster to Home, real phone screens, the admin's phone.

  python3 tools/patch_FIELDSIMPLE2.py [index.html]

What changes in index.html
  · <script id="gc-patch-fieldsimple"> (tools/fieldsimple.js, word for word) is MOVED from the end of the page to right after
    patch PMFIELD's script. The page is ~28 MB; the PM's simple Home was only drawn once the browser had read all of it (measured:
    the old Home at ~7 s, the simple one at ~17 s after the sign-in reload, iPhone-size, CPU x4). Right after PMFIELD it is drawn
    with the first Home. fieldsimple.js stays the outermost Home wrapper even though later patches wrap the Home after it.
  · the sign-in's reload: as soon as this page's first pull is done (150 ms after it), at most 1.2 s as before (it was always 1.2 s).
  · lag win 3: the Field Home (patch RA's fieldInject) is not built again when nothing changed (it was every 0.9 s).
  · every FIELDSIMPLE block is copied again from its source file (tools/fieldsimple.js, tools/fieldsimple_net.js,
    tools/fielddocs.js, tools/fieldpaste_tail.js) — the same check as patch_FIELDSIMPLE.py.
Idempotent: a re-run prints "already patched". Anchors are asserted to occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')

def rd(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()

def span(t, sid):
    """(start, end) of the whole <script id="sid">…</script> plus its newline"""
    st = '<script id="%s">\n' % sid
    assert t.count(st) == 1, '%s: script found %d times' % (sid, t.count(st))
    i = t.index(st); j = t.index('</script>', i) + len('</script>')
    if t[j:j + 1] == '\n': j += 1
    return i, j

def block(t, sid, new, name):
    st = '<script id="%s">\n' % sid
    assert t.count(st) == 1, '%s: script found %d times' % (name, t.count(st))
    i = t.index(st) + len(st); j = t.index('</script>', i)
    old = t[i:j]
    if old == new: return t
    assert old.split('\n', 1)[0] == new.split('\n', 1)[0], '%s: the block does not look like %s' % (name, name)
    assert '</script' not in new
    print(name + ': copied in')
    return t[:i] + new + t[j:]

t0 = open(path, encoding='utf-8').read()
t = t0
assert '<script id="gc-patch-fieldsimple">\n' in t, 'patch FIELDSIMPLE first (tools/patch_FIELDSIMPLE.py)'

# 1. the simple PM screens right after patch PMFIELD
pi, pj = span(t, 'gc-patch-pmfield')
fi, fj = span(t, 'gc-patch-fieldsimple')
if fi != pj:
    assert fi > pj, 'gc-patch-fieldsimple is above gc-patch-pmfield'
    blk = t[fi:fj]
    t = t[:fi] + t[fj:]
    t = t[:pj] + blk + t[pj:]
    print('gc-patch-fieldsimple: moved right after gc-patch-pmfield')

# 2. the sign-in's reload goes as soon as it is safe: it waited 1.2 s to show "Opening the CRM as …" — the old page (and that line)
#    stays on the screen until the new one is drawn anyway. Not before this page's first pull is done: on a phone signing in for
#    the first time that pull is still saving the lists, and a reload in the middle of it left the next page without them (tested:
#    PMFIELD's Mitigation PM saw no jobs). nST is the page's own timer; the check is local (no request).
RL_A = "    say('Opening the CRM as ' + (match.name || email) + '…', true);\n    nST(reloadNow, 1200);\n"
RL_B0 = "    say('Opening the CRM as ' + (match.name || email) + '…', true);\n    nST(reloadNow, 150);   /* FIELDSIMPLE2: was 1.2 s — the line stays on screen through the reload */\n"
RL_B = ("    say('Opening the CRM as ' + (match.name || email) + '…', true);\n"
        "    (function(t0){ (function go(){ var pulled = 0; try { pulled = +window.__gcPulledOkAt || 0; } catch (e) {} if (Date.now() - t0 >= 1200 || (pulled && Date.now() - pulled >= 150 && Date.now() - t0 >= 150)) reloadNow(); else nST(go, 50); })(); })(Date.now());   /* FIELDSIMPLE2: at once when this page's lists are saved (its first pull is done), at most 1.2 s as before — the line stays on screen through the reload */\n")
if RL_B0 in t: t = t.replace(RL_B0, RL_A)   # an earlier FIELDSIMPLE2 (150 ms always): a reload mid-pull lost a fresh phone's lists
if RL_B not in t:
    assert t.count(RL_A) == 1, 'sign-in reload anchor'
    t = t.replace(RL_A, RL_B); print('sign-in: reload once the first pull is done (at most 1.2 s)')

# 3. lag win 3: the Field Home is not built again when nothing changed. It was rebuilt every 0.9 s (the whole PM dashboard, ~18 ms
#    each on a slowed phone, ~22 times in 20 s idle). Now: again when the CRM's lists change (a new list = new data), on a tap / key,
#    an approval, another tab's write, the app shown again or turned, once a minute (Today's times) — and at the latest after 10 s.
FI_A = "    var th = fieldTop(a), bh = fieldBottom(a);\n"
FI_B = ("    var _fk = flKey(a, el); if (top && _fk === FLK.k && Date.now() - FLK.at < 10000) { FLK.skip++; return; }   /* FIELDSIMPLE2: nothing changed */\n"
        "    var th = fieldTop(a), bh = fieldBottom(a); FLK.k = _fk; FLK.at = Date.now(); FLK.built++;\n")
FK_A = "var homeObs = null, homeEl = null, injecting = false, LASTBOT = '';   /* FIELDPERF */\n"
FK_B = FK_A + ("/* FIELDSIMPLE2 (lag win 3): what the Field Home is made of — the CRM's lists (a changed list is a new array), the person, the minute,\n"
        "   and FLN, counted up by anything else that can change it (a tap, a key, approvals, another tab, the app shown again, turned) */\n"
        "var FLK = { k: '', at: 0, skip: 0, built: 0 }, FLN = 0, FLIDS = new WeakMap(), FLI = 0;\n"
        "function flId(x){ if (!x || typeof x !== 'object') return String(x); var n = FLIDS.get(x); if (!n) { n = ++FLI; FLIDS.set(x, n); } return n; }\n"
        "function flKey(a, el){ var c = C(), k = [a, flId(el), FLN, Math.floor(Date.now() / 60000)]; try { Object.keys(c).forEach(function(n){ var v = c[n]; if (v && typeof v === 'object') k.push(n + ':' + flId(v) + ':' + (v.length | 0)); }); k.push(W._gcDataLoaded ? !!W._gcDataLoaded() : 1); } catch (e) { return String(Math.random()); } return k.join('|'); }\n"
        "(function(){ var up = function(){ FLN++; }; ['pointerdown', 'keydown'].forEach(function(t){ D.addEventListener(t, up, true); }); ['gc-approvals-changed', 'gc-sync-updated', 'gc-boot-lists', 'gc-heavy-loaded', 'gc-lead-assigned', 'gc-lsside-ready', 'gc-timeoff-changed'].forEach(function(t){ W.addEventListener(t, up); }); W.addEventListener('storage', up); W.addEventListener('resize', up); D.addEventListener('visibilitychange', up); })();\n"
        "W.__gcFieldHomeBuilds = function(){ return { built: FLK.built, skipped: FLK.skip }; };\n")
if 'FIELDSIMPLE2: nothing changed' in t and FK_B not in t:   # an earlier FIELDSIMPLE2: bring the key up to date
    i = t.index('/* FIELDSIMPLE2 (lag win 3)'); j = t.index("W.__gcFieldHomeBuilds = function(){ return { built: FLK.built, skipped: FLK.skip }; };\n", i)
    j += len("W.__gcFieldHomeBuilds = function(){ return { built: FLK.built, skipped: FLK.skip }; };\n")
    t = t[:i] + FK_B[len(FK_A):] + t[j:]; print('Field Home: the change key brought up to date')
if 'FIELDSIMPLE2: nothing changed' not in t:
    assert t.count(FI_A) == 1 and t.count(FK_A) == 1, 'fieldInject anchors'
    t = t.replace(FK_A, FK_B).replace(FI_A, FI_B); print('Field Home: built again only when something changed')

# 4. the blocks = their source files
t = block(t, 'gc-patch-fieldsimple-net', rd('tools/fieldsimple_net.js'), 'fieldsimple_net.js')
t = block(t, 'gc-patch-fieldsimple', rd('tools/fieldsimple.js'), 'fieldsimple.js')
t = block(t, 'gc-patch-fielddocs', rd('tools/fielddocs.js'), 'fielddocs.js')
t = block(t, 'gc-patch-fieldpaste', rd('tools/fieldpaste_tail.js'), 'fieldpaste_tail.js')

if t == t0:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(t)
    print('patched ' + path)
