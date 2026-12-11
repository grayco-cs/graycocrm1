// test_BIDKINDS.mjs <build-dir> [shot-dir] — patch BIDKINDS (owner: "separate sections for Commercial bids and Residential bids … all
// residential jobs go in their own section"; "subs mark what types of work they do"; "residential bid jobs default to private").
// The built bid site (subportal/) in Chromium against the REAL subportal.js / bid-hub.js on qaa_world's in-memory Supabase. Made-up data
// only; offline; no e-mail / text is sent (PORTAL_MAIL_OFF).
//   1. the job list: 🏢 Commercial bids and 🏠 Residential bids sections (staff and sub); no residential job → "No residential bids right now"
//   2. a sub's types of work: saved on their profile (unknown ones dropped), at sign-up too; the sign-up chips; staff see them
//   3. a residential job starts 🔒 private (new on the bid site, a published draft, the CRM's 📢 post); the Add Job form picks 🔒 Private
//   4. the API: a private residential job reaches only the invited sub — never another sub
//   5. (owner 12/11) two preferred groups — ⭐ Commercial preferred / 🏠 Residential preferred: the old ⭐ Preferred is Commercial only
//      (migration), staff star either group (subs cannot, and never see them), ⛔ Do not use beats both; a private job's invite picker
//      offers "Invite <its group> (N)" (picks + the usual confirm — nothing sent here); staff phones only to a sub preferred in THAT job's
//      group, the staff list outside a job to a sub preferred in either
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (p, n, sel) => { if (!SHOTS) return; if (sel) { const el = await p.$(sel); if (el) { await el.screenshot({ path: path.join(SHOTS, n + '.png') }).catch(() => {}); return; } } await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }).catch(() => {}); };
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(250); } return false; };
W.install();
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.resetCloud(); W.H.cset('projects', []); W.H.cset('leads', []); W.H.cset('schedule', []);
const EST = 'est.demo@grayco-cs.com';
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }, { id: 'c_est', name: 'Est Demo', email: EST, role: 'Estimator', phone: '901-555-0142', active: true }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Est Demo', role: 'estimator', active: true });
putRow('users', 'st_est_demo', { id: 'st_est_demo', email: EST, name: 'Est Demo', phone: '901-555-0142', role: 'admin', approved: true, title: 'Estimator', company: 'GrayCo Construction Services' }, { user_id: 'st_est_demo', email: EST });
/* the CRM's subs: Demo Air Co is ⭐ Preferred there (the old flag → Commercial preferred), Other Air LLC plain, Nope Co ⛔ Do not use */
W.H.cset('vendors', [{ id: 'v_a', name: 'Demo Air Co', company: 'Demo Air Co', email: 'a@sub.test', isSub: true, trade: 'HVAC', subFlag: 'preferred', subFlagAt: new Date(Date.now() - 48 * 3600e3).toISOString() },
  { id: 'v_b', name: 'Other Air LLC', company: 'Other Air LLC', email: 'b@sub.test', isSub: true, trade: 'HVAC' },
  { id: 'v_c', name: 'Third Air Inc', company: 'Third Air Inc', email: 'c@sub.test', isSub: true, trade: 'HVAC' },
  { id: 'v_dnu', name: 'Nope Co', company: 'Nope Co', email: 'nope@sub.test', isSub: true, trade: 'HVAC', subFlag: 'dnu' }]);
W.H.cset('subs', []);
putRow('users', 'st_owner', { id: 'st_owner', email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: 'owner@grayco-cs.com' });
const sub = (id, email, company, extra) => { putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, name: company + ' Person', company, trades: ['HVAC'], authUserId: 'auth-' + id, serviceAreas: ['shelby'], finishedAt: now }, extra || {}), { user_id: id, email }); putRow('subdocs', id, { items: [] }, { user_id: id }); };
sub('u_a', 'a@sub.test', 'Demo Air Co');
sub('u_b', 'b@sub.test', 'Other Air LLC', { workTypes: ['residential'] });
sub('u_c', 'c@sub.test', 'Third Air Inc');
ACC['owner@grayco-cs.com'] = { pw: 'Admin-Pass-1', id: 'auth-owner' }; ACC['a@sub.test'] = { pw: 'Sub-Pass-1', id: 'auth-u_a' }; ACC['b@sub.test'] = { pw: 'Sub-Pass-2', id: 'auth-u_b' };
TOK['tk-owner'] = 'owner@grayco-cs.com'; TOK['tk-a'] = 'a@sub.test'; TOK['tk-b'] = 'b@sub.test'; TOK['tk-c'] = 'c@sub.test';
const job = (id, x) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), pmId: 'st_owner', estimatorId: 'st_owner', grayCoRole: 'gc', tradesSought: 'HVAC', createdAt: now, postedAt: now, postedBy: 'owner@grayco-cs.com' }, x), { job_id: id });
job('C1', { title: 'Demo Office HVAC', address: '1 Demo Way, Memphis, TN' });
job('C2', { title: 'Demo Apartments HVAC', address: '2 Demo Way, Memphis, TN', projectType: 'multifamily' });
job('C9', { title: 'Demo Bank Private', address: '9 Demo Way, Memphis, TN', visibility: 'private' });   /* a private commercial job (its invite button) */
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const jobsOf = async tok => ((await call(tok, { action: 'load', keys: ['jobs'] })).b.data || {}).jobs || [];

/* ═══ server: the rules (_lib/bidkinds.js) ═══ */
const BK = require(path.join(BUILD, 'netlify/functions/_lib/bidkinds.js'));
ok('S1 kind: only projectType "residential" is residential; nothing set / commercial / multifamily → commercial', BK.isResidential({ projectType: 'Residential' }) && !BK.isResidential({}) && !BK.isResidential({ projectType: 'commercial' }) && !BK.isResidential({ projectType: 'multifamily' }));
ok('S2 a sub\'s types: known ones only, each once, in order', JSON.stringify(BK.cleanWorkTypes(['government', 'bogus', 'residential', 'residential'])) === '["residential","government"]');
const pv = BK.postVisibility('public', null, 'residential'), pv2 = BK.postVisibility('public', { projectType: 'residential', status: 'open', visibility: 'private' }), pv3 = BK.postVisibility('public', null, 'commercial'), pv4 = BK.postVisibility('public', { projectType: 'residential', status: 'draft', draft: true });
ok('S3 the CRM\'s 📢 post: a residential job going ON the portal starts private (new or a draft); one already on the portal keeps staff\'s pick; commercial unchanged', pv.vis === 'private' && pv.forced && pv2.vis === 'public' && pv3.vis === 'public' && !pv3.forced && pv4.vis === 'private');

/* ═══ sub types of work: saved ═══ */
let r = await call('tk-a', { action: 'save', key: 'users', upsert: [Object.assign({}, rowData('users/u_a'), { workTypes: ['commercial', 'nope', 'residential'] })] });
ok('T1 a sub saves their types of work → stored on their own profile, unknown ones dropped', r.code === 200 && JSON.stringify(rowData('users/u_a').workTypes) === '["residential","commercial"]', { r, wt: rowData('users/u_a').workTypes });
r = await call('tk-a', { action: 'save', key: 'users', upsert: [Object.assign({}, rowData('users/u_a'), { workTypes: undefined })] });
ok('T2 optional: a save without it (an older account) is fine and keeps what they had', r.code === 200 && JSON.stringify(rowData('users/u_a').workTypes) === '["residential","commercial"]', rowData('users/u_a'));
r = await call('', { action: 'register', email: 'new@sub.test', password: 'Sub-Pass-111', profile: { description: 'We do this trade on commercial and residential jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Nina New', company: 'Newco Drywall', acctType: 'sub', trades: ['Drywall'], workTypes: ['multifamily', 'industrial', 'x'] } });
const nu = (W.rowsOf('users').find(x => x.email === 'new@sub.test') || {}).data || {};
ok('T3 sign-up: the chips go with the sign-up and are kept on the new profile', r.code === 200 && JSON.stringify(nu.workTypes) === '["multifamily","industrial"]', { r: r.b, wt: nu.workTypes });
r = await call('', { action: 'register', email: 'old@sub.test', password: 'Sub-Pass-222', profile: { description: 'We do this trade on commercial and residential jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Olly Old', company: 'Oldco Paint', acctType: 'sub', trades: ['Painting'] } });
ok('T4 … and a sign-up without any is not blocked (no field stored)', r.code === 200 && ((W.rowsOf('users').find(x => x.email === 'old@sub.test') || {}).data || {}).workTypes === undefined, r.b);

/* ═══ residential defaults private (server) ═══ */
const base = (id, x) => Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(15), pmId: 'st_owner', estimatorId: 'st_owner', grayCoRole: 'gc', tradesSought: 'HVAC', createdAt: now, createdBy: 'st_owner', createdByName: 'Demo Owner', tradeScopes: [], plans: [], scopeDocs: [], specDocs: [] }, x);
r = await call('tk-owner', { action: 'save', key: 'jobs', upsert: [base('R1', { title: 'Demo House Remodel', address: '9 Demo Ln, Memphis, TN', projectType: 'residential' })] });
ok('P1 a NEW residential job saved as public by an old page (no staff pick) → stored 🔒 private', r.code === 200 && (rowData('jobs/R1') || {}).visibility === 'private', rowData('jobs/R1'));
r = await call('tk-owner', { action: 'save', key: 'jobs', upsert: [base('R2', { title: 'Demo Porch Rebuild', projectType: 'residential', _resPublic: true })] });
ok('P2 staff picked 🌐 Public on the form → public (staff can switch it)', r.code === 200 && (rowData('jobs/R2') || {}).visibility === 'public' && rowData('jobs/R2')._resPublic === undefined, rowData('jobs/R2'));
r = await call('tk-owner', { action: 'save', key: 'jobs', upsert: [base('C3', { title: 'Demo Retail Fit-out' })] });
ok('P3 commercial keeps today\'s default (public stays public)', (rowData('jobs/C3') || {}).visibility === 'public');
putRow('jobs', 'R3', base('R3', { title: 'Demo Kitchen Draft', projectType: 'residential', status: 'draft', draft: true, visibility: 'private' }), { job_id: 'R3' });
r = await call('tk-owner', { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/R3'), { _publish: true, status: 'open', draft: false, visibility: 'public' })] });
ok('P4 ▶ Publish on a residential draft → open and 🔒 private (a commercial draft still goes public)', (rowData('jobs/R3') || {}).status === 'open' && rowData('jobs/R3').visibility === 'private' && rowData('jobs/R3').draft === false, rowData('jobs/R3'));
/* R2 back to private and gone from the test lists (keep the world simple) */
putRow('jobs', 'R2', Object.assign({}, rowData('jobs/R2'), { status: 'archived', archivedAt: now }), { job_id: 'R2' });
putRow('jobs', 'R3', Object.assign({}, rowData('jobs/R3'), { status: 'archived', archivedAt: now }), { job_id: 'R3' });
putRow('jobs', 'C3', Object.assign({}, rowData('jobs/C3'), { status: 'archived', archivedAt: now }), { job_id: 'C3' });
/* R1 parked (archived) so the first browser pass has NO residential job (the empty state); put back below */
const r1Saved = Object.assign({}, rowData('jobs/R1'));
putRow('jobs', 'R1', Object.assign({}, r1Saved, { status: 'archived', archivedAt: now }), { job_id: 'R1' });

/* ═══ 5. the two preferred groups (server) ═══ */
const favs = async () => (await call('tk-owner', { action: 'sub-favs' })).b;
const inF = (l, e) => (l || []).some(f => f.email === e);
let fz = await favs();
ok('G1 migration: the CRM\'s old ⭐ Preferred (Demo Air Co) is ⭐ Commercial preferred only — not 🏠 Residential', inF(fz.favs, 'a@sub.test') && !inF(fz.favsRes, 'a@sub.test') && !inF(fz.favs, 'b@sub.test'), fz);
r = await call('tk-owner', { action: 'sub-star', email: 'b@sub.test', crmId: 'v_b', company: 'Other Air LLC', on: true, group: 'residential' });
fz = await favs();
ok('G2 staff star Other Air 🏠 Residential preferred → in that group only', r.code === 200 && inF(fz.favsRes, 'b@sub.test') && !inF(fz.favs, 'b@sub.test'), { r: r.b, fz });
await call('tk-owner', { action: 'sub-star', email: 'a@sub.test', crmId: 'v_a', company: 'Demo Air Co', on: true, group: 'residential' }); const both = await favs();
await call('tk-owner', { action: 'sub-star', email: 'a@sub.test', crmId: 'v_a', company: 'Demo Air Co', on: false, group: 'residential' }); fz = await favs();
ok('G3 one sub can be in both groups, and taking it off one leaves the other', inF(both.favs, 'a@sub.test') && inF(both.favsRes, 'a@sub.test') && inF(fz.favs, 'a@sub.test') && !inF(fz.favsRes, 'a@sub.test'), { both, fz });
r = await call('tk-owner', { action: 'sub-star', email: 'nope@sub.test', crmId: 'v_dnu', company: 'Nope Co', on: true, group: 'residential' });
const cs = ((await call('tk-owner', { action: 'crm-subs', withPending: true })).b.subs || []), nope = cs.find(x => x.id === 'v_dnu') || {}, va = cs.find(x => x.id === 'v_a') || {}, vb = cs.find(x => x.id === 'v_b') || {};
ok('G4 ⛔ Do not use beats both groups (refused, and never read as preferred)', r.code === 409 && nope.flag === 'dnu' && !nope.flagRes, { r: r.b, nope });
ok('G5 the CRM sub list carries both groups for the pickers (Demo Air ⭐, Other Air 🏠)', va.flag === 'preferred' && !va.flagRes && vb.flagRes === 'preferred' && vb.flag !== 'preferred', { va, vb });
const sf = await call('tk-b', { action: 'sub-favs' }), ss = await call('tk-b', { action: 'sub-star', email: 'b@sub.test', on: true, group: 'commercial' });
ok('G6 a sub can neither read nor set the groups (403)', sf.code === 403 && ss.code === 403, { sf: sf.code, ss: ss.code });
const FVL = require(path.join(BUILD, 'netlify/functions/_lib/subfav.js')), lg = await FVL.log(10);
ok('G7 every change is logged with who / when / group', lg.some(x => x.email === 'b@sub.test' && x.group === 'residential' && x.by === 'owner@grayco-cs.com' && x.at), lg.slice(0, 3));

/* ═══ browser ═══ */
const { chromium } = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = [];
const page = async (kind) => { const ctx = await W.bidsCtx(browser, BUILD, F, kind || 'desktop', { deviceScaleFactor: 2 }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); await p.goto('https://bids.test/'); return p; };
const sections = p => p.evaluate(() => [...document.querySelectorAll('[data-kind-section]')].map(s => ({ kind: s.getAttribute('data-kind-section'), titles: [...s.querySelectorAll('h3')].map(h => h.textContent.trim()), empty: (s.querySelector('[data-kind-empty]') || {}).textContent || '' })));
try {
  /* 1. staff: the two sections, residential empty */
  const A = await page();
  await W.bidsLogin(A, 'owner@grayco-cs.com', 'Admin-Pass-1');
  await A.waitForSelector('[data-kind-section="residential"]', { timeout: 30000 });
  let sx = await sections(A);
  ok('U1 staff: 🏢 Commercial bids first (the plain and the multifamily job), then 🏠 Residential bids', sx.length === 2 && sx[0].kind === 'commercial' && sx[1].kind === 'residential' && sx[0].titles.some(t => /Demo Office HVAC/.test(t)) && sx[0].titles.some(t => /Demo Apartments HVAC/.test(t)), sx);
  ok('U2 staff: no residential bids → "No residential bids right now"', sx[1].titles.length === 0 && /No residential bids right now/.test(sx[1].empty), sx[1]);
  await shot(A, 'staff_sections_empty_residential');
  await shot(A, 'empty_residential_state', '[data-kind-section="residential"]');
  /* 1b. the sub's view */
  const B = await page();
  await W.bidsLogin(B, 'b@sub.test', 'Sub-Pass-2');
  await B.waitForSelector('[data-kind-section="residential"]', { timeout: 30000 });
  sx = await sections(B);
  ok('U3 sub: the same two sections; residential empty', sx.length === 2 && sx[0].titles.some(t => /Demo Office HVAC/.test(t)) && /No residential bids right now/.test(sx[1].empty), sx);
  await shot(B, 'sub_sections_empty_residential');

  /* 3. the Add Job form: Residential → 🔒 Private picked */
  await A.click('[data-nav="addJob"]').catch(() => {});
  await A.waitForSelector('[data-bidtype="residential"]', { timeout: 15000 });
  const visOf = () => A.evaluate(() => { const b = [...document.querySelectorAll('button')].filter(x => /^🔒\s*Private/.test(x.textContent.trim()) || /^🌐\s*Public/.test(x.textContent.trim())); const on = b.find(x => /212, 160, 23/.test(getComputedStyle(x).borderColor)); return on ? (/Private/.test(on.textContent) ? 'private' : 'public') : ''; });
  const before = await visOf();
  await A.click('[data-bidtype="residential"]'); await sleep(300);
  const after = await visOf();
  ok('U4 Add Job: picking 🏠 Residential switches Visibility to 🔒 Private (it was 🌐 Public for commercial)', before === 'public' && after === 'private', { before, after });
  await A.locator('[data-bidtype-pick]').scrollIntoViewIfNeeded().catch(() => {}); await A.evaluate(() => window.scrollBy(0, -120));
  await shot(A, 'residential_private_default');

  /* 4. a private residential job: only the invited sub gets it from the API */
  putRow('jobs', 'R1', r1Saved, { job_id: 'R1' });
  putRow('invites', 'inv_r1_a', { id: 'inv_r1_a', jobId: 'R1', email: 'a@sub.test', at: now, by: 'owner@grayco-cs.com' }, { job_id: 'R1', email: 'a@sub.test' });
  const ja = (await jobsOf('tk-a')).map(j => j.id), jb = (await jobsOf('tk-b')).map(j => j.id);
  ok('V1 API: the invited sub gets the private residential job', ja.includes('R1') && ja.includes('C1'), ja);
  ok('V2 API: a sub NOT invited never gets it (even one who marked Residential)', !jb.includes('R1') && jb.includes('C1'), jb);
  putRow('plans', 'R1', { items: [{ name: 'House plan A-1.pdf', fileRef: 'staff/r1/a1.pdf' }] }, { job_id: 'R1' });
  const gb = await call('tk-b', { action: 'load', keys: ['plans:R1'] }), ga = await call('tk-a', { action: 'load', keys: ['plans:R1'] });
  const items = x => { const d = (x.b && x.b.data && x.b.data['plans:R1']) || null; return d && Array.isArray(d.items) ? d.items.length : Array.isArray(d) ? d.length : 0; };
  ok('V3 API: its plans by job id — the invited sub gets them, the other sub nothing', items(ga) > 0 && items(gb) === 0, { a: ga.code, b: gb.code, ab: JSON.stringify(gb.b).slice(0, 200) });

  /* staff list again: the residential job in its own section, 🔒 private */
  await A.click('[data-nav="jobs"]'); await A.reload(); await W.bidsLogin(A, 'owner@grayco-cs.com', 'Admin-Pass-1').catch(() => {});
  await until(async () => ((await sections(A))[1] || { titles: [] }).titles.length > 0, 30000);
  sx = await sections(A);
  ok('U5 staff: "Demo House Remodel" is under 🏠 Residential bids (not commercial)', sx[1] && sx[1].titles.some(t => /Demo House Remodel/.test(t)) && !sx[0].titles.some(t => /Demo House Remodel/.test(t)), sx);
  await shot(A, 'staff_sections_with_residential');
  const A2 = await page(); await W.bidsLogin(A2, 'a@sub.test', 'Sub-Pass-1');
  await A2.waitForSelector('[data-kind-section="residential"] h3', { timeout: 30000 }).catch(() => {});
  sx = await sections(A2);
  ok('U6 the invited sub: the residential job under 🏠 Residential bids', sx[1] && sx[1].titles.some(t => /Demo House Remodel/.test(t)), sx);
  await shot(A2, 'sub_sections_with_residential');
  /* the staff job page: Bid type + 🔒 private */
  await A.click('h3:has-text("Demo House Remodel")'); await A.waitForSelector('[data-bidtype-show]', { timeout: 15000 });
  const jp = await A.evaluate(() => ({ bt: document.querySelector('[data-bidtype-show]').getAttribute('data-bidtype-show'), vis: (document.querySelector('[data-vis-toggle]') || {}).textContent || '' }));
  ok('U7 staff job page: Bid type 🏠 Residential, Visibility 🔒 Private (one click to make it public)', jp.bt === 'residential' && /Private/.test(jp.vis), jp);
  await A.locator('[data-bidtype-show]').scrollIntoViewIfNeeded().catch(() => {});
  await shot(A, 'residential_job_private_staff_page');

  /* 2. the sign-up chips + staff sees the types */
  const S = await page();
  await S.waitForSelector('input[type=email]', { timeout: 30000 });
  await S.click('button[role=tab]:has-text("Request Access")');
  await S.waitForSelector('[data-worktypes="signup"]', { timeout: 15000 });
  await S.click('[data-worktypes="signup"] [data-worktype="residential"]'); await S.click('[data-worktypes="signup"] [data-worktype="commercial"]');
  const chips = await S.evaluate(() => [...document.querySelectorAll('[data-worktypes="signup"] [data-worktype]')].map(b => b.getAttribute('data-worktype') + '=' + b.getAttribute('aria-pressed')));
  ok('U8 sign-up: five "Types of work" chips, multi-select', chips.length === 5 && chips.filter(c => /=true$/.test(c)).length === 2, chips);
  await S.locator('[data-worktypes="signup"]').scrollIntoViewIfNeeded(); await S.evaluate(() => window.scrollBy(0, 120));
  await shot(S, 'signup_type_chips');
  await A.click('[data-nav="subs"]').catch(() => {});
  await A.waitForSelector('[data-worktype-pill]', { timeout: 15000 }).catch(() => {});
  const pills = await A.evaluate(() => [...document.querySelectorAll('[data-worktype-pill]')].map(x => x.getAttribute('data-worktype-pill')));
  ok('U9 staff Approved Subs: each sub\'s types of work show', pills.includes('residential') && pills.includes('commercial'), pills);
  await shot(A, 'staff_sub_list_types');
  /* 5. the two star controls (Approved Subs card + 👤 Profile) */
  await A.waitForSelector('[data-sub-star-res="u_b"]', { timeout: 15000 });
  const st = await A.evaluate(() => ['u_a', 'u_b'].map(id => [id, (document.querySelector('[data-sub-star="' + id + '"]') || {}).getAttribute?.('data-fav-on'), (document.querySelector('[data-sub-star-res="' + id + '"]') || {}).getAttribute?.('data-fav-on')].join(':')));
  ok('U11 Approved Subs: two controls per sub — Demo Air ⭐ on / 🏠 off, Other Air ⭐ off / 🏠 on', st.includes('u_a:1:0') && st.includes('u_b:0:1'), st);
  await A.evaluate(() => { const c = document.querySelector('[data-prefstars="u_b"]'); c.closest('div[style*="border"]') ? c.closest('div[style*="border"]').scrollIntoView({ block: 'center' }) : c.scrollIntoView({ block: 'center' }); });
  await shot(A, 'star_controls_sub_list');
  await A.click('[data-profile-open="u_b"]'); await A.waitForSelector('[data-profile-pref="u_b"]', { timeout: 10000 });
  await A.locator('[data-profile-pref="u_b"]').scrollIntoViewIfNeeded(); await A.evaluate(() => window.scrollBy(0, 150));
  ok('U12 👤 Profile shows both groups with labels', /Commercial preferred/.test(await A.textContent('[data-profile-pref="u_b"]')) && /Residential preferred/.test(await A.textContent('[data-profile-pref="u_b"]')));
  await shot(A, 'star_controls_profile');
  await A.click('[data-fav-only="res"]'); await sleep(300);
  const resOnly = await A.evaluate(() => [...new Set([...document.querySelectorAll('[data-prefstars]')].map(x => x.getAttribute('data-prefstars')))]);   /* the open 👤 Profile repeats the card's own */
  ok('U13 "🏠 Residential preferred" filter shows only that group', resOnly.length === 1 && resOnly[0] === 'u_b', resOnly);
  /* 5. invite buttons on private jobs */
  await A.click('[data-nav="jobs"]'); await A.waitForSelector('h3:has-text("Demo House Remodel")', { timeout: 15000 });
  await A.click('h3:has-text("Demo House Remodel")'); await A.waitForSelector('[data-ig-group]', { timeout: 15000 });
  await until(async () => !/…/.test(await A.textContent('[data-ig-group]')), 15000);
  const rb = await A.evaluate(() => ({ g: document.querySelector('[data-ig-group]').getAttribute('data-ig-group'), t: document.querySelector('[data-ig-group]').textContent }));
  ok('U14 private residential job: "Invite 🏠 Residential preferred (1)" (Other Air; Demo Air is already invited)', rb.g === 'residential' && /Invite 🏠 Residential preferred \(1\)/.test(rb.t), rb);
  await A.click('[data-ig-group]'); await A.waitForSelector('[data-ig-confirm]', { timeout: 10000 });
  const cf = await A.textContent('[data-ig-confirm]'); const sentBefore = W.rowsOf('invites').length;
  ok('U15 one tap picks the group and asks the usual "Invite 1 sub?" — nothing is sent until Yes', /Invite 1/.test(cf) && W.rowsOf('invites').length === sentBefore, cf);
  await A.locator('[data-ig-group]').scrollIntoViewIfNeeded(); await A.evaluate(() => window.scrollBy(0, 200));
  await shot(A, 'invite_button_residential');
  await A.click('[data-ig-cancel]');
  await A.click('button:has-text("Back")').catch(() => {}); await A.waitForSelector('h3:has-text("Demo Bank Private")', { timeout: 15000 });
  await A.click('h3:has-text("Demo Bank Private")'); await A.waitForSelector('[data-ig-group]', { timeout: 15000 });
  await until(async () => !/…/.test(await A.textContent('[data-ig-group]')), 15000);
  const cb = await A.evaluate(() => ({ g: document.querySelector('[data-ig-group]').getAttribute('data-ig-group'), t: document.querySelector('[data-ig-group]').textContent }));
  ok('U16 private commercial job: "Invite ⭐ Commercial preferred (1)" (Demo Air)', cb.g === 'commercial' && /Invite ⭐ Commercial preferred \(1\)/.test(cb.t), cb);
  await A.locator('[data-ig-group]').scrollIntoViewIfNeeded(); await A.evaluate(() => window.scrollBy(0, 200));
  await shot(A, 'invite_button_commercial');
  await A.click('button:has-text("Back")').catch(() => {}); await A.waitForSelector('h3:has-text("Demo Office HVAC")', { timeout: 15000 });
  await A.click('h3:has-text("Demo Office HVAC")'); await sleep(1500);
  ok('U17 a public job has no group invite button', !(await A.$('[data-ig-group]')));
  ok('U10 no page errors', errs.length === 0, errs);
} catch (e) { ok('browser run', false, String(e && e.stack || e).slice(0, 600)); }
await browser.close();

/* ═══ 5. phones by the job's group ═══ */
const ct = { estName: 'Est Demo', estEmail: EST, estPhone: '901-555-0142' };
putRow('jobs', 'C1', Object.assign({}, rowData('jobs/C1'), { estimatorId: 'st_est_demo', contacts: ct }), { job_id: 'C1' });
putRow('jobs', 'R1', Object.assign({}, rowData('jobs/R1'), { estimatorId: 'st_est_demo', contacts: ct }), { job_id: 'R1' });
putRow('invites', 'inv_r1_b', { id: 'inv_r1_b', jobId: 'R1', email: 'b@sub.test', at: now, by: 'owner@grayco-cs.com' }, { job_id: 'R1', email: 'b@sub.test' });
const ph = o => (JSON.stringify(o || {}).match(/901[\s.-]?555[\s.-]?0142/g) || []).length;
const ld = async tok => { const x = await call(tok, { action: 'load', keys: ['jobs', 'users'] }); const d = x.b.data || {}; return { code: x.code, raw: JSON.stringify(d), job: id => (d.jobs || []).find(j => j.id === id), users: d.users || [] }; };
const la = await ld('tk-a'), lb = await ld('tk-b'), lc = await ld('tk-c');
ok('F1 ⭐ Commercial-only sub: the estimator\'s phone on the commercial job, NOT on the residential one (e-mail still there)', ph(la.job('C1')) > 0 && !!la.job('R1') && ph(la.job('R1')) === 0 && JSON.stringify(la.job('R1')).includes(EST), { c1: la.job('C1') && la.job('C1').contacts, r1: la.job('R1') && la.job('R1').contacts });
ok('F2 🏠 Residential-only sub: the phone on the residential job, NOT on the commercial one', !!lb.job('R1') && ph(lb.job('R1')) > 0 && ph(lb.job('C1')) === 0, { r1: lb.job('R1') && lb.job('R1').contacts, c1: lb.job('C1') && lb.job('C1').contacts });
ok('F3 the staff list outside a job: preferred in either group → phones; in neither → none', ph(la.users) > 0 && ph(lb.users) > 0 && ph(lc.users) === 0 && ph(lc.job('C1')) === 0, { a: ph(la.users), b: ph(lb.users), c: ph(lc.users) });
ok('F4 a sub never sees a group or a star (no flag / favs / preferred in its data)', ![la, lb, lc].some(x => /flagRes|favsRes|"favs"|preferred|subFlag/i.test(x.raw)), [la, lb, lc].map(x => (x.raw.match(/.{40}(flagRes|favsRes|preferred|subFlag).{40}/i) || [''])[0]));
const pass = R.filter(Boolean).length;
console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
