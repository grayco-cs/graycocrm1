// test_MANUALBID.mjs <build-dir> [shot-dir] — patch MANUALBID (owner 12/3: "neded to be able to add manuel bids here so i can estimate better,
// make sure it works together"). Offline: the REAL subportal.js + bid-hub.js on qaa_world's in-memory Supabase, the built bid site (subportal/)
// and the CRM (offline harness) in Chromium. Made-up people, jobs and amounts only; e-mail captured, nothing leaves this computer.
//   S. server: ＋ Enter bid on a sub's card (their portal account, no matching), a CRM sub, a new name + trade; stored like a portal bid
//      (bids rows, source manual, enteredBy); no e-mail / invite to the sub; ✎ edit keeps history; 🗄 withdraw archives (kept, not listed,
//      ↩ restore); roles (field staff / a sub → 403); another sub never sees it; the sub's own view has no GrayCo history
//   B. the bid site (desktop + phone): the Activity card's ＋ Enter bid, ＋ a sub not listed (CRM pick, new company), the bid on the card and
//      ranked in Bids received, Accept → the bid site's estimate line, ✎ Edit → History, 🗄 Withdraw → Withdrawn (kept) → ↩ Restore,
//      other staff see no buttons, no page errors / popups, fits a phone
//   C. the CRM: 📨 Bids lists the manual bids (✍ entered by…), 🏆 Award (e-mail box unticked) → the estimate line + the sub on the job
//      (AWARDSUB), no e-mail to the sub
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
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

/* ── the world ── */
const OWN = 'wjohnson@grayco-cs.com';
const SET = { tax: 9.75, marginPct: 30, matMult: 1.4286, labMult: 1.4286, subMult: 1.4286, eqMult: 1.4286, mhCharge: 75, mhCost: 44.44, jobState: 'TN', msContractorTax: 3.5 };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false }); W.H.cset('leads', []); W.H.cset('gc_supplier_pos', []);
W.H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
W.H.cset('projects', [{ id: 'P1', name: 'Belltower Club', client: 'Demo Club LLC', address: '1 Bell Ct', status: 'estimating', autoPO: 'T801', pm: 'Demo PM', subs: [], createdAt: ago(200), updatedAt: ago(48), files: [] }]);
W.H.cset('vendors', [{ id: 'SUB_delta', name: 'Delta Drywall Co', company: 'Delta Drywall Co', email: 'dee@deltadry.test', phone: '901-555-0144', isSub: true, trade: 'Drywall' }]); W.H.cset('subs', []);
W.H.cset('estimates', [{ id: 'E1', name: 'Belltower Club — base bid', gc: 'Demo client', num: '', estimator: 'Wesley Johnson', date: DAY(-3), status: 'Draft', pid: 'P1', scope: {}, settings: SET, jobMult: 'mat', ovrMult: 1.5, useOvr: false,
  lines: [{ id: 'H1', desc: 'General conditions', cost: 2000, qty: 1, cat: 'General', type: 'labor', mult: 'type' }], totalCost: 2000, totalCharge: 2857.2, createdAt: ago(72), firstSavedAt: ago(72), savedAt: ago(72), updatedAt: ago(72), versions: [], versionNo: 1 }]);
for (const [e, n, r] of [[OWN, 'Wesley Johnson', 'admin'], ['field@grayco-cs.com', 'Fred Field', 'staff']]) {
  DB.gc_staff.push({ email: e, name: n, role: r, active: true });
  const id = 'st_' + e.split('@')[0]; putRow('users', id, { id, email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email: e });
  ACC[e] = { pw: 'Pass-' + id, id: 'auth-' + id }; TOK['tk-' + e.split('@')[0]] = e;
}
TOK['tok-' + OWN] = OWN;
const subU = (id, email, name, company, trade) => { putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades: [trade], authUserId: 'auth-' + id, emailVerifiedAt: ago(500) }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'Sub-' + id, id: 'auth-' + id };
  /* patch PLANDLHOT (owner 12/14): a bid is accepted / awarded only once the sub's papers are on file — these made-up subs have theirs */
  putRow('subdocs', id, { items: [{ id: id + '_w9', type: 'w9', label: 'W-9', fileName: 'w9.pdf', uploadedAt: ago(500) }, { id: id + '_gl', type: 'insurance_general', label: 'GL', fileName: 'gl.pdf', expirationDate: DAY(365), uploadedAt: ago(500) },
    { id: id + '_wc', type: 'insurance_workers_comp', label: 'WC', fileName: 'wc.pdf', expirationDate: DAY(365), uploadedAt: ago(500) }] }, { user_id: id }); };
subU('u_plumb', 'dan@demoplumb.test', 'Dan Drain', 'Demo Plumbing LLC', 'Plumbing');
subU('u_hvac', 'hal@coolbreeze.test', 'Hal Heat', 'Cool Breeze HVAC', 'HVAC');
subU('u_elec', 'ed@brightelec.test', 'Ed Volt', 'Bright Electric', 'Electrical');
putRow('jobs', 'J1', { id: 'J1', title: 'Belltower Club', address: '1 Bell Ct', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), grayCoRole: 'gc', tradesSought: 'Plumbing, HVAC, Drywall, Electrical, Masonry',
  pmId: 'st_wjohnson', estimatorId: 'st_wjohnson', crmProjectId: 'P1', poNumber: 'T801', postedAt: ago(100), postedBy: OWN, createdAt: ago(100) }, { job_id: 'J1' });
const act = (id, uid, name, co, kind, h) => putRow('activity', id, { id, jobId: 'J1', userId: uid, userName: name, userCompany: co, kind, at: ago(h), planName: kind === 'download' ? 'A-101.pdf' : undefined }, { job_id: 'J1', user_id: uid });
act('a1', 'u_plumb', 'Dan Drain', 'Demo Plumbing LLC', 'view', 30); act('a2', 'u_plumb', 'Dan Drain', 'Demo Plumbing LLC', 'download', 29);
act('a3', 'u_hvac', 'Hal Heat', 'Cool Breeze HVAC', 'view', 20); act('a4', 'u_elec', 'Ed Volt', 'Bright Electric', 'view', 10);
putRow('bids', 'b_h1', { id: 'b_h1', jobId: 'J1', userId: 'u_hvac', userCompany: 'Cool Breeze HVAC', userName: 'Hal Heat', userEmail: 'hal@coolbreeze.test', amount: 18000, trade: 'HVAC', scope: 'RTUs + duct', submittedAt: ago(19) }, { job_id: 'J1', user_id: 'u_hvac', email: 'hal@coolbreeze.test' });
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const HUB = require(path.join(BUILD, 'netlify/functions/bid-hub.js'))._test;
const bidsAll = () => rowsOf('bids').map(r => r.data);

/* ═════ S. the server ═════ */
console.log('\nS. the server');
let m0 = MAIL.length, r;
r = await call('tk-field', { action: 'bid-manual', kind: 'bids', jobId: 'J1', userId: 'u_elec', trade: 'Electrical', amount: 100 });
const r2 = await call('tk-u_hvac', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: 'Forged Co', trade: 'HVAC', amount: 1 });
ok('S1 a non-entering role cannot: field staff → 403 (role, not name), a sub → 403; nothing stored', r.code === 403 && r2.code === 403 && !bidsAll().some(b => b.manual), { r, r2 });
r = await call('tk-wjohnson', { action: 'bid-manual', kind: 'bids', jobId: 'J1', userId: 'u_elec', trade: 'Electrical', amount: '22,400', via: 'email', receivedAt: DAY(-1), inclusions: 'Service + panels', exclusions: 'Fire alarm', notes: 'Sent as PDF to the estimator',
  docs: [{ name: 'bright-electric-bid.pdf', fileRef: 'staff/2026-12/be.pdf', type: 'application/pdf' }] });
const SE = r.b.record || {};
const seRow = DB.sp_rows.find(x => x.key === 'bids/' + SE.id) || {};
ok('S2 ＋ Enter bid on a sub\'s card: stored where portal bids are (bids row), on THAT account (no matching), source manual, enteredBy, amount, trade, received, the PDF', r.code === 200 && seRow.collection === 'bids' && seRow.job_id === 'J1' && seRow.user_id === 'u_elec'
  && SE.source === 'manual' && SE.manual === true && SE.userId === 'u_elec' && SE.userCompany === 'Bright Electric' && SE.enteredBy.email === OWN && SE.amount === 22400 && SE.trade === 'Electrical' && SE.receivedAt === DAY(-1) && SE.docs[0].name === 'bright-electric-bid.pdf', { r: r.b, seRow });
ok('S3 no e-mail / invite to the sub', MAIL.length === m0 && !r.b.invite, MAIL.slice(m0).map(m => m.subject));
r = await call('tk-wjohnson', { action: 'bid-manual', kind: 'bids', jobId: 'J1', userId: 'u_hvac', company: 'Typed Over Co', amount: 1, trade: 'HVAC' });
const rBad = await call('tk-wjohnson', { action: 'bid-manual', kind: 'bids', jobId: 'J1', userId: 'st_field', amount: 1 });
ok('S4 a card bid carries the account\'s own company (not what was typed); a staff account is refused as the bidder', rBad.code === 400 && (r.b.record || {}).userCompany === 'Cool Breeze HVAC', { rBad, r: r.b.record });
const SH2 = r.b.record || {};
r = await call('tk-wjohnson', { action: 'bid-manual-withdraw', kind: 'bids', id: SH2.id, reason: 'entered twice' });
ok('S5 🗄 withdraw: kept (withdrawn, who / when / why, history + log), never deleted', r.code === 200 && rowData('bids/' + SH2.id) && rowData('bids/' + SH2.id).withdrawn === true && rowData('bids/' + SH2.id).withdrawnBy === OWN && rowData('bids/' + SH2.id).withdrawnWhy === 'entered twice'
  && rowData('bids/' + SH2.id).history.length === 1 && /Withdrawn/.test(JSON.stringify(rowData('bids/' + SH2.id).log)), rowData('bids/' + SH2.id));
let sbs = await HUB.subBids('J1');
let lst = (await call('tk-wjohnson', { action: 'load', keys: ['bids'] })).b.data.bids || [];
const hvacOwn = (await call('tk-u_hvac', { action: 'load', keys: ['bids'] })).b.data.bids || [];
ok('S6 a withdrawn bid leaves every list: the CRM\'s 📨 Bids, the bid site\'s bids, the sub\'s own account; bid-manual-gone lists it', !sbs.some(x => x.id === SH2.id) && !lst.some(x => x.id === SH2.id) && !hvacOwn.some(x => x.id === SH2.id)
  && ((await call('tk-wjohnson', { action: 'bid-manual-gone', jobId: 'J1' })).b.bids || []).some(x => x.id === SH2.id), { sbs: sbs.map(x => x.id), lst: lst.map(x => x.id) });
r = await call('tk-wjohnson', { action: 'save', key: 'bids', upsert: [], del: [SH2.id] });
ok('S7 a stale page deleting it cannot purge it (a manual bid is archived, never deleted)', !!rowData('bids/' + SH2.id), r);
r = await call('tk-wjohnson', { action: 'bid-manual-edit', kind: 'bids', id: SE.id, amount: 21900, exclusions: 'Fire alarm, low voltage' });
let se = rowData('bids/' + SE.id);
ok('S8 ✎ edit keeps history: who / when / amount $22,400 → $21,900, exclusions old → new; the log says it', r.code === 200 && se.amount === 21900 && se.history.length === 1 && se.history[0].by === OWN && se.history[0].changes.amount.from === 22400 && se.history[0].changes.amount.to === 21900
  && se.history[0].changes.exclusions.from === 'Fire alarm' && /21,900/.test(JSON.stringify(se.log)) && se.userId === 'u_elec' && se.enteredBy.email === OWN && MAIL.length === m0, se);
r = await call('tk-field', { action: 'bid-manual-edit', kind: 'bids', id: SE.id, amount: 1 });
const r3 = await call('tk-wjohnson', { action: 'bid-manual-edit', kind: 'bids', id: 'b_h1', amount: 1 });
ok('S9 field staff cannot edit (403); a portal bid is the sub\'s own (409)', r.code === 403 && r3.code === 409 && rowData('bids/b_h1').amount === 18000, { r, r3 });
const elecOwn = (await call('tk-u_elec', { action: 'load', keys: ['bids'] })).b.data.bids || [];
const plumbOwn = (await call('tk-u_plumb', { action: 'load', keys: ['bids'] })).b.data.bids || [];
const eo = elecOwn.find(x => x.id === SE.id) || {};
ok('S10 the sub sees only their own bid (entered for them), without GrayCo\'s names / history / log', !!eo.id && eo.amount === 21900 && !eo.enteredBy && !eo.history && !eo.log && !plumbOwn.some(x => x.id === SE.id) && !hvacOwn.some(x => x.id === SE.id), { eo, plumbOwn: plumbOwn.map(x => x.id) });
sbs = await HUB.subBids('J1');
const sx = sbs.find(x => x.id === SE.id) || {};
ok('S11 the CRM\'s 📨 Bids lists it like a portal bid: source manual, entered by, trade, amount, edited 1×', sx.source === 'manual' && sx.enteredBy === 'Wesley Johnson' && sx.trade === 'Electrical' && sx.amount === 21900 && sx.edited === 1 && sx.receivedVia === 'email', sx);
ok('S12 a manual bid puts no one on the job\'s mailings (posts / addenda audience)', !(await HUB.audience(rowData('jobs/J1'))).some(x => x.email === 'ed@brightelec.test' && x.how === 'bid'));
r = await call('tk-wjohnson', { action: 'bid-manual-withdraw', kind: 'bids', id: SH2.id, undo: true });
ok('S13 ↩ restore puts it back (history 2)', r.code === 200 && rowData('bids/' + SH2.id).withdrawn === false && rowData('bids/' + SH2.id).history.length === 2 && (await HUB.subBids('J1')).some(x => x.id === SH2.id));
await call('tk-wjohnson', { action: 'bid-manual-withdraw', kind: 'bids', id: SH2.id, reason: 'entered twice' });   /* the test's duplicate stays withdrawn */

/* ═════ B. the bid site ═════ */
console.log('\nB. the bid site');
const C = await W.H.computer(OWN, { build: BUILD });
const errs = []; let dialogs = 0;
const page = async ctx => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); await p.goto('https://bids.test/'); return p; };
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const openJob = async (P, who, pw) => { await W.bidsLogin(P, who, pw); await P.waitForSelector('h3:has-text("Belltower Club")', { timeout: 30000 }); await P.click('h3:has-text("Belltower Club")'); await P.waitForSelector('[data-mb-card]', { timeout: 20000 }); };
try {
  const A = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await openJob(A, OWN, 'Pass-st_wjohnson');
  await A.waitForSelector('[data-mb-enter="u_plumb"]', { timeout: 15000 });
  ok('B1 the Activity card of a sub with no bid: "No bid yet" + ＋ Enter bid; the Electrical card shows its bid ✍', !!(await A.$('[data-mb-nobid="u_plumb"]')) && /Enter bid/.test(await text(A, '[data-mb-enter="u_plumb"]')) && /\$21,900.*✍/.test(await text(A, '[data-mb-card="u_elec"]')));
  if (SHOTS) await A.locator('[data-mb-card="u_plumb"]').screenshot({ path: path.join(SHOTS, 'manualbid_card.png') });
  m0 = MAIL.length;
  await A.click('[data-mb-enter="u_plumb"]');
  await A.waitForSelector('[data-mb-form="card:u_plumb"]');
  const F1 = '[data-mb-form="card:u_plumb"] ';
  await A.fill(F1 + '[data-mb-f="trade"]', 'Plumbing'); await A.fill(F1 + '[data-mb-f="amount"]', '9500'); await A.selectOption(F1 + '[data-mb-f="via"]', 'phone');
  await A.fill(F1 + '[data-mb-f="inclusions"]', 'Rough-in and fixtures'); await A.fill(F1 + '[data-mb-f="exclusions"]', 'Permits');
  await A.locator(F1 + 'input[type=file]').setInputFiles({ name: 'demo-plumbing-bid.pdf', mimeType: 'application/pdf', buffer: W.PDF(1) });
  if (SHOTS) await A.locator('[data-mb-form="card:u_plumb"]').screenshot({ path: path.join(SHOTS, 'manualbid_form.png') });
  await A.click(F1 + '[data-mb-save]');
  const pb = () => bidsAll().find(d => d.manual && d.userId === 'u_plumb' && !d.withdrawn);
  ok('B2 saved on Demo Plumbing\'s account: source manual, $9,500, Plumbing, by phone, the PDF uploaded, entered by the owner', await until(() => pb() && pb().amount === 9500 && pb().trade === 'Plumbing' && pb().receivedVia === 'phone' && pb().docs.length === 1 && /^staff\//.test(pb().docs[0].fileRef || '') && pb().enteredBy.email === OWN), pb());
  await A.waitForSelector('[data-mb-card="u_plumb"] [data-mb-bid]', { timeout: 10000 });
  ok('B3 the card shows the bid "✓ Bid $9,500 · Plumbing ✍" + "✍ Entered by GrayCo"', /✓ Bid \$9,500 · Plumbing ✍/.test(await text(A, '[data-mb-card="u_plumb"]')) && /Entered by GrayCo/.test(await text(A, '[data-mb-card="u_plumb"] [data-mb-tools]')));
  ok('B4 nothing e-mailed or texted to the sub', mailTo('dan@demoplumb.test').length === 0 && MAIL.length === m0, MAIL.slice(m0).map(m => [m.to, m.subject]));
  const ranks = await A.evaluate(() => [...document.querySelectorAll('[data-bids-admin] [data-bid-row]')].map(e => e.getAttribute('data-bid-row')));
  ok('B5 leveling: Bids received ranks it with the portal bids, lowest first (Plumbing $9,500 1ST, HVAC portal $18,000, Electrical $21,900)', ranks[0] === pb().id && ranks.indexOf('b_h1') === 1 && ranks.indexOf(SE.id) === 2, ranks);

  /* ＋ a sub not listed: the CRM's Subs pick */
  await A.click('[data-mb-other]');
  await A.waitForSelector('[data-mb-form="other"]');
  await A.fill('[data-mb-form="other"] [data-mb-f="company"]', 'Delta Dry');
  await A.waitForSelector('[data-mb-hit="c:SUB_delta"]', { timeout: 10000 });
  await A.click('[data-mb-hit="c:SUB_delta"]');
  ok('B6 the CRM\'s Subs are offered (search); picking fills company + trade', /From the CRM/.test(await text(A, '[data-mb-picked]')) && (await A.inputValue('[data-mb-form="other"] [data-mb-f="trade"]')) === 'Drywall');
  await A.fill('[data-mb-form="other"] [data-mb-f="amount"]', '14200');
  await A.click('[data-mb-form="other"] [data-mb-save]');
  const db = () => bidsAll().find(d => d.manual && d.userCompany === 'Delta Drywall Co');
  ok('B7 saved for the CRM sub: crmSubId, not on the portal (no account), no invite, nothing e-mailed', await until(() => db() && db().crmSubId === 'SUB_delta' && db().amount === 14200 && !db().userId && !db().invite) && mailTo('dee@deltadry.test').length === 0, db());
  await A.waitForSelector('[data-mb-card="m:' + db().id + '"]', { timeout: 10000 });
  ok('B8 a sub not on the list gets its own card ("not on the bid site") with the bid', /Delta Drywall Co/.test(await text(A, '[data-mb-card="m:' + db().id + '"]')) && /not on the bid site/.test(await text(A, '[data-mb-card="m:' + db().id + '"]')));
  /* a brand new company: name + trade */
  await A.click('[data-mb-other]');
  await A.fill('[data-mb-form="other"] [data-mb-f="company"]', 'Stone Age Masonry');
  await A.fill('[data-mb-form="other"] [data-mb-f="amount"]', '5000');
  await A.click('[data-mb-form="other"] [data-mb-save]');
  await A.waitForSelector('[data-mb-form="other"] [data-mb-err]', { timeout: 5000 });
  ok('B9 a new company needs its trade (said inline, no popup)', /needs its trade/.test(await text(A, '[data-mb-form="other"] [data-mb-err]')) && dialogs === 0);
  await A.fill('[data-mb-form="other"] [data-mb-f="trade"]', 'Masonry'); await A.fill('[data-mb-form="other"] [data-mb-f="email"]', 'sam@stoneage.test');
  ok('B10 the sign-up invite for a new company is OFF unless ticked', !(await A.isChecked('[data-mb-form="other"] [data-mb-invite]')));
  await A.click('[data-mb-form="other"] [data-mb-save]');
  const nb = () => bidsAll().find(d => d.manual && d.userCompany === 'Stone Age Masonry');
  ok('B11 the new company\'s bid is saved (Masonry, $5,000) — no invite, nothing e-mailed', await until(() => nb() && nb().trade === 'Masonry' && nb().amount === 5000) && !nb().invite && mailTo('sam@stoneage.test').length === 0, nb());

  /* ✎ edit → history */
  await A.click('[data-mb-card="u_plumb"] [data-mb-edit]');
  await A.waitForSelector('[data-mb-form="edit:' + pb().id + '"]');
  await A.fill('[data-mb-form="edit:' + pb().id + '"] [data-mb-f="amount"]', '9100');
  await A.click('[data-mb-form="edit:' + pb().id + '"] [data-mb-save]');
  ok('B12 ✎ Edit saves the change and keeps the old amount in history', await until(() => pb().amount === 9100 && (pb().history || []).length === 1 && pb().history[0].changes.amount.from === 9500));
  await A.waitForSelector('[data-mb-card="u_plumb"] [data-mb-hist]', { timeout: 10000 });
  await A.click('[data-mb-card="u_plumb"] [data-mb-hist] summary');
  ok('B13 the card shows History (1 change): amount $9,500.00 → $9,100.00', /amount \$9,500\.00 → \$9,100\.00/.test(await text(A, '[data-mb-card="u_plumb"] [data-mb-hist]')), await text(A, '[data-mb-card="u_plumb"] [data-mb-hist]'));

  /* 🗄 withdraw → kept → ↩ restore */
  const nid = nb().id;
  await A.click('[data-mb-card="m:' + nid + '"] [data-mb-withdraw]');
  await A.fill('[data-mb-card="m:' + nid + '"] [data-mb-why]', 'They pulled out');
  await A.click('[data-mb-card="m:' + nid + '"] [data-mb-wdgo]');
  ok('B14 🗄 Withdraw (inline, no popup): kept with who / why, the card leaves the list', await until(() => nb().withdrawn === true && nb().withdrawnWhy === 'They pulled out') && await until(async () => !(await A.$('[data-mb-card="m:' + nid + '"]'))) && dialogs === 0);
  await A.click('[data-mb-gone] summary');
  await A.waitForSelector('[data-mb-gonerow="' + nid + '"]', { timeout: 10000 });
  ok('B15 Withdrawn bids (kept) lists it', /Stone Age Masonry/.test(await text(A, '[data-mb-gonerow="' + nid + '"]')));
  await A.click('[data-mb-restore="' + nid + '"]');
  ok('B16 ↩ Restore puts it back on the list', await until(() => nb().withdrawn === false) && !!(await until(() => A.$('[data-mb-card="m:' + nid + '"]'))));
  await sleep(1500);   /* the page's own save of the bids list settles */
  ok('B17 the page\'s bids save never deletes a manual bid', !!rowData('bids/' + nid) && !!rowData('bids/' + pb().id) && !!rowData('bids/' + db().id));

  /* Accept on the bid site → its estimate line, like a portal bid; no e-mail to the sub */
  m0 = MAIL.length;
  await A.click('[data-bid-row="' + pb().id + '"] button:has-text("Accept")');
  ok('B18 Accept → selected; the bid site\'s estimate gets the line (the bid amount); no "accepted" e-mail to a sub GrayCo entered', await until(() => pb().accepted === true && rowsOf('estimates').some(e => (e.data.lineItems || []).some(li => li.bidId === pb().id && Number(li.unitPrice) === 9100)), 20000) && mailTo('dan@demoplumb.test').length === 0, { pb: pb(), mails: MAIL.slice(m0).map(m => m.subject) });
  await A.waitForSelector('[data-bid-row="' + pb().id + '"]');
  ok('B19 accepted → ✎ Edit / 🗄 Withdraw are refused by the server (undo the accept first)', (await call('tk-wjohnson', { action: 'bid-manual-edit', kind: 'bids', id: pb().id, amount: 1 })).code === 409 && (await call('tk-wjohnson', { action: 'bid-manual-withdraw', kind: 'bids', id: pb().id })).code === 409);
  if (SHOTS) { await A.locator('[data-mb-card="u_plumb"]').scrollIntoViewIfNeeded(); await A.screenshot({ path: path.join(SHOTS, 'manualbid_desktop.png'), fullPage: false }); }

  /* other staff: no buttons */
  const X = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await openJob(X, 'field@grayco-cs.com', 'Pass-st_field'); await sleep(2000);
  ok('B20 other staff (not admin / estimator / office / the PM): no ＋ Enter bid, no ✎ Edit / 🗄 Withdraw', !(await X.$('[data-mb-enter]')) && !(await X.$('[data-mb-other]')) && !(await X.$('[data-mb-edit]')) && !(await X.$('[data-mb-withdraw]')));

  /* another sub's view: their own bid page never shows anyone else's bid */
  const S = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await W.bidsLogin(S, 'hal@coolbreeze.test', 'Sub-u_hvac');
  await S.waitForSelector('h3:has-text("Belltower Club")', { timeout: 30000 }); await S.click('h3:has-text("Belltower Club")'); await sleep(2500);
  const sv = await S.evaluate(() => document.body.innerText);
  ok('B21 another sub (HVAC) sees none of the manual bids, companies or amounts', !/Demo Plumbing|Delta Drywall|Stone Age|Bright Electric|9,100|14,200|21,900/.test(sv) && !(await S.$('[data-mb-card]')), sv.slice(0, 300));

  /* the phone */
  const PH = await page(await W.bidsCtx(C.b, BUILD, F, 'phone'));
  await openJob(PH, OWN, 'Pass-st_wjohnson');
  await PH.locator('[data-mb-other]').scrollIntoViewIfNeeded(); await PH.click('[data-mb-other]');
  await PH.waitForSelector('[data-mb-form="other"]');
  const wide = await PH.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth, form: document.querySelector('[data-mb-form="other"]').getBoundingClientRect().right }));
  ok('B22 phone: the form fits (no sideways scroll)', wide.sw <= wide.w + 1 && wide.form <= wide.w + 1, wide);
  await PH.fill('[data-mb-form="other"] [data-mb-f="company"]', 'Phone Paint Co'); await PH.fill('[data-mb-form="other"] [data-mb-f="trade"]', 'Painting'); await PH.fill('[data-mb-form="other"] [data-mb-f="amount"]', '3300');
  if (SHOTS) await PH.screenshot({ path: path.join(SHOTS, 'manualbid_phone.png') });
  await PH.click('[data-mb-form="other"] [data-mb-save]');
  ok('B23 phone: saved and shown as its own card', await until(() => bidsAll().some(d => d.manual && d.userCompany === 'Phone Paint Co' && d.amount === 3300)) && !!(await until(() => PH.$('[data-mb-card^="m:"]:has-text("Phone Paint Co")'))));
  ok('B24 bid site: no page errors, no blocking popups', errs.length === 0 && dialogs === 0, { errs, dialogs });
} catch (e) { ok('B bid site run', false, String(e && e.stack || e).slice(0, 600)); }

/* ═════ C. the CRM ═════ */
console.log('\nC. the CRM');
await W.wireCrm(C, BUILD, F);
ok('C0 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
await until(() => C.ev(() => !!(window._gcBidEst && window._gcSys && window._gcAwardSub && window._crm && (window._crm.projects || []).length >= 1)), 40000);
await C.ev(() => window._gcSys.bp.load(true)); await sleep(1500);
const DID = (bidsAll().find(d => d.manual && d.userCompany === 'Delta Drywall Co') || {}).id;
await C.ev(() => window._gcBidEst.open('J1'));
const row = await until(() => C.ev(id => { const r = document.querySelector('#gcsys-modal tr[data-be-bid="manual:' + id + '"]'); return r ? r.innerText : null; }, DID), 20000);
ok('C1 📨 Bids lists the bid entered by hand with the portal bids (✍ Entered by GrayCo · by Wesley Johnson · got by e-mail)', !!row && /Entered by GrayCo/.test(row) && /by Wesley Johnson/.test(row) && /14,200/.test(row), row);
const elecRow = await C.ev(id => { const r = document.querySelector('#gcsys-modal [data-be-manual="manual:' + id + '"]'); return r ? r.textContent : ''; }, SE.id);
ok('C2 an edited one says ✎ edited 1×', /edited 1×/.test(elecRow), elecRow);
await C.ev(id => document.querySelector('#gcsys-modal tr[data-be-bid="manual:' + id + '"] [data-be="award"]').click(), DID);
await until(() => C.ev(() => !!document.querySelector('#gcsys-modal [data-be="cfgo"]')), 10000);
const mailBox = await C.ev(() => { const b = document.querySelector('#gcsys-modal [data-be-mail]'); return b ? { on: b.checked, note: !!document.querySelector('#gcsys-modal [data-be-manualmail]') } : null; });
ok('C3 🏆 Award sheet: "✉️ E-mail … the award" starts unticked for a bid entered by hand', mailBox && mailBox.on === false && mailBox.note, mailBox);
m0 = MAIL.length;
await C.ev(() => document.querySelector('#gcsys-modal [data-be="cfgo"]').click());
const ln = await until(() => C.ev(id => { const l = (window._gcEstimatesState && window._gcEstimatesState.length ? window._gcEstimatesState : window._crm.estimates) || []; const e = l.find(x => x && x.id === 'E1'); const x = e && (e.lines || []).find(y => y.bidRef && y.bidRef.key === 'manual:' + id); return x ? JSON.parse(JSON.stringify(x)) : null; }, DID), 20000);
ok('C4 awarded → ONE sub line in the job\'s estimate like a portal bid: Drywall, $14,200, type sub, bid reference manual', !!ln && ln.cost === 14200 && ln.type === 'sub' && ln.cat === 'Drywall' && ln.bidRef.source === 'manual', ln);
ok('C5 the bid is awarded on the server (crmAwardedAt), no e-mail to the sub', await until(() => !!(rowData('bids/' + DID) || {}).crmAwardedAt) && mailTo('dee@deltadry.test').length === 0, rowData('bids/' + DID));
const onJob = await until(() => C.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); const r = p && (p.subs || []).find(s => s.subId === 'SUB_delta'); return r ? JSON.parse(JSON.stringify(r)) : null; }), 20000);
ok('C6 the sub is put on the CRM job (AWARDSUB, by the CRM sub id the bid carries): Awarded, Drywall, bid $14,200', !!onJob && onJob.status === 'Awarded' && onJob.trade === 'Drywall' && String(onJob.bidAmt) === '14200', onJob);
const gone = await C.ev(() => [...document.querySelectorAll('#gcsys-modal tr[data-be-bid]')].map(r => r.getAttribute('data-be-bid')));
ok('C7 a withdrawn bid is not in 📨 Bids', !gone.some(k => k === 'manual:' + SH2.id), gone);
ok('C8 CRM: no page errors, no blocking dialogs', C.errs.length === 0 && C.dialogs.length === 0, { e: C.errs, d: C.dialogs });
await C.close();
const n = R.filter(Boolean).length; console.log('\nMANUALBID ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
