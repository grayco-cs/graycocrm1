#!/usr/bin/env python3
# patch SUPPLIERS (owner 12/9): "How can we make sure our Home Depot, Lowe's, Farrell, Sherwin — all our supplier accounts — info is current,
# our balances office and admin can see, and everything double checks with invoices, our data, receipts, POs, and shows inconsistencies,
# fixes them … make them start emailing to the invoices email" + "make sure the scanner understands charge account or paid with cash or
# credit card" + "be able to match charge receipts to jobs and actual spent receipts".
#
#  0. <script id="gc-patch-suppliers"> = netlify/functions/_lib/suppliers.js (window._gcSuppliers): accounts, supplier mail tags, how a
#     ticket was paid (tender), and the three-way double check. Placed before gc-patch-matchok (pure; reads window._gcMatchOk at run time).
#  1. the 💳 receipt reader (Log Expense photo): the AI also returns the ticket's tender lines / ticket # / PO as printed; the CRM decides
#     charge / card (type + last 4) / cash / check / unknown with window._gcSuppliers.tender (never guessed) and keeps it on the expense
#     (paidWith, cardType, cardLast4) — shown on the reader's card.
#  2. an e-mailed receipt / supplier bill booked as an expense keeps the mail's tender (rec.sup → paidWith) and the supplier account.
#  3. tools/suppliers_tail.js: the 🏪 Supplier accounts page (Accounting's top bar; owners / admins + the office).
# Every anchor must occur exactly once.  usage: python3 tools/patch_SUPPLIERS.py [index.html]   (idempotent: "already patched" on a rerun)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_SUPPLIERS__'
src = open(INDEX, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
LIB = rd('netlify/functions/_lib/suppliers.js').rstrip('\n')
TAIL = rd('tools/suppliers_tail.js').rstrip('\n')
assert '</script' not in LIB.lower()

def rep(a, b):
    global src
    n = src.count(a); assert n == 1, ('anchor count', n, a[:120]); src = src.replace(a, b)

# ── 0. the rule ──
OPEN = '<script id="gc-patch-matchok">\n'
rep(OPEN, '<script id="gc-patch-suppliers">\n' + LIB + '\n</script>\n' + OPEN)

# ── 1. the 💳 receipt reader: the tender lines as printed → charge / card …1234 / cash / check / unknown ──
rep('"lineItems":[{"name":"item","price":number,"qty":number}]}. Use null for anything not printed; never guess.',
    '"lineItems":[{"name":"item","price":number,"qty":number}],"tenderLines":"the payment / tender lines exactly as printed (e.g. VISA XXXX1234 45.10, CASH 50.00 CHANGE 4.90, HOUSE CHARGE 763.86, ON ACCOUNT, CHECK # 1043)","ticketNo":"invoice / ticket / transaction # as printed","po":"Cust PO# / PO / job name as printed","receivedBy":"Recv\\\'d by / picked up by as printed"}. Use null for anything not printed; never guess.')
rep("      RCPT = { vendor: vendor, total: total, tax: tax, date: date, file: file.name, at: Date.now() };",
    """      RCPT = { vendor: vendor, total: total, tax: tax, date: date, file: file.name, at: Date.now() };
      /* patch SUPPLIERS: how it was paid, from the tender lines as printed (charge account / card …1234 / cash / check; unknown = never guessed) */
      try { if (W._gcSuppliers) { RCPT.tender = W._gcSuppliers.tender([s(o.tenderLines), s(o.paidWith)].join('\\n')); RCPT.ticketNo = s(o.ticketNo).slice(0, 40); RCPT.po = s(o.po).replace(/^[.\\-\\s]+$/, '').slice(0, 60); RCPT.receivedBy = s(o.receivedBy).slice(0, 60); } } catch (e) {}""")
rep("""        '<div style="font-size:12px;color:#9fb3c8;margin-top:2px">Job: ' + esc(p ? p.name : '— pick one above —')""",
    """        (RCPT.tender ? '<div style="font-size:12.5px;margin-top:2px;color:' + (RCPT.tender.paidWith === 'unknown' ? '#fbbf24' : '#e2e8f0') + '" data-gc-tender>' + (RCPT.tender.paidWith === 'unknown' ? '❔ Paid how? Not on the receipt — the office will ask' : (RCPT.tender.paidWith === 'charge' ? '🧾 Charge account — owed to ' + esc(vendor || 'the supplier') : '✅ Paid: ' + esc(RCPT.tender.label))) + '</div>' : '') +
        '<div style="font-size:12px;color:#9fb3c8;margin-top:2px">Job: ' + esc(p ? p.name : '— pick one above —')""")
rep("Object.assign({}, x, { tax: r.tax, aiRead: true, aiVendor: r.vendor, updatedAt: nowIso() })",
    "Object.assign({}, x, { tax: r.tax, aiRead: true, aiVendor: r.vendor, updatedAt: nowIso() }, r.tender ? { paidWith: r.tender.paidWith, cardType: r.tender.card || undefined, cardLast4: r.tender.last4 || undefined } : {}, r.ticketNo && !x.invNum ? { invNum: r.ticketNo } : {}, r.po && !x.po ? { po: r.po } : {}, r.receivedBy ? { receivedBy: r.receivedBy } : {})")

# ── 2. an e-mailed receipt / supplier bill → the expense keeps how it was paid ──
rep("  if (!(e.amt > 0)) return null;\n  W._setExpenses(function(prev){ var l = Array.isArray(prev) ? prev : []; return l.some(function(x){ return s(x.id) === id; }) ? l : [e].concat(l); });",
    """  if (!(e.amt > 0)) return null;
  try { var _sp = rec.sup; if (_sp && _sp.acct) { e.supAcct = _sp.acct; if (_sp.paidWith && _sp.paidWith !== 'unknown') { e.paidWith = _sp.paidWith; if (_sp.tender && _sp.tender.last4) { e.cardType = _sp.tender.card; e.cardLast4 = _sp.tender.last4; } } else if (rec.kind === 'receipt') e.paidWith = 'unknown'; if (_sp.receivedBy) e.receivedBy = _sp.receivedBy; if (_sp.subCategory && !e.subCategory) e.subCategory = _sp.subCategory; } } catch (er) {}   /* patch SUPPLIERS */
  W._setExpenses(function(prev){ var l = Array.isArray(prev) ? prev : []; return l.some(function(x){ return s(x.id) === id; }) ? l : [e].concat(l); });""")

# ── 3. the page (after the last script) ──
i = src.rfind('</script>'); assert i > 0; i += len('</script>')
src = src[:i] + '\n' + TAIL + src[i:]
assert MARK in src
open(INDEX, 'w', encoding='utf-8').write(src)
print('patched SUPPLIERS')
