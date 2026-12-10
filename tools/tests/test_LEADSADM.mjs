// test_LEADSADM.mjs [worktree] — patch LEADSADM (owner 12/9: "All leads go through admin and they assign them from the lead text or
// CRM." Admin = Owner 1 / Owner 2, by role). Made-up people, numbers and leads; nothing is sent or written anywhere (Supabase REST: an
// in-memory gc_kv; Twilio / Resend: recorded). A stubbed clock (Central time, December = UTC-6).
//   A. the rules (_lib/leadsadm.js): the suggestion shape, the titles, the assign choices, the reply parser; the CRM page carries the
//      file word for word; the patch is idempotent
//   B. every intake leaves a new lead UNASSIGNED with a suggestion: the website form, a partner-API lead, a referral, Google LSA,
//      a storm / insurance lead, a bid (seat / spread / two estimators), the past-customer offers and the event sign-up (by their code),
//      claims@; a 🚨 emergency still runs its call chain, the on-call person is only suggested; nobody gets "assigned to you"
//   C. the Owners' new-lead text offers "Assign: reply <code> + number — 1 = <title initial> (suggested), …" (a bid: the estimators);
//      the Owner's reply "<code> 2" assigns it (the Lead Inbox, gc_lsa_decisions for the CRM) and fires "assigned to you"; "GOOD <code> 1"
//      works for a Google LSA lead; a PM's "<code> 2" does nothing; a wrong number saves nothing
//   D. 5 PM (AUTOASG: 24 h after it came in, then 5 PM that work day): an unassigned commercial lead / bid → the lead estimator; one an Owner assigned before 5 PM is left as is; a residential
//      lead stays unassigned (no default PM); several estimators and no seat → nobody
//   E. the speed-to-lead "not assigned" nudge is a CRM To-Do for the Owners (no text)
//   F. the CRM page (offline harness; GC_NO_BROWSER=1 skips): the Leads list shows "Unassigned — Assign ▾" to an Owner, the picker
//      puts the suggestion first (⭐, highlighted) without applying it, Assign saves it and reports it with manual: true (the server
//      texts "assigned to you"); the office assigns too; an estimator's PM pick on a job → "PM pending approval", the Owners' Approvals
//      card "<Estimator> wants <PM> as PM on <job>" → ✅ Approve sets the PM / ✕ Deny with a reason tells the estimator (CRM only)
// Usage: node tools/tests/test_LEADSADM.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-leadsadm', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1', CLAIM_LEAD_ALERTS: '0' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'SPAM2_FILE_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', paul: 'paul@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com', est2: 'erin@grayco-cs.com', oc: 'otto@grayco-cs.com' };
let STAFF = {};
const STAFF1 = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.paul]: ['Project Manager', 'Paul Quinn'], [EM.est]: ['Estimator', 'Eddie Est'], [EM.oc]: ['Project Manager', 'Otto Call'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const row = x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] }); return J(200, Object.keys(STAFF).map(row)); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });   /* the real defaults (lead_auto_assign ON, no customer texts) */
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const LA = require(path.join(SRC, '_lib/leadsadm.js'));
const LH = require(path.join(SRC, '_lib/lead-hold.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
const WI = require(path.join(SRC, 'website-intake.js'));
const ESTR = require(path.join(SRC, '_lib/estimator.js'));
let T = Date.parse('2026-12-08T20:00:00Z');   /* Tue 2:00 PM Central */
const clock = () => T;
SA._D.now = clock; BI._now = clock;

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005', PAUL = '9015552006', EST2 = '9015552007', OC = '9015552008';
const U = {
  ann: { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true, createdAt: '2019-01-01T12:00:00Z' },
  ben: { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true, createdAt: '2020-06-01T12:00:00Z' },
  off: { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  pat: { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', title: 'Senior Roofing PM', cell: PAT, active: true, createdAt: '2022-01-01T12:00:00Z' },
  paul: { id: 'u-paul', name: 'Paul Quinn', email: EM.paul, role: 'Project Manager', cell: PAUL, active: true },
  oc: { id: 'u-oc', name: 'Otto Call', email: EM.oc, role: 'Project Manager', cell: OC, active: true },
  est: { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', cell: EST, active: true },
  est2: { id: 'u-est2', name: 'Erin Estes', email: EM.est2, role: 'Estimator', cell: EST2, active: true } };
let USERS = [];
function world(two){
  KV.clear(); SMS.length = 0; MAIL.length = 0; ESTR._reset && ESTR._reset();
  STAFF = Object.assign({}, STAFF1, two ? { [EM.est2]: ['Estimator', 'Erin Estes'] } : {});
  USERS = [U.ann, U.ben, U.off, U.pat, U.paul, U.oc, U.est].concat(two ? [U.est2] : []);
  setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []);
  setKv('gc_team_settings', { leadRoles: { roofingMgr: { email: EM.pat, name: 'Pat Miller' } } });
}
const iso = ms => new Date(ms).toISOString();
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const item = id => (getKv('gc_lead_inbox') || []).find(x => x.id === id);
const asgYou = () => SMS.filter(x => /assigned to you|lead for you|sent to you/i.test(x.Body));
const unassigned = (x, sugEmail) => !!x && !x.pm && !x.pmEmail && !x.estimator && !x.estimatorEmail && !x.apm && x.hold && x.hold.state === 'held' && (!sugEmail || x.hold.email === sugEmail);
const sugOnly = h => !!h && h.state === 'held' && h.adminOnly === true && !h.until && !h.autoEst;
let sid = 0; const reply = (ph, body) => SA.staffInbound(ph, body, 'SMLA' + (++sid));
const lead = (id, o) => Object.assign({ id, title: 'Website lead — Cus Tomer', source: 'Website (grayco-cs.com)', origin: 'website', type: 'residential', status: 'new', receivedAt: iso(T),
  scope: 'Need a new roof, shingles blowing off', contact: { name: 'Cus Tomer', phone: '(901) 555-7001' }, leadExtra: { websiteLead: true, websiteForm: 'Free estimate', said: { message: 'Need a new roof, shingles blowing off' } } }, o || {});
const bid = (id, o) => Object.assign({ id, title: 'Clinic interior renovation', source: 'BuildingConnected', origin: 'watch', type: 'Commercial', leadKind: 'Commercial', bidRole: 'prime', status: 'new', receivedAt: iso(T),
  owner: 'Sample Health', city: 'Bartlett', state: 'TN', bidDue: '2026-12-20T14:00', scope: 'Interior renovation of a clinic', contact: {} }, o || {});
async function add(it){ const l = getKv('gc_lead_inbox') || []; l.push(it); setKv('gc_lead_inbox', l); return BI._lib.routeLead(it.id); }

(async () => {
  console.log('A. the rules (_lib/leadsadm.js) + the CRM copy');
  world();
  {
    const h = LA.suggestion({ field: 'pm', name: 'Pat Miller', email: 'PAT@grayco-cs.com', label: 'Senior Roofing PM', k: 'roofing' }, T, 'roofing lead');
    ok(sugOnly(h) && h.email === EM.pat && h.field === 'pm' && h.name === 'Pat Miller', 'a suggestion: hold "held", adminOnly, no deadline (the clock never releases it)', h);
    ok(!LH.isDue(Object.assign({ hold: h }), T + 400 * 864e5) && LH.dueItems([{ id: 'x', hold: h }], [], T + 400 * 864e5).assign.length === 0, 'lead-hold never finds a suggestion due (a year later)');
    const e = LA.estHold({ name: 'Eddie Est', email: EM.est, label: 'Senior Estimator' }, T, 'bid', LH.holdUntil(T));
    ok(LA.autoOk(e) && e.field === 'estimator' && e.adminOnly === false && e.until && !LA.autoOk(h), 'the one exception: the lead-estimator hold has the 5 PM deadline; a PM suggestion never does', e);
    ok(LA.plan({ id: 'L', pm: 'Pat Miller' }, { name: 'X' }, {}, true) === null && LA.plan({ id: 'L', hold: e }, null, {}, false) === undefined && JSON.stringify(LA.plan({ id: 'L', hold: h }, null, {}, false)) === '{"r":null}',
      'the CRM routing pass: an assigned lead → null; the lead-estimator hold → its own 5 PM release; a suggestion → never assigned');
    const p = LA.plan({ id: 'L2' }, { field: 'pm', name: 'Pat Miller', email: EM.pat, label: 'Senior Roofing PM', k: 'roofing' }, {}, true);
    ok(p && p.r === null && sugOnly(p.hold), 'the CRM routing pass on a fresh lead: { r: null, hold: suggestion } — no person', p);
    const m = LA.menu({ hold: h }, USERS, { field: 'pm', owners: [EM.o1, EM.o2] });
    ok(m.length >= 3 && m[0].sug && m[0].t === 'Sr Roof PM P' && m.every(x => !/Ann|Ben|Olive|Eddie/.test(x.name)), 'the PM choices: the suggestion first by title + initial; never an Owner, the office or an estimator', m);
    const mt = LA.menuText('K7Q2', m);
    ok(/^ Assign: reply K7Q2 \+ number — 1 = Sr Roof PM P \(suggested\), 2 = PM [A-Z]/.test(mt) && !/Miller|Quinn|Otto/.test(mt), 'the text names titles + first initials only: ' + mt, mt);
    const me = LA.menu({}, USERS.concat([U.est2]), { field: 'estimator', owners: [EM.o1, EM.o2] });
    ok(me.map(x => x.t).join('|') === 'Sr Est E.E|Est E.E' || (me[0].t.indexOf('Sr Est') === 0 && me.length === 2), 'the estimator choices: the Senior Estimator first', me.map(x => x.t));
    ok(JSON.stringify([LA.parseAssign('k7q2 2'), LA.parseAssign('2 K7Q2'), LA.parseAssign('assign K7Q2 #3'), LA.parseAssign('GOOD 2'), LA.parseAssign('1234 2'), LA.parseAssign('K7Q2')]) === JSON.stringify([{ code: 'K7Q2', n: 2 }, { code: 'K7Q2', n: 2 }, { code: 'K7Q2', n: 3 }, { code: 'GOOD', n: 2 }, null, null]),
      'the reply parser: "K7Q2 2", "2 K7Q2", "assign K7Q2 #3" (a code has a letter; "GOOD 2" never matches a real code — codes have no O)');
    ok(!/O/.test(SA._lsaCode('LI-anything')) && !/O/.test(SA._lsaCode('LI-other-1')), 'lead codes never hold an O');
    const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8'), lib = fs.readFileSync(path.join(SRC, '_lib/leadsadm.js'), 'utf8').replace(/\n+$/, '');
    const blk = /<script id="gc-patch-leadsadm">([\s\S]*?)<\/script>/.exec(html);
    ok(blk && blk[1].indexOf('/* ── leadsadm.js (begin) ── */\n' + lib + '\n/* ── leadsadm.js (end) ── */') >= 0 && html.split('__GC_PATCH_LEADSADM__').length === 2, 'the CRM page carries _lib/leadsadm.js word for word (one block, one marker)');
    const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'lsadm-')), f = path.join(tmp, 'index.html'); fs.writeFileSync(f, html);
    const out = execFileSync('python3', [path.join(WT, 'tools/patch_LEADSADM.py'), f]).toString();
    ok(/already patched/.test(out) && fs.readFileSync(f, 'utf8') === html, 'the patch run again → "already patched", nothing changed', out);
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log('B. every intake: unassigned, with a suggestion; nobody is told "assigned to you"');
  world();
  {
    /* the website form (website-intake fileLead → routeLead) */
    const r = await WI._lib.fileLead({ type: 'estimate', name: 'Wes Site', email: 'wes.site@example.com', phone: '9015557101', address: '1 Oak St, Memphis, TN', message: 'Old shingle roof needs replacing' }, { screened: true, customer: null });
    const w = item(r.id);
    ok(r.action === 'added' && unassigned(w, EM.pat) && sugOnly(w.hold) && w.hold.label === 'Senior Roofing PM' && w.leadExtra.unassigned === true, 'website form → unassigned; the Senior Roofing PM is only suggested', w && { pm: w.pm, hold: w.hold, un: w.leadExtra.unassigned });
    /* a partner-API lead (the same fileLead + routeLead) */
    const rp = await WI._lib.fileLead({ type: 'estimate', name: 'Par Tner', email: 'par.tner@example.com', phone: '9015557102', address: '2 Elm St, Memphis, TN', message: 'Need a new roof, quote please' }, { screened: true, customer: null, partner: { code: 'P1', name: 'Agent Amy', type: 'realtor' } });
    ok(unassigned(item(rp.id)) && sugOnly(item(rp.id).hold), 'partner-API lead → unassigned, suggestion only', item(rp.id) && item(rp.id).hold);
    /* a referral from a customer's portal (their PM is suggested) */
    const rr = await WI.fromReferral({ name: 'Ref Erred', email: 'ref@example.com', phone: '9015557103', address: '3 Pine St, Memphis, TN', note: 'Gutters', referrer: 'Happy Client', referrerJob: 'Client reroof', referrerPid: 'P-9', pm: { name: 'Paul Quinn', email: EM.paul } });
    const rf = item(rr.id);
    ok(unassigned(rf, EM.paul) && sugOnly(rf.hold) && rf.hold.label === 'Customer’s PM' && rf.leadExtra.unassigned === true, 'referral → unassigned; the customer\'s PM is only suggested', rf && { pm: rf.pm, hold: rf.hold });
    /* Google LSA (the poller files it in the inbox; routeLead) */
    await add(lead('LI-lsa1', { title: 'Google LSA call', source: 'Google LSA', origin: '', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaJob: 'Roofing', lsaCall: true } }));
    ok(unassigned(item('LI-lsa1'), EM.pat) && sugOnly(item('LI-lsa1').hold), 'Google LSA / CallRail call → unassigned, suggestion only', item('LI-lsa1'));
    /* a storm / insurance lead (no insurance seat) and an insurance lead with a seat */
    setKv('gc_team_settings', { leadRoles: { roofingMgr: { email: EM.pat, name: 'Pat Miller' }, insuranceMgr: { email: EM.paul, name: 'Paul Quinn' } } });
    await add(lead('LI-ins1', { title: 'Storm damage — insurance claim', type: 'insurance', isInsurance: true, claimNumber: 'C-1', leadExtra: { insurance: 'yes', said: { message: 'Tree fell, insurance claim filed' } } }));
    ok(!item('LI-ins1').pm && !item('LI-ins1').estimator && (!item('LI-ins1').hold || sugOnly(item('LI-ins1').hold)), 'insurance lead → unassigned (the insurance seat only suggested)', item('LI-ins1').hold);
    /* a bid: the one Senior Estimator → the 5 PM lead-estimator hold (unassigned until then) */
    const pb = await add(bid('LI-bid1'));
    const b1 = item('LI-bid1');
    ok(unassigned(b1, EM.est) && LA.autoOk(b1.hold) && b1.hold.until === LH.autoDue(b1, T) && b1.hold.until === '2026-12-09T23:00:00.000Z', 'commercial bid (Tue 2 PM) → unassigned; the lead estimator held for Wed 5 PM (AUTOASG: 24 h, then 5 PM; autoEst)', { pb, hold: b1.hold });
    /* the past-customer offers, the event sign-up, claims@: suggested by their code (no person set) */
    const rd = f => fs.readFileSync(path.join(SRC, f), 'utf8');
    const care = rd('_lib/care11.js'), gcp = rd('_lib/gcp.js'), mkt = rd('_lib/mkt2.js'), clm = rd('_lib/claim-lead.js'), alr = rd('_lib/bid-alerts.js');
    ok(/origin: 'website', websiteLead: true, pm: '', hold: pm \? require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(care) && /unassigned: true, suggestedPm/.test(care) && /notifyNew\(\[Object\.assign\(\{\}, rec, \{ pmEmail: ''/.test(care), 'warranty check-up offer → no PM, the original PM suggested, the new-lead alert names nobody');
    ok(/origin: 'website', websiteLead: true, pm: '', hold: pmUser \? require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(gcp) && /notifyNew\(\[Object\.assign\(\{\}, rec, \{ pmEmail: ''/.test(gcp), 'seasonal inspection offer → no PM, the original PM suggested');
    ok(/const pm = s\(ev\.pm\) \? \{ hold: require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(mkt) && /howHeard: 'Event', unassigned: true \}/.test(mkt), 'roof-check event sign-up → no PM, the event PM suggested');
    ok(/Object\.assign\(patch, \{ hold: require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(clm) && !/assignedBy: 'Auto · Insurance claims'/.test(clm) && /unassigned: true, claimNumber/.test(clm), 'claims@ e-mail → no PM, the claims person suggested');
    ok(!/assignedBy: 'Auto/.test(rd('bid-inbox.js').split('\n').filter(l => !/^\s*(\/\*|\*|\/\/)/.test(l) && !/LEADSADM|ON\) return/.test(l)).join('\n').replace(/x\.assignedBy = 'Auto · 5 PM default PM[^\n]*/g, '')) , 'bid-inbox: no "Auto · …" assignment left outside the switched-off default-PM code');
    ok(!/it\.pm = s\(plan\.lead\.name\)/.test(alr) && /label: 'On call', k: 'emergency'/.test(alr), 'emergency: the on-call person is a suggestion in the code too');
    /* a staff member's own lead stays theirs: routeLead never touches a lead with a person */
    await add(lead('LI-own', { pm: 'Paul Quinn', pmEmail: EM.paul, assignedBy: 'Paul Quinn', title: 'My own roof lead' }));
    ok(item('LI-own').pm === 'Paul Quinn' && !item('LI-own').hold, 'a lead a PM made for himself stays his (no suggestion, no change)', item('LI-own'));
    ok(!asgYou().length, 'nobody got "assigned to you" / "lead for you"', asgYou().map(x => x.Body));
  }

  console.log('B2. 🚨 emergency: the call chain still runs; the on-call person is only suggested');
  world(); T = Date.parse('2026-12-08T20:00:00Z');
  {
    setKv('gc_x10_oncall', { on: true, weekends: true, startDate: '2026-01-05', rotation: [{ email: EM.oc, name: 'Otto Call', phone: OC }] });
    const it = lead('LI-em1', { title: 'Burst pipe — water everywhere', emergency: true, contact: { name: 'Em Ergency', phone: '(901) 555-7201' }, leadExtra: { websiteLead: true, said: { message: 'Burst pipe, water everywhere in the kitchen, emergency' } } });
    const l = getKv('gc_lead_inbox'); l.push(it); setKv('gc_lead_inbox', l);
    const A = BI._lib.alertsApi(); await A.loadPeople(USERS);
    const r = await A.notifyNew([it], { source: 'Website' });
    const x = item('LI-em1'), calls = getKv('gc_emerg_calls');
    ok(x && !x.pm && !x.pmEmail && x.hold && x.hold.state === 'held' && x.hold.email === EM.oc && x.hold.label === 'On call' && sugOnly(x.hold), 'the on-call PM is suggested on the lead, not assigned', x && { pm: x.pm, hold: x.hold });
    ok(calls && JSON.stringify(calls).indexOf('LI-em1') >= 0, 'the emergency call chain is registered (emergcall — unchanged)', calls && Object.keys(calls));
    ok(toPh(O1).some(m => /EMERGENCY/.test(m.Body)) && toPh(O2).some(m => /EMERGENCY/.test(m.Body)), 'the 🚨 texts still go out (the Owners)', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 50)]));
    ok(r && r.emergency !== undefined ? JSON.stringify(r.emergency).indexOf(EM.oc) >= 0 : JSON.stringify(r).indexOf(EM.oc) >= 0, 'the on-call PM is still on the 🚨 alert (e-mail / push / call chain)', r);
    ok(!asgYou().length, 'nobody is told "assigned to you"', asgYou().map(m => m.Body));
    const tasks = getKv('gc_office_tasks') || [];
    ok(tasks.some(t => /^EMERG_/.test(t.id)), 'the 🔴 ASAP emergency To-Do is still made', tasks.map(t => t.id));
  }

  console.log('C. the Owners\' text: assign choices; the reply assigns and fires "assigned to you"');
  world(); T = Date.parse('2026-12-08T20:00:00Z');
  let ex = '';
  {
    const it = lead('LI-w1', { contact: { name: 'Pat Customer', phone: '(901) 555-0100' } });
    await add(it);
    const A = BI._lib.alertsApi(); await A.loadPeople(USERS);
    await A.notifyNew([item('LI-w1')], { source: 'Website' });
    const code = SA._lsaCode('LI-w1'), t1 = (toPh(O1)[0] || {}).Body || '';
    ex = t1;
    ok(new RegExp(' Assign: reply ' + code + ' \\+ number — 1 = Sr Roof PM P \\(suggested\\), 2 = PM [A-Z.]+, 3 = PM [A-Z.]+\\.').test(t1) && t1.length <= 480, 'Owner 1\'s text: "Assign: reply ' + code + ' + number — 1 = Sr Roof PM P (suggested), 2 = PM …"', t1);
    ok(toPh(O2).some(m => m.Body.indexOf('Assign: reply ' + code) > 0), 'Owner 2 gets the same choices', toPh(O2).map(m => m.Body));
    ok(!toPh(OFF).some(m => /Assign: reply/.test(m.Body)) && !toPh(PAT).length && !toPh(PAUL).length, 'the office gets no assign text; the suggested PM gets nothing yet', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 60)]));
    /* a PM cannot assign by text */
    SMS.length = 0; await reply(PAT, code + ' 2');
    ok(!item('LI-w1').pm && !toPh(PAUL).length, 'a PM\'s "' + code + ' 2" does nothing', item('LI-w1').pm);
    /* a choice that is not on the list */
    SMS.length = 0; await reply(O1, code + ' 9');
    ok(!item('LI-w1').pm && /has no choice 9/.test((toPh(O1)[0] || {}).Body || '') && /Nothing saved/.test((toPh(O1)[0] || {}).Body || ''), '"' + code + ' 9" → "has no choice 9 … Nothing saved."', toPh(O1).map(m => m.Body));
    /* the Owner's "<code> 2" */
    const second = (/2 = (PM [A-Z.]+)/.exec(t1) || [])[1];
    SMS.length = 0; const rr = await reply(O1, code + ' 2');
    const w = item('LI-w1'), dec = getKv('gc_lsa_decisions') || [];
    const who = w && w.pm, whoEm = w && w.pmEmail, whoPh = whoEm === EM.paul ? PAUL : whoEm === EM.oc ? OC : '';
    ok(w && (w.pm === 'Paul Quinn' || w.pm === 'Otto Call') && w.assignedBy === 'Ann Owner (text)' && w.hold.state === 'approved' && w.assignConfirmed, '"' + code + ' 2" → the lead is ' + second + '\'s (the Lead Inbox: PM, by "Ann Owner (text)", the suggestion closed)', w && { pm: w.pm, by: w.assignedBy, hold: w.hold && w.hold.state, rr });
    ok(dec.some(d => d.id === 'LI-w1' && d.assign && d.field === 'pm' && d.pmEmail === whoEm), 'gc_lsa_decisions row for the CRM page (field pm)', dec);
    ok(whoPh && toPh(whoPh).some(m => /assigned to you|lead [A-Z0-9]{4} for you/i.test(m.Body)), 'ASGTEXT: ' + who + ' gets "assigned to you"', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 80)]));
    ok(toPh(O1).some(m => new RegExp('^GrayCo: ' + code + ' .* assigned to ' + second.replace(/\./g, '\\.') + ' — they are told\\.$').test(m.Body)), 'Owner 1 is told "GrayCo: ' + code + ' … assigned to ' + second + ' — they are told."', toPh(O1).map(m => m.Body));
    ok(!toPh(PAT).length, 'the suggested PM (not picked) gets nothing', toPh(PAT).map(m => m.Body));
    /* the bid: the choices are estimators */
    world(); T = Date.parse('2026-12-08T20:00:00Z');
    await add(bid('LI-b2'));
    const A2 = BI._lib.alertsApi(); await A2.loadPeople(USERS);
    await A2.notifyNew([item('LI-b2')], { source: 'BuildingConnected' });
    const bc = SA._lsaCode('LI-b2'), bt = (toPh(O1).find(m => /PRIME BID/.test(m.Body)) || {}).Body || '';
    ok(new RegExp('Assign: reply ' + bc + ' \\+ number — 1 = Sr Est E \\(suggested\\)\\.').test(bt), 'a prime bid text offers the estimators: "1 = Sr Est E (suggested)"', bt);
    ok(!toPh(EST).some(m => /assigned to you/.test(m.Body)), 'the estimator is not told before an Owner assigns it', toPh(EST).map(m => m.Body));
    SMS.length = 0; await reply(O2, bc + ' 1');
    const b2 = item('LI-b2');
    ok(b2.estimator === 'Eddie Est' && b2.estimatorEmail === EM.est && !b2.pm && b2.hold.state === 'approved', '"' + bc + ' 1" → the bid is the Senior Estimator\'s (estimator field)', b2 && { est: b2.estimator, pm: b2.pm, hold: b2.hold });
    ok(toPh(EST).some(m => /assigned to you/i.test(m.Body)), 'he gets "assigned to you"', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 80)]));
    /* Google LSA: "GOOD <code> 1" marks it good and assigns choice 1 */
    world(); T = Date.parse('2026-12-08T20:00:00Z');
    await add(lead('LI-g1', { title: 'Google LSA call', source: 'Google LSA', origin: '', contact: { name: 'Lisa Caller', phone: '(901) 555-7301' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaJob: 'Roofing', lsaCall: true } }));
    const A3 = BI._lib.alertsApi(); await A3.loadPeople(USERS);
    await A3.notifyNew([item('LI-g1')], { source: 'Google LSA' });
    const gc = SA._lsaCode('LI-g1'), gt = (toPh(O1)[0] || {}).Body || '';
    ok(gt.indexOf('Assign: reply ' + gc + ' + number — 1 = Sr Roof PM P (suggested)') > 0, 'the Google LSA text carries the choices too', gt);
    SMS.length = 0; await reply(O1, 'GOOD ' + gc + ' 1');
    const g1 = item('LI-g1');
    ok(g1 && g1.lsaCheck === 'good' && g1.pm === 'Pat Miller', '"GOOD ' + gc + ' 1" → marked good, the lead is Pat\'s', g1 && { chk: g1.lsaCheck, pm: g1.pm });
    ok(toPh(PAT).some(m => /Google LSA lead [A-Z0-9]{4} for you|assigned to you/.test(m.Body)), 'Pat gets his lead text', toPh(PAT).map(m => m.Body));
  }

  console.log('D. 5 PM: only a commercial lead goes to the lead estimator');
  world(); T = Date.parse('2026-12-08T20:00:00Z');
  {
    await add(bid('LI-c1'));                                   /* nobody assigns it */
    await add(bid('LI-c2', { title: 'Office build-out' }));      /* an Owner assigns it before 5 PM */
    await add(lead('LI-r1', { contact: { name: 'Res Idential', phone: '(901) 555-7401' } }));
    await add(lead('LI-r2', { title: 'Website lead — no roof', leadExtra: { websiteLead: true, said: { message: 'Need a quote for a deck' } } }));
    ok(unassigned(item('LI-c1'), EM.est) && LA.autoOk(item('LI-c1').hold), 'before 5 PM: the commercial bid is unassigned (lead-estimator hold)', item('LI-c1').hold);
    const A = BI._lib.alertsApi(); await A.loadPeople(USERS);
    await A.notifyNew([item('LI-c2')], { source: 'BuildingConnected' });
    const c2c = SA._lsaCode('LI-c2'); await reply(O1, c2c + ' 1');   /* Owner 1 gives it to the Senior Estimator before 5 */
    const before = JSON.stringify(item('LI-c2'));
    T = Date.parse('2026-12-08T23:01:00Z');   /* AUTOASG: Tue 5:01 PM — the old rule's time, now nothing */
    let r00 = await BI._lib.releaseHolds([]);
    ok(!item('LI-c1').estimator && !(r00.assigned || []).length, 'Tue 5:01 PM (the old same-day 5 PM): still unassigned (AUTOASG)', r00);
    T = Date.parse('2026-12-09T22:30:00Z');   /* Wed 4:30 PM */
    let r0 = await BI._lib.releaseHolds([]);
    ok(!item('LI-c1').estimator && !(r0.assigned || []).length, 'Wed 4:30 PM: still unassigned', r0);
    SMS.length = 0; T = Date.parse('2026-12-09T23:01:00Z');   /* Wed 5:01 PM (AUTOASG: 24 h after Tue 2 PM, then 5 PM) */
    const r1 = await BI._lib.releaseHolds([]);
    const c1 = item('LI-c1');
    ok(c1.estimator === 'Eddie Est' && c1.estimatorEmail === EM.est && !c1.pm && c1.hold.state === 'auto', '5:01 PM: the unassigned commercial bid → the lead estimator (never a PM)', { r1, c1: { est: c1.estimator, pm: c1.pm, hold: c1.hold } });
    ok(toPh(EST).length >= 1 && toPh(EST).some(m => /assigned to you|bid/i.test(m.Body)), 'he is told it is his', toPh(EST).map(m => m.Body));
    const c2 = item('LI-c2');
    ok(c2.estimator === 'Eddie Est' && c2.assignedBy === 'Ann Owner (text)' && c2.hold.state === 'approved' && JSON.stringify(c2) === before, 'the bid an Owner assigned before 5 PM is left as is', { by: c2.assignedBy, hold: c2.hold && c2.hold.state });
    const r1i = item('LI-r1'), r2i = item('LI-r2');
    ok(unassigned(r1i, EM.pat) && !r1i.lwSent && !r2i.pm && !r2i.estimator && !r2i.lwSent, 'the residential leads stay unassigned after 5 PM (no suggested PM, no default PM)', { r1: r1i.pm, r2: r2i.pm, h: r1i.hold });
    ok(!toPh(PAT).length && !toPh(O2).some(m => /sent to you|assigned to you/.test(m.Body)), 'no PM / Owner 2 "sent to you" text', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 60)]));
    T = Date.parse('2026-12-10T23:05:00Z'); await BI._lib.releaseHolds([]);
    ok(!item('LI-r1').pm && !item('LI-r2').pm, 'the next day at 5 PM: still nobody', [item('LI-r1').pm, item('LI-r2').pm]);
    /* the CRM's own commercial lead (no inbox item): its 5 PM release is the CRM's; the server only sends the notice */
    const crmL = [{ id: 'L-crm1', name: 'Warehouse reroof', leadKind: 'Commercial', hold: LA.estHold({ name: 'Eddie Est', email: EM.est, label: 'Senior Estimator' }, T - 30 * 3600e3, 'bid', iso(T - 60e3)) },   /* AUTOASG: held 30 h ago → due */
      { id: 'L-crm2', name: 'Kitchen', hold: LA.suggestion({ field: 'pm', name: 'Pat Miller', email: EM.pat, label: 'Senior Roofing PM' }, T - 3600e3, 'x') }];
    const r2 = await BI._lib.releaseHolds(crmL);
    ok(r2.crmOnly === 1 && r2.notified === 1, 'a CRM-only lead: the lead-estimator hold is released (its notice), the PM suggestion is never due', r2);
    /* several estimators and no seat → nobody at 5 PM */
    world(true); T = Date.parse('2026-12-08T20:00:00Z');
    await add(bid('LI-c3'));
    const c3 = item('LI-c3');
    ok(!c3.estimator && !c3.pm && (!c3.hold || !LA.autoOk(c3.hold)), 'two estimators, no seat: the bid gets no 5 PM hold (a suggestion at most)', c3.hold);
    T = Date.parse('2026-12-08T23:05:00Z'); await BI._lib.releaseHolds([]);
    ok(!item('LI-c3').estimator && !item('LI-c3').pm, '5 PM: still unassigned (never spread among estimators)', item('LI-c3'));
  }

  console.log('E. speed to lead: "not assigned" is a CRM To-Do for the Owners, never a text');
  world(); T = Date.parse('2026-12-08T20:00:00Z');
  {
    const CL = { id: 'LEADIN-s1', inboxId: 'LI-s1', name: 'Website lead — Slow Lead', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', contactName: 'Slow Lead', phone: '(901) 555-7501', createdAt: iso(T), leadKind: 'Residential' };
    const src = () => ({ leads: [CL], items: [], tombs: {} });
    const A = BI._lib.alertsApi(); await A.loadPeople(USERS);
    await A.speedToLead(src(), T + 60e3); SMS.length = 0; MAIL.length = 0;
    T += 4 * 3600e3 + 60e3; const r = await A.speedToLead(src(), T);
    const t = (getKv('gc_office_tasks') || []).find(x => /^LWASG_/.test(x.id));
    ok(t && /^👤 Assign this lead: /.test(t.label) && t.assignees.indexOf(EM.o1) >= 0 && t.assignees.indexOf(EM.o2) >= 0 && t.assignees.indexOf('office') >= 0, '4 h, nobody assigned → the To-Do "👤 Assign this lead: …" (the Owners + the office)', { r, t });
    ok(!MAIL.some(m => /Assign this lead|not assigned/i.test(m.subject || '')), 'no e-mail for it', MAIL.map(m => m.subject));
    ok(!SMS.length, 'no text at all', SMS.map(m => m.Body));
  }

  console.log('example Owner text: ' + ex);
  if (process.env.GC_NO_BROWSER) { console.log((fail ? 'FAILED — ' : 'ALL PASSED — ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
  await crm();
  console.log((fail ? 'FAILED — ' : 'ALL PASSED — ') + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });

async function crm(){
  console.log('F. the CRM page (offline harness)');
  const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
  if (!fs.existsSync(HARNESS)) { ok(false, 'the offline harness is missing: ' + HARNESS); return; }
  const H = await import(pathToFileURL(HARNESS).href);
  const { computer, sleep, waitFor, cset, cget, signIn, ACCOUNTS, onFn } = H;
  const low = v => String(v == null ? '' : v).trim().toLowerCase();
  const em = rx => Object.keys(ACCOUNTS).find(e => rx.test(e));
  const OWN = em(/^wjohnson@/), OFFE = em(/^office@/), ESTE = em(/^sbiffle@/), PMEM = em(/^pm@/);
  const PMN = ACCOUNTS[PMEM].name, ESTN = ACCOUNTS[ESTE].name, OWNN = ACCOUNTS[OWN].name;
  cset('users', Object.keys(ACCOUNTS).map(e => ({ id: ACCOUNTS[e].id, name: ACCOUNTS[e].name, email: e, role: ACCOUNTS[e].role === 'admin' ? 'Admin' : e === PMEM ? 'Project Manager' : ACCOUNTS[e].role === 'office' ? 'Office' : 'Estimator', active: true })));
  const ago = m => new Date(Date.now() - m * 60e3).toISOString(), later = m => new Date(Date.now() + m * 60e3).toISOString();
  const sug = LA.suggestion({ field: 'pm', name: PMN, email: PMEM, label: 'Senior Roofing PM', k: 'roofing' }, Date.now() - 30 * 60e3, 'roofing lead');
  const base = (id, name, o) => Object.assign({ id, name, stage: 'New Lead', status: 'new', leadKind: 'Residential', type: 'Residential', source: 'Website (grayco-cs.com)', createdAt: ago(30), updatedAt: ago(30), contactName: 'Cus ' + id, activity: [] }, o || {});
  cset('leads', [
    base('L_un', 'Demo roof replacement', { hold: Object.assign({}, sug) }),
    base('L_off', 'Demo gutter job', { hold: Object.assign({}, sug, { at: ago(20) }) }),
    base('L_none', 'Demo siding question'),
    base('L_bid', 'Demo clinic renovation', { leadKind: 'Commercial', type: 'Commercial', source: 'BuildingConnected', hold: LA.estHold({ name: ESTN, email: ESTE, label: 'Senior Estimator' }, Date.now() - 60e3, 'bid', later(240)) }),
    base('L_pmA', 'Demo warehouse reroof', { leadKind: 'Commercial', type: 'Commercial', estimator: ESTN, estimatorEmail: ESTE, assignedBy: OWNN, assignedAt: ago(60) }),
    base('L_pmD', 'Demo office build-out', { leadKind: 'Commercial', type: 'Commercial', estimator: ESTN, estimatorEmail: ESTE, assignedBy: OWNN, assignedAt: ago(60) })]);
  const lead = id => { let v = cget('leads'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return (Array.isArray(v) ? v : []).find(l => l && l.id === id) || null; };
  const NOT = [];
  onFn('bid-inbox', rq => { if (rq.query && rq.query.notify) NOT.push(rq.body); return { ok: true, items: [], settings: {}, notices: [] }; });
  const told = (id, who) => NOT.filter(b => b && b.lead && b.lead.id === id && (!who || low(b.lead.pm) === low(who) || low(b.lead.estimator) === low(who)));
  let cpu = await computer('LSADM-own', { build: WT });
  try {
    await signIn(cpu, OWN, 12000);
    const p = cpu.page();
    await p.evaluate(() => window._setView && window._setView('leads'));
    await waitFor(cpu, () => !!document.querySelector('#gc-leads-hub [data-gcl-id="L_un"]') && !!window._gcLeadsAdm, null, 60000);
    ok(await p.evaluate(() => !!window._gcLeadsAdm && window._gcLeadsAdm.V === 1), 'the page has window._gcLeadsAdm');
    /* the routing pass assigns nothing */
    await p.evaluate(() => window._gcLeadsHub.autoAssign(true)); await sleep(3000);
    const u0 = lead('L_un'), b0 = lead('L_bid'), n0 = lead('L_none');
    ok(!u0.pm && !u0.estimator && u0.hold.state === 'held' && !n0.pm && !n0.estimator && !b0.estimator && !b0.pm, 'the Leads routing pass assigns nobody (a suggestion, a lead with none, a commercial bid before 5 PM)', { u: u0.pm, h: u0.hold.state, n: n0.pm, b: b0.estimator });
    /* the list: "Unassigned — Assign ▾" */
    const row = await waitFor(cpu, () => { const r = document.querySelector('#gc-leads-hub [data-gcl-id="L_un"]'); return r && /Unassigned — Assign ▾/.test(r.textContent) ? r.textContent : null; }, null, 15000);
    ok(!!row, 'the Leads list shows "Unassigned — Assign ▾" to an Owner', row && row.slice(0, 200));
    ok(await p.evaluate(() => !!document.querySelector('#gc-leads-hub [data-gcl-id="L_un"] [data-lsadm-un]')), 'marked prominently (data-lsadm-un)');
    /* the picker: the suggestion first, highlighted, not applied */
    await p.evaluate(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-asg="L_un"]'); if (b) b.click(); });
    const pk = await waitFor(cpu, () => { const p = document.getElementById('gcl-asgpick'); if (!p) return null; const bs = Array.from(p.querySelectorAll('[data-asg-to]')); return bs.length ? { first: bs[0].getAttribute('data-asg-to'), sug: bs[0].hasAttribute('data-asg-sug'), txt: bs[0].textContent, bg: bs[0].style.background } : null; }, null, 10000);
    ok(pk && pk.first === PMN && pk.sug && /⭐ suggested/.test(pk.txt) && /254, 243, 199|fef3c7/i.test(pk.bg), 'Assign ▾: the suggestion is first, ⭐ highlighted', pk);
    await sleep(1500);
    ok(!lead('L_un').pm && !told('L_un').length, '…and not applied by itself (no PM, nobody told)', { pm: lead('L_un').pm, n: told('L_un').length });
    await p.click('#gcl-asgpick [data-asg-to="' + PMN + '"]');
    let x = null; for (let i = 0; i < 60 && !(x && x.pm === PMN && x.hold.state !== 'held'); i++) { await sleep(400); x = lead('L_un'); }
    ok(x && x.pm === PMN && low(x.pmEmail) === PMEM && x.hold.state !== 'held', 'picking him assigns it (PM + e-mail, the suggestion closed)', x && { pm: x.pm, e: x.pmEmail, h: x.hold });
    for (let i = 0; i < 30 && !told('L_un', PMN).some(b => b.manual === true); i++) await sleep(400);
    ok(told('L_un', PMN).some(b => b.manual === true), 'reported with manual: true → the server texts him "assigned to you"', told('L_un').map(b => ({ m: b.manual, pm: b.lead.pm })));
    /* the lead page: "👤 Unassigned — ⭐ Suggested … ✅ Assign to <him>" */
    await p.evaluate(() => window._gcLeadsHub.open('L_off'));
    const box = await waitFor(cpu, () => { const b = document.querySelector('#gcl-drawer [data-lsadm-box]'); return b ? b.textContent : null; }, null, 15000);
    ok(box && /Unassigned/.test(box) && new RegExp('Suggested: ' + PMN).test(box) && new RegExp('Assign to ' + PMN).test(box) && /not assigned/.test(box), 'the lead page: "👤 Unassigned — ⭐ Suggested: <PM> … not assigned … ✅ Assign to <PM>"', box);
    ok(await waitFor(cpu, () => { const c = document.querySelector('#gc-leads-hub [data-gcl-id="L_off"] [data-lsadm-sug]'); return c ? /Suggested/.test(c.textContent) : false; }, null, 8000), 'the Leads row carries the ⭐ Suggested chip (not an assignee)');
    ok(!cpu.errs.length, 'no page errors (Owner)', cpu.errs.slice(0, 5));
  } catch (e) { fail++; console.log('  FAIL crashed (Owner): ' + (e && e.stack || e)); }
  try { await cpu.close(); } catch (e) {}

  /* the office assigns in the CRM (no texts to the office) */
  cpu = await computer('LSADM-off', { build: WT });
  try {
    await signIn(cpu, OFFE, 12000);
    const p = cpu.page();
    await p.evaluate(() => window._setView && window._setView('leads'));
    await waitFor(cpu, () => !!document.querySelector('#gc-leads-hub [data-gcl-id="L_off"]'), null, 60000);
    await p.evaluate(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-asg="L_off"]'); if (b) b.click(); });
    const has = await waitFor(cpu, n => !!document.querySelector('#gcl-asgpick [data-asg-to="' + n + '"]'), PMN, 10000);
    ok(has, 'the office gets the Assign ▾ picker');
    if (has) await p.click('#gcl-asgpick [data-asg-to="' + PMN + '"]');
    let x = null; for (let i = 0; i < 60 && !(x && x.pm === PMN); i++) { await sleep(400); x = lead('L_off'); }
    ok(x && x.pm === PMN, 'the office assigns it', x && { pm: x.pm, h: x.hold });
    ok(!cpu.errs.length, 'no page errors (office)', cpu.errs.slice(0, 5));
  } catch (e) { fail++; console.log('  FAIL crashed (office): ' + (e && e.stack || e)); }
  try { await cpu.close(); } catch (e) {}

  /* an estimator's PM pick → an Owner approves */
  cpu = await computer('LSADM-est', { build: WT });
  try {
    await signIn(cpu, ESTE, 12000);
    const p = cpu.page();
    await waitFor(cpu, () => !!(window._gcPortForm && window._gcPortForm.saveWho && window._crm), null, 60000);
    await p.evaluate(() => window._setView && window._setView('leads'));
    await waitFor(cpu, () => !!document.querySelector('#gc-leads-hub [data-gcl-id="L_pmA"]') && !!document.querySelector('#gc-leads-hub [data-gcl-id="L_pmD"]'), null, 60000);
    const n0 = NOT.length;
    const r1 = await p.evaluate(n => window._gcPortForm.saveWho({ kind: 'L', id: 'L_pmA' }, '', n), PMN);
    const r2 = await p.evaluate(n => window._gcPortForm.saveWho({ kind: 'L', id: 'L_pmD' }, '', n), PMN);
    let a = null; for (let i = 0; i < 40 && !(a && a.pmPending); i++) { await sleep(300); a = lead('L_pmA'); }
    ok(a && !a.pm && a.pmPending && a.pmPending.name === PMN && a.pmPending.by === ESTN && /estimat/i.test(a.pmPending.byRole), 'the estimator\'s PM pick is NOT applied: pmPending (by the estimator)', { r1, r2, pm: a && a.pm, pd: a && a.pmPending });
    await sleep(1500);
    ok(!NOT.slice(n0).some(b => b && b.lead && low(b.lead.pm) === low(PMN)), 'the PM is told nothing yet', NOT.slice(n0).map(b => b.lead && b.lead.id));
    await p.evaluate(() => { window._setView && window._setView('leads'); }); await sleep(800);
    let pend = null;
    for (let i = 0; i < 12 && !pend; i++) { await p.evaluate(() => window._gcLeadsHub && window._gcLeadsHub.open('L_pmA')); await sleep(1000);
      pend = await p.evaluate(() => { const d = document.getElementById('gcl-drawer'), b = d && d.querySelector('[data-lsadm-pmpend]'); return b ? b.textContent : null; }); }
    ok(pend && new RegExp('PM pending approval: ' + PMN).test(pend), 'the lead shows "⏳ PM pending approval: <PM>"', pend ? pend.slice(0, 200) : await p.evaluate(() => { const l = window._gcLeadsHubKit.all().find(x => x.id === 'L_pmA'); const d = document.getElementById('gcl-drawer'); return { pd: l && l.pmPending, lsadm: !!(window._gcLeadHold && window._gcLeadHold.__lsadm), drw: l && window._gcLeadHold.drawer(l), asg: d && (d.querySelector('.gclu-asg') || {}).innerHTML }; }));
    ok(!cpu.errs.length, 'no page errors (estimator)', cpu.errs.slice(0, 5));
  } catch (e) { fail++; console.log('  FAIL crashed (estimator): ' + (e && e.stack || e)); }
  try { await cpu.close(); } catch (e) {}

  cpu = await computer('LSADM-own2', { build: WT });
  try {
    await signIn(cpu, OWN, 12000);
    const p = cpu.page();
    await waitFor(cpu, () => !!(window._gcPortForm && window._gcPortForm.rows && window._crm), null, 60000);
    await p.evaluate(() => window._setView && window._setView('leads'));
    await waitFor(cpu, () => !!document.querySelector('#gc-leads-hub [data-gcl-id="L_pmA"]'), null, 60000);
    const rows = await waitFor(cpu, () => { const r = window._gcPortForm.rows({ kind: 'admin' }, Date.now()); return r.length >= 2 ? r.map(x => ({ key: x.key, title: x.title, by: x.by, chain: x.chain })) : null; }, null, 20000);
    ok(rows && rows.some(r => r.key === 'pmpick:L:L_pmA' && r.title === 'Estimator wants ' + PMN + ' as PM on Demo warehouse reroof' && r.by === ESTN), 'the Owners\' Approvals card: "Estimator wants <PM> as PM on <job>"', rows);
    const n0 = NOT.length;
    await p.evaluate(() => { const r = window._gcPortForm.rows({ kind: 'admin' }, Date.now()).find(x => x.key === 'pmpick:L:L_pmA'); return r && r.approve.f(); });
    let a = null; for (let i = 0; i < 80 && !(a && a.pm === PMN && !a.pmPending && (a.activity || []).some(x => /PM approved: /.test(x.text))); i++) { await sleep(300); a = lead('L_pmA'); }
    ok(a && a.pm === PMN && !a.pmPending && (a.activity || []).some(x => /PM approved: /.test(x.text)), '✅ Approve → the PM is set (history "PM approved")', a && { pm: a.pm, pd: a.pmPending, act: (a.activity || []).map(x => x.text) });
    for (let i = 0; i < 30 && !NOT.slice(n0).some(b => b && b.lead && b.lead.id === 'L_pmA' && b.manual === true); i++) await sleep(400);
    ok(NOT.slice(n0).some(b => b && b.lead && b.lead.id === 'L_pmA' && b.manual === true && low(b.lead.pm) === low(PMN)), '…and reported with manual: true (the PM gets "assigned to you")', NOT.slice(n0).map(b => ({ id: b.lead && b.lead.id, m: b.manual })));
    await p.evaluate(() => window._gcPortForm.decline('L', 'L_pmD', 'He is on the hospital job'));
    let d = null; for (let i = 0; i < 80 && !(d && d.pmDeclined && !d.pmPending && (d.activity || []).some(x => /PM pick declined/.test(x.text))); i++) { await sleep(300); d = lead('L_pmD'); }
    ok(d && !d.pm && !d.pmPending && d.pmDeclined && d.pmDeclined.why === 'He is on the hospital job' && (d.activity || []).some(x => /PM pick declined: .* — He is on the hospital job/.test(x.text)), '✕ Deny with a reason → no PM; the reason kept on the lead', d && { pm: d.pm, pd: d.pmPending, dec: d.pmDeclined, act: (d.activity || []).map(x => x.text) });
    const nt = (cget('gc_notifications') || cget('gc_notify') || null);
    ok(!NOT.some(b => b && b.lead && b.lead.id === 'L_pmD'), 'a denied pick tells nobody by text', NOT.filter(b => b && b.lead && b.lead.id === 'L_pmD'));
    const denyTo = /if \(\/\^\(\?:td:\)\?pmpick:\/\.test\(s\(r\.key\)\)\) return s\(r\.by\) \|\| 'the estimator';/.test(fs.readFileSync(path.join(WT, 'index.html'), 'utf8'));
    ok(denyTo, 'the generic ✕ Deny box on the card goes to the estimator (denyTo) with the optional reason');
    ok(!cpu.errs.length, 'no page errors (Owner approvals)', cpu.errs.slice(0, 5));
    void nt;
  } catch (e) { fail++; console.log('  FAIL crashed (Owner approvals): ' + (e && e.stack || e)); }
  try { await cpu.close(); } catch (e) {}
}
