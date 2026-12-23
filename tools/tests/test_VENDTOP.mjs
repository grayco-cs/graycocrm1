// test_VENDTOP.mjs <build-dir> [shot-dir] — patch VENDTOP (owner 12/23: "on vendors … what companies are shown before the More … by most clicked
//   or most used"). Opens Vendors as a person does: the store links before ⋯ More stores, 🏪 Supplier profiles and the table start with the
//   vendors really used (receipts, supplier bills, POs in the last 12 months), then taps, ties A–Z; 📌 keeps one first — for everyone when
//   the office pins it, only on his device for anyone else. Offline harness, made-up vendors.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const A = Object.keys(H.ACCOUNTS), ADMIN = A.find(e => H.ACCOUNTS[e].role === 'admin'), PM = A.find(e => e !== ADMIN && H.ACCOUNTS[e].role !== 'admin' && !/office/i.test(e));
const day = n => new Date(Date.now() - n * 864e5).toISOString();
ok(fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8').includes(fs.readFileSync('tools/vendtop_block.js', 'utf8')), 'tools/vendtop_block.js = the page');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Pat Demo', email: PM, role: 'Project Manager', payType: 'profit_split', active: true }]);
['customers', 'leads'].forEach(k => H.cset(k, []));
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'T2001', status: 'active', type: 'Residential', pm: 'Pat Demo', createdAt: day(30), updatedAt: day(1) }]);
const N = ['Acme Tile', 'Birch Lumber', 'Cedar Supply', 'Delta Paint', 'Elm Electric', 'Fir Flooring', 'Grove Glass', 'Hickory Hardware', 'Iris Doors', "Juniper's Roofing", 'Kapok Stone', 'Larch Rentals'];
H.cset('vendors', N.map((n, i) => ({ id: 'VV' + i, name: n, cat: 'Materials', type: 'supplier', web: 'https://example.com/v' + i, updatedAt: day(20) })));
const X = (v, n, d, o) => Array.from({ length: n }, (_, i) => Object.assign({ id: 'X' + v.slice(0, 3) + d + i, vendor: v, amt: 10, pid: 'P1', cat: 'Materials', date: day(d + i).slice(0, 10), updatedAt: day(1) }, o));
H.cset('expenses', [...X('Junipers Roofing #0412', 4, 5), ...X('Larch Rentals', 2, 9), ...X('Acme Tile', 9, 500), ...X('Birch Lumber', 6, 8, { status: 'Rejected' })]);
H.cset('invs', [{ id: 'B1', type: 'supplier', vendor: 'Kapok Stone', amt: 5, date: day(3).slice(0, 10), pid: 'P1', updatedAt: day(1) }, { id: 'B2', type: 'supplier', vendor: 'Kapok Stone', amt: 5, date: day(4).slice(0, 10), pid: 'P1', updatedAt: day(1) }]);
H.cset('gc_supplier_pos', [{ id: 'PO1', supplier: 'Kapok Stone', pid: 'P1', status: 'draft', at: day(2), createdAt: day(2) }]);
const look = c => c.ev(() => { const vis = x => x.offsetParent !== null; return { links: [...document.querySelectorAll('main a[data-vt]')].filter(a => !a.closest('table') && vis(a)).map(a => a.textContent.replace('🌐 ', '').trim()), cards: [...document.querySelectorAll('.dp2-v b')].map(b => b.textContent), table: [...document.querySelectorAll('main table tbody tr td:first-child')].map(t => t.textContent.replace(' ↗', '').trim()) }; });
const open = async c => { await H.waitFor(c, () => !!(window._setView && window._gcVendTop && window._crm && (window._crm.vendors || []).length && (window._crm.expenses || []).length), null, 60000); await c.ev(() => window._setView('vendors')); await H.waitFor(c, () => !!document.querySelector('.dp2-vlist') && !!document.querySelector('main a[data-vt]'), null, 30000); await H.sleep(5000); };
const TOP = ["Juniper's Roofing", 'Kapok Stone', 'Larch Rentals', 'Acme Tile', 'Birch Lumber', 'Cedar Supply', 'Delta Paint', 'Elm Electric'], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let c = await H.computer('Admin', { build: BUILD, viewport: { width: 1500, height: 950 } }), d = null;
try {
  await H.signIn(c, ADMIN, 60000); await open(c);
  let v = await look(c);
  ok(same(v.links, TOP), 'the 8 stores shown before ⋯ More are the most used, then A–Z (old and rejected receipts do not count)', v.links);
  ok(same(v.table.slice(0, 4), TOP.slice(0, 4)) && v.table.length === 12, 'the table starts the same way and has them all', v.table);
  ok(/Juniper/.test(v.cards[0]) && v.cards.length >= 12, 'and so do the supplier profiles', v.cards);
  if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'vend_desk.png') });
  /* taps: Elm Electric is opened 5 times; nothing moves right away, next look it is first */
  await c.ctx.route('https://example.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
  for (let i = 0; i < 5; i++) { await c.page().locator('main a[data-vt="Elm Electric"]').first().click(); await H.sleep(300); }
  ok(same((await look(c)).links, TOP), 'the list does not move while he taps', (await look(c)).links);
  /* 📌 Iris Doors sits under More; pin it in the table */
  await c.page().bringToFront().catch(() => {}); await c.page().locator('main table [data-vt-pin="Iris Doors"]').click(); await H.sleep(3500); v = await look(c);
  ok(v.links[0] === 'Iris Doors' && v.table[0] === 'Iris Doors' && v.cards[0] === 'Iris Doors', '📌 puts it first in all three', v);
  const kv = H.cget('gc_vendor_pins'); ok(kv && Object.values(kv).filter(x => x.on && x.name === 'Iris Doors').length === 1, 'saved for everyone', kv);
  if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'vend_pin.png') });
  await c.page().locator('main [data-pgm="venl"]').click(); await H.sleep(600); const menu = await c.ev(() => [...document.querySelectorAll('[role=menuitem]')].map(x => x.textContent.trim())); ok(menu.some(x => /Grove Glass/.test(x)) && !menu.some(x => /📌|Iris/.test(x)), '⋯ More stores has the rest, names only', menu); await c.page().keyboard.press('Escape');
  await c.page().reload(); await H.sleep(3000); await open(c); v = await look(c); ok(v.links[1] === 'Elm Electric' && v.links[2] === "Juniper's Roofing", 'next time the one he tapped 5 times comes right after the pin', v.links);
  ok(!c.errs.length, 'no page errors', c.errs); await c.close();
  /* the PM on a phone: the office's pin is there; his own pin stays on his phone */
  d = await H.computer('PM', { build: BUILD, viewport: { width: 390, height: 800 } }); await H.signIn(d, PM, 60000);
  let there = true; try { await open(d); } catch (e) { there = false; }
  if (there) {
    v = await look(d); ok(v.links[0] === 'Iris Doors', 'someone else sees the office\'s pin', v.links); if (SHOTS) await d.page().screenshot({ path: path.join(SHOTS, 'vend_phone.png') });
    const before = JSON.stringify(H.cget('gc_vendor_pins')); await d.page().locator('main a[data-vt="Delta Paint"] [data-vt-pin]').first().click(); await H.sleep(2500); v = await look(d);
    ok(v.links.slice(0, 2).includes('Delta Paint') && JSON.stringify(H.cget('gc_vendor_pins')) === before, 'his own pin works for him and is not saved for everyone', { l: v.links, k: H.cget('gc_vendor_pins') });
    await d.page().locator('main a[data-vt="Iris Doors"] [data-vt-pin]').first().click(); await H.sleep(1500); ok((await look(d)).links.slice(0, 2).includes('Iris Doors') && (await d.ev(() => window._gcVendTop.pinned('Iris Doors'))) === 'all' && JSON.stringify(H.cget('gc_vendor_pins')) === before, 'he cannot unpin the office\'s');
  } else { const o = await d.ev(() => { window._gcVendTop.toggle('Delta Paint'); return window._gcVendTop.pinned('Delta Paint'); }); ok(o === 'me' && Object.keys(H.cget('gc_vendor_pins')).length === 1, 'a PM has no Vendors page here; his own pin is his own', o); }
  ok(!d.errs.length, 'no page errors (PM)', d.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
for (const x of [c, d]) if (x) await x.close().catch(() => {});
const f = R.filter(x => !x).length; console.log(`VENDTOP ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
