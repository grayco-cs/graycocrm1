// SUBWAIT (12/22): a sub on a slow signal taps every tab before the home has loaded — no page error, and the page fills in when the answer comes.
// node test_SUBWAIT.mjs [repo]   Made-up data, no network.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), B = path.resolve(process.argv[2] || '.');
let bad = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i).slice(0, 400))); if (!c) bad++; };
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
let first = true, n = 0;
await p.route('**/*', async r => { const u = r.request().url(); if (/\/x\.html/.test(u)) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head></head><body><div id="hello"></div><div id="main"></div><nav id="tabs"><div class="in"></div></nav></body></html>' });
  if (/functions/.test(u)) { const q = r.request().postData() || ''; if (/p-home/.test(q)) { n++; await new Promise(x => setTimeout(x, 2500)); if (first) { first = false; } }
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, kind: 'partner', me: { name: 'Sam Sub', trade: 'Drywall' }, jobs: [{ id: 'J1', name: 'Demo job', address: '1 Demo St', status: 'Active', scopes: [] }], today: [], needs: [], toSign: [], week: [], papers: {} }) }); }
  return r.fulfill({ status: 404, body: '' }); });
await p.goto('https://portal.local/x.html'); await p.addScriptTag({ content: fs.readFileSync(path.join(B, 'portal-app.js'), 'utf8') });
await p.evaluate(() => { window.GCPartner.start({ session: 's', lang: 'en', host: { setLang: function(){}, api: null, hello: function(){}, toast: function(){}, ended: function(){} } }); });
await p.waitForTimeout(400); const tabs = await p.evaluate(() => [...document.querySelectorAll('#tabs button')].length);
for (let i = 0; i < tabs; i++) { await p.evaluate(i => document.querySelectorAll('#tabs button')[i].click(), i); await p.waitForTimeout(120); }
ok(tabs >= 4, 'the tabs are there', tabs); ok(!errs.length, 'every tab tapped before the home loaded: no page error', errs);
ok(await p.evaluate(() => !!document.querySelector('[data-home-wait]')), 'a waiting line shows');
await p.waitForTimeout(3500); ok(await p.evaluate(() => !document.querySelector('[data-home-wait]') && document.getElementById('main').innerText.trim().length > 20), 'then the page fills in', await p.evaluate(() => document.getElementById('main').innerText.slice(0, 200)));
for (let i = 0; i < tabs; i++) { await p.evaluate(i => document.querySelectorAll('#tabs button')[i].click(), i); await p.waitForTimeout(120); } ok(!errs.length, 'and every tab opens after', errs);
await b.close(); console.log('SUBWAIT ' + (bad ? bad + ' FAILED' : 'all passed')); process.exit(bad ? 1 : 0);
