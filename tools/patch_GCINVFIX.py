#!/usr/bin/env python3
"""patch GCINVFIX (owner 12/4: Accounting -> Needs a match listed "Sub invoice: GrayCo Construction Services · $375.00 · e-mailed —
it does not say GrayCo owes it"). Those are GrayCo's OWN customer invoices that a PM made and e-mailed to invoices@ from his
@grayco-cs.com address, kept before patch PMINV was live (their stored read still says sub invoice).
  · the server (bid-inbox GET ?moneymail=1 -> _lib/money-mail.js pmRecheck) looks at such stored records again — never the mail
    again, so nothing is doubled — and makes them client invoices with the PMINV job match; a certain job is filed by the CRM as a
    client invoice on that job (patch MONEY's process(), as a new PM invoice); the rest wait in Needs a match.
  · the page (this patch): a record whose vendor is GrayCo and whose sender is a GrayCo person is NEVER a sub invoice or a bill —
    patch SUBINV does not take / place / ask about it, patch MONEY never books it as an expense and lists it in Needs a match as
    "GrayCo invoice to a customer" (picking a job files a client invoice), patch ACCTMATCH's rows say so too.
Edits index.html and tools/acctmatch_tail.js (the source of <script id="gc-patch-acctmatch">). Idempotent (prints "already patched").
Usage: python3 tools/patch_GCINVFIX.py [repo-root]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(here)
P = os.path.join(R, 'index.html')
T = os.path.join(R, 'tools', 'acctmatch_tail.js')
MARK = '/*GCINVFIX*/'

OWN_FN = (
    "/*GCINVFIX*/ /* GrayCo's OWN invoice to a customer (a GrayCo person sent it, GrayCo is the vendor on the paper, or the server's\n"
    "   PMINV read says so) — never a sub invoice or a bill: GrayCo never owes itself */\n"
    "function ownPaper(x){\n"
    "  var si = x && x.si; if (!si || x.kind === 'receipt' || x.kind === 'statement') return false;\n"
    "  if (si.pmSent) return true;\n"
    "  var r = si.read || {}, sb = si.sub || {}, st = function(e){ return /@grayco-cs\\.com$/i.test(s(e)); }, fw = s(x.forwardedBy || si.forwardedBy);\n"
    "  if (!st(si.fromEmail || x.from) || (fw && !st(fw))) return false;\n"
    "  return /gray\\s*co\\b/i.test(s(r.vendor)) && !(num(sb.conf) >= 80 && s(sb.name) && !/gray\\s*co/i.test(s(sb.name)));\n"
    "}\n"
    "W._gcOwnPaper = ownPaper;\n")

HTML = [
    # ── SUBINV: the test, and it never takes / places / asks about GrayCo's own invoice ──
    ("function invIdOf(rec){ return 'INVM-' + s(rec.id).replace(/^MM-/, ''); }",
     "function invIdOf(rec){ return 'INVM-' + s(rec.id).replace(/^MM-/, ''); }\n" + OWN_FN),
    ("  if (!rec || rec.kind !== 'sub_invoice' || !rec.si) return null;",
     "  if (!rec || rec.kind !== 'sub_invoice' || !rec.si) return null;\n  if (ownPaper(rec)) return { skip: 'money' };   /*GCINVFIX: GrayCo's own invoice to a customer — patch MONEY files it */"),
    ("  var rec = S.list.filter(function(x){ return s(x.id) === s(id); })[0]; if (!rec || !rec.si || !o || !o.pid || !proj(o.pid)) return null;",
     "  var rec = S.list.filter(function(x){ return s(x.id) === s(id); })[0]; if (!rec || !rec.si || !o || !o.pid || !proj(o.pid)) return null;\n  if (ownPaper(rec)) return null;   /*GCINVFIX: never a sub invoice */"),
    ("  return S.list.filter(function(x){ return x && x.kind === 'sub_invoice' && x.si && !(S.done[x.id] && S.done[x.id].done)",
     "  return S.list.filter(function(x){ return x && x.kind === 'sub_invoice' && x.si && !ownPaper(x) /*GCINVFIX*/ && !(S.done[x.id] && S.done[x.id].done)"),
    ("W._gcSubInv = { take: take,",
     "W._gcSubInv = { ownPaper: ownPaper, /*GCINVFIX*/ take: take,"),
    # ── MONEY: never an expense; listed (and filed) as a client invoice ──
    ("  S.load = function(list, done){ var r = load.call(this, arr(list).filter(function(x){ return !(x.si && (x.si.payee === 'supplier' || x.si.payee === 'client')); }), done);",
     "  S.load = function(list, done){ var r = load.call(this, arr(list).filter(function(x){ return !(x.si && (x.si.payee === 'supplier' || x.si.payee === 'client')) && !ownOf(x) /*GCINVFIX*/; }), done);"),
    ("  if (SI) arr(SI.list).forEach(function(x){ if (!x.si || x.kind !== 'sub_invoice' || (x.si.payee && x.si.payee !== 'sub') || isDone(x, SI.done) || isDone(x, P.done)) return;",
     "  if (SI) arr(SI.list).forEach(function(x){ if (!x.si || x.kind !== 'sub_invoice' || (x.si.payee && x.si.payee !== 'sub') || ownOf(x) /*GCINVFIX*/ || isDone(x, SI.done) || isDone(x, P.done)) return;"),
    ("    var kind = x.kind === 'receipt' ? 'receipt' : si && si.payee === 'supplier' ? 'supplier' : (x.kind === 'client_invoice' || (si && si.payee === 'client')) ? 'client' : '';",
     "    var own = ownOf(x);   /*GCINVFIX: GrayCo's own invoice to a customer (a PM sent it) */\n"
     "    if (own && arr(crm().invoices).some(function(i){ return i && i.mailId && s(i.mailId) === s(x.id); })) return;   /* already filed from this e-mail */\n"
     "    var kind = own ? 'client' : x.kind === 'receipt' ? 'receipt' : si && si.payee === 'supplier' ? 'supplier' : (x.kind === 'client_invoice' || (si && si.payee === 'client')) ? 'client' : '';"),
    ("    out.push({ k: kind, id: x.id, at: x.at, who: s(si && si.read && si.read.vendor) || x.fromName || x.from, amt: num(si && si.read && si.read.total), what: kind === 'receipt' ? 'Receipt' : kind === 'supplier' ? 'Supplier bill' : 'Client invoice (QuickBooks)',",
     "    out.push({ k: kind, id: x.id, at: x.at, who: (own && (s(si.read && (si.read.customer || si.read.jobAddress)) || 'sent by ' + (s(si.fromName || x.fromName) || s(si.fromEmail || x.from)))) /*GCINVFIX*/ || s(si && si.read && si.read.vendor) || x.fromName || x.from, amt: num(si && si.read && si.read.total), what: own ? 'GrayCo invoice to a customer' : kind === 'receipt' ? 'Receipt' : kind === 'supplier' ? 'Supplier bill' : 'Client invoice (QuickBooks)', own: own,"),
    ("      why: si ? s(si.why) || 'no job matched' : 'not read yet — open it', top: arr(si && si.top), rec: x }); });",
     "      why: own && !si.pmSent ? OWN_WHY /*GCINVFIX*/ : si ? s(si.why) || 'no job matched' : 'not read yet — open it', top: arr(si && si.top), rec: x }); });"),
    ("  if (hasExp(id) || typeof W._setExpenses !== 'function') return null;",
     "  if (hasExp(id) || typeof W._setExpenses !== 'function') return null;\n  if (ownOf(rec)) return null;   /*GCINVFIX: GrayCo's own invoice is never a bill to pay */"),
    ("function isDone(rec, done){ var d = (done || {})[rec.id] || DONE[rec.id]; return !!(d && d.done); }",
     "function isDone(rec, done){ var d = (done || {})[rec.id] || DONE[rec.id]; return !!(d && d.done); }\n"
     "/*GCINVFIX*/ function ownOf(x){ try { return W._gcOwnPaper ? !!W._gcOwnPaper(x) : !!(x && x.si && x.si.pmSent); } catch (e) { return false; } }\n"
     "var OWN_WHY = 'GrayCo\\'s own invoice to a customer (a GrayCo person sent it) — pick its job; it is filed as a client invoice';"),
]

TAIL = [
    # ── ACCTMATCH: the Needs a match rows ──
    ("function key(it){ return s(it.k) + ':' + s(it.id); }",
     "function key(it){ return s(it.k) + ':' + s(it.id); }\n"
     "/*GCINVFIX*/ /* GrayCo's own invoice to a customer (vendor GrayCo, sent by a GrayCo person): never labelled or filed as a sub invoice / bill */\n"
     "function isOwn(it){ try { return !!(it && (it.own || (it.rec && W._gcOwnPaper && W._gcOwnPaper(it.rec)))); } catch (e) { return false; } }\n"
     "function ownView(it){\n"
     "  if (!isOwn(it) || it.what === 'GrayCo invoice to a customer') return it;\n"
     "  var r = (it.rec && it.rec.si && it.rec.si.read) || {};\n"
     "  return Object.assign({}, it, { what: 'GrayCo invoice to a customer', who: s(r.customer || r.jobAddress) || 'sent by ' + (s(it.rec.si.fromName || it.rec.fromName) || s(it.rec.si.fromEmail || it.rec.from)), own: true,\n"
     "    why: 'GrayCo\\'s own invoice to a customer (a GrayCo person sent it) — pick its job; it is filed as a client invoice' });\n"
     "}"),
    ("  var html = L.slice(0, MAXROWS).map(function(it){\n    var k = key(it), sg = sugOf(it), f = it.rec && arr(it.rec.files)[0], sub = it.k === 'subinv';",
     "  var html = L.slice(0, MAXROWS).map(function(it){\n    var k = key(it); it = ownView(it);   /*GCINVFIX*/\n    var sg = sugOf(it), f = it.rec && arr(it.rec.files)[0], sub = it.k === 'subinv' || it.k === 'client' || !!it.own;   /* a job is needed (no Overhead) */"),
    ("  var r = '', name = oh ? 'Overhead' : s(proj(pid).name);\n  try {\n    if (it.k === 'subinv') {",
     "  var r = '', name = oh ? 'Overhead' : s(proj(pid).name), own = isOwn(it);   /*GCINVFIX*/\n  if (own) it = ownView(it);\n  try {\n"
     "    if (own) { if (oh) return { ok: false, error: 'A GrayCo invoice to a customer needs its job.' }; r = W._gcMoney && W._gcMoney.place ? W._gcMoney.place(Object.assign({}, it, { k: 'client' }), pid, false) : ''; }   /*GCINVFIX: a client invoice, never a sub invoice */\n"
     "    else if (it.k === 'subinv') {"),
    ("    say('✓ ' + s(it.what) + ' from ' + s(it.who) + ",
     "    say('✓ ' + s(it.what) + (own ? ' (' + s(it.who) + ')' : ' from ' + s(it.who)) /*GCINVFIX*/ + "),
    ("put on ' + name + (it.k === 'subinv' ? ' — waiting in ✅ Approvals.'",
     "put on ' + name + (own || it.k === 'client' ? ' — a client invoice on the job (▥ Invoices).' /*GCINVFIX*/ : it.k === 'subinv' ? ' — waiting in ✅ Approvals.'"),
]

def apply(path, edits, label):
    src = open(path, encoding='utf-8').read(); src0 = src; n = 0
    for o, nw in edits:
        if nw in src: continue
        c = src.count(o)
        assert c == 1, (label + ': anchor not found exactly once', c, o[:110])
        src = src.replace(o, nw); n += 1
    assert MARK in src
    if src != src0: open(path, 'w', encoding='utf-8').write(src)
    return n

a = apply(P, HTML, 'index.html')
b = apply(P, TAIL, 'index.html (acctmatch block)')
c = apply(T, TAIL, 'tools/acctmatch_tail.js')
if not (a or b or c): print('GCINVFIX already patched')
else: print('GCINVFIX applied (%d changes in index.html, %d in tools/acctmatch_tail.js)' % (a + b, c))
