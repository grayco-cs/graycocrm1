// test_BIDTEXTP10_fn.mjs [worktree] — patch BIDTEXTP10 (owner 12/9): the bid-deadline reminder TEXTS go only for a Priority 10 lead.
// Node only, offline: made-up bids and people (by role), the clock, the store, Twilio and the To-Dos are stubs — nothing is sent.
//   A. _lib/bidremind.js (bond / sealed / pre-bid / prequal / questions / the BID is due ladder):
//      P10 → the text; P9 → no text, the CRM To-Do as before; no priority → no text; a lead raised to 10 → the step it is in now is
//      texted at once (no second To-Do) and later steps too; a priority lost to "Medium" with "Priority 8 → 10" in its history counts.
//   B. smsalert.bidDueText (the "BID DUE TODAY / IN 1 HOUR / TOMORROW" text): P10 → texted; P9 / none → no text, and the people who
//      would have been texted are still named (so the e-mail skips them exactly as before — no new e-mail); nothing written; staff
//      quiet hours still hold a P10 text; raised to 10 → texted.
//   TEXTRULES (owner 12/11) narrows both: a text only the morning (7 AM on) a Priority 10 bid is due, to the person assigned on it;
//   every other step → a 🔔. The checks below assert that.
// Usage: node tools/tests/test_BIDTEXTP10_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const FN = path.join(WT, 'netlify/functions');
Object.assign(process.env, { TWILIO_FROM: '+19015550999', CRM_URL: 'https://crm.test', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
['OWNER_EMAILS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'LEAD_ADMINS'].forEach(k => { delete process.env[k]; });
globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => [], text: async () => '[]', headers: { get: () => 'application/json' } });
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const AUTO = require(path.join(FN, '_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const BR = require(path.join(FN, '_lib/bidremind.js')), BD = require(path.join(FN, '_lib/bid-due.js')), PR = require(path.join(FN, '_lib/planroom.js'));
const SA = require(path.join(FN, '_lib/smsalert.js'));
const SQ = require(path.join(FN, '_lib/staffquiet.js'));
SQ.settings = async () => SQ.clean(null);   /* the default staff quiet hours (employees 6 PM, Owners 9 PM → 7 AM) — no database */

/* ── A. the requirement ladder ── */
const addDays = (d, n) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)).toISOString().slice(0, 10); };
const DUE = addDays(BD.nowWall().slice(0, 10), 20), at = (day, hm) => BD.wallToEpoch(day + 'T' + hm);
const F = { bidDue: DUE + 'T10:30', bidBond: '5%', delivery: 'Sealed bid; delivered to 1 Demo Plaza, Demo City, TN' };
const mk = (id, extra) => Object.assign({ id, name: 'Demo Renovations ' + id, stage: 'Bidding', bidDue: F.bidDue, estimator: 'Demo Estimator', estimatorEmail: 'est@grayco-cs.com', dueToCompany: 'Demo Housing', bidRole: 'prime',
  leadExtra: { planRoom: { fields: F, checklist: PR.checklist(F, []) } } }, extra || {});
const OWNERS = [{ slot: 1, email: 'owner1@grayco-cs.com' }, { slot: 2, email: 'owner2@grayco-cs.com' }];
let STORE = {}, NOW = 0, TEXTS = [], TODOS = [], BELLS = [];
const deps = { now: () => NOW, kvCas: async (k, f) => { const v = f(JSON.parse(JSON.stringify(STORE[k] || null))); if (v !== undefined) STORE[k] = v; return v; },
  people: async () => ({ users: [], staff: [] }), owners: async () => OWNERS, tasks: async () => TODOS.filter(t => t.done),
  bell: async (to, o) => { BELLS.push({ to, key: o.key, title: o.title }); return true; },   /* TEXTRULES 4 */
  notify: async o => { TEXTS.push(o); return { sent: o.only.length, to: o.only }; }, todo: async (x, to) => { TODOS.push({ id: x.tid, to, step: x.st.k, done: false }); return true; } };
const fresh = () => { STORE = {}; TEXTS = []; TODOS = []; BELLS.length = 0; };
const runAt = async (day, hm, leads) => { NOW = at(day, hm); const n0 = TEXTS.length, t0 = TODOS.length; const r = await BR.run({ leads, items: [] }, deps); return { r, texts: TEXTS.slice(n0), todos: TODOS.slice(t0) }; };
const D7 = addDays(DUE, -7), D3 = addDays(DUE, -3);

(async () => {
  /* TEXTRULES 4 (owner 12/11): a bid reminder TEXT only the morning (7 AM on) a Priority 10 bid is due, to the person assigned on it;
     the 7 / 3 / 1-day steps and anything below 10 → a 🔔 (and the CRM To-Do as before). */
  console.log('A. bid requirement reminders (bond / sealed / the BID is due)');
  fresh(); let g = await runAt(D7, '08:05', [mk('L_P10', { priority: 10 })]);
  ok(g.texts.length === 0 && BELLS.length === 3 && g.r.list.every(x => /morning a Priority 10 bid is due/.test(x.noText)), 'priority 10, the 7-day step → no text, a 🔔 each (TEXTRULES)', { texts: g.texts.map(t => t.text), BELLS });
  ok(g.todos.length === 3 && g.todos.every(t => t.to.length === 3), 'priority 10 → the CRM To-Dos too (estimator + Owner 1 / Owner 2)', g.todos);
  g = await runAt(addDays(DUE, -1), '08:05', [mk('L_P10', { priority: 10 })]);
  ok(g.texts.length === 0, 'priority 10, TOMORROW → no text', g.texts.map(t => t.text));
  g = await runAt(DUE, '06:40', [mk('L_P10', { priority: 10 })]);
  ok(g.texts.length === 0, 'priority 10, the due day before 7 AM → no text yet', g.texts.map(t => t.text));
  g = await runAt(DUE, '07:05', [mk('L_P10', { priority: 10 })]);
  ok(g.texts.length === 1 && /^GrayCo ⏰ Demo Renovations L_P10 · bid due .*:\n• TODAY: BID BOND/.test(g.texts[0].text) && /• TODAY: SEALED bid/.test(g.texts[0].text) && /• TODAY: the BID is due/.test(g.texts[0].text),
    'priority 10, the morning it is due (7 AM on) → ONE text (BID BOND, SEALED bid, the BID is due)', g.texts.map(t => t.text));
  ok(g.texts.length === 1 && eq(g.texts[0].only, ['est@grayco-cs.com']), 'the text → the estimator assigned on it only (the Owners: their To-Do / 🔔)', g.texts.map(t => t.only));
  g = await runAt(DUE, '09:05', [mk('L_P10', { priority: 10 })]);
  ok(g.texts.length === 0, 'the same morning, a later run → no repeat', g.texts.length);

  fresh(); g = await runAt(D7, '08:05', [mk('L_P9', { priority: 9 })]);
  ok(g.texts.length === 0, 'priority 9 → no text', g.texts);
  ok(g.todos.length === 3 && g.todos.every(t => t.to.join() === 'est@grayco-cs.com,owner1@grayco-cs.com,owner2@grayco-cs.com'), 'priority 9 → the CRM To-Do reminders still made, for the same people', g.todos);
  ok(g.r.list.length === 3 && g.r.list.every(x => x.texts === 0 && /priority 9/.test(x.noText)) && g.r.sent === 0 && g.r.todos === 3, 'priority 9 → the run says why (no text: priority 9)', g.r);
  g = await runAt(D7, '09:15', [mk('L_P9', { priority: 9 })]);
  ok(g.texts.length === 0 && g.todos.length === 0, 'priority 9, a later run the same step → nothing new (no To-Do churn)', g);
  g = await runAt(DUE, '07:05', [mk('L_P9', { priority: 9 })]);
  ok(g.texts.length === 0, 'priority 9 on the due day → no text', g.texts);

  fresh(); g = await runAt(D7, '08:05', [mk('L_NONE')]);
  ok(g.texts.length === 0 && g.todos.length === 3, 'no priority → no text (the To-Dos stay)', g);
  fresh(); g = await runAt(D7, '08:05', [mk('L_BAD', { priority: 'Medium' })]);
  ok(g.texts.length === 0 && g.todos.length === 3, 'a priority that is not 1–10 ("Medium") and no history → no text', g.texts);
  fresh(); g = await runAt(DUE, '07:05', [mk('L_KEEP', { priority: 'Medium', activity: [{ type: 'priority', text: 'Priority 8 → 10' }] })]);
  ok(g.texts.length === 1, 'the priority lost to "Medium" — its history says 10 (PRIOKEEP) → texted the morning it is due', g.texts.length);
  fresh(); g = await runAt(DUE, '07:05', [mk('L_NOEST', { priority: 10, estimator: '', estimatorEmail: '' })]);
  ok(g.texts.length === 0, 'priority 10 due today but nobody assigned on it → no text (the To-Do / 🔔)', g.texts);
  ok(BR.prioOf({ priority: 10 }) === 10 && BR.prioOf({ priority: '10' }) === 10 && BR.prioOf({ priority: 0 }) === 0 && BR.prioOf({}) === 0 && BR.prioOf(null) === 0 && BR.prioOf({ priority: 11 }) === 0, 'prioOf: 1–10 only, anything else = none');

  console.log('A2. a lead raised to 10 later');
  fresh(); g = await runAt(D7, '08:05', [mk('L_UP', { priority: 7 })]);
  ok(g.texts.length === 0 && g.todos.length === 3, 'priority 7 at the 7-day step → no text, the To-Dos', g);
  g = await runAt(D7, '08:15', [mk('L_UP', { priority: 10 })]);
  ok(g.texts.length === 0 && g.todos.length === 0, 'raised to 10 at the 7-day step → still no text (not the due day), no second To-Do', { texts: g.texts.map(t => t.text), todos: g.todos });
  g = await runAt(D3, '08:05', [mk('L_UP', { priority: 10 })]);
  ok(g.texts.length === 0 && g.todos.length === 3, 'the 3-day step → no text (its To-Dos as before)', g.texts.map(t => t.text));
  g = await runAt(addDays(DUE, -1), '08:05', [mk('L_UP', { priority: 6 })]);
  ok(g.texts.length === 0 && g.todos.length === 3, 'lowered to 6 → no text; the To-Dos go on', g);
  g = await runAt(DUE, '07:05', [mk('L_UP', { priority: 6 })]);
  ok(g.texts.length === 0, 'priority 6 the morning it is due → no text', g.texts);
  g = await runAt(DUE, '08:15', [mk('L_UP', { priority: 10 })]);
  ok(g.texts.length === 1 && /TODAY: BID BOND/.test(g.texts[0].text) && g.todos.length === 0, 'raised to 10 the morning it is due → texted at once (read on the run), no second To-Do', { texts: g.texts.map(t => t.text), todos: g.todos });
  ok(STORE[BR.KEY] && Object.keys(STORE[BR.KEY].nt || {}).length >= 3, 'state: the steps claimed with no text are remembered (nt)', STORE[BR.KEY] && STORE[BR.KEY].nt);

  /* ── B. the bid due text (smsalert.bidDueText) — the real notify(), Twilio / KV / people stubbed ── */
  console.log('B. "BID DUE …" text (bidDueText)');
  const PPL = { own1: ['owner1@grayco-cs.com', 'Admin', 'owner', '9015551001'], own2: ['owner2@grayco-cs.com', 'Admin', 'owner', '9015551002'], est1: ['est1@grayco-cs.com', 'Estimator', '', '9015551005'] };
  const USERS = Object.keys(PPL).map((k, i) => ({ id: 'u-' + k, name: 'Person ' + k, email: PPL[k][0], role: PPL[k][1], payType: PPL[k][2], cell: PPL[k][3], active: true, createdAt: '202' + (i < 2 ? '0' : '3') + '-01-0' + (i + 1) + 'T12:00:00Z' }));
  const STAFF = Object.keys(PPL).map(k => ({ email: PPL[k][0], role: /^Admin$/.test(PPL[k][1]) ? 'admin' : 'staff', active: true, profile: '' }));
  const SET = { people: Object.fromEntries(Object.keys(PPL).map(k => [PPL[k][0], { phone: PPL[k][3], name: 'Person ' + k, on: true, newMine: true, v: 2, set: ['t:on'] }])) };
  let CLOCK = Date.parse('2026-12-08T16:00:00Z');   /* a Tuesday, 10 AM Central */
  const rig = () => { const kv = { [SA.KEY]: JSON.parse(JSON.stringify(SET)) }, sent = [];
    Object.assign(SA._D, { now: () => CLOCK, kvGet: async k => kv[k],
      kvCas: async (k, f) => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; },
      send: async (to, body, from) => { sent.push({ to, body, from }); return { ok: true }; }, paused: async () => false, optouts: async () => ({}), hours: async () => null,
      people: async () => ({ users: USERS, staff: STAFF }), textLog: async () => true });
    return { kv, sent }; };
  await SA.loadOwners({ users: USERS, staff: STAFF });
  const bid = (id, prio) => Object.assign({ id, key: id, title: 'City Hall ' + id, bidRole: 'prime', bidDue: '2026-12-08T17:00', estimatorEmail: PPL.est1[0], assigneeEmail: PPL.est1[0],
    assignedBy: 'Person own1' /* PMLSA (owner 12/18): the estimator was put on it by an admin (no record / automation → no text) */ }, prio == null ? {} : { prio });
  let r = rig(), res = await SA.bidDueText('today', bid('B10', 10));
  /* BEFORE→AFTER (PMTEXTONLY, owner 12/18): a P10 "BID DUE TODAY" texted the estimator; now a PM / APM / estimator (by role) gets
     bid reminders as a 🔔 only — his one lead text is the assignment text. (Section A stubs notify; in the real run the bidremind
     text is stKind 'a_bidreq', which smsalert.notify turns into a 🔔 for a team member the same way.) */
  ok(r.sent.length === 0 && res.bell === true && res.pmTextOnly === 1 && eq(res.to, []), 'priority 10 → the estimator gets a 🔔, no text (PMTEXTONLY)', { sent: r.sent, res });
  r = rig(); const sk0 = JSON.stringify(r.kv[SA.SKEY] || null); res = await SA.bidDueText('today', bid('B9', 9));
  ok(r.sent.length === 0, 'priority 9 → no text', r.sent);
  /* BEFORE→AFTER (PMTEXTONLY): noText said "priority 9"; the estimator is now dropped first, so it gives the CRM-only reason. */
  ok(eq(res.to, []) && res.sent === 0 && res.bell === true && /priority 9|owner 12\/18/.test(res.noText), 'priority 9 → no text, a 🔔 (nobody texted, so the e-mail goes to everyone on it)', res);
  ok(JSON.stringify(r.kv[SA.SKEY] || null) === sk0, 'priority 9 → nothing written to the text state (no rate-limit / held entry)', r.kv[SA.SKEY]);
  r = rig(); res = await SA.bidDueText('today', bid('BN'));
  ok(r.sent.length === 0 && /not set|owner 12\/18/.test(res.noText), 'no priority → no text', { sent: r.sent, res });   /* BEFORE→AFTER (PMTEXTONLY): the reason may be the CRM-only one */
  r = rig(); await SA.bidDueText('eve', bid('BUP', 8)); const s1 = r.sent.length; await SA.bidDueText('today', bid('BUP', 10));
  /* BEFORE→AFTER (PMTEXTONLY): raised to 10 → texted; now still a 🔔 only for the estimator. */
  ok(s1 === 0 && r.sent.length === 0, 'a lead raised to 10 → still no text to the estimator (🔔, PMTEXTONLY)', r.sent);
  CLOCK = Date.parse('2026-12-09T01:30:00Z');   /* Tue 7:30 PM Central — the employee quiet hours (6 PM) */
  r = rig(); res = await SA.bidDueText('eve', bid('BQE', 10));
  ok(r.sent.length === 0 && res.bell === true && eq(res.to, []), 'TEXTRULES: priority 10 "due tomorrow" (eve) → no text, a 🔔', res);
  r = rig(); res = await SA.bidDueText('today', Object.assign(bid('BQ', 10), { bidDue: '2026-12-08T21:00' }));
  /* BEFORE→AFTER (PMTEXTONLY): held until 7 AM; now nothing is held for the estimator (a 🔔 only). */
  ok(r.sent.length === 0 && !(res.skipped && arr(res.skipped.held).length) && res.bell === true, 'priority 10 due today, in the staff quiet hours → no text and nothing held (🔔, PMTEXTONLY)', res);
  r = rig(); res = await SA.bidDueText('eve', bid('BQ9', 9));
  ok(r.sent.length === 0 && !(res.skipped && res.skipped.held) && eq(res.to, []), 'priority 9 in the quiet hours → nothing held; the e-mail exactly as before (held people were e-mailed)', res);

  console.log('\nBIDTEXTP10_fn ' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL crashed ' + (e && e.stack || e)); process.exit(1); });
function arr(v){ return Array.isArray(v) ? v : []; }
