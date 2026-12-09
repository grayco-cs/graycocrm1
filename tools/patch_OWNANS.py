"""patch OWNANS — the Owner's answers of 12/9, the CRM page's part (index.html).

 1. Portal passwords: a password staff set on a bid-site account is ALWAYS changed at the first sign-in (no "ask them" checkbox
    any more; sub-accounts.js sets the flag). The customer portal / bid site steps are in portal.html, portal-access.js and
    subportal-app (not this file).
 3. Framing: (a) a TALL wall (over the standard 10 ft — the calculator's default height, the rate book's "10ft walls") is priced at
    1.5 × the wall labor rate ($/LF of wall), in the calculator, the zones and Quick Build; (b) the 3-5/8" 20ga metal STUD default is
    $0.65/LF (was $0.625; the track stays $0.625), and a stud size no longer picks up a TRACK price from the rate book (or back).
 4. Payday: a payday on a weekend or a bank holiday is paid the last business day BEFORE it (Fri Jan 1 2027 → Thu Dec 31; Fri Dec 25
    2026 → Thu Dec 24); the approve / auto-draft step is the business day before the pay date, so it moves a day earlier too.
    window._gcPayDay (the same rules as netlify/functions/_lib/paydate.js), _gcPayDateAdjust, _gcPayApprove; the weekly pay
    periods, the commission window, the next payroll date, the ADP export dates, the cash-flow payroll estimate, the Thursday
    auto-draft, the dashboard's "payroll review" banner, the To-Do line and the handbook follow it.
 5. "Spent" (the company's job costs) on the Dashboard is for OWNERS only — by role (the Dashboard's role(): 'owner'; never by
    name; an executive, the office, PMs and everyone else do not see it). Profit / Margin next to it are Collected − Spent, so
    they go with it. Also the money boxes above the Dashboard tabs (Job Costs · Gross Profit · Gross Margin), Accounting's
    "Job costs" box and the Payments dashboard's "Total Spent" / "Profit" boxes.
Run: python3 tools/patch_OWNANS.py   (idempotent: a second run prints "already patched")
"""
import re, base64, sys, os
P = 'index.html'; src = open(P).read()
MARK = '/*OWNANS*/'
if MARK in src: print('already patched'); sys.exit(0)
def rep(a, b, n=1):
    global src
    c = src.count(a); assert c == n, (a[:100], c); src = src.replace(a, b)

# ═══ 1. staff-set bid-site password: always "pick your own" ═══
rep("""<input type="checkbox" data-sa-must checked> Ask them to pick their own password at their next sign-in</label>""",
    """<span data-sa-must-note>🔒</span> They must pick their own password at their next sign-in (owner rule — always)</label>""")
rep("""var must = !!(m.querySelector('[data-sa-must]') || {}).checked;""",
    """var must = true;   """ + MARK + """ /* a password staff set is always changed at the first sign-in (owner 12/9) */""")

# ═══ 3. framing ═══
# (b) the 3-5/8" 20ga metal stud default $0.65 (track unchanged)
rep("""{key:'3-5/8 20ga', label:'3-5/8" 20ga metal stud', defaultCost:0.625,""",
    """{key:'3-5/8 20ga', label:'3-5/8" 20ga metal stud', defaultCost:0.65 /*OWNANS: owner 12/9 (was 0.625)*/,""")
rep("""  {v:'0.625',l:'3-5/8" 20ga ($0.625/LF)',sel:true},""", """  {v:'0.65',l:'3-5/8" 20ga ($0.65/LF)',sel:true},   /* OWNANS: owner 12/9 (was $0.625) */""")
rep("""buildMetalOpts(/metal stud/i, FR_METAL_STUDS, 0.625)""", """buildMetalOpts(/metal stud/i, FR_METAL_STUDS, 0.65)""")
rep("""else if(type==='metal')studSel.value='0.625';""",
    """else if(type==='metal'){ var _o20=Array.from(studSel.options).find(function(o){ return /3-5\\/8"?\\s*20ga/i.test(o.text); }); studSel.value=_o20?_o20.value:'0.65'; }   /* OWNANS: the 3-5/8" 20ga stud, whatever its price */""")
# the GrayCo default price list the CRM loads into the rate book (EUBANKS_PRICES): the same stud, same price
rep("""  {desc:'Metal stud 3-5/8 20ga',cost:0.625,unit:'per LF',cat:'Framing',type:'material',date:'2026-06-19',supplier:'GrayCo Internal Rate',notes:'$0.625/LF'},""",
    """  {desc:'Metal stud 3-5/8 20ga',cost:0.65,unit:'per LF',cat:'Framing',type:'material',date:'2026-06-19',supplier:'GrayCo Internal Rate',notes:'$0.65/LF (owner 12/9; was $0.625)'},""")
# a stud spec never takes a TRACK row's price, and a track spec never a STUD row's (the stud default was coming from "Metal track 3-5/8" 20ga")
rep("""  function findRate(specs, spec){""", """  function findRate(specs, spec){
    const _isTrack=/track/i.test(spec.label||'');   /* OWNANS */""")
rep("""      for(const pat of spec.patterns){
        if(pat.test(r.desc)){
          if(!best || (r.date||'') > (best.date||'')) best = r;""", """      if(_isTrack ? (/\\bstud/i.test(r.desc)&&!/track/i.test(r.desc)) : /track/i.test(r.desc)) return;   /* OWNANS */
      for(const pat of spec.patterns){
        if(pat.test(r.desc)){
          if(!best || (r.date||'') > (best.date||'')) best = r;""")
# a rate-book name such as '3-5/8" 20ga Metal Stud per LF' reads as its size ('3-5/8" 20ga') on the lines
rep(""".replace(/\\s*—\\s*\\$.*$/,'')""", """.replace(/\\s*—\\s*\\$.*$/,'').replace(/\\s*(metal\\s+)?(studs?|track)\\s+per\\s+LF\\s*$/i,'')/*OWNANS*/""")
# a zone saved before (3-5/8" 20ga stud at $0.625) keeps its size label
rep("""function _frSizeFromCost(list,cost){ var o=(list||[]).find(function(x){ return x.v!=='0'&&Math.abs(parseFloat(x.v)-cost)<0.0005; });""",
    """function _frSizeFromCost(list,cost){ var o=(list||[]).find(function(x){ return x.v!=='0'&&Math.abs(parseFloat(x.v)-cost)<0.0005; });
  if(!o&&list===FR_METAL_STUDS&&Math.abs(cost-0.625)<0.0005) o=FR_METAL_STUDS.find(function(x){ return /3-5\\/8" 20ga/.test(x.l); });   /* OWNANS: the old $0.625 price of the same stud */""")
# the builder's form (base64): the stud pull-down's default
m = re.search(r"var _estHTML=decodeURIComponent\(escape\(atob\('([A-Za-z0-9+/=]+)'\)\)\);", src); assert m
h = base64.b64decode(m.group(1)).decode('utf-8')
a = '<option value="0.625" selected>3-5/8" 20ga ($0.625/LF)</option>'; assert h.count(a) == 1, h.count(a)
h = h.replace(a, '<option value="0.65" selected>3-5/8" 20ga ($0.65/LF)</option>')
a = '<input id="fr-ht" type="number" min="0" step="0.5" value="10" oninput="calcFr()">'; assert h.count(a) == 1
h = h.replace(a, a + '<div style="font-size:10px;color:var(--text2)">Over 10 ft = tall wall: labor × 1.5</div>')
src = src[:m.start(1)] + base64.b64encode(h.encode('utf-8')).decode() + src[m.end(1):]
# (a) tall walls: 1.5 × the wall labor rate
rep("""function _frCanSetWallRate(){""", """/* OWNANS (owner 12/9): a TALL wall — over the standard 10 ft (the calculator's default height; the rate book's "10ft walls") —
   is priced at 1.5 × the wall labor rate ($ per LF of wall). Only the $/LF-of-wall labor; material is by its own LF. */
var FR_STD_HT=10, FR_TALL_X=1.5;
function _frTallX(ht){ var h=parseFloat(ht); return (isFinite(h)&&h>FR_STD_HT)?FR_TALL_X:1; }
function _frTallNote(ht){ return _frTallX(ht)>1?(' × '+FR_TALL_X+' tall wall (over '+FR_STD_HT+'ft)'):''; }
function _frCanSetWallRate(){""")
rep("""    else if(o==='wall'){ const rr=ur>0?ur:_frWallRate(); cost=lf*rr; desc=`Framing labor  --  ${fmtN(lf)} LF of wall @ ${ht}ft`; note=`$${rr.toFixed(2)}/LF of wall`; }""",
    """    else if(o==='wall'){ const rr=ur>0?ur:_frWallRate(); cost=lf*rr*_frTallX(ht); desc=`Framing labor  --  ${fmtN(lf)} LF of wall @ ${ht}ft`; note=`$${rr.toFixed(2)}/LF of wall`+_frTallNote(ht); }   /* OWNANS: tall wall × 1.5 */""")
rep("""const wr=_frWallRate(); cost=lf*wr; desc=`Framing labor  --  ${fmtN(lf)} LF of wall @ ${ht}ft`; note=`$${wr.toFixed(2)}/LF of wall (no Floor SF entered for $${rr.toFixed(2)}/floor SF)`;""",
    """const wr=_frWallRate(); cost=lf*wr*_frTallX(ht); desc=`Framing labor  --  ${fmtN(lf)} LF of wall @ ${ht}ft`; note=`$${wr.toFixed(2)}/LF of wall${_frTallNote(ht)} (no Floor SF entered for $${rr.toFixed(2)}/floor SF)`;""")
rep("""    else labor = (z.lf||0)*rate; // 'wall'""", """    else { labor = (z.lf||0)*rate*_frTallX(z.ht||10); tallX=_frTallX(z.ht||10); } // 'wall' — OWNANS: tall wall × 1.5""")
rep("""    let labor=0, fellBack=false;""", """    let labor=0, fellBack=false, tallX=1;""")
rep("""laborMode:mode, laborRate:rate, labor:labor, fellBack:fellBack};""", """laborMode:mode, laborRate:rate, labor:labor, fellBack:fellBack, tallX:tallX};""")
rep("""(zc.fellBack?' (no Floor SF entered — owner wall rate)':'')});""", """(zc.tallX>1?_frTallNote(z.ht||10):'')+(zc.fellBack?' (no Floor SF entered — owner wall rate)':'')});""")
rep("""cost:wr*lf,qty:1,cat:'Framing',type:'labor',mult:'type',calcNote:`$${wr.toFixed(2)}/LF of wall`}); }""",
    """cost:wr*lf*_frTallX(ht),qty:1,cat:'Framing',type:'labor',mult:'type',calcNote:`$${wr.toFixed(2)}/LF of wall`+_frTallNote(ht)}); }""")

# ═══ 4. payday: weekend / holiday → the last business day before; the approve step the business day before that ═══
PD = open(os.path.join('netlify', 'functions', '_lib', 'paydate.js')).read()
PD = PD[PD.index("'use strict';") + len("'use strict';"):PD.index('module.exports')]
assert 'require(' not in PD and 'process.' not in PD
rep("""<script>
/* ============================================================================
   MANUAL PAYROLL ENTRY + COMMISSION TIMING  (build 33.42)""", """<script id="gc-patch-ownans-pay">
/* patch OWNANS (owner 12/9): "if a payday falls on a weekend or holiday, pay on the last business day BEFORE it" — Fri Jan 1 2027
   → Thu Dec 31; Fri Dec 25 2026 → Thu Dec 24. The approve / auto-draft step is the business day before the pay date (Thursday → Wednesday
   on those weeks). Holidays = the bank holidays (a direct deposit cannot land): the same code as netlify/functions/_lib/paydate.js.
   window._gcPayDay = { holidays, holidayName, isBizDay, adjust, prevBizDay, approveDay, why, wdName, nominalOnOrAfter, forDay }
   window._gcPayDateAdjust(ymd) → the pay date for a scheduled payday
   window._gcPayApprove(ymd?) → { today, approveDay, payday, nominal, moved, why, approveWd, payWd } (Central time) */
(function(){
'use strict';
if (window._gcPayDay) return;
""" + PD + """
window._gcPayDay = { holidays: holidays, holidayName: holidayName, isBizDay: isBizDay, adjust: adjust, prevBizDay: prevBizDay, approveDay: approveDay, why: why, wdName: wdName, nominalOnOrAfter: nominalOnOrAfter, forDay: forDay };
window._gcPayDateAdjust = adjust;
function centralYmd(){ try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; } catch (e) { return new Date().toISOString().slice(0, 10); } }
window._gcPayApprove = function(day){
  var t = String(day || centralYmd()).slice(0, 10), pd = 5;
  try { if (window._gcPaySchedule) { var x = window._gcPaySchedule().payDay; if (x >= 0 && x <= 6) pd = x; } } catch (e) {}
  var f = forDay(t, pd);
  return { today: f.isApproveDay, approveDay: f.approve, payday: f.payday, nominal: f.nominal, moved: f.moved, why: f.why, approveWd: wdName(f.approve), payWd: wdName(f.payday), isPayDay: f.isPayDay };
};
})();
</script>
<script>
/* ============================================================================
   MANUAL PAYROLL ENTRY + COMMISSION TIMING  (build 33.42)""")
# the weekly pay periods: payday = the moved pay date; nominal = the scheduled one
rep("""    return { start:ymd(start), end:ymd(endD), payday:ymd(pd), frequency:'weekly',""",
    """    return { start:ymd(start), end:ymd(endD), payday:(window._gcPayDateAdjust?window._gcPayDateAdjust(ymd(pd)):ymd(pd)), nominal:ymd(pd), frequency:'weekly',   /* OWNANS: weekend / holiday → the business day before */""")
rep("""    var first=d(window._gcPayPeriodContaining(from).payday), last=window._gcPayPeriodContaining(to).payday;""",
    """    var _cf=window._gcPayPeriodContaining(from), _ct=window._gcPayPeriodContaining(to), first=d(_cf.nominal||_cf.payday), last=(_ct.nominal||_ct.payday);   /* OWNANS: by the scheduled payday (a moved pay date is earlier) */""")
rep("""    return q.filter(function(c){ return c.status==='owed' && c.payday <= cur.payday; });""",
    """    return q.filter(function(c){ return c.status==='owed' && c.payday <= (cur.nominal||cur.payday); });   /* OWNANS: + a commission dated on the scheduled payday */""")
rep("""        return plusDays(c.payday, 7);            // pay runs are weekly (patch AUTO-PAYWEEK)""",
    """        try{ var _nx=window._gcPayPeriodFor(plusDays(c.nominal||c.payday, 7)); if(_nx&&_nx.payday) return _nx.payday; }catch(_e){}   /* OWNANS: the next week's (moved) pay date */
        return plusDays(c.payday, 7);            // pay runs are weekly (patch AUTO-PAYWEEK)""")
# ADP export: the pay date moves, the hours period does not
rep("""  return { id: 'ADP_' + start + '_' + end, start: start, end: end, payDate: payDate };""",
    """  return { id: 'ADP_' + start + '_' + end, start: start, end: end, payDate: (window._gcPayDateAdjust ? window._gcPayDateAdjust(payDate) : payDate), nominal: payDate };   /* OWNANS */""")
# cash-flow payroll estimate
rep("""  var anchor=''; try{ var c=window._gcCurrentPayPeriod && window._gcCurrentPayPeriod(); anchor=c&&c.payday; }catch(e){}""",
    """  var anchor=''; try{ var c=window._gcCurrentPayPeriod && window._gcCurrentPayPeriod(); anchor=c&&(c.nominal||c.payday); }catch(e){}   /* OWNANS: step from the scheduled payday */""")
rep("""    for(; d<=end; d=addDays(d,step)){ if(scheduled[d]) continue; out.push({ date:d, amount:r2(amt), who:p.name||'' }); }""",
    """    for(; d<=end; d=addDays(d,step)){ var _pd=window._gcPayDateAdjust?window._gcPayDateAdjust(d):d; if(scheduled[_pd]||scheduled[d]) continue; out.push({ date:_pd, amount:r2(amt), who:p.name||'' }); }   /* OWNANS: the moved pay date */""")
# the auto-draft (was: Thursday for Friday)
rep("""  if (c.wd !== 'Thu' || c.hour < 6) return { skipped: 'only on Thursday from 6 AM' };
  var payday = addDays(c.ymd, 1), per = periodFor(payday);""",
    """  var _pa = W._gcPayApprove ? W._gcPayApprove(c.ymd) : null;   /* OWNANS: the business day before the pay date (Thursday; earlier when payday moves) */
  if (c.hour < 6 || !(_pa ? _pa.today : c.wd === 'Thu')) return { skipped: 'only on the business day before a pay date, from 6 AM' + (_pa ? ' (next pay date ' + _pa.payday + ', drafted ' + _pa.approveDay + ')' : '') };
  var payday = _pa ? _pa.payday : addDays(c.ymd, 1), per = periodFor(payday);""")
rep("""      autoNote: 'Made by itself on Thursday ' + c.ymd + ' for Friday ' + payday + '. Commission""",
    """      autoNote: 'Made by itself on ' + (_pa ? _pa.approveWd : 'Thursday') + ' ' + c.ymd + ' for ' + (_pa ? _pa.payWd : 'Friday') + ' ' + payday + (_pa && _pa.moved ? ' (moved from ' + _pa.nominal + ' — ' + _pa.why + ')' : '') + '. Commission""")
rep("""  var c = central(); if (c.wd !== 'Thu' || c.hour < 6) return;""",
    """  var c = central(), _pa = W._gcPayApprove ? W._gcPayApprove(c.ymd) : null; if (c.hour < 6 || !(_pa ? _pa.today : c.wd === 'Thu')) return;   /* OWNANS */""")
# the dashboard's payroll review banner
rep("""var _isThurs=_dow===4;""", """var _payA=null;try{_payA=window._gcPayApprove?window._gcPayApprove():null;}catch(_e){}var _isThurs=_payA?_payA.today:_dow===4;/*OWNANS: the business day before the pay date*/""")
rep('''children:"THURSDAY PAYROLL REVIEW"}),''', '''children:(_payA?String(_payA.approveWd).toUpperCase():"THURSDAY")+" PAYROLL REVIEW"}),''')
rep('''children:["Review and approve for FRIDAY checks:",''', '''children:["Review and approve for "+(_payA?String(_payA.payWd).toUpperCase()+" "+_payA.payday+(_payA.moved?" (moved from "+_payA.nominal+" — "+_payA.why+")":""):"FRIDAY")+" checks:",''')
# the To-Do line
rep("""        title:'💵 Approve payroll ('+PENDING+' run'+(PENDING>1?'s':'')+' waiting)', sub:'No checks go out until you review them',""",
    """        title:'💵 Approve payroll ('+PENDING+' run'+(PENDING>1?'s':'')+' waiting)', sub:'No checks go out until you review them'+(function(){ try{ var a=window._gcPayApprove&&window._gcPayApprove(); return a?' · pay date '+a.payWd+' '+a.payday+(a.moved?' (moved from '+a.nominal+', '+a.why+')':''):''; }catch(e){ return ''; } })(),   /* OWNANS */""")
# the handbook
rep("""pay is deposited <b>on Friday</b> (if Friday is a bank holiday, the closest business day).""",
    """pay is deposited <b>on Friday</b> (if Friday is a weekend day or a bank holiday, the last business day before it — and the approval moves a day earlier too).""")

# ═══ 5. "Spent" on the Dashboard — Owners only (by role) ═══
rep("""  return out;
}
function spentRowsAll(y){""", """  return spentGate(out, r);
}
/* OWNANS (owner 12/9): the company's "Spent" is for OWNERS only — by role (role() 'owner'; an executive, the office, PMs and everyone
   else: no). Profit / Margin on those views are Collected − Spent, so they go with it. Per-job money in the job tables stays. */
function seeSpent(r){ return (r || role()) === 'owner'; }
function spentGate(out, r){
  if (!out || out.denied || seeSpent(r) || !/^(year|myyear|yoy)$/.test(s(out.tab))) return out;
  out.cards = arr(out.cards).filter(function(c){ return !/^(Spent|Profit|Margin)\\b/.test(s(c.label)); });
  if (out.table) out.table = out.table.filter(function(t){ return !/^(Spent|Profit)\\b/.test(s(t.label)); });
  if (out.months) out.months.forEach(function(m){ m.s = { key: '', value: 0 }; });
  Object.keys(out.lists || {}).forEach(function(k){ if (/^(spent:|profit:|yy:spent:|yy:profit:|m:s:)/.test(k)) delete out.lists[k]; });
  out.noSpent = true;
  return out;
}
function spentRowsAll(y){""")
rep("""bar('s', m.s, 'Spent ' + R.year) + '</div>""", """(R.noSpent ? '' : bar('s', m.s, 'Spent ' + R.year)) + '</div>""")
rep("""'<i style="background:var(--dv-amber)"></i>Spent ' + R.year + ' · tap a bar for its list</div>'""",
    """(R.noSpent ? '' : '<i style="background:var(--dv-amber)"></i>Spent ' + R.year) + ' · tap a bar for its list</div>'""")
rep("""W._gcDashViews = { role: role, tabs: tabs, compute: compute, paint: paint, state: function(){ return { tab: ST.tab, years: ST.years, open: ST.open }; } };""",
    """W._gcDashViews = { role: role, tabs: tabs, compute: compute, paint: paint, state: function(){ return { tab: ST.tab, years: ST.years, open: ST.open }; } };
W._gcSeeSpent = function(){ try { return seeSpent(); } catch (e) { return false; } };   /* OWNANS: the company "Spent" — Owners only */""")
# the money boxes above the Dashboard's tabs
rep('''{l:"Job Costs",v:ue(U)},{l:"Gross Profit",v:ue(_cash-U),c:_cash-U>=0?u.grn:u.red},{l:"Gross Margin",v:(_cash>0?(Math.round((_cash-U)/_cash*1000)/10)+"%":"—"),c:_cash-U>=0?u.grn:u.red},''',
    '''...((window._gcSeeSpent&&window._gcSeeSpent())?[{l:"Job Costs",v:ue(U)},{l:"Gross Profit",v:ue(_cash-U),c:_cash-U>=0?u.grn:u.red},{l:"Gross Margin",v:(_cash>0?(Math.round((_cash-U)/_cash*1000)/10)+"%":"—"),c:_cash-U>=0?u.grn:u.red}]:[])/*OWNANS: Owners only*/,''')
# Accounting's overview
rep('''{l:window._gcYearMoney?"Job costs "+_year:"Total Job Costs",v:ue(_exp),c:"#ef4444"},''',
    '''...((window._gcSeeSpent&&window._gcSeeSpent())?[{l:window._gcYearMoney?"Job costs "+_year:"Total Job Costs",v:ue(_exp),c:"#ef4444"}]:[]),/*OWNANS: Owners only*/''')
# the Payments dashboard
rep("""            { l: "Profit (paid-in-full)", v: pdFmt(totalProfit) + " (" + projectsPaidInFull + " proj)", c: totalProfit >= 0 ? "#10b981" : "#dc2626" }
          ].forEach(function(s){""", """            { l: "Profit (paid-in-full)", v: pdFmt(totalProfit) + " (" + projectsPaidInFull + " proj)", c: totalProfit >= 0 ? "#10b981" : "#dc2626" }
          ].filter(function(s){ return (window._gcSeeSpent && window._gcSeeSpent()) || !/^(Total Spent|Profit)/.test(s.l); }).forEach(function(s){   /* OWNANS: Owners only */""")

open(P, 'w').write(src)
print('patched OWNANS')
