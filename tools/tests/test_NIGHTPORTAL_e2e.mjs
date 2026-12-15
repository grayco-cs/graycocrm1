// test_NIGHTPORTAL_e2e.mjs [build-dir] [shot-dir] — patch NIGHTPORTAL (owner 12/15: "This needs to test everything in the bid portal tonight
// if it works if it doesn't it has to be fixed before the morning"). One walkthrough of the bid site the way people use it, click by click:
//   STAFF (desktop): sign in → the job → invite a sub by e-mail → 📎 post an addendum
//   SUB (390 px phone, touch): the invite link → Request Access (papers at sign-up) → signed in → stays signed in after a reload → the job list
//     → the job page: plans (uploaded PDF + Drive file link that is still "request access" + Drive folder), the addendum, ⬇ scopes → 📄 Open a plan
//     (in-page viewer) → 📐 Measure (the takeoff viewer) → a question → the bid (amount, scope, a PDF) → submitted → ✎ change it → still there
//     after a reload → no sideways scroll at 390 px
//   SELF SIGN-UP (phone): Request Access → the texted code → waiting for GrayCo → staff ✅ Approve on Pending Approvals → the sub signs in, sees jobs
//   STAFF: Bids received shows the bid (amount, the PDF), the sub's question; 💬 a note to the sub → the sub's 🔔 → the sub replies
//   A second sub never sees the first's bid. Everywhere: no page errors, no blocking dialogs, no 5xx from our functions, no unexpected 4xx.
// Offline: the REAL netlify functions (subportal.js, bid-hub.js) on qaa_world's in-memory Supabase; the BUILT bid site. Made-up people,
// companies, jobs and amounts only; e-mail and texts are captured — nothing leaves this computer.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const MAIL = [], SMS = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) { const p = {}; new URLSearchParams(String(init.body)).forEach((v, k) => { p[k] = v; }); SMS.push(p); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' + SMS.length, status: 'queued' }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test', TWILIO_ACCOUNT_SID: 'AC_test_sid', TWILIO_AUTH_TOKEN: 'test-twilio-token', TWILIO_FROM: '+19015550100' });
delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const mailTo = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

/* ── a real one-sheet plan PDF (pdf-lib), so the viewer renders it ── */
const PL = require(path.join(BUILD, 'vendor/pdf-lib-1.17.1.min.js'));
async function realPdf(label){ const d = await PL.PDFDocument.create(); const p = d.addPage([2592, 1728]); const f = await d.embedFont(PL.StandardFonts.Helvetica);
  p.drawText(label, { x: 80, y: 1600, size: 48, font: f }); p.drawText('SCALE: 1/4" = 1\'-0"', { x: 80, y: 80, size: 28, font: f });
  p.drawRectangle({ x: 400, y: 400, width: 720, height: 360, borderWidth: 4, borderColor: PL.rgb(0, 0, 0) }); return Buffer.from(await d.save()); }

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('subs', []); W.H.cset('vendors', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const PLAN = await realPdf('A-101 FLOOR PLAN');
STORE.set('subportal-files/staff/np/a101.pdf', PLAN);
const J = 'j_night_demo', DRIVE_FILE = 'https://drive.google.com/file/d/1DemoRestrictedPlanSet/view?usp=sharing', DRIVE_DIR = 'https://drive.google.com/drive/folders/demo-night-folder';
putRow('jobs', J, { id: J, title: 'Night Owl Clinic - Interior', address: '7 Owl Way, Demo TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(6), bidDueTime: '14:00', grayCoRole: 'sub',
  tradesSought: 'Drywall, Painting', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(30), postedBy: OWN, createdAt: ago(30),
  scope: 'Drywall: hang, tape and finish all new partitions per A-101, level 4 at the lobby.',
  plans: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', size: PLAN.length, category: 'Plans' }],
  plansLinks: [{ id: 'lk1', url: DRIVE_FILE, label: 'Full plan set (Drive file)', driveCheck: { state: 'restricted', at: ago(1) } }, { id: 'lk2', url: DRIVE_DIR, label: 'Specs folder (Drive)' }] }, { job_id: J });
putRow('jobs', 'j_night_links', { id: 'j_night_links', title: 'Barn Owl Office - Links Only', address: '9 Owl Way, Demo TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), grayCoRole: 'sub',
  tradesSought: 'Drywall', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(20), postedBy: OWN, createdAt: ago(20), scope: 'Drywall: all partitions per the Drive set.', plans: [],
  plansLinks: [{ id: 'lk9', url: DRIVE_DIR, label: 'Plan set (Drive)' }] }, { job_id: 'j_night_links' });
putRow('plans', J, { items: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/np/a101.pdf', category: 'Plans' }] }, { job_id: J });

const PW = require(path.join('/opt/node22/lib/node_modules', 'playwright'));
const errs = [], dialogs = [], bad = [];
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const body = p => p.evaluate(() => document.body.innerText);
let expect4xx = 0;
async function newPage(ctx, url, tag){
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs.push(tag + ': ' + d.message()); d.dismiss().catch(() => {}); });
  p.on('response', async r => { try { const u = new URL(r.url()); if (/^\/\.netlify\/functions\//.test(u.pathname) && r.status() >= 400) { let a = ''; try { a = JSON.parse(r.request().postData() || '{}').action || ''; } catch (e) {} bad.push(tag + ' ' + u.pathname.split('/').pop() + ':' + a + ' ' + r.status()); } } catch (e) {} });
  if (url) await p.goto(url);
  return p;
}
async function authRoutes(ctx){
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => {
    const rq = r.request(), t = String(rq.headers().authorization || '').replace(/^Bearer\s+/i, ''), e = TOK[t];
    if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' });
    if (rq.method() === 'PUT') { const b = JSON.parse(rq.postData() || '{}'); if (b.password) ACC[e].pw = b.password; }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: ACC[e].id, email: e }) });
  });
  /* the plan viewer's pdf.js comes from the site root on bids.grayco-cs.com (netlify.toml /planbuilder/vendor/*) */
  await ctx.route(u => { const x = new URL(u); return x.host === 'bids.test' && /^\/planbuilder\/(vendor|js)\//.test(x.pathname); }, r => { const f = path.join(BUILD, decodeURIComponent(new URL(r.request().url()).pathname).slice(1)); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: /\.m?js$/.test(f) ? 'text/javascript' : undefined }) : r.fulfill({ status: 404, body: '' }); });
}
async function mkCtx(browser, kind){ const ctx = await W.bidsCtx(browser, BUILD, F, kind); await authRoutes(ctx); return ctx; }
const bidCard = P => P.locator('[data-bid-form="1"]');
async function openJob(P, title){ await P.waitForSelector('h3:has-text("' + title + '")', { timeout: 30000 }); await P.click('h3:has-text("' + title + '")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 }); }
const C = await PW.chromium.launch();
const SUB = { email: 'nina@demonightdrywall.test', company: 'Night Drywall LLC', name: 'Nina Nails', phone: '9015550177', pw: 'Night-Pass-1' };
let P = null, A = null;

/* ═══ 1. STAFF (desktop): sign in → the job → invite → addendum ═══ */
try {
  A = await newPage(await mkCtx(C, 'desktop'), 'https://bids.test/', 'staff');
  await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  ok('S1 staff signs in to the bid site → the job list shows the posted job', !!(await A.waitForSelector('h3:has-text("Night Owl Clinic")', { timeout: 30000 }).catch(() => null)));
  await openJob(A, 'Night Owl Clinic');
  await A.waitForSelector('[data-invite-email]', { timeout: 15000 });
  await A.fill('[data-invite-email]', SUB.email); await A.click('[data-invite-send]');
  const im = await until(() => mailTo(SUB.email).find(m => /invite=[a-f0-9]{32}/.test(m.html || '')));
  ok('S2 ✉ Invite by e-mail → the sub gets "invited you to bid" with the sign-up link for THIS job, From bids@', !!im && /invited you to bid/i.test(im.subject) && new RegExp('job=' + J).test(im.html) && /bids@/i.test(String(im.from)), im && { s: im.subject, f: im.from });
  await A.waitForSelector('[data-addpost="open"]', { timeout: 20000 }); await A.click('[data-addpost="open"]');
  await A.fill('[data-addpost="title"]', 'Lobby ceiling'); await A.fill('[data-addpost="text"]', 'Lobby ceiling changes to gypsum board, level 5.');
  await A.click('[data-addpost="send"]');
  ok('S3 📎 Post addendum #1 → published on the job and shown under Addenda', !!(await until(() => ((rowData('jobs/' + J) || {}).addenda || []).some(a => Number(a.num) === 1 && a.publishedAt))) && !!(await A.waitForSelector('[data-addendum="1"]', { timeout: 15000 }).catch(() => null)), (rowData('jobs/' + J) || {}).addenda);
} catch (e) { ok('S staff run', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ 2. SUB on a 390 px phone ═══ */
try {
  const im = mailTo(SUB.email).find(m => /invite=[a-f0-9]{32}/.test(m.html || '')) || {};
  const link = ((/href="(https:\/\/bids\.test\/\?invite=[^"]+)"/.exec(im.html || '') || [])[1] || '').replace(/&amp;/g, '&');
  const ctx = await mkCtx(C, 'phone');
  P = await newPage(ctx, link, 'sub-phone');
  await P.waitForSelector('[data-su="company"]', { timeout: 20000 });
  await until(async () => (await P.inputValue('[data-su="email"]')) === SUB.email, 8000);
  ok('P1 the invite link opens Request Access, the job named, the e-mail filled in', /Night Owl Clinic/i.test(await body(P)) && (await P.inputValue('[data-su="email"]')) === SUB.email);
  await P.fill('[data-su="company"]', SUB.company); await P.fill('[data-su="name"]', SUB.name); await P.fill('[data-su="phone"]', SUB.phone);
  await P.fill('[data-su="city"]', 'Memphis'); await P.fill('[data-su="state"]', 'TN');
  await P.click('[data-su-trade="Drywall"]'); await P.fill('[data-su="pw"]', SUB.pw);
  if (await P.$('[data-su-area="shelby"]')) await P.click('[data-su-area="shelby"]');
  if (await P.$('[data-sp-desc]')) await P.fill('[data-sp-desc]', 'We are a made-up demo drywall company for this walkthrough, commercial interiors around Memphis.');
  await P.check('[data-pp="w9_upload"]'); await P.setInputFiles('[data-pp="w9"]', { name: 'w9.pdf', mimeType: 'application/pdf', buffer: W.PDF('W9') });
  await P.check('[data-pp="gl_upload"]'); await P.setInputFiles('[data-pp="gl"]', { name: 'gl-coi.pdf', mimeType: 'application/pdf', buffer: W.PDF('GL') }); await P.fill('[data-pp="gle"]', DAY(300));
  await P.check('[data-pp="wc_upload"]'); await P.setInputFiles('[data-pp="wc"]', { name: 'wc-coi.pdf', mimeType: 'application/pdf', buffer: W.PDF('WC') }); await P.fill('[data-pp="wce"]', DAY(300));
  await P.click('button:has-text("Request Access") >> nth=-1');
  const prof = () => (rowsOf('users').find(r => r.data.email === SUB.email) || {}).data;
  ok('P2 signed up from the invite: approved (the invite proves the mailbox), the invite used', !!(await until(() => prof() && prof().approved === true)) && rowsOf('invites').some(r => r.email === SUB.email && r.data.usedAt), prof());
  SUB.id = prof() && prof().id;
  ok('P3 signed straight in: the job list shows the job', !!(await P.waitForSelector('h3:has-text("Night Owl Clinic")', { timeout: 30000 }).catch(() => null)));
  await P.goto('https://bids.test/');
  ok('P4 stays signed in after the page is opened again (no sign-in screen)', !!(await P.waitForSelector('h3:has-text("Night Owl Clinic")', { timeout: 30000 }).catch(() => null)) && !(await P.$('input[type=password]')));
  await openJob(P, 'Night Owl Clinic');
  await sleep(1200);
  const pg = await body(P);
  ok('P5 the job page: the plan PDF, the Drive file link AND the Drive folder (the restricted one is still shown to the sub, no error page)', /A-101 Floor Plan\.pdf/.test(pg) && (await P.$$('[data-planlink]')).length >= 2 && !/Something went wrong|Application error/i.test(pg), (await P.$$eval('[data-planlink]', l => l.map(e => e.innerText))).slice(0, 3));
  const hrefs = await P.$$eval('[data-planlink] a', l => l.map(a => [a.getAttribute('href'), a.getAttribute('target')]));
  ok('P6 the Drive links open in a new tab (the real Drive address)', hrefs.some(h => h[0] === DRIVE_FILE && h[1] === '_blank') && hrefs.some(h => h[0] === DRIVE_DIR), hrefs);
  ok('P7 Addendum #1 is shown to the sub', !!(await P.$('[data-addendum="1"]')) && /Lobby ceiling/.test(await text(P, '[data-addendum="1"]')));
  ok('P8 the scope of work is on the job', /hang, tape and finish/i.test(pg));
  const sdl = await until(() => P.$('[data-scopedl-btn="' + J + '"]'), 10000);
  if (sdl) { await sdl.click(); ok('P9 ⬇ Scopes: the scope download panel opens (PDF of the scope)', !!(await P.waitForSelector('[data-scopedl-pdf]', { timeout: 10000 }).catch(() => null))); await P.keyboard.press('Escape').catch(() => {}); await P.evaluate(() => { const x = document.querySelector('[data-scopedl] [data-scopedl-x], [data-scopedl] button[aria-label="Close"]'); if (x) x.click(); }); }
  else ok('P9 ⬇ Scopes button on the job page', false, 'no [data-scopedl-btn]');
  /* a job with only a Drive link (no uploaded plan file) still has ⬇ Scopes */
  await P.goto('https://bids.test/'); await openJob(P, 'Barn Owl Office');
  ok('P9b a Drive-links-only job: the link and the ⬇ Scopes button are there', !!(await P.$('[data-planlink]')) && !!(await until(() => P.$('[data-scopedl-btn="j_night_links"]'), 10000)));
  await P.goto('https://bids.test/'); await openJob(P, 'Night Owl Clinic'); await sleep(1200);
  /* 📄 Open the plan (phone: the in-page viewer) */
  const pop0 = ctx.__popups.length;
  await P.click('[data-plan-open="0"]');
  const opened = await until(async () => ctx.__popups.length > pop0 || await P.$('iframe[src^="blob:"], canvas, [data-pv], [role=dialog]'), 15000);
  ok('P10 📄 Open the plan → it opens (viewer or a new tab), the open is logged', !!opened && !!(await until(() => rowsOf('activity').some(r => r.data.userId === SUB.id && /download|view|open/.test(r.data.kind) && r.data.planName === 'A-101 Floor Plan.pdf'))), rowsOf('activity').map(r => r.data.kind + ':' + (r.data.planName || '')));
  await P.keyboard.press('Escape').catch(() => {});
  await P.goto('https://bids.test/'); await openJob(P, 'Night Owl Clinic'); await sleep(1500);
  /* 📐 Measure (the takeoff viewer) */
  const mb = await until(() => P.$('[data-plan-measure="0"]'), 10000);
  if (mb) {
    await mb.click();
    ok('P11 📐 Measure → the takeoff viewer opens with its tools on the phone', !!(await P.waitForSelector('[data-pm-tool="line"], [data-pm-tool="scale"]', { timeout: 30000 }).catch(() => null)));
    const w = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
    ok('P12 the viewer fits the 390 px phone', w.sw <= w.w + 1, w);
    if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'nightportal_measure_phone.png') });
    await P.goto('https://bids.test/'); await openJob(P, 'Night Owl Clinic'); await sleep(800);
  } else ok('P11 📐 Measure button on the plan', false, 'none');
  /* a question */
  await P.fill('[data-q="ask"]', 'Is the corridor ceiling ACT or board?'); await P.click('[data-q="send"]');
  ok('P13 a question to GrayCo is saved (private)', !!(await until(() => rowsOf('questions').some(r => r.data.userId === SUB.id && /corridor ceiling/.test(r.data.body)))));
  /* the bid */
  const BC = bidCard(P); await BC.scrollIntoViewIfNeeded();
  await BC.locator('[data-bid-amount]').fill('38,400');
  await BC.locator('[data-bid-scope]').fill('All drywall per A-101 and Addendum #1, level 4 / lobby level 5');
  if (await BC.locator('[data-bid-inclusions]').count()) await BC.locator('[data-bid-inclusions]').fill('Hang, tape, finish');
  if (await BC.locator('[data-bid-exclusions]').count()) await BC.locator('[data-bid-exclusions]').fill('Paint, permits');
  await BC.locator('input[type=file]').first().setInputFiles({ name: 'night-drywall-bid.pdf', mimeType: 'application/pdf', buffer: W.PDF('bid') });
  await sleep(300);
  await BC.locator('[data-bid-submit]').click();
  const mine = () => rowsOf('bids').map(r => r.data).find(b => b.userId === SUB.id && b.jobId === J);
  ok('P14 the bid is on the server: $38,400, the scope, the PDF in their own folder', !!(await until(() => mine() && mine().amount === 38400 && /Addendum #1/.test(mine().scope) && (mine().docs || []).length === 1 && /^u\//.test(mine().docs[0].fileRef || ''))), mine());
  ok('P15 the page says "$38,400 submitted"', !!(await until(async () => (await text(P, '[data-bid-submitted]')).includes('$38,400 submitted'))), await text(P, '[data-bid-form="1"]'));
  await bidCard(P).locator('[data-bid-amount]').fill('37,950'); await bidCard(P).locator('[data-bid-submit]').click();
  ok('P16 ✎ change the bid → $37,950 saved, the scope + PDF kept, still one bid', !!(await until(() => mine() && mine().amount === 37950 && (mine().docs || []).length === 1)) && rowsOf('bids').filter(r => r.data.userId === SUB.id).length === 1, mine());
  await P.reload(); await openJob(P, 'Night Owl Clinic');
  ok('P17 after a reload the bid still shows "$37,950 submitted"', !!(await until(async () => (await text(P, '[data-bid-submitted]')).includes('$37,950 submitted'))));
  const w = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
  ok('P18 the job page fits the 390 px phone (no sideways scroll)', w.sw <= w.w + 1, w);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'nightportal_job_phone.png'), fullPage: true });
} catch (e) { ok('P sub run', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ 3. a self sign-up waits for GrayCo; staff approves; the sub signs in ═══ */
const SELF = { email: 'sam@demoselfpaint.test', pw: 'Self-Pass-11' };
try {
  const S = await newPage(await mkCtx(C, 'phone'), 'https://bids.test/', 'self-phone');
  await S.waitForSelector('button[role=tab]', { timeout: 20000 });
  await S.click('button[role=tab]:has-text("Request Access")');
  await S.fill('[data-su="company"]', 'Self Paint Demo Co'); await S.fill('[data-su="name"]', 'Sam Roller'); await S.fill('[data-su="email"]', SELF.email); await S.fill('[data-su="phone"]', '9015550188');
  await S.fill('[data-su="city"]', 'Bartlett'); await S.fill('[data-su="state"]', 'TN'); await S.click('[data-su-trade="Paint"]').catch(async () => { await S.fill('[data-su="tradeOther"]', 'Painting'); });
  await S.fill('[data-su="pw"]', SELF.pw); if (await S.$('[data-su-area="shelby"]')) await S.click('[data-su-area="shelby"]');
  if (await S.$('[data-sp-desc]')) await S.fill('[data-sp-desc]', 'We are a made-up demo painting company for this walkthrough, commercial interiors around Memphis.');
  await S.click('button:has-text("Request Access") >> nth=-1');
  await S.waitForSelector('#sv-code', { timeout: 20000 });
  const sms = await until(() => SMS.find(x => /5550188/.test(x.To) && /\d{6}/.test(x.Body)));
  ok('X1 self sign-up: a 6-digit code is texted and a confirm e-mail sent', !!sms && mailTo(SELF.email).some(m => /onfirm/.test(m.subject)), { sms: SMS.map(x => x.Body).slice(-2), m: MAIL.slice(-2).map(m => m.subject) });
  await S.fill('#sv-code', /(\d{6})/.exec((sms || {}).Body || '000000')[1]); await S.click('[data-sv-confirm]');
  const sp = () => (rowsOf('users').find(r => r.data.email === SELF.email) || {}).data;
  ok('X2 confirmed; the account waits for GrayCo\'s approval and the page says so', !!(await until(() => sp() && sp().emailVerifiedAt && sp().approved === false)) && !!(await until(async () => /pending|waiting|review/i.test(await body(S)))), sp());
  /* staff approves on Pending Approvals */
  await A.goto('https://bids.test/');
  const pb = A.locator('button:has-text("Pending Approvals")').first(); await pb.waitFor({ timeout: 30000 }); await pb.click();
  await A.waitForSelector('text=Self Paint Demo Co', { timeout: 20000 });
  const card = A.locator('[data-sad-docs="' + sp().id + '"]');
  const btn = (await card.count()) ? A.locator('xpath=//*[@data-sad-docs="' + sp().id + '"]/ancestor::*[.//button[contains(., "Approve")]][1]//button[contains(., "Approve")]').first() : A.locator('button:has-text("Approve")').first();
  await btn.click();
  ok('X3 staff ✅ Approve on Pending Approvals → approved on the server, the sub e-mailed', !!(await until(() => sp().approved === true)) && !!(await until(() => mailTo(SELF.email).some(m => /approved|welcome|access/i.test(m.subject + ' ' + (m.html || ''))))), { p: sp(), m: mailTo(SELF.email).map(m => m.subject) });
  await S.goto('https://bids.test/');
  ok('X4 the approved sub opens the bid site → the job list (the posted job)', !!(await S.waitForSelector('h3:has-text("Night Owl Clinic")', { timeout: 30000 }).catch(() => null)));
  const lb = (await call(tokOf(SELF.email), { action: 'load', keys: ['bids'] })).b.data || {};
  ok('X5 the second sub never gets the first sub\'s bid (server) and the page never shows it', !(lb.bids || []).some(b => b.userId === SUB.id) && !/Night Drywall|37,950|38,400/.test(await body(S)), (lb.bids || []).map(b => b.userId));
  await S.close();
} catch (e) { ok('X self sign-up run', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ 4. STAFF sees the bid; a note to the sub; the sub replies ═══ */
try {
  await A.goto('https://bids.test/'); await openJob(A, 'Night Owl Clinic');
  const b = rowsOf('bids').map(r => r.data).find(x => x.userId === SUB.id) || {};
  await A.waitForSelector('[data-bid-row="' + b.id + '"]', { timeout: 20000 }).catch(() => {});
  await A.click('[data-bid-row="' + b.id + '"]').catch(() => {}); await sleep(500);
  const row = await text(A, '[data-bid-row="' + b.id + '"]');
  ok('T1 staff: Bids received shows the bid — company, $37,950, the PDF', /Night Drywall LLC/.test(row) && /37,950/.test(row) && /night-drywall-bid\.pdf/.test(row), row.slice(0, 400));
  ok('T2 staff sees the sub\'s question on the job', /corridor ceiling/.test(await body(A)));
  const ob = await until(() => A.$('[data-bn-open="' + b.id + '"]'), 10000);
  if (ob) {
    await ob.click(); await A.fill('[data-bn-text="' + b.id + '"]', 'Please confirm the lobby is level 5.'); await A.click('[data-bn-send="' + b.id + '"]');
    /* SUBQUIET (owner): a bid note to a sub WITH an account is a portal notice (🔔), the e-mail only when urgent */
    ok('T3 💬 a note to the sub from the bid card → saved on the bid + the sub\'s 🔔 notice ("GrayCo asked about your bid")', !!(await until(() => JSON.stringify(rowData('bids/' + b.id) || {}).includes('lobby is level 5'))) && !!(await until(() => rowsOf('duenotes').some(r => r.data.userId === SUB.id && /asked about your bid/.test(r.data.title)))), rowsOf('duenotes').map(r => r.data.title));
    await P.goto('https://bids.test/');
    const bell = await until(() => P.$('[data-bn-bell]'), 20000);
    if (bell) await bell.click(); else await openJob(P, 'Night Owl Clinic');
    const rk = await until(() => P.evaluate(() => { const e = document.querySelector('[data-bn-reply-text]'); return e && e.getAttribute('data-bn-reply-text'); }), 20000);
    ok('T4 the sub sees GrayCo\'s note (🔔 / the banner on the job)', !!rk && /lobby is level 5/.test(await body(P)));
    if (rk) { await P.fill('[data-bn-reply-text="' + rk + '"]', 'Yes, level 5 at the lobby is included.'); await P.click('[data-bn-reply="' + rk + '"]');
      ok('T5 the sub replies → the reply is on the bid for staff', !!(await until(() => JSON.stringify(rowData('bids/' + b.id) || {}).includes('level 5 at the lobby is included')))); }
  } else ok('T3 💬 note button on the bid card', false, 'none');
  if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'nightportal_staff.png'), fullPage: true });
} catch (e) { ok('T staff bids run', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ 5. the server's front door ═══ */
try {
  const un = await call('', { action: 'load', keys: ['jobs'] });
  ok('Z0 no sign-in → 401 "Please sign in"', un.code === 401 && /sign in/i.test(un.b.error || ''), un);
} catch (e) { ok('Z0 run', false, String(e)); }

ok('Z1 no page errors anywhere', errs.length === 0, errs);
ok('Z2 no blocking dialogs (alert / confirm / prompt) anywhere', dialogs.length === 0, dialogs);
ok('Z3 no 4xx / 5xx answers from our functions during the walkthrough', bad.length === expect4xx, bad);
await C.close();
const n = R.filter(Boolean).length; console.log('\nNIGHTPORTAL_e2e ' + n + '/' + R.length + ' passed'); process.exit(n === R.length ? 0 : 1);
