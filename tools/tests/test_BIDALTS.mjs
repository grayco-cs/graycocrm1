// test_BIDALTS.mjs <build-dir> [shot-dir] — patch BIDALTS (owner 12/16: "when people are putting in bids on bid site, they can put in their base
// bid and have a section for alternates for people needing different, so I can see base bids as the price on my bids but I need to click their
// bid and see alternates too and all the PDFs"). Offline: the REAL subportal.js / bid-hub.js on qaa_world's in-memory Supabase; the BUILT bid site
// (subportal/, desktop + an iPhone-sized touch profile) and the CRM (offline harness). Made-up people, companies, jobs and amounts only.
//   B. a made-up sub bids on the bid site: base $10,000 + Alt 1 +$1,200 + Alt 2 −$500 (a third row added and removed), 2 PDFs → saved on the bid
//   E. on the phone she opens her bid: the alternates are there; she changes the base and updates → alternates and PDFs kept; fits the phone
//   X. another sub sees none of it
//   C. the CRM 📊 All bids: $10,000 + "+2 alts"; an old bid without alternates still shows; 🔍 Bid details → both alternates with base ± each
//      ($11,200 / $9,500), both PDFs with Open + Download (each answers with the PDF), notes / exclusions, submitted, revisions; the totals toggle
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const F = W.fns(BUILD);

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('estimates', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const PAPERS = id => putRow('subdocs', id, { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: 'd' + k, type: k, fileName: k + '.pdf', fileRef: 'u/' + id + '/' + k + '.pdf', expirationDate: k === 'w9' ? null : DAY(200) })) }, { user_id: id });
const SUBS = {
  ann: { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', phone: '9015550111', trades: ['Drywall'] },
  pete: { id: 'u_pete', email: 'pete@demopaint.test', name: 'Pete Brush', company: 'Demo Painting Co', phone: '9015550122', trades: ['Painting'] },
};
Object.values(SUBS).forEach(u => { putRow('users', u.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + u.id, emailVerifiedAt: ago(500) }, u), { user_id: u.id, email: u.email }); ACC[u.email] = { pw: 'Pass-' + u.id + '-1', id: 'auth-' + u.id }; PAPERS(u.id); });
const BT = 'j_alts_demo';
putRow('jobs', BT, { id: BT, title: 'Demo Lofts - Phase 2', address: '9 Demo Way, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(8), bidDueTime: '14:00', grayCoRole: 'sub', tradesSought: 'Drywall, Painting',
  pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(200), postedBy: OWN, createdAt: ago(200), plans: [] }, { job_id: BT });
['ann', 'pete'].forEach(k => putRow('invites', 'inv_' + k, { id: 'inv_' + k, jobId: BT, email: SUBS[k].email, usedAt: ago(100), usedBy: SUBS[k].id }, { job_id: BT, email: SUBS[k].email }));
/* an old bid from before alternates (Pete) */
putRow('bids', 'b_pete', { id: 'b_pete', jobId: BT, userId: 'u_pete', userName: 'Pete Brush', userCompany: 'Demo Painting Co', userEmail: SUBS.pete.email, amount: 8800, trade: 'Painting', scope: 'Interior paint', exclusions: 'Exterior',
  docs: [{ id: 'p1', name: 'pete-bid.pdf', type: 'application/pdf', size: 900, fileRef: 'u/u_pete/pete-bid.pdf' }], submittedAt: ago(50) }, { job_id: BT, user_id: 'u_pete' });
W.STORE.set('subportal-files/u/u_pete/pete-bid.pdf', W.PDF('PETE'));

const errs = []; let dialogs = 0;
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
async function newPage(ctx, tag){ const p = await ctx.newPage(); p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); return p; }
async function authRoutes(ctx){
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => {
    const rq = r.request(), t = String(rq.headers().authorization || '').replace(/^Bearer\s+/i, ''), e = TOK[t];
    if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: ACC[e].id, email: e }) });
  });
  return ctx;
}
async function openJob(P, title){ await P.waitForSelector('h3:has-text("' + title + '")', { timeout: 30000 }); await P.click('h3:has-text("' + title + '")'); await P.waitForSelector('[data-bid-form="1"]', { timeout: 20000 }); }
const annBid = () => rowsOf('bids').map(r => r.data).find(b => b && b.userId === 'u_ann') || null;
const UA_IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

const C = await W.H.computer(OWN, { build: BUILD });
try {
  /* ══ B. Ann bids on the bid site (desktop) ══ */
  const ctx = await authRoutes(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  const A = await newPage(ctx, 'ann-desktop'); await A.goto('https://bids.test/'); await W.bidsLogin(A, SUBS.ann.email, 'Pass-u_ann-1');
  await openJob(A, 'Demo Lofts');
  const lab = await A.evaluate(() => { const f = document.querySelector('[data-bid-amount]'); const l = f && f.closest('div').querySelector('label'); return l ? l.innerText : ''; });
  ok('B1 the bid form: "Base bid ($)" is the main price and "Alternates (optional)" sits under it with "+ Add alternate"', /Base bid/i.test(lab) && /Alternates \(optional\)/.test(await text(A, '[data-bid-alts]')) && !!(await A.$('[data-alt-add]')), lab);
  await A.locator('[data-bid-pdf] input[type=file]').setInputFiles([{ name: 'ann-proposal.pdf', mimeType: 'application/pdf', buffer: W.PDF('ANN-PROPOSAL') }, { name: 'ann-exclusions.pdf', mimeType: 'application/pdf', buffer: W.PDF('ANN-EXCL') }]);
  await A.waitForFunction(() => /ann-proposal\.pdf/.test(document.querySelector('[data-bid-pdf]').innerText) && /ann-exclusions\.pdf/.test(document.querySelector('[data-bid-pdf]').innerText), null, { timeout: 10000 });
  await A.fill('[data-bid-amount]', '10,000');
  await A.fill('[data-bid-scope]', 'Hang, tape and finish all units'); await A.fill('[data-bid-exclusions]', 'Insulation, fire caulk'); await A.fill('[data-bid-notes]', 'Price good 30 days');
  for (let i = 0; i < 3; i++) await A.click('[data-alt-add]');
  const row = n => '[data-alt-row="' + n + '"] ';
  await A.fill(row(1) + '[data-alt-name]', 'Alt 1 — Type C board in breezeways'); await A.fill(row(1) + '[data-alt-amount]', '1,200'); await A.fill(row(1) + '[data-alt-note]', 'All 3 breezeways');
  await A.fill(row(2) + '[data-alt-name]', 'Alt 2 — Level 4 finish in units only'); await A.click(row(2) + '[data-alt-sign="deduct"]'); await A.fill(row(2) + '[data-alt-amount]', '500');
  await A.fill(row(3) + '[data-alt-name]', 'Alt 3 — not wanted'); await A.click(row(3) + '[data-alt-remove]');
  ok('B2 a row is removed before sending (3 added, 1 removed → 2 rows)', (await A.$$('[data-alt-row]')).length === 2);
  if (SHOTS) { await A.evaluate(() => document.querySelector('[data-bid-alts]').scrollIntoView({ block: 'center' })); await sleep(300); await A.screenshot({ path: path.join(SHOTS, 'bidalts_1_form_desktop.png') }); }
  await A.click('[data-bid-submit]');
  const b1 = await until(() => { const b = annBid(); return b && (b.alternates || []).length === 2 ? b : null; }, 20000);
  ok('B3 sent: base $10,000, Alt 1 +$1,200 (note kept), Alt 2 −$500, the removed row gone, both PDFs saved with the bid', !!b1 && b1.amount === 10000 && b1.alternates[0].amount === 1200 && b1.alternates[0].sign === 'add' && b1.alternates[0].note === 'All 3 breezeways'
    && b1.alternates[1].amount === 500 && b1.alternates[1].sign === 'deduct' && (b1.docs || []).length === 2 && b1.docs.every(d => /^u\/u_ann\//.test(d.fileRef || '')), b1);
  ok('B4 the sub sees "2 alternates" on her submitted bid; no error, no pop-up', !!(await until(async () => /2 alternates/.test(await text(A, '[data-bid-submitted]')))) && !(await A.$('[data-bid-err]')), await text(A, '[data-bid-submitted]'));
  const bad0 = (await A.$$('[data-alt-row]')).length;
  await A.click('[data-alt-add]'); await A.fill('[data-alt-row="' + (bad0 + 1) + '"] [data-alt-name]', 'Alt 3 — no price'); await A.click('[data-bid-submit]');
  ok('B5 a half-filled alternate (name, no amount) is said in the form — nothing guessed, nothing saved', /give it a name and an amount/.test(await (await A.waitForSelector('[data-bid-err]', { timeout: 5000 })).innerText()) && (annBid().alternates || []).length === 2);
  await A.click('[data-alt-row="' + (bad0 + 1) + '"] [data-alt-remove]');
  await A.close();
  /* ══ E. Ann on her phone: edit keeps them ══ */
  const pctx = await authRoutes(await W.bidsCtx(C.b, BUILD, F, 'phone', { userAgent: UA_IP }));
  const P = await newPage(pctx, 'ann-phone'); await P.goto('https://bids.test/'); await W.bidsLogin(P, SUBS.ann.email, 'Pass-u_ann-1');
  await openJob(P, 'Demo Lofts');
  const pv = await P.evaluate(() => [...document.querySelectorAll('[data-alt-row]')].map(r => ({ n: r.querySelector('[data-alt-name]').value, a: r.querySelector('[data-alt-amount]').value, d: r.querySelector('[data-alt-sign="deduct"]').getAttribute('aria-pressed') })));
  ok('E1 her bid opens with both alternates filled in (name, amount, deduct)', pv.length === 2 && /Type C/.test(pv[0].n) && pv[0].a === '1200' && pv[1].d === 'true' && pv[1].a === '500', pv);
  const w = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
  ok('E2 the bid form fits the phone (no sideways scroll)', w.sw <= w.w + 1, w);
  if (SHOTS) { await P.click('#bids-a2-card button:has-text("Not now")', { timeout: 3000 }).catch(() => {}); await P.evaluate(() => document.querySelector('[data-bid-alts]').scrollIntoView({ block: 'start' })); await P.evaluate(() => window.scrollBy(0, -120)); await sleep(300); await P.screenshot({ path: path.join(SHOTS, 'bidalts_2_form_phone.png') }); }
  await P.fill('[data-bid-amount]', '10000.00'); await P.fill('[data-bid-notes]', 'Price good 45 days');
  await P.click('[data-bid-submit]');
  const b2 = await until(() => { const b = annBid(); return b && /45 days/.test(b.notes || '') ? b : null; }, 20000);
  ok('E3 "Update Bid" from the phone keeps both alternates and both PDFs; the change is a revision', !!b2 && (b2.alternates || []).length === 2 && (b2.docs || []).length === 2 && (b2.revisions || []).length >= 1, b2);
  await P.close();
  /* ══ X. another sub ══ */
  const xctx = await authRoutes(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  const X = await newPage(xctx, 'pete'); await X.goto('https://bids.test/'); await W.bidsLogin(X, SUBS.pete.email, 'Pass-u_pete-1');
  await openJob(X, 'Demo Lofts');
  await sleep(800);
  const xb = await X.evaluate(() => document.body.innerText);
  ok('X1 another sub (Pete) never sees Ann\'s alternates, PDFs or bid; his own old bid shows with no alternates', !/Type C|breezeway|ann-proposal|Demo Drywall|10,000/.test(xb) && /8,800/.test(xb) && (await X.$$('[data-alt-row]')).length === 0, xb.slice(0, 400));
  await X.close();
  /* ══ C. the CRM ══ */
  await W.wireCrm(C, BUILD, F);
  ok('C0 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await until(() => C.ev(() => !!(window._gcBidEst && window._gcBidEst.open && window._gcBidAlts)), 90000);
  const ak = 'portal:' + annBid().id;
  await C.ev(id => window._gcBidEst.open(id), BT);
  const rows = await until(() => C.ev(() => { const l = [...document.querySelectorAll('#gcsys-modal tr[data-be-bid]')].map(tr => ({ k: tr.getAttribute('data-be-bid'), amt: tr.children[1] ? tr.children[1].innerText : '', chip: (tr.querySelector('[data-ba-chip]') || {}).innerText || '' })); return l.length >= 2 && l.some(x => x.chip) ? l : null; }), 25000);
  const ar = (rows || []).find(x => /\+2 alts/.test(x.chip)) || {}, pr = (rows || []).find(x => /8,800/.test(x.amt)) || {};
  ok('C1 📊 All bids: Ann\'s price is the BASE BID $10,000 with a small "+2 alts" chip', /\$10,000/.test(ar.amt) && !/11,200|9,500/.test(ar.amt) && ar.chip === '+2 alts', rows);
  ok('C2 the old bid without alternates still shows ($8,800, no chip)', !!pr.k && !pr.chip, rows);
  await C.ev(k => document.querySelector('#gcsys-modal [data-ba-chip="' + k + '"]').click(), ar.k);
  const det = await until(() => C.ev(() => { const m = document.getElementById('gc-bidalts'); if (!m) return null;
    return { t: m.innerText, base: m.querySelector('[data-ba-base]').getAttribute('data-ba-base'), alts: [...m.querySelectorAll('[data-ba-alt]')].map(r => ({ sign: r.querySelector('[data-ba-sign]').getAttribute('data-ba-sign'), amt: r.querySelector('[data-ba-amt]').getAttribute('data-ba-amt'), tot: r.querySelector('[data-ba-total]').getAttribute('data-ba-total') })),
      files: [...m.querySelectorAll('[data-ba-file]')].map(f => ({ t: f.innerText, open: (f.querySelector('a[data-ba-fopen]') || {}).href || '', dl: (f.querySelector('a[data-ba-fdl]') || {}).href || '', dlAttr: (f.querySelector('a[data-ba-fdl]') || { getAttribute: () => '' }).getAttribute('download') })) }; }), 10000);
  ok('C3 clicking the bid opens its detail: base $10,000; Alt 1 + $1,200 → $11,200; Alt 2 − $500 → $9,500 (names, notes)', !!det && det.base === '10000' && det.alts.length === 2 && det.alts[0].sign === 'add' && det.alts[0].amt === '1200' && det.alts[0].tot === '11200'
    && det.alts[1].sign === 'deduct' && det.alts[1].amt === '500' && det.alts[1].tot === '9500' && /Type C board in breezeways/.test(det.t) && /All 3 breezeways/.test(det.t), det);
  ok('C4 … the sub\'s notes and exclusions, when it was submitted, and its revisions', !!det && /Price good 45 days/.test(det.t) && /Insulation, fire caulk/.test(det.t) && /Submitted/.test(det.t) && /replaced the bid/.test(det.t), det && det.t.slice(0, 900));
  ok('C5 … both PDFs, each with 📄 Open and ⬇ Download', !!det && det.files.length === 2 && det.files.every(f => /Open/.test(f.t) && /Download/.test(f.t) && /^https:\/\//.test(f.open) && /download=/.test(f.dl) && !!f.dlAttr) && /ann-proposal\.pdf/.test(det.t) && /ann-exclusions\.pdf/.test(det.t), det && det.files);
  const got = await C.ev(async L => Promise.all(L.map(u => fetch(u).then(r => r.text()).then(t => t.slice(0, 40)).catch(e => 'ERR ' + e.message))), det ? det.files.flatMap(f => [f.open, f.dl]) : []);
  ok('C6 every Open / Download link answers with the PDF (2 files × 2 links)', got.length === 4 && got.every(t => /^%PDF/.test(t)) && /ANN-PROPOSAL/.test(got[0]) && /ANN-EXCL/.test(got[2]), got);
  if (SHOTS) { await C.ev(() => { const c = document.getElementById('gc-boot-cover'); if (c) c.remove(); }); await sleep(300); await C.page().screenshot({ path: path.join(SHOTS, 'bidalts_3_crm_detail_desktop.png') }); }   /* the harness's boot cover lingers offline; off for the picture only */
  /* the totals toggle: choose Alt 1 → "with alts $11,200" on the list when ticked */
  await C.ev(() => { const c = document.querySelector('#gc-bidalts [data-ba-pick="0"]'); c.click(); });
  await C.ev(() => document.querySelector('#gc-bidalts [data-ba-close]').click());
  await C.ev(() => { const t = document.querySelector('#gcsys-modal [data-ba-toggle]'); t.click(); });
  const wa = await until(() => C.ev(k => { const e = document.querySelector('#gcsys-modal [data-ba-with="' + k + '"]'); return e ? e.innerText : null; }, ar.k), 8000);
  const amtAfter = await C.ev(k => document.querySelector('#gcsys-modal tr[data-be-bid="' + k + '"]').getAttribute('data-amount'), ar.k);
  ok('C7 "Include chosen alternates in totals": Alt 1 chosen → "with alts $11,200" on the list; the base stays the price ($10,000)', /with alts \$11,200/.test(wa || '') && amtAfter === '10000', { wa, amtAfter });
  if (SHOTS) {
    await C.page().setViewportSize({ width: 390, height: 844 });
    await C.ev(k => window._gcBidAlts.open(k), ar.k); await C.ev(() => { const c = document.getElementById('gc-boot-cover'); if (c) c.remove(); }); await sleep(400);
    const pw = await C.ev(() => { const m = document.querySelector('#gc-bidalts .ba-in'); return { sw: m.scrollWidth, w: window.innerWidth }; });
    ok('C8 the bid detail fits a phone (no sideways scroll)', pw.sw <= pw.w + 1, pw);
    await C.page().screenshot({ path: path.join(SHOTS, 'bidalts_4_crm_detail_phone.png') });
    await C.page().setViewportSize({ width: 1440, height: 900 });
  }
  ok('C9 CRM: no page errors, no blocking dialogs', C.errs.length === 0 && C.dialogs.length === 0, { e: C.errs, d: C.dialogs });
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 1200)); }
ok('Z bid site: no page errors, no blocking dialogs', errs.length === 0 && dialogs === 0, { errs, dialogs });
await C.close();
const n = R.filter(Boolean).length; console.log('\nBIDALTS ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
