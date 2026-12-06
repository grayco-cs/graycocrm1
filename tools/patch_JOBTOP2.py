#!/usr/bin/env python3
"""patch JOBTOP2 — the desk job page keeps the owner's JOBTOP layout (owner 11/02: "all this stuff needs to be at top of page.
All other widgets can be under it, but this is the overview, I need to see it up top"): header → summary strip → tab bar →
tab content → "Job tools" (#gc-job-widgets), and the summary strip no longer jumps while the header fills in.

Since JOBTOP, later patches added more to the job header on their own timers, each one arriving made the header taller and
moved the strip down (measured: 58 px → 148 px in the first second, then 134 / 148 as late labels changed):
  · BPHEAD's 📢 Put on bid portal, BPBTNS' ⬆ Upload plan set / 📦 Archive job (they also wrap the button row),
  · NUDGE's 👉 Nudge <PM> line, DATAFULL's 🧾 Data chip.
JOBTOP's dress() runs the header painters the moment React draws the header (before the browser paints): these four now
expose a painter (window._gcBpHeadPaint, _gcBpTopRowPaint, _gcNudgeJobPaint, _gcDfChipPaint) and dress() runs them too.

Also:
  · the CRM first records the open job as { id } only (window._openJobDetail({ id }) from _navToJob): dress() now replaces
    that with the job itself, and DATAFULL's chip finds the job's name by its id — the chip no longer comes and goes.
  · the 📸 Open in GrayCo Photos row (_gcCCLinkRow) lost its inline display:flex ~10 s after a job opened (8 px wider as a
    block, so the title line wrapped and the strip moved): JOBTOP's stylesheet now gives it flex too (an inline display wins).
  · the header's ✉️ E-mail <customer> button: on opening another job it stayed the previous job's ("✉️ E-mail <old
    customer>") for several seconds, because the CRM records the open job after it draws the header — it now reads the job
    JOBTOP's dress() named for this header (window._gcOpenProject), and never leaves another job's button under a header.
  · BULKSIGN's "✍️ Needs signing" / "✍️ Signed" card on the desk job page goes in the Job tools container (first), like
    every other card, instead of between the summary strip and the tab bar. (The GrayCo Field job page is unchanged.)
Keeps tools/bulksign_tail.js, tools/bigplans_block.js and tools/datafull.js in sync (the same anchors, when present).
Idempotent: run it again and nothing changes. Usage: python3 tools/patch_JOBTOP2.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '/* __GC_PATCH_JOBTOP2__ */'

R = [
  # 1. JOBTOP dress(): the newer header painters run with the older ones
  ("  ['_gcYearBarPaint', '_gcWordDocPaint', '_gcCCLinkPaint', '_gcAp3DeskJob', '_gcJobMsgInject', '_gcPhotosDeskBtn'].forEach(function(k){ try { if (typeof W[k] === 'function') W[k](); } catch (e) {} });",
   "  ['_gcYearBarPaint', '_gcWordDocPaint', '_gcCCLinkPaint', '_gcAp3DeskJob', '_gcJobMsgInject', '_gcPhotosDeskBtn', '_gcBpHeadPaint', '_gcBpTopRowPaint', '_gcNudgeJobPaint', '_gcDfChipPaint'].forEach(function(k){ try { if (typeof W[k] === 'function') W[k](); } catch (e) {} });   " + MARK + " + BPHEAD, BPBTNS, NUDGE, DATAFULL", None),
  # 2. BPBTNS (bigplans block): its top-row painter
  ("function topRow(pid){\n",
   "W._gcBpTopRowPaint = function(){ try { var op = W._gcOpenProject; topRow(op && op.id ? String(op.id) : ''); } catch (e) {} };   /* patch JOBTOP2: JOBTOP's dress() runs it when the header first appears */\nfunction topRow(pid){\n", 'bigplans_block.js'),
  # 3. BPHEAD: 📢 Put on bid portal
  ("/* patch BPHEAD */ function paintHead(){",
   "W._gcBpHeadPaint = function(){ try { paintHead(); } catch (e) {} };   /* patch JOBTOP2 */\n/* patch BPHEAD */ function paintHead(){", None),
  # 4. NUDGE: the 👉 Nudge <PM> line under the job header
  ("function paintJob(x){\n  var op = W._gcOpenProject, main = D.querySelector('main');\n  var old = D.querySelectorAll('.gcn-job');",
   "W._gcNudgeJobPaint = function(){ try { paintJob(index()); } catch (e) {} };   /* patch JOBTOP2 */\nfunction paintJob(x){\n  var op = W._gcOpenProject, main = D.querySelector('main');\n  var old = D.querySelectorAll('.gcn-job');", None),
  # 5. DATAFULL: the 🧾 Data chip beside the job name
  ("function mountChip(){\n  var h = headerEl(), cur = D.querySelector('.gc-df-chipw');",
   "W._gcDfChipPaint = function(){ try { mountChip(); } catch (e) {} };   /* patch JOBTOP2 */\nfunction mountChip(){\n  var h = headerEl(), cur = D.querySelector('.gc-df-chipw');", 'datafull.js'),
  # 6. AP3 deskJob: never another job's ✉️ E-mail under this header
  ("    if(!job || h.textContent.trim() !== String(job.name || '').trim()){ if(have && have.getAttribute('data-pid') !== String(job && job.id)) have.remove(); continue; }",
   "    if(!job || h.textContent.trim() !== String(job.name || '').trim()){   /* patch JOBTOP2: the CRM records the open job after it draws the header — JOBTOP's dress() names it in window._gcOpenProject */\n"
   "      var gp = window._gcOpenProject, gid = gp && gp.id ? String(gp.id) : '', gj = gid ? projects().filter(function(p){ return p && String(p.id) === gid; })[0] : null;\n"
   "      if(gj && h.textContent.trim() === String(gj.name || '').trim()) job = gj;\n"
   "      else { if(have) have.remove(); continue; }   /* never another job's ✉️ under this header */\n"
   "    }", None),
  # 7. BULKSIGN: the desk card in the Job tools container (first)
  ("    if (st) put('bks-job', null, st, jobBox(pid, false), pid, false); else { var e1 = D.getElementById('bks-job'); if (e1) e1.remove(); }",
   "    var bkBack = st ? [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^\\s*\\u2190\\s*All Projects\\s*$/.test(x.textContent || ''); })[0] : null, bkBox = bkBack && typeof W._gcJobBox === 'function' ? W._gcJobBox(bkBack) : null;   /* patch JOBTOP2: in Job tools, first — nothing between the summary strip and the tab bar */\n"
   "    if (bkBox) put('bks-job', bkBox, null, jobBox(pid, false), pid, false); else if (st) put('bks-job', null, st, jobBox(pid, false), pid, false); else { var e1 = D.getElementById('bks-job'); if (e1) e1.remove(); }", 'bulksign_tail.js'),  # 8. DATAFULL: the chip's header finder reads the job's name — the CRM first records the open job as { id } only
  ("  var p = W._gcOpenProject; if (!p || !p.id || low(lsGet('grayco_view')) !== 'projects') return null;",
   "  var p = W._gcOpenProject; if (p && p.id && !s(p.name)) p = proj(p.id) || p;   /* patch JOBTOP2: the CRM first records the open job as { id } only */\n  if (!p || !p.id || low(lsGet('grayco_view')) !== 'projects') return null;", 'datafull.js'),
  # 9. JOBTOP dress(): an { id }-only open job becomes the job itself
  ("  try { if (!op || s(op.id) !== id) W._gcOpenProject = p; } catch (e) {}",
   "  try { if (!op || s(op.id) !== id || !s(op.name)) W._gcOpenProject = p; } catch (e) {}   /* patch JOBTOP2: + the { id }-only record the CRM writes first */", None),  # 10. the 📸 Open in GrayCo Photos row keeps its one-line layout when something clears its inline display (it went from
  #     flex to block ~10 s after a job opened: 8 px wider, the title line wrapped, the strip moved 53 px)
  ("    + '.gcfp-shell>.gcfp-body>.gcjt-fsum{order:-3}';",
   "    + '.gcfp-shell>.gcfp-body>.gcjt-fsum{order:-3}'\n    + '#_gcCCLinkRow{display:flex}';   /* patch JOBTOP2: an inline display (none / flex) still wins */", None),
]

def apply(p, items, need_all):
    t = open(p, encoding='utf-8').read()
    if MARK in t or 'patch JOBTOP2' in t:
        return 'already patched'
    n = 0
    for old, new, _ in items:
        c = t.count(old)
        if c != 1:
            if need_all:
                print('JOBTOP2: anchor found %d times in %s: %s' % (c, os.path.basename(p), old[:90])); sys.exit(1)
            continue
        t = t.replace(old, new); n += 1
    if not need_all and n == 0:
        return 'nothing to do'
    open(p, 'w', encoding='utf-8').write(t)
    return 'applied'

t0 = open(path, encoding='utf-8').read()
if MARK in t0:
    print('JOBTOP2: already patched'); sys.exit(0)
r = apply(path, R, True)
# keep the tools/*.js source blocks in sync (only their own anchors)
for fn in sorted(set(x[2] for x in R if x[2])):
    fp = os.path.join(HERE, fn)
    if os.path.exists(fp):
        sub = [x for x in R if x[2] == fn]
        apply(fp, sub, False)
print('JOBTOP2: ' + r)
