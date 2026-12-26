/* ============================================================================
   GrayCo — 🧾 GOT A CHECK (patch PAIDCHECKS, owner 12/19)   /paidchecks.js   (loaded after pmcloseout.js: tools/patch_PAIDCHECKS.py)
   Owner: "Have the pm always verify checks and put in the system when they got checks from a customer or if they pay online then it
   writes that down for us but any paper check needs to be documented on the job… As of months ago he would just bring his check in
   the office. I need a better way to track."

   1. 🧾 Got a check — on the job (the phone job screen and the desktop job page), for the job's PM / APM and Admins (by role and job
      assignment, never by name). Amount, check number, check date, payer (the customer filled in), which invoice (the oldest open one
      first), a photo of the check (optional since 12/23, owner: "its not required to send photo of the check when they write down a check") and a note. Save:
        · the payment goes on the invoice — the same store "💵 Record payment" uses (idb / gc_kv invoicePayments + the invoice's own
          payments, amountPaid, status paid / partial), method "check", status "received by <PM> — not deposited yet";
        · the photo goes into the job's files (window._gcStoreFile — the CRM's own file store, the same bucket; a 📂 Invoices document);
        · the job's timeline gets "🧾 Check #… received by … on …";
        · the paid-in-full rule runs at once (pmcloseout.js paidRule): a full payment makes the job Completed, no tap needed.
      A role that does not see money still types the amount; the form shows only what that person types (no balances, no totals).
   2. 🏦 Checks to deposit — the office / admins (money roles), on the 💵 Payments page (under its heading): each check received and not deposited yet,
      who has it, how many days held (amber after 2 days) and ✅ Deposited (the date). Nothing is texted; no home-screen flag.
   3. The job's money panel ("💵 Payments on this job", phone and desktop): "🧾 Check #… received by … on …, deposited on …",
      "💳 Paid online …" for the customer portal's own payments (booked by the CRM, no PM action), other recorded payments, and
      "✅ Paid in full … — Completed" once the rule closed the job.
   No pop-up dialogs, no timers that reach the cloud, nothing sent to a customer.   Console: _gcPaidChecks
   ============================================================================ */
(function (W, D) {
'use strict';
if (W._gcPaidChecks) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ var x = r2(v); return (x < 0 ? '−' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ try { var c = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); if (/^\d{4}-\d{2}-\d{2}$/.test(c)) return c; } catch (e) {} return nowIso().slice(0, 10); }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function daysBetween(a, b){ var x = Date.parse(d10(a) + 'T12:00:00Z'), y = Date.parse(d10(b) + 'T12:00:00Z'); return isFinite(x) && isFinite(y) ? Math.round((y - x) / 864e5) : 0; }
function uid(){ return 'CHK-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
function C(){ return W._crm || {}; }
function CORE(){ return W._gcPayReviewCore || null; }

/* ── who is signed in (by role, never by name) ── */
function myEmail(){ try { var e = W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email(); if (e) return low(e); } catch (x) {} try { return low(localStorage.getItem('grayco_user')); } catch (x) { return ''; } }
function me(){
  var e = myEmail(), u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0] || {}, role = low(u.role);
  var admin = false; try { admin = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (x) {}
  var mkt = u.marketing === true || role === 'marketing';
  admin = !mkt && (admin || u.admin === true || /^(admin|administrator|owner)/.test(role));
  var office = !mkt && (u.office === true || /^office/.test(role) || low(u.profile) === 'office');
  var apm = /assistant\s*(project\s*manager|pm)/.test(role) || /(^|[^a-z])apm([^a-z]|$)/.test(role);
  var pm = !apm && (/(^|[^a-z])pm([^a-z]|$)/.test(role) || /project\s*manager/.test(role));
  return { id: s(u.id), name: s(u.name) || e, email: e, role: role, admin: admin, office: office, pm: pm, apm: apm };
}
function seesMoney(){ try { if (typeof W._gcCanSeeMoney === 'function') return !!W._gcCanSeeMoney(); } catch (e) {} return me().admin; }
function hasPerson(v, m){ if (!v) return false; var L = Array.isArray(v) ? v : [v];
  return L.some(function(x){ if (x && typeof x === 'object') x = x.email || x.name || x.id; x = low(x); return !!x && (x === m.email || x === low(m.name) || x === low(m.id)); }); }
function onJob(p, m){ if (!p || !m) return false; var c = CORE();
  if (c && c.isJobPm && c.isJobPm(m, p)) return true;
  return hasPerson(p.apm, m) || hasPerson(p.apmEmail, m) || hasPerson(p.apms, m) || hasPerson(p.apmId, m); }
/* who may log a check on this job: Admins (any job), the job's PM / APM (their own jobs) */
function canLog(p){ var m = me(); return !!p && (m.admin || ((m.pm || m.apm) && onJob(p, m))); }
/* who works the "Checks to deposit" list: the office, admins and the other money roles */
function canDeposit(){ var m = me(); return m.admin || m.office || seesMoney(); }

/* ── the job, its customer invoices, the payments store ── */
function proj(pid){ pid = s(pid); return arr(C().projects).filter(function(x){ return s(x.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }
var VOID = /void|cancel|archiv|delet|declin|reject|written.?off/i, DRAFT = /draft|review|pending approval/i, PAID = /^(paid|paid in full|closed)$/i;
function custInv(i){ var ty = low(i.type); return !i.vendor && !i.sub && !i.subId && (ty === 'client' || ty === 'customer' || ty === 'invoice' || !ty); }
function allInvs(){ var seen = {}, out = []; arr(C().invoices).concat(arr(C().invs)).forEach(function(i){ var k = s(i.id); if (!k || seen[k]) return; seen[k] = 1; out.push(i); }); return out; }
function invAmt(i){ return n2(i.amt != null ? i.amt : i.amount != null ? i.amount : i.total); }
function invsOf(pid){
  return allInvs().filter(function(i){ return s(i.pid || i.projectId || i.jobId) === s(pid) && custInv(i) && !i.archived && !i.deleted && !VOID.test(s(i.status)) && !DRAFT.test(s(i.status)); })
    .sort(function(a, b){ return s(a.date || a.createdAt).localeCompare(s(b.date || b.createdAt)) || s(a.num).localeCompare(s(b.num)); });
}
function invLabel(i){ return 'Invoice ' + (s(i.num || i.number) ? '#' + s(i.num || i.number) : s(i.id)) + (d10(i.date) ? ' · ' + d10(i.date) : ''); }
var PAYS = null, PAYS_AT = 0;
function loadPays(force){
  if (!force && PAYS && Date.now() - PAYS_AT < 4000) return Promise.resolve(PAYS);
  return Promise.resolve(W.idbGet ? W.idbGet('invoicePayments') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    PAYS = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; PAYS_AT = Date.now(); return PAYS; }, function(){ PAYS = PAYS || {}; return PAYS; });
}
function paysOfInv(i){ var seen = {}, out = [];
  arr((PAYS || {})[s(i.id)]).concat(arr(i.payments)).forEach(function(x){ var k = s(x.id) || JSON.stringify(x).slice(0, 60); if (seen[k]) { var o = out.filter(function(y){ return (s(y.id) || '') === k; })[0]; if (o && x.depositedAt && !o.depositedAt) Object.assign(o, x);
    if (o) Object.keys(x).forEach(function(f){ if (o[f] == null || o[f] === '') o[f] = x[f]; });   /* the two copies of one payment: fill what one of them left out (who recorded it, when) */
    return; } seen[k] = 1; out.push(Object.assign({}, x)); });
  return out; }
function isCheck(x){ return low(x.method) === 'check' && !!s(x.receivedBy); }
function isOnline(x){ if (/confirmed by the office/i.test(s(x.method))) return false; return !!s(x.portalPay) || /online|stripe/i.test(s(x.method)); }   /* r294: by the portal's own mark, not the PMT- id (a payment read from a file has one too) */
function whoOf(x){ var n = function(v){ return v && typeof v === 'object' ? s(v.name || v.email) : s(v); }; return n(x.recordedBy) || n(x.by) || n(x.receivedBy); }
function receiptOf(x){ var m = /processor ref\s+(\S+)/i.exec(s(x.note)); return s(x.pi) || (m ? m[1] : ''); }

/* ── saving (the same paths as 💵 Record payment) ── */
function manual(on){ try { W.__GC_MANUAL_SAVE__ = on; } catch (e) {} }
function savePays(map){
  PAYS = map; PAYS_AT = Date.now(); manual(true);
  var p = Promise.resolve(W.idbSet ? W.idbSet('invoicePayments', map) : null).then(function(){ try { if (W._supaUpsert) W._supaUpsert('invoicePayments', map); } catch (e) {} });
  return p.then(function(){ ST.call(W, function(){ manual(false); }, 1500); }, function(){ manual(false); });
}
function setInvs(list){
  manual(true);
  return Promise.resolve(W.idbSet ? W.idbSet('invs', list) : null).then(function(){
    try { if (W._gcHerOwnNow) W._gcHerOwnNow(); if (W._gcApplySync) W._gcApplySync('invs', list); } catch (e) {}
    try { if (W._setInvoices) W._setInvoices(list.slice()); } catch (e) {}
    try { if (W._crm) { W._crm.invoices = list; if (Array.isArray(W._crm.invs)) W._crm.invs = list; } } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('invs', list); } catch (e) {}
    ST.call(W, function(){ manual(false); }, 1500);
  });
}
function invList(){ return Promise.resolve(W.idbGet ? W.idbGet('invs') : null).then(function(v){ var L = Array.isArray(v) && v.length ? v : allInvs(), M = W.GCOneSrc && W.GCOneSrc.inv; if (M && M.mergeLive) L = M.mergeLive((W._crm && W._crm.invoices) || [], L);   /* patch MONEYFLOW: never drops what the disk does not have yet */ return L.map(function(x){ return x; }); }, function(){ return allInvs(); }); }
/* one payment entry on one invoice (both copies), and the invoice's balance / status */
function putPayment(invId, entry, upd){
  return Promise.all([loadPays(true), upd ? invList() : null]).then(function(got){
    var map = got[0], L = arr(map[invId]), hit = false;
    L = L.map(function(x){ if (s(x.id) === s(entry.id)) { hit = true; return Object.assign({}, x, upd || entry); } return x; });
    if (!hit && upd) {
      /* a check kept only on the invoice itself (older saves): copy it over with the change */
      var inv = arr(got[1]).filter(function(i){ return i && s(i.id) === s(invId); })[0];
      var was = inv && arr(inv.payments).filter(function(p){ return p && s(p.id) === s(entry.id); })[0];
      L.push(Object.assign({}, was || entry, upd));
    } else if (!hit) L.push(entry);
    map[invId] = L;
    return savePays(map).then(function(){ return invList(); }).then(function(list){
      var day = d10(entry.date) || today();
      list = list.map(function(i){
        if (!i || s(i.id) !== s(invId)) return i;
        var n = Object.assign({}, i), have = {};
        var merged = L.map(function(p){ have[s(p.id)] = 1; return Object.assign({}, p); });
        arr(i.payments).forEach(function(p){ if (!(p.id && have[s(p.id)])) merged.push(p); });
        n.payments = merged;
        n.amountPaid = r2(merged.reduce(function(t, p){ return t + n2(p.amount != null ? p.amount : p.amt); }, 0));
        var a = invAmt(i), MFx = window.GCOneSrc && window.GCOneSrc.inv;
        if (MFx && MFx.withLedger && !upd && !(PAID.test(s(i.status)))) {   /* patch MONEYFLOW: one writer — earlier money kept only as a total stays, the open balance follows */
          var y = MFx.withLedger(i, L), g = MFx.got(y), b = MFx.balance(y);
          n = Object.assign({}, n, { payments: arr(y.payments).length ? y.payments : n.payments, amountPaid: g, openBalance: b, partialPaid: b > 0 ? g : 0, status: b > 0.005 ? (g > 0 ? 'partial' : i.status) : 'paid', lastPaidDate: day }, b > 0.005 ? {} : { paid: true, paidDate: day });
        } else if (!upd) {
          if (a > 0 && n.amountPaid >= a - 0.005) { n.status = 'paid'; n.paid = true; n.paidDate = day; n.partialPaid = undefined; }
          else if (n.amountPaid > 0 && !PAID.test(s(i.status))) { n.status = 'partial'; n.partialPaid = n.amountPaid; }
          n.lastPaidDate = day;
        }
        n.updatedAt = nowIso(); n.updatedBy = me().name || 'CRM';
        return n;
      });
      return setInvs(list).then(function(){ return list.filter(function(i){ return i && s(i.id) === s(invId); })[0] || null; });
    });
  });
}
/* patch ACCTANS: a check with no invoice — its own, or the last paid one when the contract is all billed (pl: /acctans-core.js payinv.plan), saved the
   same way as every other one */
function makeOwn(entry, pl){
  var v = Object.assign({}, pl.invoice, { updatedBy: me().name || 'CRM' }), row = Object.assign({}, entry, { paymentId: entry.id });
  if (pl.act === 'put') return loadPays(true).then(function(map){ map[v.id] = arr(map[v.id]).concat([Object.assign({}, entry)]); return savePays(map); }).then(invList).then(function(list){
    return setInvs(list.map(function(i){ return i && s(i.id) === s(v.id) ? Object.assign({}, i, W.GCAcctAns.payinv.addTo(i, row) || {}, { updatedAt: v.updatedAt, updatedBy: v.updatedBy }) : i; })); }).then(function(){ return v; });
  v.payments = [row];
  return loadPays(true).then(function(map){ map[v.id] = [Object.assign({}, entry)]; return savePays(map); }).then(invList).then(function(list){ if (!list.some(function(i){ return i && s(i.id) === v.id; })) list = list.concat([v]); return setInvs(list); }).then(function(){ return v; });
}
/* the job's timeline (project.activity — the 📰 Updates feed reads it) */
function jobActivity(pid, text){
  var at = nowIso(), m = me(), add = { id: 'act_' + uid(), type: 'money', text: text, by: m.name || 'CRM', at: at };
  var apply = function(list){ return (list || []).map(function(x){ if (!x || s(x.id) !== s(pid)) return x; return Object.assign({}, x, { activity: arr(x.activity).concat([add]).slice(-200), updatedAt: at }); }); };
  var done = false;
  if (W._setProjects) { try { W._setProjects(function(list){ var u = apply(list); try { if (W._gcApplySync) W._gcApplySync('projects', u); } catch (e) {} done = true; return u; }); } catch (e) {} }
  if (!done) { var u = apply(arr(C().projects)); try { if (W._gcApplySync) W._gcApplySync('projects', u); } catch (e) {} try { if (W._crm) W._crm.projects = u; } catch (e) {} }
  try { var p = proj(pid); if (p) p.activity = arr(p.activity).concat([add]).slice(-200); } catch (e) {}
}
/* the photo → the job's files (the CRM's file store; 📂 Invoices) */
function saveDoc(pid, meta, entry){
  var t = nowIso(), doc = { id: 'chkdoc_' + entry.id, pid: s(pid), name: s(meta.name) || ('Check #' + entry.checkNo + '.jpg'), cat: 'Invoices', kind: 'check', type: s(meta.type) || 'image/jpeg', ref: meta.ref, hash: s(meta.hash),
    size: meta.size || 0, uploaded: today(), uploadedAt: t, by: entry.receivedBy, portalShare: false, source: 'got-a-check', invoiceId: entry.invId, paymentId: entry.id, savedAt: t, updatedAt: t };
  return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(function(all){
    if (!Array.isArray(all)) all = arr(C().projectDocs).slice();
    var next = all.concat([doc]);
    try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (e) {}
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? prev.concat([doc]) : next; }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    manual(true); try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {} ST.call(W, function(){ manual(false); }, 1500);
    return doc;
  });
}

/* ── toast (in-page) ── */
function toast(msg, bad){
  var el = D.getElementById('gc-chk-toast'); if (!el) { el = D.createElement('div'); el.id = 'gc-chk-toast'; D.body.appendChild(el); }
  el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:min(560px,calc(100vw - 32px));z-index:100002;padding:10px 14px;border-radius:10px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.18);'
    + (bad ? 'background:#fffbeb;color:#92400e;border:1px solid #fcd34d;' : 'background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7;');
  el.textContent = msg; el.style.display = 'block'; clearTimeout(el._t); el._t = ST.call(W, function(){ el.style.display = 'none'; }, 6000);
}
function css(){
  if (D.getElementById('gc-chk-css')) return;
  var st = D.createElement('style'); st.id = 'gc-chk-css';
  st.textContent = '#gc-chk-ov{position:fixed;inset:0;z-index:100001;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:16px;box-sizing:border-box;font-family:Inter,-apple-system,system-ui,sans-serif}'
    + '#gc-chk-ov .bx{background:#fff;color:#0f172a;border-radius:14px;width:100%;max-width:520px;padding:18px;box-sizing:border-box;margin-top:8px}'
    + '#gc-chk-ov h3{margin:0 0 2px;font-size:18px}#gc-chk-ov .sub{color:#64748b;font-size:12px;margin-bottom:10px}'
    + '#gc-chk-ov label{display:block;font-size:12px;font-weight:700;color:#334155;margin:9px 0 3px}'
    + '#gc-chk-ov input,#gc-chk-ov select,#gc-chk-ov textarea{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:9px;font-size:15px;background:#fff;color:#0f172a}'
    + '#gc-chk-ov .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}'
    + '#gc-chk-ov .ph{display:flex;align-items:center;gap:10px;border:1px dashed #94a3b8;border-radius:10px;padding:10px;cursor:pointer;color:#334155;font-weight:700;font-size:14px}'
    + '#gc-chk-ov .ph img{width:64px;height:44px;object-fit:cover;border-radius:6px;border:1px solid #e2e8f0}'
    + '#gc-chk-ov .act{display:flex;gap:8px;margin-top:14px}#gc-chk-ov .act button{flex:1;padding:12px;border-radius:10px;border:none;font-weight:800;font-size:15px;cursor:pointer}'
    + '#gc-chk-ov .go{background:#16a34a;color:#fff}#gc-chk-ov .no{background:#e2e8f0;color:#0f172a}#gc-chk-ov .msg{font-size:13px;margin-top:8px;min-height:18px}'
    + '.gc-chk-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;min-height:40px;border:1px solid #15803d;border-radius:10px;background:#f0fdf4;color:#14532d;font:700 13px Inter,Arial,sans-serif;cursor:pointer;margin-left:6px}.gc-chk-btn:hover{background:#dcfce7}#_gcJobDash .gc-chk-btn{margin-left:0;min-height:44px;font-size:14px}'
    + '.gc-chk-far{border-top:1px solid #e2e8f0;margin-top:10px;padding-top:8px;font-size:13px}.gc-chk-far summary{cursor:pointer;font-weight:700;color:#334155}.gc-chk-far ul{list-style:none;margin:6px 0 0;padding:0}.gc-chk-far li{padding:5px 0;border-top:1px solid #f1f5f9;word-break:break-word}'
    + '.gc-chk-panel{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin:10px 0;color:#0f172a;font:13px/1.45 Inter,-apple-system,system-ui,sans-serif;box-sizing:border-box;max-width:100%}'
    + '.gc-chk-panel .hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-weight:800;font-size:14px}'
    + '.gc-chk-panel .btn{padding:9px 12px;border-radius:9px;border:none;background:#16a34a;color:#fff;font-weight:800;font-size:13px;cursor:pointer}'
    + '.gc-chk-panel ul{list-style:none;margin:6px 0 0;padding:0}.gc-chk-panel li{padding:5px 0;border-top:1px solid #f1f5f9;word-break:break-word}'
    + '.gc-chk-panel .amb{background:#fffbeb;color:#92400e}.gc-chk-panel .dep{padding:6px 10px;border-radius:8px;border:1px solid #16a34a;background:#fff;color:#166534;font-weight:800;font-size:12px;cursor:pointer}'
    + '.gc-chk-panel .muted{color:#64748b;font-size:12px}';
  D.head.appendChild(st);
}

/* ── 1. 🧾 Got a check ── */
function open(pid, opts){
  opts = opts || {};
  var p = proj(pid); if (!p) return { ok: false, why: 'job not found' };
  if (!canLog(p)) { toast('🧾 Got a check is for the job’s PM / APM and admins.', true); return { ok: false, refused: true }; }
  css(); var old = D.getElementById('gc-chk-ov'); if (old) old.remove();
  var L = invsOf(pid), openL = L.filter(function(i){ return !PAID.test(s(i.status)); }), money2 = seesMoney();
  var first = (openL[0] || L[0] || {}), full = !!(W._gcAcctAns && W._gcAcctAns.full && W._gcAcctAns.full(pid));
  var opt = openL.map(function(i){ var bal = window.GCOneSrc && window.GCOneSrc.inv.got ? window.GCOneSrc.inv.balance(i) : Math.max(0, invAmt(i) - n2(i.amountPaid));   /* patch MONEYFLOW */
    
    return '<option value="' + esc(i.id) + '"' + (s(i.id) === s(first.id) ? ' selected' : '') + '>' + esc(invLabel(i) + (money2 ? ' · open ' + money(PAID.test(s(i.status)) ? 0 : bal) : '') + (PAID.test(s(i.status)) ? ' · paid' : '')) + '</option>'; }).join('');
  var ov = D.createElement('div'); ov.id = 'gc-chk-ov'; ov.setAttribute('data-chk-form', s(pid));
  ov.innerHTML = '<div class="bx" role="dialog" aria-label="Got a check">'
    + '<h3>🧾 Got a check</h3><div class="sub">' + esc(p.name || 'Job') + '</div>'
    + '<div class="row2"><div><label for="gc-chk-amt">Amount</label><input id="gc-chk-amt" data-chk="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00"></div>'
    + '<div><label for="gc-chk-no">Check number</label><input id="gc-chk-no" data-chk="no" inputmode="numeric" placeholder="e.g. 1042"></div></div>'
    + '<div class="row2"><div><label for="gc-chk-date">Check date</label><input id="gc-chk-date" data-chk="date" type="date" value="' + esc(today()) + '"></div>'
    + '<div><label for="gc-chk-payer">Payer</label><input id="gc-chk-payer" data-chk="payer" value="' + esc(p.client || p.customer || p.customerName || '') + '"></div></div>'
    + '<label for="gc-chk-inv">Which invoice</label>' + (opt ? '<select id="gc-chk-inv" data-chk="inv">' + opt + '<option value="__own">None of these — ' + (full ? 'the contract is all billed' : 'make its own invoice') + '</option></select>' : '<div class="muted" data-chk-noinv="1">No open invoice on this job — ' + (full ? 'the contract is all billed, so the check goes on the last paid invoice.' : 'saving makes one for this check, already paid.') + '</div>')   /* patch ACCTANS */
    + '<label>Photo of the check (optional)</label><label class="ph" data-chk-ph="1"><input data-chk="photo" type="file" accept="image/*" capture="environment" style="display:none"><span data-chk-phtxt="1">📷 Take a photo of the check</span></label>'
    + '<label for="gc-chk-note">Note (optional)</label><textarea id="gc-chk-note" data-chk="note" rows="2" placeholder="e.g. handed to me at the walkthrough"></textarea>'
    + '<div class="act"><button type="button" class="no" data-chk-act="close">Cancel</button><button type="button" class="go" data-chk-act="save">Save check</button></div>'
    + '<div class="msg" data-chk-msg="1"></div>' + soFar(pid) + '</div>';
  D.body.appendChild(ov);
  var ph = ov.querySelector('[data-chk="photo"]');
  ph.addEventListener('change', function(){ var f = ph.files && ph.files[0], t = ov.querySelector('[data-chk-phtxt]'); if (!f || !t) return;
    var im = ov.querySelector('[data-chk-ph] img'); if (!im) { im = D.createElement('img'); im.alt = 'check'; t.parentNode.insertBefore(im, t); }
    try { im.src = URL.createObjectURL(f); } catch (e) {} t.textContent = '✓ ' + (f.name || 'photo') + ' — tap to retake'; });
  ov.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-chk-act]') : null; if (ev.target === ov) { ov.remove(); return; } if (!b) return;
    var a = b.getAttribute('data-chk-act'); if (a === 'close') ov.remove(); else if (a === 'save') save(pid, ov, b); });
  return { ok: true };
}
function save(pid, ov, btn){
  var g = function(k){ var el = ov.querySelector('[data-chk="' + k + '"]'); return el ? el : {}; }, msg = ov.querySelector('[data-chk-msg]');
  var say = function(t, bad){ if (msg) { msg.textContent = t; msg.style.color = bad ? '#b45309' : '#065f46'; } };
  var amt = r2(g('amount').value), no = s(g('no').value), day = d10(g('date').value) || today(), payer = s(g('payer').value), invId = s(g('inv').value), note = s(g('note').value), file = g('photo').files && g('photo').files[0];
  var p = proj(pid); if (!p || !canLog(p)) { say('Only the job’s PM / APM or an admin can log a check here.', true); return; }
  if (!(amt > 0)) { say('Type the amount on the check.', true); return; }
  if (!no) { say('Type the check number.', true); return; }
  if (!invId) { var oi = invsOf(pid).filter(function(i){ return !PAID.test(s(i.status)); })[0]; invId = oi ? s(oi.id) : ''; }
  var ownInv = !invId || invId === '__own';   /* patch ACCTANS (owner 12/24): a payment with no invoice gets its own, already paid by it */
  if (ownInv && !(W.GCAcctAns && W._gcAcctAns)) { say('Still loading — try again in a moment.', true); return; }
  if (file && typeof W._gcStoreFile !== 'function') { say('The photo store is not ready on this device yet — try again in a moment.', true); return; }
  btn.disabled = true; say('Saving…');
  var m = me(), entry = { id: uid(), type: 'Payment', amount: amt, date: day, method: 'check', checkNo: no, payer: payer, note: (note ? note + ' · ' : '') + 'check #' + no + (payer ? ' from ' + payer : ''),
    invId: invId, pid: s(pid), receivedBy: m.name || m.email, receivedByEmail: m.email, receivedById: m.id, receivedAt: nowIso(), receivedOn: today(),
    deposited: false, depositedAt: '', status: 'received by ' + (m.name || m.email) + ' — not deposited yet', recordedBy: m.name || m.email, recordedAt: nowIso() };
  var pl = null; if (ownInv) { var dr = invId ? null : W._gcAcctAns.fits(pid, amt); ownInv = !(dr && dr.id); pl = ownInv ? W._gcAcctAns.plan(entry, pid, { by: entry.receivedBy, own: invId === '__own' }) : null; if (ownInv && !pl) { btn.disabled = false; say('Not saved: the job is not on this device yet. Try again.', true); return; } invId = entry.invId = s(ownInv ? pl.invoice.id : dr.id); }   /* a draft of exactly this amount is used first */
  /* the photo is optional: with none, the check is saved from what was typed */
  Promise.resolve(!file ? null : W._gcStoreFile(file, { name: 'Check #' + no + (payer ? ' — ' + payer : '') + '.' + (/png/i.test(file.type) ? 'png' : 'jpg'), by: m.name }))
    .then(function(meta){ if (!file) return null; if (!meta || !meta.ref) throw new Error('the photo did not save'); entry.photoRef = meta.ref; return saveDoc(pid, meta, entry); })
    .then(function(doc){ if (doc) entry.photoDocId = doc.id; return ownInv ? makeOwn(entry, pl) : putPayment(invId, entry); })
    .then(function(inv){
      jobActivity(pid, '🧾 Check #' + no + ' received by ' + entry.receivedBy + ' on ' + entry.receivedOn + (payer ? ' (from ' + payer + ')' : '') + ' — ' + (ownInv ? W.GCAcctAns.payinv.said(pl) : (inv ? invLabel(inv) : 'invoice') + (inv && PAID.test(s(inv.status)) ? ' now paid' : '')) + '; not deposited yet.');
      try { W.dispatchEvent(new CustomEvent('gc:check-received', { detail: { pid: s(pid), invId: invId, id: entry.id } })); } catch (e) {}
      var rule = W._gcAutoCompletePaidJobs; return Promise.resolve(rule && rule.__pmco ? rule() : null).then(function(r){ return { inv: inv, r: r }; });
    })
    .then(function(x){
      ov.remove();
      var done = x.r && x.r.completed && x.r.completed.length;
      toast('🧾 Check #' + no + ' saved on the job' + (x.inv && PAID.test(s(x.inv.status)) ? ' — invoice paid' : '') + (done ? '; the job is paid in full → Completed.' : '. The office will mark it deposited.'));
      ST.call(W, paintAll, 80);
    }, function(e){ btn.disabled = false; say('Not saved: ' + s(e && e.message || e) + '. Try again.', true); });
}

/* ── 2. 🏦 Checks to deposit (office / admins) ── */
function held(){
  var out = [], seen = {};
  allInvs().forEach(function(i){ paysOfInv(i).forEach(function(x){
    if (!isCheck(x) || x.deposited === true || s(x.depositedAt) || seen[s(x.id)]) return; seen[s(x.id)] = 1;
    var p = proj(i.pid) || {}, rd = d10(x.receivedOn || x.receivedAt || x.date);
    out.push({ id: s(x.id), invId: s(i.id), pid: s(i.pid), job: s(p.name || i.pid), checkNo: s(x.checkNo), payer: s(x.payer), amount: r2(x.amount), receivedBy: s(x.receivedBy), receivedOn: rd, days: rd ? Math.max(0, daysBetween(rd, today())) : 0, photoDocId: s(x.photoDocId), inv: invLabel(i) });
  }); });
  return out.sort(function(a, b){ return b.days - a.days; });
}
function deposit(invId, payId, day){
  if (!canDeposit()) return Promise.resolve({ ok: false, refused: true });
  day = d10(day) || today(); var m = me(), x0 = null;
  allInvs().forEach(function(i){ if (s(i.id) === s(invId)) paysOfInv(i).forEach(function(x){ if (s(x.id) === s(payId)) x0 = x; }); });
  if (!x0) return Promise.resolve({ ok: false, why: 'not found' });
  var upd = Object.assign({}, x0, { deposited: true, depositedAt: day, depositedBy: m.name || m.email, status: 'received by ' + s(x0.receivedBy) + ' — deposited on ' + day });
  return putPayment(invId, upd, upd).then(function(){
    jobActivity(x0.pid || (allInvs().filter(function(i){ return s(i.id) === s(invId); })[0] || {}).pid, '🏦 Check #' + s(x0.checkNo) + ' (received by ' + s(x0.receivedBy) + ' on ' + d10(x0.receivedOn || x0.receivedAt) + ') deposited on ' + day + ' by ' + (m.name || m.email) + '.');
    ST.call(W, paintAll, 60); return { ok: true };
  });
}
function depositsHtml(){
  var L = held();
  var h = '<div class="gc-chk-panel" data-chk-deposits="1"><div class="hd"><span>🏦 Checks to deposit (' + L.length + ')</span><span class="muted">checks the PMs logged on their jobs — amber = held more than 2 days</span></div>';
  if (!L.length) h += '<div class="muted" style="margin-top:4px;">Nothing waiting — every check logged on a job is deposited.</div>';
  else h += '<ul>' + L.map(function(r){ return '<li data-chk-held="' + esc(r.id) + '" data-days="' + r.days + '"' + (r.days > 2 ? ' class="amb"' : '') + ' style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 4px;">'
      + '<span style="flex:1;min-width:200px;"><b>Check #' + esc(r.checkNo) + '</b> · ' + esc(money(r.amount)) + ' · ' + esc(r.job) + (r.payer ? ' · from ' + esc(r.payer) : '') + '<br><span class="muted">' + esc(r.inv) + ' — ' + esc(r.receivedBy) + ' has it since ' + esc(r.receivedOn) + ' · held ' + r.days + ' day' + (r.days === 1 ? '' : 's') + '</span></span>'
      + '<input type="date" data-chk-depday="' + esc(r.id) + '" value="' + esc(today()) + '" style="padding:5px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;">'
      + '<button type="button" class="dep" data-chk-dep="' + esc(r.id) + '" data-inv="' + esc(r.invId) + '">✅ Deposited</button></li>'; }).join('') + '</ul>';
  return h + '</div>';
}
function wireDeposits(box){
  Array.prototype.forEach.call(box.querySelectorAll('[data-chk-dep]'), function(b){ b.onclick = function(ev){ ev.preventDefault(); ev.stopPropagation(); b.disabled = true;
    var id = b.getAttribute('data-chk-dep'), dd = box.querySelector('[data-chk-depday="' + id + '"]');
    deposit(b.getAttribute('data-inv'), id, dd && dd.value).then(function(r){ toast(r && r.ok ? '✅ Marked deposited.' : 'Not saved — try again.', !(r && r.ok)); if (!(r && r.ok)) b.disabled = false; }); }; });
}
function openDeposits(){
  if (!canDeposit()) return { ok: false, refused: true };
  css(); var old = D.getElementById('gc-chk-ov'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gc-chk-ov';
  return loadPays().then(function(){ ov.innerHTML = '<div class="bx">' + depositsHtml() + '<div class="act"><button type="button" class="no" data-chk-act="close">Close</button></div></div>'; D.body.appendChild(ov);
    wireDeposits(ov); ov.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-chk-act]') : null; if (ev.target === ov || b) ov.remove(); }); return { ok: true }; });
}

/* ── 3. the job's money panel / timeline ── */
function timeline(pid){
  var p = proj(pid) || {}, m = me(), money2 = seesMoney(), rows = [];
  invsOf(pid).forEach(function(i){ paysOfInv(i).forEach(function(x){
    var mine = low(x.receivedByEmail) === m.email && !!m.email, amt = money2 || mine ? ' · ' + money(x.amount) : '', d = d10(x.date);
    /* r294 (owner: "record and document all payments"): every row says how it was paid, how much (money roles), the date, who wrote it
       down, and the proof when there is one (the check's photo, the online receipt number, the file it was read from) */
    if (isCheck(x)) rows.push({ k: 'check', at: s(x.receivedAt) || d, t: '🧾 Check #' + s(x.checkNo) + ' received by ' + s(x.receivedBy) + ' on ' + d10(x.receivedOn || x.receivedAt) + (x.depositedAt ? ', deposited on ' + d10(x.depositedAt) : ' — not deposited yet') + amt + ' · ' + invLabel(i)
      + (s(x.photoDocId) || s(x.photoRef) ? ' · 📷 photo of the check in the job\'s files' : '') });
    else if (isOnline(x)) { var rc = receiptOf(x); rows.push({ k: 'online', at: d, t: '💳 Paid online ' + d + ' · ' + (s(x.method) || 'Online') + (money2 ? ' · ' + money(x.amount) : '') + ' · ' + invLabel(i) + ' — recorded by itself (customer portal)' + (rc ? ' · receipt ' + rc : '') }); }
    else { var who = whoOf(x), at2 = d10(x.at || x.recordedAt), pf = x.fromDoc ? s(x.note) : (/confirmed received by/i.test(s(x.note)) ? s(x.note) : '');
      rows.push({ k: 'pay', at: d, t: '💵 Payment recorded ' + d + ' · ' + (s(x.method) || 'method not written down') + (s(x.checkNo) ? ' #' + s(x.checkNo) : '') + (money2 ? ' · ' + money(x.amount) : '') + ' · ' + invLabel(i)
        + (who ? ' · recorded by ' + who + (at2 ? ' on ' + at2 : '') : ' · who recorded it was not written down (older entry)') + (pf ? ' · ' + pf : '') }); }
  }); });
  var c = CORE(), pc = p.pmCloseout || {};
  if (c && c.isDone(p.status) && pc.how === 'paid') rows.push({ k: 'paid', at: s(pc.at) + 'T23:59', t: '✅ Paid in full ' + d10(pc.at) + ' — the job is Completed (no closeout tap needed); the PM’s commission started' });
  return rows.sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); });
}
/* owner 12/22: "Got a check button doesn't need the stuff" — the job page shows only the button; what came in so far opens inside it */
function panelHtml(pid){
  var p = proj(pid); if (!p || !canLog(p)) return '';
  return '<button type="button" class="gc-chk-btn" data-chk-open="' + esc(pid) + '">🧾 Got a check</button>';
}
function soFar(pid){
  var rows = timeline(pid); if (!rows.length) return '';
  return '<details class="gc-chk-far" data-chk-money="' + esc(pid) + '"><summary>Payments so far (' + rows.length + ')</summary><ul data-chk-timeline="1">' + rows.map(function(r){ return '<li data-chk-row="' + r.k + '">' + esc(r.t) + '</li>'; }).join('') + '</ul></details>';
}
function fillPanel(host, pid){
  var h = panelHtml(pid), sig = h; if (host.__sig === sig) return; host.__sig = sig; host.innerHTML = h;
  var b = host.querySelector('[data-chk-open]'); if (b) b.onclick = function(ev){ ev.preventDefault(); ev.stopPropagation(); open(pid); };
}
/* the phone job screen (#_gcJobDash): above "🗂 THIS JOB" */
function mountPhone(){
  var dash = D.getElementById('_gcJobDash'); if (!dash) return;
  var pid = s((W._gcCurrentJob || {}).id); try { pid = pid || sessionStorage.getItem('grayco_openpid') || ''; } catch (e) {}
  if (!pid || !proj(pid)) return;
  var host = dash.querySelector('[data-chk-host]');
  if (host && (host.getAttribute('data-chk-host') !== pid || !host.getClientRects().length)) { host.remove(); host = null; }
  if (!host) {
    host = D.createElement('div'); host.setAttribute('data-chk-host', pid); host.style.cssText = 'margin:10px 0;';
    var hd = null; Array.prototype.some.call(dash.querySelectorAll('div,span,h2,h3,b'), function(e){ var own = Array.prototype.filter.call(e.childNodes, function(n){ return n.nodeType === 3; }).map(function(n){ return n.nodeValue; }).join('');
      if (/^\W*this job\s*$/i.test(own) && e.getClientRects().length) { hd = e; return true; } return false; });   /* the heading may be upper-cased by CSS */
    if (hd && hd.parentNode) hd.parentNode.insertBefore(host, hd);
    else { var sc = Array.prototype.filter.call(dash.querySelectorAll('div'), function(e){ var o = getComputedStyle(e).overflowY; return (o === 'auto' || o === 'scroll') && e.getClientRects().length && e.clientHeight > 100; })[0];
      if (!sc) sc = Array.prototype.filter.call(dash.querySelectorAll('[data-gcfp]'), function(e){ return e.getClientRects().length; })[0] || dash;
      sc.appendChild(host); }
  }
  fillPanel(host, pid);
}
/* the desktop job page: with the header buttons, right after ✏️ Edit Project */
function deskPid(){
  var h1 = D.querySelector('main h1'), nm = h1 ? s(h1.textContent) : '', hit = null;
  if (nm) arr(C().projects).some(function(p){ if (s(p.name) && (nm === s(p.name) || nm.indexOf(s(p.name)) === 0)) { hit = p; return true; } return false; });
  if (hit) return s(hit.id);
  var cj = W._gcCurrentJob; return cj && cj.id && nm.indexOf(s(cj.name)) >= 0 ? s(cj.id) : '';
}
function mountDesk(){
  if (D.getElementById('_gcJobDash')) return;
  var main = D.querySelector('main'); if (!main) return;
  var edit = Array.prototype.filter.call(main.querySelectorAll('button'), function(b){ return /Edit Project/.test(b.textContent || '') && b.getClientRects().length; })[0];
  var host = main.querySelector('[data-chk-desk]');
  if (!edit) { if (host) host.remove(); return; }
  var pid = deskPid(); if (!pid) return;
  if (host && host.getAttribute('data-chk-desk') !== pid) { host.remove(); host = null; }
  if (!host) {
    host = D.createElement('div'); host.setAttribute('data-chk-desk', pid);
    host.style.cssText = 'display:inline-flex;align-items:stretch;';
    try { edit.parentNode.insertBefore(host, edit.nextSibling); } catch (e) { return; }
  }
  fillPanel(host, pid);
}
/* the 💵 Payments page (the office's money page: "+ Record Payment") → Checks to deposit on top */
function mountPayments(){
  var main = D.querySelector('main'), host = main ? main.querySelector('[data-chk-office]') : null;
  var hd = main ? Array.prototype.filter.call(main.querySelectorAll('h1,h2'), function(h){ return /^(💵\s*)?Payments\b/.test(s(h.textContent)) && h.getClientRects().length; })[0] : null;
  if (!hd || !canDeposit() || D.querySelector('[data-chk-desk]')) { if (host) host.remove(); return; }
  if (!host) { host = D.createElement('div'); host.setAttribute('data-chk-office', '1'); var row = hd.parentElement && hd.parentElement !== main ? hd.parentElement : hd; try { row.parentNode.insertBefore(host, row.nextSibling); } catch (e) { return; } }
  var h = depositsHtml(); if (host.__sig === h) return; host.__sig = h; host.innerHTML = h; wireDeposits(host);
}
function paintAll(){ css(); loadPays().then(function(){ try { mountPhone(); } catch (e) {} try { mountDesk(); } catch (e) {} try { mountPayments(); } catch (e) {} }); }
var pend = false;
try { new MutationObserver(function(muts){
  if (pend) return; if (muts.every(function(m){ var t = m.target; return t && t.closest && t.closest('.gc-chk-panel,[data-chk-desk],[data-chk-host],#gc-chk-ov,#gc-chk-toast'); })) return;
  pend = true; ST.call(W, function(){ pend = false; paintAll(); }, 300); }).observe(D.body || D.documentElement, { childList: true, subtree: true }); } catch (e) {}
/* patch CHKSTAY (12/26): after typing, the page's shared watcher (above) waits until the person is quiet, up to 45 seconds. The phone job
   screen redraws its boxes in that time, and the button was gone until then. So the browser's own watcher looks after this one screen. */
var dashOn = null, dashT = 0;
function dashLook(){ if (dashT) return; dashT = ST.call(W, function(){ dashT = 0; try { dashWatch(); var d = D.getElementById('_gcJobDash'); if (d && !d.querySelector('[data-chk-host]')) { css(); mountPhone(); } } catch (e) { try { console.warn('[GC] Got a check button', e); } catch (x) {} } }, 150); }
function ownWatch(el, opts){ var MO = W.MutationObserver, g = new MO(function(){}), N = g._n && g._n.constructor; new (typeof N === 'function' ? N : MO)(dashLook).observe(el, opts); }
function dashWatch(){ var d = D.getElementById('_gcJobDash'); if (d && d !== dashOn) { dashOn = d; ownWatch(d, { childList: true, subtree: true }); } }
try { ownWatch(D.body || D.documentElement, { childList: true }); dashLook(); } catch (e) {}
try { W.addEventListener('gc-sync-updated', function(){ PAYS_AT = 0; paintAll(); }); W.addEventListener('gc:portal-paid', function(){ PAYS_AT = 0; paintAll(); }); } catch (e) {}

W._gcPaidChecks = { open: open, held: held, deposit: deposit, openDeposits: openDeposits, timeline: timeline, panelHtml: panelHtml, canLog: canLog, canDeposit: canDeposit, me: me, paint: paintAll, _pays: function(){ return PAYS; } };
try { console.log('[GC] 🧾 Got a check: PMs log paper checks on the job (photo + number), the office deposits them (patch PAIDCHECKS)'); } catch (e) {}
})(window, document);
