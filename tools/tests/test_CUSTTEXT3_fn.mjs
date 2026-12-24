// test_CUSTTEXT3_fn.mjs [repo] — patch CUSTTEXT3: the automatic customer TEXTS (owner 12/17: "the main 5" — "we can turn those on").
//   ✍️ a paper unsigned 7 days after it was sent (day 7, not day 6; once) · 🧾 an invoice sent · 📅 3 days and 1 day before the due date
//   (net 15 / net 30; never once paid) · 🙏 thank-you + Google review when the job is Completed (paid in full; once per job).
//   All four ON by default (no wait for the go-live, no approval card, data-entry mode does not stop them); every other automatic
//   customer message is OFF by default; quiet hours hold (9 AM–5 PM, owner 12/23); a switched-off kind sends nothing; a commercial job never gets a text.
// Offline: the customer-portal world (in-memory Supabase); Twilio is recorded here, never sent. Made-up people.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
let pass = 0, fail = 0;
const redact = v => JSON.stringify(v === undefined ? null : v).replace(/\+?1?\d{10}/g, '<phone>').replace(/[A-Za-z0-9._%+-]+@(?!grayco-cs\.com)[A-Za-z0-9.-]+\.[a-z]{2,}/gi, '<email>').slice(0, 600);
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + redact(info) : '')); } };

Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
['CUST_QUIET_OFF', 'MAIN5_AUTO_OFF', 'TWILIO_LOCAL_NUMBERS', 'TWILIO_FROM_ALERTS'].forEach(k => delete process.env[k]);
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const FN = W.FNDIR, S = W.S;
const SMS = [];
const wf = globalThis.fetch;
globalThis.fetch = async (url, o) => { const u = new URL(String(url)); if (u.hostname === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(String((o || {}).body || '')))); return { ok: true, status: 201, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}', headers: { get: () => 'application/json' } }; } return wf(url, o); };
const P = require(path.join(FN, '_lib/pause.js')); P.install(); if (P._hold) P._hold.until = 0;   /* HOLDREMIND has its own test; this one checks the texts themselves */

const SA = require(path.join(FN, '_lib/smsalert.js')), CQ = require(path.join(FN, '_lib/custquiet.js')), AUTO = require(path.join(FN, '_lib/automations.js'));
const clock = () => Date.now();
try { SA._D.now = clock; } catch (e) {} try { CQ._t.setNow(clock); } catch (e) {} try { P._clock.now = clock; } catch (e) {}
let CT = null; try { CT = require(path.join(FN, '_lib/custtext3.js')); } catch (e) { CT = null; }
const PHONE = '9015550123';
const at = s => W.setAt(new Date(Date.parse(s + ':00Z') + 6 * 3600e3).toISOString());   /* Central wall clock (winter, UTC-6) */
const mine = () => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(PHONE));
const sweep = async () => { W.resetCaches(); P.reset(); try { AUTO._t.reset(); } catch (e) {} try { require(path.join(FN, '_lib/custmsg.js'))._t.reset(); } catch (e) {} try { require(path.join(FN, '_lib/nocommtext.js'))._t.reset(); } catch (e) {} try { return CT ? await CT.sweep({}) : { missing: true }; } catch (e) { return { error: String(e && e.stack || e) }; } };
const proj = () => W.get('projects'), setProj = f => W.put('projects', proj().map(p => p.id === S.pid ? f(Object.assign({}, p)) : p));

at('2026-12-01 10:00');
W.seedSample({ photos: 5 });
const day = '2026-12-01';
W.put('invs', [
  { id: 'INV-SHOWN', pid: S.pid, invNum: '3009', type: 'client', amt: 1500, status: 'sent', date: day, sentDate: day, shownAt: day + 'T15:00:00.000Z', dueDate: '2027-01-15' },
  { id: 'INV-A', pid: S.pid, invNum: '3001', type: 'client', amt: 1000, status: 'Sent', date: day, emailedAt: day + 'T16:00:00.000Z', dueDate: '2026-12-16', terms: 'net 15' },
  { id: 'INV-B', pid: S.pid, invNum: '3002', type: 'client', amt: 2000, status: 'Sent', date: day, emailedAt: day + 'T16:00:00.000Z', dueDate: '2026-12-31', terms: 'net 30' },
  { id: 'INV-OLD', pid: S.pid, invNum: '1001', type: 'client', amt: 45250, status: 'Paid', date: '2026-10-07', paidDate: '2026-10-09' }]);
W.put('gc_sign_requests', [{ id: 'sr_X_estimate_E9', pid: S.pid, kind: 'estimate', refId: 'E9', title: 'Estimate #2099 — Porch', status: 'pending', sentAt: day + 'T16:00:00.000Z', createdAt: day + 'T16:00:00.000Z' }]);
W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' });   /* data-entry mode ON, as today */

console.log('A. the switches: the four kinds ON by default; every other automatic customer message OFF');
ok(!!CT, 'the sender exists (_lib/custtext3.js)');
const by = {}; AUTO.LIST.forEach(r => { by[r.key] = r; });
ok(['ctext_sign7', 'ctext_invoice', 'ctext_due', 'thank_you_queue'].every(k => by[k] && by[k].defaultOn === true), 'ctext_sign7 / ctext_invoice / ctext_due / thank_you_queue default ON', ['ctext_sign7', 'ctext_invoice', 'ctext_due', 'thank_you_queue'].map(k => by[k] && by[k].defaultOn));
const OTHERS = ['invoice_email_queue', 'final_invoice_reminders', 'portal_docs_notice', 'estimate_followups', 'one_year_note', 'event_reminders', 'monthly_statements', 'warranty_checkup_offer', 'we_need_reminders', 'ar_reminders', 'inspection_offer', 'winback', 'mkt_autopilot', 'portal_invite_email'];
ok(OTHERS.every(k => by[k] && by[k].defaultOn === false && /only the main 5/.test(by[k].desc)), 'every other automatic customer message: OFF by default, "off — owner: only the main 5"', OTHERS.filter(k => !(by[k] && by[k].defaultOn === false && /only the main 5/.test(by[k].desc))));
ok(CT && ['ctext_sign7', 'ctext_invoice', 'ctext_due', 'thank_you_queue'].every(k => /Reply STOP/.test(CT.preview(k))), 'each has a preview for ⚙ Admin → ⚡ Automations', CT && CT.preview('thank_you_queue'));

console.log('B. invoice sent → one text each (data-entry mode on)');
let r = await sweep();
ok(mine().length === 1 && /^GrayCo: your invoice #?3001 for \$1,000\.00 is ready, due Wed, Dec 16\. .*portal\.grayco-cs\.com\/#t=/.test(mine()[0].Body), 'invoice sent → one "invoice ready" text with the amount, due date and portal link', { n: mine().length, r, b: mine().map(x => x.Body) });
ok(r && r.skipped && r.skipped['customer cap: customer-day'] === 1, 'the second invoice the same day waits (customer cap: 1 text a day)', r);
at('2026-12-01 11:00'); await sweep();
ok(mine().length === 1, 'the next run the same day: nothing (not again, still capped)', mine().length);
at('2026-12-02 10:00'); await sweep();
ok(mine().length === 2 && /3002/.test(mine()[1].Body), 'the next day → the second invoice text (once)', mine().map(x => x.Body.slice(0, 40)));
ok(!mine().some(x => /3009/.test(x.Body)), 'an invoice shown by a person from Data check → no text for it', mine().map(x => x.Body.slice(0, 40)));
W.put('invs', W.get('invs').filter(x => x.id !== 'INV-SHOWN'));   /* out of the way for the paid-in-full steps */
const nB = mine().length;

console.log('C. the paper unsigned: day 6 → nothing; day 7 → one text; then never again');
at('2026-12-07 10:00'); await sweep();
ok(mine().length === nB, 'day 6 → nothing', mine().length);
at('2026-12-08 10:00'); await sweep();
const s7 = mine().filter(x => /still waiting for your signature/.test(x.Body));
ok(s7.length === 1 && /Estimate #2099/.test(s7[0].Body) && /portal\.grayco-cs\.com\/#t=/.test(s7[0].Body), 'day 7 → one reminder with the portal link', { n: s7.length });
at('2026-12-09 10:00'); await sweep();
ok(mine().filter(x => /still waiting for your signature/.test(x.Body)).length === 1, 'day 8 → not again', mine().length);

console.log('D. due reminders: net 15 (Dec 16) → 3 days and 1 day before; net 30 paid early → none');
at('2026-12-13 10:00'); await sweep();
ok(mine().filter(x => /invoice #?3001 .* is due in 3 days/.test(x.Body)).length === 1, 'net 15: 3 days before → one reminder', mine().map(x => x.Body).slice(-1));
at('2026-12-14 10:00'); await sweep();
ok(mine().filter(x => /3001/.test(x.Body) && /is due/.test(x.Body)).length === 1, '2 days before → nothing', mine().length);
at('2026-12-15 10:00'); await sweep();
ok(mine().filter(x => /invoice #?3001 .* is due tomorrow/.test(x.Body)).length === 1, '1 day before → one reminder', mine().map(x => x.Body).slice(-1));
W.put('invs', W.get('invs').map(i => i.id === 'INV-B' ? Object.assign({}, i, { status: 'Paid', paidDate: '2026-12-20' }) : i.id === 'INV-A' ? Object.assign({}, i, { status: 'Paid', paidDate: '2026-12-16' }) : i));
at('2026-12-28 10:00'); await sweep(); at('2026-12-30 10:00'); await sweep();
ok(!mine().some(x => /3002/.test(x.Body) && /is due/.test(x.Body)), 'net 30 paid before its reminders → none', mine().filter(x => /3002/.test(x.Body)).map(x => x.Body));

console.log('E. quiet hours: an invoice sent at 8 PM → nothing at night; 7 AM → it goes');
at('2026-12-21 20:00');
W.put('invs', W.get('invs').concat([{ id: 'INV-C', pid: S.pid, invNum: '3003', type: 'client', amt: 500, status: 'Sent', date: '2026-12-21', emailedAt: '2026-12-22T02:00:00.000Z', dueDate: '2027-01-21' }]));
const nE = mine().length; r = await sweep();
ok(mine().length === nE && r && r.quiet, 'at 8 PM → nothing (held for the morning)', { n: mine().length, r });
at('2026-12-22 06:30'); await sweep();
ok(mine().length === nE, '6:30 AM → still nothing', mine().length);
at('2026-12-22 07:05'); await sweep();
ok(!mine().some(x => /3003/.test(x.Body)), '7:05 AM → still nothing (owner 12/23: customers 9 AM to 5 PM)', mine().length);
at('2026-12-22 09:05'); await sweep();
ok(mine().filter(x => /3003/.test(x.Body)).length === 1, '9:05 AM → the one invoice text', mine().length);

console.log('F. a switched-off kind sends nothing');
W.put('gc_automations', { ctext_invoice: false });
at('2026-12-23 10:00');
W.put('invs', W.get('invs').concat([{ id: 'INV-D', pid: S.pid, invNum: '3004', type: 'client', amt: 700, status: 'Sent', date: '2026-12-23', emailedAt: '2026-12-23T16:00:00.000Z', dueDate: '2027-01-23' }]));
const nF = mine().length; await sweep();
ok(mine().length === nF, 'ctext_invoice OFF → no invoice text', mine().length);
W.put('gc_automations', {});

console.log('G. thank-you + Google review: only once the job is Completed and paid; once per job');
W.put('invs', W.get('invs').map(i => /INV-[CD]/.test(i.id) ? Object.assign({}, i, { status: 'Paid' }) : i));
at('2026-12-24 10:00');
setProj(p => Object.assign(p, { status: 'completed', completedAt: new Date(Date.now()).toISOString(), contract: 45250 + 1000 + 2000 + 500 + 700 - 1450 }));
W.put('cos', [{ id: 'CO1', pid: S.pid, amt: 1450, status: 'Approved' }]);
W.put('gc_automations', { thank_you_queue: false }); const nG0 = mine().length; await sweep();
ok(mine().length === nG0, 'thank-you switch OFF → no thank-you text', mine().length);
W.put('gc_automations', {});
const nG = mine().length; r = await sweep();
const ty = mine().slice(nG).filter(x => /thank you for choosing GrayCo/.test(x.Body));
ok(ty.length === 1 && /Google review/.test(ty[0].Body) && /https:\/\/share\.google\//.test(ty[0].Body) && /Reply STOP/.test(ty[0].Body), 'Completed + paid → ONE thank-you text with the Google review link', { r, b: mine().slice(nG).map(x => x.Body) });
at('2026-12-24 12:00'); await sweep();
setProj(p => Object.assign(p, { status: 'active' })); at('2026-12-24 13:00'); await sweep();
setProj(p => Object.assign(p, { status: 'completed', completedAt: new Date(Date.now()).toISOString() })); at('2026-12-24 14:00'); await sweep();
ok(mine().filter(x => /thank you for choosing GrayCo/.test(x.Body)).length === 1, 'again / re-opened and re-completed → never a second thank-you', mine().filter(x => /thank you/.test(x.Body)).length);

console.log('H. an unpaid job marked completed (old data) → no thank-you; a commercial job → no text at all');
setProj(p => Object.assign(p, { id: p.id }));
W.put('projects', proj().concat([{ id: 'PCOM1', name: 'Plaza TI — Suite 200', client: 'Plaza Builders LLC', clientPhone: '901-555-0177', jobType: 'Commercial TI', status: 'active', pm: S.pm.name, contract: 90000, created: '2026-12-01' },
  { id: 'PUNPAID', name: 'Unpaid Job — Deck', client: 'Una Paid', clientPhone: '901-555-0188', status: 'completed', completedAt: new Date(Date.now()).toISOString(), pm: S.pm.name, contract: 9000, created: '2026-12-01' }]));
W.put('invs', W.get('invs').concat([{ id: 'INV-COM', pid: 'PCOM1', invNum: '4001', type: 'client', amt: 30000, status: 'Sent', date: '2026-12-24', emailedAt: '2026-12-24T19:00:00.000Z', dueDate: '2026-12-27' },
  { id: 'INV-UNP', pid: 'PUNPAID', invNum: '5001', type: 'client', amt: 9000, status: 'Sent', date: '2026-11-01', emailedAt: '2026-11-01T16:00:00.000Z', dueDate: '2026-12-01' }]));
at('2026-12-24 15:00'); await sweep();
ok(!SMS.some(x => /0177$/.test(String(x.To).replace(/\D/g, ''))), 'commercial job: no invoice text (and no due / thank-you text)', SMS.filter(x => /0177$/.test(String(x.To))).length);
ok(!SMS.some(x => /0188$/.test(String(x.To).replace(/\D/g, '')) && /thank you/.test(x.Body)), 'unpaid "completed" job → no thank-you', SMS.filter(x => /0188$/.test(String(x.To))).map(x => x.Body));

console.log('J. the PM\'s "✅ Close out job" tap (closedOutAt) triggers the thank-you — only when paid in full; status Completed still works');
const to = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
at('2026-12-26 10:00');
W.put('projects', proj().concat([{ id: 'PCLOSE', name: 'Closeout Patio', client: 'Cleo Close', clientPhone: '901-555-0301', status: 'active', pm: S.pm.name, contract: 5000, created: '2026-12-01', closedOutAt: new Date(Date.now()).toISOString(), pmCloseout: { at: new Date(Date.now()).toISOString(), by: S.pm.name } },
  { id: 'POPEN', name: 'Open Money Fence', client: 'Owen Owes', clientPhone: '901-555-0302', status: 'active', pm: S.pm.name, contract: 6000, created: '2026-12-01', closedOutAt: new Date(Date.now()).toISOString() }]));
W.put('invs', W.get('invs').concat([{ id: 'INV-CL', pid: 'PCLOSE', invNum: '6001', type: 'client', amt: 5000, status: 'Paid', date: '2026-12-10', paidDate: '2026-12-20' },
  { id: 'INV-OP', pid: 'POPEN', invNum: '6002', type: 'client', amt: 6000, status: 'Sent', date: '2026-12-10', emailedAt: '2026-12-10T16:00:00.000Z', dueDate: '2027-01-10' }]));
r = await sweep();
ok(to('9015550301').filter(x => /thank you for choosing GrayCo/.test(x.Body)).length === 1, 'closed out by the PM + paid in full (status not Completed) → ONE thank-you + review text', { r, b: to('9015550301').map(x => x.Body) });
ok(!to('9015550302').some(x => /thank you/.test(x.Body)), 'closed out but an invoice still open → no thank-you (the completion gate)', to('9015550302').map(x => x.Body));
at('2026-12-26 12:00'); await sweep();
ok(to('9015550301').filter(x => /thank you/.test(x.Body)).length === 1, 'once per job', to('9015550301').length);

console.log('K. per-PM default and per-job switch (job > PM > company)');
at('2026-12-28 10:00');
W.put('gc_custmsg', { pm: { [S.pm.email]: { kinds: { ctext_invoice: false }, at: '2026-12-28T15:00:00.000Z', by: S.pm.name } }, job: { 'PJOB2': { kinds: { ctext_invoice: true }, at: '2026-12-28T15:00:00.000Z', by: S.pm.name } } });
W.put('projects', proj().concat([{ id: 'PJOB1', name: 'Dana Job One', client: 'Jo One', clientPhone: '901-555-0311', status: 'active', pm: S.pm.name, contract: 3000, created: '2026-12-01' },
  { id: 'PJOB2', name: 'Dana Job Two', client: 'Jo Two', clientPhone: '901-555-0312', status: 'active', pm: S.pm.name, contract: 3000, created: '2026-12-01' }]));
W.put('invs', W.get('invs').concat([{ id: 'INV-J1', pid: 'PJOB1', invNum: '6101', type: 'client', amt: 1000, status: 'Sent', date: '2026-12-28', emailedAt: '2026-12-28T15:30:00.000Z', dueDate: '2027-01-28' },
  { id: 'INV-J2', pid: 'PJOB2', invNum: '6102', type: 'client', amt: 1000, status: 'Sent', date: '2026-12-28', emailedAt: '2026-12-28T15:30:00.000Z', dueDate: '2027-01-28' }]));
r = await sweep();
ok(!to('9015550311').length, 'Dana\'s default "invoice text: off" → no invoice text on Dana\'s job', { r, b: to('9015550311').map(x => x.Body) });
ok(to('9015550312').length === 1 && /6102/.test(to('9015550312')[0].Body), 'the job\'s own switch ON → its invoice text goes although Dana\'s default is off', to('9015550312').map(x => x.Body));
W.put('gc_custmsg', {});

console.log('L. a change-order invoice whose work is not done (patch COLOCK2)');
at('2026-12-29 10:00');
W.put('projects', proj().concat([{ id: 'PCO', name: 'Dana Deck', client: 'Jo Deck', clientPhone: '901-555-0321', status: 'active', pm: S.pm.name, contract: 3000, created: '2026-12-01' }]));
const COD = d => { const l = [{ id: 'COD', pid: 'PCO', desc: 'Extra deck', amt: 900, status: 'approved', ...(d ? { workDone: { at: '2026-12-30T15:00:00.000Z' } } : {}) }]; W.put('changeOrders', l); W.put('cos', l); };
COD(); W.put('invs', W.get('invs').concat([{ id: 'INV-CO', pid: 'PCO', coId: 'COD', invNum: '6201', type: 'client', amt: 900, status: 'sent', date: '2026-12-29', dueDate: '2027-01-02', coWaitWas: 'sent', coWait: { at: '2026-12-29T15:00:00.000Z' } }]));
r = await sweep(); ok(!to('9015550321').length && r.skipped && r.skipped['change-order work not done yet'] === 1, 'the wait mark is on it, the status says "sent": no invoice text', { r, b: to('9015550321').map(x => x.Body) });
at('2026-12-30 10:00'); r = await sweep(); ok(!to('9015550321').length, '3 days before the due date: no reminder text either', to('9015550321').map(x => x.Body));
COD(true); at('2026-12-30 11:00'); r = await sweep(); ok(!to('9015550321').length, 'the work is marked done, nobody approved the invoice yet: no text (patch SENTPROOF)', { r, n: to('9015550321').length });
W.put('invs', W.get('invs').map(i => i.id === 'INV-CO' ? Object.assign({}, i, { emailedAt: '2026-12-30T17:30:00.000Z' }) : i)); at('2026-12-30 12:00'); r = await sweep(); ok(to('9015550321').length === 1, 'approved and e-mailed: the text goes', { r, n: to('9015550321').length });

console.log('I. no other customer text fired');
const bad = SMS.filter(x => !/^GrayCo: your invoice|still waiting for your signature|^GrayCo: a friendly reminder|thank you for choosing GrayCo/.test(x.Body));
ok(!bad.length, 'every text sent is one of the four kinds', bad.map(x => x.Body.slice(0, 60)));
console.log('\nsample texts:\n  ' + [...new Set(mine().map(x => x.Body.replace(/#t=[A-Za-z0-9_-]+/, '#t=<token>').slice(0, 60)))].join('\n  '));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
