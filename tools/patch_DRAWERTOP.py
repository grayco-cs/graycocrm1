#!/usr/bin/env python3
"""patch DRAWERTOP (night test 12/28): 📢 Put on bid portal and Compare by trade, pressed in a lead's drawer, opened their window UNDER the drawer and its grey
shade: the right half was hidden and no tap reached it. While a lead's drawer is open those windows now stand in front of it.
index.html only.   python3 tools/patch_DRAWERTOP.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
A = "    '#gcl-drawer{position:fixed;top:0;right:0;bottom:0;width:min(560px,100vw);"
B = "    'body:has(#gcl-drawer) #gcsys-modal{z-index:100120!important}body:has(#gcl-drawer) #gcbp-modal{z-index:100130!important}',   /* patch DRAWERTOP: in front of the lead's drawer they were opened from */\n"
s = open(F, encoding='utf-8').read()
if 'patch DRAWERTOP' in s: print('already patched'); sys.exit()
if s.count(A) != 1: sys.exit('DRAWERTOP: found ' + str(s.count(A)) + ' times')
open(F, 'w', encoding='utf-8').write(s.replace(A, B + A)); print('patched')
