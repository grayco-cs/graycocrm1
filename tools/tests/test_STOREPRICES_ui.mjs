// test_STOREPRICES_ui.mjs — patch STOREPRICES, the page side (storeprices-ui.js) in a small offline page (made-up products; the
// store-prices function is answered by the test; NO request leaves the browser). Fields, tags, 390 px fit, staff only by role.
// Screenshots (desktop + 390 px) → $GC_SHOTS (default below).
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/storeprices';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); } };
const { chromium } = require('playwright');

const STATE = { ok: true, env: { abc: false }, config: { threshold: 0.1 }, catalog: {}, doc: { v: 1, accounts: {}, log: [{ day: '2026-12-01', pid: 'P0001', src: 'homedepot', what: 'auto', old: 85, nw: 89.98 }],
  items: { P0001: { name: 'Sample Faucet', links: { homedepot: { url: 'https://www.homedepot.com/p/sample/999000111' } }, prices: { homedepot: { price: 89.98, date: '2026-12-01', status: 'ok', url: 'https://www.homedepot.com/p/sample/999000111' } } },
    P0002: { name: 'Sample Vanity', links: { lowes: { url: 'https://www.lowes.com/pd/sample/5550001' } }, prices: { lowes: { price: 400, date: '2026-11-01', status: 'blocked', tried: '2026-12-01' } } } },
  pending: { key: 'storeprices:2026-12', month: '2026-12', status: 'waiting', items: [{ pid: 'P0002', name: 'Sample Vanity', src: 'lowes', old: 400, nw: 449, day: '2026-12-01' }] } } };
const PAGE = (role, admin) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>t</title></head><body style="margin:0;font-family:Arial">
<main style="padding:12px"><div><div><h1 style="font-size:20px">Products (3)</h1></div></div>
<table style="width:100%;border-collapse:collapse"><tbody><tr><td>Sample Faucet</td><td>$89.98</td></tr><tr><td>Sample Vanity</td><td>$400.00</td></tr><tr><td>Sample Toilet</td><td>$150.00</td></tr></tbody></table>
<div id="sbox" style="display:block"><div class="si"><span>Sample Faucet <span>(Plumbing)</span></span><span>$89.98</span></div><div class="si"><span>Sample Toilet <span>(Plumbing)</span></span><span>$150</span></div></div></main>
<script>
window._gcMeNow = { id: 'u1', name: 'Demo', email: 'demo@grayco-cs.com', role: ${JSON.stringify(role)} };
window.__GC_AUTH__ = { isAdmin: function(){ return ${admin ? 'true' : 'false'}; }, email: function(){ return 'demo@grayco-cs.com'; }, marketing: function(){ return false; } };
window._gcAllProducts = [{ id: 'P0001', name: 'Sample Faucet', cost: 89.98, unit: 'ea' }, { id: 'P0002', name: 'Sample Vanity', cost: 400, unit: 'ea' }, { id: 'P0003', name: 'Sample Toilet', cost: 150, unit: 'ea' }];
window._crm = { users: [{ name: 'Demo Admin', email: 'demo@grayco-cs.com', role: 'Admin', active: true }, { name: 'Office Demo', email: 'office1@grayco-cs.com', role: 'Office Manager', active: true }, { name: 'PM Demo', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }] };
</script>
<script src="/storeprices-core.js"></script><script src="/choices-catalog.js"></script><script src="/storeprices-ui.js" defer></script></body></html>`;

const browser = await chromium.launch({ headless: true, args: ['--proxy-server=http://127.0.0.1:9'] });
async function pageFor(role, admin, width){
  const ctx = await browser.newContext({ viewport: { width: width || 1280, height: 900 } });
  const p = await ctx.newPage(); const calls = []; const outside = [];
  await p.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.host !== 'gc.test') { outside.push(u.href); return route.abort(); }
    if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: PAGE(role, admin) });
    if (u.pathname === '/.netlify/functions/store-prices') { const b = JSON.parse(route.request().postData() || '{}'); calls.push(b); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b.op === 'state' ? STATE : { ok: true }) }); }
    const f = path.join(ROOT, u.pathname.replace(/^\//, ''));
    if (/^\/(storeprices-core|choices-catalog|storeprices-ui)\.js$|^\/choices-sw-colors\.json$/.test(u.pathname)) return route.fulfill({ status: 200, contentType: /json$/.test(f) ? 'application/json' : 'text/javascript', body: fs.readFileSync(f, 'utf8') });
    return route.fulfill({ status: 404, body: '' });
  });
  await p.goto('http://gc.test/'); await p.waitForTimeout(600);
  return { p, ctx, calls, outside };
}

console.log('A. admin, desktop');
let { p, ctx, calls, outside } = await pageFor('Admin', true, 1280);
ok(await p.evaluate(() => !!(window._gcStorePrices && window._gcStorePrices.mark === '__GC_PATCH_STOREPRICES__')), 'A1 storeprices-ui.js loads');
ok(calls.filter(c => c.op === 'state').length === 1, 'A2 the state is read once (no polling)', calls);
const tags = await p.evaluate(() => [...document.querySelectorAll('.gc-sp-tag')].map(x => x.closest('#sbox') ? 'sbox:' + x.textContent : 'table:' + x.textContent));
ok(tags.includes('table:HD 12/1') && tags.includes('sbox:HD 12/1') && tags.includes("table:Lowe's 11/1") && !tags.some(t => /Toilet/.test(t)), 'A3 tags: "HD 12/1" in the Products table and the builder search, "Lowe\'s 11/1" (kept last price); none on an item without a store price', tags);
await p.waitForTimeout(300);
ok((await p.evaluate(() => document.querySelectorAll('.gc-sp-tag').length)) === tags.length, 'A4 tags are not doubled by the page observer');
const todos = await p.evaluate(() => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').filter(t => /^SUPACCT_/.test(t.id)).map(t => t.assignees.join()));
ok(todos.length >= 14 && todos.every(a => a === 'demo@grayco-cs.com,office1@grayco-cs.com'), 'A5 admin page load → supplier-account To-Dos for the admin + office (not the PM)', todos.slice(0, 2));
await p.click('#gc-sp-btn'); await p.waitForTimeout(300);
await p.click('[data-sp="sel"][data-id="P0001"]'); await p.waitForTimeout(200);
const f = await p.evaluate(() => ({ hd: !!document.querySelector('[data-sp-link="homedepot"]'), hdId: !!document.querySelector('[data-sp-id="homedepot"]'), lw: !!document.querySelector('[data-sp-link="lowes"]'), lwId: !!document.querySelector('[data-sp-id="lowes"]'),
  find: [...document.querySelectorAll('[data-sp-find]')].map(a => a.getAttribute('data-sp-find') + '|' + a.target + '|' + a.href).slice(0, 2), refresh: !!document.querySelector('[data-sp="refresh"]'), hdUrl: document.querySelector('[data-sp-link="homedepot"]').value, tag: document.querySelector('#gc-sp-detail .gc-sp-tag') && document.querySelector('#gc-sp-detail .gc-sp-tag').textContent }));
ok(f.hd && f.hdId && f.lw && f.lwId && f.refresh && f.hdUrl === 'https://www.homedepot.com/p/sample/999000111' && f.tag === 'HD 12/1', 'A6 fields: Home Depot link + SKU, Lowe\'s link + item #, store price with "HD 12/1", ↻ Refresh now', f);
ok(f.find[0] === 'homedepot|_blank|https://www.homedepot.com/s/Sample%20Faucet' && /^lowes\|_blank\|https:\/\/www\.lowes\.com\/search\?searchTerm=Sample%20Faucet$/.test(f.find[1]), 'A7 "Find at Home Depot / Lowe\'s" opens the store search in a new tab', f.find);
await p.fill('[data-sp-id="lowes"]', '5550009'); await p.click('[data-sp="save"]'); await p.waitForTimeout(300);
const sv = calls.find(c => c.op === 'links');
ok(sv && sv.pid === 'P0001' && sv.links.lowes.id === '5550009' && sv.links.homedepot.url === 'https://www.homedepot.com/p/sample/999000111', 'A8 Save links sends the pasted Lowe\'s item #', sv);
await p.click('[data-sp="refresh"]'); await p.waitForTimeout(300);
ok(calls.some(c => c.op === 'refresh' && c.pid === 'P0001'), 'A9 ↻ Refresh now asks the server for that one item');
await p.click('[data-sp="sel"][data-id="P0002"]'); await p.waitForTimeout(200);
ok(/couldn’t refresh 12\/1/.test(await p.textContent('#gc-sp-detail')), 'A10 a blocked page shows "couldn\'t refresh 12/1" next to the kept price');
await p.screenshot({ path: path.join(SHOTS, 'storeprices_desktop_items.png') });
await p.click('[data-sp="tab"][data-v="approvals"]'); await p.waitForTimeout(200);
const ap = await p.evaluate(() => ({ rows: document.querySelectorAll('[data-sp-pend]').length, txt: document.getElementById('gc-sp-box').textContent }));
ok(ap.rows === 1 && /\$400\.00 → \$449\.00/.test(ap.txt) && /Approve all/.test(ap.txt) && /Approve ticked/.test(ap.txt), 'A11 Approvals tab: old → new, Approve all / Approve ticked / Keep old prices', ap);
await p.screenshot({ path: path.join(SHOTS, 'storeprices_desktop_approvals.png') });
await p.click('[data-sp="tab"][data-v="choices"]'); await p.waitForTimeout(200);
await p.click('[data-sp="swlib"]'); await p.waitForTimeout(500);
ok((await p.evaluate(() => document.querySelectorAll('[data-sp-sw]').length)) > 20, 'A12 Choices → the Sherwin-Williams color library opens (swatches)');
await p.screenshot({ path: path.join(SHOTS, 'storeprices_desktop_choices.png') });
ok(!outside.length, 'A13 nothing left the page (no store request from the browser)', outside);
await ctx.close();

console.log('B. 390 px phone');
({ p, ctx, calls } = await pageFor('Office Manager', false, 390));
await p.click('#gc-sp-btn'); await p.waitForTimeout(300);
await p.click('[data-sp="sel"][data-id="P0001"]'); await p.waitForTimeout(200);
await p.evaluate(() => { const d = document.querySelector('#gc-sp-detail details'); if (d) d.open = true; });
const fit = await p.evaluate(() => { const b = document.getElementById('gc-sp-box').getBoundingClientRect(); const wide = [...document.querySelectorAll('#gc-sp-box *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1).map(e => e.tagName + '.' + (e.getAttribute('data-sp-src') || e.getAttribute('data-sp-link') || '')); return { w: b.width, right: b.right, sw: document.getElementById('gc-sp-ov').scrollWidth, iw: window.innerWidth, wide: wide.slice(0, 5) }; });
ok(fit.right <= 390 && fit.sw <= 390 && !fit.wide.length, 'B1 390 px: the panel fits (no sideways scroll)', fit);
ok(!(await p.evaluate(() => !!document.querySelector('[data-sp="tab"][data-v="approvals"]'))), 'B2 the office does not get the Approvals tab (admins approve)');
await p.screenshot({ path: path.join(SHOTS, 'storeprices_390_items.png'), fullPage: true });
await p.click('[data-sp="tab"][data-v="accounts"]'); await p.waitForTimeout(200);
ok((await p.evaluate(() => document.querySelectorAll('[data-sp="acct"]').length)) >= 14, 'B3 the office can mark supplier accounts connected');
await p.screenshot({ path: path.join(SHOTS, 'storeprices_390_accounts.png'), fullPage: true });
await ctx.close();

console.log('C. not staff-for-prices: PM, sub, customer');
({ p, ctx, calls } = await pageFor('Project Manager', false, 1280));
const pm = await p.evaluate(() => ({ btn: !!document.getElementById('gc-sp-btn'), tags: document.querySelectorAll('.gc-sp-tag').length, todos: JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').length }));
ok(!pm.btn && pm.tags === 0 && pm.todos === 0 && calls.length === 0, 'C1 a PM: no 🏬 button, no price tags, no To-Dos, no call to the server', pm);
await p.evaluate(() => window._gcStorePrices.open()); await p.waitForTimeout(200);
ok(!(await p.evaluate(() => !!document.getElementById('gc-sp-ov'))), 'C2 a PM cannot open the panel');
await ctx.close();
for (const role of ['sub', 'customer']) {
  ({ p, ctx, calls } = await pageFor(role, false, 1280));
  const x = await p.evaluate(() => ({ btn: !!document.getElementById('gc-sp-btn'), tags: document.querySelectorAll('.gc-sp-tag').length }));
  ok(!x.btn && x.tags === 0 && calls.length === 0, 'C3 role "' + role + '": nothing shown, nothing read', x);
  await ctx.close();
}
const portals = ['portal.html', 'portal-app.js', 'subportal', 'subportal-app'].flatMap(f => { const q = path.join(ROOT, f); if (!fs.existsSync(q)) return []; return fs.statSync(q).isDirectory() ? fs.readdirSync(q).filter(n => /\.(html|js)$/.test(n)).map(n => path.join(q, n)) : [q]; });
ok(portals.length > 2 && !portals.some(f => /storeprices|choices-catalog|gc_store_prices/.test(fs.readFileSync(f, 'utf8'))), 'C4 the customer portal and the sub portal never load the supplier-price files (' + portals.length + ' files checked)');
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
