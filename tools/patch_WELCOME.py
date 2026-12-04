#!/usr/bin/env python3
"""patch WELCOME (owner 12/4): the 👋 customer-welcome card on 👤 Customer 360 (tools/welcome_block.js).
Idempotent; every anchor must occur exactly once.  Usage: python3 tools/patch_WELCOME.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '/* ═══ patch WELCOME (owner 12/4): 👋 the customer welcome on the customer profile'
block = open(os.path.join(here, 'welcome_block.js'), encoding='utf-8').read().rstrip('\n')
assert block.count(MARK) == 1, 'the block must carry its marker once'
# the ⚡ Automations list in the page is the same list as netlify/functions/_lib/automations.js (one row added there too)
AUTO_A = "  ['portal_invite_email', 'cust', 'C', 0, 0, 'both',"
AUTO_ROW = open(os.path.join(here, 'welcome_autoentry.txt'), encoding='utf-8').read()
assert AUTO_ROW.count("'customer_welcome'") == 1
done = 0
if "['customer_welcome', 'cust'" not in src:
    assert src.count(AUTO_A) == 1, ('anchor count != 1', AUTO_A, src.count(AUTO_A))
    i = src.index(AUTO_A); j = src.index('\n', i) + 1
    src = src[:j] + AUTO_ROW + src[j:]; done += 1
assert src.count("['customer_welcome', 'cust'") == 1
if MARK in src:
    assert src.count(MARK) == 1, ('marker count != 1', src.count(MARK))
    if done: open(path, 'w', encoding='utf-8').write(src)
    print('patched: ⚡ Automations row' if done else 'already patched'); sys.exit(0)
ANCHORS = [
    "try { console.log('[GC] 📄 GrayCo W-9 dated today (patch W9AUTO): _gcW9.open()'); } catch (e) {}\n})();\n</script>",
    "W._gcCustomer360 = function(idOrName, opts){ return loadCust().then(function(){ return draw360(idOrName, opts); }); };",
]
for a in ANCHORS:
    assert src.count(a) == 1, ('anchor count != 1', a[:60], src.count(a))
A = ANCHORS[0]
i = src.index(A) + len(A)
assert src.index(ANCHORS[1]) < i, 'the Customer 360 must be defined before the welcome card'
src = src[:i] + '\n' + block + src[i:]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched: 👋 welcome card on Customer 360')
