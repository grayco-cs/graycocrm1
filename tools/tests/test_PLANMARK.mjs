// test_PLANMARK.mjs — patch PLANMARK (owner 12/23: "people on bid portal should be able to edit, measure download from portal and bid site")
//   node tools/tests/test_PLANMARK.mjs      (real browser; screenshots → $SHOTS; never in the repo)
// What a sub really does: on a phone, opens a plan, ✏️ Mark up, draws with a finger, pinches, writes words, an arrow, a box, a cloud, rubs one
// out, undoes, closes, opens again (still there), ⬇ Download with my marks (the marks are where they were drawn, the plan file is unchanged).
// Then the same in Spanish, a sheet stored sideways, a locked PDF (→ a picture), staff looking at a sub's marks (read only), the desktop.
// Made-up plans; what is saved goes through the real server cleaner (_lib/takeoffs.js).
import { createRequire } from 'module'; import fs from 'fs'; import http from 'http'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wplans'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const PL = require(ROOT + '/vendor/pdf-lib-1.17.1.min.js'), T = require(ROOT + '/netlify/functions/_lib/takeoffs.js');
async function sheet(w, h, rot) { const d = await PL.PDFDocument.create(), f = await d.embedFont(PL.StandardFonts.Helvetica), p = d.addPage([w, h]); if (rot) p.setRotation(PL.degrees(rot));
  p.drawText('FLOOR PLAN  SCALE: 1/4" = 1\'-0"', { x: 60, y: 60, size: 14, font: f }); p.drawRectangle({ x: 300, y: 300, width: 720, height: 360, borderWidth: 2, borderColor: PL.rgb(0, 0, 0), color: PL.rgb(1, 1, 1) }); return Buffer.from(await d.save()); }
const PLANS = { q: await sheet(2592, 1728), r: await sheet(1728, 2592, 90), x: await sheet(2592, 1728) }, STORE = {}, LIB = { broken: false };
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>mark</title></head><body style="margin:0"><script src="/planmeasure-core.js"></script><script src="/planmeasure.js"></script><script>
var q = new URLSearchParams(location.search), f = q.get('f'); window.__dl = [];
var oc = URL.createObjectURL; URL.createObjectURL = function (b) { var u = oc.call(URL, b); window.__lastBlob = b; return u; };
document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[download]'); if (a) window.__dl.push({ name: a.getAttribute('download'), blob: window.__lastBlob }); }, true);
window.__open = function () { return window.__h = GCPlanMeasure.open({ lang: q.get('lang') || 'en', readOnly: q.get('ro') === '1', staff: q.get('ro') === '1', ownerLabel: q.get('ro') === '1' ? 'takeoff by Sample Flooring Co.' : '', start: q.get('start') || '', file: { name: 'A-101 ' + f + '.pdf', type: 'application/pdf', url: '/plan-' + f + '.pdf' },
  load: function () { return fetch('/__store?f=' + f).then(function (r) { return r.json(); }); }, save: q.get('ro') === '1' ? null : function (doc) { return fetch('/__store?f=' + f, { method: 'POST', body: JSON.stringify(doc) }).then(function (r) { return r.json(); }); } }); };
window.__open();</script></body></html>`;
const server = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'), J = o => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/__m.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(PAGE); }
  const m = /^\/plan-(\w)\.pdf$/.exec(u.pathname); if (m) { res.writeHead(200, { 'Content-Type': 'application/pdf' }); return res.end(PLANS[m[1]]); }
  if (u.pathname === '/__store') { const k = u.searchParams.get('f'); if (req.method === 'POST') { let b = ''; req.on('data', c => b += c); req.on('end', () => { STORE[k] = T.clean(JSON.parse(b), { name: k }); J({ ok: true }); }); return; } return J(STORE[k] || null); }
  const okf = ['/planmeasure.js', '/planmeasure-core.js', '/vendor/pdf-lib-1.17.1.min.js', '/planbuilder/vendor/pdfjs/pdf.min.mjs', '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs'];
  if (!okf.includes(u.pathname) || LIB.broken && /pdf-lib/.test(u.pathname)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/javascript' }); fs.createReadStream(ROOT + u.pathname).pipe(res); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + server.address().port;
const { chromium } = require('playwright'), browser = await chromium.launch(), errors = [];
async function openPage(q, phone) { const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: !!phone, isMobile: !!phone, userAgent: phone ? 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36' : undefined });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog ' + d.type()); d.dismiss(); });
  await page.route(/^https:/, r => r.abort()); await page.goto(BASE + '/__m.html?' + q); await ready(page); page.cdp = await ctx.newCDPSession(page); return page; }
const ready = page => page.waitForFunction(() => window.__h && window.__h.state().size && window.__h.state().loaded && document.querySelector('[data-pm-viewport] canvas').width > 100, null, { timeout: 30000 });
const st = page => page.evaluate(() => { const s = window.__h.state(); return { items: s.doc.items, mode: s.mode, tool: s.tool, z: s.view.z, x: s.view.x, y: s.view.y, undo: s.undo.length }; });
const cl = (page, p) => page.evaluate(p => window.__h.toClient(p), p);
async function finger(page, pts) { const T2 = (type, p) => page.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] }); await T2('touchStart', pts[0]); for (const p of pts.slice(1)) await T2('touchMove', p); await T2('touchEnd'); await page.waitForTimeout(60); }
const along = async (page, pg, n = 8) => { const c = []; for (const p of pg) c.push(await cl(page, p)); const o = [c[0]]; for (let i = 1; i < c.length; i++) for (let k = 1; k <= n; k++) o.push([c[i - 1][0] + (c[i][0] - c[i - 1][0]) * k / n, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * k / n]); return o; };
const tapAt = async (page, c) => { await page.waitForTimeout(350); await page.touchscreen.tap(c[0], c[1]); await page.waitForTimeout(120); };
const saved = page => page.waitForFunction(() => /^saved$/.test(document.querySelector('[data-pm-save]').getAttribute('data-pm-save')), null, { timeout: 15000 });
/* the downloaded file: its name, and the color of the paper at some points (seen the way a PDF reader shows it) */
async function dl(page, pts) { const n = await page.evaluate(() => window.__dl.length); if (await page.isVisible('[data-pm-dlx="marked"]') === false) await page.click('[data-pm-dlbtn]'); await page.click('[data-pm-dlx="marked"]'); await page.waitForFunction(n => window.__dl.length > n, n, { timeout: 40000 });
  return page.evaluate(async pts => { const d = window.__dl[window.__dl.length - 1], buf = new Uint8Array(await d.blob.arrayBuffer()), o = { name: d.name, type: d.blob.type };
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); let sc = 1;
    if (/pdf/.test(o.type)) { const lib = await import('/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs'; const pdf = await lib.getDocument({ data: buf }).promise; o.pages = pdf.numPages; const p = await pdf.getPage(1), v = p.getViewport({ scale: 1 }); o.text = (await p.getTextContent()).items.map(i => i.str).join('|'); c.width = v.width; c.height = v.height; await p.render({ canvasContext: x, viewport: v }).promise; }
    else { const im = await createImageBitmap(d.blob); c.width = im.width; c.height = im.height; x.drawImage(im, 0, 0); sc = im.width / 2592; }
    o.px = pts.map(p => { let best = [255, 255, 255]; const r = Math.ceil(5 * sc), g = x.getImageData(Math.round(p[0] * sc) - r, Math.round(p[1] * sc) - r, r * 2 + 1, r * 2 + 1).data; for (let i = 0; i < g.length; i += 4) { const q = [g[i], g[i + 1], g[i + 2]]; if (Math.max(...q) - Math.min(...q) > Math.max(...best) - Math.min(...best)) best = q; } return best; }); o.png = c.toDataURL('image/jpeg', .7); return o; }, pts); }
const red = q => q[0] > 180 && q[1] < 110 && q[2] < 110, blue = q => q[2] > 180 && q[0] < 110, yellow = q => q[0] > 200 && q[1] > 170 && q[2] < 200;

/* ── a sub on a phone ── */
let p = await openPage('f=q', true); const orig = Buffer.from(PLANS.q);
await p.tap('[data-pm-modebtn="mark"]'); let s = await st(p); ok(s.mode === 'mark' && s.tool === 'pen', 'one tap on ✏️ Mark up → the pen is in the hand', s);
const small = await p.evaluate(() => [...document.querySelectorAll('[data-pm-tools] button, [data-pm-markcolor]')].filter(b => { const r = b.getBoundingClientRect(); return r.height < 40 || r.width < 40; }).map(b => b.textContent + b.getBoundingClientRect().height)); ok(!small.length, 'the buttons are big enough for a finger', small);
await finger(p, await along(p, [[400, 500], [700, 700], [1000, 500]])); s = await st(p); ok(s.items.length === 1 && s.items[0].type === 'pen' && s.items[0].color === '#DC2626' && Math.abs(s.items[0].pts[0][0] - 400) < 12, 'a finger draws a red pen line where it went (the plan did not move)', s.items);
const z0 = s.z; const TT = (type, a) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: a.map((q, i) => ({ x: q[0], y: q[1], id: i + 1 })) });
await TT('touchStart', [[150, 400]]); await TT('touchMove', [[152, 402]]); await TT('touchStart', [[152, 402], [240, 402]]); for (let k = 1; k <= 5; k++) await TT('touchMove', [[152 - k * 12, 402], [240 + k * 12, 402]]); await TT('touchEnd', []); await p.waitForTimeout(80);
s = await st(p); ok(s.z > z0 * 1.5 && s.items.length === 1, 'two fingers zoom while the pen is in the hand — no stray line', { z: s.z, z0, n: s.items.length });
await p.tap('[data-pm-fit]');
await p.tap('[data-pm-tool="marker"]'); await finger(p, await along(p, [[400, 1000], [1000, 1000]]));
await p.tap('[data-pm-tool="arrow"]'); await p.tap('[data-pm-markcolor="#2563EB"]'); await finger(p, await along(p, [[1300, 1300], [1700, 900]]));
await p.tap('[data-pm-tool="box"]'); await finger(p, await along(p, [[1400, 300], [1900, 600]]));
await p.tap('[data-pm-tool="cloud"]'); await finger(p, await along(p, [[2000, 900], [2450, 1300]]));
s = await st(p); ok(s.items.map(x => x.type).join() === 'pen,marker,arrow,box,cloud' && s.items[2].color === '#2563EB' && s.items[1].color === '#FACC15', 'highlighter, arrow, box, cloud — the color picked is used', s.items.map(x => [x.type, x.color]));
await p.tap('[data-pm-tool="box"]'); { const c = await cl(p, [600, 1300]); await tapAt(p, c); } ok((await st(p)).items.length === 5 && /drag/i.test(await p.textContent('[data-pm-toast]')), 'just a tap with the box tool: nothing is added, it says to drag');
await p.tap('[data-pm-tool="text"]'); { const c = await cl(p, [500, 1350]); await tapAt(p, c); } await p.fill('[data-pm-f="text"]', 'Verify soffit\nheight here'); await p.screenshot({ path: SHOTS + '/B_phone_text.png' }); await p.tap('[data-pm-done]');
s = await st(p); ok(s.items.length === 6 && s.items[5].text === 'Verify soffit\nheight here', 'words where they were tapped', s.items[5]);
await p.tap('[data-pm-tool="text"]'); { const c = await cl(p, [1200, 200]); await tapAt(p, c); } await p.tap('[data-pm-done]'); ok((await st(p)).items.length === 6, 'words never typed leave nothing behind');
await p.screenshot({ path: SHOTS + '/B_phone_marks.png' });
await p.tap('[data-pm-tool="erase"]'); await finger(p, await along(p, [[1650, 200], [1650, 400]])); s = await st(p); ok(s.items.length === 5 && !s.items.some(x => x.type === 'box'), 'rubbing over the box takes it off, and only it', s.items.map(x => x.type));
await p.tap('[data-pm-undo]'); ok((await st(p)).items.length === 6, 'undo brings it back'); await p.tap('[data-pm-redo]'); ok((await st(p)).items.length === 5, 'redo takes it off again');
await saved(p); await p.tap('[data-pm-close]'); await p.waitForTimeout(300); ok(!(await p.$('.gcpm')), 'closed');
await p.reload(); await ready(p); await p.waitForSelector('.gcpm-svg [data-pm-item]', { state: 'attached' }); s = await st(p); ok(s.items.map(x => x.type).join() === 'pen,marker,arrow,cloud,text' && s.items[4].text === 'Verify soffit\nheight here' && await p.evaluate(() => document.querySelectorAll('.gcpm-svg [data-pm-item]').length) === 5, 'opened again: every mark is still there', s.items.map(x => x.type));
const pen = s.items[0].pts, mid = [(pen[0][0] + pen[1][0]) / 2, (pen[0][1] + pen[1][1]) / 2];
let d = await dl(p, [mid, [700, 1000], [1500, 1100], [1650, 300]]); fs.writeFileSync(SHOTS + '/B_download.jpg', Buffer.from(d.png.split(',')[1], 'base64'));
ok(/A-101 q - with my marks\.pdf$/.test(d.name) && red(d.px[0]) && yellow(d.px[1]) && blue(d.px[2]) && d.px[3].every(v => v > 240), '⬇ Download with my marks: a PDF, each mark where it was drawn, the erased box not in it', { name: d.name, px: d.px });
ok(/Verify soffit/.test(d.text) && /height here/.test(d.text) && /FLOOR PLAN/.test(d.text), 'the words and the plan\'s own text are in the PDF', d.text); ok(Buffer.compare(orig, PLANS.q) === 0, 'the plan file itself is not changed');
ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'nothing runs off the phone screen');
/* measuring is still there, on the same sheet, and a mark never counts as a quantity */
if (await p.isVisible('[data-pm-panel] button')) await p.evaluate(() => { const b = [...document.querySelectorAll('[data-pm-panel] button')].find(x => x.textContent === '✕'); if (b) b.click(); });
await p.tap('[data-pm-tool="line"]'); for (const q of [[300, 1068], [1020, 1068]]) { const c = await cl(p, q); await tapAt(p, c); await p.waitForTimeout(60); } await p.tap('[data-pm-finish]');
s = await st(p); ok(s.items.length === 6 && s.items[5].type === 'line', '📐 Measure still works next to the marks', s.items.length); await saved(p); const tot = T.totals([STORE.q]); ok(tot.length === 1 && tot[0].unit === 'LF' && Math.abs(tot[0].qty - 40) < 2, 'the totals hold the 40 ft wall and nothing from the marks', tot);
await p.context().close();

/* ── Spanish; a sheet stored sideways ── */
p = await openPage('f=r&lang=es', true); await p.tap('[data-pm-modebtn="mark"]'); const es = await p.textContent('[data-pm-tools]') + await p.textContent('[data-pm-hint]'); ok(/Marcar/.test(es) && /Lápiz/.test(es) && /Nube/.test(es) && /Dibuje/.test(es) && !/Highlighter|Erase|Draw on/.test(es), 'in Spanish', es); await p.screenshot({ path: SHOTS + '/B_phone_es.png' });
await finger(p, await along(p, [[500, 400], [1500, 400]])); await p.tap('[data-pm-tool="text"]'); { const c = await cl(p, [1200, 1200]); await tapAt(p, c); } await p.fill('[data-pm-f="text"]', 'Aqui'); await p.tap('[data-pm-done]'); s = await st(p); const ty = s.items[1];
await saved(p); d = await dl(p, [[1000, s.items[0].pts[0][1]], [ty.pts[0][0] + ty.size * 0.35, ty.pts[0][1] + ty.size * 0.7]]); ok(red(d.px[0]) && red(d.px[1]), 'a sheet stored sideways: the line and the words land in the right place, upright', d.px); fs.writeFileSync(SHOTS + '/B_download_sideways.jpg', Buffer.from(d.png.split(',')[1], 'base64')); await p.context().close();

/* ── the PDF cannot be written on → a picture ── */
LIB.broken = true; STORE.x = JSON.parse(JSON.stringify(STORE.q)); p = await openPage('f=x', true); d = await dl(p, [mid]); ok(/with my marks\.png$/.test(d.name) && red(d.px[0]), 'a PDF that cannot be marked → this sheet as a picture with the marks', { n: d.name, px: d.px }); LIB.broken = false; await p.context().close();

/* ── GrayCo staff look at the sub's marks: read only ── */
p = await openPage('f=q&ro=1'); ok(!(await p.$('[data-pm-tools]')) && !(await p.$('[data-pm-undo]')) && (await st(p)).items.length === 6, 'staff see the sub\'s marks with no way to change them'); await p.waitForTimeout(300); await p.screenshot({ path: SHOTS + '/B_desk_staff_readonly.png' });
d = await dl(p, [mid]); ok(/with marks\.pdf$/.test(d.name) && red(d.px[0]), 'and can download the plan with them', d.name); await p.context().close();

/* ── the desktop, mouse ── */
p = await openPage('f=x&start=mark'); s = await st(p); ok(s.mode === 'mark' && s.tool === 'pen', 'opened with ✏️ Mark up: straight to the pen');
const n0 = s.items.length, path1 = await along(p, [[1400, 1200], [1800, 1500]]); await p.mouse.move(...path1[0]); await p.mouse.down(); for (const c of path1) await p.mouse.move(...c); await p.mouse.up(); ok((await st(p)).items.length === n0 + 1, 'the mouse draws');
await p.click('[data-pm-tool="pan"]'); { const c = await cl(p, [1600, 1350]); await p.mouse.click(...c); } await p.click('[data-pm-panel] [data-pm-color="#059669"]'); s = await st(p); ok(s.items[n0].color === '#059669', 'tap a mark → change its color'); await p.screenshot({ path: SHOTS + '/B_desk_mark.png' });
await p.click('[data-pm-del]'); ok((await st(p)).items.length === n0, '… or take it off'); await p.keyboard.press('Control+z'); ok((await st(p)).items.length === n0 + 1, 'Ctrl+Z'); await saved(p);
ok(!errors.length, 'no page errors, no pop-ups', errors);
await browser.close(); server.close(); console.log((fail ? 'FAILED ' + fail + ' of ' : 'ALL PASS ') + (pass + fail)); process.exit(fail ? 1 : 0);
