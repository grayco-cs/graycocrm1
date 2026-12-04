#!/usr/bin/env python3
"""patch SUBMERGE (owner 12/4): duplicate subs merged into one record (archived, undoable), portal accounts linked, one papers list for the
CRM and the sub's portal. Idempotent; every anchor must be found exactly once. Usage: python3 tools/patch_SUBMERGE.py [index.html]
The new block is tools/submerge_block.html (inserted before the PORTALSUBS block, after /sub-match.js is loaded)."""
import sys, os
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
BLOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'submerge_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'

EDITS = [
  # 1. the block
  ('<script id="gc-patch-portalsubs">', BLOCK + '<script id="gc-patch-portalsubs">', '<script id="gc-patch-submerge">'),
  # 2. every Subs sync: duplicates folded first (so a portal account finds the one record)
  ("  var at = nowIso(), add = [], upd = {}, cur = crmList(), merged = [];\n",
   "  var at = nowIso(), add = [], upd = {}, cur = crmList(), merged = [];\n"
   "  try { if (W._gcSubMerge && W._gcSubMerge.fold) cur = W._gcSubMerge.fold(cur, why || 'sync'); } catch (e) { warn(e); }   /* patch SUBMERGE: duplicates → one record first */\n",
   "W._gcSubMerge.fold(cur, why || 'sync')"),
  # 3. a portal account whose old SBP record was merged away is not "deleted on purpose"
  ("PR = SM().portalApply(feed, base, { tomb: tomb, decisions: decOf(), at: at });",
   "PR = SM().portalApply(feed, base, { tomb: function(id){ return tomb(id) && !(W._gcSubMerge && W._gcSubMerge.isMerged(id)); }, decisions: decOf(), at: at });   /* patch SUBMERGE: a merged id is not a deleted one */",
   "W._gcSubMerge.isMerged(id)"),
  # 4. "🔗 Same sub?" → Merge on our own portal record: archived (undoable), not deleted
  ("    if (it.kind === 'dup') {   /* our own \"Bid portal\" record → into the CRM sub; ours goes (deleted on purpose, so never back) */\n",
   "    if (it.kind === 'dup' && W._gcSubMerge && W._gcSubMerge.mergePair) { var smr = W._gcSubMerge.mergePair(s(recId), s(x.sbp), 'Same sub? → Merge'); if (smr && !smr.error) return { merged: s(rec.name) }; }   /* patch SUBMERGE: archived + undoable, never purged */\n"
   "    if (it.kind === 'dup') {   /* our own \"Bid portal\" record → into the CRM sub; ours goes (deleted on purpose, so never back) */\n",
   "W._gcSubMerge.mergePair(s(recId), s(x.sbp)"),
  # 5. the old everything-sweep no longer merges subs / vendors (it dropped a copy the sync put straight back: the two took turns forever)
  ("      if(L.key==='leads') continue;   /* patch LEADFLAP-5",
   "      if((L.key==='subs'||L.key==='vendors') && window._gcSubMerge) continue;   /* patch SUBMERGE: subs are merged by gc-patch-submerge (archived, undoable) — this sweep's removal came straight back from the cloud */\n"
   "      if(L.key==='leads') continue;   /* patch LEADFLAP-5",
   "patch SUBMERGE: subs are merged by gc-patch-submerge"),
  # 6. the sub's page: merged-from note + Undo, possible duplicates, the one papers list
  ('null/* patch PORTALSUBS: the portal account + its papers */,',
   'null/* patch PORTALSUBS: the portal account + its papers */,window._gcSubMerge?e.jsx("div",{"data-gcsm-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubMerge.detailHtml(w)}}):null/* patch SUBMERGE: merged from · undo · one papers list */,',
   '"data-gcsm-host":String(w.id||"")'),
  # 7. the Subs tab: "Possible duplicate — Merge / Not the same" cards
  ('children:"📄 Import PDF"})]}),',
   'children:"📄 Import PDF"})]}),window._gcSubMerge?e.jsx("div",{"data-gcsm-host":"cards",dangerouslySetInnerHTML:{__html:window._gcSubMerge.cardsHtml()}}):null/* patch SUBMERGE */,',
   '"data-gcsm-host":"cards"'),
]
n = 0
for old, new, mark in EDITS:
    if mark in src:
        assert src.count(mark) >= 1
        continue
    c = src.count(old)
    assert c == 1, ('anchor count != 1', old[:70], c)
    src = src.replace(old, new); n += 1
open(path, 'w', encoding='utf-8').write(src)
print('SUBMERGE: %d edit(s) applied' % n)
