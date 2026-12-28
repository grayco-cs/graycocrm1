#!/usr/bin/env python3
"""patch SUPERCALM (owner 12/27, pick 6): a superintendent no longer sees "papers to send" and "missing data"; PMs, APMs, the office and the admins
still do. By ROLE (the main role, or the role an admin looks as): Superintendent / Field Supervisor. The paper To-Dos that stood on the
superintendent go to the job's PM (no PM, or the PM is a superintendent: the office). His own certifications, the job's Paperwork list, daily logs
and lead / asbestos site forms stay. Nothing is deleted. Test: tools/tests/test_SUPERCALM.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
SUP = "function superRole(){ try { return /superintendent|field supervisor/i.test(String(W._gcRP && W._gcRP.role && W._gcRP.role() || '')); } catch (e) { return false; } }   /* patch SUPERCALM */"
CAN0 = "function canSee(){ return signedIn() && !off() && (full() || isPm()); }"
CAN1 = "function canSee(){ return signedIn() && !off() && !superRole() && (full() || isPm()); }\n" + SUP
PT0 = "if (!canSee()) return;\n  try { mountHomes(); }"
PT1 = "if (!canSee()) { if (superRole()) [].forEach.call(D.querySelectorAll('.gc-df-chipw,.gc-df-fwrap,.gc-df-banner,[data-card=\"datafull\"]'), function(x){ x.remove(); }); return; }   /* patch SUPERCALM */\n  try { mountHomes(); }"
R = [
 (CAN0, CAN1), (PT0, PT1),
 ("""  var h = '<div class="m" data-ep-top="1" style="margin:6px 0;font-size:13px">' + (L.length ? '<b' + (over""",
  """  var sup = !!(W._gcPapers && W._gcPapers.superRole && W._gcPapers.superRole());   /* patch SUPERCALM: no "papers to send" for a superintendent */
  var h = sup && !lead ? '' : '<div class="m" data-ep-top="1" style="margin:6px 0;font-size:13px">' + (sup ? '' : L.length ? '<b' + (over"""),
 ("function fieldModel(){\n  var out = [], adm = admin(), off = officeRole();",
  SUP + """
/* the PM who sends the job's papers; no PM, or the PM is a superintendent → '' (the office) */
function paperPm(p){ var n = s(p && p.pm), u = arr(W._crm && W._crm.users).filter(function(x){ return x && n && (low(x.name) === low(n) || low(x.email) === low(n)); })[0]; return u && /superintendent|field supervisor/i.test(s(u.role)) ? '' : n; }
function fieldModel(){
  if (superRole()) return [];
  var out = [], adm = admin(), off = officeRole();"""),
 ("assignee: (window._gcPaperTo ? window._gcPaperTo(p) : s(p.pm)) || 'Office' /* patch SUPERPORTAL */, prio: past && req", "assignee: paperPm(p) || 'Office' /* patch SUPERCALM */, prio: past && req"),
 ("assignee: (window._gcPaperTo ? window._gcPaperTo(p) : s(p.pm)) || 'Office' /* patch SUPERPORTAL */, prio: z.d.over", "assignee: s(p.pm) || 'Office' /* patch SUPERCALM */, prio: z.d.over"),
 ("assignee: w.assignee, pmCc: /^EPAHUD_ESC_/.test(id) ? '' : (window._gcPaperCc ? window._gcPaperCc(w.p) : '') /* patch SUPERPORTAL */, prio: w.prio", "assignee: w.assignee, pmCc: '' /* patch SUPERCALM: it is on the PM himself */, prio: w.prio"),
 ("      else if (cur.done || cur.label !== w.label) { cur.label = w.label; cur.note = w.note; cur.prio = w.prio; cur.done = false; cur.updatedAt = now; ch++; } });\n    l.forEach(function(y){ if (y && !y.done && /^EPAHUD_/",
  "      else { if (window._gcPaperTo && low(cur.assignee) !== low(w.assignee) && low(cur.assignee) === low(window._gcPaperTo(w.p))) { cur.assignee = w.assignee; cur.pmCc = ''; cur.updatedAt = now; ch++; }   /* patch SUPERCALM: off the superintendent, on to the PM */\n        if (cur.done || cur.label !== w.label) { cur.label = w.label; cur.note = w.note; cur.prio = w.prio; cur.done = false; cur.updatedAt = now; ch++; } } });\n    l.forEach(function(y){ if (y && !y.done && /^EPAHUD_/"),
 ("function todoDrop(r, pj){\n  if (!r) return false;\n  if (r.src === 'st' && !autoRec(r.rec)) return false;            /* a person's own To-Do stays */",
  "function todoDrop(r, pj){\n  if (!r) return false;\n  if (r.rec && r.rec.kind === 'epahud' && superRole()) return true;   /* patch SUPERCALM */\n  if (r.src === 'st' && !autoRec(r.rec)) return false;            /* a person's own To-Do stays */"),
 ("W._gcPapers = { older: older,", "W._gcPapers = { superRole: superRole, paperPm: paperPm /* patch SUPERCALM */, older: older,"),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('SUPERCALM: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
f = os.path.join(root, 'tools', 'datafull.js'); j = open(f, encoding='utf-8', newline='').read(); k = 0   # the block's own copy
for a, b in ((CAN0, CAN1), (PT0, PT1)):
    if b not in j:
        if j.count(a) != 1: sys.exit('SUPERCALM: datafull.js: ' + a[:60])
        j = j.replace(a, b); k += 1
if k: open(f, 'w', encoding='utf-8', newline='').write(j)
print('SUPERCALM: %d edits' % (n + k) if n + k else 'SUPERCALM: already patched')
