#!/usr/bin/env python3
"""patch SUBFRIDAY (12/22, payroll test): a sub's bill had two pay dates — the sub run said the NEXT week's Friday (owner 12/14: in by Wednesday, paid
the next week's Friday) while "Checks to write" / "Everyone we owe" used an old saved setting that could still mean THIS Friday (a week early).
Both use the one rule (_gcPayDateFor) now. A date set by hand, a net-30 or a payroll sub are as before. Run twice = already patched."""
import os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
A = "      if(window._gcCommissionPayDate){ try{ var _w=window._gcCommissionPayDate(from);"
B = "      if(window._gcPayDateFor){ try{ var _r=window._gcPayDateFor(from); if(_r && _r.payDate) return _r.payDate; }catch(e){} }   /* patch SUBFRIDAY: the one sub rule */\n"
t = open(P, encoding='utf-8').read()
if 'patch SUBFRIDAY' in t: print('SUBFRIDAY already patched')
else:
    assert t.count(A) == 1
    open(P, 'w', encoding='utf-8').write(t.replace(A, B + A)); print('SUBFRIDAY patched')
