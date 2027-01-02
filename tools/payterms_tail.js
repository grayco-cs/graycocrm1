/* __GC_PATCH_PAYTERMS__ — patch PAYTERMS (owner 12/9): the payment schedule on every proposal flows to the job, its invoices, the portal and
   the cash forecast. "Proposal template all require 100 deposit / 50/50 as default pay. PMs can change the proposals for that and that should
   transfer to the CRM in other places and how we invoice etc." · residential: $100 deposit at signing, 50% at an agreed halfway mark, 50% at
   final · commercial: 10% deposit at signing, 40% at 50% complete, 40% at substantial completion (before the punch list), the final 10% due
   Net 30 after completion.
   • The math: window._gcPayTermsCore (netlify/functions/_lib/payterms.js — the portal's server uses the same file).
   • 📐 Estimate Builder (📋 Terms on this proposal) and the phone's ⚡ Quick estimate: the schedule prefilled from the template, editable (add /
     remove rows, % or $, milestone names, the deposit), the $ of each row shown; Save is blocked until it adds up to 100% of the contract.
   • The job (made from the estimate): the rows are its billing milestones. Once the job is won (a contract, out of the pipeline), the deposit
     invoice is made as a DRAFT (✅ Approvals / Send as always — the owner's 🤖 auto-draw switch and ⏸ data-entry mode respected). Staff
     "✓ Mark reached" a milestone → its invoice draft. A change order moves the REMAINING rows proportionally (shown on the card); invoices
     already made never change. A contract with pay applications (G702) or retainage wins: the proposal's schedule is shown for reference only.
   • Nothing is sent to a customer by this patch. */
(function(){
'use strict';
if (window.__GC_PATCH_PAYTERMS__) return; window.__GC_PATCH_PAYTERMS__ = true;
var W = window, D = document, K = W._gcPayTermsCore;
if (!K) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s%]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round((+v || 0) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return K.money(n); }
function warn(e){ try { console.warn('[GC PAYTERMS]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function P(){ return W._gcPropTerms || null; }
function nowIso(){ return new Date().toISOString(); }
function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function clone(o){ try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } }
function proj(pid){ pid = s(pid); return pid ? arr(C().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null : null; }
function paused(){ try { var st = W._gcPause && W._gcPause.state ? W._gcPause.state() : null; return !!(st && (st.paused || (st.flag && st.flag.on))); } catch (e) { return false; } }
function meEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var m = meEmail(); return m ? arr(C().users).filter(function(x){ return x && low(x.email) === m; })[0] || null : null; }
function myName(){ var u = meUser(); return u ? s(u.name) : meEmail(); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
/* who may change a schedule / mark a milestone: by role, never by name */
function canEdit(){ if (isAdmin()) return true; var r = ''; try { r = W._gcEstTpl && W._gcEstTpl.roleOf ? W._gcEstTpl.roleOf(meUser() || {}) : ''; } catch (e) {} return ['owner', 'admin', 'estimator', 'office', 'pm'].indexOf(r) >= 0; }

/* ── the rows ── */
var MS = { signing: 'signing', mark: 'mark', final: 'finished', punch: 'punch', ins: 'mark' };   /* patch ESTPAYFIX: as the insurance pays — staff mark it when the check comes */
function tplRec(key){ try { var T = W._gcEstTpl; return key && T && T.get ? T.get(key) : null; } catch (e) { return null; } }
/* the template's default: an admin-saved template may carry its own paySched; otherwise the job type's default (owner 12/9) */
function defaultRows(key, tplKey){
  var fam = K.familyOf(key); if (!fam) return null; if (fam === 'cus') return customRows(null);
  var t = tplRec(tplKey); if (t && Array.isArray(t.paySched) && t.paySched.length && K.familyOf(t.paySchedKey || key) === fam) return K.clean(t.paySched);
  var dep = 100; try { dep = P() && P().drawCfg ? P().drawCfg().deposit : 100; } catch (e) {}
  return K.defaults(fam, dep);
}
function invsOf(pid){ var dead = []; try { dead = W._gcInvTombstones ? W._gcInvTombstones() : []; } catch (e) {} return arr(C().invoices).filter(function(iv){ return iv && s(iv.pid) === s(pid) && low(iv.type) === 'client' && dead.indexOf(iv.id) < 0 && !iv.deleted && !/void|cancel|deleted/i.test(s(iv.status)); }); }
function invoicedMap(pid){
  var o = {}; invsOf(pid).forEach(function(iv){ var ids = arr(iv.drawIds); if (!ids.length) return; var dl = arr(iv.drawLines);
    ids.forEach(function(id){ var l = dl.filter(function(x){ return x && x.id === id; })[0]; o[id] = r2((o[id] || 0) + (l ? num(l.amt) : ids.length === 1 ? num(iv.amt) : 0)); }); });
  return o;
}
function invOfDraw(pid, id){ return invsOf(pid).filter(function(iv){ return arr(iv.drawIds).indexOf(id) >= 0; })[0] || null; }
/* change orders: approved, not billed on their own change-order invoice → the remaining payments carry them */
function coNet(p){
  if (!p || !p.id) return 0;
  var ap = 0; try { ap = W._gcApprovedCOs ? num(W._gcApprovedCOs(p.id)) : 0; } catch (e) { ap = 0; }
  if (!W._gcApprovedCOs) arr(C().changeOrders).forEach(function(c){ if (c && s(c.pid) === s(p.id) && c.deleted !== true && low(c.status) === 'approved') ap += num(c.amt != null ? c.amt : c.amount); });
  var no = {}; if (W._gcCoCounts) arr(C().changeOrders).forEach(function(c){ if (c && s(c.id) && !W._gcCoCounts(c)) no[s(c.id)] = 1; });   /* patch SIGNFIRST: the draft invoice of a change order nobody signed yet counts on neither side */
  var billed = invsOf(p.id).filter(function(iv){ return s(iv.drawType) === 'change_order' && !no[s(iv.coId)]; }).reduce(function(a, iv){ return a + num(iv.amt); }, 0);
  return r2(ap - billed);
}
function contractWins(p){
  if (!p) return false;
  var by = s(p.billBy); if (by === 'schedule') return false; if (by === 'payapps') return 'pay applications';   /* patch PAYAPPINV: a person said which one bills this job */
  if (arr(p.payApps).some(function(a){ return a && !a.removed; }) || arr(p.sov).length) return 'pay applications (G702 / schedule of values)';
  if ((p.retainagePct != null && s(p.retainagePct) !== '' && num(p.retainagePct) > 0) || (p.retainage != null && s(p.retainage) !== '' && num(p.retainage) > 0)) return 'retainage';
  if (/pay ?app|g70[23]|aia/i.test(s(p.billingMethod || p.billing))) return 'pay applications';
  return false;
}
/* the draws of a schedule (propterms' drawsOf calls this for the row plans) — a job's remaining rows follow its change orders */
function draws(rows, total, p){
  var c = K.calc(rows, total), L = c.rows, adj = null;
  if (p && p.id && proj(p.id)) { var co = coNet(p); if (Math.abs(co) > 0.004) { adj = K.adjust(c, invoicedMap(p.id), r2(c.total + co)); L = adj.rows; } }
  return L.map(function(r){ var d = { id: r.id, amount: r.amount, ms: MS[r.when] || 'mark', label: K.rowText(r, false), row: true, name: r.name, when: r.when, type: r.type, v: r.v, base: r.base, less: r.less, into: r.into, credit: !!r.credit, net: r.net || 0, dep: !!r.dep, inv: r.inv || 0, walk: r.walk || '' };   /* patch ESTPAYFIX */
    if (r.type === 'pct') d.pct = r.v; if (r.atPct) d.atPct = r.atPct; if (r.was != null) d.was = r.was; if (adj && adj.moved) d.coMoved = true; return d; });
}
function line(d){ return K.rowText(d, d.amount != null); }
/* patch ESTPAYFIX (owner 12/10): a NEW estimate's first schedule, by its total and the kind of job (until a person changes it):
   under $10,000: $100 deposit at signing + the balance at completion · a home job of $10,000 or more: 10% deposit / 40% at 50% complete /
   50% at completion · commercial $10,000 or more: the template's own default · an insurance job (any total): $100 deposit, the insurance
   payment(s) as the insurance company pays (the total less the deductible), the deductible less the $100 deposit at completion */
var BIG = 10000;
function depAmt(){ var d = 0; try { d = P() && P().drawCfg ? num(P().drawCfg().deposit) : 0; } catch (e) {} return d > 0 ? d : 100; }
/* owner 12/10: commercial / GC — 10% on the first day on site (start / mobilization) · 40% at 50% complete · 40% at substantial completion · 10% Net 30 after completion */
var COMROWS = [{ id: 'd1', name: 'First day on site', when: 'mark', atPct: 1, type: 'pct', v: 10, site: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40 },
  { id: 'd3', name: 'substantial completion (before the punch list)', when: 'mark', atPct: 100, type: 'pct', v: 40 }, { id: 'd4', name: 'completion', when: 'final', type: 'pct', v: 10, net: 30 }];
/* the 🏁 Final walkthrough: a gentle reminder for the PM when the job's payment #2 is collected there (shown only — nobody is contacted) */
function walkNote(p){ try { var R = p && p.drawPlan && Array.isArray(p.drawPlan.rows) ? K.clean(p.drawPlan.rows) : []; var i = -1; R.forEach(function(r, k){ if (r.walk === 'final' && !(r.inv > 0) && i < 0) i = k; }); if (i < 0) return ''; var T = num(p.contract) || num(p.contractAmt) || num(p.drawPlan.total), c = K.calc(R, T), r = c.rows[i], amt = T > 0 && r ? ' — ' + money(r.amount) : '';
  var head = r.inv > 0 ? 'Try to collect draw #' + (i + 1) + ' here (due within ' + r.inv + ' days)' + amt : 'Collect the balance here (due at the final walkthrough)' + amt;
  return '<div data-ps-walk style="margin:8px 0;padding:8px 10px;border:1px solid #fde68a;border-radius:10px;background:#fffbeb;color:#78350f;font-weight:700;font-size:13px">💵 ' + esc(head) + '<span style="display:block;font-weight:500">' + (r.inv > 0 ? 'Getting it at the walkthrough beats waiting the ' + r.inv + ' days. ' : '') + 'Nothing is sent to the customer from here.</span></div>'; } catch (e) { warn(e); return ''; } }
/* owner 12/10: a home of $10,000+ — from the moment the 40% (50% complete) draw's invoice exists until it is paid, the job's PM sees
   "Mid-job walkthrough: ask for draw #2 — $X (due within 15 days)" on the job page (the PM only; nothing is sent to the customer) */
function midNote(p){ try { if (!p || !p.drawPlan || !Array.isArray(p.drawPlan.rows)) return ''; var R = K.clean(p.drawPlan.rows), i = -1; R.forEach(function(r, k){ if (r.walk === 'mid' && r.inv > 0 && i < 0) i = k; }); if (i < 0) return '';
  var me = meUser(), nm = low(me && me.name), pmN = low(p.pm || p.projectManager); if (!nm || !pmN || nm !== pmN) return '';
  var id = R[i].id, L = arr(C().invoices).filter(function(x){ return x && s(x.pid) === s(p.id) && arr(x.drawIds).indexOf(id) >= 0 && !/^(void|cancel|delet)/i.test(s(x.status)); }); if (!L.length) return '';
  if (L.some(function(iv){ return (/paid/i.test(s(iv.status)) && !/unpaid|partial/i.test(s(iv.status))) || s(iv.paidAt) || s(iv.paidDate); })) return '';   /* paid (on any of its invoices) → gone */
  var T = num(p.contract) || num(p.contractAmt) || num(p.drawPlan.total), amt = T > 0 ? K.calc(R, T).rows[i].amount : num(L[0].amt);
  return '<div data-ps-mid role="note" style="margin:8px 0;padding:10px 12px;border:1px solid #fde68a;border-radius:12px;background:#fffbeb;color:#78350f;font-weight:700;font-size:14px">💵 Mid-job walkthrough: ask for draw #' + (i + 1) + ' — ' + money(amt) + ' (due within ' + R[i].inv + ' days)<span style="display:block;font-weight:500;font-size:12.5px">For you only — nothing is sent to the customer from here.</span></div>'; } catch (e) { warn(e); return ''; } }
function midPlace(pid){ try { var d = D.getElementById('_gcJobDash'); if (!d) return; arr([].slice.call(d.querySelectorAll('[data-ps-mid]'))).forEach(function(x){ x.remove(); }); var p = arr(C().projects).filter(function(x){ return x && s(x.id) === s(pid); })[0], h = midNote(p); if (!h) return;
  var at = d.querySelector('.gc-fs-jm') || d.querySelector('.gcfp-grid'); if (at && at.parentNode) at.insertAdjacentHTML('beforebegin', h); else d.insertAdjacentHTML('beforeend', h); } catch (e) { warn(e); } }
(function(){ var f = W._gcJobDashboard; if (typeof f !== 'function' || f.__gcPM2) return; var w = function(jobId){ var r = f.apply(this, arguments), id = s(jobId && jobId.id ? jobId.id : jobId); midPlace(id); later(function(){ midPlace(id); }, 700); return r; };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {} w.__gcPM2 = true; W._gcJobDashboard = w; })();   /* one draw after the page settles; no repeating timer */
/* a person's own schedule starts from what is on the paper now, as plain percents */
function customRows(plan){
  var L = arr(plan && plan.rows), D0 = arr(plan && plan.draws), out = [];
  if (L.length && L.every(function(r){ return r.type === 'pct'; })) out = L.map(function(r){ return { id: r.id, name: r.site ? 'the start of work' : r.name, when: r.when, atPct: r.atPct, type: 'pct', v: r.v, dep: r.dep, net: r.net }; });
  else if (!L.length && D0.length && D0.every(function(d){ return num(d.pct) > 0 && /^(signing|pct50|complete|finished|punch|ncdep)$/.test(s(d.ms)); })) out = D0.map(function(d, i){ var w = /signing|ncdep/.test(d.ms) ? 'signing' : d.ms === 'finished' ? 'final' : d.ms === 'punch' ? 'punch' : 'mark'; return { id: 'd' + (i + 1), name: w === 'signing' ? 'signing' : d.ms === 'pct50' ? '50% complete' : d.ms === 'complete' ? '100% complete' : 'completion', when: w, atPct: d.ms === 'pct50' ? 50 : d.ms === 'complete' ? 100 : 0, type: 'pct', v: d.pct, dep: w === 'signing' }; });
  return K.clean(out.length ? out : [{ id: 'd1', name: 'signing', when: 'signing', type: 'pct', v: 10, dep: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40 }, { id: 'd3', name: 'completion', when: 'final', type: 'pct', v: 50 }]);
}
function startRows(key, tplKey, ctx){
  ctx = ctx || {}; var fam = K.familyOf(key); if (!fam) return null;
  if (fam === 'cus') return customRows(null);
  var T = num(ctx.total), dep = depAmt();
  if (ctx.kind === 'ins') { var D0 = num(ctx.ded), ok = D0 >= dep;
    return K.clean([{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: dep, lab: true }, { id: 'd2', name: 'Insurance payment(s)', when: 'ins', type: 'rest', v: 0, lab: true },
      { id: 'd3', name: ok ? 'Deductible (less ' + money(dep) + ' deposit)' : 'Deductible (enter amount)', when: 'final', type: 'amt', v: ok ? r2(D0 - dep) : 0, lab: true, ded: true, need: !ok }]); }
  if (ctx.kind === 'com' || fam === 'com') return K.clean(COMROWS);   /* owner 12/10: commercial / GC at any total — 10 / 40 / 40 / 10, the $10,000 rule does not apply */
  if (T >= BIG) {   /* owner 12/10: a home's second payment is due Net 15 — we ask for it at the walkthrough */
    return K.clean([{ id: 'd1', name: 'signing', when: 'signing', type: 'pct', v: 10, dep: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40, inv: 15, walk: 'mid' }, { id: 'd3', name: 'completion', when: 'final', type: 'pct', v: 50 }]); }
  return K.clean([{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: dep, lab: true }, { id: 'd2', name: 'Balance', when: 'final', type: 'rest', v: 0, lab: true, walk: 'final' }]);   /* owner 12/10: due at the final walkthrough, on completion */
}
/* $10,000 or more (not an insurance job): a deposit of at least $100 AND a progress payment before completion — never $100 + the rest at the end */
function bigWhy(rows, total, kind){
  if (kind === 'ins' || kind === 'com' || kind === 'cus' || !(num(total) >= BIG)) return '';   /* cus: a person typed this schedule on purpose */
  var c = K.calc(rows, total), dep = c.rows.some(function(r){ return r.when === 'signing' && (r.credit ? r.base : r.amount) >= 99.995; }), mid = c.rows.some(function(r){ return !r.credit && (r.when === 'mark' || r.when === 'ins') && r.amount > 0.004; });
  return dep && mid ? '' : 'A job of ' + money(BIG) + ' or more needs a deposit (at least $100) and at least one progress payment before completion — not $100 with the rest at the end. ↺ Template default sets 10 / 40 / 50. 💾 Save works; 📤 Send waits until it is fixed.';
}
function dedWhy(rows){ return K.clean(rows).some(function(r){ return r.ded && r.need; }) ? 'Deductible: none on file (or less than the deposit) — type the homeowner\'s deductible balance in its row. 📤 Send waits until it is filled.' : ''; }
function sendWhy(rows, total, kind){ return bigWhy(rows, total, kind) || dedWhy(rows); }
function warnHtml(name, plan){ if (name !== 'quick' && name !== 'builder') return ''; var w = sendWhy(plan && plan.rows, plan && plan.total, plan && plan.kind); return w ? '<div class="pswarn" data-ps-warn role="alert">⚠ ' + esc(w) + '</div>' : ''; }
function short(d){ return d && d.v == null && d.type == null && s(d.label) ? s(d.label) : K.rowText(d, false); }   /* patch PLANTILE: a ready-made plan's payment has its own words */

/* ── the editor (builder panel, quick form, job card) ── */
var HOSTS = {};
function host(name, h){ if (h) HOSTS[name] = h; return HOSTS[name] || (/^job:/.test(name) ? jobHost(name.slice(4)) : null); }
function css(){
  if (D.getElementById('gcps-pay-css')) return;   /* patch ESTPAYFIX: its own id (two other modules used gcps-css) */
  var x = D.createElement('style'); x.id = 'gcps-pay-css';
  x.textContent = '.gcps{box-sizing:border-box;max-width:100%;margin:8px 0;padding:8px 10px;border:1px solid #e5e7eb;border-radius:10px;background:#fafaf9;color:#111827;font:13px Inter,-apple-system,Arial,sans-serif}' +
    '.gcps *{box-sizing:border-box}.gcps .gh{font-weight:800;font-size:13.5px;margin:0 0 4px}.gcps .gm{font-size:11.5px;color:#57534e}' +
    '.gcps .psr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:center;padding:10px 0!important;border-top:1px solid #e7e5e4}.gcps .psacts{padding:4px 0 10px!important}.gcps .psacts .bt{padding:8px 14px!important}.gcps [data-ps-sum]{padding:7px 10px!important}.gcps .pstx{padding-top:8px!important}' +
    '.gcps .psr .psf{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0}.gcps .psr .psf>*{min-width:0}' +
    '.gcps input[type=text],.gcps input[inputmode],.gcps select{height:40px!important;min-height:40px!important;margin:0!important;border:1px solid #d1d5db!important;border-radius:8px!important;padding:6px 8px!important;font:14px/1.2 Inter,Arial,sans-serif!important;color:#111827!important;background:#fff!important;max-width:100%!important;box-shadow:none!important}' +
    '.gcps input[data-ps-f=name]{flex:1 1 100%!important;width:100%!important}.gcps input[data-ps-f=v]{width:84px!important;flex:0 0 84px!important}.gcps select[data-ps-f=type]{width:76px!important;flex:0 0 76px!important}.gcps select[data-ps-f=when]{flex:1 1 100%!important;width:100%!important;min-width:0!important}' +
    '.gcps input[type=checkbox]{-webkit-appearance:checkbox!important;appearance:auto!important;width:18px!important;height:18px!important;min-height:0!important;padding:0!important;margin:0!important;flex:0 0 18px!important;accent-color:#b45309}' +
    '.gcps .psamt{font-weight:800;white-space:nowrap;text-align:right}.gcps .psck{display:flex!important;gap:6px;align-items:center;font-size:12px;color:#44403c;margin:0!important;font-weight:500!important;flex:1 1 100%}.gcps .psck input{width:18px!important;min-height:18px!important;flex:0 0 18px}' +
    '.gcps .bt{min-height:44px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:700 12.5px Inter,Arial,sans-serif;padding:4px 10px;cursor:pointer}.gcps .psx{min-width:44px}' +
    '.gcps .psacts{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.gcps .pssum{margin-top:6px;padding:6px 8px;border-radius:8px;font-weight:700;font-size:12.5px}.gcps .pssum.ok{background:#f0fdf4;color:#166534;border:1px solid #bbf7d0}.gcps .pssum.bad{background:#fffbeb;color:#92400e;border:1px solid #fde68a}.gcps .pssum.nt{display:none}.gcps .psfix{display:flex;flex-direction:column;gap:6px;margin-top:6px}.gcps .psfixh{font-size:12px;font-weight:700;color:#92400e}.gcps .psfix button{min-height:44px!important;width:100%!important;text-align:left!important;padding:8px 12px!important;border:1px solid #f59e0b!important;border-radius:10px!important;background:#fff!important;color:#78350f!important;font-weight:700!important;font-size:13.5px!important;cursor:pointer;touch-action:manipulation}' +
    '.gcps .psat{display:flex!important;flex:1 1 100%;align-items:center;gap:6px;margin:0!important;font-size:13px;font-weight:600!important;color:#374151}.gcps .psat input{width:64px!important;flex:0 0 64px!important}' +
    '.gcps .pswarn{margin-top:6px;padding:6px 8px;border-radius:8px;font-weight:700;font-size:12.5px;background:#fffbeb;color:#92400e;border:1px solid #fde68a}.gcps .psneed{border-color:#d97706!important;background:#fffbeb!important}.gcps .psrest{flex:1 1 auto;font-weight:700}' +
    '.gcps .pstx{margin-top:6px;font-size:12px;color:#44403c;overflow-wrap:anywhere}.gcps .lock{font-size:12px;color:#57534e}';
  (D.head || D.documentElement).appendChild(x);
}
function opt(v, t, cur){ return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; }
function allPct(c){ return c.rows.length > 0 && c.rows.every(function(r){ return r.type === 'pct'; }); }
function sumHtml(c){ return c.ok ? (c.total > 0 ? '✓ Adds up to ' + money(c.total) + (allPct(c) ? ' (100%)' : '') : '') : c.why + (allPct(c) && Math.abs(c.pctSum - 100) > 0.004 ? ' ' + pTxt(c.pctSum) + ' so far — ' + pTxt(Math.abs(100 - c.pctSum)) + (c.pctSum < 100 ? ' to go.' : ' too much.') : ''); }   /* patch ESTPAYFIX: dollars, no 100% rule */
function sumCls(c){ return 'pssum ' + (c.ok ? (c.total > 0 ? 'ok' : 'nt') : 'bad'); }
function pTxt(v){ return (+r2(v).toFixed(2)) + '%'; }
/* the one-tap fixes for a schedule that does not come to the contract total — each only if it really fixes it */
function fixes(rows, T){
  var R = K.clean(rows), out = [], c0 = K.calc(R, T); T = c0.total; if (c0.ok || !(T > 0) || !R.length || !c0.diff) return out;
  var ti = -1, li = -1; R.forEach(function(r, i){ if (!r.credit) { li = i; if (r.type !== 'rest') ti = i; } });
  if (ti >= 0) {
    var A = K.clean(R), x = A[ti];
    if (x.type === 'pct') { x.v = Math.round((x.v + c0.diff / T * 100) * 100) / 100; if (!K.calc(A, T).ok) { A = K.clean(R); x = A[ti]; x.type = 'amt'; x.v = r2(c0.rows[ti].amount + c0.diff); delete x.dep; } }
    else x.v = r2(x.v + c0.diff);
    if (x.v > 0 && K.calc(A, T).ok) out.push({ k: 'last', rows: A, label: 'Put the difference on the last payment → ' + (x.type === 'pct' ? pTxt(x.v) + ' (' + money(K.calc(A, T).rows[ti].amount) + ')' : money(x.v)) });
  }
  if (li >= 0 && !c0.rests) { var B = K.clean(R); B[li].type = 'rest'; B[li].v = 0; delete B[li].dep; B[li].lab = true; if (B[li].when === 'final' || !B[li].name) B[li].name = 'Balance'; var cB = K.calc(B, T); if (cB.ok && cB.rows[li].amount > 0) out.push({ k: 'rest', rows: B, label: 'Make the last one “the rest” → ' + money(cB.rows[li].amount) }); }
  if (R.length > 1 && R.every(function(r){ return r.type === 'pct' && !r.credit; })) {
    var n = R.length, each = Math.floor(10000 / n) / 100, lastV = r2(100 - each * (n - 1)), E = K.clean(R); E.forEach(function(r, i){ r.v = i === n - 1 ? lastV : each; });
    if (K.calc(E, T).ok) out.push({ k: 'even', rows: E, label: 'Spread evenly → ' + pTxt(each) + (lastV !== each ? ' each, the last ' + pTxt(lastV) : ' each') });
  }
  return out;
}
function fixHtml(p){ var f = []; try { f = fixes(p && p.rows, p && p.total); } catch (e) { warn(e); } return f.length ? '<div class="psfix" data-ps-fix><div class="psfixh">Make it add up (one tap):</div>' + f.map(function(x){ return '<button type="button" data-ps-a="fix" data-fix="' + x.k + '">' + esc(x.label) + '</button>'; }).join('') + '</div>' : ''; }
/* plan: { key, rows, total, label } · locked: { id: true } (rows already invoiced on a job) */
function editorHtml(name, plan, locked){
  css(); locked = locked || {};
  var rows = K.clean(plan && plan.rows), c = K.calc(rows, plan && plan.total), def = plan && plan.start ? K.clean(plan.start) : defaultRows(plan && plan.key, plan && plan.tplKey);   /* patch ESTPAYFIX */
  var h = '<div class="gcps" data-ps-host="' + esc(name) + '" data-ps-key="' + esc(plan && plan.key) + '"><div class="gh">💵 Payment schedule</div>' +
    '<div class="gm">' + (def && K.same(rows, def) ? 'The template’s default — change it for this proposal if you agreed something else.' : 'Changed for this proposal.') + ' Amounts come from the contract total.</div>';
  c.rows.forEach(function(r, i){
    var lk = !!locked[r.id];
    h += '<div class="psr" data-ps-row="' + i + '"><div class="psf">' + (lk ? '<span class="lock">🔒 ' + esc(K.rowText(r, false)) + ' — invoiced, not changed here</span>' :
      '<input type="text" data-ps-f="name" data-i="' + i + '" aria-label="Milestone ' + (i + 1) + '" placeholder="milestone, e.g. drywall hung" value="' + esc(r.name) + '">' +
      '<select data-ps-f="when" data-i="' + i + '" aria-label="When payment ' + (i + 1) + ' is due">' + Object.keys(K.WHEN).map(function(k){ return opt(k, K.WHEN[k], r.when); }).join('') + '</select>' +
      (r.when === 'mark' ? '<label class="psat">when the job is <input data-ps-f="at" data-i="' + i + '" inputmode="numeric" placeholder="—" aria-label="Job percent for payment ' + (i + 1) + '" value="' + esc(r.atPct || '') + '">% done</label>' : '') +
      (r.type === 'rest' ? '<span class="gm psrest" data-ps-rest="' + i + '">the rest of the contract</span>' : '<input data-ps-f="v" data-i="' + i + '" inputmode="decimal" aria-label="Amount of payment ' + (i + 1) + '"' + (r.need ? ' class="psneed" placeholder="enter amount"' : '') + ' value="' + esc(r.need ? '' : r.v) + '">') +   /* patch ESTPAYFIX */
      '<select data-ps-f="type" data-i="' + i + '" aria-label="Percent or dollars">' + opt('pct', '%', r.type) + opt('amt', '$', r.type) + opt('rest', 'Rest', r.type) + '</select>' +
      (r.type === 'amt' && r.when === 'signing' ? '<label class="psck"><input type="checkbox" data-ps-f="credit" data-i="' + i + '"' + (r.credit ? ' checked' : '') + '> deposit — credited toward the next % payment</label>' : '') +
      (r.net ? '<span class="gm">due Net ' + r.net + ' after it</span>' : '')) +
      '</div><div style="display:flex;gap:6px;align-items:center"><span class="psamt" data-ps-amt="' + i + '">' + (c.total > 0 ? money(r.amount) : '') + '</span>' + (lk ? '' : '<button type="button" class="bt psx" data-ps-a="del" data-i="' + i + '" aria-label="Remove payment ' + (i + 1) + '">✕</button>') + '</div></div>';
  });
  h += '<div class="psacts"><button type="button" class="bt" data-ps-a="add">＋ Add payment</button>' + (def ? '<button type="button" class="bt" data-ps-a="reset">↺ Template default</button>' : '') + '</div>' +
    '<div class="' + sumCls(c) + '" data-ps-sum role="status">' + esc(sumHtml(c)) + '</div>' + fixHtml({ rows: rows, total: plan && plan.total }) +   /* patch ESTPAYFIX */
    warnHtml(name, { rows: rows, total: plan && plan.total, kind: plan && plan.kind }) + '<div class="pstx" data-ps-text>Prints: ' + esc(K.text(c)) + '</div></div>';
  return h;
}
function hostEl(t){ return t && t.closest ? t.closest('[data-ps-host]') : null; }
function refresh(el, H){
  var p = H.plan(), c = K.calc(p.rows, p.total);
  c.rows.forEach(function(r, i){ var a = el.querySelector('[data-ps-amt="' + i + '"]'); if (a) a.textContent = c.total > 0 ? money(r.amount) : ''; });
  var sm = el.querySelector('[data-ps-sum]'); if (sm) { sm.className = sumCls(c); sm.textContent = sumHtml(c); var fo = el.querySelector('[data-ps-fix]'); if (fo) fo.remove(); var fh = fixHtml(p); if (fh) sm.insertAdjacentHTML('afterend', fh); }   /* patch ESTPAYFIX: the fixes follow the numbers */
  var tx = el.querySelector('[data-ps-text]'); if (tx) tx.textContent = 'Prints: ' + K.text(c);
  try { var wh = warnHtml(s(el.getAttribute('data-ps-host')), p), we = el.querySelector('[data-ps-warn]'); if (we) we.remove(); if (wh && tx) tx.insertAdjacentHTML('beforebegin', wh); } catch (e) {}   /* patch ESTPAYFIX */
}
function editRow(H, i, f, v){
  var rows = K.clean(H.plan().rows), r = rows[i]; if (!r) return rows;
  if (f === 'name') r.name = s(v).slice(0, 120);
  else if (f === 'at') { var at = Math.max(0, Math.min(100, Math.round(num(v)))); if (at) r.atPct = at; else delete r.atPct; if (!s(r.name) || /^\d+% complete$/i.test(r.name)) r.name = at ? at + '% complete' : ''; }
  else if (f === 'v') { r.v = r2(Math.max(0, num(v))); if (r.need && r.v > 0) { delete r.need; if (/enter amount/i.test(r.name)) r.name = 'Deductible (less ' + money(depAmt()) + ' deposit)'; } }   /* patch ESTPAYFIX: the deductible typed */
  else if (f === 'type') { r.type = v === 'amt' ? 'amt' : v === 'rest' ? 'rest' : 'pct'; if (r.type !== 'amt') delete r.credit; }   /* patch ESTPAYFIX: + the rest */
  else if (f === 'when') { r.when = K.WHEN[v] ? v : 'mark'; if (r.when !== 'signing') delete r.credit; }
  else if (f === 'credit') { if (v) r.credit = true; else delete r.credit; }
  return rows;
}
D.addEventListener('input', function(ev){
  var t = ev.target, el = hostEl(t); if (!el || !t.hasAttribute('data-ps-f')) return;
  var f = t.getAttribute('data-ps-f'); if (f !== 'name' && f !== 'v' && f !== 'at') return;
  var H = host(el.getAttribute('data-ps-host')); if (!H) return;
  H.set(editRow(H, +t.getAttribute('data-i'), f, t.value), true); refresh(el, H);
  if (f === 'at') { var ar = K.clean(H.plan().rows)[+t.getAttribute('data-i')], an = el.querySelector('[data-ps-f="name"][data-i="' + t.getAttribute('data-i') + '"]'); if (an && ar) an.value = ar.name; }
  if (f === 'v' && t.classList.contains('psneed') && num(t.value) > 0) { try { var ri = +t.getAttribute('data-i'), rr = K.clean(H.plan().rows)[ri], nm = el.querySelector('[data-ps-f="name"][data-i="' + ri + '"]'); t.classList.remove('psneed'); t.removeAttribute('placeholder'); if (nm && rr) nm.value = rr.name; } catch (x) {} }   /* patch ESTPAYFIX */
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target, el = hostEl(t); if (!el || !t.hasAttribute('data-ps-f')) return;
  ev.stopPropagation();
  var H = host(el.getAttribute('data-ps-host')); if (!H) return;
  var f = t.getAttribute('data-ps-f');
  H.set(editRow(H, +t.getAttribute('data-i'), f, f === 'credit' ? t.checked : t.value), f === 'name' || f === 'v' || f === 'at');
  if (f === 'name' || f === 'v' || f === 'at') refresh(el, H); else H.repaint();
}, true);
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-ps-a]') : null, el = hostEl(b); if (!b || !el) return;
  ev.preventDefault(); ev.stopPropagation();
  var H = host(el.getAttribute('data-ps-host')); if (!H) return;
  var a = b.getAttribute('data-ps-a'), p = H.plan(), rows = K.clean(p.rows);
  if (a === 'add') { var lastFinal = rows.length && /final|punch/.test(rows[rows.length - 1].when) ? rows.length - 1 : rows.length; rows.splice(lastFinal, 0, { id: '', name: '', when: 'mark', type: 'pct', v: p.key === 'custom' && rows.every(function(x){ return x.type === 'pct'; }) ? r2(Math.max(0, 100 - rows.reduce(function(a, x){ return a + x.v; }, 0))) : 0 }); rows = K.clean(rows); }
  else if (a === 'del') rows.splice(+b.getAttribute('data-i'), 1);
  else if (a === 'fix') { var fx = fixes(p.rows, p.total).filter(function(x){ return x.k === b.getAttribute('data-fix'); })[0]; if (!fx) { H.repaint(); return; } rows = fx.rows; }   /* patch ESTPAYFIX: a one-tap fix */
  else if (a === 'reset') { if (typeof H.reset === 'function') { H.reset(); H.repaint(); return; } rows = (p.start ? K.clean(p.start) : defaultRows(p.key, p.tplKey)) || rows; }   /* patch ESTPAYFIX: the default for this total and job */
  else return;
  H.set(rows, false); H.repaint();
}, true);

/* the builder's host (📋 Terms on this proposal) */
host('builder', {
  plan: function(){ var X = P(), e = X.builderEst(), st = X.state(e); return { key: st.plan.key, rows: st.plan.rows, total: st.plan.total, tplKey: st.key, start: st.plan.start, kind: st.plan.kindP }; },
  set: function(rows){ var X = P(), st = X.slotState(); if (!st) return; var k = X.state(X.builderEst()).plan.key; st.draw = { key: k, rows: K.clean(rows), _fe: true, by: 'person', at: nowIso() }; },
  repaint: function(){ var b = D.getElementById('ej-pt'); if (b) b.__h = ''; try { P().paint(); } catch (e) { warn(e); } }
});
/* patch ONEPRICE: a job made with its own schedule (+ New Project → Custom): the same plan a won estimate leaves on its job */
function newRows(y){ return y && y._cdm === 'custom' ? K.clean((W.__gcNJ && W.__gcNJ.rows) || y._cds || customRows(null)) : null; }
function newJobWhy(y){ var R = newRows(y); if (!R) return ''; var c = K.calc(R, num(y.contract) || 100); return c.ok ? '' : 'Draw schedule: ' + sumHtml(c); }
function newJob(p){
  var R = newRows(p); delete p._cdm; delete p._cds; if (!R) return p;
  var T = num(p.contract), at = nowIso(); p.drawMode = 'plan'; p.drawSchedule = '';
  p.drawPlan = { key: 'custom', label: 'Custom draw schedule', total: T, rows: R, v: 2, _fe: true, _jobFe: true, by: 'person', from: '', at: at, editedBy: myName(), editedAt: at };
  p.drawPlan.draws = P().drawsOf('custom', T, p, R); return p;
}
/* Save in the builder: blocked (inline) until the schedule adds up */
function builderBlock(){
  try {
    var X = P(); if (!X || !X.slotState || !X.slotState()) return false;
    var pl = X.state(X.builderEst()).plan; if (!pl.rows) return false;
    var c = K.calc(pl.rows, pl.total); if (c.ok || true) return false;   /* patch ESTPAYFIX (owner 12/10): Save always works — the schedule's own line says what is off and offers the fixes */
    var b = D.getElementById('ej-pt'); if (b) { b.__h = ''; X.paint(); var sm = b.querySelector('[data-ps-sum]'); if (sm) { sm.textContent = '⚠ Not saved — ' + c.why; try { sm.scrollIntoView({ block: 'center' }); } catch (e) {} } }
    try { if (typeof W.toast === 'function') W.toast('⚠ Not saved — the payment schedule must add up to 100% of the contract.', '#b42318'); } catch (e) {}
    return true;
  } catch (e) { warn(e); return false; }
}

/* ── the job: billing milestones ── */
function baseOf(p){ return num(p.contract) || num(p.contractAmt) || num(p.bidAmount) || num(p.drawPlan && p.drawPlan.total); }
function setProj(pid, fn){
  var f = function(l){ return (Array.isArray(l) ? l : []).map(function(p){ return p && s(p.id) === s(pid) ? fn(Object.assign({}, p)) : p; }); };
  var L = f(arr(C().projects));
  if (typeof W._setProjects === 'function') W._setProjects(f);
  try { if (W._gcApplySync) W._gcApplySync('projects', L); } catch (e) {}
  try { if (W._crm) W._crm.projects = L; } catch (e) {}
}
function jobDraws(p){ try { return p && p.drawPlan && P() ? arr(P().drawsOf(p.drawPlan.key, baseOf(p), p)) : []; } catch (e) { warn(e); return []; } }
function won(p){ var pipe = false; try { pipe = W._gcIsPipelineJob ? !!W._gcIsPipelineJob(p) : /estimat|bid|lead|pipeline|negotiat/i.test(s(p.status)); } catch (e) {} return !pipe && (num(p.contract) > 0 || !!p.contractSignedAt) && !/cancel|lost|dead/i.test(s(p.status)); }
function oldJob(p){ try { if (W._gcInvLink && W._gcInvLink.isPastJob && W._gcInvLink.isPastJob(p)) return true; } catch (e) {} return !!(p.importedHistory || p.dataEntry || s(p.createdVia) === 'invoice-entry'); }
/* the deposit draft: once, when a job made from a proposal with a schedule is won (never sent — ✅ Approvals; held by ⏸ / the 🤖 switch) */
function scanDeposits(){
  if (paused() || !P() || !P().makeDrawInvoice) return 0;
  var n = 0;
  arr(C().projects).forEach(function(p){
    if (!p || !p.drawPlan || !Array.isArray(p.drawPlan.rows) || p.drawMode !== 'plan' || p.drawPlan.depAt || !won(p) || oldJob(p) || contractWins(p) || !(baseOf(p) > 0)) return;
    var first = jobDraws(p).filter(function(d){ return d.ms === 'signing' && d.amount > 0; }); if (!first.length) return;
    if (first.every(function(d){ return invOfDraw(p.id, d.id); })) { setProj(p.id, function(x){ x.drawPlan = Object.assign({}, x.drawPlan, { depAt: nowIso(), depBy: 'already invoiced' }); return x; }); return; }
    var iv = P().makeDrawInvoice(Object.assign({}, p, { pct: num(p.pct) }), num(p.pct), 'signing');
    if (iv) { n++; setProj(p.id, function(x){ x.drawPlan = Object.assign({}, x.drawPlan, { depAt: nowIso(), depInv: iv.id }); return x; }); }
  });
  return n;
}
/* staff: a milestone reached → its invoice draft (one draft; ✅ Approvals / Send as always) */
function markReached(pid, id){
  var p = proj(pid); if (!p || !p.drawPlan) return { ok: false, why: 'No payment schedule on this job.' };
  if (!canEdit()) return { ok: false, why: 'Only a PM, the office, an estimator or an admin can mark a payment milestone.' };
  var cw = contractWins(p); if (cw) return { ok: false, why: (W._gcPayApps && W._gcPayApps.show(p)) ? 'This job is billed by its contract (' + cw + ') — use its pay application.' : 'This job’s payment schedule makes no invoices now. Press Use the payment schedule first.' };
  var d = jobDraws(p).filter(function(x){ return x.id === id; })[0]; if (!d) return { ok: false, why: 'Not on the schedule.' };
  if (invOfDraw(pid, id)) return { ok: false, why: 'Already invoiced.' };
  setProj(pid, function(x){ var rc = Object.assign({}, x.drawPlan.reached || {}); rc[id] = { at: nowIso(), by: myName() }; x.drawPlan = Object.assign({}, x.drawPlan, { reached: rc }); return x; });
  if (d.when === 'final' || d.when === 'punch') setProj(pid, function(x){ if (!s(x.completedAt) && !s(x.completionDate)) { x.completionDate = ymd(new Date()); x.completionDateBy = 'payment milestone'; } return x; });
  var q = proj(pid), iv = P().makeDrawInvoice(Object.assign({}, q, { pct: num(q.pct) }), num(q.pct), 'milestone');
  if (!iv) { var pd = P().pastDue && P().pastDue(q); return { ok: true, inv: null, why: pd ? 'Marked reached. Its invoice waits: an earlier draw is past due (⛔ stop work rule).' : 'Marked reached.' }; }
  return { ok: true, inv: iv, why: 'Marked reached — invoice draft ' + money(iv.amt) + ' made; it waits on ✅ Approvals (nothing is sent until someone sends it).' };
}
/* staff: change the remaining (not invoiced) rows of a job — the old rows are archived on the job (never purged) */
var JOBEDIT = {};
function jobHost(pid){
  return { plan: function(){ var p = proj(pid) || {}; var e = JOBEDIT[pid]; return { key: p.drawPlan && p.drawPlan.key, rows: e ? e.rows : rowsOfJob(p), total: baseOf(p) + coNet(p), tplKey: '' }; },
    set: function(rows){ JOBEDIT[pid] = { rows: K.clean(rows) }; }, repaint: function(){ JOB.sig = ''; paintJob(); } };
}
function rowsOfJob(p){ var dp = p && p.drawPlan; if (!dp) return []; if (Array.isArray(dp.rows) && dp.rows.length) return K.clean(dp.rows); var d = defaultRows(dp.key); return d || []; }
function saveJobRows(pid){
  var p = proj(pid), e = JOBEDIT[pid]; if (!p || !e) return { ok: false, why: 'Nothing changed.' };
  if (!canEdit()) return { ok: false, why: 'Only a PM, the office, an estimator or an admin can change the schedule.' };
  var inv = invoicedMap(pid), old = rowsOfJob(p);
  var missing = old.filter(function(r){ return inv[r.id] != null && !e.rows.some(function(x){ return x.id === r.id; }); });
  if (missing.length) return { ok: false, why: 'An invoiced payment cannot be removed.' };
  var c = K.calc(e.rows, baseOf(p)); if (!c.ok) return { ok: false, why: c.why };
  setProj(pid, function(x){ var dp = x.drawPlan || {}; x.drawPlan = Object.assign({}, dp, { rows: K.clean(e.rows), _jobFe: true, editedBy: myName(), editedAt: nowIso(),
    hist: arr(dp.hist).concat([{ rows: clone(dp.rows || old), key: dp.key, at: nowIso(), by: myName() }]) }); x.drawMode = x.drawMode === 'insurance' ? x.drawMode : 'plan'; return x; });
  delete JOBEDIT[pid]; return { ok: true };
}
function stateOf(p, d){
  var iv = invOfDraw(p.id, d.id), rc = p.drawPlan && p.drawPlan.reached && p.drawPlan.reached[d.id];
  if (iv) { var st = low(iv.status); if (/paid/.test(st) && !/unpaid|partial/.test(st)) return ['paid', 'Paid']; if (/^(draft|pm_review|pending|held)$/.test(st)) return ['draft', 'Invoice draft — waits on ✅ Approvals']; return ['inv', 'Invoiced' + (iv.due ? ' · due ' + s(iv.due) : '')]; }
  if (rc) return ['reached', 'Reached ' + s(rc.at).slice(0, 10)];
  return ['later', d.when === 'signing' ? 'Due at signing' : 'Not reached yet'];
}
function nextOf(p){ if (num(p.contract) > 0 && W._gcJobCollected && W._gcJobCollected(p.id) >= num(p.contract) + coNet(p) - 1) return null;   /* patch PAIDNEXT: paid in full */ var L = jobDraws(p).filter(function(d){ return d.amount > 0; }); for (var i = 0; i < L.length; i++) { var st = stateOf(p, L[i])[0]; if (st !== 'paid') return { d: L[i], st: st }; } return null; }
/* patch NEXTBILL: the next payment nobody made an invoice for, and the ones before it that wait as a draft */
function nextBill(p){
  if (!showable(p) || appsWin(p)) return null; var L = jobDraws(p).filter(function(d){ return d.amount > 0; }), wait = [];
  for (var i = 0; i < L.length; i++) { var st = stateOf(p, L[i])[0]; if (st === 'draft') wait.push(short(L[i]) + (/\$/.test(short(L[i])) ? '' : ' ' + money(L[i].amount))); if (st !== 'later' && st !== 'reached') continue;
    return { id: s(L[i].id), amount: r2(L[i].amount), words: short(L[i]), type: L[i].when === 'signing' ? 'Deposit' : i === L.length - 1 ? 'Final Payment' : 'Progress Payment', reached: st === 'reached' || L[i].when === 'signing', wait: wait }; }
  return L.length ? { none: true, wait: wait } : null;
}
function cardHtml(p){
  var L = jobDraws(p), cw = contractWins(p), co = coNet(p), ed = JOBEDIT[p.id], can = canEdit();
  var lbl = ''; try { lbl = (P().PLANS || {})[p.drawPlan.key] || ''; } catch (e) {}
  var h = '<div class="gcpj-h"><b>💵 Payment schedule</b> <span class="gm">' + esc(Array.isArray(p.drawPlan.rows) ? (p.drawPlan._jobFe ? 'from the signed proposal, changed for this job' : 'from the signed proposal') : lbl) + ' · ' + money(baseOf(p)) + (co ? ' + change orders ' + money(co) : '') + '</span></div>';
  var pk = (W._gcPayApps && W._gcPayApps.show(p)), pn = arr(p.payApps).some(function(a){ return a && !a.removed && a.status !== 'draft'; });   /* patch PAYAPPINV */
  if (cw && /pay ?app/i.test(cw) && !pk) h += '<div class="gcpj-n" data-pj-contract>This payment schedule makes no invoices now.' + (can && W._gcPayApps ? ' <button type="button" class="bt" onclick="window._gcPayApps.setWay(\'' + esc(p.id) + '\',\'schedule\')">Use the payment schedule</button>' : '') + '</div>';
  else if (cw) h += '<div class="gcpj-n" data-pj-contract>📑 This job is billed by its contract (' + esc(cw) + ') — the contract wins. The proposal’s schedule below is for reference only; no milestone invoices are made from it.' + (can && !pn && W._gcPayApps && /pay ?app/i.test(cw) ? ' <button type="button" class="bt" onclick="window._gcPayApps.setWay(\'' + esc(p.id) + '\',\'schedule\')">Use the payment schedule</button>' : '') + '</div>';
  if (co && L.some(function(d){ return d.was != null; })) h += '<div class="gcpj-n" data-pj-co>Change orders ' + (co > 0 ? '+' : '') + money(co) + ' (approved, not billed on their own invoice) → the remaining payments moved proportionally: ' + L.filter(function(d){ return d.was != null; }).map(function(d){ return esc(short(d)) + ' ' + money(d.was) + ' → ' + money(d.amount); }).join(' · ') + '. Invoices already made are not changed.</div>';
  if (ed) {
    var locked = {}; var inv = invoicedMap(p.id); Object.keys(inv).forEach(function(k){ locked[k] = true; });
    return h + editorHtml('job:' + p.id, { key: p.drawPlan.key, rows: ed.rows, total: baseOf(p) }, locked) + '<div class="acts"><button type="button" class="bt pri" data-pj-a="save">Save schedule</button><button type="button" class="bt" data-pj-a="cancel">Cancel</button><span class="gm" data-pj-msg></span></div>';
  }
  h += '<div class="gcpj-l">' + L.map(function(d){
    var st = stateOf(p, d), btn = can && !cw && st[0] === 'later' && d.when !== 'signing' && d.amount > 0;
    var dep = can && !cw && st[0] === 'later' && d.when === 'signing' && d.amount > 0 && won(p);
    return '<div class="gcpj-r" data-pj-draw="' + esc(d.id) + '" data-pj-st="' + st[0] + '"><span class="t">' + esc(short(d)) + (d.was != null ? ' <s>' + money(d.was) + '</s>' : '') + '<br><span class="gm">' + esc(st[1]) + (d.less > 0 ? ' · ' + money(d.base) + ' less the ' + money(d.less) + ' deposit' : '') + (d.net ? ' · due Net ' + d.net + ' after completion' : '') + '</span></span><b>' + money(d.amount) + '</b>' +
      (btn ? '<button type="button" class="bt" data-pj-a="reach" data-id="' + esc(d.id) + '">✓ Mark reached</button>' : dep ? '<button type="button" class="bt" data-pj-a="reach" data-id="' + esc(d.id) + '">Make deposit invoice draft</button>' : '') + '</div>';
  }).join('') + '</div>';
  if (can && !cw) h += '<div class="acts"><button type="button" class="bt" data-pj-a="edit">✏ Change remaining payments</button><span class="gm" data-pj-msg>' + esc(JOB.msg[p.id] || '') + '</span></div>';
  return h;
}
var JOB = { pid: '', sig: '', msg: {} };
function jcss(){
  if (D.getElementById('gcpj-css')) return; css();
  var x = D.createElement('style'); x.id = 'gcpj-css';
  x.textContent = '#gc-payterms-job{box-sizing:border-box;max-width:100%;background:#fff;color:#111827;border:1px solid #e5e7eb;border-left:4px solid #b45309;border-radius:10px;padding:10px 12px;margin:0 0 12px;font:13px/1.4 Inter,-apple-system,Arial,sans-serif;overflow-wrap:anywhere}' +
    '#gc-payterms-job .gm{color:#57534e;font-size:12px}#gc-payterms-job .gcpj-n{margin:6px 0;padding:6px 8px;border-radius:8px;background:#fffbeb;border:1px solid #fde68a;color:#78350f;font-size:12.5px}' +
    '#gc-payterms-job .gcpj-r{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 0;border-top:1px solid #f3f4f6}#gc-payterms-job .gcpj-r .t{flex:1 1 220px;min-width:0}#gc-payterms-job .gcpj-r[data-pj-st=paid] b{color:#166534}' +
    '#gc-payterms-job .bt{min-height:34px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:700 12.5px Inter,Arial,sans-serif;padding:4px 10px;cursor:pointer}#gc-payterms-job .bt.pri{background:#16a34a;border-color:#16a34a;color:#fff}#gc-payterms-job .acts{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}';
  (D.head || D.documentElement).appendChild(x);
}
/* patch TRACKPLAN: what the job page shows where the 50/50 tracker was ('' = the tracker, as before) */
function appsWin(p){ var w = contractWins(p); try { if (!w && W._gcBillMethods && W._gcBillMethods.usesPayApps(p)) w = 'pay applications'; } catch (e) { warn(e); } return w; }   /* the billing set-up of the job says so, the first one is not made yet */
function trackHtml(p){
  try {
    if (!p || arr(p.drawPayments).length) return ''; var cw = appsWin(p), app = /pay app/.test(s(cw)), h1 = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px"><b style="font-size:13px">💵 Payment schedule</b><span style="font-size:11px;color:#57534e">Contract: ' + money(p.contract) + '</span>', b = 'style="min-height:32px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:700 12px Inter,Arial,sans-serif;padding:4px 10px;cursor:pointer"';
    if (app && !(W._gcPayApps && W._gcPayApps.show(p))) return h1 + (canEdit() && W._gcPayApps ? '<button type="button" ' + b + ' onclick="window._gcPayApps.setWay(\'' + esc(p.id) + '\',\'schedule\')">Use the payment schedule</button>' : '') + '</div><div style="font-size:12.5px;color:#44403c">This job’s payment schedule makes no invoices now.</div>';   /* patch PAYAPPINV */
    if (app && !s(p.drawSchedule)) return h1 + (canEdit() && W._gcA8 && W._gcA8.payApp && W._gcA8.payApp.open ? '<button type="button" ' + b + ' onclick="window._gcA8.payApp.open(\'' + esc(p.id) + '\')">🏗 Pay apps</button>' : '') + '</div><div style="font-size:12.5px;color:#44403c">This job is billed by ' + esc(cw) + ', not by draws.</div>';
    if (cw || !showable(p)) return ''; var L = jobDraws(p).filter(function(d){ return d.amount > 0; }); if (!L.length) return '';
    return h1 + (canEdit() ? '<button type="button" ' + b + ' onclick="window._gcPayTerms.openCard(\'' + esc(p.id) + '\')">Open the schedule</button>' : '') + '</div>' + L.map(function(d){ var st = stateOf(p, d);
      return '<div style="display:flex;gap:10px;align-items:baseline;padding:7px 0;border-top:1px solid #f3f4f6;font-size:12.5px"><span style="flex:1;min-width:0">' + esc(short(d)) + '<br><span style="font-size:11.5px;color:' + (st[0] === 'paid' ? '#166534' : '#57534e') + '">' + esc(st[1]) + '</span></span><b>' + money(d.amount) + '</b></div>'; }).join('');
  } catch (e) { warn(e); return ''; }
}
function openCard(pid){ JOB.pid = s(pid); JOB.sig = ''; paintJob(); setTimeout(function(){ try { if (W._gcJtb && W._gcJtb.open) W._gcJtb.open('#gc-payterms-job'); } catch (e) { warn(e); } }, 60); }
function showable(p){ try { return !!(p && p.drawPlan && P() && (P().PLANS || {})[p.drawPlan.key] && p.drawPlan.key !== 'ins'); } catch (e) { return false; } }
function paintJob(){
  try {
    var el = D.getElementById('gc-payterms-job'), p = proj(JOB.pid);
    var back = null; Array.prototype.forEach.call(D.querySelectorAll('main button'), function(b){ if (!back && /^\s*←\s*All Projects\s*$/.test(b.textContent || '')) back = b; });
    if (!back || !showable(p)) { if (el) el.remove(); return; }
    var jbox = typeof W._gcJobBox === 'function' ? W._gcJobBox(back) : null; if (!jbox) return;
    jcss();
    if (!el) { el = D.createElement('div'); el.id = 'gc-payterms-job'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Payment schedule'); el.addEventListener('click', onJobClick); }
    if (el.parentNode !== jbox) jbox.insertBefore(el, jbox.firstChild);
    if (el.contains(D.activeElement) && D.activeElement && /INPUT|SELECT/.test(D.activeElement.tagName)) return;
    var h = cardHtml(p), k = s(p.id) + '|' + h; if (JOB.sig === k) return;
    JOB.sig = k; el.setAttribute('data-pid', s(p.id)); el.innerHTML = h;
  } catch (e) { warn(e); }
}
function onJobClick(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pj-a]') : null; if (!b) return;
  var el = D.getElementById('gc-payterms-job'), pid = el && el.getAttribute('data-pid'), a = b.getAttribute('data-pj-a'); if (!pid) return;
  ev.preventDefault();
  if (a === 'reach') { var r = markReached(pid, b.getAttribute('data-id')); JOB.msg[pid] = r.why || ''; JOB.sig = ''; paintJob(); return; }
  if (a === 'edit') { var p = proj(pid); JOBEDIT[pid] = { rows: rowsOfJob(p) }; JOB.sig = ''; paintJob(); return; }
  if (a === 'cancel') { delete JOBEDIT[pid]; JOB.sig = ''; paintJob(); return; }
  if (a === 'save') { var sv = saveJobRows(pid); if (!sv.ok) { var m = el.querySelector('[data-pj-msg]'); if (m) { m.textContent = sv.why; m.style.color = '#b42318'; } return; } JOB.msg[pid] = '✓ Saved — the old schedule is kept in the job’s history.'; JOB.sig = ''; paintJob(); }
}
/* the money tiles: "Next payment" (the job page tells us which job is open) */
function wrapTiles(){
  var f = W._gcJobMoneyTiles; if (typeof f !== 'function' || f.__ps) return;
  var w = function(j){
    var t = f.apply(this, arguments);
    try { if (j && j.id) { JOB.pid = s(j.id); later(paintJob, 0); var p = proj(j.id);
      if (showable(p) && Array.isArray(t) && !contractWins(p) && !t.some(function(x){ return x && x.l === 'Next payment'; })) { var nx = nextOf(p); if (nx) t.push({ l: 'Next payment', v: money(nx.d.amount), h: short(nx.d) + (nx.st === 'draft' ? ' · draft' : nx.st === 'inv' ? ' · invoiced' : '') }); } } } catch (e) { warn(e); }
    return t;
  };
  for (var k in f) { if (k.slice(0, 2) === '__') w[k] = f[k]; } w.__ps = true; W._gcJobMoneyTiles = w;
}
/* the cash forecast (🏦 Cash: "Draws not billed yet"): a job's unbilled schedule rows with their names */
function forecast(p){
  if (!showable(p) || contractWins(p) || p.drawMode !== 'plan') return null;
  var inv = invoicedMap(p.id), L = jobDraws(p).filter(function(d){ return d.amount > 0 && inv[d.id] == null && !(d.credit && inv[d.into] != null); });
  var amt = r2(L.reduce(function(a, d){ return a + d.amount; }, 0));
  return { amt: amt, n: L.length, text: 'Payment schedule · ' + L.map(function(d){ return short(d) + ' ' + money(d.amount); }).join(' · ') };
}
/* ride the CRM's render (no timers of our own that reach the cloud) */
var SQ = 0;
(function(){ var prev = W.__gcCrmBox; W.__gcCrmBox = function(o){ var r = typeof prev === 'function' ? prev(o) : o; try { wrapTiles(); if (!SQ) SQ = later(function(){ SQ = 0; try { scanDeposits(); } catch (x) { warn(x); } paintJob(); }, 900); } catch (e) {} return r; }; })();
later(wrapTiles, 1500);
/* patch ESTPAYFIX: "Final payment due on completion" — the last payment (not a credited deposit) is due on completion: its Net days
   go while it is on (amounts unchanged); off → the template's Net days for that row come back (the same row id and "when") */
function finalOnDone(rows, on, key, tplKey){
  var R = K.clean(rows), L = -1; R.forEach(function(r, i){ if (!r.credit) L = i; }); if (L < 0) return R;
  if (on) { delete R[L].net; return R; }
  if (!R[L].net) { var d = defaultRows(key, tplKey) || [], m = d.filter(function(x){ return x.id === R[L].id && x.when === R[L].when && num(x.net) > 0; })[0]; if (m) R[L].net = m.net; }
  return R;
}
W._gcPayTerms = Object.assign({}, K, { core: K, finalOnDone: finalOnDone, draws: draws, line: line, short: short, defaultRows: defaultRows, contractWins: contractWins, coNet: coNet, invoicedMap: invoicedMap,
  customRows: customRows, editorHtml: editorHtml, host: host, newJob: newJob, newJobWhy: newJobWhy, builderBlock: builderBlock, markReached: markReached, saveJobRows: saveJobRows, jobEdit: JOBEDIT, scanDeposits: scanDeposits, paintJob: paintJob, cardHtml: cardHtml,
  nextOf: nextOf, trackHtml: trackHtml, appsWin: appsWin, openCard: openCard, nextBill: nextBill, forecast: forecast, won: won, canEdit: canEdit, startRows: startRows, walkNote: walkNote, midNote: midNote, COMROWS: COMROWS, bigWhy: bigWhy, dedWhy: dedWhy, sendWhy: sendWhy, BIG: BIG, open: function(pid){ JOB.pid = s(pid); JOB.sig = ''; paintJob(); } });
try { console.log('[GC] 💵 Payment schedule on every proposal → job milestones, invoices, portal, cash forecast (patch PAYTERMS) — _gcPayTerms'); } catch (e) {}
})();
