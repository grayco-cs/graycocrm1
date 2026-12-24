/* test_CRAWL_BIDSITE.mjs <repo> [phone|desktop|all] — patch CRAWL (owner 12/17: "they have to work for sure, all buttons").
   The BID SITE (bids.grayco-cs.com: the BUILT bundle in subportal/, from subportal-app/), click every button, on a 390 px phone and
   a desktop. Offline: qaa_world.mjs — the REAL subportal.js behind the page, an in-memory Supabase (rows, sign-in, file buckets), a
   fake Resend; made-up people, companies and jobs only; nothing leaves this computer.
     1 the sign-in page (nobody signed in): Log In / Request Access / Forgot password / language …
     2 sign in as the made-up bidder (an approved sub: e-mail + password)
     3 every screen reachable from the nav (the job list, a job's page: plans, scope, questions, the bid form; My Documents; profile …)
       and the sheets a tap opens, two levels down: every visible control tapped (crawl_lib.mjs); Log Out tapped last
     4 the buttons that send, with good input: a question to GrayCo, the bid (amount, scope, a PDF → "submitted"), a paper uploaded in My
       Documents — each reaches subportal.js and the page confirms it
   Report: a table per device — screen → button → result. Screenshots of broken buttons: CRAWL_SHOTS. Exit 1 on any FAIL. */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
import * as C from './crawl_lib.mjs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const BUILD = path.resolve(process.argv[2] && !/^(phone|desktop|all)$/.test(process.argv[2]) ? process.argv[2] : ROOT);
const DEVS = (process.argv[3] && process.argv[3] !== 'all') ? process.argv[3].split(',') : ['phone', 'desktop'];
process.chdir(ROOT);   /* qaa_world finds the CRM harness from the working folder */
const W = await import(pathToFileURL(path.join(HERE, 'qaa_world.mjs')).href);
const { addDays } = C;
W.install();
const MAILS = [];
{ const f0 = globalThis.fetch; globalThis.fetch = async (url, init) => { const u = new URL(String(url));
    if (u.host === 'api.resend.com') { try { MAILS.push(JSON.parse(init.body)); } catch (e) {} return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'em_' + MAILS.length }), text: async () => '{}' }; }
    if (/(^|\.)twilio\.com$/.test(u.host)) return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SMtest' }), text: async () => '{}' };   /* never a real text */
    if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/generate_link') { const b = JSON.parse((init && init.body) || '{}'); const ok = !!W.ACC[String(b.email).toLowerCase()];
      return { ok, status: ok ? 200 : 404, headers: { get: () => null }, json: async () => ok ? { action_link: 'https://bids.test/#type=recovery&token=test' } : { msg: 'User not found' }, text: async () => '{}' }; }
    return f0(url, init); }; }
Object.assign(process.env, { RESEND_API_KEY: 'test-placeholder-not-a-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });   /* e-mails go to the fake Resend above */
delete process.env.PORTAL_MAIL_OFF; ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'OWNER_EMAILS', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);

const SUB = { email: 'sam@sampledrywall.test', pw: 'Sam-Pass-1', id: 'u_sam' };
const JOBT = 'Sample Clinic — interiors';
async function seed(){
  W.DB.sp_rows.length = 0; W.STORE.clear(); for (const k of Object.keys(W.ACC)) delete W.ACC[k];
  W.H.resetCloud && W.H.resetCloud();
  W.H.cset('projects', [{ id: 'PB1', name: 'Sample Clinic', address: '500 Sample Pkwy, Memphis, TN 38117', status: 'Active', subs: [] }]);
  W.H.cset('vendors', [{ id: 'SUBbid1', name: 'Sample Drywall LLC', company: 'Sample Drywall LLC', email: SUB.email, isSub: true, trade: 'Drywall' }]);
  const now = new Date().toISOString();
  const U = { id: SUB.id, role: 'sub', approved: true, email: SUB.email, name: 'Sam Sample', company: 'Sample Drywall LLC', phone: '901-555-0141', trades: ['Drywall'], lang: 'en', createdAt: now, emailVerifiedAt: now };
  W.ACC[U.email] = { pw: SUB.pw, id: U.id };
  W.putRow('users', U.id, U, { user_id: U.id, email: U.email });
  let plan = W.PDF('A-101', 3000);
  try { const PL = require(path.join(BUILD, 'vendor/pdf-lib-1.17.1.min.js')); const d = await PL.PDFDocument.create(); const p = d.addPage([1224, 792]); const f = await d.embedFont(PL.StandardFonts.Helvetica); p.drawText('A-101 FLOOR PLAN (sample)', { x: 60, y: 720, size: 28, font: f }); p.drawRectangle({ x: 200, y: 200, width: 500, height: 300, borderWidth: 3, borderColor: PL.rgb(0, 0, 0) }); plan = Buffer.from(await d.save()); } catch (e) {}
  W.STORE.set('subportal-files/staff/pt/a101.pdf', plan);
  const BJ = { id: 'j_pt1', title: JOBT, address: '500 Sample Pkwy, Memphis, TN 38117', bidDueDate: addDays(7), bidDueTime: '14:00', status: 'open', visibility: 'public', draft: false, grayCoRole: 'sub', tradesSought: 'Drywall, Paint',
    scope: 'Interior build-out, 6 exam rooms.', tradeScopes: [{ id: 'ts1', trade: 'Drywall', scope: 'Hang, tape, Level 4.' }], createdAt: now, postedAt: now,
    plans: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', size: plan.length, category: 'Plans' }], plansLinks: [{ id: 'lk1', url: 'https://drive.google.com/drive/folders/demo-sample-clinic', label: 'Full plan set (Drive)' }] };
  W.putRow('jobs', BJ.id, BJ, { job_id: BJ.id });
  W.putRow('plans', BJ.id, { items: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/pt/a101.pdf', category: 'Plans' }] }, { job_id: BJ.id });
  W.putRow('subdocs', U.id, { items: [{ id: 'd1', type: 'w9', name: 'W-9.pdf' }, { id: 'd2', type: 'insurance_general', name: 'GL.pdf', expirationDate: addDays(200) }, { id: 'd3', type: 'insurance_workers_comp', name: 'WC.pdf', expirationDate: addDays(150) }] }, { user_id: U.id });
}

const { chromium } = C.playwright();
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const newContext = async kind => {
  const real = browser.newContext.bind(browser);
  browser.newContext = opts => real(Object.assign({}, opts, C.DEVICE[kind]));
  let ctx; try { ctx = await W.bidsCtx(browser, BUILD, F, kind); } finally { browser.newContext = real; }
  /* sign-in check (Supabase GET /auth/v1/user), the plan viewer's pdf.js from the site root, web fonts */
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => {
    const rq = r.request(), t = String(rq.headers().authorization || '').replace(/^Bearer\s+/i, ''), e = W.TOK[t];
    if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' });
    if (rq.method() === 'PUT') { const b = JSON.parse(rq.postData() || '{}'); if (b.password) W.ACC[e].pw = b.password; }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: W.ACC[e].id, email: e }) });
  });
  await ctx.route(u => { const x = new URL(u); return x.host === 'bids.test' && /^\/planbuilder\/(vendor|js)\//.test(x.pathname); }, r => { const f = path.join(BUILD, decodeURIComponent(new URL(r.request().url()).pathname).slice(1)); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: /\.m?js$/.test(f) ? 'text/javascript' : undefined }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('gc_lang', 'en'); } catch (e) {} });
  return ctx;
};
const isLocal = u => u.host === 'bids.test' || u.host === 'sb.test';
const isPortalPage = u => u.host === 'bids.test' && !/\.(pdf|jpe?g|png)$/i.test(u.pathname);
const isAway = href => { try { return new URL(href).host !== 'bids.test'; } catch (e) { return false; } };
const fnHost = u => /sb\.test\/(rest|storage)/.test(u);
const signedOut = async pg => !!(await pg.waitForSelector('input[type=email]', { timeout: 15000 }).catch(() => null));
const signedIn = pg => pg.waitForFunction(() => !document.querySelector('input[type=password]') && document.body.innerText.length > 80, null, { timeout: 45000 }).then(() => true, () => false);
async function login(pg, email, pw){
  await pg.goto('https://bids.test/', { waitUntil: 'domcontentloaded' }).catch(() => {});
  if (!email) { await pg.evaluate(() => { try { Object.keys(localStorage).filter(k => k !== 'gc_lang').forEach(k => localStorage.removeItem(k)); sessionStorage.clear(); } catch (e) {} }).catch(() => {}); await pg.goto('https://bids.test/?r=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {}); return !!(await pg.waitForSelector('input[type=email]', { timeout: 45000 }).catch(() => null)); }
  const which = await pg.waitForSelector('input[type=email], h3', { timeout: 45000 }).then(h => h.evaluate(e => e.tagName)).catch(() => '');
  if (which === 'H3') return true;   /* still signed in (the bid site keeps its sign-in) */
  await W.bidsLogin(pg, email, pw);
  return signedIn(pg);
}
const SKIP = [
  { match: /^(Fit|Ajustar)$/, why: 'the plan opens already fitted, so Fit changes nothing there; the flow "plan viewer" zooms in first and then proves Fit' },
];

const runs = [];
for (const kind of DEVS) {
  await seed();
  console.log('\n═══ bid site · ' + kind + ' ═══');
  const rows = [];
  /* 1. the sign-in page, nobody signed in */
  rows.push(...(await C.crawl({ site: 'bidsite', kind, user: 'signin', label: 'the bid site sign-in page', startName: 'Sign-in', newContext, isLocal, isPortalPage, isAway, fnHost, signedOut, skip: SKIP, budget: 700,
    okError: n => n.st === 400 || n.st === 401 || n.st === 404 || n.st === 422 || n.st === 429, start: pg => login(pg) })).map(r => Object.assign(r, { screen: 'Sign-in: ' + r.screen })));
  await seed();
  /* 2. sign in as the made-up bidder (one context for the crawl: the bid site keeps the sign-in in the browser) */
  const ctxS = await newContext(kind);
  { const pg = await ctxS.newPage();
    const step = C.flowRunner({ site: 'bidsite', user: 'bidder', kind, pg, rows, isLocal, okStatus: (u, st) => u.host === 'sb.test' && st === 401 });
    await pg.goto('https://bids.test/', { waitUntil: 'domcontentloaded' });
    await step('sign in', 'e-mail + password → Log In → the jobs to bid', async () => {
      await W.bidsLogin(pg, SUB.email, SUB.pw);
      if (!(await pg.waitForSelector('h3:has-text("' + JOBT + '")', { timeout: 45000 }).catch(() => null))) throw new Error('the job list did not show: ' + (await pg.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200))));
      return 'the job list: "' + JOBT + '"'; });
    await pg.close(); }
  /* 3. every screen, every control (the crawl's contexts share the sign-in through the storage state) */
  const state = await ctxS.storageState(); await ctxS.close();
  const crawlCtx = async k => { const real = browser.newContext.bind(browser); browser.newContext = opts => real(Object.assign({}, opts, { storageState: state })); try { return await newContext(k); } finally { browser.newContext = real; } };
  rows.push(...await C.crawl({ site: 'bidsite', kind, user: 'bidder', label: 'the bid site', startName: 'Jobs', newContext: crawlCtx, isLocal, isPortalPage, isAway, fnHost, signedOut, skip: SKIP,
    okError: (n, c) => /log ?out|sign ?out/i.test(c.label) && n.st === 401, start: pg => login(pg, SUB.email, SUB.pw) }));
  /* 4. send with good input */
  { const ctx = await newContext(kind), pg = await ctx.newPage();
    const step = C.flowRunner({ site: 'bidsite', user: 'bidder', kind, pg, rows, isLocal, okStatus: (u, st) => u.host === 'sb.test' && st === 401 });
    const openJob = async () => { await pg.goto('https://bids.test/', { waitUntil: 'domcontentloaded' }); await pg.waitForSelector('h3:has-text("' + JOBT + '")', { timeout: 45000 }); await pg.click('h3:has-text("' + JOBT + '")'); await pg.waitForSelector('text=Plans & Documents', { timeout: 25000 }); await C.sleep(800); };
    if (await step('sign in again', 'e-mail + password → Log In', async () => (await login(pg, SUB.email, SUB.pw)) && 'signed in')) {
      await step('question', 'the job → a question → Send → saved for GrayCo + shown', async () => {
        await openJob(); const q = 'Crawl check: is the corridor ceiling ACT or board? (' + kind + ')';
        await pg.fill('[data-q="ask"]', q); await pg.click('[data-q="send"]');
        const row = await C.until(() => W.rowsOf('questions').find(r => r.data.userId === SUB.id && r.data.body === q), 30000);
        if (!row) throw new Error('the question did not reach the server');
        const shown = await C.until(() => pg.evaluate(t => document.body.innerText.includes(t), q), 10000);
        return 'subportal → questions row' + (shown ? '; shown on the job' : '; (not echoed on the page)'); });
      await step('bid', 'the job → the bid: amount + scope + a PDF → Submit → the bid on the server + "submitted"', async () => {
        await openJob(); const BC = pg.locator('[data-bid-form="1"]'); await BC.scrollIntoViewIfNeeded();
        await BC.locator('[data-bid-amount]').fill('38,400');
        await BC.locator('[data-bid-scope]').fill('All drywall per A-101, level 4 (crawl check)');
        if (await BC.locator('[data-bid-inclusions]').count()) await BC.locator('[data-bid-inclusions]').fill('Hang, tape, finish');
        if (await BC.locator('[data-bid-exclusions]').count()) await BC.locator('[data-bid-exclusions]').fill('Paint, permits');
        await BC.locator('input[type=file]').first().setInputFiles(C.TESTFILES.bid.path); await C.sleep(400);
        await BC.locator('[data-bid-submit]').click();
        const mine = () => W.rowsOf('bids').map(r => r.data).find(b => b.userId === SUB.id && b.jobId === 'j_pt1' && b.amount === 38400);
        const b = await C.until(mine, 40000); if (!b) throw new Error('no bid on the server — the page: ' + (await pg.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(-240))));
        const said = await C.until(async () => { const t = await pg.evaluate(() => { const e = document.querySelector('[data-bid-submitted]'); return e ? e.innerText : ''; }); return /38,400/.test(t) && t; }, 15000);
        if (!said) throw new Error('the page does not say the bid was submitted');
        return 'subportal bid → $' + b.amount + ', ' + (b.docs || []).length + ' PDF · the page: "' + said.replace(/\s+/g, ' ').slice(0, 60) + '"'; });
      await step('plan viewer', 'the job → 📐 Open & measure → + + zooms in past the screen → Fit puts the whole sheet back on the screen', async () => {
        await openJob(); await pg.click('button:has-text("Measure & mark up")'); await pg.waitForSelector('[data-pm-zoomin]', { timeout: 30000 });
        const box = () => pg.evaluate(() => { const c = document.querySelector('.gcpm-stage'); if (!c || !(c.getBoundingClientRect().width > 50)) return null; const r = c.getBoundingClientRect(); return Math.round(r.width); });
        const w0 = await C.until(box, 30000); if (!w0) throw new Error('no plan sheet on the screen');
        await pg.click('[data-pm-zoomin]'); await C.sleep(300); await pg.click('[data-pm-zoomin]'); const w1 = await C.until(async () => { const w = await box(); return w > w0 * 1.6 && w; }, 8000);   /* twice: bigger than the screen */
        if (!w1) throw new Error('+ did not zoom in (' + w0 + ' px wide)');
        await pg.click('[data-pm-fit]'); const vw = await pg.evaluate(() => Math.round(document.querySelector('[data-pm-viewport]').getBoundingClientRect().width) + 2); const w2 = await C.until(async () => { const w = await box(); return w < w1 * 0.9 && w <= vw && w; }, 8000);   /* the whole sheet back inside the screen */
        if (!w2) throw new Error('Fit did not put the sheet back on the screen (' + (await box()) + ' px wide, screen ' + vw + ', zoomed ' + w1 + ')');
        return 'sheet ' + w0 + ' px → + ' + w1 + ' px → Fit ' + w2 + ' px'; });
      await step('papers', 'My Documents → Upload Document → a W-9 PDF → Save → "Document saved." + on their papers', async () => {
        await pg.goto('https://bids.test/', { waitUntil: 'domcontentloaded' }); await signedIn(pg);
        let tabs = await pg.$$('button[role=tab]:has-text("My Documents")'); if (!tabs.length) tabs = await pg.$$('button[role=tab]:has-text("Profile")');   /* the newer bid site: 📢 Bids · 🧰 My jobs · 👤 Profile (papers inside) */
        if (!tabs.length) throw new Error('no My Documents / Profile tab'); await tabs[tabs.length - 1].click();
        const up = await pg.waitForSelector('button:has-text("Upload Document")', { timeout: 15000 }); await up.click();
        await pg.waitForSelector('input[type=file]', { state: 'attached', timeout: 15000 }); await pg.setInputFiles('input[type=file]', C.TESTFILES.paper.path); await C.sleep(600);
        const sv = await pg.$$('button:has-text("Save")'); await sv[sv.length - 1].click();
        await pg.waitForFunction(() => /Document saved/.test(document.body.innerText), null, { timeout: 20000 });
        const items = ((W.rowData('subdocs/' + SUB.id) || {}).items || []);
        if (!items.some(d => d.fileName === C.TESTFILES.paper.name)) throw new Error('not on their papers: ' + items.map(d => d.type + ':' + (d.fileName || '')).join(', '));
        return '"Document saved." · on their papers (' + items.length + ')'; });
    }
    await ctx.close(); }
  runs.push({ user: 'bidder', label: 'bid site', kind, rows });
}
await browser.close().catch(() => {});
const fails = C.report('bidsite', runs);
process.exit(fails ? 1 : 0);
