// test_TEXTRULES.mjs — patch TEXTRULES (owner 12/11): Owners get a new-lead text only when the lead is theirs; a lead nobody has after
// 48 h → the head estimator (fallback Owner 1), logged, once; approval pings → 🔔 only unless urgent with a time crunch (one text);
// bid reminders → a text only the morning a Priority 10 bid is due; job notices → 🔔. Made-up people; Supabase / Twilio / Resend mocked.
// Usage: node tools/tests/test_TEXTRULES.mjs
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(HERE, '..', '..', 'netlify', 'functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-textrules', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1', CLAIM_LEAD_ALERTS: '0' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'LEAD_AUTO48', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
let STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, Object.keys(STAFF).map(x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] })));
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
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true, lead_auto48: true });   /* PMJAN NOAUTOASSIGN (owner 12/17): the 48 h auto-assign is OFF by default — this test checks what it does when an admin turns it on (OFF: test_NOAUTOASSIGN) */
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const TR = require(path.join(SRC, '_lib/textrules.js'));
const ST = require(path.join(SRC, '_lib/stafftext.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
const BR = require(path.join(SRC, '_lib/bidremind.js'));
const AP = require(path.join(SRC, '_lib/apprping.js'));
const ESTR = require(path.join(SRC, '_lib/estimator.js'));
const SQ = require(path.join(SRC, '_lib/staffquiet.js'));
let T = Date.parse('2026-12-10T16:00:00Z');   /* Thu 10:00 AM Central */
const clock = () => T;
SA._D.now = clock; BI._now = clock; ST._D.now = clock; AP.D.now = clock;
SQ.settings = async () => Object.assign({}, SQ.DEF);
const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const U = {
  ann: { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true },
  ben: { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true },
  off: { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  pat: { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true },
  est: { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', cell: EST, active: true } };
let USERS = [U.ann, U.ben, U.off, U.pat, U.est];
const iso = ms => new Date(ms).toISOString(), H = 3600e3;
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const item = id => (getKv('gc_lead_inbox') || []).find(x => x.id === id);
const bellOf = e => (getKv(ST.BELL) || []).filter(x => x.to === e);
function fresh(){ KV.clear(); SMS.length = 0; MAIL.length = 0; ESTR._reset && ESTR._reset(); ST._reset(); setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); }
const web = (id, o) => Object.assign({ id, title: 'Roof leak at ' + id, source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'new', receivedAt: iso(T), contact: { name: 'Sam Sample ' + id, phone: '9015550101' } }, o || {});

(async () => {
  console.log('1. new-lead texts to the Owners: only when the lead is theirs');
  {
    fresh();
    let r = await SA.leads([web('LI-n1')], {}, () => false);
    ok(!toPh(O1).length && !toPh(O2).length, 'an unassigned new lead → no text to Owner 1 / Owner 2', SMS.map(x => x.To));
    const sk = JSON.stringify(r);
    ok(/ownerNotAssigned/.test(sk), 'the skip says why (ownerNotAssigned)', r);
    SMS.length = 0;
    r = await SA.leads([web('LI-n2', { assigneeEmail: EM.o1, assignee: 'Ann Owner' })], {}, () => false);
    ok(toPh(O1).length === 1 && !toPh(O2).length, 'a new lead assigned to Owner 1 → Owner 1 texted, Owner 2 not', SMS.map(x => x.To));
    SMS.length = 0;
    r = await SA.notify({ type: 'lead', text: 'Lead K7Q2 from (901) 555-0102', only: [EM.o1, EM.o2], kind: 'resi', thread: 'lead:x3', newLead: { assignees: [EM.o2] } });
    ok(!toPh(O1).length && toPh(O2).length === 1, 'notify newLead: only the assigned Owner (Owner 2)', r);
    SMS.length = 0;
    r = await SA.notify({ type: 'lead', text: '🚨 Water in the basement at 4 Elm', only: [EM.o1, EM.o2], kind: 'emerg', thread: 'lead:x4', emergency: true, newLead: { assignees: [] } });
    ok(toPh(O1).length === 1 && toPh(O2).length === 1, 'an emergency lead still texts both Owners (safety)', r);
    ok(JSON.stringify(TR.ownerLeadFilter(['a@x', 'b@x', 'c@x'], ['a@x', 'b@x'], ['b@x'], false)) === JSON.stringify({ keep: ['b@x', 'c@x'], dropped: ['a@x'] }), 'ownerLeadFilter: a non-owner is never dropped');
  }

  console.log('2. a lead nobody has after 48 h → the head estimator (fallback Owner 1), logged, once');
  {
    fresh(); T = Date.parse('2026-12-10T16:00:00Z');
    /* owner 12/19 (roleassign.js rule C): "Just commercial [for] 48 hours. Residential jobs go to unassigned where anyone can get it" */
    const com = (id, o) => web(id, Object.assign({ type: 'Commercial' }, o));
    setKv('gc_lead_inbox', [com('LI-a1', { receivedAt: iso(T - 49 * H) }), com('LI-a2', { receivedAt: iso(T - 47 * H) }), com('LI-a3', { receivedAt: iso(T - 50 * H), pm: 'Pat Miller', pmEmail: EM.pat }),
      com('LI-a4', { receivedAt: iso(T - 30 * 864e5) }), web('LI-r1', { receivedAt: iso(T - 49 * H) })]);
    SMS.length = 0;
    /* BEFORE→AFTER (PMTEXTONLY, owner 12/18): the old lead_auto48 switch (default OFF, held) is gone. The 48-hour rule now always runs in the 10-minute tick
       (out.roleRules): a lead nobody assigned in 48 h → the Lead Estimator ROLE, logged "48-hour rule (nobody assigned it)", one 🔔 key rule:est:<id>; no estimator → nobody (it opens in 🙋 Unclaimed), never Owner 1. */
    const RA = require(path.join(SRC, '_lib/roleassign.js'));
    let r = await BI._lib.releaseHolds([]);
    const a1 = item('LI-a1');
    ok(r.roleRules && r.roleRules.assigned === 1, 'one lead auto-assigned', r.roleRules);
    ok(a1.estimator === 'Eddie Est' && a1.estimatorEmail === EM.est && a1.hold && a1.hold.state === 'auto', 'the 49 h lead → the Senior Estimator (hold "auto": the CRM copies it)', { est: a1.estimator, hold: a1.hold });
    ok(a1.assignedBy === RA.RULES.est.by && (a1.notes || []).some(n => n.indexOf(RA.RULES.est.by) >= 0) && a1.roleRule && a1.roleRule.to === EM.est, 'logged on the lead: "' + RA.RULES.est.by + '"', { by: a1.assignedBy, notes: a1.notes });
    ok(!item('LI-a2').estimator && !item('LI-a2').pm, 'the 47 h lead: not yet');
    ok(item('LI-a3').pm === 'Pat Miller' && !item('LI-a3').estimator, 'a lead a person has: left alone');
    ok(!item('LI-r1').estimator && !item('LI-r1').pm && !item('LI-r1').roleRule, 'a 49 h RESIDENTIAL lead: nobody is given it (it stays in Unclaimed)', item('LI-r1'));
    ok(!item('LI-a4').estimator, 'a 30-day-old lead: left alone (no backlog burst)');
    ok(bellOf(EM.est).some(b => b.key === 'rule:est:LEADIN-a1'), 'the estimator gets a 🔔', bellOf(EM.est));
    ok(!toPh(O1).length && !toPh(O2).length, 'no text to the Owners about it', SMS.map(x => x.To));
    const n0 = SMS.length;
    T += 10 * 60e3; r = await BI._lib.releaseHolds([]);
    ok(!(r.roleRules && r.roleRules.assigned) && SMS.length === n0 && bellOf(EM.est).filter(b => b.key === 'rule:est:LEADIN-a1').length === 1, 'the next run: nothing again (once)', r.roleRules);
    /* the CRM copy has a person → never */
    setKv('gc_lead_inbox', (getKv('gc_lead_inbox') || []).concat([com('LI-a5', { receivedAt: iso(T - 60 * H) })]));
    r = await BI._lib.releaseHolds([{ id: 'LEADIN-a5', inboxId: 'LI-a5', name: 'a5', pm: 'Pat Miller', pmEmail: EM.pat }]);
    ok(!item('LI-a5').estimator && !item('LI-a5').roleRule, 'assigned in the CRM → left alone', item('LI-a5'));
    /* no estimator at all → BEFORE: Owner 1. AFTER: nobody (the lead opens in 🙋 Unclaimed) */
    USERS = [U.ann, U.ben, U.off, U.pat]; STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'] };
    fresh(); setKv('gc_lead_inbox', [com('LI-b1', { receivedAt: iso(T - 49 * H) })]); SMS.length = 0;
    r = await BI._lib.releaseHolds([]);
    const b1 = item('LI-b1');
    ok(!b1.pm && !b1.estimator && !b1.roleRule, 'no estimator → nobody is assigned (not Owner 1)', { pm: b1.pm, est: b1.estimator });
    ok(!bellOf(EM.o1).some(b => /^rule:/.test(b.key)) && !toPh(O1).length, 'Owner 1 gets no assignment 🔔 / text');
    USERS = [U.ann, U.ben, U.off, U.pat, U.est]; STAFF[EM.est] = ['Estimator', 'Eddie Est'];
    /* role order: the higher estimator role first when two estimators and no Senior Estimator is saved */
    const R = require(path.join(SRC, '_lib/roles.js'));
    const doc = R.clean({ v: 1, roles: { r_jr: { id: 'r_jr', name: 'Junior Bidder', base: 'Estimator' } }, order: { list: ['Admin', 'Estimator', 'r_jr'] } });
    const h = TR.headEstimator({ ambiguous: true }, [{ name: 'Jo Junior', email: 'jo@grayco-cs.com', role: 'Junior Bidder', roleId: 'r_jr', active: true }, { name: 'Eddie Est', email: EM.est, role: 'Estimator', active: true }], R, doc, { name: 'Ann Owner', email: EM.o1 }, []);
    ok(h && h.email === EM.est, 'two estimators, none saved as Senior → the higher one by the saved role order', h);
  }

  console.log('3. approval pings: 🔔 only; urgent with a time crunch → one text');
  {
    fresh(); T = Date.parse('2026-12-10T16:00:00Z');
    const pushes = []; AP.D.push = async (to, p) => { pushes.push({ to, p }); return { to: [] }; };
    let box = {}; AP.D.collect = async () => ({ box: JSON.parse(JSON.stringify(box)), base: 'https://crm.grayco-cs.com', data: { users: USERS }, money: [] });
    await AP.run({});   /* the first run only takes note */
    T += 10 * 60e3;
    box = { [EM.o1]: [{ key: 'ap2:c1', title: 'Change order for 12 Oak', sub: 'Oak job', raw: { id: 'c1', kind: 'change_order', createdAt: iso(T) } }] };
    let r = await AP.run({});
    ok(!toPh(O1).length && !pushes.length, 'a normal approval → no text, no push', { sms: toPh(O1).map(x => x.Body), pushes });
    ok(bellOf(EM.o1).some(b => b.key === 'appr:ap2:c1'), 'a 🔔 for it', bellOf(EM.o1));
    T += 15 * 60e3; r = await AP.run({});
    ok(!toPh(O1).length && bellOf(EM.o1).filter(b => b.key === 'appr:ap2:c1').length === 1, 'the next run: still no text, still one 🔔');
    T += 15 * 60e3;
    box[EM.o1].push({ key: 'ap2:c2', title: 'Payment reminder to send', sub: 'Elm job', raw: { id: 'c2', kind: 'payment_reminder', meta: { sendBy: iso(T + 2 * H) }, createdAt: iso(T) } });
    r = await AP.run({});
    ok(toPh(O1).length === 1 && /Payment reminder/.test(toPh(O1)[0].Body), 'an approval due in 2 h → ONE text', { sms: toPh(O1).map(x => x.Body), r });
    T += 15 * 60e3; r = await AP.run({}); T += 15 * 60e3; r = await AP.run({});
    ok(toPh(O1).length === 1, 'never texted again');
    /* a deadline 6 h out → bell now, one text once it is within 4 h */
    box[EM.o1].push({ key: 'ap2:c3', title: 'Send the bid to the GC', sub: 'Clinic', raw: { id: 'c3', kind: 'bid_email', meta: { sendBy: iso(T + 6 * H) }, createdAt: iso(T) } });
    T += 10 * 60e3; r = await AP.run({});
    ok(toPh(O1).length === 1 && bellOf(EM.o1).some(b => b.key === 'appr:ap2:c3'), 'due in 6 h → 🔔 only for now');
    T += 2.5 * H; r = await AP.run({});
    ok(toPh(O1).length === 2 && /Send the bid/.test(toPh(O1)[1].Body), 'within 4 h of its deadline → one text', toPh(O1).map(x => x.Body));
    box[EM.o1].push({ key: 'ap2:c4', title: 'Emergency dry-out crew', sub: 'Pine', raw: { id: 'c4', kind: 'po', emergency: true, createdAt: iso(T) } });
    T += 15 * 60e3; r = await AP.run({});
    ok(toPh(O1).length === 3, 'an emergency approval → one text', toPh(O1).map(x => x.Body));
    /* OWNWEEK (owner 12/9: "Office gets NO texts for now") and PMTEXTSTRICT (owner 12/22): the same urgent approval for the office or a PM → the CRM only, never a text */
    const c5 = e => [{ key: 'ap2:c5:' + e.slice(0, 3), title: 'Payment reminder to send', sub: 'Elm job', raw: { id: 'c5', kind: 'payment_reminder', meta: { sendBy: iso(T + 2 * H) }, createdAt: iso(T) } }];
    box = { [EM.pat]: c5(EM.pat), [EM.off]: c5(EM.off) };
    T += 15 * 60e3; r = await AP.run({});
    ok(!toPh(OFF).length && r.sent.some(x => x.email === EM.off && x.how === 'crm'), 'the office, an approval due in 2 h → the ✅ Approvals card, no text', { sms: toPh(OFF).map(x => x.Body), r });
    ok(!toPh(PAT).length && bellOf(EM.pat).some(b => /Payment reminder/.test(b.title)), 'a PM, an approval due in 2 h → 🔔 only, no text', { sms: toPh(PAT).map(x => x.Body), bell: bellOf(EM.pat), r });
    ok(TR.apprUrgent({ raw: { urgency: 'asap' } }, T) === 'urgent' && TR.apprUrgent({ raw: { urgency: 'soon' } }, T) === '' && TR.apprUrgent({ raw: { meta: { due: iso(T + 30 * H) } } }, T) === '', 'apprUrgent: asap yes, "soon" / due tomorrow no');
  }

  console.log('4. bid reminders: a text only the morning a Priority 10 bid is due');
  {
    fresh();
    const day = '2026-12-10', planRoom = { fields: { bidBond: '5%', bidDue: day + 'T14:00' } };
    const lead = (id, prio) => ({ id, name: 'Clinic ' + id, bidDue: day + 'T14:00', priority: prio, estimator: 'Eddie Est', estimatorEmail: EM.est, leadExtra: { planRoom }, stage: 'bidding' });
    const calls = [], bells = []; let bkv = {};
    const deps = { now: () => T, kvCas: async (k, f) => { const nv = f(bkv[k] == null ? null : JSON.parse(JSON.stringify(bkv[k]))); if (nv !== undefined) bkv[k] = nv; }, people: async () => ({ users: USERS }), owners: async () => [{ email: EM.o1, slot: 1 }, { email: EM.o2, slot: 2 }],
      notify: async o => { calls.push(o); return { sent: o.only.length }; }, todo: async () => true, tasks: async () => [], bell: async (to, o) => { bells.push({ to, o }); } };
    T = Date.parse('2026-12-10T13:05:00Z');   /* Thu 7:05 AM Central, the day it is due */
    let r = await BR.run({ leads: [lead('L10', 10), lead('L9', 9)] }, deps);
    ok(calls.length === 1 && calls[0].only.join() === EM.est, 'P10 due today, 7:05 AM → ONE text, to the estimator on it', calls.map(c => ({ only: c.only, text: c.text })));
    ok(!calls.some(c => /L9/.test(c.text)), 'P9 due today → no text');
    ok(bells.some(b => /Clinic L9/.test(b.o.title) && b.to.indexOf(EM.est) >= 0), 'P9 → 🔔', bells.map(b => b.o.title));
    T += 20 * 60e3; r = await BR.run({ leads: [lead('L10', 10), lead('L9', 9)] }, deps);
    ok(calls.length === 1, 'the next run: no second text');
    /* the day before (d1 step) a P10 → bell only */
    calls.length = 0; bells.length = 0; bkv = {};
    const lt = Object.assign(lead('L11', 10), { bidDue: '2026-12-11T14:00', leadExtra: { planRoom: { fields: { bidBond: '5%', bidDue: '2026-12-11T14:00' } } } });
    T = Date.parse('2026-12-10T14:05:00Z');   /* Thu 8:05 AM — the day before */
    r = await BR.run({ leads: [lt] }, deps);
    ok(!calls.length && bells.length >= 1, 'P10 due TOMORROW → 🔔 only', { calls: calls.length, bells: bells.map(b => b.o.title) });
    /* bid-alerts' own "today" reminder (date-only bid, 8 AM) through smsalert */
    SMS.length = 0; T = Date.parse('2026-12-10T14:05:00Z');
    const x = { key: 'LEADIN-p10', title: 'City hall reroof', bidDue: day, bidRole: 'prime', prio: 10, assigneeEmail: EM.est, assignee: 'Eddie Est', assignedBy: 'Ann Owner' /* PMLSA (owner 12/18): assigned by an admin */ };
    r = await SA.bidDueText('today', x);
    // BEFORE→AFTER (PMTEXTONLY, owner 12/18): a P10 "due today" texted the estimator; now an estimator gets bid reminders as a 🔔 only.
    ok(toPh(EST).length === 0 && r.bell, 'bidDueText today, P10 → 🔔 only for the estimator (no text)', r);
    r = await SA.bidDueText('today', x);
    ok(toPh(EST).length === 0, 'asked again the same morning → still no text', r);
    r = await SA.bidDueText('eve', Object.assign({}, x, { bidDue: '2026-12-11' }));
    ok(toPh(EST).length === 0 && r.bell, '"due tomorrow" for a P10 → 🔔 only', r);
    r = await SA.bidDueText('today', Object.assign({}, x, { key: 'LEADIN-p9', prio: 9 }));
    ok(toPh(EST).length === 0 && r.bell, 'P9 due today → 🔔 only', r);
    r = await SA.staffDirect(EST, 'GrayCo: ⚠ MANDATORY pre-bid meeting — Clinic — Fri 9 AM', { email: EM.est, link: 'https://crm.grayco-cs.com/#leads', ctx: { type: 'prebid' } });
    ok(toPh(EST).length === 0 && r.bell, 'a pre-bid meeting reminder → 🔔 only', r);
    ok(TR.bidDayText({ prio: 10, due: day, step: 'day', now: Date.parse('2026-12-10T12:30:00Z') }) === false, 'before 7 AM → no text yet');
  }

  console.log('5. job notices → 🔔');
  {
    fresh(); T = Date.parse('2026-12-10T16:00:00Z'); SMS.length = 0;
    let r = await SA.notify({ type: 'system', only: [EM.pat], text: 'Bid from Acme Roofing wins over the estimate pick on Oak job', link: 'https://crm.grayco-cs.com/#projects', thread: 'notice:job' });
    ok(r.sent === 0 && !toPh(PAT).length, 'n_job to a PM → no text', r);
    ok(bellOf(EM.pat).length === 1, 'one 🔔');
    r = await SA.notify({ type: 'system', only: [EM.off], text: 'Bid from Acme Roofing wins over the estimate pick on Oak job', link: 'https://crm.grayco-cs.com/#projects', thread: 'notice:job' });
    ok(r.sent === 0 && r.stMode === 'bell' && !toPh(OFF).length && bellOf(EM.off).length === 1, 'n_job to the office → Bell only, no text', r);
    ok(ST.modeOf({ modes: { n_job: 'text' } }, 'n_job') === 'bell', 'a panel saved before 12/11 (every row "Text") → the new default, Bell only');
    ok(ST.modeOf({ modes: { n_job: 'text' }, dv: 2 }, 'n_job') === 'text', 'an Admin who chooses Text from now on keeps it');
    const v = ST.view({}), row = id => v.rows.find(x => x.id === id);
    ok(row('n_job').def === 'bell' && /new customer lead/.test(row('a_lead').label) /* TEXTDIET 12/16 */ && /Priority 10/.test(row('a_bidreq').label) && /urgent/.test(row('a_approvals').label), 'the panel rows say the new rules', [row('n_job').def, row('a_lead').label]);
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
