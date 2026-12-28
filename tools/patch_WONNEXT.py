#!/usr/bin/env python3
"""patch WONNEXT (night test 12/28): after 🏆 Won on a lead nothing said what comes next: "＋ Make it a project" was two folds down, and "Opening it" / "Open" left
the lead's drawer lying over the job (on a phone the job could not be seen at all). Now a won lead shows ◫ Open the job (or ＋ Make it a project) at its top,
and opening the job closes the drawer.   index.html only.   python3 tools/patch_WONNEXT.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
P = [("  if (wonJob(x) || x.hasAttribute('data-gcw-box')) return '';", "  if (x.classList.contains('gcl-wonnext') /* patch WONNEXT: always in sight */ || wonJob(x) || x.hasAttribute('data-gcw-box')) return '';"),
     ("""  return hd
    + (W._gcClaimWay ? W._gcClaimWay.leadBox(l) : '')""",
      """  return hd + wonNext(l)
    + (W._gcClaimWay ? W._gcClaimWay.leadBox(l) : '')"""),
     ("/* patch DRAWERTOP2: a window opened from the drawer",
      """/* patch WONNEXT: a won lead shows its next step */
function wonNext(l){
  if (stageOf(l) !== 'Won') return ''; var id = s(l.pid || l.projectId || l.convertedTo), j = null;
  try { j = arr(W._crm && W._crm.projects).filter(function(p){ return p && p.id && (id ? s(p.id) === id : s(p.leadId) === s(l.id)) && !/archiv/i.test(s(p.status)); })[0] || null; } catch (e) {}
  return '<div class="row gcl-wonnext" style="order:1;padding:10px 16px 0">' + (j ? '<button type="button" class="b pri" data-lw-jobopen="' + esc(j.id) + '">◫ Open the job</button>' : '<button type="button" class="b pri" data-d="convert">＋ Make it a project</button>') + '</div>';
}
/* patch DRAWERTOP2: a window opened from the drawer"""),
     ("function openJobId(pid){\n", "function openJobId(pid){\n  try { if (D.getElementById('gcl-drawer') && W._gcLeadsHub && W._gcLeadsHub.close) W._gcLeadsHub.close(); } catch (e) {}   /* patch WONNEXT: the job, not the lead lying over it */\n")]
C = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'leadpage_block.js')   # the block's copy
c = open(C, encoding='utf-8').read()
if 'patch WONNEXT' not in c and c.count(P[0][0]) == 1: open(C, 'w', encoding='utf-8').write(c.replace(*P[0])); print('patched the copy')
s = open(F, encoding='utf-8').read()
if 'patch WONNEXT' in s: print('already patched'); sys.exit()
for a, b in P:
    if s.count(a) != 1: sys.exit('WONNEXT: found ' + str(s.count(a)) + ' times: ' + a[:70])
    s = s.replace(a, b)
open(F, 'w', encoding='utf-8').write(s); print('patched')
