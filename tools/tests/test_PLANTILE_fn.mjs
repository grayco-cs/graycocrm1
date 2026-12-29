// test_PLANTILE_fn.mjs <build-dir> — patch PLANTILE: the "Next payment" tile of a job billed once at the end says "Payment in full on completion", not "0% at final
// completion"; a payment the PM typed keeps its own text. The page's own functions, made-up amounts.
import fs from 'fs'; import path from 'path';
const S = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'), L = S.split('\n'), g = n => L.find(x => x.startsWith(n)); let good = 0, bad = 0; const ok = (n, c, i) => { c ? good++ : bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(i))); };
const a = S.indexOf('function words(name, prep){'), cut = S.slice(a, S.indexOf('function text(c){', a)), f = new Function("var s = function(v){ return v == null ? '' : String(v).trim(); }, r2 = function(x){ return Math.round(x * 100) / 100; }, money = function(v){ return '$' + (+v || 0).toFixed(2); }, pctTxt = function(v){ return (+v || 0) + '%'; };\n" + cut + '\nvar K = { rowText: rowText };\n' + g('function short(d){') + '\nreturn short;')();
const one = f({ id: 'd1', pct: 100, amount: 5515.77, ms: 'finished', label: 'Payment in full on completion' }); ok('one bill at the end', one === 'Payment in full on completion' && !/0%/.test(one), one);
const t = f({ id: 'd2', type: 'pct', v: 50, when: 'mark', name: 'drywall hung', amount: 4900 }); ok('a typed 50% milestone reads as before', t === '50% when drywall hung', t);
console.log('\nPLANTILE: ' + good + ' of ' + (good + bad) + ' work'); process.exit(bad ? 1 : 0);
