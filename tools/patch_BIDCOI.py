#!/usr/bin/env python3
"""Idempotent patch BIDCOI: a conflict-of-interest warning on a bid (owner 12/9: "When we get a bid from a GC we work with AND a
direct prime invite (same project), have a conflict-of-interest little warning and show who we bid to, and the GC as the second
bidder, so we can choose. Don't want to step on toes -- and if we do, we want to know who, when, why, and if it was smart or not.").

What it does (index.html only; the code is tools/bidcoi_tail.js, inlined as <script id="gc-patch-bidcoi">):
  1. Leads hub kit: coiRow(l) -> the Leads list's own row facts { role (PRIME / SUB), pk (the project key), bc (the Bid-to cell:
     this lead's GCs + those of the other leads for the same project, sure GCs only -- patches BIDMERGE / BIDGCS) }.
  2. The bid row (list + card): a small "⚠ Conflict of interest" chip when a PRIME bid's project also came from a GC we work with
     (past jobs, past bids, or a GC on our customer list); "⚠ COI · decided" once chosen.
  3. The bid page (drawer, top): the panel -- "We were invited as PRIME by <owner> and as a sub by <GC> (we've done N jobs / $X
     with them)", who we bid to (Prime direct + each GC as another bidder: Bid / Don't bid / Bid to both, nothing chosen by
     default), a required "why"; the decision log; after Won / Lost "Was it smart?" 👍 / 👎 + note + relationship effects.
     A GC's own lead for the same project points to the prime bid, where the decision is kept.
  4. Leads ⋯ menu (Owners): "⚠ Conflicts (N)" -- every conflict, decision and outcome over time.
  5. Owners get an in-CRM To-Do (no text / e-mail) when an estimator chose to bid PRIME against one of our GCs, until an Owner
     marks it "✓ Seen".
Owners, executives and estimators see and choose (roles, never names). The record is l.bidCoi on the CRM lead (decisions,
seen, outcomes -- appended, never cut); nothing goes to the bid site, a GC, an e-mail or a portal.

Usage: python3 tools/patch_BIDCOI.py [index.html]
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_BIDCOI__'
if MARK in src:
    print('BIDCOI: already patched'); sys.exit(0)

def once(s, old, new, tag):
    n = s.count(old)
    assert n == 1, ('BIDCOI anchor count %d != 1 (%s)' % (n, tag), old[:140])
    return s.replace(old, new)

# 1. the hub kit: the row facts the panel needs
A1 = "  me: function(){ return myName() || myEmail(); }, receivedMs: function(l){ return receivedMs(l) || born(l); }, typeOf: typeOf };   /* patch LCLEAN */"
B1 = ("  me: function(){ return myName() || myEmail(); }, receivedMs: function(l){ return receivedMs(l) || born(l); }, typeOf: typeOf,   /* patch LCLEAN */\n"
      "  coiRow: function(l){ var r = lcRow(l); return { role: r.role, pk: r.pk, bc: lcBidCell(l, r, lcGcGroups()) }; } };   /* patch BIDCOI */")
src = once(src, A1, B1, 'kit')

# 2a. the list row chip
A2 = "(W._gcCo && W._gcCo.bothChip ? W._gcCo.bothChip(l) : '') /* patch LEADBOTH */ + ' <span class=\"gcl-srcin\">'"
B2 = "(W._gcCo && W._gcCo.bothChip ? W._gcCo.bothChip(l) : '') /* patch LEADBOTH */ + (W._gcBidCoi ? W._gcBidCoi.chip(l, bc) : '') /* patch BIDCOI */ + ' <span class=\"gcl-srcin\">'"
src = once(src, A2, B2, 'row chip')
# 2b. the card chip
A3 = "(W._gcCo && W._gcCo.bothChip ? W._gcCo.bothChip(l) : '') /* patch LEADBOTH */ + prioChip(l)"
B3 = "(W._gcCo && W._gcCo.bothChip ? W._gcCo.bothChip(l) : '') /* patch LEADBOTH */ + (W._gcBidCoi ? W._gcBidCoi.chip(l) : '') /* patch BIDCOI */ + prioChip(l)"
src = once(src, A3, B3, 'card chip')

# 3. the bid page: the panel at the top
A4 = "  return hd\n    + '<section class=\"gclu-s-status\"><h4>Status</h4>'"
B4 = "  return hd\n    + (W._gcBidCoi ? W._gcBidCoi.panel(l, bc) : '')   /* patch BIDCOI */\n    + '<section class=\"gclu-s-status\"><h4>Status</h4>'"
src = once(src, A4, B4, 'drawer')

# 4. the Leads ⋯ menu (Owners)
A5 = "    + (office ? it('data-gclu-dups', '🧹 Duplicates', 'Records entered twice — merge or archive, 7-day Undo') : '')"
B5 = ("    + (W._gcBidCoi && W._gcBidCoi.isOwner() ? it('data-gcl-bidcoi', '⚠ Conflicts (' + W._gcBidCoi.count() + ')', 'Bids where we are PRIME and one of our GCs invited us too — who chose what, when, why, and was it smart') : '')   /* patch BIDCOI */\n"
      + A5)
src = once(src, A5, B5, 'menu')

# 5. the module, after BIDMERGE's block
A6 = "try { console.log('[GC] One lead per project (patch BIDMERGE) — window._gcBidMerge'); } catch (e) {}\n})();\n</script>\n"
tail = open(os.path.join(here, 'bidcoi_tail.js'), encoding='utf-8').read()
assert '</script' not in tail.lower()
assert MARK in tail
src = once(src, A6, A6 + '<script id="gc-patch-bidcoi">\n' + tail + ('' if tail.endswith('\n') else '\n') + '</script>\n', 'block')

open(path, 'w', encoding='utf-8').write(src)
print('BIDCOI: patched')
