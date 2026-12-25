/* test_STAYOFF_fn.mjs [repo] — owner 12/24: the customer texts and e-mails that are off by default stay off, also on Feb 2 and later. Nothing may turn them on by date. Offline. */
import path from 'path'; import { createRequire } from 'module'; const R = createRequire(import.meta.url), L = path.resolve(process.argv[2] || '.', 'netlify/functions/_lib'); let bad = 0, n = 0;
const ok = (g, t, x) => { n++; if (!g) bad++; if (!g) console.log('  FAIL', t, x === undefined ? '' : JSON.stringify(x)); };
const OFF = ['appt_confirmations', 'estimate_followups', 'invoice_email_queue', 'final_invoice_reminders', 'ar_reminders', 'monthly_statements', 'we_need_reminders', 'weekly_update', 'portal_docs_notice', 'portal_invite_email', 'one_year_note',
  'warranty_checkup_offer', 'winback', 'inspection_offer', 'event_reminders', 'newsletter_drafts', 'adjuster_followups', 'bid_result_emails', 'lead_good_text_pm', 'text_auto_answers', 'referral_credit_mail', 'call_recording'];
const real = Date.now;
for (const day of ['2026-12-28', '2027-01-04', '2027-01-05', '2027-02-01', '2027-02-02', '2027-03-15']) {
  Date.now = () => Date.parse(day + 'T18:00:00Z'); for (const k of Object.keys(R.cache)) if (k.startsWith(L)) delete R.cache[k];
  const A = R(L + '/automations.js'), G = R(L + '/golive.js'), P = R(L + '/autoappr.js'), row = A.migrate({}, new Date(Date.now()).toISOString()).row;
  ok(A.valueOf(row, 'referral_credits') === true && A.valueOf({ referral_credits: false }, 'referral_credits') === false, day + ': the referral credit goes on by itself (owner 12/24), unless an admin switched it off');
  for (const k of OFF) { ok(!!A.BY[k], k + ' is still a switch'); ok(A.valueOf(row, k) === false, day + ': ' + k + ' is off'); ok(G.SWITCH.indexOf(k) < 0, 'January 4 does not turn on ' + k); }
  const made = Date.now() - 48 * 3600e3, card = (kind, meta) => ({ id: 'x' + kind, kind, status: 'waiting', channel: 'sms', to: '9015550142', createdAt: new Date(made).toISOString(), meta: meta || {} });
  for (const [k, m] of [['estimate_followup'], ['payment_reminder', { neverAuto: true, by: 'due31' }], ['thank_you'], ['appt_reminder'], ['weekly_update'], ['monthly_statement']]) ok(!!P.excluded(card(k, m), P.normCfg ? P.normCfg({}) : P.DEFAULTS), day + ': a waiting ' + k + ' card never goes to a customer by itself');
}
Date.now = real; console.log((bad ? 'STAYOFF: ' + bad + ' failed of ' : 'STAYOFF: all passed ') + n); process.exit(bad ? 1 : 0);
