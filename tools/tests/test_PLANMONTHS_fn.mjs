/* A maintenance plan signed on the 29th, 30th or 31st is billed once in every month (no February without a bill and two in March), and the visits
   follow the same rule. Real code (netlify/functions/maint-scheduled.js, _lib/maint.js), made-up plan. run: node tools/tests/test_PLANMONTHS_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const req = createRequire(import.meta.url), R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..') + '/netlify/functions/';
globalThis.fetch = async () => new Response('[]', { status: 200 });
const C = req(R + 'portal.js')._core, X9 = req(R + 'portal-plus.js')._x9, S = req(R + 'maint-scheduled.js'), M = req(R + '_lib/maint.js'), run = (S._test && S._test.run) || S.run || S._run;
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 500))); };
const cp = v => JSON.parse(JSON.stringify(v)), P = { id: 'P1', name: 'Oak St', type: 'Residential', status: 'Active', client: 'Ann Lake', clientEmail: 'ann@example.test', address: '12 Oak St' };
let KV, AP; Object.assign(C, { kvRead: async ks => { const o = {}; ks.forEach(k => { if (KV[k]) o[k] = cp(KV[k]); }); return o; }, kvListUpdate: async (k, f) => { const m = f(cp(KV[k] || [])); if (m && m.list) KV[k] = m.list; return { ok: true }; },
  queueApproval: async o => { if (!AP.some(x => x.id === o.id)) AP.push(o); return true; }, officeTodo: async () => true, findProject: () => P, pmOf: () => null });
X9.readAll = async () => ({ list: cp(KV.gc_maint), data: { projects: [P], users: [] }, settings: M.settingsOf({}) });
const bills = async (signed, bpy, until) => { const c = { id: 'C1', pid: 'P1', status: 'signed', signedAt: signed + 'T16:00:00Z', planName: 'Home care', price: 1200, freq: bpy === 12 ? 'yearly' : 'quarterly', autoRenew: true, invoices: [] }; if (bpy === 12) c.billing = c.bill = 'monthly'; KV = { gc_maint: [c] }; AP = [];
  for (let t = Date.parse(signed + 'T20:00:00Z'); t <= Date.parse(until + 'T20:00:00Z'); t += 864e5) await run(t); return KV.gc_maint[0].invoices; };
const c0 = { id: 'x', freq: 'yearly', price: 1200, billing: 'monthly', bill: 'monthly' }; const per = M.billsPerYear(c0);
for (const d of ['2027-01-29', '2027-01-30', '2027-01-31', '2028-01-31']) { const inv = await bills(d, per, d.slice(0, 4) + '-07-20'), mo = inv.map(v => String(v.period).slice(0, 7));
  ok(mo.length >= (per === 12 ? 6 : 2) && new Set(mo).size === mo.length && inv.every((v, i) => !i || String(inv[i - 1].period).slice(13) === String(v.period).slice(0, 10)), 'signed ' + d + ': one bill a month, each period starts where the last one ended', inv.map(v => v.period)); }
const q = await bills('2026-11-30', 4, '2027-08-20'); ok(q.map(v => v.period.slice(0, 10)).join().startsWith('2026-11-30,2027-02-28,2027-05-30'), 'quarterly, signed Nov 30: Feb 28, May 30', q.map(v => v.period));
ok(M.nextYear('2028-02-29T12:00:00Z') === '2029-02-28' && M.nextYear('2027-01-31T12:00:00Z', 6) === '2027-07-31' && M.nextYear('2027-08-31T12:00:00Z', 6) === '2028-02-29', 'the visits: the last day of a short month', [M.nextYear('2028-02-29T12:00:00Z'), M.nextYear('2027-08-31T12:00:00Z', 6)]);
console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ok ' + n); process.exit(bad ? 1 : 0);
