// test_OWNWEEK_fn.mjs [worktree] — patch OWNWEEK (owner 12/9): routine alerts off the Owners (in the CRM for the office / the PM), the
// once-a-day "N items stuck 48 h" text, the Friday 7:12 AM Owner update (+ the Home card), the estimator's few batched e-mails.
// Node only; everything mocked (Supabase REST: an in-memory gc_kv; Twilio: recorded, never sent; the mailer: recorded). Made-up people,
// numbers and links. Each moved alert: who gets it now (BEFORE → AFTER in the test names).
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-ownwk', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', mm: 'mkt.person@example.test', ex: 'exec.one@grayco-cs.com', est: 'eddie.est@grayco-cs.com' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pat': EM.pat, 'tok-off': EM.off, 'tok-mm': EM.mm };
let MM_ON = true;
const STAFF = () => Object.assign({ [EM.o1]: { role: 'admin', name: 'Ann Owner', active: true }, [EM.o2]: { role: 'admin', name: 'Ben Owner', active: true }, [EM.off]: { role: 'office', name: 'Olive Office', active: true },
  [EM.pat]: { role: 'Project Manager', name: 'Pat Miller', active: true }, [EM.ex]: { role: 'admin', admin_tier: 'executive', name: 'Exa Cutive', active: true }, [EM.est]: { role: 'staff', profile: 'estimator', name: 'Eddie Est', active: true } }, MM_ON ? { [EM.mm]: { role: 'staff', name: 'Mark Eting', active: false, profile: 'marketing', mkt_active: true } } : {});
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  if (/^https:\/\/c\.gle\//.test(String(url))) return new Response('', { status: 302, headers: { location: String(url).replace('https://c.gle/', 'https://ads.google.com/lsa/') } });
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const h = init.headers || {}; const t = String(h.Authorization || h.authorization || '').replace(/^Bearer\s+/, ''); const e = USERS_BY_TOKEN[t]; return e ? J(200, { email: e }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const S = STAFF(), e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const row = x => Object.assign({ email: x }, S[x]); return J(200, e ? (S[e] ? [row(e)] : []) : Object.keys(S).map(row)); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { KV.set(body.key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body || '{}')); return J(200, { id: 'm1' }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const LR = require(path.join(SRC, '_lib/lsarate.js'));
const TX = require(path.join(SRC, 'texts.js'));
const MC = require(path.join(SRC, 'missed-call.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; MC._now = clock;
LR._D.mail = async (to, subject, html) => { MAIL.push({ to, subject, html }); return { ok: true }; };

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', MMC = '9015552009';
const CUST = ['9015557001', '9015557002', '9015557003', '9015557004', '9015557005', '9015557006'];
let MM_CELL = MMC;
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; MM_ON = true; MM_CELL = MMC;
  setKv('users', [
    { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true },
    { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true },
    { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true },
    { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
    { id: 'u-mm', name: 'Mark Eting', email: EM.mm, role: 'marketing', profile: 'marketing', cell: MM_CELL, active: true }]);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []);
}
function noMmCell(){ const u = getKv('users').map(x => x.email === EM.mm ? Object.assign({}, x, { cell: '' }) : x); setKv('users', u); }
const THU10 = Date.parse('2026-11-19T16:00:00Z');   /* Thu 10:00 AM Central — open */
const FRI16 = Date.parse('2026-11-20T22:00:00Z');   /* Fri 4:00 PM Central */
const iso = ms => new Date(ms).toISOString();
const H = 3600e3;
/* TEXTRULES: an Owner gets the new-lead text only when the lead is assigned to that Owner, so the test leads are on both Owners */
const lead = (id, n, o) => Object.assign({ id, assigneeEmail: EM.o1, coEmails: [EM.o2], title: 'Google LSA call', source: 'Google LSA', status: 'new', address: '12 Elm St, Bartlett, TN 38133',
  contact: { name: 'Zelda Quixote', phone: '(901) 555-' + CUST[n].slice(-4), email: 'zelda.q@example.test' },
  leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(T - 120e3), receivedAt: iso(T - 60e3), lsaJob: 'Roofing — roof repair', lsaLink: 'https://c.gle/DEMO' + n }, receivedAt: iso(T - 60e3) }, o || {});
const inbox = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const item = id => inbox().find(x => x.id === id) || {};
const chk = id => item(id).lsaCheck || (item(id).leadExtra || {}).lsaCheck;
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const tasks = () => { const v = getKv('gc_office_tasks'); return Array.isArray(v) ? v : []; };
const task = id => tasks().find(x => x.id === id);
const api = (tok, method, qs, body) => TX.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs, body: body ? JSON.stringify(body) : '' }).then(r => Object.assign(JSON.parse(r.body), { __code: r.statusCode }));
let sid = 0; const txt = (ph, body) => SA.staffInbound(ph, body, 'SMF' + (++sid));
async function arrive(L){ setKv('gc_lead_inbox', inbox().concat([L])); return SA.leads([L], { [L.id]: L }, () => false); }
const PRIV = /Zelda|Quixote|zelda\.q|12 Elm|555-7\d{3}|9015557\d{3}/;

const EXC = '9015552005', ESTC = '9015552006';
function world2(){ world(); setKv('users', getKv('users').concat([{ id: 'u-ex', name: 'Exa Cutive', email: EM.ex, role: 'Admin', title: 'Executive', adminTier: 'executive', cell: EXC, active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Estimator', cell: ESTC, active: true }])); }
const OWNERS_PH = [O1, O2];
const ownersTexted = () => SMS.filter(x => OWNERS_PH.some(p => String(x.To).replace(/\D/g, '').endsWith(p)));
const OW = require(path.join(SRC, '_lib/ownweek.js'));
const EMX = require(path.join(SRC, '_lib/estmail.js'));
const NPX = require(path.join(SRC, '_lib/notifyprefs.js'));
const JMN = require(path.join(SRC, '_lib/jobmsgnotify.js'));
const X10 = require(path.join(SRC, '_lib/x10.js'));
const fs = require('fs'), vm = require('vm');
const NAVY = /#0f1d2f|#241968|#1b1640|navy/i;

(async () => {
  console.log('1. new leads: the Owners KEEP the new-lead text; no Marketing Manager To-Do at call time');
  world2(); T = THU10;
  const L1 = lead('LI-w1', 0), c1 = SA._lsaCode('LI-w1'); await arrive(L1);
  ok(toPh(O1).length === 1 && toPh(O2).length === 1 && /Google LSA/.test(toPh(O1)[0].Body), 'BEFORE = AFTER (lead assigned to both Owners): Owner 1 / Owner 2 get the GrayCo new-lead text (smsalert leads, lsaAdmins)', SMS.map(x => [x.To, x.Body.slice(0, 50)]));
  ok(!task('LSAMKT_LI-w1'), 'BEFORE: "📞 Google LSA call came in" To-Do for marketing at call time → AFTER: none (marketing only after 24 h, lsarate)', tasks().map(x => x.id));
  ok(!toPh(OFF).length && !toPh(MMC).length && !toPh(ESTC).length, 'nobody else is texted at call time (office, marketing, estimator)', SMS.map(x => x.To));

  console.log('2. LSA 5 PM "not marked yet" → an Office To-Do only (no text to the Owners or the office)');
  SMS.length = 0; T = THU10 + 7 * H;
  let r = await SA.lsaUnmarkedText(item('LI-w1'));
  ok(!SMS.length && r.crmOnly === true, 'BEFORE: a text to Owner 1 / Owner 2 + the office → AFTER: no text to anyone', { r, sms: SMS.map(x => x.To) });
  let td = task('LSAUNM_LI-w1');
  ok(td && !td.done && td.ownRoute === true && JSON.stringify(td.assignees) === '["office"]' && /Mark Google call/.test(td.label), 'the office has "⭐ Mark Google call <code>" To-Do (ownRoute, counted by the 48 h stuck check)', td);
  await txt(O1, 'BAD ' + c1 + ' wrong area');
  ok(task('LSAUNM_LI-w1').done, 'marking it (BAD by text) closes the 5 PM To-Do', task('LSAUNM_LI-w1'));

  console.log('3. speed-to-lead "assign a PM" (4 h / 24 h) → an Office To-Do only, no text, no e-mail');
  world2(); T = THU10; SMS.length = 0;
  const raw = { id: 'L-77', name: 'Fred Flint', title: 'Roof leak', phone: '9015557077', source: 'Website' };
  r = await SA.speedText('unasg', { key: 'L-77', raw, title: 'Roof leak', born: T - 4.2 * H });
  ok(!SMS.length && r.crmOnly && r.todo && r.todo.ok, 'BEFORE (4 h): a text to Owner 1 / Owner 2 → AFTER: no text', { r, sms: SMS.map(x => x.To) });
  td = task('LWASG_L-77'); ok(td && td.ownRoute && /Assign a PM/.test(td.label) && JSON.stringify(td.assignees) === '["office"]', 'the "👤 Assign a PM" Office To-Do', td);
  r = await SA.speedText('unasg24', { key: 'L-77', raw, title: 'Roof leak', born: T - 24.5 * H });
  ok(!SMS.length && r.crmOnly && tasks().filter(x => x.id === 'LWASG_L-77').length === 1 && task('LWASG_L-77').prio === 'high', 'BEFORE (24 h): a text to the office + To-Do → AFTER: the same one To-Do (raised to high), no text', { r, n: tasks().length });

  console.log('4. the BAD-lead dispute ladder: PM text → office To-Do → marketing To-Do → nothing to the Owners');
  world2(); T = THU10;
  await arrive(lead('LI-w4', 1)); const c4 = SA._lsaCode('LI-w4');
  await txt(O1, 'GOOD ' + c4 + ' Pat'); T += H; SMS.length = 0;
  await txt(PAT, 'BAD ' + c4 + ' wrong area');
  for (let i = 0; i < 4; i++) { T += 61 * 60e3; await SA.lsaEscTick(); }
  ok(!ownersTexted().some(x => /BAD lead/.test(x.Body)), 'BEFORE: the ladder ended with a text to the Owners → AFTER: none', SMS.map(x => [x.To, x.Body.slice(0, 50)]));
  ok(!toPh(OFF).length, 'BEFORE: the office got the ladder text → AFTER: no text to the office', toPh(OFF));
  td = task('LSAESC_bad_LI-w4'); ok(td && !td.done && td.ownRoute && /Dispute BAD lead/.test(td.label), 'the office step is the "⚖️ Dispute BAD lead" Office To-Do', td);
  ok(task('LSABADMKT_LI-w4') && !toPh(MMC).length, 'marketing: its To-Do, no text (as before)', task('LSABADMKT_LI-w4'));
  await txt(PAT, 'DISPUTED ' + c4);
  ok(task('LSAESC_bad_LI-w4').done, 'DISPUTED closes the office step To-Do', task('LSAESC_bad_LI-w4'));

  console.log('5. the "has not answered" ladder: the office step is a To-Do, not a text');
  world2(); T = THU10;
  await arrive(lead('LI-w5', 2)); const c5 = SA._lsaCode('LI-w5'); await txt(O1, 'GOOD ' + c5 + ' Pat'); SMS.length = 0;
  for (let i = 0; i < 3; i++) { T += 61 * 60e3; await SA.lsaEscTick(); }
  ok(!toPh(OFF).length && !ownersTexted().some(x => /has not answered/.test(x.Body)), 'BEFORE: "Pat has not answered" text to the office → AFTER: no text', SMS.map(x => [x.To, x.Body.slice(0, 50)]));
  td = task('LSAESC_reply_LI-w5'); ok(td && /has not answered the lead text/.test(td.label), 'the office has the "⏰ … has not answered" To-Do', td);

  console.log('6. Google\'s 48 h window (lsaAgeCheck, the old "25-day" item) → the office To-Do only');
  world2(); T = THU10;
  const L6 = lead('LI-w6', 3, { receivedAt: iso(T - 45 * H), leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(T - 45 * H), receivedAt: iso(T - 45 * H), lsaLink: 'https://c.gle/DEMO6' } });
  setKv('gc_lead_inbox', [L6]); SMS.length = 0;
  r = await SA.lsaAgeCheck();
  ok(!SMS.length && r.alerted.length === 1 && /CRM only/.test(r.alerted[0].text.skipped), 'BEFORE: an URGENT text to the Owners (emergency, day or night) → AFTER: no text', { r, sms: SMS.map(x => x.To) });
  td = task('LSA25_LI-w6'); ok(td && td.ownRoute === true && /qualify by/.test(td.label), 'the "⏰ qualify by" Office To-Do stays', td);

  console.log('7. lsarate LSADUE: no Owners\' 4 h / 1 h text; the 1 h step = the PM + the Marketing Manager (not the office)');
  world2(); T = THU10;
  await arrive(lead('LI-w7', 4)); const c7 = SA._lsaCode('LI-w7');
  await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-w7', pmEmail: EM.pat });
  T = THU10 + 44 * H + 5 * 60e3; SMS.length = 0; let k = await LR.tick();
  ok(!ownersTexted().length, 'BEFORE (4 h before due): a text to Owner 1 / Owner 2 → AFTER: none', { k, sms: SMS.map(x => [x.To, x.Body.slice(0, 40)]) });
  /* PMTEXTONLY (owner 12/18: "He should only be getting texts if we assign them to him only"): BEFORE the PM still got his 4 h reminder
     text → AFTER none — his ⭐ "Rate it in Google LSA" To-Do is in the CRM */
  ok(!toPh(PAT).length && (task('LSARATE_LI-w7') || {}).assignees && task('LSARATE_LI-w7').assignees.indexOf(EM.pat) >= 0, 'the PM gets no 4 h reminder text (PMTEXTONLY) — his ⭐ To-Do is in the CRM', { sms: SMS.map(x => x.To), td: task('LSARATE_LI-w7') });
  T = THU10 + 47 * H + 5 * 60e3; SMS.length = 0; k = await LR.tick();
  ok(!ownersTexted().length && !toPh(OFF).length, 'BEFORE (1 h before due): everyone incl. the office + the Owners → AFTER: not the office, not the Owners', { sms: SMS.map(x => [x.To, x.Body.slice(0, 40)]) });
  /* PMLSA (owner 12/18): the PM gets ONE deadline text per lead — he had it at 4 h — so BEFORE the PM + the Marketing Manager → AFTER the Marketing Manager only */
  ok(toPh(PAT).filter(x => /LAST REMINDER/.test(x.Body)).length === 0 && toPh(MMC).filter(x => /LAST REMINDER/.test(x.Body)).length === 1 && SMS.filter(x => /LAST REMINDER/.test(x.Body)).length === 1, 'the 1 h "LAST REMINDER": the Marketing Manager only (PMLSA: the PM had his one text at 4 h; his 24 h turn text is separate)', SMS.map(x => [x.To, x.Body.slice(0, 60)]));
  void c7;

  console.log('8. lsarate 24 h turn with no Marketing Manager → the office To-Do (high), no admin text');
  world2(); MM_ON = false; T = THU10;
  await arrive(lead('LI-w8', 5)); T = THU10 + 25 * H; SMS.length = 0;
  k = await LR.tick();
  ok(!ownersTexted().length && !SMS.length, 'BEFORE: "⭐ Rate Google LSA lead" text to the admins (Owners) → AFTER: no text', { k, sms: SMS.map(x => [x.To, x.Body.slice(0, 40)]) });
  td = task('LSARATE_LI-w8'); ok(td && td.prio === 'high' && td.ownRoute === true && !td.done, 'the office\'s "⭐ Rate it" To-Do goes up to high', td);

  console.log('9. approvals: no ping / 8 AM reminder to an Owner; the office gets no text; the Executive tier as before');
  world2(); T = Date.parse('2026-11-24T16:00:00Z');
  const PG = require(path.join(SRC, '_lib/apprping.js')), PT = [];
  PG.D.now = () => T; PG.D.push = async () => ({ to: [] }); PG.D.mail = async () => ({ ok: true });
  PG.D.text = async (email, text) => { PT.push({ email, text }); return { sent: 1 }; };
  const BOXP = { [EM.o1]: [{ key: 'ap2:A1', title: '💵 Pay change for a PM', raw: { kind: 'pay_change' } }], [EM.ex]: [{ key: 'ap2:A2', title: 'Change order', raw: { kind: 'change_order' } }], [EM.off]: [{ key: 'ap2:A3', title: 'Customer e-mail', raw: { kind: 'cust_email' } }] };
  PG.D.collect = async () => ({ box: JSON.parse(JSON.stringify(BOXP)), base: 'https://crm.grayco-cs.com', data: { users: getKv('users') } });
  setKv('gc_appr_ping', { at: iso(T - 3600e3), seen: {} }); setKv('gc_payroll_approvals', []);
  let pr = await PG.run({ force: true });
  ok(!PT.some(x => x.email === EM.o1) && ((pr.crm || []).concat(pr.bell || [])).some(x => x.email === EM.o1), 'BEFORE: the Owner got "✅ Approval waiting" (push / text) → AFTER: nothing (the ✅ Approvals page / badge + the Friday update)', { pr, PT });
  ok(!PT.some(x => x.email === EM.ex) && (pr.bell || []).some(x => x.email === EM.ex), 'TEXTRULES: the Executive tier — a calm approval is a bell, no text (urgent only texts)', { pr, PT });
  ok(!PT.some(x => x.email === EM.off) && ((pr.sent || []).some(x => x.email === EM.off && x.how === 'crm') || (pr.bell || []).some(x => x.email === EM.off)), 'BEFORE: the office could get a text → AFTER: no text (the ✅ Approvals card / bell)', pr);
  T = Date.parse('2026-11-25T14:05:00Z'); PT.length = 0; pr = await PG.run({ force: true });
  ok(!PT.some(x => x.email === EM.o1), 'BEFORE: the 8 AM "Still waiting on you" reminder to the Owner → AFTER: none', { pr, PT });

  console.log('10. job messages with nobody tagged: the PM → the job\'s estimator → the Owners');
  const staffU = [{ id: 'a', name: 'Ann Owner', email: EM.o1, role: 'Admin', active: true }, { id: 'p', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', active: true }, { id: 'e', name: 'Eddie Est', email: EM.est, role: 'Estimator', active: true }];
  const who = p => JMN.recipients({ pid: 'J1', text: 'hello' }, { users: staffU, projects: [Object.assign({ id: 'J1' }, p)] }, { email: 'someone@grayco-cs.com' });
  ok(who({ pm: 'Pat Miller' }).list.map(x => x.email).join() === EM.pat, 'a PM on the job → the PM (as before)', who({ pm: 'Pat Miller' }));
  ok(who({ estimator: 'Eddie Est' }).why === 'estimator' && who({ estimator: 'Eddie Est' }).list.map(x => x.email).join() === EM.est, 'BEFORE: no PM → the Owners → AFTER: the job\'s estimator', who({ estimator: 'Eddie Est' }));
  ok(who({}).why === 'owner' && who({}).list.some(x => x.email === EM.o1), 'neither → the Owners (as before)', who({}));

  console.log('11. notifyprefs: Superintendent / Mitigation Manager / Marketing Manager get their own defaults; Owners no emergency default');
  ok(NPX.roleOf({ role: 'Superintendent' }, 'staff', false) === 'super' && NPX.roleOf({ role: 'Mitigation Manager' }, 'staff', false) === 'mitigation' && NPX.roleOf({ role: 'Marketing Manager' }, 'staff', false) === 'marketing', 'roleOf: super / mitigation / marketing (BEFORE: "other" = every e-mail list)');
  const dS = NPX.defaults('super'), dM = NPX.defaults('mitigation'), dK = NPX.defaults('marketing');
  ok(!dS.mail.newAll && !dS.mail.bids && dS.mail.assigned && dS.text.newMine, 'Superintendent: assigned + approvals + messages, no lead lists', dS);
  ok(dM.text.emerg && dM.mail.emerg && !dM.mail.newAll, 'Mitigation Manager: emergencies (text + e-mail), no lead lists', dM);
  ok(!Object.keys(dK.text).length && !dK.mail.lsa && !dK.mail.newAll, 'Marketing Manager: no texts, no lead e-mails (the CRM)', dK);
  ok(NPX.defaults('owner', true).text.newAll && !NPX.defaults('owner', true).text.emerg, 'BEFORE: Owners {emerg, newAll} → AFTER: {newAll} (they keep the new-lead texts)', NPX.defaults('owner', true));

  console.log('12. on-call paging: after the rotation the office first, the Owners last');
  const pg = { chain: [{ email: 'a@x' }], step: 0, lastSentAt: iso(T - 60 * 60e3) }, cfg = { on: true, escalateMin: 10, rotation: [{ email: 'a@x' }] };
  const n1 = X10.pageNext(pg, T, cfg, { office: true });
  ok(n1 && n1.office === true && !n1.admins, 'BEFORE: "all admins" right after the rotation → AFTER: the office first', n1);
  const n2 = X10.pageNext(Object.assign({}, pg, { step: 1, officeAt: iso(T - 30 * 60e3), lastSentAt: iso(T - 30 * 60e3) }), T, cfg, { office: true });
  ok(n2 && n2.admins === true, 'then the admins (the Owners last)', n2);
  ok(X10.pageNext(pg, T, cfg).admins === true, 'no office given → as before', X10.pageNext(pg, T, cfg));

  console.log('13. Owners get nothing routine: every routine kind loses the Owner tier, nobody new is added, the lines go to Friday');
  const PPL = { users: getKv('users'), staff: [{ email: EM.ex, role: 'admin', admin_tier: 'executive' }, { email: EM.o1, role: 'admin' }, { email: EM.o2, role: 'admin' }] };
  const stashed = [], todos = [];
  OW._D.people = async () => PPL; OW._D.kvCas = async (k, f) => { const v = f(KV2[k]); if (v !== undefined) KV2[k] = v; return true; }; OW._D.kvGet = async k => KV2[k];
  OW._D.todo = async t => { todos.push(t); return { ok: true }; };
  const KV2 = {};
  for (const kind of OW.OFFICE_KINDS.concat(OW.FRIDAY_KINDS)) {
    const rr = await OW.routine(kind, [EM.o1, EM.o2, EM.ex, 'office@grayco-cs.com'], { title: kind + ' report', lines: ['a line'], todo: OW.OFFICE_KINDS.indexOf(kind) >= 0 ? { id: 'own_' + kind, label: kind } : null });
    ok(rr.to.indexOf(EM.o1) < 0 && rr.to.indexOf(EM.o2) < 0 && rr.to.indexOf(EM.ex) >= 0 && rr.to.indexOf(EM.off) < 0, kind + ': BEFORE e-mailed the Owners → AFTER: the Owners dropped, the Executive tier kept, nobody added (the office is not e-mailed)', rr);
  }
  ok((KV2[OW.STASH] || {}).items && KV2[OW.STASH].items.length === OW.OFFICE_KINDS.length + OW.FRIDAY_KINDS.length, 'each one is kept for the Friday update', KV2[OW.STASH]);
  ok(todos.length === OW.OFFICE_KINDS.length && todos.every(t => t.ownRoute === true && JSON.stringify(t.assignees) === '["office"]'), 'office kinds: an Office To-Do in the CRM (ownRoute)', todos.map(t => t.id));

  console.log('14. stuck 48 h: ONE text a day to the Owners, "N items stuck 48 h — open"');
  const now14 = Date.parse('2026-12-09T16:40:00Z');   /* Wed 10:40 AM Central */
  const TK = [{ id: 'LSAUNM_x', label: 'Mark it', addedAt: iso(now14 - 50 * H), assignees: ['office'] }, { id: 'LWASG_y', label: 'Assign', addedAt: iso(now14 - 49 * H), ownRoute: true },
    { id: 'LSAUNM_new', label: 'new', addedAt: iso(now14 - 2 * H) }, { id: 'LSAUNM_done', label: 'done', addedAt: iso(now14 - 90 * H), done: true }, { id: 'misc_1', label: 'Just a shared To-Do', addedAt: iso(now14 - 99 * H), assignees: ['office'] }];
  const CAME = { 'ap2:Z': { at: iso(now14 - 60 * H), title: 'Time off', to: [EM.off] }, 'ap2:Y': { at: iso(now14 - 60 * H), title: 'Owner pay change', to: [EM.o1] } };
  const items = OW.stuckItems(TK, CAME, [EM.off], now14);
  ok(items.length === 3 && items.some(x => x.id === 'ap:ap2:Z') && !items.some(x => /misc_|new|done|ap2:Y/.test(x.id)), 'stuck = routed To-Dos open 48 h + approvals the office has had 48 h (not other To-Dos, not new / done ones, not Owner-only approvals)', items);
  ok(OW.stuckText(3) === 'GrayCo: 3 items stuck 48 h — open crm.grayco-cs.com/#todo', 'the text', OW.stuckText(3));
  const ST = []; OW._D.kvRead = async keys => keys[0] === 'gc_office_tasks' ? { gc_office_tasks: TK } : { gc_appr_ping: { came: CAME } };
  OW._D.owners = async () => [{ email: EM.o1 }, { email: EM.o2 }]; OW._D.text = async o => { ST.push(o); return { sent: 2 }; };
  let sk = await OW.stuckTick({ now: now14 });
  ok(ST.length === 1 && ST[0].only.join() === [EM.o1, EM.o2].join() && ST[0].text === OW.stuckText(3) && ST[0].ownerOk && ST[0].noAway && ST[0].daily, 'one text to Owner 1 + Owner 2 (never an away cover)', { sk, ST });
  sk = await OW.stuckTick({ now: now14 + 3 * H });
  ok(ST.length === 1 && /already today/.test(sk.skipped), 'a second run the same day sends nothing', sk);
  sk = await OW.stuckTick({ now: Date.parse('2026-12-12T16:40:00Z') });
  ok(ST.length === 1 && /weekend/.test(sk.skipped), 'never on a weekend', sk);
  sk = await OW.stuckTick({ now: Date.parse('2026-12-10T04:00:00Z') });
  ok(ST.length === 1 && /text hours/.test(sk.skipped), 'only in the Owners\' text hours (7 AM – 9 PM Central)', sk);
  OW._D.kvRead = async keys => keys[0] === 'gc_office_tasks' ? { gc_office_tasks: [] } : { gc_appr_ping: { came: {} } };
  sk = await OW.stuckTick({ now: Date.parse('2026-12-10T16:40:00Z') });
  ok(ST.length === 1 && sk.n === 0, 'nothing stuck → no text', sk);

  console.log('15. the Friday update: the builder with demo data (read-only, no made-up numbers)');
  const FRI = Date.parse('2026-12-11T13:12:00Z');   /* Fri 7:12 AM Central */
  const day = n => new Date(FRI + n * 864e5).toISOString().slice(0, 10);
  const SRCD = { leads: [{ id: 'l1', source: 'Google LSA', createdAt: day(-3), lsaCheck: 'good' }, { id: 'l2', source: 'Google LSA', createdAt: day(-2), lsaCheck: 'bad' }, { id: 'l3', source: 'Website', createdAt: day(-1) },
      { id: 'l4', source: 'Website', createdAt: day(-20) }, { id: 'b1', title: 'Library re-roof', stage: 'bidding', bidDue: day(3) }],
    estimates: [{ id: 'e1', sentAt: day(-4), total: 12000 }, { id: 'e2', signedAt: day(-2), total: 8000 }],
    projects: [{ id: 'p1', name: 'Smith roof', startedAt: day(-3) }, { id: 'p2', name: 'Jones siding', completedAt: day(-1) }, { id: 'p3', name: 'Oak St gutters', startDate: day(4) }],
    invoices: [{ id: 'i1', sentAt: day(-2), amount: 5000, dueDate: day(-40), balance: 5000 }, { id: 'i2', paidAt: day(-1), amount: 3000 }],
    isInv: () => true, bal: r => +r.balance || 0, schedule: [], payrollRuns: [{ id: 'PR1', payDate: '2026-12-24', status: 'pending', lines: [{}, {}], totals: { gross: 9100 } }],
    queue: [{ id: 'Q1', kind: 'pay_change', status: 'waiting', title: 'Raise for a PM' }, { id: 'Q2', kind: 'change_order', status: 'waiting', title: 'CO 4' }],
    came: { a: { goneAt: day(-2), to: [EM.off] }, b: { goneAt: day(-2), to: [EM.o1] } }, office: [EM.off], stuckLog: [{ day: day(-2), n: 2, ids: ['td:a', 'td:b'] }],
    stash: [{ kind: 'scorecard', title: 'Weekly scorecard', lines: ['New leads 9'], at: iso(FRI - 4 * 864e5) }, { kind: 'payroll', title: 'Payroll not drafted', lines: ['No draft yet for the 12/18 pay day'], at: iso(FRI - 864e5) }],
    docs: [{ title: 'General liability COI', expires: day(10) }], oncall: { title: 'Project Manager' }, holds: [{ kind: 'bulk_delete', target: 'leads', cnt: 40, actor_title: 'Office Manager' }] };
  const M = OW.build(SRCD, FRI);
  ok(M.week.leads.total === 3 && M.week.leads.bySrc[0].src === 'Google LSA' && M.week.leads.bySrc[0].good === 1 && M.week.leads.bySrc[0].bad === 1, 'leads in by source, good / bad (this week only)', M.week.leads);
  ok(M.week.est.sent === 1 && M.week.est.sentAmt === 12000 && M.week.est.won === 1 && M.week.est.wonAmt === 8000, 'estimates sent / won (count + $)', M.week.est);
  ok(M.week.jobs.started === 1 && M.week.jobs.finished === 1 && M.week.inv.sent === 1 && M.week.inv.paid === 1 && M.week.ar.d60 === 5000, 'jobs started / finished, invoices sent / paid, overdue A/R buckets', [M.week.jobs, M.week.inv, M.week.ar]);
  ok(M.week.officeAppr === 1 && M.week.stuck === 2, 'approvals the office handled; items escalated as stuck', [M.week.officeAppr, M.week.stuck]);
  ok(M.next.jobs.length === 1 && M.next.bids.length === 1 && M.next.payroll.date === '2026-12-24' && M.next.payroll.status === 'pending' /* every 2 weeks; Dec 25 is a bank holiday */ && M.next.docs.length === 1 && M.next.oncall === 'Project Manager', 'next week: jobs starting, bids due, payroll, docs expiring, on call (a title)', M.next);
  ok(M.needN === 3 && M.need.some(n => n.sub === 'Pay change' && /#apx=/.test(n.link)) && M.need.some(n => n.sub === 'Payroll sign-off') && M.need.some(n => n.sub === 'Held big delete') && !M.need.some(n => /CO 4/.test(n.title)), 'needs an Owner: pay change, payroll sign-off, held big delete — each with an Open link (not a change order)', M.need);
  ok(M.week.notes.length === 2 && M.week.notes.some(n => n.kind === 'scorecard') && M.week.notes.some(n => n.kind === 'payroll'), 'the reports (scorecard, payroll set-up) from the stash', M.week.notes);
  const E0 = OW.build({}, FRI), S0 = OW.sections(E0);
  ok(!S0.wk.length && !S0.nx.filter(x => x.k !== 'Payroll').length && !E0.need.length, 'no data → the lines are left out (no invented numbers)', S0);
  const HT = OW.html(M);
  ok(/📅 Friday update/.test(HT) && /Needs an Owner \(3\)/.test(HT) && !NAVY.test(HT) && !/Ann Owner|Ben Owner|Olive|Pat Miller/.test(HT), 'the e-mail: no navy, titles only', HT.slice(0, 200));
  ok(OW.textOf(M) === 'GrayCo: Your Friday update is ready — 3 things need you. crm.grayco-cs.com/#home', 'the short text', OW.textOf(M));
  fs.mkdirSync('/dev/shm/ownwk', { recursive: true }); fs.writeFileSync('/dev/shm/ownwk/email.html', '<!doctype html><meta charset="utf-8"><body style="margin:0;padding:16px;background:#f4f1ea">' + HT + '</body>');
  fs.writeFileSync('/dev/shm/ownwk/card.json', JSON.stringify(OW.card(M)));

  console.log('16. the Friday run: Fridays only, once; one e-mail + one push + one text to each Owner');
  const SENT = { mail: [], push: [], text: [] };
  OW._D.crm = async () => ({}); OW._D.kvRead = async () => ({}); OW._D.tax = async () => null; OW._D.holds = async () => [];
  OW._D.mail = async (to, subj, html) => { SENT.mail.push({ to, subj, html }); return { ok: true }; }; OW._D.push = async (to, p) => { SENT.push.push({ to, p }); return { sent: to.length }; };
  OW._D.text = async o => { SENT.text.push(o); return { sent: 2 }; };
  OW._D.owners = async () => [{ slot: 1, email: EM.o1 }, { slot: 2, email: EM.o2 }]; OW._D.routing = async () => null;   /* NOTIFYROUTE: by role slot */
  let fr = await OW.run({ now: FRI - 864e5 });
  ok(/not Friday/.test(fr.skipped) && !SENT.mail.length, 'Thursday → nothing', fr);
  fr = await OW.run({ now: FRI });
  ok(SENT.mail.length === 1 && SENT.mail[0].to.join() === EM.o1 && SENT.push.length === 1 && SENT.text.length === 1 && SENT.text[0].ownerOk && SENT.text[0].only.join() === EM.o1 && /Your Friday update is ready/.test(SENT.text[0].text), 'Friday → one e-mail + one push + one text to Owner 1 only (NOTIFYROUTE: a report → Owner 1; Owner 2 reads the Home card)', { fr, SENT: { m: SENT.mail.length, p: SENT.push.length, t: SENT.text.length } });
  ok((await OW.latest()) && (await OW.latest()).ymd === '2026-12-11', 'the latest is kept for the Home card', await OW.latest());
  fr = await OW.run({ now: FRI + 3600e3 });
  ok(SENT.mail.length === 1 && /already/.test(fr.skipped), 'a second run that Friday sends nothing', fr);

  console.log('17. the Friday schedule gate (7:12 AM Central, CST or CDT) + netlify.toml');
  const SCH = require(path.join(SRC, 'owner-weekly-scheduled.js'));
  ok(SCH._due(Date.parse('2026-12-11T13:12:00Z')) && !SCH._due(Date.parse('2026-12-11T12:12:00Z')), 'December (CST): the 13:12 UTC run acts, 12:12 does not');
  ok(SCH._due(Date.parse('2026-07-10T12:12:00Z')) && !SCH._due(Date.parse('2026-07-10T13:12:00Z')), 'July (CDT): the 12:12 UTC run acts, 13:12 does not');
  ok(!SCH._due(Date.parse('2026-12-10T13:12:00Z')), 'Thursday never');
  const TOML = fs.readFileSync(path.join(WT, 'netlify.toml'), 'utf8');
  ok(/\[functions\."owner-weekly-scheduled"\]\s*\n\s*schedule = "12 12,13 \* \* 5"/.test(TOML) && /\[functions\."owner-stuck-scheduled"\]\s*\n\s*schedule = "40 15,16 \* \* \*"/.test(TOML), 'netlify.toml: Fridays 12:12 / 13:12 UTC; the stuck check daily');
  let hr = await SCH.handler.call(null); SCH._now = () => Date.parse('2026-12-10T13:12:00Z'); hr = await SCH.handler();
  ok(/not Friday 7 AM/.test(hr.body), 'the handler stops outside the gate', hr.body);

  console.log('18. the Owner-only Home card endpoint');
  const OWF = require(path.join(SRC, 'owner-weekly.js'));
  OWF._D.auth = async ev => ({ ok: true, email: ev.headers.who }); OWF._D.isOwner = async e => e === EM.o1; OWF._D.latest = async () => M;
  let rq = await OWF.handler({ httpMethod: 'GET', headers: { who: EM.ex } });
  ok(rq.statusCode === 403, 'an Executive / anyone else → 403 (no card)', rq);
  rq = await OWF.handler({ httpMethod: 'GET', headers: { who: EM.o1 } }); const cj = JSON.parse(rq.body);
  ok(rq.statusCode === 200 && cj.card && cj.card.need.length === 3 && cj.card.week.length >= 5, 'an Owner → the latest card', cj.card && cj.card.week);

  console.log('19. the Home card (index.html patch OWNWEEK)');
  const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8'), mm = /<script id="gc-patch-ownweek">([\s\S]*?)<\/script>/.exec(html);
  ok(mm && html.split('<script id="gc-patch-ownweek">').length === 2 && html.indexOf('<script id="gc-patch-ownweek">') < html.indexOf('<script id="gc-patch-dashsched">'), 'the block is in once, before DASHSCHED');
  const ctx = { window: {}, document: {}, setInterval(){ return 0; } }; ctx.window = ctx; ctx.localStorage = { getItem: () => null };
  vm.createContext(ctx); vm.runInContext(mm[1], ctx);
  const CH = ctx._gcOwnWeek.render(JSON.parse(JSON.stringify(OW.card(M))));
  ok(/Needs an Owner \(3\)/.test(CH) && (CH.match(/>Open</g) || []).length === 3 && /This week/.test(CH) && /Next week/.test(CH) && !NAVY.test(CH + mm[1]), 'the card: needs an Owner with Open links, this week, next week; no navy', CH.slice(0, 160));
  ok(!/alert\(|confirm\(|prompt\(|window\.open/.test(mm[1]), 'no pop-ups');
  fs.writeFileSync('/dev/shm/ownwk/card.html', CH);

  console.log('20. Estimators: far fewer e-mails, batched');
  const PPE = { users: [{ email: EM.est, role: 'Estimator', active: true }, { email: EM.pat, role: 'Project Manager', active: true }], staff: [] };
  const est = EMX.estimators(PPE); ok(est[EM.est] && !est[EM.pat], 'an Estimator by role');
  const bids = EMX.bidsOf([{ id: 'B1', title: 'Library re-roof', estimatorEmail: EM.est, bidDue: '2026-12-14' }, { id: 'B2', title: 'Not his', estimatorEmail: 'x@grayco-cs.com' }], est);
  ok(bids.B1 && !bids.B2, 'only the bids assigned to him');
  const MON9 = Date.parse('2026-12-04T15:00:00Z'), WED9 = Date.parse('2026-12-09T15:00:00Z');
  const rows = [{ id: 'm1', thread: 't1', lead: 'B1', dir: 'in', from: 'Gina GC <gina@gcbuild.test>', subject: 'Scope', at: iso(MON9) },
    { id: 'm2', thread: 't2', lead: 'B1', dir: 'in', from: 'gc@gcbuild.test', subject: 'RFI 3 answer posted', at: iso(WED9 - H) },
    { id: 'm3', thread: 't3', lead: 'B1', dir: 'in', from: 'gc@gcbuild.test', subject: 'Addendum 2 issued', at: iso(WED9 - H) },
    { id: 'm4', thread: 't4', lead: 'B1', dir: 'in', from: 'gc@gcbuild.test', subject: 'hello', at: iso(MON9) }, { id: 'm5', thread: 't4', lead: 'B1', dir: 'out', from: EM.est, subject: 'Re: hello', at: iso(MON9 + H) },
    { id: 'm6', thread: 't6', lead: 'B2', dir: 'in', from: 'gc@other.test', subject: 'question', at: iso(MON9) }];
  ok(EMX.bizHours(MON9, WED9) >= 24 && EMX.bizHours(Date.parse('2026-12-12T00:00:00Z'), Date.parse('2026-12-14T13:00:00Z')) === 0, 'business hours: Mon–Fri 7 AM–6 PM Central (a weekend counts 0)');
  const sc = EMX.scanRows(rows, bids, WED9, {});
  ok(sc.some(x => x.kind === 'noreply' && x.id === 'noreply:t1') && sc.some(x => x.kind === 'gc' && /RFI/.test(x.line)) && sc.some(x => x.kind === 'addendum') && !sc.some(x => x.id === 'noreply:t4') && !sc.some(x => x.bid === 'B2'),
    '(a) no reply in 24 business hours, (e) an RFI answer, (b) an addendum e-mail; a thread he answered and a bid not his → nothing', sc);
  ok(!EMX.scanRows(rows, bids, WED9, { 'noreply:t1': 'x' }).some(x => x.id === 'noreply:t1'), 'one reminder per thread');
  /* owner 12/9: (a) covers EVERY customer on his work — a homeowner on his residential lead, an insurance customer on his estimate — not just GCs */
  const WK = EMX.workOf({ leads: [{ id: 'B1', title: 'Library re-roof', estimatorEmail: EM.est, bidDue: '2026-12-14', dueToCompany: 'Demo GC Co' },
      { id: 'R1', title: 'Roof leak — residential', leadKind: 'Residential', estimatorEmail: EM.est, contact: { name: 'Hana Home', email: 'hana.home@example.test' } },
      { id: 'R2', title: 'Not his', leadKind: 'Residential', estimatorEmail: EM.pat, contact: { email: 'other.home@example.test' } }],
    estimates: [{ id: 'E7', name: 'Hail claim — siding', estimator: 'Eddie Est', pid: 'P7', client: 'Ian Insured', clientEmail: 'ian.insured@example.test' }],
    projects: [{ id: 'P7', name: 'Hail claim — siding', customerEmail: 'ian.insured@example.test', insurance: 'Demo Mutual' }] }, est, [{ name: 'Eddie Est', email: EM.est }]);
  ok(WK.byLead.R1 && WK.byLead.R1.bid === false && !WK.byLead.R2 && WK.byPid.P7 && WK.byEmail['hana.home@example.test'] && WK.byEmail['ian.insured@example.test'] && !WK.byEmail['other.home@example.test'] && !Object.keys(WK.byEmail).some(e => /grayco-cs\.com$/.test(e)),
    'his work: his bids, his residential leads and his estimates (estimator by name too), keyed by lead, job and the customer\'s e-mail (never a GrayCo address; not other people\'s leads)', Object.keys(WK.byEmail));
  const rowsC = rows.concat([
    { id: 'h1', thread: 'th1', lead: '', dir: 'in', from: 'hana.home@example.test', fromName: 'Hana Home', subject: 'Question about the roof estimate', at: iso(MON9) },
    { id: 'i1', thread: 'ti1', pid: 'P7', dir: 'in', from: 'ian.insured@example.test', fromName: 'Ian Insured', subject: 'Adjuster approved the claim', at: iso(MON9) },
    { id: 'i2', thread: 'ti2', dir: 'in', from: 'ian.insured@example.test', fromName: 'Ian Insured', subject: 'photos', at: iso(WED9 - 2 * H) },
    { id: 'o1', thread: 'to1', dir: 'in', from: 'other.home@example.test', subject: 'hello?', at: iso(MON9) }]);
  const sc2 = EMX.scanRows(rowsC, WK, WED9, {});
  const hn = sc2.find(x => x.id === 'noreply:th1'), inr = sc2.find(x => x.id === 'noreply:ti1');
  ok(hn && hn.who === 'Hana Home' && hn.bid === 'R1' && inr && inr.who === 'Ian Insured' && sc2.some(x => x.id === 'noreply:t1'),
    '(a) a homeowner (residential lead, matched by her e-mail) and an insurance customer (estimate, matched by the job) who got no reply in 24 business hours → "no reply" items, like the GC\'s', sc2.filter(x => x.kind === 'noreply'));
  ok(!sc2.some(x => x.id === 'noreply:ti2') && !sc2.some(x => x.id === 'noreply:to1') && !sc2.some(x => x.bid === 'R1' && x.kind === 'gc'),
    'not yet 24 business hours → nothing; a customer on someone else\'s lead → nothing; a homeowner\'s "question" is not a GC question (b / e are bids only)', sc2.map(x => x.id));
  const CM = EMX.compose([hn, inr]);
  ok(/Hana Home e-mailed you — no reply yet/.test(CM.html) && /Ian Insured e-mailed you — no reply yet/.test(CM.html) && /2 things on your bids and estimates/.test(CM.subject) && !NAVY.test(CM.html),
    'the wording: "<customer> e-mailed you — no reply yet"', CM.subject);
  ok(/Ian Insured e-mailed you — no reply yet: Hail claim — siding/.test(EMX.compose([inr]).subject), 'one item: the subject says it too', EMX.compose([inr]).subject);
  const KV3 = {}, EM3 = []; EMX._D.kvCas = async (k, f) => { const v = f(KV3[k]); if (v !== undefined) KV3[k] = JSON.parse(JSON.stringify(v)); return true; };
  EMX._D.people = async () => PPE; EMX._D.mail = async (to, subj, html) => { EM3.push({ to, subj, html }); return { ok: true }; }; EMX._D.crm = async () => ({ gc_job_messages: [{ id: 'MSG1', readBy: { [EM.est]: 'x' } }] });
  await EMX.queue(sc); await EMX.add({ id: 'sub:1', kind: 'subbid', est: EM.est, bid: 'B1', title: 'Library re-roof', line: 'Bid in for roofing', who: 'Acme Roofing', due: '2026-12-14' });
  await EMX.add({ id: 'pp:1', kind: 'addendum', est: EM.est, bid: 'B1', title: 'Library re-roof', line: 'Addendum 3', msgId: 'MSG1' });
  ok((await EMX.add({ id: 'z', kind: 'subbid', est: EM.pat })).queued === 0, 'only an Estimator is queued (a PM keeps his own e-mails)');
  let fl = await EMX.flush({ now: WED9 });
  ok(EM3.length === 1 && EM3[0].to === EM.est && /4 things on your bids/.test(EM3[0].subj) && /Acme Roofing/.test(EM3[0].html) && !/Addendum 3/.test(EM3[0].html) && !NAVY.test(EM3[0].html), 'ONE e-mail with (a) (b) (c) (e); the addendum he already opened in the CRM is dropped', { fl, s: EM3.map(x => x.subj) });
  await EMX.add({ id: 'sub:2', kind: 'subbid', est: EM.est, bid: 'B1', title: 'Library re-roof', line: 'Bid in', who: 'Beta Co', due: '2026-12-14' });
  fl = await EMX.flush({ now: WED9 + H });
  ok(EM3.length === 1 && fl.waiting.some(x => /2 hours/.test(x.why)), 'at most one every 2 hours', fl);
  fl = await EMX.flush({ now: Date.parse('2026-12-10T01:30:00Z') });
  ok(EM3.length === 1 && fl.waiting.some(x => /work hours/.test(x.why)), 'never outside work hours (7:30 PM)', fl);
  fl = await EMX.flush({ now: Date.parse('2026-12-12T16:00:00Z') });
  ok(EM3.length === 2, 'Saturday: sent only because the bid is due Monday', fl);
  await EMX.add({ id: 'sub:3', kind: 'subbid', est: EM.est, bid: 'B9', title: 'Due Wednesday', line: 'Bid in', who: 'Gamma', due: '2026-12-16' });
  fl = await EMX.flush({ now: Date.parse('2026-12-13T20:00:00Z') });
  ok(EM3.length === 2 && fl.waiting.some(x => /weekend/.test(x.why)), 'Sunday, nothing due Monday → waits for Monday', fl);
  const BA = fs.readFileSync(path.join(SRC, '_lib/bid-alerts.js'), 'utf8');
  ok(/W\.role\(e\) === 'estimator' && theirs\.indexOf\(low\(e\)\) < 0/.test(BA), 'bid-alerts deliver: an Estimator never gets a new-lead / bid / LSA e-mail that is not his (whatever a switch says)');

  console.log('\n' + (fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
