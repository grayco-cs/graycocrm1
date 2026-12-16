// test_PICKLIGHT.mjs <build> — the one-tap pick list is readable: black text on a white box (owner 12/4: "Can't see these need them black").
// Checks the Messages "pick a job" list: every row's text is dark, its background light, the contrast high; no navy box.
const S0 = process.env.GC_SCRATCH || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const { computer, sleep, signIn, resetCloud } = await import(process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const build = process.argv[2], email = 'wjohnson@grayco-cs.com';
if (!build) { console.error('usage: node test_PICKLIGHT.mjs <dir with index.html> [screenshot]'); process.exit(2); }
resetCloud();
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); } };
const c = await computer('PL', { build, viewport: { width: 390, height: 844 } }); const p = c.page(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('https://app.local/index.html'); await sleep(2500); await signIn(c, email); await sleep(6000);
/* a job list like New appointment → With (more options than MIN_OPTIONS, so the one-tap list opens) */
await p.evaluate(() => { const s = document.createElement('select'); s.id = 'pl-sel'; s.style.cssText = 'position:absolute;top:120px;left:16px;width:340px;z-index:2147483000;font-size:16px';
  s.innerHTML = '<option value="">— pick a job or lead —</option>' + ['Phillips - CDI — Arkansas', 'Brinkley - CDI — x', 'Des Arc - CDI — Arkansas', 'De Valls bluff- CDI — Arkansas', 'Clarendon - CDI — Arkansas', 'Phil Garcia — 8382 Laurett Cove', 'Job 7', 'Job 8', 'Job 9', 'Job 10', 'Job 11', 'Job 12'].map((x, i) => '<option value="j' + i + '">' + x + '</option>').join(''); document.body.appendChild(s); });
const loc = p.locator('#pl-sel'); ok(await loc.count() > 0, 'a job list is on the page');
await loc.click(); await sleep(500);
const r = await p.evaluate(() => {
  const pop = [...document.querySelectorAll('#_gcOnePicker')].find(e => e.isConnected); if (!pop) return null;
  const rgb = s => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 4).map(Number);
  const lum = a => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(a[0]) + .7152 * f(a[1]) + .0722 * f(a[2]); };
  const bgOf = el => { while (el) { const b = rgb(getComputedStyle(el).backgroundColor); if (b.length >= 3 && (b.length < 4 || b[3] > 0)) return b; el = el.parentElement; } return [255, 255, 255]; };
  const rows = [...pop.querySelectorAll('div')].filter(d => d.childElementCount === 0 && d.textContent.trim() && d.offsetParent);
  const res = rows.slice(0, 12).map(d => { const fg = rgb(getComputedStyle(d).color), bg = bgOf(d); const L1 = lum(fg), L2 = lum(bg); return { t: d.textContent.slice(0, 24), ratio: +((Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05)).toFixed(1), fgL: +L1.toFixed(2), bgL: +L2.toFixed(2) }; });
  return { box: getComputedStyle(pop).backgroundColor, rows: res };
});
ok(!!r, 'the pick list opened');
if (r) {
  ok(r.rows.length >= 3, 'it lists jobs', r.rows.length);
  ok(r.rows.every(x => x.ratio >= 7), 'every row is easy to read (contrast 7:1 or more)', r.rows.map(x => x.ratio));
  ok(r.rows.every(x => x.fgL < 0.2 && x.bgL > 0.7), 'dark text on a light row', r.rows.slice(0, 3));
  ok(!/rgb\(15, 36, 64\)/.test(r.box), 'no navy box', r.box);
}
if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
await p.keyboard.type('a', { delay: 30 }); await sleep(300);
const picked = await p.evaluate(() => { const pop = document.querySelector('#_gcOnePicker'); const row = pop && [...pop.querySelectorAll('div')].find(d => d._pick); if (!row) return false; row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); return true; });
await sleep(400);
ok(picked && !(await p.evaluate(() => !!document.querySelector('#_gcOnePicker'))), 'picking a row still works and closes the list');
ok(errs.length === 0, 'no page errors', errs.slice(0, 2));
console.log((fail ? 'FAILED ' : '') + 'PICKLIGHT ' + pass + '/' + (pass + fail)); await c.close?.(); process.exit(fail ? 1 : 0);
