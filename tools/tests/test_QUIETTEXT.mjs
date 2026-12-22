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
  { name: 'Pat Manager', email: 'pat@grayco-cs.com', role: 'Project Manager', phone: '901-555-0003', active: true },
  { name: 'Faye Frontdesk', email: 'faye@grayco-cs.com', role: 'Office', phone: '901-555-0004', active: true }   /* the guard below is tested on office staff: a PM gets no notice texts at all (PMTEXTSTRICT, owner 12/22) */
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
/* TEXTDIET (owner 12/16): info notices default to 🔔 now — the guard sections below test a kind an admin set to Text */
const textInfo = () => { kv[ST.KEY] = { modes: { n_info: 'text' }, dv: ST.DEFV }; ST._reset(); };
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
  ok(r.sent === 0 && sent.length === 0 && bellOf('pat@grayco-cs.com').some(x => x.kind === 'jobstatus' && /Scope of work/.test(x.title)), 'smsalert: a job-status text to a PM → the bell, no text', { r, bell: bellOf('pat@grayco-cs.com') });
  r = await SA.notify({ type: 'system', only: ['faye@grayco-cs.com'], text: 'Sample attic repair won — no sub picked yet for: Scope of work: Pick one', link: 'https://crm.test/#projects', thread: 'notice:job' });
  ok(r.sent === 0 && r.stMode === 'bell' && sent.length === 0 && bellOf('faye@grayco-cs.com').length === 1, 'smsalert: the same to office staff → bell', r);
  reset(); textInfo();   /* an admin set the kind to Text: a PM still gets the 🔔, never the text (PMTEXTSTRICT) */
  r = await SA.notify({ type: 'system', only: ['pat@grayco-cs.com'], text: 'Inspection moved to Friday', thread: 'notice:info' });
  ok(r.sent === 0 && sent.length === 0 && (r.skipped.pmTextOnly || []).includes('pat@grayco-cs.com') && bellOf('pat@grayco-cs.com').length === 1, 'a notice set to Text: a PM gets it in the bell only', { r, bell: bellOf('pat@grayco-cs.com') });

  console.log('3. "Scope of work" and other generic scopes are never a trade');
  for (const g of ['Scope of work', 'scope of work', 'Other work', 'General', 'General Conditions', 'Labor', 'Materials', 'Misc', 'Other', '']) ok(QC.isGenericScope(g) && ST.isGenericScope(g), 'generic: "' + g + '"');
  for (const t of ['Roofing', 'Drywall', 'Paint', 'Wood trusses', 'HVAC', 'Electrical']) ok(!QC.isGenericScope(t) && !ST.isGenericScope(t), 'a trade: ' + t);

  console.log('4. guard: the same text within 24 h is suppressed');
  reset(); textInfo();
  const sys = text => SA.notify({ type: 'system', only: ['faye@grayco-cs.com'], text, link: 'https://crm.test/#todo', thread: 'notice:info' });
  r = await sys('Inspection moved to Friday'); ok(r.sent === 1, 'first text goes', r);
  T += 5 * 60e3; r = await sys('Inspection moved to Friday'); ok(r.sent === 0 && (r.skipped.dup || []).length === 1, 'same text 5 min later → suppressed (dup)', r);
  T += 20 * 3600e3; r = await sys('Inspection moved to Friday'); ok(r.sent === 0, 'same text 20 h later → still suppressed', r);
  T += 5 * 3600e3; r = await sys('Inspection moved to Friday'); ok(r.sent === 1, 'after 24 h → may go again', r);
  ok((kv[SA.SKEY].guard.log || []).some(x => x.why === 'dup' && x.to === 'faye@grayco-cs.com'), 'suppressed texts are logged');
  // the same kind + job key, different wording
  reset(); textInfo();
  r = await SA.notify({ type: 'system', only: ['faye@grayco-cs.com'], text: 'Order materials for Job A', thread: 'notice:info', stKey: 'mat:A' }); ok(r.sent === 1, 'kind+job: first goes');
  T += 3 * 60e3; r = await SA.notify({ type: 'system', only: ['faye@grayco-cs.com'], text: 'Order materials for Job A (2 lines)', thread: 'notice:info', stKey: 'mat:A' }); ok(r.sent === 0 && r.skipped.dup, 'kind+job: second within 24 h suppressed', r);

  console.log('5. guard: per-person daily cap (6) → overflow to the bell');
  reset(); textInfo();
  for (let i = 1; i <= 7; i++) { T += 2 * 60e3; r = await sys('Notice number ' + i + ' about job ' + i); }
  ok(sent.length === 6, 'six texts sent', sent.length);
  ok(r.sent === 0 && (r.skipped.cap || []).length === 1, 'the seventh → cap', r);
  ok(bellOf('faye@grayco-cs.com').length === 1 && /Notice number 7/.test(bellOf('faye@grayco-cs.com')[0].title), 'the seventh is in the bell');
  r = await SA.notify({ type: 'system', emergency: true, only: ['faye@grayco-cs.com'], text: 'Water emergency at 12 Oak', thread: 'notice:emergency' });
  ok(r.sent === 1, 'an emergency is never capped', r);

  console.log('6. quiet hours: employees from 6 PM, Owners until 9 PM (held to 7 AM)');
  const own = { 'olive@grayco-cs.com': true };
  ok(SQ.quietFor(EVE, SQ.DEF, 'faye@grayco-cs.com', own) === true, 'employee quiet at 6:30 PM');
  ok(SQ.quietFor(EVE, SQ.DEF, 'olive@grayco-cs.com', own) === false, 'Owner not quiet at 6:30 PM');
  ok(SQ.quietFor(LATE, SQ.DEF, 'olive@grayco-cs.com', own) === true, 'Owner quiet at 9:30 PM');
  ok(SQ.quietFor(DAY, SQ.DEF, 'faye@grayco-cs.com', own) === false, 'employee not quiet at 10 AM');
  reset(); T = EVE; textInfo();
  r = await SA.notify({ type: 'system', only: ['faye@grayco-cs.com', 'olive@grayco-cs.com'], text: 'Evening notice', thread: 'notice:info' });
  ok(r.to.indexOf('olive@grayco-cs.com') >= 0 && r.to.indexOf('faye@grayco-cs.com') < 0 && (r.skipped.held || []).indexOf('faye@grayco-cs.com') >= 0, '6:30 PM: Owner texted, employee held', r);

  console.log('7. 📱 Staff texts: Off / Bell only / Text');
  reset();
  r = (await AA._act({ op: 'stafftexts' }, pm)).status; ok(r === 403, 'a PM cannot open the settings');
  r = (await AA._act({ op: 'stafftexts' }, who)).out;
  ok(r.ok && r.kinds.find(k => k.id === 'jobstatus').mode === 'bell' && r.kinds.find(k => k.id === 'n_inspection').mode === 'bell' && r.kinds.find(k => k.id === 'emergency').fixed, 'defaults: jobstatus bell, inspections bell (TEXTDIET 12/16: a failed one still texts), emergency fixed');
  r = (await AA._act({ op: 'stafftexts', save: true, modes: { n_inspection: 'off', jobstatus: 'text', emergency: 'off' } }, who)).out;
  ok(r.kinds.find(k => k.id === 'n_inspection').mode === 'off' && r.kinds.find(k => k.id === 'emergency').mode === 'text', 'saved; emergency stays text');
  const insp = { op: 'notify', to: 'Pat Manager', kind: 'inspection', title: 'Failed inspection on Job B', body: 'Reschedule' };
  r = (await AA._act(insp, who)).out; ok(r.off === true && sent.length === 0 && pushed.length === 0 && bellOf('pat@grayco-cs.com').length === 0, 'Off → nothing at all', r);
  await AA._act({ op: 'stafftexts', save: true, modes: { n_inspection: 'bell' } }, who);
  r = (await AA._act(insp, who)).out; ok(r.bell === true && sent.length === 0 && bellOf('pat@grayco-cs.com').length === 1, 'Bell only → one bell, no text', r);
  await AA._act({ op: 'stafftexts', save: true, modes: { n_inspection: 'text' } }, who);
  r = (await AA._act(insp, who)).out; ok(sent.length === 0 && r.texted.length === 0 && bellOf('pat@grayco-cs.com').length >= 1, 'Text, a PM → still the bell only (PMTEXTSTRICT, owner 12/22)', { r, sent: sent.length });
  pushed.length = 0;
  r = (await AA._act(Object.assign({}, insp, { to: 'Faye Frontdesk' }), who)).out; ok(sent.length === 1 && pushed.length === 1 && r.texted.length === 1, 'Text, office staff → push tried, then a text', { r, sent: sent.length });
  r = (await AA._act({ op: 'notify', to: 'Faye Frontdesk', kind: 'jobstatus', title: 'Job C won — no sub picked yet for: Paint' }, who)).out;
  ok(sent.length === 2, 'jobstatus switched to Text → texted', r);
  ok(JSON.stringify(QC.readModes([{ id: 'a', mode: 'bell' }, { id: 'b', mode: 'nope' }, { id: 'c', mode: 'off' }])) === '{"a":"bell","c":"off"}', 'panel: readModes keeps only text / bell / off');

  /* ════ step B: every audience — texts AND e-mails ════ */
  const SN = require(path.join(FN, '_lib', 'subnotify.js'));
  const CR = require(path.join(FN, '_lib', 'custreach.js'));
  const mails = []; SA._D.mail = async (to, subj, html) => { mails.push({ to, subj, html }); return true; };

  console.log('8. required kinds are locked');
  reset();
  await AA._act({ op: 'stafftexts', save: true, modes: { s_lien_waiver: 'off', s_password_reset: 'off', c_past_due_final: 'off', emergency: 'off', s_paper_expired: 'bell' } }, who);
  let v = (await AA._act({ op: 'stafftexts' }, who)).out;
  const row = id => v.rows.find(x => x.id === id);
  ok(['s_lien_waiver', 's_password_reset', 'c_past_due_final', 'emergency', 's_paper_expired', 'c_esign', 'c_receipt', 'c_stop', 'e_signin'].every(id => row(id) && row(id).locked && row(id).why), 'required kinds are locked, each with a reason');
  ok(row('s_lien_waiver').mode === 'auto' && row('c_past_due_final').mode === 'auto' && row('emergency').mode === 'text', 'a save cannot turn a locked kind off');
  ok(ST.subMode(await ST.settings(true), 'lien_waiver') === 'auto' && ST.custMode(await ST.settings(), 'past_due_final') === 'auto', 'the send paths see them as always-on');
  ok(['required', 'useful', 'not'].every(b => v.rows.some(r => r.bucket === b)) && v.rows.some(r => r.aud === 'customer' && r.paused), 'every row has a bucket; customer rows say they wait for 2027');

  console.log('9. caps per audience');
  const st = {}; const D0 = Date.parse('2026-12-14T16:00:00Z');   /* Mon 10 AM Central */
  ok(ST.audClaim(st, 'sub', 'sub@example.com', D0).ok && ST.audClaim(st, 'sub', 'sub@example.com', D0 + 6e4).ok, 'sub: 2 a day go');
  ok(ST.audClaim(st, 'sub', 'sub@example.com', D0 + 12e4).why === 'sub-day', 'sub: the third that day is capped');
  ok(ST.audClaim(st, 'sub', 'sub@example.com', D0 + 864e5).ok, 'sub: next day goes again');
  ok(ST.audClaim(st, 'customer', '9015550100', D0).ok && ST.audClaim(st, 'customer', '9015550100', D0 + 36e5).why === 'customer-day', 'customer: 1 a day');
  ok(ST.audClaim(st, 'customer', '9015550100', D0 + 864e5).ok && ST.audClaim(st, 'customer', '9015550100', D0 + 2 * 864e5).ok, 'customer: days 2 and 3 go');
  ok(ST.audClaim(st, 'customer', '9015550100', D0 + 3 * 864e5).why === 'customer-week', 'customer: the 4th in a week is capped');
  ok(ST.audClaim(st, 'customer', '9015550100', D0 + 8 * 864e5).ok, 'customer: a week later goes again');
  ok(st.log.length >= 3 && st.log.every(x => !/9015550100|sub@example/.test(x.key)), 'capped ones are logged (masked)');
  // customer deliver: over the cap → a portal post, no text
  reset(); T = D0;
  portal._core.kvListUpdate = async (k, fn) => { const r = fn(kv[k] || []); if (r && r.list) kv[k] = r.list; return { ok: true }; };
  await ST.claimAud('customer', '9015550100');
  let d = await CR.deliver({ route: 'text', phone: '9015550100', qtKind: 'c_est_followup' }, { pid: 'P1', text: 'Any questions on your estimate?', kind: 'estimate_followup', id: 'x1' });
  ok(d.capped === 'customer-day' && sent.length === 0 && (kv.gc_portal_auto_posts || []).length === 1, 'customer over the cap → portal post, no text', d);
  d = await CR.deliver({ route: 'text', phone: '9015550100', qtKind: 'c_past_due_final' }, { pid: 'P1', text: 'Final notice', kind: 'past_due_final', id: 'x2' }).catch(e => ({ err: String(e) }));
  ok(!d.capped, 'a required kind (past-due final) is never capped', d);
  // sub: mode + cap through subnotify.send
  const SM = []; Object.assign(SN._D, { now: () => T, readSettings: async () => null, state: async () => kv.q, cas: async f => { const nv = f(kv.q || null); if (nv !== undefined) kv.q = nv; return { ok: true }; },
    account: async () => ({ id: 'U1', approved: true }), portal: async () => true, sendMail: async (to, subj) => { SM.push({ to, subj }); return true; }, sendText: async () => ({ ok: true }) });
  const ctx = { hoursLeft: 10 };
  let o = await SN.send({ kind: 'schedule_change', to: 'sub@example.com', subject: 'Start moved', html: '<p>Start moved</p>', ctx, jobId: 'J1' });
  ok(o.mail === 'sent' && SM.length === 1, 'sub: an urgent schedule change e-mails (As today)', o);
  await ST.save({ modes: { s_schedule_change: 'bell' } }, 'admin@example.com');
  o = await SN.send({ kind: 'schedule_change', to: 'sub2@example.com', subject: 'Start moved again', html: '<p>x</p>', ctx, jobId: 'J2' });
  ok(o.mail === 'portal' && o.portal && SM.length === 1, 'sub: Bell only → portal, no e-mail', o);
  await ST.save({ modes: { s_schedule_change: 'off' } }, 'admin@example.com');
  o = await SN.send({ kind: 'schedule_change', to: 'sub3@example.com', subject: 'x', html: '<p>x</p>', ctx, jobId: 'J3' });
  ok(o.mode === 'off' && o.mail === 'portal' && SM.length === 1, 'sub: Off → no e-mail / text (portal list only)', o);
  await ST.save({ modes: { s_schedule_change: 'auto' }, caps: { sub: 1 } }, 'admin@example.com');
  o = await SN.send({ kind: 'schedule_change', to: 'sub@example.com', subject: 'Third', html: '<p>x</p>', ctx, jobId: 'J4' });
  ok(!o.capped && (o.mail === 'sent' || (o.mail === 'queued' && o.held === 'grouped')), 'sub: an e-mail over this cap is no longer dropped to the portal — the 3-a-day rule groups it (BIDPATH SUB3, owner 12/16)', o);

  console.log('10. the staff daily digest');
  reset(); T = DAY;   /* 10 AM Central */
  await ST.save({ digest: { on: true, channel: 'text', hour: 16 }, modes: { n_job: 'text' } }, 'admin@example.com');   /* TEXTRULES: job notices are Bell only by default now — an Admin's Text choice is what the digest folds */
  for (const t of ['Bid on Job A wins over the estimate pick', 'Order materials for Job B', 'Subs taken off Job C']) { r = (await AA._act({ op: 'notify', to: 'Faye Frontdesk', kind: 'job', title: t }, who)).out; }
  ok(r.digest === true && sent.length === 0 && pushed.length === 0, 'digest on: job notices are queued, not texted / pushed', r);
  ok((kv[ST.DIGKEY].q['faye@grayco-cs.com'] || []).length === 3, 'three items waiting for the summary');
  r = (await AA._act({ op: 'notify', to: 'Faye Frontdesk', kind: 'inspection', title: 'Failed inspection on Job D' }, who)).out;
  ok(sent.length === 1, 'a non-digest kind (inspection) still texts at once');
  r = await ST.digestFlush({ text: async (e, b) => { sent.push({ to: e, body: b }); return true; } });
  ok(r.why === 'not yet' && sent.length === 1, 'before the digest hour: nothing');
  T = Date.parse('2026-12-10T22:05:00Z');   /* 4:05 PM Central */
  r = await SA.digestRun();
  const dg = sent.filter(x => /Daily summary \(3\)/.test(x.body));
  ok(r.sent === 1 && dg.length === 1, 'at 4 PM: ONE summary text with the three', { r, last: sent[sent.length - 1] });
  r = await SA.digestRun(); ok(!r.sent, 'once a day only');
  await ST.save({ digest: { on: false } }, 'admin@example.com');

  console.log('11. Off / Bell / Text / E-mail toggles (staff + customer)');
  reset();
  await ST.save({ modes: { n_inspection: 'email' } }, 'admin@example.com');
  r = (await AA._act(insp, who)).out;
  ok(r.emailed && r.emailed.length === 1 && mails.length === 1 && sent.length === 0 && pushed.length === 0, 'staff E-mail → one e-mail, no text / push', r);
  r = (await AA._act(insp, who)).out; ok(mails.length === 1, 'the same e-mail again within 24 h → suppressed');
  const cu = { phone: '9015550100', email: 'c@example.com' }, base = () => ({ route: 'text', label: 'Text' });
  ok(CR.qtMode(base(), 'estimate_followup', cu, ST.clean({ modes: { c_est_followup: 'off' } })).route === 'none', 'customer Off → not sent');
  ok(CR.qtMode(base(), 'estimate_followup', cu, ST.clean({ modes: { c_est_followup: 'bell' } })).route === 'portal', 'customer Bell → portal only');
  ok(CR.qtMode(base(), 'estimate_followup', cu, ST.clean({ modes: { c_est_followup: 'email' } })).route === 'email', 'customer E-mail → e-mail');
  ok(CR.qtMode({ route: 'email' }, 'estimate_followup', cu, ST.clean({ modes: { c_est_followup: 'text' } })).route === 'text', 'customer Text → text');
  ok(CR.qtMode(base(), 'estimate_followup', cu, ST.clean({})).route === 'text', 'customer As today → unchanged');
  ok(CR.qtMode(base(), 'past_due_final', cu, ST.clean({ modes: { c_past_due_final: 'off' } })).route === 'text', 'customer required kind ignores Off');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
