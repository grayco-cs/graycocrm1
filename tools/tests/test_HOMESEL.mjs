/* patch HOMESEL browser tests: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_HOMESEL.mjs [repo]
   Made-up customers / products only; the portal's functions run here in Node against an in-memory fake cloud, and the CRM runs in
   the test harness (tools/tests/lib/wN) — nothing leaves this computer.
   PORTAL (desktop 1280 + phone 390): "🏠 Home record & selections" on Home — the "Please choose" request with photo options, the
     hidden price is not on the page (the shown one is), ✅ OK this one, 💬 a question, ➕ add an entry with a photo; no sideways
     scroll; zero page errors.
   CRM (desktop + 390): the chip on the job's Customer portal card, the staff sheet with prices, 🔒 staff only / 👁 shown tags and
     the ⏳ 6-month chip (✅ Keep works), the ⏳ chip on 📚 Product library rows; zero page errors.
   Screenshots (deviceScaleFactor 2) → $HOMESEL_SHOTS. */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import http from 'http';
import zlib from 'zlib';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const FNDIR = path.join(ROOT, 'netlify/functions');
const SHOTS = process.env.HOMESEL_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/homesel';
const HARNESS = process.env.GC_HARNESS || path.join(ROOT, 'tools/tests/lib/wN/harness_ER.mjs');
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tok = () => b64u(crypto.randomBytes(32));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* a real little PNG (solid color) — the sample photos */
function crc32(buf){ let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data){ const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); }
function png(w, h, rgb, stripe){
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const alt = stripe && ((Math.floor(x / 12) + Math.floor(y / 6)) % 2); const col = alt ? stripe : rgb; raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; ih[10] = 0; ih[11] = 0; ih[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const DU = b => 'data:image/png;base64,' + b.toString('base64');
const SUBWAY = png(96, 72, [246, 246, 242], [220, 220, 214]), HERR = png(96, 72, [128, 132, 138], [104, 108, 114]), CREAM = png(96, 72, [236, 224, 198]), OAT = png(96, 72, [214, 200, 172]);

/* ═════════ the fake cloud (as test_HOMESEL_fn.mjs) ═════════ */
const KV = {}, TABLES = { gc_portal: [], gc_portal_session: [], gc_staff: [] }, STORE = {}, SENT = [];
let tick = 0;
function put(key, v){ KV[key] = { value: v, at: new Date(Date.now() + (++tick)).toISOString() }; }
function get(key){ const r = KV[key]; if (!r) return undefined; let v = r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }
function res(status, body){ return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) }; }
const dec = v => decodeURIComponent(String(v || ''));
function match(row, k, c){ const v = row[k]; if (c.startsWith('eq.')) return String(v) === dec(c.slice(3)); if (c.startsWith('in.')) return dec(c.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(v)); return true; }
function filt(rows, u){ const skip = ['select', 'order', 'limit', 'on_conflict', 'offset']; let out = rows; for (const [k, c] of u.searchParams) if (!skip.includes(k)) out = out.filter(r => match(r, k, c)); return out; }
const STAFF_TOKENS = { 'Bearer good-pm': 'pm.one@grayco-cs.test' };
const SB = 'fake-homesel.supabase.co';
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const method = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  const u = new URL(url);
  if (u.hostname === 'api.resend.com' || u.hostname === 'api.twilio.com') { SENT.push(u.hostname); return res(200, {}); }
  if (u.hostname !== SB) return res(404, {});
  const hd = o.headers || {};
  if (u.pathname === '/auth/v1/user') { const e = STAFF_TOKENS[hd.Authorization || hd.authorization || '']; return e ? res(200, { id: 'u', email: e }) : res(401, {}); }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) { const b = JSON.parse(o.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); }
  if (u.pathname.startsWith('/storage/v1/object/')) { STORE[u.pathname.split('/').pop()] = o.body; return res(200, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    const pref = String(hd.Prefer || hd.prefer || '');
    if (method === 'POST') { const b = JSON.parse(o.body), rows = Array.isArray(b) ? b : [b], out = []; rows.forEach(r => { if (/ignore-duplicates/.test(pref) && KV[r.key]) return; put(r.key, r.value); out.push({ key: r.key }); }); return res(201, /return=representation/.test(pref) ? out : []); }
    if (method === 'PATCH') { const k = dec((u.searchParams.get('key') || '').slice(3)), want = u.searchParams.get('updated_at'); if (!KV[k] || (want && KV[k].at !== dec(want.slice(3)))) return res(200, []); put(k, JSON.parse(o.body).value); return res(200, [{ key: k }]); }
    const eq = u.searchParams.get('key') || '';
    const keys = eq.startsWith('eq.') ? [dec(eq.slice(3))] : eq.startsWith('in.') ? dec(eq.slice(3)).replace(/^\(|\)$/g, '').split(',').map(k => k.replace(/"/g, '')) : [];
    return res(200, keys.filter(k => KV[k]).map(k => ({ key: k, value: KV[k].value, updated_at: KV[k].at })));
  }
  const tm = /^\/rest\/v1\/(gc_portal|gc_portal_session|gc_staff)$/.exec(u.pathname);
  if (tm) { const T = TABLES[tm[1]]; if (method === 'GET') return res(200, filt(T, u)); if (method === 'PATCH') { filt(T, u).forEach(r => Object.assign(r, JSON.parse(o.body))); return res(200, []); } return res(201, []); }
  return res(200, []);
};
process.env.SUPABASE_URL = 'https://' + SB;
process.env.SUPABASE_SERVICE_KEY = 'sb_secret_test_only';
process.env.RESEND_API_KEY = 're_test_only';
['CUST_QUIET_OFF', 'PORTAL_MAIL_OFF', 'URL', 'DEPLOY_PRIME_URL', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN'].forEach(k => delete process.env[k]);

const USERS = [{ name: 'Pat Manager', email: 'pm.one@grayco-cs.test', role: 'Project Manager', active: true }, { name: 'Olive Office', email: 'office.one@grayco-cs.test', role: 'Office', active: true }];
TABLES.gc_staff.push({ email: 'pm.one@grayco-cs.test', name: 'Pat Manager', role: 'staff', active: true });
const PROJECTS = [{ id: 'PJA', name: 'Alpha Kitchen Remodel', client: 'Ann Alpha', clientEmail: 'ann@example.test', clientPhone: '901-555-0111', address: '1 Alpha Lane, Bartlett TN', pm: 'Pat Manager', status: 'Active', contract: 24000 }];
const LIBRARY = [
  { id: 'lib_old', cat: 'Paint', brand: 'Demo Paints', line: 'Interior Satin', color: 'Oat', price: 41.5, unit: 'gal', vendor: 'Demo Paint Store', priceAt: '2026-03-02T12:00:00.000Z', at: '2026-03-02T12:00:00.000Z', updatedAt: '2026-03-02T12:00:00.000Z' },
  { id: 'lib_new', cat: 'Paint', brand: 'Demo Paints', line: 'Interior Satin', color: 'Linen', price: 42, unit: 'gal', priceAt: new Date(Date.now() - 20 * 864e5).toISOString(), at: '2026-11-01T12:00:00.000Z', updatedAt: '2026-11-01T12:00:00.000Z' }];
function world(){ for (const k of Object.keys(KV)) delete KV[k]; put('users', USERS); put('projects', PROJECTS); put('selectionLibrary', LIBRARY); put('gc_automation_pause', { on: false }); }
world();
const LINK_A = tok();
TABLES.gc_portal.push({ token: LINK_A, project_id: 'PJA', revoked: false });

const HS = require(path.join(ROOT, 'homesel-core.js'));
const fn = require(FNDIR + '/homesel.js');
const C = require(FNDIR + '/portal.js')._core;
const R = async (b, hd) => { try { C._reset(); } catch (e) {} const r = await fn.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://crm.grayco-cs.com', 'x-forwarded-for': '10.5.' + Math.floor(Math.random() * 250) + '.1' }, hd || {}), body: JSON.stringify(b) }); return { status: r.statusCode, data: JSON.parse(r.body || '{}'), raw: r.body }; };
const PM = { authorization: 'Bearer good-pm' };

/* the house as staff set it up (through the real function) */
async function seed(){
  const up = async b => (await R({ action: 'staff-photo', projectId: 'PJA', dataUrl: DU(b) }, PM)).data.ref;
  const p1 = await up(SUBWAY), p2 = await up(HERR), p3 = await up(CREAM), p4 = await up(OAT);
  let r = await R({ action: 'staff-request-save', projectId: 'PJA', request: { cat: 'tile', area: 'Kitchen', title: 'Kitchen backsplash — please choose one', question: 'Here are the three samples we talked about. Tap ✅ on the one you like, or ask us a question.', due: '2027-01-08',
    options: [{ label: 'White subway 3x6', brand: 'Demo Tile Co', product: 'Subway 3x6', color: 'White', finish: 'Gloss', price: 3.25, unit: 'sf', vendor: 'Demo Supply', photos: [p1], showPrice: true },
      { label: 'Gray herringbone', brand: 'Demo Tile Co', product: 'Herringbone 2x8', color: 'Storm Gray', finish: 'Matte', price: 123.45, unit: 'sf', vendor: 'Demo Supply', photos: [p2] },
      { label: 'Cream square 4x4', brand: 'Demo Tile Co', product: 'Square 4x4', color: 'Cream', photos: [p3] }] } }, PM);
  assert.strictEqual(r.status, 200, r.raw);
  r = await R({ action: 'staff-entry-save', projectId: 'PJA', entry: { cat: 'paint', area: 'Living room', libId: 'lib_old', brand: 'Demo Paints', product: 'Interior Satin', color: 'Oat', code: 'DP-101', finish: 'Satin', price: 41.5, unit: 'gal', vendor: 'Demo Paint Store', status: 'existing', photos: [p4], notes: 'Walls, all four sides' } }, PM);
  assert.strictEqual(r.status, 200, r.raw);
  await R({ action: 'staff-entry-save', projectId: 'PJA', entry: { cat: 'roofing', area: 'Whole house', brand: 'Demo Roof', product: 'Architectural shingle', color: 'Weathered Wood', status: 'existing' } }, PM);
  await R({ action: 'staff-entry-save', projectId: 'PJA', entry: { cat: 'cabinets', area: 'Kitchen', brand: 'Demo Cabinets', product: 'Shaker', color: 'Harbor Blue paint', status: 'selected', jobId: 'PJA', price: 9800, unit: 'job', showPrice: false } }, PM);
}

/* images: the signed links point at the fake storage host — answer them with the stored PNGs */
async function routeImages(ctx){
  await ctx.route('https://' + SB + '/**', async rt => {
    const name = new URL(rt.request().url()).pathname.split('/').pop(); const b = STORE[name];
    return rt.fulfill(b ? { status: 200, contentType: 'image/png', body: Buffer.isBuffer(b) ? b : Buffer.from(b) } : { status: 404, body: '' });
  });
}

console.log('PORTAL');
let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { console.log('  (no playwright — browser tests skipped)'); }
if (chromium) {
  await seed();
  const PORT = 18600 + Math.floor(Math.random() * 900), HOST = 'portal.localhost', ORIGIN = 'http://' + HOST + ':' + PORT;
  const server = http.createServer((rq, rs) => {
    let body = []; rq.on('data', c => body.push(c)); rq.on('end', async () => {
      body = Buffer.concat(body).toString();
      const u = new URL(rq.url, ORIGIN);
      if (u.pathname.startsWith('/.netlify/functions/')) {
        const name = u.pathname.split('/').pop().replace(/[^a-z0-9-]/gi, ''), f = path.join(FNDIR, name + '.js');
        if (!fs.existsSync(f)) { rs.writeHead(404, { 'Content-Type': 'application/json' }); return rs.end('{}'); }
        const headers = Object.assign({}, rq.headers, { origin: 'https://portal.grayco-cs.com', 'x-forwarded-for': '10.77.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) });
        let out; try { try { C._reset(); } catch (e) {} out = await require(f).handler({ httpMethod: rq.method, headers, body, queryStringParameters: Object.fromEntries(u.searchParams), rawUrl: u.href, path: u.pathname }); } catch (e) { out = { statusCode: 500, body: JSON.stringify({ ok: false, error: String(e && e.message) }) }; }
        rs.writeHead(out.statusCode || 200, { 'Content-Type': 'application/json' }); return rs.end(typeof out.body === 'string' ? out.body : JSON.stringify(out.body || {}));
      }
      let f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/portal.html' : u.pathname));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) f = path.join(ROOT, 'portal.html');
      const ct = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg' }[path.extname(f)] || 'application/octet-stream';
      rs.writeHead(200, { 'Content-Type': ct + (/text|json|javascript/.test(ct) ? '; charset=utf-8' : '') }); fs.createReadStream(f).pipe(rs);
    });
  });
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + HOST + ' 127.0.0.1', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + HOST] });
  const portalPage = async (vp, mobile) => {
    const ctx = await browser.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); localStorage.setItem('gc_lang', 'en'); } catch (e) {} });
    await routeImages(ctx);
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(ORIGIN + '/#t=' + LINK_A);
    await pg.waitForSelector('#gchs .gchs-opt img', { timeout: 30000 });
    await pg.waitForFunction(() => Array.from(document.querySelectorAll('#gchs img')).every(i => i.complete), null, { timeout: 10000 }).catch(() => {});
    return { ctx, pg, errs };
  };
  const show = async (pg, sel) => { await pg.evaluate(q => { const el = document.querySelector(q); if (el) { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -8); } }, sel); await sleep(350); };

  await t('desktop 1280: the card — "Please choose" with photo options; the hidden price is not on the page, the shown one is; the home record', async () => {
    const { ctx, pg, errs } = await portalPage({ width: 1280, height: 900 });
    const txt = await pg.textContent('#gchs');
    assert.ok(/Home record & selections/.test(txt) && /Kitchen backsplash — please choose one/.test(txt) && /1 waiting for your OK/.test(txt), txt.slice(0, 300));
    assert.ok(/Price: \$3\.25 \/ sf/.test(txt), 'the shown price');
    assert.ok(!/123\.45|9,?800|41\.5|Demo Supply|Demo Paint Store|verify or keep|⏳/.test(txt), 'no hidden price, vendor or staff chip');
    assert.ok(/Interior Satin — Oat/.test(txt) && /Whole house/.test(txt) && /Selected for Alpha Kitchen Remodel/.test(txt));
    assert.strictEqual(await pg.$$eval('#gchs .gchs-opt img', l => l.filter(i => i.naturalWidth > 0).length), 3, 'the three sample photos load');
    await show(pg, '#gchs'); await pg.screenshot({ path: SHOTS + '/portal_desktop_please_choose.png' });
    await show(pg, '#gchs .gchs-ent'); await pg.screenshot({ path: SHOTS + '/portal_desktop_home_record.png' });
    assert.deepStrictEqual(errs, [], 'no page errors');
    await ctx.close();
  });
  await t('phone 390: ✅ OK this one, 💬 a question, ➕ add a color with a photo — no sideways scroll, no page errors', async () => {
    const { ctx, pg, errs } = await portalPage({ width: 390, height: 844 }, true);
    const wide = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(wide <= 1, 'no sideways scroll: ' + wide);
    await show(pg, '#gchs'); await pg.screenshot({ path: SHOTS + '/portal_phone_please_choose.png' });
    const opt = await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('#gchs .gchs-opt')).find(x => /Cream square/.test(x.textContent)); return b && b.getAttribute('data-opt'); });
    await pg.click('#gchs .gchs-opt[data-opt="' + opt + '"] [data-ok]');
    await pg.waitForFunction(() => /Thank you/.test((document.getElementById('gchs-msg') || {}).textContent || ''), null, { timeout: 15000 });
    const req = get(HS.kvKey(HS.propKey(PROJECTS[0]))).requests[0];
    assert.strictEqual(req.answer.optionId, opt);
    await pg.click('#gchs [data-askbtn]');
    await pg.fill('#gchs [data-ask]', 'Can we see the cream one in person?');
    await pg.click('#gchs [data-send]');
    await pg.waitForFunction(() => /Sent/.test((document.getElementById('gchs-msg') || {}).textContent || ''), null, { timeout: 15000 });
    assert.ok((get('gc_job_messages') || []).some(m => /cream one in person/.test(m.text) && m.notify[0].e === 'pm.one@grayco-cs.test'), 'the PM\'s 🔔');
    await show(pg, '#gchs .gchs-req'); await pg.screenshot({ path: SHOTS + '/portal_phone_after_ok.png' });
    await pg.click('#gchs-add');
    await pg.selectOption('#gchs-form [data-f="cat"]', 'floors');
    await pg.selectOption('#gchs-form [data-f="status"]', 'wanted');
    await pg.fill('#gchs-form [data-f="area"]', 'Primary bedroom');
    await pg.fill('#gchs-form [data-f="product"]', 'Wide plank LVP');
    await pg.fill('#gchs-form [data-f="color"]', 'Natural oak');
    await pg.setInputFiles('#gchs-form input[type=file]', { name: 'floor.png', mimeType: 'image/png', buffer: png(400, 300, [196, 160, 112], [176, 140, 96]) });
    await pg.waitForFunction(() => document.querySelectorAll('#gchs-form .gchs-pics img').length === 1, null, { timeout: 15000 });
    await show(pg, '#gchs-form'); await pg.screenshot({ path: SHOTS + '/portal_phone_add_entry.png' });
    await pg.click('#gchs-save');
    await pg.waitForFunction(() => /Wide plank LVP/.test((document.getElementById('gchs') || {}).textContent || '') && !document.getElementById('gchs-form'), null, { timeout: 15000 });
    const e = get(HS.kvKey(HS.propKey(PROJECTS[0]))).entries.find(x => x.product === 'Wide plank LVP');
    assert.ok(e && e.status === 'wanted' && e.photos.length === 1 && e.by.kind === 'customer', JSON.stringify(e));
    await show(pg, '#gchs .gchs-chips'); await pg.screenshot({ path: SHOTS + '/portal_phone_home_record.png' });
    const wide2 = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(wide2 <= 1, 'no sideways scroll after: ' + wide2);
    assert.ok(!/123\.45|9,?800/.test(await pg.textContent('#gchs')), 'no hidden price');
    assert.deepStrictEqual(errs, [], 'no page errors');
    await ctx.close();
  });
  await browser.close(); server.close();

  console.log('CRM');
  if (fs.existsSync(HARNESS)) {
    await t('CRM desktop + 390: the chip, the staff sheet with prices (🔒 / 👁), the ⏳ 6-month chip with ✅ Keep, the ⏳ chip on Product library rows', async () => {
      const H = await import(pathToFileURL(HARNESS).href);
      H.resetCloud();
      H.cset('users', [{ id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
      H.cset('projects', [Object.assign({}, PROJECTS[0], { pm: 'Demo PM' })]);
      H.cset('selectionLibrary', get('selectionLibrary'));
      const c = await H.computer('HSEL', { build: ROOT, dsf: 2, viewport: { width: 1280, height: 900 } });
      await routeImages(c.ctx);
      await c.ctx.route('**/.netlify/functions/homesel*', async rt => {
        const rq = rt.request();
        try { C._reset(); } catch (e) {}
        const out = await fn.handler({ httpMethod: 'POST', headers: Object.assign({}, rq.headers(), { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer good-pm', 'x-forwarded-for': '10.6.0.1' }), body: rq.postData() || '{}' });
        return rt.fulfill({ status: out.statusCode, contentType: 'application/json', body: out.body });
      });
      await H.signIn(c, 'pm@grayco-cs.com');
      const ok = await H.waitFor(c, () => !!(window._gcHomeSelStaff && window._gcCH && window._gcCH._i.proj('PJA') && ((window._crm || {}).users || []).some(u => u.name === 'Demo PM')), null, 90000);
      assert.ok(ok, 'the CRM is up with the patch');
      const bootGone = () => !Array.from(document.querySelectorAll('body *')).some(el => !el.closest('#gchs-staff') && el.children.length < 4 && /Loading the CRM/.test(el.textContent || '') && el.getBoundingClientRect().height > 0);
      await H.waitFor(c, bootGone, null, 60000); await H.sleep(1500);   /* the CRM's own first-load notice (in the harness the cloud never says "done") */
      const p = c.page();
      const chip = await c.ev(() => window._gcCH._i.hooks.chips('PJA'));
      assert.ok(/data-hsel="1"/.test(chip) && /Home record &amp; selections/.test(chip), chip);
      await c.ev(() => window._gcHomeSelStaff.open('PJA'));
      await H.waitFor(c, () => !!document.querySelector('#gchs-staff .gchsx-age'), null, 20000);
      await H.waitFor(c, () => Array.from(document.querySelectorAll('#gchs-staff img')).every(i => i.complete), null, 8000);
      await c.ev(() => { document.getElementById('gchs-staff').style.zIndex = '2147483000'; });   /* screenshots only: above the CRM's own boot notice */
      const txt = await c.ev(() => document.querySelector('#gchs-staff').textContent);
      assert.ok(/\$123\.45 \/ sf/.test(txt) && /🔒 staff only/.test(txt) && /👁 customer sees the price/.test(txt), 'prices + tags');
      assert.ok(/⏳ Price from Mar 2026 — verify or keep/.test(txt), 'the 6-month chip');
      assert.ok(/OK’d by Ann Alpha/.test(txt) && /cream one in person/.test(txt), 'the customer\'s answer and question');
      await c.ev(() => { const el = document.querySelector('#gchs-ents [data-ent]'); const box = document.querySelector('#gchs-staff .gchsx-box'); box.scrollTop = 0; });
      await H.sleep(300);
      await p.screenshot({ path: SHOTS + '/crm_desktop_staff_sheet.png' });
      await c.ev(() => { const el = Array.from(document.querySelectorAll('#gchs-ents .gchsx-row')).find(r => /Oat/.test(r.textContent)); el.scrollIntoView({ block: 'center' }); });
      await H.sleep(300);
      await p.screenshot({ path: SHOTS + '/crm_desktop_price_chip.png' });
      /* the Product library rows (patch CH paints, then hooks.hydrate) */
      await c.ev(() => window._gcCH._i.LIB.pull(true));
      const libChip = await c.ev(() => { const d = document.createElement('div'); d.innerHTML = '<div data-id="lib_old" style="display:flex"><span>Oat</span></div><div data-id="lib_new"><span>Linen</span></div>'; document.body.appendChild(d); window._gcCH._i.hooks.hydrate(d); const r = [d.querySelector('[data-id="lib_old"] .gchsx-age') ? d.querySelector('[data-id="lib_old"] .gchsx-age').textContent : '', !!d.querySelector('[data-id="lib_new"] .gchsx-age')]; d.remove(); return r; });
      assert.ok(/Price from Mar 2026/.test(libChip[0]) && libChip[1] === false, JSON.stringify(libChip));
      /* phone width */
      await p.setViewportSize({ width: 390, height: 844 }); await H.sleep(500);
      await c.ev(() => { document.querySelector('#gchs-staff .gchsx-box').scrollTop = 0; }); await H.sleep(300);
      const wide = await c.ev(() => document.querySelector('#gchs-staff .gchsx-box').scrollWidth - document.querySelector('#gchs-staff .gchsx-box').clientWidth);
      assert.ok(wide <= 1, 'the sheet has no sideways scroll at 390: ' + wide);
      await p.screenshot({ path: SHOTS + '/crm_phone_staff_sheet.png' });
      await c.ev(() => { const el = Array.from(document.querySelectorAll('#gchs-ents .gchsx-row')).find(r => /Oat/.test(r.textContent)); el.scrollIntoView({ block: 'center' }); }); await H.sleep(300);
      await p.screenshot({ path: SHOTS + '/crm_phone_price_chip.png' });
      /* ✅ Keep */
      await c.ev(() => { const el = Array.from(document.querySelectorAll('#gchs-ents .gchsx-row')).find(r => /Oat/.test(r.textContent)); el.querySelector('[data-keep]').click(); });
      await H.waitFor(c, () => !Array.from(document.querySelectorAll('#gchs-ents .gchsx-row')).some(r => /Oat/.test(r.textContent) && r.querySelector('.gchsx-age')), null, 15000);
      const rec = get('selectionLibrary').find(x => x.id === 'lib_old');
      assert.ok(rec.priceKeptBy === 'Pat Manager' && HS.priceAge(rec, Date.now()) === null, JSON.stringify(rec));
      /* a new request with "pick from the product list" */
      await p.setViewportSize({ width: 1280, height: 900 }); await H.sleep(300);
      await c.ev(() => document.querySelector('#gchs-staff [data-a="newreq"]').click());
      await H.waitFor(c, () => !!document.querySelector('#gchs-reqform select[data-o="lib"]'), null, 8000);
      const filled = await c.ev(() => { const se = document.querySelector('#gchs-reqform select[data-o="lib"]'); se.value = 'lib_new'; se.dispatchEvent(new Event('change')); const box = document.querySelector('#gchs-reqform [data-opt="0"]'); return { price: box.querySelector('[data-o="price"]').value, color: box.querySelector('[data-o="color"]').value, show: box.querySelector('[data-o="showPrice"]').checked }; });
      assert.ok(filled.price === '42' && filled.color === 'Linen' && filled.show === false, 'pre-filled from the product list; price hidden by default: ' + JSON.stringify(filled));
      const errs = c.errs.filter(e => !/cdnjs|ERR_|net::/.test(e));
      assert.deepStrictEqual(errs, [], 'no page errors in the CRM');
      assert.strictEqual(c.dialogs.length, 0, 'no alert / confirm / prompt');
      await c.b.close();
    });
  } else console.log('  (no CRM harness — CRM part skipped)');
  assert.strictEqual(SENT.length, 0);
}
console.log((failed ? 'FAILED ' : 'OK ') + passed + '/' + (passed + failed));
process.exit(failed ? 1 : 0);
