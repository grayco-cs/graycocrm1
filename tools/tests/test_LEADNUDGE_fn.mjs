// test_LEADNUDGE_fn.mjs [worktree] — patch LEADNUDGE, the server part (owner 12/10 on the 🚨 Leads at risk card: "be able to push the
// notification or switch PMs/estimators on the job etc"). Offline: the real _lib/leadnudge.js, route.js, staffpush.js / staffquiet.js
// rules and bid-inbox.js ?lwnudge=1; the cloud, the clock, the 🔔 post and the text are swapped here (recorded, never sent).
// Made-up people and leads; roles only.
//   A. work hours: ONE 🔔 notice to the lead's PM (who nudged, the lead, what is late, a link), a push attempt, ONE text; never the customer
//   B. again 20 minutes later → 429 (nothing new); 61 minutes later → a second nudge; the lead's own lwNudge.at also counts
//   C. quiet hours (an employee at 7 PM, a Saturday): the 🔔 notice, the push HELD for the 7 AM bundle, no text, nothing else held
//   D. ⚙ "In the CRM only" → the notice only; the estimator when there is no PM; nobody on the lead / not staff / one's own → no nudge
//   E. bid-inbox ?lwnudge=1: admins and the office (by role) only; a PM gets 403
//   F. lead-watch.js: a 🔁 Switch (lwSwitch) restarts the clock for the new person only; a nudge is not a contact
// Usage: timeout 900 node tools/tests/test_LEADNUDGE_fn.mjs <worktree>
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'PORTAL_VAPID_PUBLIC', 'PORTAL_VAPID_PRIVATE', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);
process.env.CRM_URL = 'https://crm.grayco-cs.com';
const LN = require(path.join(FN, '_lib/leadnudge.js')), RT = require(path.join(FN, '_lib/route.js')), SQ = require(path.join(FN, '_lib/staffquiet.js'));
const LW = require(path.join(FN, '_lib/lead-watch.js')), AW = require(path.join(FN, '_lib/away.js'));

/* the world (made up) */
const OWN = 'owner@grayco-cs.com', PM = 'pm@grayco-cs.com', EST = 'est@grayco-cs.com', OFF = 'office@grayco-cs.com';
const PEOPLE = { [OWN]: 'Demo Owner', [PM]: 'Demo PM', [EST]: 'Demo Estimator', [OFF]: 'Demo Office' };
const ix = { byEmail: {}, byId: {}, byName: {}, byUid: {}, uid: {}, role: {}, admin: {} };
Object.keys(PEOPLE).forEach((e, i) => { ix.byEmail[e] = { email: e, name: PEOPLE[e] }; ix.byName[PEOPLE[e].toLowerCase()] = e; ix.uid[e] = 'u' + i; ix.byUid['u' + i] = e; ix.admin[e] = e === OWN; });
let T = Date.parse('2026-12-10T10:00:00-06:00');   /* a Thursday, 10 AM Central */
const KV = {}, POSTS = [], TEXTS = [], HELD = [];
let TARGET = 'assignee';
Object.assign(LN._D, {
  now: () => T,
  kvCas: async (k, f) => { const v = f(KV[k] === undefined ? null : JSON.parse(JSON.stringify(KV[k]))); if (v !== undefined && v !== null) KV[k] = v; return { ok: true }; },
  index: async () => ix,
  post: async m => { POSTS.push(m); return true; },
  target: async () => TARGET,
  textsOn: async () => true,
  quiet: async (e, ms) => SQ.quietFor(ms, SQ.DEF, e, { [OWN]: true }),
  text: async (e, body) => { TEXTS.push({ e, body }); return { sent: 1 }; }
});
/* the real staffpush rule: quiet → held for 7 AM (staffquiet), else the push (no VAPID keys here: "not set up") */
SQ.settings = async () => SQ.DEF; SQ.owners = async () => ({ [OWN]: true }); SQ.D.now = () => T;
SQ.hold = async (emails, rec) => { [].concat(emails).forEach(e => HELD.push({ e, title: rec.title })); return { held: [].concat(emails).length }; };
AW.activeNow = async () => ({});
const at = h => new Date(T - h * 3600e3).toISOString();
const lead = o => Object.assign({ id: 'LN_1', name: 'Website lead — Sample Home A', contactName: 'Sample Home A', phone: '(901) 555-0101', email: 'home-a@sample.test', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true,
  stage: 'New Lead', createdAt: at(40), pm: 'Demo PM', pmEmail: PM, assignedAt: at(34), companyId: 'construction' }, o || {});
const actor = { email: OWN, name: 'Demo Owner' };

console.log('A. work hours: the PM is nudged');
let r = await LN.nudge(lead(), actor);
ok('A1 ok, to the PM, by the Owner', r.ok && r.rec.to === 'Demo PM' && r.rec.field === 'pm' && r.rec.by === 'Demo Owner' && r.rec.at === new Date(T).toISOString(), r);
const m = POSTS[0] || {};
ok('A2 ONE 🔔 notice naming the PM: who nudged, the lead, what is late, a link to the lead', POSTS.length === 1 && m.notify[0].e === PM && /@Demo PM — Demo Owner nudged you about the lead “Website lead — Sample Home A”/.test(m.text) && /has not contacted them — assigned 34 h ago/.test(m.text) && m.text.indexOf('/#leads&lead=LN_1') > 0 && m.source === 'lead-nudge', m);
ok('A3 a push attempt (no phone keys in this test → "not set up"), ONE text to the PM in work hours', /not set up/.test(r.rec.how.push) && r.rec.how.text === 'sent' && TEXTS.length === 1 && TEXTS[0].e === PM && /Demo asks you to reach out to the lead/.test(TEXTS[0].body) && TEXTS[0].body.length <= 300, { how: r.rec.how, TEXTS });
ok('A4 never the customer: no customer phone / e-mail in the notice or the text, only staff were contacted', !/555-0101|sample\.test/.test(m.text + TEXTS.map(x => x.body).join(' ')) && TEXTS.every(x => PEOPLE[x.e]));

console.log('B. once an hour');
T += 20 * 60e3;
r = await LN.nudge(lead(), actor);
ok('B1 20 minutes later → 429, with when it was nudged and when it can be again; nothing new sent', !r.ok && r.code === 429 && r.last === new Date(T - 20 * 60e3).toISOString() && Date.parse(r.next) === T + 40 * 60e3 && POSTS.length === 1 && TEXTS.length === 1, r);
T += 41 * 60e3;
r = await LN.nudge(lead(), actor);
ok('B2 61 minutes after the first → a second nudge', r.ok && POSTS.length === 2 && TEXTS.length === 2, r);
r = await LN.nudge(lead({ id: 'LN_2', lwNudge: { at: new Date(T - 5 * 60e3).toISOString(), by: 'Demo Owner' } }), actor);
ok('B3 the lead\'s own lwNudge (5 minutes ago, another computer) also counts', !r.ok && r.code === 429 && POSTS.length === 2, r);

console.log('C. quiet hours');
T = Date.parse('2026-12-10T19:00:00-06:00');
r = await LN.nudge(lead({ id: 'LN_3' }), actor);
ok('C1 7 PM (the PM is an employee): the 🔔 notice now, the push held for the 7 AM bundle, no text', r.ok && POSTS.length === 3 && /held for 7 AM/.test(r.rec.how.push) && /outside work hours/.test(r.rec.how.text) && TEXTS.length === 2 && HELD.length === 1 && HELD[0].e === PM, { how: r.rec && r.rec.how, HELD });
T = Date.parse('2026-12-12T11:00:00-06:00');   /* Saturday */
r = await LN.nudge(lead({ id: 'LN_4' }), actor);
ok('C2 Saturday: the same (notice now, push at 7 AM, no text)', r.ok && /held/.test(r.rec.how.push) && /outside work hours/.test(r.rec.how.text) && TEXTS.length === 2 && HELD.length === 2, r.rec && r.rec.how);

console.log('D. routing and who');
T = Date.parse('2026-12-14T10:00:00-06:00');   /* Monday 10 AM */
TARGET = 'crm';
r = await LN.nudge(lead({ id: 'LN_5' }), actor);
ok('D1 ⚙ "In the CRM only" → the 🔔 notice only (no push, no text)', r.ok && /CRM only/.test(r.rec.how.push) && /CRM only/.test(r.rec.how.text) && TEXTS.length === 2 && HELD.length === 2 && POSTS.length === 5, r.rec && r.rec.how);
TARGET = 'assignee';
ok('D2 route.js knows "lead_nudge": the person assigned (default) or the CRM only; never e-mail', RT.targetOf('lead_nudge', {}) === 'assignee' && RT.kindOf('lead_nudge').crmOnly === true && RT.route('lead_nudge', { settings: {}, assignee: [PM] }).to.length === 0 && RT.clean({ targets: { lead_nudge: 'crm' } }).targets.lead_nudge === 'crm');
r = await LN.nudge(lead({ id: 'LN_6', pm: '', pmEmail: '', estimator: 'Demo Estimator' }), actor);
ok('D3 no PM → the estimator', r.ok && r.rec.to === 'Demo Estimator' && r.rec.field === 'estimator' && TEXTS[TEXTS.length - 1].e === EST, r);
r = await LN.nudge(lead({ id: 'LN_7', pm: 'Demo PM', pmEmail: EST }), actor);
ok('D4 the name wins over an e-mail left from an earlier person', r.ok && TEXTS[TEXTS.length - 1].e === PM, r);
const n0 = POSTS.length;
const r1 = await LN.nudge(lead({ id: 'LN_8', pm: '', pmEmail: '', assignedAt: '' }), actor), r2 = await LN.nudge(lead({ id: 'LN_9', pm: 'Some Sub', pmEmail: 'sub@roofsub.test' }), actor), r3 = await LN.nudge(lead({ id: 'LN_10', pm: 'Demo Owner', pmEmail: OWN }), actor);
ok('D5 nobody on the lead / not GrayCo staff / one\'s own lead → no nudge, nothing sent', !r1.ok && /Nobody/.test(r1.why) && !r2.ok && /not active GrayCo staff/.test(r2.why) && !r3.ok && POSTS.length === n0, { r1, r2, r3 });

console.log('E. bid-inbox ?lwnudge=1');
const BI = require(path.join(FN, 'bid-inbox.js'));
let WHO = { ok: true, email: PM, name: 'Demo PM', role: 'pm', admin: false, office: false };
BI._test.staffAuth = async () => WHO;
const call = async body => { const x = await BI.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer t' }, queryStringParameters: { lwnudge: '1' }, body: JSON.stringify(body) }); return { code: x.statusCode, j: JSON.parse(x.body || '{}') }; };
let h = await call({ lead: lead({ id: 'LN_20' }) });
ok('E1 a PM (not an admin / the office) → 403, nothing sent', h.code === 403 && POSTS.length === n0, h);
WHO = { ok: true, email: OFF, name: 'Demo Office', role: 'office', admin: false, office: true };
h = await call({ lead: lead({ id: 'LN_20' }) });
ok('E2 the office → 200, the PM nudged', h.code === 200 && h.j.ok && h.j.rec.to === 'Demo PM' && POSTS.length === n0 + 1, h);
WHO = { ok: true, email: OWN, name: 'Demo Owner', role: 'admin', admin: true, office: false };
h = await call({ lead: lead({ id: 'LN_20' }) });
ok('E3 an admin right after → 429 with an error to show', h.code === 429 && /already this hour/.test(h.j.error), h);
h = await call({});
ok('E4 no lead → 400', h.code === 400, h);

console.log('F. the clock (lead-watch.js)');
const NOW = Date.parse('2026-12-14T16:00:00Z');
const base = lead({ id: 'LN_30', createdAt: new Date(NOW - 60 * 3600e3).toISOString(), assignedAt: new Date(NOW - 50 * 3600e3).toISOString(), activity: [{ type: 'assign', text: 'Assigned to Demo PM', at: new Date(NOW - 50 * 3600e3).toISOString(), by: 'Demo Owner' }] });
const sw = Object.assign({}, base, { pm: 'Demo PM Two', assignedAt: new Date(NOW - 1 * 3600e3).toISOString(), activity: base.activity.concat([{ type: 'assign', text: 'Assigned to Demo PM Two', at: new Date(NOW - 3600e3).toISOString(), by: 'Demo Owner' }]) });
const sw2 = Object.assign({}, sw, { lwSwitch: { at: new Date(NOW - 3600e3).toISOString(), by: 'Demo Owner', field: 'pm', from: 'Demo PM', to: 'Demo PM Two' } });
const sw3 = Object.assign({}, sw2, { pm: 'Demo PM Three' });
ok('F1 before: 50 h → pm48', (LW.risk(base, NOW) || {}).k === 'pm48', LW.risk(base, NOW));
ok('F2 a switch without lwSwitch keeps the first assignment (the earliest-stamp rule) — still at risk', (LW.risk(sw, NOW) || {}).k === 'pm48');
ok('F3 with the Switch record: the new PM\'s clock starts at the switch → off the card for now; at switch + 25 h → pm24 again', LW.risk(sw2, NOW) === null && (LW.risk(sw2, NOW + 24 * 3600e3) || {}).k === 'pm24');
ok('F4 the record counts only while that person is still on the lead', (LW.risk(sw3, NOW) || {}).k === 'pm48');
const nd = Object.assign({}, base, { lwNudge: { at: new Date(NOW - 600e3).toISOString(), by: 'Demo Owner', to: 'Demo PM' }, lwNudgeLog: [{ at: new Date(NOW - 600e3).toISOString(), by: 'Demo Owner' }] });
ok('F5 a nudge is not a contact and does not change the clear fingerprint', (LW.risk(nd, NOW) || {}).k === 'pm48' && LW.clearSig(nd) === LW.clearSig(base));

const bad = R.filter(x => !x).length;
console.log('\n' + (R.length - bad) + '/' + R.length + ' passed');
process.exit(bad ? 1 : 0);
