/* netlify/functions/_lib/auto-ar.js — patch AUTO-AR: past-due reminders for deposit, draw and change-order invoices.
   Every morning (auto-wins.js, the first run after 7 AM Central) each client invoice that is NOT the final invoice
   (the final invoice has its own reminders, portal-reminders.js) and is 7, 15 or 30 days past its due date (COMMERCIAL jobs: 30, 60 or 90 —
   patch CUSTREACH, owner 12/9) gets ONE
   polite reminder drafted on the approvals list — from billing@, with the invoice PDF (made fresh, so it shows the
   balance still open) and the customer's portal link. EVERY reminder waits there: nothing is ever sent by itself.
   The office (or Owner 1 / Owner 2) approves. At 45 days past due the job's PM gets a to-do to call the customer.
   Never for: a paid invoice (a partly paid one is reminded for what is still open), an invoice imported or entered as
   history, a QuickBooks copy, a draft / in-review invoice, a job whose customer e-mails are paused (Customer portal →
   More → Pause automatic e-mails), a history job, a job whose ⏰ Payment reminders switch is off (⚙ Automations), or
   while ⏸ Data-entry mode is on. One item per invoice per step (7 / 15 / 30); while one waits, the next is not added.
   patch MONEYREVIEW (owner 12/14, Review 6 decision 5): OFF until data-entry mode ends January 4, 2027 (the go-live turns ar_reminders on).
   Then the office approves the FIRST reminder of each invoice (an ✅ Approvals card, as before); once a PERSON approved and sent it, the
   later steps of that same invoice go by themselves — the explicit per-kind allowlist entry payment_reminder in _lib/autoappr.js
   SERIES_AUTO / seriesMaySend (a 24 h auto-approval or an auto-approve rule never starts a series; a first card not approved → the
   later ones wait for a person again). They still go through ✅ Approvals' own send (portal.js ruleSendOne): logged on the card,
   held by the customer quiet hours (7 PM–7 AM → 7 AM), data-entry mode. An invoice the CRM made from an approved pay app (source
   'pay-app', payAppId — the pay app IS the invoice) is reminded like any other. */
'use strict';
const A = require('./auto-common.js');
const { s, low, num, usd, arr, ymd, esc, clip, pidOf, okEmail, daysBetween } = A;
const STAGES = [7, 15, 30], CALL_DAYS = 45;
/* patch CUSTREACH (owner 12/9): residential and insurance jobs 7 / 15 / 30 days (as before); COMMERCIAL jobs 30 / 60 / 90 days. Commercial =
   the job's type (p.type / p.jobType: commercial, industrial, tenant / TI, government, municipal, new construction — the same words the CRM's
   commercial margin / GC-portal logic reads) or the job's isCommercial / commercial flag. The last step is the FINAL notice (meta.final):
   it goes even to a customer on Portal (by e-mail / their text setting); the earlier ones go to the portal when they are active on it. */
const STAGES_COM = [30, 60, 90];
function isCommercialJob(p){ return !!p && (p.isCommercial === true || p.commercial === true || /commercial|industrial|tenant|\bti\b|government|municipal|new construction/i.test(s(p.type) + ' ' + s(p.jobType))); }
function stagesFor(p){ return isCommercialJob(p) ? STAGES_COM : STAGES; }
const KIND = 'payment_reminder';
function GL(){ return require('./golive.js'); }   /* patch GOLIVE2: the go-live cutoff */
function isFinal(r){ return r.isFinal === true || r.final === true || /^final/i.test(s(r.drawType)) || /^final/i.test(s(r.draw)); }
function historyJob(p){ return p.importedHistory === true || p.noSend === true || p.historyOnly === true; }
/* patch OWNERDEC (owner 12/4): an invoice the CRM CREATED by itself from GrayCo's own invoice / pay application paper (DOCUNIFY:
   source 'document', fromDoc, noSend: true — so it is never e-mailed by itself) still gets the past-due reminders below, the same way
   as any invoice: on ✅ Approvals only, never on its own, held in data-entry mode (paused() above), weekends held by the approvals'
   own rules. A real history import (importedHistory / historyOnly / dated before AP2) is still never reminded. */
function docMade(r){ return !!(r && s(r.source) === 'document' && r.fromDoc && typeof r.fromDoc === 'object' && r.importedHistory !== true && r.historyOnly !== true && !(s(r.date).slice(0, 10) && s(r.date).slice(0, 10) < '2026-10-21')); }
/* patch MONEYREVIEW: the invoice the CRM made when a pay app was approved (source 'pay-app') is reminded like any invoice */
function payAppMade(r){ return !!(r && s(r.source) === 'pay-app' && s(r.payAppId) && r.importedHistory !== true && r.historyOnly !== true); }
/* patch MONEYREVIEW: the series rule — the FIRST auto-ar card of this invoice (the earliest one made) */
function firstCardOf(list, invId){ return arr(list).filter(function(x){ return x.kind === KIND && s((x.meta || {}).invoiceId) === s(invId) && s((x.meta || {}).by) === 'auto-ar'; }).sort(function(a, b){ return s(a.createdAt).localeCompare(s(b.createdAt)); })[0] || null; }
function qbCopy(r){ return /quickbooks|^qb/i.test(s(r.source)) || !!r.qbId || !!r.qbKey; }
function custEmail(data, p){
  const e = s(p.clientEmail || p.customerEmail || p.email); if (okEmail(e)) return low(e);
  const nm = low(p.client || p.customer || p.clientName);
  const c = arr(data.customers).find(function(x){ return nm && low(x.name || x.company) === nm; });
  if (c && okEmail(c.email)) return low(c.email);
  try { return require('./apmail.js').firstTo(data, p, ''); } catch (e) { return ''; }   /* patch APEMAILS: or the account's accounts payable */
}
function first(name){ const t = s(name).split(/\s+/)[0]; return t && !/^(the|mr|mrs|ms|dr)\.?$/i.test(t) ? t : ''; }
function stageFor(days, stages){ let st = 0; (stages || STAGES).forEach(function(x){ if (days >= x) st = x; }); return st; }
function letter(stage, o){
  const lines = {
    7: 'This is a friendly reminder that invoice #' + esc(o.number) + ' for ' + esc(o.job) + ' was due on ' + esc(o.due) + '. If you have already sent payment, thank you, and please disregard this note.',
    15: 'Our records show invoice #' + esc(o.number) + ' for ' + esc(o.job) + ' is now ' + o.days + ' days past due (due ' + esc(o.due) + '). Please arrange payment this week. If something on the invoice needs a second look, reply and we will sort it out right away.',
    30: 'Invoice #' + esc(o.number) + ' for ' + esc(o.job) + ' is now ' + o.days + ' days past due (due ' + esc(o.due) + '). Please send payment, or call us so we can work out a plan together.'
  };
  return '<p style="font-size:15px">Hi ' + esc(o.greet || first(o.client) || 'there') + ',</p>' +
    '<p style="font-size:15px;line-height:1.5">' + lines[stage] + '</p>' +
    '<p style="font-size:15px;line-height:1.5"><b>Balance due: ' + usd(o.balance) + '</b>' + (o.paid > 0 ? ' (thank you for the ' + usd(o.paid) + ' already paid)' : '') + '</p>' +
    '<p style="font-size:15px;line-height:1.5">How to pay: a <b>check</b> made out to GrayCo Construction Services, or <b>cash</b>, handed to ' + esc(o.pm || 'your Project Manager') + '. The invoice is attached and is always in your portal. Or <b>direct deposit</b> — call (901) 585-0944 or e-mail billing@grayco-cs.com for our bank details. Every way to pay (and card payments, once GrayCo takes them) is on the Payments tab of your portal.</p>' +
    '<p style="text-align:center;margin:20px 0"><a href="{{PORTAL_LINK}}" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block">See my invoices</a></p>' +
    '<p style="font-size:13px;color:#55626F">Questions? Call us at 901-585-0944.</p>' +
    '<p style="font-size:12px;color:#55626F" data-gc-latefee="1">Payment terms: ' + esc(o.terms || 'net 30 days from the invoice date') + '. Balances unpaid after 30 days may accrue a late charge of 1.5% per month (18% annual percentage rate) on the past-due balance, or the maximum rate allowed by law, whichever is less (see your contract).</p>';   /* patch LEGAL3: the one late-fee wording */
}
/* opts: { now } (tests). Returns a report. */
async function run(opts){
  opts = opts || {};
  const C = A.core(), now = opts.now != null ? opts.now : Date.now();
  const today = A.central(now).ymd;
  const rep = { ok: true, day: today, queued: 0, calls: 0, noEmail: 0, skipped: 0, paused: 0, off: 0 };
  if (await A.paused()) return Object.assign(rep, { dataEntryMode: true });
  try { await GL().loadCutoff(); } catch (e) {}
  const data = await C.crmData(true);
  const cur = await C.kvListRead(C.AQ_KEY);
  if (!cur) return { ok: false, error: 'approvals list unreadable' };
  const ids = {}, waitingFor = {};
  cur.list.forEach(function(x){ ids[s(x.id)] = 1; if (x.kind === KIND && (x.status === 'waiting' || x.status === 'sending')) waitingFor[s((x.meta || {}).invoiceId)] = 1; });
  const invs = C.listOf(data, ['invs', 'invoices']);
  for (const r of invs) {
    const invId = s(r.id); if (!invId) continue;
    if (!C.isCustomerInvoice(r) || isFinal(r) || (C.isHistoryInvoice(r) && !docMade(r) && !payAppMade(r)) || r.recordOnly === true || qbCopy(r)) continue;   /* OWNERDEC: an invoice the CRM made from a paper is reminded too */
    if (r.apprNoSend && typeof r.apprNoSend === 'object') continue;   /* APPRNOSEND: its e-mail was approved without sending — no reminders follow */
    if (/pending|ready_for_review/.test(low(r.status))) continue;
    const bal = C.invBalance(r); if (!(bal > 0)) continue;
    const due = ymd(r.dueDate || r.due); if (!due) continue;
    const days = daysBetween(due, today); if (days < STAGES[0]) continue;
    const p = pidOf(r) ? C.findProject(data, pidOf(r)) : null; if (!p) { rep.skipped++; continue; }
    const stages = stagesFor(p);   /* patch CUSTREACH: commercial 30 / 60 / 90 */
    if (/lost|dead|cancel/.test(low(p.status))) continue;
    if (p.portalRemindersPaused === true || historyJob(p)) { rep.paused++; continue; }
    try { if (require('./invlink.js').notCounted(r, p)) { rep.skipped++; continue; } } catch (e) {}   /* INVLINK: a past job's CRM-made draw is not money owed — no reminder */
    if (!C.jaAllows(data, p, 'paymentReminders')) { rep.off++; continue; }
    if (await require('./invhold.js').held(data, r, now)) { rep.notApproved = (rep.notApproved || 0) + 1; continue; }   /* patch ACCTANS: nobody approved this invoice yet — no reminder */
    if (await require('./invhold.js').payWait(r)) { rep.payWaiting = (rep.payWaiting || 0) + 1; continue; }   /* patch PAYJOIN: a recorded payment waits on Data check */
    const number = C.invNumber(r), amt = C.invAmount(r), pm = C.pmOf(data, p), client = s(p.client || p.customer || p.clientName);
    const byHand = require('./wassent.js').noRemind(r, cur.list);   /* patch WASSENT */
    /* 45 days: the PM calls (once per invoice) */
    if (days >= CALL_DAYS) {
      const made = await A.todo('arcall_' + invId, '📞 Call ' + (client || 'the customer') + ' about invoice #' + number + ' — ' + days + ' days past due, ' + usd(bal) + ' open',
        { email: pm && pm.email, name: pm && pm.name, pid: p.id, due: today, by: 'CRM (past-due invoices)',
          note: (p.name ? s(p.name) + ' · ' : '') + (byHand ? 'No reminder went out by itself: it was put back as sent on Data check. ' : days >= stages[stages.length - 1] ? 'Reminders went out at ' + stages.slice(0, -1).join(', ') + ' and ' + stages[stages.length - 1] + ' days. ' : 'Reminders go out at ' + stages.join(' / ') + ' days. ') + 'A call usually settles it.' });
      if (made) rep.calls++;
    }
    if (byHand) { rep.byHand = (rep.byHand || 0) + 1; continue; }
    /* patch GOLIVE2: an invoice made (or dated) before the go-live cutoff is never reminded by e-mail — the PM's call To-Do above stays */
    const srcAt = GL().earliest(r.createdAt, r.created, r.savedAt, r.date || r.invoiceDate || r.invDate);
    if (GL().isOld(srcAt, now)) { rep.beforeGoLive = (rep.beforeGoLive || 0) + 1; continue; }
    const stage = A.num(stageFor(days, stages)); if (!stage) continue;
    const step = stages.indexOf(stage), last = step === stages.length - 1;   /* patch CUSTREACH: the wording / subject follow the step (1st, 2nd, final) */
    const qid = 'appr_arrem_' + invId + '_' + stage;
    if (ids[qid] || waitingFor[invId]) { rep.skipped++; continue; }
    const to = custEmail(data, p);
    /* patch CUSTREACH: with no e-mail on file the reminder still goes when the customer is active on the portal or takes texts
       (portal.js queueApproval shapes the card: "Portal (active)" / "Text" / "E-mail") */
    let reachAlt = false; if (!to) { try { const rr = await require('./custreach.js').routeFor(data, p, 'past_due'); reachAlt = !!(rr && /^(portal|text)$/.test(rr.route)); } catch (e) { reachAlt = false; } }
    if (!to && !reachAlt) {
      if (await A.todo('arrem_noemail_' + invId, '⏰ Invoice #' + number + ' is ' + days + ' days past due — no customer e-mail on file', { pid: p.id, by: 'CRM (past-due invoices)',
        note: (p.name || '') + ' · ' + usd(bal) + ' open. Add the customer e-mail on the job, or remind them by phone.' })) rep.noEmail++;
      continue;
    }
    const first = firstCardOf(cur.list, invId), series = !!first && require('./autoappr.js').seriesMaySend(KIND, first);   /* patch MONEYREVIEW */
    const o = { terms: p.billing ? (function(){ try { return require('../../../billmethods-core.js').termsText(require('../../../billmethods-core.js').setupOf(p)); } catch (e) { return ''; } })() : '', number: number, job: s(p.name) || 'your project', due: due, days: days, balance: bal,   /* patch BILLMETHODS: the job's own payment terms */ paid: Math.max(0, amt - bal), client: client, greet: require('./greetname.js').hi(p, data && data.customers), pm: pm && pm.name };
    const ok = await C.queueApproval({ id: qid, kind: KIND, pid: s(p.id), jobName: p.name, pm: null, officeOk: true, to: to,
      title: '⏰ Payment reminder (' + days + ' days late) — invoice #' + number + ' ' + usd(bal) + ' to ' + (client || to),
      subject: (last ? 'Past due: ' : step >= 1 ? 'Second reminder: ' : 'Friendly reminder: ') + 'GrayCo invoice #' + number + ' — ' + usd(bal),
      html: letter(STAGES[step], o), attachments: [{ name: 'GrayCo Invoice ' + number + '.pdf', kind: 'pdf', invoiceId: invId }],
      meta: { invoiceId: invId, invoiceNumber: number, stage: stage, step: step + 1, final: last, cadence: stages.join('/'), commercial: isCommercialJob(p), daysLate: days, balance: bal, pmName: pm ? pm.name : '', by: 'auto-ar', sourceAt: isFinite(srcAt) ? new Date(srcAt).toISOString() : '', series: 'payment_reminder', seriesFirst: first ? s(first.id) : '',
        note: first ? '' : 'The FIRST reminder for this invoice needs your approval. After you approve it, the later reminders for this invoice go by themselves (quiet hours apply) while it stays unpaid.' } });
    if (ok) { rep.queued++; ids[qid] = 1; waitingFor[invId] = 1; }
    /* patch MONEYREVIEW: a later step of a series a person started → sent through Approvals' own send (logged, quiet hours) */
    if (ok && series && !opts.noSeries) {
      try {
        const r = await (opts.ruleSend || C.ruleSendOne)(qid, { ok: function(x){ return x && x.status === 'waiting' && x.kind === KIND; }, note: 'Sent by itself — a later reminder of a series the office approved (first: ' + s(first.id) + ')', rule: 'series:payment_reminder' });
        if (r && (r.ok || r.scheduled)) rep.series = (rep.series || 0) + 1;
      } catch (e) { rep.seriesFailed = (rep.seriesFailed || 0) + 1; }
    }
  }
  return rep;
}
module.exports = { run, stageFor, stagesFor, isCommercialJob, letter, docMade, payAppMade, firstCardOf, STAGES, STAGES_COM, CALL_DAYS, KIND };
