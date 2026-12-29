#!/usr/bin/env python3
"""tools/patch_PAYFULL2.py [dir] — patch PAYFULL2: the own check, its register line, the check run settings and the wording of the pay lists after the second look.
Runs after tools/patch_PAYFULL.py (whose end block, tools/payfull_tail.js, changed with it). Idempotent: a second run says "already patched"."""
import os, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
P, B = os.path.join(D, 'index.html'), os.path.join(D, 'tools', 'adppay_block.js')
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def wr(p, x): open(p, 'w', encoding='utf-8', newline='').write(x)
t = rd(P); b = rd(B)
if 'patch PAYFULL2' in t: print('PAYFULL2: already patched'); sys.exit(0)
def rep(a, c, block=False):
    global t, b
    assert t.count(a) == 1, (t.count(a), a[:140]); t = t.replace(a, c)
    if block: assert b.count(a) == 1, ('block', b.count(a), a[:140]); b = b.replace(a, c)
# 1. the register takes a line only with its amount
rep("updatedAt:new Date().toISOString() }, exp._gone ? ", "amt:_s1.amt!=null&&_s1.amt!==''?_s1.amt:_s1.amount, updatedAt:new Date().toISOString() }, exp._gone ? ")
# 2. every reconcile pass looks at the lines of own checks and part paid bills (a line another computer made, a register that was not here yet)
rep("var _hadDay = {}, _bareSrc = function(v){ return String(v || '').replace(/^(SUB_|SUPPLIER_)/, ''); };", "var _hadDay = {}, _regLine = {}, _bareSrc = function(v){ return String(v || '').replace(/^(SUB_|SUPPLIER_)/, ''); };")
rep("(r && r.srcInvId && r.paidDate && !r.deleted && String(r.status || '').toLowerCase() === 'paid') _hadDay[_bareSrc(r.srcInvId)] = r.paidDate; }); }catch(e){}",
    "(r && r.srcInvId && !r.deleted) (_regLine[_bareSrc(r.srcInvId)] = _regLine[_bareSrc(r.srcInvId)] || []).push(r); if(r && r.srcInvId && r.paidDate && !r.deleted && String(r.status || '').toLowerCase() === 'paid') _hadDay[_bareSrc(r.srcInvId)] = r.paidDate; }); }catch(e){}")
rep("""      // 3. CHANGE ORDERS (if not already invoiced) -> income
      changeOrders.forEach(""", """      /* patch PAYFULL2: the line of a bill that only stood for our own check goes with it; a part paid bill's line says how much is paid and with which checks */
      invoices.forEach(function(iv){
        if(!iv || iv.type!=='sub' || deletedInv[iv.id]) return;
        var ln=_regLine[iv.id], st=(iv.status||'').toLowerCase(); if(!ln) return;
        if(iv.source==='own-check' && /^void/.test(st)){ _offer({ srcInvId:iv.id, amt:parseFloat(iv.amt||iv.amount)||0, _gone:1, joinedTo:iv.joinedTo||'' }); return; }
        if(st==='paid' || /^(draft|void|voided|deleted|denied|rejected)$/.test(st)) return;
        var rows=(Array.isArray(iv.payments)?iv.payments:[]).filter(function(x){ return x && !x.voided && !x.deleted && !/^void|pending|failed/i.test(String(x.status||'')); }), sum=Math.round(rows.reduce(function(t,x){ return t+(parseFloat(x.amount!=null?x.amount:x.amt)||0); },0)*100)/100;
        if(ln.every(function(r){ return String(r.status||'').toLowerCase()==='paid' || Math.abs((parseFloat(r.paidSoFar)||0)-sum)<0.005; })) return;
        _offer({ srcInvId:iv.id, amt:parseFloat(iv.amt||iv.amount)||0, _sofar:1, paidSoFar:sum, checks:rows.map(function(y){ return { no:String(y.checkNo||y.ref||''), date:String(y.date||'').slice(0,10), amount:parseFloat(y.amount!=null?y.amount:y.amt)||0, account:String(y.account||'') }; }) });
      });

      // 3. CHANGE ORDERS (if not already invoiced) -> income
      changeOrders.forEach(""")
# 3. a void bill is no proof of payment, and it is not turned back to paid by an older copy
rep("""  var paid={}, said={};
  function scan(list){
    (list||[]).forEach(function(iv){
      if(iv && iv.id!=null && """, """  var paid={}, said={}, isVoid=function(iv){ return !!iv && (iv.deleted===true || /^(void|voided)$/i.test(String(iv.status||''))); };   /* patch PAYFULL2 */
  function scan(list){
    (list||[]).forEach(function(iv){
      if(iv && iv.id!=null && !isVoid(iv) && """)
rep("        if(knowsMore(iv)) return;   /* patch PAIDBACK */", "        if(isVoid(iv) && (iv.joinedTo || iv.source==='own-check' || !(said[iv.id]||[]).some(function(p){ return String(p.updatedAt||'')>String(iv.updatedAt||''); }))) return;   /* patch PAYFULL2: voided later than any copy that says paid */\n        if(knowsMore(iv)) return;   /* patch PAIDBACK */")
# 4. check run settings: what went to the bank and the pay-now log only grow
rep("  async function join(k, mine, cloud){ var v = await join3(k, mine, cloud), C = window._gcCheckCounter;", """  /* patch PAYFULL2: the bank payment files and the pay-now log are a history: both copies' lines stay, whatever one computer had not loaded yet */
  function history(v, mine, cloud){
    if(!isObj(v)) return v; var out = v;
    [['bankFiles', function(x){ return x.date + '|' + x.at; }, 24], ['payNowLog', function(x){ return x.at + '|' + x.invId; }, 0]].forEach(function(h){
      var m = isObj(mine) && Array.isArray(mine[h[0]]) ? mine[h[0]] : [], c = isObj(cloud) && Array.isArray(cloud[h[0]]) ? cloud[h[0]] : []; if(!m.length && !c.length) return;
      var by = {}, l = []; c.concat(m).forEach(function(x){ if(!isObj(x)) return; var k = h[1](x), o = by[k]; if(!o){ by[k] = Object.assign({}, x); l.push(by[k]); return; } if(x.off) o.off = Object.assign({}, x.off, o.off); });
      l.sort(function(a, b){ return String(a.at) < String(b.at) ? -1 : String(a.at) > String(b.at) ? 1 : 0; }); if(h[2]) l = l.slice(-h[2]);
      if(!same(l, v[h[0]])){ if(out === v) out = Object.assign({}, v); out[h[0]] = l; } });
    return out;
  }
  async function join(k, mine, cloud){ var v = await join3(k, mine, cloud), C = window._gcCheckCounter; if(k === 'gc_checkrun_settings') v = history(v, mine, cloud);""")
# 5. Enter invoice on the phone / job page: the day the sub turned it in
rep("""      field('_ifDate','Date',window._gcDay(),'','date')+
      '<div style="margin-bottom:14px;"><label style="color:#8fa8c4;font-size:12px;font-weight:700;display:block;margin-bottom:5px;">Attach a photo of the invoice""", """      field('_ifDate','Date',window._gcDay(),'','date')+
      (kind==='cash'?'':field('_ifRecv','Day the sub turned it in (decides the payday)',window._gcSubPay?window._gcSubPay.today():window._gcDay(),'','date'))+   /* patch PAYFULL2 */
      '<div style="margin-bottom:14px;"><label style="color:#8fa8c4;font-size:12px;font-weight:700;display:block;margin-bottom:5px;">Attach a photo of the invoice""")
rep("recvDate:(window._gcSubPay?window._gcSubPay.today():v('_ifDate')),", "recvDate:(function(){ var t0=window._gcSubPay?window._gcSubPay.today():window._gcDay(), d0=v('_ifRecv'); return /^\\d{4}-\\d\\d-\\d\\d$/.test(d0) && d0<=t0 && Date.parse(t0)-Date.parse(d0)<=60*864e5 ? d0 : t0; })(),")
# 6. the pay lists: a waiting bill also says which paper is missing; the schedule in words
rep("row.why = SPR() ? SPR().waitText(iv) : 'not approved yet'", "row.why = SPR() ? (SPR().waitFull||SPR().waitText)(iv) : 'not approved yet'", True)
rep("row.why=SPR?SPR.waitText(iv):'not approved yet'", "row.why=SPR?(SPR.waitFull||SPR.waitText)(iv):'not approved yet'")
rep("""' + esc(l.schedule) + '</td>'""", """' + esc(({ weekly: 'Payroll Fridays', payroll: 'Same as payroll', manual: 'Per invoice', terms: 'Its own terms' })[l.schedule] || l.schedule) + '</td>'""", True)
rep("""+'<td style="'+td+'color:#b45309;font-weight:600;">'+esc(r.why||'')+""", """+'<td style="'+td+'color:#b45309;font-weight:600;white-space:normal;min-width:180px;max-width:360px;">'+esc(r.why||'')+""")
rep("""+'<td style="'+td+'color:#b45309;font-weight:600;">'+esc(r.why)+'</td></tr>'""", """+'<td style="'+td+'color:#b45309;font-weight:600;white-space:normal;">'+esc(r.why)+'</td></tr>'""") if """+'<td style="'+td+'color:#b45309;font-weight:600;">'+esc(r.why)+'</td></tr>'""" in t else rep("""<td style="'+td+'color:#b45309;font-weight:600;">'+esc(r.why)+'</td></tr>'""", """<td style="'+td+'color:#b45309;font-weight:600;white-space:normal;">'+esc(r.why)+'</td></tr>'""")
# 7. the check day bar says what the list says
rep("  try{ _due = await window._gcChecksDue(today()); _dueAt=Date.now(); }catch(e){}\n", "  try{ _due = await window._gcChecksDue(today()); _dueAt=Date.now(); }catch(e){}\n  try{ var _bt=document.querySelector('[data-cr-bar]'), _bn=_due?_due.subs.length+_due.payroll.length:0; if(_bt && _due){ if(_bn) _bt.textContent=barText(_bn); else _bt.parentNode.remove(); } }catch(e){}   /* patch PAYFULL2: a bill approved since */\n")
rep("async function refreshDue(){", "function barText(n){ return '🖊 It’s check day — '+n+' check'+(n>1?'s':'')+' to write, '+money(_due.total)+' total.'; }\nasync function refreshDue(){")
rep("bar.innerHTML='<span>🖊 It’s check day — '+n+' check'+(n>1?'s':'')+' to write, '+money(_due.total)+' total.</span>'", "bar.innerHTML='<span data-cr-bar>'+barText(n)+'</span>'")
rep("      if(!_due) await refreshDue();\n      var n=_due?(_due.subs", "      await refreshDue();   /* patch PAYFULL2: as of now */\n      var n=_due?(_due.subs")
wr(P, t); wr(B, b); print('PAYFULL2: patched')
