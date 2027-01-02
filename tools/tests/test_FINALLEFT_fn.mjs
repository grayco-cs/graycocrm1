// test_FINALLEFT_fn.mjs [repo] [older repo] — the draws and the final invoice the CRM makes bill exactly what is left: contract with approved change orders minus what is billed,
// never below zero (patch FINALLEFT). Made-up jobs. THE check, for every way an invoice is made: all invoices the customer has at the end add up to the contract with
// its approved change orders. The customer has: every invoice the CRM's own rule shows him (onesource-core.js isCustomer); a minus paper as a draft cannot be sent
// and never reaches him; one he has comes off what he owes (portal.js view). With an older repo it prints the table before / after.
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || '.'), OLD = process.argv[3] && path.resolve(process.argv[3]);
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const J = o => Object.assign({ id: 'J1', name: 'Sample Job', client: 'Nora Sample', contract: 10000, drawSchedule: '50/50', status: 'active' }, o);
const I = (amt, o) => Object.assign({ id: 'I' + Math.random(), pid: 'J1', type: 'client', drawType: 'Deposit', amt, status: 'sent' }, o), C = (amt, status, o) => Object.assign({ id: 'C' + Math.abs(amt), pid: 'J1', amt, status }, status === 'approved' ? { signedAt: '2026-12-01T15:00:00Z' } : {}, o);   /* patch SIGNFIRST: a change order counts when the customer signed it */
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
  ['less work 1,000, its minus paper still a draft (cannot be sent)', J(), [I(3000), I(-1000, { drawType: 'change_order', coId: 'C1000', status: 'draft' })], [C(-1000, 'approved')], 6000],
  ['less work 1,000, the customer already has the minus paper', J(), [I(3000), I(-1000, { drawType: 'change_order', coId: 'C1000', status: 'pending' })], [C(-1000, 'approved')], 7000],
  ['less work 1,000, its minus paper waits for the work, then comes back', J(), [I(3000), I(-1000, { drawType: 'change_order', coId: 'C1000', status: 'draft', coWaitWas: 'pending', coWait: { at: '2027-01-02' } })], [C(-1000, 'approved')], 7000],
  ['an old imported 3,000 invoice without a type', J(), [I(3000, { type: undefined })], [], 7000],
  ['a 3,000 sub bill on the job (typed, and an old one without a type)', J(), [I(3000, { type: 'sub', sub: 'Sample Sub' }), I(2000, { type: undefined, sub: 'Sample Sub' })], [], 10000],
  ['a minus invoice of 500 typed by hand, still a draft, no change order', J(), [I(-500, { status: 'draft', drawType: '' })], [], 10000],
  ['the same draft minus, and less work of 500 signed as well', J(), [I(-500, { status: 'draft', drawType: '' })], [C(-500, 'approved')], 9500],
  ['a voided 3,000 invoice', J(), [I(3000, { status: 'void' })], [], 10000],
  ['a 3,000 draft still open', J(), [I(3000, { status: 'draft' })], [], 7000],
  ['fully billed, signed less work 1,000', J(), [I(10000)], [C(-1000, 'approved')], 0],
  ['fully billed, signed extra 1,500', J(), [I(10000)], [C(1500, 'approved')], 1500]
];
const OS = require(path.join(ROOT, 'onesource-core.js')).inv, sum = l => Math.round(l.reduce((a, x) => a + x, 0) * 100) / 100, agreed = (p, cos) => sum([p.contract].concat(cos.filter(c => c.status === 'approved').map(c => c.amt)));
/* what the customer has in the end: open drafts are sent (a minus draft cannot be), a paper that waits for its work comes back */
const has = invs => sum(invs.map(i => i.status !== 'draft' ? i : i.coWaitWas ? Object.assign({}, i, { status: i.coWaitWas }) : i.amt > 0 ? Object.assign({}, i, { status: 'sent' }) : i).filter(i => OS.isCustomer(i) && !/void/.test(i.status)).map(i => i.amt));
const withNew = (invs, amt, o) => amt > 0 ? invs.concat(I(amt, Object.assign({ drawType: 'Final', status: 'draft' }, o))) : invs;
const between = (h, a, z) => { const i = h.indexOf(a); if (i < 0) throw new Error('not found: ' + a); return h.slice(i, h.indexOf(z, i)); };
function world(root){
  const h = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), st = { invs: [] };
  const el = () => ({ style: {}, setAttribute(){}, appendChild(){}, addEventListener(){} }), doc = { addEventListener(){}, getElementById(){ return null; }, querySelector(){ return null; }, querySelectorAll(){ return []; }, createElement: el, head: el(), body: el(), documentElement: el() };
  const w = { document: doc, console: { log(){}, warn(){}, error(){} }, localStorage: { getItem(){ return null; }, setItem(){} }, _crm: { projects: [], invoices: [], changeOrders: [] }, addEventListener(){}, setTimeout: () => 0, clearTimeout(){}, setInterval: () => 0, JSON, Math, Date, String, Array, Object, RegExp, Promise, Number, Boolean, parseFloat, parseInt, isFinite, isNaN };
  w.window = w; vm.createContext(w); w._gcMoneyStrip = { core: null };
  vm.runInContext((/<script id="gc-patch-dayhere">\n([\s\S]*?)<\/script>/.exec(h) || [])[1] || '', w);   /* window._gcDay: the page has it first */
  const ms = require(path.join(root, 'moneystrip.js')); w._gcMoneyStrip = { core: ms, toBill: ms.toBill && ((p, o) => ms.toBill(p, (o && o.invs) || w._crm.invoices, w._crm.changeOrders)) };
  for (const [a, z] of [['window._gcValidDraws = function', '\n// ── INVOICE SAFETY'], ['window._gcDrawMilestones = function', '\n};'], ['window._gcDrawInvoiced = function', '\n};'], ['window._gcClientInvoiced = function', '\n};'], ['window._gcCreateFinalInvoice = function', '\n};'], ['window._gcCreateDrawInvoice = function', '\n};']]) vm.runInContext(between(h, a, z) + '\n};'.slice(z === '\n};' ? 0 : 3), w);
  vm.runInContext(between(h, '<script id="gc-patch-payterms2">', '\n</script>').slice('<script id="gc-patch-payterms2">'.length), w);
  vm.runInContext(between(h, '<script id="gc-patch-propterms">', '\n</script>').slice('<script id="gc-patch-propterms">'.length), w);
  /* the four other spots, cut out of the page */
  const has4 = h.includes('patch FINALLEFT') || true, D4 = `(function(W, window){ var s = function(v){ return v == null ? '' : String(v).trim(); }, num = function(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\\s]/g, '')); return isFinite(n) ? n : 0; }, r2 = function(n){ return Math.round((+n || 0) * 100) / 100; }, arr = function(v){ return Array.isArray(v) ? v : []; }, money = function(n){ return '$' + n; },
    crm = function(){ return W._crm; }, today = function(){ return '2027-01-05'; }, addDays = function(d){ return d; }, nowIso = function(){ return '2027-01-05T12:00:00Z'; }, DRAFTED = {}, ST = function(){}, later = function(){}, TODO = [], poTag = s, todo = function(a, b, c){ TODO.push(c); }, appsOf = function(){ return []; }, WT = {};
    var A = { proj: function(id){ return W._crm.projects.filter(function(p){ return p.id === id; })[0]; }, jobAuto: function(){ return true; }, saveProject: function(){}, jobNote: function(){}, emit: function(){} };
    ` + between(h, 'function ensureDraws(pid, why){', '\n}') + '\n}\n' + between(h, 'function drawsWaiting(){', '\n}') + '\n}\n' + between(h, 'function nextInvoice(p){', '\n}') + '\n}\n' +
    `function walk(p){ var invId = '', note = '', w = { id: 'w1' }, r = { name: 'Nora' }; TODO.length = 0; ` + between(h, "var contract = num(p.contract || p.contractValue || p.contractAmount)", "\n    }\n    saveSure(p.id") + `; return { note: note, todo: TODO[0] || '' }; }
    return { reset: function(){ DRAFTED = {}; }, ensureDraws: ensureDraws, drawsWaiting: drawsWaiting, nextInvoice: nextInvoice, walk: walk }; })(window, window)`;
  w._gcAutoGate = () => true; const F4 = vm.runInContext(D4, w); const pt2 = w._gcPayTerms2;
  w._setInvoices = fn => { st.made = fn(w._crm.invoices).slice(w._crm.invoices.length); }; w._gcMergeInvoices = l => { st.made = l; }; w._setProjects = () => {};
  const set = (p, invs, cos) => { st.made = []; w._crm.projects = [p]; w._crm.invoices = invs; w._crm.changeOrders = cos; };
  const GD = require(path.join(root, 'netlify/functions/_lib/gcdocs.js')); let card = null; Object.assign(GD._D, { now: Date.now, queue: async c => { card = c; return true; }, pmOf: () => null });
  return {
    final: (p, i, c) => { set(p, i, c); const r = w._gcCreateFinalInvoice(p); return r ? r.amt : 0; },
    draw: (p, i, c, n) => { set(p, i, c); const r = w._gcCreateDrawInvoice(p, w._gcDrawMilestones(p).find(m => m.n === n)); return r ? r.amt : 0; },
    plan: (p, i, c, pct) => { set(p, i, c); const r = w._gcPropTerms.makeDrawInvoice(p, pct, 'milestone'); return r ? { amt: r.amt, sum: Math.round(r.drawLines.reduce((a, x) => a + x.amt, 0) * 100) / 100, ids: Array.from(r.drawIds).join(), desc: r.desc } : { amt: 0 }; },
    drag: (p, i, c) => { set(p, i, c); const r = w._gcPayTerms2.core.plan(p, 60, 100, i, '2027-01-05', c); return /final|draw|bill/.test(r.what) ? r.amt : 0; },
    reset: () => F4.reset(),
    walk: (p, i, c) => { set(p, i, c); const r = F4.walk(p); return { amt: st.made.length ? st.made[0].amt : 0, todo: r.todo }; },
    stage: (p, i, c, pct) => { const q = Object.assign({}, p, { pct }); set(q, i, c); const k = w._gcPayTerms2; w._gcPayTerms2 = null; F4.ensureDraws(q.id, ''); w._gcPayTerms2 = k; return st.made.length ? st.made[0].amt : 0; },
    waits: (p, i, c, pct) => { set(Object.assign({}, p, { pct }), i, c); return F4.drawsWaiting(); },
    next: (p, i, c) => { set(p, i, c); const r = F4.nextInvoice(p); return r || { amt: 0 }; },
    server: async (p, i, c) => { card = null; const r = await GD.finalCard({ projects: [p], invs: i, cos: c }, Object.assign({ payOnCompletion: true }, p)); return r && card ? card.meta.apply.data.invoice.amt : 0; }
  };
}
const N = world(ROOT), O = OLD ? world(OLD) : null, m = v => v ? '$' + Number(v).toLocaleString('en-US') : 'none', T = [];
for (const [name, p, i, c, want] of CASES) {
  const got = async w => { const o = { final: w.final(p, i, c), slider: w.drag(p, i, c), completion: await w.server(p, i, c), walkthrough: w.walk(p, i, c).amt, stage: 0, next: 0 };
    w.reset(); for (const k of ['stage', 'next']) { let l = i.slice(), x = 0; for (let n = 0; n < 5; n++) { const a = k === 'stage' ? w.stage(p, l, c, n ? 100 : 50) : w.next(p, l, c).amt; if (a > 0) l = withNew(l, a, { drawType: 'Draw ' + n, status: 'sent' }); else if (n) break; } x = sum(l.slice(i.length).map(y => y.amt)); o[k] = x; }
    return o; };
  const n = await got(N), a = agreed(p, c), end = has(withNew(i, n.final)), back = Math.max(0, sum([has(i), -a]));
  ok(Object.values(n).every(x => x === want), name + ': final, slider, pay on completion, walkthrough, stage draws, suggested amounts → ' + m(want), n);
  ok(sum([end, -back]) === a && (!back || !want), '   all invoices together ' + m(end) + (back ? ' − ' + m(back) + ' given back' : '') + ' = agreed ' + m(a), { end, a, back });
  ok(N.waits(p, i, c, 100) === (want > 0 ? 1 : 0), '   "draws waiting" counts it: ' + (want > 0 ? 'yes' : 'no'), N.waits(p, i, c, 100));
  if (back) ok(new RegExp(back.toLocaleString('en-US').replace(',', ',?') + '.*gets it back').test(N.walk(p, i, c).todo), '   signed walkthrough: the To-Do says how much goes back', N.walk(p, i, c).todo);
  if (O) { const o = await got(O), e = v => { const x = has(withNew(i, v)); return m(v) + (x === a ? '' : ' (ends at ' + m(x) + ')'); }; T.push([name, m(a), e(o.final), e(o.slider), e(o.completion), m(want), m(end) + (back ? ' − ' + m(back) + ' back' : '')]); }
}
/* the draws one after the other (each made, sent, then the next), then the end sum */
for (const [name, p0, i, c] of CASES) { const p = Object.assign({}, p0, { drawSchedule: '25/50/25', billedDraws: [] }); let l = i.slice(); for (const n of [1, 2, 3]) { const a = N.draw(p, l, c, n); if (a > 0) l = withNew(l, a, { drawType: 'Draw ' + n + ' (' + (n === 2 ? 50 : 25) + '%)', status: 'sent' }); p.billedDraws = p.billedDraws.concat(n); }
  const a = agreed(p, c), end = has(l), back = Math.max(0, sum([has(i), -a])); ok(sum([end, -back]) === a, 'draws 25/50/25, ' + name + ': together ' + m(end) + (back ? ' − ' + m(back) + ' given back' : '') + ' = ' + m(a), l.map(x => [x.drawType, x.amt])); }
for (const [name, p0, i, c] of CASES) { const p = Object.assign({}, p0, { drawMode: 'plan', drawSchedule: '', drawPlan: { key: 'r203050', total: 10000 } }); let l = i.slice(); for (const pct of [0, 60, 100]) { const r = N.plan(p, l, c, pct); if (r.amt > 0) l = withNew(l, r.amt, { drawType: 'Draw plan', drawIds: r.ids.split(','), status: 'sent' }); }
  const a = agreed(p, c), end = has(l), back = Math.max(0, sum([has(i), -a])); ok(sum([end, -back]) === a, 'proposal schedule 20/30/50, ' + name + ': together ' + m(end) + (back ? ' − ' + m(back) + ' given back' : '') + ' = ' + m(a), l.map(x => [x.drawType, x.amt])); }
{ const p = J({ drawSchedule: '25/50/25' }), co = [C(1000, 'approved')];
  const a = N.draw(p, [], co, 1), b = N.draw(p, [I(a, { drawType: 'Draw 1 (25%)' })], co, 2); const bi = [I(a, { drawType: 'Draw 1 (25%)' }), I(b, { drawType: 'Draw 2 (50%)' })], z = N.draw(Object.assign({}, p, { billedDraws: [1, 2] }), bi, co, 3);
  ok(a === 2750 && b === 5500 && z === 2750, 'three draws 25/50/25 with a signed extra 1,000: 2,750 + 5,500 + 2,750 = 11,000', { a, b, z });
  const late = N.draw(Object.assign({}, p, { billedDraws: [1, 2] }), [I(2500, { drawType: 'Draw 1 (25%)' }), I(5000, { drawType: 'Draw 2 (50%)' })], co, 3); ok(late === 3500, 'signed after two draws: the last draw catches up, 3,500 (11,000 in all)', late);
  const over = N.draw(p, [I(9000)], [], 2); ok(over === 1000, 'a draw is never more than what is left', over); }
{ const p = o => J(Object.assign({ drawMode: 'plan', drawSchedule: '', drawPlan: { key: 'r203050', total: 10000 } }, o)), two = [I(2000, { drawIds: ['d1'] }), I(3000, { drawIds: ['d2'] })], co = [C(1500, 'approved')];
  const r = [N.plan(p(), two.slice(0, 1), co, 60), N.plan(p(), two, [], 100), N.plan(p(), two, co, 100), N.plan(p(), two, [C(-1000, 'approved')], 100), N.plan(p(), two, [C(1500, 'pending')], 100), N.plan(p(), two.concat(I(1500, { drawType: 'change_order', coId: 'C1500' })), co, 100), N.plan(p(), two.concat(I(800, { drawType: 'Progress' })), [], 100), N.plan(p(), two, [C(-5000, 'approved')], 100)];
  ok(r.map(x => x.amt).join() === '3000,5000,6500,4000,5000,5000,4200,0' && r.every(x => !x.amt || x.sum === x.amt) && r[2].ids === 'd3' && /change orders/.test(r[2].desc), 'a proposal schedule 20/30/50: the second draw as agreed; the last one + signed extra, − signed less work, − what another invoice billed; the lines add up', r); }
if (O) { console.log('\n| Job (contract $10,000) | Agreed in all | Final invoice before | Slider to 100% before | Pay on completion before | Now, every way | Customer pays in the end |\n|---|---|---|---|---|---|---|'); T.forEach(r => console.log('| ' + r.join(' | ') + ' |')); }
{ /* BILLPO (owner 12/28: a job billed twice, a hand-typed invoice and the automatic final one): only the PO on it, no job picked */
  const TB = createRequire(import.meta.url)(path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')) + '/moneystrip.js').toBill, j = { id: 'J1', autoPO: 'G-1001', contract: 1500 }, v = o => Object.assign({ id: 'a', type: 'client', amt: 1500, status: 'paid' }, o);
  const left = o => TB(j, [v(o)], []).left;
  ok(left({ pid: '', po: 'G1001' }) === 0, 'an invoice with only the PO counts: nothing left to bill', left({ pid: '', po: 'G1001' }));
  ok(left({ pid: 'J2', po: 'G-1001' }) === 1500 && left({ pid: '', po: 'G-1002' }) === 1500 && left({ pid: '', po: '' }) === 1500 && left({ pid: '', po: 'G-1001', status: 'void' }) === 1500 && left({ pid: '', po: 'G-1001', type: 'sub' }) === 1500, 'another job, another PO, no PO, a void one, a sub bill: not this job\'s');
  ok(TB({ id: 'J3', contract: 1500 }, [v({ pid: '', po: '' })], []).left === 1500, 'a job without a PO takes none'); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
