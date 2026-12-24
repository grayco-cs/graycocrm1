#!/usr/bin/env python3
"""tools/patch_MONEYFLOW.py [index.html] — patch MONEYFLOW (owner 12/23: "make sure all money data is shared throughout company, portal,
all employees … everything has to be working together with accounting, office, money, P&L, the right approvals").

"What was received on an invoice" was worked out about 20 different ways. The one rule is now /onesource-core.js inv.got / inv.balance (the
customer portal, the statement, reminders and the reports read it on the server); this patch makes the page's screens read it too, and makes
every way of recording a payment write the same fields (inv.withPayment). Fixes:
  · a job half paid could look fully paid (amountPaid + the payment rows were added together): commission queue, job P&L, overdue mark, office TV
  · a payment from the payment ledger, a document or the customer portal wrote only "partialPaid": job number strip, statement, matching missed it
  · an online payment after a check: the check was left out of the total, and the invoice, the portal and A/R did not agree
  · a payment matched from the bank dropped earlier money that was kept only as a total
Also brings the page's copies of autoideas.js, acctjob.js, mktmath.js, matchok.js up to date, word for word.
Exact text only; idempotent (a second run says "already patched")."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_MONEYFLOW__'
def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()

def sync_copies(t):
    ch = 0
    for a, b, f in (
        ('<script id="gc-autoideas-core">\n/* __GC_AUTOIDEAS_CORE__ — netlify/functions/_lib/autoideas.js, copied by tools/patch_AUTOIDEAS.py */\n', '\n</script>', 'autoideas'),
        ('/*ACCTJOB*/ window._gcAcctJobLib = (function(){ var module = { exports: {} };\n', '\n\nreturn module.exports; })();\n</script>', 'acctjob'),
        ('<script id="gc-patch-mktmath-core">\n', '\n</script>', 'mktmath'),
        ('<script id="gc-patch-matchok">\n', '\n</script>', 'matchok')):
        assert t.count(a) == 1, (f, t.count(a))
        i = t.index(a) + len(a); j = t.index(b, i); new = rd('netlify/functions/_lib/' + f + '.js').strip()
        assert '</script' not in new
        if t[i:j].strip() != new: t = t[:i] + new + t[j:]; ch += 1
    return t, ch

t = open(P, encoding='utf-8').read()
if MARK in t:
    t2, ch = sync_copies(t)
    if ch: open(P, 'w', encoding='utf-8').write(t2); print('already patched — %d copied file(s) brought up to date' % ch)
    else: print('already patched')
    sys.exit(0)

def rep(a, b, n=1):
    global t
    c = t.count(a); assert c == n, 'expected %d, found %d: %r' % (n, c, a[:110]); t = t.replace(a, b)
def block(a, end, b):
    global t
    c = t.count(a); assert c == 1, 'expected 1, found %d: %r' % (c, a[:110]); i = t.index(a); j = t.index(end, i + len(a)); t = t[:i] + b + t[j:]
MF = "(window.GCOneSrc&&window.GCOneSrc.inv&&window.GCOneSrc.inv.got?window.GCOneSrc.inv:null)"

# ── readers ──────────────────────────────────────────────────────────────
rep("""  if(inv.paidDate) return true;
  var amt=n(inv.amt||inv.amount||inv.total);
  var got=n(inv.paidAmt||inv.amountPaid||inv.received);""", """  /* """ + MARK + """ patch MONEYFLOW: the one rule (/onesource-core.js) — amountPaid and the payment rows are the same money, never added together */
  var _mf=""" + MF + """;
  if(_mf){
    if(inv.paidDate && inv.paid!==false && !(Array.isArray(inv.payments)&&inv.payments.length) && !/unpaid|partial/i.test(String(inv.status||''))) return true;
    return _mf.amount(inv)>0 && _mf.balance(inv)<=0.005;
  }
  if(inv.paidDate) return true;
  var amt=n(inv.amt||inv.amount||inv.total);
  var got=n(inv.paidAmt||inv.amountPaid||inv.received);""")

rep("""    if(st==='void'||st==='cancelled'||st==='draft') return;
    any=true;
    var amt=n(iv.amt||iv.amount||iv.total);
    billed+=amt;
    var got=n(iv.paidAmt||iv.amountPaid||iv.received);""", """    if(/^(void|voided|cancel+ed|draft|denied|rejected|deleted)$/.test(st) || iv.deleted===true) return;
    any=true;
    var amt=n(iv.amt||iv.amount||iv.total);
    billed+=amt;
    var _mf=""" + MF + """;   /* patch MONEYFLOW: the one rule — a half paid job is not a collected job */
    if(_mf){ var _g=_mf.got(iv); paid+=_g; owe+=_mf.balance(iv); return; }
    var got=n(iv.paidAmt||iv.amountPaid||iv.received);""")
rep("""  var billed=0, paid=0, any=false;
  (Array.isArray(invs)?invs:[]).forEach(function(iv){
    if(!iv || iv.pid!==pid) return;""", """  var billed=0, paid=0, any=false, owe=0;
  (Array.isArray(invs)?invs:[]).forEach(function(iv){
    if(!iv || iv.pid!==pid) return;""")
rep("""    if(!got && (st==='paid'||iv.paid===true)) got=amt;
    paid+=got;
  });""", """    if(!got && (st==='paid'||iv.paid===true)) got=amt;
    paid+=got; owe+=amt-got;
  });""")
rep("""  var owing=r2(billed-paid);
  if(owing>0.005) return {ok:false, why:'customer still owes '""", """  var owing=Math.max(0,r2(owe));   /* patch MONEYFLOW: what is still owed on each invoice */
  if(owing>0.005) return {ok:false, why:'customer still owes '""")

block("""function collectedFor(pid){
  var total=0;""", "window._gcJobCollected = collectedFor;", """function collectedFor(pid){
  var total=0, _mf=""" + MF + """;
  /* patch MONEYFLOW: the payments on the job's invoices (part payments too) and the ones kept on the job, the same money once */
  if(_mf && _mf.jobReceipts){
    var seenI={}, L1=[];
    listOf('invs').concat(listOf('invoices')).forEach(function(v){
      if(!v || String(v.pid)!==String(pid) || String(v.type||'')!=='client' || /^(draft|pm_review)$/.test(low(v.status))) return;
      var k=String(v.id||''); if(k){ if(seenI[k]) return; seenI[k]=1; } L1.push(v);
    });
    _mf.jobReceipts(L1, listOf('projectPayments').filter(function(p){ return p && String(p.pid)===String(pid); })).forEach(function(x){ total+=x.amount; });
    return r2(total);
  }
  listOf('projectPayments').forEach(function(p){
    if(p && String(p.pid)===String(pid)) total+=n2(p.amount||p.amt);
  });
  return r2(total);
}
""")

rep("""    var a=amtOf(iv), p=iv.payments||[];
    if(p.length) return p.reduce(function(s,x){ return s+n2(x.amount!=null?x.amount:x.amt); },0);
    if(low(iv.status)==='paid' || iv.paid===true) return a;
    /* patch ACCT-4""", """    var a=amtOf(iv), p=iv.payments||[];
    var _mf=""" + MF + """; if(_mf) return _mf.got(iv);   /* patch MONEYFLOW: the one rule, shared with the customer portal and the server (/onesource-core.js) */
    if(p.length) return p.reduce(function(s,x){ return s+n2(x.amount!=null?x.amount:x.amt); },0);
    if(low(iv.status)==='paid' || iv.paid===true) return a;
    /* patch ACCT-4""")
rep("""  receipts: function(iv){
    var a=amtOf(iv), p=iv.payments||[];
    if(p.length) return""", """  /* patch MONEYFLOW: what is still owed on one invoice: 0 when it is marked paid; an overpaid one is a credit (below 0) */
  owed: function(iv){ var _mf=""" + MF + """; return _mf ? r2(_mf.balance(iv)-_mf.overpaid(iv)) : r2(amtOf(iv)-RULES.collected(iv)); },
  receipts: function(iv){
    var a=amtOf(iv), p=iv.payments||[];
    var _mf=""" + MF + """; if(_mf) return _mf.receipts(iv).filter(function(x){ return Math.abs(x.amount)>0.004; }).map(function(x){ return {date:day(x.date||RULES.invDate(iv)), amount:x.amount}; });   /* patch MONEYFLOW */
    if(p.length) return""")
rep("var billed=amtOf(iv), got=RULES.collected(iv), bal=r2(billed-got);", "var billed=amtOf(iv), got=RULES.collected(iv), bal=RULES.owed(iv);   /* patch MONEYFLOW */")

# the job's 📊 P&L box
rep(".reduce(function(a, x){ var amt = parseFloat(x.amt != null ? x.amt : x.amount) || 0; if (low(x.status) === 'paid' || x.paid === true) return a + amt; var pd = parseFloat(x.amountPaid);",
    ".reduce(function(a, x){ var amt = parseFloat(x.amt != null ? x.amt : x.amount) || 0; var _mf = " + MF + "; if (_mf) return a + _mf.got(x);   /* patch MONEYFLOW */ if (low(x.status) === 'paid' || x.paid === true) return a + amt; var pd = parseFloat(x.amountPaid);")
# office TV
rep("function paidOf(iv){ var got = num(iv.paidAmt || iv.amountPaid || iv.received); arr(iv.payments)",
    "function paidOf(iv){ var _mf = " + MF + "; if (_mf && !(s(iv.paidDate) && !_mf.got(iv))) return _mf.got(iv);   /* patch MONEYFLOW: the one rule */ var got = num(iv.paidAmt || iv.amountPaid || iv.received); arr(iv.payments)")
# QuickBooks-only cleanup
rep("""  if (r.openBalance != null && r.openBalance !== '') return r2(r.openBalance);
  return r2(num(r.amt) - num(r.amountPaid));
}""", """  var _mf = """ + MF + """; if (_mf) return _mf.balance(r);   /* patch MONEYFLOW */
  if (r.openBalance != null && r.openBalance !== '') return r2(r.openBalance);
  return r2(num(r.amt) - num(r.amountPaid));
}""")
# lump payments / payment details / supplier statement: partialPaid counts (never a voided row)
rep("""  if (p.length) return r2(p.reduce(function(a, x){ return a + payAmt(x); }, 0));
  if (low(r.status) === 'paid' || r.paid === true) return amtOf(r);
  if (num(r.amountPaid) > 0) return r2(r.amountPaid);
""", """  if (p.length) return r2(p.filter(function(x){ return !/void|bounced|reversed/.test(low(x.status)); }).reduce(function(a, x){ return a + payAmt(x); }, 0));
  if (low(r.status) === 'paid' || r.paid === true) return amtOf(r);
  if (num(r.amountPaid) > 0) return r2(r.amountPaid);
  if (num(r.partialPaid) > 0) return r2(r.partialPaid);   /* patch MONEYFLOW: the payment ledger / an online payment */
""", 2)
rep("""  if (num(r.amountPaid) > 0) return r2(r.amountPaid);
  if (/partial/.test(low(r.status)) && r.openBalance""", """  if (num(r.amountPaid) > 0) return r2(r.amountPaid);
  if (num(r.partialPaid) > 0) return r2(r.partialPaid);   /* patch MONEYFLOW */
  if (/partial/.test(low(r.status)) && r.openBalance""")
# draw plan: stop work
rep("function balOf(iv){ var paid = 0; try { if (W._gcLumpSum", "function balOf(iv){ var _mf = " + MF + "; if (_mf) return _mf.balance(iv);   /* patch MONEYFLOW */ var paid = 0; try { if (W._gcLumpSum")
# bank payment match
rep("function balOf(r){ if (r.openBalance != null && r.openBalance !== '') return num(r.openBalance); var a = num(r.amt != null ? r.amt : r.amount); var pd = typeof r.paid",
    "function balOf(r){ var _mf = " + MF + "; if (_mf) return _mf.balance(r);   /* patch MONEYFLOW */ if (r.openBalance != null && r.openBalance !== '') return num(r.openBalance); var a = num(r.amt != null ? r.amt : r.amount); var pd = typeof r.paid")
# the deposit matcher (tools/patch_ACCTFIX2.block.js)
rep("function balOf(r){ if (r.openBalance != null && r.openBalance !== '') return num(r.openBalance); var a = num(r.amt != null ? r.amt : r.amount); return Math.max(0, a - ",
    "function balOf(r){ var _mf = " + MF + "; if (_mf) return _mf.balance(r);   /* patch MONEYFLOW */ if (r.openBalance != null && r.openBalance !== '') return num(r.openBalance); var a = num(r.amt != null ? r.amt : r.amount); return Math.max(0, a - ")
# the customer payment window: what is left on an invoice
rep("""    return Math.max(0, (parseFloat(inv.amt)||0) - window._gcInvoicePaid(pays, inv.id));
""", """    var _mf=""" + MF + """; if(_mf) return Math.max(0, _mf.balance(_mf.withLedger(inv, (pays||{})[inv.id]||[])));   /* patch MONEYFLOW: money recorded anywhere on it, not only in this list */
    return Math.max(0, (parseFloat(inv.amt)||0) - window._gcInvoicePaid(pays, inv.id));
""")
# the old Payments screen: the money on the invoices too
rep("""            var paid = projPayments.reduce(function(a, pay){ return a + (parseFloat(pay.amount) || 0); }, 0);
            var balance = contract - paid;""", """            var paid = projPayments.reduce(function(a, pay){ return a + (parseFloat(pay.amount) || 0); }, 0);
            try { if (window._gcJobCollected && window.GCOneSrc && window.GCOneSrc.inv.jobReceipts) { paid = window._gcJobCollected(p.id); contract = window._gcAcctTotal ? (window._gcAcctTotal(p) || contract) : contract; } } catch (e) {}   /* patch MONEYFLOW: the same collected (invoices + job payments) and contract + approved change orders as everywhere */
            var balance = contract - paid;""")

# the hold (a list that arrived while a form was open is drawn after it closes): an invoice or cost saved in the meantime keeps its newer copy
rep("""var flushing = false;
function flush(why){
  if(flushing) return 0;""", """/* patch MONEYFLOW: a parked list a few seconds old was still drawn as it was — a payment typed while it waited went back off the screen (and
   the next save). For invoices and costs the newer copy of each record is kept, and one the parked list does not have yet stays. */
var MONEY_OF = { _setInvoices:['invs','invoices'], _setExpenses:['expenses','expenses'], '_gcApplySync:invs':['invs','invoices'], '_gcApplySync:expenses':['expenses','expenses'], '_gcApplySyncRaw:invs':['invs','invoices'], '_gcApplySyncRaw:expenses':['expenses','expenses'] };
function freshArgs(name, args){
  try{
    var m = MONEY_OF[name], M = window.GCOneSrc && window.GCOneSrc.inv, at = name.indexOf('_set') === 0 ? 0 : 1, now = m && window._crm && window._crm[m[1]];
    if(!m || !M || !M.mergeLive || !args || !Array.isArray(args[at]) || !Array.isArray(now)) return args;
    var list = M.mergeLive(args[at], now);
    try{ if(typeof window._gcApplyTombstoneFilter === 'function') list = window._gcApplyTombstoneFilter(m[0], list) || list; }catch(e){}
    if(window._gcNewestMoney) list = window._gcNewestMoney(m[0], list);
    var out = [].slice.call(args); out[at] = list; return out;
  }catch(e){ return args; }
}
var flushing = false;
function flush(why){
  if(flushing) return 0;""")
rep("""      try{ job.fn.apply(window, job.args); n++; }catch(e){}
    }
  } finally { flushing = false; }""", """      try{ job.fn.apply(window, freshArgs(names[i], job.args)); n++; }catch(e){}
    }
  } finally { flushing = false; }""")
# a job that read the list, waited (network, another save) and then wrote it back wiped a payment typed in between — on the disk and in the cloud
rep("""/* ── 1. the real floor: every IndexedDB write, whoever makes it ──────────── */
try{
  var P=IDBObjectStore.prototype, origPut=P.put;
  P.put=function(value, key){
    try{
""", """/* patch MONEYFLOW: an older copy never replaces a newer one. A background job reads the invoices, waits for the network and writes them back; a
   payment typed in between was lost on the disk and then in the cloud. The newest copy of every invoice / cost / change order written in the
   last 10 minutes is remembered (memory only); a list that carries an older copy of it gets the newer one, whoever writes it. The same stamp or
   no stamp: the new write wins, as before. A deleted (tombstoned) record is not brought back. */
var MONEY={invs:1,expenses:1,cos:1,changeOrders:1}, NEWEST={};
window._gcNewestMoney=function(key, list){
  if(!MONEY[key] || !Array.isArray(list)) return list;
  if(window.__GC_RESTORING__){ NEWEST={}; return list; }   /* a restore from a backup puts the older copy back on purpose */
  try{
    var now=Date.now(), N=NEWEST[key]||(NEWEST[key]={}), have={}, out=null, i, r, id, at, k;
    for(k in N){ if(now-N[k].at>600000) delete N[k]; }
    for(i=0;i<list.length;i++){
      r=list[i]; if(!r || r.id==null) continue; id=String(r.id); have[id]=1; at=Date.parse(r.updatedAt)||0;
      if(N[id] && at && at<N[id].at){ out=out||list.slice(); out[i]=N[id].r; }
      else if(at>now-600000 && at<now+120000) N[id]={at:at, r:r};
      else if(N[id] && at) delete N[id];
    }
    var gone=null;
    for(k in N){ if(have[k] || now-N[k].at>120000 || !list.length) continue; gone=gone||(window._gcTombstones&&window._gcTombstones())||{}; if(!gone[key+':'+k] && !gone[({invs:'invoices',cos:'changeOrders',changeOrders:'cos'}[key]||key)+':'+k]){ out=out||list.slice(); out.push(N[k].r); } }
    return out||list;
  }catch(e){ return list; }
};
window._gcNewestMoney.forget=function(){ NEWEST={}; };
/* ── 1. the real floor: every IndexedDB write, whoever makes it ──────────── */
try{
  var P=IDBObjectStore.prototype, origPut=P.put;
  P.put=function(value, key){
    try{
      if(this.name==='kv' && MONEY[key]) value=window._gcNewestMoney(key, value);   /* patch MONEYFLOW */
""")
rep("""      else if(k==='invs' && window._setInvoices){ window._setInvoices(snap.data); }""", """      else if(k==='invs' && window._setInvoices){ if(window._gcNewestMoney) window._gcNewestMoney.forget(); window._setInvoices(snap.data); }   /* patch MONEYFLOW: a restore puts the older copy back on purpose */""")
rep("""  async function restore(s){ for(var ki=0;ki<KEYS.length;ki++){""", """  async function restore(s){ if(window._gcNewestMoney) window._gcNewestMoney.forget(); for(var ki=0;ki<KEYS.length;ki++){""")
rep("""        if(GUARD[key]){
          var v=value;
          if(typeof v==='string'){ try{ v=JSON.parse(v); }catch(_p){} }
""", """        if(MONEY[key] && Array.isArray(value)) value=window._gcNewestMoney(key, value);   /* patch MONEYFLOW */
        if(GUARD[key]){
          var v=value;
          if(typeof v==='string'){ try{ v=JSON.parse(v); }catch(_p){} }
""")
rep("""      try{
        if(GUARD[key] && Array.isArray(value)){
          var bad=judge(key, value);
          if(bad){ note(bad+' (on screen)', key); value=LAST[key]; }""", """      try{
        if(MONEY[key]) value=window._gcNewestMoney(key, value);   /* patch MONEYFLOW */
        if(GUARD[key] && Array.isArray(value)){
          var bad=judge(key, value);
          if(bad){ note(bad+' (on screen)', key); value=LAST[key]; }""")
rep("""            val=window._gcUnionMerge(key, cloud, val);
            try{ if(window._gcScope && window._gcScope.same(key, val))""", """            val=window._gcUnionMerge(key, cloud, val); if(window._gcNewestMoney) val=window._gcNewestMoney(key, val);   /* patch MONEYFLOW: typed while this waited for the cloud */
            try{ if(window._gcScope && window._gcScope.same(key, val))""")
# dashboard tabs (tools/dashviews.js)
rep('function balance(i){ var b = num(', 'function balance(i){ var _mf = (window.GCOneSrc&&window.GCOneSrc.inv&&window.GCOneSrc.inv.got?window.GCOneSrc.inv:null); if (_mf) return Math.max(0, _mf.balance(i));   /* patch MONEYFLOW: a refund on a paid invoice is not money owed */\n  var b = num(')
# the Dashboard: the tab numbers under the tiles are redrawn with the tiles (their timer waits while a form is open: two different "Collected")
rep("_paid=_YM.collected(Ba,_year);_exp=_YM.costs(_year);}", "_paid=_YM.collected(Ba,_year);_exp=_YM.costs(_year);try{clearTimeout(window.__gcDvT);window.__gcDvT=(window.__GC_NATIVE_SETTIMEOUT__||window.setTimeout).call(window,function(){try{window._gcDashViews&&window._gcDashViews.paint(false);}catch(e){}},80);}catch(_e){}}")
# ── writers: every way a payment is recorded writes the same fields ──────
# the invoice editor + "customer payment" (invoice tools): read only the disk and handed the screen a whole list, which the "do not redraw while
# someone works" hold throws away when it has waited 8 s — a saved invoice was in the cloud but not on the screen or in the books (ACCT100 H2)
rep("""  async function getInvs(){
    var v=await window.idbGet('invs');
    return Array.isArray(v)?v:[];
  }
  async function setInvs(list){
    await window.idbSet('invs', list);
    try{ if(window._gcApplySync) window._gcApplySync('invs', list); }catch(e){}
    try{ if(window._setInvoices) window._setInvoices(list.slice()); }catch(e){}
    try{ if(window._crm) window._crm.invoices=list; }catch(e){}
""", """  /* patch MONEYFLOW: both copies are read (disk + screen, the newer of each invoice) and the screen is told as a change, not as a whole list */
  function _mfM(){ var M=window.GCOneSrc&&window.GCOneSrc.inv; return M&&M.mergeLive?M:null; }
  async function getInvs(){
    var v=await window.idbGet('invs'), M=_mfM(), live=(window._crm&&window._crm.invoices)||[];
    v=Array.isArray(v)?v:[];
    return M&&Array.isArray(live)?M.mergeLive(live, v).map(function(x){ return x&&typeof x==='object'?Object.assign({}, x):x; }):v;
  }
  async function setInvs(list, goneId){
    await window.idbSet('invs', list);
    try{ if(window._setInvoices) window._setInvoices(function(prev){ var M=_mfM(), p=(Array.isArray(prev)?prev:[]).filter(function(x){ return !(x&&goneId&&x.id===goneId); }); return M?M.mergeLive(list, p):list.slice(); }); }catch(e){}
    try{ if(window._crm) window._crm.invoices=list; }catch(e){}
""")
rep("""      await setInvs(list);
      // permanent delete — clears every backup copy so it cannot return
""", """      try{ if(window._gcTombstone) window._gcTombstone('invs', inv.id); }catch(e){}   /* patch MONEYFLOW: marked as deleted first, so no older list brings it back */
      await setInvs(list, inv.id);
      // permanent delete — clears every backup copy so it cannot return
""")
# the type box started on "Deductible", so every payment typed in was filed as a deductible
i0=t.index("window.gcPaymentLedger = {"); k=t.rfind("'<option value=\"Deductible\">Deductible</option>',",0,i0); assert k>0; t=t[:k]+"'<option value=\"Payment\">Payment</option>',"+t[k:]
rep("""      var invs = await _gcPLIDB('invs') || [];
      invs = invs.map(""", """      var invs = await _gcPLInvs();
      invs = invs.map(""", 2)
rep("""      await _gcPLSet('invs', invs);
""", """      await _gcPLPut(invs);
""", 2)
rep("""    var freshInvs = await _gcPLIDB('invs') || [];
""", """    var freshInvs = await _gcPLInvs();
""")
rep("""    var newStatus = totalPaid >= invAmt - 0.01 ? 'paid' : totalPaid > 0 ? 'partial' : 'sent';
    var invs = await _gcPLIDB('invs') || [];
""", """    var newStatus = totalPaid >= invAmt - 0.01 ? 'paid' : totalPaid > 0 ? 'partial' : 'sent';
    var invs = await _gcPLInvs();
""")
rep("""      invs = invs.map(function(i){
        return i.id===_currentInv.id ? Object.assign({},i,{status:'paid',paidDate:date}) : i;
      });""", """      invs = invs.map(function(i){
        return i.id===_currentInv.id ? _gcPLFields(i, payments, null, payment) || Object.assign({},i,{status:'paid',paidDate:date}) : i;   /* patch MONEYFLOW */
      });""")
rep("""      invs = invs.map(function(i){
        return i.id===_currentInv.id ? Object.assign({},i,{status:'partial',partialPaid:totalPaid}) : i;
      });""", """      invs = invs.map(function(i){
        return i.id===_currentInv.id ? _gcPLFields(i, payments, null, payment) || Object.assign({},i,{status:'partial',partialPaid:totalPaid}) : i;   /* patch MONEYFLOW */
      });""")
rep("""      return i.id===_currentInv.id ? Object.assign({},i,{status:newStatus, partialPaid:totalPaid > 0 ? totalPaid : undefined}) : i;
    });
    await _gcPLSet('invs', invs);
    renderPL();""", """      return i.id===_currentInv.id ? _gcPLFields(i, payments, payId) || Object.assign({},i,{status:newStatus, partialPaid:totalPaid > 0 ? totalPaid : undefined}) : i;   /* patch MONEYFLOW */
    });
    await _gcPLPut(invs);
    _currentInv = invs.find(function(i){return i.id===_currentInv.id;}) || _currentInv;
    renderPL();""")
rep("""function closePL(){ overlay.classList.remove('visible'); }
""", """function closePL(){ overlay.classList.remove('visible'); }
/* patch MONEYFLOW: this screen read and wrote only the copy on the disk — an invoice made a moment before (not on the disk yet) was lost, and the
   screen kept the old numbers. Now both copies are read (the newer of each) and the one changed goes to the screen, the disk and the cloud. */
async function _gcPLInvs(){ var d = await _gcPLIDB('invs') || [], M = window.GCOneSrc && window.GCOneSrc.inv, live = (window._crm && window._crm.invoices) || []; return M && M.mergeLive ? M.mergeLive(live, d) : d; }
async function _gcPLPut(list){
  var id = _currentInv.id, one = list.find(function(i){ return i && i.id===id; });
  window.__GC_MANUAL_SAVE__ = true; try{ if(window._gcHerOwnNow) window._gcHerOwnNow(); }catch(e){}
  if(window.idbSet) await window.idbSet('invs', list); else await _gcPLSet('invs', list);
  try{ if(one && window._setInvoices) window._setInvoices(function(prev){ return (prev||[]).map(function(i){ return i && i.id===id ? one : i; }); }); }catch(e){}
  try{ if(window._supaUpsert) window._supaUpsert('invs', list); }catch(e){}
  setTimeout(function(){ try{ window.__GC_MANUAL_SAVE__ = false; }catch(e){} }, 1500);
}
/* patch MONEYFLOW: the invoice with this list's payments on it — one writer (/onesource-core.js withPayment / withoutPayment), so the invoice,
   Accounting, the job's money and the customer portal all say the same. A removed payment is kept on the invoice as void. */
function _gcPLFields(inv, list, removedId, added){
  var M = window.GCOneSrc && window.GCOneSrc.inv; if(!M || !M.withLedger) return null;
  var y = inv;
  if(added){ y = M.withLedger(y, (list||[]).filter(function(p){ return p !== added; })); var g0 = M.withPayment(y, added); return Object.assign({}, y, g0||{}, {updatedAt:new Date().toISOString()}); }
  if(removedId){
    var f = M.withoutPayment(y, removedId, 'Removed in the payment ledger');
    if(!f && !(Array.isArray(y.payments) && y.payments.length)){ y = Object.assign({}, y, {payments:[], paid:false, partialPaid:0, amountPaid:0, openBalance:'', status:'sent', paidDate:''}); (list||[]).forEach(function(p){ var g = M.withPayment(y, p); if(g) y = Object.assign({}, y, g); }); f = {openBalance:M.balance(y)}; }
    if(f) y = Object.assign({}, y, f);
  }
  y = M.withLedger(y, list||[]);
  var got = M.got(y), bal = M.balance(y), last = (list||[]).reduce(function(m,p){ return String(p.date||'') > m ? String(p.date) : m; }, '');
  if(!M.paid(y)) y = Object.assign({}, y, {amountPaid:got, openBalance:bal, partialPaid:bal>0?got:0}, bal<=0.005 && M.amount(y)>0 ? {status:'paid', paid:true, paidDate:last||_gcPLToday()} : got>0 ? {status:'partial'} : {});
  return Object.assign({}, y, {updatedAt:new Date().toISOString()});
}
/* the payments this screen lists: the ledger's and the ones only on the invoice (recorded from the job, a bank match, the portal) */
function _gcPLRows(inv){
  var L = (_allPayments[inv.id] || []).slice(), M = window.GCOneSrc && window.GCOneSrc.inv; if(!M || !M.receipts) return L;
  var used = {}; M.receipts(inv).forEach(function(x){
    if(Math.abs(x.amount) < 0.005) return;
    for(var i=0;i<L.length;i++){ if(used[i]) continue; if((x.id && L[i].id===x.id) || (Math.abs((parseFloat(L[i].amount)||0)-x.amount)<0.005 && (!x.row || String(L[i].date||'')===x.date))){ used[i]=1; return; } }
    if(!x.row && L.length) return;
    var r = x.row || {}; used[L.length]=1; L.push({ id:x.id||'', date:x.date, type:r.type||'Payment', amount:x.amount, method:r.method||'', note:r.note||'On the invoice', onInv:true });
  });
  return L;
}
""")
rep("""  var payments = (_allPayments[inv.id] || []).slice().sort(function(a,b){return(a.date||'').localeCompare(b.date||'');});
  var totalPaid = payments.reduce(function(s,p){return s+(parseFloat(p.amount)||0);},0);
  var invAmt = parseFloat(inv.amt)||0;
  var remaining = invAmt - totalPaid;
  var pct""", """  var payments = _gcPLRows(inv).sort(function(a,b){return(a.date||'').localeCompare(b.date||'');});   /* patch MONEYFLOW */
  var totalPaid = payments.reduce(function(s,p){return s+(parseFloat(p.amount)||0);},0);
  var invAmt = parseFloat(inv.amt)||0;
  var remaining = Math.round((invAmt - totalPaid)*100)/100; if(remaining > 0 && window.GCOneSrc && window.GCOneSrc.inv.got && window.GCOneSrc.inv.paid(inv)) remaining = 0;   /* a refund on a paid invoice: it stays closed */
  var pct""")
rep("""          '<td><button onclick="window.gcPaymentLedger.deletePayment(""", """          '<td>'+(!p.id?'':'<button onclick="window.gcPaymentLedger.deletePayment(""")
rep("""title="Delete">✕</button></td>'+
        '</tr>';
      }).join(''),
      '</tbody></table>'""", """title="Delete">✕</button>')+'</td>'+
        '</tr>';
      }).join(''),
      '</tbody></table>'""")
# money given back to the customer: its own row below 0 (there was no way to record one)
rep("""              '<option value="Partial Payment">Partial Payment</option>',
              '<option value="Other">Other</option>',""", """              '<option value="Partial Payment">Partial Payment</option>',
              '<option value="Refund">Refund (money back to the customer)</option>',
              '<option value="Other">Other</option>',""")
rep("""font-weight:700;text-align:center;">✅ Invoice fully collected</div>',""", """font-weight:700;text-align:center;">✅ Invoice fully collected</div>'+
      '<details style="margin-top:10px;font-size:13px;color:#334155;"><summary style="cursor:pointer;">↩ Record a refund (money back to the customer)</summary>'+   /* patch MONEYFLOW */
        '<input type="hidden" id="gc-pl-type" value="Refund">'+
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;"><input type="number" id="gc-pl-amount" class="gc-pl-inp" step="0.01" min="0" placeholder="Amount given back" style="flex:1;min-width:120px;">'+
        '<input type="date" id="gc-pl-date" class="gc-pl-inp" value="'+_gcPLToday()+'" style="flex:1;min-width:130px;"><input id="gc-pl-note" class="gc-pl-inp" placeholder="Why / check #" style="flex:2;min-width:150px;">'+
        '<button onclick="window.gcPaymentLedger.addPayment()" class="gc-pl-btn gc-pl-btn-p">Save the refund</button></div><div id="gc-pl-status" style="font-size:12px;margin-top:8px;"></div></details>',""")
rep("""    var payment = {id:_gcPLUid(), type:type, amount:amount, date:date, method:method, note:note,""", """    if(type==='Refund'){ amount=-Math.abs(amount); if(Math.abs(amount) > _gcPLRows(_currentInv).reduce(function(s,p){return s+(parseFloat(p.amount)||0);},0)+0.005){ if(statusEl){ statusEl.style.color='#e74c3c'; statusEl.textContent='A refund cannot be more than what was received on this invoice.'; } return; } }   /* patch MONEYFLOW */
    var payment = {id:_gcPLUid(), type:type, amount:amount, date:date, method:method, note:note,""")

rep("statusEl.textContent='✅ Payment recorded — '+_gcPLFmt$(invAmt-totalPaid)+' remaining.'; }", "statusEl.textContent=type==='Refund' ? '✅ Refund recorded.' : '✅ Payment recorded — '+_gcPLFmt$(invAmt-totalPaid)+' remaining.'; }")
# customer payment across several invoices: the shared fields
rep("""          if(_ta>0 && invs2[idx].amountPaid>=_ta-0.005){ invs2[idx].status='paid'; invs2[idx].paid=true; invs2[idx].paidDate=invs2[idx].paidDate||date; }
""", """          if(_ta>0 && invs2[idx].amountPaid>=_ta-0.005){ invs2[idx].status='paid'; invs2[idx].paid=true; invs2[idx].paidDate=invs2[idx].paidDate||date; }
          /* patch MONEYFLOW: from the invoice as it was + this payment list — earlier money kept only as a total stays, the open balance follows */
          var _mf=""" + MF + """; if(_mf && _mf.withLedger && _was && !_mf.paid(_was)){ var _y=_mf.withLedger(_was, pays2[l.id]), _g=_mf.got(_y), _b=_mf.balance(_y);
            invs2[idx]=Object.assign({}, _y, {amountPaid:_g, openBalance:_b, partialPaid:_b>0?_g:0, status:_b>0.005?(/^(draft|void|cancelled)$/i.test(String(_was.status||''))?_was.status:'partial'):'paid', paid:_b>0.005?false:true, paidDate:_b>0.005?'':date}); }
""")
rep("""        if(idx>=0){
          var paidNow=window._gcInvoicePaid(pays2, l.id);
          invs2[idx].status=statusFor(invs2[idx], paidNow);""", """        if(idx>=0){
          var paidNow=window._gcInvoicePaid(pays2, l.id), _was=Object.assign({}, invs2[idx]);
          invs2[idx].status=statusFor(invs2[idx], paidNow);""")

# a payment the server matched
rep("""  if (!pid) return { ok: false, note: 'no payment id' };
  if (String(iv.paymentId || '') === pid || pys.some(""", """  if (!pid) return { ok: false, note: 'no payment id' };
  var MFx = """ + MF + """;   /* patch MONEYFLOW: one writer — earlier money kept only as a total stays */
  if (MFx && MFx.withPayment) {
    var hw = String(d.how || 'matched'), g = MFx.withPayment(iv, { id: pid, paymentId: pid, amount: +d.amount || 0, date: d.paidDate || at.slice(0, 10), how: hw, by: by, at: at });
    if (!g) return { ok: true, note: 'already recorded' };
    g.paidVia = hw + ' — ' + by; g.updatedAt = at; if (g.status === 'paid') { g._autoPaid = true; g.paymentId = pid; }
    return srvPatch(W._setInvoices, iv.id, g) ? { ok: true, note: g.status === 'paid' ? 'paid in full' : g.status ? 'part payment — ' + g.openBalance + ' left' : 'put on the paid invoice' } : null;
  }
  if (String(iv.paymentId || '') === pid || pys.some(""")
# a bank deposit a person matched
rep("""    if (full) { y.status = 'paid'; y.paid = true; y.paidDate = m.date || today(); y.openBalance = 0; } else { y.openBalance = left; y.status = 'partial'; }
    return y; }); });""", """    if (full) { y.status = 'paid'; y.paid = true; y.paidDate = m.date || today(); y.openBalance = 0; } else { y.openBalance = left; y.status = 'partial'; }
    var MFx = """ + MF + """, g = MFx && MFx.withPayment ? MFx.withPayment(r, { id: m.regId, amt: m.amt, date: m.date || today(), method: 'bank deposit', by: by, at: at, source: 'match' }) : null;   /* patch MONEYFLOW: one writer */
    if (g) { y = Object.assign({}, r, g, { updatedAt: at }); if (full && y.status !== 'paid') { y.status = 'paid'; y.paid = true; y.paidDate = m.date || today(); y.openBalance = 0; } }
    return y; }); });""")
# an online payment from the customer portal
rep("""        if (!wasPaid) { if (paid >= amt - 0.01) { n.status = 'paid'; n.paidDate = day; n.partialPaid = undefined; } else { n.status = 'partial'; n.partialPaid = Math.round(paid * 100) / 100; } }
""", """        var MFx = """ + MF + """, row = l.filter(function(q){ return q && q.id === pmId; })[0];
        if (MFx && MFx.withPayment && row) { var y0 = MFx.withLedger(n, l.filter(function(q){ return q !== row; })), g = MFx.withPayment(y0, row); if (y0 !== n) n = Object.assign({}, y0); if (g) Object.assign(n, g); }   /* patch MONEYFLOW: on top of every payment already on the invoice (a check first, then online) — the portal, A/R and the invoice agree */
        else if (!wasPaid) { if (paid >= amt - 0.01) { n.status = 'paid'; n.paidDate = day; n.partialPaid = undefined; } else { n.status = 'partial'; n.partialPaid = Math.round(paid * 100) / 100; } }
""")
# a payment read from a document
rep("""patchInv(invId, function(n){ if (paid >= num(inv.amt) - 0.01) { n.status = 'paid'; n.paidDate = s(pay.date) || today(); } else { n.status = 'partial'; n.partialPaid = paid; } });""",
    """patchInv(invId, function(n){ var MFx = """ + MF + """;   /* patch MONEYFLOW: one writer */
      if (MFx && MFx.withLedger) { var row = l[l.length - 1], y0 = MFx.withLedger(n, l.slice(0, -1)); Object.assign(n, y0 === n ? {} : y0); var g = MFx.withPayment(n, row); if (g) Object.assign(n, g); return; }
      if (paid >= num(inv.amt) - 0.01) { n.status = 'paid'; n.paidDate = s(pay.date) || today(); } else { n.status = 'partial'; n.partialPaid = paid; } });""")

t, _ = sync_copies(t)
open(P, 'w', encoding='utf-8').write(t)
print('patched MONEYFLOW')
