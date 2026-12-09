/* netlify/functions/_lib/auto-pay.js — patch AUTO-PAY, the server's half. The payroll draft itself is made on
   Thursday from 6 AM by the CRM (index.html, gc-patch-auto-pay), with the CRM's own payroll engine. At 10 AM Thursday
   this checks that the draft for tomorrow's payday is there; when it is not (no admin / office computer had the CRM
   open), the office gets a to-do and the admins and office a phone push and an e-mail. Staff only, never a payment.
   Paydays: EVERY Friday — payroll is weekly (owner 10/24, patch AUTO-PAYWEEK); there is no anchor any more, so the
   old PAYROLL_ANCHOR setting is not read. The CRM's own running draft (status draft, auto) is not a draft on
   Approvals, so it does not count.
   patch OWNANS (owner 12/9): a payday on a weekend or a bank holiday is paid the last business day BEFORE it (_lib/paydate.js), and
   this check runs the business day before THAT pay date — e.g. Fri Dec 25 2026 → paid Thu Dec 24, checked Wed Dec 23. */
'use strict';
const A = require('./auto-common.js');
const { s, arr, ymd, addDays } = A;
const PD = require('./paydate.js');
/* a pay date: a Friday that is a business day, or the business day a weekend / holiday Friday moved to (patch OWNANS) */
function isPayday(day){ const d = ymd(day); return PD.forDay(d).payday === d; }
function live(r){ return r && r.auto === true && s(r.status) === 'draft' && s(r.id).indexOf('PRauto_') !== 0; }
async function run(opts){
  opts = opts || {};
  const C = A.core(), now = opts.now != null ? opts.now : Date.now(), c = A.central(now);
  const f = PD.forDay(c.ymd), payday = f.payday;   /* patch OWNANS: the run whose approve day is today */
  if (!f.isApproveDay) return { ok: true, skipped: 'not the business day before a pay date (next: ' + payday + ', checked ' + f.approve + ')', payday: payday };
  const raw = await C.kvRead(['payrollRuns']);
  const runs = arr(raw.payrollRuns);
  const have = runs.filter(function(r){ return r && !live(r) && !/denied|void|deleted|cancel/i.test(s(r.status)) && ymd(r.payDate || r.payday || r.date) === payday; });
  if (have.length) return { ok: true, payday: payday, draft: have.map(function(r){ return { id: s(r.id), status: s(r.status), auto: r.auto === true }; }) };
  const data = await C.crmData(true);
  const admins = C.adminEmails(data), office = C.officeEmails(data);
  const label = '💵 Payroll for ' + PD.wdName(payday) + ' ' + payday + ' is not drafted yet' + (f.moved ? ' (moved from ' + f.nominal + ' — ' + f.why + ')' : '');
  const note = 'Open the CRM on an office or admin computer: it calculates the draft by itself (or press 💵 Payroll → Calculate payroll). Then an admin approves each check.';
  await A.todo('autopay_missing_' + payday, label, { note: note, due: c.ymd, by: 'CRM (' + PD.wdName(c.ymd) + ' payroll, the day before pay day)' });
  let pushed = 0; try { const p = await C.pushTo(admins.concat(office), { title: label, body: note, tag: 'gc-autopay-' + payday }); pushed = p.sent || 0; } catch (e) {}
  const mail = await A.staffMail(admins.concat(office), label, A.shell(label, '<p>' + A.esc(note) + '</p><p><a href="' + A.crmBase() + '/#payroll">Open the CRM</a></p>'), { now: now });   /* QUIET: the run's clock */
  return { ok: true, payday: payday, missing: true, pushed: pushed, mailed: !!mail.ok };
}
module.exports = { run, isPayday };
