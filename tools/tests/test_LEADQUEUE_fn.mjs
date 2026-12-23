// test_LEADQUEUE_fn.mjs — patch LEADQUEUE (owner 12/16): "we cant miss leads … if i miss it assign to office … unassigned leads stay in
// que for anyone, tell the pms there is a lead unclaimed" + "lead qualifying text … don't send a text to a pm or admin with their lead
// qualifying reply". Pure unit test: the ladder clock (business hours), the plan (office → 🙋 Unclaimed leads, what stops it), the claim
// race (never two people), the sweep's bells / To-Do, the qualify-answer routing, the 📱 admin-handoff channel, and the new-lead texts.
// Node only; everything is mocked (in-memory stores, Twilio recorded, never sent). Made-up people, numbers and links. No live data.
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-leadqueue', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

/* ── a made-up Supabase + Twilio (the smsalert / textlead parts) ── */
const KV = new Map(), SMS = [];
const EM = { ann: 'ann.owner@grayco-cs.com', ben: 'ben.owner@grayco-cs.com', olive: 'olive@grayco-cs.com', pat: 'pat@grayco-cs.com', paula: 'paula@grayco-cs.com', al: 'al@grayco-cs.com', eddie: 'eddie@grayco-cs.com' };
const STAFF = { [EM.ann]: ['admin', 'Ann Owner'], [EM.ben]: ['admin', 'Ben Owner'], [EM.olive]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.paula]: ['Project Manager', 'Paula Park'], [EM.al]: ['Assistant Project Manager', 'Al Apm'], [EM.eddie]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const row = x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] }); return J(200, e ? (STAFF[e] ? [row(e)] : []) : Object.keys(STAFF).map(row)); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { KV.set(body.key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') return J(200, { id: 'm1' });
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const Q = require(path.join(SRC, '_lib/leadqueue.js'));
const LO = require(path.join(SRC, '_lib/lead-origin.js'));
const TL = require(path.join(SRC, '_lib/textlead.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const LI = require(path.join(SRC, '_lib/leadinfo.js'));
let T = Date.now(); SA._D.now = () => T;

const H = 3600e3, iso = ms => new Date(ms).toISOString();
/* December = CST (UTC−6). Wed 12/16/2026 10:00 AM Central = 16:00Z */
const WED10 = Date.parse('2026-12-16T16:00:00Z'), WED17 = Date.parse('2026-12-16T23:00:00Z'), FRI17 = Date.parse('2026-12-18T23:00:00Z'), SAT9 = Date.parse('2026-12-19T15:00:00Z');
const PP = { users: [
  { name: 'Ann Owner', email: EM.ann, role: 'Admin', active: true }, { name: 'Ben Owner', email: EM.ben, role: 'Admin', active: true },
  { name: 'Olive Office', email: EM.olive, role: 'Office', active: true },
  { name: 'Pat Miller', email: EM.pat, role: 'Project Manager', active: true }, { name: 'Paula Park', email: EM.paula, role: 'Project Manager', active: true },
  { name: 'Al Apm', email: EM.al, role: 'Assistant Project Manager', active: true }, { name: 'Eddie Est', email: EM.eddie, role: 'Estimator', active: true },
  { name: 'Gone Guy', email: 'gone@grayco-cs.com', role: 'Project Manager', active: false }], staff: [] };
const web = (id, at, x) => Object.assign({ id, title: 'Roof leak', source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'new', receivedAt: iso(at), city: 'Bartlett', state: 'TN',
  contact: { name: 'Sam Sample', phone: '9015550101' }, leadExtra: { service: 'Roof repair' } }, x || {});
const lsa = (id, at) => ({ id, title: 'Google LSA call', source: 'Google LSA', status: 'new', receivedAt: iso(at), contact: { name: 'Cus Tomer', phone: '(901) 555-7001' },
  leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(at), receivedAt: iso(at), lsaJob: 'Roofing — roof repair', lsaCallOutcome: 'missed', lsaLink: 'https://ads.example.test/lsa/DEMO' } });
const ADM = Q.adminsOf(PP);
const ids = l => l.map(x => (x.it || x).id).sort();

/* a compare-and-set store that yields between read and write (so two callers really race) */
function casStore(init){
  let val = JSON.parse(JSON.stringify(init)), ver = 0, writes = 0;
  return {
    get: async () => JSON.parse(JSON.stringify(val)),
    cas: async (key, fn) => { for (let i = 0; i < 8; i++) { const v0 = ver, copy = JSON.parse(JSON.stringify(val)); await new Promise(r => setTimeout(r, 5)); const out = fn(copy); if (out === undefined) return { ok: true, unchanged: true }; if (ver !== v0) continue; val = out; ver++; writes++; return { ok: true }; } return { ok: false }; },
    val: () => val, writes: () => writes };
}
function depsFor(st, o){
  const rec = { bells: [], todos: [], done: [] };
  const d = Object.assign({ kvGet: st.get, kvCas: st.cas, cfgGet: async () => null, now: () => T, crmLeads: [], people: async () => PP,
    bell: async (to, b) => { rec.bells.push(Object.assign({ to: to.slice() }, b)); return { added: to.slice() }; },
    officeTodo: async (id, title, body, o2) => { rec.todos.push({ id, title, body, o: o2 }); return { id }; },
    tasksDone: async (list, why) => { rec.done.push({ list, why }); return true; }, isOn: async () => true }, o || {});
  return { d, rec };
}

(async () => {
  console.log('1. the clock: business hours 7 AM – 6 PM Central, Monday – Friday');
  ok(Q.addBiz(WED10, 2) === Date.parse('2026-12-16T18:00:00Z'), 'Wed 10 AM + 2 business h = Wed noon');
  ok(Q.addBiz(WED17, 2) === Date.parse('2026-12-17T14:00:00Z'), 'Wed 5 PM + 2 business h = Thu 8 AM (the evening does not count)');
  ok(Q.addBiz(FRI17, 2) === Date.parse('2026-12-21T14:00:00Z'), 'Fri 5 PM + 2 business h = Mon 8 AM (the weekend does not count)');
  ok(Q.addBiz(SAT9, 2) === Date.parse('2026-12-21T15:00:00Z'), 'Sat 9 AM + 2 business h = Mon 9 AM');
  ok(Q.bizMs(SAT9, SAT9 + 24 * H) === 0, 'no business time on a weekend');
  ok(Q.addBiz(WED10, 6) === Date.parse('2026-12-16T22:00:00Z') && Q.addBiz(WED17, 6) === Date.parse('2026-12-17T18:00:00Z'), 'Wed 10 AM + 6 business h (2 + 4) = Wed 4 PM; Wed 5 PM + 6 = Thu noon');
  const c0 = Q.cleanCfg({}), c1 = Q.cleanCfg({ officeH: '1.3', queueH: 99 });
  ok(c0.officeH === 2 && c0.queueH === 4, 'the owner’s defaults: 2 business h to the office, then 4 more to 🙋 Unclaimed', c0);
  ok(c1.officeH === 1.25 && c1.queueH === 4, 'an admin’s times are rounded to a quarter hour; a wild value falls back', c1);
  const L1 = web('LI-1', WED10);
  /* BEFORE→AFTER (PMTEXTONLY, owner 12/18: "a lead that goes unassigned for 48 hours … becomes a lead in the CRM for anyone to pickup"):
     the queue opened at 2 + 4 business h → it opens 48 clock hours after the lead came in */
  ok(Q.stageOf(L1, WED10 + 1.9 * H) === 'new' && Q.stageOf(L1, WED10 + 2 * H) === 'office' && Q.stageOf(L1, WED10 + 47.9 * H) === 'office' && Q.stageOf(L1, WED10 + 48 * H) === 'queue', 'stage: new → office at 2 h → queue at 48 h (PMTEXTONLY)');

  console.log('2. who: by ROLE, never by name');
  ok(ADM.map(a => a.email).sort().join() === [EM.ann, EM.ben].sort().join(), 'admins = the Admin role', ADM);
  ok(Q.officeOf(PP).join() === EM.olive, 'office = the Office role', Q.officeOf(PP));
  const aud = Q.audienceOf(PP).sort();
  ok(aud.join() === EM.eddie, 'the queue’s people = the estimators only (PMOWNWORK, owner 12/22: PMs get leads only from an admin or the office)', aud);
  ok(Q.takeKind(Q.personOf(PP, EM.al)) === 'pm' && Q.takeKind(Q.personOf(PP, EM.eddie)) === 'estimator' && !Q.takeKind(Q.personOf(PP, EM.olive)) && !Q.takeKind(Q.personOf(PP, EM.ann)), 'APM takes as PM, an estimator as estimator; office / admin do not take');

  console.log('3. the plan: office at 2 business h, the queue 4 later; what stops it');
  const items = [web('LI-1', WED10), web('LI-2', WED10, { pm: 'Pat Miller' }), web('LI-3', WED10), web('LI-4', WED10), lsa('LI-5', WED10), web('LI-6', WED10 - 30 * 864e5), web('LI-7', WED10, { status: 'dead' })];
  const crm = [{ id: 'LEADIN-3', inboxId: 'LI-3', pm: 'Paula Park' },
    { id: 'LEADIN-4', inboxId: 'LI-4', activity: [{ type: 'call', at: iso(WED10 + 30 * 60e3), by: 'Ben Owner' }] },
    { id: 'LEADIN-6', inboxId: 'LI-6', activity: [{ type: 'note', at: iso(WED10 - 29 * 864e5), by: 'Ann Owner' }] }];
  let p = Q.plan(items, crm, WED10 + 1.5 * H, {}, ADM);
  ok(!p.office.length && !p.queue.length, '1.5 h: nothing yet', p);
  ok(ids(p.work).join() === 'LI-4' && p.work[0].who.email === EM.ben, 'an admin logged a call within the 2 h → that admin is working it (assigned to him)', p.work);
  p = Q.plan(items, crm, WED10 + 2 * H, {}, ADM);
  ok(ids(p.office).join() === 'LI-1,LI-5', '2 h: the unassigned website lead and the LSA lead go to the office', ids(p.office));
  ok(!ids(p.office).includes('LI-2') && !ids(p.office).includes('LI-3'), 'assigned in the Lead Inbox or on the CRM lead → no ladder');
  ok(!ids(p.office).includes('LI-6') && !ids(p.work).includes('LI-6'), 'a month-old lead from before the ladder is left alone (no backlog burst, no surprise assignment)');
  ok(!ids(p.office).includes('LI-7'), 'a dead lead is not chased');
  const after = items.map(x => (x.id === 'LI-1' || x.id === 'LI-5') ? Object.assign({}, x, { lq: { officeAt: iso(WED10 + 2 * H) } }) : x);
  p = Q.plan(after, crm, WED10 + 3 * H, {}, ADM);
  ok(!p.office.length && !p.queue.length, 'once the office was told it is not told again', p);
  /* BEFORE→AFTER (PMTEXTONLY): Wed 4 PM (2 + 4 business h) → 48 h (Fri 10 AM) */
  ok(!Q.plan(after, crm, Date.parse('2026-12-16T22:00:00Z'), {}, ADM).queue.length && !Q.plan(after, crm, WED10 + 47.9 * H, {}, ADM).queue.length, 'Wed 4 PM and 47.9 h: not yet in the queue');
  p = Q.plan(after, crm, WED10 + 48 * H, {}, ADM);
  ok(ids(p.queue).join() === 'LI-1', '48 h later: the website lead goes to 🙋 Unclaimed leads', ids(p.queue));
  ok(!ids(p.queue).includes('LI-5'), 'a Google LSA lead nobody marked 👍 / 👎 waits for the mark before the queue');
  const both = Q.plan([web('LI-9', WED10)], [], WED10 + 49 * H, {}, ADM);   /* BEFORE→AFTER (PMTEXTONLY): Thu 9 AM → 49 h */
  ok(ids(both.office).join() === 'LI-9' && ids(both.queue).join() === 'LI-9', 'a sweep that first sees it late does both steps');
  const wk = Q.plan([web('LI-8', WED10)], [{ id: 'LEADIN-8', inboxId: 'LI-8', lqWorking: { name: 'Ann Owner', email: EM.ann, at: iso(WED10 + H) } }], WED10 + 3 * H, {}, ADM);
  ok(ids(wk.work).join() === 'LI-8' && wk.work[0].who.email === EM.ann && !wk.office.length, '"🙋 I’m qualifying this" → assigned to that admin, no office step', wk);
  const pmNote = Q.plan([web('LI-8', WED10)], [{ id: 'LEADIN-8', inboxId: 'LI-8', activity: [{ type: 'note', at: iso(WED10 + H), by: 'Pat Miller' }] }], WED10 + 2 * H, {}, ADM);
  ok(!pmNote.work.length && ids(pmNote.office).join() === 'LI-8', 'a note by a PM (not an admin) does not stop the ladder', pmNote);
  const cl = Q.plan([web('LI-1', WED10, { pm: 'Pat Miller', lq: { queuedAt: iso(WED10) } })], [], WED10 + 9 * H, {}, ADM);
  ok(ids(cl.close).join() === 'LI-1', 'assigned while in the queue → it leaves the queue (closed out, the To-Do done)', cl);
  const old = web('LI-10', WED10 - 20 * 864e5, { lq: { officeAt: iso(WED10 - 20 * 864e5), queuedAt: iso(WED10 - 19 * 864e5) } });
  ok(Q.queueOf([old], []).length === 1, 'an unclaimed lead stays in the queue (never dropped by age)');

  console.log('4. the sweep: one 🔔 + one To-Do for the office, then a 🔔 to every PM / APM / estimator');
  T = WED10 + 2 * H;
  const st = casStore([web('LI-1', WED10), web('LI-4', WED10)]);
  let { d, rec } = depsFor(st, { crmLeads: [{ id: 'LEADIN-4', inboxId: 'LI-4', activity: [{ type: 'text', at: iso(WED10 + 20 * 60e3), by: 'Ann Owner' }] }] });
  let r = await Q.sweep(d);
  ok(r.office.length === 1 && rec.bells.length === 1 && rec.bells[0].to.join() === EM.olive && /Lead not assigned yet — please assign: Sam Sample/.test(rec.bells[0].title), 'the office: a 🔔 "Lead not assigned yet — please assign"', { r, b: rec.bells });
  ok(rec.todos.length === 1 && rec.todos[0].id === 'LQOFF_LI-1' && rec.todos[0].o.office && /2 business hours/.test(rec.todos[0].body) && /#leads&lead=LEADIN-1/.test(rec.todos[0].o.link), 'one office To-Do with a link to the lead', rec.todos);
  const v4 = st.val().find(x => x.id === 'LI-4');
  ok(v4.pm === 'Ann Owner' && v4.pmEmail === EM.ann && v4.leadOrigin === 'grayco' && v4.hold.state === 'auto', 'the lead an admin texted is assigned to that admin (a GrayCo lead)', v4);
  rec.bells.length = 0; rec.todos.length = 0;
  T = WED10 + 3 * H; r = await Q.sweep(d);
  ok(!rec.bells.length && !rec.todos.length, 'the next sweep: nothing again', { r, b: rec.bells });
  T = Date.parse('2026-12-17T14:00:00Z'); r = await Q.sweep(d);
  ok(!rec.bells.filter(b => /^lq:queue:/.test(b.key)).length, 'PMTEXTONLY: Thu 8 AM (2 + 4 business h, under 48 h) → not open to everyone yet', rec.bells);
  T = WED10 + 48 * H + 60e3; r = await Q.sweep(d);   /* BEFORE→AFTER (PMTEXTONLY): the queue 🔔 at 2 + 4 business h → at 48 h */
  const qb = rec.bells.filter(b => /^lq:queue:/.test(b.key));
  ok(qb.length === 1 && qb[0].to.slice().sort().join() === aud.join(), '48 h: one 🔔 to the estimators, none to a PM / APM', rec.bells);
  ok(qb[0] && /New unclaimed lead open to everyone: Sam Sample/.test(qb[0].title)   /* BEFORE→AFTER (PMTEXTONLY): "🙋 A lead is unclaimed — take it if you're interested" */ && /Bartlett, TN/.test(qb[0].body) && /Roof repair/.test(qb[0].body) && /Website/.test(qb[0].body) && qb[0].link === '#lq=LEADIN-1', 'the 🔔 shows the lead: name, area, job type, source, and opens it', qb[0]);
  ok(!rec.bells.some(b => b.to.includes(EM.olive) || b.to.includes(EM.ann)), 'the office and admins are not in the queue 🔔');
  ok(!SMS.length, 'bells only — never a text');
  const off = depsFor(casStore([web('LI-1', WED10)]), { isOn: async () => false });
  ok((await Q.sweep(off.d)).off === true && !off.rec.bells.length, '⚡ Lead ladder switched off → nothing');

  console.log('5. the claim race: 🙋 Take this lead pressed twice at once → one gets it (PMOWNWORK, owner 12/22: an estimator; a PM / APM is refused)');
  const raceSt = casStore([web('LI-1', WED10, { type: 'Commercial', title: 'Sample office remodel', origin: 'email', source: 'BuildingConnected', websiteLead: false, lq: { officeAt: iso(WED10 + 2 * H), queuedAt: iso(WED10 + 6 * H) } })]);
  const rd = depsFor(raceSt).d;
  const pmTry = await Q.take(rd, 'LEADIN-1', EM.pat), apmTry = await Q.take(rd, 'LEADIN-1', EM.al);
  ok(!pmTry.ok && pmTry.code === 403 && !apmTry.ok && apmTry.code === 403 && !raceSt.val()[0].pm, 'a PM / an APM cannot take a lead', { pmTry, apmTry });
  const [ra, rb] = await Promise.all([Q.take(rd, 'LEADIN-1', EM.eddie), Q.take(rd, 'LEADIN-1', EM.eddie)]);
  const wins = [ra, rb].filter(x => x.ok), lost = [ra, rb].filter(x => !x.ok);
  ok(wins.length === 1 && lost.length === 1, 'exactly one wins', [ra, rb]);
  ok(lost[0] && lost[0].taken && /Already taken/.test(lost[0].error) && lost[0].code === 409, 'the other is told it is taken and who has it', lost[0]);
  const won = raceSt.val()[0];
  ok(won.estimator === wins[0].to && won.leadOrigin === 'grayco' && /Took it from Unclaimed leads/.test(won.assignedBy) && won.lq.doneAt, 'the lead is the winner’s — still a GrayCo lead', won);
  ok(Q.queueOf(raceSt.val(), []).length === 0, 'it left the queue');
  const third = await Q.take(rd, 'LEADIN-1', EM.eddie);
  ok(!third.ok && third.taken, 'a later press: taken');
  const offTake = await Q.take(rd, 'LEADIN-1', EM.olive);
  ok(!offTake.ok && offTake.code === 403, 'the office cannot take from the queue (it assigns)', offTake);
  const estSt = casStore([web('LI-2', WED10, { lq: { queuedAt: iso(WED10) } })]);
  const et = await Q.take(depsFor(estSt).d, 'LI-2', EM.eddie);
  ok(!et.ok && /commercial/i.test(et.error || '') && !estSt.val()[0].estimator, 'NOAUTO2: an estimator cannot take a residential lead (Estimator only does commercial)', et);
  const estSt2 = casStore([web('LI-2b', WED10, { type: 'Commercial', title: 'Sample office remodel', origin: 'email', source: 'BuildingConnected', websiteLead: false, lq: { queuedAt: iso(WED10) } })]);
  const et2 = await Q.take(depsFor(estSt2).d, 'LI-2b', EM.eddie);
  ok(et2.ok && estSt2.val()[0].estimator === 'Eddie Est' && !estSt2.val()[0].pm, 'an estimator takes a commercial lead as the estimator', estSt2.val()[0]);
  const notQ = casStore([web('LI-3', WED10)]);
  const nq = await Q.take(depsFor(notQ).d, 'LI-3', EM.eddie);
  ok(!nq.ok && /not in 🙋 Unclaimed/.test(nq.error), 'a lead not in the queue cannot be grabbed', nq);
  const crmTaken = Q.claimIn([web('LI-4', WED10, { lq: { queuedAt: iso(WED10) } })], 'LI-4', { name: 'Pat Miller', email: EM.pat }, 'pm', T, [{ id: 'LEADIN-4', inboxId: 'LI-4', pm: 'Paula Park' }]);
  ok(!crmTaken.ok && crmTaken.taken === 'Paula Park', 'assigned on the CRM lead meanwhile → taken', crmTaken);

  console.log('6. an admin: 🙋 I’m qualifying this / 👤 Send to a PM / Office to assign');
  const gSt = casStore([web('LI-1', WED10), web('LI-2', WED10)]);
  const g = depsFor(gSt);
  const gw = await Q.give(g.d, 'LEADIN-1', EM.ann, null, Q.WORK_HOW);
  ok(gw.ok && gSt.val()[0].pm === 'Ann Owner' && gSt.val()[0].adminHandoff, 'I’m qualifying this → the admin has it', gSt.val()[0]);
  const gs = await Q.give(g.d, 'LI-2', EM.ben, { name: 'Al Apm', email: EM.al }, '👤 Sent by an admin');
  ok(gs.ok && gSt.val()[1].pm === 'Al Apm' && gSt.val()[1].leadOrigin === 'grayco', 'Send to a PM → that person, a GrayCo lead', gSt.val()[1]);
  ok(g.rec.done.some(x => x.list.includes('LQOFF_LI-2')), 'the office To-Do (if any) is closed');
  T = WED10 + 7 * H; const pl = Q.plan(gSt.val(), [], T, {}, ADM);
  ok(!pl.office.length && !pl.queue.length, 'the ladder stopped for both', pl);
  const gx = await Q.give(g.d, 'LI-2', EM.pat, { name: 'Pat Miller', email: EM.pat });
  ok(!gx.ok && gx.code === 403, 'a PM cannot send leads from here', gx);
  const oSt = casStore([web('LI-3', WED10)]), od = depsFor(oSt);
  const ot = await Q.toOffice(od.d, 'LI-3', EM.ann);
  ok(ot.ok && od.rec.bells.length === 1 && od.rec.todos.length === 1 && oSt.val()[0].lq.officeAt, 'Office to assign → the office 🔔 + To-Do now', od.rec);
  const vw = await Q.view(depsFor(casStore([web('LI-1', WED10, { lq: { queuedAt: iso(WED10) } })])).d, EM.pat);
  ok(vw.items.length === 0 && !vw.canTake && !vw.admin, 'the list a PM gets: nothing, no Take (PMOWNWORK, owner 12/22)', vw);
  const vo = await Q.view(depsFor(casStore([])).d, EM.olive);
  ok(!vo.canTake, 'the office sees it but does not take');

  console.log('7. qualify answers: on the lead only — no staff text');
  const lc = { leadId: 'LI-1', stage: 'asked', at: iso(WED10), name: 'Sam Sample', code: 'K7Q2' };
  ok(Q.isQualifyReply(lc, { now: WED10 + H }), 'a reply an hour after the qualify text = a qualify answer');
  ok(!Q.isQualifyReply(lc, { now: WED10 + 80 * H }), 'after 72 h it is a normal text');
  ok(!Q.isQualifyReply(lc, { now: WED10 + H, urgent: true }), 'an emergency still goes the emergency way');
  ok(!Q.isQualifyReply(lc, { now: WED10 + 2 * H, lastOut: { at: iso(WED10 + H), email: EM.pat } }), 'a person on staff texted them since → a conversation, not a qualify answer');
  ok(Q.isQualifyReply(Object.assign({}, lc, { stage: 'web' }), { now: WED10 + H }) && !Q.isQualifyReply(Object.assign({}, lc, { stage: 'pm' }), { now: WED10 + H }), 'website ask too; not once a PM has it');
  ok(SA.isQualifyReply(lc, { now: WED10 + H }) === true, 'smsalert uses the same rule');
  const line = TL._logLine ? TL._logLine({ at: iso(WED10 + H), dir: 'in', text: 'Yes, roof leak in the kitchen', qual: true }) : null;
  const it = { id: 'LI-1', notes: [] };
  const logged = (TL._addLog || TL.addLog) ? (TL._addLog || TL.addLog)(it, { id: 'SMx', at: iso(WED10 + H), dir: 'in', who: 'qualifying answer', text: 'Yes, roof leak in the kitchen', qual: true }) : null;
  const n0 = String((it.notes || [])[0] || line || '');
  ok(/Qualifying answer \(customer text\): Yes, roof leak/.test(n0) && /^📝/.test(n0), 'it lands in 📝 Notes & activity as "Qualifying answer"', { n0, logged, keys: Object.keys(TL) });
  SMS.length = 0; KV.clear(); setKv('users', PP.users);
  const it2 = await SA.inboundText({ ph: '9015550101', body: 'Yes', who: {}, qual: true });
  ok(it2 && /qualify answer/.test(it2.skipped) && !SMS.length, 'inboundText: a qualify answer texts nobody (PM or admin)', it2);

  console.log('8. 📱 Owner / admin sent it to me — a GrayCo lead');
  ok(LO.CHANNELS[0][0] === 'admin_handoff' && /Owner \/ admin sent it to me/.test(LO.CHANNELS[0][2]) && LO.LOCK_CH.admin_handoff, 'first in the list, and locked GrayCo');
  const pmA = { name: 'Pat Miller', email: EM.pat, kind: 'pm' }, admA = { name: 'Ann Owner', email: EM.ann, kind: 'admin' }, offA = { name: 'Olive Office', email: EM.olive, kind: 'office' };
  const c1r = LO.atCreate({ id: 'L-a', name: 'Lou Lead', pm: 'Pat Miller' }, pmA, { channel: 'admin_handoff', handoffBy: 'Ann Owner', own: true, reason: 'my neighbor' }, { now: WED10 });
  ok(c1r.lead.intakeChannel === 'admin_handoff' && c1r.lead.leadOrigin === 'grayco' && c1r.refused && /GrayCo lead/.test(c1r.refused), 'a PM picking it cannot also mark it his own', c1r);
  ok(c1r.lead.handoffBy && c1r.lead.handoffBy.name === 'Ann Owner' && LO.trailOf(c1r.lead).some(e => /Ann Owner sent it to Pat Miller/.test(e.text)), 'which admin is recorded', c1r.lead);
  ok(/owner \/ admin sent it/.test(LO.lockReason(c1r.lead)), 'the lock reason says so');
  const c2r = LO.atCreate({ id: 'L-b', name: 'Dee Direct' }, admA, { route: 'direct', to: 'Pat Miller' }, { now: WED10 });
  ok(c2r.lead.intakeChannel === 'admin_handoff' && c2r.lead.pm === 'Pat Miller' && c2r.lead.adminHandoff && c2r.lead.leadOrigin === 'grayco', 'an admin’s "Send straight to" a PM = 📱 admin handoff, assigned, GrayCo', c2r.lead);
  const c3r = LO.atCreate({ id: 'L-c', name: 'Ola Office' }, offA, { route: 'admin' }, { now: WED10 });
  ok(c3r.lead.officeIntake && c3r.lead.officeIntake.state === 'pending' && c3r.lead.intakeChannel === 'office_call', 'the office’s ☎️ New lead: "Send to admin for approval" stays the default', c3r.lead);
  const c4r = LO.atCreate({ id: 'L-d', name: 'Ada' }, admA, { route: 'admin' }, { now: WED10 });
  ok(c4r.lead.officeIntake && c4r.lead.officeIntake.state === 'pending', 'an admin can use the same routing');
  const own = LO.atCreate({ id: 'L-e', name: 'Nei Bor', pm: 'Pat Miller' }, pmA, { channel: 'pm_own', reason: 'my neighbor' }, { now: WED10 });
  ok(LO.ownState(own.lead) === 'pending', 'a PM’s own lead still waits for an admin (Lead check unchanged, no automatic status change)', own.lead.pmOwn);

  console.log('9. the new-lead texts to admins: name, phone, job, source, a link to the lead');
  KV.clear(); SMS.length = 0; T = WED10;
  setKv('users', [{ id: 'u-ann', name: 'Ann Owner', email: EM.ann, role: 'Admin', cell: '9015552001', active: true }, { id: 'u-ben', name: 'Ben Owner', email: EM.ben, role: 'Admin', cell: '9015552002', active: true },
    { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: '9015552003', active: true }]);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_office_tasks', []);
  const L9 = lsa('LI-91', WED10); setKv('gc_lead_inbox', [L9]);
  await SA.leads([L9], { [L9.id]: L9 }, () => false);
  /* ASGTEXT (owner 12/22): a new Google lead texts nobody until it is given to someone; the admins get the 🔔 with the same facts */
  ok(!SMS.length, 'a new Google lead texts no admin (the person it is assigned to is texted)', SMS.map(x => x.Body));
  const bl = (getKv('gc_staff_bell') || []).filter(b => /LI-91/.test(String(b.key) + String(b.link)));
  const t9 = String((bl[0] || {}).title || '') + ' ' + String((bl[0] || {}).body || '');
  ok(/Cus Tomer/.test(t9) && /\(901\) 555-7001/.test(t9) && /Roofing — roof repair/.test(t9) && /Google LSA/i.test(t9), 'the LSA 🔔: name, phone, job type and source', t9);
  ok(bl.length >= 2 && bl.every(b => /#leads&lead=LI-91/.test(b.link)), 'the admins’ 🔔 opens the lead', bl);
  KV.set('gc_staff_bell', { value: [], updated_at: iso(T) }); SMS.length = 0;
  const W9 = web('LI-92', WED10); setKv('gc_lead_inbox', [W9]);
  await SA.leads([W9], { [W9.id]: W9 }, () => false);
  const wb = (getKv('gc_staff_bell') || []).filter(b => /LI-92/.test(String(b.key) + String(b.link)));
  const wt = wb.map(b => b.title + ' ' + (b.body || '')).join(' ');
  ok(wb.length && /Sam Sample/.test(wt) && /555.?0101/.test(wt) && /#leads&lead=LI-92|LEADIN-92/.test(wb.map(b => b.link).join(' ')), 'the website lead’s admin 🔔: name, phone, link', wb);

  console.log((fail ? 'FAILED ' : '') + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
