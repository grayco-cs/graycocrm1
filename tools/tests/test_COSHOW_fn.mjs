/* COSHOW (12/24): a change-order invoice whose work was marked done. (1) In the short time before its approval card exists the customer does not see it;
   (2) one that is stuck on "waiting for approval" with no approval open is a line on Data check, with "Show it to the customer" — a person's tap, and
   that tap causes no text. The rules only, made-up data. Usage: node test_COSHOW_fn.mjs */
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const R = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), A = createRequire(import.meta.url)(R + '/acctans-core.js'), H = A.hold;
let n = 0, bad = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log(c ? '  ok  ' : '  FAIL', t, c ? '' : JSON.stringify(x)); };
const NOW = Date.parse('2026-12-24T18:00:00Z'), ago = m => new Date(NOW - m * 6e4).toISOString(), I = o => Object.assign({ id: 'R3', pid: 'P1', type: 'client', drawType: 'change_order', coId: 'CO1', invNum: '7003', amt: 1500, status: 'sent', date: '2026-12-20', sentDate: '2026-12-20', coWorkDone: { by: 'PM', at: ago(5) }, coWaitReleasedAt: ago(5) }, o);
const card = st => ({ id: 'appr_inv_R3', kind: 'invoice', status: st, meta: { invoiceId: 'R3' } }), why = (r, o) => H.why(r, Object.assign({ now: NOW, cards: [], seen: [] }, o));
console.log('1. before the approval card exists');
ok(why(I()) === 'waiting for approval', 'work done 5 minutes ago, no card yet: not shown', why(I()));
ok(!why(I({ coWaitReleasedAt: ago(25 * 60) })), 'a day later without a card: shown'); ok(!why(I(), { seen: ['R3'] }), 'the customer already saw it: stays'); ok(!why(I(), { cards: [card('sent')] }), 'approved: shown'); ok(!!why(I(), { cards: [card('waiting')] }), 'its card waits: not shown');
ok(!why(I(), { wanted: () => false }), 'this job makes no approval cards: shown'); ok(!why(I({ payments: [{ id: 'a', amount: 700, date: '2026-12-24' }] })), 'money came in on it: shown');
console.log('2. stuck');
const st = I({ status: 'pending', coWaitReleasedAt: ago(60) }), stuck = (r, o) => H.stuckCO ? H.stuckCO(r, Object.assign({ now: NOW, cards: [], seen: [], loaded: true }, o)) : null;
ok(stuck(st) === true, 'was sent, work done, "pending", no approval anywhere: listed', stuck(st));
for (const [t, r, o] of [['an approval waits', st, { cards: [card('waiting')] }], ['an approval was refused', st, { cards: [card('rejected')] }], ['the customer already sees it', st, { seen: ['R3'] }], ['the approvals are not read yet', st, { loaded: false }], ['what customers saw is not read yet', st, { seen: null }], ['never sent before', I({ status: 'pending', coWaitReleasedAt: ago(60), sentDate: '' }), {}], ['the work is not marked done', I({ status: 'pending', coWorkDone: null, coWaitReleasedAt: '' }), {}], ['an ordinary invoice', I({ status: 'pending', coId: '', drawType: 'progress' }), {}], ['just now (its card may be on the way)', I({ status: 'pending' }), {}], ['voided', I({ status: 'void', coWaitReleasedAt: ago(60) }), {}], ['paid', I({ status: 'pending', coWaitReleasedAt: ago(60), paid: true }), {}]]) ok(stuck(r, o) === false, 'not listed: ' + t, stuck(r, o));
const sh = H.showCO ? H.showCO(I({ status: 'pending' }), 'Demo Office', ago(0)) : {}; ok(sh.status === 'sent' && sh.shownBy === 'Demo Office' && sh.amt === 1500 && !why(sh) && !stuck(sh), 'one tap: sent, and the customer sees it at once', sh);
const ui = fs.readFileSync(R + '/onesource.js', 'utf8'); ok(/Show it to the customer/.test(ui) && /No text or e-mail/.test(ui), 'the button says that no text or e-mail goes out');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
