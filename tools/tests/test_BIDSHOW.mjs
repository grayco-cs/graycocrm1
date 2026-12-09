// test_BIDSHOW.mjs <build-dir> [shot-dir] — patch BIDSHOW (owner 12/9: "i know we have bids that was sent here some to the bids@ email some
// manual, where are they" — the bid job page said "Bids received (0)" / "Material quotes (suppliers) (0)").
// Offline: the REAL subportal.js / bid-inbox.js / bid-hub.js on qaa_world's in-memory Supabase, the BUILT bid site in Chromium. Made-up data.
//   · a bid job with: a portal bid; a bids@ e-mail that names the job's bid id (stored with no job); one that names the job's full project name
//     (no job); an unsure one (stays in Leads → 📨 Sub bids, "Attach to bid…"); the same bid posted twice (an archived twin, same lead) with a
//     portal bid on the twin; a supplier's material quote
//   · Bids received shows every one with its source (Portal / E-mail / Entered by <name>), the twin's bid says which posting it is on
//   · ＋ Add a bid we got outside the portal (both cards) and ＋ Enter bid on a sub's Activity card → on THIS bid at once, and after a reload
//   · staff only: a sub's load never has another's bid, an e-mailed bid or an amount not theirs
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/* ── 0. the matcher by itself ── */
const BS = require(path.join(BUILD, 'netlify/functions/_lib/bidshow.js'));
{
  const jobs = [{ id: 'j_harbor_pt', title: 'Harbor Point Clubhouse', poNumber: 'H5521', address: '410 Harbor Point Dr', status: 'open', leadInbox: { id: 'LI_harbor1' } },
    { id: 'j_harbor_old', title: 'Harbor Point Clubhouse', status: 'archived', leadInbox: { id: 'LI_harbor1' } },
    { id: 'j_river', title: 'Riverside Warehouse', poNumber: '7731', address: '12 River Rd', status: 'open' }];
  const ex = (subject, text) => BS.exactJob({ id: 'x', subject, text, files: [] }, jobs);
  ok('U1 twins: the same lead posted twice is one bid', JSON.stringify(BS.twins(jobs)) === JSON.stringify({ j_harbor_pt: ['j_harbor_old'], j_harbor_old: ['j_harbor_pt'] }), BS.twins(jobs));
  ok('U2 exact: bid id / PO (letters+digits) / full name / street address → that job', (ex('Re: j_harbor_pt', '') || {}).jobId === 'j_harbor_pt' && (ex('quote', 'For H5521 our price') || {}).jobId === 'j_harbor_pt'
    && (ex('Harbor Point Clubhouse - paint', '') || {}).jobId === 'j_harbor_pt' && (ex('bid', 'Job at 410 Harbor Point Dr') || {}).jobId === 'j_harbor_pt' && (ex('bid', 'lead LI_harbor1') || {}).jobId === 'j_harbor_pt');
  ok('U3 unsure stays unsure: one word of the name, a bare number that is not written as the PO, two different jobs named, nothing', !ex('Harbor painting', 'clubhouse $3,000') && !ex('price', 'Total 7731 dollars') && (ex('price', 'PO 7731') || {}).jobId === 'j_river'
    && !ex('Harbor Point Clubhouse and Riverside Warehouse', '') && !ex('', ''));
  ok('U4 a record that already has a job or is not a sub bid is left alone', BS.exactJob({ jobId: 'j_river', subject: 'Harbor Point Clubhouse' }, jobs) === null && BS.exactJob({ kind: 'unsorted', subject: 'Harbor Point Clubhouse' }, jobs) === null);
  ok('U5 source: Portal / E-mail / Entered by <name>', BS.source({ id: 'b1' }) === 'Portal' && BS.source({ id: 'em_x', source: 'email' }) === 'E-mail' && BS.source({ source: 'manual', manual: true, enteredBy: { name: 'Demo Owner' } }) === 'Entered by Demo Owner');
}

W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { if (init && init.body) MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' }), text: async () => '{}' }; return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test', PORTAL_MAIL_OFF: '1' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.8.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

const OWN = 'owner@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('estimates', []); W.H.cset('vendors', []); W.H.cset('subs', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const OT = tokOf(OWN);
const SUBS = { ann: { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', trades: ['Drywall'] }, pete: { id: 'u_pete', email: 'pete@demopaint.test', name: 'Pete Brush', company: 'Demo Painting Co', trades: ['Paint'] },
  eli: { id: 'u_eli', email: 'eli@demoelectric.test', name: 'Eli Spark', company: 'Demo Electric LLC', trades: ['Electrical'] } };
Object.values(SUBS).forEach(u => { putRow('users', u.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + u.id, emailVerifiedAt: ago(500) }, u), { user_id: u.id, email: u.email }); ACC[u.email] = { pw: 'Pass-' + u.id, id: 'auth-' + u.id }; });
putRow('users', 'u_sup', { id: 'u_sup', role: 'supplier', approved: true, email: 'tom@demosupply.test', name: 'Tom Madden', company: 'Demo Supply', authUserId: 'auth-sup', emailVerifiedAt: ago(500) }, { user_id: 'u_sup', email: 'tom@demosupply.test' });
const HP = 'j_harbor_pt', OLD = 'j_harbor_old';
putRow('jobs', HP, { id: HP, title: 'Harbor Point Clubhouse', address: '410 Harbor Point Dr, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(12), grayCoRole: 'gc', tradesSought: 'Drywall, Paint, Electrical',
  pmId: 'st_own', estimatorId: 'st_own', poNumber: 'H5521', leadInbox: { id: 'LI_harbor1' }, suppliersCanQuote: true, materialList: 'Drywall 4x12 — 400 sheets', postedAt: ago(100), createdAt: ago(100), plans: [] }, { job_id: HP });
putRow('jobs', OLD, { id: OLD, title: 'Harbor Point Clubhouse (first posting)', address: '410 Harbor Point Dr, Demo TN', status: 'archived', visibility: 'private', draft: false, bidDueDate: DAY(12), leadInbox: { id: 'LI_harbor1' }, createdAt: ago(300) }, { job_id: OLD });
putRow('jobs', 'J_RIVER', { id: 'J_RIVER', title: 'Riverside Warehouse Demo', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), tradesSought: 'Concrete', createdAt: ago(300) }, { job_id: 'J_RIVER' });
Object.keys(SUBS).forEach(k => putRow('invites', 'inv_' + k, { id: 'inv_' + k, jobId: HP, email: SUBS[k].email, usedAt: ago(90), usedBy: SUBS[k].id }, { job_id: HP, email: SUBS[k].email }));
Object.keys(SUBS).forEach(k => putRow('activity', 'a_' + k, { id: 'a_' + k, jobId: HP, userId: SUBS[k].id, userName: SUBS[k].name, userCompany: SUBS[k].company, kind: 'view', at: ago(60) }, { job_id: HP, user_id: SUBS[k].id }));
putRow('bids', 'b_ann', { id: 'b_ann', jobId: HP, userId: 'u_ann', userName: 'Ann Board', userCompany: 'Demo Drywall LLC', userEmail: SUBS.ann.email, amount: 47900, trade: 'Drywall', scope: 'Drywall', docs: [], submittedAt: ago(40) }, { job_id: HP, user_id: 'u_ann' });
putRow('bids', 'b_pete_old', { id: 'b_pete_old', jobId: OLD, userId: 'u_pete', userName: 'Pete Brush', userCompany: 'Demo Painting Co', userEmail: SUBS.pete.email, amount: 12100, trade: 'Paint', scope: 'Paint', docs: [], submittedAt: ago(200) }, { job_id: OLD, user_id: 'u_pete' });
putRow('mquotes', 'mq1', { id: 'mq1', jobId: HP, userId: 'u_sup', userCompany: 'Demo Supply', userName: 'Tom Madden', userEmail: 'tom@demosupply.test', status: 'submitted', submittedAt: ago(30),
  lines: [{ id: 'a', desc: 'Drywall 4x12', qty: 400, unit: 'ea', unitPrice: 20, total: 8000 }], subtotal: 8000, tax: 0, freight: 0, total: 8000, leadTime: '1 week' }, { job_id: HP, user_id: 'u_sup' });
/* bids@: stored with NO job (they came before the job was posted / named it only exactly) */
DB.lkv.set('gc_sub_bids_email', { key: 'gc_sub_bids_email', value: [
  { id: 'sbe_byid', at: ago(20), sub: { name: 'Rita Roof', company: 'Demo Roofing LLC', email: 'rita@demoroof.test' }, subject: 'Roofing bid', text: 'Bid for your job j_harbor_pt — roofing total $22,400.', files: [], jobId: '', jobTitle: '', leadId: '', match: '', estimator: '', status: 'unmatched' },
  { id: 'sbe_byname', at: ago(18), sub: { name: 'Gus Gas', company: 'Demo Plumbing Inc', email: 'gus@demoplumb.test' }, subject: 'Harbor Point Clubhouse - plumbing proposal', text: 'Our plumbing price is $18,750.', files: [], jobId: '', jobTitle: '', leadId: '', match: '', estimator: '', status: 'unmatched' },
  { id: 'sbe_unsure', at: ago(16), sub: { name: 'Una Slab', company: 'Demo Concrete', email: 'una@democoncrete.test' }, subject: 'Harbor flatwork', text: 'Clubhouse flatwork $9,900.', files: [], jobId: '', jobTitle: '', leadId: '', match: '', estimator: '', status: 'unmatched' }
], updated_at: ago(16) });
const em = () => ((DB.lkv.get('gc_sub_bids_email') || {}).value || []);
const em0 = JSON.stringify(em());

const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const browser = await PW.chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = []; let dialogs = 0;
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
async function openJob(P){ await P.waitForSelector('h3:has-text("Harbor Point Clubhouse")', { timeout: 30000 }); await P.click('h3:has-text("Harbor Point Clubhouse")'); await P.waitForSelector('[data-bids-admin]', { timeout: 20000 }); }
const head = async P => text(P, '[data-bids-admin] h3');
const rows = P => P.evaluate(() => [...document.querySelectorAll('[data-bids-admin] [data-bid-row]')].map(e => e.getAttribute('data-bid-row')));
const src = (P, id) => text(P, '[data-bid-src="' + id + '"]');
try {
  /* ── 1. the staff load (server) ── */
  const sl = ((await call(OT, { action: 'load', keys: ['bids', 'jobs'] })).b.data || {});
  const ids = (sl.bids || []).filter(b => b.jobId === HP || b.jobId === OLD).map(b => b.id).sort();
  ok('1 the staff load: the portal bid, the e-mail naming the bid id and the one naming the full project name are on the job; the unsure one is not', JSON.stringify(ids) === JSON.stringify(['b_ann', 'b_pete_old', 'em_sbe_byid', 'em_sbe_byname']) && !(sl.bids || []).some(b => b.id === 'em_sbe_unsure'), ids);
  const hpJ = (sl.jobs || []).find(j => j.id === HP) || {};
  ok('2 the job names its twin (same lead, posted twice)', (hpJ.sameBid || []).map(x => x.id).join() === OLD, hpJ.sameBid);
  ok('3 nothing stored changed (read at load time)', JSON.stringify(em()) === em0);
  /* ── 2. the CRM's 📨 Sub bids list ── */
  const r = await BI.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + OT, origin: 'https://app.local' }, queryStringParameters: { subbids: '1' }, body: '' });
  let cj = {}; try { cj = JSON.parse(r.body); } catch (e) {}
  const it = id => (cj.items || []).find(x => x && x.id === id) || {};
  ok('4 CRM 📨 Sub bids: the exact ones show on the bid job (autoMatched); the unsure one stays "No matching bid job" for a person; unmatched count 1', r.statusCode === 200 && it('sbe_byid').jobId === HP && it('sbe_byid').autoMatched === true && it('sbe_byname').jobId === HP && !it('sbe_unsure').jobId && cj.unmatched === 1, { code: r.statusCode, items: (cj.items || []).map(x => [x.id, x.jobId, x.status]), un: cj.unmatched, err: cj.error });
  const sb = await F.hub._test.subBids(HP);
  ok('5 the CRM\'s per-job 📨 Bids also lists the two exact e-mailed bids', sb.filter(x => x.source === 'email').map(x => x.emailId).sort().join() === 'sbe_byid,sbe_byname', sb.map(x => [x.source, x.id]));

  /* ── 3. the bid site, as GrayCo sees it ── */
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const A = await ctx.newPage(); A.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); A.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await A.goto('https://bids.test/'); await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await openJob(A);
  await A.waitForSelector('[data-bid-row="em_sbe_byname"]', { timeout: 20000 }).catch(() => {});
  const r1 = await rows(A);
  ok('6 Bids received (4): portal + 2 e-mailed + the twin posting\'s portal bid', /\(4\)/.test(await head(A)) && r1.length === 4 && ['b_ann', 'b_pete_old', 'em_sbe_byid', 'em_sbe_byname'].every(x => r1.includes(x)), { h: await head(A), r1 });
  ok('7 each says where it came from: Portal / E-mail; the twin\'s bid names the other posting', /^Portal$/.test(await src(A, 'b_ann')) && /^E-mail$/.test(await src(A, 'em_sbe_byid')) && /^E-mail$/.test(await src(A, 'em_sbe_byname'))
    && /Portal · on the other posting: Harbor Point Clubhouse \(first posting\) \(deleted\)/.test(await src(A, 'b_pete_old')), [await src(A, 'b_ann'), await src(A, 'em_sbe_byid'), await src(A, 'b_pete_old')]);
  ok('8 Material quotes (suppliers) (1) with "Portal"', /\(1\)/.test(await text(A, '[data-mq-admin] h3')) && /^Portal$/.test(await src(A, 'mq1')), await text(A, '[data-mq-admin]'));
  /* ＋ Add a bid we got outside the portal (Bids received) */
  await A.click('[data-bm-addbtn="bids"]'); await A.waitForSelector('[data-bm-add="bids"]');
  const FB = '[data-bm-add="bids"] ';
  await A.fill(FB + '[data-bm-f="company"]', 'Delta Insulation Co'); await A.fill(FB + '[data-bm-f="contact"]', 'Dee Batt'); await A.fill(FB + '[data-bm-f="email"]', 'dee@deltainsul.test');
  await A.selectOption(FB + '[data-bm-f="trade"]', { index: 1 }); await A.fill(FB + '[data-bm-f="amount"]', '5250'); await A.selectOption(FB + '[data-bm-f="via"]', 'paper');
  await A.click(FB + '[data-bm-f="contact"]'); await A.waitForSelector(FB + '[data-bm-acct]', { timeout: 10000 }).catch(() => {});
  await A.click(FB + '[data-bm-save]');
  const mb = () => rowsOf('bids').map(x => x.data).find(d => d.userCompany === 'Delta Insulation Co');
  ok('9 ＋ Add a bid (Bids received) → saved on THIS bid job, shown at once with "Entered by Demo Owner"', !!(await until(() => mb() && mb().jobId === HP)) && !!(await until(async () => /Entered by Demo Owner/.test(await src(A, mb().id)))) && /\(5\)/.test(await head(A)), { m: mb() && mb().jobId, h: await head(A) });
  /* ＋ Enter bid on Eli's Activity card */
  await A.waitForSelector('[data-mb-enter="u_eli"]', { timeout: 15000 });
  await A.click('[data-mb-enter="u_eli"]'); await A.waitForSelector('[data-mb-form="card:u_eli"]');
  const F1 = '[data-mb-form="card:u_eli"] ';
  await A.fill(F1 + '[data-mb-f="trade"]', 'Electrical'); await A.fill(F1 + '[data-mb-f="amount"]', '31500'); await A.selectOption(F1 + '[data-mb-f="via"]', 'phone');
  await A.click(F1 + '[data-mb-save]');
  const me = () => rowsOf('bids').map(x => x.data).find(d => d.userId === 'u_eli');
  ok('10 ＋ Enter bid (Activity card) → on THIS bid job, in Bids received at once, "Entered by Demo Owner"', !!(await until(() => me() && me().jobId === HP)) && !!(await until(async () => /Entered by Demo Owner/.test(await src(A, me().id)))) && /\(6\)/.test(await head(A)), { m: me() && me().jobId, h: await head(A) });
  /* ＋ Add a quote (Material quotes card) */
  await A.click('[data-bm-addbtn="mquotes"]'); await A.waitForSelector('[data-bm-add="mquotes"]');
  const FQ = '[data-bm-add="mquotes"] ';
  await A.fill(FQ + '[data-bm-f="company"]', 'Demo Lumber Yard'); await A.fill(FQ + '[data-bm-f="email"]', 'yard@demolumber.test'); await A.selectOption(FQ + '[data-bm-f="trade"]', { index: 1 });
  await A.click(FQ + '[data-bm-addline]'); await A.fill(FQ + '[data-bm-line="0"] [data-bm-l="desc"]', 'Studs'); await A.fill(FQ + '[data-bm-line="0"] [data-bm-l="qty"]', '100'); await A.fill(FQ + '[data-bm-line="0"] [data-bm-l="price"]', '4');
  await A.click(FQ + '[data-bm-f="contact"]'); await A.waitForSelector(FQ + '[data-bm-acct]', { timeout: 10000 }).catch(() => {});
  await A.click(FQ + '[data-bm-save]');
  const mq = () => rowsOf('mquotes').map(x => x.data).find(d => d.userCompany === 'Demo Lumber Yard');
  ok('11 ＋ Add a quote (Material quotes) → on THIS bid job, shown at once "Entered by Demo Owner", Material quotes (2)', !!(await until(() => mq() && mq().jobId === HP)) && !!(await until(async () => /Entered by Demo Owner/.test(await src(A, mq().id)))) && /\(2\)/.test(await text(A, '[data-mq-admin] h3')), mq());
  /* reload */
  await A.reload(); await openJob(A);
  await A.waitForSelector('[data-bid-row="em_sbe_byname"]', { timeout: 20000 }).catch(() => {});
  const r2 = await rows(A);
  ok('12 after a reload: Bids received (6) — portal, 2 e-mailed, the twin\'s, both manual; Material quotes (2)', /\(6\)/.test(await head(A)) && r2.length === 6 && r2.includes(mb().id) && r2.includes(me().id) && /\(2\)/.test(await text(A, '[data-mq-admin] h3'))
    && /Entered by Demo Owner/.test(await src(A, mb().id)) && /Entered by Demo Owner/.test(await src(A, mq().id)), { h: await head(A), r2 });
  ok('13 Eli\'s Activity card shows his entered bid (no "＋ Enter bid" any more)', /\$31,500/.test(await text(A, '[data-mb-card="u_eli"]')), await text(A, '[data-mb-card="u_eli"]'));
  if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'bidshow_staff.png'), fullPage: true });
  await A.close();

  /* ── 4. staff only ── */
  const la = ((await call(tokOf(SUBS.ann.email), { action: 'load', keys: ['bids', 'jobs', 'mquotes'] })).b.data || {});
  const lb = la.bids || [];
  ok('14 a sub (Ann) loads only her own bid: no e-mailed, manual, twin or other sub\'s bid, no twin list, no quotes', lb.length === 1 && lb[0].id === 'b_ann' && !(la.jobs || []).some(j => j.sameBid) && (la.mquotes || []).length === 0, { b: lb.map(b => b.id), j: (la.jobs || []).map(j => [j.id, !!j.sameBid]) });
  const ls = ((await call(tokOf('tom@demosupply.test'), { action: 'load', keys: ['bids', 'mquotes'] })).b.data || {});
  ok('15 the supplier sees no bids and only their own quote', (ls.bids || []).length === 0 && (ls.mquotes || []).every(q => q.userId === 'u_sup'), { b: (ls.bids || []).length, q: (ls.mquotes || []).map(q => q.id) });
  ok('16 no popups; no page errors; no mail to any sub about these', dialogs === 0 && errs.length === 0 && !MAIL.some(m => (m.to || []).some(t => /demo(drywall|paint|electric|roof|plumb|concrete)\.test/.test(t))), { dialogs, errs, to: MAIL.map(m => m.to) });
} catch (e) { ok('no crash', false, String(e && e.stack || e).slice(0, 1200)); }
await browser.close();
const n = R.filter(Boolean).length; console.log('\n' + n + '/' + R.length + ' passed'); process.exit(n === R.length ? 0 : 1);
