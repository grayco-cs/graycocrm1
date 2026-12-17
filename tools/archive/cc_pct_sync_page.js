/* ARCHIVED by patch CLOSEOUT2 (owner 12/17) — this is the page code index.html carried until r266, kept word for word (archive, never delete).
   1. window._gcAutoInvoiceFromProgress — "CompanyCam % -> job %" (cc_pct_sync): removed from the automations list and the runtime.
   2. window._gcAutoMarkPaid — the amount-only "auto-mark-paid" every 2 minutes: replaced by the server's payment matcher
      (netlify/functions/_lib/paymatch.js in the 15-minute server sweep, srvjobs auto_mark_paid).
   Not loaded by any page. */
/* ===== GrayCo Accounting Automation — hands-off money flow ===== */
(function(){
  // 1) AUTO-INVOICE FROM PROGRESS: when a job's progress % changes (e.g. from CompanyCam
  //    notes "job at 50%"), auto-generate the matching draw invoice as a DRAFT for review.
  window._gcAutoInvoiceFromProgress = function(){
    try{
      var projs = (window._crm && window._crm.projects) || [];
      /* __GC_PATCH_AUTOPANEL3__ */ /* "CompanyCam % -> job %" (cc_pct_sync, default OFF): OFF → the job % is left alone, "held" */
      var _ccDue = projs.filter(function(p){ return p && p.status==='active' && typeof p.ccProgressPct==='number' && (p.pct||0) < p.ccProgressPct; });
      if(!_ccDue.length) return;
      if(!(window._gcAutoGate ? window._gcAutoGate('cc_pct_sync', { n: _ccDue.length, sample: _ccDue.slice(0,3).map(function(p){ return (p.name||p.id) + ' ' + (p.pct||0) + '% -> ' + p.ccProgressPct + '%'; }) }) : false)) return;
      projs.forEach(function(p){
        if(!p || p.status!=='active') return;
        var prog = (typeof p.ccProgressPct==='number') ? p.ccProgressPct : null;
        if(prog==null) return;
        // if progress advanced past a draw milestone not yet invoiced, generate it
        if(window._gcSetProjectPct && (p.pct||0) < prog){
          window._gcSetProjectPct(p.id, prog); // this creates the draft draw invoice(s)
        }
      });
    }catch(e){ console.warn('[GC] auto-invoice from progress failed', e); }
  };

  // 2) AUTO-MARK-PAID: when a payment in the register matches an open invoice
  //    (same job + amount), mark that invoice paid automatically.
  window._gcAutoMarkPaid = function(){
    try{
      var invs = (window._crm && window._crm.invoices) || [];
      var reg = (window._gcAc ? null : null); // register read is async elsewhere; use payments if present
      var payments = (window._crm && window._crm.projectPayments) || [];
      if(!payments.length) return;
      var changed = [];
      invs.forEach(function(iv){
        if(!iv || iv.type!=='client') return;
        var st=(iv.status||'').toLowerCase();
        if(st==='paid' || iv.paid) return;
        var amt = Math.round((parseFloat(iv.amt||iv.amount)||0)*100)/100;
        // find a payment for this job with matching amount not yet linked
        var match = payments.find(function(pm){
          return pm && pm.pid===iv.pid && !pm._linkedInv &&
                 Math.round((parseFloat(pm.amount)||0)*100)/100 === amt;
        });
        if(match){ changed.push({iv:iv, pm:match}); }
      });
      /* patch AUTOPANEL3: "Invoice auto-mark-paid (amount match)" (auto_mark_paid, default OFF): a guess → OFF, "held" */
      if(changed.length && !(window._gcAutoGate ? window._gcAutoGate('auto_mark_paid', { n: changed.length, sample: changed.slice(0,3).map(function(c){ return (c.iv.desc||c.iv.id) + ' $' + (parseFloat(c.iv.amt||c.iv.amount)||0); }) }) : false)) return;
      if(changed.length && window._setInvoices){
        window._setInvoices(function(list){
          return (list||[]).map(function(iv){
            var hit = changed.find(function(c){ return c.iv.id===iv.id; });
            if(hit){ return Object.assign({}, iv, {status:'paid', paidDate:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10), _autoPaid:true}); }
            return iv;
          });
        });
        // mark payments linked
        changed.forEach(function(c){ c.pm._linkedInv = c.iv.id; });
        try{ if(window.__GC_ALERT_BAR__ && window.__GC_ALERT_BAR__.addAlert) window.__GC_ALERT_BAR__.addAlert(); }catch(e){}
        console.log('[GC] Auto-marked '+changed.length+' invoice(s) paid from matching payments.');
      }
    }catch(e){ console.warn('[GC] auto-mark-paid failed', e); }
  };

  // Run both periodically but gently (not while the user is typing)
  function tick(){
    if(window.__GC_IS_TYPING__) return;
    window._gcAutoInvoiceFromProgress();
    window._gcAutoMarkPaid();
  }
  setTimeout(tick, 15000);
  setInterval(tick, 120000); // every 2 min

  console.log('[GC] Accounting automation active (auto-invoice + auto-mark-paid).');
})();
