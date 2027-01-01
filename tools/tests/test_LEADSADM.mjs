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
//   D. BEFORE→AFTER: the 5 PM lead-estimator release (AUTOASG) is retired (NOAUTO2); PMTEXTONLY rule C: a lead nobody has at 48 h → the
//      Lead Estimator role + one text; one an Owner assigned is left as is; several estimators and no seat → nobody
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
    /* BEFORE→AFTER (NOAUTO2, owner 12/17: "No one gets auto assigned now"): the one exception — the lead-estimator hold with its 5 PM
       deadline — is gone: it is a suggestion like the rest; a lead nobody has goes to the Lead Estimator ROLE at 48 h (PMTEXTONLY rule C) */
    ok(!LA.autoOk(e) && e.field === 'estimator' && sugOnly(e) && !LA.autoOk(h), 'NOAUTO2: the lead-estimator hold is a suggestion too (no deadline, autoOk false)', e);
    ok(LA.plan({ id: 'L', pm: 'Pat Miller' }, { name: 'X' }, {}, true) === null && JSON.stringify(LA.plan({ id: 'L', hold: e }, null, {}, false)) === '{"r":null}' && JSON.stringify(LA.plan({ id: 'L', hold: h }, null, {}, false)) === '{"r":null}',
      'the CRM routing pass: an assigned lead → null; the lead-estimator suggestion and a PM suggestion → never assigned');
    const p = LA.plan({ id: 'L2' }, { field: 'pm', name: 'Pat Miller', email: EM.pat, label: 'Senior Roofing PM', k: 'roofing' }, {}, true);
    ok(p && p.r === null && sugOnly(p.hold), 'the CRM routing pass on a fresh lead: { r: null, hold: suggestion } — no person', p);
    const m = LA.menu({ hold: h }, USERS, { field: 'pm', owners: [EM.o1, EM.o2] });
    ok(m.length >= 3 && m[0].sug && m[0].t === 'Sr Roof PM P' && m.every(x => !/Ann|Ben|Olive|Eddie/.test(x.name)), 'the PM choices: the suggestion first by title + initial; never an Owner, the office or an estimator', m);
    const mt = LA.menuText('K7Q2', m);
    ok(/^ Assign: reply K7Q2 \+ number — 1 = Sr Roof PM P \(suggested\), 2 = PM [A-Z]/.test(mt) && !/Miller|Quinn|Otto/.test(mt), 'the text names titles + first initials only: ' + mt, mt);
    const me = LA.menu({}, USERS.concat([U.est2]), { field: 'estimator', owners: [EM.o1, EM.o2] });
    /* BEFORE→AFTER (PICKROLES, leadsadm.js canTake → canEstimate): PMs may estimate too, so the list is longer; the Senior Estimator is still first */
    ok(me[0].t.indexOf('Sr Est') === 0 && me.some(x => /^Est E/.test(x.t)) && me.every(x => !/Ann|Ben|Olive/.test(x.name)), 'the estimator choices: the Senior Estimator first (never an Owner or the office)', me.map(x => x.t));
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
    ok(unassigned(b1, EM.est) && sugOnly(b1.hold) && b1.hold.email === EM.est && /48 h/.test(b1.hold.why), 'commercial bid (Tue 2 PM) → unassigned; the lead estimator only suggested (BEFORE→AFTER NOAUTO2: was held for Wed 5 PM)', { pb, hold: b1.hold });
    /* the past-customer offers, the event sign-up, claims@: suggested by their code (no person set) */
    const rd = f => fs.readFileSync(path.join(SRC, f), 'utf8');
    const care = rd('_lib/care11.js'), gcp = rd('_lib/gcp.js'), mkt = rd('_lib/mkt2.js'), clm = rd('_lib/claim-lead.js'), alr = rd('_lib/bid-alerts.js');
    ok(/origin: 'website', websiteLead: true, pm: '', hold: pm \? require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(care) && /unassigned: true, suggestedPm/.test(care) && /notifyNew\(\[Object\.assign\(\{\}, rec, \{ pmEmail: ''/.test(care), 'warranty check-up offer → no PM, the original PM suggested, the new-lead alert names nobody');
    ok(/origin: 'website', websiteLead: true, pm: '', hold: pmUser \? require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(gcp) && /notifyNew\(\[Object\.assign\(\{\}, rec, \{ pmEmail: ''/.test(gcp), 'seasonal inspection offer → no PM, the original PM suggested');
    ok(/const pm = s\(ev\.pm\) \? \{ hold: require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(mkt) && /howHeard: 'Event', unassigned: true \}/.test(mkt), 'roof-check event sign-up → no PM, the event PM suggested');
    ok(/Object\.assign\(patch, \{ hold: require\('\.\/leadsadm\.js'\)\.suggestion\(/.test(clm) && !/assignedBy: 'Auto · Insurance claims'/.test(clm) && /unassigned: !mine, claimNumber/.test(clm), 'claims@ e-mail, nobody (or several and no Senior) holds the insurance PM position → no PM, the claims person suggested (one holder: test_CLAIMSTRAIGHT_fn)');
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
    /* BEFORE→AFTER (PMTEXTONLY, owner 12/18: "we cannot call it emergencies for no reason"): a keyword "emergency" at intake registered the
       EMERGCALL call chain → nothing rings at intake; only a VETTED emergency starts the chain (_lib/emergladder.js) */
    ok(!(calls && JSON.stringify(calls).indexOf('LI-em1') >= 0), 'no call chain is registered for an unvetted (keyword) emergency', calls && Object.keys(calls));
    /* owner 12/19: "emergency text we aren't sure are actual emergencies still texts me and nick so we can qualify it" — KEEP the Owners' 🚨 text
       for an unvetted keyword emergency; still no phone call and no chain until a person verifies it */
    ok(toPh(O1).some(m => /EMERGENCY/.test(m.Body)) && toPh(O2).some(m => /EMERGENCY/.test(m.Body)), 'the 🚨 texts still go out to both Owners (so they can qualify it)', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 50)]));
    { const T0 = T; await BI._lib.releaseHolds([]); T += 15 * 60e3; await BI._lib.releaseHolds([]); T = T0; }   /* put the clock back for the later steps */
    ok(!SMS.some(m => m.Url || m.Twiml) && !JSON.stringify(getKv('gc_emerg_ladder') || {}).includes('LI-em1') && !JSON.stringify(getKv('gc_emerg_calls') || {}).includes('LI-em1'), '…and no phone call is placed and no emergency chain starts (15 min later too) — only a vetted emergency calls', { calls: SMS.filter(m => m.Url || m.Twiml), ladder: getKv('gc_emerg_ladder') });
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
    /* BEFORE→AFTER (TEXTRULES, owner 12/11: an Owner gets a lead TEXT only when it is assigned to him): the Owners' new-lead text with
       "Assign: reply <code> + number — 1 = …" → a 🔔 in the CRM; an Owner assigns in the CRM (or from a Google LSA text, below), and the
       person gets PMTEXTONLY's ONE assignment text (owner 12/18) */
    const bellL = e => (getKv('gc_staff_bell') || []).filter(b => b && b.to === e && b.kind === 'a_lead');
    ok(!toPh(O1).length && !toPh(O2).length && bellL(EM.o1).some(b => b.title.indexOf(code) >= 0) && bellL(EM.o2).some(b => b.title.indexOf(code) >= 0), 'the Owners get the new website lead as a 🔔 (no text — TEXTRULES 12/11)', { sms: SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 60)]), bell: bellL(EM.o1) });
    ok(!toPh(OFF).some(m => /Assign: reply/.test(m.Body)) && !toPh(PAT).length && !toPh(PAUL).length, 'the office gets no assign text; the suggested PM gets nothing yet', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 60)]));
    /* a PM cannot assign by text */
    SMS.length = 0; await reply(PAT, code + ' 2');
    ok(!item('LI-w1').pm && !toPh(PAUL).length, 'a PM\'s "' + code + ' 2" does nothing', item('LI-w1').pm);
    /* an Owner's text with no lead text to answer: nothing saved */
    SMS.length = 0; await reply(O1, code + ' 2');
    ok(!item('LI-w1').pm && !toPh(PAUL).length && !toPh(PAT).length, '"' + code + ' 2" from an Owner with no lead text to answer → nothing saved, nobody texted', toPh(O1).map(m => m.Body));
    /* the Owner assigns in the CRM (what the Leads list writes + its manual report) */
    SMS.length = 0; T += 60e3;
    { const l = getKv('gc_lead_inbox'), x = l.find(y => y.id === 'LI-w1'); Object.assign(x, { pm: 'Paul Quinn', pmEmail: EM.paul, assignedBy: 'Ann Owner', assignedAt: iso(T), pmAssign: { email: EM.paul, name: 'Paul Quinn', by: 'Ann Owner', byEmail: EM.o1, role: 'admin', at: iso(T) } }); setKv('gc_lead_inbox', l); }
    await A.notifyAssigned(Object.assign({}, item('LI-w1'), { id: 'LEADIN-w1', inboxId: 'LI-w1' }), { by: EM.o1, byName: 'Ann Owner', manual: true });
    ok(toPh(PAUL).length === 1 && /^GrayCo: Ann assigned you a lead: Pat Customer · \(901\) 555-0100 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=LEADIN-w1$/.test(toPh(PAUL)[0].Body), 'the Owner assigns Paul in the CRM → Paul\'s ONE assignment text (PMTEXTONLY)', SMS.map(m => [m.To.slice(-4), m.Body]));
    ok(!toPh(PAT).length, 'the suggested PM (not picked) gets nothing', toPh(PAT).map(m => m.Body));
    /* the bid: the choices are estimators */
    world(); T = Date.parse('2026-12-08T20:00:00Z');
    await add(bid('LI-b2'));
    const A2 = BI._lib.alertsApi(); await A2.loadPeople(USERS);
    await A2.notifyNew([item('LI-b2')], { source: 'BuildingConnected' });
    const bc = SA._lsaCode('LI-b2');
    /* BEFORE→AFTER (TEXTRULES 12/11): the PRIME BID text to the Owners with "1 = Sr Est E (suggested)" → nothing by text to the Owners */
    ok(!toPh(O1).some(m => /Assign: reply/.test(m.Body)) && !toPh(O2).some(m => /Assign: reply/.test(m.Body)), 'a prime bid: no "Assign: reply" text to the Owners', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 60)]));
    ok(!toPh(EST).some(m => /assigned to you|assigned you/.test(m.Body)), 'the estimator is not told before an Owner assigns it', toPh(EST).map(m => m.Body));
    SMS.length = 0; T += 60e3;
    { const l = getKv('gc_lead_inbox'), x = l.find(y => y.id === 'LI-b2'); Object.assign(x, { estimator: 'Eddie Est', estimatorEmail: EM.est, assignedBy: 'Ben Owner', assignedAt: iso(T) }); setKv('gc_lead_inbox', l); }
    await A2.notifyAssigned(Object.assign({}, item('LI-b2'), { id: 'LEADIN-b2', inboxId: 'LI-b2' }), { by: EM.o2, byName: 'Ben Owner', manual: true });
    const b2 = item('LI-b2');
    ok(b2.estimator === 'Eddie Est' && !b2.pm, 'an Owner gives the bid to the Senior Estimator in the CRM (estimator field)', b2 && { est: b2.estimator, pm: b2.pm });
    ok(toPh(EST).length === 1 && /^GrayCo: Ben assigned you a lead: Clinic interior renovation · /.test(toPh(EST)[0].Body), 'he gets ONE assignment text (PMTEXTONLY)', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 80)]));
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
    ok(toPh(PAT).length === 1 && /^GrayCo: Ann assigned you a lead: Lisa Caller · \(901\) 555-7301 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=\S+/.test(toPh(PAT)[0].Body), 'Pat gets ONE assignment text (BEFORE→AFTER PMTEXTONLY: was "Google LSA lead <code> for you")', toPh(PAT).map(m => m.Body));
  }

  console.log('D. 5 PM: only a commercial lead goes to the lead estimator');
  world(); T = Date.parse('2026-12-08T20:00:00Z');
  {
    await add(bid('LI-c1'));                                   /* nobody assigns it */
    await add(bid('LI-c2', { title: 'Office build-out' }));      /* an Owner assigns it before 5 PM */
    await add(lead('LI-r1', { contact: { name: 'Res Idential', phone: '(901) 555-7401' } }));
    await add(lead('LI-r2', { title: 'Website lead — no roof', leadExtra: { websiteLead: true, said: { message: 'Need a quote for a deck' } } }));
    /* BEFORE→AFTER: AUTOASG / LEADSADM D (24 h, then 5 PM: an unassigned commercial lead → the lead estimator) → NOAUTO2 (nothing by the
       clock) + PMTEXTONLY rule C (owner 12/18, _lib/roleassign.js): a lead nobody has 48 h after it came in → the Lead Estimator ROLE + ONE
       text; no clear Lead Estimator → nobody (🙋 Unclaimed); a lead a person assigned is never touched */
    ok(unassigned(item('LI-c1'), EM.est) && sugOnly(item('LI-c1').hold), 'before 48 h: the commercial bid is unassigned (the lead estimator only suggested)', item('LI-c1').hold);
    { const l = getKv('gc_lead_inbox'), x = l.find(y => y.id === 'LI-c2'); Object.assign(x, { estimator: 'Eddie Est', estimatorEmail: EM.est, assignedBy: 'Ann Owner', assignedAt: iso(T + 3600e3), pmAssign: undefined }); setKv('gc_lead_inbox', l); }   /* Owner 1 gives it to the Senior Estimator in the CRM */
    const before = JSON.stringify(item('LI-c2'));
    SMS.length = 0;
    for (const at of ['2026-12-08T23:01:00Z', '2026-12-09T22:30:00Z', '2026-12-09T23:01:00Z', '2026-12-10T19:55:00Z']) {   /* Tue 5:01 PM, Wed 4:30 / 5:01 PM (AUTOASG's times), Thu 1:55 PM (47 h 55) */
      T = Date.parse(at); const r0 = await BI._lib.releaseHolds([]);
      ok(!item('LI-c1').estimator && !item('LI-r1').pm && !item('LI-r1').estimator && !((r0.roleRules || {}).assigned) && !toPh(EST).length, at + ': still unassigned, no text (nothing by the clock before 48 h)', r0.roleRules);
    }
    T = Date.parse('2026-12-10T20:01:00Z');   /* Thu 2:01 PM — 48 h after Tue 2 PM */
    const r1 = await BI._lib.releaseHolds([]);
    const c1 = item('LI-c1');
    ok(c1.estimator === 'Eddie Est' && c1.estimatorEmail === EM.est && !c1.pm && (c1.roleRule || {}).rule === 'est', '48 h: the bid nobody assigned → the Lead Estimator (rule C, never a PM)', { rr: r1.roleRules, c1: { est: c1.estimator, pm: c1.pm, rule: c1.roleRule } });
    ok(toPh(EST).some(m => /^GrayCo: Nobody assigned this lead in 48 h — it's yours: Clinic interior renovation /.test(m.Body)), 'he gets ONE text that it is his', toPh(EST).map(m => m.Body));
    { const c2 = item('LI-c2'), b0 = JSON.parse(before); ok(c2.estimator === 'Eddie Est' && c2.assignedBy === 'Ann Owner' && c2.assignedAt === b0.assignedAt && !c2.roleRule && !c2.pm, 'the bid an Owner assigned is left as is (no rule; its old suggestion just closes)', c2); }
    /* rule C is COMMERCIAL only — owner 12/19: "Just commercial [for] 48 hours. Residential jobs go to unassigned where anyone can get it"
       (BEFORE, 12/18 reading: residential leads went to the Lead Estimator too) */
    ok(['LI-r1', 'LI-r2'].every(id => !item(id).estimator && !item(id).pm && !(item(id).roleRule || {}).rule) && !toPh(EST).some(m => /LI-r|Residential/i.test(m.Body)), 'the residential leads nobody assigned stay unassigned at 48 h (🙋 Unclaimed — never the Lead Estimator, never a PM)', ['LI-r1', 'LI-r2'].map(id => [item(id).pm, item(id).estimator]));
    ok(!toPh(PAT).length && !toPh(O1).length && !toPh(O2).some(m => /sent to you|assigned to you/.test(m.Body)), 'no PM / Owner text', SMS.map(m => [m.To.slice(-4), m.Body.slice(0, 60)]));
    T = Date.parse('2026-12-10T20:11:00Z'); const n1 = toPh(EST).length; await BI._lib.releaseHolds([]);
    ok(toPh(EST).length === n1, 'the next run: no second text', toPh(EST).map(m => m.Body));
    /* the CRM's own lead (no inbox item): the clock never sends a notice for a suggestion */
    const crmL = [{ id: 'L-crm1', name: 'Warehouse reroof', leadKind: 'Commercial', hold: LA.estHold({ name: 'Eddie Est', email: EM.est, label: 'Senior Estimator' }, T - 30 * 3600e3, 'bid', iso(T - 60e3)) },
      { id: 'L-crm2', name: 'Kitchen', hold: LA.suggestion({ field: 'pm', name: 'Pat Miller', email: EM.pat, label: 'Senior Roofing PM' }, T - 3600e3, 'x') }];
    const r2 = await BI._lib.releaseHolds(crmL);
    ok(!r2.crmOnly && !r2.notified, 'a CRM-only lead: neither suggestion is released by the clock (NOAUTO2)', r2);
    /* several estimators and no seat → nobody (🙋 Unclaimed at 48 h) */
    world(true); T = Date.parse('2026-12-08T20:00:00Z');
    await add(bid('LI-c3'));
    const c3 = item('LI-c3');
    ok(!c3.estimator && !c3.pm && (!c3.hold || !LA.autoOk(c3.hold)), 'two estimators, no seat: the bid gets no hold that the clock releases (a suggestion at most)', c3.hold);
    T = Date.parse('2026-12-10T20:05:00Z'); const r3 = await BI._lib.releaseHolds([]);
    ok(!item('LI-c3').estimator && !item('LI-c3').pm, '48 h, no clear Lead Estimator: still unassigned (rule D — never spread among estimators)', { it: item('LI-c3'), rr: r3.roleRules });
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
  const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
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
    /* BEFORE→AFTER (PMADMIN, owner 12/17): a lead an Owner gave the estimator needs no second approval for his PM pick → the approval
       flow is tested on the estimator's OWN leads (assignedBy him); L_pmO (an Owner gave it to him) checks the direct pick */
    base('L_pmA', 'Demo warehouse reroof', { leadKind: 'Commercial', type: 'Commercial', estimator: ESTN, estimatorEmail: ESTE, assignedBy: ESTN, assignedAt: ago(60) }),
    base('L_pmD', 'Demo office build-out', { leadKind: 'Commercial', type: 'Commercial', estimator: ESTN, estimatorEmail: ESTE, assignedBy: ESTN, assignedAt: ago(60) }),
    base('L_pmO', 'Demo school reroof', { leadKind: 'Commercial', type: 'Commercial', estimator: ESTN, estimatorEmail: ESTE, assignedBy: OWNN, assignedAt: ago(60) })]);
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
    /* the list: LEADBTN (owner 12/28: "one small button that opens to the list"): nobody has it = an amber "Send to PM ▾" */
    const row = await waitFor(cpu, () => { const r = document.querySelector('#gc-leads-hub [data-gcl-id="L_un"]'); return r && /Send to PM/.test(r.textContent) ? r.textContent : null; }, null, 15000);
    ok(!!row, 'the Leads list shows "Send to PM ▾" to an Owner', row && row.slice(0, 200));
    ok(await p.evaluate(() => !!document.querySelector('#gc-leads-hub [data-gcl-id="L_un"] .lb-un[data-gcl-asg]')), 'marked prominently');
    /* the picker: the suggestion first, highlighted, not applied */
    await p.evaluate(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-asg="L_un"]'); if (b) b.click(); });
    const pk = await waitFor(cpu, () => { const p = document.getElementById('gcl-asgpick'); if (!p) return null; const bs = Array.from(p.querySelectorAll('[data-asg-to]')); return bs.length ? { first: bs[0].getAttribute('data-asg-to'), sug: bs[0].hasAttribute('data-asg-sug'), txt: bs[0].textContent, bg: getComputedStyle(bs[0]).backgroundColor } : null; }, null, 10000);
    ok(pk && pk.first === PMN && pk.sug && /⭐ suggested/.test(pk.txt) && /254, 243, 199|fef3c7/i.test(pk.bg), 'Assign ▾: the suggestion is first, ⭐ highlighted', pk);
    await sleep(1500);
    ok(!lead('L_un').pm && !told('L_un').length, '…and not applied by itself (no PM, nobody told)', { pm: lead('L_un').pm, n: told('L_un').length });
    await p.evaluate(n => document.querySelector('#gcl-asgpick [data-asg-to="' + n + '"]').click(), PMN);   /* a DOM tap: the r287 👋 Welcome card can sit over the picker */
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
    if (has) await p.evaluate(n => document.querySelector('#gcl-asgpick [data-asg-to="' + n + '"]').click(), PMN);   /* a DOM tap: the r287 👋 Welcome card can sit over the picker */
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
    const r3 = await p.evaluate(n => window._gcPortForm.saveWho({ kind: 'L', id: 'L_pmO' }, '', n), PMN);
    let o3 = null; for (let i = 0; i < 40 && !(o3 && o3.pm === PMN); i++) { await sleep(300); o3 = lead('L_pmO'); }
    ok(o3 && o3.pm === PMN && !o3.pmPending, 'PMADMIN (owner 12/17): on a lead an Owner gave him, the estimator\'s PM pick is applied (no second approval)', { r3, pm: o3 && o3.pm, pd: o3 && o3.pmPending });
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
