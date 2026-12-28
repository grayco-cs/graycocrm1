#!/usr/bin/env python3
"""patch SENTONLY (12/28, found by the checker's shuffled day 27041; live has it too): a list is marked as sent only when the office took it.
A receipt was saved and the page closed; after opening it again the 12-second pass sent the receipts and the office answered "busy, try again" (503). The list was marked as sent all the same, so the receipt stayed
on that computer and never came to the office. Now a list that was not taken (busy, no time, or saved by somebody in between) stays marked as not sent and goes with the next pass. No new timer or request.
index.html. Idempotent. usage: python3 tools/patch_SENTONLY.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = "        try{ if(window._gcScope && _ssr && _ssr.ok) window._gcScope.sent(key, val); }catch(_ss){}   /* patch SCOPESTORE */\n"
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch SENTONLY' in t: print('index.html: already patched'); sys.exit(0)
if t.count(A) != 1: print('patch_SENTONLY: the place %d times' % t.count(A)); sys.exit(1)
t = t.replace(A, "        if(_ssr && (_ssr.status>=500 || _ssr.status===408 || _ssr.status===409 || _ssr.status===429)) continue;   /* patch SENTONLY: not taken: it stays marked as not sent */\n" + A)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched SENTONLY')
