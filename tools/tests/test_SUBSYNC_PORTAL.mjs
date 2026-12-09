// test_SUBSYNC_PORTAL.mjs <build-dir> [shot-dir] — patch PORTALSUBS in the CRM page (offline harness, made-up subs; the browser half of
// test_SUBSYNC_fn.mjs — test_SUBSYNC.mjs is the earlier SUBSYNC patch's own test and stays as it was).
//   1 a portal sign-up (pending) and an approved one: on the Subs list after a load — no button pressed (the start-up run), all fields, papers
//   2 Subs tab: the name cell shows 🔗 Portal pending / approved, "new from portal", 📎 papers, "portal says …"; opening the tab runs the sync
//   3 the sub's page: the portal account (sign-up, last sign-in, bids, team), every paper with expiry, Open → doc-link (signed on demand),
//     "portal says X" beside the value staff typed (which stays)
//   4 "↻ Bring in portal subs (N new, M updated)": a new account → 1 new, listed; pressed again → 0 new, 0 updated (idempotent)
//   5 the server's marker (live feed) → a new sign-up is on the list within seconds, nothing pressed
//   6 🛡 Sub compliance table: a long trades list stays in its cell (2 lines + "… +N more"); after a person resizes a column no cell's
//     content runs past its cell; inputs fill their cell; on a phone the table scrolls sideways inside its box
//   7 a PM: no button, no sync
import path from 'path'; import fs from 'fs';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 800) : '')); };
const { computer, signIn, sleep, cset, cget, resetCloud, onFn } = await import(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), now = new Date().toISOString(), old = new Date(Date.now() - 30 * 864e5).toISOString();
const LONG = 'Drywall, Paint, Framing, Flooring, Tile, Roofing, Siding, Insulation, Cabinets, Windows & Doors, Demolition, Landscaping, Cleaning, Painting, Fencing and Decks';
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
cset('vendors', [
  { id: 'VS1', name: 'Old Sub LLC', contact: 'Olive Old', email: 'old@example.com', phone: '901-555-0001', isSub: true, trade: 'Drywall', w9: false, coi: true, insExp: day(-4), wc: true, wcExp: day(100), address: '9 Typed Rd, Memphis, TN', updatedAt: old },
  { id: 'VS2', name: 'Long Trades Contracting', contact: 'Lara Long-Name-Representative', email: 'lara@longtrades.test', phone: '901-555-0002', isSub: true, trade: LONG, w9: true, coi: true, insExp: day(105), wc: true, wcExp: day(200), updatedAt: old },
  { id: 'VS3', name: 'Home Supply Depot', email: 'orders@supply.test', isSub: false, updatedAt: old }]);
const doc = (id, type, kind, exp, label) => ({ id, type, kind, label, name: id + '.pdf', exp: exp || '', at: day(-1), file: true });
const ACCTS = [
  { portalUserId: 'u_nina', email: 'nina@newtile.test', role: 'sub', status: 'pending', company: 'New Tile Works LLC', contact: 'Nina New', title: 'Owner', phone: '(901) 555-0411', address: '41 Sample Rd', city: 'Memphis', state: 'TN', zip: '38104',
    website: 'newtile.test', serviceArea: 'Memphis metro, North MS', license: 'TN 4411', trades: ['Tile', 'Flooring'], yearsInBusiness: 7, numEmployees: 9, signupAt: now, approvedAt: '', lastSignInAt: now, bids: 0, quotes: 0,
    team: [{ name: 'Ty Tiler', email: 'ty@newtile.test', phone: '901-555-0413', status: 'active' }],
    docs: [doc('dw9', 'w9', 'w9', '', 'W-9'), doc('dgl', 'insurance_general', 'coi', day(200), 'General liability COI'), doc('dwc', 'insurance_workers_comp', 'wc', day(20), 'Workers\' comp COI'), doc('dagr', 'other', 'other', '', 'Signed sub agreement')] },
  { portalUserId: 'u_old', email: 'olive@oldsubportal.test', role: 'sub', status: 'approved', company: 'Old Sub Co', contact: 'Olive Other', phone: '901 555 0001', address: '1 Other St', city: 'Memphis', state: 'TN', trades: ['Drywall', 'Tape'],
    serviceArea: 'Shelby County', signupAt: old, approvedAt: old, lastSignInAt: day(-2) + 'T15:00:00Z', bids: 2, quotes: 0, team: [], docs: [doc('ow9', 'w9', 'w9', '', 'W-9'), doc('ogl', 'insurance_general', 'coi', day(300), 'General liability COI')] }];
const FEEDS = [], LINKS = [];
let FEED = ACCTS.slice();
onFn('sub-accounts', ({ body, A }) => {
  const admin = A && A.name === 'wjohnson@grayco-cs.com';
  if (!admin) return { status: 403, body: { ok: false, error: 'Only an owner — or the office, to look — opens sub portal accounts.' } };
  if (body && body.action === 'crm-feed') { FEEDS.push(Date.now()); return { ok: true, accounts: JSON.parse(JSON.stringify(FEED)), at: new Date().toISOString() }; }
  if (body && body.action === 'doc-link') { LINKS.push(body); return { ok: true, url: 'http://app.local/__signed/' + body.id + '/' + body.docId + '.pdf?token=s', name: body.docId + '.pdf' }; }
  return { ok: true, accounts: [], total: 0, counts: {}, log: [] };
});
onFn('bid-hub', ({ query }) => query && query.subs ? { ok: true, subs: [] } : { ok: true, jobs: [], me: {} });
const waitOn = async (c, f, arg, ms = 25000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const rec = (c, e) => c.ev(e => JSON.parse(JSON.stringify((window._crm.vendors || []).find(v => v.email === e || (v.altEmails || []).includes(e)) || null)), e);

const A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
await signIn(A, 'wjohnson@grayco-cs.com', 15000);
const t0 = Date.now();
/* 1. after a load, nothing pressed */
const n1 = await waitOn(A, () => (window._crm.vendors || []).find(v => v.email === 'nina@newtile.test'), null, 60000);
const N = await rec(A, 'nina@newtile.test'), O = await rec(A, 'old@example.com');
ok('1a a PENDING portal sign-up is on the Subs list after a load (' + Math.round((Date.now() - t0) / 1000) + ' s, nothing pressed): company, contact, phone, e-mail, address, trades, service area, license, source "portal", portal status',
  !!n1 && N.name === 'New Tile Works LLC' && N.contact === 'Nina New' && N.phone === '(901) 555-0411' && /41 Sample Rd, Memphis, TN 38104/.test(N.address) && N.trade === 'Tile, Flooring' && N.serviceArea === 'Memphis metro, North MS' && N.license === 'TN 4411' && N.source === 'portal' && N.portal.status === 'pending' && N.isSub === true, N);
ok('1b …its papers (4) and the compliance fields from them (W-9 ✓, COI ' + day(200) + ', WC ' + day(20) + '), the team member as a contact', N.portal.docs.length === 4 && N.w9 && N.insExp === day(200) && N.wcExp === day(20) && (N.contacts || []).some(c => c.email === 'ty@newtile.test'), N);
ok('1c an approved portal account matched to an existing CRM sub by phone: merged (no duplicate), what staff typed kept, expired COI date moved to the newer paper, W-9 now on file, "portal says" kept beside',
  !(await A.ev(() => (window._crm.vendors || []).some(v => v.email === 'olive@oldsubportal.test'))) && O.contact === 'Olive Old' && O.address === '9 Typed Rd, Memphis, TN' && O.insExp === day(300) && O.w9 === true && O.portal.status === 'approved' && O.portalSays && /1 Other St/.test(O.portalSays.address), O);
await sleep(2500);
ok('1d saved to the cloud\'s vendors row (every computer gets it)', (cget('vendors') || []).some(v => v && v.email === 'nina@newtile.test'), (cget('vendors') || []).map(v => v.email));

/* 2. the Subs tab */
const fBefore = FEEDS.length;
await A.ev(() => window._setView('subs'));
const tab = await waitOn(A, () => { const t = [...document.querySelectorAll('table')].find(x => x.classList.contains('gc-subcomp')); return t ? true : null; }, null, 20000);
const chips = await waitOn(A, () => { const c = document.querySelector('[data-gcps-chips="SBPninanewtiletest"]'), d = document.querySelector('[data-gcps-chips="VS1"]'); return c && d ? { n: c.textContent, o: d.textContent } : null; }, null, 15000);
ok('2a Subs tab: the portal sub has 🔗 Portal pending · new from portal · 📎 4 papers; the merged CRM sub Portal approved · portal says', !!tab && !!chips && /Portal pending/.test(chips.n) && /new from portal/.test(chips.n) && /4 papers/.test(chips.n) && /Portal approved/.test(chips.o) && /portal says/.test(chips.o), chips);
await waitOn(A, f => document.querySelector('[data-gcps-run]') && FEEDS.length > f, fBefore, 15000);
const btn0 = await A.ev(() => (document.querySelector('[data-gcps-run]') || {}).textContent || '');
ok('2b opening the Subs tab brings them in at once (a crm-feed read) and shows "↻ Bring in portal subs (N new, M updated)"', FEEDS.length > fBefore && /↻ Bring in portal subs \(\d+ new, \d+ updated\)/.test(btn0), { btn0, f: FEEDS.length, fBefore });

/* 3. the sub's page */
await waitOn(A, () => !!document.querySelector('[data-gcps-chips="SBPninanewtiletest"]'), null, 10000);
await A.ev(() => document.querySelector('[data-gcps-chips="SBPninanewtiletest"]').closest('td').querySelector('b').click());
const det = await waitOn(A, () => { const d = document.querySelector('[data-gcps-detail="SBPninanewtiletest"]'); return d ? d.textContent : null; }, null, 10000);
ok('3a the sub\'s page: 🔗 Portal account pending, signed up / last sign-in / bids, service area, team, every paper with its expiry', !!det && /Portal account/.test(det) && /pending/.test(det) && /Signed up/.test(det) && /last sign-in/.test(det) && /Memphis metro/.test(det) && /Ty Tiler/.test(det) && /Signed sub agreement/.test(det) && /General liability COI/.test(det) && /expires in 20 d/.test(det), det);
if (SHOTS) { try { const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await A.ev(() => { const d = document.querySelector('[data-gcps-detail="SBPninanewtiletest"]'); if (d) d.scrollIntoView({ block: 'center' }); }); await sleep(600);
  await A.page().screenshot({ path: path.join(SHOTS, 'portal_sub_detail.png') }); await cdp.send('Emulation.clearDeviceMetricsOverride'); } catch (e) { console.log('shot', e.message); } }
const pages0 = A.ctx.pages().length;
await A.ev(() => document.querySelector('[data-gcps-detail="SBPninanewtiletest"] [data-gcps-doc="dgl"]').click());
await waitOn(A, n => n, null, 300); for (let i = 0; i < 30 && !LINKS.length; i++) await sleep(200); await sleep(800);
ok('3b Open → doc-link for that paper (signed on demand, in a new tab)', LINKS.length === 1 && LINKS[0].id === 'u_nina' && LINKS[0].docId === 'dgl' && A.ctx.pages().length > pages0, { LINKS, p: A.ctx.pages().length });
for (const p of A.ctx.pages().slice(1)) await p.close().catch(() => {});
const closeDetail = () => A.ev(() => { const c = [...document.querySelectorAll('#root button')].find(b => b.textContent.trim() === 'Cancel' && document.querySelector('[data-gcps-detail]')); if (c) c.click(); });
await closeDetail(); await sleep(800);
await waitOn(A, () => !!document.querySelector('[data-gcps-chips="VS1"]'), null, 10000);
await A.ev(() => document.querySelector('[data-gcps-chips="VS1"]').closest('td').querySelector('b').click());
const det2 = await waitOn(A, () => { const d = document.querySelector('[data-gcps-detail="VS1"] [data-gcps-says]'); return d ? d.textContent : null; }, null, 10000);
ok('3c a CRM sub whose portal details differ: "Portal says something different" — Address 9 Typed Rd (kept) — portal says 1 Other St', !!det2 && /9 Typed Rd/.test(det2) && /portal says/.test(det2) && /1 Other St/.test(det2), det2);

/* 4. ↻ Bring in portal subs */
await closeDetail(); await sleep(600);
FEED = ACCTS.concat([{ portalUserId: 'u_pat', email: 'pat@demopaint.test', role: 'sub', status: 'approved', company: 'Demo Paint Pros', contact: 'Pat Paint', phone: '901-555-0444', trades: ['Paint'], signupAt: now, approvedAt: now, lastSignInAt: now, bids: 1, quotes: 0, team: [], docs: [doc('pw9', 'w9', 'w9', '', 'W-9')] }]);
await A.ev(() => window._setView('subs')); await sleep(1200);
await A.ev(() => document.querySelector('[data-gcps-run]').click());
const res1 = await waitOn(A, () => { const r = document.querySelector('[data-gcps-res]'); return r && /new/.test(r.textContent) ? r.textContent : null; }, null, 30000);
const pat = await waitOn(A, () => (window._crm.vendors || []).find(v => v.email === 'pat@demopaint.test'), null, 10000);
ok('4a ↻ Bring in portal subs → "1 new" — Demo Paint Pros listed and on the Subs list', !!res1 && /1 new/.test(res1) && /Demo Paint Pros/.test(res1) && !!pat, res1);
await sleep(1500);
await A.ev(() => document.querySelector('[data-gcps-run]').click());
const res2 = await waitOn(A, r1 => { const r = document.querySelector('[data-gcps-res]'); const b = document.querySelector('[data-gcps-run]'); return r && b && !b.disabled && /0 new, 0 updated/.test(r.textContent) ? r.textContent + ' | ' + b.textContent : null; }, null, 30000);
ok('4b pressed again: "0 new, 0 updated" — nothing changes (idempotent), no duplicate', !!res2 && (await A.ev(() => (window._crm.vendors || []).filter(v => v.email === 'pat@demopaint.test').length)) === 1, res2);

/* 5. the server's marker on the live feed → within seconds */
FEED = FEED.concat([{ portalUserId: 'u_quin', email: 'quin@demoquick.test', role: 'supplier', status: 'approved', company: 'Quick Demo Supply', contact: 'Quin Quick', phone: '901-555-0555', trades: [], signupAt: now, lastSignInAt: now, bids: 0, quotes: 3, team: [], docs: [] }]);
const t5 = Date.now();
await A.ev(() => window._gcPortalSub.onSig(new Date().toISOString()));
const q = await waitOn(A, () => (window._crm.vendors || []).find(v => v.email === 'quin@demoquick.test'), null, 20000);
ok('5 the marker gc_portal_subs_sig changed (a sign-up was saved) → the new supplier is on the list in ' + Math.round((Date.now() - t5) / 100) / 10 + ' s, as a vendor (isSub false)', !!q && q.isSub === false && q.cat === 'Supplier' && Date.now() - t5 < 15000, q);

/* 6. 🛡 Sub compliance table: nothing runs past its cell */
await A.ev(() => { window._setView('dashboard'); }); await sleep(400); await A.ev(() => window._setView('subs')); await sleep(1500);
const tcell = await A.ev(() => { const t = document.querySelector('table.gc-subcomp'); const tr = [...t.querySelectorAll('tbody tr')].find(r => /Long Trades/.test(r.textContent)); const td = tr.children[1]; return { txt: td.textContent, more: !!td.querySelector('[data-gcps-more]'), title: (td.querySelector('.gcps-tr') || {}).title || '', h: td.querySelector('.gcps-trl').getBoundingClientRect().height, lh: parseFloat(getComputedStyle(td.querySelector('.gcps-trl')).lineHeight) || 16 }; });
ok('6a a long trades list: 2 lines at most + "… +N more", the whole list on hover (title)', /\+\d+ more/.test(tcell.txt) && tcell.title === LONG.split(/\s*,\s*/).join(', ') && tcell.h <= tcell.lh * 2 + 2, tcell);
const over = () => A.ev(() => { const t = document.querySelector('table.gc-subcomp'); const bad = [];
  [...t.querySelectorAll('tbody tr')].forEach((tr, i) => [...tr.children].forEach((td, j) => { const r = td.getBoundingClientRect();
    if (td.scrollWidth > td.clientWidth + 1) bad.push(i + ':' + j + ' scroll ' + td.scrollWidth + '>' + td.clientWidth + ' ' + td.innerHTML.slice(0, 400));
    td.querySelectorAll('input,span,div,b,button').forEach(el => { const e = el.getBoundingClientRect(); if (e.width && (e.right > r.right + 1 || e.left < r.left - 1)) bad.push(i + ':' + j + ' ' + el.tagName + ' ' + Math.round(e.right) + '>' + Math.round(r.right)); }); }));
  return { bad: bad.slice(0, 12), n: bad.length, w: t.getBoundingClientRect().width }; });
const o0 = await over();
ok('6b desk: no cell\'s content runs past its cell (trades, rep / phone inputs, GL Ins "expires in N days", ⛔ reason)', o0.n === 0, o0);
/* a person drags the Trade column narrower and the GL Ins column narrower (patch PROJTBL's handles) */
const drag = async (label, dx) => { const h = await A.ev(l => { const th = [...document.querySelectorAll('table.gc-subcomp thead th')].find(x => x.textContent.trim().toUpperCase() === l); const g = th && th.querySelector('.gccw-h'); if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, label);
  if (!h) return false; const m = A.page().mouse; await m.move(h.x, h.y); await m.down(); await m.move(h.x + dx / 2, h.y, { steps: 4 }); await m.move(h.x + dx, h.y, { steps: 4 }); await m.up(); await sleep(400); return true; };
await waitOn(A, () => !!document.querySelector('table.gc-subcomp thead th .gccw-h'), null, 20000);
const d1 = await drag('TRADE', -80), d2 = await drag('GL INS', -50), d3 = await drag('PHONE', -40);
await sleep(800);
const o1 = await over();
const ws = await A.ev(() => [...document.querySelectorAll('table.gc-subcomp thead th')].slice(0, 6).map(th => Math.round(th.getBoundingClientRect().width)));
ok('6c after a person resizes columns (Trade, GL Ins, Phone narrower — widths kept): still no content past its cell; the inputs fill their cells', d1 && d2 && d3 && o1.n === 0 && ws[1] < 130, { o1, ws, d1, d2, d3 });
await A.b.close().catch(() => {});

/* phone */
const P = await computer('wjohnson@grayco-cs.com', { build: BUILD, mobile: true });
await signIn(P, 'wjohnson@grayco-cs.com', 15000);
await waitOn(P, () => (window._crm.vendors || []).some(v => v.email === 'nina@newtile.test'), null, 60000);
await waitOn(P, () => document.readyState === 'complete', null, 60000); /* the phone page finishes loading (every patch's CSS in) before the layout is measured */
await P.ev(() => window._setView('subs'));
await waitOn(P, () => !!document.querySelector('table.gc-subcomp'), null, 20000); await sleep(1200);
const ph = await P.ev(() => { const t = document.querySelector('table.gc-subcomp'), w = t.parentElement; const bad = [];
  [...t.querySelectorAll('tbody tr')].forEach((tr, i) => [...tr.children].forEach((td, j) => { if (td.scrollWidth > td.clientWidth + 1) bad.push(i + ':' + j); }));
  return { wrap: w.classList.contains('gc-subcomp-wrap'), ox: getComputedStyle(w).overflowX, ww: w.clientWidth, tw: t.scrollWidth, page: document.documentElement.scrollWidth, vw: innerWidth, bad }; });
ok('6d phone: the table scrolls sideways inside its own box (the page does not), no cell content past its cell', ph.wrap && ph.ox === 'auto' && ph.tw > ph.ww && ph.bad.length === 0, ph);
await P.b.close().catch(() => {});

/* 7. a PM */
const M = await computer('pm@grayco-cs.com', { build: BUILD });
await signIn(M, 'pm@grayco-cs.com', 15000);
const fm = FEEDS.length; await sleep(9000);
const pmBtn = (await waitOn(M, () => window._gcPortalSub && window._crm ? (/data-gcps-run/.test(window._gcPortalSub.button()) ? 'BTN' : 'EMPTY')   /* patch SUBPRICE: a PM may see 💲 Sub prices — never ↻ Bring in */ : null, null, 30000)) === 'EMPTY' ? '' : 'x';
ok('7 a PM: no "Bring in portal subs" button, and the sync does not read the portal accounts on their computer', pmBtn === '' && FEEDS.length === fm, { pmBtn, f: FEEDS.length - fm });
await M.b.close().catch(() => {});
const n = R.filter(Boolean).length; console.log('SUBSYNC_PORTAL ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
