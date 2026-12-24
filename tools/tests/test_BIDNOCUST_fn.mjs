// test_BIDNOCUST_fn.mjs <build-dir> — patch BIDNOCUST (owner 12/17, after LEADNAME: a residential lead / job is named after the person —
// "James Joyner"). A sub never sees the customer's name anywhere on the bid side. On the REAL bid-hub.js / subportal.js / photo-share.js
// (qaa_world's in-memory Supabase; e-mail / texts captured where they would reach Resend / Twilio — nothing leaves the machine):
//   A  a bid job posted from the CRM job "Jamie Testmore" (residential, the CRM job named after the customer): the sub's bid-site job list
//      ('load' jobs) and 'my-work' never carry the name or the CRM job's name field; the title is the street, city
//   B  a bid job posted from the CRM LEAD "Robin Fakely": the same
//   C  the CRM job awarded to the sub → 🧰 My jobs ('my-work' jobs): no name, the street, city
//   D  the invite e-mails to the subs (CRM 🏗 Bid portal op invite, and the bid site's ✉ Invite subs) carry no name
//   E  a text sent to a sub while the bid side runs has the name scrubbed; the same text to the customer's own phone is left alone;
//      a GrayCo-only e-mail is left alone
//   F  the 📱 share-link page (photo-share.js) for that job: no name, the street, city
//   G  GrayCo staff still see the real name (the bid site's staff view); a commercial job keeps its project name ("Demo Clinic")
// Made-up people, companies, addresses, e-mails and phones only (e-mail addresses are put together at run time).
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_BIDNOCUST_fn.mjs <repo>
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const at = (u, d) => u + '@' + d;
W.install();
const MAIL = [], SMS = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(m => MAIL.push(m)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) { const q = new URLSearchParams(init.body); SMS.push({ to: q.get('To'), body: q.get('Body') }); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tw-test', TWILIO_FROM: '+19015550100' }); delete process.env.PORTAL_MAIL_OFF;
const F = W.fns(BUILD);
require(path.join(FN, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
let PSF = null; try { PSF = require(path.join(FN, 'photo-share.js')); } catch (e) { PSF = null; }
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/* ── the world (made up) ── */
const NAME1 = 'Jamie Testmore', NAME2 = 'Robin Fakely';
const BAD = /testmore|fakely/i;
const OWNER_E = at('owner', 'grayco-cs.com');
const PM = Object.keys(W.H.ACCOUNTS).find(e => W.H.ACCOUNTS[e].id === 'u-pm');
const CUST1 = at('jamie.t', 'cust-demo.test'), CUST2 = at('robin.f', 'cust-demo.test');
const SUB_E = at('office', 'toproof.test'), SUB2_E = at('bids', 'gutterco.test');
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false }); W.H.cset('customers', []);
{ const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082', 'hex');
  const n = require('crypto').createHash('sha256').update(png).digest('hex') + '.png'; W.STORE.set('crm-files/' + n, png); W.H.storage.set('crm-files/' + n, { body: png, type: 'image/png', at: Date.now() });
  W.H.cset('gc_photos', [{ id: 'pn1', jobId: 'PJN', ref: 'sb:crm-files/' + n, thumbRef: 'sb:crm-files/' + n, tag: 'Before', note: '', by: 'Demo PM', at: new Date(Date.now() - 864e5).toISOString(), shared: true, hash: n.slice(0, 64), source: 'grayco' }]); }
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: OWNER_E, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
W.H.cset('projects', [
  { id: 'PJN', name: NAME1, address: '55 Mockingbird Ln, Faketown, TN 38000', clientEmail: CUST1, clientPhone: '901-555-0177', status: 'active', stage: 'Active', pm: 'Demo PM', created: '2026-12-01',
    scope: 'Tear off and re-roof. ' + NAME1 + ' asks for a call before the crew comes.',
    subs: [{ id: 'rA', subId: 'vRoof', name: 'Top Roof Co', trade: 'Roofing', status: 'Awarded', addedBy: 'Demo PM', addedDate: '2026-12-10', award: { from: 'bid', at: '2026-12-10T15:00:00Z', by: 'Demo PM' } }] },
  { id: 'PJC', name: 'Demo Clinic', isCommercial: true, client: 'Demo Clinic', address: '9 Sample Way, Faketown, TN', status: 'active', pm: 'Demo PM', created: '2026-12-01', subs: [] }]);
W.H.cset('leads', [{ id: 'L1', name: NAME2, address: '8 Pretend Pl', city: 'Mocktown', email: CUST2, phone: '901-555-0188', status: 'New', created: '2026-12-12' }]);
W.H.cset('vendors', [
  { id: 'vRoof', name: 'Top Roof Co', email: SUB_E, phone: '901-555-0123', trade: 'Roofing', isSub: true, w9: true, coi: true, status: 'Active' },
  { id: 'vGut', name: 'Gutter Co', email: SUB2_E, phone: '901-555-0124', trade: 'Roofing', isSub: true, w9: true, coi: true, status: 'Active' }]);
W.H.cset('subs', []);
DB.gc_staff.push({ email: OWNER_E, name: 'Demo Owner', role: 'admin', active: true }, { email: PM, name: 'Demo PM', role: 'staff', active: true });
putRow('users', 'st_owner', { id: 'st_owner', email: OWNER_E, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_owner', email: OWNER_E });
TOK['tk-owner'] = OWNER_E; ACC[OWNER_E] = { pw: 'x', id: 'auth-owner' }; TOK['tok-pm'] = PM;
const acct = (id, email, company, trades, crmSubId) => { putRow('users', id, { id, role: 'sub', approved: true, email, name: company + ' Person', company, trades, crmSubId, phone: '901-555-0123', authUserId: 'auth-' + id }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'x', id: 'auth-' + id }; };
acct('u_roof', SUB_E, 'Top Roof Co', ['Roofing'], 'vRoof');
acct('u_gut', SUB2_E, 'Gutter Co', ['Roofing'], 'vGut');
const fresh = () => { try { F.sp._bidnocust && F.sp._bidnocust.fresh(); } catch (e) {} try { F.sp._photoshare && F.sp._photoshare.fresh(); } catch (e) {} };
const sp = async (tok, body) => { fresh(); const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.7.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b, raw: r.body || '' }; };
const BI = require(path.join(FN, 'bid-inbox.js'));
const hub = async (who, body) => { fresh(); const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, who);
  try { const o = await F.hub.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify(body) }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BI._test.staffAuth = ra; } };
const OWNER = { email: OWNER_E, name: 'Demo Owner', admin: true, role: 'admin' };

/* ═══ post the jobs from the CRM (🏗 Bid portal) ═══ */
let r = await hub(OWNER, { op: 'postjob', title: NAME1, address: '55 Mockingbird Ln, Faketown, TN 38000', visibility: 'private', trades: ['Roofing'], due: DAY(9), scope: 'Tear off and re-roof the house.', pid: 'PJN', projectName: NAME1, details: { projectType: 'residential' } });
const J1 = r.j && r.j.jobId;
r = await hub(OWNER, { op: 'postjob', title: NAME2, address: '8 Pretend Pl, Mocktown, TN', visibility: 'private', trades: ['Roofing'], due: DAY(9), scope: 'Replace the gutters.', leadId: 'L1', projectName: NAME2, details: { projectType: 'residential' } });
const J2 = r.j && r.j.jobId;
r = await hub(OWNER, { op: 'postjob', title: 'Demo Clinic', address: '9 Sample Way, Faketown, TN', visibility: 'private', trades: ['Roofing'], due: DAY(9), scope: 'Re-roof the clinic.', pid: 'PJC', projectName: 'Demo Clinic', details: { projectType: 'commercial' } });
const J3 = r.j && r.j.jobId;
ok('0 three bid jobs posted from the CRM (a job named after the customer, a lead named after the customer, a commercial clinic)', !!J1 && !!J2 && !!J3, { J1, J2, J3 });

/* ═══ D. the invites ═══ */
const m0 = MAIL.length, s0 = SMS.length;
r = await hub(OWNER, { op: 'invite', jobId: J1, emails: [SUB_E] });
await hub(OWNER, { op: 'invite', jobId: J2, emails: [SUB_E] });
await hub(OWNER, { op: 'invite', jobId: J3, emails: [SUB_E] });
const inv = MAIL.slice(m0).filter(m => [].concat(m.to || []).some(e => /toproof\.test$/.test(e)));
ok('D1 the CRM 🏗 Bid portal invites reach the sub (one e-mail per job)', inv.length >= 2, MAIL.slice(m0).map(m => [m.to, m.subject]));
ok('D2 …and no invite e-mail (subject or body) names the customer', inv.length > 0 && inv.every(m => !BAD.test(String(m.subject) + String(m.html) + String(m.text || ''))), inv.map(m => m.subject));
ok('D3 the invite for the "' + NAME1 + '" job names it by its street (55 Mockingbird Ln)', inv.some(m => /55 Mockingbird Ln/.test(String(m.subject) + String(m.html))), inv.map(m => m.subject));
const m1 = MAIL.length;
r = await sp('tk-owner', { action: 'invite-send', jobId: J1, emails: [SUB2_E], as: 'sub' });
const inv2 = MAIL.slice(m1).filter(m => [].concat(m.to || []).some(e => /gutterco\.test$/.test(e)));
ok('D4 the bid site\'s ✉ Invite subs e-mail to another sub: sent, no customer name', r.code === 200 && inv2.length >= 1 && inv2.every(m => !BAD.test(String(m.subject) + String(m.html) + String(m.text || ''))), { code: r.code, b: r.b, subj: inv2.map(m => m.subject) });
const smsAll = SMS.slice(s0);
ok('D5 any invite text that went out carries no customer name', smsAll.every(x => !BAD.test(x.body)), smsAll);

/* ═══ A / B. the sub's bid-site lists ═══ */
r = await sp('tk-u_roof', { action: 'load', keys: ['jobs'] });
const jobs = (r.b.data && r.b.data.jobs) || [], j1 = jobs.find(j => j.id === J1), j2 = jobs.find(j => j.id === J2), j3 = jobs.find(j => j.id === J3);
ok('A1 the sub\'s bid-site job list has the job named after the customer…', r.code === 200 && !!j1, { code: r.code, ids: jobs.map(j => j.id) });
ok('A2 …and nowhere in the answer is the customer\'s name (title, CRM job name, scope, notes)', !BAD.test(r.raw), (r.raw.match(/.{60}(testmore|fakely).{60}/i) || [])[0]);
ok('A3 the title is the street, city ("55 Mockingbird Ln, Faketown")', !!j1 && /^55 Mockingbird Ln, Faketown/.test(String(j1.title)), j1 && j1.title);
ok('A4 the CRM link fields (crmProjectName / crmProjectId / crmLeadId) never reach a sub', !!j1 && !('crmProjectName' in j1) && !('crmProjectId' in j1) && !!j2 && !('crmLeadId' in j2), j1 && Object.keys(j1).filter(k => /^crm/.test(k)));
ok('B1 the job from the lead named after the customer: the street, city ("8 Pretend Pl, Mocktown")', !!j2 && /^8 Pretend Pl/.test(String(j2.title)) && !BAD.test(JSON.stringify(j2)), j2 && j2.title);
ok('G1 the commercial job keeps its project name ("Demo Clinic")', !!j3 && j3.title === 'Demo Clinic', j3 && j3.title);

/* ═══ C. 🧰 My jobs (the CRM job awarded to the sub) + my-work's other lists ═══ */
r = await sp('tk-u_roof', { action: 'my-work' });
const mj = (r.b.jobs || []).filter(j => j && j.pid === 'PJN');
ok('C1 my-work: the awarded CRM job is in the sub\'s 🧰 My jobs', r.code === 200 && mj.length >= 1, { code: r.code, jobs: (r.b.jobs || []).map(j => [j.pid, j.job]) });
ok('C2 …named by its street, never the customer ("' + NAME1 + '")', mj.length >= 1 && mj.every(j => !BAD.test(JSON.stringify(j)) && /55 Mockingbird Ln/.test(String(j.job))), mj.map(j => j.job));
ok('C3 nowhere in my-work (jobs, invites, bids, agreements, invoices) is the customer\'s name', !BAD.test(r.raw), (r.raw.match(/.{60}(testmore|fakely).{60}/i) || [])[0]);

/* ═══ E. texts / staff-only mail while the bid side runs ═══ */
if (F.sp._bidnocust) {
  const s1 = SMS.length, mm = MAIL.length;
  const tw = (to, body) => globalThis.fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ To: to, From: '+19015550100', Body: body }).toString() });
  fresh();
  await F.sp._bidnocust.run(async () => {
    await tw('+19015550123', 'GrayCo: new bid job ' + NAME1 + ' — due Friday. bids.grayco-cs.com');
    await tw('+19015550177', 'GrayCo: ' + NAME1 + ', your roof starts Monday.');
    await globalThis.fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'x', to: [OWNER_E], subject: 'New bid on ' + NAME1, html: '<p>' + NAME1 + '</p>' }) });
  });
  const t = SMS.slice(s1), m = MAIL.slice(mm);
  ok('E1 a text to a sub: the customer\'s name → the street, city', t.length === 2 && !BAD.test(t[0].body) && /55 Mockingbird Ln/.test(t[0].body), t);
  ok('E2 the same kind of text to the customer\'s own phone is left alone; a GrayCo-only e-mail too', t.length === 2 && BAD.test(t[1].body) && m.length === 1 && BAD.test(m[0].subject), { t, m: m.map(x => x.subject) });
} else { ok('E1 a text to a sub: the customer\'s name → the street, city', false, 'no guard'); ok('E2 the customer\'s own text / GrayCo-only mail left alone', false, 'no guard'); }

/* ═══ F. the 📱 share-link page ═══ */
if (PSF) {
  const ev = (method, o) => ({ httpMethod: method, headers: Object.assign({ origin: 'https://app.local', 'x-nf-client-connection-ip': '10.8.0.' + Math.floor(Math.random() * 200) }, o.headers || {}), queryStringParameters: o.q || {}, body: o.body ? JSON.stringify(o.body) : '' });
  const call = async (m, o) => { const x = await PSF.handler(ev(m, o)); let j = {}; try { j = JSON.parse(x.body); } catch (e) {} return { code: x.statusCode, j, body: x.body || '' }; };
  try { PSF._core && PSF._core._reset && PSF._core._reset(); } catch (e) {}
  const mk = await call('POST', { headers: { authorization: 'Bearer tok-pm' }, body: { action: 'create', jobId: 'PJN', photoIds: ['pn1'], notes: ['scope'] } });
  const tok = String(mk.j.url || '').split('/ps/')[1] || '';
  const pg = tok ? await call('GET', { q: { t: tok } }) : { body: '' }, js = tok ? await call('GET', { q: { t: tok, f: 'json' } }) : { body: '' };
  ok('F1 a PM makes a share link for the job named after the customer', mk.code === 200 && !!tok, { code: mk.code, j: mk.j });
  ok('F2 the link page (HTML and JSON) never names the customer; it shows the street, city', !!tok && !BAD.test(pg.body) && !BAD.test(js.body) && /55 Mockingbird Ln, Faketown/.test(pg.body), (pg.body.match(/<h1[^>]*>.{0,120}/) || [])[0]);
} else { ok('F1 a PM makes a share link', false, 'no photo-share.js'); ok('F2 the link page never names the customer', false, 'no photo-share.js'); }

/* ═══ G. staff still see the real name ═══ */
r = await sp('tk-owner', { action: 'load', keys: ['jobs'] });
const sj = ((r.b.data && r.b.data.jobs) || []).find(j => j.id === J1);
ok('G2 GrayCo staff on the bid site still see the CRM job\'s real name ("' + NAME1 + '")', !!sj && sj.title === NAME1, sj && sj.title);

const pass = R.filter(Boolean).length;
console.log('\nBIDNOCUST ' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
