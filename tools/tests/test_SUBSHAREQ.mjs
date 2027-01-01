/* test_SUBSHAREQ.mjs <repo> — a crew member opens a job page: the trade-contacts strip asks the server once, gets a no, goes away and never asks again
   (12/30: it asked every two minutes). A PM with a no on someone else's job still has the strip on their own. Made-up data, no network. */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const R = path.resolve(process.argv[2] || '.'), src = fs.readFileSync(path.join(R, 'tools/subcontact_tail.js'), 'utf8').replace(/^\s*<script[^>]*>/, '').replace(/<\/script>\s*$/, '');
let bad = 0; const ok = (n, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(i))); };
const b = await chromium.launch(), c = await b.newContext(); await c.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<main></main>' }));
const p = await c.newPage(); await p.clock.install(); await p.goto('https://crm.test/');
await p.evaluate(() => { localStorage.setItem('grayco_user', JSON.stringify({ email: 'crew@demo.test' })); window._crm = { projects: [{ id: 'P1' }, { id: 'P2' }] }; window.ASKED = []; window.YES = ['P2'];
  window.fetch = async (u, o) => { const q = JSON.parse(o.body); ASKED.push(q.projectId); const y = YES.includes(q.projectId); return { status: y ? 200 : 403, text: async () => JSON.stringify(y ? { ok: true, canEdit: true, subs: [], log: [] } : { ok: false, error: 'no' }) }; }; });
const open = id => p.evaluate(id => { document.querySelector('main').innerHTML = '<div class="gcsub-row" data-pid="' + id + '">subs</div>'; }, id);
const st = id => p.evaluate(id => ({ n: ASKED.filter(x => x === id).length, strip: document.querySelectorAll('.gcsubc-panel').length }), id);
const wait = async min => { for (let i = 0; i < min * 4; i++) { await p.clock.runFor(15000); await p.evaluate(() => 0); } };
await open('P1'); await p.addScriptTag({ content: src }); await wait(10); let s = await st('P1');
ok('1 a no: asked once in ten minutes, the strip is gone', s.n === 1 && s.strip === 0, s);
await open('P2'); await wait(1); s = await st('P2'); ok('2 the own job still has its strip', s.n >= 1 && s.strip === 1, s);
await open('P1'); await wait(3); s = await st('P1'); ok('3 back on the first job: not asked again', s.n === 1 && s.strip === 0, s);
await p.evaluate(() => { localStorage.setItem('grayco_user', JSON.stringify({ email: 'pm@demo.test' })); YES.push('P1'); }); await wait(1); s = await st('P1');
ok('4 another person signs in on this device: asked for them, strip there', s.n === 2 && s.strip === 1, s);
await b.close(); console.log(bad ? bad + ' failed' : 'SUBSHAREQ 4/4'); process.exit(bad ? 1 : 0);
