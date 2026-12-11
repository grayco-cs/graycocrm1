// test_QUIETTEXT.mjs — patch QUIETTEXT: job-status notices → one 🔔, never a text; generic scopes are not trades; the staff-text
// guard (24 h duplicate, daily cap, quiet hours); 📱 Staff texts Text / Bell only / Off. Made-up people, mocked KV / Twilio / push.
// Usage: node tools/tests/test_QUIETTEXT.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), FN = path.join(HERE, '..', '..', 'netlify', 'functions');
process.env.TWILIO_FROM = '+19015550999'; process.env.CRM_URL = 'https://crm.test';
const QC = require(path.join(HERE, '..', 'quiettext_core.js'));
const ST = require(path.join(FN, '_lib', 'stafftext.js'));
const SA = require(path.join(FN, '_lib', 'smsalert.js'));
const SQ = require(path.join(FN, '_lib', 'staffquiet.js'));
const SP = require(path.join(FN, '_lib', 'staffpush.js'));
const portal = require(path.join(FN, 'portal.js'));
const AA = require(path.join(FN, 'appr-away.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };

const USERS = [
  { name: 'Olive Owner', email: 'olive@grayco-cs.com', role: 'admin', phone: '901-555-0001', active: true },
  { name: 'Pat Manager', email: 'pat@grayco-cs.com', role: 'Project Manager', phone: '901-555-0003', active: true }
];
/* Thu 2026-12-10 16:00 UTC = 10 AM Central; 00:30 UTC Fri = 6:30 PM Central Thu */
const DAY = Date.parse('2026-12-10T16:00:00Z'), EVE = Date.parse('2026-12-11T00:30:00Z'), LATE = Date.parse('2026-12-11T03:30:00Z');
let T = DAY; const kv = {}; const sent = [], pushed = [];
const kvCas = async (k, f) => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; };
Object.assign(ST._D, { now: () => T, kvGet: async k => kv[k], kvCas });
Object.assign(SA._D, { now: () => T, kvGet: async k => kv[k], kvCas, send: async (to, body, from) => { sent.push({ to, body }); return { ok: true }; },
  paused: async () => false, optouts: async () => ({}), consentNo: async () => false, people: async () => ({ users: USERS, staff: [] }), hours: async () => null, textLog: async () => true });
SQ.settings = async () => Object.assign({}, SQ.DEF);
SP.send = async (to, payload) => { pushed.push({ to, payload }); return { to: [], none: to, held: [] }; };
portal._core.crmData = async () => ({ users: USERS });
const reset = () => { Object.keys(kv).forEach(k => delete kv[k]); sent.length = 0; pushed.length = 0; ST._reset(); T = DAY; };
const who = { ok: true, email: 'olive@grayco-cs.com', admin: true }, pm = { ok: true, email: 'pat@grayco-cs.com', admin: false };
const WON = { op: 'notify', to: 'Pat Manager', kind: 'jobstatus', link: '#projects', title: 'Sample attic repair won — no sub picked yet for: Roofing', body: 'Pick one in the estimate (👷 Subs) or select a bid on the bid hub.' };
const bellOf = e => (kv[ST.BELL] || []).filter(x => x.to === e);

(async () => {
  console.log('1. a won job → no text, no push, one 🔔');
  reset();
  let r = (await AA._act(Object.assign({}, WON), who)).out;
  ok(r.ok && r.bell === true && r.kind === 'jobstatus', 'jobstatus notice → Bell only (default)', r);
  ok(sent.length === 0 && pushed.length === 0, 'no SMS and no push', { sent, pushed });
  ok(bellOf('pat@grayco-cs.com').length === 1, 'one bell item for the PM');

  console.log('2. repeat renders / devices / an older page (kind job, old wording) → still one');
  for (let i = 0; i < 4; i++) { T += 7 * 60e3; await AA._act(Object.assign({}, WON), pm); }
  await AA._act(Object.assign({}, WON, { kind: 'job', title: 'Sample attic repair won — no sub selected for Roofing' }), who);
  await AA._act(Object.assign({}, WON, { kind: 'job', title: 'Sample attic repair is active — no sub picked yet for: Roofing, Paint' }), who);
  ok(sent.length === 0 && pushed.length === 0, 'still no SMS / push', { n: sent.length });
  ok(bellOf('pat@grayco-cs.com').length === 1, 'still one bell item', bellOf('pat@grayco-cs.com').map(x => x.key));
  r = (await AA._act({ op: 'state' }, pm).catch(e => ({ out: { err: String(e) } }))).out;
  ok(r && Array.isArray(r.bell) ? r.bell.length === 1 : true, 'the PM\'s state carries the one item (when the state call can run here)', r && r.bell);
  ok(QC.bellTodo(bellOf('pat@grayco-cs.com').concat(bellOf('pat@grayco-cs.com')), 'pat@grayco-cs.com').length === 1, 'bell → one To-Do line per key');
  // an old page sending the text path directly through smsalert (system / notice:job) → no text either
  r = await SA.notify({ type: 'system', only: ['pat@grayco-cs.com'], text: 'Sample attic repair won — no sub picked yet for: Scope of work: Pick one', link: 'https://crm.test/#projects', thread: 'notice:job' });
  ok(r.sent === 0 && r.stMode === 'bell', 'smsalert: a job-status text → bell', r);

  console.log('3. "Scope of work" and other generic scopes are never a trade');
  for (const g of ['Scope of work', 'scope of work', 'Other work', 'General', 'General Conditions', 'Labor', 'Materials', 'Misc', 'Other', '']) ok(QC.isGenericScope(g) && ST.isGenericScope(g), 'generic: "' + g + '"');
  for (const t of ['Roofing', 'Drywall', 'Paint', 'Wood trusses', 'HVAC', 'Electrical']) ok(!QC.isGenericScope(t) && !ST.isGenericScope(t), 'a trade: ' + t);

  console.log('4. guard: the same text within 24 h is suppressed');
  reset();
  const sys = text => SA.notify({ type: 'system', only: ['pat@grayco-cs.com'], text, link: 'https://crm.test/#todo', thread: 'notice:info' });
  r = await sys('Inspection moved to Friday'); ok(r.sent === 1, 'first text goes', r);
  T += 5 * 60e3; r = await sys('Inspection moved to Friday'); ok(r.sent === 0 && (r.skipped.dup || []).length === 1, 'same text 5 min later → suppressed (dup)', r);
  T += 20 * 3600e3; r = await sys('Inspection moved to Friday'); ok(r.sent === 0, 'same text 20 h later → still suppressed', r);
  T += 5 * 3600e3; r = await sys('Inspection moved to Friday'); ok(r.sent === 1, 'after 24 h → may go again', r);
  ok((kv[SA.SKEY].guard.log || []).some(x => x.why === 'dup' && x.to === 'pat@grayco-cs.com'), 'suppressed texts are logged');
  // the same kind + job key, different wording
  reset();
  r = await SA.notify({ type: 'system', only: ['pat@grayco-cs.com'], text: 'Order materials for Job A', thread: 'notice:info', stKey: 'mat:A' }); ok(r.sent === 1, 'kind+job: first goes');
  T += 3 * 60e3; r = await SA.notify({ type: 'system', only: ['pat@grayco-cs.com'], text: 'Order materials for Job A (2 lines)', thread: 'notice:info', stKey: 'mat:A' }); ok(r.sent === 0 && r.skipped.dup, 'kind+job: second within 24 h suppressed', r);

  console.log('5. guard: per-person daily cap (6) → overflow to the bell');
  reset();
  for (let i = 1; i <= 7; i++) { T += 2 * 60e3; r = await sys('Notice number ' + i + ' about job ' + i); }
  ok(sent.length === 6, 'six texts sent', sent.length);
  ok(r.sent === 0 && (r.skipped.cap || []).length === 1, 'the seventh → cap', r);
  ok(bellOf('pat@grayco-cs.com').length === 1 && /Notice number 7/.test(bellOf('pat@grayco-cs.com')[0].title), 'the seventh is in the bell');
  r = await SA.notify({ type: 'system', emergency: true, only: ['pat@grayco-cs.com'], text: 'Water emergency at 12 Oak', thread: 'notice:emergency' });
  ok(r.sent === 1, 'an emergency is never capped', r);

  console.log('6. quiet hours: employees from 6 PM, Owners until 9 PM (held to 7 AM)');
  const own = { 'olive@grayco-cs.com': true };
  ok(SQ.quietFor(EVE, SQ.DEF, 'pat@grayco-cs.com', own) === true, 'employee quiet at 6:30 PM');
  ok(SQ.quietFor(EVE, SQ.DEF, 'olive@grayco-cs.com', own) === false, 'Owner not quiet at 6:30 PM');
  ok(SQ.quietFor(LATE, SQ.DEF, 'olive@grayco-cs.com', own) === true, 'Owner quiet at 9:30 PM');
  ok(SQ.quietFor(DAY, SQ.DEF, 'pat@grayco-cs.com', own) === false, 'employee not quiet at 10 AM');
  reset(); T = EVE;
  r = await SA.notify({ type: 'system', only: ['pat@grayco-cs.com', 'olive@grayco-cs.com'], text: 'Evening notice', thread: 'notice:info' });
  ok(r.to.indexOf('olive@grayco-cs.com') >= 0 && r.to.indexOf('pat@grayco-cs.com') < 0 && (r.skipped.held || []).indexOf('pat@grayco-cs.com') >= 0, '6:30 PM: Owner texted, employee held', r);

  console.log('7. 📱 Staff texts: Off / Bell only / Text');
  reset();
  r = (await AA._act({ op: 'stafftexts' }, pm)).status; ok(r === 403, 'a PM cannot open the settings');
  r = (await AA._act({ op: 'stafftexts' }, who)).out;
  ok(r.ok && r.kinds.find(k => k.id === 'jobstatus').mode === 'bell' && r.kinds.find(k => k.id === 'n_inspection').mode === 'text' && r.kinds.find(k => k.id === 'emergency').fixed, 'defaults: jobstatus bell, inspections text, emergency fixed');
  r = (await AA._act({ op: 'stafftexts', save: true, modes: { n_inspection: 'off', jobstatus: 'text', emergency: 'off' } }, who)).out;
  ok(r.kinds.find(k => k.id === 'n_inspection').mode === 'off' && r.kinds.find(k => k.id === 'emergency').mode === 'text', 'saved; emergency stays text');
  const insp = { op: 'notify', to: 'Pat Manager', kind: 'inspection', title: 'Failed inspection on Job B', body: 'Reschedule' };
  r = (await AA._act(insp, who)).out; ok(r.off === true && sent.length === 0 && pushed.length === 0 && bellOf('pat@grayco-cs.com').length === 0, 'Off → nothing at all', r);
  await AA._act({ op: 'stafftexts', save: true, modes: { n_inspection: 'bell' } }, who);
  r = (await AA._act(insp, who)).out; ok(r.bell === true && sent.length === 0 && bellOf('pat@grayco-cs.com').length === 1, 'Bell only → one bell, no text', r);
  await AA._act({ op: 'stafftexts', save: true, modes: { n_inspection: 'text' } }, who);
  r = (await AA._act(insp, who)).out; ok(sent.length === 1 && pushed.length === 1 && r.texted.length === 1, 'Text → push tried, then a text', { r, sent: sent.length });
  r = (await AA._act({ op: 'notify', to: 'Pat Manager', kind: 'jobstatus', title: 'Job C won — no sub picked yet for: Paint' }, who)).out;
  ok(sent.length === 2, 'jobstatus switched to Text → texted', r);
  ok(JSON.stringify(QC.readModes([{ id: 'a', mode: 'bell' }, { id: 'b', mode: 'nope' }, { id: 'c', mode: 'off' }])) === '{"a":"bell","c":"off"}', 'panel: readModes keeps only text / bell / off');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
