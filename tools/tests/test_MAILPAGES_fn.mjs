/* MAILPAGES — which pages read the e-mailed bills: node tools/tests/test_MAILPAGES_fn.mjs [repo]   (the whole way in the browser: test_MAILPAGES.mjs) */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), h = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const a = h.indexOf('var lastPull = 0;\nfunction loop(){'), b = h.indexOf('RI.call(W, loop, 1500)', a), src = h.slice(a, b); let bad = 0, n = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c ? '' : '   ' + JSON.stringify(i))); };
ok('the look is there once', a > 0 && h.indexOf('var lastPull = 0;\nfunction loop(){', a + 9) < 0);
const run = (view, o = {}) => { let pulls = 0, clock = 1e12; const W = { localStorage: { getItem: () => view } }, D = { hidden: !!o.hidden, getElementById: id => id === '_todoMount' && o.todo ? {} : null }, Dt = { now: () => clock };
  const f = new Function('W', 'D', 'Date', 'pull', 'paint', 'paintMM', 'moneyPerson', src + '; return loop;')(W, D, Dt, () => pulls++, () => {}, () => {}, () => !o.pm); for (let i = 0; i < 100; i++) { f(); clock += 1500; } const first = pulls; clock += 600000; f(); return [first, pulls]; };
for (const v of ['invoices', 'approvals', 'taxcenter', 'payments']) ok(v + ': read at once, then once in 10 minutes', run(v).join() === '1,2', run(v));
ok('the To-Do as before', run('todo', { todo: true }).join() === '1,2'); ok('Leads and Projects do not read it', run('leads').join() === '0,0' && run('projects').join() === '0,0'); ok('a PM never reads it', run('invoices', { pm: true }).join() === '0,0'); ok('nor a page in the background', run('invoices', { hidden: true }).join() === '0,0');
console.log('MAILPAGES_fn ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
