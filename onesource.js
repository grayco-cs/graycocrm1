/* ============================================================================
   GrayCo — ONE SOURCE: portal and CRM read the same records, and the 🧮 Data check (patch ONESOURCE, owner 12/14).   /onesource.js
   Loaded at the end of index.html after /onesource-core.js (tools/patch_ONESOURCE.py).

   1. JOB FOLDERS (Files & Docs → Documents): each folder also lists the job's CRM-made papers, read only, marked "from the CRM"
      (nothing is copied or stored): Invoices ← the job's invoices (number, date, amount, paid / unpaid, 👁 PDF from the CRM's own
      invoice PDF maker), Change Orders, Contracts (signed contract / accepted proposal), Bid Responses and Insurance Certs (staff
      only — sub data is never in a customer portal), Receipts. "In portal" on what the customer's portal shows (the portal uses
      the SAME invoice rule, /onesource-core.js). Folder counts include them; 📎 Upload works as before.
   2. JOB BANNER: when the job page draws its money strip, a "🧮 Data check" tile says how many things don't match (portal ↔ CRM,
      totals, contract, payments …) — tap → each one with what is off and the fix (a person does it; money is never changed here).
   3. ⚙ Admin → 🧮 Data check: the company-wide list (open flags by severity: what is off, where, fix). Also #onesource (the 7 AM
      alert's link) and the Office To-Do "Open data check". Computed on this page from the CRM's lists + a one-time read of the
      server's daily report (no timer, no polling).
   Console: _gcOneSrc.state()
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcOneSrc) return;
var C = W.GCOneSrc; if (!C) { try { console.warn('[GC ONESOURCE] onesource-core.js did not load'); } catch (e) {} return; }
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var usd = C._u.usd;
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC ONESOURCE]', e && e.message || e); } catch (x) {} }
function toast(m){
  try { if (typeof W.showToast === 'function') { W.showToast(m); return; } } catch (e) {}
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('data-os-toast', '1'); t.textContent = m;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:600 13px system-ui,sans-serif;max-width:92vw';
    D.body.appendChild(t); later(function(){ t.remove(); }, 3500); } catch (e) {}
}
function role(){ try { return W._gcRP && W._gcRP.role ? low(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function outsider(){ return /^(sub|subcontractor|customer|client|vendor)/.test(role()); }
function me(){ var c = crm(); return c.currentUser || c.user || {}; }
function isAdminish(){ var r = low(me().role) || role(); try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /admin|office|owner/.test(r) || low(me().payType) === 'owner'; }

/* ── the data: the CRM's lists + a one-time read of what the page does not keep (no timer) ── */
var EXTRA = { report: null, timesheets: null, payrollRuns: null, gc_portal_payments: null, gc_sign_requests: null, at: 0, busy: false };
function creds(){ var u = '', k = ''; try { u = (W.localStorage.getItem('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); k = W.localStorage.getItem('grayco_sb_key') || ''; } catch (e) {} return { u: u, k: k }; }
function kvVal(v){ if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }
function pull(force){
  if (EXTRA.busy || (!force && Date.now() - EXTRA.at < 300000)) return Promise.resolve(false);
  var c = creds(); if (!c.u || !c.k || typeof W.fetch !== 'function') return Promise.resolve(false);
  EXTRA.busy = true;
  var keys = ['gc_onesource_report', 'invoicePayments', 'timesheets', 'payrollRuns', 'gc_portal_payments', 'gc_sign_requests'];
  return W.fetch(c.u + '/rest/v1/gc_kv?select=key,value&key=in.(' + keys.map(function(k){ return '%22' + k + '%22'; }).join(',') + ')', { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : []; }).then(function(rows){
      EXTRA.busy = false; EXTRA.at = Date.now();
      (Array.isArray(rows) ? rows : []).forEach(function(r){ var v = kvVal(r.value); if (r.key === 'gc_onesource_report') EXTRA.report = arr(v)[0] || null; else if (r.key === 'invoicePayments') EXTRA.ledger = v && typeof v === 'object' && !Array.isArray(v) ? v : null; else EXTRA[r.key] = arr(v); });   /* patch MONEYFLOW: the payment list */
      CACHE = {}; return true;
    }, function(){ EXTRA.busy = false; return false; });
}
function subQueue(){ try { return JSON.parse(W.localStorage.getItem('gc_sub_approvals') || '[]'); } catch (e) { return []; } }   /* patch SUBONCE: the sub bills that wait in Approvals */
function data(){
  var c = crm();
  return C.norm({ gc_sub_approvals: subQueue(), goneInvs: W._gcInvTombstones ? W._gcInvTombstones() : [] /* patch SUBONCE */, projects: c.projects, invoices: c.invoices, invs: c.invs, changeOrders: c.changeOrders, cos: c.cos, expenses: c.expenses, gcAcctRegister: W._gcCostRegister ? W._gcCostRegister() : c.gcAcctRegister /* patch ONECOST: the bank lines the job cost is counted with */, projectDocs: c.projectDocs, estimates: c.estimates,
    subs: c.subs, projectPayments: c.projectPayments, invoicePayments: EXTRA.ledger, customers: c.customers, gc_deleted_projects: c.gc_deleted_projects,
    payrollRuns: EXTRA.payrollRuns || c.payrollRuns, timesheets: EXTRA.timesheets || c.timesheets, gc_portal_payments: EXTRA.gc_portal_payments, gc_sign_requests: EXTRA.gc_sign_requests });
}
var CACHE = {};
function sigNow(){ var c = crm(); return [arr(c.projects).length, arr(c.invoices).length, arr(c.invs).length, arr(c.expenses).length, arr(c.changeOrders).length, arr(c.projectDocs).length, arr(c.subs).length, EXTRA.at, Math.floor(Date.now() / 4000)].join('|'); }
function cached(k, f){ var sg = sigNow(); if (CACHE[k] && CACHE[k].sg === sg) return CACHE[k].v; var v = f(); CACHE[k] = { sg: sg, v: v }; return v; }
try { W.addEventListener('gc-sync-updated', function(){ CACHE = {}; }); } catch (e) {}
function projOf(j){ var pid = s(j && (j.id || j)); return arr(crm().projects).filter(function(p){ return s(p.id) === pid; })[0] || (j && typeof j === 'object' ? j : null); }
function rowsFor(j){ var p = projOf(j); if (!p || outsider()) return null; return cached('rows:' + s(p.id), function(){ var F = C.folderRows(data(), p, { staff: true });
  var AA = W._gcAcctAns; if (AA) (F['Invoices'] || []).forEach(function(r){ var v = r.inPortal && arr(crm().invoices).filter(function(x){ return s(x.id) === r.id; })[0], h = v ? AA.held(v) : ''; if (h) { r.inPortal = false; r.notShown = h; } });   /* patch ACCTANS: waiting for "Approve & send" */
  return F; }); }
function flagsFor(j){ var p = projOf(j); if (!p || outsider() || noMoney()) return []; return cached('flags:' + s(p.id), function(){
  var mine = C.jobFlags(data(), p), have = {}; mine.forEach(function(f){ have[f.id] = 1; });
  arr(EXTRA.report && EXTRA.report.flags).forEach(function(f){ if (f.where && s(f.where.pid) === s(p.id) && !have[f.id]) { have[f.id] = 1; mine.push(f); } });   /* the server's flags for this job (e.g. payroll / bills it read) */
  noProof(p).forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; mine.push(f); } });   /* patch NOPROOF */
  return mine; }); }

/* patch MONEYFLOW: the notes name amounts — a superintendent, an APM or the marketing side never sees them on a job, and the company-wide list
   is the office's and the admins' (by role) */
function books(){ if (isAdminish()) return true; try { return typeof W._gcCanSeeMoney === 'function' && !!W._gcCanSeeMoney(); } catch (e) { return false; } }
function noMoney(){ if (books()) return false; try { if (W._gcNoCustMoney && W._gcNoCustMoney()) return true; } catch (e) {} return !/project\s*manager|(^|[^a-z])pm([^a-z]|$)|estimat/i.test(low(me().role) || role()); }

/* ── 1 · the folders ── */
function count(j, cat){ var r = rowsFor(j); if (!r) return 0; if (cat) return (r[cat] || []).length; return Object.keys(r).reduce(function(t, k){ return t + r[k].length; }, 0); }
var CHIP = 'display:inline-block;border-radius:6px;padding:0 6px;font-size:10px;font-weight:700;margin-left:4px;';
function rowHtml(r){
  var st = r.status ? '<span style="' + CHIP + (r.paid || /signed|accepted|good|posted/i.test(r.status) ? 'background:#dcfce7;color:#166534' : /expired|no coi|unpaid/i.test(r.status) ? 'background:#fee2e2;color:#991b1b' : 'background:#fef3c7;color:#92400e') + '">' + esc(r.status) + '</span>' : '';
  var pt = r.staffOnly ? '<span style="' + CHIP + 'background:#f3f4f6;color:#374151" title="Staff only — never in a customer portal">Staff only</span>' : r.notShown ? '<span data-os-held="1" style="' + CHIP + 'background:#fef3c7;color:#92400e" title="Waiting on ✅ Approvals — the customer sees it when it is approved">' + esc(r.notShown) + '</span>' : r.inPortal ? '<span data-os-inportal="1" style="' + CHIP + 'background:#e0f2fe;color:#075985" title="The customer sees this in their portal">In portal</span>' : '<span style="' + CHIP + 'background:#f3f4f6;color:#6b7280">Not in portal</span>';
  var link = r.kind === 'invoice' && r.linked === false ? '<span style="' + CHIP + 'background:#fee2e2;color:#991b1b" title="Matches this job only by name — see 🧮 Data check">not linked</span>' : '';
  return '<div data-os-row="' + esc(r.key) + '" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid #eef0f3;font-size:12px">' +
    '<div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(r.title) + '"><b>' + esc(r.title) + '</b>' +
    '<span style="' + CHIP + 'background:#ede9fe;color:#5b21b6" title="Made in the CRM — read only, nothing copied">from the CRM</span>' + st + pt + link +
    '<span style="color:#6b7280;margin-left:6px;font-size:10px">' + esc(r.date || '') + (r.amount != null && r.amount !== '' ? ' · ' + esc(usd(r.amount)) : '') + '</span></div>' +
    '<button type="button" data-os-open="' + esc(r.key) + '" title="View" style="background:none;border:none;cursor:pointer;font-size:12px;color:#2563eb">👁</button></div>';
}
function mount(el, j, cat){
  if (!el) return;
  var r = rowsFor(j), list = r ? (r[cat] || []) : [];
  var html = list.map(rowHtml).join('');
  if (el.__osHtml === html) return;
  el.__osHtml = html; el.innerHTML = html; el.setAttribute('data-os-n', String(list.length));
  el.onclick = function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-os-open]') : null; if (!b) return;
    ev.stopPropagation(); var k = b.getAttribute('data-os-open'), row = list.filter(function(x){ return x.key === k; })[0]; if (row) act(row.open || {});
  };
}

/* ── fix / open actions — a person taps; nothing here changes money ── */
function act(a){
  a = a || {};
  try {
    if (a.act === 'invoicePdf') { if (typeof W._gcViewInvoicePDF === 'function') return W._gcViewInvoicePDF(a.id, a.pid); if (typeof W.gcOpenInvoicePDF === 'function') return W.gcOpenInvoicePDF(a.id); return toast('The invoice PDF maker is not loaded yet.'); }
    if (a.act === 'leftEnd') return W._gcLeftCheck.end(a).then(function(r){ toast(r.ok ? 'Their sign-in has ended.' : 'Not ended yet, try again. ' + r.error); CACHE = {}; if (D.querySelector('[data-os-modal="admin"]')) openAll(); });   /* patch LEFTPERSON */
    if (a.act === 'url') return W.open(a.url, '_blank', 'noopener');
    if (a.act === 'data') { var x = arr(crm().expenses).filter(function(e){ return s(e.id) === s(a.id); })[0]; if (x && typeof W._viewFile === 'function') return W._viewFile(x.receiptData, x.receiptName || 'Receipt'); return go('expenses'); }
    if (a.act === 'subCoi') { if (typeof W._gcOpenSubCOI === 'function') return Promise.resolve(W._gcOpenSubCOI(a.id || a.name)).then(function(ok){ if (ok === false) toast('No COI file on this sub yet.'); }); return go('subs'); }
    if (a.act === 'estimate') { if (crm().openEst) return crm().openEst(a.id); return job(a.pid); }
    if (a.act === 'job') { closeAll(); return a.tab === 'docs' && typeof W._navToJobDocs === 'function' ? W._navToJobDocs(a.pid) : job(a.pid); }
    if (a.act === 'view') { closeAll(); return go(a.view); }
    if (a.act === 'contract') { closeAll(); if (W._gcMoneyStrip && W._gcMoneyStrip.contract) return W._gcMoneyStrip.contract(a.pid); return job(a.pid); }
    if (a.act === 'subBills') { closeAll(); if (W._gcSubOnce) W._gcSubOnce.focus(a.pid, a.name); go('invoices'); later(function(){ [].some.call(D.querySelectorAll('button'), function(b){ if (!/^Sub Invoices \(/.test(s(b.textContent)) || !b.getClientRects().length) return false; b.click(); return true; }); }, 500); return; }   /* patch SUBONCE */
    if (a.act === 'jobsPair') return pair(a.pids || []);
    if (a.act === 'dupMerge' || a.act === 'dupUnmerge') { if (!W._gcDupJob) return toast('Reload the page and try again.'); return a.act === 'dupMerge' ? W._gcDupJob.openMerge(a.pids || []) : W._gcDupJob.unmerge(a.pid); }   /* patch DUPJOB5 */
    if (a.act === 'linkInvoice') return confirmBox('Link this invoice to the job?', 'It stays exactly as it is (same amount, same status) — it just gets this job’s id, so the job’s money, folders and reports count it like the portal does.', function(){ linkInvoice(a.id, a.pid); });
    if (a.act === 'applyLedger') return confirmBox('Put the recorded payment on the invoice?', 'The payment is already in the payment list. This writes it on the invoice too, so the invoice, the customer portal and what is owed all agree. No message is sent.', function(){ applyLedger(a.id); });   /* patch MONEYFLOW */
    if (a.act === 'payBack') return confirmBox('Put this payment back?', 'It is written on ' + a.no + ' again as it was: ' + a.say + '. Look at the bank or the check first if you are not sure. No money moves and no message is sent.', function(){ payBack(a.id, a.h); });   /* patch PAYLOST */
    if (a.act === 'payOffOk') return confirmBox('Was it taken off on purpose?', 'Then ' + a.no + ' stays as it is now and leaves this list. Your name is written in its history.', function(){ payOffOk(a.id, a.h); });
    if (a.act === 'payOpen') { if (!W._gcPayDetail) return toast('Reload the page and try again.'); return W._gcPayDetail.open(a.id); }
    if (a.act === 'cardBack') return confirmBox('Put the card payment back on the invoice?', a.both ? 'Only if the refund on this invoice was for this card payment. The refund stays written down. No message is sent.' : 'If the money was given back to the customer, write that down as a refund on the invoice too. No message is sent.', function(){ if (!W.gcPaymentLedger || !W.gcPaymentLedger.putBack) return toast('Reload the page and try again.'); W.gcPaymentLedger.putBack(a.id, a.pay).then(function(r){ CACHE = {}; toast(r && r.ok ? 'The payment is on the invoice again.' : (r && r.why) || 'Try again in a moment.'); later(repaint, 300); }); });   /* patch PAYOFF */
    if (a.act === 'showCO') return confirmBox('Show this invoice to the customer?', 'It goes into the customer’s portal as a sent invoice, with its amount and due date. No text or e-mail is sent now.', function(){ showCO(a.id); });   /* patch COSHOW */
    if (a.act === 'wsSent') return wasSentAsk(a);   /* patch WASSENT */
    if (a.act === 'wsSend') { if (typeof W._gcInvoiceSendMenu !== 'function') return toast('Reload the page and try again.'); closeAll(); return W._gcInvoiceSendMenu(a.id); }
    if (a.act === 'wsDraft') return confirmBox('Is invoice ' + a.no + ' a draft?', 'It stays a draft and leaves this list. The customer does not see it. Nothing is deleted.', function(){ itsDraft(a.id); });
    if (a.act === 'npSend') { closeAll(); return W._gcInvSend.ask(a.id); }   /* patch NOPROOF: the Send window asks once more */
    if (a.act === 'npHand') return confirmBox('Do they have invoice ' + a.no + '?', 'It stays marked sent, with your name and today’s date. No text or e-mail goes out now. They get the usual reminder before it is due.', function(){ W._gcInvSend.hand(a.id); S.acted.push({ op: 'hand', id: a.id }); CACHE = {}; later(repaint, 300); });
    if (a.act === 'npDraft') return confirmBox('Put invoice ' + a.no + ' back to draft?', 'The customer does not see it in the portal any more. You can send it later. Nothing is deleted.', function(){ backToDraft(a.id); });
    if (a.act === 'payments') { if (!W.gcPaymentLedger) return toast('Reload the page and try again.'); closeAll(); return W.gcPaymentLedger.open(a.id); }   /* patch PAYJOIN */
    if (a.act === 'portalStageAuto') return confirmBox('Let the portal follow the job?', 'The customer’s progress tracker goes back to Auto: it follows the job’s status and % complete. No message is sent.', function(){ stageAuto(a.pid); });
  } catch (e) { warn(e); toast('Could not open that — ' + (e && e.message || e)); }
}
/* two (or more) jobs side by side — renumber / rename them yourself in each job (nothing is changed here) */
function pair(pids){
  var ps = pids.map(function(id){ return projOf(id); }).filter(Boolean); if (!ps.length) return;
  var F = [['PO / job #', function(p){ return p.autoPO || p.po; }], ['Status', function(p){ return p.status; }], ['Customer', function(p){ return p.client || p.customerName; }], ['Address', function(p){ return p.address || p.jobAddress; }], ['PM', function(p){ return p.pm; }], ['Created', function(p){ return s(p.created || p.createdAt).slice(0, 10); }],
    ['Invoices', function(p){ return String(C.folderRows(data(), p, { staff: true }).Invoices.length); }]];
  var cols = ps.map(function(p){ return '<div data-os-paircol="' + esc(p.id) + '" style="flex:1;min-width:220px;border:1px solid #e5e7eb;border-radius:9px;padding:10px"><b>' + esc(p.name) + '</b>' +
    F.map(function(f){ return '<div style="font-size:13px;margin-top:4px"><span style="color:#6b7280">' + esc(f[0]) + ':</span> ' + esc(f[1](p) || '—') + '</div>'; }).join('') +
    '<button class="gc-os-b" data-os-job="' + esc(p.id) + '">Open this job to renumber / rename ›</button></div>'; }).join('');
  var ov = shell('pair', 'Jobs side by side', 'Same PO / job number or the same name. Open the one to change and renumber or rename it there — nothing is changed here.', '<div style="display:flex;gap:10px;flex-wrap:wrap">' + cols + '</div>');
  wire(ov, []);
}
function job(pid){ if (typeof W._navToJob === 'function') W._navToJob(pid); }
function go(v){ if (typeof W._setView === 'function') W._setView(v); }
function linkInvoice(id, pid){
  var setI = W._setInvoices; if (typeof setI !== 'function') return toast('Reload the page and try again.');
  var now = new Date().toISOString(), who = s(me().name) || 'CRM';
  setI(function(l){ return (l || []).map(function(r){ return r && s(r.id) === s(id) && !s(r.pid) ? Object.assign({}, r, { pid: pid, linkedBy: who + ' (Data check)', linkedAt: now, updatedAt: now }) : r; }); });
  S.acted.push({ op: 'link', id: id, pid: pid, at: now }); CACHE = {}; toast('Linked to the job.'); later(repaint, 300);
}
/* patch PAYLOST: bills and invoices whose own history holds a payment that is not on them any more. Admin and office only; a person decides each one. */
function lostList(){
  var P = W._gcPayDetail; if (!isAdminish() || outsider() || !P || !P.back || !P.canUse() || !C.inv.lostPay) return [];
  return arr(crm().invoices).map(function(r){
    var h = C.inv.lostPay(r); if (!h) return null; var cust = C.inv.isCustomer(r), p = projOf({ id: r.pid }) || {}, who = s(cust ? r.client : r.sub || r.vendor), no = s(r.invNum || r.num || r.number || r.qbNum), kind = cust ? 'invoice' : low(r.type) === 'supplier' || r.isSupplier ? 'supplier bill' : 'sub bill';
    var say = C._u.usd(h.amount) + (h.date ? ', ' + usDay(h.date) : '') + (h.method ? ', ' + h.method : '') + (h.ref ? ' ' + h.ref : ''), name = (cust ? 'invoice ' : 'bill ') + (no || 'without a number') + (who ? ' (' + who + ')' : '');
    return { id: 'pay_lost:' + s(r.id) + ':' + h.id, key: 'pay_lost:' + s(r.id), sev: 'high', area: cust ? 'ar' : 'ap', code: 'pay_lost', what: name.charAt(0).toUpperCase() + name.slice(1) + ' says ' + C._u.usd(h.open) + ' is open, but its own history has a payment that is not on it any more.',
      list: ['The payment: ' + say, 'Recorded by ' + (h.by || 'somebody') + (h.at ? ' on ' + usDay(new Date(h.at).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })) : '')], where: { kind: kind, name: s(p.name), po: s(p.autoPO || p.po), pid: s(r.pid) },
      fix: { label: 'Put it back', act: 'payBack', id: s(r.id), h: h.id, no: name, say: say }, more: [{ label: 'It was taken off on purpose', act: 'payOffOk', id: s(r.id), h: h.id, no: name }, { label: 'Payment details', act: 'payOpen', id: s(r.id) }] };
  }).filter(Boolean);
}
function payBack(id, h){ W._gcPayDetail.back(id, h).then(function(r){ toast(r.ok ? 'The payment is back on the bill.' : 'Not put back. ' + r.error); if (r.ok) S.acted.push({ op: 'payBack', id: id }); CACHE = {}; later(repaint, 300); }); }
function payOffOk(id, h){ W._gcPayDetail.back(id, h, true).then(function(r){ toast(r.ok ? 'Noted. It stays off.' : 'Not saved. ' + r.error); if (r.ok) S.acted.push({ op: 'payOffOk', id: id }); CACHE = {}; later(repaint, 300); }); }
function applyLedger(id){   /* patch MONEYFLOW: a person tapped the fix */
  var setI = W._setInvoices, L = EXTRA.ledger && EXTRA.ledger[s(id)]; if (typeof setI !== 'function' || !L) return toast('Reload the page and try again.');
  var now = new Date().toISOString(), who = s(me().name) || 'CRM';
  setI(function(l){ return (l || []).map(function(r){ if (!r || s(r.id) !== s(id)) return r; var M = C.inv.missing(r, L); if (!M.length) return r;   /* patch PAYJOIN: exactly the missing payments, by their id */
    return Object.assign({}, C.inv.join(r, { id: r.id, payments: M }), { ledgerFixedBy: who + ' (Data check)', updatedAt: now }); }); });
  S.acted.push({ op: 'ledger', id: id, at: now }); CACHE = {}; toast('The payment is on the invoice.'); later(repaint, 300);
}
/* patch COSHOW: change-order invoices that are done and were sent, but wait for an approval nobody was asked for */
function coStuck(){
  var AH = W.GCAcctAns && W.GCAcctAns.hold; if (!AH || !AH.stuckCO) return []; var a = null; try { a = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {}
  var o = { loaded: !!(a && a.loadedAt), cards: arr(a && a.all), seen: W._gcInvSeen };
  return arr(crm().invoices).filter(function(r){ return AH.stuckCO(r, o); }).map(function(r){ var no = C.inv.number(r); var pj = projOf(s(r.pid || r.projectId)) || {}; return { id: 'co_hidden:' + s(r.id), key: 'co_hidden:' + s(r.id), sev: 'high', area: 'ar', code: 'co_hidden', what: 'Invoice ' + no + ' for a finished change order (' + usd(C.inv.amount(r)) + ') is hidden from the customer. It is marked “waiting for approval”, but nobody was asked to approve it.',
    where: { kind: 'invoice', id: s(r.id), pid: s(r.pid || r.projectId), name: s(pj.name), po: s(pj.autoPO || pj.po) }, fix: { label: 'Show it to the customer', act: 'showCO', id: s(r.id), pid: s(r.pid || r.projectId) } }; });
}
/* patch WASSENT (12/24): drafts that had been out (before r328 an overdue invoice that was opened and saved became a draft and left the past-due list).
   The server looks for traces (netlify/functions/_lib/wassent.js); this lists them for the office and admins. A person decides, nothing is sent here. */
var WS = { rows: null, left: 0, read: 0, at: 0, busy: false, err: '' };
function wsPost(op){ return W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'wassent', op: op }) }).then(function(r){ return r.json(); }); }
function wsDraft(r){ return !!r && low(r.status) === 'draft' && !r.deleted && !r.archived && C.inv.isCustomer(Object.assign({}, r, { status: 'sent', visibleAt: '' })); }
function wsPull(force){
  if (!isAdminish() || WS.busy || (!force && WS.at && Date.now() - WS.at < 300000) || !arr(crm().invoices).some(wsDraft)) return Promise.resolve(false);
  WS.busy = true; WS.at = Date.now();
  return wsPost('list').then(function(j){ WS.busy = false; if (!j || !j.ok) return false; WS.rows = arr(j.rows); WS.left = +j.left || 0; CACHE = {}; return true; }, function(){ WS.busy = false; return false; });
}
/* the nightly backups, one after the other, only while this window is open */
function wsNights(){
  if (WS.busy || WS.err || !(WS.left > 0) || !D.querySelector('[data-os-modal="admin"]')) return; WS.busy = true;
  var end = function(e){ WS.busy = false; WS.err = e || ''; wsBar(); wsPull(true).then(function(ch){ if (ch && D.querySelector('[data-os-modal="admin"]') && !D.querySelector('[data-os-confirm]')) openAll(); }); };
  (function next(){ wsBar(); if (!D.querySelector('[data-os-modal="admin"]')) { WS.busy = false; return; }
    wsPost('look').then(function(j){ if (!j || !j.ok) return end((j && j.error) || 'The backups could not be read.'); WS.read++; WS.left = +j.left || 0; if (WS.left > 0) next(); else end(); }, function(){ end('No connection.'); }); })();
}
function wsBar(){ var el = D.querySelector('[data-os-ws]'); if (el) el.innerHTML = wsBarHtml(); }
function wsBarHtml(){
  if (!isAdminish() || !WS.rows) return '';
  if (WS.err) return esc(WS.err) + ' <button class="gc-os-b" data-os-wsgo="1">Try again</button>';
  return WS.busy && WS.left > 0 ? 'Looking through the nightly backups for invoices that lost their sent mark: ' + WS.left + ' to go.' : '';
}
function wasSent(){
  if (!isAdminish() || !WS.rows) return []; var by = {}; arr(crm().invoices).forEach(function(r){ by[s(r.id)] = r; });
  return WS.rows.filter(function(w){ var r = by[s(w.id)]; return wsDraft(r) && !(Date.parse(s(r.draftOk && r.draftOk.at)) > 0 && Date.parse(s(r.draftOk.at)) > Date.parse(s(w.seenAt))); }).map(function(w){ var r = by[s(w.id)], id = s(r.id), no = C.inv.number(r), pj = projOf(s(r.pid || r.projectId)) || {}, pid = s(pj.id), base = { id: id, pid: pid, no: no };
    return { id: 'was_sent:' + id, key: 'was_sent:' + id, sev: 'high', area: 'ar', code: 'was_sent', what: 'Draft, but it looks like it was sent before: invoice ' + no + ' (' + usd(C.inv.amount(r)) + ')' + (s(r.client) ? ', ' + s(r.client) : '') + '. While it is a draft, it is not in the past-due list.',
      list: arr(w.traces).map(function(t){ return s(t.say); }).concat(w.sentDate || w.due ? ['Old dates: sent ' + (usDay(w.sentDate) || 'not known') + ', due ' + (usDay(w.due) || 'not known')] : ['No old sent date found']),
      where: { kind: 'invoice', id: id, pid: pid, name: s(pj.name), po: s(pj.autoPO || pj.po) }, fix: Object.assign({ label: 'It was sent', act: 'wsSent', sentDate: s(w.sentDate), due: s(w.due) }, base),
      more: (r.importedHistory || r.historyOnly || r.noSend ? [] : [Object.assign({ label: 'Send it now', act: 'wsSend' }, base)]).concat([Object.assign({ label: 'It is a draft', act: 'wsDraft' }, base)]) }; });
}
function usDay(v){ v = s(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return ''; try { return new Date(v + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return v; } }
/* "It was sent": the old dates are filled in, a person can correct them */
function wasSentAsk(a){
  css(); [].slice.call(D.querySelectorAll('[data-os-confirm]')).forEach(function(x){ x.remove(); });
  var ov = D.createElement('div'), inp = 'display:block;width:100%;box-sizing:border-box;min-height:44px;font-size:16px;padding:8px 10px;border:1px solid #d1d5db;border-radius:10px;margin-top:4px;background:#fff;color:#111827'; ov.className = 'gc-os-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-os-confirm', '1'); ov.style.zIndex = '2147483300';
  ov.innerHTML = '<div class="gc-os-w" style="max-width:440px"><h3 style="margin:0 0 6px">Invoice ' + esc(a.no) + ' was sent</h3><div class="gc-os-sub">It is marked sent again and counts as money owed. The customer sees it in the portal. No text or e-mail goes out now, and no automatic reminder later. To remind them, use “Send payment reminder” on Money in.</div>' +
    '<label style="display:block;margin:12px 0 0;font-weight:600">Sent on<input type="date" data-ws-sent value="' + esc(a.sentDate) + '" style="' + inp + '"></label><label style="display:block;margin:12px 0 0;font-weight:600">Due on<input type="date" data-ws-due value="' + esc(a.due) + '" style="' + inp + '"></label>' +
    '<div data-ws-say role="alert" style="color:#b91c1c;min-height:20px;margin:8px 0"></div><div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="gc-os-b" data-os-no="1" style="color:#374151;border-color:#d1d5db">Cancel</button><button class="gc-os-b" data-ws-ok="1">Mark it sent</button></div></div>';
  ov.addEventListener('click', function(ev){ var t = ev.target; if (t === ov || (t.closest && t.closest('[data-os-no]'))) return ov.remove(); if (!(t.closest && t.closest('[data-ws-ok]'))) return;
    var sd = s(ov.querySelector('[data-ws-sent]').value), du = s(ov.querySelector('[data-ws-due]').value), bad = !sd ? 'Pick the day it was sent.' : sd > new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }) ? 'The sent day cannot be in the future.' : !du ? 'Pick the day it is due.' : du < sd ? 'The due day is before the sent day.' : '';
    if (bad) { ov.querySelector('[data-ws-say]').textContent = bad; return; } ov.remove(); itWasSent(a.id, sd, du); });
  D.body.appendChild(ov);
}
/* who pressed it: the signed-in person's name */
function myNm(){
  var nm = ''; try { nm = s((W._gcMeUser && W._gcMeUser() || {}).name); if (!nm) { var gu = localStorage.getItem('grayco_user') || ''; try { gu = s((JSON.parse(gu) || {}).name) || gu; } catch (e) {} nm = /[{"]/.test(gu) ? '' : gu; } } catch (e) {}
  return s(me().name) || nm || 'CRM';
}
function wsSave(id, make, say){
  var setI = W._setInvoices; if (typeof setI !== 'function') return toast('Reload the page and try again.');
  var now = new Date().toISOString(), who = myNm() + ' (Data check)';
  setI(function(l){ return (l || []).map(function(r){ return r && s(r.id) === s(id) && low(r.status) === 'draft' ? make(r, who, now) : r; }); });
  S.acted.push({ op: 'wassent', id: id, at: now }); CACHE = {}; toast(say); later(repaint, 300);
}
/* sentHow and shownAt: the CRM makes no card and no "invoice is ready" message for it */
function itWasSent(id, sd, du){ wsSave(id, function(r, who, now){ var n = Object.assign({}, r, { status: 'sent', sentDate: sd, due: du, dueDate: du, dueTyped: true, sentHow: 'sent before', shownBy: who, shownAt: now, wasSent: { by: who, at: now }, updatedAt: now }); delete n.draftOk; delete n.draftBy; delete n.draftAt; return n; }, 'It is marked sent again. No message went out.'); }
function itsDraft(id){ wsSave(id, function(r, who, now){ var n = Object.assign({}, r, { draftOk: { by: who, at: now }, updatedAt: now }); if (n.wasSent) { delete n.wasSent; delete n.shownAt; delete n.shownBy; delete n.sentHow; } return n; }, 'It stays a draft.'); }
/* patch NOPROOF (12/24): customer invoices marked sent with nothing on them that says a person sent, approved or handed them over (/sentproof-core.js).
   It only lists them: the office and admins see all, a PM those of his jobs; a person decides. Never "not sent": it may have gone by e-mail or on paper. */
function noProof(p){
  var P = W.GCSentProof, S9 = W._gcInvSend, a = null; if (!P || !P.known || !S9) return []; try { a = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {}
  if (!a || !a.loadedAt) return [];   /* the approvals are not loaded: nothing is said */
  var cards = arr(a.all), wait = {}; cards.forEach(function(x){ if (/^(waiting|pending|held|sending)$/.test(low(x.status))) wait[s((x.meta || {}).invoiceId)] = 1; });
  return arr(crm().invoices).filter(function(r){
    if (!C.inv.isCustomer(r) || C.inv.isDead(r) || !/^(sent|overdue|partial|due|emailed|mailed)$/.test(low(r.status)) || r.noSend === true || r.dataEntry === true || P.known(r) || !(C.inv.balance(r) > 0) || r.coWait || r.autoSentAt || r.sendPress || wait[s(r.id)]) return false;   /* on its way out: not listed */
    var pj = projOf(s(r.pid || r.projectId)); if (!pj || pj.deleted || (p && s(pj.id) !== s(p.id))) return false;
    return !P.proof(r, cards) && S9.may(r);
  }).sort(function(x, y){ return s(y.sentDate || y.date).localeCompare(s(x.sentDate || x.date)); }).map(function(r){ var no = C.inv.number(r), pj = projOf(s(r.pid || r.projectId)) || {}, id = s(r.id), pid = s(pj.id);
    return { id: 'no_proof:' + id, key: 'no_proof:' + id, sev: 'med', area: 'ar', code: 'no_proof', what: 'Invoice ' + no + ' (' + usd(C.inv.amount(r)) + ') is marked sent' + (s(r.sentDate) ? ' on ' + s(r.sentDate).slice(0, 10) : '') + '. No record that it was sent. Until you say so, the customer gets no text about it.',
      where: { kind: 'invoice', id: id, pid: pid, name: s(pj.name), po: s(pj.autoPO || pj.po) }, fix: { label: 'Send', act: 'npSend', id: id, pid: pid },
      more: [{ label: 'I already gave it to them', act: 'npHand', id: id, pid: pid, no: no }, { label: 'Put back to draft', act: 'npDraft', id: id, pid: pid, no: no }] }; });
}
function backToDraft(id){
  var setI = W._setInvoices; if (typeof setI !== 'function') return toast('Reload the page and try again.');
  var now = new Date().toISOString(), who = myNm(), r0 = arr(crm().invoices).filter(function(x){ return s(x.id) === s(id); })[0];
  if (!r0 || !W._gcInvSend || !W._gcInvSend.may(r0)) return toast('The office or the job’s PM can do this.');
  setI(function(l){ return (l || []).map(function(r){ if (!r || s(r.id) !== s(id) || /^(draft|paid|void)$/.test(low(r.status))) return r;
    var n = Object.assign({}, r, { status: 'draft' }), at = W.__GC_MANUAL_AT__; try { W.__GC_MANUAL_AT__ = Date.now(); if (W._gcNormalizeInvoice) W._gcNormalizeInvoice(n); } catch (e) { warn(e); } W.__GC_MANUAL_AT__ = at;   /* the page's own rule for "put back to draft": the sent date goes, a typed due date stays */
    ['sentDate', 'sentOn', 'dateSent', 'sent'].forEach(function(k){ delete n[k]; }); return Object.assign(n, { status: 'draft', draftBy: who + ' (Data check)', draftAt: now, updatedAt: now }); }); });
  S.acted.push({ op: 'draft', id: id, at: now }); CACHE = {}; toast('It is a draft again. The customer does not see it.'); later(repaint, 300);
}
function showCO(id){
  var setI = W._setInvoices, AH = W.GCAcctAns && W.GCAcctAns.hold; if (typeof setI !== 'function' || !AH || !AH.showCO) return toast('Reload the page and try again.');
  var now = new Date().toISOString(); setI(function(l){ return (l || []).map(function(r){ return r && s(r.id) === s(id) && low(r.status) === 'pending' ? AH.showCO(r, (s(me().name) || 'CRM') + ' (Data check)', now) : r; }); });
  S.acted.push({ op: 'showCO', id: id, at: now }); CACHE = {}; toast('The customer sees it now. No message was sent.'); later(repaint, 300);
}
function stageAuto(pid){
  var setP = W._setProjects; if (typeof setP !== 'function') return toast('Reload the page and try again.');
  var now = new Date().toISOString();
  setP(function(l){ return (l || []).map(function(p){ return p && s(p.id) === s(pid) ? Object.assign({}, p, { portalStage: 'auto', updatedAt: now }) : p; }); });
  S.acted.push({ op: 'stage', pid: pid, at: now }); CACHE = {}; toast('The portal follows the job again.'); later(repaint, 300);
}

/* ── modal bits ── */
function css(){
  if (D.getElementById('gc-os-css')) return;
  var st = D.createElement('style'); st.id = 'gc-os-css';
  st.textContent = [
    '.gc-os-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827}',
    '.gc-os-w{background:#fff;border-radius:12px;width:100%;max-width:760px;max-height:calc(100vh - 32px);overflow-y:auto;box-shadow:0 10px 40px rgba(0,0,0,.25);box-sizing:border-box;padding:16px}',
    '.gc-os-top{display:flex;align-items:flex-start;gap:10px}.gc-os-w h3{margin:0;font-size:17px;flex:1;min-width:0}',
    '.gc-os-sub{color:#4b5563;font-size:13px;margin:4px 0 12px}',
    '.gc-os-f{border:1px solid #e5e7eb;border-left:4px solid #f59e0b;border-radius:9px;padding:10px 11px;margin-bottom:8px}',
    '.gc-os-f.high{border-left-color:#dc2626}.gc-os-f.low{border-left-color:#9ca3af}',
    '.gc-os-what{word-break:break-word}.gc-os-where{color:#4b5563;font-size:12.5px;margin-top:3px}',
    '.gc-os-k{display:inline-block;border-radius:6px;padding:0 6px;font-weight:700;font-size:11px;margin-right:6px;text-transform:uppercase}',
    '.gc-os-k.high{background:#fee2e2;color:#991b1b}.gc-os-k.med{background:#fef3c7;color:#92400e}.gc-os-k.low{background:#f3f4f6;color:#374151}',
    '.gc-os-b{background:#fff;color:#166534;border:1px solid #86efac;border-radius:7px;padding:5px 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;margin-top:6px}',
    '.gc-os-x{background:none;border:none;font-size:20px;cursor:pointer;color:#6b7280;line-height:1}',
    '.gc-os-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.gc-os-tabs button{border:1px solid #d1d5db;background:#fff;border-radius:999px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer}',
    '.gc-os-tabs button.on{background:#166534;color:#fff;border-color:#166534}',
    '.gc-os-h{font-weight:800;font-size:13px;margin:12px 0 6px;color:#374151}',
    '@media (max-width:480px){.gc-os-ov{padding:0;align-items:stretch}.gc-os-w{max-height:100vh;border-radius:0}}'
  ].join('\n');
  D.head.appendChild(st);
}
function closeAll(){ arr(Array.prototype.slice.call(D.querySelectorAll('.gc-os-ov'))).forEach(function(x){ x.remove(); }); }
try { D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') closeAll(); }); } catch (e) {}
function shell(id, title, sub, body){
  css(); closeAll();
  var ov = D.createElement('div'); ov.className = 'gc-os-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-os-modal', id);
  ov.innerHTML = '<div class="gc-os-w" role="dialog" aria-label="' + esc(title) + '"><div class="gc-os-top"><h3>' + esc(title) + '</h3><button class="gc-os-x" data-os-x="1" aria-label="Close">×</button></div><div class="gc-os-sub">' + sub + '</div><div data-os-body="1">' + body + '</div></div>';
  ov.addEventListener('click', function(ev){ if (ev.target === ov || (ev.target.closest && ev.target.closest('[data-os-x]'))) ov.remove(); });
  D.body.appendChild(ov); return ov;
}
function confirmBox(title, text, yes){
  css();
  var ov = D.createElement('div'); ov.className = 'gc-os-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-os-confirm', '1'); ov.style.zIndex = '2147483300';
  ov.innerHTML = '<div class="gc-os-w" style="max-width:440px"><h3 style="margin:0 0 6px">' + esc(title) + '</h3><div class="gc-os-sub">' + esc(text) + '</div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="gc-os-b" data-os-no="1" style="color:#374151;border-color:#d1d5db">Cancel</button><button class="gc-os-b" data-os-yes="1">Yes, do it</button></div></div>';
  ov.addEventListener('click', function(ev){ var t = ev.target; if (t === ov || (t.closest && t.closest('[data-os-no]'))) return ov.remove(); if (t.closest && t.closest('[data-os-yes]')) { ov.remove(); try { yes(); } catch (e) { warn(e); } } });
  D.body.appendChild(ov);
}
function arr1(v){ return Array.isArray(v) ? v : []; }
function flagHtml(f, i, showJob){
  var w = f.where || {};
  var where = [showJob && w.name ? '📁 ' + esc(w.name) + (w.po ? ' (PO ' + esc(w.po) + ')' : '') : '', w.kind ? esc(w.kind) : '', f.area ? esc(f.area.toUpperCase()) : ''].filter(Boolean).join(' · ');
  return '<div class="gc-os-f ' + esc(f.sev) + '" data-os-flag="' + esc(f.code) + '" data-os-key="' + esc(f.key || '') + '"><div class="gc-os-what"><span class="gc-os-k ' + esc(f.sev) + '">' + (f.sev === 'med' ? 'medium' : esc(f.sev)) + '</span>' + esc(f.what) + '</div>' +
    (where ? '<div class="gc-os-where">' + where + '</div>' : '') +
    (arr1(f.list).length ? '<ul data-os-traces="1" style="margin:4px 0 8px;padding-left:18px;color:#374151;font-size:13px">' + arr1(f.list).map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +   /* patch WASSENT */
    (f.fix ? '<button class="gc-os-b" data-os-fix="' + i + '">' + esc(f.fix.label) + ' ›</button>' : '') +
    arr(f.more).map(function(m, k){ return ' <button class="gc-os-b" data-os-more="' + i + ':' + k + '" style="color:#374151;border-color:#d1d5db">' + esc(m.label) + '</button>'; }).join('') +
    (showJob && w.pid && !(f.fix && f.fix.act === 'job') ? ' <button class="gc-os-b" data-os-job="' + esc(w.pid) + '" style="color:#374151;border-color:#d1d5db">Open the job</button>' : '') + '</div>';
}
function wire(ov, flags){
  ov.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-os-fix],[data-os-job],[data-os-more]') : null; if (!b) return;
    if (b.hasAttribute('data-os-more')) { var mk = b.getAttribute('data-os-more').split(':'), mf = flags[+mk[0]]; return mf && mf.more && mf.more[+mk[1]] ? act(mf.more[+mk[1]]) : null; }
    if (b.hasAttribute('data-os-job')) { closeAll(); return job(b.getAttribute('data-os-job')); }
    var f = flags[+b.getAttribute('data-os-fix')]; if (f && f.fix) act(f.fix);
  });
}

/* ── 2 · the job banner (a tile in the job's money strip; /moneystrip.js asks for it) ── */
var S = { opened: 0, admin: 0, acted: [], tiles: 0 };
function tile(j){
  if (!j || !j.id || outsider()) return null;
  var f = flagsFor(j); if (!f.length) return null;
  var hi = f.filter(function(x){ return x.sev === 'high'; }).length, R = W.React, txt = f.length + ' thing' + (f.length === 1 ? '' : 's') + ' don’t match';
  S.tiles++;
  var v = R && R.createElement ? R.createElement('button', { type: 'button', 'data-gc-os': 'tile', title: 'Portal ↔ CRM and money cross-check — tap for each one and its fix',
    style: { background: 'none', border: 'none', padding: 0, margin: 0, font: 'inherit', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: 3, color: hi ? '#b91c1c' : '#b45309', fontSize: 14 },
    onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} openJob(j.id); } }, txt + ' ›') : txt;
  return { l: '🧮 Data check', v: v, h: hi ? hi + ' high · portal ↔ CRM · money' : 'portal ↔ CRM · money', c: hi ? '#b91c1c' : '#b45309', gcMS: 'onesrc' };
}
function openJob(pid){
  var p = projOf(pid); if (!p) return;
  pull(false).then(function(ch){ if (ch && D.querySelector('[data-os-modal="job"]')) openJob(pid); });
  var flags = flagsFor(p); S.opened++;
  var ov = shell('job', '🧮 Data check — ' + s(p.name), 'What doesn’t match between this job, its customer portal and its money. Each one says what is off and how to fix it — nothing is changed until you do it.',
    flags.length ? flags.map(function(f, i){ return flagHtml(f, i, false); }).join('') : '<p data-os-clean="1">✅ Everything matches: the portal and the CRM show the same invoices, and the totals add up.</p>');
  wire(ov, flags);
}
function repaint(){
  try { if (W.__GC_REFRESH_UI__) W.__GC_REFRESH_UI__(); } catch (e) {}
  var m = D.querySelector('[data-os-modal]'); if (!m) return;
  var id = m.getAttribute('data-os-modal'); if (id === 'admin') openAll();
}

/* ── 3 · ⚙ Admin → 🧮 Data check (company-wide) ── */
var AREAS = { all: 'All', portal: 'Portal ↔ CRM', job: 'Jobs · duplicates', ar: 'Customers / A/R', ap: 'Sub bills / A/P', costs: 'Costs', company: 'Wrong company', payroll: 'Payroll', people: 'People' };
var VIEW = { area: 'all' };
function allFlags(){ return cached('all', function(){ var r = C.checkAll(data(), {}); var have = {}; r.flags.forEach(function(f){ have[f.id] = 1; });
  arr(EXTRA.report && EXTRA.report.flags).forEach(function(f){ if (/^(ledger_off|ledger_like|card_off|co_hidden|portal_pay_unbooked|inv_no_job|overpaid|lines_sum)$/.test(f.code)) return;   /* patch MONEYFLOW: this page works these out itself — a fixed one must not stay until tomorrow's check */ if (!have[f.id]) { have[f.id] = 1; r.flags.push(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } });
  coStuck().forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; r.flags.push(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } });   /* patch COSHOW */
  wasSent().forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; r.flags.push(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } });   /* patch WASSENT */
  lostList().forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; r.flags.unshift(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } });   /* patch PAYLOST */
  noProof().forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; r.flags.push(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } });   /* patch NOPROOF */
  try { arr(W._gcDupJob && W._gcDupJob.undoFlags()).forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; r.flags.push(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } }); } catch (e) {}   /* patch DUPJOB5: merges of the last 7 days → ↩ Undo */
  try { arr(W._gcLeftCheck && W._gcLeftCheck.flags()).forEach(function(f){ if (!have[f.id]) { have[f.id] = 1; r.flags.push(f); r.counts[f.sev] = (r.counts[f.sev] || 0) + 1; r.counts.total++; } }); } catch (e) {}   /* patch LEFTPERSON: left, sign-in still on */
  return r; }); }
function openAll(){
  if (outsider() || !books()) return;
  S.admin++;
  var r = allFlags(), list = r.flags.filter(function(f){ return VIEW.area === 'all' || f.area === VIEW.area; });
  var tabs = Object.keys(AREAS).map(function(k){ var n = k === 'all' ? r.flags.length : r.flags.filter(function(f){ return f.area === k; }).length; return n || k === 'all' ? '<button data-os-area="' + k + '" class="' + (VIEW.area === k ? 'on' : '') + '">' + esc(AREAS[k]) + ' ' + n + '</button>' : ''; }).join('');
  var srv = EXTRA.report && EXTRA.report.at ? 'Server check: ' + esc(new Date(EXTRA.report.at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + ' (daily).' : 'The server checks once a day (⚡ Automations → Daily 🧮 Data check).';
  var body = '<div class="gc-os-tabs">' + tabs + '</div><div data-os-ws="1" style="font-size:13px;color:#4b5563;margin:4px 0">' + wsBarHtml() + '</div>' + (list.length ? ['high', 'med', 'low'].map(function(sv){
    var g = list.filter(function(f){ return f.sev === sv; }); if (!g.length) return '';
    return '<div class="gc-os-h">' + (sv === 'high' ? '🔴 High' : sv === 'med' ? '🟠 Medium' : '⚪ Low') + ' · ' + g.length + '</div>' + g.map(function(f){ return flagHtml(f, list.indexOf(f), true); }).join('');
  }).join('') : '<p data-os-clean="1">✅ Nothing open here.</p>');
  var ov = shell('admin', '🧮 Data check', '<b data-os-total="' + r.counts.total + '">' + r.counts.total + ' open</b> — ' + r.counts.high + ' high · ' + r.counts.med + ' medium · ' + r.counts.low + ' low. Portal ↔ CRM, invoices, payments, sub bills, costs, companies and payroll hours, cross-checked. Nothing is changed by itself — each fix is yours. ' + srv, body);
  wire(ov, list);
  ov.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-os-area]') : null; if (!b) return; VIEW.area = b.getAttribute('data-os-area'); openAll(); });
  ov.addEventListener('click', function(ev){ if (ev.target && ev.target.closest && ev.target.closest('[data-os-wsgo]')) { WS.err = ''; wsNights(); } });   /* patch WASSENT */
  pull(false).then(function(ch){ if (ch && D.querySelector('[data-os-modal="admin"]')) openAll(); });
  if (WS.rows) wsNights();   /* patch WASSENT */
  wsPull(false).then(function(ch){ if (ch && D.querySelector('[data-os-modal="admin"]') && !D.querySelector('[data-os-confirm]')) openAll(); });
  if (W._gcLeftCheck) W._gcLeftCheck.pull().then(function(ch){ if (ch) { CACHE = {}; if (D.querySelector('[data-os-modal="admin"]')) openAll(); } });   /* patch LEFTPERSON */
}
/* the card on ⚙ Admin, right under the settings hub (the page is React: a node we add is put back when it is drawn again) */
function adminCard(){
  if (D.getElementById('gc-adm-hub')) wsPull(false).then(function(ch){ var c = ch && D.getElementById('gc-os-admin'); if (c) { c.remove(); adminCard(); } });   /* patch WASSENT: they count on the card too */
  var hub = D.getElementById('gc-adm-hub'); if (!hub || !hub.parentNode || D.getElementById('gc-os-admin') || outsider() || !isAdminish()) return;
  var r = allFlags(), el = D.createElement('div'); el.id = 'gc-os-admin'; el.setAttribute('data-gc-keep', '1');
  el.style.cssText = 'border:1px solid #e5e7eb;border-left:4px solid ' + (r.counts.high ? '#dc2626' : r.counts.total ? '#f59e0b' : '#16a34a') + ';border-radius:10px;padding:12px 14px;margin:10px 0;background:#fff;font:14px/1.4 system-ui,sans-serif;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
  el.innerHTML = '<div style="flex:1;min-width:200px"><b>🧮 Data check</b><div style="color:#4b5563;font-size:13px">' + (r.counts.total ? r.counts.total + ' thing' + (r.counts.total === 1 ? '' : 's') + ' don’t match or add up (' + r.counts.high + ' high)' : 'Everything matches') + ' — portal ↔ CRM and the books, checked every day.</div></div><button class="gc-os-b" data-os-openall="1" style="margin:0">Open 🧮 Data check ›</button>';
  css(); el.addEventListener('click', function(ev){ if (ev.target.closest && ev.target.closest('[data-os-openall]')) openAll(); });
  hub.parentNode.insertBefore(el, hub.nextSibling);
}
var pend = false;
function soon(){ if (pend) return; pend = true; later(function(){ pend = false; try { adminCard(); } catch (e) { warn(e); } }, 400); }
try { new W.MutationObserver(function(){ if (D.getElementById('gc-adm-hub') && !D.getElementById('gc-os-admin')) soon(); }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) {}
function hash(){ if (/^#onesource\b/.test(s(W.location && W.location.hash))) later(function(){ if (arr(crm().projects).length || Date.now() - T0 > 15000) openAll(); else hash(); }, 800); }
var T0 = Date.now();
try { W.addEventListener('hashchange', hash); } catch (e) {}
hash();

W._gcOpenOneSrc = openAll;
function openArea(a, key){ VIEW.area = AREAS[a] ? a : 'all'; openAll(); if (key) later(function(){ var el = D.querySelector('[data-os-key="' + String(key).replace(/"/g, '') + '"]'); if (el) { el.scrollIntoView({ block: 'center' }); el.style.boxShadow = '0 0 0 3px #fcd34d'; } }, 60); }   /* patch DUPJOB5: the Projects row's "possible duplicate" chip */   /* the Office To-Do "🧮 Open data check" */
W._gcOneSrc = { core: C, wasSent: { pull: wsPull }, count: count, mount: mount, rows: rowsFor, flags: flagsFor, tile: tile, openJob: openJob, openAll: openAll, openArea: openArea, clear: function(){ CACHE = {}; }, act: act, pull: pull, all: allFlags,
  state: function(){ return { opened: S.opened, admin: S.admin, tiles: S.tiles, acted: S.acted.slice(-20), report: EXTRA.report ? { at: EXTRA.report.at, counts: EXTRA.report.counts } : null }; } };
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
