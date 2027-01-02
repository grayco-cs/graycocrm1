/* ============================================================================
   GrayCo — 💳 BILLING METHODS (patch BILLMETHODS, owner 12/14).   /billmethods.js   (rules: /billmethods-core.js → window._gcBillCore)
   "If contracts or documents state I have to do AIA or schedule of values or certain draws due when they are, it needs to work in the CRM.
    Make sure it can accept any type of pay app / way to pay and everything to do with paying."

   Job → 🧰 Job tools → 💳 Billing (admin / office / PM / APM — by role):
     · the job's billing method: lump sum · deposit / retainer (credited on later bills) · progress (% complete) · schedule of values ·
       AIA-style pay application (🏗 Pay apps: Application and Certificate for Payment + Continuation Sheet) · draw schedule (milestone /
       stage / % complete / date) · time & materials · unit price · cost-plus — and per change order if it is billed differently
     · retainage % (default none) on work and on stored materials, reduced after 50 % if the contract says so, the release bill
     · payment terms (Net X / due on receipt / pay-when-paid) → each bill's due date (the past-due rules read it)
     · the billing cut-off day ("pay apps due the 25th") → an internal reminder to the PM / office (server, quiet hours)
     · the customer's own required pay app form (an upload; it goes along with each pay app)
     · 📄 Read billing terms from a contract file → a SUGGESTED setup on ✅ Approvals (only what the paper says; MANDATORY only when it
       says required); the contract reader and 📄 Post job files do the same by themselves when they read a contract
     · Bills: what is due now (drafts → ✅ Approvals — nothing is sent; data-entry mode holds every customer send until January 8), the
       1-day grace after 100 %, change-order bills only after the CO work is done
     · Payments in: part payments, several per bill, each applied to a bill (pay app / draw), retainage held vs released — the
       Financial Summary tile and the customer portal show the same numbers (the portal: the customer-safe view only)
   Nothing here e-mails or texts anyone. No timer: it runs when the lists arrive ("gc-sync-updated") and on a person's click.
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcBillMethods) return;
var C = W._gcBillCore; if (!C) { try { console.warn('[GC billing] /billmethods-core.js did not load'); } catch (e) {} return; }
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s%]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var money = C.money;
function today(){ try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC billing]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (typeof W._gcToast === 'function') return W._gcToast(m, bad); } catch (e) {} var d = D.createElement('div'); d.textContent = m; d.setAttribute('role', 'status'); d.setAttribute('data-gc-keep', '1'); d.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:' + (bad ? '#B42318' : '#1f2937') + ';color:#fff;padding:10px 16px;border-radius:8px;z-index:2147483600;font:14px system-ui;max-width:90vw'; D.body.appendChild(d); later(function(){ d.remove(); }, 4200); }

/* ── who / what ── */
function crm(){ return W._crm || {}; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function role(){ var r = ''; try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {} if (!r) { var u = meU() || crm().currentUser || crm().user; r = s(u && u.role); } return r; }
function me(){ var u = meU() || crm().currentUser; if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail() || 'staff'; } catch (e) { return myEmail() || 'staff'; } }
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} var u = meU(); return /^(admin|owner)/i.test(role()) || !!(u && low(u.payType) === 'owner'); }
function moneyRole(){ if (W.__GC_BM_TEST_ROLE__) return W.__GC_BM_TEST_ROLE__ === 'money'; return isAdmin() || /office|project manager|\bpm\b|\bapm\b|assistant\s*(pm|project)/i.test(role()); }
function signedIn(){ if (W.__GC_BM_TEST_ROLE__) return true; try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return false; } }
function projects(){ return arr(crm().projects); }
function proj(pid){ pid = s(pid); return projects().filter(function(p){ return s(p.id) === pid; })[0] || null; }
function invs(){ var c = crm(); var a = Array.isArray(c.invoices) && c.invoices.length ? c.invoices : Array.isArray(c.invs) ? c.invs : []; return arr(a); }
function cosOf(pid){ return arr(crm().changeOrders).filter(function(c){ return s(c.pid || c.projectId) === s(pid) && !c.deleted && (W._gcCoCounts ? W._gcCoCounts(c) /* patch SIGNFIRST: signed by the customer, or billed already */ : /approved|signed|accepted|executed/i.test(s(c.status))); }); }
function expenses(){ return arr(crm().expenses); }
function docsOf(pid){ var a = W._gcProjectDocs; a = Array.isArray(a) && a.length ? a : arr(crm().projectDocs); return arr(a).filter(function(d){ return s(d.pid != null && d.pid !== '' ? d.pid : (d.projectId || d.jobId)) === s(pid) && d.deleted !== true && d.archived !== true; }); }
function patchJob(pid, patch, why){ if (typeof W._gcxPatchJob === 'function') return Promise.resolve(W._gcxPatchJob(String(pid), patch, why)); return Promise.reject(new Error('Reload the page and try again.')); }
function ctx(pid){ return { invs: invs(), cos: cosOf(pid), expenses: expenses(), now: Date.now(), today: today() }; }
function post(fn, body){
  return W.fetch('/.netlify/functions/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { ok: false, error: t.slice(0, 160) }; } return j; }); }, function(){ return { ok: false, error: 'No internet' }; });
}

/* ── a draft bill → 💰 Invoices (draft) + its approval (the existing invoice approval: nothing goes out before a person approves) ── */
function invIdFor(pid, key){ return 'INV_BM_' + s(pid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50) + '_' + s(key).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 60); }
function makeDraft(pid, bill, by){
  var p = proj(pid); if (!p || !bill || !(bill.amount > 0.004 || bill.gross > 0.004)) return Promise.resolve(null);
  if (typeof W._setInvoices !== 'function') return Promise.resolve(null);
  var b = C.setupOf(p), d = today(), id = invIdFor(pid, bill.key);
  if (invs().some(function(iv){ return s(iv.id) === id; })) return Promise.resolve(null);
  var due = C.dueFor(b, d);
  var inv = { id: id, pid: s(pid), type: 'client', billKey: s(bill.key), billKind: bill.kind === 'deposit' ? 'deposit' : bill.kind === 'co' ? 'co' : bill.kind === 'release' ? 'release' : 'bill', billMethod: b.method,
    drawType: bill.kind === 'co' ? 'change_order' : bill.label, client: s(p.client || p.customer), customer: s(p.client || p.customer), po: s(p.autoPO || p.po), autoPO: s(p.autoPO || p.po), project: s(p.name),
    desc: bill.label + ' — ' + s(p.name), amt: r2(bill.amount), amount: r2(bill.amount), gross: r2(bill.gross), retainage: r2(bill.retainage), depositCredit: r2(bill.depositCredit),
    date: d, invoiceDate: d, due: due, dueDate: due, terms: C.termsText(b), payWhenPaid: b.terms.kind === 'pwp' || undefined, status: 'draft', isFinal: !!bill.isFinal,
    createdBy: (by || 'Billing') + ' (BILLMETHODS)', created: d, createdAt: nowIso(), why: s(bill.why).slice(0, 240) };
  if (bill.drawId) { inv.billDrawId = bill.drawId; inv.drawIds = [bill.drawId]; }
  if (bill.coId) inv.coId = bill.coId;   /* CARDSRC: a change order's invoice — it waits for the CO work */
  if (bill.lines) inv.lines = bill.lines.map(function(l){ return { id: l.id, desc: l.desc, qty: l.qty, rate: l.rate, amt: l.amt }; });
  if (bill.costLines) { inv.costLines = bill.costLines; inv.feePct = bill.feePct; }   /* staff-only fields: the portal never sends them */
  W._setInvoices(function(l){ l = Array.isArray(l) ? l : []; return l.some(function(r){ return r && r.id === id; }) ? l : l.concat([inv]); });
  later(function(){ try { if (W._gcQueueInvoiceApproval) W._gcQueueInvoiceApproval(inv); } catch (e) { warn(e); } }, 300);
  return Promise.resolve(inv);
}

/* ── the engine: the bills due now on the jobs with their own billing setup (deposit, draws, lump final, CO bills) ── */
var RUN = { busy: false, runs: 0, made: 0, last: '' };
function sync(){
  if (RUN.busy || !signedIn() || !moneyRole() || typeof W._setInvoices !== 'function') return 0;
  RUN.busy = true; RUN.runs++; var n = 0;
  try {
    projects().forEach(function(p){
      if (!p.id || !p.billing || p.deleted || p.importedHistory || p.noAutomations || /lost|dead|cancel|archiv/i.test(s(p.status))) return;
      var L = C.due(p, ctx(p.id));
      L.forEach(function(bill){ if (bill.amount > 0.004) { makeDraft(p.id, bill, 'Billing (due now)'); n++; } });
      if (L.waiting.some(function(w){ return w.need === 'seen'; }) && !p.billing.seen100At) {   /* 100 % first seen: the 1-day grace counts from now */
        patchJob(p.id, { billing: Object.assign({}, p.billing, { seen100At: nowIso() }) }, 'billing: 100 % seen (1-day grace)').catch(warn);
      }
    });
  } catch (e) { warn(e); }
  RUN.busy = false; RUN.made += n; RUN.last = nowIso();
  if (n) try { console.log('[GC] 💳 Billing: ' + n + ' draft bill(s) → ✅ Approvals (patch BILLMETHODS)'); } catch (e) {}
  return n;
}
var soonT = 0;
function soon(){ if (soonT) return; soonT = later(function(){ soonT = 0; try { sync(); } catch (e) { warn(e); } try { wrapTiles(); } catch (e) {} }, 1800); }

/* ── a payment in ── */
function recordPayment(invId, pay){
  var iv = invs().filter(function(x){ return s(x.id) === s(invId); })[0];
  if (!iv) return Promise.resolve({ error: 'That bill is not on this computer yet.' });
  if (!moneyRole()) return Promise.resolve({ error: 'Only an admin, the office or a PM records payments.' });
  var r = C.applyPayment(iv, Object.assign({ by: me(), at: nowIso() }, pay));
  if (r.error) return Promise.resolve(r);
  W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && s(x.id) === s(invId) ? Object.assign({}, x, r.patch, { updatedAt: nowIso(), updatedBy: me() }) : x; }); });
  try {   /* the CRM's payment ledger (💵 Record Payment) shows it too */
    var G = W._gcIDBGet || W.idbGet, S2 = W._gcIDBSet || W.idbSet;
    if (typeof G === 'function' && typeof S2 === 'function') Promise.resolve(G('invoicePayments')).then(function(all){ all = all && typeof all === 'object' ? all : {}; var l = Array.isArray(all[invId]) ? all[invId] : []; var last = r.patch.payments[r.patch.payments.length - 1]; if (!l.some(function(x){ return x && x.id === last.id; })) { l.push({ id: last.id, type: 'Payment', amount: last.amount, date: last.date, method: last.method, note: last.ref }); all[invId] = l; S2('invoicePayments', all); } }).catch(function(){});
  } catch (e) {}
  if (s(iv.payAppId) && r.full) {   /* the pay app is the invoice: paid in full → the pay app is paid */
    var p = proj(iv.pid); if (p) patchJob(p.id, { payApps: arr(p.payApps).map(function(a){ return s(a.id) === s(iv.payAppId) ? Object.assign({}, a, { status: 'paid', paidAt: nowIso(), paidBy: me() }) : a; }) }, 'pay app paid').catch(warn);
  }
  return Promise.resolve(r);
}
/* retainage release bill (any method; the pay app screen keeps its own "Bill retainage" for pay apps) */
function releaseBill(pid){
  var p = proj(pid); if (!p) return Promise.resolve(null);
  var sm = C.summary(p, invs(), { cos: cosOf(pid), includeDrafts: true }); if (!(sm.retainageHeld > 0)) { toast('No retainage held on this job.'); return Promise.resolve(null); }
  if (W._gcA8 && W._gcA8.payApp && arr(p.payApps).some(function(a){ return a.status !== 'draft'; })) return Promise.resolve(W._gcA8.payApp.billRetainage(pid));
  var amt = sm.retainageHeld;
  return makeDraft(pid, { key: 'release_' + Math.round(amt * 100), kind: 'release', label: 'Retainage release', gross: amt, amount: amt, retainage: 0, depositCredit: 0, why: 'retainage held on this job' }, me())
    .then(function(inv){ if (!inv) return null; return patchJob(pid, { retainageBilled: r2(num(p.retainageBilled) + amt), retainageBilledAt: nowIso() }, 'retainage release billed').then(function(){ toast('Retainage release ' + money(amt) + ' drafted — it waits on ✅ Approvals.'); return inv; }); });
}

/* ── reading a contract → a SUGGESTED setup on ✅ Approvals ── */
function suggest(pid, det, src){
  src = src || {}; var p = proj(pid);
  if (!p || !det || !arr(det.found).length || !moneyRole()) return Promise.resolve(null);
  var doc = s(src.docId), seen = (p.billingSuggest && p.billingSuggest.docs) || {};
  if (doc && seen[doc] && !src.again) return Promise.resolve(null);   /* each paper suggests once (📄 Read billing terms again on purpose) */
  var body = { action: 'suggest', projectId: s(pid), found: det.found, setup: det.setup, file: s(src.file), docId: doc };
  if (s(src.text)) body.text = s(src.text).slice(0, 60000);
  return post('billmethods', body).then(function(r){
    if (!r || !r.ok) { if (src.loud) toast((r && r.error) || 'Could not put the suggestion on ✅ Approvals.', true); return r; }
    var docs = Object.assign({}, seen); if (doc) docs[doc] = nowIso();
    return patchJob(pid, { billingSuggest: { found: det.found.slice(0, 20), setup: det.setup, file: s(src.file), docId: doc, at: nowIso(), by: me(), card: s(r.id), mandatory: !!r.mandatory, docs: docs } }, 'billing terms read from ' + (s(src.file) || 'a document'))
      .then(function(){ if (src.loud) toast('💳 Suggested billing setup is on ✅ Approvals' + (r.mandatory ? ' (MANDATORY items)' : '') + '.'); return r; }, function(){ return r; });
  });
}
function fromContract(pid, d, text, opt){
  var det = C.detect(text); if (!det.found.length) return Promise.resolve(null);
  return suggest(pid, det, Object.assign({ file: s(d && (d.name || d.fileName)), docId: s(d && d.id), text: text }, opt || {}));
}
function textOf(d){
  if (W._gcCAmt && typeof W._gcCAmt.fetchText === 'function') return Promise.resolve(W._gcCAmt.fetchText(d)).then(function(ft){ return s(ft && (ft.t || ft.text)); });
  return post('doc-post', { action: 'text', items: [{ ref: s(d.ref || d.data), mime: s(d.type) }] }).then(function(r){ var it = r && r.items && r.items[0]; return it && it.ok ? s(it.text) : ''; });
}
function readFromDoc(pid, docId){
  var d = docsOf(pid).filter(function(x){ return s(x.id) === s(docId); })[0]; if (!d) { toast('That file is not on this job.'); return Promise.resolve(null); }
  toast('Reading ' + s(d.name) + '…');
  return textOf(d).then(function(t){
    if (!t) { toast('No words could be read from ' + s(d.name) + ' (a scan?). Set the billing by hand.', true); return null; }
    var det = C.detect(t); if (!det.found.length) { toast(s(d.name) + ' does not state billing terms the CRM can read — set them by hand.'); return null; }
    return suggest(pid, det, { file: s(d.name), docId: s(d.id), text: t, again: true, loud: true });
  }, function(e){ toast('Could not read the file (' + s(e && e.message) + ').', true); return null; });
}
/* an approved suggestion (srvapply op set_billing) — a setup a person saved after the suggestion wins */
function applyApproved(a){
  var d = (a && a.data) || {}, p = proj(d.pid || a.pid); if (!p) return null;
  /* patch GCDOCS: an approved schedule of values (🛡 GC paperwork) → the job's schedule of values for pay apps; the billing setup is not touched.
     A job that already bills pay apps keeps its lines (a person changes them in 🏗 Pay apps). */
  if (d.sovOnly) {
    var live = (Array.isArray(p.sov) ? p.sov : []).filter(function(x){ return x && x.id && !x.removed; });
    if (live.length && (Array.isArray(p.payApps) ? p.payApps : []).some(function(x){ return x && !x.removed; })) return { ok: true, note: 'the job already bills pay apps — its schedule of values is kept' };
    var lines = (Array.isArray(d.sov) ? d.sov : []).filter(function(x){ return x && x.id && isFinite(parseFloat(x.value)); }).map(function(x){ return { id: s(x.id), desc: s(x.desc).slice(0, 120), value: Math.round(parseFloat(x.value) * 100) / 100, co: false, from: 'gcdocs' }; });
    if (!lines.length) return { ok: false, note: 'no lines' };
    var sp = { sov: lines, sovApprovedAt: s(d.at) || nowIso(), sovApprovedBy: s(a.approvedBy) || 'approved card' };
    if (d.retainagePct != null && isFinite(parseFloat(d.retainagePct)) && (p.retainagePct == null || p.retainagePct === '')) sp.retainagePct = parseFloat(d.retainagePct);
    patchJob(p.id, sp, 'schedule of values approved').catch(warn);
    return { ok: true, note: 'schedule of values set (' + lines.length + ' lines)' };
  }
  if (p.billing && s(p.billing.setAt) && Date.parse(p.billing.setAt) > Date.parse(s(d.at) || 0) && !p.billing.source) return { ok: true, note: 'a person set the billing after the suggestion — kept' };
  if (!payOk(p)) { d = Object.assign({}, d, { setup: C.noPayApps({ setup: d.setup }).setup }); if (!d.setup.method && p.billing) d.setup.method = p.billing.method; }
  var b = C.clean(d.setup || {}); b.source = { file: s(d.file), docId: s(d.docId), at: s(d.at), by: s(a.approvedBy) || 'approved card' }; b.setAt = nowIso(); b.setBy = s(a.approvedBy) || 'approved card';
  if (p.billing && p.billing.seen100At) b.seen100At = p.billing.seen100At;
  var patch = { billing: b }; if (b.retainage.work > 0 || p.retainagePct != null) patch.retainagePct = b.retainage.work;
  if (C.usesPayApps(b)) { patch.payAppFormat = b.method === 'sov' ? 'standard' : 'aia'; patch.payAppFormatAt = nowIso(); }
  if (p.billingSuggest) patch.billingSuggest = Object.assign({}, p.billingSuggest, { appliedAt: nowIso() });
  patchJob(p.id, patch, 'billing setup approved').catch(warn);
  return { ok: true, note: 'billing setup applied' };
}

/* ── the 💳 Billing screen ── */
function css(){
  if (D.getElementById('gcbm-css')) return;
  var st = D.createElement('style'); st.id = 'gcbm-css';
  st.textContent = [
    '#gcbm{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.45);display:flex;justify-content:center;align-items:flex-start;overflow-y:auto;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937}',
    '#gcbm .w{background:#fff;width:100%;max-width:980px;min-height:100%;box-sizing:border-box;padding:14px 16px 90px}',
    '@media(min-width:800px){#gcbm{padding:24px}#gcbm .w{border-radius:14px;min-height:0;box-shadow:0 10px 40px rgba(0,0,0,.25)}}',
    '#gcbm h2{margin:0;font-size:19px;flex:1;min-width:0;overflow-wrap:anywhere}#gcbm h3{font-size:15px;margin:16px 0 6px;padding-top:10px;border-top:1px solid #e5e7eb}',
    '#gcbm .top{display:flex;gap:8px;align-items:center}#gcbm .mut{color:#6b7280;font-size:12.5px}',
    '#gcbm .row{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:6px 0}',
    '#gcbm label{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap}',
    '#gcbm input,#gcbm select{font:inherit;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#1f2937;max-width:100%;box-sizing:border-box}',
    '#gcbm input.n{width:96px}#gcbm input.p{width:70px}#gcbm select{max-width:100%}',
    '#gcbm .b{border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;font:inherit;font-weight:700;min-height:38px}',
    '#gcbm .b.pri{background:#d4a017;border-color:#b8890f;color:#1f2937}#gcbm .b.ok{background:#ecfdf5;border-color:#059669;color:#065f46}#gcbm .b.sm{padding:4px 8px;min-height:30px;font-size:12.5px}',
    '#gcbm .tw{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}#gcbm table{border-collapse:collapse;width:100%;font-size:13px}#gcbm th,#gcbm td{padding:5px 6px;border-bottom:1px solid #eef0f3;text-align:left;vertical-align:top}#gcbm td.n,#gcbm th.n{text-align:right;white-space:nowrap}',
    '#gcbm .sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:8px 0}#gcbm .sum div{border:1px solid #e5e7eb;border-radius:9px;padding:8px}#gcbm .sum b{display:block;font-size:16px}#gcbm .sum span{font-size:12px;color:#6b7280}',
    '#gcbm .sug{background:#fffbeb;border:1px solid #f3d27a;border-radius:10px;padding:10px 12px;margin:10px 0}#gcbm .chip{display:inline-block;border-radius:6px;padding:0 6px;font-size:11.5px;font-weight:800;background:#f3f4f6;color:#374151}#gcbm .chip.m{background:#fee2e2;color:#991b1b}#gcbm .chip.w{background:#fef3c7;color:#92400e}',
    '#gcbm .due{border:1px solid #e5e7eb;border-left:4px solid #d4a017;border-radius:9px;padding:8px 10px;margin:6px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center}#gcbm .due .t{flex:1;min-width:200px}',
    '#gcbm .hide{display:none}'
  ].join('\n');
  D.head.appendChild(st);
}
var UI = { pid: '', b: null, msg: '' };
function close(){ var o = D.getElementById('gcbm'); if (o) o.remove(); }
function open(pid){
  var p = proj(pid); if (!p) { toast('Open a job first.'); return null; }
  if (!moneyRole()) { toast('Billing is for an admin, the office or a PM.'); return null; }
  css(); close();
  UI.pid = s(pid); UI.b = JSON.parse(JSON.stringify(C.setupOf(p))); delete UI.b.inferred; UI.msg = '';
  var o = D.createElement('div'); o.id = 'gcbm'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('data-gc-keep', '1');
  o.innerHTML = '<div class="w" data-bm-body></div>'; D.body.appendChild(o);
  o.addEventListener('click', onClick); o.addEventListener('change', onChange);
  paint();
  return o;
}
function sel(name, opts, cur, attr){ return '<select ' + (attr || '') + ' data-bm="' + name + '">' + opts.map(function(x){ return '<option value="' + esc(x[0]) + '"' + (s(cur) === s(x[0]) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>'; }
function payOk(p){ try { return !!(W._gcPayApps && W._gcPayApps.show(p)); } catch (e) { return false; } }   /* patch PAYAPPINV: pay applications only on a commercial job (payapp-core.js) */
function paint(){
  var o = D.getElementById('gcbm'); if (!o) return;
  var p = proj(UI.pid) || {}, b = UI.b, m = b.method, X = ctx(UI.pid), cs = X.cos, pa = payOk(p), odd = !pa && C.usesPayApps(b), PAX = /pay ?app|application (?:and certificate )?for payment|g ?70[23]|\baia\b|schedule of values/i;
  var sm = C.summary(p, X.invs, { cos: cs, includeDrafts: true });
  var h = '<div class="top"><h2>💳 Billing — ' + esc(s(p.name) || 'job') + '</h2><button type="button" class="b" data-bmk="close">Close</button></div>';
  h += '<div class="mut">' + esc(odd ? 'Pick how this job is billed' : C.describe(b)) + (p.billing ? '' : ' — <b>not saved yet</b> (the job bills as before until you save)') + '</div>';
  /* a suggestion read from a paper */
  var sg = p.billingSuggest;
  if (sg && !sg.appliedAt && !sg.dismissedAt && arr(sg.found).length) {
    h += '<div class="sug" data-bm-sug="1"><b>📄 Suggested from ' + esc(sg.file || 'a document') + '</b>' + (sg.mandatory ? ' <span class="chip m">MANDATORY</span>' : '') + ' <span class="mut">(also on ✅ Approvals)</span><ul style="margin:6px 0 6px 18px;padding:0">' +
      arr(sg.found).filter(function(f){ return pa || !PAX.test(s(f.label) + ' ' + s(f.value)); }).map(function(f){ return '<li><b>' + esc(f.label) + ':</b> ' + esc(f.value) + (f.mandatory ? ' <span class="chip m">MANDATORY</span>' : '') + '<br><span class="mut">“' + esc(s(f.quote).slice(0, 180)) + '”</span></li>'; }).join('') +
      '</ul><div class="row"><button type="button" class="b" data-bmk="usesug">Fill the form with these</button><button type="button" class="b sm" data-bmk="dismisssug">Dismiss</button><span class="mut">Only the paper\'s own numbers. Check, then Save.</span></div></div>';
  }
  /* the method */
  h += '<h3>Billing method</h3><div class="row">' + sel('method', (odd ? [[m, 'As it was set up']] : []).concat(C.METHODS.filter(function(x){ return pa || !/^(sov|aia)$/.test(x.k); }).map(function(x){ return [x.k, x.l]; })), m) + '</div><div class="mut">' + esc(odd ? '' : (C.MK[m] || {}).h || '') + '</div>';
  if (pa && C.usesPayApps(b)) h += '<div class="row"><button type="button" class="b" data-bmk="payapps">🏗 Open pay apps (' + (m === 'aia' ? 'Application and Certificate for Payment + Continuation Sheet' : 'schedule of values') + ')</button><label><input type="checkbox" data-bm="aiaRequired"' + (b.aiaRequired ? ' checked' : '') + '> AIA-style required by the contract</label><label><input type="checkbox" data-bm="sovRequired"' + (b.sovRequired ? ' checked' : '') + '> Schedule of values required</label></div>';
  /* deposit */
  h += '<h3>Deposit / retainer up front</h3><div class="row"><label><input type="checkbox" data-bm="depOn"' + (b.deposit.on ? ' checked' : '') + '> Bill a deposit first</label>' +
    sel('depType', [['amt', '$ amount'], ['pct', '% of contract']], b.deposit.type) + '<input class="n" data-bm="depV" inputmode="decimal" placeholder="enter value" value="' + (b.deposit.v ? esc(b.deposit.v) : '') + '"><span class="mut">credited against the later bills until used up</span></div>';
  /* retainage — patch OWNERANS (owner 12/15): the job's own Retainage %, blank = 0 (no company default) */
  h += '<h3>Retainage % — this job only</h3><div class="row"><label>Retainage % on work <input class="p" data-bm="retWork" inputmode="decimal" placeholder="0" value="' + esc(b.retainage.work || '') + '">%</label><label>On stored materials <input class="p" data-bm="retStored" inputmode="decimal" placeholder="same" value="' + (b.retainage.stored == null ? '' : esc(b.retainage.stored)) + '">%</label>' +
    '<label><input type="checkbox" data-bm="redOn"' + (b.retainage.reduce.on ? ' checked' : '') + '> After 50 % complete, retainage on the rest is</label><input class="p" data-bm="redTo" inputmode="decimal" value="' + esc(b.retainage.reduce.to) + '">%</div>' +
    '<div class="row"><span class="mut">Set on each job — blank = 0 % (no company-wide default; owner 12/15: "retainage is by job, different for everyone"). Progress bills ' + (pa ? 'and pay apps ' : '') + 'for this job use it. Held now: <b>' + money(sm.retainageHeld) + '</b>' + (sm.retainageReleasedBilled ? ' · release billed ' + money(sm.retainageReleasedBilled) : '') + '</span>' + (sm.retainageHeld > 0 ? '<button type="button" class="b sm" data-bmk="release">Bill retainage release (' + money(sm.retainageHeld) + ')</button>' : '') + '</div>';
  /* terms + cut-off */
  h += '<h3>Payment terms &amp; billing cut-off</h3><div class="row">' + sel('termsKind', [['net', 'Net (days)'], ['receipt', 'Due on receipt'], ['pwp', 'Pay-when-paid']], b.terms.kind) +
    '<input class="p' + (b.terms.kind === 'net' ? '' : ' hide') + '" data-bm="termsDays" inputmode="numeric" value="' + esc(b.terms.days) + '"><span class="mut">sets each bill\'s due date (past-due reminders read it; pay-when-paid bills have no due date)</span></div>' +
    '<div class="row"><label>' + (pa ? 'Pay apps / bills' : 'Bills') + ' due to the customer by day <input class="p" data-bm="cutoffDay" inputmode="numeric" placeholder="—" value="' + (b.cutoffDay || '') + '"> of each month</label><label>remind the PM / office <input class="p" data-bm="remindDays" inputmode="numeric" value="' + esc(b.remindDays) + '"> days before</label><span class="mut">internal only, never the customer; quiet hours apply</span></div>';
  /* the customer's own form */
  if (pa) h += '<div class="row"><span>Customer\'s own pay app form:</span>' + (b.customerForm ? '<b>' + esc(b.customerForm.name) + '</b> <span class="mut">(goes along with each pay app)</span> <button type="button" class="b sm" data-bmk="formoff">Remove</button>' : '<span class="mut">none</span>') + '<button type="button" class="b sm" data-bmk="formup">⬆ Upload their form</button></div>';
  /* draws */
  if (m === 'draws') {
    h += '<h3>Draw schedule</h3><div class="tw"><table><thead><tr><th>Draw</th><th>Due when</th><th>At / date / stage</th><th>Amount</th><th></th></tr></thead><tbody>' +
      b.draws.map(function(d, i){ return '<tr data-bmdraw="' + i + '"><td><input data-bmd="name" value="' + esc(d.name) + '" placeholder="e.g. rough-in done" style="width:100%;min-width:140px"></td><td>' + sel('trigger', Object.keys(C.TRIGGERS).map(function(k){ return [k, C.TRIGGERS[k]]; }), d.trigger, 'data-bmd="trigger"') + '</td><td>' +
        (d.trigger === 'pct' ? '<input class="p" data-bmd="at" value="' + esc(d.at || '') + '">%' : d.trigger === 'date' ? '<input type="date" data-bmd="date" value="' + esc(d.date || '') + '">' : d.trigger === 'stage' ? '<input data-bmd="stage" value="' + esc(d.stage || '') + '" placeholder="stage name">' : (d.reachedAt ? '✓ reached ' + esc(s(d.reachedAt).slice(0, 10)) : '<button type="button" class="b sm" data-bmk="reach" data-i="' + i + '">Mark reached</button>')) + '</td><td>' +
        sel('type', [['pct', '%'], ['amt', '$']], d.type, 'data-bmd="type"') + ' <input class="n" data-bmd="v" inputmode="decimal" placeholder="enter value" value="' + (d.v ? esc(d.v) : '') + '">' + (d.fromDoc ? ' <span class="chip">from paper</span>' : '') + '</td><td><button type="button" class="b sm" data-bmk="deldraw" data-i="' + i + '">✕</button></td></tr>'; }).join('') +
      '</tbody></table></div><div class="row"><button type="button" class="b sm" data-bmk="adddraw">+ Draw</button><span class="mut">Due when its milestone / stage / % / date is reached — a draft bill goes to ✅ Approvals (at 100 %: after the 1-day grace).</span></div>';
  }
  /* T&M / unit price */
  if (m === 'tm' || m === 'unit') {
    var rid = b.rates.map(function(r){ return [r.id, (r.label || 'rate') + (r.unit ? ' / ' + r.unit : '')]; });
    h += '<h3>' + (m === 'unit' ? 'Unit prices' : 'Rates') + '</h3><div class="mut">Only rates you type (from the contract) — no rate is ever filled in for you.</div><div class="tw"><table><thead><tr><th>' + (m === 'unit' ? 'Item' : 'Labor / material') + '</th><th>Unit</th><th class="n">Rate</th><th></th></tr></thead><tbody>' +
      b.rates.map(function(r, i){ return '<tr data-bmrate="' + i + '"><td><input data-bmr="label" value="' + esc(r.label) + '" style="min-width:140px"></td><td><input class="p" data-bmr="unit" value="' + esc(r.unit) + '" placeholder="hr / sf / ea"></td><td class="n"><input class="n" data-bmr="rate" inputmode="decimal" placeholder="enter value" value="' + (r.rate == null ? '' : esc(r.rate)) + '"></td><td><button type="button" class="b sm" data-bmk="delrate" data-i="' + i + '">✕</button></td></tr>'; }).join('') +
      '</tbody></table></div><div class="row"><button type="button" class="b sm" data-bmk="addrate">+ Rate</button></div>' +
      '<h3>' + (m === 'unit' ? 'Installed quantities' : 'Hours / materials') + '</h3><div class="tw"><table><thead><tr><th>Date</th><th>What</th><th>Rate</th><th class="n">Qty</th><th>Approved</th><th></th></tr></thead><tbody>' +
      b.records.map(function(x, i){ return '<tr data-bmrec="' + i + '"><td>' + (x.billedOn ? esc(x.date) : '<input type="date" data-bmc="date" value="' + esc(x.date) + '">') + '</td><td>' + (x.billedOn ? esc(x.desc) : '<input data-bmc="desc" value="' + esc(x.desc) + '" style="min-width:140px">') + '</td><td>' + (x.billedOn ? esc(x.rateId) : sel('rateId', [['', '— pick —']].concat(rid), x.rateId, 'data-bmc="rateId"')) + '</td><td class="n">' + (x.billedOn ? esc(x.qty) : '<input class="p" data-bmc="qty" inputmode="decimal" value="' + (x.qty || '') + '">') + '</td><td>' + (x.billedOn ? 'billed ' + esc(s(x.billedOn).slice(0, 10)) : '<label><input type="checkbox" data-bmc="approved"' + (x.approved ? ' checked' : '') + '>' + (x.approvedBy ? ' ' + esc(x.approvedBy) : '') + '</label>') + '</td><td>' + (x.billedOn ? '' : '<button type="button" class="b sm" data-bmk="delrec" data-i="' + i + '">✕</button>') + '</td></tr>'; }).join('') +
      '</tbody></table></div><div class="row"><button type="button" class="b sm" data-bmk="addrec">+ Record</button><span class="mut">Only approved records bill.</span></div>';
  }
  if (m === 'costplus') {
    var cpb = C.costPlusBill(Object.assign({}, p, { billing: b }), X);
    h += '<h3>Cost-plus</h3><div class="row"><label>Fee <input class="p" data-bm="feePct" inputmode="decimal" placeholder="enter %" value="' + (b.costPlus.feePct == null ? '' : esc(b.costPlus.feePct)) + '">% of cost (from the contract)</label></div>' +
      '<div class="mut">Costs not billed yet: ' + money(cpb.cost) + ' (' + cpb.lines.length + ' approved expenses / sub bills / entered costs). Staff only — the customer sees the bill total.</div>';
  }
  /* change orders */
  if (cs.length) {
    h += '<h3>Change orders</h3><div class="tw"><table><thead><tr><th>Change order</th><th class="n">Amount</th><th>Billed</th><th>Work</th></tr></thead><tbody>' + cs.map(function(c){
      var k = s(c.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50), done = C.coDone(c);
      return '<tr><td>' + esc(('#' + s(c.coNum || c.number || c.num || '')).replace(/^#$/, '') + ' ' + s(c.desc || c.title).slice(0, 70)) + '</td><td class="n">' + money(c.amt != null ? c.amt : c.amount != null ? c.amount : c.total) + '</td><td>' + sel('co:' + k, Object.keys(C.CO_WAYS).map(function(w){ return [w, C.CO_WAYS[w]]; }), b.co[k] || 'same') + '</td><td>' + (done ? '✓ done' : '<span class="chip w">not done</span>') + '</td></tr>'; }).join('') + '</tbody></table></div><div class="mut">A change order\'s own bill waits until its work is done (CO work done, or its progress at 100 % + the 1-day grace).</div>';
  }
  h += '<div class="row" style="margin-top:12px"><button type="button" class="b pri" data-bmk="save">Save billing setup</button><button type="button" class="b" data-bmk="read">📄 Read billing terms from a contract file</button><span class="mut" data-bm-msg>' + esc(UI.msg) + '</span></div>';
  h += '<div data-bm-read class="hide"></div>';
  /* bills due now */
  h += '<h3>Bills</h3>';
  if (!p.billing) h += '<div class="mut">Save the setup first — then the bills due show here.</div>';
  else {
    var due = C.due(p, X);
    due.forEach(function(bl, i){ h += '<div class="due"><div class="t"><b>' + esc(bl.label) + ': ' + money(bl.amount) + '</b><div class="mut">' + esc(bl.why) + (bl.retainage ? ' · retainage ' + money(bl.retainage) : '') + (bl.depositCredit ? ' · deposit credit ' + money(bl.depositCredit) : '') + '</div></div><button type="button" class="b ok" data-bmk="draft" data-i="' + i + '">Make draft → ✅ Approvals</button></div>'; });
    due.waiting.forEach(function(w){ h += '<div class="due" style="border-left-color:#cbd5e1"><div class="t"><b>' + esc(w.label) + '</b> <span class="chip w">waiting</span><div class="mut">' + esc(w.why) + '</div></div></div>'; });
    if (m === 'progress') h += '<div class="row"><label>Progress bill at <input class="p" data-bm="progPct" inputmode="decimal" value="' + esc(num(p.pct)) + '">% complete</label><button type="button" class="b ok" data-bmk="prog">Make progress bill → ✅ Approvals</button></div>';
    if (m === 'tm' || m === 'unit') h += '<div class="row"><button type="button" class="b ok" data-bmk="recbill">Bill approved records → ✅ Approvals</button></div>';
    if (m === 'costplus') h += '<div class="row"><button type="button" class="b ok" data-bmk="cpbill">Bill costs + fee → ✅ Approvals</button></div>';
    if (pa && C.usesPayApps(b)) h += '<div class="mut">Pay apps are made in 🏗 Pay apps; once approved, the pay app IS the invoice.</div>';
    if (!due.length && !due.waiting.length && !/progress|tm|unit|costplus|sov|aia/.test(m)) h += '<div class="mut">Nothing due right now.</div>';
  }
  /* payments in */
  h += '<h3>Bills &amp; payments</h3><div class="sum"><div><b>' + money(sm.contractToDate) + '</b><span>Contract to date</span></div><div><b>' + money(sm.billed) + '</b><span>Billed</span></div><div><b>' + money(sm.paid) + '</b><span>Paid</span></div><div><b>' + money(sm.balance) + '</b><span>Open balance</span></div><div><b>' + money(sm.retainageHeld) + '</b><span>Retainage held</span></div>' + (sm.depositCreditLeft ? '<div><b>' + money(sm.depositCreditLeft) + '</b><span>Deposit credit left</span></div>' : '') + '</div>';
  if (sm.bills.length) {
    h += '<div class="tw"><table><thead><tr><th>Bill</th><th>Due</th><th class="n">Amount</th><th class="n">Paid</th><th class="n">Open</th><th class="n">Retainage</th></tr></thead><tbody>' +
      sm.bills.map(function(x){ return '<tr><td>' + esc(x.title || x.number) + ' <span class="mut">' + esc(x.number) + (/^(draft|pm_review)$/i.test(x.status) ? ' · draft' : '') + '</span></td><td>' + esc(x.due || (x.pwp ? 'when owner pays' : '—')) + '</td><td class="n">' + money(x.amount) + '</td><td class="n">' + money(x.paid) + '</td><td class="n">' + money(x.balance) + '</td><td class="n">' + (x.retainage ? money(x.retainage) : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    var open = sm.bills.filter(function(x){ return x.balance > 0.004 && !/^(draft|pm_review)$/i.test(x.status); });
    h += '<div class="row" data-bm-pay="1"><b>Record a payment</b>' + (open.length ? sel('payInv', open.map(function(x){ return [x.id, (x.title || x.number) + ' — ' + money(x.balance) + ' open']; }), open[0].id) +
      '<input class="n" data-bm="payAmt" inputmode="decimal" placeholder="amount"><input type="date" data-bm="payDate" value="' + today() + '">' + sel('payMethod', [['check', 'Check'], ['ach', 'ACH / bank'], ['card', 'Card'], ['cash', 'Cash'], ['other', 'Other']], 'check') + '<input data-bm="payRef" placeholder="check # / ref" style="width:120px"><button type="button" class="b ok" data-bmk="pay">Save payment</button><span class="mut">part payments are fine — several per bill</span>' : '<span class="mut">no open bills</span>') + '</div>';
  }
  o.querySelector('[data-bm-body]').innerHTML = h;
}
function val(k){ var el = D.querySelector('#gcbm [data-bm="' + k + '"]'); if (!el) return null; return el.type === 'checkbox' ? !!el.checked : el.value; }
function readForm(){
  var b = UI.b; if (!b) return;
  var v;
  if ((v = val('method')) != null) b.method = v;
  if ((v = val('depOn')) != null) b.deposit.on = v; if ((v = val('depType')) != null) b.deposit.type = v; if ((v = val('depV')) != null) b.deposit.v = num(v);
  if ((v = val('retWork')) != null) b.retainage.work = num(v); if ((v = val('retStored')) != null) b.retainage.stored = s(v) === '' ? null : num(v);
  if ((v = val('redOn')) != null) b.retainage.reduce.on = v; if ((v = val('redTo')) != null) b.retainage.reduce.to = num(v);
  if ((v = val('termsKind')) != null) b.terms.kind = v; if ((v = val('termsDays')) != null) b.terms.days = num(v);
  if ((v = val('cutoffDay')) != null) b.cutoffDay = s(v) === '' ? null : num(v); if ((v = val('remindDays')) != null) b.remindDays = num(v);
  if ((v = val('aiaRequired')) != null) b.aiaRequired = v; if ((v = val('sovRequired')) != null) b.sovRequired = v;
  if ((v = val('feePct')) != null) b.costPlus.feePct = s(v) === '' ? null : num(v);
  Array.prototype.forEach.call(D.querySelectorAll('#gcbm tr[data-bmdraw]'), function(tr){ var d = b.draws[+tr.getAttribute('data-bmdraw')]; if (!d) return; Array.prototype.forEach.call(tr.querySelectorAll('[data-bmd]'), function(el){ var k = el.getAttribute('data-bmd'); d[k] = /^(v|at)$/.test(k) ? num(el.value) : el.value; }); });
  Array.prototype.forEach.call(D.querySelectorAll('#gcbm tr[data-bmrate]'), function(tr){ var r = b.rates[+tr.getAttribute('data-bmrate')]; if (!r) return; Array.prototype.forEach.call(tr.querySelectorAll('[data-bmr]'), function(el){ var k = el.getAttribute('data-bmr'); r[k] = k === 'rate' ? (s(el.value) === '' ? null : num(el.value)) : el.value; }); });
  Array.prototype.forEach.call(D.querySelectorAll('#gcbm tr[data-bmrec]'), function(tr){ var x = b.records[+tr.getAttribute('data-bmrec')]; if (!x || x.billedOn) return; Array.prototype.forEach.call(tr.querySelectorAll('[data-bmc]'), function(el){ var k = el.getAttribute('data-bmc'); if (k === 'approved') { if (el.checked && !x.approved) x.approvedBy = me(); x.approved = el.checked; } else x[k] = k === 'qty' ? num(el.value) : el.value; }); });
  Array.prototype.forEach.call(D.querySelectorAll('#gcbm select[data-bm^="co:"]'), function(el){ b.co[el.getAttribute('data-bm').slice(3)] = el.value; });
}
function saveSetup(extra){
  readForm();
  var p = proj(UI.pid); if (!p) return Promise.resolve(false);
  var b = C.clean(UI.b); b.setAt = nowIso(); b.setBy = me(); if (p.billing && p.billing.seen100At) b.seen100At = p.billing.seen100At; if (p.billing && p.billing.source) b.source = p.billing.source;
  Object.assign(b, extra || {});
  var patch = { billing: b, retainagePct: b.retainage.work };
  if (C.usesPayApps(b)) { patch.payAppFormat = b.method === 'sov' ? 'standard' : 'aia'; patch.payAppFormatAt = nowIso(); }
  /* patch PAYAPPINV: the way picked here is the way the job bills (a job that had pay applications or a schedule of values goes back to its payment schedule) */
  var had = arr(p.sov).length || arr(p.payApps).some(function(a){ return !a.removed; });
  if (C.usesPayApps(b)) { if (payOk(p) && s(p.billBy) === 'schedule') patch.billBy = 'payapps'; } else if (s(p.billBy) === 'payapps' || (had && !payOk(p))) patch.billBy = 'schedule';
  if (patch.billBy) { patch.billByAt = nowIso(); patch.billByBy = me(); }
  return patchJob(UI.pid, patch, 'billing setup').then(function(ok){ UI.b = JSON.parse(JSON.stringify(b)); UI.msg = ok === false ? 'Could not save — reload and try again.' : '✅ Saved ' + new Date().toLocaleTimeString(); paint(); soon(); return ok; }, function(e){ UI.msg = s(e && e.message); paint(); return false; });
}
function onChange(e){
  var t = e.target; if (!t || !t.getAttribute) return;
  var k = t.getAttribute('data-bm'), kd = t.getAttribute('data-bmd');
  if (k === 'method' || k === 'termsKind' || kd === 'trigger' || (k && k.indexOf('co:') === 0)) { readForm(); paint(); }
}
function onClick(e){
  var o = D.getElementById('gcbm'); if (e.target === o) { close(); return; }
  var bt = e.target && e.target.closest ? e.target.closest('[data-bmk]') : null; if (!bt) return;
  var k = bt.getAttribute('data-bmk'), i = +bt.getAttribute('data-i'), pid = UI.pid, p = proj(pid), b = UI.b;
  if (k === 'close') return close();
  if (k === 'save') return saveSetup();
  if (k === 'payapps') { readForm(); return saveSetup().then(function(){ close(); try { if (W._gcA8 && W._gcA8.payApp) W._gcA8.payApp.open(pid); } catch (x) { warn(x); } }); }
  if (k === 'adddraw') { readForm(); b.draws.push({ id: 'bd' + Date.now().toString(36), name: '', trigger: 'pct', at: 50, type: 'pct', v: 0 }); return paint(); }
  if (k === 'deldraw') { readForm(); b.draws.splice(i, 1); return paint(); }
  if (k === 'reach') { readForm(); if (b.draws[i]) { b.draws[i].reachedAt = nowIso(); b.draws[i].reachedBy = me(); } return saveSetup(); }
  if (k === 'addrate') { readForm(); b.rates.push({ id: 'rt' + Date.now().toString(36), label: '', unit: '', rate: null }); return paint(); }
  if (k === 'delrate') { readForm(); b.rates.splice(i, 1); return paint(); }
  if (k === 'addrec') { readForm(); b.records.push({ id: 'rc' + Date.now().toString(36), date: today(), desc: '', rateId: (b.rates[0] || {}).id || '', qty: 0, approved: false }); return paint(); }
  if (k === 'delrec') { readForm(); b.records.splice(i, 1); return paint(); }
  if (k === 'usesug') { var sg = p && p.billingSuggest; if (sg) { readForm(); UI.b = JSON.parse(JSON.stringify(C.merge(UI.b, payOk(p) ? sg.setup : C.noPayApps(sg).setup))); UI.msg = 'Filled from ' + (sg.file || 'the paper') + ' — check, then Save.'; } return paint(); }
  if (k === 'dismisssug') { return patchJob(pid, { billingSuggest: Object.assign({}, p.billingSuggest, { dismissedAt: nowIso(), dismissedBy: me() }) }, 'billing suggestion dismissed').then(paint, paint); }
  if (k === 'release') return releaseBill(pid).then(paint);
  if (k === 'formoff') { readForm(); UI.b.customerForm = null; return saveSetup(); }
  if (k === 'formup') return uploadForm(pid);
  if (k === 'read') {
    var box = D.querySelector('#gcbm [data-bm-read]'); if (!box) return;
    var L = docsOf(pid).filter(function(d){ return /pdf|word|doc|text/i.test(s(d.type) + ' ' + s(d.name)); });
    box.className = ''; box.innerHTML = L.length ? '<div class="row"><b>Which file?</b>' + L.slice(0, 40).map(function(d){ return '<button type="button" class="b sm" data-bmk="readdoc" data-doc="' + esc(d.id) + '">' + esc(s(d.name).slice(0, 60)) + '</button>'; }).join('') + '</div>' : '<div class="mut">No PDF / Word files on this job yet — upload the contract to the job\'s files first.</div>';
    return;
  }
  if (k === 'readdoc') return readFromDoc(pid, bt.getAttribute('data-doc')).then(paint);
  if (!p || !p.billing) { toast('Save the billing setup first.'); return; }
  if (k === 'draft') { var L2 = C.due(p, ctx(pid)), bl = L2[i]; if (!bl) return paint(); bt.disabled = true; return makeDraft(pid, bl, me()).then(function(inv){ toast(inv ? bl.label + ' ' + money(bl.amount) + ' drafted — it waits on ✅ Approvals.' : 'Already drafted.'); paint(); }); }
  if (k === 'prog') {
    var pb = C.progressBill(p, ctx(pid), num(val('progPct')));
    if (pb.error) { toast(pb.error, true); if (pb.need === 'seen' && !p.billing.seen100At) patchJob(pid, { billing: Object.assign({}, p.billing, { seen100At: nowIso() }) }, 'billing: 100 % seen').catch(warn); return; }
    bt.disabled = true; return makeDraft(pid, pb, me()).then(function(inv){ toast(inv ? 'Progress bill ' + money(pb.amount) + ' drafted — it waits on ✅ Approvals.' : 'Already drafted.'); paint(); });
  }
  if (k === 'recbill') {
    readForm(); var rb = C.recordsBill(Object.assign({}, p, { billing: C.clean(UI.b) }), ctx(pid));
    if (rb.noRate.length) toast(rb.noRate.length + ' approved record(s) have no rate — enter the rate (they are not billed).', true);
    if (!(rb.gross > 0)) { toast('No approved, unbilled records with a rate.'); return; }
    var bill = Object.assign({}, rb, { amount: rb.gross, retainage: 0, depositCredit: 0, why: rb.lines.length + ' approved records' });
    var rs = C.retainageSplit(C.clean(UI.b), rb.gross, 0, 0); bill.retainage = rs.total; bill.amount = r2(rb.gross - rs.total);
    return makeDraft(pid, bill, me()).then(function(inv){ if (!inv) return; var ids = {}; rb.lines.forEach(function(l){ ids[l.id] = 1; }); UI.b.records.forEach(function(x){ if (ids[x.id]) x.billedOn = inv.id; }); toast('Bill ' + money(bill.amount) + ' drafted — it waits on ✅ Approvals.'); return saveSetup(); });
  }
  if (k === 'cpbill') {
    readForm(); var cb = C.costPlusBill(Object.assign({}, p, { billing: C.clean(UI.b) }), ctx(pid));
    if (cb.needFee) { toast('Enter the fee % from the contract first.', true); return; }
    if (!(cb.gross > 0)) { toast('No approved, unbilled costs.'); return; }
    var rs2 = C.retainageSplit(C.clean(UI.b), cb.gross, 0, 0);
    return makeDraft(pid, Object.assign({}, cb, { amount: r2(cb.gross - rs2.total), retainage: rs2.total, depositCredit: 0, costLines: cb.lines.map(function(l){ return { id: l.id, src: l.src, amt: l.amt }; }), why: 'cost ' + money(cb.cost) + ' + fee ' + cb.feePct + '% ' + money(cb.fee) }), me())
      .then(function(inv){ if (inv) toast('Cost-plus bill drafted — it waits on ✅ Approvals.'); paint(); });
  }
  if (k === 'pay') {
    var invId = val('payInv'); bt.disabled = true;
    return recordPayment(invId, { amount: num(val('payAmt')), date: val('payDate'), method: val('payMethod'), ref: val('payRef') }).then(function(r){
      if (r.error) { toast(r.error, true); bt.disabled = false; return; }
      toast(r.full ? '✅ Paid in full.' : '✅ Payment saved — ' + money(r.balance) + ' still open.'); later(paint, 300);
    });
  }
}
function uploadForm(pid){
  if (typeof W._gcStoreFile !== 'function') { toast('Uploading is not ready yet — reload the CRM.'); return; }
  var inp = D.createElement('input'); inp.type = 'file'; inp.accept = '.pdf,.xls,.xlsx,.doc,.docx'; inp.style.display = 'none';
  inp.onchange = function(){
    var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
    toast('Uploading ' + f.name + '…');
    Promise.resolve(W._gcStoreFile(f, { kind: 'doc', pid: pid, name: f.name })).then(function(meta){
      if (!meta || !meta.ref) throw new Error('the file store did not answer');
      var now = nowIso(), rec = { id: 'bmform_' + Date.now().toString(36), pid: pid, name: f.name, cat: 'Pay Applications', type: f.type || '', size: meta.size || f.size, ref: meta.ref, hash: meta.hash || '', uploaded: now.slice(0, 10), uploadedAt: now, by: me(), portalShare: false, internal: true, source: 'billing', kind: 'customer_payapp_form', savedAt: now, updatedAt: now };
      var add = W._gcAut && W._gcAut.addJobDoc ? Promise.resolve(W._gcAut.addJobDoc(rec)) : Promise.resolve(false);
      return add.then(function(){ readForm(); UI.b.customerForm = { docId: rec.id, name: f.name, ref: meta.ref }; return saveSetup(); });
    }).catch(function(e){ toast('Could not upload ' + f.name + ' (' + s(e && e.message) + ').', true); });
  };
  D.body.appendChild(inp); inp.click();
}

/* ── the job's money tiles: + Billing (the same numbers as the portal) ── */
function wrapTiles(){
  var f = W._gcJobMoneyTiles; if (typeof f !== 'function') return false; if (f.__gcBM) return true;
  var w = function(j, kt, ue, u, canSee){
    var t = f.apply(this, arguments);
    try {
      if (j && j.id && Array.isArray(t) && (j.billing || arr(j.payApps).length) && !t.some(function(x){ return x && x.l === 'Billed / paid'; })) {
        var sm = C.summary(j, invs(), { cos: cosOf(j.id) });
        t.push({ l: 'Billed / paid', v: money(sm.billed) + ' / ' + money(sm.paid), h: sm.methodLabel + ' · open ' + money(sm.balance) + (sm.retainageHeld ? ' · retainage held ' + money(sm.retainageHeld) : '') + ' · ' + sm.terms });
      }
    } catch (e) {}
    return t;
  };
  for (var k in f) { if (k.slice(0, 2) === '__') w[k] = f[k]; }
  w.__gcBM = true; W._gcJobMoneyTiles = w; return true;
}

W._gcBillMethods = { core: C, open: open, close: close, sync: sync, makeDraft: makeDraft, recordPayment: recordPayment, releaseBill: releaseBill, suggest: suggest, fromContract: fromContract, readFromDoc: readFromDoc, applyApproved: applyApproved,
  usesPayApps: function(p){ return !!p && C.usesPayApps(C.setupOf(p)); }, summary: function(p){ return C.summary(p, invs(), { cos: cosOf(p && p.id) }); }, moneyRole: moneyRole, state: function(){ return Object.assign({}, RUN); } };
try { W.addEventListener('gc-sync-updated', soon); W.addEventListener('gc-approvals-changed', soon); } catch (e) {}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', soon); else soon();
try { console.log('[GC] 💳 Billing methods (patch BILLMETHODS): job → 🧰 Job tools → 💳 Billing — _gcBillMethods.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
