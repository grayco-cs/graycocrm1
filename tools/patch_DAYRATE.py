#!/usr/bin/env python3
"""patch DAYRATE — the "Day rate" pay type (owner 12/3: "add the day rate pay type").

A worker paid per day worked: payType 'day_rate' + prof.dayRate (dated through rateAsOf like every rate) + prof.dayTax
('1099' — the default — reuses the 1099 no-withholding path; 'w2' — taxed like wages). Days worked in a pay period are
counted from the records already kept (a time-clock punch, a Site Book daily log / daily report the person wrote, an
assigned schedule entry marked done) — one day once, whatever the sources. Each day is a checkbox on the payroll line
(admin / office), a day can be added by hand with a reason, optional "half day under N hours". A pay change saved with an
effective date (pay type, day rate, tax, hourly, salary) goes in prof.rateHistory, so earlier periods keep their pay and
every check keeps the tax type it was paid under (L.taxType) for YTD, the 941 and the 1099 report.
Each anchor must occur exactly once.  Usage: python3 tools/patch_DAYRATE.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch DAYRATE: helpers */'
if MARK in src:
    print('already patched'); sys.exit(0)

EDITS = []
def rep(old, new):
    EDITS.append((old, new))

# ─────────────────────────── engine (Part 1) ───────────────────────────
rep("""  return later.length ? n2(later[0].from) : cur;
}
""", """  return later.length ? n2(later[0].from) : cur;
}
""" + MARK + r"""
/* patch DAYRATE — the "Day rate" pay type. A worker paid per day worked: payType 'day_rate', prof.dayRate (dated through rateAsOf
   like every rate), prof.dayTax '1099' (the default: the 1099 no-withholding path) or 'w2' (taxed like wages), prof.dayHalfUnder
   (hours; blank = off). Days worked in a period come from the records already kept — a time-clock punch, a Site Book daily log or
   a daily report the person wrote, an assigned schedule entry marked done — one day once, whatever the sources. The office or an
   admin can untick a day or add one by hand with a reason (extras.dayAdj = { off:[dates], add:[{ date, reason, by, at }] }).
   A pay change saved with an effective date goes in prof.rateHistory (payType / dayTax too), so a period is paid the way it was
   set up on its last day, and each check keeps the tax type it was paid under (L.taxType) for YTD, the 941 and the 1099 report. */
var DR_STR = { payType:1, dayTax:1, dayHalfUnder:1 };
function valAsOf(prof, field, date){
  var cur=prof ? prof[field] : undefined, d=String(date||'').slice(0,10), hist=(prof && Array.isArray(prof.rateHistory)) ? prof.rateHistory : [];
  var later=hist.filter(function(e){ return e && e.field===field && String(e.effective||'').slice(0,10) > d; })
    .sort(function(a,b){ return String(a.effective).localeCompare(String(b.effective)) || String(a.at||'').localeCompare(String(b.at||'')); });
  return later.length ? later[0].from : cur;
}
function profAsOf(prof, date){
  if(!prof || !Array.isArray(prof.rateHistory) || !prof.rateHistory.some(function(e){ return e && DR_STR[e.field]; })) return prof;
  var o=Object.assign({}, prof); Object.keys(DR_STR).forEach(function(f){ o[f]=valAsOf(prof, f, date); }); return o;
}
function dayTaxOf(prof){ return String((prof && prof.dayTax) || '').toLowerCase()==='w2' ? 'w2' : '1099'; }
/* a check paid as 1099 (no withholding) — by the tax type it was paid under */
function isLine1099(L){ if(!L) return false; var pt=String(L.payType||'').toLowerCase(); if(pt==='contractor_1099') return true;
  if(L.taxType) return String(L.taxType)==='1099'; return pt==='day_rate'; }
window._gcPayIsLine1099 = isLine1099;
function _drL(v){ return String(v==null?'':v).trim().toLowerCase(); }
function _drArr(v){ return Array.isArray(v) ? v : []; }
function _drFmt(d){ var x=new Date(String(d).slice(0,10)+'T12:00:00'); if(isNaN(x)) return String(d||''); return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][x.getDay()]+' '+(x.getMonth()+1)+'/'+x.getDate(); }
function _drNum(n){ return String(r2(n)); }
async function daysWorkedFor(prof, from, to){
  var u=users().find(function(x){ return (prof.userId && x.id===prof.userId) || _drL(x.name)===_drL(prof.name); })||{}, K={}, by={};
  [prof.name, prof.email, u.name, u.email].forEach(function(v){ v=_drL(v); if(v) K[v]=1; });
  function mine(v){ v=_drL(v); return !!v && !!K[v]; }
  function hit(d, src, h){ d=String(d||'').slice(0,10); if(!/^\d{4}-\d\d-\d\d$/.test(d) || (from && d<from) || (to && d>to)) return;
    var x=by[d]||(by[d]={ date:d, src:[], hours:0 }); if(x.src.indexOf(src)<0) x.src.push(src); if(h>0) x.hours=r2(x.hours+h); }
  /* 1. the time clock: any punch (a 1099 worker's "hours on site" punch too) */
  try{ _drArr(await get(K_TS)).forEach(function(r){ if(!r || r.deleted || !mine(r.user) || !(r.clockIn || r.clockOut)) return; hit(r.date, 'clock', rowHours(r)); }); }catch(_e1){}
  /* 2. a Site Book daily log, or a daily report, the person wrote */
  function wrote(x){ return [x.by, x.author, x.createdBy, x.signedBy, x.signedEmail, x.startBy, x.endBy, x.byEmail].some(mine); }
  function logDay(x){ return String(x.date || x.at || x.createdAt || '').slice(0,10); }
  var recs=[];
  try{ var m=JSON.parse(localStorage.getItem('gcRP_sitebook_v1')||'{}')||{}; Object.keys(m).forEach(function(k){ if(m[k]) recs.push(m[k]); }); }catch(_e2){}
  try{ var sb=await get('gc_sitebook'); if(Array.isArray(sb)) recs=recs.concat(sb); else if(sb && typeof sb==='object') Object.keys(sb).forEach(function(k){ recs.push(sb[k]); }); }catch(_e3){}
  recs.forEach(function(r){ _drArr(r && r.logs).forEach(function(x){ if(x && !x.deleted && wrote(x)) hit(logDay(x), 'daily log'); }); });
  try{ _drArr(crm().projects).forEach(function(p){ _drArr(p && p.dailyLogs).forEach(function(x){ if(x && !x.deleted && wrote(x)) hit(logDay(x), 'daily report'); }); }); }catch(_e4){}
  try{ _drArr(JSON.parse(localStorage.getItem('gc_daily_logs')||'[]')).forEach(function(x){ if(x && !x.deleted && wrote(x)) hit(logDay(x), 'daily report'); }); }catch(_e5){}
  /* 3. a schedule entry assigned to the person and marked done / completed */
  try{ var sc=_drArr(crm().schedule); if(!sc.length){ var s2=await get('schedule'); sc=_drArr(s2); }
    sc.forEach(function(x){
      if(!x || x.deleted) return;
      var done = x.done===true || x.completed===true || !!x.completedAt || /^(done|complete|completed)$/i.test(String(x.status||'').trim());
      if(!done) return;
      var names=[]; ['assignee','assignees','assignedTo','schedFor','crew','who','people','tech','techs','employee','employees','user'].forEach(function(f){ var v=x[f];
        if(typeof v==='string') names=names.concat(v.split(/\s*[,;\/&]\s*|\s+and\s+/));
        else _drArr(v).forEach(function(n){ names.push(typeof n==='string' ? n : (n && (n.name||n.email))); }); });
      if(names.some(mine)) hit(x.date || x.start, 'schedule');
    }); }catch(_e6){}
  return Object.keys(by).sort().map(function(k){ return by[k]; });
}
/* the auto days + the office's changes → [{ date, src, hours, on, half, manual, reason }] and the count */
function dayRateDays(auto, adj, halfUnder, from, to){
  adj=adj||{}; var off={}; _drArr(adj.off).forEach(function(d){ off[String(d)]=1; }); halfUnder=n2(halfUnder);
  var out=_drArr(auto).map(function(a){ return { date:a.date, src:_drArr(a.src).slice(), hours:r2(a.hours), on:!off[a.date], half:halfUnder>0 && n2(a.hours)>0 && n2(a.hours)<halfUnder, manual:false }; });
  _drArr(adj.add).forEach(function(m){ if(!m || !m.date || (from && m.date<from) || (to && m.date>to)) return;
    var e=out.filter(function(x){ return x.date===m.date; })[0];
    if(e){ e.reason=e.reason||String(m.reason||''); return; }
    out.push({ date:String(m.date), src:['added by hand'], hours:0, on:!off[m.date], half:false, manual:true, reason:String(m.reason||''), by:String(m.by||''), at:String(m.at||'') }); });
  out.sort(function(a,b){ return a.date.localeCompare(b.date); });
  var count=0; out.forEach(function(d){ if(d.on) count+=d.half?0.5:1; });
  return { days:out, count:r2(count) };
}
function daysText(days, count){
  var on=_drArr(days).filter(function(d){ return d.on; });
  return 'Days worked: '+_drNum(count)+(on.length ? ' — '+on.map(function(d){ return _drFmt(d.date)+(d.half?' (½ day)':'')+' ('+(d.manual ? 'added by hand: '+d.reason : d.src.join(' + '))+')'; }).join(', ') : '');
}
/* the payroll line's day list: a checkbox per day (admin / office), "+ Add a day" with a reason */
function dayListHtml(L, i, canEdit){
  if(!L || !Array.isArray(L.days)) return '';
  return '<div data-drbox="'+i+'" style="font-size:12px;color:#334155;">'
    +'<div data-drtext="'+i+'"><b>'+esc(L.daysText||'')+'</b>'+(L.taxType==='1099'?' <span style="font-size:10px;color:#92400e;font-weight:700;">· 1099 — no withholding</span>':' <span style="font-size:10px;color:#1e40af;font-weight:700;">· W-2 — taxed as wages</span>')+'</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:6px;">'
    +L.days.map(function(d){ return '<label style="display:inline-flex;gap:5px;align-items:center;'+(d.on?'':'color:#94a3b8;text-decoration:line-through;')+'">'
      +'<input type="checkbox" data-drday="'+i+'" data-date="'+esc(d.date)+'"'+(d.on?' checked':'')+(canEdit?'':' disabled')+'> '+esc(_drFmt(d.date))+(d.half?' ½':'')
      +' <span style="color:#64748b;">· '+esc(d.manual ? 'added by hand — '+d.reason : d.src.join(' + '))+(n2(d.hours)>0 ? ' · '+n2(d.hours).toFixed(2)+' h' : '')+'</span></label>'; }).join('')
    +(L.days.length?'':'<span style="color:#94a3b8;">No clock punch, daily log or finished schedule entry in this period.</span>')+'</div>'
    +(canEdit ? '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;">'
      +'<input type="date" data-dradd-date="'+i+'" style="padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">'
      +'<input data-dradd-why="'+i+'" placeholder="Reason (required)" style="padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;min-width:200px;">'
      +'<button type="button" data-dradd="'+i+'" style="padding:5px 10px;border:1px solid #cbd5e1;background:#fff;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">+ Add a day</button>'
      +'<span data-drmsg="'+i+'" style="color:#b91c1c;font-weight:700;"></span></div>' : '')
    +'</div>';
}
/* a pay change saved with an effective date → prof.rateHistory (blank date = changed now, as before) */
var DR_FIELDS = ['payType','dayTax','dayRate','dayHalfUnder','hourlyRate','annualSalary'];
function _drNorm(f, v){
  if(f==='payType') return String(v||'') || 'salary';
  if(f==='dayTax') return String(v||'').toLowerCase()==='w2' ? 'w2' : '1099';
  if(f==='dayHalfUnder') return (v===''||v==null||!n2(v)) ? '' : n2(v);
  return n2(v);
}
function payWas(p){ var o={}; DR_FIELDS.forEach(function(f){ o[f]=p ? p[f] : undefined; }); return o; }
function recordPayChange(p, was, eff, by){
  eff=String(eff||'').slice(0,10); if(!p || !/^\d{4}-\d\d-\d\d$/.test(eff)) return 0;
  var n=0, at=new Date().toISOString(); p.rateHistory=Array.isArray(p.rateHistory) ? p.rateHistory : [];
  DR_FIELDS.forEach(function(f){
    var a=_drNorm(f, was[f]), b=_drNorm(f, p[f]); if(String(a)===String(b)) return;
    var e={ id:'RH'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)+n, field:f, from:a, to:b, effective:eff, at:at, by:String(by||''), why:'Pay change', source:'paysetup' };
    if(typeof a==='number' && typeof b==='number') e.change=r2(b-a);
    p.rateHistory.push(e); n++;
  });
  return n;
}
function payHistRow(x, today){
  var lab={ payType:'Pay type', dayTax:'Day-rate tax', dayRate:'Day rate', dayHalfUnder:'Half day under' }[x.field] || x.field;
  function f(v){ if(x.field==='payType'){ var P=window.__GC_PAY; return (P && P.payTypeLabel) ? P.payTypeLabel(v) : String(v); }
    if(x.field==='dayTax') return v==='w2' ? 'W-2 employee' : '1099 contractor'; if(x.field==='dayRate') return money(v)+'/day'; return (v===''||v==null) ? 'off' : v+' h'; }
  var eff=String(x.effective||String(x.at||'').slice(0,10));
  return '<div data-dr-hist="1" style="padding:3px 0;border-top:1px solid #e2e8f0">'+(eff>today ? '<b style="color:#92400e">starts ' : '<b>from ')+esc(eff)+'</b> · '+esc(lab)+': '+esc(f(x.from))+' → <b>'+esc(f(x.to))+'</b> · '+esc(x.why||'Pay change')+' · by '+esc(x.by||'—')+' '+esc(String(x.at||'').slice(0,10))+'</div>';
}
window._gcDayRateHistRow = payHistRow;
/* approved / paid day-rate checks paid as 1099 (the 📄 1099 report reads these) */
function dayRate1099Lines(allRuns){
  var out=[];
  _drArr(allRuns).forEach(function(r){ if(!r || ['approved','paid'].indexOf(r.status)<0) return;
    _drArr(r.lines).forEach(function(L){ if(!L || L.status==='denied' || String(L.payType)!=='day_rate' || !isLine1099(L) || !(n2(L.gross)>0)) return;
      out.push({ name:L.name, empId:L.empId, gross:r2(L.gross), payDate:r.payDate, from:r.from, to:r.to }); }); });
  return out;
}
""")

rep("""  var pt = prof.payType || 'salary';

  // ---- GROSS ----""", """  prof = profAsOf(prof, to);   /* patch DAYRATE: the pay type (and day-rate tax) in effect on the period's last day */
  var pt = prof.payType || 'salary';
  var _isDay1099 = pt==='day_rate' && dayTaxOf(prof)==='1099', _is1099 = pt==='contractor_1099' || _isDay1099;   /* patch DAYRATE */
  var _days = null, _dayCount = 0, _dayRate = 0, _daysText = '';

  // ---- GROSS ----""")

rep("""    if(pt==='commission' || pt==='salary_commission'){
      var comm=0, detail='';""", """    if(pt==='day_rate'){   /* patch DAYRATE: days worked × the day rate in effect */
      _dayRate = rateAsOf(prof, 'dayRate', to);
      var _dl = dayRateDays(await daysWorkedFor(prof, from, to), extras.dayAdj, prof.dayHalfUnder, from, to);
      _days = _dl.days; _dayCount = _dl.count; _daysText = daysText(_dl.days, _dl.count);
      var _dAmt = r2(_dayCount * _dayRate), _halfN = _dl.days.filter(function(d){ return d.on && d.half; }).length;
      if(_dAmt>0){ gross += _dAmt; parts.push({ label:'Day rate — '+_drNum(_dayCount)+' day'+(_dayCount===1?'':'s')+' × '+money(_dayRate), amount:_dAmt, days:_dayCount, dayRate:r2(_dayRate) }); }
      T('Day rate', _drNum(_dayCount)+' day'+(_dayCount===1?'':'s')+' × '+money(_dayRate)
        +(_halfN ? ' ('+_halfN+' half day'+(_halfN===1?'':'s')+' — under '+n2(prof.dayHalfUnder)+' h on the clock)' : '')
        +(_dayRate!==n2(prof.dayRate) ? ' (the new day rate of '+money(prof.dayRate)+' starts after this period)' : ''), _dAmt);
      T('Days worked', _daysText ? _daysText.replace(/^Days worked: /, '') : '0', null);
      T(_isDay1099 ? 'Paid as 1099' : 'Paid as W-2', _isDay1099 ? '1099 contractor paid by the day — GrayCo withholds nothing (Form 1099-NEC)' : 'W-2 employee paid by the day — taxed like any wages', null);
    }
    if(pt==='commission' || pt==='salary_commission'){
      var comm=0, detail='';""")

rep("""  if(pt!=='contractor_1099'){
  var ssRoom""", """  if(!_is1099){   /* patch DAYRATE: a day-rate 1099 check takes the same no-withholding path */
  var ssRoom""")

rep("""var _supp = (pmBonus>0 && pt!=='contractor_1099')""", """var _supp = (pmBonus>0 && !_is1099)""")

rep("""  if(pt==='contractor_1099'){
    T('Federal income tax', '1099 contractor""", """  if(_is1099){
    T('Federal income tax', '1099 contractor""")

rep("""  if(storedRate !== null && storedRate > 0){
    state = r2(taxable * storedRate/100);
    stateHow = money(taxable)+' × '+storedRate+'%';
  } else if(whSt && window._gcStateWithholding){""", """  if(_isDay1099){
    stateHow = '1099 contractor — GrayCo withholds no state income tax';   /* patch DAYRATE */
  } else if(storedRate !== null && storedRate > 0){
    state = r2(taxable * storedRate/100);
    stateHow = money(taxable)+' × '+storedRate+'%';
  } else if(whSt && window._gcStateWithholding){""")

rep("""  state = r2(state + n2(prof.stateExtra));
  if(state>0 || n2(prof.stateExtra)>0 || whSt==='MS'){""", """  if(!_isDay1099) state = r2(state + n2(prof.stateExtra));   /* patch DAYRATE */
  if(_isDay1099){
    T('State income tax ('+whSt+')', stateHow, 0);
  } else if(state>0 || n2(prof.stateExtra)>0 || whSt==='MS'){""")

rep("""&& pt !== 'contractor_1099') ? r2(Math.min(comm, taxable)) : 0;""", """&& !_is1099) ? r2(Math.min(comm, taxable)) : 0;""")

rep("""  if(pt !== 'contractor_1099'){
    erSS = r2(n2(ssWages) * n2(set.ssRate));""", """  if(!_is1099){   /* patch DAYRATE */
    erSS = r2(n2(ssWages) * n2(set.ssRate));""")

rep("""    var futaRoom = Math.max(0, n2(set.futaWageBase) - n2(ytd.gross));""",
    """    var futaRoom = Math.max(0, n2(set.futaWageBase) - (n2(ytd.gross) - n2(ytd.dr1099)));   /* patch DAYRATE: day-rate 1099 pay is not FUTA wages */""")

rep("""    empId: prof.userId || prof.name, name: prof.name, payType: pt, period: prof.period,""",
    """    empId: prof.userId || prof.name, name: prof.name, payType: pt, period: prof.period,
    taxType: (_is1099 ? '1099' : 'w2'),   /* patch DAYRATE: the tax type this check is paid under — YTD, the 941 and the 1099 report follow it */
    days: _days, dayCount: _dayCount, dayRate: r2(_dayRate), daysText: _daysText, dayAdj: (pt==='day_rate' && extras.dayAdj) ? extras.dayAdj : null,""")

rep("""bonus: bonus, reimbursement: reimb, medWages: taxable,""", """bonus: bonus, reimbursement: reimb, medWages: (_isDay1099 ? 0 : taxable),""")

rep("""sutaState: (pt!=='contractor_1099' ? sutaSt : '')""", """sutaState: (!_is1099 ? sutaSt : '')""")

rep("""  var t={gross:0,fed:0,ss:0,med:0,addlMed:0,state:0,other:0,net:0,ssWages:0,medWages:0,bonus:0,reimbursement:0,hours:0,checks:0,stateBy:{},sutaBy:{}};   /* patch PAY, PAY2 */""",
    """  var t={gross:0,fed:0,ss:0,med:0,addlMed:0,state:0,other:0,net:0,ssWages:0,medWages:0,bonus:0,reimbursement:0,hours:0,checks:0,stateBy:{},sutaBy:{},nec1099:0,w2Gross:0,dr1099:0};   /* patch PAY, PAY2 · patch DAYRATE: 1099 vs W-2 by each check's tax type */""")

rep("""      t.hours+=n2(L.hours)+n2(L.otHours); t.checks++;""",
    """      t.hours+=n2(L.hours)+n2(L.otHours); t.checks++;
      if(isLine1099(L)){ t.nec1099+=n2(L.gross); if(String(L.payType)==='day_rate') t.dr1099+=n2(L.gross); } else t.w2Gross+=n2(L.gross);   /* patch DAYRATE */""")

rep("""  payReplace:payReplace, foldDupRuns:foldDupRuns, replaceDrafts:replaceDrafts,   /* patch PAYREPLACE */""",
    """  payReplace:payReplace, foldDupRuns:foldDupRuns, replaceDrafts:replaceDrafts,   /* patch PAYREPLACE */
  valAsOf:valAsOf, profAsOf:profAsOf, dayTaxOf:dayTaxOf, isLine1099:isLine1099, daysWorkedFor:daysWorkedFor, dayRateDays:dayRateDays,   /* patch DAYRATE */
  daysText:daysText, dayListHtml:dayListHtml, payWas:payWas, recordPayChange:recordPayChange, dayRate1099Lines:dayRate1099Lines,""")

# ─────────────────────────── the page (Part 2) ───────────────────────────
rep("""contractor_1099:'1099 contractor (no withholding)'}[pt]||pt||'—';""",
    """contractor_1099:'1099 contractor (no withholding)',day_rate:'Day rate'}[pt]||pt||'—';   /* patch DAYRATE */""")

rep("""      +'<td style="'+CSS.num+'">'+((L.hours||L.otHours)?P.hoursText(L):'—')+'</td>'   /* patch PAYEM */""",
    """      +'<td style="'+CSS.num+'">'+((L.hours||L.otHours)?P.hoursText(L):(L.payType==='day_rate'?(n2(L.dayCount)+' day'+(n2(L.dayCount)===1?'':'s')):'—'))+'</td>'   /* patch PAYEM · patch DAYRATE */""")

rep("""    if(open) h+='<tr><td colspan="9" style="padding:0 10px 12px;background:#f8fafc;">'+mathBlock(L)+'</td></tr>';
    return h;""", """    if(L.payType==='day_rate' && Array.isArray(L.days) && P.dayListHtml) h+='<tr data-drrow="'+i+'"><td colspan="9" style="padding:6px 10px 10px;background:#fffbeb;border-bottom:1px solid #e2e8f0;">'+P.dayListHtml(L, i, P.canSee())+'</td></tr>';   /* patch DAYRATE */
    if(open) h+='<tr><td colspan="9" style="padding:0 10px 12px;background:#f8fafc;">'+mathBlock(L)+'</td></tr>';
    return h;""")

rep("""  out.querySelector('#_pSave').onclick=function(){ saveRun('draft'); };""",
    """  out.querySelector('#_pSave').onclick=function(){ saveRun('draft'); };
  /* patch DAYRATE: untick a day / add a day by hand with a reason — admin and office only */
  Array.prototype.forEach.call(out.querySelectorAll('[data-drday]'), function(cb){ cb.onchange=function(){
    if(!P.canSee()) return; var i=+cb.getAttribute('data-drday'), L=(S.lines||[])[i]; if(!L) return;
    var d=cb.getAttribute('data-date'), adj=_drAdj(L); adj.off=adj.off.filter(function(x){ return x!==d; }); if(!cb.checked) adj.off.push(d);
    _drRecalc(i, adj, out); }; });
  Array.prototype.forEach.call(out.querySelectorAll('[data-dradd]'), function(b){ b.onclick=function(){
    if(!P.canSee()) return; var i=+b.getAttribute('data-dradd'), L=(S.lines||[])[i], box=out.querySelector('[data-drbox="'+i+'"]'); if(!L || !box) return;
    var d=box.querySelector('[data-dradd-date]').value, why=String(box.querySelector('[data-dradd-why]').value||'').trim(), msg=box.querySelector('[data-drmsg]');
    if(!d || d<S.from || d>S.to){ msg.textContent='Pick a day in this pay period ('+S.from+' → '+S.to+').'; return; }
    if(!why){ msg.textContent='Say why this day is added.'; return; }
    var adj=_drAdj(L); adj.add=adj.add.filter(function(x){ return x && x.date!==d; }).concat([{ date:d, reason:why, by:P.me(), at:new Date().toISOString() }]);
    adj.off=adj.off.filter(function(x){ return x!==d; });
    _drRecalc(i, adj, out); }; });""")

rep("""function payTypeLabel(pt){
  return {salary:'Salary',""", """/* patch DAYRATE: the office's day changes on one line → that line worked out again (they ride with the line when it is saved) */
function _drAdj(L){ var a=(L && L.dayAdj)||{}; return { off:(Array.isArray(a.off)?a.off:[]).slice(), add:(Array.isArray(a.add)?a.add:[]).slice() }; }
async function _drRecalc(i, adj, out){
  var L=(S.lines||[])[i]; if(!L) return;
  var profs=await P.profiles(), pr=profs.find(function(x){ return String(x.userId||x.name)===String(L.empId); }) || profs.find(function(x){ return x.name===L.name; });
  if(!pr) return;
  var key=pr.userId||pr.name; window.__GC_PAY_EXTRAS=window.__GC_PAY_EXTRAS||{};
  var ex=window.__GC_PAY_EXTRAS[key]=Object.assign({}, window.__GC_PAY_EXTRAS[key]||{}, { dayAdj:adj });
  var N=await P.computeLine(pr, S.from, S.to, await P.settings(), L.ytdBefore||{}, S.manual[key], Object.assign({ commMethod:S.commMethod||'' }, ex));
  N.ytdBefore=L.ytdBefore; S.lines[i]=N; drawLines(out);
}
function payTypeLabel(pt){
  return {salary:'Salary',""")

# ─────────────────────────── profiles (Part 3) ───────────────────────────
rep("""  var profs=await P.profiles(), all=await P.runs(), yr=String(new Date().getFullYear());
  /* patch EMPLIST""", """  var profs=await P.profiles(), all=await P.runs(), yr=String(new Date().getFullYear());
  var _drAllP=profs.slice();   /* patch DAYRATE */
  /* patch EMPLIST""")

rep("""+'<td style="'+CSS.num+'">'+(p.payType==='hourly'?(money(p.hourlyRate)+'/hr'):(n2(p.annualSalary)?money(p.annualSalary)+'/yr':'—'))+'</td>'""",
    """+'<td style="'+CSS.num+'">'+(p.payType==='day_rate'?(money(p.dayRate)+'/day'+(String(p.dayTax||'')==='w2'?' · W-2':' · 1099')):p.payType==='hourly'?(money(p.hourlyRate)+'/hr'):(n2(p.annualSalary)?money(p.annualSalary)+'/yr':'—'))+'</td>'   /* patch DAYRATE */""")

rep("""    +'<tbody>'+(rows||'<tr><td colspan="9" style="'+CSS.td+'">No employees found.</td></tr>')+'</tbody></table></div></div>';""",
    """    +'<tbody>'+(rows||'<tr><td colspan="9" style="'+CSS.td+'">No employees found.</td></tr>')+'</tbody></table></div></div>'
    +(function(){   /* patch DAYRATE: a 1099 contractor (Team → Employment) is not on payroll — unless the office pays them by the day */
      if(!(P.isAdmin()||P.isOffice())) return '';
      var l=P.users().filter(function(u){ return u && u.active!==false && String(u.employment||'').toLowerCase()==='1099'
        && !_drAllP.some(function(x){ return x && ((u.id && x.userId===u.id) || String(x.name||'').trim().toLowerCase()===String(u.name||'').trim().toLowerCase()); }); });
      if(!l.length) return '';
      return '<div data-dr1099="1" style="'+CSS.card+'margin-top:10px;font-size:12px;"><b>🧾 1099 contractors not on payroll</b><div style="'+CSS.sub+'">Paid by the day? Set them up with the Day rate pay type (1099, nothing withheld).</div>'
        +l.map(function(u){ return '<button data-drnew="'+esc(u.id||u.name)+'" style="'+CSS.btn2+'padding:4px 9px;font-size:11px;margin:6px 6px 0 0;">Pay '+esc(u.name)+' by the day</button>'; }).join('')+'</div>';
    })();
  Array.prototype.forEach.call(body.querySelectorAll('[data-drnew]'), function(b){ b.onclick=async function(){
    if(!(P.isAdmin()||P.isOffice())) return; var k=b.getAttribute('data-drnew'), u=P.users().find(function(x){ return (x.id||x.name)===k; }); if(!u) return;
    b.disabled=true; var l=await P.profiles(), np=P.seedFromUser(u), at=new Date().toISOString();
    np.payType='day_rate'; np.dayTax='1099'; np.dayRate=n2(np.dayRate); np.updatedAt=at; np.editedAt=at; delete np._seed;
    l.push(np); await P.saveProfiles(l); S.emp=np.userId||np.name; render(); }; });""")

rep("""           +['salary','hourly','commission','salary_commission','owner_draw','contractor_1099'].map(function(v){
               return '<option value="'+v+'"'+(p.payType===v?' selected':'')""",
    """           +['salary','hourly','commission','salary_commission','owner_draw','contractor_1099','day_rate'].map(function(v){   /* patch DAYRATE */
               return '<option value="'+v+'"'+(p.payType===v?' selected':'')""")

rep("""        +fld('Hire date','<input data-p="hireDate" type="date" value="'+esc(p.hireDate||'')+'" style="'+CSS.inp+'width:100%;">')""",
    """        +fld('Hire date','<input data-p="hireDate" type="date" value="'+esc(p.hireDate||'')+'" style="'+CSS.inp+'width:100%;">')
        /* patch DAYRATE: paid by the day — the rate, the tax type, an optional half day */
        +fld('Day rate ($ per day worked)','<input data-p="dayRate" inputmode="decimal" placeholder="e.g. 250" value="'+esc(n2(p.dayRate)||'')+'" style="'+CSS.inp+'width:100%;">')
        +fld('Day rate — tax','<select data-p="dayTax" style="'+CSS.inp+'width:100%;"><option value="1099"'+(String(p.dayTax||'')!=='w2'?' selected':'')+'>1099 contractor — no withholding</option><option value="w2"'+(String(p.dayTax||'')==='w2'?' selected':'')+'>W-2 employee — taxed like wages</option></select>')
        +fld('Half day under (hours on the clock; blank = off)','<input data-p="dayHalfUnder" inputmode="decimal" placeholder="off" value="'+esc(n2(p.dayHalfUnder)||'')+'" style="'+CSS.inp+'width:100%;">')
        +fld('Pay change takes effect (optional)','<input id="_pPayEff" type="date" value="" title="Leave blank to change the pay now. With a date, pay periods that end before it keep the old pay and tax type." style="'+CSS.inp+'width:100%;">')""")

rep("""  if(sv) sv.onclick=async function(){
    Array.prototype.forEach.call(body.querySelectorAll('[data-p]'), function(i){""",
    """  if(sv) sv.onclick=async function(){
    var _drWas=P.payWas ? P.payWas(p) : null;   /* patch DAYRATE */
    Array.prototype.forEach.call(body.querySelectorAll('[data-p]'), function(i){""")

rep("""      else if(['payType','period','filing','state','hireDate','ssn4','workState','sutaState','msFiling','w4Form'].indexOf(k)>=0)""",
    """      else if(k==='dayHalfUnder') p[k] = (String(v).trim()==='' || !n2(v)) ? '' : n2(v);   /* patch DAYRATE */
      else if(['payType','period','filing','state','hireDate','ssn4','workState','sutaState','msFiling','w4Form','dayTax'].indexOf(k)>=0)""")

rep("""    p.otherDeductions=readDed(body);
    if(body._gcW4Doc)""", """    p.otherDeductions=readDed(body);
    try{ var _drEff=(body.querySelector('#_pPayEff')||{}).value||''; if(_drWas && P.recordPayChange) P.recordPayChange(p, _drWas, _drEff, P.me()); }catch(_dre){}   /* patch DAYRATE: a dated pay change */
    if(body._gcW4Doc)""")

rep("""      +'<tr><td>Gross wages</td><td class="r">'+money(t.gross)+'</td></tr>'""",
    """      +'<tr><td>Gross wages</td><td class="r">'+money(t.gross)+'</td></tr>'
      +(n2(t.nec1099)>0 ? ('<tr><td>&nbsp;&nbsp;of which W-2 wages</td><td class="r">'+money(t.w2Gross)+'</td></tr>'
        +'<tr><td>&nbsp;&nbsp;of which 1099-NEC pay (nothing withheld — each check by its tax type when paid)</td><td class="r">'+money(t.nec1099)+'</td></tr>') : '')   /* patch DAYRATE */""")

# ─────────────────────────── PAYEM history ───────────────────────────
rep("""h.map(function(x){ var yr = x.field === 'annualSalary', f = function(v){ return money(v) + (yr ? '/yr' : '/hr'); };""",
    """h.map(function(x){ if (/^(payType|dayTax|dayRate|dayHalfUnder)$/.test(s(x.field)) && W._gcDayRateHistRow) return W._gcDayRateHistRow(x, today);   /* patch DAYRATE */
      var yr = x.field === 'annualSalary', f = function(v){ return money(v) + (yr ? '/yr' : '/hr'); };""")

# ─────────────────────────── SUP1099 ───────────────────────────
rep("""function skipPay(p){
  if (!p) return false;""", """function skipPay(p){
  if (!p) return false;
  if (low(p.payType) === 'day_rate') return false;   /* patch DAYRATE: a 1099 contractor the office pays by the day IS on payroll (nothing withheld) */""")

# ─────────────────────────── the rest of payroll ───────────────────────────
rep("""    var isContractor = String(L.payType||'').toLowerCase()==='contractor_1099';""",
    """    var isContractor = String(L.payType||'').toLowerCase()==='contractor_1099' || !!(window._gcPayIsLine1099 && window._gcPayIsLine1099(L));   /* patch DAYRATE */""")

rep("""    if(pt==='contractor_1099'){
      report.push({name:p.name, state:ws.state, rate:0, note:'1099 contractor — GrayCo withholds nothing'});""",
    """    if(pt==='contractor_1099' || (pt==='day_rate' && String(p.dayTax||'').toLowerCase()!=='w2')){   /* patch DAYRATE */
      report.push({name:p.name, state:ws.state, rate:0, note:'1099 contractor — GrayCo withholds nothing'});""")

rep("""               contractor: low(p.payType)==='contractor_1099',""",
    """               contractor: low(p.payType)==='contractor_1099' || (low(p.payType)==='day_rate' && low(p.dayTax)!=='w2'),   /* patch DAYRATE */""")

rep("""    else if(pt==='hourly') amt=n2(p.hourlyRate)*40*(52/ppy);
    if(!(amt>0)) return;
    if(pt!=='contractor_1099') amt*=1.0765;""", """    else if(pt==='hourly') amt=n2(p.hourlyRate)*40*(52/ppy);
    else if(pt==='day_rate') amt=n2(p.dayRate)*5*(52/ppy);   /* patch DAYRATE: a 5-day week */
    if(!(amt>0)) return;
    if(pt!=='contractor_1099' && !(pt==='day_rate' && low(p.dayTax)!=='w2')) amt*=1.0765;""")

rep("""  if(pt==='contractor_1099') return '1099';
  if(pt==='owner_draw')""", """  if(pt==='contractor_1099') return '1099';
  if(pt==='day_rate') return s(L.taxType)==='w2' ? 'w2' : '1099';   /* patch DAYRATE: the tax type the check was paid under */
  if(pt==='owner_draw')""")

rep("""    if(!x || !s(x.name) || x.active===false || /^(contractor_1099|1099|owner_draw|owner)$/.test(low(x.payType))) return false;""",
    """    if(!x || !s(x.name) || x.active===false || /^(contractor_1099|1099|owner_draw|owner)$/.test(low(x.payType))) return false;
    if(low(x.payType)==='day_rate' && low(x.dayTax)!=='w2') return false;   /* patch DAYRATE: a day-rate 1099 worker */""")

# ─────────────────────────── 📄 1099 Reports ───────────────────────────
rep("""        if(ch && (ch.status==='written'||ch.status==='signed') && ch.isSub){ add(ch.payee||ch.sub, ch.amount, ch.writtenDate||ch.date); }
      });""", """        if(ch && (ch.status==='written'||ch.status==='signed') && ch.isSub){ add(ch.payee||ch.sub, ch.amount, ch.writtenDate||ch.date); }
      });
      // 4) patch DAYRATE: day-rate pay through payroll, paid as 1099 (admin / office — PMs never see pay)
      if(_scope!=='mine'){ (window.__gcDR1099Lines||[]).forEach(function(x){ if(x && x.name) add(x.name, x.gross, x.payDate); }); }""")

rep("""  console.log('[GC] 1099 reports loaded.');""", """  /* patch DAYRATE: the report reads payroll (async) first — approved / paid day-rate checks paid as 1099 */
  (function(){ var orig=window._gcOpen1099; if(!orig || orig.__gcDR) return;
    var w=function(){ var self=this, args=arguments, P=window.__GC_PAY;
      window.__gcDR1099Lines=[];
      if(!P || !P.runs || !P.dayRate1099Lines || !(P.canSee && P.canSee())) return orig.apply(self, args);
      return P.runs().then(function(l){ window.__gcDR1099Lines=P.dayRate1099Lines(l); }, function(){}).then(function(){ return orig.apply(self, args); }); };
    w.__gcDR=true; window._gcOpen1099=w; })();
  console.log('[GC] 1099 reports loaded.');""")

for old, new in EDITS:
    c = src.count(old)
    assert c == 1, ('anchor count != 1', c, old[:90])
for old, new in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched DAYRATE:', len(EDITS), 'edits')

# the tools/*_tail.js copies of blocks touched here stay identical to index.html (their tests compare them)
import os
base = os.path.join(os.path.dirname(os.path.abspath(path)), 'tools')
for name in ('pastpay_tail.js', 'f941_tail.js', 'sup1099_tail.js'):
    tp = os.path.join(base, name)
    if not os.path.exists(tp):
        continue
    t = open(tp, encoding='utf-8').read()
    if MARK in t or 'patch DAYRATE' in t:
        continue
    n = 0
    for old, new in EDITS:
        if t.count(old) == 1:
            t = t.replace(old, new, 1); n += 1
    assert n >= 1, ('no DAYRATE anchor in', name)
    open(tp, 'w', encoding='utf-8').write(t)
    print('  tools/' + name + ':', n, 'edit(s)')
