// test_FINALLEFT_fn.mjs [repo] [older repo] — the draws and the final invoice the CRM makes bill exactly what is left: contract with approved change orders minus what is billed,
// never below zero (patch FINALLEFT). Made-up jobs. With an older repo it prints the table before / after.
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || '.'), OLD = process.argv[3] && path.resolve(process.argv[3]);
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const J = o => Object.assign({ id: 'J1', name: 'Sample Job', client: 'Nora Sample', contract: 10000, drawSchedule: '50/50', status: 'active' }, o);
const I = (amt, o) => Object.assign({ id: 'I' + Math.random(), pid: 'J1', type: 'client', drawType: 'Deposit', amt, status: 'sent' }, o), C = (amt, status, o) => Object.assign({ id: 'C' + Math.abs(amt), pid: 'J1', amt, status }, o);
/* name, job, invoices, change orders, what the final invoice must be (0 = none) */
const CASES = [
  ['nothing billed, no change order', J(), [], [], 10000],
  ['signed extra work 1,500', J(), [], [C(1500, 'approved')], 11500],
  ['signed less work 1,000', J(), [], [C(-1000, 'approved')], 9000],
  ['unsigned change order 1,500', J(), [], [C(1500, 'pending')], 10000],
  ['change order marked "unsigned"', J(), [], [C(1500, 'unsigned')], 10000],
  ['deposit 3,000 sent', J(), [I(3000)], [], 7000],
  ['deposit 3,000 sent, signed extra 1,500', J(), [I(3000)], [C(1500, 'approved')], 8500],
  ['part paid: 5,000 billed, 2,000 of it paid', J(), [I(5000, { status: 'partial', paidAmt: 2000 })], [], 5000],
  ['5,000 paid, signed less work 1,000', J(), [I(5000, { status: 'paid', paid: true })], [C(-1000, 'approved')], 4000],
  ['insurance: deductible 1,000 billed, signed extra 1,500', J({ jobType: 'Insurance', deductible: 1000 }), [I(1000, { drawType: 'Deductible', status: 'paid' })], [C(1500, 'approved')], 10500],
  ['extra 1,500 already on its own invoice', J(), [I(3000), I(1500, { drawType: 'change_order', coId: 'C1500' })], [C(1500, 'approved')], 7000],
  ['less work 1,000 with its own minus draft', J(), [I(3000), I(-1000, { drawType: 'change_order', coId: 'C1000', status: 'draft' })], [C(-1000, 'approved')], 6000],
  ['a voided 3,000 invoice', J(), [I(3000, { status: 'void' })], [], 10000],
  ['a 3,000 draft still open', J(), [I(3000, { status: 'draft' })], [], 7000],
  ['fully billed, signed less work 1,000', J(), [I(10000)], [C(-1000, 'approved')], 0],
  ['fully billed, signed extra 1,500', J(), [I(10000)], [C(1500, 'approved')], 1500]
];
const between = (h, a, z) => { const i = h.indexOf(a); if (i < 0) throw new Error('not found: ' + a); return h.slice(i, h.indexOf(z, i)); };
function world(root){
  const h = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), st = { invs: [] };
  const el = () => ({ style: {}, setAttribute(){}, appendChild(){}, addEventListener(){} }), doc = { addEventListener(){}, getElementById(){ return null; }, querySelector(){ return null; }, querySelectorAll(){ return []; }, createElement: el, head: el(), body: el(), documentElement: el() };
  const w = { document: doc, console: { log(){}, warn(){}, error(){} }, localStorage: { getItem(){ return null; }, setItem(){} }, _crm: { projects: [], invoices: [], changeOrders: [] }, addEventListener(){}, setTimeout: () => 0, clearTimeout(){}, setInterval: () => 0, JSON, Math, Date, String, Array, Object, RegExp, Promise, Number, Boolean, parseFloat, parseInt, isFinite, isNaN };
  w.window = w; vm.createContext(w); w._gcMoneyStrip = { core: null };
  const ms = require(path.join(root, 'moneystrip.js')); w._gcMoneyStrip = { core: ms, toBill: ms.toBill && ((p, o) => ms.toBill(p, (o && o.invs) || w._crm.invoices, w._crm.changeOrders)) };
  for (const [a, z] of [['window._gcValidDraws = function', '\n// ── INVOICE SAFETY'], ['window._gcDrawMilestones = function', '\n};'], ['window._gcDrawInvoiced = function', '\n};'], ['window._gcClientInvoiced = function', '\n};'], ['window._gcCreateFinalInvoice = function', '\n};'], ['window._gcCreateDrawInvoice = function', '\n};']]) vm.runInContext(between(h, a, z) + '\n};'.slice(z === '\n};' ? 0 : 3), w);
  vm.runInContext(between(h, '<script id="gc-patch-payterms2">', '\n</script>').slice('<script id="gc-patch-payterms2">'.length), w);
  vm.runInContext(between(h, '<script id="gc-patch-propterms">', '\n</script>').slice('<script id="gc-patch-propterms">'.length), w);
  w._setInvoices = fn => { st.made = fn(w._crm.invoices).slice(w._crm.invoices.length); }; w._gcMergeInvoices = l => { st.made = l; }; w._setProjects = () => {};
  const set = (p, invs, cos) => { st.made = []; w._crm.projects = [p]; w._crm.invoices = invs; w._crm.changeOrders = cos; };
  const GD = require(path.join(root, 'netlify/functions/_lib/gcdocs.js')); let card = null; Object.assign(GD._D, { now: Date.now, queue: async c => { card = c; return true; }, pmOf: () => null });
  return {
    final: (p, i, c) => { set(p, i, c); const r = w._gcCreateFinalInvoice(p); return r ? r.amt : 0; },
    draw: (p, i, c, n) => { set(p, i, c); const r = w._gcCreateDrawInvoice(p, w._gcDrawMilestones(p).find(m => m.n === n)); return r ? r.amt : 0; },
    plan: (p, i, c, pct) => { set(p, i, c); const r = w._gcPropTerms.makeDrawInvoice(p, pct, 'milestone'); return r ? { amt: r.amt, sum: Math.round(r.drawLines.reduce((a, x) => a + x.amt, 0) * 100) / 100, ids: Array.from(r.drawIds).join(), desc: r.desc } : { amt: 0 }; },
    drag: (p, i, c) => { set(p, i, c); const r = w._gcPayTerms2.core.plan(p, 60, 100, i, '2027-01-05', c); return /final|draw|bill/.test(r.what) ? r.amt : 0; },
    server: async (p, i, c) => { card = null; const r = await GD.finalCard({ projects: [p], invs: i, cos: c }, Object.assign({ payOnCompletion: true }, p)); return r && card ? card.meta.apply.data.invoice.amt : 0; }
  };
}
const N = world(ROOT), O = OLD ? world(OLD) : null, m = v => v ? '$' + Number(v).toLocaleString('en-US') : 'none', T = [];
for (const [name, p, i, c, want] of CASES) {
  const n = { final: N.final(p, i, c), drag: N.drag(p, i, c), server: await N.server(p, i, c) };
  ok(n.final === want && n.drag === want && n.server === want, name + ' → ' + m(want), n);
  if (O) T.push([name, m(O.final(p, i, c)), m(O.drag(p, i, c)), m(await O.server(p, i, c)), m(want)]);
}
{ const p = J({ drawSchedule: '25/50/25' }), co = [C(1000, 'approved')];
  const a = N.draw(p, [], co, 1), b = N.draw(p, [I(a, { drawType: 'Draw 1 (25%)' })], co, 2); const bi = [I(a, { drawType: 'Draw 1 (25%)' }), I(b, { drawType: 'Draw 2 (50%)' })], z = N.draw(Object.assign({}, p, { billedDraws: [1, 2] }), bi, co, 3);
  ok(a === 2750 && b === 5500 && z === 2750, 'three draws 25/50/25 with a signed extra 1,000: 2,750 + 5,500 + 2,750 = 11,000', { a, b, z });
  const late = N.draw(Object.assign({}, p, { billedDraws: [1, 2] }), [I(2500, { drawType: 'Draw 1 (25%)' }), I(5000, { drawType: 'Draw 2 (50%)' })], co, 3); ok(late === 3500, 'signed after two draws: the last draw catches up, 3,500 (11,000 in all)', late);
  const over = N.draw(p, [I(9000)], [], 2); ok(over === 1000, 'a draw is never more than what is left', over); }
{ const p = o => J(Object.assign({ drawMode: 'plan', drawSchedule: '', drawPlan: { key: 'r203050', total: 10000 } }, o)), two = [I(2000, { drawIds: ['d1'] }), I(3000, { drawIds: ['d2'] })], co = [C(1500, 'approved')];
  const r = [N.plan(p(), two.slice(0, 1), co, 60), N.plan(p(), two, [], 100), N.plan(p(), two, co, 100), N.plan(p(), two, [C(-1000, 'approved')], 100), N.plan(p(), two, [C(1500, 'pending')], 100), N.plan(p(), two.concat(I(1500, { drawType: 'change_order', coId: 'C1500' })), co, 100), N.plan(p(), two.concat(I(800, { drawType: 'Progress' })), [], 100), N.plan(p(), two, [C(-5000, 'approved')], 100)];
  ok(r.map(x => x.amt).join() === '3000,5000,6500,4000,5000,5000,4200,0' && r.every(x => !x.amt || x.sum === x.amt) && r[2].ids === 'd3' && /change orders/.test(r[2].desc), 'a proposal schedule 20/30/50: the second draw as agreed; the last one + signed extra, − signed less work, − what another invoice billed; the lines add up', r); }
if (O) { console.log('\n| Job (contract $10,000) | Final invoice before | Slider to 100% before | Pay-on-completion before | Now, all three |\n|---|---|---|---|---|'); T.forEach(r => console.log('| ' + r.join(' | ') + ' |')); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
