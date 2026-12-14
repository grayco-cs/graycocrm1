#!/usr/bin/env python3
"""patch CARDSRC (owner 12/14: "how did we create these?" — the Approvals invoice e-mail cards).
Every Approvals card gets a "Made by" line; hold words (HOLD / HOLD UNTIL … / DO NOT SEND / SEND AFTER <date>) in an invoice's notes or a
file name turn Approve & send off (a person taps Release hold, or the date passes) and keep the card out of bulk approve.
The code is in cardsrc-core.js + cardsrc.js; this only wires index.html. Idempotent: a second run prints "already patched"."""
import sys, pathlib
P = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'index.html')
t = P.read_text(encoding='utf-8')
MARK = '<!-- patch CARDSRC -->'
if MARK in t:
    print('already patched'); sys.exit(0)
EDITS = [
  ('<script src="opendoc.js" defer></script>   <!-- patch OPENDOC: template library in the staff palette; the viewer\'s Back -->\n',
   '<script src="opendoc.js" defer></script>   <!-- patch OPENDOC: template library in the staff palette; the viewer\'s Back -->\n'
   '<script src="cardsrc-core.js"></script><script src="cardsrc.js"></script>   ' + MARK + ' Made by on every approval card; hold words stop Approve &amp; send -->\n'),
  ("    + (r.job ? '<div class=\"apx-j\">🏗 ' + esc(r.job) + '</div>' : '')\n    + (r.src === 'queue' && W._gcApprSay",
   "    + (r.job ? '<div class=\"apx-j\">🏗 ' + esc(r.job) + '</div>' : '')\n    + (W._gcCardSrc ? W._gcCardSrc.rowHtml(r) : '')   /* patch CARDSRC: On hold banner + Made by */\n    + (r.src === 'queue' && W._gcApprSay"),
  ("  if (r.approve && adBlock(r)) h += '<button type=\"button\" class=\"apx-b go\" disabled",
   "  if (r.approve && W._gcCardSrc && W._gcCardSrc.held(r)) h += W._gcCardSrc.btnHtml(r);   /* patch CARDSRC: on hold — Approve & send is off */\n  else if (r.approve && adBlock(r)) h += '<button type=\"button\" class=\"apx-b go\" disabled"),
  ("function afTick(r){ return !!(r && r.mine && r.approve && (r.approve.mode || afAsg(r)) && !PEND[r.key] && !DONE[r.key]); }",
   "function afTick(r){ return !!(r && r.mine && r.approve && (r.approve.mode || afAsg(r)) && !PEND[r.key] && !DONE[r.key]) && !(W._gcCardSrc && W._gcCardSrc.held(r)); }   /* patch CARDSRC: a card on hold is never bulk-approved */"),
  ("  if (!r || !r.approve || PEND[r.key] || DONE[r.key]) return false;\n  if (adBlock(r)) {",
   "  if (!r || !r.approve || PEND[r.key] || DONE[r.key]) return false;\n  if (W._gcCardSrc && W._gcCardSrc.held(r)) { toast('⛔ On hold — Approve & send is off (Release hold, or wait for the date).'); return false; }   /* patch CARDSRC */\n  if (adBlock(r)) {"),
  ("function routine(){ return mine().filter(function(x){ return x && ROUTINE[x.kind] && x.status === 'waiting'; }); }",
   "function routine(){ return mine().filter(function(x){ return x && ROUTINE[x.kind] && x.status === 'waiting' && !(W._gcCardSrc && W._gcCardSrc.held({ key: 'ap2:' + s(x.id), src: 'queue', id: s(x.id) })); }); }   /* patch CARDSRC: held cards stay out of Approve all routine */"),
]
for old, new in EDITS:
    n = t.count(old)
    if n != 1:
        print('anchor not found exactly once (%d): %r' % (n, old[:90])); sys.exit(1)
    t = t.replace(old, new)
P.write_text(t, encoding='utf-8')
print('patched', P)
