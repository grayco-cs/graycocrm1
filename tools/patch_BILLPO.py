#!/usr/bin/env python3
"""patch BILLPO (owner 12/28: a job billed twice, by a hand-typed invoice and the automatic final one).
moneystrip.js counts an invoice that carries only the job's PO; here: an approved final-invoice card is checked again on the moment it is
made: nothing left to bill = no invoice; less left than the card says = a draft for what is left (a person sends it)."""
import sys, os
P = os.path.join(sys.argv[1] if len(sys.argv) > 1 else '.', 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch BILLPO' in t: print('BILLPO already patched'); sys.exit(0)
a = "    inv = Object.assign({}, inv, { updatedAt: at, approvedVia: by });\n    if (W._gcInvSend) inv = W._gcInvSend.made(inv, a);"
assert t.count(a) == 1, 'anchor %d' % t.count(a)
b = """    var fin = /^INV_FIN_/.test(String(inv.id)) && +inv.amt > 0, fj = fin && srvRec(c.projects, inv.pid), ft = null;   /* patch BILLPO: billed by hand since the card was made? */
    if (fin && !fj) return null; if (fj) ft = W._gcMoneyStrip.toBill(fj);
    if (ft && ft.contract > 0 && !(ft.left > 0)) return { ok: true, note: 'already billed in full: no second invoice made' };
    var cut = !!(ft && ft.contract > 0 && ft.left < +inv.amt - 0.005); if (cut) inv = Object.assign({}, inv, { amt: ft.left, status: 'draft', cutFrom: +inv.amt });
    inv = Object.assign({}, inv, { updatedAt: at, approvedVia: by });
    if (W._gcInvSend && !cut) inv = W._gcInvSend.made(inv, a);"""
t = t.replace(a, b)
open(P, 'w', encoding='utf-8', newline='').write(t); print('BILLPO patched')
