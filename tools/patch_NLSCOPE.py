#!/usr/bin/env python3
"""patch NLSCOPE (overnight test 12/22): the phone / Leads-tab strip "📥 New lead for you" looked only at the name on the lead, so a PM saw a lead
the CRM had assigned by itself. It now asks the one shared rule (window._gcLeadScope.has: a PM's lead only when an admin or the office gave
it). Updates index.html and its word-for-word copy tools/newlead_tail.js. Idempotent."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); page = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
A = "    if (low(who(l)) !== me) return false;\n    if (!OPEN_STAGE.test("
B = "    if (low(who(l)) !== me) return false;\n    try { if (W._gcLeadScope && typeof W._gcLeadScope.has === 'function' && !W._gcLeadScope.has(l)) return false; } catch (e) {}   /* patch NLSCOPE: the shared who-sees-a-lead rule */\n    if (!OPEN_STAGE.test("
for p in (page, os.path.join(HERE, 'newlead_tail.js')):
    t = open(p, encoding='utf-8').read()
    if 'patch NLSCOPE' in t: print(os.path.basename(p), 'already patched'); continue
    assert t.count(A) == 1, (p, t.count(A)); open(p, 'w', encoding='utf-8').write(t.replace(A, B)); print(os.path.basename(p), 'patched')
