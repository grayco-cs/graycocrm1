// tools/tests/test_JOBLOC.mjs — patch JOBLOC: the portal header / job cards use THIS job's site address only (the CRM header's
// 📍 field), never the customer's own (billing / office) address or another job's; staff warnings; no customer-address prefill.
// Fake data only. Screenshots → $JOBLOC_SHOTS (default: no screenshots).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import assert from 'assert';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const SHOTS = process.env.JOBLOC_SHOTS || '';
const { chromium } = require('playwright');
let pass = 0, fail = 0; const ERRS = [];
async function t(name, fn){ try { await fn(); pass++; console.log('ok  ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e).toString().split('\n').slice(0, 3).join('\n     ')); } }

const L = require(path.join(ROOT, 'netlify/functions/_lib/jobloc.js'));
const IDX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/* ── the rule ── */
await t('siteOf: the job\'s own field (address, then jobAddress / siteAddress) — never a customer / city field', () => {
  assert.strictEqual(L.siteOf({ address: 'Cordova High School', city: 'Somerville', state: 'TN' }), 'Cordova High School');
  assert.strictEqual(L.siteOf({ jobAddress: '5 Oak Ln, Cordova, TN 38016' }), '5 Oak Ln, Cordova, TN 38016');
  assert.strictEqual(L.siteOf({ address: '', city: 'Somerville', state: 'TN', customerAddress: '9 Office Rd, Somerville, TN' }), '');
});
await t('place: "City ST" when the site has both, else the site text itself', () => {
  assert.strictEqual(L.place('100 Main St, Somerville, TN 38068'), 'Somerville TN');
  assert.strictEqual(L.place('100 Main St, Somerville TN 38068'), 'Somerville TN');
  assert.strictEqual(L.place('1801 Pisgah Rd Cordova TN 38016'), 'Cordova TN');
  assert.strictEqual(L.place('Cordova High School'), 'Cordova High School');
  assert.strictEqual(L.place('Somerville, Tennessee'), 'Somerville TN');
  assert.strictEqual(L.place(''), '');
});
const JOBS = [
  { id: 'PJ1', name: 'ROTC Cordova', address: 'Cordova High School', client: 'Acme Builders', customerId: 'C1', autoPO: 'T724' },
  { id: 'PJ0', name: 'Gym Reroof', address: '100 Main St, Somerville, TN 38068', client: 'Acme Builders', customerId: 'C1', autoPO: 'T611' },
  { id: 'PJ2', name: 'Band Room', address: '100 Main St., Somerville TN 38068', client: 'Acme Builders', customerId: 'C1' },
  { id: 'PJ3', name: 'Gym Reroof', address: '100 Main St, Somerville, TN 38068', client: 'Acme Builders', customerId: 'C1' },
  { id: 'PJ4', name: 'Other Co job', address: '100 Main St, Somerville, TN 38068', client: 'Zed LLC' },
  { id: 'PJ5', name: 'No site yet', address: '', client: 'Acme Builders', customerId: 'C1' }];
await t('warnOf: missing site / same site as another job of the same customer with a different name / otherwise nothing', () => {
  assert.strictEqual(L.warnOf(JOBS[0], JOBS), null);
  assert.deepStrictEqual(L.warnOf(JOBS[5], JOBS), { kind: 'missing' });
  const w = L.warnOf(JOBS[2], JOBS); assert.strictEqual(w && w.kind, 'dup'); assert.strictEqual(w.other, 'Gym Reroof');
  assert.ok(/^Site address matches Gym Reroof — correct\?$/.test(L.warnText(w)));
  assert.strictEqual(L.warnOf(JOBS[3], [JOBS[1], JOBS[3]]), null, 'same name (a copy / phase) is not flagged');
  assert.strictEqual(L.warnOf(JOBS[4], JOBS), null, 'another customer is not flagged');
  assert.ok(/Edit Project → Address/.test(L.warnText({ kind: 'missing' })));
});
await t('the CRM copy /jobloc-core.js is the server file byte for byte', () => {
  assert.strictEqual(fs.readFileSync(path.join(ROOT, 'jobloc-core.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/jobloc.js'), 'utf8'));
});

/* ── the server's view ── */
await t('portal buildView: job.address / job.place = this job\'s site; a job with no site sends no location (never the customer\'s city)', async () => {
  const P = require(path.join(ROOT, 'netlify/functions/portal.js'));
  const data = { projects: JOBS.map(x => Object.assign({}, x)), customers: [{ id: 'C1', name: 'Acme Builders', company: 'Acme Builders', type: 'gc', address: '9 Office Rd, Somerville, TN 38068' }], users: [] };
  const v = await P._core.buildView(data, data.projects[0]);
  assert.strictEqual(v.job.address, 'Cordova High School'); assert.strictEqual(v.job.place, 'Cordova High School'); assert.strictEqual(v.job.po, 'T724');
  const v5 = await P._core.buildView(data, data.projects[5]);
  assert.strictEqual(v5.job.address, ''); assert.strictEqual(v5.job.place, '');
  assert.ok(!/Somerville/.test(JSON.stringify(v5.job)), 'no Somerville in a site-less job');
  const v1 = await P._core.buildView(data, data.projects[1]); assert.strictEqual(v1.job.place, 'Somerville TN');
});
await t('server sources: GC portal / registry / job list / sub portal read the job site only', () => {
  const gcp = fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/gcp.js'), 'utf8'), pa = fs.readFileSync(path.join(ROOT, 'netlify/functions/portal-access.js'), 'utf8');
  assert.ok(!/view\.job\.address \|\| view\.customer\.address/.test(gcp));
  assert.ok(/place: v\.job\.place/.test(gcp));
  assert.ok(/address: s\(JL\(\)\.siteOf\(p\)\), place: JL\(\)\.placeOf\(p\)/.test(pa));
  assert.strictEqual((pa.match(/JL\(\)\.siteOf\(p\)/g) || []).length >= 4, true);
});

/* ── the CRM patch ── */
await t('patch: header / job page / sub sheet warnings; customer pick never fills the new job\'s site; idempotent', () => {
  assert.ok(IDX.includes('window._gcJobLoc.text(j)'), 'header');
  assert.ok(IDX.includes("(W._gcJobLoc ? W._gcJobLoc.rowHtml(p) : '') +   /* patch JOBLOC */"), 'job page');
  assert.ok(IDX.includes('patch JOBLOC: staff only'), 'sub sheet');
  assert.ok(!IDX.includes('address:y.address||T.address}))},"Type or select existing customer")'), 'Launch Job pick');
  assert.ok(!IDX.includes('client:T.name,address:T.address||L.address'), 'Estimate pick');
  assert.ok(IDX.includes("address: '', billingAddress: s(c.address) /* patch JOBLOC: type the new job's site */"), 'Customer 360 New job');
  assert.ok(IDX.includes('<script src="jobloc-core.js"></script>') && IDX.includes('<script src="jobloc-ui.js"></script>'));
});

/* ── pages ── */
const PORT = 19000 + Math.floor(Math.random() * 900), HOST = 'portal.localhost', ORIGIN = 'http://' + HOST + ':' + PORT;
const TOK = crypto.randomBytes(24).toString('hex');
let VIEWJOB = { name: 'ROTC Cordova', address: 'Cordova High School', place: 'Cordova High School', po: 'T724' };
const view = () => ({ ok: true, office: { phone: '901-585-0944' }, customer: { name: 'Acme Builders', greet: 'Acme Builders team', company: true, address: '9 Office Rd, Somerville, TN 38068' },
  job: Object.assign({ stage: 3, stageName: 'In progress', stages: ['Bid submitted', 'Awarded / subcontract signed', 'Scheduled / mobilizing', 'In progress', 'Punch list', 'Pay application / final invoice', 'Closed'], steps: [] }, VIEWJOB),
  pm: { name: 'Steven B', phone: '', email: '' }, money: { contract: 0, changeOrders: [], invoices: [], payments: [], paid: 0, due: 0, finalInvoice: null },
  posts: [], docs: [], companyCam: { url: '', linked: false }, warranty: null, showReview: false, review: null, crew: [] });
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', c => { body += c; }); req.on('end', () => {
    const u = new URL(req.url, ORIGIN); const J = (o, st) => { res.writeHead(st || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (u.pathname.startsWith('/.netlify/functions/')) {
      let b = {}; try { b = JSON.parse(body || '{}'); } catch (e) {}
      const fn = u.pathname.split('/').pop();
      if (fn === 'portal-access') { if (b.action === 'open') return J({ ok: true, kind: 'customer' }); if (b.action === 'c-msgs') return J({ ok: true, messages: [] }); return J({ ok: true }); }
      if (fn === 'portal') { if (b.action === 'view') return J(view()); if (b.action === 'app') return J({ ok: true, unread: {}, total: 0, push: { ready: false } }); return J({ ok: true, photos: [] }); }
      return J({ ok: true });
    }
    if (u.pathname === '/__jobloc_staff.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px system-ui,sans-serif;margin:16px;background:#f8fafc;color:#1f2937}.card{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px;margin:0 0 12px;max-width:760px}.hd{font-size:12px;color:#475569}.nm{font-weight:800;font-size:16px;margin-bottom:2px}a{color:#1d4ed8}</style>'
        + '<script>window._crm={projects:' + JSON.stringify(JOBS) + '};</script><script src="/jobloc-core.js"></script><script src="/jobloc-ui.js"></script><div id="out"></div>'
        + '<script>var o=document.getElementById("out");[2,5,0].forEach(function(i){var p=window._crm.projects[i];o.insertAdjacentHTML("beforeend","<div class=\\"card\\" data-pid=\\""+p.id+"\\"><div class=\\"nm\\">"+p.name+"</div><div class=\\"hd\\">"+p.client+" · Commercial · "+(p.address?"<a>📍 "+p.address+"</a>":"No address")+" · PM: Steven B</div>"+window._gcJobLoc.rowHtml(p)+"</div>");});</script>');
    }
    let f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/portal.html' : u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) f = path.join(ROOT, 'portal.html');
    const ext = path.extname(f); const ct = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.css': 'text/css' }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct + (/text|json|javascript/.test(ct) ? '; charset=utf-8' : '') }); fs.createReadStream(f).pipe(res);
  });
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + HOST + ' 127.0.0.1', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + HOST] });
const SIZES = { desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
async function page(sz){ const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, SIZES[sz])); const pg = await ctx.newPage(); pg.on('pageerror', e => ERRS.push(e.message)); pg.on('dialog', d => { ERRS.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); }); return { ctx, pg }; }
try {
  for (const sz of ['desktop', 'phone']) {
    await t('portal header (' + sz + '): "ROTC Cordova / Cordova High School · Job T724" — not the customer\'s Somerville', async () => {
      VIEWJOB = { name: 'ROTC Cordova', address: 'Cordova High School', place: 'Cordova High School', po: 'T724' };
      const { ctx, pg } = await page(sz);
      await pg.goto(ORIGIN + '/#t=' + TOK); await pg.waitForSelector('#tabs:not([hidden])', { timeout: 12000 });
      assert.strictEqual((await pg.textContent('#jobName')).trim(), 'ROTC Cordova');
      assert.strictEqual((await pg.textContent('#jobSub')).trim(), 'Cordova High School · Job T724');
      assert.ok(/Acme Builders team/.test(await pg.textContent('#hi')));
      if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'portal_header_' + sz + '.png') });
      await ctx.close();
    });
  }
  await t('portal header: a full site address shows "City ST"; no site → only "Job T724"', async () => {
    const { ctx, pg } = await page('phone');
    VIEWJOB = { name: 'Gym Reroof', address: '100 Main St, Somerville, TN 38068', place: 'Somerville TN', po: 'T611' };
    await pg.goto(ORIGIN + '/#t=' + TOK); await pg.waitForSelector('#tabs:not([hidden])', { timeout: 12000 });
    assert.strictEqual((await pg.textContent('#jobSub')).trim(), 'Somerville TN · Job T611');
    VIEWJOB = { name: 'No site yet', address: '', place: '', po: 'T730' };
    await pg.reload(); await pg.waitForSelector('#tabs:not([hidden])', { timeout: 12000 });
    assert.strictEqual((await pg.textContent('#jobSub')).trim(), 'Job T730');
    await ctx.close();
  });
  for (const sz of ['desktop', 'phone']) {
    await t('staff warnings (' + sz + '): "Site address matches Gym Reroof — correct?" / "Add the job site address" / none on a good job', async () => {
      const { ctx, pg } = await page(sz);
      await pg.goto(ORIGIN + '/__jobloc_staff.html'); await pg.waitForSelector('#out .card');
      const w = await pg.$$eval('.card', cs => cs.map(c => { const x = c.querySelector('[data-jobloc]'); return x ? x.textContent : ''; }));
      assert.ok(/Site address matches Gym Reroof — correct\?/.test(w[0]), w[0]);
      assert.ok(/Add the job site address/.test(w[1]), w[1]);
      assert.strictEqual(w[2], '');
      const sw = await pg.evaluate(() => document.documentElement.scrollWidth); assert.ok(sw <= (sz === 'phone' ? 390 : 1440), 'no side scroll ' + sw);
      if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'staff_warnings_' + sz + '.png'), fullPage: true });
      await ctx.close();
    });
  }
} finally { await browser.close(); server.close(); }
await t('no page errors / dialogs', () => { assert.deepStrictEqual(ERRS.filter(e => !/ResizeObserver/.test(e)), []); });
console.log('\nJOBLOC: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
