#!/usr/bin/env python3
"""patch CLOSEPHONE (24 Dec): the PM's phone, Punch & closeout: the closeout card itself (pmcloseout.js) for the job's PM, an admin or the office. First on a
finished job, last on one still going. It was only on the desk's job page. Same block in tools/pmfield2_tail.js. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__))
R = [
 ("  /* ☐ Punch & closeout */\n  punch: function(p){\n    var pid = s(p.id),", """  /* ☐ Punch & closeout */
  punch: function(p){
    /* patch CLOSEPHONE: the closeout card; only who may close the job out (its PM, an admin, the office) — it names money */
    var CO = W._gcPmCloseout, mayCo = false; try { var cm = CO && CO.me(); mayCo = !!cm && (cm.admin || cm.office || CO.core.closerPm(cm, p)); } catch (e) {}
    var co = mayCo ? '<div class="gc-pj-sec">Close out the job</div><span class="gc-pj-co" data-pmco-pid="' + esc(p.id) + '" style="display:block"></span>' : '', coUp = finished(p) || +p.pct >= 100;
    var pid = s(p.id),"""),
 ("    return frame('☐ Punch & closeout', p.name, h, btn('punchadd',", "    return frame('☐ Punch & closeout', p.name, coUp ? co + h : h + co, btn('punchadd',"),
 ("    '.gc-pj-sm.pri{background:#2563eb;color:#fff;border-color:#2563eb}',\n", """    '.gc-pj-sm.pri{background:#2563eb;color:#fff;border-color:#2563eb}',
    '.gc-pj-co [data-pmco-card],.gc-pj-co [data-pmco-card] div,.gc-pj-co [data-pmco-card] li{font-size:14px!important;line-height:1.45}.gc-pj-co [data-pmco-banner]{font-size:16px!important}.gc-pj-co [data-pmco-paidnote]{font-size:13px!important;color:#4b5563!important}.gc-pj-co [data-pmco-list],.gc-pj-co [data-pmco-papers]{columns:1!important}.gc-pj-co [data-pmco]{min-height:48px;flex:1 1 100%;font-size:16px!important}',   /* patch CLOSEPHONE */
"""),
]
def go(p):
    t = open(p, encoding='utf-8', newline='').read(); n = 0
    old = 'CO.core.isJobPm(cm, p)'   # an earlier build of this patch: by name only, now also by role
    if old in t: t = t.replace(old, 'CO.core.closerPm(cm, p)'); n += 1
    for a, b in R:
        if b in t: continue
        if t.count(a) != 1: sys.exit('CLOSEPHONE: %d of %s in %s' % (t.count(a), a[:70], os.path.basename(p)))
        t = t.replace(a, b); n += 1
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    return n
n = go(os.path.join(os.path.dirname(T), 'index.html')) + go(os.path.join(T, 'pmfield2_tail.js'))
print('CLOSEPHONE patched (%d)' % n if n else 'CLOSEPHONE already patched')
