/* contractadmin.js — patch CONTRACTADMIN (owner 12/14): "Contracts are ADMIN ONLY, they can see pay though."
   • Only an ADMIN (by role — window._gcPayrollIsAdmin, the payroll rule) sees a person's pay contract: the 💵 Pay from contract card on
     Payroll → Employees (versions, words, terms, the file, Add contract, confirm / fix) and the "What the contract says" panel on Run Payroll.
   • The office (and anyone else who already sees payroll) keeps seeing the PAY — payroll runs, gross, hours, commission amounts, the ADP
     hand-off — and gets "📄 Contract on file — admin only" where the contract would be.
   • The server enforces it (netlify/functions/pay-contract.js): non-admins only learn WHO has a contract on file, and the commission
     amounts are figured on the server with the terms taken out. This file only draws the placeholders.
   Loaded after the PAYCONTRACT script and payreview-ui.js (it wraps window._gcPayContract.mount / runMount, which the page looks up when it draws). */
(function(){
'use strict';
var W = window;
if (W.__GC_CONTRACTADMIN__) return; W.__GC_CONTRACTADMIN__ = true;
var HIDDEN = 'Contract on file — admin only';
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ var x = Math.round((parseFloat(v) || 0) * 100) / 100; return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function isAdmin(){ try { return typeof W._gcPayrollIsAdmin === 'function' && !!W._gcPayrollIsAdmin(); } catch (e) { return false; } }
var CARD = 'background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:14px;';
var SUB = 'font-size:11px;color:#64748b;';
var PILL = 'display:inline-block;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:999px;padding:3px 10px;font-size:11px;font-weight:700;';
function pill(){ return '<span data-contract-hidden="1" style="' + PILL + '">📄 ' + HIDDEN + '</span>'; }
var CACHE = { at: 0, p: null };
function onFile(){
  if (CACHE.p && Date.now() - CACHE.at < 5 * 60e3) return CACHE.p;
  CACHE.at = Date.now();
  CACHE.p = W.fetch('/.netlify/functions/pay-contract?all=1', { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(j){
    return { ok: !!(j && j.ok), onFile: (j && j.onFile) || {}, tba: (j && j.tba) || {} }; }, function(){ CACHE.p = null; return { ok: false, onFile: {}, tba: {} }; });
  return CACHE.p;
}

function profileCard(el, prof){
  var id = s(prof && (prof.userId || prof.id));
  el.innerHTML = '<div style="' + CARD + '" data-pc-office="1"><b style="font-size:13px;">💵 Pay from contract</b><div style="' + SUB + '">Loading…</div></div>';
  onFile().then(function(r){
    var has = id && r.onFile[id];
    el.innerHTML = '<div style="' + CARD + '" data-pc-office="1"><b style="font-size:13px;">💵 Pay from contract</b>'
      + '<div style="margin-top:8px;">' + (has ? pill() : '<span style="' + SUB + '">No contract on file.</span>') + '</div>'
      + '<div style="' + SUB + 'margin-top:8px;">Contracts are admin only. Their pay shows on Run Payroll and the ADP hand-off as usual.</div></div>';
  });
}

function runCard(out, ctx){
  out.innerHTML = '<div style="' + CARD + '" data-pcrun-office="1"><b style="font-size:14px;">💵 Contract pay</b><div style="' + SUB + '">Loading…</div></div>';
  var paysP = typeof W.idbGet === 'function' ? Promise.resolve(W.idbGet('projectPayments')).then(function(v){ return Array.isArray(v) ? v : []; }, function(){ return []; }) : Promise.resolve([]);
  Promise.all([onFile(), paysP]).then(function(rs){
    var r = rs[0], pays = rs[1];
    var lines = (ctx.lines || []).filter(function(L){ return r.onFile[s(L.empId)]; });
    var PP = W._gcPayPlan, PC = W._gcPayContract, tba = [];
    try {
      if (PP && PP.estimatorTba && PC && PC.jobOf) {
        var projects = (W._crm && W._crm.projects) || [];
        tba = PP.estimatorTba(projects.map(function(p){ return PC.jobOf(p, pays, null); }), ctx.from, ctx.to, r.tba || {});
      }
    } catch (e) { tba = []; }
    if (!lines.length && !tba.length) { out.innerHTML = ''; return; }
    var h = '<div style="' + CARD + '" data-pcrun-office="1"><b style="font-size:14px;">💵 Contract pay — ' + esc(ctx.from) + ' → ' + esc(ctx.to) + '</b>'
      + '<div style="' + SUB + '">The pay for these people is in the payroll lines (gross, hours, commission amounts). Their contracts are admin only.</div>';
    lines.forEach(function(L){
      h += '<div data-pcrun-person="' + esc(L.empId) + '" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;padding:8px 10px;border:1px solid #e2e8f0;border-radius:10px;">'
        + '<div><b style="font-size:13px;">' + esc(L.name) + '</b> <span style="' + SUB + '">· this check ' + esc(money(L.gross)) + '</span></div>' + pill() + '</div>';
    });
    if (tba.length) h += '<div data-pctba style="margin-top:12px;border:1px solid #fcd34d;border-radius:10px;background:#fffbeb;padding:10px 12px;"><b style="font-size:13px;color:#92400e;">⏳ Estimator TBA — owner assigns</b>'
      + tba.map(function(t){ return '<div style="margin-top:6px;font-size:12px;"><b>' + esc(t.name) + '</b> — ' + esc(t.status) + ' <span style="' + SUB + '">Needs an admin decision.</span></div>'; }).join('') + '</div>';
    out.innerHTML = h + '</div>';
  });
}

function wrap(){
  var PC = W._gcPayContract; if (!PC || PC.__caWrapped) return !!PC;
  var mount0 = PC.mount, run0 = PC.runMount;
  PC.mount = function(el, prof){ if (!el) return; if (isAdmin()) return mount0.apply(this, arguments); if (!(PC.canSee && PC.canSee())) { el.innerHTML = ''; return; } return profileCard(el, prof); };
  PC.runMount = function(out, ctx){ if (!out) return; if (isAdmin()) return run0.apply(this, arguments); if (!(PC.canSee && PC.canSee()) || !ctx || !(ctx.lines || []).length) { out.innerHTML = ''; return; } return runCard(out, ctx); };
  PC.__caWrapped = true; PC.contractAdminOnly = true; return true;
}
if (!wrap()) (W.__GC_NATIVE_SETTIMEOUT__ || setTimeout)(wrap, 2500);   /* once, if the PAYCONTRACT script loads later */
W._gcContractAdmin = { HIDDEN: HIDDEN, isAdmin: isAdmin, wrap: wrap, _cache: CACHE };
})();
