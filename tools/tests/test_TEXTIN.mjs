// test_TEXTIN.mjs [build-dir] — patch TEXTIN (owner 12/9): "I should be able to text plans, documents, whatever I want into the GrayCo
// text too". netlify/functions/_lib/textin.js through missed-call.js's inbound-text path (the Twilio webhook) and textin.js (the CRM's
// 📱 Texted in). Made-up people (555 numbers), a mocked Supabase (gc_kv, the lead-inbox store, crm-files storage) and a mocked Twilio
// (media downloads + texts) in this process; nothing leaves this computer. Phones are never printed.
//   A. the webhook's signature (Twilio HMAC): unsigned / wrong → 403, nothing handled; signed → handled
//   B. a staff MMS naming a job's street → files kept (crm-files, sha names), on the job (Job Messages + 💬 timeline + PM notice), one answer
//   C. a bid job's name → the bid job (bdAttach, via 📱 text) — "→ Bell Tower Hunting Club — Plans & Documents"
//   D. unsure (nothing / two places) → 📱 Texted in + one Office To-Do + "not sure which job"; attach from the CRM files it; done
//   E. a customer / unknown number with a picture → untouched (no texted-in item, no answer from here)
//   F. context: "Plans for 214 Lakeview" then the photos (next text); photos first then "T601" files the waiting ones
//   G. PO, lead code, receipt, general; too big / failed downloads named in the answer; a retried webhook is handled once
//   H. role gate (sub / marketing / inactive / shared phone → not staff); STOP'd staff phone gets no answer
//   I. the page (tools/patch_TEXTIN.py idempotent)
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', CRM_URL: 'https://crm.grayco-cs.com',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550100' });
['SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'CUST_QUIET_OFF', 'URL', 'DEPLOY_PRIME_URL', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);

let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).replace(/\d{10}/g, '##########').slice(0, 900) : '')); } };
const section = t => console.log('== ' + t);

/* ── the fake Supabase + Twilio ── */
const T = { gc_kv: new Map(), gc_lead_inbox_kv: new Map() };
const SMS = [], STORE = new Map(), MEDIA = new Map(), EXT = [];
let MEDIA_AUTH = [];
let tick = 0; const stamp = () => new Date(Date.parse('2026-12-01T00:00:00Z') + (++tick) * 1000).toISOString();
function res(status, body, type){ const isBuf = Buffer.isBuffer(body); const t = isBuf ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t, arrayBuffer: async () => isBuf ? body.buffer.slice(body.byteOffset, body.byteOffset + body.length) : Buffer.from(t), headers: { get: k => /content-type/i.test(k) ? (type || 'application/json') : null } }; }
const dv = v => decodeURIComponent(String(v || ''));
function likeRe(p){ return new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'); }
function sel(map, q){
  let rows = [...map.values()];
  for (const [k, v0] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    const v = String(v0);
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dv(v.slice(3)));
    else if (v.startsWith('like.')) { const re = likeRe(dv(v.slice(5))); rows = rows.filter(r => re.test(String(r[k]))); }
    else if (v.startsWith('in.')) { const l = dv(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
globalThis.fetch = async function(url, opts){
  opts = opts || {}; const u = new URL(String(url)); const m = (opts.method || 'GET').toUpperCase();
  if (u.host === 'api.twilio.com' && /Messages\.json$/.test(u.pathname)) { const b = new URLSearchParams(String(opts.body || '')); SMS.push({ to: b.get('To'), from: b.get('From'), body: b.get('Body') }); return res(201, { sid: 'SMx' }); }
  if (u.host === 'api.twilio.com' && /\/Media\//.test(u.pathname)) { MEDIA_AUTH.push(String((opts.headers || {}).Authorization || '')); const f = MEDIA.get(u.pathname); if (!f) return res(404, { message: 'gone' }); return res(200, f.buf, f.type); }
  if (u.host !== 'sb.test') { EXT.push(u.host + u.pathname); return res(200, { id: 'x' }); }
  if (/^\/storage\/v1\/object\/crm-files\//.test(u.pathname)) { const k = u.pathname.replace('/storage/v1/object/crm-files/', ''); if (m === 'POST') { if (STORE.has(k)) return res(409, { error: 'Duplicate' }); STORE.set(k, opts.body); return res(200, { Key: k }); } return STORE.has(k) ? res(200, STORE.get(k), 'application/octet-stream') : res(404, {}); }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (!tm || !T[tm[1]]) return res(404, { code: 'PGRST205', message: 'not here' });
  const map = T[tm[1]];
  if (m === 'GET') return res(200, JSON.parse(JSON.stringify(sel(map, u.searchParams))));
  const b = JSON.parse(opts.body || '{}');
  if (m === 'POST') { for (const r of [].concat(b)) map.set(r.key, { key: r.key, value: JSON.parse(JSON.stringify(r.value)), updated_at: stamp() }); return res(201, ''); }
  if (m === 'PATCH') { const hit = sel(map, u.searchParams); hit.forEach(r => { r.value = JSON.parse(JSON.stringify(b.value)); r.updated_at = stamp(); }); return res(200, hit.map(r => ({ key: r.key }))); }
  return res(405, {});
};
const put = (k, v, t) => (t || T.gc_kv).set(k, { key: k, value: JSON.parse(JSON.stringify(v)), updated_at: stamp() });
const kv = k => { const r = T.gc_kv.get(k); if (!r) return undefined; const v = r.value; return typeof v === 'string' ? JSON.parse(v) : v; };
const ikv = k => { const r = T.gc_lead_inbox_kv.get(k); if (!r) return undefined; return typeof r.value === 'string' ? JSON.parse(r.value) : r.value; };

const MC = require(FN + '/missed-call.js');
const TI = require(FN + '/_lib/textin.js');
const API = require(FN + '/textin.js');
let NOW = Date.parse('2026-12-09T15:00:00-06:00'); MC._now = () => NOW; TI._D.now = () => NOW;
const BIDS = [{ id: 'bj1', title: 'Bell Tower Hunting Club', po: 'B900', address: '77 Quail Run Rd', status: 'open', raw: { id: 'bj1', title: 'Bell Tower Hunting Club', poNumber: 'B900', address: '77 Quail Run Rd' } },
  { id: 'bj2', title: 'Ridgeway Church Addition', po: 'B901', address: '12 Church St', status: 'open', raw: { id: 'bj2', title: 'Ridgeway Church Addition', poNumber: 'B901', address: '12 Church St', crmProjectId: 'p3' } }];
const BDA = [], RCPT = [], NOTE = [];
TI._D.bidJobs = async () => BIDS;
TI._D.bdAttach = async (jobId, files, meta) => { BDA.push({ jobId, files, meta }); return { ok: true, files: files.length, jobTitle: (BIDS.find(b => b.id === jobId) || {}).title }; };
TI._D.receipt = async mail => { RCPT.push(mail); return { ok: true, kind: 'receipt', id: 'MM-1', route: 'book', job: 'Lakeview Barn' }; };
TI._D.notifyTo = async emails => { NOTE.push(emails); return emails; };
TI._D.quiet = async () => false;

const GC = '9015550100', PAT = '9015550131', ED = '9015550132', SUBP = '9015550133', MK = '9015550134', OLD = '9015550135', TWIN = '9015550136', CUST = '9015550140', STRANGER = '9015550199';
const USERS = [
  { id: 'u1', name: 'Pat Manager', email: 'pat@grayco-cs.com', phone: '(901) 555-0131', role: 'Project Manager', active: true },
  { id: 'u2', name: 'Ed Field', email: 'ed@grayco-cs.com', cell: '901-555-0132', role: 'Field', active: true },
  { id: 'u3', name: 'Sam Sub', email: 'sam@grayco-cs.com', phone: '9015550133', role: 'Sub', active: true },
  { id: 'u4', name: 'Mia Marketing', email: 'mia@grayco-cs.com', phone: '9015550134', role: 'Marketing Manager', active: true },
  { id: 'u5', name: 'Olly Former', email: 'olly@grayco-cs.com', phone: '9015550135', role: 'Field', active: false, departed: true },
  { id: 'u6', name: 'Tia Twin', email: 'tia@grayco-cs.com', phone: '9015550136', role: 'Field', active: true },
  { id: 'u7', name: 'Tom Twin', email: 'tom@grayco-cs.com', phone: '9015550136', role: 'Field', active: true },
  { id: 'u8', name: 'Erin Estimator', email: 'erin@grayco-cs.com', role: 'Estimator', active: true }];
const PROJECTS = [
  { id: 'p1', name: 'Lakeview Barn', client: 'Carla Ridgeway', address: '214 Lakeview Rd, Somerville, TN 38068', autoPO: 'T601', pm: 'Pat Manager', estimator: 'Erin Estimator', status: 'active', phone: '9015550140' },
  { id: 'p2', name: 'Oak Street Roof', client: 'Dan Oaks', address: '99 Oak St, Bartlett, TN 38134', autoPO: 'S251', pm: 'Pat Manager', status: 'active' },
  { id: 'p3', name: 'Ridgeway Church Addition', client: 'Ridgeway Church', address: '12 Church St, Arlington, TN', autoPO: 'C777', status: 'active' }];
const LEADS = [{ id: 'L-100', name: 'Gina Lead', client: 'Gina Lead', address: '500 Maple Dr, Cordova, TN', status: 'new' }];
function seed(){
  T.gc_kv.clear(); T.gc_lead_inbox_kv.clear(); SMS.length = 0; STORE.clear(); BDA.length = 0; RCPT.length = 0; NOTE.length = 0; MEDIA.clear(); MEDIA_AUTH = [];
  put('users', USERS); put('projects', PROJECTS); put('leads', LEADS); put('gc_office_tasks', []); put('gc_job_messages', []); put('gc_deleted_projects', []);
  put('gc_sms_settings', {}, T.gc_lead_inbox_kv);
}
let sidN = 0;
function media(n, type, size){ const out = {}; for (let i = 0; i < n; i++) { const p = '/2010-04-01/Accounts/ACtest/Messages/MM' + (sidN + 1) + '/Media/ME' + i; const buf = crypto.randomBytes(size || 2000); MEDIA.set(p, { buf, type: type || 'image/jpeg' }); out['MediaUrl' + i] = 'https://api.twilio.com' + p; out['MediaContentType' + i] = type || 'image/jpeg'; } return out; }
const text = async (from, body, files, extra, hmStr) => { if (hmStr) NOW = Date.parse('2026-12-09T' + hmStr + ':00-06:00'); SMS.length = 0; const n = files ? Object.keys(files).filter(k => /^MediaUrl/.test(k)).length : 0;
  return MC._test.inboundSms(Object.assign({ From: '+1' + from, To: '+1' + GC, Body: body || '', NumMedia: String(n), MessageSid: 'MM' + (++sidN) }, files || {}, extra || {})); };
const items = () => (kv('gc_textin') || []);
const last = () => items()[items().length - 1];
const repliesTo = ph => SMS.filter(x => x.to === '+1' + ph);

section('A. the webhook signature');
seed();
function signedEvent(params, token, bad){
  const url = 'https://crm.grayco-cs.com/.netlify/functions/missed-call?event=sms';
  const data = url + Object.keys(params).sort().map(k => k + params[k]).join('');
  const sig = crypto.createHmac('sha1', token).update(Buffer.from(data, 'utf8')).digest('base64');
  return { httpMethod: 'POST', rawUrl: url, queryStringParameters: { event: 'sms' }, headers: bad === 'none' ? {} : { 'X-Twilio-Signature': bad ? sig.slice(0, -2) + 'xx' : sig }, body: new URLSearchParams(params).toString() };
}
{ sidN++; const pr = Object.assign({ From: '+1' + ED, To: '+1' + GC, Body: 'pics for T601', NumMedia: '1', MessageSid: 'MMsig' }, media(1));
  let r = await MC.handler(signedEvent(pr, 'tok-test', 'none')); ok(r.statusCode === 403 && !items().length, 'no signature → 403, nothing kept');
  r = await MC.handler(signedEvent(pr, 'tok-test', true)); ok(r.statusCode === 403 && !items().length && !STORE.size, 'a wrong signature → 403, nothing kept');
  r = await MC.handler(signedEvent(pr, 'not-our-token')); ok(r.statusCode === 403 && !items().length, 'signed with another token → 403');
  r = await MC.handler(signedEvent(pr, 'tok-test')); ok(r.statusCode === 200 && /<Response>/.test(r.body) && items().length === 1 && items()[0].status === 'filed', 'signed by Twilio → 200 TwiML, filed', items()); }

section('B. staff MMS naming the street → the job');
seed();
{ const r = await text(ED, 'Plans for 214 Lakeview', media(3), null, '15:10');
  const x = last();
  ok(r && r.textIn && r.files === 3, 'handled as texted-in (3 files)', r);
  ok(x && x.status === 'filed' && x.target.kind === 'job' && x.target.id === 'p1', 'filed on Lakeview Barn by its street', x && x.target);
  ok(x.files.every(f => /^sb:crm-files\/[0-9a-f]{64}\.jpg$/.test(f.ref)) && STORE.size === 3, 'kept in crm-files under sha names', x.files.map(f => f.ref));
  ok(MEDIA_AUTH.length === 3 && MEDIA_AUTH.every(a => a === 'Basic ' + Buffer.from('ACtest:tok-test').toString('base64')), 'downloaded from Twilio with the account\'s Basic auth');
  ok(x.files.every(f => /^Texted 12-9 3\.10pm photo \d\.jpg$/.test(f.name)), 'named "Texted 12-9 3.10pm photo N.jpg"', x.files.map(f => f.name));
  const msg = (kv('gc_job_messages') || []).find(m => m.textin === x.id);
  ok(msg && msg.pid === 'p1' && /📱 texted in 12\/9 by Ed Field: 3 files/.test(msg.text), 'Job Messages: "📱 texted in 12/9 by Ed Field: 3 files"', msg);
  ok(msg && msg.notify.map(n => n.e).sort().join() === 'erin@grayco-cs.com,pat@grayco-cs.com', 'the job\'s PM + estimator get the in-CRM notice (🔔 mention)', msg && msg.notify);
  const cm = ikv('gc_comms__p1') || [];
  ok(cm.some(e => e.id === 'textin_' + x.id && e.files.length === 3 && e.files[0].ref), 'on the job\'s 💬 timeline with the 3 files (staff only)', cm);
  const rp = repliesTo(ED);
  ok(rp.length === 1 && rp[0].body === 'GrayCo: Got 3 files → Lakeview Barn (PO T601) — job files (🔒 staff only).' && rp[0].from === '+1' + GC, 'one answer to the sender, from the number they texted', rp);
  ok(SMS.length === 1, 'nobody else is texted');
  ok(!(kv('gc_office_tasks') || []).length, 'no To-Do when it is filed');
  ok(!JSON.stringify(kv('gc_textin')).match(/555013\d/) && !JSON.stringify(ikv('gc_textin_ctx') || {}).match(/555013\d/), 'no phone numbers in the texted-in store / context');
  const again = await text(ED, 'x', null, { MessageSid: 'MM' + sidN, NumMedia: '1', MediaUrl0: 'https://api.twilio.com/none', MediaContentType0: 'image/jpeg' });
  ok(again && again.skipped === 'already handled' && items().length === 1 && !SMS.length, 'a retried webhook (same MessageSid) is handled once', again);
  /* the full street with its suffix + ZIP, in other words */
  const r2 = await text(PAT, 'roof pics 214 Lakeview Road Somerville', media(1));
  ok(r2.target && r2.target.id === 'p1', '"214 Lakeview Road" → the same job', r2);
  ok(!(kv('gc_job_messages') || []).find(m => m.textin === last().id).notify.some(n => n.e === 'pat@grayco-cs.com'), 'the sender (the PM) is not notified of their own files'); }

section('C. a bid job');
seed();
{ const r = await text(PAT, 'Bell Tower Hunting Club plans', media(3, 'application/pdf', 5000), null, '15:20');
  ok(r.target && r.target.kind === 'bid' && r.target.id === 'bj1', 'the bid job by its full project name', r);
  ok(BDA.length === 1 && BDA[0].jobId === 'bj1' && BDA[0].files.length === 3 && BDA[0].meta.via === '📱 text' && BDA[0].meta.sender === 'Pat Manager', 'bdAttach(bj1, 3 files, via 📱 text, by Pat)', BDA[0] && BDA[0].meta);
  ok(BDA[0].files.every(f => /\.pdf$/.test(f.ref) && /document \d\.pdf$/.test(f.name)), 'PDFs kept as .pdf');
  ok(repliesTo(PAT)[0] && repliesTo(PAT)[0].body === 'GrayCo: Got 3 files → Bell Tower Hunting Club — Plans & Documents (🔒 staff only).', '"Got 3 files → Bell Tower Hunting Club — Plans & Documents"', repliesTo(PAT));
  /* a bid job linked to the named CRM job: plans words → the bid job; anything else → the CRM job */
  const r2 = await text(ED, 'Ridgeway Church Addition plans', media(1)); ok(r2.target && r2.target.kind === 'bid' && r2.target.id === 'bj2', 'linked bid + job, "plans" → the bid job', r2.target);
  const r3 = await text(ED, 'C777 progress pics', media(1)); ok(r3.target && r3.target.kind === 'job' && r3.target.id === 'p3', 'its PO C777 (the CRM job) → the job', r3.target); }

section('D. unsure → 📱 Texted in + To-Do; attach from the CRM');
seed();
{ const r = await text(ED, '', media(2), null, '15:30');
  const x = last();
  ok(r.unsure && x.status === 'unfiled' && !x.target, 'no words → unfiled', r);
  const td = (kv('gc_office_tasks') || []).filter(t => t.id === 'textin_' + x.id);
  ok(td.length === 1 && td[0].kind === 'textin' && /Ed Field texted in 2 files/.test(td[0].label) && /\?textin=1/.test(td[0].note), 'ONE Office To-Do (kind textin, opens 📱 Texted in)', td);
  ok(repliesTo(ED)[0] && /^GrayCo: Got it — not sure which job, it's in 📱 Texted in\./.test(repliesTo(ED)[0].body), '"Got it — not sure which job, it\'s in 📱 Texted in"', repliesTo(ED));
  NOW += 30 * 60e3;   /* later than the 10-minute window: a text with an address is NOT context any more */
  const r2 = await text(ED, 'Two places: 214 Lakeview and 99 Oak', media(1));
  ok(r2.unsure && last().cands.length === 2, 'two jobs named → unsure, both offered', last().cands);
  /* the CRM: staff attach it */
  API._auth = async () => ({ ok: true, email: 'pat@grayco-cs.com', name: 'Pat Manager' }); SMS.length = 0;
  let g = await API.handler({ httpMethod: 'GET', queryStringParameters: { list: '1' }, headers: {} }); let j = JSON.parse(g.body);
  ok(g.statusCode === 200 && j.unfiled === 2 && j.choices.jobs.some(p => p.id === 'p1') && j.choices.bids.some(b => b.id === 'bj1') && j.choices.leads.some(l => l.id === 'L-100'), 'GET ?list=1 → the items + jobs / bids / leads to attach to', { unfiled: j.unfiled });
  let p = await API.handler({ httpMethod: 'POST', queryStringParameters: {}, headers: {}, body: JSON.stringify({ op: 'attach', id: x.id, kind: 'job', targetId: 'p2' }) }); j = JSON.parse(p.body);
  ok(p.statusCode === 200 && j.item.status === 'filed' && j.item.target.id === 'p2' && /Pat Manager/.test(j.item.filedBy), 'Attach to job → filed on Oak Street Roof', j);
  ok((kv('gc_office_tasks') || []).find(t => t.id === 'textin_' + x.id).done === true, 'its To-Do is closed');
  ok((kv('gc_job_messages') || []).some(m => m.pid === 'p2' && m.textin === x.id), 'the job\'s messages say it');
  ok(!SMS.length, 'attaching in the CRM texts nobody');
  p = await API.handler({ httpMethod: 'POST', queryStringParameters: {}, headers: {}, body: JSON.stringify({ op: 'attach', id: last().id, kind: 'bid', targetId: 'bj1' }) });
  ok(p.statusCode === 200 && BDA.length === 1, 'Attach to bid → bdAttach');
  const r3 = await text(ED, '', media(1)); const id3 = last().id;
  p = await API.handler({ httpMethod: 'POST', queryStringParameters: {}, headers: {}, body: JSON.stringify({ op: 'attach', id: id3, kind: 'lead', targetId: 'L-100' }) });
  ok(p.statusCode === 200 && (ikv('gc_leadlog__l-100') || []).some(e => e.id === 'textin_' + id3 && /📱 texted in/.test(e.text)), 'Attach to lead → the lead\'s Notes & activity', ikv('gc_leadlog__l-100'));
  const r4 = await text(ED, '', media(1)); const id4 = last().id;
  p = await API.handler({ httpMethod: 'POST', queryStringParameters: {}, headers: {}, body: JSON.stringify({ op: 'done', id: id4 }) });
  ok(p.statusCode === 200 && items().find(y => y.id === id4).status === 'done', '✓ Not needed → done');
  g = await API.handler({ httpMethod: 'GET', queryStringParameters: { list: '1', pid: 'p2', choices: '0' }, headers: {} }); j = JSON.parse(g.body);
  ok(j.items.length === 1 && j.items[0].target.id === 'p2', '?pid= → only that job\'s texted-in files');
  API._auth = async () => ({ ok: false, code: 401, error: 'Sign in first.' });
  g = await API.handler({ httpMethod: 'GET', queryStringParameters: { list: '1' }, headers: {} }); ok(g.statusCode === 401, 'not signed in → 401'); }

section('E. customers / unknown numbers → untouched');
seed();
{ let calls = 0; const sp = TI._D.media; TI._D.media = async u => { calls++; return sp(u); };
  const r = await text(CUST, 'here is the leak', media(1));
  ok(!r.textIn && !items().length && !calls && !STORE.size, 'the job\'s customer: not texted-in, nothing downloaded here', r);
  const r2 = await text(STRANGER, 'Plans for 214 Lakeview', media(1));
  ok(!r2.textIn && !items().length && !calls, 'an unknown number: not texted-in');
  ok(!SMS.some(x => /Texted in|Got \d+ file/.test(x.body)), 'no texted-in answer to them');
  TI._D.media = sp; }

section('F. context: earlier text, then files (and the other way round)');
seed();
{ const t1 = await text(ED, 'Plans for 214 Lakeview', null, null, '16:00');
  ok(!t1.textIn, 'the words alone go on as before (not handled here)', t1);
  ok((ikv('gc_textin_ctx') || {})['ed@grayco-cs.com'] && ikv('gc_textin_ctx')['ed@grayco-cs.com'].length === 1, 'remembered as context by e-mail');
  NOW += 2 * 60e3;
  const r = await text(ED, '', media(2));
  ok(r.target && r.target.id === 'p1' && last().filedBy === 'text (their text at 4:00pm)', 'the photos 2 min later → Lakeview Barn (their text at 4:00pm)', last());
  NOW += 60e3;
  const r2 = await text(ED, '', media(1));
  ok(r2.target && r2.target.id === 'p1', 'a third MMS with no words → the same job');
  NOW += 15 * 60e3;
  const r3 = await text(ED, '', media(1));
  ok(r3.unsure, 'after 10 minutes the old text is not context any more');
  /* files first, then the PO */
  NOW += 60e3; SMS.length = 0;
  const t4 = await text(ED, 'T601', null);
  ok(t4.textIn && t4.kind === 'context' && t4.filed === 1 && items().find(x => x.id === last().id) && items().filter(x => x.status === 'unfiled').length === 0, '"T601" right after → the waiting files are filed', t4);
  ok(repliesTo(ED).length === 1 && /^GrayCo: Filed 1 file → Lakeview Barn \(PO T601\)/.test(repliesTo(ED)[0].body), 'one answer: "Filed 1 file → Lakeview Barn (PO T601)…"', repliesTo(ED));
  ok((kv('gc_office_tasks') || []).filter(t => /^textin_/.test(t.id)).every(t => t.done), 'their To-Do closed');
  const t5 = await text(ED, 'out 5', null);
  ok(!t5 || !t5.textIn, 'with nothing waiting, a staff text (e.g. "out 5") goes on as before', t5); }

section('G. PO, lead code, receipt, general, limits');
seed();
{ let r = await text(ED, 's251', media(1), null, '17:00'); ok(r.target && r.target.id === 'p2', 'PO S251 (any case) → Oak Street Roof', r.target);
  r = await text(ED, 'Lead ' + TI.leadCode('L-100') + ' house front', media(1)); ok(r.target && r.target.kind === 'lead' && r.target.id === 'L-100', 'the lead\'s 4-character code → the lead', r.target);
  ok((ikv('gc_leadlog__l-100') || []).length === 1, 'on the lead\'s activity');
  r = await text(ED, '500 Maple', media(1)); ok(r.target && r.target.kind === 'lead', 'the lead\'s street → the lead', r.target);
  r = await text(PAT, 'Home Depot receipt T601', media(1));
  ok(r.target && r.target.kind === 'receipt' && RCPT.length === 1 && RCPT[0].files.length === 1 && RCPT[0].files[0].buf && /T601/.test(RCPT[0].subject) && RCPT[0].from.email === 'pat@grayco-cs.com', '"receipt" → the receipts intake (with the file and the PO)', RCPT[0] && { subject: RCPT[0].subject });
  ok(/^GrayCo: Got 1 file → 🧾 Receipts \(Lakeview Barn\)\.$/.test(repliesTo(PAT)[0].body), 'answer names Receipts', repliesTo(PAT));
  r = await text(ED, 'general', media(1)); ok(r.target && r.target.kind === 'general' && /General files/.test(repliesTo(ED)[0].body), '"general" → General files', r.target);
  /* limits: a failed download + a file over 5 MB */
  const fm = media(3); MEDIA.delete(new URL(fm.MediaUrl1).pathname); MEDIA.set(new URL(fm.MediaUrl2).pathname, { buf: Buffer.alloc(5 * 1024 * 1024 + 10), type: 'image/jpeg' });
  r = await text(ED, 'T601', fm);
  ok(r.files === 1 && r.skipped === 2 && /2 files did not come through\. Texts carry at most 10 files and 5 MB in all/.test(repliesTo(ED)[0].body), 'two that did not come whole → said, with Twilio\'s limits', repliesTo(ED));
  const nm = media(1); MEDIA.clear(); r = await text(ED, 'T601', nm);
  ok(r.files === 0 && /did not come through\. Texts carry at most 10 files and 5 MB/.test(repliesTo(ED)[0].body), 'nothing came → "did not come through" + the limits');
  ok(TI.nameFor('application/pdf', 0, '2026-12-09T21:41:00Z') === 'Texted 12-9 3.41pm document 1.pdf', 'a PDF\'s name'); }

section('H. role gate, STOP');
seed();
for (const [ph, why] of [[SUBP, 'a sub record'], [MK, 'the marketing profile'], [OLD, 'someone who left'], [TWIN, 'a phone on two people']]) {
  const r = await text(ph, 'T601', media(1)); ok(!(r && r.textIn) && !items().length, why + ' → not texted-in', r); }
ok(TI.staffOf(USERS, '+1 (901) 555-0132').email === 'ed@grayco-cs.com', 'staffOf: by the cell on the record');
{ put('gc_sms_state', { optout: { [ED]: '2026-12-01T00:00:00Z' } }, T.gc_lead_inbox_kv);
  const r = await text(ED, 'T601', media(1)); ok(r.textIn && r.target && !repliesTo(ED).length, 'a staff phone that texted STOP: filed, no answer', r.sent); }
{ /* background hand-off: signed; a wrong signature is refused */
  const raw = JSON.stringify({ type: 'textin', p: { From: '+1' + ED } }), ts = String(Date.now());
  ok(TI.handoffOk({ 'x-ti-ts': ts, 'x-ti-sig': TI.sigOf(ts, raw) }, raw) && !TI.handoffOk({ 'x-ti-ts': ts, 'x-ti-sig': 'f'.repeat(64) }, raw) && !TI.handoffOk({ 'x-ti-ts': String(Date.now() - 600000), 'x-ti-sig': TI.sigOf(String(Date.now() - 600000), raw) }, raw), 'the background hand-off is signed (HMAC of the Twilio token, 2 minutes)');
  const BG = require(FN + '/textin-background.js'); const b = await BG.handler({ headers: { 'x-ti-ts': ts, 'x-ti-sig': 'bad' }, body: raw }); ok(b.statusCode === 401, 'textin-background refuses an unsigned call'); }

section('I. the page (patch_TEXTIN.py)');
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'textin-')), f = path.join(tmp, 'index.html');
  fs.copyFileSync(path.join(BUILD, 'index.html'), f);
  const was = fs.readFileSync(f, 'utf8');
  let o1, o2;
  if (was.includes('__GC_PATCH_TEXTIN__')) { o1 = 'TEXTIN: patched (built)'; o2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTIN.py'), f]).toString(); }
  else { o1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTIN.py'), f]).toString(); o2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTIN.py'), f]).toString(); }
  const out = fs.readFileSync(f, 'utf8');
  ok(/patched/.test(o1) && /already patched/.test(o2), 'idempotent: patched, then "already patched"', [o1, o2]);
  ok(out.split('__GC_PATCH_TEXTIN__').length >= 2 && out.includes('_gcTextIn'), 'the 📱 Texted in panel is in the page');
  const blk = out.slice(out.indexOf('<script id="gc-patch-textin">'));
  ok(!/\balert\(|\bconfirm\(/.test(blk.slice(0, blk.indexOf('</script>'))), 'no alert() / confirm()');
  ok(!/setInterval\([^)]*fetch|setTimeout\([^)]*fetch/.test(blk.slice(0, blk.indexOf('</script>'))), 'no timer fetches the cloud');
  ok(!/#0f2440|#0a1628|#1e3a5f|navy/i.test(blk.slice(0, blk.indexOf('</script>'))), 'no navy');
  fs.rmSync(tmp, { recursive: true, force: true }); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
