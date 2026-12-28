/* test_INVFIND_fn (12/28): the office types the number printed on an invoice into the search at the top. The page's own matching line runs here. node tools/tests/test_INVFIND_fn.mjs <repo or folder with index.html> */
import fs from 'node:fs'; import path from 'node:path';
const html = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'); let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m); };
const i = html.indexOf('var txt=[inv.desc,inv.sub,inv.po'), txt = new Function('inv', html.slice(i, html.indexOf('\n', i)) + '\nreturn txt;'), hit = (inv, q) => txt(inv).includes(q.toLowerCase());
ok(hit({ id: 'CI1', num: 'INV-2199' }, 'INV-2199'), 'number kept as num: "INV-2199" is found');
ok(hit({ id: 'CI1', num: 'INV-2199' }, '#INV-2199'), 'the same with # in front');
ok(hit({ id: 'x', number: '4471' }, '4471'), 'number kept as number is found');
ok(hit({ id: 'INV_9f3kq7ab12' }, 'INV-7ab12'.replace('7ab12', 'q7ab12')), 'no number of its own: the "INV-..." it shows is found');
ok(hit({ id: 'x', invNum: '80012' }, '80012'), 'a supplier bill number as before');
ok(!hit({ id: 'CI1', num: 'INV-2199', desc: 'Draw 1' }, 'INV-3000'), 'another number does not come up'); console.log(`\nINVFIND_fn ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
