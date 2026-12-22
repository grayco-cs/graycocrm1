// test_BIDSITE_EMAIL.mjs <build-dir> [shot-dir] — patch BIDSITEOK (owner 12/3: "if nick or me forward a bid from someone from our email to
// bids@ will that bid go directly into the bid portal if there is a job that matches, it needs to").
// Offline: the REAL bid-inbox.js (Resend's webhook → processEvent), subportal.js and bid-hub.js on qaa_world's in-memory Supabase; the BUILT
// bid site in Chromium as GrayCo staff; the CRM's 📨 Sub bids list. Made-up people, companies and amounts; mail / texts captured.
//   · a bid e-mailed straight to bids@ by a sub; a Gmail forward and an Outlook forward by GrayCo staff (the ORIGINAL sender is the bidder)
//   · on the matched bid job: the sub's Activity card ("✓ Bid $X · ✉ e-mailed" / "✉ forwarded by …"), subs engaged, Bids received with
//     its files, ranked, Accept; ONE record (the CRM's 📨 Bids lists it once; 🏆 Award's portal copy is not a second row)
//   · a bid naming no job stays unmatched → "Put on bid job →" in the CRM → on the bid site
//   · a bid e-mailed and matched before this release (old record shape) shows with no manual step (read at load time)
//   · never shown to another sub; nothing e-mailed or texted to any sub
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
  if (u.indexOf('api.resend.com') > -1) { if (init && init.body) MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) { SMS.push(String(init && init.body)); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
/* STALE (patch MAILGUARD): bids@ quarantines an unknown sender (guard 'unknown') until an admin approves the sender once — these made-up
   subs were approved before (the approved-senders list mg_known as the guard reads it) */
const GKV = {}; let LAST = null;   /* LAST: the whole e-mail, as the mail service gives it again when a held one is released */
{ const MG = require(path.join(BUILD, 'netlify/functions/_lib/mailguard.js')), r0 = MG.D.read;
  MG.D.read = async k => k === MG.KEYS.known ? { v: ['demoelectric', 'demofixture', 'democarpet', 'democoncrete', 'demodrywall', 'demoinsul', 'demopaint', 'demoprosupply', 'demoroof', 'demowin'].map(d => ({ v: '@' + d + '.test', boxes: ['bids'] })) } : k in GKV ? { exists: true, v: JSON.parse(JSON.stringify(GKV[k])), at: '' } : r0(k);
  MG.D.cas = async (k, fn) => { const n = fn(GKV[k] == null ? null : JSON.parse(JSON.stringify(GKV[k]))); if (n !== undefined) GKV[k] = n; return { ok: true, value: GKV[k] }; }; }   /* the guard's own table, in memory */
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('estimates', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
W.H.cset('subs', [{ id: 'S_ROOF', name: 'Demo Roofing LLC', company: 'Demo Roofing LLC', email: 'rita@demoroof.test', trade: 'Roofing', isSub: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const OT = tokOf(OWN);
const SUBS = { ann: { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', trades: ['Drywall'] }, pete: { id: 'u_pete', email: 'pete@demopaint.test', name: 'Pete Brush', company: 'Demo Painting Co', trades: ['Paint'] } };
Object.values(SUBS).forEach(u => { putRow('users', u.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + u.id, emailVerifiedAt: ago(500) }, u), { user_id: u.id, email: u.email }); ACC[u.email] = { pw: 'Pass-' + u.id, id: 'auth-' + u.id }; });
const BT = 'j_belltower_demo';
putRow('jobs', BT, { id: BT, title: 'Belltower Club - Clubhouse', address: '1 Bell Ct, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(-8), bidDueTime: '14:00', grayCoRole: 'sub',
  tradesSought: 'Drywall, Paint, Electrical, Roofing', pmId: 'st_own', estimatorId: 'st_own', poNumber: 'T801', postedAt: ago(400), postedBy: OWN, createdAt: ago(400), plans: [] }, { job_id: BT });
putRow('jobs', 'J_OTHER', { id: 'J_OTHER', title: 'Riverside Warehouse Demo', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), tradesSought: 'Concrete', createdAt: ago(300) }, { job_id: 'J_OTHER' });
['ann', 'pete'].forEach(k => putRow('invites', 'inv_' + k, { id: 'inv_' + k, jobId: BT, email: SUBS[k].email, usedAt: ago(300), usedBy: SUBS[k].id }, { job_id: BT, email: SUBS[k].email }));
putRow('bids', 'b_ann', { id: 'b_ann', jobId: BT, userId: 'u_ann', userName: 'Ann Board', userCompany: 'Demo Drywall LLC', userEmail: SUBS.ann.email, amount: 47900, trade: 'Drywall', scope: 'Drywall', docs: [], submittedAt: ago(100), late: true }, { job_id: BT, user_id: 'u_ann' });
putRow('bids', 'b_pete', { id: 'b_pete', jobId: BT, userId: 'u_pete', userName: 'Pete Brush', userCompany: 'Demo Painting Co', userEmail: SUBS.pete.email, amount: 12100, trade: 'Paint', scope: 'Paint', docs: [], submittedAt: ago(90), late: true }, { job_id: BT, user_id: 'u_pete' });
['ann', 'pete'].forEach(k => putRow('activity', 'a_' + k, { id: 'a_' + k, jobId: BT, userId: SUBS[k].id, userName: SUBS[k].name, userCompany: SUBS[k].company, kind: 'view', at: ago(120) }, { job_id: BT, user_id: SUBS[k].id }));

const PW = require(path.join(process.env.NODE_PATH || '/opt/node22/lib/node_modules', 'playwright')  /* MISSING FILE: the old scratch node_modules is gone */);
const errs = []; let dialogs = 0;
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const body = p => p.evaluate(() => document.body.innerText);
async function openJob(P, title){ await P.waitForSelector('h3:has-text("' + title + '")', { timeout: 30000 }); await P.click('h3:has-text("' + title + '")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 }); }

const mailIn = async (from, subject, text, files, mid) => { if (BI._test.resetKvTable) BI._test.resetKvTable();
  LAST = { from, to: ['bids@grayco-cs.com'], subject, text, message_id: mid, created_at: new Date().toISOString(),
    attachments: (files || []).map(f => ({ filename: f.name, content_type: 'application/pdf', content: f.buf.toString('base64'), size: f.buf.length })) };
  const r = await BI._test.processEvent({ type: 'email.received', data: LAST }, { inline: true });
  return r && r.body; };
const em = () => ((DB.lkv.get('gc_sub_bids_email') || {}).value || []);
const byFrom = e => em().find(x => x.sub && x.sub.email === e) || null;
const C = await W.H.computer(OWN, { build: BUILD });
const m0 = MAIL.length, s0 = SMS.length;
try {
  /* ── the four e-mails ── */
  const r1 = await mailIn('Eli Spark <eli@demoelectric.test>', 'Belltower Club Clubhouse - electrical bid', 'Hi,\nOur bid for the Belltower Club clubhouse electrical work is $31,500.00. Proposal attached.\n\nThanks,\nEli Spark\nDemo Electric LLC\n', [{ name: 'demo-electric-proposal.pdf', buf: W.PDF('ELEC') }], '<j1@demo.test>');
  const e1 = byFrom('eli@demoelectric.test');
  ok('1 a bid e-mailed straight to bids@ by a sub → matched to the Belltower job, the PDF kept, the sub is the bidder', !!e1 && e1.jobId === BT && (e1.files || []).length === 1 && e1.files[0].stored === true && !e1.fwdBy, { r1, e1 });
  const r2 = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Fwd: Belltower Clubhouse roofing proposal', 'For the Belltower clubhouse.\n\n---------- Forwarded message ---------\nFrom: Rita Roof <rita@demoroof.test>\nDate: Tue, Dec 1, 2026 at 9:14 AM\nSubject: Belltower Clubhouse roofing proposal\nTo: <owner@grayco-cs.com>\n\nPlease find our proposal attached. Total $22,400.\n\nThanks,\nRita Roof\nDemo Roofing LLC\n', [{ name: 'roof-proposal.pdf', buf: W.PDF('ROOF') }], '<j2@demo.test>');
  const e2 = byFrom('rita@demoroof.test');
  ok('2 a Gmail forward by GrayCo staff → the ORIGINAL sender (a CRM sub) is the bidder, the forwarder noted, matched, the PDF kept; staff is never the bidder', !!e2 && e2.jobId === BT && !!e2.fwdBy && e2.fwdBy.email === OWN && e2.sub.name === 'Rita Roof' && (e2.files || []).length === 1 && !em().some(x => x.sub && /grayco-cs\.com$/.test(x.sub.email)), { r2, e2 });
  const r3 = await mailIn('Estimating <estimating@grayco-cs.com>', 'FW: Belltower Club painting - revised number', 'Please add this one.\n\n________________________________\nFrom: Pete Brush <pete@demopaint.test>\nSent: Wednesday, December 2, 2026 3:10 PM\nTo: Estimating <estimating@grayco-cs.com>\nSubject: Belltower Club painting - revised number\n\nRevised price for the Belltower Club painting: $12,000. Updated PDF attached.\n', [{ name: 'paint-revised.pdf', buf: W.PDF('PAINT2') }], '<j3@demo.test>');
  /* STALE (patch MAILGUARD, r233): a GrayCo address that is not on the active team list (a shared mailbox, somebody who left) is held like any
     other unknown sender — nothing lost, nothing guessed; an admin approves it once (🛡 Security) and the held e-mail goes through */
  const MG = require(path.join(BUILD, 'netlify/functions/_lib/mailguard.js')), held = (((await MG.D.read(MG.KEYS.q)) || {}).v || []).filter(x => x.status === 'held' && x.from === 'estimating@grayco-cs.com');
  ok('3a a GrayCo address that is not on the active team is held for an admin first (kept, not on a job yet)', !!r3 && r3.quarantined === true && held.length === 1 && !byFrom('pete@demopaint.test'), { r3, held: held.length });
  const rel = await MG.act({ op: 'approve', id: (held[0] || {}).id }, { name: 'Demo Owner' }, { run: (rec, evt) => { if (BI._test.resetKvTable) BI._test.resetKvTable(); return BI._test.processEvent(Object.assign({}, evt, { data: LAST }), { inline: true }).then(r => r && r.body); } });
  const e3 = byFrom('pete@demopaint.test');
  ok('3 an Outlook forward by another GrayCo address (by domain, never by name) → the original sender (on the bid site) is the bidder, matched', !!e3 && e3.jobId === BT && !!e3.fwdBy && e3.fwdBy.email === 'estimating@grayco-cs.com' && (e3.files || []).length === 1, { r3, rel, e3 });
  const r4 = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Fwd: flatwork proposal', '---------- Forwarded message ---------\nFrom: Una Slab <una@democoncrete.test>\nDate: Wed, Dec 2, 2026\nSubject: flatwork proposal\n\nOur proposal for the flatwork is $9,900.\n', [], '<j4@demo.test>');
  const e4 = byFrom('una@democoncrete.test');
  ok('4 a forwarded bid that names no job stays UNMATCHED (the CRM list), never put on a job by a guess', !!e4 && !e4.jobId && e4.status === 'unmatched' && !!e4.fwdBy, { r4, e4 });
  const again = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Fwd: Belltower Clubhouse roofing proposal', 'x', [], '<j2@demo.test>');
  ok('5 the same e-mail delivered again is not a second bid', em().filter(x => x.sub && x.sub.email === 'rita@demoroof.test').length === 1, again);
  /* backfill: matched BEFORE this release (the old record shape) */
  DB.lkv.set('gc_sub_bids_email', { key: 'gc_sub_bids_email', value: em().concat([{ id: 'sbe_backfill1', at: ago(200), sub: { name: 'Bo Old', company: 'Demo Insulation Inc', email: 'bo@demoinsul.test' }, subject: 'Belltower insulation', text: 'Insulation for the clubhouse: $5,250.', files: [], jobId: BT, jobTitle: 'Belltower Club - Clubhouse', leadId: '', match: 'title', estimator: '', status: 'matched' }]), updated_at: new Date().toISOString() });
  /* ── the staff load ── */
  const sl = ((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  const v = id => sl.find(b => b.id === 'em_' + id) || {};
  ok('6 GrayCo\'s bid-site load lists each e-mailed bid ONCE on its job (amount read, file signed, source e-mail), the backfilled one too; the unmatched one not', v(e1.id).amount === 31500 && v(e1.id).jobId === BT && (v(e1.id).docs || []).length === 1 && /^https:\/\//.test((v(e1.id).docs || [{}])[0].dataUrl || '') && v(e2.id).amount === 22400 && v(e3.id).amount === 12000 && v('sbe_backfill1').amount === 5250 && !sl.find(b => b.id === 'em_' + e4.id) && sl.filter(b => /^em_/.test(b.id)).length === 4, sl.map(b => [b.id, b.amount, b.userId, b.crmSubId]));
  ok('7 matched to who they are: Pete → his bid-site account, Rita → the CRM sub, Eli → not on the bid site', v(e3.id).userId === 'u_pete' && v(e2.id).crmSubId === 'S_ROOF' && !v(e2.id).userId && !v(e1.id).userId, [v(e1.id), v(e2.id), v(e3.id)].map(b => ({ u: b.userId, c: b.crmSubId, co: b.userCompany })));
  /* ── the bid site, as GrayCo sees it ── */
  const ctx = await W.bidsCtx(C.b, BUILD, F, 'desktop');
  const A = await ctx.newPage(); A.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); A.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await A.goto('https://bids.test/'); await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await A.waitForSelector('[data-jobtab="closed"]', { timeout: 30000 }); await A.click('[data-jobtab="closed"]');
  await openJob(A, 'Belltower Club');
  await A.waitForSelector('[data-mb-bid="em_' + e1.id + '"]', { timeout: 20000 }).catch(() => {});
  const card = id => text(A, '[data-mb-card="' + id + '"]');
  ok('8 Activity: Eli\'s card "✓ Bid $31,500 · ✉ e-mailed" (+ the trade read from the e-mail), not on the bid site', /✓ Bid \$31,500 (· Electrical )?· ✉ e-mailed/.test(await card('m:em_' + e1.id)) && /not on the bid site/.test(await card('m:em_' + e1.id)), await card('m:em_' + e1.id));
  ok('9 Activity: Rita "✓ Bid $22,400 · Roofing · ✉ forwarded by Demo Owner"; Pete\'s own card shows the forwarded $12,000 next to his portal $12,100', /✓ Bid \$22,400 · Roofing · ✉ forwarded by Demo Owner/.test(await card('m:em_' + e2.id)) && /\$12,000[^\n]*✉ forwarded by Estimating/.test(await card('u_pete')) && /✓ Bid \$12,100/.test(await card('u_pete')), { r: await card('m:em_' + e2.id), p: await card('u_pete') });
  ok('10 "subs engaged" counts the e-mailed bidders (Ann, Pete, Eli, Rita, Bo = 5)', /\b5 subs engaged/i.test(await body(A)), (/\d+ subs? engaged/i.exec(await body(A)) || [])[0] || (await body(A)).slice(0, 1500));
  const rowsB = await A.evaluate(() => [...document.querySelectorAll('[data-bids-admin] [data-bid-row]')].map(e => e.getAttribute('data-bid-row')));
  const er = await text(A, '[data-bid-row="em_' + e1.id + '"]');
  ok('11 Bids received: e-mailed and portal bids ranked together (lowest first), each with its files and "✉ e-mailed"', rowsB.length === 6 && rowsB[0] === 'em_sbe_backfill1' && rowsB.indexOf('em_' + e3.id) < rowsB.indexOf('b_pete') && /demo-electric-proposal\.pdf/.test(er) && /✉ e-mailed/.test(er) && /31,500/.test(er), { rowsB, er });
  await A.click('[data-bid-row="em_' + e1.id + '"] button:has-text("Accept")');
  ok('12 Accept on an e-mailed bid: kept on the e-mail (Selected in the CRM), shown accepted, nothing sent to the sub', !!(await until(() => { const x = byFrom('eli@demoelectric.test'); return x && x.selected === true && x.siteState && x.siteState.accepted === true; })) && !!(await until(async () => /Accepted by/.test(await text(A, '[data-bid-row="em_' + e1.id + '"]')))), byFrom('eli@demoelectric.test'));
  if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'bidsite_email.png'), fullPage: true });
  await A.close();
  /* ── 🏆 Award in the CRM: still one record ── */
  const hub = async b => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + OT, origin: 'https://app.local' }, queryStringParameters: {}, body: JSON.stringify(b) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b: j }; };
  const aw = await hub({ op: 'award', id: e3.id, source: 'email', jobId: BT, mail: false });
  ok('13 🏆 Award in the CRM of Pete\'s e-mailed bid (no e-mail) → awarded; his bid-site account gets its copy', aw.code === 200 && !!(await until(() => (byFrom('pete@demopaint.test') || {}).awarded === true)) && !!rowData('bids/b_em_' + e3.id), aw);
  const sb2 = await F.hub._test.subBids(BT);
  ok('14 the CRM\'s 📨 Bids lists each bid once (2 portal + 4 e-mailed, no copies)', sb2.filter(x => x.id === e3.id).length === 1 && !sb2.some(x => /^b_em_|^em_/.test(x.id)) && sb2.length === 6, sb2.map(x => [x.source, x.id, x.amount]));
  const sl2 = ((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  ok('15 the bid site still lists Pete\'s e-mailed bid once (the award copy is not a second row), accepted', sl2.filter(b => b.id === 'em_' + e3.id).length === 1 && !sl2.some(b => b.id === 'b_em_' + e3.id) && (sl2.find(b => b.id === 'em_' + e3.id) || {}).accepted === true, sl2.map(b => b.id));
  /* ── never another sub's ── */
  const la = ((await call(tokOf(SUBS.ann.email), { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  const lp = ((await call(tokOf(SUBS.pete.email), { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  ok('16 subs never load e-mailed bids (Ann: only her own; Pete: his own portal bid + his own award copy)', la.length === 1 && la[0].id === 'b_ann' && lp.every(b => b.userId === 'u_pete') && !la.concat(lp).some(b => /^em_/.test(b.id)), { la: la.map(b => b.id), lp: lp.map(b => b.id) });
  const sv = await call(tokOf(SUBS.ann.email), { action: 'save', key: 'bids', upsert: [{ id: 'em_' + e1.id, jobId: BT, amount: 1 }], del: [] });
  ok('17 nobody can write over an e-mailed bid through the bid site (em_ ids are never saved)', !rowData('bids/em_' + e1.id) && byFrom('eli@demoelectric.test').siteState.accepted === true, sv);
  /* ── unmatched → "Put on bid job →" (CRM) → the bid site ── */
  await W.wireCrm(C, BUILD, F);
  ok('18a the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await C.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname === '/.netlify/functions/bid-inbox'; }, async r => { if (BI._test.resetKvTable) BI._test.resetKvTable(); const resp = await W.callFn({ handler: BI.handler }, r.request(), 'https://app.local'); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); });
  await until(() => C.ev(() => typeof window._gcSubBids === 'function'), 30000);
  await C.ev(() => window._gcSubBids());
  const pk = await until(() => C.ev(id => { const sel = document.querySelector('#gc-sb-pop select[data-sbj="' + id + '"]'); return sel ? { first: sel.options[0].text, fwd: (document.querySelector('#gc-sb-pop [data-sb-fwd="' + id + '"]') || {}).textContent || '' } : null; }, e4.id), 20000);
  ok('18 CRM 📨 Sub bids: the unmatched forwarded bid shows "✉ forwarded by Demo Owner" and a one-tap "Attach to bid…" picker', !!pk && pk.first === 'Attach to bid…' && /forwarded by Demo Owner/.test(pk.fwd), pk);
  await C.ev(([id, job]) => { const sel = document.querySelector('#gc-sb-pop select[data-sbj="' + id + '"]'); sel.value = job; sel.dispatchEvent(new Event('change', { bubbles: true })); }, [e4.id, BT]);
  ok('19 picked → it is on the Belltower job', !!(await until(() => (byFrom('una@democoncrete.test') || {}).jobId === BT)), byFrom('una@democoncrete.test'));
  const sl3 = ((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  ok('20 … and on that job\'s bid site for GrayCo ($9,900)', !!sl3.find(b => b.id === 'em_' + e4.id && b.amount === 9900 && b.jobId === BT), sl3.map(b => [b.id, b.amount]));
  /* ── patch MAILQUOTE: the live Belltower "Bids received" — "none of these are right" (fake data shaped the same) ── */
  const own = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Bid Request – Belltower Hunting Club (Demo County, AR) – Plumbing', "We're looking for a licensed plumbing contractor. Attached is our plumbing material list for the Belltower Club clubhouse. Please send your bid to bids@grayco-cs.com.\n\nTo unsubscribe: bids+unsubscribe@grayco-cs.com", [{ name: 'Belltower Club - Plumbing Drawings.pdf', buf: W.PDF('p', 1500) }], '<own1@demo.test>');
  ok('MQ1 GrayCo\'s own bid request sent to bids@ is NOT a sub bid (ignored, nothing stored, never on a job)', !!(own && own.ignored) && !em().some(x => x.subject && /Bid Request/.test(x.subject)), own);
  /* records stored before this release, as they are live: GrayCo's own request on the job; a PDF-only bid; a staff forward the old reader credited to the forwarder */
  W.H.cset('subs', [{ id: 'S_ROOF', name: 'Demo Roofing LLC', company: 'Demo Roofing LLC', email: 'rita@demoroof.test', trade: 'Roofing', isSub: true }, { id: 'S_PELLA', name: 'Demo Windows of Memphis', company: 'Demo Windows of Memphis', email: 'sales@demowin.test', repEmail: 'nick@grayco-cs.com', trade: 'Windows & Doors', isSub: true }]);
  DB.lkv.set('gc_sub_bids_email', { key: 'gc_sub_bids_email', value: em().concat([
    { id: 'sbe_ownold', at: ago(150), sub: { name: 'Demo Owner', company: 'GrayCo Construction Services, LLC', email: OWN }, subject: 'Bid Request – Belltower Hunting Club – Plumbing', text: "We're looking for a plumbing contractor. Please send your bid to bids@grayco-cs.com.\nTo unsubscribe: bids+unsubscribe@grayco-cs.com", files: [], jobId: BT, jobTitle: 'Belltower Club - Clubhouse', status: 'matched', match: 'title' },
    { id: 'sbe_pdfonly', at: ago(80), sub: { name: 'Demo Carpet and Tile', company: '', email: 'abct@democarpet.test' }, subject: 'Belltower proposal', text: 'Please see the attached proposal for Belltower.\n\nThank you', files: [{ name: 'Demo Proposal - Sale.PDF', type: 'application/pdf', size: 900, ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', stored: true }], jobId: BT, jobTitle: 'Belltower Club - Clubhouse', status: 'matched', match: 'title' },
    { id: 'sbe_legacyold', at: ago(10), sub: { name: 'Nick Demo', company: '', email: 'nick@grayco-cs.com' }, subject: 'Fwd: concrete proposals', text: 'See below\n\n---------- Forwarded message ---------\nFrom: Stoneway Concrete & Construction <stoneway.demo@gmail.test>\nDate: Wed, Dec 2, 2026\nSubject: concrete proposals\nTo: Nick Demo <nick@grayco-cs.com>\n\nNick,\n\nHere are our concrete proposals for both jobs:\n\nLos Gatos / Hamlets Build Back (PO# H138): $145,463.34\nBelltower Hunting Club, Demo AR (PO# T801): $146,435.83\n\nThanks,\nPat Stone\nOwner\nStoneway Concrete & Construction\n555-555-1212\n\nNick Demo\nGrayCo Construction Services\nCONFIDENTIALITY NOTICE: This e-mail is intended only for the addressee.', files: [], jobId: BT, jobTitle: 'Belltower Club - Clubhouse', status: 'matched', match: 'PO' }]) });
  const ml = ((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  const mv = id => ml.find(b => b.id === 'em_' + id) || null;
  ok('MQ2 backfill: GrayCo\'s own request stored on the job disappears from the bid site (not ranked, not listed)', !mv('sbe_ownold') && !ml.some(b => /grayco/i.test(b.userCompany || '')), ml.map(b => [b.id, b.userCompany]));
  ok('MQ3 the PDF-only bid: no $0 — amountUnread ("❓ amount not found — open the PDF"), the file kept, queued for the reader', !!mv('sbe_pdfonly') && mv('sbe_pdfonly').amountUnread === true && (mv('sbe_pdfonly').docs || []).length === 1 && !!(em().find(x => x.id === 'sbe_pdfonly') || {}).readQueuedAt, mv('sbe_pdfonly'));
  const lg = mv('sbe_legacyold') || {};
  ok('MQ4 the old staff forward: the bidder is the forwarded sender (Stoneway / Pat Stone), never the CRM sub whose rep is the forwarder, never GrayCo', lg.userCompany === 'Stoneway Concrete & Construction' && lg.contactName === 'Pat Stone' && lg.crmSubId !== 'S_PELLA' && lg.userEmail === 'stoneway.demo@gmail.test' && lg.fwdBy && lg.fwdBy.email === 'nick@grayco-cs.com', { co: lg.userCompany, n: lg.contactName, c: lg.crmSubId, e: lg.userEmail });
  ok('MQ5 one e-mail for two jobs: Belltower (PO T801) gets ITS line $146,435.83 — never the other job\'s $145,463.34', lg.amount === 146435.83, lg.amount);
  ok('MQ6 the scope shown has no forward headers / staff signature / disclaimer; the original e-mail is kept for the "✉ Original e-mail" toggle', !/Forwarded message|CONFIDENTIAL|From:/i.test(lg.scope || '') && /CONFIDENTIAL/.test(lg.emailText || ''), lg.scope);
  const sb3 = await F.hub._test.subBids(BT);
  ok('MQ7 the CRM\'s 📊 Bids: no GrayCo row; the PDF-only bid has no amount (not $0); Stoneway at $146,435.83', !sb3.some(x => x.emailId === 'sbe_ownold' || /grayco/i.test(x.company || '')) && (sb3.find(x => x.emailId === 'sbe_pdfonly') || {}).amount === null && (sb3.find(x => x.emailId === 'sbe_legacyold') || {}).amount === 146435.83 && (sb3.find(x => x.emailId === 'sbe_legacyold') || {}).company === 'Stoneway Concrete & Construction', sb3.map(x => [x.id, x.company, x.amount]));
  const asg = await C.ev(async () => { const r = await fetch('/.netlify/functions/bid-inbox?subbids=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'assign', id: 'sbe_ownold', jobId: 'J_OTHER' }) }); return r.status; });
  ok('MQ8 GrayCo\'s own mail cannot be put on a bid job (refused)', asg === 400 && (em().find(x => x.id === 'sbe_ownold') || {}).jobId === BT, asg);
  const ps = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Fwd: RE: Bid Request – Belltower Hunting Club – Plumbing', 'Pro quote for Belltower.\n\n---------- Forwarded message ---------\nFrom: Demo ProSupply <quotes@demoprosupply.test>\nDate: Thu, Dec 3, 2026\nSubject: RE: Bid Request – Belltower Hunting Club – Plumbing\nTo: Demo Owner <owner@grayco-cs.com>\n\nQuotes attached.\n\nFrom: Demo Owner\nSent: Monday\nSubject: Bid Request – Belltower Hunting Club – Plumbing\nPlease quote the attached material list. Bids due Friday.', [{ name: 'Demo ProSupply quote 1.pdf', buf: W.PDF('q1', 1200) }, { name: 'Demo ProSupply quote 2.pdf', buf: W.PDF('q2', 1200) }], '<pro1@demo.test>');
  const pe = byFrom('quotes@demoprosupply.test');
  ok('MQ9 a staff forward of a supplier\'s PDF-only quote (our quoted request says "please quote… bids due") lands as an e-mailed bid with both PDFs, on Belltower by its name, queued for the reader — never read as an invitation / dropped', !!pe && pe.jobId === BT && (pe.files || []).length === 2 && !!pe.readQueuedAt, { ps, pe: pe && { j: pe.jobId, f: (pe.files || []).length, q: pe.readQueuedAt } });
  const rq = await mailIn('Demo Fixture Co <sales@demofixture.test>', 'RE: Bid Request – Belltower Hunting Club – Plumbing', 'Our number for the fixtures is $7,450.\n\nOn Mon, Nov 30, 2026 Demo Owner <owner@grayco-cs.com> wrote:\n> Please quote. Bids due Friday.', [], '<rq1@demo.test>');
  const rqe = byFrom('sales@demofixture.test');
  ok('MQ10 a sub answering OUR "Bid Request" is a sub bid (never a GC\'s reply / an invitation), $7,450 read from the body', !!rqe && rqe.jobId === BT && !!(sb3 && true) && (((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || []).some(b => b.id === 'em_' + rqe.id && b.amount === 7450), { rq, rqe: rqe && rqe.jobId });
  ok('21 CRM: no page errors, no blocking dialogs', C.errs.length === 0 && C.dialogs.length === 0, { e: C.errs, d: C.dialogs });
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 900)); }
const told = MAIL.slice(m0).filter(m => /eli@|rita@|pete@|una@|bo@/.test(JSON.stringify(m.to || '')));
ok('22 nothing was e-mailed or texted to any sub (only GrayCo\'s own "Sub bid received" notes)', told.length === 0 && SMS.length === s0, { told: told.map(m => m.subject), sms: SMS.length - s0 });
ok('23 bid site: no page errors, no blocking dialogs', errs.length === 0 && dialogs === 0, { errs, dialogs });
await C.close();
const n = R.filter(Boolean).length; console.log('\nBIDSITE_EMAIL ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
