#!/usr/bin/env python3
"""patch FIELDSIMPLE (owner 12/5): a simple GrayCo Field for PMs / APMs on a phone — admins and owners keep every tool.

  python3 tools/patch_FIELDSIMPLE.py [index.html]

What changes in index.html
  · <script id="gc-patch-fieldsimple-net">: tools/fieldsimple_net.js word for word, right after patch FIELDFAST's network layer —
    one read at a time per database list (shared, kept 2 s), the company job list read once, and on a PM / APM phone (by role) the
    office / accounting lists wait until the first tap (or 15 s) while the app opens.
  · <script id="gc-patch-fieldsimple">: tools/fieldsimple.js word for word, at the end of the page — the PM's Home (Today, 9 buttons,
    ➕ More), the PM's job page (job info + ✏️ Edit job info, 8 buttons by stage, 🌐 Customer portal · ⚙️ Automations, ➕ More for this
    job), 📄 Documents / 📸 Photos (⬇️ Download · 🖨 Print · ✉️ E-mail · 💬 Text, one or many), 📐 New estimate's 📋 Paste their text /
    🖼 Add a screenshot, no View as on a PM's screen, profit and sub costs kept off a PM's phone.
  · patch FIELDDOCS (tools/fielddocs.js, copied word for word): the documents list also reads patch FIELDSIMPLE's places (job files,
    permits, work orders, photos of papers, receipts, sub COIs); helpers exported.
  · patch FIELDPASTE (tools/fieldpaste_tail.js, copied word for word): readFull() for 📐 New estimate's paste box.
  · patch FIELDPORTAL (index.html and tools/fieldportal.js): canProfit() is false on a PM's phone (patch FIELDSIMPLE's rule).
Anchors are asserted to occur exactly once; a re-run prints "already patched". Marker: /*FIELDSIMPLE*/
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/*FIELDSIMPLE*/'

def rd(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()

def once(t, a, b, name=''):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (name, n, a[:100])
    return t.replace(a, b)

def block(t, sid, new, name):
    """the whole body of <script id="sid"> replaced by its source file (the first line — the patch's header — must be the same)"""
    st = '<script id="%s">\n' % sid
    assert t.count(st) == 1, '%s: script found %d times' % (name, t.count(st))
    i = t.index(st) + len(st); j = t.index('</script>', i)
    old = t[i:j]
    if old == new: print(name + ': already the same'); return t
    assert old.split('\n', 1)[0] == new.split('\n', 1)[0], '%s: the block does not look like %s' % (name, name)
    assert '</script' not in new
    print(name + ': copied in')
    return t[:i] + new + t[j:]

# ── patch FIELDPORTAL's canProfit (index.html and its source tools/fieldportal.js) ──
CP_A = "function canProfit(p){ try { if (typeof W._gcCanSeeMoney === 'function' && W._gcCanSeeMoney()) return true; } catch (e) {} return own(p) && pmRole(); }"
CP_B = "function canProfit(p){ try { if (W._gcFieldSimple && W._gcFieldSimple.noProfit && W._gcFieldSimple.noProfit()) return false; } catch (e) {} " + MARK + " try { if (typeof W._gcCanSeeMoney === 'function' && W._gcCanSeeMoney()) return true; } catch (e) {} return own(p) && pmRole(); }"
fp = os.path.join(HERE, 'fieldportal.js')
f0 = open(fp, encoding='utf-8').read()
if MARK not in f0:
    open(fp, 'w', encoding='utf-8').write(once(f0, CP_A, CP_B, 'tools/fieldportal.js canProfit')); print('tools/fieldportal.js: patched')

t = open(path, encoding='utf-8').read()
def resync(t):
    t = block(t, 'gc-patch-fieldsimple-net', rd('tools/fieldsimple_net.js'), 'fieldsimple_net.js')
    t = block(t, 'gc-patch-fieldsimple', rd('tools/fieldsimple.js'), 'fieldsimple.js')
    t = block(t, 'gc-patch-fielddocs', rd('tools/fielddocs.js'), 'fielddocs.js')
    t = block(t, 'gc-patch-fieldpaste', rd('tools/fieldpaste_tail.js'), 'fieldpaste_tail.js')
    return t

if MARK in t:
    t2 = resync(t)   # the copies follow their source files (a re-run with nothing changed writes nothing)
    if t2 != t: open(path, 'w', encoding='utf-8').write(t2); print('re-copied ' + path)
    print('already patched')
    sys.exit(0)

NET = rd('tools/fieldsimple_net.js'); TAIL = rd('tools/fieldsimple.js')
assert '</script' not in NET and '</script' not in TAIL

# ── the network layer, right after patch FIELDFAST's ──
FF = '<script id="gc-patch-fieldfast-net">\n'
assert t.count(FF) == 1
i = t.index(FF); j = t.index('</script>\n', i) + len('</script>\n')
t = t[:j] + '<script id="gc-patch-fieldsimple-net">\n' + NET + '</script>\n' + t[j:]

# ── FIELDDOCS / FIELDPASTE copies ──
t = block(t, 'gc-patch-fielddocs', rd('tools/fielddocs.js'), 'fielddocs.js')
t = block(t, 'gc-patch-fieldpaste', rd('tools/fieldpaste_tail.js'), 'fieldpaste_tail.js')

# ── canProfit ──
t = once(t, CP_A, CP_B, 'index.html canProfit')

# ── patch RP's Site Book: its daily log for another screen (patch FIELDSIMPLE's 📒 Daily log on a phone) — the same record, the same save ──
SB_A = "  return { day: DAY, draw: draw, open: open, todayHtml: todayHtml, fieldHtml: fieldHtml, "
SB_B = SB_A + "logGet: function(pid, d){ var p = proj(pid) || { id: pid }, lg = logFor(p, rec(pid), d || today()); return lg ? JSON.parse(JSON.stringify(lg)) : null; }, " + \
  "logStart: function(pid, d){ var p = proj(pid); if (!p) return null; d = d || today(); var lg = logFor(p, rec(pid), d); if (lg) return JSON.parse(JSON.stringify(lg)); lg = autofill(p, rec(pid), d); addTo(pid, 'logs', lg); return JSON.parse(JSON.stringify(lg)); }, " + \
  "logSet: function(pid, id, f){ var ok = ['weather', 'work', 'deliveries', 'equipment', 'visitors', 'delays', 'safety', 'portalWanted', 'manpower']; return setIn(pid, 'logs', id, function(x){ if (x.signedAt) return; ok.forEach(function(k){ if (k in f) x[k] = f[k]; }); }); }, " + MARK + " "
t = once(t, SB_A, SB_B, 'Site Book API')

# ── the page code, at the end of the page (after ACCTJOB) ──
t = t.rstrip('\n') + '\n<script id="gc-patch-fieldsimple">\n' + TAIL + '</script>\n'

open(path, 'w', encoding='utf-8').write(t)
print('patched ' + path)
