/* CLEARSTAYS: search, clear it, tap elsewhere: the old search must not come back. Typing a redraw wiped still does.
   node tools/tests/test_CLEARSTAYS.mjs <build>  (the guardian's own script on a small page; no cloud) */
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const src = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8');
const i = src.indexOf('/* ===== Draft guardian:'), js = src.slice(i, src.indexOf('</script>', i));
let bad = 0; const ok = (c, m, x) => { console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const b = await chromium.launch(), p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<input id="q" type="search" placeholder="Search leads"><input id="q2" placeholder="🔎 Search jobs…"><div><label>Notes</label><textarea id="n"></textarea></div><div><label>City</label><input id="c" name="city"></div><div id="w"><label>Scope</label><input id="s" name="scope"></div><button id="b">Elsewhere</button>' }));
await p.goto('http://crm.test/'); await p.addScriptTag({ content: js });
const val = id => p.$eval('#' + id, e => e.value), wait = () => p.waitForTimeout(3400);
for (const id of ['q', 'q2', 'n', 'c']) { await p.click('#' + id); await p.keyboard.type('Porch by hand'); await p.keyboard.press('Control+A'); await p.keyboard.press('Backspace'); }
await p.click('#b'); await wait();
for (const [id, t] of [['q', 'a search box'], ['q2', 'a search box that is a plain box'], ['n', 'a note'], ['c', 'a field']]) ok(await val(id) === '', t + ' emptied by hand stays empty', await val(id));
await p.click('#q'); await p.keyboard.type('abc'); await p.evaluate(() => { const q = document.getElementById('q'), n = q.cloneNode(); n.value = ''; q.replaceWith(n); }); await p.click('#b'); await wait(); ok(await val('q') === '', 'a search the page itself cleared stays cleared', await val('q'));
await p.click('#s'); await p.keyboard.type('Half a sentence'); await p.evaluate(() => { const q = document.getElementById('s'), n = q.cloneNode(); n.value = ''; q.replaceWith(n); }); await p.click('#b'); await wait(); ok(await val('s') === 'Half a sentence', 'typing a redraw wiped still comes back', await val('s'));
ok(!errs.length, 'no page errors', errs); await b.close(); console.log(bad ? 'FAILED ' + bad : 'CLEARSTAYS 7/7'); process.exit(bad ? 1 : 0);
