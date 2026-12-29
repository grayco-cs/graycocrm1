#!/usr/bin/env python3
"""patch HELDBILL (owner 12/28): a bill to invoices@ / receipts@ from a new sender shows in Approvals (tools/heldbill.js, word for word in index.html). Idempotent."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
def rd(p): return open(os.path.join(R, p), encoding='utf-8', newline='').read()
def wr(p, t): open(os.path.join(R, p), 'w', encoding='utf-8', newline='').write(t)
def once(t, a, b, what):
    global n
    if b in t: return t
    if t.count(a) != 1: sys.exit('HELDBILL: %s found %d times' % (what, t.count(a)))
    n += 1; return t.replace(a, b)
t = rd('index.html'); js = rd('tools/heldbill.js').strip('\n')
# the two reads that are there already bring the list
t = once(t, "    if (j && Array.isArray(j.list)) return [j.list, obj(j.done)];\n    return Promise.all([kvGetFallback('gc_mail_money')", "    try { if (j && j.heldBills) { if (W._gcHeldBills) W._gcHeldBills.feed(j.heldBills); else W.__gcHeldFeed = j.heldBills; } } catch (e) {}   /* patch HELDBILL: bills from a new sender (admins) */\n    if (j && Array.isArray(j.list)) return [j.list, obj(j.done)];\n    return Promise.all([kvGetFallback('gc_mail_money')", 'the money mail read')
t = once(t, "  return api().then(function(j){ M.items = arr(j.items); M.seen =", "  return api().then(function(j){ try { if (j.heldBills && W._gcHeldBills) W._gcHeldBills.feed(j.heldBills); } catch (e) {}   /* patch HELDBILL */\n    M.items = arr(j.items); M.seen =", 'the possible invoices read')
t = once(t, "  var h = '';\n  if (!open.length) h += '<div style=\"color:#8fa8c4;padding:4px 0\">' + (M.busy || !M.at ? 'Loading…' : 'Nothing to check — the CRM was sure", "  var h = W._gcHeldBills ? W._gcHeldBills.html() : '';   /* patch HELDBILL */\n  if (!open.length) h += '<div style=\"color:#8fa8c4;padding:4px 0\">' + (M.busy || !M.at ? 'Loading…' : 'Nothing to check — the CRM was sure", 'the possible invoices list')
t = once(t, "function paint(){\n  var n = openItems().length;\n  els.forEach(function(w){\n    var d = w.querySelector('[data-im-d]');", "function paint(){\n  var n = openItems().length + (W._gcHeldBills ? W._gcHeldBills.list().length : 0);   /* patch HELDBILL */\n  els.forEach(function(w){\n    var d = w.querySelector('[data-im-d]');", 'its count')
B = '<script id="gc-patch-heldbill">\n' + js + '\n</script>'
m = re.search(r'<script id="gc-patch-heldbill">\n.*?\n</script>', t, re.S)
if m:
    if m.group(0) != B: t = t[:m.start()] + B + t[m.end():]; n += 1
else: i = t.rindex('</script>') + 9; t = t[:i] + '\n' + B + t[i:]; n += 1
if n: wr('index.html', t); print('HELDBILL patched (%d)' % n)
else: print('HELDBILL already patched')
