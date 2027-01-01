// test_BIDINVITE2_fn.mjs <build-dir> — patch BIDINVITE2 (owner 12/4) on the REAL bid-hub.js / subportal.js / invite-fit.js (qaa_world's
// in-memory Supabase; made-up companies and e-mails only; e-mail captured where it would reach Resend — nothing leaves the machine).
//   the owner: a town permit office, two dumpster-rental companies and a drywall sub were invited to an HVAC / plumbing bid job.
//   A  "Invite all" with NO trades picked invites NOBODY ("Pick the trades first") — it used to invite the whole list (up to 300)
//   B  trades match whole trades (the CRM's canonical list), never a loose substring ("Pl", "Air" no longer fit Plumbing / HVAC)
//   C  never offered or bulk-invited: a permit / government office (.gov, type), a rental / service vendor (type, name, e-mail);
//      ⛔ Do not use still hidden; they stay in the CRM directory
//   D  ✕ on an invite = ARCHIVED (the link and the sub's view of the private job stop; the record is kept; a stale page never
//      un-archives it; a delete from the page archives it)
//   E  🧹 "Remove invites that don't match this job's trades": a list first (dry), then archived with a log line; anyone who bid,
//      and anyone with no trade on file, is kept
//   F  the CRM sheet's path: postjob + op invite — once, only the ticked subs; re-inviting never sends twice; a private job is seen
//      only by invitees, a public one by every approved sub
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const IV = require(path.join(BUILD, 'invite-fit.js'));
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }]);
/* the CRM's Subs / Vendors (made up) */
W.H.cset('vendors', [
  { id: 'v1', name: 'Cool Air HVAC', email: 'hvac@cool.test', trade: 'HVAC', isSub: true, subFlag: 'preferred', files: [{ id: 'lic1', kind: 'license', ref: 'sb:crm-files/demo-lic.pdf', name: 'license.pdf', exp: '2099-01-01' }] /* patch TRADELIC: HVAC needs a license on file to be auto-invited */ },
  { id: 'v2', name: 'Pipe Pros', email: 'plumb@pipe.test', trade: 'Plumbing', isSub: true },
  { id: 'v3', name: 'Wall Drywall', email: 'dw@wall.test', trade: 'Drywall', isSub: true, subFlag: 'preferred' },
  { id: 'v4', name: 'Town Building Codes', email: 'buildingcodes@townofdemo.tn.gov', trade: '', isSub: true },
  { id: 'v5', name: 'Demo Roll-Off LLC', email: 'office@demodumpsterco.test', type: 'Rental', isSub: true },
  { id: 'v6', name: 'Dumps 4 U', email: 'info@d4u.test', isSub: true },
  { id: 'v7', name: 'Bad Plumbing', email: 'bad@plumb.test', trade: 'Plumbing', isSub: true, subFlag: 'dnu' },
  { id: 'v8', name: 'Pl Typo Co', email: 'pl@typo.test', trade: 'Pl', isSub: true },
  { id: 'v9', name: 'Air Guys', email: 'air@guys.test', trade: 'Air', isSub: true },
  { id: 'v10', name: 'Heat & Air Pros', email: 'heat@air.test', trade: 'Heating & Air', isSub: true, files: [{ id: 'lic1', kind: 'license', ref: 'sb:crm-files/demo-lic.pdf', name: 'license.pdf', exp: '2099-01-01' }] /* patch TRADELIC: HVAC needs a license on file to be auto-invited */ }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: 'owner@grayco-cs.com' });
TOK['tk-owner'] = 'owner@grayco-cs.com'; ACC['owner@grayco-cs.com'] = { pw: 'x', id: 'auth-owner' };
/* bid-site accounts (approved subs) */
const acct = (id, email, company, trades) => { putRow('users', id, { id, role: 'sub', approved: true, email, name: company + ' Person', company, trades, authUserId: 'auth-' + id }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'x', id: 'auth-' + id }; };
acct('u_hvac', 'hvac@cool.test', 'Cool Air HVAC', ['HVAC']);
acct('u_dw', 'dw@wall.test', 'Wall Drywall', ['Drywall']);
acct('u_other', 'other@sub.test', 'Other Paint', ['Paint']);
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const BI = require(path.join(FN, 'bid-inbox.js'));
const hubCall = async (who, method, body, qs) => { const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, who);
  try { const o = await F.hub.handler({ httpMethod: method, headers: {}, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '' }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BI._test.staffAuth = ra; } };
const hub = (who, body) => hubCall(who, 'POST', body);
const OWNER = { email: 'owner@grayco-cs.com', name: 'Demo Owner', admin: true, role: 'admin' }, CREW = { email: 'crew@grayco-cs.com', name: 'Crew', admin: false, role: 'staff' };
const sees = async (id, jobId) => { const r = await sp('tk-' + id, { action: 'load', keys: ['jobs'] }); return (r.b.data && r.b.data.jobs || []).some(j => j.id === jobId); };
const live = jobId => rowsOf('invites').filter(r => r.job_id === jobId).map(r => r.email).sort();

/* ═══ the shared rules ═══ */
ok('C1 invite-fit: a .gov permit office → gov; a type "Rental" / "Dumps 4 U" / a dumpster e-mail → rental; a drywall sub → offered',
  IV.blocked({ email: 'buildingcodes@townofdemo.tn.gov', name: 'Town Building Codes' }) === 'gov' && IV.blocked({ name: 'Demo Roll-Off LLC', type: 'Rental' }) === 'rental' && IV.blocked({ name: 'Dumps 4 U', email: 'info@d4u.test' }) === 'rental'
  && IV.blocked({ email: 'office@demodumpsterco.test' }) === 'rental' && IV.blocked({ name: 'Wall Drywall', email: 'dw@wall.test', trade: 'Drywall' }) === '' && IV.blocked({ name: 'Joe Services LLC', trade: 'Plumbing' }) === '');
ok('B1 invite-fit trades: whole trades — Painting = Exterior paint, Heating & Air = HVAC; "Pl", "Air", "General", Drywall do NOT fit an HVAC / plumbing job; no job trades = nobody',
  IV.tradeHit(['Painting'], ['Exterior paint']) && IV.tradeHit(['Heating & Air'], ['HVAC']) && !IV.tradeHit(['Pl'], ['HVAC', 'Plumbing']) && !IV.tradeHit(['Air'], ['HVAC', 'Plumbing']) && !IV.tradeHit(['General'], ['General']) && !IV.tradeHit(['Drywall'], ['HVAC', 'Plumbing']) && !IV.tradeHit(['Drywall'], []));

/* ═══ F. the CRM sheet's path: postjob (private) → op invite with the ticked subs ═══ */
let r = await hub(OWNER, { op: 'postjob', title: 'Demo Clinic HVAC + Plumbing', address: '1 Demo Rd', visibility: 'private', trades: ['HVAC', 'Plumbing'], due: DAY(10), scope: 'Replace RTUs, re-pipe restrooms' });
const J1 = r.j.jobId;
ok('F1 📢 Put on bid portal (🔒 private) → the job', r.code === 200 && !!J1 && r.j.visibility === 'private', r.j);
let pick = await hubCall(OWNER, 'GET', null, { subs: '1', job: J1 });
const pool = pick.j.subs || [], pe = e => pool.find(x => x.email === e) || {};
ok('C2 the picker list (GET ?subs=1): permit office and both dumpster vendors marked noInvite; ⛔ Do not use left out; ⭐ Preferred first',
  pe('buildingcodes@townofdemo.tn.gov').noInvite === 'gov' && pe('office@demodumpsterco.test').noInvite === 'rental' && pe('info@d4u.test').noInvite === 'rental' && !pool.some(x => x.email === 'bad@plumb.test') && !pe('hvac@cool.test').noInvite && pool[0].flag === 'preferred',
  pool.map(x => [x.email, x.flag, x.noInvite]));
const m0 = MAIL.length;
r = await hub(OWNER, { op: 'invite', jobId: J1, emails: ['hvac@cool.test', 'plumb@pipe.test'] });
ok('F2 op invite with the ticked subs → 2 invited, 2 e-mails, each to one sub (nobody else on it)', r.code === 200 && r.j.invited === 2 && r.j.mailed === 2 && MAIL.length - m0 === 2 && MAIL.slice(m0).every(m => (m.to || []).length === 1), r.j);
const m1 = MAIL.length;
r = await hub(OWNER, { op: 'invite', jobId: J1, emails: ['hvac@cool.test', 'dw@wall.test'] });
ok('F3 editing adds one more (Wall Drywall); the one already invited is NOT sent again', r.j.invited === 1 && MAIL.length - m1 === 1 && (MAIL[m1].to || [])[0] === 'dw@wall.test' && live(J1).join() === 'dw@wall.test,hvac@cool.test,plumb@pipe.test', { j: r.j, live: live(J1) });
ok('F4 🔒 private: an invited sub sees it, a sub not invited does not', await sees('u_hvac', J1) && await sees('u_dw', J1) && !(await sees('u_other', J1)));
r = await hub(OWNER, { op: 'postjob', title: 'Demo Library Repaint', visibility: 'public', trades: ['Paint'], due: DAY(12) });
ok('F4b no plans: not public (owner 12/28)', r.code !== 200 || r.j.visibility === 'private', r.j);
r = await hub(OWNER, { op: 'postjob', title: 'Demo Library Repaint', visibility: 'private', trades: ['Paint'], due: DAY(12) });
const JP = r.j.jobId; DB.sp_rows.find(x => x.key === 'jobs/' + JP).data.visibility = 'public';   /* its plans are in */
await hub(OWNER, { op: 'invite', jobId: JP, emails: ['dw@wall.test'] });
ok('F5 🌐 public: approved subs see it without an invite (the bid site\'s own trade view applies); the invited drywall sub got the invite and sees it too', await sees('u_other', JP) && await sees('u_dw', JP) && live(JP).join() === 'dw@wall.test');

/* ═══ A / B / C. "Invite all" ═══ */
r = await hub(OWNER, { op: 'postjob', title: 'Demo Gym HVAC + Plumbing', visibility: 'private', trades: ['HVAC', 'Plumbing'], due: DAY(10) });
const J2 = r.j.jobId; const m2 = MAIL.length;
r = await hub(OWNER, { op: 'invite', jobId: J2, all: true });
ok('A1 "Invite all" with NO trades → nobody invited, "Pick the trades first"', r.code === 400 && /Pick the trades first/.test(r.j.error) && live(J2).length === 0 && MAIL.length === m2, r);
r = await hub(OWNER, { op: 'invite', jobId: J2, all: true, trades: ['hvac', 'plumbing'] });
ok('B2 "Invite all" in HVAC + Plumbing → only Cool Air HVAC, Pipe Pros, Heat & Air Pros (no drywall, no "Pl" / "Air" typos, no permit office / dumpster, no ⛔)',
  live(J2).join() === 'heat@air.test,hvac@cool.test,plumb@pipe.test', live(J2));
ok('C3 the permit office / dumpster vendors are still in the CRM directory (vendors), only never invited', (W.H.cget('vendors') || []).filter(v => /v4|v5|v6/.test(v.id)).length === 3);
r = await hub(CREW, { op: 'invite', jobId: J2, emails: ['other@sub.test'] });
ok('C4 the role rule is unchanged: staff who are not admin / estimator / office cannot invite (403)', r.code === 403);

/* ═══ C. the bid site's lists and bulk send ═══ */
r = await sp('tk-owner', { action: 'crm-subs' });
const cs = r.b.subs || [], ce = e => cs.find(x => x.email === e) || {};
ok('C5 bid site crm-subs (👥 Pick several / company box): permit office + dumpster vendors carry noInvite (the pickers leave them out)', ce('buildingcodes@townofdemo.tn.gov').noInvite === 'gov' && ce('info@d4u.test').noInvite === 'rental' && !ce('hvac@cool.test').noInvite, cs.map(x => [x.email, x.noInvite]));
r = await sp('tk-owner', { action: 'crm-subs', contacts: true, jobId: J2 });
ok('C6 bid site ✉ Invite subs search (INVITEPICK): they are not offered at all', r.code === 200 && !(r.b.subs || []).some(x => /townofdemo|dumpster|d4u/.test(x.email)) && (r.b.subs || []).some(x => x.email === 'dw@wall.test'), (r.b.subs || []).map(x => x.email));
r = await sp('tk-owner', { action: 'invite-send', jobId: J2, emails: ['buildingcodes@townofdemo.tn.gov', 'office@demodumpsterco.test', 'info@d4u.test', 'dw@wall.test'], as: 'sub', skipDnu: true });
ok('C7 a bulk / saved-group send (skipDnu) skips the permit office and both dumpster vendors; the drywall sub goes', r.code === 200 && r.b.skippedBlocked === 3 && (r.b.invites || []).map(x => x.email).join() === 'dw@wall.test', r.b);

/* ═══ D. ✕ = archive ═══ */
const dwInv = rowsOf('invites').find(x => x.job_id === J1 && x.email === 'dw@wall.test').data;
r = await sp('tk-owner', { action: 'invite-info', invite: dwInv.token, job: J1 });
ok('D0 before: the invite link works', r.b.ok === true);
r = await sp('tk-owner', { action: 'invite-archive', id: dwInv.id });
const dwRow = DB.sp_rows.find(x => x.key === 'invites/' + dwInv.id);
ok('D1 ✕ → archived: the record is kept (archivedAt / archivedBy), off the job\'s list', r.code === 200 && !!r.b.invite.archivedAt && dwRow && dwRow.data.archivedAt && dwRow.data.archivedBy === 'owner@grayco-cs.com' && !live(J1).includes('dw@wall.test'), { b: r.b, row: dwRow && { job_id: dwRow.job_id, email: dwRow.email } });
r = await sp('', { action: 'invite-info', invite: dwInv.token, job: J1 });
ok('D2 the link stops working', r.b.ok === false);
ok('D3 the sub no longer sees the private job', !(await sees('u_dw', J1)) && await sees('u_hvac', J1));
await sp('tk-owner', { action: 'save', key: 'invites', upsert: [Object.assign({}, dwInv)], del: [] });
ok('D4 a stale page saving the old invite does not bring it back', !!DB.sp_rows.find(x => x.key === 'invites/' + dwInv.id).data.archivedAt && !(await sees('u_dw', J1)));
const plInv = rowsOf('invites').find(x => x.job_id === J1 && x.email === 'plumb@pipe.test').data;
await sp('tk-owner', { action: 'save', key: 'invites', upsert: [], del: [plInv.id] });
const plRow = DB.sp_rows.find(x => x.key === 'invites/' + plInv.id);
ok('D5 a delete from the page archives (never purges)', !!plRow && !!plRow.data.archivedAt && !live(J1).includes('plumb@pipe.test'), plRow && plRow.data);
r = await hub(OWNER, { op: 'invite', jobId: J1, emails: ['dw@wall.test'] });
ok('D6 inviting a removed sub again on purpose makes a NEW invite (new link)', r.j.invited === 1 && live(J1).includes('dw@wall.test') && rowsOf('invites').find(x => x.job_id === J1 && x.email === 'dw@wall.test').data.token !== dwInv.token, r.j);
r = await sp('tk-u_dw', { action: 'invite-archive', id: plInv.id });
ok('D7 only GrayCo staff remove invites (a sub → 403)', r.code === 403);

/* ═══ E. 🧹 Remove invites that don't match this job's trades (the owner's job, as it was) ═══ */
putRow('jobs', 'J3', { id: 'J3', title: 'Demo Housing HVAC / Plumbing', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(9), tradesSought: 'HVAC, Plumbing', createdAt: now, log: [] }, { job_id: 'J3' });
const inv3 = (id, email, extra) => putRow('invites', id, Object.assign({ id, jobId: 'J3', email, token: id.padEnd(32, '0'), createdAt: now, createdBy: 'owner@grayco-cs.com', via: 'crm' }, extra || {}), { job_id: 'J3', email });
inv3('i3a', 'hvac@cool.test'); inv3('i3b', 'dw@wall.test'); inv3('i3c', 'buildingcodes@townofdemo.tn.gov'); inv3('i3d', 'office@demodumpsterco.test'); inv3('i3e', 'info@d4u.test');
inv3('i3f', 'bidder@dry.test'); inv3('i3g', 'nobody@unknown.test');
acct('u_bidder', 'bidder@dry.test', 'Bidder Drywall', ['Drywall']);
putRow('bids', 'b3', { id: 'b3', jobId: 'J3', userId: 'u_bidder', userEmail: 'bidder@dry.test', amount: 1000, submittedAt: now }, { job_id: 'J3', user_id: 'u_bidder' });
r = await sp('tk-owner', { action: 'invite-clean', jobId: 'J3', dry: true });
const rm = (r.b.remove || []).map(x => x.email + ':' + x.why).sort();
ok('E1 dry run lists: the drywall sub (not this job\'s trades), the permit office, both dumpster vendors — keeps the HVAC sub, the sub who BID, and one with no trade on file',
  r.code === 200 && rm.join() === 'buildingcodes@townofdemo.tn.gov:gov,dw@wall.test:trade,info@d4u.test:rental,office@demodumpsterco.test:rental' && r.b.keptNoTrade === 1 && live('J3').length === 7, { rm, b: r.b });
r = await sp('tk-owner', { action: 'invite-clean', jobId: 'J3' });
const j3 = DB.sp_rows.find(x => x.key === 'jobs/J3').data;
ok('E2 Yes → those 4 archived (records kept), the job\'s log says what and why; the HVAC sub, the bidder and the unknown stay',
  r.b.removed === 4 && live('J3').join() === 'bidder@dry.test,hvac@cool.test,nobody@unknown.test' && ['i3b', 'i3c', 'i3d', 'i3e'].every(id => DB.sp_rows.find(x => x.key === 'invites/' + id).data.archivedAt) && /🧹 Removed 4 invites/.test((j3.log || []).slice(-1)[0].what), { r: r.b, live: live('J3'), log: j3.log });
r = await sp('tk-owner', { action: 'invite-clean', jobId: 'J3', dry: true });
ok('E3 run again → nothing left to remove (one tap per job is enough)', (r.b.remove || []).length === 0);
r = await sp('tk-u_hvac', { action: 'invite-clean', jobId: 'J3' });
ok('E4 a sub cannot run it (403)', r.code === 403);

const fails = R.filter(x => !x).length;
console.log(fails ? 'FAILED ' + fails + ' of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(fails ? 1 : 0);
