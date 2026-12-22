// test_MYSCOPE_fn.mjs [worktree] — patch MYSCOPE, the server (owner 12/8: "Estimator shouldn't get messages for other people's jobs; he
// should only get his jobs he's bidding on, that's it."). Node only; Twilio / KV / people mocked (made-up people, by role only).
//   A. _lib/myscope.js: who is scoped, by position (estimator / PM / field families), never Owners, Executives, the office, Mitigation.
//   B. smsalert.notify() per type with every 📱 switch ON for everyone (the worst case): an Estimator / PM / superintendent / foreman /
//      crew member gets an alert only when the caller named them (mine / only / direct) — never a company-wide lead / customer / sub /
//      missed-call text; an emergency still reaches PM / field (not estimators); Owners and the office keep everything.
//   C. bidDueText: the bid's own estimator only; a PM bidding it → that PM; nobody on it → no text, a 🔔 to the Owners (TEXTRULES; never "every estimator").
//   D. e-mail (notifyprefs mailKeep / filterScope): lead / bid e-mails from the lead-alert list only when the person is named; their
//      approvals / messages always; Owners / office unchanged.
//   E. _lib/lead-roles.js scopeFor: every Estimator → his own leads (the Senior Estimator seat too — coordinator 12/8); an insurance PM
//      → his own unless the Senior Insurance PM seat; Mitigation → insurance; admin / office → all.
//   F. bids@ replies (_lib/bid-replies.js whoFor): the bid's own estimator / PM — the Senior Estimator only on his own bid; a bid nobody
//      is assigned to (held / unsorted) → the owners + the office, never the Senior Estimator seat.
//   G. the daily plan (_lib/plan.js): the Senior Estimator gets only his own bids / sub bids; unassigned ones are the owners' / office's.
// Usage: node tools/tests/test_MYSCOPE_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const FN = path.join(WT, 'netlify/functions');
Object.assign(process.env, { TWILIO_FROM: '+19015550999', CRM_URL: 'https://crm.test', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
['OWNER_EMAILS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'LEAD_ADMINS'].forEach(k => { delete process.env[k]; });
global.fetch = async () => ({ ok: false, status: 404, json: async () => [], text: async () => '[]', headers: { get: () => 'application/json' } });
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const AUTO = require(path.join(FN, '_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const SA = require(path.join(FN, '_lib/smsalert.js'));
/* TEXTDIET (owner 12/16): most staff-text kinds default to 🔔 now; this test is about WHO a text reaches, so — like "every switch ON"
   below — an admin has set every kind to Text in 📱 Texts & e-mails (an explicit choice, which still wins) */
const ST = require(path.join(FN, '_lib/stafftext.js'));
ST.settings = async () => ST.clean({ modes: Object.fromEntries(ST.KINDS.map(k => [k.id, 'text'])), chosen: Object.fromEntries(ST.KINDS.map(k => [k.id, true])), dv: ST.DEFV });
const NP = require(path.join(FN, '_lib/notifyprefs.js'));
const MS = require(path.join(FN, '_lib/myscope.js'));
const LR = require(path.join(FN, '_lib/lead-roles.js'));
const SQ = require(path.join(FN, '_lib/staffquiet.js'));
try { SQ._t && SQ._t.setStore && SQ._t.setStore({ get: async () => null, put: async () => true }); } catch (e) {}

const D = 'grayco-cs.com';
const P = {
  own1: ['owner1@' + D, 'Admin', 'owner', '9015551001'], own2: ['owner2@' + D, 'Admin', 'owner', '9015551002'],
  exec: ['gm@' + D, 'Admin', '', '9015551003'], office: ['frontdesk@' + D, 'Office Manager', '', '9015551004'],
  est1: ['est1@' + D, 'Estimator', '', '9015551005'], est2: ['est2@' + D, 'Estimator', '', '9015551006'],
  pm1: ['pm1@' + D, 'Project Manager', '', '9015551007'], pm2: ['pm2@' + D, 'Project Manager', '', '9015551008'],
  sup: ['super1@' + D, 'Superintendent', '', '9015551009'], fore: ['foreman1@' + D, 'Foreman', '', '9015551010'],
  crew: ['crew1@' + D, 'Laborer', '', '9015551011'], mit: ['mitmgr@' + D, 'Mitigation Manager', '', '9015551012']
};
const E = k => P[k][0], PH = k => P[k][3];
const USERS = Object.keys(P).map((k, i) => ({ id: 'u-' + k, name: 'Person ' + k, email: P[k][0], role: P[k][1], payType: P[k][2], cell: P[k][3], active: true, createdAt: '202' + (i < 2 ? '0' : '3') + '-01-0' + (i % 9 + 1) + 'T12:00:00Z' }));
const STAFF = Object.keys(P).map(k => ({ email: P[k][0], role: /^Admin$/.test(P[k][1]) ? 'admin' : /^Office/.test(P[k][1]) ? 'office' : 'staff', active: true, admin_tier: k === 'exec' ? 'executive' : '', profile: '' }));
/* every switch ON for everyone (the worst case a card / profile could hold) */
const ALLON = { on: true, newAll: true, newMine: true, bids: true, resi: true, lsa: true, emerg: true, cust: 'all', subs: true, missed: true, approvals: true, qOff: true, v: 2,
  set: ['t:on', 't:newAll', 't:bids', 't:resi', 't:lsa', 't:emerg', 't:cust', 't:subs', 't:missed', 't:approvals'], mail: { assigned: true, newAll: true, bids: true, resi: true, lsa: true, emerg: true, missed: true, approvals: true, routed: true } };
ALLON.set = ALLON.set.concat(['m:assigned', 'm:newAll', 'm:bids', 'm:resi', 'm:lsa', 'm:emerg', 'm:missed', 'm:approvals', 'm:routed']);
const SETTINGS = { people: Object.fromEntries(Object.keys(P).map(k => [E(k), Object.assign({ phone: PH(k), name: 'Person ' + k }, JSON.parse(JSON.stringify(ALLON)))])) };
const DAY = Date.parse('2026-12-08T16:00:00Z');   /* a Tuesday, 10 AM Central */
function rig(){
  const kv = { [SA.KEY]: JSON.parse(JSON.stringify(SETTINGS)) }, sent = [];
  Object.assign(SA._D, {
    now: () => DAY, kvGet: async k => kv[k],
    kvCas: async (k, f) => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; },
    send: async (to, body, from) => { sent.push({ to, body, from }); return { ok: true }; },
    paused: async () => false, optouts: async () => ({}), hours: async () => null,
    people: async () => ({ users: USERS, staff: STAFF }), textLog: async () => true
  });
  return { kv, sent };
}
const who = r => { const by = {}; Object.keys(P).forEach(k => { by[PH(k)] = k; }); return r.sent.map(x => by[x.to] || x.to).sort(); };
const SCOPED = ['est1', 'est2', 'pm1', 'pm2', 'sup', 'fore', 'crew'];

(async () => {
  await SA.loadOwners({ users: USERS, staff: STAFF });
  console.log('A. who is scoped (by position)');
  const IX = MS.index({ users: USERS, staff: STAFF }, SA.ownerEmails());
  const fam = k => IX[E(k)] && IX[E(k)].scoped ? IX[E(k)].family : '';
  ok(eq(Object.keys(P).map(fam), ['', '', '', '', 'estimator', 'estimator', 'pm', 'pm', 'field', 'field', 'field', '']),
    'Owners / Executive / office / Mitigation Manager: not scoped · Estimators: estimator · PMs: pm · superintendent / foreman / crew: field', Object.keys(P).map(k => k + '=' + fam(k)));
  ok(MS.person({ email: 'x@' + D, role: 'Estimator' }, { role: 'staff', profile: 'estimator' }, []).family === 'estimator' && MS.person({ email: 'y@' + D, role: 'Assistant PM' }, {}, []).family === 'pm'
    && MS.person({ email: 'z@' + D, role: 'Receptionist' }, {}, []).scoped === false, 'a gc_staff profile counts; an APM is pm; an unknown role is never scoped');

  console.log('B. notify() per type — every switch on for everyone');
  let r = rig(); let o = await SA.notify({ type: 'lead', text: 'new website lead', link: 'https://crm.test/#leads', thread: 'lead:L1' });
  ok(eq(who(r), ['exec', 'mit', 'office', 'own1', 'own2']), 'a company-wide new lead (no one on it): Owners, Executive, office, Mitigation Manager — no Estimator / PM / field', who(r));
  ok(SCOPED.every(k => (o.skipped.scope || []).indexOf(E(k)) >= 0), 'the scoped people are reported as skipped: scope', o.skipped);
  /* BEFORE: a lead / bid / "assigned" alert that named an Estimator / PM / field person texted him. AFTER (PMTEXTONLY, owner 12/18 "He should only
     be getting texts if we assign them to him only … I do not want to bombard my team"): his ONE lead text is the admin / office assignment
     text (smsalert teamAssignText, test_PMTEXTONLY); any other lead alert to him stays in the CRM (skipped.pmTextOnly) — and still never
     reaches anyone else's (the MYSCOPE part, kept). */
  r = rig(); let oL = await SA.notify({ type: 'lead', text: 'lead for est1', thread: 'lead:L2', mine: [E('est1')] });
  ok(who(r).indexOf('est1') < 0 && (oL.skipped.pmTextOnly || []).indexOf(E('est1')) >= 0 && who(r).indexOf('est2') < 0 && who(r).indexOf('pm1') < 0, 'a lead alert naming Estimator 1: CRM only for him (PMTEXTONLY); Estimator 2 / PMs get nothing', { who: who(r), sk: oL.skipped });
  r = rig(); await SA.notify({ type: 'lead', kind: 'bids', text: 'PRIME BID', thread: 'bid:B1', only: SA.lsaAdmins() });
  ok(who(r).indexOf('own1') >= 0 && eq(who(r).filter(k => SCOPED.indexOf(k) >= 0), []), 'a prime bid to the Owners: the "Commercial bids" switch adds no Estimator / PM', who(r));
  r = rig(); oL = await SA.notify({ type: 'lead', kind: 'bids', text: 'bid for est2', thread: 'bid:B2', only: [E('est2')] });
  ok(who(r).indexOf('est2') < 0 && (oL.skipped.pmTextOnly || []).indexOf(E('est2')) >= 0 && who(r).indexOf('est1') < 0, 'a bid sent to Estimator 2 (only): CRM only for him (PMTEXTONLY); Estimator 1 gets nothing (his switch is on)', { who: who(r), sk: oL.skipped });
  r = rig(); await SA.notify({ type: 'cust', text: 'customer texted', thread: 'p:9015557001', mine: [E('pm1'), E('est1')] });
  ok(['pm1', 'est1', 'pm2', 'est2', 'sup', 'fore', 'crew'].every(k => who(r).indexOf(k) < 0) && who(r).indexOf('office') >= 0,
    'a customer text on PM 1 / Estimator 1\'s job: texts the office / Owners only; the team gets a 🔔', who(r));   /* BEFORE→AFTER (PMTEXTSTRICT, owner 12/22) */
  r = rig(); await SA.notify({ type: 'subs', text: 'sub texted', thread: 'p:9015557002', mine: [E('sup')] });
  ok(['sup', 'est1', 'pm1', 'fore', 'crew'].every(k => who(r).indexOf(k) < 0), 'a sub text on the superintendent\'s job: no text to anyone on the team (🔔)', who(r));
  r = rig(); await SA.notify({ type: 'missed', text: 'missed call', thread: 'p:9015557003' });
  ok(SCOPED.every(k => who(r).indexOf(k) < 0) && who(r).indexOf('office') >= 0, 'a missed call: no Estimator / PM / field (the office / Owners have it)', who(r));
  r = rig(); await SA.notify({ type: 'lead', text: '🚨 EMERGENCY water', thread: 'lead:EM1', emergency: true });
  ok(['pm1', 'pm2', 'sup', 'fore', 'crew'].every(k => who(r).indexOf(k) < 0) && who(r).indexOf('office') >= 0 && who(r).indexOf('est1') < 0 && who(r).indexOf('est2') < 0, 'an emergency that names nobody: the office / Owners, not the whole team (the on-call person is named by the emergency chain)', who(r));
  r = rig(); await SA.approvals(E('est1'), 2);
  ok(eq(who(r), []), 'their own approvals: a 🔔, no text', who(r));   /* BEFORE→AFTER (PMTEXTSTRICT, owner 12/22) */
  r = rig(); oL = await SA.notify({ type: 'assigned', text: 'lead assigned to you', thread: 'lead:L9', only: [E('fore')], mine: [E('fore')] });
  ok(eq(who(r), []) && (oL.skipped.pmTextOnly || []).indexOf(E('fore')) >= 0, 'an "assigned" alert to the foreman (not the admin / office assignment text): CRM only, nobody else texted (PMTEXTONLY)', { who: who(r), sk: oL.skipped });
  r = rig(); oL = await SA.notify({ type: 'assigned', pmAsg: true, force: true, text: 'GrayCo: Ann assigned you a lead: Sam Sample · (901) 555-0102 · CRM: https://crm.test/#leads&lead=L9', thread: 'lead:L9:pm:' + E('fore'), only: [E('fore')], mine: [E('fore')] });
  ok(eq(who(r), ['fore']), 'the admin / office assignment text to the foreman: only him', who(r));
  r = rig(); oL = await SA.notify({ type: 'lead', text: 'new job lead', thread: 'lead:L5', mine: [E('pm2')] });
  ok(who(r).indexOf('pm2') < 0 && (oL.skipped.pmTextOnly || []).indexOf(E('pm2')) >= 0 && who(r).indexOf('pm1') < 0 && who(r).indexOf('crew') < 0, 'PM 2\'s lead alert: CRM only for PM 2 (PMTEXTONLY); not PM 1 / crew', { who: who(r), sk: oL.skipped });

  console.log('C. bidDueText (a prime bid\'s due reminder)');
  /* BEFORE: the bid's own estimator / PM got the P10 morning text. AFTER (PMTEXTONLY, owner 12/18): a PM / estimator gets bid reminders in
     the CRM only (🔔) — still only the bid's own person, never every estimator */
  r = rig(); const r7 = await SA.bidDueText('today', { id: 'B7', key: 'B7', title: 'City Hall', bidRole: 'prime', prio: 10 /* BIDTEXTP10 */, bidDue: '2026-12-08T17:00', estimatorEmail: E('est1'), assigneeEmail: E('est1') });
  ok(eq(who(r), []) && r7 && r7.bell === true && r7.pmTextOnly === 1, 'the bid\'s own estimator only, in the CRM (🔔, PMTEXTONLY) — not every estimator, no text', { who: who(r), r7 });
  r = rig(); const r8 = await SA.bidDueText('today', { id: 'B8', key: 'B8', title: 'School', bidRole: 'prime', prio: 10, bidDue: '2026-12-08T17:00', assigneeEmail: E('pm1') });
  ok(eq(who(r), []) && r8 && r8.bell === true && r8.pmTextOnly === 1, 'a PM bidding it → that PM, in the CRM (🔔, PMTEXTONLY)', { who: who(r), r8 });
  r = rig(); const r9 = await SA.bidDueText('today', { id: 'B9', key: 'B9', title: 'County', bidRole: 'prime', prio: 10, bidDue: '2026-12-08T17:00' });
  ok(eq(who(r), []) && r9 && r9.bell === true, 'TEXTRULES: nobody on it → no text (the Owners see it as a 🔔 and assign it), never every estimator', { who: who(r), r9 });

  console.log('D. e-mail');
  rig(); const W = NP.build(SETTINGS, { users: USERS, staff: STAFF }, SA.ownerEmails());
  const mk = (k, kind, ctx) => NP.mailKeep(W, E(k), kind, ctx || {});
  ok(!mk('est1', 'bids') && !mk('est1', 'resi') && !mk('pm1', 'lsa') && !mk('sup', 'newAll') && !mk('crew', 'missed'), 'from the lead-alert list (nobody named): no lead / bid e-mail to an Estimator / PM / field person');
  ok(mk('est1', 'bids', { theirs: [E('est1')] }) && mk('pm1', 'resi', { assigned: [E('pm1')] }) && mk('fore', 'resi', { co: [E('fore')] }), 'named on it (assignee / co-assignee): kept (their switch decides)');
  ok(mk('est1', 'approvals') && mk('pm2', 'routed'), 'their approvals / messages sent to them: kept');
  ok(mk('own1', 'bids') && mk('office', 'resi') && mk('exec', 'lsa') && mk('mit', 'emerg'), 'Owners / office / Executive / Mitigation Manager: unchanged');
  const fs1 = await NP.filterScope([E('est1'), E('est2'), E('own1'), E('office'), 'office@' + D, 'gc@example.com'], { theirs: [E('est2')] }, '');
  ok(eq(fs1.dropped, [E('est1')]) && fs1.keep.indexOf(E('est2')) >= 0 && fs1.keep.indexOf('gc@example.com') >= 0, 'filterScope (an e-mail without a kind): only the scoped person not named is dropped; mailboxes / outside addresses kept', fs1);

  console.log('E. lead-roles scopeFor (the Leads screen\'s rule on the server)');
  ok(LR.scopeFor({ role: 'Estimator', email: E('est1') }, {}, USERS) === 'mine', 'an Estimator → his own leads');
  ok(LR.scopeFor({ role: 'Estimator', email: E('est1'), seniorEstimator: true }, {}, USERS) === 'mine' && LR.scopeFor({ role: 'Senior Estimator', email: E('est1') }, {}, USERS) === 'mine',
    'the Senior Estimator seat → still only his own bids (not every bid)');
  const team = { leadRoles: { insurancePm: { email: E('pm2'), name: 'Person pm2' } } };
  ok(LR.scopeFor({ profile: 'insurance', email: E('pm1'), name: 'Person pm1' }, team, USERS) === 'mine' && LR.scopeFor({ profile: 'insurance', email: E('pm2'), name: 'Person pm2' }, team, USERS) === 'mine',
    'an insurance PM → his own; the Senior Insurance PM seat → his own too (PMOWNWORK)');
  ok(LR.scopeFor({ role: 'Mitigation Manager' }, {}, USERS) === 'insurance' && LR.scopeFor({ role: 'admin' }, {}, USERS) === 'all' && LR.scopeFor({ role: 'Office Manager' }, {}, USERS) === 'all' && LR.scopeFor({ role: 'Project Manager', email: E('pm1') }, {}, USERS) === 'mine',
    'Mitigation → insurance; admin / office → all; a PM → his own');

  console.log('F. bids@ replies — the bid\'s own people; nobody on it → owners + office (never the Senior Estimator seat)');
  const BR = require(path.join(FN, '_lib/bid-replies.js')).make({ env: k => process.env[k] || '', s: v => v == null ? '' : String(v).trim(), low: v => (v == null ? '' : String(v)).trim().toLowerCase(),
    arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date(DAY).toISOString(), sb: async () => ({ ok: false, json: async () => [] }),
    estimatorOf: async () => ({ name: 'Person est1', email: E('est1') }), recipients: async () => [E('office')] });
  const ctx = { users: USERS, leads: [], bidders: {} }, em = l => l.map(x => x.email).sort();
  let w = await BR.whoFor({ id: 'L1', estimator: 'Person est1', estimatorEmail: E('est1') }, ctx);
  ok(eq(em(w), [E('est1')]), 'the Senior Estimator\'s own bid → him only', em(w));
  w = await BR.whoFor({ id: 'L2', estimator: 'Person est2', estimatorEmail: E('est2') }, ctx);
  ok(eq(em(w), [E('est2')]), 'Estimator 2\'s bid → Estimator 2 only — no Senior-seat copy', em(w));
  w = await BR.whoFor({ id: 'L3', hold: { state: 'held', name: 'Person est1', email: E('est1'), field: 'estimator', label: 'Senior Estimator' } }, ctx);
  ok(em(w).indexOf(E('est1')) < 0 && em(w).indexOf(E('est2')) < 0 && [E('own1'), E('own2'), E('office')].every(e => em(w).indexOf(e) >= 0),
    'a held bid ("Suggested: … assigns at 5 PM") / unassigned → the owners + office, not the suggested Senior Estimator', em(w));

  console.log('G. the daily plan — the Senior Estimator gets only his own bids');
  const PL = require(path.join(FN, '_lib/plan.js'));
  const src = { users: USERS.map(u => Object.assign({}, u, { name: u.name })), leads: [
      { id: 'B1', name: 'His bid', leadKind: 'commercial', estimator: 'Person est1', bidDue: '2026-12-09' },
      { id: 'B2', name: 'Held bid', leadKind: 'commercial', bidDue: '2026-12-09', hold: { state: 'held', name: 'Person est1', email: E('est1') } },
      { id: 'B3', name: 'Other bid', leadKind: 'commercial', estimator: 'Person est2', bidDue: '2026-12-09' }],
    gc_sub_bids_email: [{ id: 'S1', status: 'matched', estimator: E('est1') }, { id: 'S2', status: 'unsorted', estimator: '' }, { id: 'S3', status: 'matched', estimator: E('est2') }] };
  const built = PL.build(src, { now: DAY, day: '2026-12-08', owners: [E('own1'), E('own2')], headEstimator: E('est1') });
  const it = k => ((built.plans[E(k)] || {}).items || []).map(x => x.key);
  ok(it('est1').indexOf('bid:B1') >= 0 && it('est1').indexOf('bid:B2') < 0 && it('est1').indexOf('bid:B3') < 0, 'Senior Estimator: his bid, not the held / unassigned one or Estimator 2\'s', it('est1'));
  const sbl = k => ((built.plans[E(k)] || {}).items || []).filter(x => /^subbids:/.test(x.key)).map(x => x.label).join(' | ');
  ok(/\b1 sub bid\b/.test(sbl('est1')) && /\b1 sub bid\b/.test(sbl('est2')), 'sub bids: each estimator only his own (1 each)', [sbl('est1'), sbl('est2')]);
  ok(/no estimator/.test(sbl('own1')) && /no estimator/.test(sbl('office')), 'the unsorted sub bid → the owners / office to sort', [sbl('own1'), sbl('office')]);

  console.log('\nMYSCOPE_fn ' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL crashed ' + (e && e.stack || e)); process.exit(1); });
