// A day on the Schedule reads from morning to evening: 9:00 AM stands above 1:00 PM (they were sorted as words, so 1:00 PM came first).
// node tools/tests/test_SCHEDTIME.mjs <folder with index.html>
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), lib = path.join(path.dirname(new URL(import.meta.url).pathname), 'lib');
const hf = process.env.GC_HARNESS || fs.readdirSync(lib).map(d => path.join(lib, d, 'harness_demo.mjs')).find(f => fs.existsSync(f));
const H = await import(pathToFileURL(hf).href), { computer, signIn, sleep, cset, resetCloud, ACCOUNTS } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i))); };
const A1 = Object.keys(ACCOUNTS).find(e => /admin/i.test(ACCOUNTS[e].role || '')) || Object.keys(ACCOUNTS)[0], me = ACCOUNTS[A1].name, day = new Date(Date.now() + 2 * 864e5).toLocaleDateString('en-CA');
resetCloud(); cset('projects', []); cset('leads', []); cset('users', [{ id: 'u1', name: me, email: A1, role: 'Admin', active: true }]);
const T = [['Demo afternoon', '1:00 PM'], ['Demo noon', '12:15 PM'], ['Demo morning', '9:00 AM'], ['Demo late', '10:30 AM'], ['Demo typed 24', '14:30'], ['Demo early', '08:00'], ['Demo all day', ''], ['Demo midnight', '12:05 AM']];
cset('schedule', T.map((x, i) => ({ id: 'SCHT' + i, title: x[0], date: day, time: x[1], assignee: me, scope: 'company', type: 'meeting', status: 'scheduled', createdAt: new Date().toISOString() })));
const want = ['Demo all day', 'Demo midnight', 'Demo early', 'Demo morning', 'Demo late', 'Demo noon', 'Demo afternoon', 'Demo typed 24'];
const c = await computer('office', { build: BUILD, viewport: { width: 1440, height: 900 } });
try {
  await signIn(c, A1, 60000); await sleep(2500);
  await c.ev(() => { const b = [...document.querySelectorAll('aside nav button')].find(x => /^\W*Schedule$/.test((x.innerText || '').trim())); b && b.click(); }); await sleep(3000);
  const got = await c.ev(() => [...document.querySelectorAll('#root table tr')].map(r => (r.innerText.match(/Demo (all day|midnight|early|morning|late|noon|afternoon|typed 24)/) || [])[0]).filter(Boolean));
  ok(got.join() === want.join(), 'the Schedule list of one day reads from morning to evening', got);
  ok(!c.errs.length, 'no page errors', c.errs.slice(0, 3));
} catch (e) { ok(false, 'ran to the end', String(e).slice(0, 300)); }
await c.close(); console.log(`SCHEDTIME: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
