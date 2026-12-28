#!/usr/bin/env python3
"""patch SCANTOP — Leads: a new lead nobody has yet is near the top when the page opens (owner 12/28: "is the lead scan working cuz i
dont have many new jobs in here"). The page opens on priority (LEADPRIO); a new bid from the scan has no priority, so it was after every
lead with one, past the first 60 rows.
  · the opening order: priority 8 to 10 first as before, then the new leads nobody has yet (LEADSEE's own rule, the first 3 days), the newest
    first, then everything else as before. Every other order a person picks stays the same.
  · a bid shows where it came from next to its address ("· from Sample County Schools"), on the computer and on the phone.

  python3 tools/patch_SCANTOP.py [index.html]     (a second run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
t = open(p, encoding='utf-8').read()
if 'patch SCANTOP' in t: print('already patched'); sys.exit(0)
E = [
 ("  if (FRESH && k === 'due') rows.forEach(function(x){ x.fr = FRESH(x.l) ? 1 : 0; });",
  "  if (FRESH && (k === 'due' || k === 'prio')) rows.forEach(function(x){ x.fr = FRESH(x.l) ? 1 : 0; });\n"
  "  var TOP = !!FRESH && k === 'prio' && dir < 0, T3 = Date.now() - 72 * 36e5, band = function(x){ return (x.r.k.prio || 0) >= 8 ? 2 : x.fr && Date.parse(x.l.inboxAt || x.l.receivedAt || x.l.createdAt || 0) > T3 ? 1 : 0; };   /* patch SCANTOP: priority 8-10, then the new leads nobody has yet (newest first), then the rest */"),
 ("    if (FRESH && k === 'due' && (a.fr || b.fr)) {",
  "    if (TOP) { var ba = band(a), bb = band(b); if (ba !== bb) return bb - ba; }\n    if (FRESH && (k === 'due' || (TOP && ba === 1)) && (a.fr || b.fr)) {"),
 ("(r.addr ? '<div class=\"gcl-addr\" title=\"' + r.addr + '\">' + r.addr + (r.d != null ? ' <span class=\"gclu-mi\">· ' + miTxt(r.d) + '</span>' : '') + '</div>' : '')",
  "(r.addr || lcFrom(l) ? '<div class=\"gcl-addr\" title=\"' + r.addr + lcFrom(l) + '\">' + r.addr + (r.d != null ? ' <span class=\"gclu-mi\">· ' + miTxt(r.d) + '</span>' : '') + lcFrom(l) + '</div>' : '')"),
 ("function lcRowHtml(l, r, bc, del, now){",
  "function lcFrom(l){ var x = chanOf(l) === 'bids' ? s(l.source || l.leadSource) : ''; return x && !/^(other|unknown|lead inbox)$/i.test(x) ? (l.address || l.city ? ' · ' : '') + 'from ' + esc(x.slice(0, 80)) : ''; }   /* patch SCANTOP: the bid site it came from */\nfunction lcRowHtml(l, r, bc, del, now){"),
]
for a, b in E:
    if t.count(a) != 1: print('STOP: found', t.count(a), 'times:', a[:90]); sys.exit(1)
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8').write(t); print('patched')
