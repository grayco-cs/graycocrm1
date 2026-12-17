// tools/tests/test_ARCH90.mjs — patch ARCH90: 📦 90-day archive file in a real browser (Playwright), the way the Owner uses it:
// the monthly To-Do → 📦 Make the file (built + verified in the browser) → ⬇ Download (index.html opens offline) → ✅ I saved it →
// 30 days → deleted → ⚙ Admin → 📦 Restore from archive file: the whole ZIP (pick list) and one lone file, byte-identical, records
// back still archived. Desktop + phone screenshots.
// Made-up data only; the server runs here in node with in-memory gc_kv / storage. Nothing reaches the network or the live database.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_ARCH90.mjs [screenshotDir]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] && !/graycocrm/.test(process.argv[2]) ? process.argv[2] : '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/priceupd';
fs.mkdirSync(SHOTS, { recursive: true });
process.env.SUPABASE_SERVICE_KEY = 'test-only-not-a-key';
delete process.env.OWNER_EMAILS;
const QA = require(path.join(ROOT, 'qarchive-core.js'));
const A9 = require(path.join(ROOT, 'arch90-core.js'));
const LIB = require(path.join(ROOT, 'netlify/functions/_lib/arch90.js'));
const crypto = require('crypto');
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function ok(c, m){ if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
const H = b => crypto.createHash('sha256').update(b).digest('hex');
const clone = x => JSON.parse(JSON.stringify(x));

/* ── fake CRM ── */
const BYTES = { plans: Buffer.from('%PDF-1.4 fake plans ' + 'x'.repeat(3000)), ph1: Buffer.from('JPEG-fake-before-photo-bytes'), sketch: Buffer.from('%PDF-1.4 fake lead sketch'), live: Buffer.from('%PDF-1.4 fake live doc') };
const STORE = new Map(), REF = {};
Object.keys(BYTES).forEach(k => { REF[k] = 'sb:crm-files/' + H(BYTES[k]) + (k === 'ph1' ? '.jpg' : '.pdf'); STORE.set(REF[k].slice(13), BYTES[k]); });
const has = k => STORE.has(REF[k].slice(13));
const OWNER = { ok: true, email: 'owner.one@grayco-cs.com', name: 'Test Owner', role: 'Admin' };
const data = {
  users: [{ id: 'u1', name: 'Test Owner', email: OWNER.email, role: 'Admin' }, { id: 'u2', name: 'Test Partner', email: 'owner.two@grayco-cs.com', role: 'Admin' }],
  gc_owner_roles: { owner1: 'u1', owner2: 'u2' },
  projects: [{ id: 'J1', name: 'Fake Old Kitchen', address: '1 Test St', portalOff: { at: '2026-11-01T10:00:00Z', by: 'Test Owner', why: 'archived' } },
    { id: 'J2', name: 'Fake Live Deck', status: 'In Progress' },
    { id: 'J5', name: 'Fake Starred Porch', portalOff: { at: '2026-10-01T10:00:00Z', why: 'archived' } }],
  projectDocs: [{ id: 'D1', pid: 'J1', name: 'Plans.pdf', cat: 'Plans', ref: REF.plans, size: BYTES.plans.length },
    { id: 'D2', pid: 'J2', name: 'Live.pdf', ref: REF.live, size: BYTES.live.length },
    { id: 'LD1', leadId: 'L1', name: 'Sketch.pdf', ref: REF.sketch, size: BYTES.sketch.length }],
  gc_photos: [{ id: 'PH1', jobId: 'J1', name: 'before.jpg', ref: REF.ph1, size: BYTES.ph1.length }, { id: 'PH5', jobId: 'J5', name: 'porch.jpg', mktKeep: true }],
  leads: [{ id: 'L1', name: 'Fake Lost Lead', status: 'Archived', archivedAt: '2026-09-01' }],
  invs: [{ id: 'I1', pid: 'J2', number: '9001', total: 500, paid: 500, status: 'Paid', archived: true, archivedAt: '2026-09-01' }, { id: 'I2', pid: 'J2', number: '9002', total: 900, paid: 0, status: 'Sent', archived: true, archivedAt: '2026-09-01' }]
};
const ORIG = clone(data);
let NOW = Date.parse('2027-03-15T15:00:00Z');
const KV = new Map(), TODOS = [];
const D = {
  now: () => NOW, data: async () => clone(data),
  kvGet: async k => clone(KV.get(k) || {}), kvCas: async (k, fn) => { const n = fn(clone(KV.get(k) || {})); if (n != null) KV.set(k, n); return n; },
  listUpdate: async (k, fn) => { const m = fn(clone(data[k] || [])); if (m && m.list) data[k] = m.list; return { ok: true }; },
  storage: { get: async (b, p) => STORE.get(p) || null, del: async (b, paths) => { paths.forEach(p => STORE.delete(p)); return paths.length; }, signUpload: async (b, p) => 'https://store.invalid/upload/' + b + '/' + p },
  todo: { add: async t => { TODOS.push(clone(t)); return true; }, done: async (id, why, by) => { TODOS.filter(t => t.id === id).forEach(t => { t.done = true; t.doneBy = by; }); } },
  bell: async () => ({}), origin: () => 'https://crm.grayco-cs.com'
};

function html(){ return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:Arial;background:#f8fafc">' +
  '<main id="root"><h2 style="margin:12px 16px">⚙ Admin · 📦 Restore from archive file</h2><div id="box" style="margin:0 16px 40px"></div></main>' +
  '<script>window.__GC_AUTH__={isAdmin:function(){return true},session:function(){return{access_token:"t"}},email:function(){return "owner.one@grayco-cs.com"}};' +
  'window.__lists={projectDocs:' + JSON.stringify(data.projectDocs) + ',projects:' + JSON.stringify(data.projects) + ',leads:' + JSON.stringify(data.leads) + '};window.__cleared=[];' +
  '["projectDocs","projects","leads"].forEach(function(k){window["_set"+(k==="projectDocs"?"ProjectDocs":k[0].toUpperCase()+k.slice(1))]=function(f){window.__lists[k]=f(window.__lists[k])}});' +
  'window._gcClearTombstone=function(t,id){window.__cleared.push(t+":"+id)};' +
  'window._gcFileBlob=function(ref){return fetch("/__file/"+ref.slice(13)).then(function(r){return r.ok?r.blob():Promise.reject({kind:"missing"})})};' +
  'window._gcAdmAddSection=function(c){window.__sec=c;return true};</script>' +
  '<script src="/jobarchive-core.js" defer></script><script src="/qarchive-core.js" defer></script><script src="/arch90-core.js" defer></script><script src="/arch90-ui.js" defer></script></body></html>'; }
const browser = await chromium.launch();
async function pageAt(width, height){
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, acceptDownloads: true });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'store.invalid') { const p = u.pathname.replace(/^\/upload\/crm-files\//, ''); STORE.set(p, r.request().postDataBuffer() || Buffer.alloc(0)); return r.fulfill({ status: 200, body: '{}' }); }
    if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html(), contentType: 'text/html' });
    if (u.pathname === '/.netlify/functions/arch90') { const out = await LIB.act(D, OWNER, JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: out.code || 200, body: JSON.stringify(out), contentType: 'application/json' }); }
    if (u.pathname.startsWith('/__file/')) { const b = STORE.get(u.pathname.slice(8)); return b ? r.fulfill({ body: b, contentType: 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); }
    const f = path.join(ROOT, u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f, contentType: 'text/javascript' });
    return r.fulfill({ status: 404, body: '' });
  });
  await pg.goto('http://localhost/');
  await pg.waitForFunction(() => !!window.__sec);
  await pg.evaluate(() => window.__sec.render(document.getElementById('box')));
  return { ctx, pg, errs };
}
function zipRead(buf){ const end = QA.readEnd(buf.subarray(Math.max(0, buf.length - 65557))), cen = QA.readCentral(buf.subarray(end.cdOff, end.cdOff + end.cdSize));
  return cen.map(e => { const st = e.off + QA.dataStart(buf.subarray(e.off, e.off + 30)); return { path: e.path, crc: e.crc, bytes: buf.subarray(st, st + e.size) }; }); }

/* ── 1 · the monthly sweep → the Owner To-Do ── */
await LIB.tick(D);
const run = Object.keys(KV.get('gc_arch90').runs)[0];
ok(run === 'A2027-03-15' && TODOS.length === 1 && TODOS[0].label === '📦 Archive file ready — download, then confirm' && TODOS[0].assignees.length === 2, 'the sweep made the run and the Owner To-Do');
const X = await pageAt(1280, 900);
await X.pg.waitForSelector('[data-a9-todo] [data-a9="build"]', { timeout: 15000 });
ok(/📦 Archive file ready — download, then confirm/.test(await X.pg.textContent('[data-a9-todo] h3')), 'the To-Do card heads the section');
ok(await X.pg.$eval('[data-a9="confirm"]', b => b.disabled), '✅ I saved it is off until the file is made and downloaded');
await X.pg.click('[data-a9-todo] [data-a9="build"]');
await X.pg.waitForFunction(() => { const s = window._gcArch90.state(); return s.phase === 'done' || s.phase === 'failed'; }, null, { timeout: 30000 });
await X.pg.waitForSelector('[data-a9-summary]', { timeout: 10000 });
const sum = await X.pg.textContent('[data-a9-summary]');
ok(/✅ 6 item\(s\) · 3 file\(s\) · every SHA-256 matches/.test(sum), 'built and verified in the browser: "' + sum + '"');
ok(await X.pg.$eval('[data-a9="confirm"]', b => b.disabled), 'still off until downloaded');
await X.pg.screenshot({ path: path.join(SHOTS, 'desktop_archive_todo.png'), fullPage: true });
const [dl] = await Promise.all([X.pg.waitForEvent('download'), X.pg.click('[data-a9-dl="0"]')]);
ok(dl.suggestedFilename() === 'GrayCo-Archived-2027-03-15.zip', 'download name: ' + dl.suggestedFilename());
const ZP = path.join(SHOTS, 'GrayCo-Archived-2027-03-15.zip'); await dl.saveAs(ZP);
const ZB = fs.readFileSync(ZP), ents = zipRead(ZB), names = ents.map(e => e.path);
ok(['index.html', 'records.json', 'records.csv', 'manifest.json', 'Records/projects/J1.json', 'Files/Documents/D1 - Plans.pdf', 'Files/Photos/PH1 - before.jpg', 'Files/Documents/LD1 - Sketch.pdf'].every(n => names.includes(n)), 'the ZIP: index.html, records.json/csv, one JSON per record, the files');
ok(!names.some(n => /D2|PH5|I2|J2|J5/.test(n)), 'nothing live, unpaid or ⭐ is in the ZIP');
ok(ents.every(e => QA.crc32(e.bytes) === e.crc), 'every entry CRC is right (opens in any unzip tool)');
ok(Buffer.from(ents.find(e => e.path === 'Files/Documents/D1 - Plans.pdf').bytes).equals(BYTES.plans), 'files are byte-identical');
const man = JSON.parse(ents.find(e => e.path === 'manifest.json').bytes.toString());
ok(man.files.every(f => { const e = ents.find(x => x.path === f.path); return e && H(e.bytes) === f.sha256; }) && man.items.length === 6, 'manifest SHA-256 matches every entry');
const VIEW = path.join(SHOTS, 'a9view'); fs.rmSync(VIEW, { recursive: true, force: true });
ents.forEach(e => { const f = path.join(VIEW, e.path); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.bytes); });
const vctx = await browser.newContext({ viewport: { width: 1000, height: 700 } }), vp = await vctx.newPage();
await vp.goto('file://' + path.join(VIEW, 'index.html'));
ok(/GrayCo-Archived-2027-03-15\.zip/.test(await vp.textContent('h1')) && /Fake Old Kitchen/.test(await vp.textContent('table')) && (await vp.$$('a[href^="Files/"]')).length === 3, 'index.html opens offline and links each file');
await vctx.close(); fs.rmSync(VIEW, { recursive: true, force: true });
await X.pg.waitForFunction(() => !document.querySelector('[data-a9="confirm"]').disabled, null, { timeout: 10000 });
/* phone, before confirming */
const P = await pageAt(390, 844);
await P.pg.waitForSelector('[data-a9-todo]', { timeout: 15000 });
ok(await P.pg.evaluate(() => document.documentElement.scrollWidth <= 390), 'phone: no sideways scroll (To-Do)');
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_archive_todo.png'), fullPage: true });
await X.pg.click('[data-a9="confirm"]');
await X.pg.waitForSelector('[data-a9-removeon]', { timeout: 10000 });
ok(/Apr 14, 2027/.test(await X.pg.textContent('[data-a9-removeon]')), 'confirmed → deleted on Apr 14, 2027 (30 days); ↩ Cancel shown');
ok(TODOS[0].done, 'the To-Do is done');
NOW = Date.parse('2027-04-13T15:00:00Z'); await LIB.tick(D);
ok(has('plans') && data.projects.some(p => p.id === 'J1'), 'day 29: nothing deleted');

/* ── 2 · day 30: deleted ── */
NOW = Date.parse('2027-04-14T15:00:00Z'); const tk = await LIB.tick(D);
ok(tk.removed === 6 && !has('plans') && !has('ph1') && !has('sketch') && !data.projects.some(p => p.id === 'J1') && !data.leads.length && !data.invs.some(i => i.id === 'I1'), 'after 30 days: files and records deleted (' + tk.removed + ')');
ok(has('live') && data.invs.some(i => i.id === 'I2') && data.gc_photos.some(p => p.id === 'PH5') && data.projects.some(p => p.id === 'J5'), 'live, unpaid and ⭐ items untouched');

/* ── 3 · restore: the whole ZIP (pick list) on the phone, then the desktop ── */
await P.ctx.close();
const P2 = await pageAt(390, 844);
await P2.pg.waitForSelector('[data-a9-zip]', { state: 'attached', timeout: 15000 });
await P2.pg.setInputFiles('[data-a9-zip]', ZP);
await P2.pg.waitForSelector('[data-a9-picklist]', { timeout: 15000 });
ok(await P2.pg.evaluate(() => document.documentElement.scrollWidth <= 390), 'phone: no sideways scroll (restore)');
await P2.pg.evaluate(() => document.querySelector('[data-a9-restore]').scrollIntoView());
await P2.pg.screenshot({ path: path.join(SHOTS, 'phone_restore.png'), fullPage: true });
await X.ctx.close();
const Y = await pageAt(1280, 900);
await Y.pg.waitForSelector('[data-a9-zip]', { state: 'attached', timeout: 15000 });
/* one lone file first: the photo */
await Y.pg.setInputFiles('[data-a9-one]', { name: 'other.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not the archived photo') });
await Y.pg.waitForFunction(() => /⛔|✅/.test(document.querySelector('[data-a9-msg]').textContent), null, { timeout: 10000 });
ok(/does not match anything/.test(await Y.pg.textContent('[data-a9-msg]')), 'a file that is not in any archive is refused');
await Y.pg.setInputFiles('[data-a9-one]', { name: 'before.jpg', mimeType: 'image/jpeg', buffer: BYTES.ph1 });
await Y.pg.waitForFunction(() => /✅|⛔/.test(document.querySelector('[data-a9-msg]').textContent), null, { timeout: 10000 });
const ph = data.gc_photos.find(p => p.id === 'PH1');
ok(/✅ before.jpg is back on its job/.test(await Y.pg.textContent('[data-a9-msg]')) && has('ph1') && ph && ph.jobId === 'J1' && A9.isArchived(ph), 'one lone file: matched by SHA-256, back on its job (archived)');
await Y.pg.setInputFiles('[data-a9-zip]', ZP);
await Y.pg.waitForSelector('[data-a9-picklist]', { timeout: 15000 });
const pickTxt = await Y.pg.textContent('[data-a9-picklist]');
ok(/Fake Old Kitchen/.test(pickTxt) && /deleted — can come back/.test(pickTxt) && /already back/.test(pickTxt), 'the pick list shows what can come back (and the photo already back)');
await Y.pg.screenshot({ path: path.join(SHOTS, 'desktop_restore.png'), fullPage: true });
await Y.pg.check('[data-a9-pick="projects:J1"]'); await Y.pg.check('[data-a9-pick="projectDocs:D1"]');
await Y.pg.click('[data-a9="restore"]');
await Y.pg.waitForFunction(() => window._gcArch90.lastRestore, null, { timeout: 20000 });
const lr = await Y.pg.evaluate(() => window._gcArch90.lastRestore);
ok(lr.back === 2 && !lr.bad.length, 'whole ZIP: 2 picked items back: ' + JSON.stringify(lr));
const j1 = data.projects.find(p => p.id === 'J1'), d1 = data.projectDocs.find(d => d.id === 'D1');
ok(j1 && A9.isArchived(j1) && j1.restoredAt && d1 && d1.docArchived !== true && A9.isArchived(d1) && has('plans') && H(STORE.get(REF.plans.slice(13))) === H(BYTES.plans), 'the job and its document are back, archived, the file byte-identical');
const strip = r => { const c = clone(r); delete c.restoredAt; delete c.restoredFrom; delete c.archived; delete c.archivedAt; return c; };
ok(A9.canon(strip(j1)) === A9.canon(ORIG.projects[0]) && A9.canon(strip(d1)) === A9.canon(ORIG.projectDocs[0]), 'restored records equal the originals (plus restoredAt / archived)');
const lists = await Y.pg.evaluate(() => ({ docs: window.__lists.projectDocs.map(d => d.id), jobs: window.__lists.projects.map(p => p.id), cleared: window.__cleared }));
ok(lists.cleared.includes('projects:J1') && lists.cleared.includes('projectDocs:D1'), 'the page cleared the delete marks');
ok(!data.leads.length && !has('sketch'), 'what was not picked stays deleted');
ok(!X.errs.length && !P.errs.length && !P2.errs.length && !Y.errs.length, 'no page errors: ' + X.errs.concat(P.errs, P2.errs, Y.errs).join(' | '));
await browser.close();
fs.readdirSync(SHOTS).filter(f => /\.zip$/.test(f)).forEach(f => fs.unlinkSync(path.join(SHOTS, f)));

console.log((fail ? 'FAIL' : 'PASS') + ' test_ARCH90: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
