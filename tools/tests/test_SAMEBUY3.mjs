// test_SAMEBUY3.mjs — owner 12/23: "redownloading things 77 times". Found with test_DATALOAD (WLOG=expenses): with THREE look-alike purchases (the same vendor, amount and
// week — three dumpster fees) the "same purchase?" check named the 1st, then the 2nd, then the 1st again as the look-alike, for ever: every round saved the whole expense
// list, every other computer downloaded it again, and each round could overtake someone else's edit. Now the answer settles after one round. Made-up data only.
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), SB = require(path.resolve('netlify/functions/_lib/samebuy.js'));
let p = 0, f = 0; const ok = (c, m, i) => { c ? p++ : f++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 400))); };
const E = (id, x) => Object.assign({ id, vendor: 'Demo Dumpsters', amt: 100, date: '2026-12-10', createdAt: '2026-12-1' + id.slice(1) + 'T00:00:00Z' }, x);
const apply = (l, r) => l.map(e => { const x = r.flag.find(q => q.id === e.id); return x ? Object.assign({}, e, { maybeDupOf: x.other }) : e; });
for (const n of [2, 3, 6]) { let l = Array.from({ length: n }, (_, i) => E('E' + i)); l = apply(l, SB.sweep(l)); const r2 = SB.sweep(l); ok(l.slice(1).every(e => e.maybeDupOf === 'E0') && !r2.flag.length, n + ' look-alikes: all point at the first one, the second round has nothing to do', [l.map(e => e.maybeDupOf), r2.flag]); }
{ let l = [E('E0'), E('E1'), E('E2', { maybeDupOf: 'E1' })], k = 0; for (; k < 5; k++) { const r = SB.sweep(l); if (!r.flag.length) break; l = apply(l, r); } ok(k === 1 && l[2].maybeDupOf === 'E0', 'a list left in the middle of the old see-saw settles in one round', [k, l.map(e => e.maybeDupOf)]); }
{ const l = [E('E0'), E('E1', { notSameAs: ['E0'] }), E('E2')]; ok(SB.sweep(l).flag.map(x => x.id + x.other).join() === 'E2E0', '"not the same" still counts', SB.sweep(l).flag); }
/* the page: the very functions of index.html, auto-booking off and on */
const h = fs.readFileSync('index.html', 'utf8'), a = h.indexOf('function sbSig(l)'), b = h.indexOf('function sbChanged()', a);
for (const auto of [false, true]) { let saves = 0; const C = { expenses: [E('E0'), E('E1', { ticketNo: 'T-778899' }), E('E2', { ticketNo: 'T-778899' }), E('E3')] };
  const W = { _gcSameBuy: SB, _gcAutoOn: () => auto, _setExpenses: fn => { saves++; C.expenses = fn(C.expenses); } };
  const ctx = vm.createContext({ W, crm: () => C, moneyPerson: () => true, SB_SIG: '', arr: v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [], s: v => v == null ? '' : String(v).trim(), strs: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(), later(){}, Object, Array, Math });
  vm.runInContext(h.slice(a, b), ctx); for (let i = 0; i < 8; i++) vm.runInContext('sbSweep()', ctx);
  ok(saves >= 1 && saves <= 2, 'the page, automatic booking ' + (auto ? 'on' : 'off') + ': saved ' + saves + ' time(s) in 8 rounds, then quiet', C.expenses.map(e => [e.id, e.maybeDupOf, e._dupOf])); }
{ const src = fs.readFileSync('netlify/functions/_lib/samebuy.js', 'utf8'), i = src.indexOf('function sweep(list)'), one = src.slice(i, src.indexOf('\n}\n', i)); ok(h.includes(one), 'the page and the server carry the same check, word for word'); }
console.log('\n' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
