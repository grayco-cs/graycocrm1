#!/usr/bin/env python3
"""patch GOODBAD (owner 12/28: "Have to find a way for the PM or whoever calls to follow up with good lead or bad lead so we can qualify it"):
👍 Good · 👎 Bad · 📵 No answer on every customer lead nobody answered (row, lead page, New lead card, phone home, To-Do), one chip "Waiting for an
answer (n)" for admins and the office. The code is in leadflow.js (window._gcLeadFlow.answer …). Idempotent."""
import sys, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(root, f), encoding='utf-8', newline='').read()
def wr(f, t): open(os.path.join(root, f), 'w', encoding='utf-8', newline='').write(t)
t = rd('index.html')
if '/* patch GOODBAD */' in t: print('GOODBAD already patched'); sys.exit(0)
if '/* patch LEADISJOB */' not in t: sys.exit('GOODBAD: run tools/patch_LEADISJOB.py first')
P0 = "'Out of area', 'Price shopping only'];"; P1 = "'Out of area', 'Price shopping only', 'Already hired someone'];"
R = [
 ("(W._gcClaimWay ? W._gcClaimWay.leadRow(l) : '') /* patch CLAIMWAY */ + '</td>'", "(W._gcClaimWay ? W._gcClaimWay.leadRow(l) : '') /* patch CLAIMWAY */ + (W._gcLeadFlow && W._gcLeadFlow.rowAns ? W._gcLeadFlow.rowAns(l) : '') /* patch GOODBAD */ + '</td>'"),
 ("W._gcLeadFlow.sig(l) + (prjL(l) ? '|J' : '') : '',", "W._gcLeadFlow.sig(l) + (prjL(l) ? '|J' : '') + '|' + (W._gcLeadFlow.sigA ? W._gcLeadFlow.sigA(l) : '') : '',"),
 ("arch: false, prj: false, ch: '' };", "arch: false, prj: false, wa: false, ch: '' };"),
 ("|| UI.arch || UI.prj); }\nfunction clearFilters()", "|| UI.arch || UI.prj || UI.wa); }\nfunction clearFilters()"),
 ("'imp', 'arch', 'prj', 'pb'].forEach(", "'imp', 'arch', 'prj', 'wa', 'pb'].forEach("),
 ("UI.prj, prjV(), UI.preset,", "UI.prj, UI.wa, prjV(), UI.preset,"),
 ("  if (UI.nc && (contacted(l) || closed(l) || !ncNeeds(l))) return false;", "  if (UI.wa && !(W._gcLeadFlow && W._gcLeadFlow.open(l))) return false;   /* GOODBAD */\n  if (UI.nc && (contacted(l) || closed(l) || !ncNeeds(l))) return false;"),
 ("  var cnt = { un: 0, d7: 0, nc: 0 };", "  var cnt = { un: 0, d7: 0, nc: 0, wa: 0 };"),
 ("if (!contacted(l) && ncNeeds(l)) cnt.nc++; });", "if (!contacted(l) && ncNeeds(l)) cnt.nc++; if (W._gcLeadFlow && W._gcLeadFlow.open(l)) cnt.wa++; });"),
 ("<b>' + c.nc + '</b><span>Not contacted</span></button>'", "<b>' + c.nc + '</b><span>Not contacted</span></button>'\n      + (W._gcLeadFlow && W._gcLeadFlow.isOffice() && (c.wa || UI.wa) ? '<button type=\"button\" class=\"gclu-cnt' + (UI.wa ? ' on' : '') + '\" data-gclu-cnt=\"wa\" aria-pressed=\"' + !!UI.wa + '\" title=\"Customer leads nobody marked Good or Bad yet\"><b>' + c.wa + '</b><span>Waiting for an answer</span></button>' : '')   /* GOODBAD */"),
 ("i === 'gc-lsa-dispute' || (i === 'gc-call-rec'", "i === 'gc-lsa-dispute' || i === 'gc-lf-ans' /* GOODBAD */ || (i === 'gc-call-rec'"),
 ("    + (it.act && (it.act.f || tot) ? '<button type=\"button\" class=\"td2-act\" data-td2=\"act\">'", "    + (it.lfAns && window._gcLeadFlow && window._gcLeadFlow.todoBtns ? window._gcLeadFlow.todoBtns(it) : '')   /* GOODBAD */\n    + (it.act && (it.act.f || tot) ? '<button type=\"button\" class=\"td2-act\" data-td2=\"act\">'"),
 ("W._gcLeadScope = { of: function(){ return myScope(); },", "W._gcLeadScope = { auto: function(l){ return !!l && pmFam() && autoGiven(l); } /* GOODBAD */, of: function(){ return myScope(); },"),
 (P0, P1),
]
# newer live code (r376+, TODOCLEAR) has another To-Do row: the three answers go in front of its Open button
_o = "    + (it.act && (it.act.f || tot) ? '<button type=\"button\" class=\"td2-act\" data-td2=\"act\">'"; _n = "    + '<button type=\"button\" class=\"td2-act\" data-td2=\"open\" data-l=\"'"
if t.count(_o) == 0 and t.count(_n) == 1: R = [(_n, b.replace(a, _n)) if a == _o else (a, b) for a, b in R]
# r378 (LEADVET): the mark of the first text stands in the same cell; the three answers go after it
_c = "(W._gcClaimWay ? W._gcClaimWay.leadRow(l) : '') /* patch CLAIMWAY */"; _v = _c + " + (W._gcLeadVet ? W._gcLeadVet.mark(l) : '') /* patch LEADVET */"
if t.count(_v) == 1: R = [(a.replace(_c, _v), b.replace(_c, _v)) if a.startswith(_c) else (a, b) for a, b in R]
bad = ['%d of: %s' % (t.count(a), a[:130]) for a, b in R if t.count(a) != 1]
b = rd('tools/badwhy_tail.js')
if b.count(P0) != 1 and P1 not in b: bad.append('tools/badwhy_tail.js')
if bad: sys.exit('GOODBAD:\n' + '\n'.join(bad))
for a, c in R: t = t.replace(a, c)
t = t.replace('<!-- patch ESTOFF, LEADISJOB: leadflow.js,', '<!-- /* patch GOODBAD */ patch ESTOFF, LEADISJOB, GOODBAD: leadflow.js,')
if '/* patch GOODBAD */' not in t: sys.exit('GOODBAD: no mark')
wr('index.html', t); wr('tools/badwhy_tail.js', b.replace(P0, P1)); print('GOODBAD patched (%d)' % len(R))
