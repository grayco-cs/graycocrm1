// test_JOBFILT.mjs <build-dir> [shot-png] — patch JOBFILT (owner: "have private public and open closed jobs filter").
// Offline, made-up jobs only: the REAL netlify functions (subportal.js, bid-hub.js) on qaa_world's in-memory Supabase; the BUILT bid site
// (subportal/) and the CRM (offline harness, index.html) in Chromium. Nothing leaves this computer.
//   A. the bid site, GrayCo staff: "Who sees it" (All · 🔒 Private · 🌐 Public) and "Status" (All · Open · Closed) chips with counts;
//      default All + Open; closed = past due / ⏸ bidding closed / closed / won / archived; the pick is kept after a reload; a blocked
//      localStorage never breaks a click; picking a chip makes no server call
//   B. the bid site, a sub: no chips, their list as before
//   C. the CRM 🏗 Bid portal tab (📊 Bids & invites): the same two groups with counts, default All + Open, 📝 / 🗄 / 🗑 views still there,
//      kept after a redraw from this device's storage, no new bid-hub read on a click
//   D. one picture (deviceScaleFactor 2) of both lists with the chips
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, putRow, CALLS } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const SHOT = process.argv[3] || ((process.env.TMPDIR || '/tmp') + '/gc-shots/shots/jobfilt_1.png') /* was an old session folder */;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const F = W.fns(BUILD);

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', SUB = 'sam@demosub.test';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud();
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: SUB, name: 'Sam Demo', company: 'Demo Sub LLC', trades: ['Drywall'], authUserId: 'auth-sub', emailVerifiedAt: ago(500) }, { user_id: 'u_sub', email: SUB });
ACC[SUB] = { pw: 'Sub-Pass-123', id: 'auth-sub' };
const base = { draft: false, tradesSought: 'Drywall', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(100), postedBy: OWN, createdAt: ago(100), updatedAt: ago(50) };
const JOBS = [
  ['J_PRIV_OPEN', 'Demo Private Open Clinic', { status: 'open', visibility: 'private', bidDueDate: DAY(5) }],
  ['J_PUB_OPEN', 'Demo Public Open Library', { status: 'open', visibility: 'public', bidDueDate: DAY(7) }],
  ['J_PRIV_PAST', 'Demo Private Past Due Gym', { status: 'open', visibility: 'private', bidDueDate: DAY(-3) }],
  ['J_PUB_CLOSED', 'Demo Public Closed Office', { status: 'closed', visibility: 'public', bidDueDate: DAY(4) }],
  ['J_PUB_LOCK', 'Demo Public Locked Warehouse', { status: 'open', visibility: 'public', bidDueDate: DAY(6), biddingClosed: true }],
  ['J_PUB_WON', 'Demo Public Won School', { status: 'won', visibility: 'public', bidDueDate: DAY(3) }],
  ['J_PUB_ARCH', 'Demo Public Archived Shed', { status: 'archived', visibility: 'public', bidDueDate: DAY(9), archivedAt: ago(10), archivedReason: 'taken off', archivedBy: OWN }],
];
JOBS.forEach(([id, title, x]) => putRow('jobs', id, Object.assign({ id, title, address: '1 Demo St, Demo TN' }, base, x), { job_id: id }));

const PW = require('playwright') /* from NODE_PATH (was an old session folder) */;
const errs = []; let dialogs = 0;
async function newPage(ctx, tag){
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await p.goto('https://bids.test/'); return p;
}
const titles = p => p.evaluate(() => [...document.querySelectorAll('h3')].map(h => h.textContent.trim()).filter(t => /^Demo /.test(t)).sort());
const chips = (p, a) => p.evaluate(a => Object.fromEntries([...document.querySelectorAll('[' + a + ']')].map(b => [b.getAttribute(a), { t: b.textContent.trim(), on: b.getAttribute('aria-pressed') === 'true' }])), a);
const T = ids => ids.map(id => JOBS.find(j => j[0] === id)[1]).sort();

const C = await W.H.computer(OWN, { build: BUILD });
let bidShot = null, crmShot = null;

/* ═══ A. the bid site, GrayCo staff ═══ */
try {
  const ctx = await W.bidsCtx(C.b, BUILD, F, 'desktop', { deviceScaleFactor: 2, viewport: { width: 1180, height: 760 } });
  const A = await newPage(ctx, 'staff');
  await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await A.waitForSelector('[data-jobfilt] [data-jf-st="open"]', { timeout: 30000 });
  await until(async () => (await titles(A)).length > 0);
  const v0 = await chips(A, 'data-jf-vis'), s0 = await chips(A, 'data-jf-st');
  ok('A1 staff: "Who sees it" All (2) · 🔒 Private (1) · 🌐 Public (1) with the Open status; All picked', v0.all.on && /All \(2\)/.test(v0.all.t) && /🔒 Private \(1\)/.test(v0.private.t) && /🌐 Public \(1\)/.test(v0.public.t), v0);
  /* job archive (r233): the Status chips are Open · Closed · 🗄 Archived (no "All"); archived jobs have their own tab */
  ok('A2 "Status" Open (2) · Closed (4) · 🗄 Archived (1); Open picked by default', s0.open.on && !s0.all && /Open \(2\)/.test(s0.open.t) && /Closed \(4\)/.test(s0.closed.t) && /Archived.*\(1\)/.test((s0.archived || {}).t || ''), s0);
  ok('A3 the default list: only the two open jobs', JSON.stringify(await titles(A)) === JSON.stringify(T(['J_PRIV_OPEN', 'J_PUB_OPEN'])), await titles(A));
  const calls0 = CALLS.length;
  await A.click('[data-jf-st="closed"]'); await sleep(200);
  ok('A4 Closed: past due, closed, ⏸ bidding closed and won (archived is its own 🗄 tab)', JSON.stringify(await titles(A)) === JSON.stringify(T(['J_PRIV_PAST', 'J_PUB_CLOSED', 'J_PUB_LOCK', 'J_PUB_WON'])), await titles(A));
  await A.click('[data-jf-vis="private"]'); await sleep(200);
  const s1 = await chips(A, 'data-jf-st');
  const v1 = await chips(A, 'data-jf-vis');
  ok('A5 🔒 Private + Closed: the past-due private job; the "Who sees it" counts follow the status (Closed: All 4 · Private 1 · Public 3)', JSON.stringify(await titles(A)) === JSON.stringify(T(['J_PRIV_PAST'])) && /\(4\)/.test(v1.all.t) && /\(1\)/.test(v1.private.t) && /\(3\)/.test(v1.public.t), { t: await titles(A), s1, v1 });
  await A.click('[data-jf-vis="public"]'); await A.click('[data-jf-st="archived"]'); await sleep(200);
  ok('A6 🌐 Public + 🗄 Archived: the archived public job', JSON.stringify(await titles(A)) === JSON.stringify(T(['J_PUB_ARCH'])), await titles(A));
  ok('A7 picking chips made no server call', CALLS.length === calls0, CALLS.slice(calls0));
  const ls = await A.evaluate(() => [localStorage.getItem('gc_jobfilt_vis'), localStorage.getItem('gc_jobfilt_st')]);
  await A.reload(); await A.waitForSelector('[data-jf-st="archived"][aria-pressed="true"]', { timeout: 30000 }).catch(() => {});
  const v2 = await chips(A, 'data-jf-vis'), s2 = await chips(A, 'data-jf-st');
  ok('A8 the pick is kept on this device (localStorage) after a reload: 🌐 Public + 🗄 Archived', ls[0] === 'public' && ls[1] === 'archived' && v2.public.on && s2.archived.on, { ls, v2, s2 });
  await A.evaluate(() => { Storage.prototype.setItem = function(){ throw new Error('storage blocked'); }; });
  await A.click('[data-jf-vis="all"]'); await A.click('[data-jf-st="open"]'); await sleep(200);
  ok('A9 a blocked localStorage: the chips still work, no page error', JSON.stringify(await titles(A)) === JSON.stringify(T(['J_PRIV_OPEN', 'J_PUB_OPEN'])) && !errs.length, { t: await titles(A), errs });
  await A.evaluate(() => window.scrollTo(0, 0));
  bidShot = await A.screenshot({ clip: { x: 0, y: 0, width: 1180, height: 560 } });
  await ctx.close();
} catch (e) { ok('A ran', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ B. the bid site, a sub ═══ */
try {
  const ctx = await W.bidsCtx(C.b, BUILD, F, 'desktop');
  const P = await newPage(ctx, 'sub');
  await W.bidsLogin(P, SUB, 'Sub-Pass-123');
  await until(async () => (await titles(P)).length > 0, 30000);
  const t = await titles(P);
  ok('B1 a sub: no filter chips', !(await P.$('[data-jobfilt], [data-jf-vis], [data-jf-st]')), t);
  ok('B2 a sub\'s list as before: the open public job, never a private one they were not invited to', t.includes('Demo Public Open Library') && !t.some(x => /Private/.test(x)), t);
  await ctx.close();
} catch (e) { ok('B ran', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ C. the CRM 🏗 Bid portal tab ═══ */
try {
  await W.wireCrm(C, BUILD, F);
  C.page().on('dialog', () => { dialogs++; });
  ok('C0 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await until(() => C.ev(() => !!(window._gcSys && window._gcSys.bp)), 90000);
  await C.ev(() => { try { localStorage.setItem('gc_bp_mode:owner@grayco-cs.com', 'crm'); } catch (e) {} window._setView('bidportal'); });
  await until(() => C.ev(() => document.querySelectorAll('#gc-sys-bp-mount tr[data-sys-job]').length > 0), 30000);
  const crmChips = () => C.ev(() => Object.fromEntries([...document.querySelectorAll('#gc-sys-bp-mount [data-jobfilt] [data-sys="f"]')].map(b => [b.getAttribute('data-f'), { t: b.textContent.trim(), on: b.classList.contains('on') }])));
  const crmRows = () => C.ev(() => [...document.querySelectorAll('#gc-sys-bp-mount tr[data-sys-job]')].map(r => r.getAttribute('data-sys-job')).sort());
  const c0 = await crmChips();
  ok('C1 "Who sees it" All (2) · 🔒 Private (1) · 🌐 Public (1); "Status" All (7) · Open (2) · Closed (5); All + Open picked',
    c0.anyvis.on && c0.open.on && /All \(2\)/.test(c0.anyvis.t) && /🔒 Private \(1\)/.test(c0.private.t) && /🌐 Public \(1\)/.test(c0.public.t) && /All \(7\)/.test(c0.all.t) && /Open \(2\)/.test(c0.open.t) && /Closed \(5\)/.test(c0.closed.t), c0);
  ok('C2 📝 Drafts / 🗄 Archived (1) / 🗑 Deleted are still their own views', /📝 Drafts \(0\)/.test(c0.draft.t) && /🗄 Archived \(1\)/.test(c0.archived.t) && /🗑 Deleted \(0\)/.test(c0.deleted.t), c0);
  ok('C3 the default list: the two open jobs', JSON.stringify(await crmRows()) === JSON.stringify(['J_PRIV_OPEN', 'J_PUB_OPEN']), await crmRows());
  const hub0 = C.fn.filter(x => x.name === 'bid-hub').length;
  const click = f => C.ev(f => document.querySelector('#gc-sys-bp-mount [data-sys="f"][data-f="' + f + '"]').click(), f);
  await click('closed'); await sleep(200);
  ok('C4 Closed: past due, closed, ⏸ bidding closed, won and archived', JSON.stringify(await crmRows()) === JSON.stringify(['J_PRIV_PAST', 'J_PUB_ARCH', 'J_PUB_CLOSED', 'J_PUB_LOCK', 'J_PUB_WON']), await crmRows());
  await click('public'); await sleep(200);
  const c1 = await crmChips();
  ok('C5 🌐 Public + Closed: four jobs; status counts follow (All 5 · Open 1 · Closed 4)', (await crmRows()).length === 4 && /All \(5\)/.test(c1.all.t) && /Open \(1\)/.test(c1.open.t) && /Closed \(4\)/.test(c1.closed.t), { r: await crmRows(), c1 });
  await click('archived'); await sleep(200);
  const inArch = await crmRows(); await click('archived'); await sleep(200);
  ok('C6 🗄 Archived shows only the archived job; a second click goes back to 🌐 Public + Closed', inArch.join() === 'J_PUB_ARCH' && (await crmRows()).length === 4, inArch);
  ok('C7 no new bid-hub read on a click', C.fn.filter(x => x.name === 'bid-hub').length === hub0, C.fn.slice(-5).map(x => x.name));
  const ls = await C.ev(() => [localStorage.getItem('gc_jobfilt_vis'), localStorage.getItem('gc_jobfilt_st')]);
  ok('C8 kept on this device: public + closed', ls[0] === 'public' && ls[1] === 'closed', ls);
  await click('anyvis'); await click('open'); await sleep(300);
  await C.ev(() => window.scrollTo(0, 0));
  const box = await C.ev(() => { const r = document.querySelector('#gc-sys-bp').getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), w: Math.min(r.width, 1180), h: Math.min(r.height, 520) }; });
  crmShot = await C.page().screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
  ok('C9 no page errors in the CRM', !(C.errs || []).length, C.errs);
} catch (e) { ok('C ran', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ D. one picture, both lists ═══ */
try {
  if (crmShot && bidShot) {
    fs.mkdirSync(path.dirname(SHOT), { recursive: true });
    const ctx = await C.b.newContext({ viewport: { width: 1200, height: 1160 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.setContent('<body style="margin:0;padding:10px;background:#f4f4f5;font:600 14px system-ui">'
      + '<div style="margin:0 0 4px">CRM — 🏗 Bid portal tab</div><img style="width:1180px;display:block;border:1px solid #ddd" src="data:image/png;base64,' + crmShot.toString('base64') + '">'
      + '<div style="margin:10px 0 4px">Bid site — staff jobs list</div><img style="width:1180px;display:block;border:1px solid #ddd" src="data:image/png;base64,' + bidShot.toString('base64') + '"></body>');
    await p.screenshot({ path: SHOT, fullPage: true }); await ctx.close();
  }
  ok('D1 the picture is saved', fs.existsSync(SHOT), SHOT);
} catch (e) { ok('D ran', false, String(e && e.stack || e).slice(0, 600)); }

ok('Z1 no page errors (bid site)', errs.length === 0, errs);
ok('Z2 no dialogs', dialogs === 0, dialogs);
await C.close();
const n = R.filter(Boolean).length; console.log('\nJOBFILT ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
