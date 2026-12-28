#!/usr/bin/env python3
"""tools/patch_FIVENUM.py — patch FIVENUM (owner 12/27, scorecard answer 8): the five numbers first each morning for the admins and the office
(tools/fivenum_tail.js, word for word). The company Dashboard's nine old tiles, which the tabs under them show again, are not drawn where
the five stand; a PM's own Dashboard keeps its tiles. The tabs drop the two boxes the five already show (Owed to us, Due this week).
usage: python3 tools/patch_FIVENUM.py   (idempotent: a second run says "already patched")."""
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H); M = 'patch FIVENUM'
def rd(p): return open(os.path.join(R, p), encoding='utf-8', newline='').read()
def go(name, pairs, tail=''):
    t = rd(name)
    if M in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_FIVENUM: %s has a place %d times (want 1): %s' % (name, t.count(a), a[:150].replace('\n', ' / '))); sys.exit(1)
        t = t.replace(a, b)
    if tail:
        i = t.rindex('</script>') + len('</script>'); t = t[:i] + '\n<script id="gc-patch-fivenum">\n' + tail.rstrip('\n') + '\n</script>' + t[i:]
    P = os.path.join(R, name); open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched FIVENUM')
GRID = 'e.jsx("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:8,marginBottom:14},children:[{l:(function(){var b=window._gcJobBuckets?'
HEAD = 'return e.jsxs("div",{children:[e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14},children:[e.jsxs("div",{children:[e.jsx("h1",{style:{fontSize:18,fontWeight:700,margin:0},children:H?'
HR = 'e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:8},children:[e.jsx("select",{value:_yr,'
ACCT = r'''/* patch FIVENUM: the Dashboard's five numbers are these pages' own totals (nothing here writes) */
function losing(p, r){ if(!p || !/^(active|approved|on_hold)$/.test(low(p.status))) return false; var full = r.contract>0 ? r.contract : r.billedAll; return full>0 && r.costs>full+0.004; }
function monthR(){ return presetRange('month'); }
window._gcFiveAcct = function(again){
  RULES.bind(); var ar=computeAR(), o=null, j=computeJobs({from:'',to:''},{pm:''}), rev=pnlRows(monthR(),{basis:'cash'}).rev;
  if(EXTRA.loadedAt) o=computeOut(); else if(!EXTRA.loading) loadExtras().then(function(){ if(again && EXTRA.loadedAt) again(); });   /* cards and payroll are read from this device first */
  return { owed:{ total:ar.totals.all, n:ar.rows.length }, collected:{ total:sum(rev), n:rev.length }, losing:{ n:j.rows.filter(function(r){ return r.losing; }).length },
    bills: o ? { total:r2(o.totals.late+o.totals.thisFri), late:o.totals.late, n:o.all.filter(function(x){ return x.when==='late'||x.when==='thisFri'; }).length } : null };
};
window._gcFiveOpen = function(k){
  if(!seesCompany()) return;
  if(k==='collected') return drill('Collected this month', pnlRows(monthR(),{basis:'cash'}).rev.map(revDrill));
  V.pmView=''; V.filter.bucket=''; if(k==='losing'){ V.jobsPeriod='all'; V.filter.jobs='losing'; }
  window._gcAcctOpen(k==='owed'?'k_in':k==='bills'?'k_out':'k_jobs');
};
'''
DV = [
  ("    if (!grid || !tabs().length) {", "    try { if (W._gcFive) W._gcFive.paint(); } catch (e5) {}   /* patch FIVENUM: the five numbers above look again with the tabs */\n    if (!grid || !tabs().length) {"),
  ("function host(){\n  var main = D.querySelector('#root main'); if (!main) return null;\n", "function host(){\n  var main = D.querySelector('#root main'); if (!main) return null;\n  var five = D.getElementById('gc-five'); if (five && main.contains(five)) return five;   /* patch FIVENUM */\n"),
  ("function fmt(c){ return ", "function fmt(c){ var M5 = W._gcDashMoney; if (c.fmt !== 'count' && M5 && M5.ready && !M5.ready()) return 'loading…';   /* patch FIVENUM: never $0.00 while the first pull is on its way */\n  return "),
  ("amt: r2(num(i.amt != null ? i.amt : i.amount)), pid: i.pid, due: day(i.dueDate || i.due) };", "amt: r2((function(q){ return q && q.part ? q.left : num(i.amt != null ? i.amt : i.amount); })(W._gcPartPaid && W._gcPartPaid(i))) /* patch FIVENUM: what is left of a part-paid bill, as on Accounting */, pid: i.pid, due: day(i.dueDate || i.due) };"),
  ("['confirm', 'Costs to confirm']];", "['confirm', 'Costs to confirm'], ['year', 'This year']];   /* patch FIVENUM: + the year, which stood in the old tiles (the office sees spent and profit, owner 12/9) */"),
  ("      if (tab === 'myyear') out.cards.push({ key: kp, label: 'Margin' + sfx,", "      if (tab === 'myyear' || tab === 'year') out.cards.push({ key: kp, label: 'Margin' + sfx,"),
  ("  if (ST.open && !R.lists[ST.open]) ST.open = '';\n  return '<div class=\"dv-tabs\"", "  if (W._gcFive && W._gcFive.shown()) R.cards = R.cards.filter(function(c){ return !/^(owed|aging:all|bills:week)$/.test(c.key); });   /* patch FIVENUM: shown once, in the five above */\n  if (ST.open && !R.lists[ST.open]) ST.open = '';\n  return '<div class=\"dv-tabs\""),
]
go('index.html', [
  (GRID, 'window._gcFive&&window._gcFive.on(y,H)?e.jsx("div",{id:"gc-five",ref:window._gcFive.ref},"gc-five")/* patch FIVENUM */:' + GRID),
  (HEAD, HEAD.replace('alignItems:"center",marginBottom:14}', 'alignItems:"center",flexWrap:"wrap",gap:8,marginBottom:14}')),
  (HR, HR.replace('alignItems:"center",gap:8}', 'alignItems:"center",flexWrap:"wrap",gap:8}').replace('e.jsx("select"', '!(window._gcFive&&window._gcFive.on(y,H))/* the tabs have their own year */&&e.jsx("select"')),
  ("/* patch CASHFLOW: the forecast screen (cashflow-ui.js) reads through these", ACCT + "/* patch CASHFLOW: the forecast screen (cashflow-ui.js) reads through these"),
  ("  rows.forEach(function(r){ t.billed+=r.billed; t.collected+=r.collected;", "  rows.forEach(function(r){ r.losing=losing(P[r.pid], r); t.billed+=r.billed; t.collected+=r.collected;"),
  ("    if(f==='problems' && !r.flags.length) return false;\n", "    if(f==='problems' && !r.flags.length) return false;\n    if(f==='losing' && !r.losing) return false;   /* patch FIVENUM: an open job whose costs are over its contract with change orders */\n"),
  ("['problems','Problem jobs only'],", "['problems','Problem jobs only'],['losing','Losing money'],"),
  ("  syncUI();   /* patch HOT2: whose view (and View as) */\n", "  syncUI();   /* patch HOT2: whose view (and View as) */\n  if (W.__GC_D7_WANT__) { var d7w = Date.now() - W.__GC_D7_WANT__ < 20000; W.__GC_D7_WANT__ = 0; if (d7w) { clearFilters(); UI.d7 = true; UI.v = 'list'; } }   /* patch FIVENUM: come from \"Bids due\": a fresh visit starts with no filter, so it is set here */\n"),
  ("picker: openPicker, canAssign: canAssignAll,", "bidsDue: function(){ return model().cnt.d7; }, showBidsDue: function(){ clearFilters(); UI.d7 = true; UI.v = 'list'; saveUI(); W.__GC_D7_WANT__ = Date.now(); if (W._setView) W._setView('leads'); redraw(); later(function(){ var b = D.querySelector('#gc-leads-tabs [data-gc-tab=\"leads\"]'), w = D.getElementById('gc-leads-tabs'); if (b && w && w.getAttribute('data-tab') !== 'leads') b.click(); redraw(); }, 400); },   /* patch FIVENUM: the page's own \"Due in 7 days\" box */\n  picker: openPicker, canAssign: canAssignAll,"),
  *DV], rd('tools/fivenum_tail.js'))
go('tools/dashviews.js', DV)
