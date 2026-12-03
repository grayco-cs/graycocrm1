#!/usr/bin/env python3
"""patch BIDNOTE (owner 12/3: "be able to comment on the bids from here, jordans i want to say, can you please make sure labor is in there
etc, and those should go as notifications on the sub portal and here in the bid portal for the sub").
The CRM side of 💬 Comment / ask the sub: one new script block (window._gcBidNote, tools/bidnote_crm.html) and two one-line hooks —
🏗 Bid portal → 📊 All bids (draw → a thread row under each bid) and the 📨 Sub bids (bids@) list (each e-mail → its thread).
Server: netlify/functions/_lib/bidnote.js (subportal action 'bid-note'). Each anchor is found exactly once; running it again changes nothing."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARK = 'patch BIDNOTE (owner 12/3: "be able to comment on the bids from here'
BLOCK = open(os.path.join(ROOT, 'tools', 'bidnote_crm.html'), encoding='utf-8').read().rstrip('\n') + '\n'
REPL = [
  ("  box.innerHTML = h;\n}\n/* 📋 the scope side by side: every item × every bid, differences on top */",
   "  box.innerHTML = h;\n  try { if (W._gcBidNote && UI.bids) W._gcBidNote.decorateBe(box, UI.bids, UI.jobId, keyOf); } catch (e) {}   /* patch BIDNOTE: 💬 comment / ask the sub under each bid */\n}\n/* 📋 the scope side by side: every item × every bid, differences on top */"),
  ("      + (done.length ? '<details><summary>Handled (' + done.length + ')</summary>' + done.map(row).join('') + '</details>' : ''));\n",
   "      + (done.length ? '<details><summary>Handled (' + done.length + ')</summary>' + done.map(row).join('') + '</details>' : ''));\n"
   "    try { if (W._gcBidNote) W._gcBidNote.decorateSb(el, SB.items); } catch (e) {}   /* patch BIDNOTE: 💬 comment / ask the sub under each e-mailed bid */\n"),
]
ANCHOR_BLOCK = "W._gcBidEst = { open: open, load: load, close: close, group: group, resolve: function(j){"
def main():
    p = os.path.join(ROOT, 'index.html'); src = open(p, encoding='utf-8').read()
    if MARK in src: print('index.html: already patched'); return
    for a, b in REPL:
        c = src.count(a); assert c == 1, 'anchor found %d times: %r' % (c, a[:80])
        src = src.replace(a, b)
    c = src.count(ANCHOR_BLOCK); assert c == 1, 'block anchor found %d times' % c
    i = src.index(ANCHOR_BLOCK); j = src.index('</script>\n', i) + len('</script>\n')
    src = src[:j] + BLOCK + src[j:]
    open(p, 'w', encoding='utf-8').write(src); print('index.html: patched')
main()
