/* netlify/functions/_lib/auto-pay.js — patch AUTO-PAY, the server's half. The payroll draft itself is made on
   Thursday from 6 AM by the CRM (index.html, gc-patch-auto-pay), with the CRM's own payroll engine. At 10 AM Thursday
   this checks that the draft for tomorrow's payday is there; when it is not (no admin / office computer had the CRM
   open), the office gets a to-do (OWNWEEK 12/9: the To-Do only — no push, no e-mail; in the Owners' Friday update). Staff only, never a payment.
   Paydays: EVERY Friday — payroll is weekly (owner 10/24, patch AUTO-PAYWEEK); there is no anchor any more, so the
   old PAYROLL_ANCHOR setting is not read. The CRM's own running draft (status draft, auto) is not a draft on
   Approvals, so it does not count.
   patch OWNANS (owner 12/9): a payday on a weekend or a bank holiday is paid the last business day BEFORE it (_lib/paydate.js), and
   this check runs the business day before THAT pay date — e.g. Fri Dec 25 2026 → paid Thu Dec 24, checked Wed Dec 23.
   patch PAYREVIEW (owner 12/14): payroll is EVERY 2 WEEKS now (_lib/payreview.js sched — the first period start is an Admin setting) and
   the SERVER makes the draft at 6 AM the day after the cut-off (_lib/payreview-srv.js). This check runs on the business day before each
   biweekly pay date; the server's draft waiting on ✅ Approvals counts as "there".
   patch PAYREL (owner 12/28): the paydays are the 1st and the 15th and the payroll is approved on the Wednesday (_lib/paydays.js): this check runs that
   Wednesday. With no "Paid through" day it says so: without it there is no draft. */
'use strict';
const A = require('./auto-common.js');
const { s, arr, ymd, addDays } = A;
const PD = require('./paydate.js');
const PR = require('./payreview.js');   /* patch PAYREVIEW: the biweekly schedule */
/* a pay date: a Friday that is a business day, or the business day a weekend / holiday Friday moved to (patch OWNANS) */
function isPayday(day, set){ const d = ymd(day); return PR.periodFor(PR.sched(set || {}), d, PD.adjust).payday === d; }
/* patch PAYREVIEW: today's job for the biweekly schedule — { payday, nominal, approve, moved, why, isApproveDay } */
function forDay(day, set){
  const per = PR.periodFor(PR.sched(set || {}), day, PD.adjust), pay = per.payday, ap = per.approveDay || PD.prevBizDay(pay);
  return { payday: pay, nominal: per.nominal, approve: ap, moved: pay !== per.nominal, why: pay !== per.nominal ? PD.why(per.nominal) : '', isApproveDay: ap === day, period: per };
}
function live(r){ return r && r.auto === true && s(r.status) === 'draft' && s(r.id).indexOf('PRauto_') !== 0; }
async function run(opts){
  opts = opts || {};
  const C = A.core(), now = opts.now != null ? opts.now : Date.now(), c = A.central(now);
  const set0 = (await C.kvRead(['payrollSettings'])).payrollSettings;   /* patch PAYREVIEW: every 2 weeks */
  const f = forDay(c.ymd, set0 && typeof set0 === 'object' ? set0 : {}), payday = f.payday;   /* patch OWNANS: the run whose approve day is today */
  if (!f.isApproveDay) return { ok: true, skipped: 'not the business day before a pay date (next: ' + payday + ', checked ' + f.approve + ')', payday: payday };
  const raw = await C.kvRead(['payrollRuns']);
  const runs = arr(raw.payrollRuns);
  const have = runs.filter(function(r){ return r && !live(r) && !/denied|void|deleted|cancel/i.test(s(r.status)) && ymd(r.payDate || r.payday || r.date) === payday; });
  if (have.length) return { ok: true, payday: payday, draft: have.map(function(r){ return { id: s(r.id), status: s(r.status), auto: r.auto === true }; }) };
  try { const ds = await require('./payreview-srv.js').drafts(); const srv = ds.filter(function(d){ return d && d.run && ymd(d.run.payDate) === payday && d.card; });   /* patch PAYREVIEW: waiting on ✅ Approvals */
    if (srv.length) return { ok: true, payday: payday, serverDraft: srv[0].id, waitingOnApprovals: !srv[0].applied }; } catch (e) {}
  const no = f.period.needs || (f.period.empty ? f.period.say : '');   /* patch PAYREL: no pay period: what is missing, or that there is nothing to pay */
  if (no && !f.period.needs) return { ok: true, payday: payday, empty: true, say: no };
  const data = await C.crmData(true);
  const admins = C.adminEmails(data), office = C.officeEmails(data);
  const label = '💵 Payroll for ' + PD.wdName(payday) + ' ' + payday + ' is not drafted yet' + (f.moved ? ' (moved from ' + f.nominal + ' — ' + f.why + ')' : '');
  const note = no ? s(no) + ' An admin types it in Payroll > Settings > Paid through. The draft then comes by itself within 15 minutes.' : 'The server makes the draft at 6 AM on the approval day. It did not this time. Open Payroll > Run Payroll > Calculate payroll on an office or admin computer, then approve it.';
  await A.todo('autopay_missing_' + payday, label, { note: note, due: c.ymd, by: 'CRM (' + PD.wdName(c.ymd) + ' payroll, the day before pay day)' });
  /* OWNWEEK (owner 12/9: "Payroll / owner-setup To-Dos stay in-app To-Dos only (no push or text) and are listed in the Friday update"):
     the To-Do above is the whole alert — no phone push, no e-mail (the admins and the office see it in the CRM) */
  try { await require('./ownweek.js').stash('payroll', label, [note]); } catch (e) {}
  return { ok: true, payday: payday, missing: true, pushed: 0, mailed: false, crmOnly: true, seen: admins.length + office.length };
}
module.exports = { run, isPayday, forDay };
