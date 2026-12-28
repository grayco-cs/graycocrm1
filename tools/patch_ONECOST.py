#!/usr/bin/env python3
"""tools/patch_ONECOST.py — patch ONECOST (owner 12/27, scorecard answer 1: a bill is a job cost once it is APPROVED, not only once it is
paid; every screen shows the same job cost to the cent).
  onesource-core.js   the one count (tools/onecost_core.js, word for word): cost.rows / cost.jobs; the Data check's jobCostTotal uses it
  index.html          the cost engine (_gcSpendRows: dashboard, Job Profit, P&L, year pages, budgets) counts with it, and
                      window._gcJobCost(jobId) = { total, paid, open, waiting } for the job page, phone, job costing, cost codes, PM pay pages
  NOT changed         what a commission is worked out with (_gcJobSpent, _gcJobCostsSync, _gcJobExpenses): a commission never moves by
                      itself. Where the two differ the pay pages say so in one short line.
usage: python3 tools/patch_ONECOST.py   (idempotent: a second run says "already patched")."""
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H); M = 'patch ONECOST'
def rd(p): return open(os.path.join(R, p), encoding='utf-8', newline='').read()
def go(name, pairs):
    P = os.path.join(R, name)
    if not os.path.exists(P): print(name + ': not here'); return
    t = rd(name)
    if M in t: print(name + ': already patched'); return
    for a, b, *n in pairs:
        n = n[0] if n else 1
        if t.count(a) != n: print('patch_ONECOST: %s has a place %d times (want %d): %s' % (name, t.count(a), n, a[:150].replace('\n', ' / '))); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched ONECOST')
OLD_TOTAL = rd('onesource-core.js') if M not in rd('onesource-core.js') else ''
def core():
    if not OLD_TOTAL: print('onesource-core.js: already patched'); return
    a = OLD_TOTAL.index('function jobCostTotal(D, p){'); b = OLD_TOTAL.index('\n}\n', a) + 3
    go('onesource-core.js', [(OLD_TOTAL[a:b], rd('tools/onecost_core.js') + "function jobCostTotal(D, p){\n  if (!D.__cost) D.__cost = costJobs(costRows({ expenses: D.expenses, register: D.register, invoices: D.invs }));\n  return (D.__cost[s(p.id)] || { total: 0 }).total;\n}\n"),
      ("return { STAGES: STAGES, CO_IDS: CO_IDS, inv: inv,", "return { STAGES: STAGES, CO_IDS: CO_IDS, inv: inv, cost: cost, jobCostTotal: jobCostTotal,"),
      ("    docs: arr(d.projectDocs),\n", "    register: arr(d.gcAcctRegister),   /* patch ONECOST: the bank lines, for a job's cost */\n    docs: arr(d.projectDocs),\n")])
core()

# ── index.html: the page's cost engine ──
ENGINE = r"""  /* patch ONECOST: every cost once, counted by the shared rule (onesource-core.js, cost.rows). allCosts() is read once per run of the
     page's code and kept while the records are the same; views = the rows every report reads (a bill with no cost line of its own is
     shown as the bill, on the day it came in). */
  var OC = { run: 0, sig: '', at: 0, v: null };
  function costSig(){
    try{ if(window._gcCostGate) window._gcCostGate({}); }catch(e){}
    var h = (window.__gcCostGateVer||0) + '|', c = window._crm || {};
    [c.expenses, c.invoices, regCache].forEach(function(l){
      var n = 0, a = 0, k = 0, i, e, t, j; l = Array.isArray(l) ? l : [];
      for(i=0; i<l.length; i++){ e = l[i]; if(!e) continue; n++; a += (parseFloat(e.amt!=null ? e.amt : e.amount)||0) * (1 + i % 97); t = (e.status||'') + (e.pid||'') + (e.date||'') + (e.subInvId||'') + (e.type||'') + (e.deleted?'x':'') + (e.archived?'y':'') + (e._pmDenied?'z':'') + (e.amountPaid||'') + (e.openBalance||'') + (e.category||'') + (e.overhead?'o':''); for(j=0; j<t.length; j++) k = (k*31 + t.charCodeAt(j)) | 0; }
      h += n + ':' + a.toFixed(2) + ':' + k + '|';
    });
    return h;
  }
  function allCosts(){
    var K = window.GCOneSrc && window.GCOneSrc.cost; if(!K) return null;
    if(OC.run && OC.v) return OC.v;
    OC.run = 1; try{ Promise.resolve().then(function(){ OC.run = 0; }); }catch(e){ OC.run = 0; }
    var sig = costSig(), now = Date.now(); if(OC.v && OC.sig === sig && now - OC.at < 15000) return OC.v;
    try{ repairPids(); }catch(_e){}
    var c = window._crm || {}, dead = {}, T = window._gcIsTombstoned; try{ (JSON.parse(localStorage.getItem('gc_deleted_expenses')||'[]')||[]).forEach(function(x){ dead[x] = 1; }); }catch(e){}
    var r = K.rows({ expenses: c.expenses, register: regCache, invoices: (c.invoices||[]).concat(c.invs||[]), gate: window._gcCostGate,
      spend: function(e){ return isSpendAny(e) && !(num(e.amt!=null ? e.amt : e.amount)<0 && !e.__reg && window._gcIsMoneyIn && window._gcIsMoneyIn(e)); },
      gone: function(e, bill){ try{ var id = e.id || e._id; if(bill) return !!(T && (T('invs', id) || T('invoices', id))); if(dead[id]) return true; if(!T) return false; if(T('expenses', id)) return true; if(e.__reg){ if(T('gcAcctRegister', id)) return true; var src = String(e.srcInvId||'').replace(/^(EXPENSE_|SUB_)/,''); return !!(src && (T('expenses', src) || T('invs', src) || T('invoices', src))); } }catch(x){} return false; } });
    r.rows.forEach(function(x){
      var e = x.e, b = x.bill, o;
      if(b && !x.line){ o = x.reg ? Object.assign({}, x.reg) : { type: 'expense', category: String(b.type).toLowerCase()==='sub' ? 'Subcontractor Invoice' : 'Material Purchase' };
        x.v = Object.assign(o, { id: b.id, pid: x.pid, amt: x.amt, amount: x.amt, date: x.on || o.date || '', vendor: b.sub || b.supplier || b.vendor || o.vendor || '', desc: b.desc || b.description || o.desc || ('Bill ' + (b.invNum || b.num || '')).trim(), po: b.po || '', invNum: b.invNum || b.num || '', status: b.status || '', costCode: b.costCode, subId: b.subId, __subInv: b.id, __reg: false, __bill: true }); }
      else x.v = Math.abs(num(e.amt!=null ? e.amt : e.amount) - x.amt) > 0.004 ? Object.assign({}, e, { amt: x.amt, amount: x.amt }) : e;
      x.oh = isOverhead(x.v);
    });
    r.jobs = K.jobs(r); r.by = null; OC.v = r; OC.sig = sig; OC.at = now; return r;
  }
  function fromOne(one, opts){
    var rows = [], total = 0, byCat = {}, byJob = {}, nowY = new Date().getFullYear();
    one.rows.forEach(function(x){
      if(!opts.includeUnassigned && !x.pid && !x.oh) return;
      if(opts.jobsOnly && (x.oh || !x.pid)) return;
      if(opts.year){ var y = x.on ? parseInt(x.on.slice(0,4),10) : null; if(y !== null && y !== opts.year) return; if(y === null && opts.year !== nowY) return; }
      if(opts.pidSet && x.pid && !opts.pidSet[x.pid] && !x.oh) return;
      total += x.amt; rows.push(x.v);
      var cat = String(x.v.category||'(none)'); byCat[cat] = (byCat[cat]||0) + x.amt;
      var job = x.pid||'(overhead)'; byJob[job] = (byJob[job]||0) + x.amt;
    });
    return { total: Math.round(total*100)/100, rows: rows, copies: Math.max(0, allRows().length - one.rows.length), byCat: byCat, byJob: byJob, listSize: allRows().length };
  }
  /* THE job cost, for every screen: { total, paid, open (approved, not paid yet), waiting (for approval: not a cost), n } */
  window._gcJobCost = function(pid){ var z = { total: 0, paid: 0, open: 0, waiting: 0, n: 0 }; try{ var r = allCosts(); return (r && r.jobs[String(pid==null?'':pid)]) || z; }catch(e){ return z; } };
  /* the rows behind it: [{ v: the row, amt, on, bill, line }] */
  window._gcJobCostRows = function(pid){ try{ var r = allCosts(); if(!r) return []; if(!r.by){ r.by = {}; r.rows.forEach(function(x){ if(x.pid) (r.by[x.pid] = r.by[x.pid] || []).push(x); }); } return r.by[String(pid)] || []; }catch(e){ return []; } };
  /* one short line under a number: what is paid and what is not */
  window._gcCostRegister = function(){ return regCache; };
  window._gcJobCostNote = function(pid, money){ var c = window._gcJobCost(pid); return c.open > 0.004 ? 'Paid ' + money(c.paid) + ' · approved, not paid yet ' + money(c.open) : ''; };

  function compute(opts){
    opts = opts || {};
    try{ var _one = allCosts(); if(_one) return fromOne(_one, opts); }catch(_e1){ try{ console.warn('[GC] job cost', _e1); }catch(_e2){} }
"""
JC = "window._gcJobCost"
def page():
    I = []
    a = lambda x, y, *n: I.append((x, y) + n)
    a("  function compute(opts){\n    opts = opts || {};\n    try{ repairPids(); }catch(_e){}\n", "  /* patch ONECOST */\n" + ENGINE + "    try{ repairPids(); }catch(_e){}\n")
    # the job page, the project lists, the weekly report
    a("const H=window.__gcSpentMap[g]||0,_=window.__gcContractMap[g]||0;", "const H=window._gcJobCost?window._gcJobCost(g).total:window.__gcSpentMap[g]||0/* patch ONECOST */,_=window.__gcContractMap[g]||0;")
    a("  tiles.push({ l: 'Spent', v: ue(kt.spent) });\n", "  tiles.push({ l: 'Spent', v: ue(kt.spent), h: (window._gcJobCostNote && j && window._gcJobCostNote(j.id, ue)) || undefined });   /* patch ONECOST */\n")
    # alerts
    a("var _spent=(window.__gcSpentMap&&window.__gcSpentMap[p.id])||0;", "var _spent=window._gcJobCost?window._gcJobCost(p.id).total:(window.__gcSpentMap&&window.__gcSpentMap[p.id])||0;   /* patch ONECOST */")
    a("var spent=invoices.filter(function(i){return i.pid===p.id}).reduce(function(a,i){return a+(parseFloat(i.amt)||0)},0);", "var spent=window._gcJobCost?window._gcJobCost(p.id).total:0;   /* patch ONECOST: the job's cost (was every invoice on the job, the customer's too) */")
    a("var expenses2=(crm.expenses||[]).filter(", "var expenses2=window._gcJobCost?window._gcJobCost(p.id).total:(crm.expenses||[]).filter(")
    a("var spent = _expenseData.filter(function(e){return e.pid===p.id;})", "var spent = window._gcJobCost ? window._gcJobCost(p.id).total : _expenseData.filter(function(e){return e.pid===p.id;})")
    # payments dashboard, P&L by job, estimated and actual
    a("var spent = window._gcJobSpent ? window._gcJobSpent(p.id) : expenses.filter(", "var spent = window._gcJobCost ? window._gcJobCost(p.id).total : expenses.filter(")
    a("    var exp = periodExpAll.filter(function(e){return e.pid===p.id;}).reduce(", "    var exp = window._gcYearMoney && window._gcJobCost ? window._gcYearMoney.costs(_selYear, [p], _selMonth === '' ? null : parseInt(_selMonth, 10) + 1) : periodExpAll.filter(function(e){return e.pid===p.id;}).reduce(")
    a("    var exp = DATA.expenses.filter(function(e){return e.pid===p.id&&e.status!=='denied';}).reduce(", "    var exp = window._gcJobCost ? window._gcJobCost(p.id).total : DATA.expenses.filter(function(e){return e.pid===p.id&&e.status!=='denied';}).reduce(")
    # My Pay Record: the pay keeps its own math
    a("'Contract: '+money(c.revenue)+'  \\u2022  Costs: '+money(c.costs)+'  \\u2022  Profit: '+money(c.profit)+'<br>'+", "(function(){ var jc=window._gcJobCost?window._gcJobCost(r.job.id).total:c.costs, off=Math.abs(jc-c.costs)>0.5;   /* patch ONECOST: the job's own cost; the pay's math is not changed */\n             return 'Contract: '+money(c.revenue)+'  \\u2022  Costs: '+money(jc)+'  \\u2022  Profit: '+money(c.profit-(jc-c.costs))+'<br>'+(off?'<span data-onecost=\"pay\">This pay is figured on costs of '+money(c.costs)+'</span><br>':''); })()+")
    # My Financials, the single-job money page
    a("var costs=window._gcJobSpent?window._gcJobSpent(p.id):expenses.filter(", "var costs=window._gcJobCost?window._gcJobCost(p.id).total:expenses.filter(")
    a("var costs=window._gcJobSpent?window._gcJobSpent(job.id):expenses.reduce(", "var costs=window._gcJobCost?window._gcJobCost(job.id).total:expenses.reduce(")
    a("    var subCosts=subInv.filter(", "    var subCosts=window._gcJobCost?0:subInv.filter(")
    # profit & loss by job
    a("  try{ costs=await window._gcJobExpenses(pid); }catch(e){}\n\n  var commission=0, commTo='';", r"""  try{ if(window._gcJobCost && window._gcJobCostRows){   /* patch ONECOST: the same cost as every other screen */
    window._gcJobCostRows(pid).forEach(function(x){ var c=String(x.v.category||x.v.cat||x.v.type||'').toLowerCase(), ty=x.bill?String(x.bill.type||'').toLowerCase():'', k=ty==='sub'?'subs':ty==='supplier'?'supplies':/labor|labour|payroll|wage/.test(c)?'labor':/material|supply|supplies|lumber/.test(c)?'materials':'other'; costs[k]=r2(costs[k]+x.amt); });
    costs.total=window._gcJobCost(pid).total;
  } else costs=await window._gcJobExpenses(pid); }catch(e){}

  var commission=0, commTo='';""")
    # marketing: cost per job
    a("    else { cost[iv.pid] = (cost[iv.pid] || 0) + a; costCount[iv.pid] = (costCount[iv.pid] || 0) + 1; }\n  });\n", "    else if (!window._gcJobCost) { cost[iv.pid] = (cost[iv.pid] || 0) + a; costCount[iv.pid] = (costCount[iv.pid] || 0) + 1; }\n  });\n  if (window._gcJobCost) arr(D.projects || (window._crm && window._crm.projects)).forEach(function(p){ var c = p && p.id ? window._gcJobCost(p.id) : null; if (c && c.n) { cost[p.id] = c.total; costCount[p.id] = c.n; } });   /* patch ONECOST */\n")
    a("  arr(D.expenses).forEach(function(x){ if (deleted(x) || !x.pid || x.overhead) return; if (/payment|refund|transfer/", "  if (!window._gcJobCost) arr(D.expenses).forEach(function(x){ if (deleted(x) || !x.pid || x.overhead) return; if (/payment|refund|transfer/")
    # the health score
    a("spent = arr(ctx.expenses).filter(", "spent = ctx.spent != null ? num(ctx.spent) : /* patch ONECOST */ arr(ctx.expenses).filter(")
    a("  return H.score(p, { today: today(), invoices: arr(c.invoices),", "  return H.score(p, { today: today(), spent: window._gcJobCost ? window._gcJobCost(p.id).total : null, invoices: arr(c.invoices),")
    # job costing: the same rows; equipment on rent with no bill yet is committed, not spent
    a("rows = costRows(pid, o.expenses, o.invoices, o.isMoneyIn), eqPosted = {};", "rows = o.costs ? arr(o.costs).map(function(x){ var e = x.v || {}, b = x.bill, ty = b ? low(b.type) : ''; return { id: s(e.id), amt: x.amt, cat: ty === 'sub' ? 'subs' : classify(e), date: s(x.on || e.date).slice(0, 10), who: s(e.vendor || e.payee || e.from), desc: s(e.desc || e.description), src: b && !x.line ? ty + ' bill' : 'expense', eqId: s(e.eqId || e.equipmentId) }; }) /* patch ONECOST */ : costRows(pid, o.expenses, o.invoices, o.isMoneyIn), eqPosted = {}, eqOpen = 0;")
    a("      if (c) { actual.equipment += c; rows.push({ id: s(x.id), amt: r2(c), cat: 'equipment', date: s(x.delivered), who: s(x.vendor), desc: s(x.kind || x.type || 'Equipment'), src: 'equipment' }); }\n    });\n    var committed = zero();", "      if (c && o.costs) eqOpen += c; else if (c) { actual.equipment += c; rows.push({ id: s(x.id), amt: r2(c), cat: 'equipment', date: s(x.delivered), who: s(x.vendor), desc: s(x.kind || x.type || 'Equipment'), src: 'equipment' }); }\n    });\n    var committed = zero(); committed.equipment += eqOpen;   /* patch ONECOST: on rent, no bill yet */")
    a("changeOrders: ix ? ix.get('c', p.id) : c.changeOrders, billed: billed, revenue: revenue,\n", "changeOrders: ix ? ix.get('c', p.id) : c.changeOrders, billed: billed, revenue: revenue, costs: W._gcJobCostRows ? W._gcJobCostRows(p.id) : null,\n")
    a("'<div><span>Spent</span><b>' + money0(r.actual) + '</b></div><div><span>Projected cost</span>", "'<div><span>Spent</span><b>' + money0(r.actual) + '</b>' + (function(){ var c = W._gcJobCost ? W._gcJobCost(r.pid) : null; return c ? (c.open ? ' <small>paid ' + money2(c.paid) + ', not paid yet ' + money2(c.open) + '</small>' : '') + (c.waiting ? ' <small>waiting for approval ' + money2(c.waiting) + '</small>' : '') : ''; })() + '</div><div><span>Projected cost</span>")
    # what was spent, to the cent (a budget or a forecast stays in whole dollars)
    a("function money0(v){ var n = Math.round(num(v)); return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US'); }", "function money0(v){ var n = Math.round(num(v)); return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US'); }\nfunction money2(v){ var n = Math.round(num(v) * 100) / 100, w = n % 1 ? 2 : 0; return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: w, maximumFractionDigits: w }); }   /* patch ONECOST */")
    a("money0(r.actual)", "money2(r.actual)", 4); a("money0(c.actual)", "money2(c.actual)")
    # the expense inbox's job P&L
    a("  expenses().forEach(function(y){ if (y.pid !== pid || !spentRow(y)) return; var a = parseFloat(y.amt) || 0;", "  if (W._gcJobCostRows) W._gcJobCostRows(pid).forEach(function(x){ spent += x.amt; var c = s(x.v.category || x.v.cat) || 'Other'; byCat[c] = (byCat[c] || 0) + x.amt; });   /* patch ONECOST */\n  else expenses().forEach(function(y){ if (y.pid !== pid || !spentRow(y)) return; var a = parseFloat(y.amt) || 0;")
    # Accounting's drill list: a bill opens the bill
    a("amount:r.amount, kind:r.reg?'reg':'exp', id:r.id}; }", "amount:r.amount, kind:r.src&&r.src.__bill?'inv':r.reg?'reg':'exp', id:r.id}; }")
    PH(a); CC(a); MK(a); PAY(a)
    go('index.html', I)
def PH(a):   # tools/fieldportal.js, word for word
    a("  var spent = 0; try { spent = typeof W._gcJobSpent === 'function' ? num(W._gcJobSpent(pid)) : exp.reduce(", "  var one = typeof W._gcJobCost === 'function' ? W._gcJobCost(pid) : null;   /* patch ONECOST: the same cost as every screen */\n  var spent = 0; try { spent = one ? one.total : typeof W._gcJobSpent === 'function' ? num(W._gcJobSpent(pid)) : exp.reduce(")
    a("  var subPaid = sub.filter(function(iv){ return isPaid(iv) &&", "  var subPaid = one ? 0 : sub.filter(function(iv){ return isPaid(iv) &&")
    a("costs: spent + subPaid, invs: cli, cos: cos };", "costs: spent + subPaid, costNote: one ? [one.open > 0.004 ? 'Paid ' + usdc(one.paid) + ' · approved, not paid yet ' + usdc(one.open) : '', one.waiting > 0.004 ? 'Waiting for approval ' + usdc(one.waiting) + ' (not counted yet)' : ''].filter(Boolean).join(' · ') : '', invs: cli, cos: cos };")
    a("cell('Costs', usd(m.costs)) +", "cell('Costs', usdc(m.costs)) +")
    a("cell('Margin', m.margin == null ? '—' : m.margin + '%') : '') + '</div>' +\n    '<div class=\"gcfp-k\">Invoices (", "cell('Margin', m.margin == null ? '—' : m.margin + '%') : '') + '</div>' + (m.costNote ? '<div class=\"gcfp-mut\" data-m=\"costnote\">' + esc(m.costNote) + '</div>' : '') +\n    '<div class=\"gcfp-k\">Invoices (")
    a("function canProfit(p){ try { if (W._gcFieldSimple", "function usdc(n){ return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', Math.abs(n % 1) > 0.004 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 }); }   /* patch ONECOST: the cents show when there are any */\nfunction canProfit(p){ try { if (W._gcFieldSimple")
def MK(a):   # tools/matchok_tail.js
    a("cost = typeof W._gcJobSpent === 'function' ? num(W._gcJobSpent(pid)) : 0; } catch (e) {}\n    m = {", "cost = typeof W._gcJobCost === 'function' ? W._gcJobCost(pid).total : typeof W._gcJobSpent === 'function' ? num(W._gcJobSpent(pid)) : 0; } catch (e) {}   /* patch ONECOST */\n    m = {")
def CC(a):   # tools/costcodes_core.js + tools/costcodes_tail.js
    CCc(a); CCt(a)
def CCc(a):
    a("  rows = dedupe(rows);\n", "  rows = data.costs ? arr(data.costs).map(function(x){ return x.v; }) : dedupe(rows);   /* patch ONECOST: the job's own cost rows (sub and supplier bills too) */\n")
def CCt(a):
    a("    isSpend: typeof W._gcIsSpend === 'function' ? W._gcIsSpend : null,\n", "    isSpend: typeof W._gcIsSpend === 'function' ? W._gcIsSpend : null, costs: typeof W._gcJobCostRows === 'function' ? W._gcJobCostRows(pid) : null,   /* patch ONECOST */\n")
    a("  var sp = null; try { if (typeof W._gcJobSpent === 'function') sp = num(W._gcJobSpent(rep.pid)); } catch (e) {}", "  var sp = null; try { sp = typeof W._gcJobCost === 'function' ? W._gcJobCost(rep.pid).total : typeof W._gcJobSpent === 'function' ? num(W._gcJobSpent(rep.pid)) : null; } catch (e) {}")
def PAY(a):  # PM pay pages (React): the Costs column is the job's cost; the pay is worked out with what it always was
    JOB = "jobCost:window._gcJobCost?window._gcJobCost(%s.id).total:%s,"
    a("return{...at,revenue:Mt,costs:ea,profit:Mt-ea,", "return{...at,revenue:Mt,costs:ea," + JOB % ('at', 'ea') + "profit:Mt-ea,")
    a("return{...X,revenue:Re,costs:ze,profit:Re-ze,", "return{...X,revenue:Re,costs:ze," + JOB % ('X', 'ze') + "profit:Re-ze,")
    a("return{pm:ze,projects:J,totalRevenue:Ne,totalCosts:j,", "return{pm:ze,projects:J,totalRevenue:Ne,totalJobCost:J.reduce((at,Tt)=>at+Tt.jobCost,0)/* patch ONECOST */,totalCosts:j,")
    a("$e=Oe.reduce((ze,et)=>ze+et.totalCosts,0);if(T){", "$e=Oe.reduce((ze,et)=>ze+et.totalJobCost,0);if(T){")
    a("""["Costs",Te,u.red],[Pt?"Overhead":"Threshold\"""", """["Costs",ze.totalJobCost,u.red],[Pt?"Overhead":"Threshold\"""")
    a('["= Net Revenue",ue(j.netRevenue),""],["− Job Costs",ue(Te),u.red]', '["= Net Revenue",ue(j.netRevenue),""],[Math.abs(Te-ze.totalJobCost)>.5?"− Job costs this pay is figured on":"− Job Costs",ue(Te),u.red]')
    a('children:ue(at.costs)}),e.jsx("td",{style:{padding:"5px 10px",color:at.profit>=0?u.grn:u.red,fontWeight:600},children:ue(at.profit)})', 'children:[ue(at.jobCost),Math.abs(at.costs-at.jobCost)>.5&&e.jsxs("div",{"data-onecost":"pay",style:{fontSize:10,color:u.tx2},children:["pay is figured on ",ue(at.costs)]})]}),e.jsx("td",{style:{padding:"5px 10px",color:at.revenue-at.jobCost>=0?u.grn:u.red,fontWeight:600},children:ue(at.revenue-at.jobCost)})')
    a("totalCosts:ye,totalProfit:Te,pay:J,structure:Ne,details:j})=>{ze.payType;", "totalJobCost:ye,pay:J,structure:Ne,details:j})=>{const Te=ve-ye;ze.payType;")
    a('["Costs",ke,u.red],[Je?"Overhead ("', '["Costs",E.reduce((X,de)=>X+de.jobCost,0),u.red],[Je?"Overhead ("')
    a('["− Job Costs",ue(ke),u.red]', '[Math.abs(ke-E.reduce((X,de)=>X+de.jobCost,0))>.5?"− Job costs this pay is figured on":"− Job Costs",ue(ke),u.red]')
    a('children:ue(X.costs)}),e.jsx("td",{style:{padding:"5px 10px"},children:ue(Je?de==null?void 0:de.overhead:Oe)})', 'children:[ue(X.jobCost),Math.abs(X.costs-X.jobCost)>.5&&e.jsxs("div",{"data-onecost":"pay",style:{fontSize:10,color:u.tx2},children:["pay is figured on ",ue(X.costs)]})]}),e.jsx("td",{style:{padding:"5px 10px"},children:ue(Je?de==null?void 0:de.overhead:Oe)})')
    a('e.jsx("td",{style:{padding:"6px 10px"},children:ue(ke)})', 'e.jsx("td",{style:{padding:"6px 10px"},children:ue(E.reduce((X,de)=>X+de.jobCost,0))})')
    a('children:ue(ze.costs)})', 'children:ue(ze.projects.reduce((X,de)=>X+de.jobCost,0))})')
    a('["Spent",ue(X.totalSpent)]', '["Spent",ue(window._gcJobCost?X.projects.reduce((K,$e)=>K+window._gcJobCost($e.id).total,0):X.totalSpent)]')
    # Verify Job Costs (the last look before a job completes and pays): the shared count, to the cent, and what is still waiting
    a("/* ===== GrayCo Cost Verification — confirm all job costs before complete/pay ===== */\n(function(){\n  function money(n){ return '$'+Math.round(parseFloat(n)||0).toLocaleString(); }", "/* ===== GrayCo Cost Verification — confirm all job costs before complete/pay ===== */\n(function(){\n  function money(n){ n=parseFloat(n)||0; return (n<0?'-$':'$')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }")
    a(", bills={}; invoices.forEach(function(iv){ if(iv&&(iv.type==='sub'||iv.type==='supplier')) bills[iv.id]=iv; });\n    var totalCosts=window._gcJobCostsSync(jobId, function(r, a){ var b=r.subInvId?bills[r.subInvId]:(bills[r.id]===r?r:null);\n      if(b&&b.type==='supplier') supTotal+=a; else if(b||r.subInvId) subTotal+=a; else { var k=catOf(r); byCat[k]=(byCat[k]||0)+a; } });", ", jc=window._gcJobCost(jobId), totalCosts=jc.total;   /* patch ONECOST: the count every screen uses */\n    window._gcJobCostRows(jobId).forEach(function(x){ var b=x.bill;\n      if(b&&b.type==='supplier') supTotal+=x.amt; else if(b||x.e.subInvId) subTotal+=x.amt; else { var k=catOf(x.v||x.e); byCat[k]=(byCat[k]||0)+x.amt; } });")
    a("""    html+='<div style="display:flex;justify-content:space-between;font-size:14px;padding:8px 0 0;border-top:1px solid #1e3a5f;margin-top:6px;"><span style="color:#fff;font-weight:800;">Projected profit</span>""", """    if(jc.waiting) html+='<div style="display:flex;justify-content:space-between;font-size:13px;padding:5px 0;"><span style="color:#f0c451;">Waiting for approval, not counted yet</span><span style="color:#f0c451;font-weight:700;">'+money(jc.waiting)+'</span></div>';
    html+='<div style="display:flex;justify-content:space-between;font-size:14px;padding:8px 0 0;border-top:1px solid #1e3a5f;margin-top:6px;"><span style="color:#fff;font-weight:800;">Projected profit</span>""")
    # the classic P&L: a job's cost is the shared one; what is on no job stays as it was
    a("_Yx=y.filter(le=>!Ea.some(x=>x&&x.subInvId===le.id&&x.status!==\"denied\")).reduce((le,Mt)=>le+(parseFloat(Mt.amt)||0),0)", "_Yx=window._gcJobCost?H.filter(le=>![\"payment\",\"bill\",\"purchase\"].includes(le.type)&&!te.some(Mt=>Mt.id===le.pid)&&!(window._gcIsIncome&&window._gcIsIncome(le))).reduce((le,Mt)=>le+(parseFloat(Mt.amt)||0),0):/* patch ONECOST */y.filter(le=>!Ea.some(x=>x&&x.subInvId===le.id&&x.status!==\"denied\")).reduce((le,Mt)=>le+(parseFloat(Mt.amt)||0),0)")
    a("$e=de.reduce((le,Mt)=>le+((parseFloat(Mt.amt)||0)<0&&", "$e=window._gcJobCost?te.reduce((le,Mt)=>le+window._gcJobCost(Mt.id).total,0):de.reduce((le,Mt)=>le+((parseFloat(Mt.amt)||0)<0&&")
def L(f): r = []; f(lambda x, y, *n: r.append((x, y) + n)); return r
page()
go('tools/fieldportal.js', L(PH)); go('tools/matchok_tail.js', L(MK)); go('tools/costcodes_core.js', L(CCc)); go('tools/costcodes_tail.js', L(CCt))

# ── the server: the assistant's job money and the Monday owner scorecard ──
go('netlify/functions/_lib/brain-tools.js', [
  ("function jobMoney(d, p){\n", "/* patch ONECOST: a job's cost is the count every screen uses (/onesource-core.js cost); was cost lines + sub bills, a bill twice */\nconst COSTS = new WeakMap();\nfunction costsOf(d){ let c = COSTS.get(d); if (!c) { const K = require('../../../onesource-core.js').cost, r = K.rows({ expenses: d.expenses, invoices: d.invoices, register: d.register }); c = { rows: r.rows, jobs: K.jobs(r) }; COSTS.set(d, c); } return c; }\nfunction jobMoney(d, p){\n"),
  ("  const costs = exp.reduce((t, r) => t + num(r.amt != null ? r.amt : r.amount), 0) + subs.reduce((t, r) => t + invAmt(r), 0);\n", "  const jc = costsOf(d).jobs[pid] || { total: 0, open: 0, waiting: 0 }, costs = jc.total;\n"),
  ("  const client = inv.filter(isClientInv), subs = inv.filter(isSubInv);\n  const exp = d.expenses.filter(r => pidOf(r) === pid && !/denied|rejected|void/.test(low(r.status)));\n", "  const client = inv.filter(isClientInv);\n"),
  ("costToDate: r2(costs),", "costToDate: r2(costs), costApprovedNotPaid: r2(jc.open), costWaitingForApproval: r2(jc.waiting),"),
  (" else if (isSubInv(r)) { const di = invDate(r); if (inRange(di, from, to)) g(keyFor(di, pidOf(r), '')).costs += invAmt(r); }\n  });\n", "\n  });\n"),
  ("  d.expenses.forEach(r => { const di = ymd(r.date); if (inRange(di, from, to) && !/denied|rejected|void/.test(low(r.status))) g(keyFor(di, pidOf(r), '')).costs += num(r.amt != null ? r.amt : r.amount); });\n", "  costsOf(d).rows.forEach(r => { if (inRange(r.on, from, to)) g(keyFor(r.on, r.pid, '')).costs += r.amt; });   /* patch ONECOST */\n"),
  ("costs = expenses + sub invoices;", "costs = approved costs and approved sub / supplier bills, each once;"),
  ("d.expenses.filter(r => pidOf(r) === pid).forEach(r => { const k = s(r.category || r.cat) || 'Other'; cats[k] = r2((cats[k] || 0) + num(r.amt != null ? r.amt : r.amount)); });", "costsOf(d).rows.filter(r => r.pid === pid).forEach(r => { const k = s(r.e.category || r.e.cat) || (r.bill ? 'Sub / supplier bill' : 'Other'); cats[k] = r2((cats[k] || 0) + r.amt); });")])
go('netlify/functions/_lib/auto-score.js', [
  ("const spent = {}; arr(extra.expenses).forEach(function(x){ if (!x.deleted) spent[pidOf(x)] = (spent[pidOf(x)] || 0) + num(x.amt != null ? x.amt : x.amount); });", "const spent = {}; { const K = require('../../../onesource-core.js').cost, j = K.jobs(K.rows({ expenses: extra.expenses, register: extra.gcAcctRegister, invoices: C.listOf(data, ['invs', 'invoices']) })); Object.keys(j).forEach(function(k){ spent[k] = j[k].total; }); }   /* patch ONECOST: the job cost every screen shows */"),
  ("C.kvRead(['expenses', 'payrollRuns',", "C.kvRead(['expenses', 'gcAcctRegister', 'payrollRuns',")])
# ── the Data check (page and server): the bank lines too, so its "costs are more than the contract" uses the same number ──
go('onesource.js', [("cos: c.cos, expenses: c.expenses,", "cos: c.cos, expenses: c.expenses, gcAcctRegister: W._gcCostRegister ? W._gcCostRegister() : c.gcAcctRegister /* patch ONECOST: the bank lines the job cost is counted with */,")])
go('netlify/functions/_lib/onesource.js', [("const KEYS = ['projects', 'invs', 'invoices', 'cos', 'changeOrders', 'expenses', ", "const KEYS = [/* patch ONECOST: + the bank lines */ 'projects', 'invs', 'invoices', 'cos', 'changeOrders', 'expenses', 'gcAcctRegister', ")])
