// test_BIDALTS_fn.mjs <build-dir> — patch BIDALTS (owner 12/16: "when people are putting in bids on bid site, they can put in their base bid and
// have a section for alternates for people needing different, so I can see base bids as the price on my bids but I need to click their bid and
// see alternates too and all the PDFs"). Offline: the REAL subportal.js / bid-hub.js / _lib/bidalts.js / _lib/bidlevel.js on qaa_world's
// in-memory Supabase. Made-up people, companies, jobs and amounts only — nothing leaves this computer.
//   S. the sub's save: alternates cleaned and stored on the bid ({ name, sign, amount, note }); empty rows dropped; junk refused; at most 20
//   E. editing: a save with no `alternates` (an old page) keeps them; a changed list → the revision keeps what it was; [] clears
//   C. the CRM (bid-hub ?subbids=): the base bid stays `amount`; alternates with base ± each; both PDFs with links; an old bid with none still listed
//   P. privacy: another sub never gets them (load, results sharing); a coworker's read-only copy carries no alternates / files
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const F = W.fns(BUILD);
const HUB = require(path.join(FN, 'bid-hub.js'))._test;
const BA = require(path.join(FN, '_lib/bidalts.js'));
let ipN = 0; const ip = () => '10.9.' + Math.floor(++ipN / 250) + '.' + (ipN % 250);
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': ip() }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.resetCloud(); W.H.cset('projects', []); W.H.cset('leads', []); W.H.cset('schedule', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'x', id: 'auth-st_own' };
const PAPERS = id => putRow('subdocs', id, { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: 'd' + k, type: k, fileName: k + '.pdf', fileRef: 'u/' + id + '/' + k + '.pdf', expirationDate: k === 'w9' ? null : DAY(200) })) }, { user_id: id });
const SUBS = {
  ann: { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', phone: '9015550111', trades: ['Drywall'] },
  pete: { id: 'u_pete', email: 'pete@demopaint.test', name: 'Pete Brush', company: 'Demo Painting Co', phone: '9015550122', trades: ['Painting'] },
};
Object.values(SUBS).forEach(u => { putRow('users', u.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + u.id, emailVerifiedAt: ago(500) }, u), { user_id: u.id, email: u.email }); ACC[u.email] = { pw: 'x', id: 'auth-' + u.id }; PAPERS(u.id); });
const BT = 'j_alts_demo';
putRow('jobs', BT, { id: BT, title: 'Demo Lofts - Phase 2', address: '9 Demo Way, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(8), grayCoRole: 'sub', tradesSought: 'Drywall, Painting',
  pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(200), createdAt: ago(200), plans: [], bidResultsSharing: 'full' }, { job_id: BT });
['ann', 'pete'].forEach(k => putRow('invites', 'inv_' + k, { id: 'inv_' + k, jobId: BT, email: SUBS[k].email, usedAt: ago(100), usedBy: SUBS[k].id }, { job_id: BT, email: SUBS[k].email }));
/* an old bid (before alternates) — Pete's */
putRow('bids', 'b_pete', { id: 'b_pete', jobId: BT, userId: 'u_pete', userName: 'Pete Brush', userCompany: 'Demo Painting Co', userEmail: SUBS.pete.email, amount: 8800, trade: 'Painting', scope: 'Interior paint', exclusions: 'Exterior',
  docs: [{ id: 'p1', name: 'pete-bid.pdf', type: 'application/pdf', size: 900, fileRef: 'u/u_pete/pete-bid.pdf' }], submittedAt: ago(50) }, { job_id: BT, user_id: 'u_pete' });
W.STORE.set('subportal-files/u/u_ann/ann-proposal.pdf', W.PDF('ANN-PROPOSAL')); W.STORE.set('subportal-files/u/u_ann/ann-exclusions.pdf', W.PDF('ANN-EXCL'));
const AT = tokOf(SUBS.ann.email), PT = tokOf(SUBS.pete.email);
const DOCS = [{ id: 'a1', name: 'ann-proposal.pdf', type: 'application/pdf', size: 900, fileRef: 'u/u_ann/ann-proposal.pdf' }, { id: 'a2', name: 'ann-exclusions.pdf', type: 'application/pdf', size: 700, fileRef: 'u/u_ann/ann-exclusions.pdf' }];
const ALTS = [{ name: 'Alt 1 — Type C board in breezeways', sign: 'add', amount: '1,200', note: 'All 3 breezeways' }, { name: 'Alt 2 — Level 4 finish in units only', sign: 'deduct', amount: '$500', note: '' }, { name: '', sign: 'add', amount: '', note: '' }];
const save = (tok, b) => call(tok, { action: 'save', key: 'bids', upsert: [b], del: [] });
const annBid = x => Object.assign({ id: 'b_ann', jobId: BT, amount: 10000, scope: 'Hang, tape, finish', exclusions: 'Insulation', notes: 'Price good 30 days', docs: DOCS, submittedAt: new Date().toISOString() }, x || {});

try {
  /* ══ S. the sub saves ══ */
  const s1 = await save(AT, annBid({ alternates: ALTS }));
  const a = rowData('bids/b_ann') || {};
  ok('S1 base $10,000 + Alt 1 +$1,200 + Alt 2 −$500 saved ON the bid; "1,200" / "$500" read as dollars; the empty row dropped', s1.code === 200 && a.amount === 10000 && (a.alternates || []).length === 2
    && a.alternates[0].name === 'Alt 1 — Type C board in breezeways' && a.alternates[0].sign === 'add' && a.alternates[0].amount === 1200 && a.alternates[0].note === 'All 3 breezeways'
    && a.alternates[1].sign === 'deduct' && a.alternates[1].amount === 500 && (a.docs || []).length === 2, { s1, a });
  const junk = BA.clean([{ name: 'neg', amount: -5 }, { name: 'nan', amount: 'abc' }, { name: '', amount: 10 }, { name: 'ok', amount: 0, sign: '-' }, null, 'x'].concat(Array.from({ length: 30 }, (_, i) => ({ name: 'n' + i, amount: i }))));
  ok('S2 junk refused (negative, not a number, no name); "−" = deduct; at most 20 kept', junk.length === 20 && junk[0].name === 'ok' && junk[0].sign === 'deduct' && junk[0].amount === 0 && !junk.some(x => x.name === 'neg' || x.name === 'nan'), junk.slice(0, 3));
  /* ══ E. editing ══ */
  const s2 = await save(AT, annBid({ amount: 10250, notes: 'Price good 45 days' }));   /* an old page: no alternates key */
  const a2 = rowData('bids/b_ann');
  ok('E1 an edit that sends no alternates (an old page left open) keeps them; the base changes', s2.code === 200 && a2.amount === 10250 && (a2.alternates || []).length === 2 && (a2.docs || []).length === 2, a2);
  const s3 = await save(AT, annBid({ amount: 10000, alternates: a2.alternates.map(x => Object.assign({}, x)) }));   /* the bid form resends its rows */
  const a3 = rowData('bids/b_ann');
  ok('E2 Update Bid from the form (its rows resent) keeps both alternates and both PDFs', s3.code === 200 && a3.amount === 10000 && (a3.alternates || []).length === 2 && a3.alternates[1].amount === 500 && (a3.docs || []).length === 2, a3);
  const s4 = await save(AT, annBid({ alternates: [ALTS[0], ALTS[1], { name: 'Alt 3 — Fire caulk', sign: 'add', amount: 300 }] }));
  const a4 = rowData('bids/b_ann'), rv = (a4.revisions || []).slice(-1)[0] || {};
  ok('E3 a changed alternate list → kept in the revision history (what it was)', s4.code === 200 && a4.alternates.length === 3 && Array.isArray(rv.alternates) && rv.alternates.length === 2, { alts: a4.alternates, rv });
  await save(AT, annBid({ alternates: ALTS }));   /* back to the two */
  /* ══ C. the CRM ══ */
  const sb = await HUB.subBids(BT);
  const hb = sb.find(x => x.id === 'b_ann') || {}, hp = sb.find(x => x.id === 'b_pete') || {};
  ok('C1 bid-hub ?subbids=: the price is the BASE BID ($10,000) — alternates never change it', hb.amount === 10000 && hb.bidAmount === 10000, hb);
  ok('C2 … with the alternates (name, add / deduct, amount, note) and base ± each: $11,200 / $9,500', (hb.alternates || []).length === 2 && hb.alternates[0].total === 11200 && hb.alternates[1].total === 9500 && hb.alternates[1].sign === 'deduct' && hb.alternates[0].note === 'All 3 breezeways', hb.alternates);
  ok('C3 … both PDFs with a link each (signed, staff only), the notes / exclusions, when it came in, its revisions', (hb.files || []).length === 2 && hb.files.every(f => /^https:\/\//.test(f.url || '')) && hb.notes === 'Price good 30 days' && hb.exclusions === 'Insulation' && !!hb.submittedAt && (hb.revisions || []).length >= 3, { files: hb.files, rev: hb.revisions });
  const f0 = await W.sbFetch(hb.files[0].url, {}), body0 = Buffer.from(await f0.arrayBuffer()).toString();
  ok('C4 the PDF link opens the sub\'s file', f0.ok && /ANN-PROPOSAL/.test(body0), body0.slice(0, 60));
  ok('C5 an old bid with no alternates is still listed with its price and file (alternates: [])', hp.amount === 8800 && Array.isArray(hp.alternates) && hp.alternates.length === 0 && (hp.files || []).length === 1, hp);
  const lv = await require(path.join(FN, '_lib/bidlevel.js')).view({ email: OWN, admin: true, canPublic: true }, BT, 'Drywall', HUB.subBids).catch(e => ({ err: String(e && e.message) }));
  const lb = JSON.stringify(lv);
  ok('C6 ⚖ Level bids carries "alts: 2" for the chip (base stays the price)', lv && lv.ok && /"id":"b_ann"[^}]*"alts":2/.test(lb), lb.slice(0, 500));
  /* ══ P. privacy ══ */
  const pl = ((await call(PT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  ok('P1 another sub (Pete) gets only his own bid: no alternates, no PDFs, no name of Ann\'s (results sharing shows amounts only)', pl.length >= 1 && pl.every(b => b.userId === 'u_pete') && !/Type C|breezeway|ann-proposal|Demo Drywall/.test(JSON.stringify(pl)), pl);
  const al = ((await call(AT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  const mine = al.find(b => b.id === 'b_ann') || {};
  ok('P2 the sub who sent it gets her alternates and files back (to edit)', (mine.alternates || []).length === 2 && (mine.docs || []).length === 2, mine);
  const cw = BA.coworkerView({ id: 'x', amount: 5, alternates: [{ name: 'a', amount: 1 }], docs: [{ name: 'p.pdf' }] });
  ok('P3 a coworker\'s read-only copy carries no alternates and no files', cw.amount === 5 && cw.alternates === undefined && cw.docs === undefined, cw);
  const s5 = await save(PT, Object.assign({}, rowData('bids/b_ann'), { alternates: [] }));
  ok('P4 another sub cannot change Ann\'s alternates', (rowData('bids/b_ann').alternates || []).length === 2, s5);
  const s6 = await save(AT, annBid({ alternates: [] }));
  ok('E4 an empty list clears them (the sub removed every row)', s6.code === 200 && rowData('bids/b_ann').alternates === undefined);
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 1200)); }
const n = R.filter(Boolean).length; console.log('\nBIDALTS_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
