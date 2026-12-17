// test_PHOTOSHARE.mjs <build-dir> — patch PHOTOSHARE (owner 12/17): a job's 📷 Photos → 📱 Share link (no sub; text it to anyone) and
// 🏗 Award to a sub (the job in that sub's portal with the photos + notes), ↩ Take back. Does what the owner described:
//   A. a PM opens a job's Photos, ☑ Select two photos, 📱 Share link — no sub is picked — ticks a note marked "OK for sub" (the price note
//      and the e-mail are refused), makes the link: the link page shows ONLY those photos and that note — no price, no customer name or
//      e-mail, no other sub — in the HTML and in the JSON; 💬 Text link is an sms: link with the link filled in (nothing is sent).
//   B. Turn off link → the link is dead; an unknown / badly formed / expired code gets nothing (the same "not active").
//   C. 🏗 Award to a sub: search the approved subs (a blocked one is never offered), pick one, tick a note → the job is in THAT sub's portal
//      (subportal.js my-work, and the bid site's 🧰 My jobs) with those photos and notes; another sub's portal does not have it; the award is
//      the bid award's record (project.subs row Awarded, award.from 'photos', awardVia 'photos').
//   D. ↩ Take back → gone from the sub's portal, the row archived (Removed, removedAt / removedBy, photoShare.revokedAt / revokedBy).
//   E. Server rules: an estimator / no sign-in cannot make links; the note scrub (money refused, e-mail out, customer name → address).
// The REAL photo-share.js / subportal.js / sub-photos.js on qaa_world's in-memory Supabase; the CRM (offline harness) in Chromium; the bid
// site (subportal/, built). Made-up people, jobs and photos only; nothing leaves this computer.
// Screenshots (deviceScaleFactor 2) when PS_SHOTS=<folder>.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PHOTOSHARE.mjs <repo>
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, STORE } = W;
const H = W.H;
const BUILD = path.resolve(process.argv[2] && !/^--/.test(process.argv[2]) ? process.argv[2] : '.');
const SHOTS = process.env.PS_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const at = (u, d) => u + '@' + d;   /* made-up addresses, put together at run time */
W.install();
Object.assign(process.env, { CUST_QUIET_OFF: '1' });
const F = W.fns(BUILD);
let PSF = null; try { PSF = require(path.join(BUILD, 'netlify/functions/photo-share.js')); } catch (e) { PSF = null; }
let PSL = null; try { PSL = require(path.join(BUILD, 'netlify/functions/_lib/photoshare.js')); } catch (e) { PSL = null; }

/* ── made-up pictures (solid-colour PNGs, a different file each) ── */
function png(w, h, rgb){
  const crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xFFFFFFFF; for (const x of b) r = t[(r ^ x) & 0xFF] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = rgb[0]; row[2 + x * 3] = rgb[1]; row[3 + x * 3] = rgb[2]; }
  const raw = Buffer.concat(Array.from({ length: h }, (_, y) => { const r = Buffer.from(row); for (let x = 0; x < w; x++) if ((x + y) % 23 === 0) { r[1 + x * 3] = 255; r[2 + x * 3] = 255; r[3 + x * 3] = 255; } return r; }));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const COLORS = { ph1: [120, 84, 52], ph2: [70, 110, 150], ph3: [90, 140, 80], ph4: [160, 60, 60] };
const NAME = {}; Object.keys(COLORS).forEach(id => { const b = png(96, 96, COLORS[id]); const n = crypto.createHash('sha256').update(b).digest('hex') + '.png'; NAME[id] = n; STORE.set('crm-files/' + n, b); H.storage.set('crm-files/' + n, { body: b, type: 'image/png', at: Date.now() }); });

/* ── the world ── */
const OWN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley');
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
const EST = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-sbiffle');
const CUST_EMAIL = at('pat.quillon', 'cust-mail.test');
const JOB = { id: 'PJ1', name: 'Pat Quillon — Roof Replacement', client: 'Pat Quillon', clientEmail: CUST_EMAIL, clientPhone: '901-555-0142', address: '412 Sample Oak Dr, Memphis, TN 38117',
  status: 'active', stage: 'Active', pm: 'Demo PM', contract: '48250', autoPO: 'T811', subs: [], created: '2026-11-20', updatedAt: ago(30),
  scope: 'Tear off 2 layers and install synthetic underlayment with 30-yr architectural shingles. Call Pat Quillon before arriving — the gate code is at the side door.',
  notes: 'Customer approved the estimate at $18,900; deposit paid — mail the invoice to ' + CUST_EMAIL + '.' };
const JOB2 = { id: 'PJ2', name: 'Demo Gutter Job', client: 'Lee Sample', address: '9 Demo Ct, Memphis, TN', status: 'active', pm: 'Demo PM', subs: [], created: '2026-11-21', updatedAt: ago(30) };
const ph = (id, tag, note, x) => Object.assign({ id, jobId: 'PJ1', ref: 'sb:crm-files/' + NAME[id], thumbRef: 'sb:crm-files/' + NAME[id], tag, note: note || '', by: 'Demo PM', byKey: PM, at: ago(48 - Number(id.slice(2))), shared: true, hash: NAME[id].slice(0, 64), source: 'grayco' }, x || {});
const PHOTOS = [ph('ph1', 'Before', 'Rotten decking at the back left valley — replace 3 sheets.'), ph('ph2', 'Damage', 'Invoice total $2,300 for the decking.'), ph('ph3', 'During', ''), ph('ph4', 'After', 'Internal only', { hideSubs: true })];
const SUBA = { id: 'SUBalpha', name: 'Alpha Roofing LLC', company: 'Alpha Roofing LLC', email: at('office', 'alpha-roof.test'), isSub: true, trade: 'Roofing', w9: true, coi: true, status: 'Active' };
const SUBB = { id: 'SUBbeta', name: 'Beta Gutters', company: 'Beta Gutters', email: at('office', 'beta-gut.test'), isSub: true, trade: 'Gutters', w9: true, coi: true, status: 'Active' };
const SUBK = { id: 'SUBko', name: 'Knockout Roofing', company: 'Knockout Roofing', email: at('ko', 'knock.test'), isSub: true, trade: 'Roofing', subBlocked: { at: ago(100), by: 'Office', why: 'do not use' } };
H.resetCloud(); H.cset('schedule', []); H.cset('gc_automation_pause', { on: false });
H.cset('users', [{ id: 'u-wesley', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u-sbiffle', name: 'Demo Estimator', email: EST, role: 'Estimator', profile: 'estimator', active: true }]);
H.cset('projects', [JOB, JOB2]); H.cset('vendors', [SUBA, SUBB, SUBK]); H.cset('subs', []); H.cset('gc_photos', PHOTOS); H.cset('estimates', []); H.cset('customers', []);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: PM, name: 'Demo PM', role: 'staff', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true });
TOK['tok-pm'] = PM; TOK['tok-est'] = EST;
const SA = at('al', 'alpha-roof.test'), SB = at('bo', 'beta-gut.test');
const subU = (id, email, name, company, trade, crmSubId) => { putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades: [trade], crmSubId, authUserId: 'auth-' + id }, { user_id: id, email }); ACC[email] = { pw: 'Sub-Pass-1', id: 'auth-' + id }; TOK['tok-' + id] = email; };
subU('u_a', SA, 'Al Alpha', 'Alpha Roofing LLC', 'Roofing', 'SUBalpha'); subU('u_b', SB, 'Bo Beta', 'Beta Gutters', 'Gutters', 'SUBbeta');

const ev = (method, opts) => Object.assign({ httpMethod: method, headers: Object.assign({ origin: 'https://app.local', 'x-nf-client-connection-ip': '10.9.0.' + Math.floor(Math.random() * 200) }, opts.headers || {}), queryStringParameters: opts.q || {}, body: opts.body ? JSON.stringify(opts.body) : '' });
async function psCall(method, opts){ if (!PSF) return { code: 0, j: {}, body: '', headers: {} }; const r = await PSF.handler(ev(method, opts)); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j, body: r.body || '', headers: r.headers || {} }; }
async function myWork(uid){ try { F.sp._photoshare && F.sp._photoshare.fresh(); } catch (e) {} const r = await F.sp.handler(ev('POST', { headers: { authorization: 'Bearer tok-' + uid, origin: 'https://bids.test' }, body: { action: 'my-work' } })); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; }
const cloudP = id => (H.cget('projects') || []).find(p => p.id === id);
const BAD = [/\$/, /quillon/i, /cust-mail\.test/i, /18,900/, /48,?250/, /alpha roofing/i, /beta gutters/i, /knockout/i, /invoice/i, /deposit/i];
const leaks = txt => BAD.filter(rx => rx.test(txt)).map(String);

/* ═════ E (server, first: fails cleanly when the function is missing) ═════ */
console.log('\nE. server rules');
ok('E0 the share function and its rules exist (netlify/functions/photo-share.js, _lib/photoshare.js)', !!PSF && !!PSL);
{
  const r1 = await psCall('POST', { body: { action: 'create', jobId: 'PJ1', photoIds: ['ph1'] } });
  ok('E1 no sign-in → refused (401), no link', r1.code === 401 && !r1.j.url, r1);
  const r2 = await psCall('POST', { headers: { authorization: 'Bearer tok-est' }, body: { action: 'create', jobId: 'PJ1', photoIds: ['ph1'] } });
  ok('E2 an estimator (not PM / APM / office / admin) → refused (403), no link', r2.code === 403 && !r2.j.url, r2);
  if (PSL) {
    ok('E3 a note with a price is refused whole', PSL.safeNote('Labor is $1,200 for the tear-off', JOB) === '' && PSL.safeNote('Estimate approved, deposit paid', JOB) === '');
    const t = PSL.safeNote('Call Pat Quillon at 901-555-0142 or ' + CUST_EMAIL + ' before arriving', JOB);
    ok('E4 the customer\'s name → the job\'s address, the e-mail out, the tap-to-call phone kept (owner decision)', !!t && !/quillon/i.test(t) && !/@/.test(t) && /412 Sample Oak Dr/.test(t) && /901-555-0142/.test(t), t);
  } else { ok('E3 a note with a price is refused whole', false); ok('E4 the customer\'s name → the job\'s address, the e-mail out, the phone kept', false); }
}

/* ═════ the CRM ═════ */
const C = await H.computer(PM, { build: BUILD, dsf: 2 });
await W.wireCrm(C, BUILD, F);
await C.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname === '/.netlify/functions/photo-share'; }, async r => {
  if (!PSF) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false,"error":"missing"}' });
  const resp = await W.callFn(PSF, r.request(), 'https://app.local'); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
});
ok('C0 the PM signs in', await H.signIn(C, PM, 60000));
const pg = C.page();
await pg.evaluate(() => window._setView && window._setView('allphotos'));
await until(() => pg.evaluate(() => !!window._gcPhotos && !!document.querySelector('#gcuOv')), 30000);
await pg.evaluate(() => window._gcPhotos.open('PJ1'));
const tiles = await until(() => pg.evaluate(() => document.querySelectorAll('#gcuOv .gcu-grid [data-id]').length >= 4 ? document.querySelectorAll('#gcuOv .gcu-grid [data-id]').length : 0), 30000);
ok('C1 the job\'s 📷 Photos page shows its 4 photos', tiles >= 4, tiles);
const barHas = await until(() => pg.evaluate(() => { const b = document.querySelector('#gcuOv [data-ps="link"]'), a = document.querySelector('#gcuOv [data-ps="award"]'); return b && a ? { link: b.textContent, award: a.textContent } : null; }), 10000);
ok('A1 next to ⬇ Download all / ☑ Select / 👁 Show all to customer: 📱 Share link and 🏗 Award to a sub', !!barHas && /Share link/.test(barHas.link) && /Award to a sub/.test(barHas.award), barHas);

/* A. select two photos → 📱 Share link (no sub) */
let token = '', linkUrl = '';
if (barHas) {
  await pg.click('#gcuOv [data-a="dlsel"]');
  await until(() => pg.evaluate(() => !!document.querySelector('#gcuOv .dl-pk[data-id="ph1"]')), 8000);
  await pg.click('#gcuOv .dl-pk[data-id="ph1"]'); await pg.click('#gcuOv .dl-pk[data-id="ph2"]');
  await until(() => pg.evaluate(() => /\(2\)/.test((document.querySelector('#gcuOv .dl-act [data-ps="link"]') || {}).textContent || '')), 8000);
  await pg.click('#gcuOv .dl-act [data-ps="link"]');
  const sh = await until(() => pg.evaluate(() => { const l = document.querySelector('#gcuOv [data-ps-layer]'); if (!l || !l.querySelector('[data-ps-note]')) return null;
    return { on: Array.from(l.querySelectorAll('[data-ps-ph].on')).map(b => b.getAttribute('data-ps-ph')), subs: l.querySelectorAll('[data-ps-sub],[data-ps-q]').length, notes: Array.from(l.querySelectorAll('[data-ps-note]')).map(i => i.getAttribute('data-ps-note')), refused: l.querySelectorAll('.ps-n.no').length, text: l.textContent }; }), 15000);
  ok('A2 the share sheet: the 2 selected photos, NO sub to pick (anyone can get the link)', !!sh && sh.on.slice().sort().join() === 'ph1,ph2' && sh.subs === 0, sh);
  ok('A3 notes marked "OK for sub": the job scope + the decking note; the price note / invoice note refused (🔒), never offered', !!sh && sh.notes.includes('scope') && sh.notes.includes('ph:ph1') && !sh.notes.includes('notes') && !sh.notes.includes('ph:ph2') && sh.refused >= 2 && !/18,900|2,300/.test(sh.text), sh);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'share_sheet_desktop.png') });
  await pg.check('#gcuOv [data-ps-note="scope"]');
  await pg.click('#gcuOv [data-ps-do="make"]');
  const made = await until(() => pg.evaluate(() => { const i = document.querySelector('#gcuOv [data-ps-url]'), a = document.querySelector('#gcuOv [data-ps-sms]'); return i && a ? { url: i.value, sms: a.getAttribute('href') } : null; }), 15000);
  linkUrl = made ? made.url : ''; token = (/\/ps\/([A-Za-z0-9_-]+)$/.exec(linkUrl) || [])[1] || '';
  ok('A4 the link: https://crm.grayco-cs.com/ps/<32+ character code>, with 📋 Copy and 💬 Text link (sms:, the link filled in)', !!made && token.length >= 32 && /^https:\/\/crm\.grayco-cs\.com\/ps\//.test(linkUrl) && /^sms:/.test(made.sms) && decodeURIComponent(made.sms).indexOf(linkUrl) > -1, made);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'share_link_ready_desktop.png') });
  await pg.click('#gcuOv [data-ps-do="copy"]').catch(() => {});
  await pg.click('#gcuOv [data-ps-do="close"]').catch(() => {});
  await pg.click('#gcuOv [data-a="dlexit"]').catch(() => {});   /* ☑ Select → Done: the page lists the link */
} else { for (const n of ['A2', 'A3', 'A4']) ok(n + ' (no 📱 Share link button)', false); }
const store = H.cget('gc_photo_shares') || [];
ok('A5 the link record keeps only the code\'s SHA-256 (never the code), the 2 photos, the 1 note, runs out in 30 days', store.length === 1 && !JSON.stringify(store).includes(token || '@@') && store[0].photoIds.slice().sort().join() === 'ph1,ph2' && store[0].notes.length === 1 && Math.abs(Date.parse(store[0].expiresAt) - Date.now() - 30 * 864e5) < 3600e3, store.map(x => Object.assign({}, x, { h: !!x.h })));
const page1 = await psCall('GET', { q: { t: token } }), json1 = await psCall('GET', { q: { t: token, f: 'json' } });
const imgs = (page1.body.match(/<img /g) || []).length;
ok('A6 the link page (public, no sign-in): exactly those 2 photos (signed links that run out), the scope note', page1.code === 200 && imgs === 2 && page1.body.includes(NAME.ph1) && page1.body.includes(NAME.ph2) && !page1.body.includes(NAME.ph3) && !page1.body.includes(NAME.ph4) && /token=/.test(page1.body) && /synthetic underlayment/.test(page1.body), { code: page1.code, imgs });
ok('A7 the link page HTML and JSON: no price, no customer name or e-mail, no sub, no other job, no storage listing', !!page1.body && leaks(page1.body).length === 0 && leaks(JSON.stringify(json1.j)).length === 0 && !/Demo Gutter|PJ2|sb:crm-files|object\/list/.test(page1.body + JSON.stringify(json1.j)) && json1.j.photos && json1.j.photos.length === 2 && json1.j.notes.length === 1, { html: leaks(page1.body), json: leaks(JSON.stringify(json1.j)) });
ok('A8 the customer\'s name in the scope became the job\'s address; the place is street + city only', /Call 412 Sample Oak Dr before arriving/.test(page1.body) && json1.j.job && json1.j.job.place === '412 Sample Oak Dr, Memphis', json1.j.job);
ok('A9 the page is private: no-store, noindex, no referrer, no scripts allowed', /no-store/.test(page1.headers['Cache-Control'] || '') && /noindex/.test(page1.headers['X-Robots-Tag'] || '') && /no-referrer/.test(page1.headers['Referrer-Policy'] || '') && /default-src 'none'/.test(page1.headers['Content-Security-Policy'] || '') && !/<script/i.test(page1.body));
const strip1 = await until(() => pg.evaluate(() => { const r = document.querySelector('#gcuOv [data-ps-linkrow] [data-ps="off"]'); return r ? r.closest('[data-ps-linkrow]').textContent : null; }), 15000);
ok('A10 the Photos page lists the link (date, 2 photos, runs out) with "Turn off link"', !!strip1 && /2 photos/.test(strip1) && /runs out/.test(strip1), strip1);

/* the link page in a browser (phone + desktop) */
async function linkShots(tag){
  if (!SHOTS || !token || !PSF) return;
  for (const kind of ['phone', 'desktop']) {
    const ctx = await C.b.newContext(Object.assign({ deviceScaleFactor: 2, serviceWorkers: 'block' }, kind === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } }));
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.host === 'crm.grayco-cs.com' && u.pathname.startsWith('/ps/')) { const resp = await PSF.handler(ev('GET', { q: { t: u.pathname.slice(4) } })); return r.fulfill({ status: resp.statusCode, headers: resp.headers, body: resp.body }); }
      if (u.host === 'sb.test') { const x = await W.sbFetch(r.request().url(), { method: 'GET', headers: {} }); return r.fulfill({ status: x.status, contentType: 'image/png', body: Buffer.from(await x.arrayBuffer()) }); }
      return r.abort();
    });
    const p = await ctx.newPage(); await p.goto(linkUrl); await sleep(800);
    await p.screenshot({ path: path.join(SHOTS, 'link_page_' + tag + '_' + kind + '.png'), fullPage: true }); await ctx.close();
  }
}
await linkShots('on');

/* B. Turn off → dead; unknown / bad / expired → nothing */
console.log('\nB. turn off + dead codes');
if (strip1) { await pg.click('#gcuOv [data-ps-linkrow] [data-ps="off"]'); await until(() => (H.cget('gc_photo_shares') || [])[0] && H.cget('gc_photo_shares')[0].offAt, 10000); }
const s2 = (H.cget('gc_photo_shares') || [])[0] || {};
const page2 = await psCall('GET', { q: { t: token } });
ok('B1 Turn off link → the record is archived (offAt / offBy kept) and the link answers "not active" (404) with no photo', !!s2.offAt && !!s2.offBy && page2.code === 404 && !page2.body.includes(NAME.ph1) && /not active/.test(page2.body), { off: s2.offAt, code: page2.code });
const unk = await psCall('GET', { q: { t: 'A'.repeat(43) } }), bad = await psCall('GET', { q: { t: '../../etc' } }), unkJ = await psCall('GET', { q: { t: 'B'.repeat(40), f: 'json' } });
let exp = { code: 0, body: '' };
if (PSL) { const tk = PSL.token(); const L = H.cget('gc_photo_shares') || []; L.push({ id: 'PSexpired1', h: PSL.hash(tk), jobId: 'PJ1', photoIds: ['ph1'], notes: [], createdAt: ago(800), createdBy: 'Demo PM', expiresAt: ago(2), offAt: '' }); H.cset('gc_photo_shares', L); exp = await psCall('GET', { q: { t: tk } }); }
ok('B2 an unknown code, a badly formed code and an expired link all get the same "not active" (404), nothing else', [unk, bad, exp].every(x => x.code === 404 && /not active/.test(x.body) && !x.body.includes('Sample Oak') && !/<img /.test(x.body)) && unkJ.code === 404 && !unkJ.j.photos, [unk.code, bad.code, exp.code, unkJ.code]);

/* C. 🏗 Award to a sub → their portal */
console.log('\nC. award in the sub portal');
let awarded = null;
if (await pg.$('#gcuOv [data-a="dlsel"]')) { await pg.click('#gcuOv [data-a="dlsel"]'); await until(() => pg.evaluate(() => !!document.querySelector('#gcuOv .dl-pk[data-id="ph1"]')), 8000);
  await pg.click('#gcuOv .dl-pk[data-id="ph1"]'); await pg.click('#gcuOv .dl-pk[data-id="ph2"]'); await sleep(300); }
const awBtn = await pg.$('#gcuOv .dl-act [data-ps="award"]');
if (awBtn) {
  await pg.click('#gcuOv .dl-act [data-ps="award"]');
  await until(() => pg.evaluate(() => !!document.querySelector('#gcuOv [data-ps-layer] [data-ps-q]') && !!document.querySelector('#gcuOv [data-ps-layer] [data-ps-note]')), 15000);
  const all = await pg.evaluate(() => Array.from(document.querySelectorAll('#gcuOv [data-ps-sub]')).map(b => b.getAttribute('data-ps-sub')));
  await pg.fill('#gcuOv [data-ps-q]', 'knock'); await sleep(300);
  const ko = await pg.evaluate(() => document.querySelectorAll('#gcuOv [data-ps-sub]').length);
  await pg.fill('#gcuOv [data-ps-q]', 'alpha'); await sleep(300);
  ok('C2 the approved subs, searchable — a blocked sub is never offered', all.includes('SUBalpha') && all.includes('SUBbeta') && !all.includes('SUBko') && ko === 0, { all, ko });
  await pg.click('#gcuOv [data-ps-sub="SUBalpha"]');
  await pg.check('#gcuOv [data-ps-note="scope"]'); await pg.check('#gcuOv [data-ps-note="ph:ph1"]');
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'award_sheet_desktop.png') });
  await pg.click('#gcuOv [data-ps-do="award"]');
  awarded = await until(() => { const p = cloudP('PJ1'); return p && (p.subs || []).find(r => r.subId === 'SUBalpha' && r.status === 'Awarded' && r.photoShare); }, 20000);
  await pg.click('#gcuOv [data-a="dlexit"]').catch(() => {});
} else ok('C2 (no 🏗 Award to a sub button in select mode)', false);
ok('C3 the award is the bid award\'s record: project.subs row Awarded, award.from photos, awardVia photos, the 2 photos + 2 notes', !!awarded && awarded.award && awarded.award.from === 'photos' && awarded.awardVia === 'photos' && awarded.photoShare.photoIds.slice().sort().join() === 'ph1,ph2' && awarded.photoShare.notes.length === 2, awarded);
const wa = await myWork('u_a'), wb = await myWork('u_b');
const ja = (wa.j.jobs || []).find(j => j.pid === 'PJ1');
ok('C4 the sub\'s portal (my-work): the job, with those 2 photos (signed links) and the 2 notes', wa.code === 200 && !!ja && ja.shared && ja.shared.photos.length === 2 && ja.shared.photos.every(x => /token=/.test(x.f)) && ja.shared.notes.length === 2 && /synthetic underlayment/.test(JSON.stringify(ja.shared.notes)) && /Rotten decking/.test(JSON.stringify(ja.shared.notes)), { code: wa.code, ja });
ok('C5 what the sub gets for it: no price, no customer name or e-mail, no other sub', !!ja && leaks(JSON.stringify(ja.shared) + ja.job).filter(x => !/alpha/i.test(x)).length === 0 && !/beta|knockout/i.test(JSON.stringify(ja)), ja && leaks(JSON.stringify(ja.shared) + ja.job));
ok('C6 another sub\'s portal does not have the job', wb.code === 200 && !(wb.j.jobs || []).some(j => j.pid === 'PJ1'), wb.j.jobs);

/* the bid site: 🧰 My jobs */
let siteOk = null;
if (ja) {
  for (const kind of ['phone', 'desktop']) {
    const bctx = await W.bidsCtx(C.b, BUILD, F, kind, { deviceScaleFactor: 2 });
    const bp = await bctx.newPage();
    try {
      await bp.goto('https://bids.test/'); await W.bidsLogin(bp, SA, 'Sub-Pass-1');
      await bp.waitForSelector('[data-nav="myJobs"]', { timeout: 30000 }); await bp.click('[data-nav="myJobs"]');
      const r = await until(() => bp.evaluate(() => { const c = document.querySelector('[data-subjob="PJ1"] [data-sj-shared]'); return c ? { photos: c.querySelectorAll('[data-sj-photo] img').length, notes: c.querySelectorAll('[data-sj-note]').length, html: document.body.innerText } : null; }), 20000);
      if (kind === 'phone') siteOk = r;
      if (SHOTS) { await sleep(600); await bp.screenshot({ path: path.join(SHOTS, 'subportal_myjobs_' + kind + '.png'), fullPage: true }); }
    } catch (e) { console.log('  bid site (' + kind + '): ' + e.message); }
    await bctx.close();
  }
}
ok('C7 the bid site\'s 🧰 My jobs shows the job with the 2 photos and 2 notes — no customer name, no price', !!siteOk && siteOk.photos === 2 && siteOk.notes === 2 && !/quillon|\$/i.test(siteOk.html), siteOk && { p: siteOk.photos, n: siteOk.notes });

/* D. ↩ Take back */
console.log('\nD. take back');
const tb = await until(() => pg.evaluate(() => { const b = document.querySelector('#gcuOv [data-ps="take"]'); return b ? b.closest('[data-ps-award]').textContent : null; }), 15000);
ok('D1 the Photos page lists the award (how it was awarded) with "↩ Take back from Alpha Roofing LLC"', !!tb && /awarded from 📷 Photos/.test(tb) && /Take back from Alpha Roofing LLC/.test(tb), tb);
let gone = null;
if (tb) {
  await pg.click('#gcuOv [data-ps="take"]');
  await until(() => pg.evaluate(() => !!document.querySelector('#gcuOv [data-ps-do="takeyes"]')), 8000);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'takeback_sheet_desktop.png') });
  await pg.click('#gcuOv [data-ps-do="takeyes"]');
  gone = await until(() => { const p = cloudP('PJ1'); const r = p && (p.subs || []).find(x => x.subId === 'SUBalpha'); return r && r.status === 'Removed' ? r : null; }, 20000);
}
ok('D2 the award is archived, never purged: Removed, removedAt / removedBy, photoShare.revokedAt / revokedBy, photos + notes kept', !!gone && !!gone.removedAt && !!gone.removedBy && gone.prevStatus === 'Awarded' && !!gone.photoShare.revokedAt && !!gone.photoShare.revokedBy && gone.photoShare.photoIds.length === 2 && cloudP('PJ1').subs.length === 1, gone);
const wa2 = await myWork('u_a');
ok('D3 the job is gone from the sub\'s portal', wa2.code === 200 && !(wa2.j.jobs || []).some(j => j.pid === 'PJ1'), wa2.j.jobs);
ok('D4 the turned-off link stays dead', (await psCall('GET', { q: { t: token } })).code === 404);
ok('D5 no blocking dialogs (alert / confirm / prompt), no page errors from this feature', C.dialogs.length === 0 && !C.errs.some(e => /photoshare|_gcPhotoShare|data-ps/i.test(e)), { d: C.dialogs, e: C.errs.slice(0, 5) });

/* the share sheet on a phone */
if (SHOTS && barHas) {
  const P2 = await H.computer(PM, { build: BUILD, mobile: true, dsf: 2 });
  await W.wireCrm(P2, BUILD, F);
  await P2.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname === '/.netlify/functions/photo-share'; }, async r => { const resp = await W.callFn(PSF, r.request(), 'https://app.local'); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); });
  if (await H.signIn(P2, PM, 60000)) {
    const q = P2.page();
    await q.evaluate(() => window._setView && window._setView('allphotos'));
    await until(() => q.evaluate(() => !!window._gcPhotos && !!document.querySelector('#gcuOv')), 30000);
    await q.evaluate(() => window._gcPhotos.open('PJ1'));
    await until(() => q.evaluate(() => document.querySelectorAll('#gcuOv .gcu-grid [data-id] img[src]').length >= 3), 30000);
    await q.screenshot({ path: path.join(SHOTS, 'photos_page_phone.png') });
    await q.click('#gcuOv [data-ps="link"]');
    await until(() => q.evaluate(() => !!document.querySelector('#gcuOv [data-ps-layer] [data-ps-note]')), 15000); await sleep(500);
    await q.screenshot({ path: path.join(SHOTS, 'share_sheet_phone.png') });
    await q.click('#gcuOv [data-ps-do="close"]'); await q.click('#gcuOv [data-ps="award"]');
    await until(() => q.evaluate(() => !!document.querySelector('#gcuOv [data-ps-layer] [data-ps-sub]')), 15000); await sleep(400);
    await q.screenshot({ path: path.join(SHOTS, 'award_sheet_phone.png') });
  }
  await P2.close();
}

await C.close();
const pass = R.filter(Boolean).length;
console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
