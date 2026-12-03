#!/usr/bin/env python3
"""Idempotent patch MAILQUOTE (owner 12/3): "also be able to read basic emails quote when they just type things in like this" — and the
live Belltower "Bids received" fix ("none of these are right": GrayCo's own bid request listed as a bid, a PDF-only bid at $0, a staff
forward credited to the wrong company with another job's amount).
- 📨 Sub bids (EST4 list): the e-mail's breakdown (lines + scope, total stated / summed / from the file, basis "per building", counts,
  exclusions, alternates, bidder from the signature), "❓ check amount", ✎ Fix amount / basis / trade (logged), 📄 Read the file;
  GrayCo's own mail says "not a sub bid" and has no "Put on bid job →".
- 📊 All bids (BIDEST): the amount cell shows the basis and that row's lines; ➕ Add to estimate / 🏆 Award: the estimate line names
  the e-mail's lines and the basis (bidRef.mail) — labels + amounts only.
Runtime: tools/mailquote_tail.js (appended). Server: netlify/functions/_lib/mailquote.js, _lib/emailbidread.js, bid-inbox.js, bid-hub.js,
subportal.js. Console: window._gcMq"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_MAILQUOTE__'
if MARK in t: print('MAILQUOTE: already patched'); sys.exit(0)
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('MAILQUOTE anchor', n, old[:100]); t = t.replace(old, new)

# 1. 📨 Sub bids: the breakdown; GrayCo's own mail has no job picker
once("+ '<div class=\"acts\">' + pick + (x.status !== 'handled'",
     "+ (W._gcMqRow ? W._gcMqRow(x) : '') /* patch MAILQUOTE */ + '<div class=\"acts\">' + (x.own ? '' : pick) + (x.status !== 'handled'")
# 2. 📊 All bids: the amount cell
once("+ '<td class=\"num\">' + money(b.amount) + (b.partial",
     "+ '<td class=\"num\">' + (b.amount == null && b.quote ? '' : money(b.amount)) + (W._gcMqCell && b.source === 'email' ? W._gcMqCell(b) : '') /* patch MAILQUOTE */ + (b.partial")
# 3. ➕ Add to estimate / 🏆 Award: the line names the e-mail's lines and the basis
once("desc: (s(b.trade) || 'Subcontract') + ' — subcontractor bid', cost:",
     "desc: (s(b.trade) || 'Subcontract') + ' — subcontractor bid' + (W._gcMqDesc && b.source === 'email' ? W._gcMqDesc(b) : '') /* patch MAILQUOTE */, cost:")
once("amount: b.amount == null ? null : num(b.amount), scope: short(b.scope, 220),",
     "amount: b.amount == null ? null : num(b.amount), mail: W._gcMqRef && b.source === 'email' ? W._gcMqRef(b) : undefined /* patch MAILQUOTE */, scope: short(b.scope, 220),")

tail = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mailquote_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and MARK in tail
t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('MAILQUOTE: patched')
