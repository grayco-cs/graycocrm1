/* patch SUBPLANS — node tools/tests/test_SUBPLANS.mjs [build dir]   (an in-memory Supabase + caught e-mail; made-up people and jobs; then
   the built bid site in Chromium against the real subportal.js when playwright is there; SHOTS=<dir> → screenshots)
   Owner 12/10: "I just had a sub call me about plans. I don't want that to happen as the admin even if I'm PM. He should call the estimator,
   or he can request plans if there are no plans."
   · the contact a sub sees for plans / bid / scope = the job's estimator, else the bid's (the CRM lead's) estimator
   · an Owner / Admin by ROLE is never that contact — not as the estimator, not as the job's PM (admin-as-PM), not on an award
   · nobody left → the company's main office line (the office number / office@), never a person
   · 📄 Request plans (bid job, and an awarded job in the sub portal): the estimator's To-Do + 💬 Job Messages post (→ 🔔), one open per sub
     per job, the sub sees "Requested — the estimator will add plans here"; never to an Owner / Admin; no text, no new e-mail */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const FN = path.join(ROOT, 'netlify/functions');
const SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're-test' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'PORTAL_AUTO_EMAIL', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
async function t(name, fn){ try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e && e.message ? e.message.slice(0, 700) : e); } }
const yes = (c, m) => { if (!c) throw new Error(m || 'expected true'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); };
const now = new Date().toISOString(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/* ── made-up GrayCo people: roles decide, never names ── */
const WES = 'wowner@grayco-cs.com', OLI = 'oolive@grayco-cs.com', PAT = 'pplanner@grayco-cs.com', GUS = 'gestimator@grayco-cs.com';
const SP = new Map(), KV = { gc_office_tasks: '[]', gc_job_messages: '[]', gc_automation_pause: { on: false },
  users: [{ id: 'U_w', name: 'Wes Owner', email: WES, role: 'Admin', phone: '901-555-0100', active: true },
    { id: 'U_o', name: 'Olive Partner', email: OLI, role: 'Project Manager', payType: 'owner', phone: '901-555-0101', active: true },
    { id: 'U_pm', name: 'Pat Planner', email: PAT, role: 'Project Manager', phone: '901-555-0102', active: true },
    { id: 'U_est', name: 'Gus Estimator', email: GUS, role: 'Estimator', phone: '901-555-0103', active: true },
    { id: 'U_off', name: 'Office', email: 'office@grayco-cs.com', role: 'Office', active: true }],
  projects: [{ id: 'P1', name: 'Sample Clinic', pm: 'Wes Owner', estimator: 'Gus Estimator' }, { id: 'P2', name: 'Sample Warehouse Fit-out', pm: 'Wes Owner', estimator: 'Gus Estimator', status: 'In Progress' },
    { id: 'P3', name: 'Sample Owner-Estimated Job', pm: 'Olive Partner', estimator: 'Wes Owner' }],
  leads: [{ id: 'L1', name: 'Sample Lead', pm: 'Wes Owner', estimator: 'Gus Estimator' }] };
let KVAT = 0; const KVT = {};
const STAFF = [{ email: WES, name: 'Wes Owner', role: 'admin', active: true }, { email: OLI, name: 'Olive Partner', role: 'pm', active: true },
  { email: PAT, name: 'Pat Planner', role: 'pm', active: true }, { email: GUS, name: 'Gus Estimator', role: 'staff', active: true }];
const MAIL = [], EXT = [];
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0), clone(){ return this; }, headers: { get: () => null } });
const dec = v => decodeURIComponent(String(v || ''));
function rowsFor(q){
  let rows = [...SP.values()];
  for (const [k, v] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dec(v.slice(3)));
    else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); } }
  return rows.sort((a, b) => a.key < b.key ? -1 : 1);
}
async function sbFetch(url, init){
  init = init || {}; const u = new URL(String(url)), q = u.searchParams, m = (init.method || 'GET').toUpperCase();
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { JSON.parse(init.body).forEach(r => SP.set(r.key, Object.assign({}, SP.get(r.key) || {}, JSON.parse(JSON.stringify(r))))); return res(201, []); }
    const rows = rowsFor(q); if (m === 'DELETE') { rows.forEach(r => SP.delete(r.key)); return res(204, ''); }
    return res(200, rows);
  }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { KV[r.key] = r.value; KVT[r.key] = 'T' + (++KVAT); }); return res(201, []); }
    if (m === 'PATCH') { const k = dec((q.get('key') || '').replace(/^eq\./, '')); const b = JSON.parse(init.body); KV[k] = b.value; KVT[k] = 'T' + (++KVAT); return res(200, [{ key: k }]); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? dec(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dec(k.replace(/^eq\./, ''))];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: KVT[x] || 'T0' })));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, STAFF);
  if (u.pathname === '/auth/v1/user') { const a = String((init.headers || {}).Authorization || (init.headers || {}).authorization || '').replace(/^Bearer\s+/i, ''); return TOK[a] ? res(200, { id: ACC[TOK[a]].id, email: TOK[a] }) : res(401, {}); }
  return res(200, []);
}
global.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host === 'sb.test') return sbFetch(url, init);
  EXT.push(u.host); return res(404, {});
};
const TOK = {}, ACC = { 'sam@sampledrywall.test': { pw: 'Sub-Pass-123', id: 'auth-s' } };
const SPM = require(path.join(FN, 'subportal.js')), HUB = SPM._hub, SPL = require(path.join(FN, '_lib/subplans.js'));
const BH = require(path.join(FN, 'bid-hub.js'))._test, PA = require(path.join(FN, 'portal-access.js'))._subplans;
const kvList = k => { const v = KV[k]; return typeof v === 'string' ? JSON.parse(v) : (v || []); };
const put = (c, d, extra) => SP.set(c + '/' + d.id, Object.assign({ key: c + '/' + d.id, collection: c, id: d.id, job_id: c === 'jobs' || c === 'plans' ? d.id : (d.jobId || null), user_id: d.userId || null, email: d.email || null, data: d, updated_at: now }, extra || {}));
const row = k => SP.get(k) && SP.get(k).data;
const BOSS = /Wes Owner|wowner@|901-555-0100|Olive Partner|oolive@|901-555-0101/;

/* made-up sub and bid jobs */
const SUB = { id: 'u_sam', role: 'sub', approved: true, email: 'sam@sampledrywall.test', name: 'Sam Sample', company: 'Sample Drywall LLC', phone: '901-555-0141', trades: ['Drywall'], profileDone: true, serviceArea: 'Memphis' };
put('users', SUB, { user_id: SUB.id, email: SUB.email });
KV.vendors = [{ id: 'S9', name: SUB.company, company: SUB.company, email: SUB.email, isSub: true, subFlag: 'preferred', subFlagAt: '2026-12-01T00:00:00.000Z' }];   /* patch FAVPHONE: this sub is ⭐ Preferred — it sees the estimator's phone (test_FAVPHONE_fn: a normal sub does not) */
put('users', { id: 'st_wowner', role: 'admin', email: WES, name: 'Wes Owner' }, { email: WES });
put('users', { id: 'st_gestimator', role: 'admin', email: GUS, name: 'Gus Estimator' }, { email: GUS });
put('subdocs', { id: 'u_sam', items: [{ id: 'd1', type: 'w9', fileRef: 'u/u_sam/w9.pdf' }, { id: 'd2', type: 'insurance_general', expirationDate: day(200), fileRef: 'u/u_sam/gl.pdf' }, { id: 'd3', type: 'insurance_workers_comp', expirationDate: day(150), fileRef: 'u/u_sam/wc.pdf' }] }, { user_id: 'u_sam' });
/* bid job, open, no plans: an ADMIN is the PM, Gus is the estimator */
put('jobs', { id: 'j_adminpm', title: 'Sample Clinic Remodel', address: '100 Sample Pkwy', status: 'open', visibility: 'public', draft: false, bidDueDate: day(9), postedAt: now, tradesSought: 'Drywall',
  pmEmail: WES, pmName: 'Wes Owner', pmId: 'st_wowner', estimatorId: 'st_gestimator', postedBy: WES, crmProjectId: 'P1',
  contacts: { pmName: 'Wes Owner', pmPhone: '901-555-0100', pmEmail: WES, estName: 'Gus Estimator', estPhone: '901-555-0103', estEmail: GUS } });
/* the same, WON (the PM shows to subs once a job is won — never an admin PM) */
const WON = { id: 'j_won', title: 'Sample Won Job', status: 'won', visibility: 'public', pmEmail: WES, pmName: 'Wes Owner', pmId: 'st_wowner', estimatorId: 'st_gestimator', crmProjectId: 'P1',
  contacts: { pmName: 'Wes Owner', pmPhone: '901-555-0100', pmEmail: WES, estName: 'Gus Estimator', estPhone: '901-555-0103', estEmail: GUS } };
/* the estimator IS an admin, the poster an admin → the office */
put('jobs', { id: 'j_adminest', title: 'Sample Admin-Estimated Job', status: 'open', visibility: 'public', draft: false, bidDueDate: day(8), postedAt: now, tradesSought: 'Drywall',
  estimatorEmail: WES, postedBy: WES, postedByName: 'Wes Owner', contacts: { estName: 'Wes Owner', estPhone: '901-555-0100', estEmail: WES } });
/* no estimator on the bid job → the bid's (CRM lead's) estimator */
put('jobs', { id: 'j_lead', title: 'Sample Lead Job', status: 'open', visibility: 'public', draft: false, bidDueDate: day(8), postedAt: now, tradesSought: 'Drywall', crmLeadId: 'L1', postedBy: WES });
/* an Owner by pay type (role Project Manager) as the estimator → still the office */
put('jobs', { id: 'j_owner', title: 'Sample Owner Job', status: 'open', visibility: 'public', draft: false, bidDueDate: day(8), postedAt: now, estimatorEmail: OLI, postedBy: OLI });
['j_adminpm', 'j_adminest', 'j_lead', 'j_owner'].forEach(id => put('plans', { id, items: [] }));
const whoSub = u => ({ email: u.email, isAdmin: false, isSub: true, approved: true, profile: u });

console.log('SUBPLANS — functions');
await t('by ROLE: Admin (people list / gc_staff), Owner pay type, OWNER_EMAILS are "boss"; a PM, the estimator and the office are not', async () => {
  const B = SPL.bossTest({ staff: STAFF, users: KV.users, owners: ['someone@grayco-cs.com'], officeEmails: ['office@grayco-cs.com'] });
  eq([B({ email: WES }), B({ email: OLI }), B({ email: 'someone@grayco-cs.com' }), B({ name: 'Wes Owner' }), B({ email: PAT }), B({ email: GUS }), B({ email: 'office@grayco-cs.com' })], [true, true, true, true, false, false, false]);
  const B2 = SPL.bossTest({ staff: STAFF, users: KV.users.map(u => u.id === 'U_w' ? Object.assign({}, u, { name: 'Renamed Person' }) : u) });
  yes(B2({ email: WES }), 'a renamed admin is still an admin (no names in the rule)');
});
await t('estimator shown: the bid job\'s estimator (Gus) — name, his work phone, e-mail', async () => {
  const c = await HUB.subPlanContact(row('jobs/j_adminpm'), {});
  eq([c.role, c.name, c.phone, c.email], ['estimator', 'Gus Estimator', '901-555-0103', GUS]);
});
await t('no estimator on the job → the bid\'s (the CRM lead\'s) estimator', async () => {
  const c = await HUB.subPlanContact(row('jobs/j_lead'), {});
  eq([c.role, c.name, c.email], ['estimator', 'Gus Estimator', GUS]);
});
await t('main-line fallback: an Admin estimator / an Owner-by-pay-type estimator → the office\'s main line, never the person', async () => {
  for (const id of ['j_adminest', 'j_owner']) { const c = await HUB.subPlanContact(row('jobs/' + id), {}); eq([c.role, c.name, c.phone, c.email], ['office', 'GrayCo office', '901-585-0944', 'office@grayco-cs.com'], id); }
  const o = SPL.office(); eq([o.phone, o.email], ['(901) 585-0944', 'office@grayco-cs.com'], 'the lib default = _lib/brand.js BRAND.phone / email');
  yes(!BOSS.test(HUB.bidContactLine(await HUB.bidContactFor(row('jobs/j_adminest')), false)) && /GrayCo office: 901-585-0944/.test(HUB.bidContactLine(await HUB.bidContactFor(row('jobs/j_adminest')), false)), 'the invite e-mail line');
});
await t('admin-as-PM not shown: a sub\'s job views (bidding AND won) carry no trace of the admin — the estimator is the plan contact', async () => {
  const views = [HUB.subJobView(row('jobs/j_adminpm'), ['Drywall'], []), HUB.subJobView(WON, ['Drywall'], [])];
  const g = await HUB.phoneGateJobs(views, {});
  g.forEach(v => { yes(!BOSS.test(JSON.stringify(v)), 'no admin in ' + JSON.stringify(v).slice(0, 400)); eq([v.planContact.role, v.planContact.name], ['estimator', 'Gus Estimator']); yes(!v.pmId && !v.pmEmail, 'no PM id / e-mail'); });
  eq(g[1].contacts.estName, 'Gus Estimator', 'won job keeps the estimator');
  const g2 = await HUB.phoneGateJobs([HUB.subJobView(row('jobs/j_adminest'), [], [])], {});
  yes(g2[0].contactOffice === true && g2[0].planContact.role === 'office' && !BOSS.test(JSON.stringify(g2[0])), JSON.stringify(g2[0]).slice(0, 300));
});
await t('a non-admin PM on a won job still shows (only Owner / Admin roles are taken off)', async () => {
  const v = Object.assign({}, WON, { id: 'j_won2', pmEmail: PAT, pmName: 'Pat Planner', pmId: '', contacts: { pmName: 'Pat Planner', pmEmail: PAT, pmPhone: '901-555-0102' } });
  const g = await HUB.phoneGateJobs([HUB.subJobView(v, [], [])], {});
  eq([g[0].pmName, g[0].contacts.pmName, g[0].planContact.name], ['Pat Planner', 'Pat Planner', 'Gus Estimator']);
});

console.log('SUBPLANS — 📄 Request plans (bid job)');
await t('request-plans: the estimator\'s To-Do + 💬 post naming @Gus Estimator; the admin PM / poster gets nothing; the sub sees it open', async () => {
  MAIL.length = 0; EXT.length = 0;
  const r = await HUB.requestPlans(whoSub(SUB), { jobId: 'j_adminpm', needs: ['plans'], note: '' }, {});
  yes(r.ok && !r.already && r.request.status === 'open', JSON.stringify(r));
  const td = kvList('gc_office_tasks').find(x => x.id === 'planreq_j_adminpm__u_sam'), m = kvList('gc_job_messages').find(x => x.planReqId === 'j_adminpm__u_sam');
  eq(td.assignees, [GUS]); yes(m && /^📩 @Gus Estimator — Sample Drywall LLC/.test(m.text) && m.notify.length === 1 && m.notify[0].e === GUS, m && m.text);
  yes(MAIL.every(x => [].concat(x.to).every(a => a === GUS)), 'any e-mail only to the estimator (who already got these): ' + JSON.stringify(MAIL.map(x => x.to)));
  yes(!MAIL.some(x => [].concat(x.to).some(a => a === WES)) && !(r.to || []).some(c => /Wes/.test(c.name)), 'never the admin');
  eq(row('planreqs/j_adminpm__u_sam').to.map(c => c.email), [GUS]);
});
await t('one open request per sub per job: again → "already", nothing new', async () => {
  const n = [MAIL.length, kvList('gc_office_tasks').length, kvList('gc_job_messages').length];
  const r = await HUB.requestPlans(whoSub(SUB), { jobId: 'j_adminpm', needs: ['plans'], note: '' }, {});
  yes(r.already === true, JSON.stringify(r)); eq([MAIL.length, kvList('gc_office_tasks').length, kvList('gc_job_messages').length], n);
});
await t('no estimator but an admin estimator / poster → the office\'s To-Do + post; no e-mail, no text, no push to anyone', async () => {
  MAIL.length = 0; EXT.length = 0;
  const r = await HUB.requestPlans(whoSub(SUB), { jobId: 'j_adminest', needs: ['plans'], note: '' }, {});
  yes(r.ok, JSON.stringify(r));
  eq(kvList('gc_office_tasks').find(x => x.id === 'planreq_j_adminest__u_sam').assignees, ['office@grayco-cs.com']);
  eq(MAIL.length, 0, 'no e-mail'); yes(!EXT.some(h => /twilio/.test(h)), 'no text: ' + EXT.join());
  yes(!BOSS.test(JSON.stringify(row('planreqs/j_adminest__u_sam'))), 'the admin is nowhere on the request');
});

console.log('SUBPLANS — 📄 Request plans (awarded job, sub portal)');
await t('requestJobPlans: To-Do for the estimator, a 💬 post on the CRM job\'s thread, no e-mail / text; the admin PM never', async () => {
  MAIL.length = 0; EXT.length = 0;
  const r = await HUB.requestJobPlans({ subId: 'S1', company: 'Sample Drywall LLC', name: 'Sam Sample', phone: '901-555-0141', email: 'sam@sampledrywall.test', pid: 'P2', job: 'Sample Warehouse Fit-out' });
  yes(r.ok && !r.already && r.request.status === 'open', JSON.stringify(r));
  const td = kvList('gc_office_tasks').find(x => x.id === 'planreq_crm_P2__S1'), m = kvList('gc_job_messages').find(x => x.planReqId === 'crm_P2__S1');
  eq([td.assignees, td.pid, td.done], [[GUS], 'P2', false]); yes(m && m.pid === 'P2' && /^📄 @Gus Estimator — Sample Drywall LLC/.test(m.text) && m.notify[0].e === GUS, m && m.text);
  eq(MAIL.length, 0, 'no e-mail'); yes(!EXT.some(h => /twilio|sms/.test(h)), 'no text: ' + EXT.join());
  yes(!BOSS.test(JSON.stringify([td, m])), 'no admin');
});
await t('… one open request per sub per job; the state reads "open" until plans are shared, then closes and its To-Do is done', async () => {
  const n = kvList('gc_office_tasks').length;
  const r = await HUB.requestJobPlans({ subId: 'S1', company: 'Sample Drywall LLC', pid: 'P2', job: 'Sample Warehouse Fit-out' });
  yes(r.already === true && kvList('gc_office_tasks').length === n, JSON.stringify(r));
  eq((await HUB.jobPlanReqState('S1', 'P2', false)).status, 'open');
  eq((await HUB.jobPlanReqState('S1', 'P2', true)).status, 'closed');
  yes(kvList('gc_office_tasks').find(x => x.id === 'planreq_crm_P2__S1').done === true, 'To-Do done');
  const again = await HUB.requestJobPlans({ subId: 'S1', company: 'Sample Drywall LLC', pid: 'P2', job: 'Sample Warehouse Fit-out' });
  yes(!again.already, 'a new request after the last one closed');
});
await t('… an Admin as the CRM job\'s estimator → the office (To-Do), never the admin', async () => {
  const r = await HUB.requestJobPlans({ subId: 'S2', company: 'Other Paint Co', pid: 'P3', job: 'Sample Owner-Estimated Job' });
  yes(r.ok, JSON.stringify(r)); eq(kvList('gc_office_tasks').find(x => x.id === 'planreq_crm_P3__S2').assignees, ['office@grayco-cs.com']);
});
await t('staff push respects 🌙 quiet hours by tier: an employee at 7:30 PM Central is held for 7 AM (owners would get it until 9 PM)', async () => {
  const SQ = require(path.join(FN, '_lib/staffquiet.js'));
  const wd = new Date(); while ([0, 6].includes(wd.getUTCDay())) wd.setUTCDate(wd.getUTCDate() + 1);   /* a weekday: all of Saturday and Sunday is quiet for owners too */
  const at = Date.parse(wd.toISOString().slice(0, 10) + 'T19:30:00-06:00');
  eq([SQ.quietFor(at, SQ.DEF, GUS, {}), SQ.quietFor(at, SQ.DEF, WES, { [WES]: true })], [true, false], 'the shared rule: employee quiet at 7:30 PM, owner not yet');
});

console.log('SUBPLANS — award notice + sub portal (portal.grayco-cs.com)');
await t('award: an Admin as the award\'s PM → the stored award and the e-mail name the office; + "Plans, bid or scope questions: the estimator"', async () => {
  put('bids', { id: 'b1', jobId: 'j_adminpm', userId: 'u_sam', userEmail: 'sam@sampledrywall.test', amount: 12000, trade: 'Drywall', submittedAt: now }, { job_id: 'j_adminpm', user_id: 'u_sam' });
  const jr = row('jobs/j_adminpm'); put('jobs', Object.assign({}, jr, { wonAt: now }), { job_id: 'j_adminpm' });   /* patch AWARDWON: until the job is won a pick is only "selected" (no award, no e-mail) */
  const r = await BH.award({ email: WES, name: 'Wes Owner', canPublic: true, canInvite: true, admin: true }, { jobId: 'j_adminpm', id: 'b1', source: 'site', on: true, mail: false, pm: { name: 'Wes Owner', email: WES, phone: '901-555-0100' } });
  yes(r && r.ok, JSON.stringify(r));
  const b = row('bids/b1'); yes(b.awardPm && b.awardPm.name === 'GrayCo office' && !BOSS.test(JSON.stringify(b.awardPm)), JSON.stringify(b.awardPm));
  const m = BH.awardMail({ job: row('jobs/j_adminpm'), trade: 'Drywall', amount: 12000, pm: b.awardPm, plan: await HUB.subPlanContact(row('jobs/j_adminpm'), {}) }, false);
  yes(/Your GrayCo contact: <b>GrayCo office/.test(m.html) && /Plans, bid or scope questions: the estimator, Gus Estimator/.test(m.html) && !BOSS.test(m.html), m.html.slice(0, 600));
  const r2 = await BH.award({ email: WES, name: 'Wes Owner', canPublic: true, canInvite: true, admin: true }, { jobId: 'j_adminpm', id: 'b1', source: 'site', on: true, mail: false });
  yes(r2.ok && row('bids/b1').awardPm.name === 'GrayCo office', 'no PM given → was the awarding admin; now the office: ' + JSON.stringify(row('bids/b1').awardPm));
});
await t('sub portal: an admin PM on the job → "GrayCo office" + the main line; a non-admin PM stays; plan contact = the estimator', async () => {
  const g = await PA.subPmGate();
  eq(g({ name: 'Wes Owner', phone: '901-555-0100', email: WES }).name, 'GrayCo office'); eq(g({ name: 'Wes Owner', phone: '', email: '' }).name, 'GrayCo office', 'by name → the people list role');
  eq(g({ name: 'Pat Planner', phone: '901-555-0102', email: PAT }).name, 'Pat Planner');
  const pc = await PA.subPlanFor({ id: 'P2', name: 'Sample Warehouse Fit-out', estimator: 'Gus Estimator' }); eq([pc.role, pc.name], ['estimator', 'Gus Estimator']);
  const pc3 = await PA.subPlanFor({ id: 'P3', estimator: 'Wes Owner' }); eq([pc3.role, pc3.phone], ['office', '901-585-0944']);
});

await t('sub portal job page (p-job): the admin PM → "GrayCo office" + main line; plan contact = the estimator; 📄 Request plans → open, once', async () => {
  const ctx = { data: { users: KV.users, projects: KV.projects, subs: [], vendors: [] }, sub: { id: 'S9', name: 'Sample Drywall LLC', company: 'Sample Drywall LLC', contact: 'Sam Sample', email: 'sam@sampledrywall.test', phone: '901-555-0141' },
    jobs: [Object.assign({}, KV.projects[1], { subs: [{ id: 'r1', subId: 'S9', name: 'Sample Drywall LLC', status: 'Awarded' }] })], scopes: [] };
  const j = await PA.pJob(ctx, 'P2');
  eq([j.pm.name, j.pm.phone, j.plan.role, j.plan.name, j.planReq, (j.docs || []).length], ['GrayCo office', '901-585-0944', 'estimator', 'Gus Estimator', null, 0]);
  yes(!BOSS.test(JSON.stringify([j.pm, j.plan])), 'no admin');
  const r = await PA.pPlanRequest(ctx, { projectId: 'P2' }); yes(r.ok && r.request.status === 'open' && !r.already, JSON.stringify(r));
  const r2 = await PA.pPlanRequest(ctx, { projectId: 'P2' }); yes(r2.already === true, 'one open per sub per job');
  eq((await PA.pJob(ctx, 'P2')).planReq.status, 'open');
  eq(kvList('gc_office_tasks').find(x => x.id === 'planreq_crm_P2__S9').assignees, [GUS]);
});

/* ── the UI: the built bid site (subportal/) in Chromium against the real subportal.js ── */
let chromium = null; if (!process.env.NOUI) try { ({ chromium } = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'))); } catch (e) { chromium = null; }
if (!chromium || !fs.existsSync(path.join(ROOT, 'subportal/index.html'))) console.log('  (bid-site UI part skipped: no playwright / no built subportal)');
else {
  console.log('SUBPLANS — the bid site (UI)');
  /* a fresh job for the UI: the admin is the PM, Gus the estimator, no plans */
  put('jobs', { id: 'j_ui', title: 'Sample Daycare Addition', address: '7 Demo Rd', status: 'open', visibility: 'public', draft: false, bidDueDate: day(10), postedAt: now, tradesSought: 'Drywall', createdAt: now,
    pmEmail: WES, pmName: 'Wes Owner', pmId: 'st_wowner', estimatorId: 'st_gestimator', postedBy: WES, contacts: { pmName: 'Wes Owner', pmPhone: '901-555-0100', pmEmail: WES, estName: 'Gus Estimator', estPhone: '901-555-0103', estEmail: GUS } });
  put('plans', { id: 'j_ui', items: [] });
  const SBH = 'ieeonhpfahmwwecizdut.supabase.co';
  const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const CALLS = [], errs = [];
  await ctx.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.host === SBH && u.pathname === '/auth/v1/token') {
      const b = JSON.parse(rq.postData() || '{}'); let email = '';
      if (u.searchParams.get('grant_type') === 'password') { const a = ACC[String(b.email).toLowerCase()]; if (!a || a.pw !== b.password) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); email = String(b.email).toLowerCase(); }
      else { email = TOK[String(b.refresh_token).replace(/^r-/, '')]; if (!email) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); }
      const tok = 't-' + crypto.randomBytes(6).toString('hex'); TOK[tok] = email;
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ access_token: tok, refresh_token: 'r-' + tok, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: ACC[email].id, email } }) });
    }
    if (u.host !== 'bids.test') return r.abort('blockedbyclient');
    if (u.pathname === '/.netlify/functions/subportal') {
      const resp = await SPM.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.0.0.' + (CALLS.length % 200) }, rq.headers()), body: rq.postData() || '' });
      let a = ''; try { a = JSON.parse(rq.postData() || '{}').action; } catch (e) {} CALLS.push(a + ':' + resp.statusCode);
      return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
    }
    if (u.pathname.indexOf('/.netlify/functions/') === 0) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    const f = path.join(ROOT, 'subportal', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
    return r.fulfill({ status: 404, body: '' });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('https://bids.test/');
  await t('UI: the sub signs in and opens the no-plans job: "📄 Request plans" + "Plans & scope questions: Estimator Gus Estimator 📞" — the admin PM is nowhere on the page', async () => {
    await p.waitForSelector('input[type=email]', { timeout: 30000 });
    await p.fill('input[type=email]', 'sam@sampledrywall.test'); await p.fill('input[type=password]', 'Sub-Pass-123'); await p.press('input[type=password]', 'Enter');
    await p.waitForSelector('text=Sample Daycare Addition', { timeout: 30000 }); await p.click('text=Sample Daycare Addition');
    await p.waitForSelector('[data-spreq="btn"]', { timeout: 20000 });
    const v = await p.evaluate(() => ({ btn: document.querySelector('[data-spreq="btn"]').textContent, pc: (document.querySelector('[data-plancontact]') || {}).textContent || '', role: (document.querySelector('[data-plancontact]') || { getAttribute: () => '' }).getAttribute('data-plancontact'), body: document.body.innerText, w: document.documentElement.scrollWidth }));
    yes(/📄 Request plans/.test(v.btn), v.btn); yes(v.role === 'estimator' && /Gus Estimator/.test(v.pc) && /901-555-0103/.test(v.pc), v.pc);
    yes(!BOSS.test(v.body), 'admin on the page: ' + (v.body.match(BOSS) || [])[0]); yes(v.w <= 391, 'no sideways scroll: ' + v.w);
    if (SHOTS) { await p.evaluate(() => document.getElementById('plans-request').scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SHOTS, 'subplans_1_request_button.png') }); }
  });
  await t('UI: one tap → "✓ Requested — the estimator will add plans here"; the estimator\'s To-Do; asking again is not offered', async () => {
    await p.click('[data-spreq="btn"]');
    await p.waitForSelector('[data-spreq="open"]', { timeout: 20000 });
    yes(/Requested — the estimator will add plans here/.test(await p.textContent('[data-spreq="open"]')));
    yes(!(await p.$('[data-spreq="btn"]')) && !(await p.$('[data-planreq-open]')), 'no second request while open');
    const td = kvList('gc_office_tasks').find(x => x.id === 'planreq_j_ui__u_sam'); yes(td && td.assignees.join() === GUS, JSON.stringify(td));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'subplans_2_requested.png') });
  });
  await t('UI: no page errors', async () => { eq(errs, []); });
  await browser.close();
}
console.log('SUBPLANS ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
