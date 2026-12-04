#!/usr/bin/env python3
"""Idempotent patch PHONEEST (owner 12/4) — a SIMPLE phone estimate for the PM; see the header of tools/phoneest_tail.js.

  python3 tools/patch_PHONEEST.py [index.html]

  · tools/phoneest_tail.js → <script id="gc-patch-phoneest"> right after the ESTFLOW script (a copy already there is replaced).
  · GrayCo Field (patch FIELD) 📐 Estimate picker: a PM on a phone gets the simple sheet instead (window._gcPhoneEst.want() — by role and
    width). Its "📎 Upload a paper / ✍️ signed contract" link opens the picker again WITHOUT ✨ Draft / 🧮 Estimate builder (phonePicker).
  · FIELDDOCS 📐 New estimate (the Field job page row and the Field home tile): the simple sheet for that PM; the home tile says
    "Your template → portal" instead of "Builder". tools/fielddocs.js gets the same edits (patch_FIELDDOCS.py re-inserts it from there).
  · Desks, and every other role, are unchanged.
Every anchor must occur exactly once; a change already in the file is left as it is. A re-run prints "already patched".
Marker: /*PHONEEST*/
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
before = src
MARK = '<script id="gc-patch-phoneest">'
tail = open(os.path.join(HERE, 'phoneest_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
for need in ('<script id="gc-patch-field">', '<script id="gc-patch-fielddocs">', '<script id="gc-patch-estflow">', '<script id="gc-patch-portaltpl">', '<script id="gc-patch-propterms">'):
    assert src.count(need) == 1, ('PHONEEST needs', need, src.count(need))


def rep(s, old, new):
    if new in s:
        return s
    n = s.count(old)
    assert n == 1, (n, old[:160])
    return s.replace(old, new)


# ── the script ──
assert src.count(MARK) <= 1, 'PHONEEST script twice'
if MARK in src:
    a = src.index(MARK) + len(MARK) + 1; b = src.index('\n</script>', a)
    src = src[:a] + tail + src[b:]
else:
    open_tag = '<script id="gc-patch-estflow">\n'
    assert src.count(open_tag) == 1, ('ESTFLOW script', src.count(open_tag))
    a = src.index(open_tag); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + MARK + '\n' + tail + '\n</script>' + src[b:]

# ── GrayCo Field: the 📐 Estimate picker → the simple sheet for a PM on a phone ──
src = rep(src, "function estPicker(t){\n  t = t || {};\n",
          "function estPicker(t){\n  t = t || {};\n"
          "  if (!t.phonePicker && W._gcPhoneEst && W._gcPhoneEst.want()) { W._gcPhoneEst.open(t); return; }   /*PHONEEST*/ /* a PM on a phone: the simple estimate (template → lines → terms → portal) */\n")
DRAFT = "    '<button type=\"button\" data-e=\"draft\"><span class=\"e\">✨</span><span>Draft estimate<small>From the price book and your measurements</small></span></button>' +\n"
BUILD = "    '<button type=\"button\" data-e=\"builder\"><span class=\"e\">🧮</span><span>Estimate builder<small>Line by line, on the phone</small></span></button>' +\n"
src = rep(src, DRAFT + BUILD,
          "    (t.phonePicker ? '' :   /*PHONEEST*/ /* from the phone estimate's \"Upload a paper\" link: no ✨ draft / 🧮 builder on the phone */\n"
          + DRAFT + BUILD[:-3] + ") +\n")

# ── FIELDDOCS 📐 New estimate (index.html and tools/fielddocs.js alike) ──
def fielddocs(s):
    s = rep(s, "function newEstimate(pid){\n  var p = pid ? proj(pid) : null;\n",
            "function newEstimate(pid){\n  var p = pid ? proj(pid) : null;\n"
            "  if (W._gcPhoneEst && W._gcPhoneEst.want()) { try { D.querySelectorAll('.gcfp-sheet,.gc-ra-sheet').forEach(function(o){ o.remove(); }); } catch (e) {} W._gcPhoneEst.open(p ? { pid: s(p.id), name: s(p.name) } : {}); return true; }   /*PHONEEST*/ /* a PM on a phone: the simple estimate, not the builder */\n")
    s = rep(s, "<small>Builder · your template</small></button>';\n",
            "<small>Builder · your template</small></button>';\n"
            "function neTile(){ try { if (W._gcPhoneEst && W._gcPhoneEst.want()) return NE_TILE.replace('Builder · your template', 'Your template → portal'); } catch (e) {} return NE_TILE; }   /*PHONEEST*/\n")
    s = rep(s, "h = h.slice(0, j) + NE_TILE + h.slice(j); }", "h = h.slice(0, j) + neTile() + h.slice(j); }")
    s = rep(s, "h = h.slice(0, j2) + NE_TILE.replace('gc-pmf-t', 'gc-ra-qb') + h.slice(j2); }", "h = h.slice(0, j2) + neTile().replace('gc-pmf-t', 'gc-ra-qb') + h.slice(j2); }")
    return s

fd = os.path.join(HERE, 'fielddocs.js')
fsrc = open(fd, encoding='utf-8').read()
fnew = fielddocs(fsrc)
if fnew != fsrc:
    open(fd, 'w', encoding='utf-8').write(fnew)
a = src.index('<script id="gc-patch-fielddocs">'); b = src.index('\n</script>', a)
src = src[:a] + fielddocs(src[a:b]) + src[b:]
# the script in the page is the tools file (patch_FIELDDOCS.py inserts it from there)
a2 = src.index('<script id="gc-patch-fielddocs">\n') + len('<script id="gc-patch-fielddocs">\n'); b2 = src.index('\n</script>', a2)
assert src[a2:b2] == fnew.rstrip('\n'), 'gc-patch-fielddocs in index.html differs from tools/fielddocs.js'

assert src.count('/*PHONEEST*/') >= 4, src.count('/*PHONEEST*/')
if src == before:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', path)
