#!/usr/bin/env python3
"""patch STARTROW (12/27): the folded green "Start here" chip has its own row in the phone home's header, but it was drawn above everything: it lay on the
"My day" heading and on "Pick my buttons" in the menu, both of which open OVER the home. On the phone it is now just above the home (99980) and under every sheet
and page that opens over it. Opened (the whole welcome card) it is where it was. (tools/pmjan_block.js is an older copy without this line.) Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "t.style.cssText = 'position:fixed;z-index:2147482900;' + (phone ? 'top:calc(58px"
B = "t.style.cssText = 'position:fixed;z-index:' + (phone ? 99981 : 2147482900) /* patch STARTROW: under a sheet or page over the home */ + ';' + (phone ? 'top:calc(58px"
t = open(P, encoding='utf-8', newline='').read()
if 'patch STARTROW' in t: print('STARTROW: already patched'); sys.exit(0)
if t.count(A) != 1: sys.exit('STARTROW: %d times' % t.count(A))
open(P, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('STARTROW: patched')
