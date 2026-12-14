// test_PAPERWAIT.mjs <build-dir> [shot-dir] — patch DENYNOTE part 2 (+ patch BIDBLOCK, owner 12/4: "something is wrong entering bids … some
// people said they can't enter bids and just e-mailed them": P1–P12 / B8 — papers only on the CRM sub record (account link, company name)
// count; no WC is a warning, not a block, unless the CRM marks WC required for that sub; an exemption (uploaded, or "I'm exempt" ticked)
// counts; a COI with no expiry is on file and flagged for GrayCo; a US-format date is read; a draft kept under the old rule can be sent;
// a save that fails for any other reason says so inline with "e-mail your bid to bids@grayco-cs.com instead").
// Original header: patch DENYNOTE part 2 (owner 12/3: "make sure when something is refused, a bid etc, for no COI
// or insurance, notify that they need to put that in and be valid for bids to go through"). Offline: the REAL subportal.js on qaa_world's
// in-memory Supabase and the built bid site (subportal/) in Chromium. Made-up people, jobs and papers only; e-mail / texts captured.
//   patch PLANDLHOT (owner 12/14: "They just can't be approved for their bid without paperwork but they can still bid"): the S / B checks follow
//   the new rule —
//   S. server: a bid with no COI / an expired COI / no W-9 → goes in, GrayCo's note "⚠ Paperwork missing: …"; nobody told by itself; GrayCo's
//      Accept → 409 "⚠ Paperwork missing …"; 📨 Request papers → e-mail + text (STOP'd number never texted), once a day; the staff view's holds;
//      once the paper is uploaded the hold is gone and Accept goes through
//   B. the bid site: the banner ("… GrayCo can't approve your bids until it's updated (you can still bid)"), the bid form sends, GrayCo's bid card
//      "⚠ Paperwork missing: COI expired …" + 📨 Request papers; after the upload the line is gone and Accept goes through; no popups
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const US = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return (+m[2]) + '/' + (+m[3]) + '/' + m[1]; };
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD), FN = path.join(BUILD, 'netlify/functions');
/* texts: captured (the real STOP list read is replaced by ours) */
const SMS = [], STOP = {}; const MC = require(FN + '/missed-call.js')._test;
MC.sendSms = async (ph, body) => { SMS.push({ ph, body }); return { ok: true }; }; MC.stateGet = async () => ({ optout: STOP });
const mailTo = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));

const OWN = 'wjohnson@grayco-cs.com';
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false }); W.H.cset('leads', []);
W.H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
W.H.cset('projects', []); W.H.cset('vendors', []);
const DAY0 = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.cset('subs', [   /* patch BIDBLOCK: made-up CRM sub records */
  { id: 'SUBcrm1', isSub: true, name: 'Ridgeback Roofing', company: 'Ridgeback Roofing', email: 'office@ridgeback-crm.test', bidPortalUserId: 'u_crm', w9: true, coi: true, insExp: DAY0(200), wc: true, wcExp: DAY0(200) },
  { id: 'SUBcrm2', isSub: true, name: 'Hollow Pine Masonry', company: 'Hollow Pine Masonry', email: 'hp-office@hollowpine-crm.test', w9: true, coi: true, insExp: DAY0(150), wcExempt: true },
  { id: 'SUBwcr', isSub: true, name: 'Strict Steel Erectors', company: 'Strict Steel Erectors', email: 'sam@strictsteel.test', wcRequired: true, w9: false },
  { id: 'SUBwcx', isSub: true, name: 'Exempt Ed Carpentry', company: 'Exempt Ed Carpentry', email: 'ed@exemptcarp.test', wcRequired: true }
]);
DB.gc_staff.push({ email: OWN, name: 'Wesley Johnson', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Wesley Johnson', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Pass-own', id: 'auth-own' }; TOK['tk-own'] = OWN;
putRow('jobs', 'J1', { id: 'J1', title: 'Sample Clinic Remodel', address: '1 Demo St', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), tradesSought: 'Drywall, Paint, Electrical',
  pmId: 'st_own', estimatorId: 'st_own', createdAt: ago(100), postedAt: ago(100), postedBy: OWN }, { job_id: 'J1' });
const subU = (id, email, name, company, trade, phone) => { putRow('users', id, { id, role: 'sub', approved: true, email, name, company, phone, trades: [trade], authUserId: 'auth-' + id, emailVerifiedAt: ago(500) }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'Sub-' + id, id: 'auth-' + id }; };
const doc = (uid, type, exp, extra) => Object.assign({ id: 'd_' + uid + '_' + type, type, fileName: type + '.pdf', fileRef: 'u/' + uid + '/' + type + '.pdf', uploadedAt: ago(200), expirationDate: exp || '' }, extra || {});
subU('u_nocoi', 'nora@nocoi.test', 'Nora Nocoi', 'Nocoi Drywall', 'Drywall', '901-555-0101');
subU('u_exp', 'eddie@expired.test', 'Eddie Expired', 'Expired Paint Co', 'Paint', '901-555-0102');
subU('u_now9', 'will@now9.test', 'Will Now9', 'Now9 Electric', 'Electrical', '901-555-0103');
subU('u_ok', 'olive@okdry.test', 'Olive Ok', 'Ok Drywall', 'Drywall', '901-555-0104');
const EXP = DAY(-6);
putRow('subdocs', 'u_nocoi', { items: [doc('u_nocoi', 'w9'), doc('u_nocoi', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_nocoi' });
putRow('subdocs', 'u_exp', { items: [doc('u_exp', 'w9'), doc('u_exp', 'insurance_general', EXP), doc('u_exp', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_exp' });
putRow('subdocs', 'u_now9', { items: [doc('u_now9', 'insurance_general', DAY(200)), doc('u_now9', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_now9' });
putRow('subdocs', 'u_ok', { items: [doc('u_ok', 'w9'), doc('u_ok', 'insurance_general', DAY(200)), doc('u_ok', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_ok' });
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const bid = (uid, amt) => ({ id: 'b_' + uid, jobId: 'J1', amount: amt, scope: 'Labor and material per plans', exclusions: 'Permits', notes: 'Sample bid' });   /* patch BIDPDF3: no PDF → amount, scope, exclusions required */
const bidRows = () => rowsOf('bids').map(r => r.data);
const pw = uid => rowData('paperwait/' + uid + '--J1');
const act = uid => rowData('activity/pw_' + uid + '--J1');

console.log('\nS. the server (patch PLANDLHOT, owner 12/14: "They just can\'t be approved for their bid without paperwork but they can still bid")');
/* the estimator's PDF OK (patch BIDPDF2) is a separate step — given here so the paperwork rule is what is checked */
const accept = id => { const d = rowData('bids/' + id); if (d && d.pdfReview) putRow('bids', id, Object.assign({}, d, { pdfReview: Object.assign({}, d.pdfReview, { state: 'included' }) }), { job_id: d.jobId, user_id: d.userId }); return call('tk-own', { action: 'bid-parts', kind: 'bids', id, accept: '*' }); };
const holds = async () => ((await call('tk-own', { action: 'bid-paperhold', jobId: 'J1' })).b.holds) || {};
let r = await call('tk-u_nocoi', { action: 'save', key: 'bids', upsert: [bid('u_nocoi', 41000)] });
const bn = () => bidRows().find(b => b.userId === 'u_nocoi');
ok('S1 missing COI → the bid goes in (200); GrayCo\'s note on it: "⚠ Paperwork missing: COI missing — the bid cannot be approved until it is on file"',
  r.code === 200 && bn() && bn().amount === 41000 && (bn().papersCheck || []).some(x => /^⚠ Paperwork missing: COI missing — the bid cannot be approved/.test(x)), { r, b: bn() });
ok('S2 … no draft kept back (no paperwait), no ⏳ activity', !pw('u_nocoi') && !act('u_nocoi'), pw('u_nocoi'));
ok('S3 … nobody is e-mailed / texted for a bid that went in', mailTo('nora@nocoi.test').length === 0 && SMS.filter(x => x.ph === '9015550101').length === 0);
r = await accept('b_u_nocoi');
ok('S4 GrayCo cannot accept it: Accept → 409 "⚠ Paperwork missing: COI missing. This bid cannot be approved until it is on file — tap 📨 Request papers."; still open',
  r.code === 409 && /^⚠ Paperwork missing: COI missing\. This bid cannot be approved until it is on file/.test(r.b.error || '') && !bn().accepted, r);
r = await call('tk-own', { action: 'bid-papers-ask', bidId: 'b_u_nocoi' });
const nm = mailTo('nora@nocoi.test'), ns = SMS.filter(x => x.ph === '9015550101');
const r4 = await call('tk-own', { action: 'bid-papers-ask', bidId: 'b_u_nocoi' });
const PWSRC = fs.readFileSync(path.join(FN, '_lib/paperwait.js'), 'utf8');
ok('S5 📨 Request papers → the sub-notice gate (portal notice + e-mail / text per ⚙ Texts & e-mails; "GrayCo can\'t approve your bid for <job> — we need a valid COI …"); a second press the same day tells no one',
  r.code === 200 && r.b.asked.join() === 'COI missing' && ['portal', 'sent', 'queued'].indexOf(r.b.gate) > -1 && !r.b.already && r4.code === 200 && r4.b.already === true
  && nm.length === mailTo('nora@nocoi.test').length && ns.length === SMS.filter(x => x.ph === '9015550101').length && /GrayCo can\\'t approve your bid for /.test(PWSRC), { r: r.b, r4: r4.b, nm: nm.map(m => m.subject), ns });
ok('S5b only GrayCo staff ask / see holds (a sub → 403)', (await call('tk-u_ok', { action: 'bid-papers-ask', bidId: 'b_u_nocoi' })).code === 403 && (await call('tk-u_ok', { action: 'bid-paperhold', jobId: 'J1' })).code === 403);

STOP['9015550102'] = { at: ago(10) };
r = await call('tk-u_exp', { action: 'save', key: 'bids', upsert: [bid('u_exp', 18750)] });
const ra = await call('tk-own', { action: 'bid-papers-ask', bidId: 'b_u_exp' });
ok('S6 expired COI → the bid goes in; held "COI expired"; 📨 Request papers asks for it; the STOP\'d number is NOT texted',
  r.code === 200 && (await holds())['b_u_exp'].join() === 'COI expired' && ra.code === 200 && ra.b.asked.join() === 'COI expired' && !SMS.some(x => x.ph === '9015550102'), { r, ra: ra.b, sms: SMS.length });

r = await call('tk-u_now9', { action: 'save', key: 'bids', upsert: [bid('u_now9', 9900)] });
ok('S7 missing W-9 → the bid goes in; the staff view holds it "W-9 missing"; nobody told by itself', r.code === 200 && (await holds())['b_u_now9'].join() === 'W-9 missing' && mailTo('will@now9.test').length === 0, r);

putRow('jobs', 'J2', { id: 'J2', title: 'Short Fuse Job', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(60), tradesSought: 'Drywall', createdAt: ago(100), postedAt: ago(100), postedBy: OWN }, { job_id: 'J2' });
putRow('subdocs', 'u_ok', { items: [doc('u_ok', 'w9'), doc('u_ok', 'insurance_general', DAY(30)), doc('u_ok', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_ok' });
r = await call('tk-u_ok', { action: 'save', key: 'bids', upsert: [{ id: 'b_ok1', jobId: 'J1', amount: 30000, scope: 'x', exclusions: 'y' }] });
const r2 = await call('tk-u_ok', { action: 'save', key: 'bids', upsert: [{ id: 'b_ok2', jobId: 'J2', amount: 31000, scope: 'x', exclusions: 'y' }] });
const ok2 = bidRows().find(b => b.id === 'b_ok2');
ok('S8 a valid COI: in, nothing held; one that runs out BEFORE the bid is due → in, held "COI runs out before the due date"', r.code === 200 && bidRows().some(b => b.id === 'b_ok1') && !(await holds())['b_ok1']
  && r2.code === 200 && ok2 && (ok2.papersCheck || []).some(x => /COI runs out before the due date/.test(x)), [r, r2, ok2]);

const pn = await call('tk-u_exp', { action: 'paper-notes' }), po = await call('tk-u_ok', { action: 'paper-notes' });
ok('S9 the banner data: the expired COI (no draft waiting — the bid went in); another sub sees only their own',
  pn.code === 200 && pn.b.papers.some(p => p.key === 'coi' && p.state === 'expired' && p.exp === EXP) && pn.b.bidsWaiting.length === 0
  && po.code === 200 && JSON.stringify(po.b).indexOf('Expired Paint') < 0, { pn: pn.b, po: po.b });
r = await call('tk-u_exp', { action: 'paperwait-send', jobId: 'J1' });
ok('S10 📨 Send my bid has nothing to send (no bid is kept back any more) → 404', r.code === 404, r);
ok('S11 only the sub: GrayCo / another sub cannot send it', (await call('tk-own', { action: 'paperwait-send', jobId: 'J1' })).code === 403 && (await call('tk-u_ok', { action: 'paperwait-send', jobId: 'J1' })).code === 404);
/* W-9 sub uploads a W-9 (the real My Documents save) → GrayCo can accept */
const items9 = rowData('subdocs/u_now9').items.concat([doc('u_now9', 'w9', '', { id: 'd_new_w9', uploadedAt: new Date().toISOString() })]);
r = await call('tk-u_now9', { action: 'save', key: 'subdocs:u_now9', value: items9 });
ok('S12 after the W-9 is uploaded: no paper line, no hold on the staff view', r.code === 200 && (await call('tk-u_now9', { action: 'paper-notes' })).b.papers.length === 0 && !(await holds())['b_u_now9']);
r = await accept('b_u_now9');
const b9 = bidRows().find(b => b.userId === 'u_now9');
ok('S13 … Accept → goes through (accepted)', r.code === 200 && b9 && b9.accepted === true, { r, b9 });

/* ═════ B. the bid site ═════ */
/* ═════ P. patch BIDBLOCK: legitimate subs can bid; the papers rule still holds ═════ */
console.log('\nP. patch BIDBLOCK');
subU('u_crm', 'rob@ridgeback-site.test', 'Rob Ridge', 'Ridgeback Roofing', 'Drywall', '901-555-0201');
subU('u_hp', 'hank@hollowpine-site.test', 'Hank Pine', 'Hollow Pine Masonry LLC', 'Drywall', '901-555-0202');
subU('u_nowc', 'nina@nowc.test', 'Nina Nowc', 'Nowc Flooring', 'Drywall', '901-555-0203');
subU('u_wcr', 'sam@strictsteel.test', 'Sam Strict', 'Strict Steel Erectors', 'Drywall', '901-555-0204');
subU('u_wcx', 'ed@exemptcarp.test', 'Ed Exempt', 'Exempt Ed Carpentry', 'Drywall', '901-555-0205');
subU('u_noexp', 'nate@noexp.test', 'Nate Noexp', 'Noexp Plumbing', 'Drywall', '901-555-0206');
subU('u_usd', 'ursula@usdate.test', 'Ursula Usdate', 'Usdate Glass', 'Drywall', '901-555-0207');
subU('u_all', 'alma@allgood.test', 'Alma Allgood', 'Allgood HVAC', 'Drywall', '901-555-0208');
subU('u_old', 'otto@olddraft.test', 'Otto Old', 'Olddraft Insulation', 'Drywall', '901-555-0209');
putRow('subdocs', 'u_nowc', { items: [doc('u_nowc', 'w9'), doc('u_nowc', 'insurance_general', DAY(200))] }, { user_id: 'u_nowc' });
putRow('subdocs', 'u_wcr', { items: [doc('u_wcr', 'w9'), doc('u_wcr', 'insurance_general', DAY(200))] }, { user_id: 'u_wcr' });
putRow('subdocs', 'u_wcx', { items: [doc('u_wcx', 'w9'), doc('u_wcx', 'insurance_general', DAY(200)), doc('u_wcx', 'insurance_workers_comp', '', { label: 'Workers\' comp exemption (sole proprietor)', wcExempt: true })] }, { user_id: 'u_wcx' });
putRow('subdocs', 'u_noexp', { items: [doc('u_noexp', 'w9'), doc('u_noexp', 'insurance_general', ''), doc('u_noexp', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_noexp' });
const usOld = (() => { const d = new Date(Date.now() - 40 * 864e5); return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(); })();
putRow('subdocs', 'u_usd', { items: [doc('u_usd', 'w9'), doc('u_usd', 'insurance_general', usOld), doc('u_usd', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_usd' });
putRow('subdocs', 'u_all', { items: [doc('u_all', 'w9'), doc('u_all', 'insurance_general', DAY(200)), doc('u_all', 'insurance_workers_comp', DAY(200))] }, { user_id: 'u_all' });
putRow('subdocs', 'u_old', { items: [doc('u_old', 'w9'), doc('u_old', 'insurance_general', DAY(200))] }, { user_id: 'u_old' });
/* a draft kept by r101's rule (WC missing) */
putRow('paperwait', 'u_old--J1', { id: 'u_old--J1', jobId: 'J1', userId: 'u_old', company: 'Olddraft Insulation', jobTitle: 'Sample Clinic Remodel', papers: [{ key: 'wc', paper: 'workers\' comp', state: 'missing' }], why: 'workers\' comp missing', status: 'waiting', at: ago(20), draft: { id: 'b_u_old', amount: 7700, scope: 'Insulation per plans', exclusions: 'Attic access', notes: '', docs: [] } }, { user_id: 'u_old', job_id: 'J1' });
const bOf = uid => bidRows().find(b => b.userId === uid);
r = await call('tk-u_crm', { action: 'save', key: 'bids', upsert: [bid('u_crm', 52000)] });
ok('P1 papers only on the CRM sub record (the bid-site account the CRM merged in, not verified) → the bid goes through', r.code === 200 && bOf('u_crm') && bOf('u_crm').amount === 52000 && !pw('u_crm'), r);
r = await call('tk-u_hp', { action: 'save', key: 'bids', upsert: [bid('u_hp', 23000)] });
ok('P2 papers on the CRM record matched by company name (+ CRM WC exempt) → goes through; GrayCo told to confirm the match', r.code === 200 && bOf('u_hp') && (bOf('u_hp').papersCheck || []).some(x => /company name/.test(x)), { r, b: bOf('u_hp') });
const nm2 = await call('tk-u_hp', { action: 'paper-notes' });
ok('P3 … a wide match never shows the CRM files on the bid site (no file links in paper-notes / My Documents)', nm2.code === 200 && JSON.stringify(nm2.b).indexOf('crm-files') < 0 && JSON.stringify(nm2.b).indexOf('hp-office') < 0);
r = await call('tk-u_nowc', { action: 'save', key: 'bids', upsert: [bid('u_nowc', 15500)] });
const pnw = await call('tk-u_nowc', { action: 'paper-notes' });
ok('P4 no workers\' comp (CRM does not require it) → goes through; flagged for GrayCo; the banner has a WC warning (warn), not a block', r.code === 200 && bOf('u_nowc') && (bOf('u_nowc').papersCheck || []).some(x => /Workers' comp missing \(not required/.test(x))
  && pnw.b.papers.length === 1 && pnw.b.papers[0].key === 'wc' && pnw.b.papers[0].warn === true && !pw('u_nowc') && mailTo('nina@nowc.test').length === 0, { r, b: bOf('u_nowc'), p: pnw.b.papers });
r = await call('tk-u_wcr', { action: 'save', key: 'bids', upsert: [bid('u_wcr', 88000)] });
ok('P5 the CRM marks WC required for this sub and none on file → the bid goes in, approval held "workers\' comp missing" (patch PLANDLHOT)', r.code === 200 && bOf('u_wcr') && /workers' comp missing/.test((await holds())['b_u_wcr'].join()) && !pw('u_wcr'), r);
r = await call('tk-u_wcr', { action: 'save', key: 'bids', upsert: [Object.assign(bid('u_wcr', 88000), { wcExempt: true })] });
ok('P6 … the sub ticks "I\'m exempt / sole proprietor, no employees" → goes through; the bid carries wcExempt and GrayCo\'s note "no exemption uploaded"', r.code === 200 && bOf('u_wcr') && bOf('u_wcr').wcExempt === true && (bOf('u_wcr').papersCheck || []).some(x => /exempt.*no exemption uploaded/.test(x)), { r, b: bOf('u_wcr') });
r = await call('tk-u_wcx', { action: 'save', key: 'bids', upsert: [bid('u_wcx', 6100)] });
ok('P7 WC required + an uploaded WC exemption (no expiry) → goes through', r.code === 200 && bOf('u_wcx'), r);
r = await call('tk-u_noexp', { action: 'save', key: 'bids', upsert: [bid('u_noexp', 12000)] });
ok('P8 a COI with no expiry date read → on file, goes through, flagged "COI on file with no readable expiry date — check it"', r.code === 200 && bOf('u_noexp') && (bOf('u_noexp').papersCheck || []).some(x => /no readable expiry/.test(x)), { r, b: bOf('u_noexp') });
r = await call('tk-u_usd', { action: 'save', key: 'bids', upsert: [bid('u_usd', 4000)] });
ok('P9 a COI date written ' + usOld + ' (US style, 40 days ago) is read → held "COI expired" (was taken as no expiry; the bid goes in — patch PLANDLHOT)', r.code === 200 && bOf('u_usd') && (await holds())['b_u_usd'].join() === 'COI expired', r);
r = await call('tk-u_all', { action: 'save', key: 'bids', upsert: [bid('u_all', 33000)] });
ok('P10 all papers valid → goes through, nothing flagged', r.code === 200 && bOf('u_all') && !bOf('u_all').papersCheck, { r, b: bOf('u_all') });
const pno = await call('tk-u_old', { action: 'paper-notes' });
ok('P11 a draft kept under the old rule (WC missing) → on the next visit it is ready: canSend (📨 Send my bid); never sent by itself', pno.b.bidsWaiting.length === 1 && pno.b.bidsWaiting[0].canSend === true && !bOf('u_old'), pno.b);
r = await call('tk-u_old', { action: 'paperwait-send', jobId: 'J1' });
ok('P12 … one tap → the bid goes through ($7,700), the draft closed', r.code === 200 && bOf('u_old') && bOf('u_old').amount === 7700 && pw('u_old').status === 'sent', { r, b: bOf('u_old') });

console.log('\nB. the bid site');
const C = await W.H.computer(OWN, { build: BUILD });
const errs = []; let dialogs = 0;
const page = async ctx => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); await p.goto('https://bids.test/'); return p; };
try {
  const S = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await W.bidsLogin(S, 'eddie@expired.test', 'Sub-u_exp');
  const ban = await until(() => S.evaluate(() => { const b = document.getElementById('bids-denied'); return b && b.querySelector('[data-paper-need="coi"]') ? { text: b.innerText, wait: !!b.querySelector('[data-bid-waiting]'), up: !!b.querySelector('[data-dn-up="need-coi"]'), ty: !!b.querySelector('[data-dn-type="need-coi"]') } : null; }), 30000);
  ok('B1 sign-in banner: "⚠ Your COI expired <date> — GrayCo can\'t approve your bids until it\'s updated (you can still bid)." (📷 upload / ✍ by hand); no draft kept back',
    ban && ban.text.indexOf('⚠ Your COI expired ' + US(EXP) + ' — GrayCo can\'t approve your bids until it\'s updated (you can still bid).') > -1 && !ban.wait && ban.up && ban.ty, ban);
  if (SHOTS) await S.screenshot({ path: path.join(SHOTS, 'paperwait_banner.png') });
  /* the bid form: the bid goes in */
  await S.click('h3:has-text("Sample Clinic Remodel")').catch(() => {});
  await S.waitForSelector('[data-bid-form="1"]', { timeout: 15000 }).catch(() => {});
  let sentB = null, formErr = null;
  const BC = S.locator('[data-bid-form="1"]');
  if (await BC.count()) {
    await BC.locator('[data-bid-amount]').fill('19000');
    await BC.locator('[data-bid-scope]').fill('Paint per plans, two coats');
    await BC.locator('[data-bid-exclusions]').fill('Wallpaper removal');   /* patch BIDPDF3 */
    await BC.locator('[data-bid-submit]').click();
    sentB = await until(() => { const b = bidRows().find(x => x.userId === 'u_exp'); return b && b.amount === 19000 ? b : null; }, 15000);
    formErr = await S.evaluate(() => { const e = document.querySelector('[data-bid-err]'); return e ? e.innerText : null; });
  }
  ok('B2 on the bid form: Submit → the bid goes in ($19,000) with no refusal; no popup (patch PLANDLHOT)', sentB && !formErr, { sentB, formErr });
  ok('B3 … nobody was told by itself when the bid went in (no paper e-mail / text at bid time)', mailTo('eddie@expired.test').filter(m => /needs a valid|needs your papers/.test(JSON.stringify(m))).length === 0 && !SMS.some(x => x.ph === '9015550102'));
  /* GrayCo: the bid card says what is missing, with 📨 Request papers */
  const A = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await W.bidsLogin(A, OWN, 'Pass-own');
  await A.waitForSelector('h3:has-text("Sample Clinic Remodel")', { timeout: 30000 }); await A.click('h3:has-text("Sample Clinic Remodel")');
  const card = await until(() => A.evaluate(id => { const c = document.querySelector('[data-paperhold="' + id + '"]'); return c ? { t: c.innerText, ask: !!c.querySelector('[data-paperask]'), n9: !!document.querySelector('[data-paperhold="b_u_now9"]') } : null; }, sentB && sentB.id), 20000);
  ok('B4 GrayCo\'s bid card: "⚠ Paperwork missing: COI expired — this bid cannot be approved until it is on file." + 📨 Request papers; an accepted / complete one shows none', card && /⚠ Paperwork missing: COI expired — this bid cannot be approved until it is on file\./.test(card.t) && card.ask && !card.n9, card);
  if (SHOTS) await A.locator('[data-paperhold]').first().screenshot({ path: path.join(SHOTS, 'paperhold_card.png') }).catch(() => {});
  await A.context().close();
  /* the sub uploads a new COI (My Documents) → GrayCo can accept */
  const items = rowData('subdocs/u_exp').items.filter(d => d.type !== 'insurance_general').concat([doc('u_exp', 'insurance_general', DAY(300), { id: 'd_new_coi', uploadedAt: new Date().toISOString() })]);
  r = await call('tk-u_exp', { action: 'save', key: 'subdocs:u_exp', value: items });
  await S.reload();
  const gone1 = await until(() => S.evaluate(() => !document.querySelector('[data-paper-need="coi"]')), 30000);
  ok('B5 after the new COI: the ⚠ COI line is gone', !!gone1);
  r = await accept(sentB && sentB.id);
  ok('B6 … GrayCo\'s Accept goes through', r.code === 200 && bidRows().find(b => b.userId === 'u_exp').accepted === true, r);
  await S.context().close();
  /* phone: the banner fits */
  const PH = await page(await W.bidsCtx(C.b, BUILD, F, 'phone'));
  await W.bidsLogin(PH, 'nora@nocoi.test', 'Sub-u_nocoi');
  /* patch PLANDLHOT: no bid kept back → the "Your next steps" card carries the missing COI (the banner's paper line stays quiet while it shows) */
  const pb = await until(() => PH.evaluate(() => { const t = document.body.innerText; return /Finish these 3 steps so GrayCo can approve your bids\./.test(t) && /Insurance \(general liability COI\)/.test(t) ? { t: t.slice(0, 600), hs: document.documentElement.scrollWidth > window.innerWidth + 1 } : null; }), 30000);
  ok('B7 phone: "Your next steps — Finish these 3 steps so GrayCo can approve your bids." with the COI to upload; fits (no sideways scroll)', pb && !pb.hs, pb);
  if (SHOTS) await PH.screenshot({ path: path.join(SHOTS, 'paperwait_phone.png'), fullPage: true });
  await PH.context().close();
  /* B8 patch BIDBLOCK: a sub with W-9 + COI but no WC — no red "missing" box; the "I'm exempt" tick; a save that fails for another reason
     says so inline with the bids@ e-mail; then the tick + Submit → the bid goes through with wcExempt */
  subU('u_brow', 'bree@brow.test', 'Bree Brow', 'Brow Tile', 'Drywall', '901-555-0210');
  putRow('subdocs', 'u_brow', { items: [doc('u_brow', 'w9'), doc('u_brow', 'insurance_general', DAY(200))] }, { user_id: 'u_brow' });
  const BB = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await W.bidsLogin(BB, 'bree@brow.test', 'Sub-u_brow');
  await BB.waitForSelector('h3:has-text("Sample Clinic Remodel")', { timeout: 30000 }).catch(() => {}); await BB.click('h3:has-text("Sample Clinic Remodel")').catch(() => {});
  await BB.waitForSelector('[data-bid-form="1"]', { timeout: 15000 }).catch(() => {});
  const wcBox = await until(() => BB.evaluate(() => { const f = document.querySelector('[data-bid-form="1"]'); return f && f.querySelector('[data-bid-wcexempt]') ? { red: !!f.querySelector('[data-papers-missing]'), t: f.querySelector('[data-bid-wc]').innerText } : null; }), 20000);
  ok('B8a no WC: no red "missing documents" box on the bid form; "I\'m exempt from workers\' comp (sole proprietor, no employees)" + 📷 Upload exemption', wcBox && !wcBox.red && /I'm exempt from workers' comp \(sole proprietor, no employees\)/.test(wcBox.t) && /Upload exemption/.test(wcBox.t), wcBox);
  let failed = 0;
  await BB.route('**/*', route => { const q = route.request(); const d = q.method() === 'POST' ? (q.postData() || '') : ''; if (!failed && /"action":"save"/.test(d) && /"key":"bids"/.test(d)) { failed++; return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Something went wrong on our side.' }) }); } return route.fallback(); });
  const FB = BB.locator('[data-bid-form="1"]');
  await FB.locator('[data-bid-amount]').fill('14250'); await FB.locator('[data-bid-scope]').fill('Framing per plans'); await FB.locator('[data-bid-exclusions]').fill('Lumber');   /* patch BIDPDF3 */ await FB.locator('[data-bid-submit]').click();
  const em = await until(() => BB.evaluate(() => { const e = document.querySelector('[data-bid-err-mail]'); return e ? document.querySelector('[data-bid-err]').innerText : null; }), 15000);
  ok('B8b a save that fails for another reason (500) → inline: the reason + "e-mail your bid to bids@grayco-cs.com instead"; nothing saved', failed === 1 && em && /Something went wrong/.test(em) && /e-mail your bid to bids@grayco-cs\.com instead/.test(em) && !bOf('u_brow'), { em, failed });
  await BB.unroute('**/*');
  await FB.locator('[data-bid-wcexempt]').check(); await FB.locator('[data-bid-submit]').click();
  const gone = await until(() => bOf('u_brow'), 15000);
  ok('B8c tick "I\'m exempt" + Submit → the bid goes through ($14,250, wcExempt); no error left', gone && gone.amount === 14250 && gone.wcExempt === true && !(await BB.$('[data-bid-err]')), gone);
  if (SHOTS) await FB.screenshot({ path: path.join(SHOTS, 'bidblock_form.png') }).catch(() => {});
  await BB.context().close();
  const allErr = errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::|Load failed/i.test(e));
  ok('Z1 no popups, no page errors', dialogs === 0 && allErr.length === 0, { dialogs, errs: allErr.slice(0, 5) });
} finally { await C.b.close().catch(() => {}); }
console.log('\n' + (R.every(Boolean) ? 'ALL PASS ' : 'FAILED ') + R.filter(Boolean).length + ' passed, ' + R.filter(x => !x).length + ' failed');
process.exit(R.every(Boolean) ? 0 : 1);
