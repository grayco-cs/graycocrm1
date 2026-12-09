// test_PAYBACK_fn.mjs [build-dir] — patch PAYBACK, the rules (netlify/functions/_lib/payback.js = index.html's <script id="gc-patch-payback">).
// Owner 12/9: "track which cards are ours so if another card is used for our jobs we have a notification to admin and office sometimes an
// employees or office pays cuz we can't and we need to track it to payback". MADE-UP names, numbers and e-mails only.
//   A. company cards: only the last 4 kept; 💎 Credit cards' list counts; archived kept (ours for what was bought before it was archived).
//   B. owed back?: a card that is not ours → yes; ours → no; no last 4 → never guessed; no card list yet → no; a statement line → no;
//      cash by an employee → yes, by an owner / automatic → no; "I paid with my own money" → always; before `since` → no; void / archived → no.
//   C. the list: per person, items + total; paid back (date + method) and not owed are kept forever — even when the purchase is gone;
//      the purchase's amount / job are never touched (the model only reads).
//   D. To-Do: ONE per owed purchase for the company (vis company); the employee's own line only (vis who); none once paid.
//   E. role gate; the page carries the same rule; the patch is idempotent; no pop-ups / model names / navy / secrets / cloud timers in the new code.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const P = require(path.join(BUILD, 'netlify/functions/_lib/payback.js'));
const USERS = [{ name: 'Owner Demo', email: 'owner@example.test', role: 'Admin', payType: 'owner' }, { name: 'Office Demo', email: 'office@example.test', role: 'Office Manager' },
  { name: 'Demo Painter', email: 'painter@example.test', role: 'Field' }, { name: 'Demo PM', email: 'pm@example.test', role: 'Project Manager' }];
const PROJ = [{ id: 'PJ1', name: 'Demo Kitchen' }, { id: 'PJ2', name: 'Lee Bath' }];
const D = '2026-12-10', AT = '2026-12-10T15:00:00.000Z';

console.log('A. company cards');
const CARDS = P.cards({ items: { c1: { type: 'Visa', last4: '4111-1111-1111-9876', nickname: 'Main Visa', holder: 'Owner Demo', company: 'construction' }, c2: { type: 'Amex', last4: '5555', archived: true, archivedAt: '2026-12-05' } } },
  [{ id: 'CARD1', name: 'Fuel card', issuer: 'WEX', last4: '7777', active: true }, { id: 'CARD2', name: 'no number', last4: '' }]);
ok(CARDS.length === 3 && CARDS.find(c => c.id === 'c1').last4 === '9876' && !/4111/.test(JSON.stringify(CARDS)), 'A1 only the last 4 are kept (a longer number is cut to its last 4)', CARDS);
ok(CARDS.some(c => c.id === 'CARD1' && c.last4 === '7777' && c.legacy) && !CARDS.some(c => c.id === 'CARD2'), 'A2 the cards already in 💎 Credit cards count (one without a last 4 does not)');
ok(P.companyCard('9876', D, CARDS) && P.companyCard('5555', '2026-12-04', CARDS) && !P.companyCard('5555', '2026-12-08', CARDS), 'A3 an archived card is ours for what was bought on or before the day it was archived, not after');
ok(P.cleanCard({ last4: '1234', company: 'mitigation' }).company === 'mitigation' && P.companyLabel('environmental') === 'Environmental' && P.cleanCard({ last4: '1234', company: 'nope' }).company === '', 'A4 company: GrayCo / Mitigation / Environmental');

console.log('B. owed back?');
const ctx = { cards: CARDS, users: USERS, since: '2026-12-09' };
const E = (o) => Object.assign({ id: 'X', vendor: 'Home Depot', amt: 54.1, date: D, enteredAt: AT, pid: 'PJ1', postedBy: 'Demo Painter', postedByEmail: 'painter@example.test' }, o);
ok((P.owedOf(E({ paidWith: 'card', cardType: 'Visa', cardLast4: '1234' }), ctx) || {}).why === 'card', 'B1 card …1234 not ours → owed back (personal card)');
ok(P.owedOf(E({ paidWith: 'card', cardType: 'Visa', cardLast4: '9876' }), ctx) === null, 'B2 card …9876 is ours → not owed');
ok(P.owedOf(E({ paidWith: 'card', cardType: 'Visa', cardLast4: '' }), ctx) === null && P.owedOf(E({ paidWith: 'card' }), ctx) === null, 'B3 card with no readable last 4 → never guessed');
ok(P.owedOf(E({ paidWith: 'card', cardLast4: '1234' }), { cards: [], users: USERS }) === null && P.owedOf(E({ paidWith: 'card', cardLast4: '1234' }), { cards: null, users: USERS }) === null, 'B4 no card list (empty / not loaded) → no card decision');
ok(P.owedOf(E({ paidWith: 'card', cardLast4: '1234', source: 'creditcard' }), ctx) === null || P.owedOf(E({ source: 'creditcard', payMethod: 'Credit Card' }), ctx) === null, 'B5 a company card statement line is never owed');
ok((P.owedOf(E({ paidWith: 'cash' }), ctx) || {}).why === 'cash', 'B6 cash posted by an employee → pay back');
ok((P.owedOf(E({ paidWith: 'cash', postedBy: 'Office Demo', postedByEmail: 'office@example.test' }), ctx) || {}).why === 'cash', 'B7 cash posted by the office → pay back (the office pays sometimes too)');
ok(P.owedOf(E({ paidWith: 'cash', postedBy: 'Owner Demo', postedByEmail: 'owner@example.test' }), ctx) === null, 'B8 cash posted by an owner → not a pay-back');
ok(P.owedOf(E({ paidWith: 'cash', postedBy: '', postedByEmail: '', by: 'receipts@ (automatic)' }), ctx) === null, 'B9 cash on an automatic e-mailed receipt (nobody known) → not guessed');
ok((P.owedOf(E({ paidOwn: true, paidWith: 'card', cardLast4: '9876', enteredAt: '2025-01-01T00:00:00Z', date: '2025-01-01' }), ctx) || {}).why === 'own', 'B10 "I paid with my own money" → always (even with an old date / a card that looks like ours)');
ok(P.owedOf(E({ paidWith: 'card', cardLast4: '1234', enteredAt: '2026-11-01T00:00:00Z', date: '2026-11-01' }), ctx) === null, 'B11 before the start date → not looked at');
ok(P.owedOf(E({ paidWith: 'cash', archived: true }), ctx) === null && P.owedOf(E({ paidWith: 'cash', status: 'void' }), ctx) === null && P.owedOf(E({ paidWith: 'cash', amt: 0 }), ctx) === null, 'B12 archived / void / $0 → nothing');
ok(P.owedOf(E({ paidWith: 'charge' }), ctx) === null && P.owedOf(E({ paidWith: 'check' }), ctx) === null && P.owedOf(E({ paidWith: 'unknown' }), ctx) === null, 'B13 charge account / check / unknown → not a pay-back');
ok(P.poster({ lejBy: 'Demo PM', lejByEmail: 'pm@example.test' }).email === 'pm@example.test' && P.poster({ by: 'receipts@ (automatic)' }).name === '', 'B14 the poster: who posted it (never "automatic")');

console.log('C. the pay-back list');
const EXP = [
  E({ id: 'E1', paidWith: 'card', cardType: 'Visa', cardLast4: '1234', amt: 54.1, receipt: true, receiptDocId: 'DOC1' }),
  E({ id: 'E2', paidWith: 'cash', amt: 20, pid: 'PJ2', vendor: "Lowe's" }),
  E({ id: 'E3', paidOwn: true, amt: 100, postedBy: 'Office Demo', postedByEmail: 'office@example.test' }),
  E({ id: 'E4', paidWith: 'card', cardLast4: '9876', amt: 300 }),
  E({ id: 'E5', paidWith: 'card', cardLast4: '2222', amt: 15, postedBy: '', postedByEmail: '', by: 'receipts@ (automatic)', receipt: 'sb:receipts/demo.pdf' })
];
const before = JSON.stringify(EXP);
let M = P.build({ expenses: EXP, cards: CARDS, records: {}, projects: PROJ, users: USERS, since: '2026-12-09' });
const pnt = M.people.find(g => g.name === 'Demo Painter'), off = M.people.find(g => g.name === 'Office Demo'), unk = M.people.find(g => g.unknown);
ok(M.count === 4 && M.total === 189.1, 'C1 four purchases owed back, $189.10 in all (the company card one is not)', { count: M.count, total: M.total });
ok(pnt && pnt.total === 74.1 && pnt.owed.length === 2 && pnt.owed.some(i => i.job === 'Lee Bath' && i.store === "Lowe's"), 'C2 per person: Demo Painter $74.10 (2 items, store + job)', pnt);
ok(off && off.total === 100 && unk && unk.owed[0].id === 'E5' && M.people[M.people.length - 1].unknown, 'C3 the office person has their own; an unknown poster is "who paid?" (last)');
ok(pnt.owed.find(i => i.id === 'E1').receipt.doc === 'DOC1' && unk.owed[0].receipt.ref === 'sb:receipts/demo.pdf', 'C4 each item keeps its receipt (photo id / file)');
const recs = { items: { E1: { status: 'paid', who: 'Demo Painter', whoEmail: 'painter@example.test', paidOn: '2026-12-12', method: 'zelle', by: 'Office Demo', at: AT, snap: P.snapOf(pnt.owed.find(i => i.id === 'E1')) },
  E9: { status: 'paid', who: 'Demo Painter', whoEmail: 'painter@example.test', paidOn: '2026-12-11', method: 'check', snap: { date: '2026-12-10', store: 'Old store', amount: 9.99, job: 'Demo Kitchen', why: 'cash' } },
  E2: { status: 'notowed', who: 'Demo Painter', note: 'company cash', at: AT } } };
M = P.build({ expenses: EXP, cards: CARDS, records: recs, projects: PROJ, users: USERS });
const pnt2 = M.people.find(g => g.name === 'Demo Painter');
ok(pnt2.total === 0 && pnt2.paid.length === 2 && pnt2.paid.some(i => i.id === 'E1' && i.method === 'zelle' && i.paidOn === '2026-12-12') && pnt2.notOwed.length === 1, 'C5 paid back (date + method) and not owed leave the owed list and stay in the history', pnt2);
ok(pnt2.paid.some(i => i.id === 'E9' && i.gone && i.amount === 9.99), 'C6 kept forever: a paid record whose purchase is gone still shows (its snapshot)');
ok(JSON.stringify(EXP) === before, 'C7 the purchases are only read — their amount and job are never changed');
const M3 = P.build({ expenses: [E({ id: 'E6', paidWith: 'card', cardLast4: '1234', payBack: { status: 'paid', on: '2026-12-12', method: 'adp' } })], cards: CARDS, records: {}, projects: PROJ, users: USERS });
ok(M3.count === 0 && M3.items[0].status === 'paid' && M3.items[0].method === 'adp', 'C8 the purchase\'s own stamp (what the employee\'s phone sees) counts as paid back');
ok(P.METHODS.map(m => m[1]).join('|') === 'Check|ADP reimbursement|Cash|Zelle', 'C9 methods: check / ADP reimbursement / cash / Zelle');

console.log('D. To-Do');
M = P.build({ expenses: EXP, cards: CARDS, records: {}, projects: PROJ, users: USERS });
const tc = P.todo(M, { company: true, name: 'Office Demo', email: 'office@example.test' });
const co = tc.filter(t => t.vis === 'company');
ok(co.length === 4 && new Set(co.map(t => t.key)).size === 4, 'D1 ONE company To-Do per owed purchase (owners / admins + office)', co.map(t => t.key));
const t1 = co.find(t => t.key === 'payback:E1');
ok(t1 && t1.title === '💳 Demo Painter paid $54.10 at Home Depot for Demo Kitchen with their own card …1234 — pay them back?', 'D2 "<poster> paid $X at <store> for <job> with their own card …1234 — pay them back?"', t1 && t1.title);
ok(/paid cash \$20\.00 at Lowe's for Lee Bath — pay back\?/.test(co.find(t => t.key === 'payback:E2').title), 'D3 cash: "… paid cash … — pay back?"');
ok(tc.some(t => t.vis === 'who' && t.who[0] === 'Office Demo' && /owes you \$100\.00/.test(t.title)), 'D4 the office person gets their own line too');
const te = P.todo(M, { company: false, name: 'Demo Painter', email: 'painter@example.test' });
ok(te.length === 1 && te[0].vis === 'who' && te[0].who[0] === 'Demo Painter' && /owes you \$74\.10 — 2 purchases/.test(te[0].title), 'D5 an employee: only their own line ("The office owes you $74.10 — 2 purchases")', te);
ok(P.todo(M, { company: false, name: 'Demo PM', email: 'pm@example.test' }).length === 0, 'D6 someone with nothing owed: no line, nobody else\'s');
const M2 = P.build({ expenses: EXP, cards: CARDS, records: { items: { E1: { status: 'paid', paidOn: '2026-12-12', method: 'check' } } }, projects: PROJ, users: USERS });
ok(!P.todo(M2, { company: true }).some(t => t.key === 'payback:E1'), 'D7 paid back → its To-Do is gone');

console.log('E. role gate, the page, the patch');
ok(P.canEdit({ role: 'Admin' }) && P.canEdit({ role: 'Office Manager' }) && P.canEdit({ role: 'x', payType: 'owner' }) && !P.canEdit({ role: 'Project Manager' }) && !P.canEdit({ role: 'Field' }) && !P.canEdit({ role: 'Estimator' }), 'E1 owners / admins and the office only (by role)');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const lib = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/payback.js'), 'utf8').trimEnd();
const tail = fs.readFileSync(path.join(BUILD, 'tools/payback_tail.js'), 'utf8').trimEnd();
ok(html.indexOf('<script id="gc-patch-payback">\n' + lib + '\n</script>') >= 0 && html.indexOf(tail) >= 0, 'E2 the page carries the same rule file and the screen word for word');
ok(html.split('/* patch PAYBACK */').length === 4 && html.split('id="_lePayMe"').length === 2 && html.split('window._gcPayback.stamp(exp, ov)').length === 2 && html.split('W._gcPayback.stampMail(e, rec)').length === 2, 'E3 Log Expense: the checkbox + the stamp once; the e-mailed receipt stamp once');
const tmp = '/dev/shm/payback_idem_' + process.pid + '.html'; fs.copyFileSync(path.join(BUILD, 'index.html'), tmp);
const out = execFileSync('python3', [path.join(BUILD, 'tools/patch_PAYBACK.py'), tmp]).toString(); fs.unlinkSync(tmp);
ok(/already patched/.test(out), 'E4 the patch is idempotent ("already patched")', out);
const code = (lib + '\n' + tail).replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(code), 'E5 no alert() / confirm() / prompt()');
ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(lib + tail), 'E6 no model names');
ok(!/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1e3a5f|#0a1628/i.test(lib + tail), 'E7 no navy in the new staff screens');
ok(!/eyJ[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{10,}|re_[A-Za-z0-9]{16,}/.test(lib + tail), 'E8 no keys / secrets');
ok(!/fetch\s*\(/.test(lib) && !/setTimeout|setInterval/.test(lib), 'E9 the rule is pure (no network, no timers)');
const si = (tail.match(/SI\(function\(\)\{[^\n]*\}, \d+\)/g) || []);
ok(si.length === 1 && !/load|kvGet|fetch/.test(si[0]), 'E10 the only page timer paints the button (no cloud read on a timer)', si);
ok(!/_gcNotify|sms|text\(|sendText|mail-center|\/send/i.test(code.replace(/textContent/g, '')), 'E11 in-app only: no text / e-mail / push from this patch');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
