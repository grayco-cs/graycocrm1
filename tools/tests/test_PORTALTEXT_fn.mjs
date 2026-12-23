// test_PORTALTEXT_fn.mjs <build-dir> — patch PORTALTEXT (owner 12/9): a customer's portal message → the job's PM gets a text from the
// GrayCo Text number with a reply code; the PM answers by text with the code and it posts in the job's portal thread.
// Offline: the custportal world (in-memory Supabase / Resend, made-up people and jobs); every text goes to a fake sender — nobody is
// contacted. Covers:
//   1. customer message → the PM's text (job, customer, message, code; from TWILIO_FROM); no plain alert text besides; nothing to the customer
//   2. three quick messages → ONE text, one code, the three messages in it (~2 min bundle); a later message reuses the thread's code
//   3. coded reply "CODE- answer" → the portal thread (customer sees the PM's name; the CRM shows "(via text)") + "✓ Sent to … in the portal"
//   4. code variants: "code-", "code:", "code ", "CODE", lower case, the code after the answer
//   5. no code + one thread → posted · 6. no code + two threads → "Which one? …"
//   7. wrong phone → refused (nothing about the job said); another staff member ASSIGNED to the job → accepted; a non-staff phone → not ours
//   8. expired code (14 days) → refused
//   9. routing: PM → no PM: estimator → neither: the Owners by role (never the office)
//  10. quiet hours: an employee at 7 PM → held, an Owner → sent; 7 AM → one bundled text with both codes; emergency words go at once
//  11. codes unique, never a lead-text code; the code alphabet never looks like a job note ("S251")
// PORTALTEXT2 / PORTALPO: this file runs the RANDOM-code path (the sample jobs' POs are taken off); the PO code, the office / Owner
// escalation and "no PM or estimator → the office first" are in test_PORTALTEXT2_fn.mjs.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const FN = path.join(build, 'netlify/functions');
const S = W.S;
Object.assign(process.env, { TWILIO_FROM: '+19015550999', CRM_URL: 'https://crm.grayco-cs.com' });
['TWILIO_FROM_ALERTS', 'SMS_ALERTS_OFF', 'OWNER_EMAILS'].forEach(k => { delete process.env[k]; });
W.seedSample({ photos: 4, crmDocs: false }); W.resetCaches();
{ const l = W.get('projects'); l.forEach(p => { delete p.autoPO; }); W.put('projects', l); W.resetCaches(); }   /* PORTALPO: no PO → the random code (this file) */
const TOK = { 'x-portal-token': S.link }, PMH = { Authorization: 'Bearer good-pm' };
const PM = '9015550142', ADM = '9015550199', EST = '9015550177', OFF = '9015550166', STRANGER = '9015550400';
/* made-up staff: + an estimator and an office person */
const users = W.get('users').concat([{ id: 'U4', name: 'Eli Estimator', email: 'est.sample@grayco-cs.com', phone: '901-555-0177', role: 'Estimator', active: true },
  { id: 'U5', name: 'Olive Office', email: 'office.sample@grayco-cs.com', phone: '901-555-0166', role: 'Office', active: true }]);
W.put('users', users);
const AT = iso => Date.parse(iso);
let T = AT('2026-12-09T16:00:00Z');   /* Wednesday 10 AM Central */
const kv = {}, sent = [], pushes = [], plain = [];
const SA = require(FN + '/_lib/smsalert.js'), PT = require(FN + '/_lib/portaltext.js'), J = require(FN + '/_lib/jobmsgnotify.js'), SQ = require(FN + '/_lib/staffquiet.js'), PA = require(FN + '/portal-access.js');
const cas = k => async f => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; };
Object.assign(SA._D, { now: () => T, kvGet: async k => kv[k], kvCas: (k, f) => cas(k)(f), send: async (to, body, from) => { sent.push({ to, body, from }); return { ok: true }; },
  paused: async () => false, optouts: async () => ({}), consentNo: async () => false, hours: async () => null, people: async () => ({ users: W.get('users'), staff: [] }), textLog: async () => true });
const ownersMap = () => { const m = {}; require(FN + '/_lib/owners.js').admins(W.get('users'), []).forEach(x => { m[x.email] = true; }); return m; };
/* PMTEXTSTRICT (owner 12/22): a team member gets a 🔔, not a text; PORTALREPLY (owner 12/23): the PM who runs the job gets a customer's portal
   message as a text (test_PORTALREPLY_fn.mjs). TEAM = that rule on (checked first); off = the text + code mechanics below, which the
   Owners' escalation and an answer by code still use. */
let TEAM = true; const pbells = [];
Object.assign(PT._D, { team: async e => TEAM && !ownersMap()[String(e).toLowerCase()], bell: async (e, o) => { pbells.push({ e, o }); return { added: [e] }; }, now: () => T, kvCas: cas('gc_portal_text'), autoOn: async () => true, lsaCodes: async () => ({}), projects: async () => W.get('projects'),
  quietFn: async () => (e, ms) => SQ.quietFor(ms, SQ.DEF, e, ownersMap()),
  todo: async () => true, todoDone: async () => ({ ok: true }), notice: async () => true, noticeDrop: async () => true, push: async to => ({ to }), answeredSince: async () => false });
Object.assign(J._D, { now: () => T, away: async () => ({}), quiet: async () => false, push: async (to, p) => { pushes.push({ to, p }); return { to }; }, text: async o => { plain.push(o); return { to: o.only }; }, stateCas: cas('jm') });
const to = ph => sent.filter(x => x.to === ph);
const rows = () => (W.TABLES.gc_portal_msg || []);
const CODE = /\b([A-HJKMNP-Z][1-9][A-HJKMNP-Z]{2})\b/;
const codeIn = b => { const m = / Reply ([A-Z0-9]{4}) \+/.exec(b || ''); return m ? m[1] : ''; };
let sid = 0; const txt = (ph, body) => SA.staffInbound(ph, body, 'SMPT' + (++sid));
const cmsg = text => W.handlerCall('portal-access', { action: 'c-send', text }, TOK);
const later = async ms => { T += ms; return PT.flush(); };
const proj = id => W.get('projects').find(p => p.id === id);
function setJob(id, patch){ const l = W.get('projects'); const p = l.find(x => x.id === id); Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete p[k]; else p[k] = patch[k]; }); W.put('projects', l); W.resetCaches(); }
function reset(){ sent.length = 0; pushes.length = 0; plain.length = 0; }

console.log('0. a customer writes in the portal → the PM gets the text, the job\'s estimator a 🔔');
setJob(S.pid, { estimator: 'Eli Estimator' });
reset(); await cmsg('Is the crew coming today?'); await later(100e3);
ok(to(PM).length === 1 && !to(EST).length && pbells.length === 1 && pbells[0].e === 'est.sample@grayco-cs.com' && /wrote in the portal/.test(pbells[0].o.title) && /jobmsg=/.test(pbells[0].o.link), 'one text to the PM; the estimator: no text, one 🔔 with a link to the job\'s messages', { sent, pbells });
await later(30 * 60e3); ok(to(PM).length === 1 && pbells.length === 1, 'nothing more later', pbells.length); setJob(S.pid, { estimator: undefined }); delete kv.gc_portal_text; delete kv.jm;
TEAM = false;
console.log('1. a customer message → the PM\'s text with a code');
reset();
const mails0 = W.RESEND.length;
let r = await cmsg('Will the crew need the side gate open?');
ok(r.status === 200 && r.data.ok && r.data.pmTold === true, 'c-send ok, the PM is told', r.data);
ok(!sent.length, 'nothing texted at once (the ~2-minute bundle waits)', sent);
await later(60e3); ok(!sent.length, '60 s later: still waiting');
await later(40e3);
let b = (to(PM)[0] || {}).body || '';
const C1 = codeIn(b);
ok(to(PM).length === 1 && PT.CODE_RE.test(C1), 'after ~100 s: ONE text to the PM with a code', sent);
ok(/^GrayCo: 💬 Sample \(portal\) · Sample Customer — Roof & Kitchen: "Will the crew need the side gate open\?" Reply [A-Z0-9]{4} \+ your answer to post it in the portal\.$/.test(b), 'the text names the customer and the job, shows the message and the code', b);
console.log('    PM TEXT: ' + b);
ok(to(PM)[0].from === '+19015550999', 'from the GrayCo Text number (TWILIO_FROM)', to(PM)[0]);
ok(!plain.length && pushes.length === 1 && pushes[0].to.includes(S.pm.email), 'the push as before; no second (plain) staff text', { plain, pushes });
ok(sent.every(x => x.to !== '9015550123') && W.RESEND.length === mails0, 'nothing to the customer (no text, no e-mail)');

console.log('2. three quick messages → one text, one code');
reset();
await cmsg('One more thing'); T += 20e3; await cmsg('the dog will be inside'); T += 20e3; await cmsg('and the code is 4521');
ok(!sent.length, 'nothing yet', sent);
await later(70e3);
b = (to(PM)[0] || {}).body || '';
ok(sent.length === 1 && /"One more thing" · "the dog will be inside" · "and the code is 4521"/.test(b) && codeIn(b) === C1, 'ONE text with the three messages and the SAME thread code', sent);
await later(10 * 60e3); ok(sent.length === 1, 'no duplicate text later');

console.log('3. a coded reply → the portal thread');
reset();
let n0 = rows().length;
r = await txt(PM, C1.toLowerCase() + '- yes Mrs smith we will be there thursday');
let last = rows().slice(-1)[0] || {};
ok(r && r.portal === 'posted' && rows().length === n0 + 1 && last.project_id === S.pid && last.party === 'c' && last.side === 'gc' && last.text === 'yes Mrs smith we will be there thursday' && last.author === S.pm.name && /^MTX/.test(last.id), 'posted in the job\'s portal thread as from the PM', { r, last });
ok(to(PM).length === 1 && to(PM)[0].body === 'GrayCo: ✓ Sent to Sample in the portal', 'the PM gets "✓ Sent to Sample in the portal"', sent);
let cm = await W.handlerCall('portal-access', { action: 'c-msgs' }, TOK);
let mine = (cm.data.messages || []).find(x => /we will be there thursday/.test(x.text));
ok(mine && !mine.mine && mine.by === S.pm.name && !/via text/.test(JSON.stringify(cm.data)), 'the customer sees it in the portal from the PM (no "via text")', mine);
let st = await W.handlerCall('portal-access', { action: 's-thread', projectId: S.pid, party: 'c' }, PMH);
let sm = (st.data.messages || []).find(x => /we will be there thursday/.test(x.text));
ok(sm && sm.mine && sm.by === S.pm.name + ' (via text)' && sm.via === 'text', 'the CRM\'s Messages thread shows "(via text)"', sm);
ok(sent.every(x => x.to !== '9015550123') && W.RESEND.length === mails0, 'no new text / e-mail to the customer');

console.log('4. code variants (case and punctuation)');
const forms = [[C1 + '- hi there', 'hi there'], [C1.toLowerCase() + ': gate is fine', 'gate is fine'], [C1 + ' see you then', 'see you then'], [C1.toLowerCase() + ' lower case', 'lower case'],
  ['answer first ' + C1, 'answer first'], [C1.slice(0, 1).toLowerCase() + C1.slice(1) + '-no space?', 'no space?'], ['"' + C1 + '" quoted', 'quoted']];
for (const [f, want] of forms) {
  const tk = PT.tokens(f).find(x => x.code === C1);
  ok(tk && PT.answerOf(f, tk) === want, 'parse "' + f + '" → "' + want + '"', tk && PT.answerOf(f, tk));
}
for (const [f, want] of forms.slice(0, 5)) { reset(); n0 = rows().length; r = await txt(PM, f); last = rows().slice(-1)[0] || {};
  ok(r && r.portal === 'posted' && rows().length === n0 + 1 && last.text === want, 'posted: "' + f + '"', { r, last }); }
ok(PT.tokens('S251 note roof done').every(x => x.po) && !PT.tokens('see you at 2pm').length, 'a job note "S251" reads as a PO (never a random code); "2pm" is no code');

console.log('5. no code, one thread → posted');
reset(); n0 = rows().length;
r = await txt(PM, 'Running 10 minutes late, sorry');
last = rows().slice(-1)[0] || {};
ok(r && r.portal === 'posted' && rows().length === n0 + 1 && last.text === 'Running 10 minutes late, sorry' && last.project_id === S.pid, 'posted in the one open thread', { r, last });

console.log('6. no code, two threads → "which one?"');
reset();
await PA._portalpol.custMsgNotify(proj(S.other), 'MOTHER1', 'Is the deck wood here yet?');
await later(100e3);
const C2 = codeIn((to(PM)[0] || {}).body);
ok(PT.CODE_RE.test(C2) && C2 !== C1, 'the second job\'s text carries its own, different code', sent);
reset(); n0 = rows().length;
r = await txt(PM, 'Tomorrow at 9');
ok(r && r.portal === 'which' && rows().length === n0 && to(PM).length === 1 && to(PM)[0].body.indexOf('GrayCo: Which one? Start your reply with the code, e.g. ' + C2 + ' your message') === 0, '"Which one? Start your reply with the code, e.g. … your message" — nothing posted', { r, sent });
reset(); r = await txt(PM, C2 + ' tomorrow at 9');
ok(r && r.portal === 'posted' && rows().slice(-1)[0].project_id === S.other, 'with the code it goes to the right job');

console.log('7. security: wrong phone, assigned staff, strangers');
reset(); n0 = rows().length;
r = await txt(ADM, C1 + ' I can take this');
ok(r && r.portal === 'refused' && rows().length === n0, 'an admin who is not on the job (another phone) → refused, nothing posted', r);
ok(to(ADM).length === 1 && /is not an open portal code for you/.test(to(ADM)[0].body) && !/Sample|Roof|Kitchen|S1001/.test(to(ADM)[0].body), 'the refusal says nothing about the job or the customer', to(ADM));
reset(); r = await SA.staffInbound(STRANGER, C1 + ' hello', 'SMPTX1');
ok(r === null && rows().length === n0 && !sent.length, 'a phone that is not staff → not handled here (the normal customer-text path)', r);
setJob(S.pid, { estimator: 'Eli Estimator' });
reset(); r = await txt(EST, C1 + ' I will meet the crew');
ok(r && r.portal === 'posted' && rows().slice(-1)[0].author === 'Eli Estimator' && rows().slice(-1)[0].project_id === S.pid, 'the job\'s estimator (assigned, another phone) → accepted, posted as him', r);
setJob(S.pid, { estimator: undefined });

console.log('8. an expired code');
const keep = T; T += 15 * 864e5; reset(); n0 = rows().length;
r = await txt(PM, C1 + ' are you still there?');
ok(r && r.portal === 'refused' && rows().length === n0 && /is not an open portal code for you \(codes last 14 days\)/.test((to(PM)[0] || {}).body), 'after 14 days the code no longer works', { r, sent });
T = keep;

console.log('9. routing: no PM → the estimator; neither → nobody texted at once (the office in the CRM first — PORTALTEXT2)');
reset(); Object.keys(kv).forEach(k => { delete kv[k]; });
setJob(S.pid, { pm: '', estimator: 'Eli Estimator' });
await cmsg('Who is my contact?'); await later(100e3);
ok(to(EST).length === 1 && !to(PM).length && PT.CODE_RE.test(codeIn(to(EST)[0].body)), 'no PM → the estimator gets the coded text', sent);
reset(); setJob(S.pid, { pm: '', estimator: undefined });
await cmsg('Anyone there?'); await later(100e3);
ok(!sent.length, 'no PM, no estimator → no text at once (the office step in the CRM; Owners 24 h later)', sent);
setJob(S.pid, { pm: S.pm.name });

console.log('10. quiet hours');
reset(); Object.keys(kv).forEach(k => { delete kv[k]; });
T = AT('2026-12-10T01:00:00Z');   /* 7 PM Central */
await cmsg('Can you come earlier?'); await later(100e3);
ok(!to(PM).length, '7 PM: the PM (employee) gets nothing — held', sent);
await PA._portalpol.custMsgNotify(proj(S.other), 'MOTHER3', 'Also the railing'); await later(100e3);
T = AT('2026-12-10T12:30:00Z'); await PT.flush();
ok(!to(PM).length, '6:30 AM: still held');
T = AT('2026-12-10T13:02:00Z'); await PT.flush();
b = (to(PM)[0] || {}).body || '';
ok(to(PM).length === 1 && /^GrayCo: 2 portal messages \(held overnight\):/.test(b) && /Can you come earlier/.test(b) && /Also the railing/.test(b) && (b.match(/\n[A-Z0-9]{4} /g) || []).length === 2, '7 AM: ONE bundled text, a line per thread with its own code', b);
console.log('    7 AM BUNDLE: ' + b.replace(/\n/g, ' ⏎ '));
await PT.flush(); ok(to(PM).length === 1, 'sent once');
reset(); T = AT('2026-12-10T02:00:00Z');   /* 8 PM */
await cmsg('Water is leaking through the ceiling!');
ok(to(PM).length === 1 && /leaking/.test(to(PM)[0].body), 'emergency words ("leak") → texted at once, even at 8 PM (the customer-text emergency rule)', sent);

console.log('11. codes');
const st0 = PT.loadState(kv.gc_portal_text), codes = Object.keys(st0.codes);
ok(codes.length >= 2 && codes.every(c => PT.CODE_RE.test(c)) && new Set(codes).size === codes.length, 'every open conversation has its own code', codes);
ok(!/[IL O0]/.test(codes.join('')), 'no I / L / O / 0 in codes');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
