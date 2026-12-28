// test_ESTCALL_fn.mjs — patch ESTCALL (owner 12/28, pick 5): the PM is reminded to call on working day 3 and working day 7 after an
// estimate went out; one line inside the CRM from 7 AM; gone once a call or an answer is noted, or the job is won, lost or on hold.
// The rule only, made-up data. Also: nothing here can text or e-mail anybody.
import { createRequire } from 'module'; import fs from 'fs'; const require = createRequire(import.meta.url), R = new URL('../../', import.meta.url).pathname;
const A = require(R + 'netlify/functions/_lib/autoideas.js'); let pass = 0, fail = 0; const ok = (m, c, i) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i).slice(0, 400))); };
const PM = { email: 'pm@example.com', name: 'Demo PM' }, OTHER = { email: 'two@example.com', name: 'Second Manager' }, T = (d, h) => Date.parse(d + 'T' + String((h == null ? 14 : h)).padStart(2, '0') + ':00:00Z');   /* 14 UTC = 8 AM Central in winter */
const W = x => { const d = { projects: [Object.assign({ id: 'P1', name: 'Kitchen on Elm', client: 'Casey Newperson', clientPhone: '9015550171', pm: 'Demo PM', status: 'estimating', leadId: 'L1' }, x.p)], leads: [Object.assign({ id: 'L1', client: 'Casey Newperson', pm: 'Demo PM', stage: 'Estimate Sent' }, x.l)], estimates: [Object.assign({ id: 'E1', pid: 'P1', status: 'sent', sentAt: '2027-02-01T16:00:00Z', totalCharge: 48250 }, x.e)] }; return d; };   /* Mon Feb 1 */
const run = (x, day, me, h) => A.estCalls(W(x || {}), me || PM, { now: T(day, h) });
ok('working days: Mon sent → Wed is day 2, Thu is day 3', run({}, '2027-02-03').length === 0 && run({}, '2027-02-04').length === 1, run({}, '2027-02-04'));
let r = run({}, '2027-02-04')[0] || {}; ok('one line: the name and the days, no amount', r.label === 'Call Casey Newperson about the estimate — sent 3 working days ago' && !/\$|48/.test(JSON.stringify(r)), r);
ok('a weekend does not count: sent Thursday → Monday is 2, Tuesday is 3', run({ e: { sentAt: '2027-02-04T16:00:00Z' } }, '2027-02-08').length === 0 && run({ e: { sentAt: '2027-02-04T16:00:00Z' } }, '2027-02-09').length === 1);
ok('New Year\'s Day does not count: sent Wed 12/30 → Mon is 2, Tue is 3', run({ e: { sentAt: '2026-12-30T16:00:00Z' } }, '2027-01-04').length === 0 && run({ e: { sentAt: '2026-12-30T16:00:00Z' } }, '2027-01-05').length === 1);
ok('from 7 AM Central (6:59 no, 7:00 yes)', A.estCalls(W({}), PM, { now: Date.parse('2027-02-04T12:59:00Z') }).length === 0 && A.estCalls(W({}), PM, { now: Date.parse('2027-02-04T13:00:00Z') }).length === 1);
ok('it stays until the call: day 5 still there', run({}, '2027-02-08').length === 1);
const call = at => ({ l: { activity: [{ type: 'call', text: 'Called from the Leads tab', at }] } });
ok('a call on the lead: gone', run(call('2027-02-04T15:00:00Z'), '2027-02-05').length === 0);
ok('a call on the job: gone', run({ p: { activity: [{ type: 'call', at: '2027-02-04T15:00:00Z' }] } }, '2027-02-05').length === 0);
ok('a call from before the estimate does not count', run(call('2027-01-29T15:00:00Z'), '2027-02-04').length === 1);
r = run(call('2027-02-04T15:00:00Z'), '2027-02-10'); ok('called on day 3, no answer yet: day 7 asks once more', r.length === 1 && r[0].step === 7 && r[0].days === 7, r);
ok('called again on day 7: gone for good', run({ l: { activity: [{ type: 'call', at: '2027-02-04T15:00:00Z' }, { type: 'call', at: '2027-02-10T15:00:00Z' }] } }, '2027-02-11').length === 0);
ok('the customer answered (a reply, or a note "spoke with …"): gone', run({ l: { activity: [{ type: 'reply', at: '2027-02-03T15:00:00Z' }] } }, '2027-02-04').length === 0 && run({ p: { comments: [{ text: 'Spoke with Casey, deciding this week', at: '2027-02-03T15:00:00Z' }] } }, '2027-02-04').length === 0);
ok('a note that is not a call keeps it', run({ p: { comments: [{ text: 'Remember to order tile', at: '2027-02-03T15:00:00Z' }] } }, '2027-02-04').length === 1);
for (const [n, x] of [['won job', { p: { status: 'active' } }], ['lost job', { p: { status: 'lost' } }], ['on hold', { p: { status: 'on_hold' } }], ['lead lost', { l: { stage: 'Lost' } }], ['lead won', { l: { stage: 'Won' } }], ['signed estimate', { e: { status: 'signed' } }], ['declined', { e: { status: 'declined' } }], ['draft', { e: { status: 'draft', sentAt: '' } }], ['contract signed', { p: { contractSignedAt: '2027-02-02' } }], ['archived estimate', { e: { archived: true } }]]) ok('not for: ' + n, run(x, '2027-02-04').length === 0);
ok('extra work priced after the job was won: still a call', run({ p: { status: 'active', contractSignedAt: '2027-01-10' }, l: { stage: 'Won' } }, '2027-02-04').length === 1);
ok('waiting for our own approval is not sent', run({ e: { status: 'pending approval', sentAt: '' } }, '2027-02-04').length === 0);
ok('only the job\'s own PM: another PM sees nothing', run({}, '2027-02-04', OTHER).length === 0);
ok('no PM on the job: the lead\'s PM, then who made the estimate', run({ p: { pm: '' } }, '2027-02-04').length === 1 && run({ p: { pm: '' }, l: { pm: '' }, e: { createdBy: 'Second Manager' } }, '2027-02-04', OTHER).length === 1);
const two = W({}); two.estimates.push({ id: 'E2', pid: 'P1', status: 'sent', sentAt: '2027-01-28T16:00:00Z' }); ok('two estimates on one job: one line, from the newest', A.estCalls(two, PM, { now: T('2027-02-04') }).map(x => x.id + x.days).join() === 'E13');
ok('a proposal sent from the job without an estimate record counts too', A.estCalls({ projects: [{ id: 'P9', client: 'Pat', pm: 'Demo PM', status: 'bid_submitted', proposalSentAt: '2027-02-01' }], leads: [], estimates: [] }, PM, { now: T('2027-02-04') }).length === 1);
ok('older than 30 days: no pile of old ones', run({}, '2027-03-10').length === 0);
ok('My day carries the same line', A.myDay(W({}), PM, { now: T('2027-02-04') }).estimates.map(x => x.label).join() === 'Call Casey Newperson about the estimate — sent 3 working days ago');
const src = fs.readFileSync(R + 'netlify/functions/_lib/autoideas.js', 'utf8'); ok('the rule sends nothing', !/fetch\(|sendText|mailer|twilio|resend/i.test(src));
console.log('\nESTCALL rules: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
