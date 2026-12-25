// test_XACTCMP_fn.mjs — ours against the adjuster's (xactcmp-core.js), no browser, no network, made-up estimates only.
//   Every kind of difference an adjuster makes: the same work is found, a wrong pair is never shown as sure, the dollars add up to the exact gap, page
//   numbers are there, an unsure pair is asked, "what we can still add" says why, nothing invented.
//   run: node tools/tests/test_XACTCMP_fn.mjs [repo]
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url'; import { make, KINDS, ITEMS, OTHER } from './fixtures/xactin/pairs.mjs';
const REPO = path.resolve(process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')), X = createRequire(import.meta.url)(path.join(REPO, 'xactcmp-core.js'));
let pass = 0, fail = 0; const ok = (n, c, x) => { console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + String(x === undefined ? '' : JSON.stringify(x)).slice(0, 400))); c ? pass++ : fail++; };
const N = +(process.env.SEEDS || 5), r2 = v => Math.round(v * 100) / 100;
function run(list, kinds) {
  const z = { pairs: 0, sure: 0, ask: 0, swap: 0, wrong: 0, wrongAsk: 0, missed: 0, gap: 0, bad: [] };
  kinds.forEach(k => { for (let i = 0; i < N; i++) {
    const P = make(k, 31 + i * 13, list), R = X.compare(P.theirs, P.ours, {}), tk = {}, key = {}, got = {}; z.pairs += P.truth.length; P.truth.forEach((t, n) => { t[0].concat(t[1]).forEach(id => { tk[id] = n; }); });
    P.ours.lines.concat(P.theirs.lines).forEach(l => { const it = ITEMS.concat(OTHER).find(q => [q[4], ...q[5]].includes(l.desc)); key[l.id] = it ? it[0] : l.desc; });
    if (Math.abs(R.items.reduce((t, x) => t + x.delta, 0) - (P.ours.totals.rcv - P.theirs.totals.rcv)) > 0.011) z.gap++;
    const seen = {}; R.items.forEach(x => { [x.c, x.g].forEach(l => l && l.id.split('+').forEach(id => { seen[id] = (seen[id] || 0) + 1; })); }); if (P.ours.lines.concat(P.theirs.lines).some(l => seen[l.id] !== 1)) z.gap++;
    R.items.forEach(x => { if (!x.c || !x.g) return; const C = x.c.id.split('+'), G = x.g.id.split('+'), ids = C.concat(G), n = tk[G[0]], T = P.truth[n]; if (n !== undefined && ids.every(y => tk[y] === n) && T[0].length === G.length && T[1].length === C.length) { got[n] = 1; x.possible ? z.ask++ : z.sure++; } else if (x.possible) z.wrongAsk++; else if (ids.every(y => key[y] === key[ids[0]])) z.swap++; else { z.wrong++; z.bad.push([k, i, x.c.desc, x.g.desc]); } });
    z.missed += P.truth.length - Object.keys(got).length;
  } }); return z;
}
console.log('Pairs of estimates, every kind of difference');
{
  const a = run('tuned', KINDS), b = run('other', KINDS); console.log('    known items:', JSON.stringify({ ...a, bad: undefined })); console.log('    other items:', JSON.stringify({ ...b, bad: undefined }));
  ok('a wrong pair is never shown as sure', a.wrong + b.wrong === 0, a.bad.concat(b.bad)); ok('the differences add up to the exact gap, every line counted once', a.gap + b.gap === 0, [a.gap, b.gap]);
  ok('known items: at least 97 of 100 found for sure', a.sure / a.pairs >= 0.97, a.sure / a.pairs); ok('other items: at least 90 of 100 found for sure, 96 with a question', b.sure / b.pairs >= 0.9 && (b.sure + b.ask + b.swap) / b.pairs >= 0.96, [b.sure / b.pairs, (b.sure + b.ask) / b.pairs]);
}
const L = (id, room, desc, qty, unit, price, x = {}) => ({ id, line: id.slice(1), room, desc, qty, unit, unitPrice: price, tax: 0, op: 0, rcv: r2(qty * price), dep: 0, acv: r2(qty * price), recoverable: true, page: 3, cat: '', sel: '', ...x });
const E = (id, lines, t = {}) => { const rcv = r2(lines.reduce((s, l) => s + l.rcv, 0)); return { id, lines, totals: { rcv, acv: rcv, op: 0, tax: 0, dep: 0, ...t }, rooms: [] }; };
const cmp = (c, g, o) => X.compare(E('C', c), E('G', g), o || {});
console.log('One case at a time');
{
  let R = cmp([L('c1', 'Den', 'Remove Carpet', 100, 'SF', 0.4)], [L('g1', 'Den', 'Carpet', 100, 'SF', 3.4)]); ok('take out against install: asked or apart, never "the same item"', !R.items.some(x => x.c && x.g && !x.possible), R.items);
  R = cmp([L('c1', 'Den', 'R&R 1/2" drywall - hung, taped, ready for paint', 100, 'SF', 3)], [L('g1', 'Den', 'R&R 5/8" drywall - hung, taped, ready for paint', 100, 'SF', 3.4)]); ok('1/2" against 5/8": asked', R.items.length === 1 && R.items[0].possible && /size/.test(R.items[0].ask), R.items);
  R = cmp([L('c1', 'Den', 'Paint the ceiling - two coats', 100, 'SF', 1)], [L('g1', 'Den', 'Paint the walls - two coats', 300, 'SF', 1)]); ok('ceiling paint is not wall paint', R.items.length === 2, R.items);
  R = cmp([L('c1', 'Den', 'Carpet pad', 100, 'SF', 0.9)], [L('g1', 'Den', 'Carpet', 100, 'SF', 3.9)]); ok('pad is not carpet', !R.items.some(x => x.c && x.g && !x.possible), R.items);
  R = cmp([L('c1', 'Den', 'Drywall - Labor Minimum', 1, 'EA', 300)], [L('g1', 'Den', 'R&R 1/2" drywall - hung, taped, floated', 40, 'SF', 3)]); ok('a minimum charge is not the work', R.items.length === 2, R.items);
  R = cmp([L('c1', 'Den', 'R&R 1/2" drywall - with 2\' tall flood cut', 50, 'LF', 8)], [L('g1', 'Den', 'R&R 1/2" drywall - with 4\' tall flood cut', 50, 'LF', 13)]); ok('2 ft against 4 ft: "they cut the quantity", with the reason', R.items.length === 1 && R.items[0].section === 'qty' && /2 ft high instead of 4 ft/.test(R.items[0].notes.join()), R.items[0]);
  R = cmp([L('c1', 'Roof', 'Laminated - comp. shingle rfg. - w/out felt', 2467, 'SF', 2.5)], [L('g1', 'Roof', 'Laminated - comp. shingle rfg. - w/out felt', 27.14, 'SQ', 262)]); ok('squares against square feet: same item, quantity compared in one unit, the waste is named', R.items.length === 1 && R.items[0].gqty === 2714 && R.items[0].section === 'qty' && /waste/.test(R.items[0].notes.join()), R.items[0]);
  const c = [L('c1', 'Bath', 'Remove Vanity', 4, 'LF', 20, { page: 5 }), L('c2', 'Bath', 'Vanity', 4, 'LF', 200, { page: 6 })], g = [L('g1', 'Bath', 'R&R Vanity', 4, 'LF', 240, { page: 4 })];
  R = cmp(c, g); ok('R&R against remove + install: one item, both of their lines, pages kept, price compared', R.items.length === 1 && R.items[0].c.parts.length === 2 && R.items[0].pageG === 4 && R.items[0].pageC === 5 | R.items[0].pageC === 6 && R.items[0].section === 'price' && R.items[0].delta === 80, R.items);
  R = cmp([L('c1', 'Den', 'Paint, whole house', 100, 'SF', 1)], [L('g1', 'Den', 'R&R Vinyl plank flooring', 100, 'SF', 8)]); ok('different work: they took out + they added', R.counts.missing === 1 && R.counts.carrierOnly === 1);
  const q = [L('c1', 'Den', 'Sand & finish wood floor', 100, 'SF', 4)], h = [L('g1', 'Den', 'R&R Carpet - Standard grade', 100, 'SF', 4)]; ok('two different floors in one room stay apart or are asked', !cmp(q, h).items.some(x => x.c && x.g && !x.possible));
  const u = cmp([L('c1', 'Den', 'R&R Drywall 1/2"', 90, 'SF', 3)], [L('g1', 'Den', 'R&R 5/8" drywall', 100, 'SF', 3)]), k = u.items[0].key; const yes = cmp([L('c1', 'Den', 'R&R Drywall 1/2"', 90, 'SF', 3)], [L('g1', 'Den', 'R&R 5/8" drywall', 100, 'SF', 3)], { decisions: { [k]: 'confirm' } }), no = cmp([L('c1', 'Den', 'R&R Drywall 1/2"', 90, 'SF', 3)], [L('g1', 'Den', 'R&R 5/8" drywall', 100, 'SF', 3)], { decisions: { [k]: 'split' } });
  ok('a tap on "Same" or "Not the same" is remembered', u.items[0].possible && !yes.items[0].possible && yes.items.length === 1 && no.items.length === 2, [u.items, yes.items, no.items]);
}
console.log('O&P, tax, depreciation, totals');
{
  const c = E('C', [L('c1', 'Den', 'Carpet', 100, 'SF', 4)], { rcv: 400, op: 0 }), g = E('G', [L('g1', 'Den', 'Carpet', 100, 'SF', 4)], { rcv: 480, op: 80 }), R = X.compare(c, g, {}); ok('O&P they left out is its own line and the sum is right', R.items.some(x => x.key === 'sum:op' && x.delta === 80) && R.under === 80 && R.counts.same === 1, R.items);
  const R2 = X.compare(E('C', [], { rcv: 500 }), E('G', [], { rcv: 800 }), {}); ok('what the lines cannot explain is said, not hidden', R2.items.length === 1 && R2.items[0].key === 'sum:rest' && R2.items[0].delta === 300);
}
console.log('What we can still add');
{
  const g = [L('g1', 'Bedroom 1', 'R&R 1/2" drywall - hung, taped', 220, 'SF', 3), L('g2', 'Bedroom 1', 'Carpet', 150, 'SF', 4), L('g3', 'Bedroom 1', 'Carpet pad', 150, 'SF', 1), L('g4', 'Bedroom 2', 'Paint the walls - two coats', 300, 'SF', 1.1), L('g5', 'Bedroom 2', 'Contents - move out then reset', 1, 'EA', 90)], c = [L('c1', 'Bed 1', 'R&R 1/2" drywall - hung, taped', 220, 'SF', 3), L('c2', 'Bed 1', 'Carpet', 150, 'SF', 4), L('c9', 'Bed 1', 'Air mover (per 24 hour period)', 6, 'EA', 30)];
  const M = X.more(E('C', c), E('G', g), { drying: { days: { airmover: 12, dehu: 0 }, monitoringDays: 4 }, category: 3 }), f = id => M.find(x => x.id === id);
  ok('new drywall nobody paints: quantity from the drywall line, price from our own paint line', f('paintw') && f('paintw').qty === 220 && f('paintw').price === 1.1 && /line 1/.test(f('paintw').why), f('paintw')); ok('contents over a new carpet: price from our own line in the other bedroom', f('contents') && f('contents').price === 90);
  ok('air mover days from the log, less the days paid', f('eq-airmover') && f('eq-airmover').qty === 6 && /12 days on site/.test(f('eq-airmover').why), f('eq-airmover')); ok('monitoring: no price of ours = price needed, no quantity = needs info', f('monitor') && f('monitor').price === 0 && f('monitor').qty === 0); ok('category 3: agent, gear, containment', f('anti') && f('ppe') && f('contain'));
  ok('every suggestion says why', M.length > 0 && M.every(x => x.why.length > 20)); ok('what is already on one of the two estimates is not offered', !f('pad'), M.map(x => x.id)); ok('what was asked before is not offered again', !X.more(E('C', c), E('G', g), { asked: [f('paintw').key] }).some(x => x.id === 'paintw'));
  ok('a clean claim gets no suggestions', X.more(E('C', []), E('G', [L('g1', 'Den', 'R&R Smoke detector', 1, 'EA', 70)]), {}).length === 0, X.more(E('C', []), E('G', [L('g1', 'Den', 'R&R Smoke detector', 1, 'EA', 70)]), {}));
  ok('the same item twice in a room is caught', X.twice(E('G', [L('g1', 'Den', 'Carpet pad', 100, 'SF', 1), L('g2', 'Den', 'Carpet cushion', 100, 'SF', 1), L('g3', 'Den', 'Carpet', 100, 'SF', 4)])).length === 1);
}
console.log('\n' + (fail ? 'FAILED' : 'OK') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
