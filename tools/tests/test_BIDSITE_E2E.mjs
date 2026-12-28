// test_BIDSITE_E2E.mjs <build-dir> [shot-dir] — patch BIDSITEOK (owner 12/3: "i cant find any bids in belltower, is the portal working, some subs
// say it doesnt work, there needs to be extensive tests on if it works or not"). The whole bid site, end to end, the way a sub and GrayCo use it.
// Offline: the REAL netlify functions (subportal.js, bid-hub.js) on qaa_world's in-memory Supabase; the BUILT bid site (subportal/) in
// desktop Chromium, an iPhone-sized touch profile (iPhone user agent) and WebKit when Playwright's webkit is installed (never installed here);
// the CRM (offline harness) for 📨 Bids / 🏆 Award. Made-up people, companies, jobs and amounts only; e-mail and texts are captured — nothing
// leaves this computer. Every step is asserted; any page error or blocking dialog anywhere fails the run.
//   A. a Belltower-like commercial job (private, invite-only, the bid due date 8 days ago at 2 PM = late bids, like the live one), plans:
//      a PDF, specs, a ZIP, a Google Drive link; a second job past due with ⏸ Close bidding (the lock)
//   B. per profile: GrayCo invites the sub by e-mail → the link → sign up (papers uploaded at sign-up) → signed in → Log Out → password →
//      Forgot password → the reset e-mail → new password → sign in → the job → PDF / ZIP / Drive → a question → the bid (amount typed like
//      "48,250" or "$12,500.00", scope, inclusions / exclusions, a PDF) → "submitted" → edit (scope kept) → still submitted after a reload
//   C. a sub with NO papers: the bid form says why before they type, Submit is refused with the reason and nothing typed is lost; papers in
//      My Documents → the bid goes
//   D. a self sign-up: confirmed with the texted code; waits for GrayCo's approval
//   E. GrayCo staff on the bid site: Activity cards "✓ Bid $X", Bids received (ranked, late), the questions
//   F. the CRM: 📨 Bids lists the portal bids (compare), 🏆 Award → the estimate line
//   G. the lock: past due + ⏸ Close bidding → the message, no form, the server refuses
//   H. a second sub never sees the first's bid (page + server); a supplier's material quote
//   I. client error reporting (gc_bidsite_errlog: no e-mail / phone / amount, sub id hashed, de-duplicated, capped, rate-limited, staff-only
//      read); an old bundle name still loads the site (no white screen)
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
  if (/\/auth\/v1\/admin\/generate_link$/.test(new URL(u).pathname)) {   /* Supabase's recovery link → back to the bid site signed in (what Supabase does) */
    const b = JSON.parse(init.body || '{}'), e = String(b.email || '').toLowerCase();
    if (!ACC[e]) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}), text: async () => '{}' };
    const t = 'rec-' + crypto.randomBytes(5).toString('hex'); TOK[t] = e;
    const link = String(b.redirect_to || 'https://bids.test/') + '#access_token=' + t + '&refresh_token=r-' + t + '&expires_in=3600&type=recovery';
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ action_link: link }), text: async () => JSON.stringify({ action_link: link }) };
  }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test', TWILIO_ACCOUNT_SID: 'AC_test_sid', TWILIO_AUTH_TOKEN: 'test-twilio-token', TWILIO_FROM: '+19015550100' });
delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
/* patch INVITEMODE: the invite's answer comes back late here on purpose (a slow phone; a busy machine made it land at random) — after Log Out the
   page asks again (?invite= is still in the address); it must never switch the Log In / Forgot password form back to Request Access */
{ const h0 = F.sp.handler; F.sp.handler = async ev => { let a = ''; try { a = JSON.parse(ev.body || '{}').action; } catch (e) {} if (a === 'invite-info') await sleep(300); return h0(ev); }; }
const mailTo = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));
const UA_IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const call = async (tok, body, ip) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'user-agent': UA_IP, 'x-nf-client-connection-ip': ip || ('10.8.' + Math.floor(Math.random() * 200) + '.1') }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
const SET = { tax: 9.75, marginPct: 30, matMult: 1.4286, labMult: 1.4286, subMult: 1.4286, eqMult: 1.4286, mhCharge: 75, mhCost: 44.44, jobState: 'TN', msContractorTax: 3.5 };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('gc_supplier_pos', []); W.H.cset('subs', []);
W.H.cset('gc_automation_pause', { on: true, why: 'data entry (test — like live)' });   /* live has ⏸ data-entry mode ON: sign-up / reset / invite e-mails must still go */
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
W.H.cset('projects', [{ id: 'P1', name: 'Belltower Club', client: 'Demo Hunting Club', address: '1 Bell Ct', status: 'estimating', autoPO: 'T801', pm: 'Demo Owner', subs: [], createdAt: ago(300), updatedAt: ago(48), files: [] }]);
W.H.cset('vendors', []);
W.H.cset('estimates', [{ id: 'E1', name: 'Belltower Club — base bid', gc: 'Demo GC', num: '', estimator: 'Demo Owner', date: DAY(-9), status: 'Draft', pid: 'P1', scope: {}, settings: SET, jobMult: 'mat', ovrMult: 1.5, useOvr: false,
  lines: [{ id: 'H1', desc: 'General conditions', cost: 2000, qty: 1, cat: 'General', type: 'labor', mult: 'type' }], totalCost: 2000, totalCharge: 2857.2, createdAt: ago(200), firstSavedAt: ago(200), savedAt: ago(200), updatedAt: ago(200), versions: [], versionNo: 1 }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const OT = tokOf(OWN);
putRow('users', 'u_sup', { id: 'u_sup', role: 'supplier', approved: true, email: 'tom@demosupply.test', name: 'Tom Lumber', company: 'Demo Supply Co', authUserId: 'auth-sup', emailVerifiedAt: ago(500) }, { user_id: 'u_sup', email: 'tom@demosupply.test' });
ACC['tom@demosupply.test'] = { pw: 'Sup-Pass-1', id: 'auth-sup' };
const PLAN = W.PDF('A-101', 4000), SPEC = W.PDF('Specs', 3000), ZIPF = W.zipOf([{ name: 'E-101 Power.pdf', data: W.PDF('E-101') }]);
STORE.set('subportal-files/staff/bt/a101.pdf', PLAN); STORE.set('subportal-files/staff/bt/specs.pdf', SPEC); STORE.set('subportal-files/staff/bt/elec.zip', ZIPF);
const BT = 'j_belltower_demo';
putRow('jobs', BT, { id: BT, title: 'Belltower Club - Clubhouse', address: '1 Bell Ct, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(-8), bidDueTime: '14:00', grayCoRole: 'sub',
  tradesSought: 'Drywall, Painting, Electrical', pmId: 'st_own', estimatorId: 'st_own', crmProjectId: 'P1', poNumber: 'T801', suppliersCanQuote: true, postedAt: ago(400), postedBy: OWN, createdAt: ago(400),
  plans: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', size: PLAN.length, category: 'Plans' }, { name: 'Project Specs.pdf', type: 'application/pdf', size: SPEC.length, category: 'Specs' }, { name: 'Electrical sheets.zip', type: 'application/zip', size: ZIPF.length, category: 'Plans' }],
  plansLinks: [{ id: 'lk1', url: 'https://drive.google.com/drive/folders/demo-belltower', label: 'Full plan set (Drive)' }] }, { job_id: BT });
putRow('plans', BT, { items: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/bt/a101.pdf', category: 'Plans' }, { name: 'Project Specs.pdf', type: 'application/pdf', fileRef: 'staff/bt/specs.pdf', category: 'Specs' }, { name: 'Electrical sheets.zip', type: 'application/zip', fileRef: 'staff/bt/elec.zip', category: 'Plans' }] }, { job_id: BT });
putRow('jobs', 'J_SUPPLY', { id: 'J_SUPPLY', title: 'Demo Library Reroof', address: '9 Book St, Demo TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(12), tradesSought: 'Roofing', suppliersCanQuote: true, pmId: 'st_own', estimatorId: 'st_own', createdAt: ago(100), postedAt: ago(100), postedBy: OWN }, { job_id: 'J_SUPPLY' });
putRow('jobs', 'J_LOCK', { id: 'J_LOCK', title: 'Lockdown Warehouse Demo', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(-3), biddingClosed: true, tradesSought: 'Drywall, Painting, Electrical', pmId: 'st_own', estimatorId: 'st_own', createdAt: ago(300) }, { job_id: 'J_LOCK' });

const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const errs = []; let dialogs = 0; const failedCalls = [];
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const body = p => p.evaluate(() => document.body.innerText);
async function newPage(ctx, url, tag){
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  p.on('response', r => { try { const u = new URL(r.url()); if (u.pathname === '/.netlify/functions/subportal' && r.status() >= 400) failedCalls.push(tag + ' ' + r.status()); } catch (e) {} });
  if (url) await p.goto(url);
  return p;
}
/* the recovery link signs in with Supabase's GET /auth/v1/user; a new password is PUT there (the shared bidsCtx answers '{}' for both) */
async function authRoutes(ctx){
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => {
    const rq = r.request(), t = String(rq.headers().authorization || '').replace(/^Bearer\s+/i, ''), e = TOK[t];
    if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' });
    if (rq.method() === 'PUT') { const b = JSON.parse(rq.postData() || '{}'); if (b.password) ACC[e].pw = b.password; }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: ACC[e].id, email: e }) });
  });
}
async function mkCtx(browser, kind){
  const ctx = await W.bidsCtx(browser, BUILD, F, kind === 'phone' ? 'phone' : 'desktop', kind === 'phone' ? { userAgent: UA_IP } : {});
  await authRoutes(ctx); return ctx;
}
const bidCard = P => P.locator('[data-bid-form="1"]');
async function openJob(P, title){ await P.waitForSelector('h3:has-text("' + title + '")', { timeout: 30000 }); await P.click('h3:has-text("' + title + '")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 }); }
async function logOut(P){ await P.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Log Out/.test(x.textContent)); if (b) b.click(); }); await P.waitForSelector('input[type=email]', { timeout: 15000 });
  const tab = await P.$('button[role=tab]:has-text("Log In")'); if (tab) { await tab.click(); await P.waitForSelector('button:has-text("Forgot password?")', { timeout: 10000 }).catch(() => {}); } }   /* the page opened from the invite link shows Request Access first */
const bidsOf = uid => rowsOf('bids').map(r => r.data).filter(d => d.userId === uid);

/* ═══ B + C. a sub's whole journey, per profile ═══ */
async function journey(browser, kind, S){
  const L = '[' + S.tag + '] ';
  const ctx = await mkCtx(browser, kind);
  /* GrayCo invites the sub by e-mail (the job's Invite box — the e-mail goes at once, ⏸ data-entry mode or not) */
  const A = await newPage(await mkCtx(browser, 'desktop'), 'https://bids.test/', 'staff-invite');
  await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await A.waitForSelector('[data-jobtab="closed"]', { timeout: 30000 }); await A.click('[data-jobtab="closed"]');
  await openJob(A, 'Belltower Club');
  await A.waitForSelector('[data-invite-email]', { timeout: 15000 });
  await A.fill('[data-invite-email]', S.email); await A.click('[data-invite-send]');
  ok(L + 'B1 GrayCo invites ' + S.email + ' on the job (⏸ data-entry mode ON) → "GrayCo invited you to bid: Belltower Club - Clubhouse" with the sign-up link', !!(await until(() => mailTo(S.email).find(m => /invited you to bid/.test(m.subject) && /invite=[a-f0-9]{32}/.test(m.html)))), MAIL.map(m => m.subject));
  await A.close();
  const im = mailTo(S.email).find(m => /invite=[a-f0-9]{32}/.test(m.html)) || {};
  const link = ((/href="(https:\/\/bids\.test\/\?invite=[^"]+)"/.exec(im.html || '') || [])[1] || '').replace(/&amp;/g, '&');
  ok(L + 'B2 the invite link points at THIS job on the bid site', new RegExp('job=' + BT).test(link), link);
  const P = await newPage(ctx, link, S.tag);
  await P.waitForSelector('[data-su="company"]', { timeout: 20000 });
  await until(async () => (await P.inputValue('[data-su="email"]')) === S.email, 8000);
  ok(L + 'B3 the link opens Request Access with the job named and the e-mail filled in', /Belltower Club/i.test(await body(P)) && (await P.inputValue('[data-su="email"]')) === S.email);
  await P.fill('[data-su="company"]', S.company); await P.fill('[data-su="name"]', S.name); await P.fill('[data-su="phone"]', S.phone);
  await P.fill('[data-su="city"]', 'Memphis'); await P.fill('[data-su="state"]', 'tn');
  await P.click('[data-su-trade="' + S.trade + '"]'); await P.fill('[data-su="pw"]', S.pw); if (await P.$('[data-su-area="shelby"]')) await P.click('[data-su-area="shelby"]');   /* patch SUBTRADES: the service area is required */ if (await P.$('[data-sp-desc]')) await P.fill('[data-sp-desc]', 'We are a made-up demo company for this test. We do the trade picked above on commercial jobs around Memphis.');   /* patch SUBPRICE: "What your company does" is required */
  if (S.papers) {
    await P.check('[data-pp="w9_upload"]'); await P.setInputFiles('[data-pp="w9"]', { name: 'w9.pdf', mimeType: 'application/pdf', buffer: W.PDF('W9') });
    await P.check('[data-pp="gl_upload"]'); await P.setInputFiles('[data-pp="gl"]', { name: 'gl-coi.pdf', mimeType: 'application/pdf', buffer: W.PDF('GL') }); await P.fill('[data-pp="gle"]', DAY(300));
    await P.check('[data-pp="wc_upload"]'); await P.setInputFiles('[data-pp="wc"]', { name: 'wc-coi.pdf', mimeType: 'application/pdf', buffer: W.PDF('WC') }); await P.fill('[data-pp="wce"]', DAY(300));
  }
  await P.click('button:has-text("Request Access") >> nth=-1');
  const prof = () => (rowsOf('users').find(r => r.data.email === S.email) || {}).data;
  ok(L + 'B4 signed up from the invite: approved at once (the invite proves the mailbox), the invite used', !!(await until(() => prof() && prof().approved === true && prof().emailVerifiedVia === 'invite-link')) && rowsOf('invites').some(r => r.email === S.email && r.data.usedAt), prof());
  S.id = prof() && prof().id;
  ok(L + 'B5 signed straight in: the job list shows the invited (private, past-due) Belltower job', !!(await P.waitForSelector('h3:has-text("Belltower Club")', { timeout: 30000 }).catch(() => null)));
  if (S.papers) ok(L + 'B6 the papers uploaded at sign-up are their My Documents (W-9, GL, WC) — the bid check counts them', !!(await until(() => ((rowData('subdocs/' + S.id) || {}).items || []).filter(d => /^u\//.test(d.fileRef || '')).length === 3)), rowData('subdocs/' + S.id));
  /* Log Out → sign in with the password → Forgot password → the e-mail → a new password → sign in */
  await logOut(P);
  await W.bidsLogin(P, S.email, S.pw);
  ok(L + 'B7 Log Out, then sign in with the e-mail + password', !!(await P.waitForSelector('h3:has-text("Belltower Club")', { timeout: 30000 }).catch(() => null)));
  await logOut(P);
  await P.click('button:has-text("Forgot password?")'); await P.fill('input[type=email]', S.email);
  await P.click('button:has-text("Send the link")');
  const rm = await until(() => mailTo(S.email).find(m => /Reset your GrayCo password/.test(m.subject)));
  ok(L + 'B8 Forgot password → GrayCo e-mails the reset link (⏸ data-entry mode ON — the person asked for it)', !!rm, MAIL.slice(-3).map(m => m.subject));
  const rl = ((/href="([^"]+)"/.exec((rm || {}).html || '') || [])[1] || '').replace(/&amp;/g, '&');
  await P.goto(rl);
  await P.waitForSelector('button:has-text("Change Password")', { timeout: 20000 });
  for (const x of await P.$$('input[type=password]')) { if (await x.isVisible()) await x.fill(S.pw2); }
  await P.click('button:has-text("Change Password") >> nth=-1');
  ok(L + 'B9 the reset link signs them in and asks for a new password → saved', !!(await until(() => ACC[S.email].pw === S.pw2)), ACC[S.email]);
  await sleep(800);
  await logOut(P);
  await W.bidsLogin(P, S.email, S.pw2);
  ok(L + 'B10 signs in with the new password', !!(await P.waitForSelector('h3:has-text("Belltower Club")', { timeout: 30000 }).catch(() => null)));
  /* the job */
  await openJob(P, 'Belltower Club');
  await P.waitForSelector('[data-bid-form="1"]', { timeout: 15000 }).catch(() => {});
  ok(L + 'B11 the job opens: plans (PDF, specs, ZIP), the Drive plan set, the "⏰ late bid" note (due 8 days ago), the bid form', !!(await P.$('[data-bidlate="1"]')) && /A-101 Floor Plan\.pdf/.test(await body(P)) && !!(await P.$('[data-planlink]')) && (await bidCard(P).count()) > 0);
  ok(L + 'B12 opening the job is logged (Activity "view")', !!(await until(() => rowsOf('activity').some(r => r.data.userId === S.id && r.data.kind === 'view' && r.data.jobId === BT))));
  await sleep(1500);   /* the plan files' signed links load */
  const pop0 = ctx.__popups.length;
  await P.click('[data-plan-dl="0"]');
  /* patch NIGHTPORTAL: 📄 Open shows a PDF plan in the in-page plan viewer (PREVIEWFIX / PLANTAKEOFF — no blank tab), or a new tab for other files */
  ok(L + 'B13 ⬇ the PDF plan opens (the in-page viewer or its signed link) and the download is logged', !!(await until(async () => ctx.__popups.length > pop0 || !!(await P.$('[data-planmeasure]')))) && !!(await until(() => rowsOf('activity').some(r => r.data.userId === S.id && r.data.kind === 'download' && r.data.planName === 'A-101 Floor Plan.pdf'))));
  if (await P.$('[data-pm-close]')) { await P.click('[data-pm-close]'); await P.waitForSelector('[data-planmeasure]', { state: 'detached', timeout: 10000 }).catch(() => {}); }
  await P.click('[data-zip="1"]');
  /* patch NIGHTPORTAL: PLANDLHOT — the ZIP is built in the browser from the server's list of signed links (big ZIPs never time out) */
  ok(L + 'B14 ⬇ All plans (ZIP): made (in the browser, or by the server) and logged', !!(await until(() => rowsOf('activity').some(r => r.data.userId === S.id && r.data.planName === 'All plans (ZIP)'))));
  ok(L + 'B15 the Drive link opens in a new tab ("Open plans ↗")', /Open plans ↗/.test(await text(P, '[data-planlink="0"]')) && (await P.getAttribute('[data-planlink="0"] a', 'href')) === 'https://drive.google.com/drive/folders/demo-belltower' && (await P.getAttribute('[data-planlink="0"] a', 'target')) === '_blank');
  /* a question */
  await P.fill('[data-q="ask"]', S.question); await P.click('[data-q="send"]');
  ok(L + 'B16 a question to GrayCo is saved (private to them)', !!(await until(() => rowsOf('questions').some(r => r.data.userId === S.id && r.data.body === S.question && r.data.visibility === 'private'))));
  /* the bid */
  const BC = bidCard(P);
  await BC.scrollIntoViewIfNeeded();
  /* patch BIDBLOCK: workers' comp is a warning (the "I'm exempt" tick), not in the red "missing" box, unless GrayCo requires it */
  if (!S.papers) ok(L + 'C1 no papers on file: the bid form says so before they type — what is missing (W-9, COI; WC only as the "I\'m exempt" tick), and the My Documents button', /W-9/.test(await text(P, '[data-papers-missing]')) && !/workers/i.test(await text(P, '[data-papers-missing]')) && (await BC.locator('[data-bid-wcexempt]').count()) === 1 && (await BC.locator('[data-papers-missing] button').count()) === 1, await text(P, '[data-papers-missing]'));
  const amt = BC.locator('[data-bid-amount]');
  let typed = true; try { await amt.fill(S.amountTyped); } catch (e) { typed = false; }
  ok(L + 'B17 the amount takes what people type on a phone ("' + S.amountTyped + '")', typed && (await amt.inputValue()) === S.amountTyped, { typed });
  await BC.locator('[data-bid-scope]').fill(S.scope);
  await BC.locator('[data-bid-inclusions]').fill(S.inc); await BC.locator('[data-bid-exclusions]').fill(S.exc);
  await BC.locator('input[type=file]').first().setInputFiles({ name: S.pdfName, mimeType: 'application/pdf', buffer: W.PDF(S.pdfName) });
  await sleep(300);
  if (!S.papers) {
    /* patch NIGHTPORTAL: PLANDLHOT 2 / BIDBLOCK (owner) — paperwork gates GrayCo's approval / award, not bidding: the bid goes in, marked for GrayCo to check */
    await BC.locator('[data-bid-submit]').click();
    const np = () => bidsOf(S.id).find(b => b.jobId === BT);
    ok(L + 'C2 Submit without papers: the bid goes in, marked for GrayCo to check the papers (papersCheck names the W-9)', !!(await until(() => np() && /W-9/.test(JSON.stringify(np().papersCheck || '')))), np());
    ok(L + 'C3 what they typed is kept (scope, inclusions)', (await BC.locator('[data-bid-scope]').inputValue()) === S.scope && (await BC.locator('[data-bid-inclusions]').inputValue()) === S.inc);
    const srv = await call(tokOf(S.email), { action: 'save', key: 'bids', upsert: [{ id: 'b_nopapers', jobId: BT, amount: 5 }], del: [] });
    ok(L + 'C4 the server refuses a bare number with no PDF / scope (400, says why), nothing saved', srv.code === 400 && /PDF/.test(srv.b.error) && !rowData('bids/b_nopapers'), srv);
    await BC.locator('[data-papers-missing] button').click();
    for (const [ty, nm] of [['w9', 'w9.pdf'], ['insurance_general', 'gl.pdf'], ['insurance_workers_comp', 'wc.pdf']]) {
      if (!(await P.waitForSelector('[data-doc-add="1"]', { timeout: 15000 }).catch(() => null))) { ok(L + 'C5 My Documents opened (' + ty + ')', false, (await body(P)).slice(0, 1200)); if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'bidsite_e2e_docs_' + ty + '.png'), fullPage: true }); }
      await P.click('[data-doc-add="1"]'); await P.selectOption('[data-doc-type="1"]', ty);
      if (ty !== 'w9') await P.fill('[data-doc-exp="1"]', DAY(200));
      await P.setInputFiles('[data-doc-file="1"]', { name: nm, mimeType: 'application/pdf', buffer: W.PDF(nm) });
      await P.click('[data-doc-save="1"]'); await P.waitForSelector('[data-doc-add="1"]', { timeout: 10000 });
    }
    ok(L + 'C5 My Documents: W-9, GL, WC saved on the server', !!(await until(() => ((rowData('subdocs/' + S.id) || {}).items || []).length === 3)), rowData('subdocs/' + S.id));
    await P.click('[data-nav="jobs"]');
    await openJob(P, 'Belltower Club');
    ok(L + 'C6 back on the job: the papers note is gone and the bid is still in the form', !(await P.$('[data-papers-missing]')) && Number((await bidCard(P).locator('[data-bid-amount]').inputValue()).replace(/[^0-9.]/g, '')) === S.amount && (await bidCard(P).locator('[data-bid-scope]').inputValue()) === S.scope, { a: await bidCard(P).locator('[data-bid-amount]').inputValue() });
    if ((await bidCard(P).locator('[data-bid-inclusions]').inputValue()) !== S.inc) { await bidCard(P).locator('[data-bid-inclusions]').fill(S.inc); await bidCard(P).locator('[data-bid-exclusions]').fill(S.exc); }
    if (!(await bidCard(P).locator('text=' + S.pdfName).count())) await bidCard(P).locator('input[type=file]').first().setInputFiles({ name: S.pdfName, mimeType: 'application/pdf', buffer: W.PDF(S.pdfName) });
  }
  await bidCard(P).locator('[data-bid-submit]').click();
  const mine = () => bidsOf(S.id).find(b => b.jobId === BT);
  ok(L + 'B19 the bid is on the server: amount ' + S.amount + ', scope, inclusions / exclusions, the PDF in their own folder, ⏰ late (due date passed)', !!(await until(() => mine() && mine().amount === S.amount && mine().scope === S.scope && mine().inclusions === S.inc && mine().exclusions === S.exc && (mine().docs || []).length === 1 && /^u\//.test(mine().docs[0].fileRef || '') && mine().late === true)), mine());
  ok(L + 'B20 the page says it was submitted ("$' + S.amount.toLocaleString() + ' submitted")', !!(await until(async () => (await text(P, '[data-bid-submitted]')).includes('$' + S.amount.toLocaleString() + ' submitted'))), await text(P, '[data-bid-form="1"]'));
  /* edit: a new amount; scope, inclusions and the PDF stay */
  const BC2 = bidCard(P);
  ok(L + 'B21 the form keeps the sent bid to change (amount, scope, inclusions)', (await BC2.locator('[data-bid-amount]').inputValue()).replace(/[^0-9.]/g, '') === String(S.amount) && (await BC2.locator('[data-bid-scope]').inputValue()) === S.scope && (await BC2.locator('[data-bid-inclusions]').inputValue()) === S.inc);
  await BC2.locator('[data-bid-amount]').fill(S.amount2Typed);
  await BC2.locator('[data-bid-submit]').click();
  ok(L + 'B22 ✎ Update Bid: the new amount is saved; scope / inclusions / the PDF kept; still one bid', !!(await until(() => mine() && mine().amount === S.amount2 && mine().scope === S.scope && mine().inclusions === S.inc && (mine().docs || []).length === 1)) && bidsOf(S.id).filter(b => b.jobId === BT).length === 1, mine());
  await P.reload(); await openJob(P, 'Belltower Club');
  ok(L + 'B23 after a reload the page shows the bid as submitted with the new amount', !!(await until(async () => (await text(P, '[data-bid-submitted]')).includes('$' + S.amount2.toLocaleString() + ' submitted'))));
  if (kind === 'phone') { const w = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth })); ok(L + 'B24 the job page fits the phone (no sideways scroll)', w.sw <= w.w + 1, w); }
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'bidsite_e2e_' + S.tag + '.png'), fullPage: false });
  S.page = P; S.ctx = ctx;
  return S;
}

/* ═══ run ═══ */
const C = await W.H.computer(OWN, { build: BUILD });
const subA = { tag: 'desktop', email: 'ann@demodrywall.test', company: 'Demo Drywall LLC', name: 'Ann Board', phone: '9015550111', trade: 'Drywall', pw: 'Drywall-Pass-1', pw2: 'Drywall-Pass-2', papers: true,
  question: 'Is the gym ceiling ACT or drywall?', scope: 'All drywall per A-101, level 4', inc: 'Hang, tape, finish level 4', exc: 'Painting, permits', amountTyped: '48,250', amount: 48250, amount2Typed: '47,900', amount2: 47900, pdfName: 'demo-drywall-bid.pdf' };
const subB = { tag: 'iphone', email: 'pete@demopaint.test', company: 'Demo Painting Co', name: 'Pete Brush', phone: '9015550122', trade: 'Paint', pw: 'Paint-Pass-11', pw2: 'Paint-Pass-22', papers: false,
  question: 'Do you want the exterior trim primed?', scope: 'Interior paint, 2 coats', inc: 'Walls and ceilings', exc: 'Exterior', amountTyped: '$12,500.00', amount: 12500, amount2Typed: '12100', amount2: 12100, pdfName: 'demo-paint-bid.pdf' };
try { await journey(C.b, 'desktop', subA); } catch (e) { ok('[desktop] journey ran', false, String(e && e.stack || e).slice(0, 900)); }
try { await journey(C.b, 'phone', subB); } catch (e) { ok('[iphone] journey ran', false, String(e && e.stack || e).slice(0, 900)); }
/* WebKit (the Safari engine) — only when Playwright's webkit is installed here; this test never installs it */
let wk = null; try { wk = await PW.webkit.launch({ args: [] }); } catch (e) { wk = null; }
if (wk) {
  const subW = { tag: 'webkit', email: 'wes@demoelec.test', company: 'Demo Electric Inc', name: 'Wes Watt', phone: '9015550133', trade: 'Electrical', pw: 'Elec-Pass-111', pw2: 'Elec-Pass-222', papers: true,
    question: 'Who provides the fire alarm?', scope: 'Power and lighting', inc: 'Panels, branch circuits', exc: 'Fire alarm', amountTyped: '31,000', amount: 31000, amount2Typed: '30,500', amount2: 30500, pdfName: 'demo-elec-bid.pdf' };
  try { await journey(wk, 'phone', subW); } catch (e) { ok('[webkit] journey ran', false, String(e && e.stack || e).slice(0, 900)); }
  await wk.close();
} else console.log('NOTE webkit is not installed here — the WebKit run was skipped (desktop Chromium + the iPhone-sized touch profile ran)');

/* ═══ D. a self sign-up: the texted code confirms it; it waits for GrayCo ═══ */
try {
  const P = await newPage(await mkCtx(C.b, 'phone'), 'https://bids.test/', 'selfsignup');
  await P.waitForSelector('button[role=tab]', { timeout: 20000 });
  await P.click('button[role=tab]:has-text("Request Access")');
  await P.fill('[data-su="company"]', 'Self Start Masonry'); await P.fill('[data-su="name"]', 'Sal Stone'); await P.fill('[data-su="email"]', 'sal@selfstart.test'); await P.fill('[data-su="phone"]', '9015550144');
  await P.fill('[data-su="city"]', 'Bartlett'); await P.fill('[data-su="state"]', 'TN'); await P.fill('[data-su="tradeOther"]', 'Masonry'); await P.fill('[data-su="pw"]', 'Mason-Pass-1'); if (await P.$('[data-su-area="shelby"]')) await P.click('[data-su-area="shelby"]');   /* patch SUBTRADES */ if (await P.$('[data-sp-desc]')) await P.fill('[data-sp-desc]', 'We are a made-up demo company for this test. We do the trade picked above on commercial jobs around Memphis.');   /* patch SUBPRICE: "What your company does" is required */
  await P.click('button:has-text("Request Access") >> nth=-1');
  await P.waitForSelector('#sv-code', { timeout: 20000 });
  const sms = await until(() => SMS.find(x => /5550144/.test(x.To) && /\d{6}/.test(x.Body)));
  ok('D1 a self sign-up asks to confirm: the e-mail link + a 6-digit code texted (⏸ data-entry mode ON)', !!sms && mailTo('sal@selfstart.test').some(m => /onfirm/.test(m.subject)), { sms: SMS.map(x => x.Body), m: MAIL.slice(-2).map(m => m.subject) });
  await P.fill('#sv-code', /(\d{6})/.exec((sms || {}).Body || '000000')[1]); await P.click('[data-sv-confirm]');
  const sp = () => (rowsOf('users').find(r => r.data.email === 'sal@selfstart.test') || {}).data;
  ok('D2 the code confirms the e-mail and signs them in; the account waits for GrayCo (not approved, told so)', !!(await until(() => sp() && sp().emailVerifiedAt && sp().approved === false)) && !!(await until(async () => /pending|waiting|review/i.test(await body(P)))), sp());
  await P.close();
} catch (e) { ok('D self sign-up ran', false, String(e && e.stack || e).slice(0, 700)); }

/* ═══ E. GrayCo staff on the bid site ═══ */
try {
  const A = await newPage(await mkCtx(C.b, 'desktop'), 'https://bids.test/', 'staff');
  await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await A.waitForSelector('[data-jobtab="closed"]', { timeout: 30000 });
  ok('E1 staff: the past-due Belltower job is under "Closed (n)" (JOBFILT)', /Closed \([1-9]/.test(await text(A, '[data-jobtab="closed"]')));
  await A.click('[data-jobtab="closed"]');
  await openJob(A, 'Belltower Club');
  await A.waitForSelector('[data-mb-card="' + subA.id + '"] [data-mb-bid]', { timeout: 20000 }).catch(() => {});
  ok('E2 Activity: Ann\'s card shows "✓ Bid $47,900" (not "No bid yet")', /✓ Bid \$47,900/.test(await text(A, '[data-mb-card="' + subA.id + '"]')) && !(await A.$('[data-mb-nobid="' + subA.id + '"]')), await text(A, '[data-mb-card="' + subA.id + '"]'));
  ok('E3 Activity: Pete\'s card shows "✓ Bid $12,100"', /✓ Bid \$12,100/.test(await text(A, '[data-mb-card="' + subB.id + '"]')), await text(A, '[data-mb-card="' + subB.id + '"]'));
  const ranks = await A.evaluate(() => [...document.querySelectorAll('[data-bids-admin] [data-bid-row]')].map(e => e.getAttribute('data-bid-row')));
  const ba = bidsOf(subA.id)[0] || {}, bb = bidsOf(subB.id)[0] || {};
  ok('E4 Bids received lists both, lowest first, each marked ⏰ Late bid', ranks[0] === bb.id && ranks[1] === ba.id && (await A.$$('[data-latebid]')).length >= 2, ranks);
  await A.click('[data-bid-row="' + ba.id + '"]').catch(() => {});
  await sleep(500);
  const brow = await text(A, '[data-bid-row="' + ba.id + '"]');
  ok('E5 the bid shows the company, amount, scope, inclusions / exclusions and the PDF', /Demo Drywall LLC/.test(brow) && /47,900/.test(brow) && /level 4/.test(brow) && /Hang, tape/.test(brow) && /Painting, permits/.test(brow) && /demo-drywall-bid\.pdf/.test(brow), brow);
  ok('E6 the sub questions are on the job for GrayCo', /gym ceiling/.test(await body(A)) && /exterior trim/.test(await body(A)));
  if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'bidsite_e2e_staff.png'), fullPage: true });
  await A.close();
} catch (e) { ok('E staff run', false, String(e && e.stack || e).slice(0, 800)); }

/* ═══ G. the lock: past due + ⏸ Close bidding ═══ */
try {
  const P = await newPage(await mkCtx(C.b, 'desktop'), 'https://bids.test/', 'lock');
  await W.bidsLogin(P, subA.email, subA.pw2);
  await openJob(P, 'Lockdown Warehouse Demo');
  ok('G1 past due + ⏸ Close bidding: "The bid due date has passed — GrayCo is not taking new bids or changes", no bid form', /not taking new bids/.test(await text(P, '[data-bidding-closed]')) && !!(await P.$('[data-bidding-closed][data-pastdue="1"]')) && !(await P.$('[data-bid-form="1"]')));
  const r = await call(tokOf(subA.email), { action: 'save', key: 'bids', upsert: [{ id: 'b_lock1', jobId: 'J_LOCK', amount: 1000 }], del: [] });
  ok('G2 the server refuses a bid there too (403 "not open for bids"), nothing saved', r.code === 403 && /not open for bids/.test(r.b.error) && !rowData('bids/b_lock1'), r);
  await P.close();
} catch (e) { ok('G lock run', false, String(e && e.stack || e).slice(0, 700)); }

/* ═══ H. a second sub never sees the first's bid; a supplier's material quote ═══ */
try {
  const lb = (await call(tokOf(subB.email), { action: 'load', keys: ['bids', 'activity', 'questions'] })).b.data || {};
  ok('H1 server: Pete loads only his own bid (never Ann\'s), only his own activity and questions', (lb.bids || []).length === 1 && lb.bids[0].userId === subB.id && !(lb.activity || []).some(a => a.userId === subA.id) && !(lb.questions || []).some(q => q.userId === subA.id), lb.bids);
  ok('H2 page: Pete\'s job page never shows Ann\'s company, amount or question', !!subB.page && !/Demo Drywall|47,900|48,250|gym ceiling/.test(await body(subB.page)));
  const S = await newPage(await mkCtx(C.b, 'phone'), 'https://bids.test/', 'supplier');
  await W.bidsLogin(S, 'tom@demosupply.test', 'Sup-Pass-1');
  await openJob(S, 'Demo Library Reroof');
  await S.fill('[data-mq-line="0"] [data-mq="desc"]', '5/8 Type X board'); await S.fill('[data-mq-line="0"] [data-mq="qty"]', '400'); await S.fill('[data-mq-line="0"] [data-mq="unit"]', 'sheet'); await S.fill('[data-mq-line="0"] [data-mq="price"]', '14.50');
  await S.click('[data-mq-send]');
  ok('H3 the supplier\'s material quote is saved ($5,800, one line) and shows "Sent — GrayCo is reviewing"', !!(await until(() => rowsOf('mquotes').some(r => r.data.userId === 'u_sup' && r.data.jobId === 'J_SUPPLY' && r.data.total === 5800))) && !!(await until(() => S.$('[data-mq-status="submitted"]'))));
  ok('H4 the supplier sees no sub bids', !/Demo Drywall|Demo Painting|47,900|12,100/.test(await body(S)));
  await S.close();
} catch (e) { ok('H run', false, String(e && e.stack || e).slice(0, 700)); }

/* ═══ F. the CRM: 📨 Bids, compare, 🏆 Award → the estimate ═══ */
try {
  await W.wireCrm(C, BUILD, F);
  ok('F0 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await until(() => C.ev(() => !!(window._gcBidEst && window._gcBidEst.open && window._gcSys && window._gcSys.bp && window._crm && (window._crm.projects || []).length >= 1)), 90000);
  await C.ev(() => window._gcSys.bp.load(true)); await sleep(1500);
  if (!(await C.ev(() => !!(window._gcBidEst && window._gcBidEst.open)))) throw new Error('the CRM has no _gcBidEst — page errors: ' + JSON.stringify(C.errs).slice(0, 600));
  await C.ev(id => window._gcBidEst.open(id), BT);
  const ba = bidsOf(subA.id)[0] || {};
  const rows = await until(() => C.ev(() => { const l = [...document.querySelectorAll('#gcsys-modal tr[data-be-bid]')].map(r => ({ k: r.getAttribute('data-be-bid'), t: r.innerText })); return l.length >= 2 ? l : null; }), 20000);
  ok('F1 📨 Bids lists both portal bids with amounts to compare (Drywall $47,900 · Painting $12,100)', !!rows && rows.some(r => /47,900/.test(r.t) && /Demo Drywall/.test(r.t)) && rows.some(r => /12,100/.test(r.t) && /Demo Painting/.test(r.t)), rows);
  const key = ((rows || []).find(r => /47,900/.test(r.t)) || {}).k;
  await C.ev(k => document.querySelector('#gcsys-modal tr[data-be-bid="' + k + '"] [data-be="award"]').click(), key);
  await until(() => C.ev(() => !!document.querySelector('#gcsys-modal [data-be="cfgo"]')), 10000);
  await C.ev(() => { const b = document.querySelector('#gcsys-modal [data-be-mail]'); if (b && b.checked) b.click(); });   /* no e-mail to the sub in a test */
  await C.ev(() => document.querySelector('#gcsys-modal [data-be="cfgo"]').click());
  const ln = await until(() => C.ev(() => { const l = (window._gcEstimatesState && window._gcEstimatesState.length ? window._gcEstimatesState : window._crm.estimates) || []; const e = l.find(x => x && x.id === 'E1'); const x = e && (e.lines || []).find(y => y.bidRef); return x ? JSON.parse(JSON.stringify(x)) : null; }), 45000);   /* the builder's async first open can take a while on a slow box */
  ok('F2 🏆 Award → the Drywall bid is ONE sub line in the job\'s estimate ($47,900, type sub)', !!ln && ln.cost === 47900 && ln.type === 'sub', ln || await C.ev(a => { const B = window._gcBidEst; let ie = null; try { ie = B.inEst(a[0]); ie = ie && { est: ie.est.id, line: ie.line }; } catch (e) { ie = String(e); } return { key: a[0], st: B.state(), res: B.resolve(a[1]), ie }; }, [key, BT]));
  ok('F3 the pick is on the server: awarded, or (job not won yet, patch AWARDWON) selected and waiting for our win', !!(await until(() => { const d = rowData('bids/' + ba.id) || {}; return d.crmAwardedAt || (d.accepted === true && d.awardHeld && d.awardHeld.at); })), rowData('bids/' + ba.id));
  ok('F4 CRM: no page errors, no blocking dialogs', C.errs.length === 0 && C.dialogs.length === 0, { e: C.errs, d: C.dialogs });
  const own = (await call(tokOf(subA.email), { action: 'load', keys: ['bids'] })).b.data.bids || [];
  ok('F5 Ann still sees only her own bid after the award', own.length === 1 && own[0].id === ba.id);
} catch (e) { ok('F CRM run', false, String(e && e.stack || e).slice(0, 800)); }

/* ═══ I. client error reporting + old bundle names ═══ */
try {
  const log = () => (W.H.cloud.get('gc_bidsite_errlog') || {}).value || {};
  const rowsL = () => (log().rows || []);
  const at = tokOf(subA.email);
  const r1 = await call(at, { action: 'client-error', kind: 'error', message: 'TypeError: x is undefined at ann@demodrywall.test 901-555-0111 $48,250', where: 'App.jsx:12', build: 'index-TEST.js' });
  const r2 = await call(at, { action: 'client-error', kind: 'call', call: 'save', status: 500, message: 'Request failed (500)', build: 'index-TEST.js' });
  ok('I1 a page error and a failed call are logged (gc_bidsite_errlog): message, action, status, build, UA family, time', r1.code === 200 && r2.code === 200 && rowsL().length === 2 && rowsL().some(x => x.call === 'save' && x.status === 500) && rowsL().every(x => x.ua === 'iPhone Safari' && x.at && x.build === 'index-TEST.js'), { r1, r2, l: rowsL() });
  const blob = JSON.stringify(log());
  ok('I2 no e-mail, phone or amount in the log; the sub id is hashed', !/@|555-0111|5550111|48,250|48250/.test(blob) && !blob.includes(subA.id) && rowsL().every(x => /^[0-9a-f]{12}$/.test(x.who)), blob.slice(0, 600));
  await call(at, { action: 'client-error', kind: 'error', message: 'TypeError: x is undefined at ann@demodrywall.test 901-555-0111 $48,250', where: 'App.jsx:12', build: 'index-TEST.js' });
  ok('I3 the same error again is counted, not added again (de-duplicated)', rowsL().length === 2 && rowsL().some(x => x.n === 2), rowsL());
  let lim = 0; for (let i = 0; i < 40; i++) { const r = await call(at, { action: 'client-error', kind: 'error', message: 'flood ' + i, build: 'b' }); if (r.b.limited) lim++; }
  ok('I4 rate-limited per sub (a page in a loop cannot flood it)', lim > 0 && rowsL().length < 40, { lim, n: rowsL().length });
  for (let i = 0; i < 360; i++) await call(tokOf('x' + i + '@demo.test'), { action: 'client-error', kind: 'error', message: 'anon ' + i, build: 'b' }, '10.77.' + (i % 250) + '.' + Math.floor(i / 250));
  ok('I5 capped at 300 rows (newest kept)', rowsL().length === 300 && rowsL().some(x => x.msg === 'anon 359'), rowsL().length);
  const rs = await call(tokOf(subA.email), { action: 'client-errors' }), rst = await call(OT, { action: 'client-errors' });
  ok('I6 the read is staff-only (a sub → 403; staff → the rows)', rs.code === 403 && rst.code === 200 && Array.isArray(rst.b.rows) && rst.b.rows.length === 300, { rs: rs.code, rst: rst.code });
  const un = await call('', { action: 'client-error', kind: 'error', message: 'before sign-in', build: 'b' }, '10.99.0.1');
  ok('I7 an error on the sign-in page (no account) is logged too', un.code === 200 && rowsL().some(x => x.msg === 'before sign-in' && x.who === ''), un);
  /* the page reports by itself */
  W.H.cset('gc_bidsite_errlog', { rows: [] });
  const P = await newPage(await mkCtx(C.b, 'desktop'), 'https://bids.test/', 'errrep');
  await W.bidsLogin(P, OWN, 'Owner-Pass-1'); await P.waitForSelector('[data-jobtab="closed"]', { timeout: 30000 });   /* staff (Ann was rate-limited by I4) */
  await P.evaluate(() => setTimeout(() => { throw new Error('demo crash for the log'); }, 0));
  ok('I8 the bid site reports an uncaught error by itself (message + build, no timers)', !!(await until(() => rowsL().some(x => /demo crash for the log/.test(x.msg) && /^index-/.test(x.build)))), rowsL());
  await P.evaluate(() => window.__gcBidsApi && window.__gcBidsApi('no-such-action', {}).catch(() => {}));
  ok('I9 a failed function call (400) is reported with its action and status', !!(await until(() => rowsL().some(x => x.call === 'no-such-action' && x.status === 400))), rowsL());
  errs.splice(0, errs.length, ...errs.filter(e => !/demo crash for the log/.test(e)));
  await P.close();
  /* a stale page / home-screen app holding an old bundle name never white-screens */
  const idx = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), cur = (/assets\/(index-[\w-]+\.js)/.exec(idx) || [])[1];
  const olds = ['index-Dd9xfSLH.js', 'index-DhVcGxIf.js', 'index-BG84gPK6.js', 'index-BiXuckGs.js', 'index-P-MEz28d.js', 'index-NMh3XHps.js'].filter(x => x !== cur);
  ok('I10 the last weeks\' bundle names are still served (an old page can load)', olds.every(x => fs.existsSync(path.join(BUILD, 'subportal/assets', x))), olds.filter(x => !fs.existsSync(path.join(BUILD, 'subportal/assets', x))));
  const ctxS = await mkCtx(C.b, 'phone');
  let n0 = 0; await ctxS.route(u => { const x = new URL(u); return x.host === 'bids.test' && x.pathname === '/' && !x.search; }, r => { n0++; return n0 === 1 ? r.fulfill({ contentType: 'text/html', body: idx.replace(cur, olds[1]) }) : r.fallback(); });
  const PS = await newPage(ctxS, 'https://bids.test/', 'stale');
  ok('I11 a page holding an old bundle name reloads into the current site (the sign-in screen, not white)', !!(await until(() => PS.$('input[type=email]'), 20000)) && (await PS.evaluate(() => (document.querySelector('script[type=module][src*="/assets/index-"]') || {}).src || '')).includes(cur), await PS.evaluate(() => document.documentElement.outerHTML.slice(0, 200)));
  await PS.close();
} catch (e) { ok('I run', false, String(e && e.stack || e).slice(0, 800)); }

ok('Z1 no page errors anywhere (bid site)', errs.length === 0, errs);
ok('Z2 no blocking dialogs anywhere', dialogs === 0, dialogs);
console.log('function calls the pages saw fail (expected refusals included): ' + JSON.stringify(failedCalls));
await C.close();
const n = R.filter(Boolean).length; console.log('\nBIDSITE_E2E ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
