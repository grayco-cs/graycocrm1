// test_INVITEPICK.mjs <build-dir> [shot-dir] — patch INVITEPICK (owner 12/3: "invite subs i should be able to type companies here or names of
// companies pms sub names etc"). Offline: the REAL subportal.js on qaa_world's in-memory Supabase and the built bid site (subportal/) in
// Chromium. Made-up companies / people / e-mails only; e-mail is captured where it would reach Resend — nothing leaves this computer.
//   S. server: crm-subs { contacts, jobId } — staff who may work the job only (admin / estimator / office / the job's PM; field staff and a
//      sub → 403); each CRM sub's people with e-mail, ⛔ Do not use left out, ⭐ first, the e-mails already bid in; no phone numbers
//   B. the bid site (desktop): type a company → a company with 3 people → tick one; type a person; type a trade → a sub with no e-mail →
//      "add one"; Invite → one e-mail per person, to the right address, the company on the invite; already invited / bid in are marked
//      and never invited twice; "Invite all <trade> subs" lists who with ticks; ⛔ hidden; a plain e-mail still works; field staff can't
//      search (they can still type an e-mail); no dialogs / page errors
//   P. phone: the suggestions and the trade box fit (no sideways scroll)
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 800) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const mailTo = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));
const invRows = e => rowsOf('invites').filter(r => String(r.email || (r.data || {}).email).toLowerCase() === e);

/* ── the world ── */
const OWN = 'wjohnson@grayco-cs.com';
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: true, why: 'data entry (test)' }); W.H.cset('leads', []);
W.H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
W.H.cset('projects', []);
W.H.cset('vendors', [
  { id: 'SUB_delta', name: 'Delta Drywall Co', company: 'Delta Drywall Co', contact: 'Dee Delta', email: 'dee@deltadry.test', phone: '901-555-0144', isSub: true, trade: 'Drywall',
    contacts: [{ name: 'Pat Planner', email: 'pat@deltadry.test', phone: '901-555-0145', role: 'PM' }, { name: 'Eve Estimer', email: 'eve@deltadry.test', role: 'Estimator' }] },
  { id: 'SUB_star', name: 'Star Plumbing', company: 'Star Plumbing', contact: 'Sam Star', email: 'ops@starplumb.test', isSub: true, trade: 'Plumbing', subFlag: 'preferred' },
  { id: 'SUB_quiet', name: 'Quiet Masonry', company: 'Quiet Masonry', contact: 'Mo Mason', email: '', phone: '901-555-0177', isSub: true, trade: 'Masonry' },
  { id: 'SUB_bad', name: 'Bad Drywall LLC', company: 'Bad Drywall LLC', email: 'bad@baddry.test', isSub: true, trade: 'Drywall', subFlag: 'dnu' },
  { id: 'SUB_inv', name: 'Invited Drywall', company: 'Invited Drywall', email: 'already@invdry.test', isSub: true, trade: 'Drywall' },
]);
W.H.cset('subs', []);
for (const [e, n, r] of [[OWN, 'Wesley Johnson', 'admin'], ['field@grayco-cs.com', 'Fred Field', 'staff']]) {
  DB.gc_staff.push({ email: e, name: n, role: r, active: true });
  const id = 'st_' + e.split('@')[0]; putRow('users', id, { id, email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email: e });
  ACC[e] = { pw: 'Pass-' + id, id: 'auth-' + id }; TOK['tk-' + e.split('@')[0]] = e;
}
const subU = (id, email, name, company, trade) => { putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades: [trade], authUserId: 'auth-' + id, emailVerifiedAt: ago(500) }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'Sub-' + id, id: 'auth-' + id }; };
subU('u_plumb', 'dan@demoplumb.test', 'Dan Drain', 'Demo Plumbing LLC', 'Plumbing');
subU('u_hvac', 'hal@coolbreeze.test', 'Hal Heat', 'Cool Breeze HVAC', 'HVAC');
putRow('jobs', 'J1', { id: 'J1', title: 'Belltower Club', address: '1 Bell Ct', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(10), grayCoRole: 'gc', tradesSought: 'Plumbing, Drywall, Masonry',
  pmId: 'st_wjohnson', estimatorId: 'st_wjohnson', postedAt: ago(100), postedBy: OWN, createdAt: ago(100) }, { job_id: 'J1' });
putRow('bids', 'b_h1', { id: 'b_h1', jobId: 'J1', userId: 'u_hvac', userCompany: 'Cool Breeze HVAC', userName: 'Hal Heat', userEmail: 'hal@coolbreeze.test', amount: 18000, trade: 'HVAC', submittedAt: ago(19) }, { job_id: 'J1', user_id: 'u_hvac', email: 'hal@coolbreeze.test' });
putRow('invites', 'i_pre', { id: 'i_pre', jobId: 'J1', email: 'already@invdry.test', token: 'a'.repeat(32), createdAt: ago(30), createdBy: OWN, as: 'sub' }, { job_id: 'J1', email: 'already@invdry.test' });
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };

/* ═════ S. the server ═════ */
console.log('\nS. the server');
const rSub = await call('tk-u_plumb', { action: 'crm-subs', contacts: true, jobId: 'J1' });
const rField = await call('tk-field', { action: 'crm-subs', contacts: true, jobId: 'J1' });
ok('S1 a sub → 403; field staff (not admin / estimator / office / the job\'s PM) → 403, by role', rSub.code === 403 && rField.code === 403 && !rSub.b.subs && !rField.b.subs, { rSub, rField });
const rA = await call('tk-wjohnson', { action: 'crm-subs', contacts: true, jobId: 'J1' });
const subs = rA.b.subs || [], delta = subs.find(x => x.id === 'SUB_delta') || {};
ok('S2 staff: each CRM sub with its people — Delta Drywall: Dee (main), Pat (PM), Eve (Estimator), each with e-mail', rA.code === 200 && (delta.contacts || []).map(c => c.email).join() === 'dee@deltadry.test,pat@deltadry.test,eve@deltadry.test' && delta.contacts[1].role === 'PM' && delta.contacts[0].name === 'Dee Delta', delta);
ok('S3 ⛔ Do not use left out; ⭐ Preferred first; a sub with no e-mail keeps its contact name (no e-mail)', !subs.some(x => x.id === 'SUB_bad') && subs[0].id === 'SUB_star' && JSON.stringify((subs.find(x => x.id === 'SUB_quiet') || {}).contacts) === JSON.stringify([{ name: 'Mo Mason', email: '', role: '' }]), subs.map(x => [x.id, x.flag]));
ok('S4 the e-mails already bid in on the job (Cool Breeze HVAC); no phone numbers in the answer', (rA.b.onJob || []).join() === 'hal@coolbreeze.test' && !/555-01/.test(JSON.stringify(rA.b)), rA.b.onJob);
const rPlain = await call('tk-wjohnson', { action: 'crm-subs' });
ok('S5 the plain crm-subs answer (MANUALBID / linking) is unchanged: no contacts key', rPlain.code === 200 && (rPlain.b.subs || []).length === 5 && !('contacts' in rPlain.b.subs[0]) && !('onJob' in rPlain.b), rPlain.b.subs && rPlain.b.subs[0]);
const rBad = await call('tk-wjohnson', { action: 'crm-subs', contacts: true, jobId: 'NOPE' });
ok('S6 an unknown job → 404, nothing listed', rBad.code === 404 && !rBad.b.subs, rBad);

/* ═════ B. the bid site ═════ */
console.log('\nB. the bid site (desktop)');
const { chromium } = require(path.join(process.env.NODE_PATH || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = []; let dialogs = 0;
const page = async kind => { const ctx = await W.bidsCtx(browser, BUILD, F, kind); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); await p.goto('https://bids.test/'); return p; };
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const openJob = async (P, who, pw) => { await W.bidsLogin(P, who, pw); await P.waitForSelector('h3:has-text("Belltower Club")', { timeout: 30000 }); await P.click('h3:has-text("Belltower Club")'); await P.waitForSelector('[data-invite-email]', { timeout: 20000 }); };
const typeQ = async (P, v) => { await P.fill('[data-invite-email]', ''); await P.type('[data-invite-email]', v, { delay: 20 }); };
const fits = P => P.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
try {
  const A = await page('desktop');
  await openJob(A, OWN, 'Pass-st_wjohnson');
  ok('B0 the invite box: one search box "Company, person, trade or e-mail" + Invite; "Invite all <trade> subs" chips for the job\'s trades', /Company, person, trade or e-mail/.test(await A.getAttribute('[data-invite-email]', 'placeholder'))
    && !(await A.$('[data-invite-company]')) && !!(await A.$('[data-ip-trade="Plumbing"]')) && !!(await A.$('[data-ip-trade="Drywall"]')) && /Invite all Masonry subs/.test(await text(A, '[data-ip-trades]')));

  /* a company with 3 people → tick one */
  await typeQ(A, 'delta');
  await A.waitForSelector('[data-ip-hit="c:SUB_delta"]', { timeout: 15000 });
  ok('B1 typing a company ("delta") → Delta Drywall Co — 3 people · Drywall (patch SUBCO: the row = all of them; each person under it; tick who ▸)', /Delta Drywall Co — 3 people.*Drywall/.test(await text(A, '[data-ip-hit="c:SUB_delta"]')) && (await A.getAttribute('[data-ip-hit="c:SUB_delta"]', 'data-ip-state')) === 'company');
  if (SHOTS) await A.locator('[data-ip]').screenshot({ path: path.join(SHOTS, 'invitepick_company.png') });
  await A.click('[data-ip-tickwho="c:SUB_delta"]');
  await A.waitForSelector('[data-ip-box="c:SUB_delta"]');
  const boxTxt = await text(A, '[data-ip-box="c:SUB_delta"]');
  ok('B2 the company box lists its people with role and 📧 e-mail, none ticked yet; "All at this company"', /Dee Delta.*dee@deltadry\.test/s.test(boxTxt) && /Pat Planner \(PM\).*pat@deltadry\.test/s.test(boxTxt) && /Eve Estimer \(Estimator\)/.test(boxTxt)
    && !(await A.isChecked('[data-ip-tick="pat@deltadry.test"]')) && !!(await A.$('[data-ip-coall]')), boxTxt);
  await A.check('[data-ip-tick="pat@deltadry.test"]'); await A.click('[data-ip-boxadd]');
  await A.waitForSelector('[data-ip-sel="pat@deltadry.test"]');
  ok('B3 tick Pat → "To invite": Delta Drywall Co · Pat Planner · pat@… (only Pat)', (await A.$$('[data-ip-sel]')).length === 1 && /Delta Drywall Co.*Pat Planner.*pat@deltadry\.test/.test(await text(A, '[data-ip-sel="pat@deltadry.test"]')));

  /* a person by name */
  await typeQ(A, 'sam st');
  await A.waitForSelector('[data-ip-hit="c:SUB_star:0"]', { timeout: 10000 });
  ok('B4 typing a person ("sam st") → ⭐ Star Plumbing · Sam Star · Plumbing · 📧 ops@starplumb.test', /⭐ Star Plumbing.*Sam Star.*Plumbing.*📧 ops@starplumb\.test/.test(await text(A, '[data-ip-hit="c:SUB_star:0"]')));
  await A.click('[data-ip-hit="c:SUB_star:0"]');
  ok('B5 tapping a person puts them on the list and clears the box', !!(await A.waitForSelector('[data-ip-sel="ops@starplumb.test"]', { timeout: 5000 }).catch(() => null)) && (await A.inputValue('[data-invite-email]')) === '');
  await A.click('[data-ip-unsel="ops@starplumb.test"]');
  ok('B6 ✕ takes someone off the list', !(await A.$('[data-ip-sel="ops@starplumb.test"]')));

  /* a trade → a sub with no e-mail → add one */
  await typeQ(A, 'masonry');
  await A.waitForSelector('[data-ip-hit="c:SUB_quiet:0"]', { timeout: 10000 });
  ok('B7 typing a trade ("masonry") → Quiet Masonry · Mo Mason · 📵 no e-mail — add one', /Quiet Masonry.*Mo Mason.*📵 no e-mail — add one/.test(await text(A, '[data-ip-hit="c:SUB_quiet:0"]')) && (await A.getAttribute('[data-ip-hit="c:SUB_quiet:0"]', 'data-ip-state')) === 'nomail');
  await A.click('[data-ip-hit="c:SUB_quiet:0"]');
  await A.waitForSelector('[data-ip-nomail="c:SUB_quiet:0"]');
  await A.fill('[data-ip-nomail="c:SUB_quiet:0"]', 'not-an-email'); await A.click('[data-ip-nomail-add="c:SUB_quiet:0"]');
  ok('B8 a bad e-mail is refused inline', /full e-mail/.test(await text(A, '[data-ip-msg]')) && !(await A.$('[data-ip-sel="not-an-email"]')));
  await A.fill('[data-ip-nomail="c:SUB_quiet:0"]', 'Mo@QuietMason.test'); await A.click('[data-ip-nomail-add="c:SUB_quiet:0"]');
  ok('B9 the e-mail typed for the sub with none goes on the list with its company', /Quiet Masonry.*Mo Mason.*mo@quietmason\.test/.test(await text(A, '[data-ip-sel="mo@quietmason.test"]')));

  /* Invite → one e-mail each, to the right address */
  let m0 = MAIL.length;
  await A.click('[data-invite-send]');
  ok('B10 Invite → the invite e-mail to Pat and Mo once each (⏸ data-entry mode on, as today); nobody else at Delta', !!(await until(() => mailTo('pat@deltadry.test').length === 1 && mailTo('mo@quietmason.test').length === 1))
    && MAIL.length - m0 === 2 && !mailTo('dee@deltadry.test').length && !mailTo('eve@deltadry.test').length && /invited you to bid: Belltower Club/.test(mailTo('pat@deltadry.test')[0].subject), MAIL.slice(m0).map(m => [m.to, m.subject]));
  const ip = invRows('pat@deltadry.test')[0] || {}, im = invRows('mo@quietmason.test')[0] || {};
  ok('B11 one invite row each, with the company (Delta Drywall Co / Quiet Masonry), as sub, ✉ e-mailed', invRows('pat@deltadry.test').length === 1 && invRows('mo@quietmason.test').length === 1 && ip.data.company === 'Delta Drywall Co' && im.data.company === 'Quiet Masonry' && ip.data.as === 'sub' && !!ip.data.mailedAt, [ip.data, im.data]);
  await A.waitForSelector('[data-invite-row="pat@deltadry.test"]:has-text("e-mailed")', { timeout: 10000 });
  ok('B12 the list empties; the invited rows show ✉ e-mailed', !(await A.$('[data-ip-tray]')) && /Delta Drywall Co/.test(await text(A, '[data-invite-row="pat@deltadry.test"]')));

  /* already invited / on the job: marked, not invited twice */
  await typeQ(A, 'delta'); await A.waitForSelector('[data-ip-hit="c:SUB_delta"]'); await A.click('[data-ip-tickwho="c:SUB_delta"]'); await A.waitForSelector('[data-ip-box="c:SUB_delta"]');
  ok('B13 Pat is now marked ✓ invited (tick box off-limits)', (await A.getAttribute('[data-ip-row="pat@deltadry.test"]', 'data-ip-state')) === 'invited' && await A.isDisabled('[data-ip-tick="pat@deltadry.test"]'));
  await A.click('[data-ip-coall]');
  ok('B14 "All at this company" adds only the two not invited yet (Dee, Eve)', (await A.$$eval('[data-ip-sel]', l => l.map(e => e.getAttribute('data-ip-sel')).sort().join())) === 'dee@deltadry.test,eve@deltadry.test');
  await A.click('[data-ip-unsel="dee@deltadry.test"]'); await A.click('[data-ip-unsel="eve@deltadry.test"]');
  await typeQ(A, 'invited dr');
  await A.waitForSelector('[data-ip-hit="c:SUB_inv:0"]');
  await A.click('[data-ip-hit="c:SUB_inv:0"]');
  ok('B15 a sub invited before is marked ✓ invited and tapping does nothing', (await A.getAttribute('[data-ip-hit="c:SUB_inv:0"]', 'data-ip-state')) === 'invited' && /✓ invited/.test(await text(A, '[data-ip-hit="c:SUB_inv:0"]')) && !(await A.$('[data-ip-tray]')));
  await typeQ(A, 'cool');
  await A.waitForSelector('[data-ip-hit^="u:u_hvac"]');
  ok('B16 a bid-site account with a bid in → "✓ bid in — on the job" (Cool Breeze HVAC · Hal Heat · HVAC)', /Cool Breeze HVAC.*Hal Heat.*HVAC.*bid in/s.test(await text(A, '[data-ip-hit^="u:u_hvac"]')) && (await A.getAttribute('[data-ip-hit^="u:u_hvac"]', 'data-ip-state')) === 'onjob');
  m0 = MAIL.length;
  await typeQ(A, 'already@invdry.test'); await A.click('[data-invite-send]');
  await sleep(1200);
  ok('B17 typing an already-invited e-mail + Invite → not sent again, said inline', MAIL.length === m0 && invRows('already@invdry.test').length === 1 && /already invited/.test(await text(A, '[data-ip-msg]')), await text(A, '[data-ip-msg]'));
  await typeQ(A, 'bad dry');
  await sleep(600);
  ok('B18 ⛔ Do not use subs are never offered', !(await A.$('[data-ip-hit^="c:SUB_bad"]')) && !!(await A.$('[data-ip-nohit]')));

  /* "Invite all Plumbing subs" */
  await A.fill('[data-invite-email]', '');
  await A.click('[data-ip-trade="Plumbing"]');
  await A.waitForSelector('[data-ip-box="trade:Plumbing"] [data-ip-row]');
  const rows = await A.$$eval('[data-ip-box="trade:Plumbing"] [data-ip-row]', l => l.map(e => e.getAttribute('data-ip-row')));
  ok('B19 "Invite all Plumbing subs" lists who would be invited, ⭐ first (Star Plumbing, Demo Plumbing LLC), each ticked', rows.join() === 'ops@starplumb.test,dan@demoplumb.test' && await A.isChecked('[data-ip-tick="ops@starplumb.test"]') && await A.isChecked('[data-ip-tick="dan@demoplumb.test"]'), rows);
  if (SHOTS) await A.locator('[data-ip]').screenshot({ path: path.join(SHOTS, 'invitepick_trade.png') });
  await A.uncheck('[data-ip-tick="dan@demoplumb.test"]');
  await A.click('[data-ip-boxadd]');
  m0 = MAIL.length;
  await A.click('[data-invite-send]');
  ok('B20 untick one → only Star Plumbing is invited, once', !!(await until(() => mailTo('ops@starplumb.test').length === 1)) && (await sleep(800), MAIL.length - m0 === 1) && !mailTo('dan@demoplumb.test').length && invRows('ops@starplumb.test').length === 1 && invRows('ops@starplumb.test')[0].data.company === 'Star Plumbing');
  await A.click('[data-ip-trade="Drywall"]');
  await A.waitForSelector('[data-ip-box="trade:Drywall"] [data-ip-row]');
  ok('B21 the Drywall box: Delta (Dee ticked as the company\'s first person; Pat ✓ invited), Invited Drywall ✓ invited, no ⛔ sub', (await A.getAttribute('[data-ip-box="trade:Drywall"] [data-ip-row="already@invdry.test"]', 'data-ip-state')) === 'invited'
    && await A.isChecked('[data-ip-tick="dee@deltadry.test"]') && !(await A.isChecked('[data-ip-tick="eve@deltadry.test"]')) && (await A.getAttribute('[data-ip-box="trade:Drywall"] [data-ip-row="pat@deltadry.test"]', 'data-ip-state')) === 'invited' && !(await A.$('[data-ip-row="bad@baddry.test"]')));
  await A.click('[data-ip-boxclose]');

  /* a plain e-mail, as before */
  m0 = MAIL.length;
  await A.fill('[data-invite-email]', 'plain@newsub.test'); await A.click('[data-invite-send]');
  ok('B22 a plain e-mail + Invite still works in one step (the e-mail, one invite row ✉ e-mailed)', !!(await until(() => mailTo('plain@newsub.test').length === 1)) && !!(await A.waitForSelector('[data-invite-row="plain@newsub.test"]:has-text("e-mailed")', { timeout: 10000 }).catch(() => null)) && invRows('plain@newsub.test').length === 1);
  ok('B23 no popups / dialogs, no page errors', dialogs === 0 && errs.length === 0, { dialogs, errs });
  await A.context().close();

  /* field staff: no sub list, an e-mail still works */
  const Fd = await page('desktop');
  await openJob(Fd, 'field@grayco-cs.com', 'Pass-st_field');
  await typeQ(Fd, 'delta');
  await Fd.waitForSelector('[data-ip-denied]', { timeout: 10000 });
  ok('B24 staff who may not work the job: "Only an admin, an estimator, the office or this job\'s PM can search…" and no suggestions', /Only an admin/.test(await text(Fd, '[data-ip-denied]')) && !(await Fd.$('[data-ip-hit]')) && !(await Fd.$('[data-ip-trades]')));
  await Fd.context().close();

  /* P. phone */
  console.log('\nP. phone');
  const P = await page('phone');
  await openJob(P, OWN, 'Pass-st_wjohnson');
  await P.locator('[data-invite-email]').scrollIntoViewIfNeeded();
  await typeQ(P, 'delta');
  await P.waitForSelector('[data-ip-hit="c:SUB_delta"]', { timeout: 15000 });
  ok('P1 phone: the suggestions fit the screen (no sideways scroll)', await fits(P) && await P.evaluate(() => { const r = document.querySelector('[data-ip-hits]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }));
  await P.click('[data-ip-tickwho="c:SUB_delta"]'); await P.waitForSelector('[data-ip-box="c:SUB_delta"]');
  await P.click('[data-ip-coall]');
  await P.fill('[data-invite-email]', ''); await P.click('[data-ip-trade="Drywall"]'); await P.waitForSelector('[data-ip-box="trade:Drywall"] [data-ip-row]');
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'invitepick_phone.png'), fullPage: false });
  ok('P2 phone: the company box, the "To invite" list and the trade box fit (no sideways scroll)', await fits(P) && !!(await P.$('[data-ip-sel="eve@deltadry.test"]')) && await P.evaluate(() => { const r = document.querySelector('[data-ip-box]').getBoundingClientRect(); return r.right <= innerWidth + 1; }));
  ok('P3 phone: no dialogs, no page errors', dialogs === 0 && errs.length === 0, { dialogs, errs });
} finally { await browser.close(); }
const n = R.filter(Boolean).length; console.log('INVITEPICK ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
