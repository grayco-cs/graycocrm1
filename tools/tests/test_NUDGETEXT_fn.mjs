// test_NUDGETEXT_fn.mjs — patch NUDGETEXT, the server side (owner 12/16: "when I nudge someone do they get the text and whatever
// message I say … I want those alerts to be texts"; "no nudge at night, wait till next morning for employees"; "only admin can nudge";
// the button is now "📌 Follow up"). appr-away op notify kind 'nudge':
//   • only an admin may send one (role, never a name); the person followed up gets ONE staff text with the typed note + the job;
//   • a PM / APM / superintendent / estimator gets it — an admin / Owner gets the To-Do only (no text, no push);
//   • push on → still a text; no daily cap, no 24 h de-dupe (a person typed it); a repeat texts again with (×N);
//   • employee quiet hours (6 PM – 7 AM): held, sent at 7 AM by the existing held-texts run (smsalert.flushHeld);
//   • staff only: a customer is never texted. 📱 Staff texts row 'nudge' is fixed on Text and never digested.
// Made-up people, mocked KV / Twilio / push. Usage: node tools/tests/test_NUDGETEXT_fn.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), FN = path.join(HERE, '..', '..', 'netlify', 'functions');
process.env.TWILIO_FROM = '+19015550999'; process.env.CRM_URL = 'https://crm.test'; delete process.env.SMS_ALERTS_OFF;
const ST = require(path.join(FN, '_lib', 'stafftext.js'));
const SA = require(path.join(FN, '_lib', 'smsalert.js'));
const SQ = require(path.join(FN, '_lib', 'staffquiet.js'));
const SP = require(path.join(FN, '_lib', 'staffpush.js'));
const portal = require(path.join(FN, 'portal.js'));
const AA = require(path.join(FN, 'appr-away.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };

const USERS = [
  { name: 'Olive Owner', email: 'olive@grayco-cs.com', role: 'admin', phone: '901-555-0001', active: true },
  { name: 'Adam Second', email: 'adam@grayco-cs.com', role: 'Admin', phone: '901-555-0002', active: true },
  { name: 'Pat Manager', email: 'pat@grayco-cs.com', role: 'Project Manager', phone: '901-555-0003', active: true },
  { name: 'Erin Estimator', email: 'erin@grayco-cs.com', role: 'Estimator', phone: '901-555-0004', active: true }
];
const CUSTOMER = { name: 'Cora Customer', email: 'cora.customer@example.com', phone: '901-555-0077' };
/* Wed 2026-12-16 10 AM Central; 8 PM Central; Thu 7:05 AM Central */
const DAY = Date.parse('2026-12-16T16:00:00Z'), EVE = Date.parse('2026-12-17T02:00:00Z'), MORN = Date.parse('2026-12-17T13:05:00Z');
let T = DAY; const kv = {}; const sent = [], pushed = []; let pushOn = false;
const kvCas = async (k, f) => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; };
Object.assign(ST._D, { now: () => T, kvGet: async k => kv[k], kvCas });
Object.assign(SA._D, { now: () => T, kvGet: async k => kv[k], kvCas, send: async (to, body) => { sent.push({ to, body }); return { ok: true }; },
  paused: async () => false, optouts: async () => ({}), consentNo: async () => false, people: async () => ({ users: USERS, staff: [] }), hours: async () => null, textLog: async () => true });
SQ.settings = async () => Object.assign({}, SQ.DEF);
SP.send = async (to, payload) => { pushed.push({ to, payload }); return pushOn ? { to: to.slice(), none: [], held: [] } : { to: [], none: to.slice(), held: [] }; };
portal._core.crmData = async () => ({ users: USERS, customers: [CUSTOMER] });
const reset = () => { Object.keys(kv).forEach(k => delete kv[k]); sent.length = 0; pushed.length = 0; ST._reset(); T = DAY; pushOn = false; };
const admin = { ok: true, email: 'olive@grayco-cs.com', admin: true, name: 'Olive Owner' }, pm = { ok: true, email: 'pat@grayco-cs.com', admin: false, role: 'Project Manager' };
const NOTE = 'call the homeowner today';
const fu = (to, o) => Object.assign({ op: 'notify', to, kind: 'nudge', link: '#job/PJ1', title: 'Follow-up from Olive: Call the customer — Sample Kitchen Job', body: NOTE, key: 'NUDGE_J_PJ1_x:1' }, o || {});
const toPat = () => sent.filter(x => String(x.to).replace(/\D/g, '').slice(-10) === '9015550003');

(async () => {
  console.log('1. an admin follows up with a PM → exactly one text to the PM, with the note and the job');
  reset();
  let a = await AA._act(fu('Pat Manager'), admin), r = a.out;
  ok(sent.length === 1 && toPat().length === 1, 'one text, to the PM\'s cell', { sent, r });
  ok(sent[0] && sent[0].body.includes(NOTE) && sent[0].body.includes('Sample Kitchen Job'), 'it carries the note and the job name', sent[0]);
  ok(sent[0] && /Follow-up from Olive/.test(sent[0].body) && !/nudge/i.test(sent[0].body), 'worded "Follow-up from Olive" (no "nudge")', sent[0]);
  ok(r.ok && (r.texted || []).indexOf('pat@grayco-cs.com') >= 0, 'the answer says texted', r);

  console.log('2. the PM has phone push on → still texted (push may go too)');
  reset(); pushOn = true;
  r = (await AA._act(fu('pat@grayco-cs.com'), admin)).out;
  ok(toPat().length === 1, 'texted even with push on', { sent, r });

  console.log('3. 8 PM: an employee is not texted at night — held, sent at 7 AM with the note');
  reset(); T = EVE;
  r = (await AA._act(fu('Pat Manager'), admin)).out;
  ok(sent.length === 0, 'no text at 8 PM', sent);
  ok((r.held || []).indexOf('pat@grayco-cs.com') >= 0 || (r.textHeld || []).indexOf('pat@grayco-cs.com') >= 0, 'the answer says it waits for 7 AM', r);
  T = MORN; await SA.flushHeld();
  ok(toPat().length === 1 && toPat()[0].body.includes(NOTE), '7 AM: one text with the note', sent);
  await SA.flushHeld(); ok(toPat().length === 1, 'sent once (a second run sends nothing more)', sent.length);

  console.log('4. no daily cap, no 24 h de-dupe: seven follow-ups in a day all text; a repeat texts again with ×N');
  reset();
  for (let i = 1; i <= 7; i++) { T += 3 * 60e3; await AA._act(fu('Pat Manager', { title: 'Follow-up from Olive: Call the customer — Job ' + i, key: 'NUDGE_J_P' + i + '_x:1' }), admin); }
  ok(toPat().length === 7, 'the 7th follow-up still texts', toPat().length);
  T += 60e3; await AA._act(fu('Pat Manager'), admin); T += 60e3; await AA._act(fu('Pat Manager', { title: 'Follow-up from Olive: Call the customer — Sample Kitchen Job (×2)', key: 'NUDGE_J_PJ1_x:2' }), admin);
  ok(toPat().length === 9 && /\(×2\)/.test(toPat()[8].body), 'the repeat texts again, with (×2)', toPat().slice(-2));

  console.log('5. no note → the reason is texted');
  reset();
  await AA._act(fu('Pat Manager', { title: 'Follow-up from Olive: Update the stage — Sample Kitchen Job', body: '' }), admin);
  ok(toPat().length === 1 && /Update the stage/.test(toPat()[0].body) && /Sample Kitchen Job/.test(toPat()[0].body), 'the reason and the job', sent);

  console.log('6. never a customer');
  reset();
  for (const to of [CUSTOMER.name, CUSTOMER.email, CUSTOMER.phone]) await AA._act(fu(to), admin);
  ok(sent.length === 0 && pushed.length === 0, 'a customer name / e-mail / phone → nothing sent', { sent, pushed });

  console.log('7. only an admin may follow up');
  reset();
  a = await AA._act(fu('Erin Estimator'), pm);
  ok(a.status === 403 && sent.length === 0 && pushed.length === 0, 'a PM sending one → refused (403), nothing sent', a);

  console.log('8. who is texted: an admin gets the To-Do only; an estimator is texted');
  reset();
  r = (await AA._act(fu('Adam Second'), admin)).out;
  ok(sent.length === 0 && pushed.length === 0, 'an admin followed up → 0 texts, no push (the To-Do only)', { sent, pushed, r });
  r = (await AA._act(fu('Erin Estimator'), admin)).out;
  ok(sent.length === 1 && /9015550004/.test(String(sent[0].to).replace(/\D/g, '')) && sent[0].body.includes(NOTE), 'an estimator → one text with the note', sent);

  console.log('9. 📱 Staff texts: the follow-up row is fixed on Text, never in the digest; an owner turning it off changes nothing');
  ok(ST.BY.nudge && ST.BY.nudge.fixed && !ST.BY.nudge.digest, 'kind nudge: fixed, not digested', ST.BY.nudge);
  ok(ST.classifyNotice({ kind: 'nudge', title: 'x' }) === 'nudge', 'classifyNotice(kind nudge) → nudge');
  reset();
  await ST.save({ modes: { nudge: 'off', n_info: 'off' }, digest: { on: true, channel: 'text', hour: 16 } }, 'olive@grayco-cs.com');
  ok(ST.modeOf(await ST.settings(true), 'nudge') === 'text', 'saved "off" → still text');
  await AA._act(fu('Pat Manager'), admin);
  ok(toPat().length === 1, 'texted with the digest on and the row "off"', sent);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
