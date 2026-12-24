// test_VMCRM_fn.mjs — owner 12/23: "if we click a button on our phone from this phone call the voicemail made should go to crm from 582".
// Offline: made-up people, a fake cloud, a fake Twilio (nothing is called, texted or stored). A call is driven step by step the way Twilio does it.
// Usage: node tools/tests/test_VMCRM_fn.mjs [repo dir]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
/* the nightly run hands every test "." or index.html: that is the repo, not the functions folder */
const SRC = (() => { const a = process.argv[2] ? path.resolve(process.argv[2]) : '', at = [a, a && path.join(a, 'netlify/functions'), a && path.join(path.dirname(a), 'netlify/functions')].find(d => d && fs.existsSync(path.join(d, 'missed-call.js'))); return at || path.join(HERE, '../../netlify/functions'); })();
const TOKEN = 'fake-twilio-token-456';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', OWNER_EMAILS: 'owner@grayco-cs.com', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'AC' + '1'.repeat(32), TWILIO_AUTH_TOKEN: TOKEN, TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['TWILIO_RING_TO', 'TWILIO_RING_SECONDS', 'X10_OFF', 'URL', 'DEPLOY_PRIME_URL'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } }

const FILES = [], KV = new Map(), CALLS = [], SMS = [], MAIL = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return v; } };   /* some lists are kept as JSON text */
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test' && u.pathname.startsWith('/storage/')) { FILES.push(u.pathname); return J(200, {}); }
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, [{ email: 'owner@grayco-cs.com', role: 'admin', active: true }]);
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
  if (u.host === 'api.twilio.com') {
    if (/Recordings/.test(u.pathname)) return { ok: true, status: 200, headers: { get: () => 'audio/mpeg' }, arrayBuffer: async () => new Uint8Array([73, 68, 51, 1, 2, 3]).buffer };
    const b = Object.fromEntries(new URLSearchParams(init.body));
    if (/Calls\.json$/.test(u.pathname)) { CALLS.push(b); return J(201, { sid: 'CAout' + CALLS.length }); }
    SMS.push(b); return J(201, { sid: 'SM' + SMS.length });
  }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const MC = require(path.join(SRC, 'missed-call.js')), AUTO = require(path.join(SRC, '_lib/automations.js')), PAUSE = require(path.join(SRC, '_lib/pause.js'));
const T0 = Date.parse('2026-10-28T15:00:00Z'); MC._now = () => T0;   /* Wed 10 AM Central */
const CUST = '9015553333', NEWC = '9015557777';
function world(set){
  KV.clear(); SMS.length = 0; FILES.length = 0; PAUSE.reset(); AUTO._t.reset();
  setKv('users', [{ id: 'u1', name: 'Olive Office', email: 'olive@grayco-cs.com', role: 'Office', phone: '9015551001', active: true }, { id: 'u2', name: 'Pat Manager', email: 'pat@grayco-cs.com', role: 'Project Manager', phone: '9015551002', active: true }]);
  setKv('projects', [{ id: 'P1', name: 'Demo Porch', client: 'Casey Demo', clientPhone: CUST, phone: CUST, pm: 'Pat Manager', status: 'Active', stage: 'Active' }]); setKv('customers', [{ id: 'C1', name: 'Casey Demo', phone: CUST }]);
  setKv('gc_lead_inbox', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []);
  setKv('gc_call_order', { on: true, slots: [{ id: 'a', label: 'Office', on: true, kind: 'phone', phone: '9015551001' }, { id: 'b', label: 'Second', on: true, kind: 'phone', phone: '9015551009' }] });
  if (set) setKv('gc_automations', set);
}
const SITE = 'https://crm.grayco-cs.com/.netlify/functions/missed-call';
const sign = (url, p) => crypto.createHmac('sha1', TOKEN).update(Buffer.from(url + Object.keys(p).sort().map(k => k + p[k]).join(''), 'utf8')).digest('base64');
async function post(url, p){ const u = new URL(url); const r = await MC.handler({ httpMethod: 'POST', path: u.pathname, rawUrl: url, queryStringParameters: Object.fromEntries(u.searchParams), headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': sign(url, p), host: u.host }, body: new URLSearchParams(p).toString() }); return String(r.body || ''); }
const un = x => x.replace(/&amp;/g, '&'), pick = (b, re) => { const m = re.exec(b); return m ? un(m[1]) : ''; };
/* one call the way a phone does it: menu → what they need → the first phone rings → that person presses `press` ('' = declines) */
async function ring(from, choice, press, n){
  const sid = 'CA' + String(n).repeat(32).slice(0, 32), P = { CallSid: sid, From: '+1' + from, To: '+19015550000', CallStatus: 'in-progress' };
  await post(SITE + '?event=voice', P);
  let b = await post(SITE + '?event=menu&try=1', Object.assign({ Digits: choice }, P));
  if (!/<Dial/.test(b)) b = await post(pick(b, /<Gather[^>]*action="([^"]+)"/), Object.assign({ SpeechResult: 'a leaking porch roof' }, P));
  const wUrl = pick(b, /<Number url="([^"]+)"/), dUrl = pick(b, /<Dial[^>]*action="([^"]+)"/), child = { CallSid: 'CA' + 'e'.repeat(32), ParentCallSid: sid, To: '+19015551001', From: '+19015550000' };
  const w = await post(wUrl, child); if (press) await post(pick(w, /<Gather[^>]*action="([^"]+)"/), Object.assign({ Digits: press }, child));
  const after = await post(dUrl, Object.assign({ DialCallStatus: press ? 'completed' : 'no-answer', DialCallDuration: '6' }, P));
  return { sid, w, after, dUrl: pick(after, /<Dial[^>]*action="([^"]+)"/), P };
}
const vm = (r, n) => post(pick(r.after, /recordingStatusCallback="([^"]+)"/), { RecordingSid: 'RE' + String(n).repeat(32).slice(0, 32), CallSid: r.sid, RecordingStatus: 'completed', RecordingDuration: '34' });

console.log('1. press 2 on our phone → our own voicemail, at once');
world(); let r = await ring(NEWC, '1', '2', 1);
ok(/Press 1 to accept, or 2 to send them to voicemail/.test(r.w), 'the person rung hears both choices', r.w);
ok(/<Record /.test(r.after) && !/<Dial/.test(r.after), 'the caller goes straight to the 582 voicemail; nobody else is rung', r.after);
await vm(r, 1);
ok((getKv('gc_lead_inbox') || []).some(x => ((x.leadExtra || {}).callRecs || []).some(q => q.kind === 'voicemail')), 'a new caller: the voicemail is on their lead', getKv('gc_lead_inbox'));
ok(!(getKv('gc_job_messages') || []).length, 'and it is not shown twice');

console.log('2. declined → the next person, then the voicemail');
world(); r = await ring(NEWC, '1', '', 2);
ok(/<Dial/.test(r.after) && !/<Record/.test(r.after), 'the next person rings', r.after);
r.after = await post(r.dUrl, Object.assign({ DialCallStatus: 'no-answer' }, r.P)); ok(/<Record /.test(r.after), 'nobody took it: the caller can leave a voicemail', r.after);

console.log('3. a current customer → on their job in Messages, with the audio');
world(); r = await ring(CUST, '2', '2', 3); await vm(r, 3);
let m = (getKv('gc_job_messages') || [])[0] || {};
ok(m.pid === 'P1' && /Voicemail from Casey Demo/.test(m.text) && m.files && /^sb:crm-files\/[0-9a-f]{64}\.mp3$/.test((m.files[0] || {}).ref) && FILES.length === 1, 'the voicemail is on the job with its audio file', m);
await vm(r, 3); ok((getKv('gc_job_messages') || []).length === 1, 'Twilio sending it twice adds nothing');

console.log('4. the same new caller again → on the lead they already have');
world(); r = await ring(NEWC, '1', '2', 4); await vm(r, 4); r = await ring(NEWC, '1', '2', 5); await vm(r, 5);
const recs = (getKv('gc_lead_inbox') || []).reduce((a, x) => a.concat((x.leadExtra || {}).callRecs || []), []);
ok(recs.length === 2, 'both voicemails are on leads', { recs, msgs: getKv('gc_job_messages') });

console.log('5. an admin turned voicemail off');
world({ call_voicemail: false }); r = await ring(NEWC, '1', '2', 6);
ok(!/voicemail/.test(r.w) && !/<Record/.test(r.after), 'no voicemail choice and no recording', [r.w, r.after]);
console.log(`VMCRM: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
