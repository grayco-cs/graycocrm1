// test_SUBREACCT.mjs <build-dir> [shot-dir] — patch SUBREACCT end to end (owner 12/9: "One sub is having an issue getting into his account.
// Can he have an option to make another account with the same e-mail? If they try to do that, send it for Owner approval of making a new account.")
// Offline: the BUILT bid site (subportal/) in Chromium, the REAL subportal.js / sub-accounts.js on qaa_world's in-memory Supabase, and the CRM
// (offline harness, index.html as patched) for the owners' ✅ Approvals card. Made-up people and companies; e-mail captured; nothing leaves.
//   A. sign-up with an e-mail that already has an account → inline (no pop-up) "This e-mail already has an account. [Reset password]
//      [Request a new account]"; [Reset password] → the e-mail → the link → a new password → signed in (Reset works end to end)
//   B. [Request a new account] → the normal form → "Send request" → "waiting for GrayCo" on the bid site (kept after a reload); no account made
//   C. the CRM: an OWNER sees the ✅ Approvals card (old account vs the request; ✅ Approve / ✕ Deny / 🔐 Open account) and the approval set;
//      the office does not (owners only); the 🔐 account sheet shows the request + "Set a temporary password" (quick fix); ✅ Approve
//   D. the bid site: "Your new account is ready" → the e-mail's confirm link → sign in with the chosen password → the same account (its bid)
//   E. ✕ Deny → "Request not approved — call the office" on the bid site
//   F. sign-in failure causes: a phone number typed as the login, a turned-off account, an unconfirmed sign-up (no "Reconnecting…" forever)
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowsOf, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const MAIL = [], META = {}; const f0 = globalThis.fetch;
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
const emailOfId = id => Object.keys(ACC).find(e => ACC[e].id === id);
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/generate_link') {   /* Supabase's recovery link → back to the bid site signed in (what Supabase does) */
    const b = JSON.parse(init.body || '{}'), e = String(b.email || '').toLowerCase(); if (!ACC[e]) return res(404, {});
    const t = 'rec-' + crypto.randomBytes(5).toString('hex'); TOK[t] = e;
    return res(200, { action_link: String(b.redirect_to || 'https://bids.test/') + '#access_token=' + t + '&refresh_token=r-' + t + '&expires_in=3600&type=recovery' });
  }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/users' && m === 'GET') return res(200, { users: Object.keys(ACC).map(e => Object.assign({ id: ACC[e].id, email: e }, META[ACC[e].id] || { user_metadata: { portal: 'sub' } })) });
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/users' && m === 'POST') { const b = JSON.parse(init.body); if (ACC[b.email]) return res(422, { msg: 'already been registered' }); const id = 'auth-' + crypto.randomBytes(3).toString('hex'); ACC[b.email] = { pw: b.password, id }; META[id] = { user_metadata: b.user_metadata || {} }; return res(200, { id }); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/auth/v1/admin/users/') && (m === 'GET' || m === 'PUT')) {
    const id = decodeURIComponent(u.pathname.split('/').pop()), e = emailOfId(id); if (!e) return res(404, {});
    if (m === 'PUT') { const b = JSON.parse(init.body); META[id] = Object.assign({ user_metadata: {} }, META[id]);
      if (b.email && b.email !== e) { ACC[b.email] = ACC[e]; delete ACC[e]; }
      if (b.password) ACC[b.email || e].pw = b.password;
      if (b.ban_duration) META[id].banned_until = b.ban_duration === 'none' ? null : '2126-01-01T00:00:00Z';
      if (b.user_metadata) META[id].user_metadata = b.user_metadata; }
    return res(200, Object.assign({ id, email: emailOfId(id) }, META[id] || {}));
  }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const SA = require(path.join(BUILD, 'netlify/functions/sub-accounts.js'));
const mailTo = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const call = async (fn, tok, body) => { const r = await fn.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.6.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };

/* ── the world (made up) ── */
const OWN = 'demo.owner@grayco-cs.com', OFF = 'demo.office@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-demoowner', name: 'Demo Owner', role: 'admin' };
W.H.ACCOUNTS[OFF] = { id: 'u-demooffice', name: 'Demo Office', role: 'office' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('subs', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u-demoowner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-demooffice', name: 'Demo Office', email: OFF, role: 'Office Manager', active: true }]);
W.H.cset('projects', [{ id: 'P1', name: 'Demo Fire Rebuild', status: 'estimating', pm: 'Demo Owner', subs: [], files: [] }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Apartment Fire Repair', address: '1 Demo St', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), tradesSought: 'Concrete, Masonry', pmId: 'st_own', estimatorId: 'st_own', createdAt: ago(48), postedAt: ago(48), postedBy: OWN }, { job_id: 'J1' });
const SUBE = 'sam@democoncrete.test', OLDPW = 'Old-Pass-1111', RESETPW = 'Reset-Pass-3333', NEWPW = 'Brand-New-2222';
const OLD = { id: 'u_demoCon', role: 'sub', approved: true, email: SUBE, name: 'Sam Demo', phone: '901-555-0142', company: 'Demo Concrete East', trades: ['Concrete', 'Masonry'], authUserId: 'auth-old', crmSubId: 'SBPdemoconcrete', createdAt: ago(60), emailVerifiedAt: ago(59), lang: 'en' };
putRow('users', OLD.id, OLD, { user_id: OLD.id, email: SUBE });
ACC[SUBE] = { pw: OLDPW, id: 'auth-old' }; META['auth-old'] = { user_metadata: { portal: 'sub' }, last_sign_in_at: ago(20) };
putRow('subdocs', OLD.id, { items: [{ id: 'd1', type: 'w9', label: 'W-9', fileRef: 'u/u_demoCon/w9.pdf', uploadedAt: ago(50) }] });
putRow('bids', 'B1', { id: 'B1', jobId: 'J1', userId: OLD.id, userCompany: 'Demo Concrete East', amount: 12500, status: 'submitted', submittedAt: ago(10) }, { job_id: 'J1', user_id: OLD.id });
const DEN = 'dana@demobrick.test';
putRow('users', 'u_demoBrick', { id: 'u_demoBrick', role: 'sub', approved: true, email: DEN, name: 'Dana Demo', phone: '901-555-0188', company: 'Demo Brick Co', trades: ['Masonry'], authUserId: 'auth-brick', createdAt: ago(80), emailVerifiedAt: ago(79) }, { user_id: 'u_demoBrick', email: DEN });
ACC[DEN] = { pw: 'Brick-Pass-1111', id: 'auth-brick' };
const OFFE = 'off@demooff.test';
putRow('users', 'u_demoOff', { id: 'u_demoOff', role: 'sub', approved: true, email: OFFE, name: 'Otto Demo', company: 'Demo Off Co', trades: ['Paint'], authUserId: 'auth-off', signinDisabled: true, createdAt: ago(80), emailVerifiedAt: ago(79) }, { user_id: 'u_demoOff', email: OFFE });
ACC[OFFE] = { pw: 'Off-Pass-1111', id: 'auth-off' }; META['auth-off'] = { banned_until: '2126-01-01T00:00:00Z' };
const UNC = 'una@demounconf.test';
putRow('users', 'u_demoUnc', { id: 'u_demoUnc', role: 'sub', approved: false, email: UNC, name: 'Una Demo', company: 'Demo Unconfirmed', trades: ['Paint'], authUserId: 'auth-unc', emailUnverified: true, emailVerify: { hash: 'a'.repeat(64), exp: ago(-20) }, createdAt: ago(1) }, { user_id: 'u_demoUnc', email: UNC });
ACC[UNC] = { pw: 'Unc-Pass-1111', id: 'auth-unc' };

/* the CRM's sub-accounts calls → the REAL function, signed in as that computer's person */
const CRMWHO = {};
W.H.onFn('sub-accounts', async ({ body, A }) => {
  const e = CRMWHO[A && A.name] || ''; const r = await SA.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + tokOf(e), origin: 'https://app.local' }, body: JSON.stringify(body || {}) });
  let j = {}; try { j = JSON.parse(r.body); } catch (e2) {} return r.statusCode === 200 ? j : { status: r.statusCode, body: j };
});

const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const errs = []; let dialogs = 0;
const body = p => p.evaluate(() => document.body.innerText);
async function newPage(ctx, url, tag){
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  if (url) await p.goto(url);
  return p;
}
async function mkCtx(browser){
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop');
  /* the recovery link signs in with GET /auth/v1/user; the new password is PUT there; a turned-off sign-in is refused like Supabase does */
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => {
    const rq = r.request(), t = String(rq.headers().authorization || '').replace(/^Bearer\s+/i, ''), e = TOK[t];
    if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' });
    if (rq.method() === 'PUT') { const b = JSON.parse(rq.postData() || '{}'); if (b.password) ACC[e].pw = b.password; }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: ACC[e].id, email: e }) });
  });
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/token'; }, async r => {
    const b = JSON.parse(r.request().postData() || '{}'), a = ACC[String(b.email || '').toLowerCase()];
    if (a && (META[a.id] || {}).banned_until) return r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":400,"error_code":"user_banned","msg":"User is banned"}' });
    return r.fallback();
  });
  return ctx;
}
async function fillSignup(P, email, pw){
  const tab = await P.$('button[role=tab]:has-text("Request Access")'); if (tab) await tab.click();
  await P.waitForSelector('[data-su="company"]', { timeout: 20000 });
  await P.fill('[data-su="email"]', email); await P.fill('[data-su="company"]', 'Demo Concrete East'); await P.fill('[data-su="name"]', 'Sam Demo Jr'); await P.fill('[data-su="phone"]', '9015550142');
  await P.fill('[data-su="city"]', 'Memphis'); await P.fill('[data-su="state"]', 'tn');
  if (!(await P.$('[data-su-trade="Concrete"][aria-pressed="true"]'))) { const tb = await P.$('[data-su-trade="Concrete"]') || await P.$('[data-su-trade]'); if (tb) await tb.click(); }
  await P.fill('[data-su="pw"]', pw);
  if (await P.$('[data-sp-desc]')) await P.fill('[data-sp-desc]', 'We are a made-up demo concrete company for this test: slabs, curbs, block walls around Memphis.');
}
const submitBtn = P => P.locator('button:has-text("Request Access"), button:has-text("Send request")').last();
async function logOut(P){ await P.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Log Out/.test(x.textContent)); if (b) b.click(); }); await P.waitForSelector('input[type=email]', { timeout: 15000 }); }
const signedIn = P => P.waitForSelector('button:has-text("Log Out")', { timeout: 30000 }).then(() => true, () => false);

const CO = await W.H.computer(OWN, { build: BUILD }); CRMWHO[OWN] = OWN;
const browser = CO.b;
try {
  /* ═══ A ═══ */
  const ctx = await mkCtx(browser);
  const P = await newPage(ctx, 'https://bids.test/', 'sub');
  await fillSignup(P, '  Sam@DemoConcrete.TEST ', 'Some-Pass-9999');
  await submitBtn(P).click();
  const ex = await P.waitForSelector('[data-reacct-exists="1"]', { timeout: 20000 }).catch(() => null);
  ok('A1 sign-up with an e-mail that has an account (typed in another case, with spaces) → inline "This e-mail already has an account." + [Reset password] [Request a new account] — no pop-up',
    !!ex && /This e-mail already has an account\./.test(await ex.innerText()) && !!(await P.$('[data-reacct-reset]')) && !!(await P.$('[data-reacct-start]')) && dialogs === 0);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'subreacct_exists.png') });
  ok('A2 nothing was made (one sign-in for that e-mail, the account untouched)', ACC[SUBE].id === 'auth-old' && rowData('users/' + OLD.id).authUserId === 'auth-old');
  await P.click('[data-reacct-reset]');
  ok('A3 [Reset password] → "We e-mailed a link…" right there', !!(await P.waitForSelector('[data-reacct-resetnote="ok"]', { timeout: 15000 }).catch(() => null)));
  const rm = await until(() => mailTo(SUBE).find(m => /Reset your GrayCo password/.test(m.subject)));
  ok('A4 the reset e-mail goes to the account\'s e-mail', !!rm, MAIL.map(m => m.subject));
  const rl = ((/href="([^"]+)"/.exec((rm || {}).html || '') || [])[1] || '').replace(/&amp;/g, '&');
  await P.goto('about:blank'); await P.goto(rl);   /* the e-mail's link opens a fresh page (not a hash change on the open one) */
  await P.waitForSelector('button:has-text("Change Password")', { timeout: 20000 });
  for (const x of await P.$$('input[type=password]')) { if (await x.isVisible()) await x.fill(RESETPW); }
  await P.click('button:has-text("Change Password") >> nth=-1');
  ok('A5 the link signs them in and asks for a new password → saved', !!(await until(() => ACC[SUBE].pw === RESETPW)), ACC[SUBE]);
  await sleep(800); await logOut(P);
  await W.bidsLogin(P, SUBE, RESETPW);
  ok('A6 Reset password works end to end: signs in with the new password and sees the jobs', await signedIn(P) && /Demo Apartment Fire Repair/.test(await body(P)));
  await logOut(P);

  /* ═══ B ═══ */
  const nAcc = Object.keys(ACC).length; MAIL.length = 0;
  await fillSignup(P, SUBE, NEWPW);
  await submitBtn(P).click();
  await P.waitForSelector('[data-reacct-start]', { timeout: 20000 });
  await P.click('[data-reacct-start]');
  ok('B1 [Request a new account] → the same form, "Request a new account for …", the button says "Send request"', !!(await P.$('[data-reacct-mode="1"]')) && /Send request/.test(await submitBtn(P).innerText()));
  await submitBtn(P).click();
  const pend = await P.waitForSelector('[data-reacct-status="pending"]', { timeout: 20000 }).catch(() => null);
  ok('B2 sent → "⏳ Your new-account request is waiting for GrayCo" on the bid site', !!pend && /waiting for GrayCo/.test(await pend.innerText()));
  ok('B3 no account made (no new sign-in, the profile untouched); nobody e-mailed', Object.keys(ACC).length === nAcc && rowData('users/' + OLD.id).authUserId === 'auth-old' && MAIL.length === 0, MAIL.map(m => m.subject));
  await P.reload();
  ok('B4 after a reload the bid site still shows the request waiting', !!(await P.waitForSelector('[data-reacct-status="pending"]', { timeout: 20000 }).catch(() => null)));

  /* ═══ C. the CRM ═══ */
  ok('C0 the owner signs in to the CRM', await W.H.signIn(CO, OWN, 60000));
  await W.H.waitFor(CO, () => !!window._gcSubReacct && !!window._gcSubAcct, null, 60000);
  await CO.ev(() => window._gcSubReacct.load(true));
  const rows = await CO.ev(() => window._gcSubReacct.rows().map(r => ({ key: r.key, group: r.group, title: r.title, chain: r.chain, ap: r.approve && r.approve.l, dn: r.coiDeny && r.coiDeny.l, ed: r.edit && r.edit.l })));
  const r0 = rows[0] || {};
  ok('C1 the owner\'s ✅ Approvals card (🏗 Bid portal): "🔁 Demo Concrete East asks for a new bid-site account", old vs new, ✅ Approve / ✕ Deny / 🔐 Open account',
    rows.length === 1 && /^bp:ra:ra_/.test(r0.key) && r0.group === 'bp' && /Demo Concrete East asks for a new bid-site account/.test(r0.title) && /OLD: Demo Concrete East · Concrete, Masonry · last sign-in .* W-9 .* 1 bid/.test(r0.chain) && /NEW: Sam Demo Jr/.test(r0.chain) && /Approve new account/.test(r0.ap) && /Deny/.test(r0.dn) && /Open account/.test(r0.ed), rows);
  ok('C2 the card is in the ✅ Approvals tab\'s rows and the ONE approval set', await CO.ev(() => (window._gcApxExtra || []).some(f => { try { return f({ kind: 'admin' }, Date.now()).some(r => /^bp:ra:/.test(r.key)); } catch (e) { return false; } }))
    && !!(await W.H.waitFor(CO, () => { try { const r = window._gcApprovalSet && window._gcApprovalSet(); return r && r.groups && (r.groups.other || []).some(x => /^reacct_/.test(x.id)); } catch (e) { return false; } }, null, 15000)));
  const CF = await W.H.computer(OFF, { build: BUILD }); CRMWHO[OFF] = OFF;
  ok('C3 the office signs in', await W.H.signIn(CF, OFF, 60000));
  await W.H.waitFor(CF, () => !!window._gcSubReacct, null, 60000);
  await CF.ev(() => window._gcSubReacct.load(true));
  ok('C4 owners only: the office gets no card', (await CF.ev(() => window._gcSubReacct.rows().length)) === 0);
  await CF.close();
  await CO.ev(id => window._gcSubAcct.openSheet(id), OLD.id);
  const sh = await W.H.waitFor(CO, () => { const b = document.querySelector('[data-sa-reacct="1"]'); return b ? b.innerText : null; }, null, 20000);
  ok('C5 the account\'s 🔐 sheet: the request ("Waiting for an owner", the new contact) + ✅ / ✕ + the quick fix "🎲 Set a temporary password"', /Waiting for an owner/.test(sh || '') && /Sam Demo Jr/.test(sh || '') && /Set a temporary password/.test(sh || '')
    && await CO.ev(() => !!document.querySelector('[data-sa-reacct="1"] [data-sa-act="raok"]') && !!document.querySelector('[data-sa-reacct="1"] [data-sa-act="genpw"]')), sh);
  MAIL.length = 0;
  await CO.ev(() => window._gcSubReacct.rows()[0].approve.f());
  await W.H.waitFor(CO, () => window._gcSubReacct.list().length === 0, null, 20000);
  const P2 = () => rowData('users/' + OLD.id);
  ok('C6 ✅ Approve → a new sign-in with the same e-mail; the old one archived (turned off, kept); the same account record', !!(await until(() => ACC[SUBE] && ACC[SUBE].id !== 'auth-old' && ACC[SUBE].pw === NEWPW))
    && !!META['auth-old'].banned_until && Object.keys(ACC).some(e => /@archived\.grayco-cs\.com$/.test(e)) && P2().authUserId === ACC[SUBE].id && rowsOf('acctarch').length === 1, { acc: Object.keys(ACC), p: P2() });
  ok('C7 the card is gone; ONE e-mail ("Your new GrayCo account is ready") to the sub, none to anyone else', (await CO.ev(() => window._gcSubReacct.rows().length)) === 0 && MAIL.length === 1 && /new GrayCo account is ready/.test(MAIL[0].subject) && JSON.stringify(MAIL[0].to).includes(SUBE), MAIL.map(m => [m.subject, m.to]));
  await CO.ev(() => window._gcSubAcct.closeSheet && window._gcSubAcct.closeSheet());

  /* ═══ D ═══ */
  await P.reload();
  const rdy = await P.waitForSelector('[data-reacct-status="approved"]', { timeout: 20000 }).catch(() => null);
  ok('D1 the bid site first: "✅ Your new account is ready" (tap the e-mail\'s link, then sign in)', !!rdy && /Your new account is ready/.test(await rdy.innerText()));
  const cl = ((/href="([^"]+signup-confirm=[^"]+)"/.exec(MAIL[0].html) || [])[1] || '').replace(/&amp;/g, '&');
  const tk = decodeURIComponent((/signup-confirm=([^&"]+)/.exec(cl) || [])[1] || '');
  const cf = await call(F.sp, '', { action: 'signup-confirm', token: tk });
  ok('D2 the e-mail\'s confirm link confirms the new sign-in', cf.code === 200 && cf.b.ok === true && cf.b.approved === true, cf);
  await P.click('[data-reacct-ok]');
  await W.bidsLogin(P, SUBE, NEWPW);
  ok('D3 signs in with the password chosen on the request → the same account: the job and their earlier bid are there', await signedIn(P) && /Demo Apartment Fire Repair/.test(await body(P)) && rowData('bids/B1').userId === OLD.id);
  await logOut(P);
  await W.bidsLogin(P, SUBE, RESETPW);
  ok('D4 the old password no longer signs in', !!(await until(async () => /do not match/.test(await body(P)), 15000)));

  /* ═══ E. deny ═══ */
  const ctx2 = await mkCtx(browser);
  const Q = await newPage(ctx2, 'https://bids.test/', 'brick');
  await fillSignup(Q, DEN, 'Brick-New-5555');
  await submitBtn(Q).click(); await Q.waitForSelector('[data-reacct-start]', { timeout: 20000 }); await Q.click('[data-reacct-start]'); await submitBtn(Q).click();
  await Q.waitForSelector('[data-reacct-status="pending"]', { timeout: 20000 });
  await CO.ev(() => window._gcSubReacct.load(true));
  await W.H.waitFor(CO, () => window._gcSubReacct.rows().length === 1, null, 20000);
  await CO.ev(() => window._gcSubReacct.rows()[0].coiDeny.f());
  await W.H.waitFor(CO, () => window._gcSubReacct.list().length === 0, null, 20000);
  await Q.reload();
  const dn = await Q.waitForSelector('[data-reacct-status="denied"]', { timeout: 20000 }).catch(() => null);
  ok('E1 ✕ Deny → the bid site: "Request not approved — call the office 901-585-0944."', !!dn && /Request not approved — call the office/.test(await dn.innerText()));
  ok('E2 nothing changed for that account (its sign-in and password)', ACC[DEN] && ACC[DEN].id === 'auth-brick' && ACC[DEN].pw === 'Brick-Pass-1111');
  await Q.close();

  /* ═══ F. sign-in failure causes ═══ */
  const ctx3 = await mkCtx(browser);
  const S = await newPage(ctx3, 'https://bids.test/', 'signin');
  await W.bidsLogin(S, '9015550142', 'Whatever-1');
  ok('F1 a phone number typed as the login → "Sign in with your e-mail address … not a phone number"', !!(await until(async () => /Sign in with your e-mail address/.test(await body(S)), 10000)));
  await S.fill('input[type=email]', OFFE); await S.fill('input[type=password]', 'Off-Pass-1111'); await S.press('input[type=password]', 'Enter');
  ok('F2 a turned-off account → "This account is turned off. Please call GrayCo" (not "do not match")', !!(await until(async () => /This account is turned off/.test(await body(S)), 10000)));
  await S.fill('input[type=email]', UNC); await S.fill('input[type=password]', 'Unc-Pass-1111'); await S.press('input[type=password]', 'Enter');
  ok('F3 a sign-up not confirmed yet → "Check your e-mail to confirm it"', !!(await until(async () => /Check your e-mail to confirm|Confirm your sign-up/.test(await body(S)), 10000)));   /* LATECODE renamed the wait screen "✉️ Confirm your sign-up" */
  await S.reload();
  ok('F4 … and after a reload the sign-in screen (the refused sign-in is not kept — no "Reconnecting…" forever)', !!(await S.waitForSelector('input[type=email]', { timeout: 15000 }).catch(() => null)) && !/Reconnecting/i.test(await body(S)));
  ok('Z1 no page errors (bid site)', errs.length === 0, errs);
  ok('Z2 no pop-ups / dialogs on the bid site', dialogs === 0, dialogs);
  ok('Z3 no page errors and no dialogs in the CRM', !CO.errs.length && !CO.dialogs.length, { e: CO.errs.slice(0, 5), d: CO.dialogs.slice(0, 3) });
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 900)); }
await CO.close();
const n = R.filter(Boolean).length; console.log('\nSUBREACCT ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
