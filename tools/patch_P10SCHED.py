#!/usr/bin/env python3
"""Idempotent patch P10SCHED (owner 12/14): "only priority 10s should be showing on my auto schedule".
   The auto pre-bid / bid-due rows on the owners' schedules (patch PREBIDSCHED: Schedule page, the home dashboard) only for a
   Priority 10 bid. A pre-bid an owner already answered (I'm going / Not going) stays. The server's owner-seat rows (_lib/prebid.js,
   source "prebid", prebidFor ['owner2']) below 10 are hidden too (the server archives them on its next run). Rows a person added,
   and the PM / estimator rows, are never filtered. Usage: python3 tools/patch_P10SCHED.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* P10SCHED v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', n, old[:90])
    src = src.replace(old, new)

# A. helpers: answered? / an owner-seat server row below 10
rep("function split(at){ at = s(at); var m = /^(\\d{4}-\\d{2}-\\d{2})(?:[T ](\\d{2}:\\d{2}))?/.exec(at); return m ? { date: m[1], time: m[2] || '' } : null; }\n",
    "function split(at){ at = s(at); var m = /^(\\d{4}-\\d{2}-\\d{2})(?:[T ](\\d{2}:\\d{2}))?/.exec(at); return m ? { date: m[1], time: m[2] || '' } : null; }\n"
    + MARK + "\n"
    "/* P10SCHED (owner 12/14): \"only priority 10s should be showing on my auto schedule\" — the owners' auto rows are Priority 10 only;\n"
    "   a pre-bid an owner already answered (I'm going / Not going for this meeting time, patch PREBIDGO) stays. */\n"
    "function answeredLead(l, m){ if (!l || !m) return false; var a = (l.preBidGoing && typeof l.preBidGoing === 'object') ? l.preBidGoing.answers : null; if (!a || typeof a !== 'object') return false;\n"
    "  return Object.keys(a).some(function(k){ var x = a[k] || {}; return typeof x.going === 'boolean' && (!s(x.for) || s(x.for) === s(m.at)); }); }\n"
    "/* the server's row for the Owner 2 seat only (not the PM / estimator): shown only when the bid is a 10 (or answered) */\n"
    "function seatOnly(r){ var f = arr(r && r.prebidFor); return f.length > 0 && f.every(function(x){ return x === 'owner2'; }); }\n"
    "function lowSeat(r){ if (!isServerRow(r) || !seatOnly(r)) return false; var k = rowKey(r); if (k in MEMO.ok) return !MEMO.ok[k]; return +r.prebidPrio !== 10; }\n")

# B. a lead's pre-bid row: Priority 10 (or answered) only
rep("  if (m && m.at) {\n    var d = split(m.at);\n    if (d) {\n      var mand = m.mandatory === true;",
    "  MEMO.ok['lead:' + lid] = p === 10 || answeredLead(l, m);   /* P10SCHED */\n"
    "  if (m && m.at && (p === 10 || answeredLead(l, m))) {\n    var d = split(m.at);\n    if (d) {\n      var mand = m.mandatory === true;")

# C. a bid only the server knows: its Priority stamp must be 10
rep("    if (!isServerRow(r) || r.deleted === true || r.archived === true) return;\n    var k = rowKey(r); if (seen[k] || haveLead[k] || closedIds[k]) return; seen[k] = 1;\n",
    "    if (!isServerRow(r) || r.deleted === true || r.archived === true) return;\n    var k = rowKey(r); if (seen[k] || haveLead[k] || closedIds[k]) return;\n"
    "    if (+r.prebidPrio !== 10) return;   /* P10SCHED: owners' schedule — Priority 10 bids only */\n    seen[k] = 1;\n")

# D. memo: the per-bid ok map is rebuilt with the rows; haveLead also for a below-10 lead with a meeting (the server row stays hidden)
rep("var MEMO = { leads: null, sched: null, users: null, at: 0, rows: [], sig: '', ver: 0 };",
    "var MEMO = { leads: null, sched: null, users: null, at: 0, rows: [], sig: '', ver: 0, ok: {} };")
rep("  var out = [], haveLead = {}, closedIds = {};\n  try {\n    leads().forEach(",
    "  var out = [], haveLead = {}, closedIds = {}; MEMO.ok = {};\n  try {\n    leads().forEach(")

# E. mix: the owner-seat server rows below 10 are hidden on every tab
rep("function mix(list, U, who, sched){\n  list = arr(list);\n  if (!show(U, who)) return list;\n  var D = refresh(sched), keys = {};\n",
    "function mix(list, U, who, sched){\n  list = arr(list);\n  try { refresh(sched); list = list.filter(function(r){ return !lowSeat(r); }); } catch (e) { warn(e); }   /* P10SCHED */\n"
    "  if (!show(U, who)) return list;\n  var D = refresh(sched), keys = {};\n")

# F. the tab count: the hidden below-10 owner-seat rows come off it too
rep("    var D = refresh(sched), keys = {}; if (!D.length) return 0;\n    D.forEach(function(r){ keys[r.key] = 1; });\n    var hid = arr(sched).filter(function(r){ return isServerRow(r) && keys[rowKey(r)] && (U === 'all' || r.assignee === who || r.by === who); }).length;\n",
    "    var D = refresh(sched), keys = {};\n    D.forEach(function(r){ keys[r.key] = 1; });\n"
    "    var hid = arr(sched).filter(function(r){ return isServerRow(r) && r.deleted !== true && (keys[rowKey(r)] || lowSeat(r)) && (U === 'all' || r.assignee === who || r.by === who); }).length;   /* P10SCHED */\n")

# G. export lowSeat (the home dashboard's personal schedule uses it)
rep("  mix: mix, extra: extra, cell: cell, rowClick: rowClick, open: open, owners: owners, isOwner: isOwner,\n",
    "  mix: mix, extra: extra, cell: cell, rowClick: rowClick, open: open, owners: owners, isOwner: isOwner,\n"
    "  lowSeat: function(r, sched){ try { if (sched !== undefined) refresh(sched); return lowSeat(r); } catch (e) { return false; } },   /* P10SCHED */\n")

# H. the home dashboard's personal schedule (HOMEDUP): the same rule for the server's owner-seat rows
rep("    if (!x || x.deleted === true || !inR(x)) return false;\n",
    "    if (!x || x.deleted === true || !inR(x)) return false;\n"
    "    try { var P10 = W._gcPrebidSched; if (P10 && P10.lowSeat && P10.lowSeat(x, S0)) return false; } catch (e) {}   /* P10SCHED */\n")

# I. the header note
rep("   · Priority 10 leads: \"Bid due: <job>\" as an FYI line (not a meeting) on both owners' schedules.\n",
    "   · Priority 10 leads: \"Bid due: <job>\" as an FYI line (not a meeting) on both owners' schedules.\n"
    "   · P10SCHED (owner 12/14): the pre-bid rows too are Priority 10 only (an answered pre-bid stays); below 10 they stay on the lead list.\n")

open(path, 'w', encoding='utf-8').write(src)
print('patched P10SCHED')
