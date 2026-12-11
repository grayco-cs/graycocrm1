#!/usr/bin/env python3
"""Idempotent patch BIDFULL (owner 12/11): "I don't want to have to look up any information from these bids. All info that is
given I should have in my system when we get the lead, all of it."
  The server side is netlify/functions/_lib/bidfull.js (what an invitation gives: fields, dates, requirements, every attachment and
  public document link, PDF words, the original e-mail, later e-mails as history) + _lib/bidfit.js (the 🎯 fit score) with small
  hooks in bid-inbox.js. This script changes index.html only:
  1. gc_kv "gc_bid_fit_profile" is admin-written (patch SEC2's list; docs/bidfit.sql for the database).
  2. The Lead Inbox import: the invitation's details (bidFull) → the lead; plan-site links (BuildingConnected, PlanHub, Bonfire,
     Ion Wave, OpenGov, Central Bidding, plan rooms …) out of the shared lead for every role (Admins open them from the panel).
  3. 📋 Bid info in the Lead Inbox detail (+ the Leads drawer and the bid job's Details, painted by the block).
  4. 📐 Bids: sorted by the 🎯 fit score, then the due date (list and board); the score chip on the rows and cards.
  5. The block: bidfit.js (window._gcBidFitCore) + tools/bidfull_block.js (window._gcBidFull, ⚙ Admin settings → 🎯 Bid fit profile).
No pop-ups, no new cloud timers, never a person's name.
Usage: python3 tools/patch_BIDFULL.py [index.html]"""
import os, sys, json, subprocess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_BIDFULL__'
if MARK in t:
    print('BIDFULL: already patched'); sys.exit(0)
for need in ('__GC_PATCH_ROLEADMIN__', 'W._gcPreBid = ', 'W._gcAdmAddSection = function', 'patch LEADKEEP'):
    assert need in t, 'BIDFULL needs ' + need

def once(old, new):
    global t
    c = t.count(old); assert c == 1, ('BIDFULL anchor', c, old[:120]); t = t.replace(old, new)

# 1. the profile key is admin-written (the page never sends a non-admin's write of it)
once("'gc_reassign_log', 'gc_roles'];   /* + patch PMG, + patch ROLEADMIN */",
     "'gc_reassign_log', 'gc_roles', 'gc_bid_fit_profile'];   /* + patch PMG, + patch ROLEADMIN, + patch BIDFULL */")

# 2. the Lead Inbox import
once("  try { if (window._gcLeadKeep) window._gcLeadKeep.apply(l); } catch (e) {}",
     "  try { if (window._gcLeadKeep) window._gcLeadKeep.apply(l); } catch (e) {}\n"
     "  try { if (window._gcBidFull) window._gcBidFull.fromItem(l, it, prev); } catch (e) {}   /* patch BIDFULL: the invitation's details → the lead; plan-site links out (Admins open them from 📋 Bid info) */")

# 3. 📋 Bid info in the Lead Inbox detail
once("    + (!rs && window._gcBidMerge ? window._gcBidMerge.paneHtml(l) : '')   /* patch BIDMERGE */",
     "    + (!rs && window._gcBidMerge ? window._gcBidMerge.paneHtml(l) : '')   /* patch BIDMERGE */\n"
     "    + (!rs && window._gcBidFull ? window._gcBidFull.paneHtml(l) : '')   /* patch BIDFULL: 📋 Bid info */")

# 4. 📐 Bids: the fit score, then the due date; the chip
once("  rows.sort(function(a, b){ if (FRESH && k === 'due' && (a.fr || b.fr)) {",
     "  rows.sort(function(a, b){ if (k === 'due' && (UI.preset === 'bids' || UI.k === 'bids') && W._gcBidFull) { var fz = W._gcBidFull.cmp(a.l, b.l); if (fz) return dir < 0 ? -fz : fz; }   /* patch BIDFULL: 🎯 fit, then due */\n"
     "    if (FRESH && k === 'due' && (a.fr || b.fr)) {")
once("else if (UI.preset === 'bids') cs.sort(function(a, b){ return receivedMs(b) - receivedMs(a); });",
     "else if (UI.preset === 'bids') cs.sort(function(a, b){ return (W._gcBidFull ? W._gcBidFull.cmp(a, b) : 0) || receivedMs(b) - receivedMs(a); });   /* patch BIDFULL: 🎯 fit, then due */")
old_key = "  key += '|nc' + (W._gcLeadWatchCore ? 1 : 0);   /* patch NCFIX */\n  if (MD.key === key && MD.v) return MD.v;"
once(old_key, "  key += '|nc' + (W._gcLeadWatchCore ? 1 : 0);   /* patch NCFIX */\n  key += '|bf' + (W._gcBidFull ? W._gcBidFull.ver() : 0);   /* patch BIDFULL: a saved 🎯 profile re-sorts */\n  if (MD.key === key && MD.v) return MD.v;")
once("(W._gcPreBid ? W._gcPreBid.chip(l) : '') /* patch PREBID */ + ' <span class=\"gcl-srcin\">'",
     "(W._gcPreBid ? W._gcPreBid.chip(l) : '') /* patch PREBID */ + (W._gcBidFull ? W._gcBidFull.chip(l) : '') /* patch BIDFULL */ + ' <span class=\"gcl-srcin\">'")
once("prioChip(l) + dueChip(l) + speedChip(l)",
     "prioChip(l) + dueChip(l) + (W._gcBidFull ? W._gcBidFull.chip(l) : '') /* patch BIDFULL */ + speedChip(l)")

# 4b. owner 12/11: only Admins get into the plan sites from the CRM — the Leads → 📐 Plan rooms button, the open-site links,
#     and the wording (Office / PMs / estimators ask an admin; plan files already downloaded stay visible)
ADM = "(W._gcBidFull && W._gcBidFull.isAdmin())"
once("function paintLeads(){\n  var hub = D.getElementById('gc-leads-hub'), top = hub && hub.getClientRects().length ? hub.querySelector('.gclu-top') : null;\n  if (!top) return;",
     "function paintLeads(){\n  if (!" + ADM + ") { var ob = D.querySelector('[data-gcppl-leads]'), op = D.getElementById('gcppl-leads'); if (ob) ob.remove(); if (op) op.remove(); LEADS.open = false; return; }   /* patch BIDFULL: the Admin role only */\n  var hub = D.getElementById('gc-leads-hub'), top = hub && hub.getClientRects().length ? hub.querySelector('.gclu-top') : null;\n  if (!top) return;")
OPEN_OLD = "if (t.hasAttribute('data-ppopen-url')) { var u = t.getAttribute('data-ppopen-url'); if (/^https:\\/\\//.test(u)) W.open(u, '_blank', 'noopener'); return; }"
OPEN_NEW = "if (t.hasAttribute('data-ppopen-url')) { if (!" + ADM + ") { try { if (W._gcSys && W._gcSys.toast) W._gcSys.toast('🔐 Ask an admin — only an Admin opens the plan sites from the CRM.'); } catch (e) {} return; }   /* patch BIDFULL */ var u = t.getAttribute('data-ppopen-url'); if (/^https:\\/\\//.test(u)) W.open(u, '_blank', 'noopener'); return; }"
c = t.count(OPEN_OLD); assert c == 2, ('BIDFULL open links', c); t = t.replace(OPEN_OLD, OPEN_NEW)
c = t.count('📐 Ask the office to add it'); assert c == 4, ('BIDFULL ask wording', c); t = t.replace('📐 Ask the office to add it', '📐 Ask an admin to add it')
once('<span class="mut">The office / Owners get a To-Do.</span>', '<span class="mut">An admin adds it — this sends the plan-room To-Do.</span>')

# 5. the score (one copy with the server) + the runtime; the plan-site list word for word from the server's module
core = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'bidfit.js'), encoding='utf-8').read().rstrip('\n')
blk = open(os.path.join(ROOT, 'tools', 'bidfull_block.js'), encoding='utf-8').read().rstrip('\n')
sites = subprocess.check_output(['node', '-e', "const B=require(process.argv[1]);process.stdout.write(JSON.stringify(B.SITES.map(x=>({re:x[0].source,fl:x[0].flags,name:x[1]}))))",
                                 os.path.join(ROOT, 'netlify', 'functions', '_lib', 'bidfull.js')]).decode('utf-8')
assert json.loads(sites) and '/*SITES*/[]/*SITES*/' in blk
blk = blk.replace('/*SITES*/[]/*SITES*/', sites)
assert '</script' not in core.lower() and '</script' not in blk.lower() and MARK in blk and MARK not in core
t = t.rstrip('\n') + '\n<script id="gc-patch-bidfull">\n/* ── bidfit.js (begin) ── */\n' + core + '\n/* ── bidfit.js (end) ── */\n' + blk + '\n</script>\n'
assert t.count('<script id="gc-patch-bidfull">') == 1
open(p, 'w', encoding='utf-8').write(t)
print('BIDFULL: patched')
