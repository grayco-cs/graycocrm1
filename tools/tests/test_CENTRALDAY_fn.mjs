// A payment typed in at 9 PM in Memphis is dated today, not tomorrow (after 6 PM the old day stamp was already the next day),
// so the customer's statement counts it the same evening.   Run: node tools/tests/test_CENTRALDAY_fn.mjs [index.html]
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), t = fs.readFileSync(process.argv[2] || path.join(root, 'index.html'), 'utf8'), req = createRequire(import.meta.url);
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const Real = Date, at = iso => { const ms = Real.parse(iso); globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(ms); } static now() { return ms; } }; };
const src = (t.match(/function _gcPLToday\(\)\{.*?\}\n/) || [''])[0], day = () => (0, eval)('(' + src.trim() + ')')();
at('2026-12-24T03:00:00Z'); ok(day() === '2026-12-23', 'winter, 9 PM on the 23rd: the payment window says the 23rd', day());
at('2026-07-02T02:30:00Z'); ok(day() === '2026-07-01', 'summer, 9:30 PM on the 1st: the 1st', day());
at('2026-12-23T15:00:00Z'); ok(day() === '2026-12-23', 'in the morning: the same day', day());
at('2026-12-24T03:00:00Z');
const ST = req(path.join(root, 'netlify/functions/_lib/statement.js')), data = { projects: [{ id: 'P', name: 'Sample' }], customers: [], invs: [{ id: 'I', pid: 'P', type: 'client', invNum: '1', amt: 500, status: 'sent', date: '2026-12-01', sentDate: '2026-12-01' }, { id: 'J', pid: 'P', type: 'client', invNum: '2', amt: 100, status: 'sent', date: '2026-12-24', sentDate: '2026-12-24' }] };
const s = ST.build(data, { pid: 'P' }); ok(s && s.today === '2026-12-23' && s.balanceDue === 500, 'the statement made at 9 PM is dated today', s && [s.today, s.balanceDue]);
globalThis.Date = Real;
const bad = t.match(/(paidDate|sentDate|recvDate)['"]?:[^,}]{0,60}new Date\(\)\.toISOString\(\)\.(slice\(0, ?10\)|split\('T'\)\[0\])|kind:(opts\.kind\|\|'expense'|'payroll'), date:opts\.date\|\|new Date\(\)\.toISOString/g) || [];
ok(!bad.length, 'no paid, sent, received or register day is stamped a day ahead in the evening', bad.map(x => x.slice(0, 60)));
console.log(`CENTRALDAY: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
