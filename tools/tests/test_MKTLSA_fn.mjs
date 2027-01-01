// test_MKTLSA_fn.mjs [worktree] — patch MKTPHONE (owner 12/28: "He needs a button so he can qualify lsa").
// Node only; everything is a stand-in (Supabase REST in memory, texts and mails recorded, never sent). Made-up people and numbers.
//   1. the Marketing Manager (profile) and an employee whose position is Marketing Manager: the list with name, phone, e-mail, service,
//      city, Google's deadline, the PM's note; never street address, recording, transcript, amounts
//   2. good: one mark everybody sees (inbox + gc_lsa_decisions), nothing goes to anyone, the lead is not "contacted"; then Rated in Google closes it
//   3. not good with a reason: the office sees it, no text; not rated in an hour → the office's To-Do (once); rated → everything is closed
//   4. the PM answered meanwhile → his answer stays and is shown; the same answer → already done
//   5. what stays shut for him: assigning, disputes, the quick intake, other leads, a missing reason; and for a superintendent / another PM: all of it
//   6. an admin using the same page marks without a message; the office's own button works as before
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
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', mm: 'mkt.person@example.test', emp: 'mktemp@grayco-cs.com', sup: 'sam@grayco-cs.com', pm2: 'quinn@grayco-cs.com' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pat': EM.pat, 'tok-off': EM.off, 'tok-mm': EM.mm, 'tok-emp': EM.emp, 'tok-sup': EM.sup, 'tok-pm2': EM.pm2 };
let MM_ON = true;
const STAFF = () => Object.assign({ [EM.o1]: { role: 'admin', name: 'Ann Owner', active: true }, [EM.o2]: { role: 'admin', name: 'Ben Owner', active: true }, [EM.off]: { role: 'office', name: 'Olive Office', active: true },
  [EM.pat]: { role: 'Project Manager', name: 'Pat Miller', active: true }, [EM.emp]: { role: 'staff', name: 'Emery Post', active: true }, [EM.sup]: { role: 'staff', name: 'Sam Super', active: true }, [EM.pm2]: { role: 'staff', name: 'Quinn Other', active: true } }, MM_ON ? { [EM.mm]: { role: 'staff', name: 'Mark Eting', active: false, profile: 'marketing', mkt_active: true } } : {});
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
    { id: 'u-emp', name: 'Emery Post', email: EM.emp, role: 'Marketing Manager', cell: '9015552011', active: true },
    { id: 'u-sup', name: 'Sam Super', email: EM.sup, role: 'Superintendent', cell: '9015552012', active: true },
    { id: 'u-pm2', name: 'Quinn Other', email: EM.pm2, role: 'Project Manager', cell: '9015552013', active: true },
    { id: 'u-mm', name: 'Mark Eting', email: EM.mm, role: 'marketing', profile: 'marketing', cell: MM_CELL, active: true }]);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []);
}
function noMmCell(){ const u = getKv('users').map(x => x.email === EM.mm ? Object.assign({}, x, { cell: '' }) : x); setKv('users', u); }
const THU10 = Date.parse('2026-11-19T16:00:00Z');   /* Thu 10:00 AM Central — open */
const FRI16 = Date.parse('2026-11-20T22:00:00Z');   /* Fri 4:00 PM Central */
const iso = ms => isFinite(ms) ? new Date(ms).toISOString() : "";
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


const quietNow = t0 => SMS.length === t0[0] && MAIL.length === t0[1] && ((getKv('gc_staff_bell') || []).length === t0[2]);
const snap = () => [SMS.length, MAIL.length, (getKv('gc_staff_bell') || []).length];
const dec = id => (getKv('gc_lsa_decisions') || []).filter(x => x.id === id);
(async () => {
  let r, L;
  for (const [tok, who] of [['tok-mm', 'marketing sign-in'], ['tok-emp', 'employee, position Marketing Manager']]) {
    console.log('── ' + who);
    world(); T = THU10;
    L = lead('LI-g1', 0, { notes: ['[11/19 Pat Miller] wants a new roof at 12 Elm St, about $14,500, call 901-555-7001'] });
    L.leadExtra.callRecs = [{ rsid: 'RE' + 'a'.repeat(32), kind: 'call', dur: 60 }]; L.leadExtra.callTranscript = { summary: 'Zelda asks for a roof repair at 12 Elm St for $900.', text: 'secret words' };
    setKv('gc_lead_inbox', [L, lead('LI-g2', 1), lead('LI-g3', 2, { pm: 'Pat Miller', pmEmail: EM.pat }), lead('LI-g4', 3), { id: 'LI-web', title: 'Website request', source: 'Website', status: 'new', contact: { name: 'Web Person' }, leadExtra: { leadSource: 'Website' }, receivedAt: iso(T) }]);
    r = await api(tok, 'GET', { lsaleads: '1' });
    const g = (r.items || []).find(x => x.id === 'LI-g1') || {}, js = JSON.stringify(g);
    ok(r.__code === 200 && r.items.length === 4 && g.name === 'Zelda Quixote' && g.phone === '9015557001' && g.email === 'zelda.q@example.test' && /Roofing/.test(g.service) && g.city === 'Bartlett', '1 he sees name, phone, e-mail, service, city', r.items || r);
    ok(g.dueAt === iso(Date.parse(g.at) + 48 * H), "1 Google's deadline = arrival + 48 h", g);
    ok(!/12 Elm|14,500|\$900|secret words/.test(js) && /new roof/.test(g.pmNote || ''), '1 no street address, amount or transcript; the PM\'s note is there', js);
    let q = snap();
    r = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-g1', verdict: 'good' });
    ok(r.__code === 200 && r.ok && chk('LI-g1') === 'good' && item('LI-g1').lsaDecidedBy === 'Marketing Manager', '2 good → marked', r);
    ok(dec('LI-g1').length === 1 && dec('LI-g1')[0].good === true, '2 the CRM page of the office gets the same mark (gc_lsa_decisions)', dec('LI-g1'));
    ok(quietNow(q) && !item('LI-g1').contactedAt && !task('LSARATE_LI-g1'), '2 no text, mail or bell to anyone; the lead still waits for a call; no second "rate it" To-Do', { SMS, MAIL });
    r = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-g1', verdict: 'rated' });
    ok(r.ok && item('LI-g1').lsaRatedAt && LR.isRated(item('LI-g1')), '2 Rated in Google → closed', r);
    r = await api('tok-off', 'GET', { lsaleads: '1' });
    { const o = (r.items || []).find(x => x.id === 'LI-g1') || {}; ok(o.check === 'good' && o.rated && o.ratedBy === 'Marketing Manager', '2 the office sees the same: good, rated, by marketing', o); }

    q = snap();
    r = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-g2', verdict: 'bad' });
    ok(r.__code === 400 && chk('LI-g2') === 'pending', '3 not good without a reason → asked for one, nothing changed', r);
    r = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-g2', verdict: 'bad', reason: 'Job seeker' });
    ok(r.ok && chk('LI-g2') === 'bad' && item('LI-g2').lsaReason === 'Job seeker' && item('LI-g2').lsaReasonBy === 'Marketing Manager' && dec('LI-g2')[0].good === false && dec('LI-g2')[0].reason === 'Job seeker', '3 not good + reason → marked, the office page gets it', r);
    ok(quietNow(q) && !tasks().some(x => x.leadId === 'LI-g2' && !x.done && /DISPUTE/.test(x.id)), '3 nobody is texted or asked while he rates it in Google', { SMS, t: tasks() });
    T += 61 * 60e3; await SA.lsaEscTick();
    ok(toPh(O1).length + toPh(O2).length === 0 && tasks().filter(x => /LI-g2/.test(x.id) && !x.done).length === 1, '3 not rated in an hour → one To-Do for the office, no text to the owners', { t: tasks().map(x => [x.id, x.done]), SMS: SMS.map(x => x.To) });
    r = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-g2', verdict: 'rated' });
    ok(r.ok && !tasks().some(x => /LI-g2/.test(x.id) && !x.done), '3 Rated in Google → the To-Do closes', tasks().map(x => [x.id, x.done]));
    { const n = SMS.length; T += 5 * H; await SA.lsaEscTick(); T += 60 * H; await SA.lsaEscTick(); ok(SMS.length === n && !tasks().some(x => /LI-g2/.test(x.id) && !x.done), '3 nobody is reminded after that', SMS.slice(n).map(x => x.Body)); }
    T = THU10 + H;

    r = await api('tok-pat', 'POST', { lsamark: '1' }, { leadId: 'LI-g3', verdict: 'good' });
    ok(r.ok, '4 (the PM marks his lead good)', r);
    r = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-g3', verdict: 'bad', reason: 'Duplicate' });
    ok(r.__code === 409 && r.already && r.check === 'good' && /Pat Miller/.test(r.by) && /already said: good lead/.test(r.error) && chk('LI-g3') === 'good', '4 the PM answered first → his answer stays, and says so', r);
    r = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-g3', verdict: 'good' });
    ok(r.__code === 200 && r.already && dec('LI-g3').length === 1 && dec('LI-g3')[0].by === 'Pat Miller', '4 the same answer → already done, not written twice', r);

    for (const [v, q2, b, code] of [['disputed', { lsamark: '1' }, { leadId: 'LI-g4', verdict: 'disputed' }, 403], ['another word', { lsamark: '1' }, { leadId: 'LI-g4', verdict: 'won' }, 403], ['a website lead', { lsamark: '1' }, { leadId: 'LI-web', verdict: 'good' }, 403],
      ['quick intake', { lsaintake: '1' }, { leadId: 'LI-g4', rating: 'good' }, 403], ['give it to a PM', { lsaassign: '1' }, { leadId: 'LI-g4', pmEmail: EM.pat }, 403], ['assign with bad', { lsaassign: '1' }, { leadId: 'LI-g4', verdict: 'bad', reason: 'x' }, 403], ['default PM', { lsapm: '1' }, { id: 'u-pat' }, 403]]) {
      r = await api(tok, 'POST', q2, b); ok(r.__code === code && chk('LI-g4') === 'pending' && !item('LI-g4').pm, '5 still shut for him: ' + v, r);
    }
  }
  console.log('── other people');
  for (const tok of ['tok-sup', 'tok-pm2']) {
    world(); T = THU10; setKv('gc_lead_inbox', [lead('LI-h1', 0, { pm: 'Pat Miller', pmEmail: EM.pat })]);
    const a = await api(tok, 'GET', { lsaleads: '1' }), b = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-h1', verdict: 'good' }), c = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-h1', verdict: 'bad', reason: 'Duplicate', quiet: true }), d = await api(tok, 'POST', { lsamark: '1' }, { leadId: 'LI-h1', verdict: 'rated' });
    ok([a, b, c, d].every(x => x.__code === 403) && chk('LI-h1') === 'pending', '5 ' + tok + ' (superintendent / another PM): list, good, not good, rated → 403', [a.__code, b.__code, c.__code, d.__code]);
  }
  /* he left the position, or his sign-in was switched off */
  world(); T = THU10; setKv('gc_lead_inbox', [lead('LI-h2', 0)]); setKv('users', getKv('users').map(u => u.email === EM.emp ? Object.assign({}, u, { role: 'Superintendent' }) : u));
  r = await api('tok-emp', 'POST', { lsamark: '1' }, { leadId: 'LI-h2', verdict: 'good' }); ok(r.__code === 403, '5 the position changed → 403 at once', r);
  MM_ON = false; r = await api('tok-mm', 'POST', { lsamark: '1' }, { leadId: 'LI-h2', verdict: 'good' }); ok(r.__code === 403 && chk('LI-h2') === 'pending', '5 the marketing sign-in is off → 403', r);
  world(); T = THU10; setKv('gc_lead_inbox', [lead('LI-h3', 0), lead('LI-h4', 1), lead('LI-h5', 2)]);
  let q = snap(); r = await api('tok-o1', 'POST', { lsamark: '1' }, { leadId: 'LI-h3', verdict: 'bad', reason: 'Duplicate', quiet: true });
  ok(r.ok && quietNow(q) && item('LI-h3').lsaReasonBy === 'Ann Owner', '6 an admin on the phone page: marked with his name, no message', { r, SMS });
  r = await api('tok-off', 'POST', { lsamark: '1' }, { leadId: 'LI-h4', verdict: 'bad', reason: 'Duplicate' });
  ok(r.ok && task('LSADISPUTE_LI-h4') && !task('LSADISPUTE_LI-h4').done, "6 the office's own button: as before (dispute To-Do)", r);
  r = await api('tok-off', 'POST', { lsamark: '1' }, { leadId: 'LI-h4', verdict: 'disputed' });
  ok(r.ok && task('LSADISPUTE_LI-h4').done, '6 ✓ Disputed by the office: as before', r);
  r = await api('tok-off', 'POST', { lsamark: '1' }, { leadId: 'LI-h5', verdict: 'good' });
  ok(r.ok && item('LI-h5').contactedAt, "6 the office's good: as before", r);
  console.log('\nMKTLSA_fn: ' + pass + ' ok, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
