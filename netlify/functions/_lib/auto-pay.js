/* netlify/functions/_lib/auto-pay.js — patch AUTO-PAY, the server's half. The payroll draft itself is made on
   Thursday from 6 AM by the CRM (index.html, gc-patch-auto-pay), with the CRM's own payroll engine. At 10 AM Thursday
   this checks that the draft for tomorrow's payday is there; when it is not (no admin / office computer had the CRM
   open), the office gets a to-do (OWNWEEK 12/9: the To-Do only — no push, no e-mail; in the Owners' Friday update). Staff only, never a payment.
   Paydays: EVERY Friday — payroll is weekly (owner 10/24, patch AUTO-PAYWEEK); there is no anchor any more, so the
   old PAYROLL_ANCHOR setting is not read. The CRM's own running draft (status draft, auto) is not a draft on
   Approvals, so it does not count. */
'use strict';
const A = require('./auto-common.js');
const { s, arr, ymd, addDays } = A;
function isPayday(day){ return new Date(ymd(day) + 'T12:00:00Z').getUTCDay() === 5; }
function live(r){ return r && r.auto === true && s(r.status) === 'draft' && s(r.id).indexOf('PRauto_') !== 0; }
async function run(opts){
  opts = opts || {};
  const C = A.core(), now = opts.now != null ? opts.now : Date.now(), c = A.central(now);
  const payday = addDays(c.ymd, 1);
  if (c.wd !== 'Thu') return { ok: true, skipped: 'not Thursday' };
  if (!isPayday(payday)) return { ok: true, skipped: payday + ' is not a payday', payday: payday };
  const raw = await C.kvRead(['payrollRuns']);
  const runs = arr(raw.payrollRuns);
  const have = runs.filter(function(r){ return r && !live(r) && !/denied|void|deleted|cancel/i.test(s(r.status)) && ymd(r.payDate || r.payday || r.date) === payday; });
  if (have.length) return { ok: true, payday: payday, draft: have.map(function(r){ return { id: s(r.id), status: s(r.status), auto: r.auto === true }; }) };
  const data = await C.crmData(true);
  const admins = C.adminEmails(data), office = C.officeEmails(data);
  const label = '💵 Payroll for Friday ' + payday + ' is not drafted yet';
  const note = 'Open the CRM on an office or admin computer: it calculates the draft by itself (or press 💵 Payroll → Calculate payroll). Then an admin approves each check.';
  await A.todo('autopay_missing_' + payday, label, { note: note, due: c.ymd, by: 'CRM (Thursday payroll)' });
  /* OWNWEEK (owner 12/9: "Payroll / owner-setup To-Dos stay in-app To-Dos only (no push or text) and are listed in the Friday update"):
     the To-Do above is the whole alert — no phone push, no e-mail (the admins and the office see it in the CRM) */
  try { await require('./ownweek.js').stash('payroll', label, [note]); } catch (e) {}
  return { ok: true, payday: payday, missing: true, pushed: 0, mailed: false, crmOnly: true, seen: admins.length + office.length };
}
module.exports = { run, isPayday };
