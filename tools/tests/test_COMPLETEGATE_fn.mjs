// test_COMPLETEGATE_fn.mjs [repo] — patch CUSTTEXT3 COMPLETE GATE (owner 12/17: "a job is only marked completed once everything is paid
// and complete — no matter what, it will not be complete until it's paid"). The one rule lives in _lib/payreview.js (the page loads the same
// file as /payreview-core.js; pmcloseout.js runs EVERY jobs-list save through guardSave, so the status picker, a board drag, a voice
// command, 100 %, an automation and the closeout buttons all meet it):
//   · newly Completed / Closed / Done with an unpaid / partly paid customer invoice, or the contract (+ approved change orders) not
//     fully billed → put back, with "Can't complete yet — $X still unpaid on N invoices"; an admin / the office / the PM cannot force it;
//   · paid in full + fully billed → allowed; void / archived invoices never count; jobs already Completed stay as they are.
// Node only; made-up jobs.
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const PR = require(path.join(ROOT, 'netlify/functions/_lib/payreview.js'));
const NOW = '2026-12-17T16:00:00Z';
const job = (id, o) => Object.assign({ id, name: 'Job ' + id, status: 'active', pm: 'Pat Miller', pmEmail: 'pat@grayco-cs.com', contract: 10000, pct: 100 }, o || {});
const PM = { role: 'project manager', name: 'Pat Miller', email: 'pat@grayco-cs.com', id: 'u-pat' }, ADM = { name: 'Avery Admin', email: 'admin@grayco-cs.com', id: 'u-adm', admin: true }, OFC = { name: 'Olive Office', email: 'o@grayco-cs.com', id: 'u-o', office: true };
let INVS = [
  { id: 'I1', pid: 'J1', type: 'client', amt: 6000, status: 'Paid' },
  { id: 'I2', pid: 'J1', type: 'client', amt: 4000, status: 'Sent' },                       /* unpaid */
  { id: 'I3', pid: 'J2', type: 'client', amt: 10000, status: 'Paid' },                      /* paid in full */
  { id: 'I4', pid: 'J2', type: 'client', amt: 999, status: 'Void' },                        /* void: never counts */
  { id: 'I5', pid: 'J2', type: 'client', amt: 500, status: 'Sent', archived: true },        /* archived: never counts */
  { id: 'I6', pid: 'J3', type: 'client', amt: 3000, status: 'Partial', paidAmt: 1000 },     /* partly paid */
  { id: 'I7', pid: 'J3', type: 'client', amt: 7000, status: 'Paid' },
  { id: 'I8', pid: 'J4', type: 'client', amt: 8000, status: 'Paid' },                       /* billed 8,000 of 10,000 + 500 CO */
  { id: 'I9', pid: 'J1', type: 'sub', amt: 2500, status: 'Approved', sub: 'Ridgeline' }];   /* a sub bill: not a customer invoice */
const COS = [{ id: 'CO4', pid: 'J4', amt: 500, status: 'Approved', signedAt: '2026-11-20T15:00:00Z' }];
const money = p => PR.moneyOpen ? PR.moneyOpen(p, INVS, COS) : { ok: true };

console.log('A. the money rule');
ok(typeof PR.moneyOpen === 'function', 'payreview has the money rule (moneyOpen)');
const m1 = money(job('J1')), m2 = money(job('J2')), m3 = money(job('J3')), m4 = money(job('J4'));
ok(m1.ok === false && m1.unpaidCount === 1 && m1.unpaidAmt === 4000 && /Can.t complete yet — \$4,000\.00 still unpaid on 1 invoice/.test(m1.msg), 'unpaid invoice → "Can\'t complete yet — $4,000.00 still unpaid on 1 invoice"', m1);
ok(m2.ok === true, 'paid in full (void + archived invoices ignored) → may complete', m2);
ok(m3.ok === false && m3.unpaidAmt === 2000, 'partly paid → blocked ($2,000.00 left)', m3);
ok(m4.ok === false && m4.unbilled === 2500 && /not billed yet/.test(m4.msg), 'contract + approved change order not fully billed → blocked', m4);

console.log('B. every save path (status picker, board drag, voice, 100 %, automation, stage sync): an unpaid job is put back');
const prev = { J1: 'active', J2: 'active', J3: 'in progress', J4: 'active', J0: 'completed' };
const list = [job('J1', { status: 'completed' }), job('J2', { status: 'Complete' }), job('J3', { status: 'Closed' }), job('J4', { status: 'done' }), job('J0', { status: 'completed', completedAt: '2026-11-01' })];
for (const via of ['status picker', 'board drag', 'voice command', '100 % slider', 'automation']) {
  const g = PR.guardSave(prev, list, 'Pat Miller', via, NOW, null, money);
  const st = id => (g.list.find(p => p.id === id) || {}).status;
  ok(st('J1') === 'active' && st('J3') === 'in progress' && st('J4') === 'active' && (g.blocked || []).length === 3, via + ': the three jobs with money open stay as they were', g.list.map(p => p.id + ':' + p.status));
}
const gS = PR.guardSave(prev, list, 'Avery Admin', 'status picker', NOW, { role: 'admin', id: 'u-adm' }, money);
ok(gS.list.find(p => p.id === 'J1').status === 'active' && /still unpaid/.test((gS.list.find(p => p.id === 'J1').completeBlocked || {}).msg || ''), 'an admin setting it Completed by hand → still put back, with the reason on the job', gS.list.find(p => p.id === 'J1'));
ok(gS.list.find(p => p.id === 'J2').status === 'Complete', 'the paid-in-full job: an admin may complete it', gS.list.find(p => p.id === 'J2').status);
ok(gS.list.find(p => p.id === 'J0').status === 'completed' && gS.list.find(p => p.id === 'J0').completedAt === '2026-11-01', 'a job already Completed stays as it is (history never rewritten)', gS.list.find(p => p.id === 'J0'));
const gCo = PR.guardSave(prev, [job('J1', { status: 'completed', pmCloseout: { how: 'pm', at: NOW } })], 'Pat Miller', 'closeout', NOW, null, money);
ok(gCo.list[0].status === 'active' && !gCo.list[0].pmCloseout, 'even with a closeout stamp on it → put back while unpaid', gCo.list[0]);

console.log('C. the closeout buttons (✅ Complete, Close out anyway, Confirm my closeout, PM closeout waived)');
const good = { invoices: 2, unpaid: [], contractSigned: true, closeoutDocs: true }, f1 = Object.assign({ money: m1 }, good), f2 = Object.assign({ money: m2 }, good);
const r1 = PR.pressComplete(job('J1'), PM, f1, NOW), r2 = PR.pressComplete(job('J1'), ADM, f1, NOW, true), r3 = PR.pressComplete(job('J1'), OFC, f1, NOW, true);
ok(!r1.ok && /still unpaid/.test(r1.msg), 'the PM\'s ✅ Complete → refused with the money message', r1);
ok(!r2.ok && !r3.ok && !(r2.patch && r2.patch.status) && !(r3.patch && r3.patch.status), 'admin / office "Close out anyway" → refused too (no matter what)', [r2, r3]);
ok(!PR.confirmCloseout(job('J1'), PM, f1, NOW).ok, '✅ Confirm my closeout → refused while unpaid');
ok(!PR.waiveCloseout(job('J1'), ADM, f1, false, 'PM left', NOW).ok, 'PM closeout waived → refused while unpaid');
const ok2 = PR.pressComplete(job('J2'), PM, f2, NOW);
ok(ok2.ok && ok2.final && ok2.patch && ok2.patch.status === 'completed', 'paid in full → the PM\'s ✅ Complete makes it Completed', ok2);

console.log('D. the page wiring');
const pmc = fs.readFileSync(path.join(ROOT, 'pmcloseout.js'), 'utf8'), core = fs.readFileSync(path.join(ROOT, 'payreview-core.js'), 'utf8');
ok(core === fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/payreview.js'), 'utf8'), '/payreview-core.js is the same file as the server\'s');
ok(/guardSave\(PREV, list, [^)]*moneyOf(, trailOf)?\)/.test(pmc) && /money: CORE\.moneyOpen/.test(pmc), 'pmcloseout.js passes the money rule to every jobs-list save and to the closeout card');
ok(/Open invoices/.test(pmc) && /✅ Mark completed/.test(pmc) && !/\balert\(|confirm\(|prompt\(/.test(pmc.replace(/\/\*[\s\S]*?\*\//g, '')), 'a non-blocking message with a link to the invoices; "✅ Mark completed" once paid; no pop-ups');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
