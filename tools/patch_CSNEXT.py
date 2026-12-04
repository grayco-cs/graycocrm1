#!/usr/bin/env python3
"""CSNEXT (owner 12/4): call script: Enter or the down arrow jumps to the next answer box so office can type a call in quickly.
Also (owner 12/4 "fairly basic questions, not specific to types of jobs"): the 8 standard questions are general for every job
type (no water / fire / mold wording); the by-job-type list becomes optional extras; the closing drops the water-valve line.
Only the standard text changes: an admin's own saved edits (✏ Edit) are kept.
Enter / ↓ in a box -> next box; ↑ -> previous box; Shift+Enter keeps a new line in the "what happened" box;
picking from a dropdown moves on to the next box; phones show "Next" on the keyboard. Idempotent; each anchor once."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
if 'patch CSNEXT' in s:
    print('CSNEXT: already patched'); sys.exit(0)
E = [
 ("' placeholder=\"' + esc(ph || 'their answer') + '\" class=\"mko-ans\">'",
  "' placeholder=\"' + esc(ph || 'their answer') + '\" class=\"mko-ans\" enterkeyhint=\"next\">'"),
 ('<textarea data-cs-a="need" rows="2" placeholder="what happened / what they need"></textarea>',
  '<textarea data-cs-a="need" rows="2" enterkeyhint="next" placeholder="what happened / what they need (Shift+Enter = new line)"></textarea>'),
 ("  paint();\n  return ov;\n}\nfunction printScript(){",
  "  /* patch CSNEXT: Enter / ↓ = next answer box, ↑ = previous; a dropdown pick moves on */\n"
  "  var csGo = function(el, d){ var L = Array.prototype.slice.call(body.querySelectorAll('[data-cs-a]')).filter(function(x){ return x.offsetParent !== null && !x.disabled; }), i = L.indexOf(el), n = L[i + d];\n"
  "    if (n) { n.focus(); try { if (n.select && n.tagName === 'INPUT') n.select(); } catch (x) {} return true; }\n"
  "    if (d > 0) { var b = body.querySelector('[data-cs-lead]'); if (b) { b.focus(); return true; } } return false; };\n"
  "  ov.addEventListener('keydown', function(e){\n"
  "    var t = e.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-cs-a') || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;\n"
  "    var tag = t.tagName, k = e.key;\n"
  "    if (k === 'Enter' && !e.shiftKey) { if (csGo(t, 1)) e.preventDefault(); return; }\n"
  "    if (tag === 'SELECT' || tag === 'TEXTAREA') return;\n"
  "    if (k === 'ArrowDown') { if (csGo(t, 1)) e.preventDefault(); } else if (k === 'ArrowUp') { if (csGo(t, -1)) e.preventDefault(); }\n"
  "  });\n"
  "  ov.addEventListener('change', function(e){ var t = e.target; if (t && t.tagName === 'SELECT' && t.hasAttribute('data-cs-a')) csGo(t, 1); });\n"
  "  paint();\n  return ov;\n}\nfunction printScript(){"),
]
for a, b in E:
    c = s.count(a)
    assert c == 1, ('anchor count', c, a[:60])
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8').write(s)
print('CSNEXT: patched')
