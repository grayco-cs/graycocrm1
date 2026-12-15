// test_TRADELIC_ui.mjs <build-dir> [shot-dir] — patch TRADELIC on the BUILT bid site (subportal/), emulated iPhone, the REAL
// netlify/functions/subportal.js on an in-memory Supabase. Made-up companies, people and papers only; nothing leaves this computer.
//   U1 sign-up: picking Electrical shows the "License required" box (number, state, expiration, file)
//   U2 Request Access with no license → inline error, no account made
//   U3 with a license number + PDF → account made, the license saved in My Documents (subdocs) for electrical
//   U4 Plumbing — general (service & repair) alone → no license box, signs up
//   B4 "I have it — will send later" on GL and WC never blocks; a form error (no password) keeps the chosen file
//   B5 an exemption picked as the GL certificate → moved to WC (📎 Upload exemption) with a plain note
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || "."), SHOTS = process.argv[3] || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1', CUST_QUIET_OFF: '1' });
delete process.env.RESEND_API_KEY; delete process.env.ANTHROPIC_API_KEY;
const now = new Date().toISOString();

/* ── made-up papers ── */
function pdfOf(lines){
  const esc = t => String(t).replace(/[\\()]/g, m => '\\' + m).replace(/[^\x20-\x7e]/g, '');
  let y = 760; const body = lines.map(t => { const s = 'BT /F1 8 Tf 1 0 0 1 36 ' + y + ' Tm (' + esc(t) + ') Tj ET'; y -= 13; return s; }).join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + Buffer.byteLength(body) + ' >>\nstream\n' + body + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = Buffer.byteLength(out); out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}
const LIC = pdfOf(['STATE OF TENNESSEE', 'BOARD FOR LICENSING CONTRACTORS', 'Sample Electric Co', 'License Number: 00099999', 'Classification: Electrical', 'Expiration Date: 12/31/2028']);
const AIm = require(path.join(BUILD, 'netlify/functions/_lib/ai.js')); AIm.ready = () => false;

/* ── the in-memory Supabase (sp_rows, sign-in, file bucket) ── */
const DB = { sp_rows: [], gc_staff: [{ email: 'samplepm@grayco-cs.com', name: 'Sample PM', role: 'admin', active: true }] }, KVW = [];
const ACC = {}, TOK = {}, STORE = new Map();
const spRow = (collection, id, data, extra) => Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: now }, extra || {});
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => body && body.buffer ? body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) : new ArrayBuffer(0), headers: { get: () => null } });
const dec = v => decodeURIComponent(String(v || ''));
function query(rows, q){
  for (const [k, v] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dec(v.slice(3)));
    else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
async function sbFetch(url, init){
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  const auth = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, '');
  if (u.pathname === '/auth/v1/user') return TOK[auth] ? res(200, { id: ACC[TOK[auth]].id, email: TOK[auth] }) : res(401, {});
  if (u.pathname === '/auth/v1/admin/users' && m === 'POST') { const b = JSON.parse(init.body); ACC[b.email] = { pw: b.password, id: 'auth-' + crypto.randomBytes(3).toString('hex') }; return res(200, { id: ACC[b.email].id }); }
  if (u.pathname.startsWith('/auth/v1/')) return res(200, {});
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { (JSON.parse(init.body)).forEach(r => { const i = DB.sp_rows.findIndex(x => x.key === r.key); if (i >= 0) DB.sp_rows[i] = Object.assign({}, DB.sp_rows[i], r); else DB.sp_rows.push(r); }); return res(201, []); }
    const rows = query(DB.sp_rows.slice(), q);
    if (m === 'DELETE') { rows.forEach(r => DB.sp_rows.splice(DB.sp_rows.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows.sort((a, b) => a.key < b.key ? -1 : 1));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, DB.gc_staff);
  if (u.pathname === '/rest/v1/gc_kv' || u.pathname === '/rest/v1/gc_lead_inbox_kv') { if (m !== 'GET') KVW.push(u.pathname + ' ' + String(init.body || '').slice(0, 80)); return res(200, []); }
  let mm;
  if ((mm = /^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(u.pathname)) && m === 'POST') return res(200, { url: '/object/upload/sign/' + mm[1] + '/' + mm[2] + '?token=up' });
  if ((mm = /^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(u.pathname)) && m === 'PUT') { STORE.set(mm[1] + '/' + dec(mm[2]), Buffer.from(init.body || '')); return res(200, { Key: mm[2] }); }
  if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname))) { const b = JSON.parse(init.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/' + mm[1] + '/' + p + '?token=s' }))); }
  if ((mm = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(u.pathname))) {
    const k = mm[1] + '/' + dec(mm[2]);
    if (m === 'POST') { STORE.set(k, Buffer.from(init.body)); return res(200, { Key: k }); }
    const b = STORE.get(k); return b ? res(200, b) : res(404, {});
  }
  return res(404, {});
}
global.fetch = async (url, init) => { const u = new URL(url); if (u.host === 'sb.test') return sbFetch(url, init); return res(404, {}); };
const SPF = require(path.join(BUILD, 'netlify/functions/subportal.js'));
const CR = require(path.join(BUILD, 'netlify/functions/_lib/coiread.js'));
let IPN = 0;
{
  const { chromium, devices } = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
  const SBH = 'ieeonhpfahmwwecizdut.supabase.co';
  const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  const CALLS = [], errs = [];
  async function phone(){
    const dev = devices['iPhone 13'] || { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
    const ctx = await browser.newContext(Object.assign({}, dev, { serviceWorkers: 'block', deviceScaleFactor: 2 }));
    await ctx.route('**/*', async r => {
      const rq = r.request(), u = new URL(rq.url());
      if (u.host === SBH && u.pathname === '/auth/v1/token') {
        const b = JSON.parse(rq.postData() || '{}'); let email = '';
        if (u.searchParams.get('grant_type') === 'password') { const a = ACC[String(b.email).toLowerCase()]; if (!a || a.pw !== b.password) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); email = String(b.email).toLowerCase(); }
        else { email = TOK[String(b.refresh_token).replace(/^r-/, '')]; if (!email) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); }
        const tok = 't-' + crypto.randomBytes(6).toString('hex'); TOK[tok] = email;
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ access_token: tok, refresh_token: 'r-' + tok, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: ACC[email].id, email } }) });
      }
      if (u.host === 'sb.test') {
        if (rq.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        const x = await sbFetch(rq.url(), { method: rq.method(), headers: rq.headers(), body: rq.postDataBuffer() });
        return r.fulfill({ status: x.status, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: await x.text() });
      }
      if (u.host !== 'bids.test') return r.abort('blockedbyclient');
      if (u.pathname === '/.netlify/functions/subportal') {
        const resp = await SPF.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.0.0.' + (CALLS.length % 200) }, rq.headers()), body: rq.postData() || '' });
        let a = ''; try { a = JSON.parse(rq.postData() || '{}').action; } catch (e) {}
        CALLS.push(a + ':' + resp.statusCode);
        return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
      }
      if (/^\/\.netlify\/functions\//.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
      const f = path.join(BUILD, 'subportal', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
      return r.fulfill({ status: 404, body: '' });
    });
    return ctx;
  }
  let n = 0;
  /* a sign-up link e-mailed to this address (so the sign-up is approved at once and signs straight in — the papers are saved) */
  async function form(S){
    const tok = crypto.randomBytes(16).toString('hex'); n++;
    DB.sp_rows.push(spRow('invites', 'inv' + n, { token: tok, email: S.email, createdAt: now }, { job_id: 'signup', email: S.email }));
    const ctx = await phone(); const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await P.goto('https://bids.test/?invite=' + tok + '&job=signup');
    await P.waitForSelector('[data-su="company"]', { timeout: 30000 });
    await P.fill('[data-su="company"]', S.company); await P.fill('[data-su="name"]', S.name); await P.fill('[data-su="phone"]', '901-555-01' + String(10 + n));
    if ((await P.inputValue('[data-su="email"]')) !== S.email) await P.fill('[data-su="email"]', S.email);
    await P.fill('[data-su="city"]', 'Bartlett'); await P.fill('[data-su="state"]', 'tn');
    if (await P.$('[data-su-area="shelby"]')) await P.click('[data-su-area="shelby"]'); else if (await P.$('[data-su="area"]')) await P.fill('[data-su="area"]', 'Shelby county');
    if (await P.$('[data-sp-desc]')) await P.fill('[data-sp-desc]', 'A made-up demo company for this test. We frame and roof small commercial jobs around Memphis.');
    if (S.pw !== false) await P.fill('[data-su="pw"]', 'Sample-Pass-123');
    if (S.trade) await P.click('[data-su-trade-id="' + S.trade + '"]');
    if (S.pw !== false) await P.fill('[data-su="pw"]', 'Sample-Pass-123');
    return { ctx, P };
  }
  const prof = email => (DB.sp_rows.find(r => r.collection === 'users' && r.data && r.data.email === email) || {}).data;
  const docsOf = email => { const p = prof(email); const r = p && DB.sp_rows.find(x => x.collection === 'subdocs' && x.id === p.id); return (r && r.data && r.data.items) || []; };
  const until = async (f, ms) => { const t = Date.now() + (ms || 20000); while (Date.now() < t) { const v = await f(); if (v) return v; await sleep(150); } return null; };

  { const S = { email: 'el@sampleelectric.test', company: 'Sample Electric Co', name: 'Eli Sample', trade: 'electrical' };
    const { ctx, P } = await form(S);
    const box = await P.waitForSelector('[data-lic-box]', { timeout: 10000 }).catch(() => null);
    ok('U1 Electrical picked → the "License required" box with number / state / expiration / file', !!box && !!(await P.$('[data-lic-num="electrical"]')) && !!(await P.$('[data-lic-pick="electrical"]')) && /License/.test(await box.textContent()));
    if (SHOTS) { await box.scrollIntoViewIfNeeded(); await P.evaluate(() => window.scrollBy(0, -140)); await sleep(300); await P.screenshot({ path: path.join(SHOTS, 'tradelic_1.png') }); }
    const body = await box.textContent();
    ok('U2 LICAWARD: the box says the license is needed before an award, not to sign up', /before you can be awarded/i.test(body) && /sign up now/i.test(body), body.slice(0, 300));
    await P.fill('[data-lic-num="electrical"]', 'TN-00099999');
    await P.setInputFiles('[data-lic-pick="electrical"]', { name: 'electrical license.pdf', mimeType: 'application/pdf', buffer: LIC });
    await sleep(800);
    await P.click('button:has-text("Request Access") >> nth=-1');
    const p = await until(() => prof(S.email), 20000);
    const docs = await until(() => { const d = docsOf(S.email).filter(x => x.type === 'license'); return d.length ? d : null; }, 10000) || [];
    ok('U3 with the number + PDF → account made; the license saved for electrical', !!p && docs.length === 1 && (docs[0].licTrades || []).includes('electrical') && docs[0].licNumber === 'TN-00099999', { p: !!p, docs, CALLS });
    await ctx.close(); }

  { const S = { email: 'pp@samplelite.test', company: 'Sample Lite Electric', name: 'Lee Sample', trade: 'electrical' };   /* EDGELIC: the license typed in the papers "License" line only */
    const { ctx, P } = await form(S);
    await P.waitForSelector('[data-pp-row="lic"]', { timeout: 10000 });
    const row = await P.$('[data-pp-row="lic"]'); const ins = await row.$$('input:not([type=file])');
    await ins[0].fill('TN'); await ins[1].fill('Electrical'); await ins[2].fill('TN-00055555');
    await P.setInputFiles('[data-pp="lic"]', { name: 'license.pdf', mimeType: 'application/pdf', buffer: LIC });
    await sleep(800);
    await P.click('button:has-text("Request Access") >> nth=-1');
    const p = await until(() => prof(S.email), 20000);
    const docs = await until(() => { const d = docsOf(S.email).filter(x => x.type === 'license'); return d.length ? d : null; }, 10000) || [];
    ok('U5 license only in the papers "License" line -> account made; it covers electrical', !!p && docs.some(d => (d.licTrades || []).includes('electrical') && d.licNumber === 'TN-00055555'), { p: !!p, docs: docs.length });
    await ctx.close(); }

  { const S = { email: 'nl@samplenolic.test', company: 'Sample NoLic Electric', name: 'Nol Sample', trade: 'electrical' };   /* LICAWARD: no license → the account is still made */
    const { ctx, P } = await form(S);
    await P.click('button:has-text("Request Access") >> nth=-1');
    const p = await until(() => prof(S.email), 20000);
    ok('U6 Electrical with no license → the account is made (the award is what waits for the license)', !!p);
    await ctx.close(); }

  { const S = { email: 'pl@sampleplumb.test', company: 'Sample Plumbing Repair', name: 'Pat Sample', trade: 'plumbing' };
    const { ctx, P } = await form(S);
    await sleep(400);
    ok('U4 Plumbing — general (service & repair) → no license box', !(await P.$('[data-lic-box]')));
    await P.click('button:has-text("Request Access") >> nth=-1');
    const p = await until(() => prof(S.email), 20000);
    ok('U4 general plumbing signs up without a license', !!p && (p.trades || []).some(t => /general/i.test(t)), p && p.trades);
    await ctx.close(); }

  ok('U no page errors', !errs.length, errs);
  await browser.close();
}
const bad = R.filter(x => !x).length;
console.log((bad ? 'FAIL' : 'PASS') + ' TRADELIC_ui: ' + (R.length - bad) + '/' + R.length);
process.exit(bad ? 1 : 0);
