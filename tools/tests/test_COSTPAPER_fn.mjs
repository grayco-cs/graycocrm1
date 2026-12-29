// test_COSTPAPER_fn.mjs [repo] — patch COSTPAPER. An estimate typed in the builder is saved with our cost and a margin on each line.
// Every paper a customer can get from it (the proposal opened from the Estimates list or Docs, the Word copy, the estimate summary) must
// show each trade at the price, adding up to the total, and nowhere the cost. Made-up numbers. Runs the page's own code.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const repo = path.resolve(process.argv[2] || '.'), html = fs.readFileSync(fs.statSync(repo).isDirectory() ? path.join(repo, 'index.html') : repo, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const blocks = html.match(/<script(?![^>]*src=)[^>]*>[\s\S]*?<\/script>/g).map(b => b.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
const need = [/window\._gcBuildGrayCoProposal = function/, /window\._gcEstimateToWord = function/, /window\._gcEstimateProposalHTML = function/];
let word = '';
const el = () => new Proxy(function(){}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'style' || k === 'dataset' ? {} : el(), apply: () => el(), set: () => true });
const W = { console: { log(){}, warn(){}, error(){} }, setTimeout(){}, setInterval(){}, addEventListener(){}, document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener(){}, createElement: () => ({ style: {}, click(){}, remove(){}, setAttribute(){}, appendChild(){} }), body: { appendChild(){}, removeChild(){} }, head: { appendChild(){} }, documentElement: { appendChild(){} }, readyState: 'complete' },
  Blob: function(a){ word = a.map(String).join(''); }, URL: { createObjectURL: () => 'blob:x', revokeObjectURL(){} }, localStorage: { getItem: () => null, setItem(){}, removeItem(){} }, navigator: { userAgent: '' }, location: { href: '', hash: '' },
  settings: { matMult: 1.35, labMult: 1.5, subMult: 1.2, eqMult: 1.3, tax: 10, mhCharge: 75, msContractorTax: 3.5 } };
W.window = W; W.self = W; W.globalThis = W; vm.createContext(W);
for (const r of need) { const b = blocks.find(x => r.test(x)); if (!b) { ok(false, 'the page has ' + r); continue; } try { vm.runInContext(b, W); } catch (e) { console.log('note: ' + e.message); } }
const papers = { 'proposal': e => W._gcBuildGrayCoProposal(e), 'Word copy': e => { word = ''; W._gcEstimateToWord(e); return word; }, 'estimate summary': e => W._gcEstimateProposalHTML(e) };
const amounts = h => (String(h).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').match(/\d[\d,]*\.\d\d\b/g) || []).map(x => +x.replace(/,/g, ''));
const L = (cat, qty, cost, type, more) => Object.assign({ desc: cat + ' work', cat, qty, cost, type, mult: 'type' }, more);
const E = (lines, more) => Object.assign({ id: 'E1', name: 'Sample job', address: '1 Test St, Memphis, TN 38103', jobType: 'Commercial', lines }, more);
const typed = E([L('Drywall', 100, 6, 'labor'), L('Paint', 100, 4, 'labor')], { jobMult: '1.25', totalCost: 1000, totalCharge: 1250 });
for (const [n, f] of Object.entries(papers)) {
  let a = amounts(f(typed)); ok(a.includes(750) && a.includes(500) && a.includes(1250) && !a.includes(600) && !a.includes(400) && !a.includes(1000), n + ': typed lines print $750 and $500 = $1,250, never our $600 and $400', a);
  const mix = E([L('Tile', 10, 30, 'material', { mult: 1.4 }), L('Tile', 10, 20, 'labor'), L('Cleaning', 4, 0, 'mh')], { jobMult: 'mat', totalCharge: 1062 });   /* 300 x 1.10 x 1.4 = 462; 200 x 1.5 = 300; 4 h x 75 = 300 */
  a = amounts(f(mix)); ok(a.includes(762) && a.includes(300) && a.includes(1062) && !a.includes(500), n + ': own margin, sales tax and man-hours as the builder counts them ($762 + $300)', a);
  const read = E([L('Roof', 1, 9000, 'sub'), L('Gutters', 1, 1000, 'sub')], { totalCharge: 10000 }); a = amounts(f(read)); ok(a.includes(9000) && a.includes(1000), n + ': a paper that was read in keeps its own prices', a);
  const own = E([L('Doors', 2, 400, 'material', { charge: 1111.11 }), L('Trim', 10, 10, 'labor')], { jobMult: '1.5', totalCharge: 1261.11 }); a = amounts(f(own)); ok(a.includes(1111.11) && a.includes(150) && !a.includes(100), n + ': a line with its own price keeps it, the other one shares the rest', a);
  const priced = E([L('A', 1, 10, 'labor', { charge: 20 }), L('B', 1, 10, 'labor', { charge: 30 })], { totalCharge: 50 }); a = amounts(f(priced)); ok(a.includes(20) && a.includes(30), n + ': priced lines are untouched', a);
}
if (typeof W._gcPriceLines === 'function') {
  let bad = null; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3000 && !bad; i++) { const ln = Array.from({ length: 1 + Math.floor(rnd() * 40) }, () => L('T' + Math.floor(rnd() * 6), 1 + Math.floor(rnd() * 900), Math.round(rnd() * 9000) / 100, ['labor', 'material', 'sub', 'mh'][Math.floor(rnd() * 4)])), cost = ln.reduce((a, l) => a + l.qty * l.cost, 0), tot = Math.round(cost * (1.05 + rnd()) * 100) / 100, before = JSON.stringify(ln), o = W._gcPriceLines(E(ln, { jobMult: '1.3', totalCharge: tot })), sum = Math.round(o.reduce((a, l) => a + (l.charge != null ? l.charge : l.qty * l.cost), 0) * 100) / 100;
    if (Math.abs(tot - cost) > 1 && Math.abs(sum - tot) > 0.004 || o.some(l => l.charge < 0) || JSON.stringify(ln) !== before) bad = { i, tot, sum }; }
  ok(!bad, '3,000 made-up estimates: the trades add up to the total to the cent, no minus, the saved lines are not changed', bad);
  ok(W._gcPriceLines(null).length === 0 && W._gcPriceLines({}).length === 0 && W._gcPriceLines({ lines: [null, 'x', { cost: 5, qty: 1 }], totalCharge: 9 }).length === 3, 'an empty or odd record does not break it');
} else ok(false, 'the shared price helper is on the page');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
