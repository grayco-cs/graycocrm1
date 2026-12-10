// test_SUGGESTINV_fn.mjs <build-dir> — patch SUGGESTINV (owner: "when a job is on the bid portal, the CRM puts together the invite list and a
// person sends it with one click" — "dont auto email yet maybe one day"). Offline, on the REAL bid-hub.js / subportal.js (qaa_world's
// in-memory Supabase). Made-up companies, e-mails and places only; e-mail captured where it would reach Resend — nothing leaves the machine.
//   A. the rules (_lib/suggestinv.js build): trade, service area, inactive, invited, one row per company, license flag, ranking, the why
//   S. the CRM (bid-hub GET ?suggest=): who is suggested and who not (⛔ Do not use, ⛔ blocked, unapproved, permit office / rental, other
//      trade, outside the area, inactive, already invited); ranked by awards / bids; "⚠ License needed" not ticked; plans 0 → the warning;
//      by role (403 for staff who may not invite); NOTHING sent or saved by reading it
//   P. the send = the existing path (op invite): only the picked go; 6:30 PM → held, ⏰ 7:00 AM, nothing e-mailed; the list then drops them;
//      a blocked sub picked by hand is still refused (SUBBLOCK); the hold shows on the list before sending
//   B. the bid site (invite-suggest): the same list; by role (Owner / Executive / office / estimator / PM / APM yes; field staff and a sub no);
//      the send through invite-send
//   W. the wiring: the CRM patch (once, idempotent, no popups, no navy, no timers), the rebuilt bundle, the old bundle kept
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowsOf } = W;
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(m => MAIL.push(m)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const SG = require(path.join(FN, '_lib/suggestinv.js'));
const SN = require(path.join(FN, '_lib/subnotify.js'));
const TC = require(path.join(FN, '_lib/trades.js')), LIC = typeof TC.licMissing === 'function';
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const to = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));

/* ═══ A. the rules ═══ */
console.log('A. the rules');
const job = { id: 'JA', title: 'Demo Clinic Repaint', address: '100 Demo St, Collierville, TN 38017', city: 'Collierville', county: 'Shelby', state: 'TN', tradesSought: 'Painting, Electrical' };
const pool = [
  { email: 'a@alpha.test', company: 'Alpha Painting', trade: 'Painting', trades: ['Painting'], coId: 'A' },
  { email: 'b@beta.test', company: 'Beta Painting', trade: 'Painting', trades: ['Painting'], coId: 'B' },
  { email: 'g@gamma.test', company: 'Gamma Painting', trade: 'Painting', trades: ['Painting'], coId: 'G' },
  { email: 'd@drywall.test', company: 'Wall Drywall', trade: 'Drywall', trades: ['Drywall'], coId: 'D' },
  { email: 'i@inv.test', company: 'Invited Paint', trade: 'Painting', trades: ['Painting'], coId: 'I', invited: true },
  { email: 'o@old.test', company: 'Old Paint', trade: 'Painting', trades: ['Painting'], coId: 'O' },
  { email: 'e@spark.test', company: 'Spark Electric', trade: 'Electrical', trades: ['Electrical'], coId: 'E' },
  { email: 'c1@two.test', company: 'Two Person Paint', trade: 'Painting', trades: ['Painting'], coId: 'T' },
  { email: 'c2@two.test', company: 'Two Person Paint', trade: 'Painting', trades: ['Painting'], coId: 'T', contactOf: 'T' },
  { email: 'x@gov.test', company: 'Town Codes', trade: 'Painting', trades: ['Painting'], coId: 'X', noInvite: 'gov' },
  { email: 'n@dnu.test', company: 'Bad Paint', trade: 'Painting', trades: ['Painting'], coId: 'N', flag: 'dnu' }];
const recs = { A: { serviceArea: 'Shelby County' }, B: {}, G: { serviceArea: 'Nashville' }, O: { active: false, serviceArea: 'Shelby County' }, E: { serviceArea: 'Shelby County' }, T: { serviceArea: 'Memphis metro' } };
const A0 = SG.build(job, pool, { recOf: x => recs[x.coId] || null, history: { 'b@beta.test': { bids: 3, awards: 0 }, 'a@alpha.test': { bids: 1, awards: 1 } }, licRule: false, plans: 0, hold: { held: false } });
const em = A0.rows.map(x => x.email);
ok('A1 suggested: in the trades, area covers the job (or none on file), not invited / inactive / Do not use / permit office', em.slice().sort().join() === ['a@alpha.test', 'b@beta.test', 'c1@two.test', 'e@spark.test'].sort().join(), em);
ok('A2 left out and counted: other trade 1, outside the area 1 (Nashville), invited 1, inactive 1', A0.counts.trade === 1 && A0.counts.area === 1 && A0.counts.invited === 1 && A0.counts.inactive === 1, A0.counts);
ok('A3 ranked: awards first (Alpha), then past bids (Beta)', em[0] === 'a@alpha.test' && em[1] === 'b@beta.test', em);
const a = A0.rows[0], b = A0.rows[1];
ok('A4 the why says trade • area: "Painting • serves Collierville, Shelby County, TN • 🏆 1 award"; no area on file says so', a.why === 'Painting • serves Collierville, Shelby County, TN • 🏆 1 award' && /^Painting • no service area on file • 3 past bids$/.test(b.why), [a.why, b.why]);
const sp = A0.rows.find(x => x.email === 'e@spark.test'), two = A0.rows.find(x => x.email === 'c1@two.test');
ok('A5 Electrical with no license on file → "⚠ License needed — Electrical", NOT ticked; the others ticked', sp.license && sp.license.join() === 'Electrical' && sp.tick === false && sp.licenseText === '⚠ License needed — Electrical' && A0.rows.filter(x => x !== sp).every(x => x.tick), sp);
ok('A6 one row per company (the main person), "2 people"', two.people === 2 && !em.includes('c2@two.test'));
const A1 = SG.build(job, pool.map(x => x.coId === 'E' ? Object.assign({}, x, { license: 'TN-ELEC-123' }) : x), { recOf: x => recs[x.coId] || null, licRule: false });
ok('A7 a license on file → no flag, ticked (no tradelic: the row\'s own license fields)', A1.rows.find(x => x.email === 'e@spark.test').tick === true);
const A2 = SG.build(job, pool.map(x => x.coId === 'E' ? Object.assign({}, x, { license: 'TN-1', licNeeded: ['electrical'] }) : x), { recOf: x => recs[x.coId] || null, licRule: true });
ok('A8 with claude/tradelic (licNeeded on the picker row) its rule wins: flagged even with a license number typed', A2.rows.find(x => x.email === 'e@spark.test').tick === false);
const A3 = SG.build(Object.assign({}, job, { tradesSought: 'Painting' }), pool.map(x => x.coId === 'E' ? Object.assign({}, x, { trades: ['Electrical', 'Painting'] }) : x), { recOf: x => recs[x.coId] || null, licRule: false });
ok('A9 a painting-only job: an electrician who also paints is not flagged (the license is for the trade the job needs)', A3.rows.find(x => x.email === 'e@spark.test').tick === true);
const A4 = SG.build(Object.assign({}, job, { tradesSought: '' }), pool, {});
ok('A10 a job with no trades → nobody (noTrades), never everybody', A4.rows.length === 0 && A4.noTrades === true);
ok('A11 roles: admin / Owner / Executive / office / estimator / PM / APM yes; field staff, marketing, a sub no', ['admin', 'Owner', 'executive', 'Office Manager', 'Estimator', 'PM', 'APM', 'Project Manager', 'Assistant Project Manager'].every(SG.mayRole) && !['staff', 'Field Tech', 'marketing', 'sub', ''].some(SG.mayRole));
ok('A12 plumbing: general plumbing needs no license; "Plumbing — new construction" does (no tradelic)', SG.licFallback(['Plumbing'], {}).length === 0 && SG.licFallback(['Plumbing — new construction'], {}).join() === 'Plumbing — new construction' && SG.licFallback(['HVAC'], {}).join() === 'HVAC');

/* ═══ S. the CRM ═══ */
console.log('\nS. the CRM (bid-hub ?suggest=)');
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin', active: true }, { id: 'c2', name: 'Pat PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'c3', name: 'Ann APM', email: 'apm@grayco-cs.com', role: 'APM', active: true }]);
W.H.cset('vendors', [
  { id: 'v_alpha', name: 'Alpha Painting', email: 'alpha@alphapaint.test', trade: 'Painting', isSub: true, serviceArea: 'Shelby County', phone: '901-555-0101' },
  { id: 'v_beta', name: 'Beta Painting', email: 'beta@betapaint.test', trade: 'Painting', isSub: true, phone: '901-555-0102' },
  { id: 'v_gamma', name: 'Gamma Painting', email: 'gamma@gammapaint.test', trade: 'Painting', isSub: true, serviceArea: 'Nashville' },
  { id: 'v_delta', name: 'Delta Painting', email: 'delta@deltapaint.test', trade: 'Painting', isSub: true, subFlag: 'preferred', serviceArea: 'Shelby County' },
  { id: 'v_spark', name: 'Spark Electric', email: 'spark@sparkelec.test', trade: 'Electrical', isSub: true, serviceArea: 'Shelby County' },
  { id: 'v_lic', name: 'Licensed Electric', email: 'lic@licelec.test', trade: 'Electrical', isSub: true, serviceArea: 'Shelby County', license: 'TN-EL-12345', licenseExp: DAY(300),
    files: [{ kind: 'license', name: 'license.pdf', ref: 'f/license.pdf', licNumber: 'TN-EL-12345', exp: DAY(300), licTrades: ['electrical'] }] },
  { id: 'v_wall', name: 'Wall Drywall', email: 'wall@walldry.test', trade: 'Drywall', isSub: true, serviceArea: 'Shelby County' },
  { id: 'v_bad', name: 'Bad Paint', email: 'bad@badpaint.test', trade: 'Painting', isSub: true, subFlag: 'dnu' },
  { id: 'v_blk', name: 'Blocked Paint', email: 'blk@blockpaint.test', trade: 'Painting', isSub: true, serviceArea: 'Shelby County' },
  { id: 'v_inv', name: 'Invited Painting', email: 'inv@invpaint.test', trade: 'Painting', isSub: true },
  { id: 'v_old', name: 'Old Paint Co', email: 'old@oldpaint.test', trade: 'Painting', isSub: true, active: false },
  { id: 'v_gov', name: 'Town of Demo Codes', email: 'codes@townofdemo.tn.gov', trade: 'Painting', isSub: true },
  { id: 'v_two', name: 'Two Person Paint', email: 'one@twopaint.test', trade: 'Painting', isSub: true, serviceArea: 'Memphis metro', contacts: [{ name: 'Second Person', email: 'two@twopaint.test', role: 'Estimator' }] }]);
W.H.cset('subs', []);
W.H.cset('gc_sub_blocks', { v: 1, blocks: { sb1: { id: 'sb1', email: 'blk@blockpaint.test', domain: '', company: 'Blocked Paint', by: 'owner@grayco-cs.com', at: ago(5), active: true, history: [] } } });
for (const [e, n, r] of [['owner@grayco-cs.com', 'Demo Owner', 'admin'], ['crew@grayco-cs.com', 'Crew Member', 'staff'], ['pm@grayco-cs.com', 'Pat PM', 'staff'], ['apm@grayco-cs.com', 'Ann APM', 'staff'], ['exec@grayco-cs.com', 'Eve Exec', 'staff'], ['est@grayco-cs.com', 'Ed Est', 'estimator']]) {
  DB.gc_staff.push({ email: e, name: n, role: r, active: true, admin_tier: e === 'exec@grayco-cs.com' ? 'executive' : undefined });
  const id = 'st_' + e.split('@')[0]; putRow('users', id, { id, email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email: e });
  ACC[e] = { pw: 'x', id: 'auth-' + id }; TOK['tk-' + e.split('@')[0]] = e;
}
const subU = (id, email, company, trades, extra) => { putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, name: company + ' Person', company, trades, authUserId: 'auth-' + id, emailVerifiedAt: ago(500) }, extra || {}), { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'x', id: 'auth-' + id }; };
subU('u_site', 'site@sitepaint.test', 'Site Painters', ['Painting'], { serviceArea: 'Shelby County', businessCity: 'Memphis', businessState: 'TN' });
subU('u_pend', 'pend@pendpaint.test', 'Pending Paint', ['Painting'], { approved: false });
subU('u_beta', 'beta@betapaint.test', 'Beta Painting', ['Painting'], { lang: 'es' });
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Clinic Repaint', address: '100 Demo St, Collierville, TN 38017', city: 'Collierville', county: 'Shelby', state: 'TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(20), tradesSought: 'Painting, Electrical', postedAt: ago(10), postedBy: 'owner@grayco-cs.com', createdAt: ago(10) }, { job_id: 'J1' });
putRow('jobs', 'J0', { id: 'J0', title: 'Demo Old Job', status: 'closed', visibility: 'private', draft: false, bidDueDate: DAY(-60), tradesSought: 'Painting', createdAt: ago(2000) }, { job_id: 'J0' });
putRow('jobs', 'J9', { id: 'J9', title: 'Demo Older Job', status: 'closed', visibility: 'private', draft: false, bidDueDate: DAY(-90), tradesSought: 'Painting', createdAt: ago(3000) }, { job_id: 'J9' });
putRow('invites', 'i_pre', { id: 'i_pre', jobId: 'J1', email: 'inv@invpaint.test', token: 'a'.repeat(32), createdAt: ago(3), createdBy: 'owner@grayco-cs.com', as: 'sub' }, { job_id: 'J1', email: 'inv@invpaint.test' });
/* past bids: Alpha won one (awarded in the CRM), Beta bid twice (not awarded) */
putRow('bids', 'b_a0', { id: 'b_a0', jobId: 'J0', userEmail: 'alpha@alphapaint.test', amount: 9000, trade: 'Painting', submittedAt: ago(1500), accepted: true, crmAwardedAt: ago(1400) }, { job_id: 'J0', email: 'alpha@alphapaint.test' });
putRow('bids', 'b_b0', { id: 'b_b0', jobId: 'J0', userEmail: 'beta@betapaint.test', amount: 9900, trade: 'Painting', submittedAt: ago(1500) }, { job_id: 'J0', email: 'beta@betapaint.test' });
putRow('bids', 'b_b9', { id: 'b_b9', jobId: 'J9', userEmail: 'beta@betapaint.test', amount: 7700, trade: 'Painting', submittedAt: ago(2500) }, { job_id: 'J9', email: 'beta@betapaint.test' });
const BI = require(path.join(FN, 'bid-inbox.js'));
const hubCall = async (who, method, body, qs) => { const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, who);
  try { const o = await F.hub.handler({ httpMethod: method, headers: {}, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '' }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BI._test.staffAuth = ra; } };
const OWNER = { email: 'owner@grayco-cs.com', name: 'Demo Owner', admin: true, role: 'admin' }, CREW = { email: 'crew@grayco-cs.com', name: 'Crew Member', admin: false, role: 'staff' }, EST = { email: 'est@grayco-cs.com', name: 'Ed Est', admin: false, role: 'estimator' };
const rowsBefore = JSON.stringify(DB.sp_rows), kvBefore = JSON.stringify([...W.H.cloud.keys()].sort());
let r = await hubCall(OWNER, 'GET', null, { suggest: 'J1' });
const list = (r.j.rows || []), E = list.map(x => x.email);
ok('S1 200: the suggested list for the job', r.code === 200 && r.j.ok && list.length > 0, r);
ok('S2 in: Alpha, Beta, Delta (⭐), Spark, Licensed Electric, Two Person Paint (one row), Site Painters (bid-site only)', ['alpha@alphapaint.test', 'beta@betapaint.test', 'delta@deltapaint.test', 'spark@sparkelec.test', 'lic@licelec.test', 'one@twopaint.test', 'site@sitepaint.test'].every(e => E.includes(e)) && E.length === 7, E);
ok('S3 out: ⛔ Do not use, ⛔ blocked, unapproved sign-up, permit office, other trade, outside the area, inactive, already invited, the 2nd person at a company', !['bad@badpaint.test', 'blk@blockpaint.test', 'pend@pendpaint.test', 'codes@townofdemo.tn.gov', 'wall@walldry.test', 'gamma@gammapaint.test', 'old@oldpaint.test', 'inv@invpaint.test', 'two@twopaint.test'].some(e => E.includes(e)), E);
ok('S4 ranked by past awards then bids: Alpha (1 award) first, Beta (2 bids) second, then ⭐ Delta', E[0] === 'alpha@alphapaint.test' && E[1] === 'beta@betapaint.test' && E[2] === 'delta@deltapaint.test', E);
const rowOf = e => list.find(x => x.email === e) || {};
ok('S5 each row says why: trade • area ("Painting • serves Collierville, Shelby County, TN • 🏆 1 award"); Beta has no area on file', rowOf('alpha@alphapaint.test').why === 'Painting • serves Collierville, Shelby County, TN • 🏆 1 award' && /^Painting • no service area on file • 2 past bids$/.test(rowOf('beta@betapaint.test').why), [rowOf('alpha@alphapaint.test').why, rowOf('beta@betapaint.test').why]);
ok('S6 Spark Electric (no license) → ⚠ License needed — Electrical, not ticked; Licensed Electric ticked; everyone else ticked', rowOf('spark@sparkelec.test').tick === false && /License needed — Electrical/.test(rowOf('spark@sparkelec.test').licenseText) && rowOf('lic@licelec.test').tick === true && list.filter(x => x.email !== 'spark@sparkelec.test').every(x => x.tick), list.map(x => [x.email, x.tick, x.licenseText]));
ok('S7 the counts: 1 already invited, 1 outside the area, 1 other trade, 1 inactive', r.j.counts.invited === 1 && r.j.counts.area === 1 && r.j.counts.trade === 1 && r.j.counts.inactive === 1, r.j.counts);
ok('S8 no plans on the job → plans 0 (the page shows the soft warning); hold off by day', r.j.plans === 0 && r.j.hold && r.j.hold.held === false, { plans: r.j.plans, hold: r.j.hold });
ok('S9 reading it sends nothing and saves nothing (no e-mail, the rows and the cloud keys unchanged)', MAIL.length === 0 && JSON.stringify(DB.sp_rows) === rowsBefore && JSON.stringify([...W.H.cloud.keys()].sort()) === kvBefore);
ok('S10 no phone numbers in the answer (only what the list shows)', !/555-01/.test(JSON.stringify(r.j)));
const rc = await hubCall(CREW, 'GET', null, { suggest: 'J1' }), re = await hubCall(EST, 'GET', null, { suggest: 'J1' }), rn = await hubCall(OWNER, 'GET', null, { suggest: 'NOPE' });
ok('S11 by role: field staff → 403 (nothing listed); an estimator → 200; an unknown job → 404', rc.code === 403 && !rc.j.rows && re.code === 200 && (re.j.rows || []).length === 7 && rn.code === 404, [rc.code, re.code, rn.code]);
putRow('jobs', 'J1', Object.assign({}, rowsOf('jobs').find(x => x.id === 'J1').data, { plansLinks: [{ url: 'https://www.dropbox.com/s/demo/plans.pdf', label: 'Plans' }] }), { job_id: 'J1' });
r = await hubCall(OWNER, 'GET', null, { suggest: 'J1' });
ok('S12 a plan link (Dropbox) on the job → plans > 0 (no warning)', r.j.plans > 0, r.j.plans);

/* ═══ P. the send = the existing path ═══ */
console.log('\nP. the send (op invite)');
delete process.env.SUB_BID_HOLD_OFF;
const CST = (d, h, mi) => Date.parse(d + 'T00:00:00Z') + (h + 6) * 3600e3 + (mi || 0) * 60e3;
const D0 = SN._D.now; const EVE = CST('2027-01-13', 18, 30); SN._D.now = () => EVE; SN._reset();
r = await hubCall(OWNER, 'GET', null, { suggest: 'J1' });
ok('P1 at 6:30 PM the list says the invites would wait: hold.held, sendsAt 7:00 AM Central', r.j.hold && r.j.hold.held === true && r.j.hold.sendsAt === new Date(CST('2027-01-14', 7)).toISOString(), r.j.hold);
const ticked = (r.j.rows || []).filter(x => x.tick).map(x => x.email);
const p1 = await hubCall(OWNER, 'POST', { op: 'invite', jobId: 'J1', emails: ticked });
ok('P2 📨 Send N invites → op invite with exactly the ticked (6): 6 invited, 0 e-mailed, 6 wait for 7:00 AM', p1.code === 200 && p1.j.invited === 6 && p1.j.mailed === 0 && p1.j.queued === 6 && p1.j.sendsAt === new Date(CST('2027-01-14', 7)).toISOString() && MAIL.length === 0, p1.j);
const live = rowsOf('invites').filter(x => x.job_id === 'J1' && !(x.data || {}).archivedAt).map(x => x.email).sort();
ok('P3 the invite rows: the 6 + the one before; Spark Electric (unticked) not invited; each new row ⏰ sendsAt', live.length === 7 && !live.includes('spark@sparkelec.test') && ticked.every(e => (rowsOf('invites').find(x => x.job_id === 'J1' && x.email === e) || { data: {} }).data.sendsAt), live);
r = await hubCall(OWNER, 'GET', null, { suggest: 'J1' });
ok('P4 the list afterwards: only Spark Electric is left (the others are "already invited")', (r.j.rows || []).map(x => x.email).join() === 'spark@sparkelec.test' && r.j.counts.invited === 7, { rows: (r.j.rows || []).map(x => x.email), c: r.j.counts });
const p2 = await hubCall(OWNER, 'POST', { op: 'invite', jobId: 'J1', emails: ['blk@blockpaint.test'] });
ok('P5 a ⛔ blocked sub sent by hand through the same path → refused (SUBBLOCK), nothing saved', p2.code === 409 && !rowsOf('invites').some(x => x.email === 'blk@blockpaint.test'), p2);
SN._D.now = () => CST('2027-01-14', 7, 2); SN._reset();
const fl = await SN.flush();
ok('P6 the 7:02 AM run sends them — one e-mail each (INVITEHOLD)', fl.mailed >= 1 && ticked.every(e => to(e).length === 1), { fl, n: MAIL.length });
SN._D.now = D0; SN._reset(); process.env.SUB_BID_HOLD_OFF = '1';

/* ═══ B. the bid site ═══ */
console.log('\nB. the bid site (invite-suggest)');
putRow('jobs', 'J2', { id: 'J2', title: 'Demo Library Paint', address: '5 Demo Ave, Memphis, TN 38103', city: 'Memphis', county: 'Shelby', state: 'TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(20), tradesSought: 'Painting', createdAt: ago(5) }, { job_id: 'J2' });
const call = async (tok, body) => { const x = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.7.' + Math.floor(Math.random() * 200) + '.1' }, queryStringParameters: {}, body: JSON.stringify(body) }); return { code: x.statusCode, b: JSON.parse(x.body || '{}') }; };
const bo = await call('tk-owner', { action: 'invite-suggest', jobId: 'J2' });
const bE = (bo.b.rows || []).map(x => x.email);
ok('B1 the Owner: the same list as the CRM (Painting, Memphis): Alpha, Beta, Delta, Invited Painting (not invited to THIS job), Two Person Paint, Site Painters — no electricians', bo.code === 200 && ['alpha@alphapaint.test', 'beta@betapaint.test', 'delta@deltapaint.test', 'inv@invpaint.test', 'one@twopaint.test', 'site@sitepaint.test'].every(e => bE.includes(e)) && !bE.includes('spark@sparkelec.test') && bE.length === 6, bE);
const codes = {};
for (const k of ['pm', 'apm', 'exec', 'est', 'crew']) codes[k] = (await call('tk-' + k, { action: 'invite-suggest', jobId: 'J2' })).code;
codes.sub = (await call('tk-u_site', { action: 'invite-suggest', jobId: 'J2' })).code;
codes.none = (await call('', { action: 'invite-suggest', jobId: 'J2' })).code;
ok('B2 by role: a PM, an APM, an Executive, an estimator → 200; field staff, a sub, nobody signed in → refused', codes.pm === 200 && codes.apm === 200 && codes.exec === 200 && codes.est === 200 && codes.crew === 403 && codes.sub === 403 && codes.none >= 401, codes);
const bs = await call('tk-owner', { action: 'invite-send', jobId: 'J2', emails: ['alpha@alphapaint.test', 'beta@betapaint.test'], as: 'sub', skipDnu: true });
ok('B3 Send (bid site) → invite-send, the existing path: 2 invites, e-mailed by day', bs.code === 200 && bs.b.invites.length === 2 && bs.b.mailed === 2 && to('alpha@alphapaint.test').length === 2, bs.b);
const bo2 = await call('tk-owner', { action: 'invite-suggest', jobId: 'J2' });
ok('B4 …and they drop off the list', !(bo2.b.rows || []).some(x => x.email === 'alpha@alphapaint.test' || x.email === 'beta@betapaint.test') && (bo2.b.rows || []).length === 4, (bo2.b.rows || []).map(x => x.email));

/* ═══ W. the wiring ═══ */
console.log('\nW. the wiring');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const i0 = html.indexOf('<script id="gc-patch-suggestinv">'), blk = i0 > -1 ? html.slice(i0, html.indexOf('</script>', i0)) : '';
ok('W1 the CRM page: the block once (marker); the three entry points (⋯ Actions, the ✉️ Invite subs picker, the 📢 sheet)', blk && html.split('<script id="gc-patch-suggestinv">').length === 2 && /items\.push\(\['suggest', '📨 Suggested invites'\]\)/.test(html) && /W\._gcSuggestInv\.btn\(jobId, j\.title\)/.test(html) && /W\._gcSuggestInv\.btn\(I\.jobId, ''\)/.test(html) && /if \(a === 'suggest'\)/.test(html));
ok('W2 …sends only through op invite, reads ?suggest=; no popups, no navy, no timers', /op: 'invite'/.test(blk) && /bid-hub\?suggest=/.test(blk) && !/\b(alert|confirm|prompt)\s*\(/.test(blk) && !/#140665|#241968|#1F0F7D|#0A0338|navy/i.test(blk) && !/setInterval|setTimeout|requestAnimationFrame/.test(blk));
const tmp = path.join(os.tmpdir(), 'suggestinv_' + process.pid + '.html'); fs.writeFileSync(tmp, html);
const out2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUGGESTINV.py'), tmp]).toString(); fs.unlinkSync(tmp);
ok('W3 the patch is idempotent ("already patched")', /already patched/.test(out2));
const spIdx = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), bn = (/assets\/(index-[\w-]+\.js)/.exec(spIdx) || [])[1] || '';
const bundle = bn ? fs.readFileSync(path.join(BUILD, 'subportal/assets', bn), 'utf8') : '';
ok('W4 the rebuilt bid site bundle has 📨 Suggested invites (invite-suggest, then invite-send)', /invite-suggest/.test(bundle) && /data-sugg-send/.test(bundle) && /Suggested invites/.test(bundle), bn);
ok('W5 the previous bundle file is kept (an open tab still loads)', fs.existsSync(path.join(BUILD, 'subportal/assets/index--la-kyiQ.js')));
const jsx = fs.readFileSync(path.join(BUILD, 'subportal-app/src/SuggestInv.jsx'), 'utf8');
ok('W6 the bid-site component: no timers, no popups, no navy', !/setInterval|setTimeout/.test(jsx) && !/\b(alert|confirm|prompt)\s*\(/.test(jsx) && !/#140665|#1F0F7D|#0A0338|navy/i.test(jsx));
const lib = fs.readFileSync(path.join(FN, '_lib/suggestinv.js'), 'utf8');
ok('W7 the server list never sends, saves or schedules anything', !/sendMail|upsertRows|enqueue|kvSet|fetch\(/.test(lib));

const bad = R.filter(x => !x).length;
console.log(bad ? bad + ' FAILED of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(bad ? 1 : 0);
