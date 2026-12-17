/* onesource-core.js — patch ONESOURCE (owner 12/14: "the portal for this job has invoices in it but there's none here; it should
   have them. Portal and CRM are one and the same, everything should flow. Cross-check if things don't match or add up." and
   "we should be double checking our accounting stuff like that everywhere.")

   ONE file for the CRM page (index.html loads /onesource-core.js → window.GCOneSrc) and the servers (netlify/functions/portal.js
   uses its invoice rules — the SAME rule decides which invoices are a job's in the CRM folder and in the customer portal;
   netlify/functions/_lib/onesource.js runs the daily Data check with it). Pure: no network, no storage, no clock except opts.now.

   1. INVOICE RULES (inv.*): which invoice belongs to a job (its job id; an invoice with no job id only by the job's exact name — the
      portal has always done this, the CRM job did not: that is the "portal has invoices, the job has none" case), which ones a
      customer sees (never a draft / in-review / void / sub bill), number, amount, balance, paid.
   2. FOLDER ROWS (folderRows): the job's CRM-made papers listed read-only in its Files & Docs folders (no copies stored):
      Invoices, Change Orders, Contracts, Bid Responses (staff), Insurance Certs (staff), Receipts. "In portal" on what the
      customer's portal shows; sub data is never marked for the portal.
   3. DATA CHECK (jobFlags / companyFlags / checkAll): things that do not match or add up. Each flag says what is off, where,
      and the fix action a PERSON takes (open / link / set). Nothing here changes a record, least of all money.
   ========================================================================== */
(function(root, factory){
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.GCOneSrc = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ var x = money(n); return (x < 0 ? '-' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function clip(v, n){ var t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function ymd(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); if (!t) return ''; var d = new Date(+v > 1e11 ? +v : t); return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId || r.project_id)); }
function h32(t){ t = String(t || ''); var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function addrKey(a){ return low(a).replace(/\b(street|st|avenue|ave|road|rd|drive|dr|lane|ln|court|ct|boulevard|blvd|place|pl|cove|cv|circle|cir|highway|hwy|parkway|pkwy|suite|ste|apt|unit|usa|united states)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function dupCore(){ try { if (typeof window !== 'undefined' && window.GCDupJob) return window.GCDupJob; } catch (e) {} try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./dupjob-core.js'); } catch (e) {} return null; }   /* patch DUPJOB5 */
function listOf(data, keys){ var seen = {}, out = []; keys.forEach(function(k){ arr(data && data[k]).forEach(function(r){ var id = s(r.id); if (id && seen[id]) return; if (id) seen[id] = 1; out.push(r); }); }); return out; }

var STAGES = ['Lead', 'Contacted', 'Appointment booked', 'Estimate sent', 'Contract signed + scheduled', 'In progress', 'Punch list', 'Final invoice', 'Closed'];
var AUT_STAGE = { signed: 4, materials: 4, in_progress: 5, inspection: 5, substantial: 6, complete: 7 };
var CLOSED = /complet|closed|done|paid in full|^paid$|warranty|archiv/i;
var DEAD = /lost|dead|cancel|void|declin/i;
var CO_IDS = { construction: 'Construction', mitigation: 'Restoration', environmental: 'Environmental' };

/* ── 1 · invoice rules (portal.js uses these: the same rule everywhere) ── */
function isCustomerInvoice(r){
  var ty = low(r.type);
  if (r.needsReview === true || r.reviewHold === true || ty === 'client-review') return false;
  if (/sub|vendor|bill|expense|cost/.test(ty)) return false;
  if (ty && !/client|customer|draw|progress|final|invoice/.test(ty)) return false;
  if (!ty && (r.sub || r.subId || r.vendor)) return false;
  if (/draft|pm_review|void|deleted|declined|denied|cancel/.test(low(r.status))) return false;
  if (r._pmDenied === true || r.deleted === true) return false;
  if (r.visibleAt) { var va = Date.parse(r.visibleAt); if (isFinite(va) && va > Date.now()) return false; }   /* patch PAYTERMS2: a progress drag's invoice — the customer's 2 minutes after the tap (Undo until then) */
  return true;
}
function isSubBill(r){ var ty = low(r.type); return /sub|vendor|supplier|bill/.test(ty) || (!ty && !!(r.sub || r.subId || r.vendor)); }
function isDeadInv(r){ return r.deleted === true || r.archived === true || /void|deleted|declined|denied|cancel|rejected/.test(low(r.status)) || r._pmDenied === true; }
function invNumber(r){
  var n = s(r.invNum || r.num || r.number || r.docNumber || r.qbNum);
  if (n) return clip(n, 30);
  return s(r.po) ? clip('INV-' + s(r.po), 30) : 'INV-' + s(r.id).slice(-6);
}
function invAmount(r){ return money(num(r.amt != null ? r.amt : (r.amount != null ? r.amount : r.total))); }
function invOfJob(r, p){
  var pid = pidOf(r);
  if (pid) return pid === s(p.id);
  var nm = low(r.projectName || r.project || r.jobName);
  return !!(nm && nm === low(p.name));
}
function invLinked(r, p){ return pidOf(r) === s(p.id); }
function invPaid(r){ return /paid/.test(low(r.status)) && !/unpaid|partial/.test(low(r.status)) || r.paidInFull === true; }
function invBalance(r){
  if (invPaid(r)) return 0;
  var amt = num(r.amt != null ? r.amt : (r.amount != null ? r.amount : r.total));
  if (r.openBalance != null && r.openBalance !== '' && isFinite(num(r.openBalance))) return money(num(r.openBalance));
  if (r.balance != null && r.balance !== '') return money(num(r.balance));
  var paid = typeof r.paid === 'number' ? r.paid : num(r.amountPaid || r.paidAmount || r.partialPaid || r.paidAmt);
  return money(Math.max(0, amt - paid));
}
function invPayments(r){ return money(arr(r.invoicePayments).concat(arr(r.payments)).filter(function(x){ return x.deleted !== true && !/void|bounced|reversed/.test(low(x.status)); }).reduce(function(t, x){ return t + num(x.amt != null ? x.amt : x.amount); }, 0)); }
var inv = { isCustomer: isCustomerInvoice, isSubBill: isSubBill, isDead: isDeadInv, number: invNumber, amount: invAmount, ofJob: invOfJob, linked: invLinked, paid: invPaid, balance: invBalance, payments: invPayments };

/* ── the data, from any shape (the CRM page's _crm, or the server's gc_kv read) ── */
function norm(d){
  d = d || {};
  var del = {}; arr(d.gc_deleted_projects).forEach(function(x){ del[s(x)] = 1; }); (Array.isArray(d.gc_deleted_projects) ? d.gc_deleted_projects : []).forEach(function(x){ if (typeof x !== 'object') del[s(x)] = 1; });
  return {
    projects: arr(d.projects).filter(function(p){ return s(p.id) && !del[s(p.id)] && p.deleted !== true; }),
    invs: listOf(d, ['invs', 'invoices']),
    cos: listOf(d, ['cos', 'changeOrders']).filter(function(c){ return c.deleted !== true; }),
    expenses: arr(d.expenses).filter(function(x){ return x.deleted !== true && x._deleted !== true; }),
    docs: arr(d.projectDocs),
    estimates: arr(d.estimates).filter(function(e){ return !e.deleted && !e.isTemplate; }),
    subs: arr(d.subs),
    payments: arr(d.projectPayments).filter(function(x){ return x.deleted !== true; }),
    signReqs: arr(d.gc_sign_requests),
    payrollRuns: arr(d.payrollRuns),
    timesheets: arr(d.timesheets).filter(function(x){ return x.deleted !== true; }),
    portalPays: arr(d.gc_portal_payments),
    customers: arr(d.customers)
  };
}
function N(d){ return d && d.__os ? d : Object.assign(norm(d), { __os: true }); }
function projById(D, pid){ return D.projects.filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function contractOf(p){ return money(num(p.contractAmount) || num(p.contract) || num(p.contractAmt)); }
function coApproved(c){ return /approv|sign|accept/.test(low(c.status)) && !/unsign|pending|declin|reject/.test(low(c.status)); }
function coAmount(c){ return money(num(c.amt != null ? c.amt : (c.amount != null ? c.amount : c.total))); }
function jobCos(D, p){ return D.cos.filter(function(c){ return pidOf(c) === s(p.id); }); }
function jobInvs(D, p){ return D.invs.filter(function(r){ return !isSubBill(r) && invOfJob(r, p); }); }
function custInvs(D, p){ return D.invs.filter(function(r){ return invOfJob(r, p) && isCustomerInvoice(r); }); }
function jobBills(D, p){ return D.invs.filter(function(r){ return isSubBill(r) && pidOf(r) === s(p.id) && !isDeadInv(r); }); }
function jobExps(D, p){ return D.expenses.filter(function(x){ return pidOf(x) === s(p.id); }); }
function payOff(p){ var sh = p && (p.portalShow || p.portalSections); return !!(sh && sh.pay === false); }
function coOfJob(p){ var c = s(p && p.companyId); return CO_IDS[c] ? c : 'construction'; }
function isClosed(p){ return CLOSED.test(s(p.status)) && !DEAD.test(s(p.status)); }
function signedDoc(D, p){
  return D.docs.filter(function(d){ return pidOf(d) === s(p.id) && d.deleted !== true && (/contract/i.test(s(d.cat || d.category)) || /contract|agreement/i.test(s(d.name || d.title))) && !/unsigned|draft|template/i.test(s(d.name || d.title)) && (/signed|executed/i.test(s(d.name || d.title) + ' ' + s(d.source) + ' ' + s(d.status)) || /contract/i.test(s(d.cat || d.category))); })[0] || null;
}
function estAccepted(D, e){ return /signed|accepted|won/i.test(s(e.status)) || !!e.signedAt || D.signReqs.some(function(r){ return r.kind === 'estimate' && s(r.refId) === s(e.id) && r.status === 'signed'; }); }
function subOnJob(p, sub){ return arr(p.subs).filter(function(r){ return r.selected || /award|in progress|working|complete|hired|active/i.test(s(r.status)); }).some(function(r){ return (s(r.subId) && s(r.subId) === s(sub.id)) || (low(r.name) && low(r.name) === low(sub.name || sub.company)); }); }

/* ── 2 · the job's folders: CRM-made papers, read only ── */
function folderRows(data, p, opts){
  opts = opts || {}; var D = N(data), out = { 'Invoices': [], 'Change Orders': [], 'Contracts': [], 'Bid Responses': [], 'Insurance Certs': [], 'Receipts': [] };
  if (!p || !s(p.id)) return out;
  var pid = s(p.id), off = payOff(p);
  jobInvs(D, p).forEach(function(r){
    if (r.deleted === true || /void|deleted|cancel/.test(low(r.status))) return;
    var bal = invBalance(r), amt = invAmount(r), cust = isCustomerInvoice(r);
    var st = /draft|pm_review/.test(low(r.status)) || r.needsReview === true ? 'Draft / in review' : invPaid(r) || (amt > 0 && bal <= 0) ? 'Paid' : (bal > 0 && bal < amt - 0.004 ? 'Partly paid' : 'Unpaid');
    out['Invoices'].push({ key: 'inv:' + s(r.id), id: s(r.id), kind: 'invoice', title: 'Invoice ' + invNumber(r) + (s(r.drawType) ? ' · ' + clip(r.drawType, 40) : ''), date: ymd(r.date || r.sentDate || r.created || r.savedAt),
      amount: amt, status: st, paid: st === 'Paid', inPortal: cust && !off, linked: invLinked(r, p), open: { act: 'invoicePdf', id: s(r.id), pid: pid } });
  });
  jobCos(D, p).forEach(function(c){
    var signed = !!(c.signedAt || c.signed === true || /sign/.test(low(c.status))), ok = coApproved(c);
    out['Change Orders'].push({ key: 'co:' + s(c.id), id: s(c.id), kind: 'co', title: 'Change order ' + (s(c.num || c.number || c.coNum) ? '#' + s(c.num || c.number || c.coNum) + ' · ' : '') + clip(c.desc || c.description || c.title || c.name || '', 60),
      date: ymd(c.date || c.approvedDate || c.signedAt || c.savedAt), amount: coAmount(c), status: signed ? 'Signed' : ok ? 'Approved' : (s(c.status) || 'Pending'), inPortal: ok, open: { act: 'job', pid: pid, tab: 'changeorders' } });
  });
  var amt = contractOf(p);
  if (p.contractSignedAt || p.contractSigned || /^(signed|executed)$/.test(low(p.contractStatus)) || s(p.contractFile) || s(p.contractUrl)) {
    out['Contracts'].push({ key: 'contract:' + pid, id: pid, kind: 'contract', title: 'Signed contract', date: ymd(p.contractSignedAt || (p.contractSigned && p.contractSigned.at)), amount: amt, status: 'Signed', inPortal: true,
      open: s(p.contractUrl) ? { act: 'url', url: s(p.contractUrl) } : { act: 'job', pid: pid, tab: 'docs' } });
  }
  D.estimates.filter(function(e){ return (s(e.pid) === pid || s(e.projectId) === pid || s(p.estimateId) === s(e.id)) && estAccepted(D, e); }).forEach(function(e){
    out['Contracts'].push({ key: 'est:' + s(e.id), id: s(e.id), kind: 'estimate', title: 'Accepted proposal · ' + clip(e.name || e.title || 'Estimate', 60), date: ymd(e.signedAt || e.updatedAt || e.savedAt),
      amount: money(num(e.total != null ? e.total : (e.grandTotal != null ? e.grandTotal : e.amount))), status: 'Accepted', inPortal: true, open: { act: 'estimate', id: s(e.id), pid: pid } });
  });
  if (opts.staff !== false) {
    arr(p.subs).filter(function(r){ return num(r.bidAmt) > 0 || s(r.bidFile) || s(r.fileName); }).forEach(function(r, i){
      out['Bid Responses'].push({ key: 'bid:' + pid + ':' + (s(r.id) || i), id: s(r.id) || String(i), kind: 'bid', title: 'Bid · ' + clip(r.name || 'Sub', 50) + (s(r.trade) ? ' (' + clip(r.trade, 30) + ')' : ''), date: ymd(r.bidDate || r.date || r.updatedAt),
        amount: money(r.bidAmt), status: s(r.status) || 'Bid', inPortal: false, staffOnly: true, open: { act: 'job', pid: pid, tab: 'subs' } });
    });
    var seen = {};
    D.subs.forEach(function(sub){
      var billed = jobBills(D, p).some(function(b){ return (s(b.subId) && s(b.subId) === s(sub.id)) || (low(b.sub) && low(b.sub) === low(sub.name || sub.company)); });
      if (!(subOnJob(p, sub) || billed) || seen[s(sub.id) || low(sub.name)]) return; seen[s(sub.id) || low(sub.name)] = 1;
      var exp = ymd(sub.coiExp || sub.coiExpiration || sub.coiExpiry), has = !!(sub.coiFile || sub.coiFileName || exp || sub.coiOk);
      out['Insurance Certs'].push({ key: 'coi:' + (s(sub.id) || low(sub.name)), id: s(sub.id), kind: 'coi', title: 'COI · ' + clip(sub.name || sub.company || 'Sub', 60), date: exp,
        amount: null, status: !has ? 'No COI on file' : exp && exp < (opts.today || new Date().toISOString().slice(0, 10)) ? 'Expired ' + exp : exp ? 'Good to ' + exp : 'On file', inPortal: false, staffOnly: true, open: { act: 'subCoi', id: s(sub.id), name: s(sub.name || sub.company) } });
    });
  }
  jobExps(D, p).filter(function(x){ return s(x.receiptRef || x.receiptUrl || x.receiptName || x.receiptData || x.receiptPhoto || x.receiptId || x.receiptDocId || x.receipt); }).forEach(function(x){
    out['Receipts'].push({ key: 'rcpt:' + s(x.id), id: s(x.id), kind: 'receipt', title: 'Receipt · ' + clip(x.vendor || x.payee || x.desc || x.category || 'Expense', 60), date: ymd(x.date || x.createdAt),
      amount: money(num(x.amt != null ? x.amt : x.amount)), status: x._posted || x.posted ? 'Posted' : 'Recorded', inPortal: false, staffOnly: true,
      open: s(x.receiptUrl) ? { act: 'url', url: s(x.receiptUrl) } : s(x.receiptData) ? { act: 'data', id: s(x.id) } : { act: 'view', view: 'expenses' } });
  });
  return out;
}
function folderCount(data, p, cat, opts){ var r = folderRows(data, p, opts); if (cat) return (r[cat] || []).length; return Object.keys(r).reduce(function(t, k){ return t + r[k].length; }, 0); }

/* ── 3 · the Data check ── */
function flag(sev, area, code, what, where, fix, extra){
  var id = code + ':' + s(where && (where.id || where.pid)) + (extra ? ':' + extra : '');
  return { id: id, key: h32(id), sev: sev, area: area, code: code, what: what, where: where || {}, fix: fix || null };
}
function jobWhere(p, more){ return Object.assign({ pid: s(p.id), name: clip(p.name, 80), po: s(p.autoPO || p.po) }, more || {}); }
function impliedStage(p, D){
  var st = low(p.status), pct = num(p.pct != null ? p.pct : p.progress);
  if (AUT_STAGE[s(p.jobStage)] != null) return AUT_STAGE[s(p.jobStage)];
  if (/complete|closed|done|paid/.test(st)) return 7;
  if (/active|approved|progress|on_hold|hold|contract|scheduled/.test(st)) { if (pct >= 95) return 6; if (pct > 0) return 5; return 4; }
  return -1;
}
function jobFlags(data, p, opts){
  opts = opts || {}; var D = N(data), out = [], pid = s(p.id), W = jobWhere(p), tol = 1;
  if (DEAD.test(s(p.status))) return out;
  var all = jobInvs(D, p), cust = custInvs(D, p), contract = contractOf(p);
  var coOk = money(jobCos(D, p).filter(coApproved).reduce(function(t, c){ return t + coAmount(c); }, 0));
  var invoiced = money(cust.reduce(function(t, r){ return t + invAmount(r); }, 0));
  /* portal ↔ CRM: the portal shows it, the job does not have it (no job link) — and the other way round */
  cust.filter(function(r){ return !invLinked(r, p); }).forEach(function(r){
    out.push(flag('high', 'portal', 'portal_not_job', 'The customer portal shows invoice ' + invNumber(r) + ' (' + usd(invAmount(r)) + ') but it is not linked to this job in the CRM — it matches only by the job name, so the job’s money, folders and reports leave it out.',
      jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Link it to this job', act: 'linkInvoice', id: s(r.id), pid: pid }, s(r.id)));
  });
  all.filter(function(r){ return invLinked(r, p) && !isCustomerInvoice(r) && !isDeadInv(r) && !/draft|pm_review/.test(low(r.status)) && invAmount(r) > 0; }).forEach(function(r){
    var why = r.needsReview === true || r.reviewHold === true ? 'it is held for review' : low(r.type) && !/client|customer|draw|progress|final|invoice/.test(low(r.type)) ? 'its type “' + clip(r.type, 20) + '” is not a customer invoice' : 'it is not marked as a customer invoice';
    out.push(flag('med', 'portal', 'job_not_portal', 'Invoice ' + invNumber(r) + ' (' + usd(invAmount(r)) + ') is on this job in the CRM but the customer portal does not show it — ' + why + '.',
      jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pid }, s(r.id)));
  });
  /* the job's own saved invoiced total vs the invoices */
  var saved = p.invoiced != null && p.invoiced !== '' ? num(p.invoiced) : (p.totalInvoiced != null && p.totalInvoiced !== '' ? num(p.totalInvoiced) : (p.billed != null && p.billed !== '' ? num(p.billed) : null));
  if (saved != null && Math.abs(money(saved) - invoiced) > tol) out.push(flag('med', 'job', 'invoiced_sum', 'The job says ' + usd(saved) + ' invoiced, but its invoices add up to ' + usd(invoiced) + ' (' + cust.length + ' invoice' + (cust.length === 1 ? '' : 's') + ').', W, { label: 'Open the job’s invoices', act: 'job', pid: pid, tab: 'docs' }));
  /* paid on the invoices vs payments recorded */
  var paidInv = money(cust.reduce(function(t, r){ return t + Math.max(0, invAmount(r) - invBalance(r)); }, 0));
  var recs = arr(p.drawPayments).concat(arr(p.payments)).concat(D.payments.filter(function(x){ return pidOf(x) === pid; }));
  var recorded = money(recs.reduce(function(t, x){ return t + num(x.amt != null ? x.amt : x.amount); }, 0));
  if (recs.length && Math.abs(recorded - paidInv) > tol) out.push(flag('high', 'ar', 'paid_vs_payments', 'Invoices show ' + usd(paidInv) + ' paid, but the payments recorded on the job add up to ' + usd(recorded) + '.', W, { label: 'Open payments', act: 'view', view: 'payments', pid: pid }));
  cust.forEach(function(r){
    var pays = invPayments(r), amt = invAmount(r);
    if (pays > 0 && pays >= amt - 0.004 && !invPaid(r) && invBalance(r) > 0) out.push(flag('high', 'ar', 'pay_not_marked', 'Invoice ' + invNumber(r) + ': payments of ' + usd(pays) + ' cover it, but it is still marked ' + (s(r.status) || 'unpaid') + '.', jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pid }, s(r.id)));
    else if (invPaid(r) && pays > 0 && pays < amt - tol) out.push(flag('high', 'ar', 'paid_short', 'Invoice ' + invNumber(r) + ' is marked paid but only ' + usd(pays) + ' of ' + usd(amt) + ' is recorded as received.', jobWhere(p, { kind: 'invoice', id: s(r.id) }), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pid }, s(r.id)));
  });
  D.portalPays.filter(function(e){ return s(e.pid) === pid && e.status === 'paid'; }).forEach(function(e){
    var iv = D.invs.filter(function(r){ return s(r.id) === s(e.invId || e.invoiceId); })[0];
    if (!(iv && arr(iv.onlinePays).map(String).indexOf(s(e.id)) > -1)) out.push(flag('high', 'ar', 'portal_pay_unbooked', 'A payment of ' + usd(e.amount) + ' was made in the customer portal but is not booked on ' + (iv ? 'invoice ' + invNumber(iv) : 'an invoice') + ' in the CRM yet.', jobWhere(p, { kind: 'payment', id: s(e.id) }), { label: 'Open payments', act: 'view', view: 'payments', pid: pid }, s(e.id)));
  });
  /* contract */
  if (contract > 0 && invoiced > contract + coOk + tol) out.push(flag('high', 'job', 'over_contract', 'Invoiced ' + usd(invoiced) + ' is more than the contract ' + usd(contract) + (coOk ? ' + approved change orders ' + usd(coOk) : '') + ' = ' + usd(contract + coOk) + '.', W, { label: 'Open the job', act: 'job', pid: pid }));
  if (!(contract > 0) && invoiced > 0) out.push(flag('med', 'job', 'no_contract_invoiced', 'No contract amount on the job, but ' + cust.length + ' invoice' + (cust.length === 1 ? '' : 's') + ' (' + usd(invoiced) + ') are billed.', W, { label: 'Add the contract amount', act: 'contract', pid: pid }));
  var sd = signedDoc(D, p);
  if (!(contract > 0) && (sd || p.contractSignedAt)) out.push(flag('med', 'job', 'signed_no_amount', 'A signed contract is on file' + (sd ? ' (“' + clip(sd.name || sd.title, 50) + '”)' : '') + ' but the contract amount is blank.', W, { label: 'Add the contract amount', act: 'contract', pid: pid }));
  var costs = money(jobExps(D, p).reduce(function(t, x){ return t + num(x.amt != null ? x.amt : x.amount); }, 0) + jobBills(D, p).reduce(function(t, r){ return t + invAmount(r); }, 0));
  if (contract > 0 && costs > contract + coOk + tol) out.push(flag('med', 'job', 'costs_over', 'Costs ' + usd(costs) + ' (expenses + sub bills) are more than the contract' + (coOk ? ' + change orders' : '') + ' ' + usd(contract + coOk) + '.', W, { label: 'Open the job', act: 'job', pid: pid }));
  /* portal stage vs CRM progress */
  var o = p.portalStage;
  if (o != null && o !== '' && o !== 'auto') {
    var i = typeof o === 'number' ? o : STAGES.map(low).indexOf(low(o)), want = impliedStage(p, D);
    if (i >= 0 && want >= 0 && Math.abs(i - want) >= 1 && !(want === 7 && i === 8)) out.push(flag('low', 'portal', 'stage_mismatch', 'The portal is set by hand to “' + STAGES[i] + '” but the CRM job is ' + (s(p.status) || '—') + (num(p.pct) ? ' at ' + Math.round(num(p.pct)) + '%' : '') + ' (“' + STAGES[want] + '”).', W, { label: 'Let the portal follow the job (Auto)', act: 'portalStageAuto', pid: pid }));
  }
  /* job site address vs what the portal shows */
  var a1 = s(p.address), a2 = s(p.jobAddress || p.siteAddress);
  if (a1 && a2 && addrKey(a1) !== addrKey(a2)) out.push(flag('low', 'portal', 'addr_mismatch', 'The job has two different site addresses (“' + clip(a1, 60) + '” and “' + clip(a2, 60) + '”); the portal shows the first.', W, { label: 'Open the job', act: 'job', pid: pid }));
  else if (!a1 && !a2) { var c = D.customers.filter(function(x){ return s(x.id) && s(x.id) === s(p.customerId || p.clientId); })[0]; if (c && s(c.address)) out.push(flag('low', 'portal', 'addr_mismatch', 'The job has no site address; the portal shows the customer’s mailing address instead.', W, { label: 'Add the job address', act: 'job', pid: pid })); }
  /* change orders approved but on no invoice */
  jobCos(D, p).filter(function(c){ return coApproved(c) && coAmount(c) > 0; }).forEach(function(c){
    var on = all.some(function(r){ return s(r.coId) === s(c.id) || arr(r.coIds).map(String).indexOf(s(c.id)) > -1 || arr(r.lines).some(function(l){ return s(l && l.coId) === s(c.id); }) || (s(r.drawType) === 'change_order' && Math.abs(invAmount(r) - coAmount(c)) < 0.01); });
    if (!on && (isClosed(p) || num(p.pct) >= 95)) out.push(flag('med', 'ar', 'co_not_billed', 'Approved change order “' + clip(c.desc || c.title || c.name || c.id, 50) + '” (' + usd(coAmount(c)) + ') is not on any invoice.', jobWhere(p, { kind: 'co', id: s(c.id) }), { label: 'Open the job', act: 'job', pid: pid, tab: 'changeorders' }, s(c.id)));
  });
  /* sub bills vs their agreement / bid (+ approved sub change orders) */
  var bySub = {};
  jobBills(D, p).forEach(function(b){ var k = s(b.subId) || low(b.sub || b.vendor); if (!k) return; (bySub[k] = bySub[k] || { name: s(b.sub || b.vendor) || 'Sub', billed: 0, subId: s(b.subId) }).billed = money(bySub[k].billed + invAmount(b)); });
  Object.keys(bySub).forEach(function(k){
    var b = bySub[k], ag = arr(p.subAgreements).filter(function(a){ return (b.subId && s(a.subId) === b.subId) || low(a.sub || a.name) === low(b.name); });
    var row = arr(p.subs).filter(function(r){ return (b.subId && s(r.subId) === b.subId) || low(r.name) === low(b.name); })[0];
    var base = money(ag.reduce(function(t, a){ return t + num(a.amount); }, 0)) || money(row && row.bidAmt);
    var subCo = money(arr(row && row.cos).concat(arr(p.subCOs).filter(function(x){ return (b.subId && s(x.subId) === b.subId) || low(x.sub) === low(b.name); })).filter(coApproved).reduce(function(t, x){ return t + coAmount(x); }, 0));
    if (base > 0 && b.billed > base + subCo + tol) out.push(flag('high', 'ap', 'sub_over_po', b.name + ' has billed ' + usd(b.billed) + ' on this job — more than their agreement ' + usd(base) + (subCo ? ' + approved change orders ' + usd(subCo) : '') + '.', jobWhere(p, { kind: 'sub', id: b.subId || b.name }), { label: 'Open sub approvals', act: 'view', view: 'approvals', pid: pid }, k));
  });
  /* retainage held vs pay apps */
  var apps = arr(p.payApps).filter(function(a){ return a.id && !a.removed && a.status !== 'draft'; }).sort(function(a, b){ return num(a.n) - num(b.n); }), last = apps[apps.length - 1];
  if (last && num(p.retainageBilled) > num(last.retainage) + tol) out.push(flag('high', 'ar', 'retainage_over', 'Retainage billed ' + usd(p.retainageBilled) + ' is more than the retainage held on the pay apps ' + usd(last.retainage) + '.', W, { label: 'Open the pay apps', act: 'job', pid: pid }));
  else if (last && isClosed(p) && num(last.retainage) - num(p.retainageBilled) > tol) out.push(flag('med', 'ar', 'retainage_unbilled', 'The job is ' + s(p.status) + ' but ' + usd(num(last.retainage) - num(p.retainageBilled)) + ' retainage held on the pay apps has not been billed.', W, { label: 'Open the pay apps', act: 'job', pid: pid }));
  /* closed with money open */
  if (isClosed(p)) {
    var openAR = money(cust.reduce(function(t, r){ return t + invBalance(r); }, 0)), openAP = jobBills(D, p).filter(function(b){ return !invPaid(b) && b.paid !== true; });
    if (openAR > tol) out.push(flag('med', 'ar', 'closed_open_ar', 'The job is ' + s(p.status) + ' but ' + usd(openAR) + ' is still owed on its invoices.', W, { label: 'Open the job’s invoices', act: 'job', pid: pid, tab: 'docs' }));
    if (openAP.length) out.push(flag('med', 'ap', 'closed_open_ap', 'The job is ' + s(p.status) + ' but ' + openAP.length + ' sub bill' + (openAP.length === 1 ? ' is' : 's are') + ' still unpaid (' + usd(openAP.reduce(function(t, b){ return t + invAmount(b); }, 0)) + ').', W, { label: 'Open sub approvals', act: 'view', view: 'approvals', pid: pid }));
    var closedAt = ymd(p.closedAt || p.completedAt || p.completeDate || p.endDate);
    var late = closedAt ? jobExps(D, p).filter(function(x){ return ymd(x.date) > closedAt; }) : [];
    if (late.length) out.push(flag('low', 'costs', 'cost_after_close', late.length + ' expense' + (late.length === 1 ? ' was' : 's were') + ' posted to this job after it closed (' + closedAt + ').', W, { label: 'Open expenses', act: 'view', view: 'expenses', pid: pid }));
  }
  /* money under the wrong company */
  var jc = coOfJob(p);
  jobExps(D, p).concat(jobBills(D, p)).filter(function(x){ return CO_IDS[s(x.companyId)] && s(x.companyId) !== jc; }).forEach(function(x){
    out.push(flag('med', 'company', 'wrong_company', (isSubBill(x) ? 'Sub bill ' : 'Expense ') + clip(x.vendor || x.sub || x.payee || x.desc || x.id, 40) + ' (' + usd(x.amt != null ? x.amt : x.amount) + ') is filed under ' + CO_IDS[s(x.companyId)] + ' but the job is ' + CO_IDS[jc] + '.', jobWhere(p, { kind: isSubBill(x) ? 'bill' : 'expense', id: s(x.id) }), { label: 'Open ' + (isSubBill(x) ? 'sub approvals' : 'expenses'), act: 'view', view: isSubBill(x) ? 'approvals' : 'expenses', pid: pid }, s(x.id)));
  });
  return out;
}
/* who a punch / pay line is: lower-case name */
function who(v){ return low(v).replace(/\s+/g, ' '); }
function hoursOf(e){
  var h = num(e.hours); if (h > 0) return h;
  var a = /^(\d{1,2}):(\d{2})/.exec(s(e.clockIn)), b = /^(\d{1,2}):(\d{2})/.exec(s(e.clockOut)); if (!a || !b) return 0;
  var m = (+b[1] * 60 + +b[2]) - (+a[1] * 60 + +a[2]); if (m < 0) m += 1440; m -= num(e.breakMin || e.lunchMin); return Math.max(0, m / 60);
}
function companyFlags(data, opts){
  opts = opts || {}; var D = N(data), out = [], now = opts.now || Date.now(), today = new Date(now).toISOString().slice(0, 10);
  var byPid = {}; D.projects.forEach(function(p){ byPid[s(p.id)] = p; });
  function W0(r, kind){ var p = byPid[pidOf(r)]; return p ? jobWhere(p, { kind: kind, id: s(r.id) }) : { kind: kind, id: s(r.id), name: '' }; }
  /* the same PO / job number, or the very same name, on two jobs → open both side by side (renumber / rename by hand) */
  ['po', 'name'].forEach(function(kind){
    var g = {};
    D.projects.filter(function(p){ return !DEAD.test(s(p.status)) && p.archived !== true; }).forEach(function(p){
      var k = kind === 'po' ? low(p.autoPO || p.po).replace(/\s+/g, '') : low(p.name).replace(/\s+/g, ' ');
      if (k) (g[k] = g[k] || []).push(p);
    });
    Object.keys(g).forEach(function(k){
      var l = g[k]; if (l.length < 2) return;
      out.push(flag('med', 'job', kind === 'po' ? 'dup_po' : 'dup_name', l.length + ' jobs share the same ' + (kind === 'po' ? 'PO / job number “' + clip(l[0].autoPO || l[0].po, 20) + '”' : 'name “' + clip(l[0].name, 60) + '”') + ': ' + l.map(function(p){ return clip(p.name, 40) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '') + ' — ' + (s(p.status) || '—'); }).join(' · ') + '. ' + (kind === 'po' ? 'Renumber one so bills, POs and payments land on the right job.' : 'Rename one so nobody picks the wrong job.'),
        jobWhere(l[0], { kind: 'jobs' }), { label: 'Open both side by side', act: 'jobsPair', pids: l.map(function(p){ return s(p.id); }) }, k));
    });
  });
  /* patch DUPJOB5: open jobs that look like ONE customer — the same phone (last 10 digits), e-mail or site address (never two different
     site addresses; a person's "not the same job" is remembered on the jobs) → "Merge…": a person picks the job to keep (dupjob-core.js) */
  var DJ = dupCore();
  if (DJ) DJ.groups(D.projects).forEach(function(gr){
    var l = gr.recs;
    out.push(flag(gr.sure ? 'med' : 'low', 'job', 'dup_contact', l.length + ' open jobs look like the same customer (same ' + DJ.byText(gr.by) + '): ' + l.map(function(p){ return clip(p.name, 40) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '') + ' — ' + (s(p.status) || '—'); }).join(' · ') + '. Merge them into one job (pick the one to keep), or say they are different jobs.',
      jobWhere(gr.keep || l[0], { kind: 'jobs' }), { label: 'Merge…', act: 'dupMerge', pids: gr.pids }, gr.key));
  });
  /* duplicates: bills (same sub + amount + date, or same sub + number), customer invoices (same number), expenses (vendor + amount + date) */
  var seen = {};
  D.invs.filter(function(r){ return !isDeadInv(r); }).forEach(function(r){
    var sub = isSubBill(r), who0 = low(r.sub || r.subId || r.vendor || r.company), amt = invAmount(r), d = ymd(r.recvDate || r.date || r.invDate), n = low(r.invNum || r.number || r.num);
    var keys = sub ? [who0 && amt > 0 && d ? 'b|' + who0 + '|' + amt + '|' + d : '', who0 && n ? 'bn|' + who0 + '|' + n : ''] : [n ? 'cn|' + n + '|' + coOfJob(byPid[pidOf(r)]) : ''];
    keys.filter(Boolean).forEach(function(k){
      if (seen[k] && seen[k] !== s(r.id)) out.push(flag('high', sub ? 'ap' : 'ar', sub ? 'dup_bill' : 'dup_invoice', (sub ? 'Possible duplicate sub bill: ' + clip(r.sub || r.vendor || 'Sub', 40) + ' ' : 'Two customer invoices share number ') + (n ? '#' + clip(n, 20) + ' ' : '') + '(' + usd(amt) + (d ? ', ' + d : '') + ') — same as another record.', W0(r, sub ? 'bill' : 'invoice'), { label: sub ? 'Open sub approvals' : 'Open invoices', act: 'view', view: sub ? 'approvals' : 'invoices', id: s(r.id), other: seen[k] }, s(r.id)));
      else seen[k] = s(r.id);
    });
  });
  var seenX = {};
  D.expenses.forEach(function(x){
    var k = low(x.vendor || x.payee) + '|' + money(x.amt != null ? x.amt : x.amount) + '|' + ymd(x.date);
    if (!low(x.vendor || x.payee) || !(money(x.amt != null ? x.amt : x.amount) > 0) || !ymd(x.date)) return;
    if (seenX[k]) out.push(flag('med', 'costs', 'dup_expense', 'Possible duplicate expense: ' + clip(x.vendor || x.payee, 40) + ' ' + usd(x.amt != null ? x.amt : x.amount) + ' on ' + ymd(x.date) + ' (entered twice?).', W0(x, 'expense'), { label: 'Open expenses', act: 'view', view: 'expenses', id: s(x.id) }, s(x.id)));
    else seenX[k] = s(x.id);
  });
  /* sub bills approved but not paid (not in a check run / bank file) · paid twice */
  D.invs.filter(function(r){ return isSubBill(r) && !isDeadInv(r); }).forEach(function(r){
    var amt = invAmount(r), pays = invPayments(r), refs = arr(r.invoicePayments).concat(arr(r.payments)).map(function(x){ return low(x.ref || x.checkNo || x.check); }).filter(Boolean);
    var appr = ymd(r.approvedAt || r._approvedAt || r.ownerApprovedAt), approved = !!appr || /^(approved|ready)$/.test(low(r.status)) || r.approved === true;
    if (approved && !invPaid(r) && r.paid !== true && appr && (Date.parse(today) - Date.parse(appr)) / 864e5 > 21) out.push(flag('high', 'ap', 'approved_unpaid', clip(r.sub || r.vendor || 'Sub', 40) + ' bill ' + (s(r.invNum) ? '#' + clip(r.invNum, 20) + ' ' : '') + '(' + usd(amt) + ') was approved ' + appr + ' and is still not paid — it has not gone out on a check run / bank file.', W0(r, 'bill'), { label: 'Open the sub check run', act: 'view', view: 'payroll', id: s(r.id) }, s(r.id)));
    if (amt > 0 && (pays > amt + 1 || (refs.length > 1 && refs.length !== refs.filter(function(x, i){ return refs.indexOf(x) === i; }).length) || (refs.length > 1 && pays >= amt * 2 - 1))) out.push(flag('high', 'ap', 'paid_twice', clip(r.sub || r.vendor || 'Sub', 40) + ' bill ' + (s(r.invNum) ? '#' + clip(r.invNum, 20) + ' ' : '') + 'looks paid more than once: ' + usd(pays) + ' paid on a ' + usd(amt) + ' bill.', W0(r, 'bill'), { label: 'Open sub approvals', act: 'view', view: 'approvals', id: s(r.id) }, s(r.id)));
  });
  /* A/R: each open invoice's balance vs its amount less its payments; the aging buckets vs the open total */
  var openTot = 0, buckets = [0, 0, 0, 0];
  D.invs.filter(function(r){ return isCustomerInvoice(r) && !isDeadInv(r); }).forEach(function(r){
    var bal = invBalance(r), amt = invAmount(r), pays = invPayments(r);
    if (bal <= 0) return; openTot = money(openTot + bal);
    var due = ymd(r.dueDate || r.due || r.date), age = due ? Math.floor((Date.parse(today) - Date.parse(due)) / 864e5) : 0;
    buckets[age > 90 ? 3 : age > 60 ? 2 : age > 30 ? 1 : 0] += bal;
    if (pays > 0 && Math.abs(money(amt - pays) - bal) > 1) out.push(flag('med', 'ar', 'balance_off', 'Invoice ' + invNumber(r) + ' shows ' + usd(bal) + ' open, but ' + usd(amt) + ' less ' + usd(pays) + ' received is ' + usd(amt - pays) + '.', W0(r, 'invoice'), { label: 'Open the invoice', act: 'invoicePdf', id: s(r.id), pid: pidOf(r) }, s(r.id)));
  });
  if (Math.abs(money(buckets.reduce(function(t, x){ return t + x; }, 0)) - openTot) > 1) out.push(flag('med', 'ar', 'aging_total', 'The A/R aging buckets do not add up to the open invoices (' + usd(openTot) + ').', { kind: 'ar' }, { label: 'Open invoices', act: 'view', view: 'invoices' }));
  if (opts.arTotal != null && Math.abs(money(opts.arTotal) - openTot) > 1) out.push(flag('high', 'ar', 'aging_total', 'The A/R aging report says ' + usd(opts.arTotal) + ' but the open invoices add up to ' + usd(openTot) + '.', { kind: 'ar' }, { label: 'Open invoices', act: 'view', view: 'invoices' }, 'report'));
  /* costs without a job / without a company */
  D.expenses.forEach(function(x){
    if (pidOf(x) || x.overhead === true || /overhead|office|admin/i.test(s(x.category || x.cat)) && CO_IDS[s(x.companyId)]) return;
    var old = ymd(x.date || x.createdAt), age = old ? (Date.parse(today) - Date.parse(old)) / 864e5 : 99;
    if (!CO_IDS[s(x.companyId)]) out.push(flag('med', 'costs', 'no_job_no_co', 'Expense ' + clip(x.vendor || x.payee || x.desc || 'expense', 40) + ' (' + usd(x.amt != null ? x.amt : x.amount) + (old ? ', ' + old : '') + ') has no job and no company (Construction / Restoration / Environmental).', { kind: 'expense', id: s(x.id) }, { label: 'Open expenses', act: 'view', view: 'expenses', id: s(x.id) }, s(x.id)));
    else if (age > 7) out.push(flag('low', 'costs', 'no_job', 'Expense ' + clip(x.vendor || x.payee || x.desc || 'expense', 40) + ' (' + usd(x.amt != null ? x.amt : x.amount) + ') has no job (' + CO_IDS[s(x.companyId)] + ').', { kind: 'expense', id: s(x.id) }, { label: 'Open expenses', act: 'view', view: 'expenses', id: s(x.id) }, s(x.id)));
  });
  D.invs.filter(function(r){ return isSubBill(r) && !isDeadInv(r) && !pidOf(r); }).forEach(function(r){
    out.push(flag('med', 'costs', 'bill_no_job', 'Sub bill ' + clip(r.sub || r.vendor || 'Sub', 40) + ' ' + (s(r.invNum) ? '#' + clip(r.invNum, 20) + ' ' : '') + '(' + usd(invAmount(r)) + ') is on no job.', { kind: 'bill', id: s(r.id) }, { label: 'Open sub approvals', act: 'view', view: 'approvals', id: s(r.id) }, s(r.id)));
  });
  /* payroll drafts: hours on the pay lines vs the time clock for the same week */
  D.payrollRuns.filter(function(r){ return /^(draft|pending)$/.test(low(r.status)) && ymd(r.from) && ymd(r.to); }).forEach(function(run){
    var from = ymd(run.from), to = ymd(run.to);
    arr(run.lines).forEach(function(l){
      var nm = who(l.name || l.employee || l.userName), uid = low(l.userId || l.user);
      var lh = num(l.hours) || (num(l.regHours) + num(l.otHours)) || (num(l.reg) + num(l.ot)); if (!(lh > 0) || !nm) return;
      var tc = D.timesheets.filter(function(e){ var d = ymd(e.date); return d >= from && d <= to && (who(e.user || e.name) === nm || (uid && low(e.user) === uid)) && s(e.clockOut); });
      var th = Math.round(tc.reduce(function(t, e){ return t + hoursOf(e); }, 0) * 100) / 100;
      if (Math.abs(th - lh) > 0.25) out.push(flag('med', 'payroll', 'payroll_hours', 'Payroll draft ' + from + ' → ' + to + ': ' + clip(l.name || l.employee || 'a person', 40) + ' has ' + (Math.round(lh * 100) / 100) + ' h on the pay line but ' + th + ' h on the time clock.', { kind: 'payroll', id: s(run.id) }, { label: 'Open payroll', act: 'view', view: 'payroll', id: s(run.id) }, nm));
    });
  });
  return out;
}
var SEV = { high: 0, med: 1, low: 2 };
function checkAll(data, opts){
  opts = opts || {}; var D = N(data), flags = [];
  D.projects.forEach(function(p){ try { flags = flags.concat(jobFlags(D, p, opts)); } catch (e) {} });
  try { flags = flags.concat(companyFlags(D, opts)); } catch (e) {}
  var ids = {}; flags = flags.filter(function(f){ if (ids[f.id]) return false; ids[f.id] = 1; return true; }).sort(function(a, b){ return SEV[a.sev] - SEV[b.sev] || (a.where.name || '').localeCompare(b.where.name || ''); });
  var counts = { high: 0, med: 0, low: 0, total: flags.length };
  flags.forEach(function(f){ counts[f.sev]++; });
  return { at: new Date(opts.now || Date.now()).toISOString(), counts: counts, flags: flags, sig: h32(flags.map(function(f){ return f.id; }).join('|')) };
}

return { STAGES: STAGES, CO_IDS: CO_IDS, inv: inv, norm: N, folderRows: folderRows, folderCount: folderCount, jobFlags: jobFlags, companyFlags: companyFlags, checkAll: checkAll,
  contractOf: contractOf, impliedStage: impliedStage, addrKey: addrKey, _u: { usd: usd, ymd: ymd, money: money, h32: h32 } };
});
