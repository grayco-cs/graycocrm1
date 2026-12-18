// test_ASSIGNNOTE_fn.mjs [worktree] — patch ASSIGNNOTE (owner 12/10: "when we get assigned to jobs we get notified in crm and text if during
// work hours"). Offline: the REAL netlify functions (bid-hub.js, subportal.js) on qaa_world's in-memory Supabase, the real smsalert /
// staffquiet / route; Twilio answered here (recorded, never sent). Made-up people, numbers and jobs; roles only.
//   A. 📢 Put on the bid portal names a PM → ONE 🔔 notice (job, role, bid due, link) + ONE text in work hours; the poster hears nothing
//   B. the same post again / a bid-site re-save of the same job → nothing new (idempotent)
//   C. 📝 Details names an estimator at 6:30 PM (an employee) → the 🔔 notice; the new-lead text waits for 7 AM (patch ASSIGNTEXT)
//   D. an Owner-tier person assigned at 8 PM → texted; at 9:30 PM → the notice, the text held for 7 AM
//   E. a self-assignment → no notice, no text; a sub's address in the contacts → nothing
//   F. the bid site's own job form (an Owner picks the estimator) → notice + text; the Owner's ✅ PM approval → notice + text
//   G. Saturday → notice + text (staffDirect: 6 PM / 9 PM → 7 AM, no weekend rule); ⚙ "In the CRM only" → the notice only
//   H. CRM jobs (the 10-minute run): the first run takes note; a PM changed → notice + text, once; a PM who set himself → nothing
//   I. CRM lead: the 🔔 notice only (ASGTEXT keeps the text)
// Usage: node tools/tests/test_ASSIGNNOTE_fn.mjs [worktree]
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
W.install();
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-asg', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'SMS_ALERTS_OFF'].forEach(k => delete process.env[k]);
const SMS = [];
const base = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url));
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init && init.body))); return { ok: true, status: 201, headers: { get: () => 'application/json' }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; }
  return base(url, init); };
const F = W.fns(BUILD), SPH = F.sp._hub;
const AUTO = require(path.join(FN, '_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const SA = require(path.join(FN, '_lib/smsalert.js')), SQ = require(path.join(FN, '_lib/staffquiet.js')), JA = require(path.join(FN, '_lib/jobassign.js')), RT = require(path.join(FN, '_lib/route.js'));
/* TEXTDIET (owner 12/16): a bid-portal job assignment defaults to 🔔 now (tools/tests/test_TEXTDIET_fn.mjs); this test is about the
   assignment text itself (once, quiet hours, who), so an admin has set "A lead / job assigned to you" to Text (an explicit choice wins) */
{ const ST = require(path.join(FN, '_lib/stafftext.js')); ST.settings = async () => ST.clean({ modes: { a_assigned: 'text' }, chosen: { a_assigned: true }, dv: ST.DEFV }); }
let T = Date.parse('2026-12-10T10:00:00-06:00');   /* a Thursday, 10 AM Central */
const clock = () => T; SA._D.now = clock; SQ.D.now = clock; JA._D.now = clock;
/* patch ADMINPOST: an Owner's 📢 post also tells the estimator(s) (test_ADMINPOST_fn.mjs covers that) — its texts are off here so the counts
   below stay about assignments only (its 🔔 notices have their own source, 'admin-post') */
{ const AP = require(path.join(FN, '_lib/adminpost.js')); AP._D.now = clock; AP._D.textsOn = async () => false; }
const CT = (d, hm) => Date.parse('2026-12-' + d + 'T' + hm + ':00-06:00');
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.4.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const hub = async (tok, body, qs) => { const r = await F.hub.handler(Object.assign({ httpMethod: body ? 'POST' : 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, queryStringParameters: qs || {} }, body ? { body: JSON.stringify(body) } : {})); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const fresh = () => { try { SPH.bsfCacheClear(); SPH.poCacheClear(); } catch (e) {} };

/* ════ the world (made up) ════ */
const OWN = 'owner@grayco-cs.com', OWN2 = 'owner2@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com', PM2 = 'pm2@grayco-cs.com', OFF = 'office@grayco-cs.com', SUB = 'bob@roofsub.test';
const CELL = { [OWN]: '9015553001', [OWN2]: '9015553002', [EST]: '9015553003', [PM]: '9015553004', [PM2]: '9015553005', [OFF]: '9015553006' };
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
W.H.resetCloud(); ['subs', 'vendors', 'schedule', 'estimates', 'projectDocs', 'gc_job_messages'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true, phone: CELL[OWN] }, { id: 'u6', name: 'Demo Owner Two', email: OWN2, role: 'Admin', payType: 'owner', active: true, phone: CELL[OWN2] },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true, phone: CELL[EST] }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, phone: CELL[PM] },
  { id: 'u4', name: 'Demo PM Two', email: PM2, role: 'Project Manager', active: true, phone: CELL[PM2] }, { id: 'u5', name: 'Demo Office', email: OFF, role: 'Office', active: true, phone: CELL[OFF] }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: OWN2, name: 'Demo Owner Two', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true },
  { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: PM2, name: 'Demo PM Two', role: 'pm', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true });
[[OWN, 'Demo Owner'], [OWN2, 'Demo Owner Two'], [EST, 'Demo Estimator'], [PM, 'Demo PM'], [PM2, 'Demo PM Two'], [OFF, 'Demo Office']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
W.H.cset('leads', []); W.H.cset('projects', []);
const OT = tokOf(OWN), ET = tokOf(EST);
const P = v => typeof v === 'string' ? JSON.parse(v) : v;
const msgs = () => (P(W.H.cget('gc_job_messages')) || []).filter(m => m && m.source === 'job-assign');
const to = e => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(CELL[e]));
const held = async e => { let v = null; try { v = P(await SA._D.kvGet(SA.SKEY)); } catch (er) { v = null; } const h = (v || {}).held || {}; return (h[e] || []).length; };
const forE = e => msgs().filter(m => (m.notify || []).some(n => n.e === e));

(async () => {
  console.log('A. 📢 Put on the bid portal with a PM');
  let r = await hub(OT, { op: 'postjob', title: 'Demo Aspen Clinic', address: '10 Demo Aspen Way', due: '2026-12-18', dueTime: '14:00', visibility: 'private', trades: ['Roofing'], pmEmail: PM, pmName: 'Demo PM' });
  const J1 = r.j.jobId;
  ok('A0 the job is posted', r.code === 200 && !!J1, r);
  let m = forE(PM);
  ok('A1 ONE 🔔 notice to the PM: the job, "Project Manager", the bid due date, a link to open it, by whom', m.length === 1 && /Project Manager/.test(m[0].text) && /Demo Aspen Clinic/.test(m[0].text) && /bid due Fri 12\/18\/2026 2:00 PM/.test(m[0].text) && m[0].text.indexOf('?open=' + J1) > 0 && /Demo Owner/.test(m[0].text) && m[0].pid === 'bidjob:' + J1, msgs());
  /* BEFORE→AFTER (PMTEXTONLY, owner 12/18): "new lead assigned to you — You're the PM — <job> — bid due … — open: <link>" → the ONE
     assignment text "GrayCo: <first> assigned you a lead: <job> · <phone | no phone number yet> · Bid portal: <link>" (role / due are in the CRM) */
  ok('A2 ONE text to the PM\'s cell in work hours — the assignment text (who, job, phone, link)', to(PM).length === 1 && /^GrayCo: Demo assigned you a lead: Demo Aspen Clinic · no phone number yet · Bid portal: https:\/\/bids\.grayco-cs\.com\/\?open=\S+$/.test(to(PM)[0].Body) && to(PM)[0].Body.length <= 300, SMS);
  ok('A3 the Owner who posted it gets nothing; nobody else is texted', !forE(OWN).length && SMS.length === 1, { m: msgs().length, SMS });

  console.log('B. saved again — nothing new');
  r = await hub(OT, { op: 'postjob', jobId: J1, title: 'Demo Aspen Clinic', due: '2026-12-18', visibility: 'private', trades: ['Roofing'], pmEmail: PM, pmName: 'Demo PM' });
  fresh(); const j1 = rowData('jobs/' + J1);
  const r2 = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, j1)], del: [] });
  ok('B1 the same post again and a bid-site re-save of the same job → no second notice, no second text', r.code === 200 && r2.code === 200 && forE(PM).length === 1 && SMS.length === 1, { r: r.code, r2: r2.code, m: msgs().length, n: SMS.length });

  console.log('C. 📝 Details names an estimator at 6:30 PM (an employee)');
  T = CT(10, '18:30');
  r = await hub(OT, { op: 'details', jobId: J1, contacts: { estName: 'Demo Estimator', estEmail: EST, estPhone: '' } });
  ok('C1 the estimator gets the 🔔 notice ("Estimator")', r.code === 200 && forE(EST).length === 1 && /you are the Estimator/.test(forE(EST)[0].text), { r, m: msgs() });
  { const h = await held(EST); ok('C2 … NO text at 6:30 PM; the new-lead text is held for 7 AM (patch ASSIGNTEXT)', !to(EST).length && h === 1, { SMS, held: h }); }
  T = CT(11, '07:30'); try { await SA.flushHeld(); } catch (e) {}
  ok('C3 … sent at 7:30 AM the next day, as the assignment text (BEFORE→AFTER PMTEXTONLY: was "You\'re the estimator …")', to(EST).length === 1 && /^GrayCo: Demo assigned you a lead: Demo Aspen Clinic · /.test(to(EST)[0].Body), to(EST));
  r = await hub(OT, { op: 'details', jobId: J1, contacts: { estName: 'Demo Estimator', estEmail: EST, estPhone: '' } });
  ok('C4 the same contacts saved again → nothing', forE(EST).length === 1 && to(EST).length === 1, msgs().length);

  console.log('D. an Owner-tier person: 8 PM → texted; 9:30 PM → the notice only');
  T = CT(10, '20:00');
  r = await hub(OT, { op: 'postjob', title: 'Demo Birch Depot', address: '20 Demo Birch Rd', due: '2026-12-19', visibility: 'private', trades: ['Framing'], pmEmail: OWN2, pmName: 'Demo Owner Two' });
  const J2 = r.j.jobId;
  ok('D1 an Owner assigned at 8 PM → the notice + a text (Owners until 9 PM)', r.code === 200 && forE(OWN2).length === 1 && to(OWN2).length === 1, { r: r.code, m: forE(OWN2), SMS });
  T = CT(10, '21:30');
  r = await hub(OT, { op: 'details', jobId: J2, contacts: { pmName: 'Demo Owner Two', pmEmail: OWN2, estName: 'Demo Owner Two', estEmail: OWN2 } });
  ok('D2 the same Owner made the estimator at 9:30 PM → the notice, no text now, held for 7 AM (patch ASSIGNTEXT)', forE(OWN2).length === 2 && to(OWN2).length === 1 && (await held(OWN2)) === 1, { m: forE(OWN2).map(x => x.text), n: to(OWN2).length, h: held(OWN2) });

  console.log('E. self-assignment; never a sub');
  T = CT(11, '10:00'); const n0 = msgs().length, s0 = SMS.length;
  r = await hub(ET, { op: 'postjob', title: 'Demo Cedar Annex', address: '30 Demo Cedar Ln', due: '2026-12-20', visibility: 'private', trades: ['Roofing'] });
  const J3 = r.j.jobId;
  r = await hub(ET, { op: 'details', jobId: J3, contacts: { estName: 'Demo Estimator', estEmail: EST } });
  ok('E1 the estimator names himself → no notice, no text', !!J3 && r.code === 200 && msgs().length === n0 && SMS.length === s0, { r, m: msgs().slice(n0) });
  r = await hub(OT, { op: 'details', jobId: J3, contacts: { estName: 'Bob Roofsub', estEmail: SUB } });
  ok('E2 a sub\'s address in the contacts → nothing (staff only, never a sub / customer)', msgs().length === n0 && SMS.length === s0 && !SMS.some(x => /roofsub/.test(JSON.stringify(x))), msgs().slice(n0));

  console.log('F. the bid site\'s job form; the Owner\'s PM approval');
  fresh(); let j3 = rowData('jobs/' + J3);
  r = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, j3, { estimatorId: SID(PM2) })], del: [] });
  ok('F1 an Owner picks the estimator on the bid site → that person: notice + text', r.code === 200 && forE(PM2).length === 1 && /Estimator/.test(forE(PM2)[0].text) && to(PM2).length === 1, { r, m: forE(PM2), SMS: to(PM2) });
  fresh(); j3 = rowData('jobs/' + J3);
  r = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, j3)], del: [] });
  ok('F2 the bid site saves it again → nothing', forE(PM2).length === 1 && to(PM2).length === 1, forE(PM2).length);
  fresh(); j3 = rowData('jobs/' + J3); putRow('jobs', J3, Object.assign({}, j3, { pmPending: { id: SID(PM2), name: 'Demo PM Two', by: EST, byName: 'Demo Estimator', at: new Date(T).toISOString(), via: 'bid-site' } }));   /* an estimator's pick waits (BSFILL) */
  r = await hub(OT, { op: 'pmpick', jobId: J3, act: 'other', pm: { name: 'Demo PM', email: PM } });
  ok('F3 the Owner sets the PM (👤 Pick another) → the PM: notice + text', r.code === 200 && forE(PM).length === 2 && to(PM).length === 2 && /Demo Cedar Annex/.test(forE(PM)[1].text), { r, m: forE(PM).map(x => x.text) });

  console.log('G. Saturday; ⚙ In the CRM only');
  T = CT(12, '10:00');   /* Saturday */
  r = await hub(OT, { op: 'details', jobId: J3, contacts: { pmName: 'Demo PM', pmEmail: PM, estName: 'Demo Office', estEmail: OFF } });
  ok('G1 Saturday 10 AM → the notice + the new-lead text (no weekend rule — owner: 6 PM / 9 PM → 7 AM)', forE(OFF).length === 1 && to(OFF).length === 1 && /You're the estimator/.test(to(OFF)[0].Body), { m: forE(OFF), SMS: to(OFF) });
  T = CT(14, '10:00');   /* Monday */
  await RT.save({ targets: { job_assigned: 'crm' } }, OWN); RT._reset();
  r = await hub(OT, { op: 'details', jobId: J2, contacts: { pmName: 'Demo Owner Two', pmEmail: OWN2, estName: 'Demo PM Two', estEmail: PM2 } });
  ok('G2 ⚙ "In the CRM only" → the notice, no text', forE(PM2).length === 2 && to(PM2).length === 1, { m: forE(PM2).length, SMS: to(PM2).length });
  await RT.save({ targets: {} }, OWN); RT._reset();

  console.log('H. CRM jobs (the 10-minute run)');
  W.H.cset('projects', [{ id: 'P1', name: 'Demo Dogwood Hall', pm: 'Demo PM', status: 'Bidding', bidDue: '2026-12-22' }, { id: 'P2', name: 'Demo Elm Shop', pm: 'Demo PM Two', status: 'Active' }]);
  const s1 = SMS.length, m1 = msgs().length;
  let w = await JA.sweepCrm();
  ok('H1 the first run takes note only (the PMs already on jobs are not told)', w.first === true && SMS.length === s1 && msgs().length === m1, w);
  W.H.cset('projects', [{ id: 'P1', name: 'Demo Dogwood Hall', pm: 'Demo Owner Two', status: 'Bidding', bidDue: '2026-12-22', assignLog: [{ field: 'pm', from: 'Demo PM', to: 'Demo Owner Two', by: 'Demo Owner', at: new Date(T).toISOString() }] }, { id: 'P2', name: 'Demo Elm Shop', pm: 'Demo PM Two', estimator: 'Demo Estimator', status: 'Active' }]);
  w = await JA.sweepCrm();
  const own2 = forE(OWN2).filter(x => x.pid === 'P1'), est2 = forE(EST).filter(x => x.pid === 'P2');
  /* patch PMTEXTFIX: an estimator added to an OLD job with no assignLog entry and no createdAt (a backfill / name that now resolves) stays silent */
  ok('H2 a CRM job\'s PM changed → the new PM: notice (job, role, bid due, #job link) + text; an estimator added to an old job with no assignLog / createdAt → silent', own2.length === 1 && /Project Manager on the job “Demo Dogwood Hall”/.test(own2[0].text) && /bid due Tue 12\/22\/2026/.test(own2[0].text) && /#job=P1/.test(own2[0].text) && /assigned by Demo Owner/.test(own2[0].text)
    && est2.length === 0 && to(OWN2).length === 2 && to(EST).length === 1 /* only C3's 7 AM new-lead text (patch ASSIGNTEXT) */ && w.quiet >= 1, { w, own2, est2 });
  W.H.cset('projects', [{ id: 'P1', name: 'Demo Dogwood Hall', pm: 'Demo Owner Two', estimator: 'Demo Estimator', status: 'Bidding', bidDue: '2026-12-22', assignLog: [{ field: 'pm', from: 'Demo PM', to: 'Demo Owner Two', by: 'Demo Owner', at: new Date(T).toISOString() }, { field: 'estimator', to: 'Demo Estimator', by: 'Demo Owner', at: new Date(T - 10 * 60 * 1000).toISOString() }] }, { id: 'P2', name: 'Demo Elm Shop', pm: 'Demo PM Two', estimator: 'Demo Estimator', status: 'Active' }]);
  w = await JA.sweepCrm();
  { const e1 = forE(EST).filter(x => x.pid === 'P1');
    ok('H2b an estimator added with a person-made assignLog entry 10 min ago → ONE notice + text; the PM is not told again', e1.length === 1 && /Estimator on the job “Demo Dogwood Hall”/.test(e1[0].text) && to(EST).length === 2 && forE(OWN2).filter(x => x.pid === 'P1').length === 1 && to(OWN2).length === 2, { w, e1 }); }
  w = await JA.sweepCrm();
  ok('H3 the next run → nothing again', forE(OWN2).filter(x => x.pid === 'P1').length === 1 && to(OWN2).length === 2, w);
  W.H.cset('projects', [{ id: 'P1', name: 'Demo Dogwood Hall', pm: 'Demo PM', status: 'Bidding', assignLog: [{ field: 'pm', to: 'Demo PM', by: 'Demo PM', at: new Date(T).toISOString() }] }, { id: 'P2', name: 'Demo Elm Shop', pm: 'Demo PM Two', estimator: 'Demo Estimator', status: 'Active' }]);
  const pmN = forE(PM).length, pmS = to(PM).length;
  w = await JA.sweepCrm();
  ok('H4 a PM who put himself on the job → no notice, no text', forE(PM).length === pmN && to(PM).length === pmS, w);

  console.log('I. a CRM lead: the 🔔 notice only (ASGTEXT texts it)');
  const s2 = SMS.length;
  w = await JA.leadNotice({ id: 'L9', name: 'Demo Fir Lofts', estimator: 'Demo PM Two', estimatorEmail: PM2, bidDue: '2026-12-23 10:00' }, PM2, { by: OWN, byName: 'Demo Owner' });
  const ln = forE(PM2).filter(x => x.pid === 'L9');
  ok('I1 the lead\'s estimator: the 🔔 notice (lead, Estimator, due, link) and no second text', ln.length === 1 && /Estimator on the lead “Demo Fir Lofts”/.test(ln[0].text) && /#leads&lead=L9/.test(ln[0].text) && SMS.length === s2, { w, ln });
  w = await JA.leadNotice({ id: 'L9', name: 'Demo Fir Lofts', estimator: 'Demo PM Two', estimatorEmail: PM2 }, PM2, { by: OWN });
  ok('I2 reported again → nothing', forE(PM2).filter(x => x.pid === 'L9').length === 1, w);

  console.log('Z. the texts are staff only');
  const staffCells = Object.values(CELL);
  ok('Z1 every text went to a staff cell, from the alerts number', SMS.every(x => staffCells.some(c => String(x.To).endsWith(c)) && x.From === '+19015550099'), SMS.map(x => [x.To, x.From]));
  const pass = R.filter(Boolean).length;
  console.log(`\nASSIGNNOTE_fn ${pass}/${R.length} passed`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
