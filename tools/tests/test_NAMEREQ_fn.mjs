// test_NAMEREQ_fn.mjs <build-dir> — patch NAMEREQ: Save on an empty Warranties form said "Required fields missing" and not which. The real line out of index.html, made-up form.
import fs from 'fs'; const H = fs.readFileSync((process.argv[2] || '.') + '/index.html', 'utf8'), m = H.match(/if\(y\.some\(Ee=>\(Ee\.req\|\|\(Ee\.reqNew&&!E\)\)&&!z\[Ee\.k\]\)\)\{.*?;return\}/); let bad = 0;
const run = (z, E) => { let said = ''; new Function('y', 'z', 'E', 'se', m[0])([{ k: 'item', l: 'Item *', req: 1 }, { k: 'exp', l: 'Expires', req: 1 }, { k: 'job', l: 'Job', reqNew: 1 }, { k: 'n', l: 'Notes' }], z, E, t => { said = t; }); return said; };
const ok = (n, c, x) => { console.log((c ? '  ok  ' : ' FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) bad++; };
let r = run({}, null); ok('all three are named, the free one is not', /Item, Expires, Job$/.test(r), r); r = run({ item: 'Valve', exp: '' }, { id: 1 }); ok('only the one still empty', /: Expires$/.test(r), r); r = run({ item: 'a', exp: 'b', job: 'c' }, null); ok('all filled: nothing said', r === '', r);
console.log(bad ? bad + ' FAILED' : 'ALL GREEN'); process.exit(bad ? 1 : 0);
