// test_NAMECLASH_fn.mjs <repo folder> — one window name is never a function in one place and an object in another (the later one switches the first off)
import fs from 'fs'; import path from 'path';
const t = fs.readFileSync(path.join(process.argv[2] || process.cwd(), 'index.html'), 'utf8'); let bad = 0; const ok = (n, c, x) => { console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) bad++; };
const D = {}; for (const m of t.matchAll(/(?<![\w.$])(?:window|W|root|w|win|G)\.(_gc\w+)\s*=\s*(?!=)(async function|function|\{)/g)) (D[m[1]] = D[m[1]] || new Set()).add(m[2] === '{' ? 'object' : 'function');
const KNOWN = ['_gcSameJob'];   /* waits for the owner: it would start the old photo program's job import again */
const two = Object.keys(D).filter(k => D[k].size > 1 && !KNOWN.includes(k));
ok('no name is used for two different things', !two.length, two);
ok('folding a duplicate is a function again', D._gcFold && D._gcFold.size === 1 && D._gcFold.has('function'), [...(D._gcFold || [])]);
ok('the closed rows have their own name', D._gcRowFold && D._gcRowFold.has('object'), 0);
ok('the phone menu\'s Contracts list is there and called by its name', /_gcFieldDocList = function\(kind\)/.test(t) && /_gcFieldDocList\('contract'\)/.test(t), 0);
console.log(bad ? bad + ' failed' : 'all pass'); process.exit(bad ? 1 : 0);
