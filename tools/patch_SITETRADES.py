#!/usr/bin/env python3
"""patch SITETRADES (owner 12/9, on the bid form's "Trades we need priced *" chips: "Shouldn't site work, civil, dirt work etc. be on
here, not just landscaping — clearing trees etc.") — the CRM side. Idempotent (marker "patch SITETRADES"; run twice → already patched).

  The trades themselves live in /trades-core.js (the ONE master list: the bid site's sign-up / My Profile chips, the server's trade-list,
  the CRM Subs "🧰 Trades" filter, the office's trade review). This patch makes the CRM's two bid forms use that same list:
    · 📢 Put on bid portal (patch BIDPOST)  and  ＋ New bid job (patch BIDNEW): "Trades we need priced *" — the master list's chips,
      grouped (Site & civil · Structure · Exterior · Interior · MEP · Specialty & restoration); a job's own typed trades show under
      "On this job"; the old flat list stays only as the fallback when /trades-core.js did not load.
    · window._gcBidPost.trades() (also the bid job's "🔨 Trades we are bidding" picker) → the master list; + tradeGroups(), tradeChips().
    · the trade icons know the new trades.
  A job's saved trades and a sub's typed trades are never rewritten — /trades-core.js maps them on read. No prices anywhere. No navy.
"""
import sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html')
src = open(P, encoding='utf-8').read()

MARK = 'patch SITETRADES'
if MARK in src:
    print('SITETRADES: already patched')
    sys.exit(0)

EDITS = []
def once(a, b, what):
    assert src.count(a) == 1, 'SITETRADES %s: anchor found %d times' % (what, src.count(a))
    EDITS.append((a, b, what))

# ── 📢 Put on bid portal: the list, the groups, the chip HTML ──
once("""function tradeList(){   /* patch PLANREQ-H (owner 11/12: a messy list — "shingle roof", "5 tool", "cmu"…): the CRM's standard trades only (a job's own
     typed trades are added where it is shown) — no longer every word typed on a vendor / sub record */
  var seen = {}, out = [];
  TRADES.forEach(function(t){ t = s(t); var k = low(t); if (!t || seen[k]) return; seen[k] = 1; out.push(t); });
  return out;
}""",
"""/* patch SITETRADES (owner 12/9: "site work, civil, dirt work … clearing trees"): the chips are the ONE master list (/trades-core.js —
   the bid site's sign-up, the server and the CRM Subs filter read the same file), grouped; TRADES above is only the fallback */
function tradeGroups(){
  var T = W._gcTrades;
  try { if (T && T.groups) { var G = arr(T.groups(W._gcTradesVocab || null, 'sub')).map(function(g){ return { id: s(g.id), en: s(g.en), trades: arr(g.trades).map(function(t){ return s(t && t.en); }).filter(Boolean) }; }).filter(function(g){ return g.trades.length; }); if (G.length) return G; } } catch (e) { warn(e); }
  return [{ id: 'all', en: '', trades: TRADES.slice() }];
}
function tradeList(){   /* patch PLANREQ-H (owner 11/12: a messy list — "shingle roof", "5 tool", "cmu"…): the CRM's standard trades only (a job's own
     typed trades are added where it is shown) — no longer every word typed on a vendor / sub record */
  var seen = {}, out = [];
  tradeGroups().forEach(function(g){ g.trades.forEach(function(t){ t = s(t); var k = low(t); if (!t || seen[k]) return; seen[k] = 1; out.push(t); }); });
  return out;
}
/* list = every trade to show (the master list + the job's own); chip(t) → that button's HTML. Grouped; the job's own typed trades under "On this job" */
function tradeChips(list, chip){
  var seen = {}, out = '';
  tradeGroups().forEach(function(g){
    var ts = g.trades.filter(function(t){ var k = low(t); if (seen[k]) return false; seen[k] = 1; return true; });
    if (ts.length) out += '<div class="gctg" data-trade-group="' + esc(g.id) + '">' + (g.en ? '<div class="gctg-h">' + esc(g.en) + '</div>' : '') + '<div class="chips">' + ts.map(chip).join('') + '</div></div>';
  });
  var rest = arr(list).filter(function(t){ t = s(t); if (!t || seen[low(t)]) return false; seen[low(t)] = 1; return true; });
  if (rest.length) out += '<div class="gctg" data-trade-group="job"><div class="gctg-h">On this job</div><div class="chips">' + rest.map(chip).join('') + '</div></div>';
  return out;
}""", 'bidpost tradeList')

once("""    + '<div class="chips" data-bp-trades>' + tl.map(function(t){ return '<button type="button" class="chip' + (UI.trades[t] ? ' on' : '') + '" data-bp="trade" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>'""",
"""    + '<div class="chips gctg-wrap" data-bp-trades>' + tradeChips(tl, function(t){ return '<button type="button" class="chip' + (UI.trades[t] ? ' on' : '') + '" data-bp="trade" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }) + '</div>'   /* patch SITETRADES: grouped */""",
     'bidpost chips')

once("""W._gcBidPost = { ctx: ctxOf, upload: upload, filesUI: function(){ return UI.files.slice(); }, bulk: bulkPost, canBulk: function(){ return isAdmin() || isEst(); }, open: open, close: close, canPost: function(c){ return canPost(ctxOf(c)); }, jobs: jobs, paint: paint, todo: function(){ QA.at = 0; return todoItems(); }, trades: tradeList,""",
"""W._gcBidPost = { ctx: ctxOf, upload: upload, filesUI: function(){ return UI.files.slice(); }, bulk: bulkPost, canBulk: function(){ return isAdmin() || isEst(); }, open: open, close: close, canPost: function(c){ return canPost(ctxOf(c)); }, jobs: jobs, paint: paint, todo: function(){ QA.at = 0; return todoItems(); }, trades: tradeList, tradeGroups: tradeGroups, tradeChips: tradeChips,   /* patch SITETRADES */""",
     'bidpost api')

once("""    + '#gcbp-modal .chips{display:flex;flex-wrap:wrap;gap:6px}""",
"""    + '#gcbp-modal .gctg-wrap{gap:8px}#gcbp-modal .gctg{flex:1 1 100%;min-width:0}#gcbp-modal .gctg-h{font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#6b6787;margin:2px 0 4px}'   /* patch SITETRADES: trade groups */
    + '#gcbp-modal .chips{display:flex;flex-wrap:wrap;gap:6px}""", 'bidpost css')

# ── ＋ New bid job ──
once("""function tradeList(){ var B = BPo(); try { var l = B && B.trades && B.trades(); if (arr(l).length) return l; } catch (e) {} return TRADES0.slice(); }""",
"""function tradeList(){ var B = BPo(); try { var l = B && B.trades && B.trades(); if (arr(l).length) return l; } catch (e) {} return TRADES0.slice(); }
function tradeChips(tl, chip){ var B = BPo(); try { if (B && B.tradeChips) return B.tradeChips(tl, chip); } catch (e) { warn(e); } return tl.map(chip).join(''); }   /* patch SITETRADES: grouped, the master list */""",
     'newbid tradeList')

once("""<div class="chips" data-nb-trades>' + tl.map(function(t){ return '<button type="button" class="chip' + (F.trades[t] ? ' on' : '') + '" data-nb-a="trade" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>'""",
"""<div class="chips gctg-wrap" data-nb-trades>' + tradeChips(tl, function(t){ return '<button type="button" class="chip' + (F.trades[t] ? ' on' : '') + '" data-nb-a="trade" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }) + '</div>'""",
     'newbid chips')

once("""    + '#gcnb .chips{display:flex;flex-wrap:wrap;gap:6px}""",
"""    + '#gcnb .gctg-wrap{gap:8px}#gcnb .gctg{flex:1 1 100%;min-width:0}#gcnb .gctg-h{font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#6b6787;margin:2px 0 4px}'   /* patch SITETRADES: trade groups */
    + '#gcnb .chips{display:flex;flex-wrap:wrap;gap:6px}""", 'newbid css')

# ── the trade icons (the bid job's "Trades we are bidding") ──
once("""var TICON = { Electrical: '⚡', Plumbing: '🚿', HVAC: '❄️', Roofing: '🏠',""",
"""var TICON = { 'Sitework & earthwork': '🚜', 'Clearing & tree removal': '🌲', 'Civil & underground utilities': '🚧', 'Paving & asphalt': '🛣', 'Structural steel & misc. metals': '🏗', 'Glass & storefronts': '🪟', 'Elevators': '🛗', 'Low voltage & data': '🔌', 'Fencing & decks': '🚧',   /* patch SITETRADES */
  Electrical: '⚡', Plumbing: '🚿', HVAC: '❄️', Roofing: '🏠',""", 'ticon')

for a, b, what in EDITS:
    src = src.replace(a, b)
assert MARK in src
open(P, 'w', encoding='utf-8').write(src)
print('SITETRADES: patched (%d edits)' % len(EDITS))
