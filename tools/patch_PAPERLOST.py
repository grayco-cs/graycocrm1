#!/usr/bin/env python3
"""patch PAPERLOST (owner 12/14, Field home "Needs you · 📑 papers to send (suggested)": "Some of these jobs are lost they shouldnt be
suggested"). A job counts as lost for 📑 papers when the job itself or the lead it came from says Lost / No bid / not bidding — not
only when the job's status word says so. A lead reopened since (stage back to a live stage) is live again. Also: the row's 📤 Send
button was navy (no navy in staff UI) → the CRM's blue. Idempotent."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(ROOT, 'index.html'); t = open(p, encoding='utf-8').read(); n = 0
OLD = "function live(p){ return !!p && !p.deleted && !p.archived && !GONE.test(s(p.status)) && !(older(p) && FINISHED.test(s(p.status))); }"
NEW = ("/* patch PAPERLOST: lost on the job or on its lead (Lost / No bid / not bidding) — a lead reopened to a live stage is live again */\n"
  "var LOSTW = /^(lost|no.?bid|not.?bidding|declined|dead|cancel)/i;\n"
  "function leadLost(p){ var id = s(p.leadId || p.fromLeadId); if (!id) return false; var L = null;\n"
  "  try { L = arr(W.__gcLeadsLive).concat(arr(W._crm && W._crm.leads)).find(function(l){ return l && s(l.id) === id; }) || null; } catch (e) { L = null; }\n"
  "  if (!L) return false; var st = s(L.stage);\n"
  "  if (/^won|^signed|^active|^contract/i.test(st) || (st && !LOSTW.test(st) && (s(L.reopenedAt) || arr(L.reopenHistory).length))) return false;   /* won, or reopened (↺ Reopen) → live */\n"
  "  return LOSTW.test(st) || LOSTW.test(s(L.bidStatus)) || LOSTW.test(s(L.status)) || L.notBidding === true || L.noBid === true; }\n"
  "function jobLost(p){ return LOSTW.test(s(p.bidStatus)) || LOSTW.test(s(p.outcome)) || LOSTW.test(s(p.stage)) || (!!s(p.lostAt) && !s(p.reopenedAt) && !s(p.signedAt) && !s(p.wonAt)) || leadLost(p); }\n"
  "function live(p){ return !!p && !p.deleted && !p.archived && !GONE.test(s(p.status)) && !(older(p) && FINISHED.test(s(p.status))) && !jobLost(p); }")
if 'patch PAPERLOST' not in t:
    if t.count(OLD) != 1: sys.exit('live() anchor not found once')
    t = t.replace(OLD, NEW); n += 1
NAVY = 'data-ep-fa="send" style="min-height:44px;border-radius:10px;border:0;background:#241968;'
BLUE = 'data-ep-fa="send" style="min-height:44px;border-radius:10px;border:0;background:#2563eb;'
open(p, 'w', encoding='utf-8').write(t)
for f in ('index.html', 'tools/epahud_tail.js'):
    q = os.path.join(ROOT, f); u = open(q, encoding='utf-8').read()
    if NAVY in u: open(q, 'w', encoding='utf-8').write(u.replace(NAVY, BLUE)); n += 1
print('patched %d' % n)
