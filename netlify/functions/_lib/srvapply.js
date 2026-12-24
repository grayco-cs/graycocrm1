/* netlify/functions/_lib/srvapply.js — patch SRVJOBS round 2: an APPROVED record change, applied by the CRM page through its own
   save path (never written by the server into the big record lists, which an open CRM pushes whole — a server write there could
   be overwritten by the next push).

   1. A server job (srvjobs.js) puts a card on ✅ Approvals: kind draw_draft (a proposed draw invoice; the PM approves) or
      record_fix (mark an invoice paid on an amount match, put an expense / invoice on the job its PO names, archive a duplicate
      or $0 sub invoice). Nothing changes until a person approves.
   2. Approved (portal.js aqSend0 → onApproved): the change goes on gc_kv "gc_srv_apply" as { id, card, op, target, pid, data,
      status: 'approved', approvedBy, approvedAt }. Nothing is sent to anyone.
   3. The CRM page receives the waiting changes with the automations GET it already makes every minute (no new timer), CLAIMS one
      (op apply_claim — a lock: one computer at a time, a claim older than 5 minutes may be taken over), applies it with the page's
      own setters (_setInvoices / _setExpenses: merged by id, stamped updatedAt) and reports done (op apply_done).
      Every op is idempotent (the draw invoice has a fixed id; "paid" / "archived" / "on job X" applied twice is the same).
   Ops: create_invoice { invoice }, mark_paid { invoiceId, paymentId }, set_expense_job { expenseId, pid }, set_invoice_job
   { invoiceId, pid }, archive_invoice { invoiceId, why } — archive only, never a delete; sched_from_template { pid, tpl, start } (patch ESTREVIEW:
   the job type's schedule template → the job's schedule, after the PM approved the card _lib/estkickoff.js made at signing). */
'use strict';
const KEY = 'gc_srv_apply';
const OPS = ['create_invoice', 'mark_paid', 'set_expense_job', 'set_invoice_job', 'archive_invoice', 'post_expense', 'escalate_expense', 'sched_from_template', 'set_billing',   /* round 3: expense 5-day rules; patch ESTREVIEW: the signed job's draft schedule */   /* patch BILLMETHODS: set_billing { pid, setup } — a suggested billing setup a person approved (the page: _gcBillMethods.applyApproved) */
  'create_payroll_run',
  'apply_payment', 'own_lead_decide', 'dup_merge'];   /* patch CLOSEOUT2: a payment recorded on its invoice (full or part, with how it matched); a photo job's own-lead review answered */   /* patch NODUPES: merge a duplicate (🔗 Merge on a possible-duplicate card, or an exact copy the nightly sweep found) — the older record kept, the other archived */   /* patch PAYREVIEW: the server's payroll draft, approved → a payroll computer saves it as the approved run (data holds only its id) */
const CLAIM_MS = 5 * 60e3;
function s(v){ return v == null ? '' : String(v).trim(); }

function core(){ return require('../portal.js')._core; }
const D = { update: function(key, fn){ return core().kvListUpdate(key, fn); }, read: function(key){ return core().kvListRead(key); }, now: function(){ return Date.now(); } };

/* the card was approved at its last step */
async function onApproved(item, now){
  const a = (item && item.meta && item.meta.apply) || {};
  if (OPS.indexOf(s(a.op)) < 0) return { ok: false, error: 'Nothing to apply on this card.' };
  const iso = s(now) || new Date(D.now()).toISOString();
  const last = (item.approvals || []).slice(-1)[0] || {};
  const rec = { id: 'apply_' + s(item.id), card: s(item.id), op: s(a.op), target: s(a.target), pid: s(a.pid || item.jobId), data: a.data || {},
    status: 'approved', approvedBy: s(last.by || last.name || last.email), approvedAt: iso, createdAt: iso,
    approvedEmail: last.auto === true || /^auto$/i.test(s(last.role)) ? '' : s(last.email).toLowerCase() };   /* patch INVRULE: a person's OK on an invoice card is also the send (invsend.js) */
  const has = function(l){ return l.some(function(x){ return s(x.id) === rec.id; }); };
  const r = await D.update(KEY, function(l){ return has(l) ? null : { list: l.concat([rec]).slice(-500), check: has }; });
  if (!r || !r.ok) return { ok: false, error: 'Could not record the approved change — try again.' };
  return { ok: true, applied: 'queued', sent: false, note: 'Approved — the CRM applies it on its next sync.' };
}
/* the waiting ones, for the page */
async function pending(){
  const cur = await D.read(KEY); const now = D.now();
  return (cur ? cur.list : []).filter(function(x){ return x.status === 'approved' || (x.status === 'claimed' && now - (Date.parse(x.claimedAt) || 0) > CLAIM_MS); }).slice(0, 25);
}
/* the lock: one computer applies a change */
async function claim(id, who){
  let got = null; const now = D.now(), iso = new Date(now).toISOString(), by = s(who && (who.email || who.name));
  const r = await D.update(KEY, function(l){
    const x = l.find(function(y){ return s(y.id) === s(id); });
    if (!x) return null;
    if (!(x.status === 'approved' || (x.status === 'claimed' && now - (Date.parse(x.claimedAt) || 0) > CLAIM_MS))) return null;
    x.status = 'claimed'; x.claimedBy = by; x.claimedAt = iso; got = Object.assign({}, x);
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === s(id); }); return !!z && z.claimedAt === iso && z.claimedBy === by; } };
  });
  return r && r.ok && got ? { ok: true, item: got } : { ok: false, error: 'Taken by another computer or already done.' };
}
async function done(id, who, result){
  const by = s(who && (who.email || who.name)), iso = new Date(D.now()).toISOString(), ok = !(result && result.ok === false);
  const r = await D.update(KEY, function(l){
    const x = l.find(function(y){ return s(y.id) === s(id); });
    if (!x || x.status === 'done' || x.claimedBy !== by) return null;
    x.status = ok ? 'done' : 'failed'; x.doneAt = iso; x.doneBy = by; x.result = { ok: ok, note: s(result && result.note).slice(0, 200) };
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return s(y.id) === s(id); }); return !!z && z.doneAt === iso; } };
  });
  return { ok: !!(r && r.ok) };
}
/* patch CLOSEOUT2: a change the owner made automatic (no card): it goes on the list already approved, by the server job, with why.
   Idempotent by id — queued twice is one change. rec = { id, op, target, pid, data, why } */
async function queueAuto(rec){
  rec = rec || {}; if (OPS.indexOf(s(rec.op)) < 0 || !s(rec.id)) return { ok: false, error: 'bad change' };
  const iso = new Date(D.now()).toISOString();
  const x = { id: s(rec.id), card: '', op: s(rec.op), target: s(rec.target), pid: s(rec.pid), data: rec.data || {}, status: 'approved', approvedBy: 'automatic — ' + s(rec.why || 'server job').slice(0, 160), approvedAt: iso, createdAt: iso, auto: true };
  const has = function(l){ return l.some(function(y){ return s(y.id) === x.id; }); };
  let already = false;
  const r = await D.update(KEY, function(l){ if (has(l)) { already = true; return null; } return { list: l.concat([x]).slice(-500), check: has }; });
  return already ? { ok: true, already: true } : { ok: !!(r && r.ok) };
}
module.exports = { KEY, OPS, CLAIM_MS, D, onApproved, pending, claim, done, queueAuto };
