#!/usr/bin/env python3
"""patch DRAWSHOWN (night join 12/28, found by test_JOINBREAK): the customer signed "$100 at signing, the balance at the end", the top of the job page says
"Next payment $100", but Project Info under it still said "Draw Schedule 10/40/40/10" (the starting value every new job gets). The money follows the signed
schedule; this line now names its payments too ("Deposit / Balance", no amounts, so nothing new for people who see no money).
index.html. Idempotent. usage: python3 tools/patch_DRAWSHOWN.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
A = '["Draw Schedule",j.drawSchedule||"—"],["Created",'
B = '["Draw Schedule",(/*patch DRAWSHOWN*/j.drawMode==="plan"&&j.drawPlan&&Array.isArray(j.drawPlan.rows)&&j.drawPlan.rows.map(x=>String(x&&x.name||"").trim()).filter(Boolean).join(" / "))||j.drawSchedule||"—"],["Created",'
if 'patch DRAWSHOWN' in t: print('index.html: already patched'); sys.exit(0)
if t.count(A) != 1: print('patch_DRAWSHOWN: the place is there %d times' % t.count(A)); sys.exit(1)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t.replace(A, B)); os.replace(P + '.tmp', P); print('index.html: patched DRAWSHOWN')
