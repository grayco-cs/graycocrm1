#!/usr/bin/env python3
# patch PAYBACK (owner 12/9): "track which cards are ours so if another card is used for our jobs we have a notification to admin and office
# sometimes an employees or office pays cuz we can't and we need to track it to payback".
#
#  0. <script id="gc-patch-payback"> = netlify/functions/_lib/payback.js (window._gcPaybackLib): the company cards, "is it owed back?", the pay-back
#     list and its To-Do lines. Pure; placed right after gc-patch-suppliers.
#  1. 🧾 Log Expense / Snap a receipt: a checkbox "I paid with my own card / cash — pay me back"; the saved expense keeps who posted it
#     (postedBy / postedByEmail), the checkbox (paidOwn) and its receipt photo's id (receiptDocId).
#  2. an e-mailed receipt booked as an expense: the staff member who sent it in is its poster (window._gcPayback.stampMail).
#  3. tools/payback_tail.js: 💵 Pay back (Accounting's top bar; owners / admins + the office): the pay-back list + 💳 Company cards; To-Do lines.
# Every anchor must occur exactly once.  usage: python3 tools/patch_PAYBACK.py [index.html]   (idempotent: "already patched" on a rerun)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_PAYBACK__'
src = open(INDEX, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
LIB = rd('netlify/functions/_lib/payback.js').rstrip('\n')
TAIL = rd('tools/payback_tail.js').rstrip('\n')
assert '</script' not in LIB.lower()
assert TAIL.count('</script>') == 1

def rep(a, b):
    global src
    n = src.count(a); assert n == 1, ('anchor count', n, a[:120]); src = src.replace(a, b)

# ── 0. the rule (after the suppliers' rule) ──
OPEN = '<script id="gc-patch-matchok">\n'
rep(OPEN, '<script id="gc-patch-payback">\n' + LIB + '\n</script>\n' + OPEN)

# ── 1. 🧾 Log Expense: the checkbox, who posted it, the receipt photo's id ──
rep("""      +'<div id="_lePhotoPrev" style="margin-bottom:10px"></div>'\n""",
    """      +'<div id="_lePhotoPrev" style="margin-bottom:10px"></div>'
      +'<label id="_lePayMeRow" style="display:flex;align-items:center;gap:10px;margin:0 0 12px;font-size:14px;line-height:1.3;cursor:pointer"><input id="_lePayMe" type="checkbox" style="width:22px;height:22px;flex:none" /><span>I paid with my own card / cash \\u2014 pay me back</span></label>'   /* patch PAYBACK */\n""")
rep("source:'field', at:new Date().toISOString() };",
    "source:'field', at:new Date().toISOString() };\n      try{ if(window._gcPayback) window._gcPayback.stamp(exp, ov); }catch(e){}   /* patch PAYBACK: who posted it; \"I paid with my own card / cash\" */")
rep("exp.receipt=true;", "exp.receipt=true; try{ exp.receiptDocId=docs[0].id; }catch(e){}   /* patch PAYBACK */")

# ── 2. an e-mailed receipt: the staff member who sent it in ──
rep("} } catch (er) {}   /* patch SUPPLIERS */\n",
    "} } catch (er) {}   /* patch SUPPLIERS */\n  try { if (W._gcPayback) W._gcPayback.stampMail(e, rec); } catch (er) {}   /* patch PAYBACK */\n")

# ── 3. the page (after the last script) ──
i = src.rfind('</script>'); assert i > 0; i += len('</script>')
src = src[:i] + '\n' + TAIL + src[i:]
assert MARK in src
open(INDEX, 'w', encoding='utf-8').write(src)
print('patched PAYBACK')
