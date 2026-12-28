// test_PRICETITLE_fn.mjs <build-dir> — patch PRICETITLE: 33 new monthly prices waiting must not read "0 changed (0 up, 0 down)" on the owners' To-Do. Made-up rows only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const h = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'), a = h.indexOf('function batchText(b, pend){'), z = h.indexOf('\nfunction addTodo(', a), p = /function pcPrice\(v\)\{.*?\n/.exec(h)[0].replace(/\/\*.*\*\//, '');
const f = vm.runInNewContext('(function(){' + p + h.slice(a, z) + '\nreturn batchText; })()'); let bad = 0; const ok = (m, c, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i))); };
const c = (n, o, w) => ({ name: 'Item ' + n, oldCost: o, newCost: w }); let r = f({ kind: 'online' }, Array.from({ length: 33 }, (_, i) => c(i, null, 5 + i)));
ok('33 new prices: the title says so', r.title === 'Monthly prices: 33 new — review', r); r = f({ kind: 'online' }, [c(1, 10, 12), c(2, 10, 8), c(3, null, 4), c(4, 9, null)]);
ok('changed, new and gone are each counted', r.title === 'Monthly prices: 2 changed (1 up, 1 down), 1 new, 1 with no price now — review', r); r = f({ kind: 'online' }, [c(1, 10, 12)]); ok('only a change: as before', r.title === 'Monthly prices: 1 changed (1 up, 0 down) — review', r); process.exit(bad ? 1 : 0);
