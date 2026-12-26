#!/usr/bin/env python3
"""patch COMMSEEN (code check 12/25, money 10): "Commission ready" shows the ledger's amount and goes away once it is paid.
  python3 tools/patch_COMMSEEN.py [index.html]

gc_commission_paid is a map (job → the commission worked out); four places still read it as a list, so a paid commission looked unpaid
and the To-Do showed an amount made from the contract. One reader, window._gcCommLog (a map or an old list), and one question,
window._gcCommToWrite: the ledger's commission whose check is not written yet.
Second step (COMMSEEN 2): a commission paid by hand in part, or early, leaves the rest to be worked out when the job is collected (the
hand payment comes off); when it cannot be worked out the office sees it. Two people's checks on one job are each tracked by their own
check. tools/leadsrc_tail.js and tools/pmpaycheck_tail.js carry the same lines.
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch COMMSEEN'
EDITS = [   # (what, times, old, new)
 ('mark paid', 1,
r"""  window._gcMarkCommissionPaid = function(jobId){
    try{
      var arr=JSON.parse(localStorage.getItem('gc_commission_paid')||'[]');
      if(arr.indexOf(jobId)<0){ arr.push(jobId); localStorage.setItem('gc_commission_paid', JSON.stringify(arr)); }
    }catch(e){}
  };
""",
r"""  /* patch COMMSEEN: the commission ledger is a map (job → what was worked out); an older computer may still have the plain list of paid jobs */
  window._gcCommLog = function(){
    var v=null; try{ v=JSON.parse(localStorage.getItem('gc_commission_paid')||'{}'); }catch(e){}
    if(Array.isArray(v)){ var m={}; v.forEach(function(id){ if(id&&typeof id!=='object') m[id]={paid:true}; }); return m; }
    return v&&typeof v==='object' ? v : {};
  };
  /* a commission still to be paid: in the ledger, and its check is entered but not written → {pm, amount}, else null */
  window._gcCommToWrite = function(jobId){
    var e=window._gcCommLog()[jobId], q=[]; if(!e||!e.checkId) return null;
    try{ q=JSON.parse(localStorage.getItem('gc_check_queue')||'[]'); }catch(x){}
    var c=(Array.isArray(q)?q:[]).filter(function(x){ return x&&x.id===e.checkId&&x.status==='entered'; })[0];
    return c&&parseFloat(c.amount)>0 ? { pm:c.emp||e.pm||'', amount:parseFloat(c.amount) } : null;
  };
  window._gcMarkCommissionPaid = function(jobId, pm, amount){
    try{
      var log=window._gcCommLog(), now=new Date().toISOString();
      log[jobId]=Object.assign(log[jobId]||{ pm:pm||'', amount:parseFloat(amount)||0, at:now, by:'recorded by hand' }, { paid:true, paidAt:now });
      localStorage.setItem('gc_commission_paid', JSON.stringify(log));
    }catch(e){}
  };
"""),
 ('only a commission', 1,
r"""    if(jobId && window._gcMarkCommissionPaid) window._gcMarkCommissionPaid(jobId);
""",
r"""    if(jobId && /commission/i.test(kind||'commission') && window._gcMarkCommissionPaid) window._gcMarkCommissionPaid(jobId, empName, amount);   /* patch COMMSEEN */
"""),
 ('alert', 1,
r"""      var _paidComm=[]; try{ _paidComm=JSON.parse(localStorage.getItem('gc_commission_paid')||'[]'); }catch(e){}
      var _readyComm=_crmP.filter(function(j){ return j&&j._commissionUnlocked&&_paidComm.indexOf(j.id)<0; });
""",
r"""      var _readyComm=_crmP.filter(function(j){ return j&&j._commissionUnlocked&&window._gcCommToWrite&&window._gcCommToWrite(j.id); });   /* patch COMMSEEN */
"""),
 ('to-do', 1,
r"""      var pmU = users.find(function(u){ return u && u.name===job.pm; });
      if(!pmU) return;
      var _c = window._gcResolvePayStructure ? window._gcResolvePayStructure(job, pmU) : {overhead:15,split:40};
      var rev = parseFloat(job.contract||job.contractAmt||0)||0;
      var costs = (window._gcJobSpent?window._gcJobSpent(job.id):expenses.filter(function(e){return e&&e.pid===job.id&&e.status!=='denied';}).reduce(function(s,e){return s+(parseFloat(e.amt)||0);},0));
      var pay = Math.max(0, (rev - rev*(_c.overhead/100) - costs) * (_c.split/100));
      // skip if already paid out
      var already=false; try{ already=(JSON.parse(localStorage.getItem('gc_commission_paid')||'[]')).indexOf(job.id)>=0; }catch(e){}
      if(already) return;
      items.push({priority:'high', icon:'\uD83D\uDCB0', text:'Commission ready: '+fmt$(pay)+' to '+(job.pm||'PM'),""",
r"""      var _cw = window._gcCommToWrite ? window._gcCommToWrite(job.id) : null;   /* patch COMMSEEN: the ledger's amount, until its check is written */
      if(!_cw) return;
      items.push({priority:'high', icon:'\uD83D\uDCB0', text:'Commission ready: '+fmt$(_cw.amount)+' to '+(_cw.pm||job.pm||'PM'),"""),
 ('audit', 1,
r"""      var paid=[]; try{ paid=JSON.parse(localStorage.getItem('gc_commission_paid')||'[]'); }catch(e){}
""",
r"""      var paid=window._gcCommLog ? Object.keys(window._gcCommLog()).map(function(id){ return { pid:id }; }) : [];   /* patch COMMSEEN */
"""),
]
MARK2 = '/* COMMSEEN 2'
MORE = [   # on top of EDITS (also for a page that already has them)
 ('to write: both checks', 1,
r"""    var c=(Array.isArray(q)?q:[]).filter(function(x){ return x&&x.id===e.checkId&&x.status==='entered'; })[0];
    return c&&parseFloat(c.amount)>0 ? { pm:c.emp||e.pm||'', amount:parseFloat(c.amount) } : null;
  };
""",
r"""    var L=[[e.checkId,e.pm],[e.checkId2,e.bringer]].map(function(k){
      var c=k[0]&&(Array.isArray(q)?q:[]).filter(function(x){ return x&&x.id===k[0]&&x.status==='entered'; })[0]; if(!c||!(parseFloat(c.amount)>0)) return null;
      var who=c.emp||k[1]||'', w=low(who); return { pm:who, amount:parseFloat(c.amount), hand:r2((num((e.hand||{})[w]))-num((e.handDone||{})[w])) };
    }).filter(Boolean);
    return L.length ? Object.assign({}, L[0], { all:L }) : null;
  };
  /* COMMSEEN 2: a commission has up to two checks (who ran the job: checkId, who brought it in: checkId2) and each one is paid by its own check
     (paidChecks). A commission paid by hand is kept in `hand` (person → paid so far): until the rest is worked out (restAt, or a check of
     the ledger) the job is still open for the sweep, which takes off what was paid. */
  function low(v){ return String(v==null?'':v).trim().toLowerCase(); }
  function num(v){ return parseFloat(v)||0; }
  function r2(v){ return Math.round(num(v)*100)/100; }
  function handSum(e){ return r2(Object.keys((e&&e.hand)||{}).reduce(function(t,k){ return t+num(e.hand[k]); },0)); }
  window._gcCommRestOpen = function(e){ return !!(e&&e.hand&&handSum(e)>0&&!e.restAt&&!e.checkId&&!e.checkId2); };
  window._gcCommTotal = function(e){ return !e ? 0 : r2(((e.hand&&!e.checkId&&!e.checkId2) ? 0 : num(e.amount))+handSum(e)); };
  /* one person's commission on a job: { paid, queued, got (paid so far) } */
  window._gcCommOf = function(jobId, name, share){
    var e=window._gcCommLog()[jobId], w=low(name), q=[]; try{ q=JSON.parse(localStorage.getItem('gc_check_queue')||'[]'); }catch(x){}
    q=(Array.isArray(q)?q:[]).filter(function(x){ return x&&String(x.jobId||x.pid)===String(jobId)&&/entered|queued/i.test(x.status||''); });
    var mine=q.some(function(x){ return !x.emp||low(x.emp)===w; }); if(!e) return { paid:false, queued:mine, got:0 };
    var got=num((e.hand||{})[w]), ids=[]; if(e.checkId&&low(e.pm)===w) ids.push([e.checkId,e.amount]); if(e.checkId2&&low(e.bringer)===w) ids.push([e.checkId2,e.bringerAmount]);
    if(ids.length){ var pc=e.paidChecks, ok=function(i){ return pc ? !!pc[i[0]] : e.paid===true; }; ids.forEach(function(i){ if(ok(i)) got+=num(i[1]); }); return { paid:ids.every(ok), queued:mine, got:r2(got) }; }
    if(e.hand) return { paid:got>0&&(!!e.restAt||got>=num(share)-0.005), queued:mine, got:r2(got) };
    return { paid:!!(e.paid===true||e.paidAt||e.checkNo), queued:mine||q.length>0, got:0 };
  };
"""),
 ('to write: any check', 1, r"""if(!e||!e.checkId) return null;""", r"""if(!e||!(e.checkId||e.checkId2)) return null;"""),
 ('mark paid', 1,
r"""  window._gcMarkCommissionPaid = function(jobId, pm, amount){
    try{
      var log=window._gcCommLog(), now=new Date().toISOString();
      log[jobId]=Object.assign(log[jobId]||{ pm:pm||'', amount:parseFloat(amount)||0, at:now, by:'recorded by hand' }, { paid:true, paidAt:now });
""",
r"""  window._gcMarkCommissionPaid = function(jobId, pm, amount, checkId){
    try{
      var log=window._gcCommLog(), now=new Date().toISOString(), e=log[jobId], w=low(pm), h=Object.assign({}, e&&e.hand), pc;
      if(e&&checkId&&(e.checkId===checkId||e.checkId2===checkId)){   /* one of the ledger's own checks: paid when each of them is written */
        pc=Object.assign({}, e.paidChecks); pc[checkId]=now;
        log[jobId]=Object.assign({}, e, { paidChecks:pc }, [e.checkId,e.checkId2].filter(Boolean).every(function(id){ return pc[id]; }) ? { paid:true, paidAt:now } : {});
      } else {
        if(w&&num(amount)>0) h[w]=r2(num(h[w])+num(amount)); else h=null;
        if(!e) log[jobId]=Object.assign({ pm:pm||'', amount:num(amount), at:now, by:'recorded by hand', paid:true, paidAt:now }, h?{ hand:h }:{});
        else if(e.checkId||e.checkId2) log[jobId]=Object.assign({}, e, h?{ hand:h }:{});   /* its own check still waits: that one is not paid by this */
        else log[jobId]=Object.assign({}, e, { paid:true, paidAt:now }, h?{ hand:h }:{}, h&&e.hand&&!e.restAt?{ amount:num(h[low(e.pm)]) }:{}, h&&!e.hand?{ restAt:now }:{});
      }
"""),
 ('the check that paid it', 1,
r"""  window._gcRecordEmployeePayment = function(empName, amount, kind, note, jobId){
    if(jobId && /commission/i.test(kind||'commission') && window._gcMarkCommissionPaid) window._gcMarkCommissionPaid(jobId, empName, amount);""",
r"""  window._gcRecordEmployeePayment = function(empName, amount, kind, note, jobId, checkId){
    if(jobId && /commission/i.test(kind||'commission') && window._gcMarkCommissionPaid) window._gcMarkCommissionPaid(jobId, empName, amount, checkId);"""),
 ('check written', 1,
r"""(chk.ref||'')+' (check written)', chk.jobId||undefined);""",
r"""(chk.ref||'')+' (check written)', chk.jobId||undefined, chk.id);"""),
 ('to-do', 1,
r"""      if(!_cw) return;
      items.push({priority:'high', icon:'\uD83D\uDCB0', text:'Commission ready: '+fmt$(_cw.amount)+' to '+(_cw.pm||job.pm||'PM'), sub:(job.name||'')+' \u2014 job fully paid & thank-you sent', tag:'Commission', action:"if(window._gcOpenOwnerFinancials)window._gcOpenOwnerFinancials()"});
""",
r"""      var _ce = window._gcCommLog ? window._gcCommLog()[job.id] : null;
      if(!_cw && window._gcCommRestOpen && window._gcCommRestOpen(_ce)) items.push({priority:'high', icon:'\uD83D\uDCB0', text:'Commission: '+fmt$(window._gcCommTotal(_ce))+' was paid by hand to '+(_ce.pm||'the PM')+', the rest is not worked out yet', sub:(job.name||'')+(_ce.restWhy?' \u2014 '+_ce.restWhy:''), tag:'Commission', action:"if(window._gcOpenOwnerFinancials)window._gcOpenOwnerFinancials()"});
      if(!_cw) return;
      (_cw.all||[_cw]).forEach(function(c){ items.push({priority:'high', icon:'\uD83D\uDCB0', text:'Commission ready: '+fmt$(c.amount)+' to '+(c.pm||job.pm||'PM')+(c.hand>0?' ('+fmt$(c.hand)+' was also paid by hand: check the amount)':''), sub:(job.name||'')+' \u2014 job fully paid & thank-you sent', tag:'Commission', action:"if(window._gcOpenOwnerFinancials)window._gcOpenOwnerFinancials()"}); });
"""),
 ('the ledger as a map', 1,
r"""function commissionLog(){ return ls('gc_commission_paid','{}')||{}; }""",
r"""function commissionLog(){ return window._gcCommLog ? window._gcCommLog() : (ls('gc_commission_paid','{}')||{}); }"""),
 ('engine: the rest', 1,
r"""  if(log[pid] && !opts.force) return {ok:false, why:'commission already worked out for this job', already:log[pid]};
""",
r"""  var had=(log[pid]&&log[pid].hand)||null;   /* COMMSEEN 2: what was paid by hand comes off, person by person */
  if(log[pid] && !opts.force && !window._gcCommRestOpen(log[pid])) return {ok:false, why:'commission already worked out for this job', already:log[pid]};
"""),
 ('engine: take it off', 1,
r"""  if(!(amt>0) && !_bring) return {ok:false, why:(_sh&&_sh.method==='unbilled')?'nothing billed yet — no commission':'no commission owed on this job', calc:calc, costs:costs, pay:_sh};
""",
r"""  if(!(amt>0) && !_bring) return {ok:false, why:(_sh&&_sh.method==='unbilled')?'nothing billed yet — no commission':'no commission owed on this job', calc:calc, costs:costs, pay:_sh};
  var _full=r2(n(amt)+(_bring?n(_bring.bringerAmt):0)), _hn='';
  if(had){
    var _off=function(nm){ return n(had[String(nm||'').trim().toLowerCase()]); };
    amt=Math.max(0, r2(amt-_off(pm)));
    if(_bring){ var _ba=Math.max(0, r2(n(_bring.bringerAmt)-_off(_bring.bringer))); _bring=_ba>0?Object.assign({}, _bring, {bringerAmt:_ba}):null; }
    if(!(amt>0) && !_bring){ log[pid]=Object.assign({}, log[pid], {restAt:new Date().toISOString(), full:_full, restWhy:''}); put('gc_commission_paid', log); return {ok:false, settled:true, why:'the whole commission was already paid by hand'}; }
    _hn=' (the rest: '+Object.keys(had).map(function(k){ return money(had[k]); }).join(' + ')+' was paid by hand before)';
  }
"""),
 ('engine: the note on the check', 1, r"""(_bring?' (handoff, running it)':''), jobId:pid, payDate:payDate });""", r"""(_bring?' (handoff, running it)':'')+_hn, jobId:pid, payDate:payDate });"""),
 ('engine: the note on the second check', 1, r"""' — handoff, brought in', jobId:pid, payDate:_pd2 });""", r"""' — handoff, brought in'+_hn, jobId:pid, payDate:_pd2 });"""),
 ('engine: the ledger', 1,
r"""             structure:calc.structureUsed, collected:col.paid };
  put('gc_commission_paid', log);
""",
r"""             structure:calc.structureUsed, collected:col.paid };
  if(had) Object.assign(log[pid], { hand:had, handDone:Object.assign({}, had), restAt:log[pid].at, full:_full });
  put('gc_commission_paid', log);
"""),
 ('sweep', 1,
r"""    if(log[p.id]){ skipped++; continue; }
""",
r"""    var _part=window._gcCommRestOpen(log[p.id]);
    if(log[p.id] && !_part){ skipped++; continue; }
"""),
 ('sweep: say why', 1,
r"""    if(r && r.ok) done.push(r);
  }
  if(!quiet){
    console.log('%c[GC] commission sweep'""",
r"""    if(r && r.ok) done.push(r);
    else if(_part && r && !r.settled){   /* the rest is not worked out: the office sees why on the To-Do; no commission by the rules = nothing left */
      var _L=commissionLog(), _e=_L[p.id], _w=String(r.why||''), _no=r.history||/gets no commission|is an owner|has left|no commission owed/i.test(_w);
      if(_e && (_no || _e.restWhy!==_w)){ _L[p.id]=Object.assign({}, _e, _no?{restAt:new Date().toISOString()}:{}, {restWhy:_w}); put('gc_commission_paid', _L); }
    }
  }
  if(!quiet){
    console.log('%c[GC] commission sweep'"""),
 ('job profit', 1,
r"""    if(log[pid]){ commission=n(log[pid].amount); commTo=log[pid].pm||''; }""",
r"""    if(log[pid]){ commission=window._gcCommTotal ? window._gcCommTotal(log[pid]) : n(log[pid].amount); commTo=log[pid].pm||''; }"""),
 ('my data', 1,
r"""        var lg = log[p.id], paid = !!(lg && (lg.paid === true || lg.paidAt || lg.checkNo)), queued = q.some(function(x){ return x && String(x.jobId || x.pid) === String(p.id) && /entered|queued/i.test(s(x.status)); });
        var done = /complete|closed|done/i.test(s(p.status));
        var state = paid ? 'paid' : queued ? 'check queued' : done ? 'earned — pending' : 'job running';
        return { name: s(p.name), po: s(p.autoPO || p.po), share: Math.max(0, share), state: state,""",
r"""        var of = W._gcCommOf(p.id, u.name, share);   /* COMMSEEN 2: this person's own check, not the other one's */
        var done = /complete|closed|done/i.test(s(p.status));
        var state = of.paid ? 'paid' : of.queued ? 'check queued' : of.got > 0 ? 'part paid' : done ? 'earned — pending' : 'job running';
        return { name: s(p.name), po: s(p.autoPO || p.po), share: Math.max(0, share), got: of.paid ? Math.max(0, share) : Math.min(Math.max(0, share), of.got), state: state,"""),
 ('my data totals', 1,
r"""if (r.state === 'paid') out.paid += r.share; else if (r.state !== 'job running') out.pending += r.share;""",
r"""out.paid += r.got; if (r.state !== 'job running') out.pending += r.share - r.got;"""),
 ('my data lists', 1, r"""  var jobs = myJobsOf(u), log = commLog(), q = checkQueue(), out = {""", r"""  var jobs = myJobsOf(u), out = {"""),
 # tools/leadsrc_tail.js carries the next three word for word
 ('lead source: only a hand payment', 1, r"""  var pid = s(j.id), e = paidLog()[pid]; if (!e) return""", r"""  var pid = s(j.id), e = paidLog()[pid], hp = Number(((e && e.hand) || {})[s(e && e.pm).toLowerCase()]) || 0; if (!e || (e.hand && !e.checkId && !e.checkId2)) return"""),
 ('lead source: what was paid by hand', 1, r"""newSource: choice, newAmount: calc.pmShare });""", r"""newSource: choice, newAmount: Math.max(0, calc.pmShare - hp) });"""),
 ('lead source: kept', 1, r"""    delete log[pid]; lsPut('gc_commission_paid', log);
    try { if (W._supaUpsert)""", r"""    if (e.hand) log[pid] = { pm: e.pm, amount: hp, at: e.at, by: e.by, hand: e.hand, paid: true }; else delete log[pid];   /* a part paid by hand stays on file */
    lsPut('gc_commission_paid', log);
    try { if (W._supaUpsert)"""),
 # tools/pmpaycheck_tail.js carries the next four word for word
 ('pay check: runner', 1, r"""payDate:d, share:'runner' });""", r"""payDate:d, share:'runner', checkId:s(e.checkId) });"""),
 ('pay check: handoff', 1, r"""payDate:d, share:'handoff' });""", r"""payDate:d, share:'handoff', checkId:s(e.checkId2) });"""),
 ('pay check: its own check', 1, r"""function writtenCheck(queue, name, pid){
  var w = low(name);
""", r"""function writtenCheck(queue, name, pid, checkId){
  var w = low(name), own = checkId ? arr(queue).filter(function(c){ return c && s(c.id) === checkId; })[0] : null;
  if(own) return /^(written|signed)$/.test(low(own.status)) ? own : null;   /* the ledger's own check, not another one of the same job */
"""),
 ('pay check: ask for it', 1, r"""writtenCheck(o.checkQueue, pm.name, e.pid)""", r"""writtenCheck(o.checkQueue, pm.name, e.pid, e.checkId)"""),
]
src = open(path, encoding='utf-8', newline='').read()
todo = [e for m, e in ((MARK, EDITS), (MARK2, MORE)) if m not in src]
if not todo:
    print('already patched'); sys.exit(0)
for edits in todo:
    for name, want, old, new in edits:
        n = src.count(old)
        if n != want: sys.exit('COMMSEEN: "%s" found %d times, expected %d — nothing written' % (name, n, want))
        src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: COMMSEEN')
