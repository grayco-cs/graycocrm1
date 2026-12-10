/* patch NOTIFYONCE — server tests: timeout 900 node tools/tests/test_NOTIFYONCE_fn.mjs [worktree]
   Owner 12/10: "check places where i'd get double notifications for text or email and limit those … i only need to see notifications in
   one place typically unless ive already stated i need it in one of those no matter what".
   Made-up people (example roles, no real names), every send stubbed (push / text / e-mail recorded, never sent), no network.
     A. _lib/notifyonce.js: the ⚡ switch (default ON), emergencies never thinned, "who still needs a text after the push", the once-per-event ledger
     B. the ⚡ Automations row (staff, default ON, "One place per notification (owner 12/10)") — the page carries the registry word for word
     C. a team message on a job (jobmsgnotify): the push, else the text — 🚨 keeps both — OFF = both
     D. the Marketing Manager → admin thread (mmmsg): the same rule
     E. the Friday owner update: the e-mail only (a report) — the e-mail failed → the push / text — OFF = all three
     F. the 7 AM approval digest: an Owner by e-mail only (no push); a person the approval pings reach by phone: nothing more; the rest: push, else e-mail
     G. the 7 AM overnight bundle: pushed → no second copy by e-mail — OFF = both
     H. the other senders (lead alerts, customer texts, tax, data check, warranty, plan requests) — wired to the switch, emergencies kept */
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', CRM_URL: 'https://crm.test', TWILIO_FROM: '+19015550999' });
['OWNER_EMAILS', 'APPR_PING_OFF', 'OWNWEEK_OFF', 'SMS_ALERTS_OFF', 'PORTAL_MAIL_OFF', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => { delete process.env[k]; });

let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } }
async function t(name, fn){ try { await fn(); } catch (e) { fail++; console.log('  FAIL ' + name + ' threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); } }

/* nothing leaves the machine: Resend is recorded, Supabase answers empty, anything else is refused */
const MAILS = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.host === 'api.resend.com') { MAILS.push(JSON.parse(init.body || '{}')); return J(200, { id: 'm' + MAILS.length }); }
  if (u.host === 'sb.test') return (init.method || 'GET').toUpperCase() === 'GET' ? J(200, []) : J(201, null);
  throw new Error('no network in tests: ' + u.host);
};

const DOM = '@grayco-cs.com';
const O1 = 'owner.one' + DOM, O2 = 'owner.two' + DOM, PM = 'pm.one' + DOM, PM2 = 'pm.two' + DOM, OFF = 'desk.office' + DOM, EST = 'est.one' + DOM;
const USERS = [
  { id: 'u1', name: 'Owner One', email: O1, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Owner Two', email: O2, role: 'Admin', active: true },
  { id: 'u3', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true, phone: '9015550101' },
  { id: 'u4', name: 'Quinn Pm', email: PM2, role: 'Project Manager', active: true },
  { id: 'u5', name: 'Desk Office', email: OFF, role: 'Office', active: true },
  { id: 'u6', name: 'Eli Est', email: EST, role: 'Estimator', active: true }];

const NO = require(path.join(FN, '_lib/notifyonce.js'));
const AUTO = require(path.join(FN, '_lib/automations.js'));

/* ══ A ══ */
console.log('A. _lib/notifyonce.js');
await t('A', async () => {
  const ROW = {}; AUTO._t.setStore({ get: async k => ROW[k] || null, put: async (k, v) => { ROW[k] = v; return true; } });
  ok(await NO.on() === true, 'nothing saved → notify_once is ON (its default)');
  ROW.gc_automations = { notify_once: false }; AUTO._t.setStore({ get: async k => ROW[k] || null, put: async (k, v) => { ROW[k] = v; return true; } });
  ok(await NO.on() === false, 'switched OFF in ⚡ Automations → off (every sender as before)');
  ROW.gc_automations = { notify_once: true }; AUTO._t.setStore({ get: async k => ROW[k] || null, put: async (k, v) => { ROW[k] = v; return true; } });
  ok(await NO.on() === true, 'switched ON → on');
  AUTO._t.setStore({ get: async () => { throw new Error('down'); }, put: async () => true });
  ok(await NO.on() === true, 'the switch row cannot be read → its default (ON)');
  ok(NO.emergency({ emergency: true }) && NO.emergency({ kind: 'emerg' }) && NO.emergency({ title: '🚨 Water in the basement' }) && NO.emergency({ kind: 'callout' }) && !NO.emergency({ title: 'New lead' }),
    'emergencies / call-outs / a 🚨 title are recognised (never thinned)');
  ok(JSON.stringify(NO.notPushed([PM, PM2, OFF], { to: [PM], held: [OFF.toUpperCase()] })) === JSON.stringify([PM2]), 'after the push: only whoever it did not reach (not sent, not held for 7 AM) still needs the text');
  ok(JSON.stringify(NO.notPushed([PM], null)) === JSON.stringify([PM]), 'the push failed / not set up → the text goes');
  /* the once-per-event ledger */
  const KV = {}; let now = Date.parse('2026-12-10T15:00:00Z');
  NO._D.kvCas = async (k, f) => { const v = f(KV[k] ? JSON.parse(JSON.stringify(KV[k])) : null); if (v !== undefined) KV[k] = v; return v; }; NO._D.now = () => now;
  ok(await NO.claim(PM, 'appr-digest|2026-12-10', { ch: 'push' }) === true, 'claim: the first time → true');
  ok(await NO.claim(PM, 'appr-digest|2026-12-10', { ch: 'email' }) === false, 'claim: the same person + event again (another channel / code path) within the window → false');
  ok(await NO.claim(PM2, 'appr-digest|2026-12-10') === true, 'claim: another person → true');
  now += NO.WINDOW_MS + 1000;
  ok(await NO.claim(PM, 'appr-digest|2026-12-10') === true, 'claim: after the window → true again');
  ok(!JSON.stringify(KV).match(/\d{10}/), 'the ledger holds e-mails + event keys only (no phone numbers)');
  NO._D.kvCas = async () => { throw new Error('kv down'); };
  ok(await NO.claim(PM, 'x') === true, 'claim: the ledger cannot be read → true (a missed alert is worse than a second one)');
  ok(Object.keys(NO.POLICY).length >= 10 && Object.values(NO.POLICY).every(p => p.ch && p.why), 'POLICY: one channel (and why) for each event');
  ok(NO.KEEP.length >= 6 && NO.KEEP.every(k => /"[^"]+"/.test(k.quote) && k.where) && NO.KEEP.some(k => /emergency/i.test(k.event)) && NO.KEEP.some(k => /OSHA|safety/i.test(k.event)) && NO.KEEP.some(k => /assigned/.test(k.event)),
    'KEEP: every kept combination has the owner\'s words and a file (emergency, safety, assignment …)');
  const src = fs.readFileSync(path.join(FN, '_lib/notifyonce.js'), 'utf8');
  ok(!/@grayco-cs\.com/.test(src) && !/\b(Nick|Wes|Wesley|Glenn|Steven)\b/.test(src), 'no names or addresses in the code (by role)');
});

/* ══ B ══ */
console.log('B. the ⚡ Automations row + the page');
await t('B', async () => {
  const r = AUTO.BY.notify_once;
  ok(r && r.group === 'staff' && r.defaultOn === true && !r.critical && r.desc === 'One place per notification (owner 12/10)', 'notify_once: Staff alerts, default ON, "One place per notification (owner 12/10)"', r);
  ok(AUTO.valueOf({}, 'notify_once') === true && AUTO.valueOf({ notify_once: false }, 'notify_once') === false && AUTO.before().notify_once === true, 'missing = ON; a stored OFF wins; "turn on everything I had before" keeps it ON');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mm = /\/\* AUTOREG-BEGIN \*\/\n([\s\S]*?)\/\* AUTOREG-END \*\//.exec(html);
  ok(!!mm && mm[1] === fs.readFileSync(path.join(FN, '_lib/automations.js'), 'utf8'), 'the page carries _lib/automations.js word for word (with the new row)');
  const tmp = path.join(ROOT, 'tools/tests/.notifyonce_tmp.html'); fs.writeFileSync(tmp, html);
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_NOTIFYONCE.py'), tmp], { encoding: 'utf8' }); } finally { fs.unlinkSync(tmp); }
  ok(/already patched/.test(out), 'tools/patch_NOTIFYONCE.py is idempotent (a second run changes nothing)', out);
  ok(!/\balert\(|\bconfirm\(/.test(fs.readFileSync(path.join(FN, '_lib/notifyonce.js'), 'utf8')), 'no alert() / confirm()');
});

/* ══ C ══ */
console.log('C. a team message on a job (_lib/jobmsgnotify.js)');
await t('C', async () => {
  const JM = require(path.join(FN, '_lib/jobmsgnotify.js'));
  let ONCE = true, PUSHED = [PM];
  const PUSH = [], TEXT = [], ST = {};
  Object.assign(JM._D, {
    now: () => Date.parse('2026-12-10T16:00:00Z'),
    data: async () => ({ users: USERS, projects: [{ id: 'P1', name: 'Demo Roof', pm: 'Pat Pm' }] }),
    away: async () => ({}), quiet: async () => false,
    push: async (emails, payload, o) => { PUSH.push({ emails: emails.slice(), payload, o }); return { to: emails.filter(e => PUSHED.indexOf(e) >= 0), sent: 1 }; },
    text: async o => { TEXT.push(o); return { to: o.only.slice(), sent: o.only.length }; },
    stateCas: async f => { const v = f(JSON.parse(JSON.stringify(ST))); if (v !== undefined) { Object.keys(ST).forEach(k => delete ST[k]); Object.assign(ST, v); } return v; },
    once: async () => ONCE
  });
  const who = { email: O1, name: 'Owner One' };
  let r = await JM.run(who, { pid: 'P1', msgId: 'm1', text: '@Pat Pm @Quinn Pm please check the gutters', tags: [] });
  const tp = r.to.find(x => x.email === PM), tq = r.to.find(x => x.email === PM2);
  ok(tp && tp.pushed && !tp.texted, 'ON: the person the push reached gets no text too', r.to);
  ok(tq && tq.texted && !tq.pushed && TEXT.length === 1 && TEXT[0].only.join() === PM2, 'ON: the person with no phone push gets the text (one phone notification each)', TEXT);
  PUSH.length = 0; TEXT.length = 0; PUSHED = [PM, PM2];
  r = await JM.run(who, { pid: 'P1', msgId: 'm2x', text: '@Pat Pm @Quinn Pm second', tags: [] });
  ok(!TEXT.length, 'ON: everyone pushed → no text call at all', TEXT);
  Object.keys(ST).forEach(k => delete ST[k]); PUSH.length = 0; TEXT.length = 0; PUSHED = [PM];
  r = await JM.run(who, { pid: 'P1', msgId: 'm3', text: '🚨 water coming in at @Pat Pm job', tags: [] });
  ok(TEXT.length === 1 && TEXT[0].only.indexOf(PM) >= 0 && TEXT[0].emergency, 'a 🚨 message keeps the push AND the text (safety)', TEXT);
  Object.keys(ST).forEach(k => delete ST[k]); PUSH.length = 0; TEXT.length = 0; ONCE = false;
  r = await JM.run(who, { pid: 'P1', msgId: 'm4', text: '@Pat Pm @Quinn Pm off test', tags: [] });
  ok(PUSH.length === 1 && TEXT.length === 1 && TEXT[0].only.slice().sort().join() === [PM, PM2].sort().join(), 'notify_once OFF: push + text to everyone, as before', TEXT);
});

/* ══ D ══ */
console.log('D. the Marketing Manager → admin thread (_lib/mmmsg.js)');
await t('D', async () => {
  const MSG = require(path.join(FN, '_lib/mmmsg.js'));
  const MKT = 'mkt.demo@example.net', KV = new Map(); let NOW = Date.parse('2026-12-10T16:00:00Z'), ONCE = true, PUSHED = [O1];
  const PUSH = [], TEXT = [];
  const PEOPLE = { users: [USERS[0], USERS[1], { id: 'u9', name: 'Demo Marketing', email: MKT, role: 'Marketing Manager', cell: '(901) 555-0177', active: true }],
    staff: [{ email: MKT, name: 'Demo Marketing', role: 'staff', active: false, profile: 'marketing', mkt_active: true }, { email: O1, role: 'admin', active: true }, { email: O2, role: 'admin', active: true }] };
  Object.assign(MSG._D, {
    now: () => NOW, kvGet: async k => KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null,
    kvCas: async (k, f) => { const v = f(KV.has(k) ? JSON.parse(JSON.stringify(KV.get(k))) : null); if (v !== undefined) KV.set(k, v); return v; },
    people: async () => JSON.parse(JSON.stringify(PEOPLE)), quiet: async () => false, optouts: async () => ({}),
    sms: async () => ({ ok: true }),
    push: async (emails, payload) => { PUSH.push({ emails, payload }); return { to: emails.filter(e => PUSHED.indexOf(e) >= 0) }; },
    text: async o => { TEXT.push(o); return { to: o.only.slice(), sent: o.only.length }; },
    once: async () => ONCE
  });
  const mmWho = { ok: true, email: MKT, name: 'Demo Marketing', marketing: true };
  await MSG.op('mmmsg_send', { text: 'Ad budget question', id: 'MMonce000001' }, mmWho, { marketing: true });
  const pushedTo = [].concat(...PUSH.map(p => p.emails)), textedTo = [].concat(...TEXT.map(x => x.only));
  ok(pushedTo.indexOf(O1) >= 0 && textedTo.indexOf(O1) < 0, 'ON: the admin the push reached gets no text too', { PUSH, TEXT });
  ok(textedTo.indexOf(O2) >= 0 && pushedTo.indexOf(O2) >= 0, 'ON: an admin with no phone push still gets the text', { PUSH, TEXT });
  PUSH.length = 0; TEXT.length = 0; ONCE = false; NOW += 10 * 60e3;
  await MSG.op('mmmsg_send', { text: 'Another question', id: 'MMonce000002' }, mmWho, { marketing: true });
  ok(PUSH.length === 1 && TEXT.length === 1 && TEXT[0].only.indexOf(O1) >= 0, 'notify_once OFF: push + text, as before', { PUSH, TEXT });
});

/* ══ E ══ */
console.log('E. the Friday owner update (_lib/ownweek.js)');
await t('E', async () => {
  const OW = require(path.join(FN, '_lib/ownweek.js'));
  const SENT = { mail: [], push: [], text: [] }; let ONCE = true, MAILOK = true;
  const KVO = {};
  Object.assign(OW._D, {
    owners: async () => [{ slot: 1, email: O1, name: 'Owner One' }, { slot: 2, email: O2, name: 'Owner Two' }], routing: async () => null,
    mail: async (to, sj) => { SENT.mail.push({ to, sj }); return { ok: MAILOK }; }, push: async to => { SENT.push.push(to); return { ok: true }; }, text: async o => { SENT.text.push(o); return { sent: 1 }; },
    kvCas: async (k, f) => { const v = f(KVO[k]); if (v !== undefined) KVO[k] = v; return v; }, kvGet: async k => KVO[k] || null,
    people: async () => ({ users: USERS, staff: [] }), crm: async () => ({ users: USERS, projects: [], leads: [] }), kvRead: async () => ({}), holds: async () => [], tax: async () => null,
    once: async () => ONCE
  });
  const fri = Date.parse('2026-12-11T13:12:00Z');
  let r = await OW.run({ force: true, now: fri });
  ok(SENT.mail.length === 1 && SENT.mail[0].to.join() === O1 && !SENT.push.length && !SENT.text.length, 'ON: the report by e-mail only (Owner 1) — no push, no text; the Home card is the CRM place', { r, SENT });
  SENT.mail.length = 0; MAILOK = false;
  r = await OW.run({ force: true, now: fri });
  ok(SENT.mail.length === 1 && SENT.push.length === 1 && SENT.text.length === 1, 'ON but the e-mail failed → the push + text still go (never dropped)', SENT);
  SENT.mail.length = 0; SENT.push.length = 0; SENT.text.length = 0; MAILOK = true; ONCE = false;
  r = await OW.run({ force: true, now: fri });
  ok(SENT.mail.length === 1 && SENT.push.length === 1 && SENT.text.length === 1, 'notify_once OFF: e-mail + push + text, as before', SENT);
});

/* ══ F ══ */
console.log('F. the 7 AM approval digest (_lib/auto-digest.js)');
await t('F', async () => {
  const AD = require(path.join(FN, '_lib/auto-digest.js')), SA = require(path.join(FN, '_lib/smsalert.js')), R = require(path.join(FN, '_lib/route.js'));
  const core = require(path.join(FN, 'portal.js'))._core;
  const PUSH = []; const CANPUSH = [PM];
  const was = { collect: AD.collect, people: SA._D.people, kvGet: SA._D.kvGet, textable: SA.textable, pushTo: core.pushTo, rk: R._D.kvGet, pushable: NO._D.pushable, isOn: NO._D.isOn, kvCas: NO._D.kvCas, now: NO._D.now };
  try {
    SA._D.people = async () => ({ users: USERS, staff: [{ email: O1, role: 'admin', active: true }, { email: O2, role: 'admin', active: true }, { email: OFF, role: 'office', active: true }] });
    SA._D.kvGet = async () => null; R._D.kvGet = async () => null; R._reset();
    SA.textable = async () => false;
    core.pushTo = async (emails, p) => { emails.forEach(e => PUSH.push({ e, title: p.title })); return { sent: emails.filter(e => CANPUSH.indexOf(e) >= 0).length }; };
    NO._D.pushable = async e => CANPUSH.indexOf(e) >= 0;
    const item = k => ({ key: k, title: 'Approve ' + k, kind: 'est', createdAt: '2026-12-09T15:00:00Z' });
    AD.collect = async () => ({ box: { [O1]: [item('a1')], [PM]: [item('a2')], [PM2]: [item('a3')], [OFF]: [item('a4')] }, opt: {}, nameOf: {}, base: 'https://crm.test' });
    const tue = Date.parse('2026-12-15T13:30:00Z');   /* Tue 7:30 AM Central */
    const LKV = {}; NO._D.kvCas = async (k, f) => { const v = f(LKV[k] ? JSON.parse(JSON.stringify(LKV[k])) : null); if (v !== undefined) LKV[k] = v; return v; }; NO._D.now = () => tue;
    NO._D.isOn = async () => true; MAILS.length = 0;
    let rep = await AD.run({ now: tue });
    const mailedTo = MAILS.map(m => [].concat(m.to).join()), pushedTo = PUSH.map(p => p.e);
    ok(mailedTo.indexOf(O1) >= 0 && pushedTo.indexOf(O1) < 0, 'ON: an Owner gets the ONE digest by e-mail, no push (owner 12/9: "No approval texts or pushes to Owners")', { mailedTo, pushedTo, rep });
    ok(mailedTo.indexOf(PM) < 0 && pushedTo.indexOf(PM) < 0, 'ON: someone the approval pings reach by phone gets nothing more (the 8 AM "Still waiting" push is their one reminder)', { mailedTo, pushedTo });
    ok(mailedTo.indexOf(PM2) >= 0 && mailedTo.indexOf(OFF) >= 0, 'ON: no phone → the e-mail digest (the office keeps its e-mail digest)', mailedTo);
    ok(!mailedTo.some(t => t.indexOf(',') >= 0), 'one e-mail per person (never a shared copy)', mailedTo);
    /* the same morning's approvals already went out in the 7 AM overnight bundle (staffquiet deliver) → the digest does not repeat them */
    const SQ = require(path.join(FN, '_lib/staffquiet.js')), SP = require(path.join(FN, '_lib/staffpush.js')), wasSend = SP.send;
    try { SP.send = async to => ({ to: [], none: to.slice(), sent: 0 });
      MAILS.length = 0; const d = await SQ.deliver(EST, [{ kind: 'push', title: 'Bid due tomorrow' }], [{ title: 'Approve a5', url: 'https://crm.test/#apx=mine' }], 'https://crm.test');
      ok(d.mailed === 1 && MAILS.length === 1, 'the 7 AM bundle (no phone): ONE e-mail with the held item + the new approval', d);
      AD.collect = async () => ({ box: { [EST]: [item('a5')] }, opt: {}, nameOf: {}, base: 'https://crm.test' }); MAILS.length = 0;
      rep = await AD.run({ now: tue });
      ok(!MAILS.length && rep.once && rep.once.skipped === 1, 'the 7 AM digest then skips that person (the same approvals by e-mail twice in one morning)', { n: MAILS.length, rep });
    } finally { SP.send = wasSend; }
    AD.collect = async () => ({ box: { [O1]: [item('a1')], [PM]: [item('a2')], [PM2]: [item('a3')], [OFF]: [item('a4')] }, opt: {}, nameOf: {}, base: 'https://crm.test' });
    NO._D.isOn = async () => false; MAILS.length = 0; PUSH.length = 0;
    rep = await AD.run({ now: tue });
    const m2 = MAILS.map(m => [].concat(m.to).join()), p2 = PUSH.map(p => p.e);
    ok(m2.indexOf(O1) >= 0 && p2.indexOf(O1) >= 0 && m2.indexOf(PM) >= 0 && p2.indexOf(PM) >= 0, 'notify_once OFF: e-mail + push to each, as before', { m2, p2 });
  } finally { AD.collect = was.collect; SA._D.people = was.people; SA._D.kvGet = was.kvGet; SA.textable = was.textable; core.pushTo = was.pushTo; R._D.kvGet = was.rk; NO._D.pushable = was.pushable; NO._D.isOn = was.isOn; NO._D.kvCas = was.kvCas; NO._D.now = was.now; }
});

/* ══ G ══ */
console.log('G. the 7 AM overnight bundle (_lib/staffquiet.js deliver)');
await t('G', async () => {
  const SQ = require(path.join(FN, '_lib/staffquiet.js')), SP = require(path.join(FN, '_lib/staffpush.js'));
  const wasSend = SP.send, wasOn = NO._D.isOn; let PUSHOK = true; const PS = [];
  try {
    SP.send = async (to, p) => { PS.push({ to, p }); return PUSHOK ? { to: to.slice(), sent: 1 } : { to: [], none: to.slice(), sent: 0 }; };
    const recs = [{ kind: 'mail', title: 'New lead e-mail', subject: '🌐 New website lead: Demo', html: '<p>lead</p>' }, { kind: 'push', title: 'Bid due tomorrow', body: 'Demo bid' }];
    NO._D.isOn = async () => true; MAILS.length = 0;
    let d = await SQ.deliver(PM, recs, [], 'https://crm.test');
    ok(d.pushed === 1 && !MAILS.length, 'ON: the morning push reached them → no second copy by e-mail', { d, MAILS });
    PUSHOK = false; MAILS.length = 0;
    d = await SQ.deliver(PM, recs, [], 'https://crm.test');
    ok(!d.pushed && MAILS.length === 1, 'ON: no push → ONE e-mail with everything', { d, n: MAILS.length });
    PUSHOK = true; NO._D.isOn = async () => false; MAILS.length = 0;
    d = await SQ.deliver(PM, recs, [], 'https://crm.test');
    ok(d.pushed === 1 && MAILS.length === 1, 'notify_once OFF: the push + the held e-mails, as before', { d, n: MAILS.length });
  } finally { SP.send = wasSend; NO._D.isOn = wasOn; }
});

/* ══ H ══ (deep senders: wired to the switch, the emergency path kept — checked in the source) */
console.log('H. the other senders');
await t('H', async () => {
  const rd = f => fs.readFileSync(path.join(FN, f), 'utf8');
  const ba = rd('_lib/bid-alerts.js');
  ok(/patch NOTIFYONCE[\s\S]{0,900}pk\.kind === 'emerg'[\s\S]{0,200}staffquiet\.js'\)\.emergency/.test(ba) && /const mailTo = to\.filter\(e => pushedL\.indexOf\(e\) < 0\)/.test(ba),
    'lead / bid alerts: push to whoever has a phone, the e-mail only to the rest — an emergency (kind emerg / 🚨) keeps e-mail + push');
  ok(/onceT && c && c\.skipped && Array\.isArray\(c\.skipped\.held\)/.test(ba) && /onceA && cell && cell\.skipped/.test(ba), 'a lead text held for 7 AM counts as texted (no 7 AM push / e-mail on top)');
  const mc = rd('missed-call.js');
  ok(/if \(!rt\.urgent && pushList\.length\)[\s\S]{0,200}notifyonce\.js'\)\.on\(\)/.test(mc) && /const onceSkip = !emerg && out\.once/.test(mc) && /relayMail\(set, extra, subject, html, text, skip\)/.test(mc),
    'a customer text: the staff text alert, else the push, the e-mail relay only to the rest — an urgent (🚨) text keeps all');
  const tx = rd('_lib/taxalerts.js');
  ok(/if \(once\) \{[\s\S]{0,400}if \(!ps\) \{ const m1 = await A\.staffMail/.test(tx), 'tax deadlines: the text (if chosen), else the push, else the e-mail');
  const dc = rd('_lib/datacheck.js');
  ok(/if \(once && !prefs\[email\]\) \{ rep\.inApp\.push\(email\); continue; \}/.test(dc), 'job data check: the in-CRM alert only, unless the person saved their own choice (owner: "unless ive already stated")');
  const fa = rd('field-auto.js');
  ok(/if \(ps\) \{ sent\+\+; continue; \}/.test(fa) && /if \(!once\) await D\.push/.test(fa), 'warranty 48 h: the PM gets the push, else the e-mail');
  const sp = rd('subportal.js');
  ok(/if \(!onceP \|\| !s\(crm && crm\.todoId\)\) \{/.test(sp), 'a sub asks for plans: the To-Do + the job-message ping; the e-mail only when the To-Do could not be written');
  const sa = rd('_lib/safetyalert.js'), em = rd('_lib/emergency.js'), oc = rd('_lib/oncall.js');
  ok(!/notifyonce/.test(sa + em + oc), 'safety incident, emergency routing and on-call paging are untouched (never thinned)');
  const all = ['_lib/notifyonce.js', '_lib/bid-alerts.js', 'missed-call.js', '_lib/taxalerts.js', '_lib/datacheck.js', 'field-auto.js', 'subportal.js', '_lib/jobmsgnotify.js', '_lib/mmmsg.js', '_lib/ownweek.js', '_lib/auto-digest.js', '_lib/staffquiet.js'];
  ok(all.every(f => !/(claude|opus|sonnet|haiku|gpt-?\d)/i.test((rd(f).match(/patch NOTIFYONCE[^\n]*/g) || []).join(' '))), 'no model names in the NOTIFYONCE lines');
});

console.log('\n' + (fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
