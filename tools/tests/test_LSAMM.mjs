// test_LSAMM.mjs [worktree] — patch LSAMM (owner 12/7): "⭐ Rate it in Google LSA" — the PM + the office for 24 hours, then the
// Marketing Manager (by profile: gc_staff profile 'marketing' + mkt_active; title only). Node only; everything mocked (Supabase REST:
// an in-memory gc_kv; Twilio: recorded, never sent; the mailer: recorded). Made-up people, numbers and links.
//   1. at call time the Marketing Manager gets nothing; the office gets the "⭐ Rate it in Google LSA" To-Do (the PM joins when assigned; an admin PM does not)
//   2. rated within 24 h (RATED <code> from the PM / from the office's cell / the CRM button) → the Marketing Manager is never messaged
//   3. not rated → after 24 h ONE message to the Marketing Manager: redacted (last 4, no customer name / address / e-mail), verdict + comment
//   4. weekends count (owner 12/8): a turn that lands at night waits for 7 AM Central, any day
//   5. his replies: RATED works; BAD / junk is refused (read-only, nothing changes); "<code> <name>" assigns an UNASSIGNED lead (logged as by
//      the Marketing Manager); in the CRM: no bad / good, assign only an unassigned lead, the list is redacted
//   6. the switch "Marketing Manager gets LSA rating turns" off → nothing goes to him
//   7. admins: never the rating step while there is a Marketing Manager (GOOD ladder, 24 h turn); no Marketing Manager → the admins get the turn
//   8. "LSA lead default when not assigned": Admin (Owner 2, default) / Office
//   9. LSADUE (owner 12/8): due = arrival + 48 h, not rated → the PM at 8/6/4/2 h, the Owners at 4 h (LEADWATCH's 8-h owners' text gone),
//      everyone at 1 h (one text a person); employees never 6 PM–7 AM (→ 5:30 PM), Owners never 9 PM–7 AM (→ 8:30 PM); weekends count;
//      a missed sweep sends only the latest step; rated → nothing; SMS_ALERTS_OFF stops it
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-lsamm', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', mm: 'mkt.person@example.test' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pat': EM.pat, 'tok-off': EM.off, 'tok-mm': EM.mm };
let MM_ON = true;
const STAFF = () => Object.assign({ [EM.o1]: { role: 'admin', name: 'Ann Owner', active: true }, [EM.o2]: { role: 'admin', name: 'Ben Owner', active: true }, [EM.off]: { role: 'office', name: 'Olive Office', active: true },
  [EM.pat]: { role: 'Project Manager', name: 'Pat Miller', active: true } }, MM_ON ? { [EM.mm]: { role: 'staff', name: 'Mark Eting', active: false, profile: 'marketing', mkt_active: true } } : {});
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
const lead = (id, n, o) => Object.assign({ id, title: 'Google LSA call', source: 'Google LSA', status: 'new', address: '12 Elm St, Bartlett, TN 38133',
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

(async () => {
  console.log('1. at call time: nothing to the Marketing Manager; the office has the ⭐ rate To-Do');
  world(); T = THU10;
  const L1 = lead('LI-m1', 0), c1 = SA._lsaCode('LI-m1');
  await arrive(L1);
  ok(toPh(MMC).length === 0 && MAIL.length === 0, 'no text / e-mail to the Marketing Manager when the call comes in', SMS.map(x => [x.To, x.Body]));
  ok(toPh(O1).length === 1, 'the owners still get their normal lead text', SMS.map(x => x.To));
  let td = task('LSARATE_LI-m1');
  ok(td && !td.done && JSON.stringify(td.assignees) === '["office"]' && /⭐ Rate it in Google LSA/.test(td.label) && td.label.includes('RATED ' + c1), 'the office To-Do "⭐ Rate it in Google LSA … RATED <code>"', td);
  let r = await api('tok-o2', 'POST', { lsaassign: '1' }, { leadId: 'LI-m1', pmEmail: EM.pat });
  td = task('LSARATE_LI-m1');
  ok(r.ok && td.assignees.includes(EM.pat) && td.assignees.includes('office') && !td.assignees.some(e => /owner/.test(e)), 'assigned to the PM → he joins the To-Do (admins never)', td);

  console.log('2. rated within 24 h → the Marketing Manager is never messaged');
  SMS.length = 0;
  r = await txt(PAT, 'RATED ' + c1);
  ok(r && r.rated === true && item('LI-m1').lsaRatedAt && item('LI-m1').lsaRatedBy === 'Pat Miller' && task('LSARATE_LI-m1').done, 'the PM texts RATED <code> → rated, the To-Do closes', { r, x: item('LI-m1') });
  ok(/marked ⭐ rated in Google/.test((toPh(PAT)[0] || {}).Body || ''), 'he gets the confirmation', toPh(PAT));
  T = THU10 + 25 * H; SMS.length = 0; let k = await LR.tick();
  ok(toPh(MMC).length === 0 && MAIL.length === 0 && !k.sent.length, 'after 24 h: rated → no turn for the Marketing Manager', k);
  /* the office's cell (not on the alerts list) and the CRM button */
  world(); T = THU10; await arrive(lead('LI-m2', 1)); const c2 = SA._lsaCode('LI-m2'); SMS.length = 0;
  r = await txt(OFF, 'rated ' + c2);
  ok(r && r.rated === true && item('LI-m2').lsaRatedBy === 'Olive Office', 'the office texts "rated <code>" from her cell → rated', r);
  world(); T = THU10; await arrive(lead('LI-m3', 2));
  r = await api('tok-off', 'POST', { lsamark: '1' }, { leadId: 'LI-m3', verdict: 'rated' });
  ok(r.__code === 200 && r.ok && item('LI-m3').lsaRatedAt && task('LSARATE_LI-m3').done, 'the CRM button ⭐ Rated in Google ✓ (?lsamark verdict rated)', r);
  r = await api('tok-off', 'GET', { lsaleads: '1' });
  ok((r.items || []).find(x => x.id === 'LI-m3').rated && (r.items || []).find(x => x.id === 'LI-m3').ratedBy === 'Olive Office', 'the list shows ⭐ rated + by whom', r.items);
  T = THU10 + 26 * H; SMS.length = 0; k = await LR.tick();
  ok(!toPh(MMC).length && !MAIL.length, 'rated in the CRM → no turn', k);

  console.log('3. not rated in 24 h → ONE redacted message to the Marketing Manager');
  world(); T = THU10;
  await arrive(lead('LI-m4', 3)); const c4 = SA._lsaCode('LI-m4');
  await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-m4', pmEmail: EM.pat });
  T += 2 * H; await txt(PAT, 'talked to Zelda at 12 Elm St, wants a new roof, call her at 901-555-7004');
  ok(item('LI-m4').lsaCheck === 'good', 'the PM\'s words made it a GOOD lead', item('LI-m4'));
  SMS.length = 0; T = THU10 + 23 * H; k = await LR.tick();
  ok(!toPh(MMC).length && !k.sent.length, 'before 24 h: nothing', k);
  T = THU10 + 24 * H + 600e3; k = await LR.tick();
  const mb = (toPh(MMC)[0] || {}).Body || '';
  ok(toPh(MMC).length === 1 && k.sent.length === 1 && k.sent[0].to === 'mm', 'after 24 h: one text to the Marketing Manager\'s cell', { k, sms: SMS.map(x => [x.To, x.Body]) });
  ok(mb.includes(c4) && /caller …7004/.test(mb) && /Roofing — roof repair/.test(mb) && /Bartlett/.test(mb) && /Call 11\/19/.test(mb) && /Rate it in Google LSA — reply RATED /.test(mb), 'it has the code, last 4, service, city, call time, "Rate it in Google LSA — reply RATED <code>"', mb);
  ok(/Verdict: Good \(PM Pat\): "/.test(mb) && /wants a new roof/.test(mb), 'the PM\'s verdict and comment', mb);
  ok(!PRIV.test(mb) && !/9015557004|555-7004/.test(mb), 'no customer name, address, e-mail or full number in his message', mb);
  ok(!SMS.some(x => /Your turn|⭐ Rate Google LSA/.test(x.Body) && !String(x.To).endsWith(MMC)), 'nobody else gets that turn', SMS.map(x => x.To));
  SMS.length = 0; T += 3 * H; k = await LR.tick();
  ok(!toPh(MMC).length, 'only once', k);

  console.log('4. weekends count (owner 12/8); only the night waits');
  world(); T = FRI16;
  await arrive(lead('LI-m5', 4)); SMS.length = 0;
  T = FRI16 + 31 * H; k = await LR.tick();   /* Sat 11 PM */
  ok(!toPh(MMC).length && /daytime hours/.test(k.waits || ''), 'Saturday 11 PM: waits for the morning', k);
  T = Date.parse('2026-11-22T12:00:00Z'); k = await LR.tick();   /* Sun 6 AM */
  ok(!toPh(MMC).length, 'Sunday 6 AM: still waits', k);
  T = Date.parse('2026-11-22T14:00:00Z'); k = await LR.tick();   /* Sun 8 AM */
  ok(toPh(MMC).length === 1 && /Verdict: Not marked yet — no PM yet/.test(toPh(MMC)[0].Body) && /The office or an admin assigns it\./.test(toPh(MMC)[0].Body) && !/To assign it reply/.test(toPh(MMC)[0].Body), 'Sunday 8 AM: sent on the weekend (PMLSA 12/18: BEFORE "To assign it reply <code> <first name>" → AFTER "The office or an admin assigns it.")', toPh(MMC).map(x => x.Body));

  console.log('5. his replies');
  T = Date.parse('2026-11-23T14:00:00Z');   /* Mon 8 AM: the PM's own lead text is a weekday text */
  const c5 = SA._lsaCode('LI-m5'); SMS.length = 0;
  r = await txt(MMC, 'BAD ' + c5 + ' junk call');
  ok(r && r.readOnly && chk('LI-m5') === 'pending' && !item('LI-m5').lsaReason, 'BAD <code> from the Marketing Manager → refused, the lead is unchanged', { r, x: item('LI-m5') });
  ok(/read-only — nothing changed/.test((toPh(MMC)[0] || {}).Body || ''), 'he is told "read-only"', toPh(MMC));
  r = await txt(MMC, 'junk');
  ok(r && r.readOnly && chk('LI-m5') === 'pending', '"junk" → refused too');
  SMS.length = 0;
  /* PMLSA (owner 12/18: "he shouldn't get any leads to him unless they are assigned directly from admin or office"): BEFORE "<code> Pat" from
     the Marketing Manager assigned the lead → AFTER refused, nothing changed (only the office / an admin gives a PM a lead) */
  r = await txt(MMC, c5 + ' Pat');
  ok(r && r.refused && !item('LI-m5').pm && /only the office or an admin/.test((toPh(MMC)[0] || {}).Body || ''), '"<code> Pat" → refused (PMLSA: only the office or an admin assigns), nothing changed', { r, x: item('LI-m5') });
  ok(!toPh(PAT).length, 'the PM gets no lead text', SMS.map(x => [x.To, x.Body]));
  SMS.length = 0;
  await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-m5', pmEmail: EM.pat }); SMS.length = 0;
  r = await txt(MMC, c5 + ' Olive');
  ok(r && r.refused && item('LI-m5').pm === 'Pat Miller', 'already assigned (by an admin) → he cannot re-assign it', r);
  r = await txt(MMC, 'RATED ' + c5);
  ok(r && r.rated === true && item('LI-m5').lsaRatedBy === 'Marketing Manager', 'RATED <code> from him → rated (by the Marketing Manager)', { r, x: item('LI-m5') });
  r = await txt(MMC, 'see you at the meeting tomorrow');
  ok(r === null || !r.lsa, 'an unrelated text is not taken as a lead answer', r);
  /* in the CRM */
  world(); T = THU10; await arrive(lead('LI-m6', 5));
  r = await api('tok-mm', 'GET', { lsaleads: '1' });
  const row = (r.items || []).find(x => x.id === 'LI-m6') || {};
  ok(r.__code === 200 && row.redacted && row.phone === '9015557006' /* owner 12/24: he sees the number (LSASENDNOPH) */ && !/12 Elm/.test(JSON.stringify(r.items)) /* patch MKTPHONE: name, phone, e-mail yes (owner 12/24), street address no */, 'the Marketing Manager\'s Google calls list: who called, no street address', r.items);
  r = await api('tok-mm', 'POST', { lsaassign: '1' }, { leadId: 'LI-m6', verdict: 'bad', reason: 'junk' });
  ok(r.__code === 403 && chk('LI-m6') === 'pending', 'in the CRM: assign-with-bad → 403', r);
  r = await api('tok-mm', 'POST', { lsaassign: '1' }, { leadId: 'LI-m6', pmEmail: EM.pat });
  ok(r.__code === 403 && !item('LI-m6').pm, 'in the CRM: BEFORE he assigned an unassigned lead → AFTER 403 (PMLSA: only the office or an admin)', r);
  await arrive(lead('LI-m7', 5)); r = await api('tok-mm', 'POST', { lsamark: '1' }, { leadId: 'LI-m7', verdict: 'bad', reason: 'Spam / robocall' });   /* patch MKTPHONE (owner 12/28: "He needs a button so he can qualify lsa") */
  ok(r.ok && chk('LI-m7') === 'bad', 'in the CRM: he marks a Google lead not good', r);
  r = await api('tok-mm', 'POST', { lsamark: '1' }, { leadId: 'LI-m7', verdict: 'good' }); ok(r.__code === 409 && chk('LI-m7') === 'bad', 'an answer that is there stays; the office can change it', r);
  await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-m6', pmEmail: EM.pat });
  r = await api('tok-mm', 'POST', { lsaassign: '1' }, { leadId: 'LI-m6', pmEmail: EM.o1 });
  ok(r.__code === 409 && item('LI-m6').pm === 'Pat Miller', 'an assigned lead: refused', r);
  r = await api('tok-mm', 'POST', { lsamark: '1' }, { leadId: 'LI-m6', verdict: 'rated' });
  ok(r.__code === 200 && item('LI-m6').lsaRatedBy === 'Marketing Manager', 'in the CRM: ⭐ Rated in Google ✓', r);

  console.log('6. the switch off → nothing to him; no cell → e-mail');
  world(); T = THU10; await arrive(lead('LI-m7', 0));
  r = await api('tok-o1', 'POST', { alerts: '1' }, { settings: { people: {}, mm: { turns: false, fullPhone: false } } });
  ok(r.ok && r.settings.mm && r.settings.mm.turns === false, 'Admin → 📱 Text alerts: "Marketing Manager gets LSA rating turns" off', r.settings);
  SMS.length = 0; MAIL.length = 0; T = THU10 + 25 * H; k = await LR.tick();
  ok(!toPh(MMC).length && !MAIL.length && k.sent.length === 1 && /off/.test(k.sent[0].mm[0].skipped || ''), 'off → no text, no e-mail', k);
  world(); T = THU10; noMmCell(); await arrive(lead('LI-m8', 1)); SMS.length = 0; MAIL.length = 0;
  r = await api('tok-o1', 'GET', { alerts: '1' });
  ok(r.settings.mm && r.settings.mm.turns === true && r.settings.mm.fullPhone === false && r.mm.count === 1 && r.mm.cell === 0, 'defaults: turns on, full number off; the card knows he has no cell', { mm: r.settings.mm, c: r.mm });
  T = THU10 + 25 * H; k = await LR.tick();
  ok(MAIL.length === 1 && MAIL[0].to[0] === EM.mm && /…7002/.test(MAIL[0].html) && !PRIV.test(MAIL[0].html) && !SMS.length, 'no cell → one e-mail via the mailer (redacted)', MAIL);
  world(); T = THU10; await arrive(lead('LI-m9', 2));
  await api('tok-o1', 'POST', { alerts: '1' }, { settings: { people: {}, mm: { turns: true, fullPhone: true } } });
  SMS.length = 0; T = THU10 + 25 * H; k = await LR.tick();
  ok(/caller \(901\) 555-7003/.test((toPh(MMC)[0] || {}).Body || '') && !/Zelda/.test((toPh(MMC)[0] || {}).Body || ''), 'the full-number setting on → his message has the full number (still no name)', toPh(MMC));

  console.log('7. admins and the rating step');
  world(); T = THU10;
  await arrive(lead('LI-a1', 3)); await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-a1', pmEmail: EM.pat });
  SMS.length = 0; T += H; await txt(PAT, 'met them, real roof job');
  /* PMTEXTONLY (owner 12/18): BEFORE the PM got the "⭐ rate it in Google LSA" text → AFTER his 🔔 in the CRM (no text); the admins nothing */
  ok(!toPh(O1).concat(toPh(O2)).some(x => /rate it in Google|qualified in Google/i.test(x.Body)) && !toPh(PAT).some(x => /⭐ rate it in Google LSA/.test(x.Body)) && (getKv('gc_staff_bell') || []).some(x => x.to === EM.pat && /⭐ Rate GOOD lead/.test(x.title)), 'GOOD → the PM gets "⭐ Rate GOOD lead" as a 🔔 (PMTEXTONLY: no text); the admins do not', SMS.map(x => [x.To, x.Body.slice(0, 80)]));
  T += 61 * 60e3; await SA.lsaEscTick(); T += 61 * 60e3; await SA.lsaEscTick(); T += 61 * 60e3; await SA.lsaEscTick();
  ok(!toPh(O1).concat(toPh(O2)).some(x => /rate it in Google|qualified in Google/i.test(x.Body)), 'the GOOD reminders never reach the admins', SMS.map(x => [x.To, x.Body.slice(0, 80)]));
  T = THU10 + 25 * H; SMS.length = 0; k = await LR.tick();
  ok(toPh(MMC).length === 1 && !toPh(O1).length && !toPh(O2).length, 'with a Marketing Manager: the 24 h turn is his, never the admins\'', k);
  T = THU10 + 41 * H; SMS.length = 0; k = await SA.lsaAgeCheck();
  ok(!toPh(O1).length && !toPh(O2).length, 'the 48 h check does not text the admins for a GOOD lead missing only the Google rating', k);
  /* an admin as the PM → the To-Do stays the office's */
  world(); T = THU10; await arrive(lead('LI-a2', 4));
  await api('tok-o2', 'POST', { lsaassign: '1' }, { leadId: 'LI-a2', pmEmail: EM.o1 });
  ok(JSON.stringify(task('LSARATE_LI-a2').assignees) === '["office"]', 'the PM is an admin → the rating To-Do stays the office\'s only', task('LSARATE_LI-a2'));
  /* no Marketing Manager → the admins get the turn */
  world(); MM_ON = false; T = THU10; await arrive(lead('LI-a3', 5)); SMS.length = 0;
  T = THU10 + 25 * H; k = await LR.tick();
  /* OWNWEEK (owner 12/9): BEFORE the admins (= the Owners) got a "⭐ Rate Google LSA lead" text → AFTER the office's To-Do, raised to high */
  ok(k.sent.length === 1 && k.sent[0].to === 'admins' && !toPh(O1).length && !toPh(O2).length && !toPh(MMC).length && task('LSARATE_LI-a3').prio === 'high', 'no active Marketing Manager → the 24 h turn is the office\'s To-Do (high), no text to the Owners (OWNWEEK)', { k, sms: SMS.map(x => [x.To, x.Body]), t: task('LSARATE_LI-a3') });
  MM_ON = true;

  console.log('8. LSA lead default when not assigned');
  world(); T = THU10;
  let d = await SA.lsaDefaultPm();
  ok(d && d.email === EM.o2 && d.auto, 'default: Admin (Owner 2, by role)', d);
  r = await api('tok-o1', 'POST', { lsapm: '1' }, { id: '@office' });
  d = await SA.lsaDefaultPm();
  ok(r.ok && d && d.email === EM.off && d.id === '@office', 'Office → the office role', { r, d });
  r = await api('tok-o1', 'GET', { lsaleads: '1' });
  ok(r.defaultPm === '@office', 'the list says Office is the default', r.defaultPm);
  r = await api('tok-mm', 'POST', { lsapm: '1' }, { id: '@owner2' });
  ok(r.__code === 403, 'the Marketing Manager cannot change it', r);
  const BI = require(path.join(SRC, 'bid-inbox.js'));
  ok(typeof BI === 'object', 'bid-inbox loads (its 5 PM default reads lsaDefaultPm)');

  console.log('9. LSADUE (owner 12/8): Google\'s deadline (arrival + 48 h) — reminders while the lead is not rated');
  const due = ph => toPh(ph).filter(x => /⏰ .*Google LSA lead .* is not rated yet/.test(x.Body));
  const dueAll = () => SMS.filter(x => /⏰ .*Google LSA lead .* is not rated yet/.test(x.Body));
  const ALL = [PAT, OFF, MMC, O1, O2];
  const counts = () => ALL.map(ph => due(ph).length).join(',');
  ok(SA.LSA_WARN_LEFT_H === 4 && SA.LSA_DISPUTE_WINDOW_H === 48, 'the owners\' warning is at 4 h left of Google\'s 48 (was 8)', SA.LSA_WARN_LEFT_H);
  /* A: a weekday lead, every step in the daytime */
  world(); T = Date.parse('2026-11-19T00:02:00Z');   /* Wed 11/18 ~6 PM Central → due Fri 11/20 ~6 PM */
  await arrive(lead('LI-d1', 0)); await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-d1', pmEmail: EM.pat });
  const cd1 = SA._lsaCode('LI-d1'), DUE1 = SA._r.arrivedOf(item('LI-d1')) + 48 * H;
  SMS.length = 0; T = DUE1 - 8 * H - 600e3; k = await LR.tick();
  ok(!dueAll().length, 'before 8 h left: no deadline text', dueAll());
  T = DUE1 - 8 * H + 300e3; k = await LR.tick(); let a = await SA.lsaAgeCheck();
  const pb = (due(PAT)[0] || {}).Body || '';
  /* PMTEXTONLY (owner 12/18: "He should only be getting texts if we assign them to him only"): BEFORE (PMLSA) the PM's ONE deadline text at
     8 h left → AFTER no text to the PM at any step (his ⭐ To-Do is in the CRM); the step is still recorded, the PM skip says why */
  ok(counts() === '0,0,0,0,0', '8 h left → no text (PMTEXTONLY: not even the PM)', { c: counts(), d: k.deadline });
  ok(!pb && k.deadline.sent.some(x => x.aud === 'emp' && x.step === 'h8' && /owner 12\/18/.test(x.pmSkipped || '')) && (task('LSARATE_LI-d1') || {}).assignees && task('LSARATE_LI-d1').assignees.indexOf(EM.pat) >= 0, 'the PM: his ⭐ "Rate it in Google LSA" To-Do in the CRM, no text', { pb, d: k.deadline });
  ok(!toPh(O1).length && !toPh(O2).length && !a.alerted.length, 'no 8-h owners\' text any more (LEADWATCH warns at 4 h now)', { a, sms: SMS.map(x => [x.To, x.Body.slice(0, 60)]) });
  T += 600e3; await LR.tick();
  ok(counts() === '0,0,0,0,0', 'the next sweep: nothing (PMTEXTONLY)', counts());
  T = DUE1 - 6 * H + 300e3; await LR.tick();
  /* PMLSA (owner 12/18: "Steven is getting too many texts from Lsa"): BEFORE the PM at 8 / 6 / 4 / 2 / 1 h → AFTER his ONE text (the first step); the rest is in the CRM */
  ok(counts() === '0,0,0,0,0', '6 h left → no PM text (PMLSA: one per lead → PMTEXTONLY: none)', counts());
  T = DUE1 - 4 * H + 300e3; SMS.length = 0; k = await LR.tick(); a = await SA.lsaAgeCheck();
  /* OWNWEEK (owner 12/9: "LSA reminders → in-CRM only; Owners get no text for them"): BEFORE the PM + the Owners → AFTER the PM only */
  ok(counts() === '0,0,0,0,0' && k.deadline.sent.some(x => x.aud === 'own' && /OWNWEEK/.test(x.skipped || '')) && k.deadline.sent.some(x => x.aud === 'emp' && /owner 12\/18/.test(x.pmSkipped || '')), '4 h left → no text (PMTEXTONLY: no PM text; the Owners\' step CRM-only, OWNWEEK)', { c: counts(), d: k.deadline });
  ok(!PRIV.test(dueAll().map(x => x.Body).join(' ')), 'no customer data', dueAll());
  ok(a.alerted.some(x => x.id === 'LI-d1' && x.text && /CRM only/.test(x.text.skipped || '')) && task('LSA25_LI-d1') && !SMS.some(x => /URGENT/.test(x.Body)), 'LEADWATCH at 4 h: its To-Do stays, no owners\' text', { a, sms: SMS.map(x => [x.To, x.Body.slice(0, 60)]) });
  T = DUE1 - 2 * H + 300e3; SMS.length = 0; await LR.tick();
  ok(counts() === '0,0,0,0,0', '2 h left → no text (PMLSA)', counts());
  T = DUE1 - 1 * H + 300e3; SMS.length = 0; await LR.tick();
  /* OWNWEEK: BEFORE PM, office, Marketing Manager, Owners → AFTER the PM + the Marketing Manager (the office: its To-Do; the Owners: none) */
  ok(counts() === '0,0,1,0,0' && dueAll().every(x => /LAST REMINDER/.test(x.Body)), '1 h left → the Marketing Manager only (PMLSA: the PM had his one; OWNWEEK: not the office, not the Owners)', { c: counts(), sms: dueAll().map(x => [x.To, x.Body]) });
  ok(!PRIV.test(dueAll().map(x => x.Body).join(' ')), 'no customer name / address / e-mail / full number in any of them');
  T = DUE1 + 300e3; SMS.length = 0; await LR.tick();
  ok(!dueAll().length, 'after the deadline: nothing', dueAll());
  /* B: a missed sweep → only the latest step; one text per person (the PM is also the office); no cell → e-mail */
  world(); T = Date.parse('2026-11-19T00:02:00Z'); noMmCell();
  await arrive(lead('LI-d2', 1)); await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-d2', pmEmail: EM.off });
  const DUE2 = SA._r.arrivedOf(item('LI-d2')) + 48 * H; SMS.length = 0; MAIL.length = 0;
  T = DUE2 - 1 * H + 300e3; k = await LR.tick();
  /* OWNWEEK: BEFORE the office PM + the Owners one text each → AFTER no texts (the office: CRM only; the Owners: none) */
  ok(counts() === '0,0,0,0,0' && k.deadline.sent.length === 2 && k.deadline.sent.every(x => x.step === 'h1'), 'first sweep at 1 h left: only the latest step (no 8/6/4/2 backlog); OWNWEEK: no text to the office PM or the Owners', { c: counts(), d: k.deadline, sms: dueAll().map(x => [x.To, x.Body]) });
  const dm = MAIL.filter(m => /⏰ Rate Google LSA lead/.test(m.subject || ''));
  ok(dm.length === 1 && dm[0].to[0] === EM.mm && !PRIV.test(dm[0].html), 'the Marketing Manager has no cell → one e-mail (redacted)', MAIL.map(m => [m.to, m.subject]));
  T += 600e3; SMS.length = 0; await LR.tick();
  ok(!dueAll().length, 'and nothing again', dueAll());
  /* C: the PM is an Owner → no PM step */
  world(); T = Date.parse('2026-11-19T00:02:00Z');
  await arrive(lead('LI-d3', 2)); await api('tok-o2', 'POST', { lsaassign: '1' }, { leadId: 'LI-d3', pmEmail: EM.o1 });
  const DUE3 = SA._r.arrivedOf(item('LI-d3')) + 48 * H; SMS.length = 0;
  T = DUE3 - 8 * H + 300e3; await LR.tick();
  ok(!dueAll().length, 'the PM is an Owner → no PM texts (Owners have their own step)', dueAll());
  T = DUE3 - 1 * H + 300e3; await LR.tick();
  /* OWNWEEK: BEFORE office, Marketing Manager, both Owners → AFTER the Marketing Manager + the Owner who IS the PM (an Owner's own work) */
  ok(counts() === '0,0,1,1,0', 'at 1 h: the Owner-PM gets one text (his own lead); the other Owner and the office none (OWNWEEK)', counts());
  /* D: weekend + night: due Sat 11/21 ~11 PM Central */
  world(); T = Date.parse('2026-11-20T05:02:00Z');
  await arrive(lead('LI-d4', 3)); await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-d4', pmEmail: EM.pat });
  const DUE4 = SA._r.arrivedOf(item('LI-d4')) + 48 * H; SMS.length = 0;
  const ct = (hm) => Date.parse('2026-11-21T' + hm + ':00-06:00');
  T = ct('15:05'); await LR.tick();
  /* PMTEXTONLY (owner 12/18): BEFORE the PM's one text Saturday 3 PM → AFTER none (the PM column stays 0); the Marketing Manager's step keeps the weekend / 5:30 PM rules */
  ok(counts() === '0,0,0,0,0', 'Saturday 3 PM (8 h left): no PM text (PMTEXTONLY) — weekends count for the steps', counts());
  T = ct('17:05'); await LR.tick();
  ok(counts() === '0,0,0,0,0', 'Saturday 5 PM (6 h left): no PM text', counts());
  T = ct('17:25'); await LR.tick();
  ok(counts() === '0,0,0,0,0', '5:25 PM: nothing yet', counts());
  T = ct('17:31'); k = await LR.tick();
  ok(counts() === '0,0,1,0,0' && /LAST REMINDER/.test(due(MMC)[0].Body) && /due 11\/21, 11:0\d PM/.test(due(MMC)[0].Body), 'employees\' 4/2/1-h steps would land after 6 PM → at 5:30 PM, only the latest (the 1-h one: PM, Marketing Manager — OWNWEEK: not the office)', { c: counts(), d: k.deadline, b: due(PAT).map(x => x.Body) });
  T = ct('19:05'); await LR.tick();
  /* OWNWEEK: BEFORE the Owners' 4-h (~7 PM) and 1-h (8:30 PM) texts → AFTER none */
  ok(counts() === '0,0,1,0,0', '~7 PM (4 h left): no Owners\' text (OWNWEEK)', counts());
  T = ct('20:31'); await LR.tick();
  ok(counts() === '0,0,1,0,0', 'the Owners\' 1-h step (~10 PM, was 8:30 PM): none (OWNWEEK)', counts());
  T = ct('22:05'); await LR.tick(); T = DUE4 - 600e3; await LR.tick();
  ok(counts() === '0,0,1,0,0', 'nothing after that (no night texts)', counts());
  ok(LR.sendAtOf(Date.parse('2026-11-21T03:00:00-06:00'), LR.DUE_QUIET.emp) === Date.parse('2026-11-20T17:30:00-06:00') && LR.sendAtOf(Date.parse('2026-11-21T06:59:00-06:00'), LR.DUE_QUIET.own) === Date.parse('2026-11-20T20:30:00-06:00')
    && LR.sendAtOf(Date.parse('2026-11-21T07:00:00-06:00'), LR.DUE_QUIET.emp) === Date.parse('2026-11-21T07:00:00-06:00') && LR.sendAtOf(Date.parse('2026-11-21T18:00:00-06:00'), LR.DUE_QUIET.emp) === Date.parse('2026-11-21T17:30:00-06:00')
    && LR.sendAtOf(Date.parse('2026-11-01T03:00:00-06:00'), LR.DUE_QUIET.emp) === Date.parse('2026-10-31T17:30:00-05:00'), 'night rule: an early-morning step → 5:30 PM (8:30 PM Owners) the evening before; 7 AM stays; across the DST change too');
  /* E: no PM, then rated → nothing more */
  world(); T = Date.parse('2026-11-19T00:02:00Z');
  await arrive(lead('LI-d5', 4)); const cd5 = SA._lsaCode('LI-d5');
  const DUE5 = SA._r.arrivedOf(item('LI-d5')) + 48 * H; SMS.length = 0;
  T = DUE5 - 8 * H + 300e3; await LR.tick();
  ok(!dueAll().length, 'no PM assigned → no PM step', dueAll());
  T = DUE5 - 4 * H + 300e3; await LR.tick();
  /* OWNWEEK: BEFORE the Owners' "no PM yet" text → AFTER none (the office's To-Do; the 48 h stuck text) */
  ok(counts() === '0,0,0,0,0', '4 h, no PM: no Owners\' text (OWNWEEK)', counts());
  r = await txt(O1, 'RATED ' + cd5);
  ok(r && r.rated === true, 'an Owner texts RATED <code>', r);
  SMS.length = 0; T = DUE5 - 2 * H + 300e3; await LR.tick(); T = DUE5 - 1 * H + 300e3; await LR.tick();
  ok(!dueAll().length, 'rated → no more deadline texts to anyone', dueAll());
  /* G: a BAD lead's dispute ladder and the Owners' 4-h text — never both */
  const ladderOwners = () => [O1, O2].map(ph => toPh(ph).filter(x => /still needs disputing/.test(x.Body)).length).join(',');
  const badAt = async (id, n, hoursBefore) => { world(); T = Date.parse('2026-11-19T00:02:00Z'); await arrive(lead(id, n)); const D = SA._r.arrivedOf(item(id)) + 48 * H;
    T = D - hoursBefore * H; await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: id, pmEmail: EM.pat }); await txt(PAT, 'BAD ' + SA._lsaCode(id) + ' spam caller'); SMS.length = 0; return D; };
  const DUE7 = await badAt('LI-d7', 0, 5);
  ok(chk('LI-d7') === 'bad', 'the PM marked it BAD', item('LI-d7'));
  for (let i = 0; i < 4; i++) { T += H; await SA.lsaEscTick(); if (T >= DUE7 - 4 * H) await LR.tick(); }
  /* OWNWEEK: BEFORE the Owners had the 4-h + 1-h texts and the ladder skipped them → AFTER neither reaches the Owners */
  ok(counts().split(',').slice(3).join() === '0,0' && ladderOwners() === '0,0', 'neither the deadline texts nor the dispute ladder reach the Owners (OWNWEEK)', { c: counts(), l: ladderOwners(), sms: SMS.map(x => [x.To, x.Body.slice(0, 70)]) });
  const DUE8 = await badAt('LI-d8', 1, 9);
  for (let i = 0; i < 4; i++) { T += H; await SA.lsaEscTick(); }
  /* OWNWEEK: BEFORE the ladder's last step texted the Owners → AFTER the ladder stops at the office To-Do / marketing */
  ok(ladderOwners() === '0,0', 'the ladder no longer reaches the Owners (OWNWEEK)', ladderOwners());
  T = DUE8 - 4 * H + 300e3; k = await LR.tick();
  ok(counts().split(',').slice(3).join() === '0,0' && k.deadline.sent.some(x => x.aud === 'own' && /OWNWEEK/.test(x.skipped || '')), '→ no Owners\' 4-h text', { c: counts(), d: k.deadline });
  T = DUE8 - 1 * H + 300e3; await LR.tick();
  /* OWNWEEK: BEFORE the 1-h last reminder went to the Owners → AFTER none */
  ok(counts().split(',').slice(3).join() === '0,0', 'the 1-h last reminder: not to the Owners (OWNWEEK)', counts());
  /* F: SMS_ALERTS_OFF */
  world(); T = Date.parse('2026-11-19T00:02:00Z'); await arrive(lead('LI-d6', 5));
  const DUE6 = SA._r.arrivedOf(item('LI-d6')) + 48 * H; SMS.length = 0; MAIL.length = 0;
  process.env.SMS_ALERTS_OFF = '1'; T = DUE6 - 1 * H + 300e3; k = await LR.tick(); delete process.env.SMS_ALERTS_OFF;
  ok(k.off && !dueAll().length && !MAIL.length, 'SMS_ALERTS_OFF=1 → nothing', k);

  const allMm = SMS.filter(x => String(x.To).endsWith(MMC)).map(x => x.Body).join('\n');
  ok(!PRIV.test(allMm), 'nothing sent to the Marketing Manager in this test carries a customer name / address / e-mail / full number', allMm.slice(0, 400));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
