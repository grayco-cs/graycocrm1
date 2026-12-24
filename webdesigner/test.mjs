/* Checks for the Design Studio page. Run: node webdesigner/test.mjs  (uses made-up data only; nothing is sent anywhere)
   One browser, closed at the end. FAST=1 loads two styles per room instead of all. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist'), TYPES = { html: 'text/html', js: 'text/javascript', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', hdr: 'application/octet-stream', gltf: 'model/gltf+json', bin: 'application/octet-stream', md: 'text/plain' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, p); if (!f.startsWith(DIST) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const base = 'http://127.0.0.1:' + srv.address().port;
let pass = 0, fail = 0; const bad = [], t = (name, ok, extra) => { if (ok) pass++; else { fail++; bad.push(name + (extra ? ' -> ' + extra : '')); } console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !extra ? '' : ' -> ' + extra)); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(w, h, query, touch) { const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, acceptDownloads: true }), page = await ctx.newPage(); const errs = [], ext = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) ext.push(u); });
  await page.goto(base + '/?q=low' + (query || '')); await page.waitForFunction('window.__gc && window.__gc.done', null, { timeout: 120000 }); return { ctx, page, errs, ext }; }
// a small grid of pixel values from the live picture
const grab = (page) => page.evaluate(() => { const u = __gc.Engine.snapshot(160, 100), im = new Image(); return new Promise((ok) => { im.onload = () => { const c = document.createElement('canvas'); c.width = 160; c.height = 100; const x = c.getContext('2d'); x.drawImage(im, 0, 0); ok(Array.from(x.getImageData(0, 0, 160, 100).data)); }; im.src = u; }); });
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; };
const settle = (page) => page.evaluate(async () => { await __gc.Mat.ready(); __gc.Engine.invalidate(); await new Promise((r) => setTimeout(r, 450)); });
try {
  /* desktop */
  const D = await open(1440, 900), p = D.page;
  t('page opens with no errors (desktop)', D.errs.length === 0, D.errs[0]); t('3D starts', await p.evaluate('__gc.ok'));
  const first = await p.evaluate(() => [...document.querySelectorAll('#styleGrid .scard')].map((b) => b.dataset.style));
  t('first screen offers styles, warm oak first', first.length >= 8 && first[0] === 'scandi', first.join(','));
  t('every style card shows a door front', await p.evaluate(() => [...document.querySelectorAll('#styleGrid .scard')].every((c) => c.querySelector('.door'))));
  const counts = await p.evaluate(() => ({ k: __gc.UI.listFor('kitchen').length, b: __gc.UI.listFor('bath').length })); console.log('     styles: kitchen ' + counts.k + ', bath ' + counts.b);
  // any two styles differ in at least four picks
  const close = await p.evaluate(() => { const out = []; for (const sp of ['kitchen', 'bath']) { const L = __gc.UI.listFor(sp).map((s) => [s.id, JSON.stringify(__gc.Cat.styleSel(sp, s.id)), __gc.Cat.styleSel(sp, s.id)]); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { let n = 0; const a = L[i][2], b = L[j][2]; for (const k in a) if (a[k] && typeof a[k] === 'object') for (const m in a[k]) if (a[k][m] !== b[k][m]) n++; if (n < 4) out.push(sp + ':' + L[i][0] + '/' + L[j][0]); } } return out; });
  t('any two styles differ in four or more picks', close.length === 0, close.join(' '));
  // every style of each room builds
  for (const sp of ['kitchen', 'bath']) { let ids = await p.evaluate((s) => __gc.UI.listFor(s).map((x) => x.id), sp); if (process.env.FAST) ids = ids.slice(0, 2); const n0 = D.errs.length;
    for (const id of ids) await p.evaluate(([s, i]) => { __gc.UI.openStyle(s, i); return __gc.Engine.stats().geo > 0; }, [sp, id]); t(sp + ': ' + ids.length + ' styles build with no errors', D.errs.length === n0, D.errs[n0]); }
  // tap each part -> tray -> change alters the picture; then undo
  for (const sp of ['kitchen', 'bath']) { await p.evaluate((s) => __gc.UI.openStyle(s, s === 'kitchen' ? 'scandi' : 'moody'), sp); await settle(p);
    const parts = await p.evaluate((s) => __gc.PARTS[s].map((x) => x.id), sp); let changed = 0, trays = 0; const dead = [];
    for (const part of parts) { await p.evaluate((x) => __gc.UI.openTray(x, true), part); const n = await p.locator('.tray .pick').count(); if (n === 3 || n === 2) trays++; else dead.push(part + ':tray' + n);
      const a = await grab(p); const btn = p.locator('.tray .pick[aria-pressed="false"]').first(); if (!(await btn.count())) continue; await btn.dispatchEvent('click'); await settle(p); const b = await grab(p); if (diff(a, b) > 3) changed++; else dead.push(part); }
    t(sp + ': every part opens a tray with picks', trays === parts.length, dead.join(' ')); t(sp + ': a pick changes the picture (' + changed + '/' + parts.length + ')', changed >= parts.length - 2, dead.join(' ')); await p.evaluate(() => __gc.UI.closeTray()); }
  await p.evaluate(() => __gc.UI.openStyle('kitchen', 'scandi')); await settle(p);
  // a real tap on the picture opens the tray at the object
  const pt = await p.evaluate(() => { document.getElementById('studio').scrollIntoView(); const a = __gc.Engine.anchor('island'), r = document.getElementById('gl').getBoundingClientRect(); return [r.left + a.x, r.top + a.y]; });
  await p.waitForTimeout(400); const pt2 = await p.evaluate(() => { const a = __gc.Engine.anchor('island'), r = document.getElementById('gl').getBoundingClientRect(); return [r.left + a.x, r.top + a.y]; });
  await p.mouse.click(pt2[0], pt2[1]); await p.waitForTimeout(300); t('tapping the room opens the tray there', await p.locator('.tray').count() === 1);
  const t0 = await p.evaluate(() => performance.now()); const before = await p.evaluate(() => JSON.stringify(__gc.UI.state.sel)); await p.locator('.tray .pick[aria-pressed="false"]').first().click(); const ms = await p.evaluate((s) => performance.now() - s, t0);
  const after = await p.evaluate(() => JSON.stringify(__gc.UI.state.sel)); t('a pick is kept', before !== after); console.log('     pick took ' + Math.round(ms) + ' ms (software graphics)');
  await p.reload(); await p.waitForFunction('window.__gc && window.__gc.done'); t('reload keeps the design', await p.evaluate((s) => JSON.stringify(__gc.UI.state.sel) === s, after));
  await p.evaluate(() => document.getElementById('bUndo').disabled) ; await p.evaluate(() => { __gc.UI.openTray('counter', true); }); await p.locator('.tray .pick[aria-pressed="false"]').first().dispatchEvent('click'); const mid = await p.evaluate(() => JSON.stringify(__gc.UI.state.sel));
  await p.locator('#bUndo').dispatchEvent('click'); t('undo puts it back', await p.evaluate((s) => JSON.stringify(__gc.UI.state.sel) === s, after) && mid !== after);
  await p.locator('#bRedo').dispatchEvent('click'); t('redo brings it again', await p.evaluate((s) => JSON.stringify(__gc.UI.state.sel) === s, mid));
  // helper box
  await p.evaluate(() => __gc.UI.helperGo('make it brighter')); t('helper changes the room and says why', await p.locator('#say #sayUndo').count() === 1 && (await p.locator('#say').innerText()).length > 20);
  await p.evaluate(() => __gc.UI.helperGo('how much does this cost')); const hand = await p.locator('#say').innerText(); t('helper hands price questions to the team', /call/i.test(hand) && !/\$\s*\d/.test(hand));
  await p.evaluate(() => __gc.UI.helperGo('zzz qqq')); t('helper offers three directions when unsure', await p.locator('#say .dirs button').count() === 3);
  t('helper only picks real catalog choices', await p.evaluate(() => { for (const r of __gc.UI.Helper.rules) for (const sp of ['k', 'b']) { const set = r[sp] || {}, space = sp === 'k' ? 'kitchen' : 'bath'; for (const part in set) { const P = __gc.Cat.part(space, part); if (!P) return part; for (const at in set[part]) { const a = P.attrs.find((x) => x.id === at); if (!a || !a.opts.some((o) => (o.id || o) === set[part][at])) return part + '.' + at + '=' + set[part][at]; } } } return ''; }) === '');
  // contact gate: looking is free, saving asks; nothing is sent
  await p.evaluate(() => { document.getElementById('say').hidden = true; document.getElementById('bPhoto').click(); }); t('saving asks for name and phone', await p.locator('.modal #gPhone').count() === 1);
  await p.fill('#gName', 'Pat Sample'); await p.fill('#gPhone', '555 010 0199'); await p.locator('.modal button[type=submit]').click(); t('code step says nothing was sent', /nothing was sent/i.test(await p.locator('.modal').innerText()));
  const dl = p.waitForEvent('download', { timeout: 20000 }).catch(() => null); await p.fill('#gCode', '123456'); await p.locator('.modal button[type=submit]').click(); const got = await dl; t('picture downloads after the code', !!got && /grayco-design\.jpg/.test(got.suggestedFilename()));
  t("project level shows only $ marks", /^\${1,3}$/.test((await p.locator('#levelVal span').innerText()).trim()));
  await p.fill('#fName', 'Pat Sample'); await p.fill('#fEmail', 'pat@example.com'); await p.fill('#fPhone', ''); t('text consent is not ticked in advance', !(await p.locator('#fTexts').isChecked())); await p.locator('#sendForm button[type=submit]').click();
  const th = await p.locator('#thanks').innerText().catch(() => ''); t('thank-you screen: call + portal text, sample only', /call you/i.test(th) && /portal/i.test(th) && /nothing was sent/i.test(th));
  // photo tool on a picture drawn here: tan wall, bright window, brown floor
  await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 600, 0); g.addColorStop(0, '#cdbb9c'); g.addColorStop(1, '#a89878'); x.fillStyle = g; x.fillRect(0, 0, 600, 280); x.fillStyle = '#6b4a2e'; x.fillRect(0, 280, 600, 120); x.fillStyle = '#fff'; x.fillRect(215, 55, 170, 130); x.fillStyle = '#dff0ff'; x.fillRect(225, 65, 150, 110); const im = new Image(); return new Promise((ok) => { im.onload = () => { __gc.Photo.load(im); ok(); }; im.src = c.toDataURL(); }); });
  const px = (x, y) => p.evaluate(([a, b]) => Array.from(__gc.Photo.canvas.getContext('2d').getImageData(a, b, 1, 1).data), [x, y]); const w0 = await px(80, 120), win0 = await px(300, 120), f0 = await px(300, 340);
  await p.evaluate(() => { __gc.Photo.tapAt(80, 120); __gc.Photo.setColor('wall', 'p_sage'); }); const w1 = await px(80, 120), w1r = await px(520, 120), win1 = await px(300, 120), f1 = await px(300, 340), d3 = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  t('photo: wall takes the new colour', d3(w0, w1) > 30 && w1[1] >= w1[0], w0 + ' / ' + w1); t('photo: window and floor stay', d3(win0, win1) < 6 && d3(f0, f1) < 6); t('photo: wall keeps its light and shade', w1[1] > w1r[1] + 8, w1 + ' / ' + w1r);
  t('photo: marked "Picture idea, not exact"', /picture idea, not exact/i.test(await p.locator('#photo').innerText()));
  // whole page: no digit after "$", no overlap in the top bar, no outside request
  const txt = await p.evaluate(() => document.body.innerText); t('no digit after "$" anywhere', !/\$\s*\d/.test(txt));
  await p.evaluate(() => __gc.UI.openTray('cabinets', true)); await p.locator('.tray .btn', { hasText: 'See more' }).click(); await p.waitForTimeout(400); const ptxt = await p.locator('#panel').innerText(); t('full list opens with many choices', (await p.locator('#panel .opt').count()) > 20 && !/\$\s*\d/.test(ptxt)); await p.locator('#panelX').click();
  const over = (page) => page.evaluate(() => { const bad = []; for (const g of document.querySelectorAll('.studio .hud')) { const k = [...g.children].filter((c) => c.offsetParent); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const a = k[i].getBoundingClientRect(), b = k[j].getBoundingClientRect(); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(k[i].id + '/' + k[j].id); } } const tl = document.querySelector('.hud.tl').getBoundingClientRect(), tr = document.querySelector('.hud.tr').getBoundingClientRect(); if (tl.right > tr.left && tl.bottom > tr.top + 1 && tr.bottom > tl.top + 1) bad.push('top bars'); if (document.documentElement.scrollWidth > window.innerWidth + 1) bad.push('page wider than screen'); return bad; });
  const o1 = await over(p); t('desktop: controls do not overlap', o1.length === 0, o1.join(' ')); t('desktop: no outside requests', D.ext.length === 0, D.ext[0]); t('desktop: no page errors in the whole run', D.errs.length === 0, D.errs[0]);
  t('nothing stored in cookies', (await D.ctx.cookies()).length === 0); await D.ctx.close();
  /* limit preview */
  const L = await open(1440, 900, '&preview=limit'); await L.page.evaluate(() => document.getElementById('bPhoto').click()); const lt = await L.page.locator('.modal').innerText(); t('over the limit: friendly call offer, no save', /need more rooms/i.test(lt) && /call/i.test(lt) && await L.page.locator('.modal #gPhone').count() === 0); await L.ctx.close();
  /* phone */
  const P = await open(390, 844, '', true), m = P.page; t('page opens with no errors (phone)', P.errs.length === 0, P.errs[0]);
  await m.evaluate(() => { document.getElementById('studio').scrollIntoView(); }); await m.waitForTimeout(500); const o2 = await over(m); t('phone: controls do not overlap', o2.length === 0, o2.join(' '));
  await m.evaluate(() => __gc.UI.openTray('cabinets', true)); const tr = await m.evaluate(() => { const r = document.querySelector('.tray').getBoundingClientRect(), s = document.getElementById('studio').getBoundingClientRect(); return [r.left, r.right, r.bottom - s.bottom, r.width]; });
  t('phone: tray is a bottom sheet inside the screen', tr[0] >= 0 && tr[1] <= 391 && Math.abs(tr[2]) < 2, tr.join(',')); await m.locator('.tray .pick[aria-pressed="false"]').first().tap(); t('phone: a tap on a pick is kept', await m.evaluate(() => !document.getElementById('bUndo').disabled));
  t('phone: no outside requests', P.ext.length === 0, P.ext[0]); t('phone: no page errors', P.errs.length === 0, P.errs[0]); await P.ctx.close();
} catch (e) { t('test run finished', false, String(e && e.stack || e).slice(0, 500)); }
await browser.close(); srv.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed'); if (fail) { console.log(bad.join('\n')); process.exit(1); }
