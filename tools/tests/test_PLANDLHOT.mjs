/* patch PLANDLHOT tests: node tools/tests/test_PLANDLHOT.mjs   (owner 12/14: "Everyone keeps saying they can't get our plans downloaded … or to load" ·
   "Let everyone download the plans. They just can't be approved for their bid without paperwork but they can still bid").
   Made-up data only; a fake Supabase (sp_rows + file store) on 127.0.0.1 behind the REAL subportal.js / paperwait.js / apology.js; the bid app's
   own download code (storage.js + plandl.js) bundled with esbuild and driven in Playwright (desktop + iPhone). Each check failed on r237:
     A. an unfinished profile held plans back: file-url / plans-zip / request-plans / the job list were in the 428 gate (source check of the dispatcher)
     B. a file-url refusal showed "This file link ran out" whatever the reason → now the server's own words
     C. a Septic-trade sub (master-list trade "Civil & underground utilities") saw NO scope on a job whose trade is "Septic" → now every scope
     D. ⬇ All plans (ZIP) of a big / unknown-size set was zipped inside the function (timeout, 50 MB upload) → signed links, the page builds the ZIP
        (valid ZIP, same bytes, a missing file listed) — 60 MB set
     E. the paperwork check refused the BID → the bid goes in (soft) and APPROVAL waits: apprHold lists "W-9 missing" etc.
     F. 🙏 apology: never staff / customers, only the last 7 days, one per person per job, a second Send sends nothing
     G. portal: plan / scope / addendum buttons ask p-bid-file for a fresh link (source + server action present)
     F2. a failed apology send is recorded failed and retried (Retry failed), only successes count · H. the 🙏 card on the CRM's ✅ Approvals */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs'; import path from 'path'; import http from 'http'; import https from 'https'; import crypto from 'crypto'; import os from 'os';
import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'plandlhot-'));
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const BIG = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(60 * 1024 * 1024)]);
const STORE = new Map([['staff/x/a1-Septic_Plan.pdf', PDF], ['staff/x/b2-Full_Set.pdf', BIG]]);
const JOB = { id: 'job_bt', title: 'Belltower Hunting Club', status: 'open', visibility: 'public', bidDueDate: '2099-01-10', tradesSought: 'Septic, Electrical',
  plans: [{ name: 'Septic Plan.pdf' }, { name: 'Full Set.pdf' }, { name: 'Gone.pdf' }],
  tradeScopes: [{ id: 'ts1', trade: 'Septic', scope: 'Install 1500 gal septic tank and field lines', files: [] }, { id: 'ts2', trade: 'Electrical', scope: 'Service to the lodge', files: [] }] };
const ITEMS = [{ name: 'Septic Plan.pdf', size: 0, type: 'application/pdf', fileRef: 'staff/x/a1-Septic_Plan.pdf' },   // copied from the CRM: size 0
  { name: 'Full Set.pdf', size: BIG.length, type: 'application/pdf', fileRef: 'staff/x/b2-Full_Set.pdf' }, { name: 'Gone.pdf', size: 10, type: 'application/pdf', fileRef: 'staff/x/c3-Gone.pdf' }];
const ROWS = new Map();   // key → row
const put = (collection, id, data, extra) => ROWS.set(collection + '/' + id, Object.assign({ key: collection + '/' + id, collection, id, data }, extra || {}));
put('plans', JOB.id, { items: ITEMS }); put('jobs', JOB.id, JOB);
put('users', 'u_sep', { id: 'u_sep', role: 'sub', approved: true, mustFinish: true, email: 'septic@example.test', company: 'Septic Co', trades: ['Civil & underground utilities'] });
put('subdocs', 'u_sep', { items: [] });

const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const KEYF = path.join(OUT, 'k.pem'), CRTF = path.join(OUT, 'c.pem');
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', KEYF, '-out', CRTF, '-days', '1', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const sb = https.createServer({ key: fs.readFileSync(KEYF), cert: fs.readFileSync(CRTF) }, (req, res) => {
  const u = new URL(req.url, 'http://x'); let body = []; req.on('data', c => body.push(c)); req.on('end', () => { body = Buffer.concat(body);
    const cors = { 'Access-Control-Allow-Origin': '*' }, send = (c, b, h) => { res.writeHead(c, Object.assign({}, cors, h || {})); res.end(b); }, json = (c, o) => send(c, JSON.stringify(o), { 'Content-Type': 'application/json' });
    if (req.method === 'OPTIONS') return send(204, '', { 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' });
    let m;
    if (u.pathname.startsWith('/rest/v1/sp_rows')) {
      if (req.method === 'POST') { JSON.parse(body.toString() || '[]').forEach(r => ROWS.set(r.key || (r.collection + '/' + r.id), r)); return json(201, []); }
      const key = decodeURIComponent((/key=eq\.([^&]+)/.exec(u.search) || [])[1] || ''), col = decodeURIComponent((/collection=eq\.([^&]+)/.exec(u.search) || [])[1] || '');
      if (key) return json(200, ROWS.has(key) ? [ROWS.get(key)] : []);
      if (col) return json(200, [...ROWS.values()].filter(r => r.collection === col));
      return json(200, []);
    }
    if (u.pathname.startsWith('/rest/v1/')) return json(200, []);
    if ((m = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname)) && req.method === 'POST') { const b = JSON.parse(body.toString() || '{}'), exp = Math.floor(Date.now() / 1000) + 3600;
      return json(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/' + m[1] + '/' + p.split('/').map(encodeURIComponent).join('/') + '?token=' + b64u({ alg: 'x' }) + '.' + b64u({ exp }) + '.s', error: null }))); }
    if ((m = /^\/storage\/v1\/object\/sign\/subportal-files\/(.+)$/.exec(u.pathname))) { const f = STORE.get(m[1].split('/').map(decodeURIComponent).join('/'));
      return f ? send(200, f, { 'Content-Type': 'application/pdf', 'Content-Length': f.length }) : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); }
    if ((m = /^\/storage\/v1\/object\/subportal-files\/(.+)$/.exec(u.pathname))) { const f = STORE.get(m[1].split('/').map(decodeURIComponent).join('/'));
      if (!f) return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      if (req.method === 'HEAD') return send(404, ''); return send(206, f.slice(0, 16), { 'Content-Type': 'application/pdf', 'Content-Range': 'bytes 0-15/' + f.length }); }
    json(404, { error: 'fake ' + u.pathname });
  }); });
await new Promise(r => sb.listen(0, '127.0.0.1', r));
process.env.SUPABASE_URL = 'https://127.0.0.1:' + sb.address().port; process.env.SUPABASE_SERVICE_KEY = 'aaa.bbb.ccc'; process.env.PORTAL_MAIL_OFF = '1';
const SPM = require(path.join(ROOT, 'netlify/functions/subportal.js')), HUB = SPM._hub;
const SUB = { isAdmin: false, isSub: true, approved: true, email: 'septic@example.test', profile: ROWS.get('users/u_sep').data };
const scope = () => ({ jobs: { [JOB.id]: { data: JOB } }, invites: [], myBids: [], biddable: { [JOB.id]: true } });
const SRC = fs.readFileSync(path.join(ROOT, 'netlify/functions/subportal.js'), 'utf8');

console.log('PLANDLHOT — server');
await t('A. an unfinished profile never holds plans / jobs / bids back: no stGate in the dispatcher (file-url, plans-zip, request-plans, load, bids save)', async () => {
  assert.ok(!/indexOf\(action\) > -1\) stGate\(who\)/.test(SRC), 'file-url / plans-zip / request-plans still gated');
  assert.ok(!/try \{ stGate\(who\); \} catch/.test(SRC), 'the job list still gated');
  assert.ok(!/indexOf\(key\) > -1\) stGate\(who\)/.test(SRC), 'bids still gated');
});
await t('C. Septic sub (master-list trade "Civil & underground utilities") on the Belltower job sees the Septic scope (was: none)', async () => {
  const v = HUB.subJobView(JOB, ['Civil & underground utilities'], ITEMS);
  assert.ok((v.tradeScopes || []).some(x => x.trade === 'Septic' && /septic tank/.test(x.scope)), JSON.stringify(v.tradeScopes));
  const e = HUB.subJobView(JOB, ['Electrical'], ITEMS);   // a matching trade still gets only its own
  assert.deepStrictEqual((e.tradeScopes || []).map(x => x.trade), ['Electrical']);
});
let zipList = null;
await t('D. ⬇ All plans: a 60 MB set with a size-0 CRM copy → signed links, NOT zipped in the function (no upload to zips/)', async () => {
  const before = [...ROWS.keys()].length;
  const r = await HUB.plansZip(SUB, { jobId: JOB.id }, { scope: scope() });
  assert.ok(Array.isArray(r.list) && r.list.length === 3, JSON.stringify(r).slice(0, 300)); assert.ok(!r.url);
  assert.ok(r.list.every(f => /^https:\/\/.+token=/.test(f.url)) && JSON.stringify(r).length < 5000);
  zipList = r.list; void before;
});
await t('E. papers missing: the bid is NOT refused (soft) and approval is held — "W-9 missing", profile items listed', async () => {
  const PW = require(path.join(ROOT, 'netlify/functions/_lib/paperwait.js'));
  const deps = { items: async () => [], wcRequired: async () => false, soft: true, getRow: async () => null, upsertRows: async () => {} };
  const notes = await PW.gate({ email: 'septic@example.test' }, SUB.profile, [{ id: 'b1', jobId: JOB.id, amount: 100 }], scope(), deps);
  assert.ok(/Paperwork missing/.test((notes[JOB.id] || []).join(' ')), JSON.stringify(notes));
  const ph = await HUB.apprHold('u_sep', JOB.id);
  assert.ok(ph.some(x => /W-9/.test(x)) && ph.some(x => /profile/.test(x)), JSON.stringify(ph));
  await assert.rejects(PW.gate({ email: 'x' }, SUB.profile, [{ id: 'b1', jobId: JOB.id }], scope(), Object.assign({}, deps, { soft: false })), e => e.status === 403);   // the old hard mode still exists for 📨 Send my bid
  assert.ok(/apprHold\(s\(row\.data\.userId\)/.test(SRC) && /phHold\[rec\.id\]/.test(SRC), 'bid-parts accept / bid-site accept check approval');
  assert.ok(/SP\.apprHold\(/.test(fs.readFileSync(path.join(ROOT, 'netlify/functions/bid-hub.js'), 'utf8')), 'CRM 🏆 award checks approval');
});
await t('F. 🙏 apology: staff / customers / old invites / archived skipped; one per person per job; a second Send sends nothing', async () => {
  const AP = require(path.join(ROOT, 'netlify/functions/_lib/apology.js'));
  const now = Date.now(), iso = d => new Date(now - d * 86400e3).toISOString(), led = new Map(), sent = [];
  const inv = [{ id: 'i1', jobId: JOB.id, email: 'a@sub.test', company: 'A Sub', createdAt: iso(1), token: 'tok1', phone: '9015550101' },
    { id: 'i1b', jobId: JOB.id, email: 'A@sub.test', createdAt: iso(2) }, { id: 'i2', jobId: JOB.id, email: 'boss@grayco.test', createdAt: iso(1) },
    { id: 'i3', jobId: JOB.id, email: 'cust@home.test', createdAt: iso(1) }, { id: 'i4', jobId: JOB.id, email: 'old@sub.test', createdAt: iso(9) },
    { id: 'i5', jobId: JOB.id, email: 'gone@sub.test', createdAt: iso(1), archivedAt: iso(0) }, { id: 'i6', jobId: JOB.id, email: 'sup@supply.test', createdAt: iso(3), as: 'supplier', phone: '9015550199' }];
  const d = { listRows: async () => inv.map(x => ({ data: x, job_id: x.jobId })), eq: (k, v) => k + '=' + v, now: () => now,
    getRow: async (c, id) => c === 'jobs' ? { data: JOB } : c === 'apology' ? (led.get(id) || null) : null,
    upsertRows: async rows => rows.forEach(r => led.set(r.id, r)), staffEmails: async () => new Set(['boss@grayco.test']), isCustomer: async e => e === 'cust@home.test',
    jobOpen: () => true, link: i => 'https://bids.grayco-cs.com/?invite=' + (i.token || ''), optedOut: async ph => ph === '9015550199', send: async n => { sent.push(n); return { mail: 'sent', text: n.text ? 'queued' : 'none' }; } };
  const L = await AP.list(d);
  assert.deepStrictEqual(L.people.map(p => p.email).sort(), ['a@sub.test', 'sup@supply.test']);
  assert.ok(/Sorry — some of you couldn't download or open our plans this week\. That's fixed now\. Here's your link to Belltower Hunting Club — bid due Jan 10, 2099/.test(L.preview), L.preview);
  assert.strictEqual(sent.length, 0, 'nothing sends on a preview');
  const r1 = await AP.sendAll(d, 'admin@grayco.test');
  assert.strictEqual(r1.sent, 2); assert.strictEqual(sent.length, 2);
  assert.ok(sent.find(n => n.to === 'a@sub.test').text, 'text to a sub not opted out'); assert.strictEqual(sent.find(n => n.to === 'sup@supply.test').text, '', 'STOP list → no text');
  const r2 = await AP.sendAll(d, 'admin@grayco.test');
  assert.strictEqual(r2.sent, 0); assert.strictEqual(r2.already, 2); assert.strictEqual(sent.length, 2);
  assert.ok(/action === 'apology-invites'\) \{ if \(!who\.isAdmin \|\| !\(await sgRole\(who\)\)\.admin\)/.test(SRC), 'Admins only');
});
await t('F2. 🙏 a FAILED send is not marked done: recorded failed, "Retry failed (1)" sends it; once sent, never again', async () => {
  const AP = require(path.join(ROOT, 'netlify/functions/_lib/apology.js'));
  const now = Date.now(), led = new Map(), sent = []; let fail = true;
  const inv = [{ id: 'j1', jobId: JOB.id, email: 'x@sub.test', createdAt: new Date(now - 864e5).toISOString() }, { id: 'j2', jobId: JOB.id, email: 'y@sub.test', createdAt: new Date(now - 864e5).toISOString() }];
  const d = { listRows: async () => inv.map(x => ({ data: x })), eq: () => '', now: () => now, getRow: async (c, id) => c === 'jobs' ? { data: JOB } : c === 'apology' ? (led.get(id) || null) : null,
    upsertRows: async rows => rows.forEach(r => led.set(r.id, r)), staffEmails: async () => new Set(), isCustomer: async () => false, jobOpen: () => true, link: () => 'https://bids.grayco-cs.com/', optedOut: async () => false,
    send: async n => { sent.push(n.to); return n.to === 'y@sub.test' && fail ? { mail: 'failed', text: 'none' } : { mail: 'sent', text: 'none' }; } };
  const r1 = await AP.sendAll(d, 'a');
  assert.strictEqual(r1.sent, 1); assert.strictEqual(r1.failed, 1);
  let L = await AP.list(d); assert.strictEqual(L.waiting, 0); assert.strictEqual(L.failed, 1); assert.ok(L.people.find(p => p.email === 'y@sub.test').failed);
  const r2 = await AP.sendAll(d, 'a'); assert.strictEqual(r2.sent + r2.failed, 0, 'a plain Send does not resend the failed one');
  fail = false; const r3 = await AP.sendAll(d, 'a', true); assert.strictEqual(r3.sent, 1);
  L = await AP.list(d); assert.strictEqual(L.failed, 0); assert.strictEqual(L.waiting, 0);
  const r4 = await AP.sendAll(d, 'a', true); assert.strictEqual(r4.sent, 0); assert.deepStrictEqual(sent, ['x@sub.test', 'y@sub.test', 'y@sub.test']);
  assert.ok(/body\.op === 'retry'/.test(SRC));
});
await t('G. portal: plan / scope / addendum buttons ask for a fresh link (p-bid-file → fileUrl); papers no longer stop a portal bid', async () => {
  const PA = fs.readFileSync(path.join(ROOT, 'netlify/functions/portal-access.js'), 'utf8'), APP = fs.readFileSync(path.join(ROOT, 'portal-app.js'), 'utf8');
  assert.ok(/action === 'p-bid-file'\) return pBidFile/.test(PA) && /HUB\(\)\.fileUrl\(c\.who/.test(PA));
  assert.ok((APP.match(/'data-pfile': j\.id/g) || []).length >= 4 && /api\('p-bid-file'/.test(APP));
  assert.ok(!/if \(!docs\.ok\) throw papersFail\(docs\)/.test(PA) && /var blocked = false;/.test(APP));
});

console.log('PLANDLHOT — browser (the bid app\'s code)');
const esbuild = require(require.resolve('esbuild', { paths: [path.join(ROOT, 'subportal-app')] }));
const entry = path.join(OUT, 'entry.js');
fs.writeFileSync(entry, `import { openFile, setSaveErrorHandler } from ${JSON.stringify(path.join(ROOT, 'subportal-app/src/storage.js'))};
import { setFileJob, zipInBrowser } from ${JSON.stringify(path.join(ROOT, 'subportal-app/src/plandl.js'))};
window.__errs = []; setSaveErrorHandler(m => window.__errs.push(m));
window.T = { openFile, setFileJob, zipInBrowser };`);
const bundle = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', target: 'es2020', plugins: [{ name: 'mock', setup(b){
  b.onResolve({ filter: /^\.\/auth\.js$/ }, () => ({ path: 'auth', namespace: 'mock' }));
  b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: `export async function authToken(){ return null; } export async function api(action, payload){ const e = new Error('Finish your profile first: what your company does. Open My Profile → Finish your profile.'); e.status = 428; throw e; }`, loader: 'js' })); } }] });
const web = http.createServer((req, res) => { if (req.url === '/app.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(bundle.outputFiles[0].text); }
  res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body><h1>Plans</h1><script type="module" src="/app.js"></script>'); });
await new Promise(r => web.listen(0, '127.0.0.1', r));
const { chromium, devices } = require('playwright');
const browser = await chromium.launch();
const expired = p => process.env.SUPABASE_URL + '/storage/v1/object/sign/subportal-files/' + p + '?token=' + b64u({ a: 1 }) + '.' + b64u({ exp: Math.floor(Date.now() / 1000) - 7200 }) + '.s';
for (const [label, opts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['iPhone', Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 2 })]]) {
  const ctx = await browser.newContext(Object.assign({ acceptDownloads: true, ignoreHTTPSErrors: true }, opts)); const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:' + web.address().port + '/'); await page.waitForFunction(() => window.T);
  await t(label + ': B. a refused file-url says the server\'s reason, not "link ran out"', async () => {
    await page.evaluate(() => { window.T.setFileJob('job_bt'); window.__errs = []; });
    await page.evaluate(u => window.T.openFile(u, 'Septic Plan.pdf', { download: true }), expired('staff/x/a1-Septic_Plan.pdf'));
    await page.waitForFunction(() => window.__errs.length > 0, null, { timeout: 5000 });
    const errs = await page.evaluate(() => window.__errs); assert.ok(/Finish your profile/.test(errs[0]) && !/ran out/.test(errs[0]), errs[0]);
  });
  await t(label + ': D. the page builds the 60 MB ZIP from the signed links — valid, same bytes, the missing file listed', async () => {
    const info = await page.evaluate(async list => { const b = await window.T.zipInBrowser(list); const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return { size: b.size, b64: btoa(s) }; }, zipList);
    const fp = path.join(OUT, label + '.zip'); fs.writeFileSync(fp, Buffer.from(info.b64, 'base64'));
    const py = 'import sys,zipfile,json,hashlib\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps({i.filename:[i.file_size,hashlib.sha256(z.read(i)).hexdigest()] for i in z.infolist()}))';
    const j = JSON.parse(execFileSync('python3', ['-I', '-c', py, fp], { maxBuffer: 1 << 26 }).toString());
    assert.deepStrictEqual(Object.keys(j).sort(), ['Full Set.pdf', 'MISSING FILES - ask GrayCo.txt', 'Septic Plan.pdf']);
    assert.strictEqual(j['Full Set.pdf'][1], crypto.createHash('sha256').update(BIG).digest('hex')); assert.strictEqual(j['Septic Plan.pdf'][0], PDF.length);
  });
  await ctx.close();
}
await t('H. CRM ✅ Approvals: the 🙏 card shows for an Admin (Send to N + Retry failed (N) + the preview); a 403 (not an Admin) → no card; the tag is in index.html', async () => {
  const IDX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); assert.ok(/<script src="apology-crm\.js" id="gc-patch-apology" defer><\/script>/.test(IDX));
  const JS = fs.readFileSync(path.join(ROOT, 'apology-crm.js'), 'utf8');
  for (const admin of [true, false]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(); const calls = [];
    await page.route('**/crm-test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><body><div id="_gcApprOv"><div class="_apList"><div>other card</div></div></div><script>' + JS + '</script>' }));
    await page.route('**/.netlify/functions/subportal', r => { const b = JSON.parse(r.request().postData() || '{}'); calls.push(b.op);
      if (!admin) return r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"Admins only."}' });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b.op === 'list' ? { ok: true, days: 7, waiting: 3, failed: 1, jobs: [{ job: 'Belltower Hunting Club', waiting: 3 }], people: [], preview: 'Sorry — some of you couldn\'t download or open our plans this week.' } : { ok: true, sent: 3, queued: 0, skipped: 0, failed: 0 }) }); });
    await page.goto('https://crm.test/crm-test/'); await page.waitForTimeout(800);
    const c = await page.evaluate(() => { const x = document.querySelector('[data-apology]'); return x ? { t: x.innerText, first: x.parentNode.firstElementChild === x } : null; });
    if (admin) { assert.ok(c && /Send to 3/.test(c.t) && /Retry failed \(1\)/.test(c.t) && /Sorry — some of you/.test(c.t) && c.first, JSON.stringify(c)); assert.deepStrictEqual(calls, ['list'], 'nothing sent on open');
      await page.click('[data-apology-send]'); await page.waitForTimeout(500); assert.ok(calls.includes('send')); }
    else assert.strictEqual(c, null);
    await ctx.close();
  }
});
await browser.close(); sb.close(); web.close();
console.log('\nPLANDLHOT: ' + passed + ' passed, ' + failed + ' failed' + (failed ? '' : ' — all good'));
process.exit(failed ? 1 : 0);
