/* Owner 12/23 (photo): Edge offered another job's "Saved info" under Contract $. A small page with the CRM's block, as Edge and as Chrome.
   (Edge itself is not here: this proves the boxes are marked before the cursor is in them, not what Edge then shows.) */
import fs from 'fs'; import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)((process.env.NODE_PATH || '/opt/node22/lib/node_modules') + '/playwright');
const js = fs.readFileSync('tools/noautofill.js', 'utf8'); if (!fs.readFileSync('index.html', 'utf8').includes(js)) { console.log('✗ the page carries the block'); process.exit(1); }
const html = '<main><label>Contract $<input id="c"></label><input id="e" type="email" autocomplete="off"><textarea id="n"></textarea><input id="ck" type="checkbox"><input id="a" autocomplete="street-address"></main><form><input id="u" type="email"><input id="p" type="password"></form>';
const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c ? '' : ' — ' + JSON.stringify(x))); if (!c) bad++; };
for (const [name, ua] of [['Edge', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36 Edg/140.0'], ['Chrome', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36']]) {
  const p = await (await b.newContext({ userAgent: ua })).newPage(); await p.setContent(html); await p.evaluate(js);
  await p.evaluate(() => { window.at = null; document.getElementById('c').addEventListener('focus', e => { window.at = e.target.getAttribute('autocomplete'); }); });
  await p.click('#c'); await p.keyboard.type('1200'); await p.focus('#u');
  const r = await p.evaluate(() => ({ at: window.at, v: document.getElementById('c').value, a: Object.fromEntries(['c', 'e', 'n', 'ck', 'a', 'u', 'p'].map(i => [i, document.getElementById(i).getAttribute('autocomplete')])) }));
  if (name === 'Edge') { ok('Edge: Contract $ is marked before the cursor is in it, typing works', r.at === 'one-time-code' && r.v === '1200', r); ok('Edge: the other boxes of the form too', r.a.e === 'one-time-code' && r.a.n === 'one-time-code', r.a); ok('Edge: a named box, a tick box and a sign-in form are left alone', r.a.a === 'street-address' && !r.a.ck && !r.a.u && !r.a.p, r.a); }
  else ok('Chrome: nothing is changed', r.a.c === null && r.a.e === 'off', r.a);
}
await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
