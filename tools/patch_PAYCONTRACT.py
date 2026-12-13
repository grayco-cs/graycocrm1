#!/usr/bin/env python3
# patch PAYCONTRACT (owner 12/11): "Make sure when I put employee contracts in here their pay structures sometimes can be unique and they need to
# be read by CRM and acted correctly everytime it's very important to be able to read and figure out how and what we are paying someone and why".
#
#  0. <script id="gc-patch-payplan"> = netlify/functions/_lib/payplan.js (window._gcPayPlan): the no-guess judge, the version in effect on a date,
#     the calculator, "How we pay <name> and why", the mismatch warnings. Pure; placed before gc-patch-matchok.
#  1. Payroll → Employees → a person: a mount for "💵 Pay from contract" above the W-4 card, filled after the profile is drawn (admins + the office
#     see it — owner answer 12/13; admins confirm).
#  A rerun on a patched page re-syncs the inlined rules / screens from the files ("updated PAYCONTRACT"), or says "already patched".
#  2. Payroll → Run payroll: a mount under the calculated lines — "💵 What the contract says" (admins only; it never changes the lines).
#  3. tools/paycontract_tail.js: the screens (window._gcPayContract), after the last script.
# Every anchor must occur exactly once.  usage: python3 tools/patch_PAYCONTRACT.py [index.html]   (idempotent: "already patched" on a rerun)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_PAYCONTRACT__'
src = open(INDEX, encoding='utf-8').read()
def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
LIB = rd('netlify/functions/_lib/payplan.js').rstrip('\n')
TAIL = rd('tools/paycontract_tail.js').rstrip('\n')
assert '</script' not in LIB.lower()
assert TAIL.count('</script>') == 1 and MARK in TAIL
GATE_OLD = "    +(window._gcPayContract && P.isAdmin() ? '<div id=\"_gcPcMount\"></div>' : '')   /* patch PAYCONTRACT: 💵 Pay from contract (admins only) */\n"
GATE = "    +(window._gcPayContract && P.canSee() ? '<div id=\"_gcPcMount\"></div>' : '')   /* patch PAYCONTRACT: 💵 Pay from contract (admins + the office see; admins confirm) */\n"

# already patched: bring the inlined rules / screens / gate up to date with the files (a rerun with nothing new says "already patched")
if MARK in src:
    old = src
    OPEN0 = '<script id="gc-patch-payplan">\n'
    i = src.index(OPEN0) + len(OPEN0); j = src.index('\n</script>', i)
    src = src[:i] + LIB + src[j:]
    i = src.index('<script id="gc-patch-paycontract">'); j = src.index('</script>', i) + len('</script>')
    src = src[:i] + TAIL + src[j:]
    if GATE_OLD in src: src = src.replace(GATE_OLD, GATE)
    assert src.count(MARK) >= 1 and src.count(GATE) == 1
    if src == old: print('already patched'); sys.exit(0)
    open(INDEX, 'w', encoding='utf-8').write(src); print('updated PAYCONTRACT'); sys.exit(0)

def rep(a, b):
    global src
    n = src.count(a); assert n == 1, ('anchor count', n, a[:120]); src = src.replace(a, b)

# ── 0. the rules ──
OPEN = '<script id="gc-patch-matchok">\n'
rep(OPEN, '<script id="gc-patch-payplan">\n' + LIB + '\n</script>\n' + OPEN)

# ── 1. the person's payroll page: the card's place, then fill it ──
W4 = "    /* W-4 */\n    +'<div style=\"'+CSS.card+'\">'\n"
rep(W4, GATE + W4)
WIRE = "  if(window.__GC_W4UPLOAD__) window.__GC_W4UPLOAD__.wire(body,p);   /* patch W4UPLOAD */\n"
rep(WIRE, WIRE + "  try{ if(window._gcPayContract) window._gcPayContract.mount(body.querySelector('#_gcPcMount'), p); }catch(_pcE){}   /* patch PAYCONTRACT */\n")

# ── 2. Run payroll: under the calculated lines ──
rep("    + employerCard(t);\n",
    "    + employerCard(t)\n    + '<div id=\"_gcPcRun\"></div>';   /* patch PAYCONTRACT: 💵 What the contract says (admins only — shows, explains, warns; never changes a line) */\n"
    "  try{ if(window._gcPayContract) window._gcPayContract.runMount(out.querySelector('#_gcPcRun'), { from:S.from, to:S.to, payDate:S.payDate, lines:S.lines }); }catch(_pcE){}\n")

# ── 3. the screens (after the last script) ──
i = src.rfind('</script>'); assert i > 0; i += len('</script>')
src = src[:i] + '\n' + TAIL + src[i:]
assert MARK in src
open(INDEX, 'w', encoding='utf-8').write(src)
print('patched PAYCONTRACT')
