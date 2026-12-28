#!/usr/bin/env python3
"""tools/patch_PICKREAD.py — patch PICKREAD (checker, 12/28): small faults seen while every page was opened as each person. All were there before the 8 picks.
  1. To-Do, the one-time list: "Check again" was white words on a white button (the Office page's style for the same class gave it the white words);
  2. a job opened in the field view on a computer: "Automations" and "Templates" were black words on dark blue;
  3. a PM's "Past-due ranking" stayed at the top of every page he opened after Approvals; now it leaves with that page.
usage: python3 tools/patch_PICKREAD.py   (idempotent: a second run says "already patched"). Test: tools/tests/test_PICKREAD.mjs
3 is also in tools/liennotice_ui.js (word-for-word copy); 1 has no copy."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def edit(name, pairs, more=''):
    p = os.path.join(R, name); t = open(p, encoding='utf-8', newline='').read()
    if 'patch PICKREAD' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_PICKREAD: %s: %d times: %s' % (name, t.count(a), a[:110])); sys.exit(1)
        t = t.replace(a, b)
    if more: i = t.rindex('</script>') + 9; t = t[:i] + '\n' + more + t[i:]
    open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p); print(name + ': patched PICKREAD')
LIEN = [
 ("  if (!D.getElementById('gcln-rank')) ST(function(){ try { mountRank(false); } catch (e) {} }, 300);", "  if (!D.getElementById('gcln-rank')) ST(function(){ try { mountRank(false); } catch (e) {} }, 300); else leave();"),
 ("else if (v === 'approvals' && who()) { load(false); rankSoon(); } }", "else if (v === 'approvals' && who()) { load(false); rankSoon(); } else leave(); }"),
 ("function rankSoon(){", """/* patch PICKREAD: he went on to another page: the ranking goes with the page it belongs to */
function leave(){ ST(function(){ try { var e = D.getElementById('gcln-rank'), a = D.getElementById('gc-apx-mount'); if (e && !invoicesHead() && !(a && a.getClientRects().length)) e.remove(); } catch (x) {} }, 400); }
function rankSoon(){""")]
edit('tools/liennotice_ui.js', LIEN)
edit('index.html', LIEN + [("'#gc-ot .ot-b{flex:0 0 auto;border:1px solid #cbd5e1;background:#fff;", "'#gc-ot .ot-b{flex:0 0 auto;border:1px solid #cbd5e1;background:#fff;color:#0f172a;")],
 '<style id="gc-patch-pickread">/* patch PICKREAD */#_gcJobDash .gcja-bar,#_gcJobDash .gcsp-bar{background:#fff;color:#0f172a;border-radius:10px;padding:8px 12px}#_gcJobDash .gcja-bar span span{color:#475569!important}</style>')
