/* _lib/mailfile.js: the ONE rule that puts a file from an e-mail on a job (My email's "Save to the job" and the mail reader use it).
   node tools/tests/test_MAILFILE_fn.mjs — made-up data only. */
import { W, seed, kv, require, FN, tests, DOM } from './myemail_world.mjs';
import path from 'path';
const MF = require(path.join(FN, '_lib/mailfile.js')), NM = require(path.join(FN, '_lib/nomoney.js'));
const T = tests('MAILFILE'), ok = T.ok, LIST = MF.KEY;
const f = (name, words, type) => ({ name, type: type || 'application/pdf', bytes: Buffer.from(words || name) });
const go = (o, file) => MF.fileToJob(Object.assign({ mailbox: 'pat.pm' + DOM, msgId: 'g1', mid: '<a1@mail.test>', pid: 'P1', by: 'pat.pm' + DOM, subject: 'Oak Kitchen', from: 'jo@reed.test', at: '2026-12-01T15:00:00Z', file }, o));
seed();
let r = await go({}, f('Oak kitchen floor plan.pdf', 'plan-bytes'));
ok('a plan is put on the job', r.ok && r.added && !r.already && r.pid === 'P1' && !!r.docId, r);
let l = kv(LIST) || [], d = l[0] || {};
ok('the record is staff only, never the portal, hidden from subs', d.portalShare === false && d.staffOnly === true && d.hideSubs === true, d);
ok('it carries sender, date, mailbox, message id, hash, kind', d.from === 'jo@reed.test' && d.mailbox === 'pat.pm' + DOM && d.mid === '<a1@mail.test>' && /^[0-9a-f]{64}$/.test(d.sha256) && d.kind === 'plan' && d.dir === 'in' && !!d.at, d);
ok('the exact bytes are stored under their hash', d.ref === 'sb:crm-files/' + d.sha256 + '.pdf' && String(W.FILES[d.sha256 + '.pdf']) === 'plan-bytes', d.ref);
r = await go({ mailbox: 'ann.apm' + DOM, msgId: 'g9', mid: '<b7@mail.test>' }, f('copy (2).pdf', 'plan-bytes'));
l = kv(LIST); ok('the same file from another mailbox: one record, "also came to" added', r.ok && r.already && !r.added && r.docId === d.id && l.length === 1 && l[0].also.length === 1 && l[0].also[0].mailbox === 'ann.apm' + DOM && l[0].also[0].mid === '<b7@mail.test>', { r, l });
r = await go({ mailbox: 'ann.apm' + DOM, msgId: 'g9', mid: '<b7@mail.test>' }, f('copy (2).pdf', 'plan-bytes')); ok('the same mail twice adds no second line', kv(LIST)[0].also.length === 1);
r = await go({ pid: 'P2' }, f('Oak kitchen floor plan.pdf', 'plan-bytes')); ok('the same file on another job is its own record', r.added && kv(LIST).length === 2 && r.docId !== d.id, r);
const two = await Promise.all([go({}, f('permit.pdf', 'permit-bytes')), go({ mailbox: 'ann.apm' + DOM, mid: '<c@x.test>' }, f('permit.pdf', 'permit-bytes'))]);
ok('two at the same moment make one record', two.every(x => x.ok) && two.filter(x => x.added).length === 1 && kv(LIST).filter(x => x.kind === 'permit').length === 1, two);
kv('gc_sent_pdfs', [{ id: 's1', pid: 'P1', sha256: MF.sha(Buffer.from('sent-bytes')), ref: 'x' }]);
r = await go({}, f('scope drawing.pdf', 'sent-bytes')); ok('a PDF already kept on the job as "sent" is not added again', r.ok && r.already && !r.added, r);
const kinds = [['Certificate of Insurance.pdf', 'coi'], ['Building permit 2214.pdf', 'permit'], ['Signed contract.pdf', 'contract'], ['Proposal rev2.pdf', 'estimate'], ['Adjuster claim letter.pdf', 'insurance'], ['readme.pdf', 'other']];
for (const [n, k] of kinds) { r = await go({ subject: 'see attached' }, f(n, n)); const x = kv(LIST).find(y => y.id === r.docId); ok('kind: ' + n + ' = ' + k, x && x.kind === k, x || r); }
r = await go({}, f('IMG_1.jpg', 'jpg', 'image/jpeg')); ok('kind: a picture = photo', kv(LIST).find(y => y.id === r.docId).kind === 'photo');
ok('an estimate and a contract are priced papers: hidden from a super and an APM by the one rule', kv(LIST).filter(x => /estimate|contract/.test(x.kind)).every(x => NM.docPriced(x)) && !NM.docPriced(kv(LIST)[0]));
const n0 = kv(LIST).length, f0 = Object.keys(W.FILES).length;
for (const [n, k] of [['Invoice 445.pdf', 'invoice'], ['Store receipt.pdf', 'receipt'], ['Payment confirmation.pdf', 'payment'], ['scan.pdf', 'invoice', 'Invoice for Oak Kitchen']]) { r = await go({ subject: n === 'scan.pdf' ? 'Invoice 9 Oak Kitchen' : 'x' }, f(n, n)); ok('money: ' + n + ' books nothing and says money', r.ok === false && r.money === true && r.kind === k, r); }
ok('no money paper was filed or stored', kv(LIST).length === n0 && Object.keys(W.FILES).length === f0);
for (const n of ['W-2 2025.pdf', 'W9.pdf', 'Paystub Nov.pdf', 'Bank statement.pdf', 'voided check.pdf', 'Doctors note medical.pdf', 'Gabriel_Resume.pdf', 'Direct deposit form.pdf', '1099.pdf']) { r = await go({}, f(n, n)); ok('private: ' + n + ' is refused with a reason', r.ok === false && r.private === true && !!r.why, r); }
ok('nothing private was filed or stored', kv(LIST).length === n0 && Object.keys(W.FILES).length === f0);
for (const p of ['PD', 'PA', 'PX', 'NOPE', '']) { r = await go({ pid: p }, f('plan.pdf', 'other-plan')); ok('job "' + p + '" (deleted, archived or unknown) is refused', r.ok === false && !!r.why && !r.money, r); }
r = await go({}, { name: 'empty.pdf', type: 'application/pdf', bytes: Buffer.alloc(0) }); ok('an empty file is refused', r.ok === false && !!r.why);
r = await go({}, f('run.exe', 'MZ', 'application/x-msdownload')); ok('a program is refused', r.ok === false && !!r.why, r);
const w0 = W.T.gc_kv.projects; delete W.T.gc_kv.projects; r = await go({}, f('plan.pdf', 'p3')); ok('job list not readable: nothing is filed', r.ok === false && kv(LIST).length === n0, r); W.T.gc_kv.projects = w0;
r = await MF.toMoney({ mailbox: 'pat.pm' + DOM, msgId: 'g5', mid: '<inv@x.test>', subject: 'Invoice 445', kind: 'invoice', by: 'pat.pm' + DOM }); const q = kv('gc_mail_money_q') || [];
ok('money goes to the money reader’s own list, once', r.ok && q.length === 1 && q[0].box === 'pat.pm' + DOM && q[0].id === 'g5' && q[0].asked === 'sub_invoice', q);
await MF.toMoney({ mailbox: 'pat.pm' + DOM, msgId: 'g5', mid: '<inv@x.test>', subject: 'Invoice 445', kind: 'invoice', by: 'pat.pm' + DOM }); ok('asked twice: still once', kv('gc_mail_money_q').length === 1);
ok('no text, e-mail or push went out', !W.SENT.length && !W.RESEND.length && !W.OUT.length, W.OUT);
T.end();
