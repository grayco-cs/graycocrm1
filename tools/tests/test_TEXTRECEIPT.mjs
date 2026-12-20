// test_TEXTRECEIPT.mjs [build-dir] — patch TEXTRECEIPT (owner 12/20): "We can also text the Grayco number a picture of the receipts or text
// expensive on address or po and it will go directly to that job." _lib/textin.js + _lib/textexpense.js through missed-call.js's inbound
// text path, with the same made-up people / jobs (555 numbers), mocked Supabase and Twilio as test_TEXTIN.mjs. Nothing leaves this computer.
//   A. a photo + PO with "expense" (no "receipt") → the receipts intake (crew) / Receipts (PM); a picture the reader says is a receipt too
//   B. a texted expense (amount + address) → a lost-receipt expense on that job (gc_mail_money, placed) + one answer
//   C. no amount → nothing recorded, one ask + 📱 Texted in + one To-Do;  two jobs → nothing recorded
//   D. a non-staff sender → untouched;  a follow-up photo within 10 minutes → that expense's receipt
//   E. STOP still wins;  F. words parsing;  G. the page (patch_TEXTRECEIPT.py idempotent)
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
const BDA = [], RCPT = [], NOTE = [], MONEY = []; let READ = '';
TI._D.bidJobs = async () => BIDS;
TI._D.bdAttach = async (jobId, files, meta) => { BDA.push({ jobId, files, meta }); return { ok: true, files: files.length, jobTitle: (BIDS.find(b => b.id === jobId) || {}).title }; };
TI._D.receipt = async mail => { RCPT.push(mail); return { ok: true, kind: 'receipt', id: 'MM-1', route: 'book', job: 'Lakeview Barn' }; };
TI._D.notifyTo = async emails => { NOTE.push(emails); return emails; };
TI._D.quiet = async () => false;
TI._D.money = async (mail, kind) => { MONEY.push({ mail, kind }); return { ok: true, id: 'MM-2', route: 'book' }; };
TI._D.readText = async () => ({ text: READ });
TI._D.photoAdd = async () => true; TI._D.docRow = async () => true; TI._D.textNote = async () => true;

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
  put('gc_sms_settings', {}, T.gc_lead_inbox_kv); put('gc_mail_money', []); MONEY.length = 0; READ = '';
}
let sidN = 0;
function media(n, type, size){ const out = {}; for (let i = 0; i < n; i++) { const p = '/2010-04-01/Accounts/ACtest/Messages/MM' + (sidN + 1) + '/Media/ME' + i; const buf = crypto.randomBytes(size || 2000); MEDIA.set(p, { buf, type: type || 'image/jpeg' }); out['MediaUrl' + i] = 'https://api.twilio.com' + p; out['MediaContentType' + i] = type || 'image/jpeg'; } return out; }
const text = async (from, body, files, extra, hmStr) => { if (hmStr) NOW = Date.parse('2026-12-09T' + hmStr + ':00-06:00'); SMS.length = 0; const n = files ? Object.keys(files).filter(k => /^MediaUrl/.test(k)).length : 0;
  return MC._test.inboundSms(Object.assign({ From: '+1' + from, To: '+1' + GC, Body: body || '', NumMedia: String(n), MessageSid: 'MM' + (++sidN) }, files || {}, extra || {})); };
const items = () => (kv('gc_textin') || []);
const last = () => items()[items().length - 1];
const repliesTo = ph => SMS.filter(x => x.to === '+1' + ph);


const mm = () => (kv('gc_mail_money') || []);

section('A. a receipt photo with no "receipt" word');
seed();
{ let r = await text(ED, 'expense T601', media(1), null, '15:00');
  ok(r.target && r.target.kind === 'receipt' && RCPT.length === 1 && /T601/.test(RCPT[0].text) && RCPT[0].files.length === 1, 'crew: "expense T601" + photo → the receipts intake with the PO', r);
  ok(/→ 🧾 Receipts/.test((repliesTo(ED)[0] || {}).body || ''), 'answer names Receipts', repliesTo(ED));
  r = await text(PAT, 'spent this on T601', media(1));
  ok(MONEY.length === 1 && MONEY[0].kind === 'receipt' && r.items && r.items[0].label === 'Receipt', 'PM: "spent … T601" + photo → Receipts on the job', r.items);
  RCPT.length = 0; READ = 'HOME DEPOT\n123 MAIN\nSUBTOTAL 41.85\nSALES TAX 3.35\nTOTAL $45.20\nVISA XXXX1234\nTHANK YOU FOR SHOPPING';
  r = await text(ED, 'T601', media(1));
  ok(r.target && r.target.kind === 'receipt' && RCPT.length === 1, 'no words, the reader says clearly a store receipt → the receipts intake', r.target);
  RCPT.length = 0; READ = 'framing at the north wall';
  r = await text(ED, 'T601', media(1));
  ok(r.target && r.target.kind === 'job' && !RCPT.length, 'the reader unsure → filed as a job file (as before)', r.target);
  MONEY.length = 0; READ = 'HOME DEPOT\nSUBTOTAL 41.85\nTAX 3.35\nTOTAL 45.20\nTHANK YOU FOR SHOPPING';
  r = await text(PAT, 'T601', media(1));
  ok(MONEY.length === 1 && r.items[0].label === 'Receipt', 'PM, no words, reads as a receipt → Receipts', r.items); }

section('B. a texted expense (no photo) → lost-receipt expense on the job');
seed();
{ const r = await text(ED, 'expense 45.20 Home Depot 214 Lakeview Rd card 4321', null, null, '15:30');
  const m = mm()[0];
  ok(r.textIn && r.recorded && mm().length === 1, 'recorded once', r);
  ok(m && m.kind === 'receipt' && m.textExpense && m.lostReceipt === true && m.source === 'text' && m.via === '📱 text' && !m.files.length, 'gc_mail_money receipt: textExpense, lostReceipt, source text, via 📱 text, no file', m);
  ok(m.si.route === 'book' && m.si.job.pid === 'p1' && m.si.read.total === 45.2 && m.si.read.invoiceDate === '2026-12-09', 'placed on Lakeview Barn (route book), $45.20, dated today (Central)', m.si);
  ok(m.exp.amount === 45.2 && m.exp.vendor === 'Home Depot' && m.exp.cardLast4 === '4321' && m.exp.paidWith === 'card' && m.exp.who.email === 'ed@grayco-cs.com' && m.exp.when && m.exp.lostReceipt === true, 'expense: amount, vendor, card last 4, who, when, lostReceipt', m.exp);
  const rp = repliesTo(ED);
  ok(rp.length === 1 && rp[0].body === 'GrayCo: Logged $45.20 Home Depot → Lakeview Barn (no receipt). Text a photo if you find it.', 'one answer to the sender only', rp);
  ok(SMS.length === 1, 'nobody else is texted');
  ok(last().kind === 'expense' && last().status === 'filed' && last().target.id === 'p1', '📱 Texted in: filed on the job');
  const again = await text(ED, 'x', null, { MessageSid: 'MM' + sidN });
  ok(mm().length === 1, 'a retried webhook is recorded once', again);
  const r2 = await text(PAT, 'spent $312 lumber PO S251 yesterday cash', null);
  const m2 = mm()[1];
  ok(r2.recorded && m2.si.job.pid === 'p2' && m2.exp.amount === 312 && m2.exp.what === 'lumber' && m2.exp.date === '2026-12-08' && m2.exp.paidWith === 'cash', 'PM: "spent $312 lumber PO S251 yesterday cash" → Oak Street Roof, $312, lumber, yesterday, cash', m2 && m2.exp);
  ok(repliesTo(PAT)[0].body === 'GrayCo: Logged $312.00 lumber → Oak Street Roof (no receipt). Text a photo if you find it.', 'its answer', repliesTo(PAT)); }

section('C. no amount / two jobs → nothing recorded, one ask');
seed();
{ const r = await text(ED, 'expense Home Depot 214 Lakeview', null, null, '16:00');
  ok(r.textIn && r.recorded === false && !mm().length, 'no amount → nothing recorded', r);
  ok(repliesTo(ED).length === 1 && /^GrayCo: Not logged — I need the amount\. Text the amount and the job's PO or street address together/.test(repliesTo(ED)[0].body), 'one ask for the amount + PO / address', repliesTo(ED));
  const td = (kv('gc_office_tasks') || []).filter(t => t.id === 'textin_' + last().id);
  ok(last().status === 'unfiled' && last().kind === 'expense' && td.length === 1 && td[0].kind === 'textin', 'in 📱 Texted in + ONE Office To-Do', td);
  const r2 = await text(ED, 'expense $50 at 214 Lakeview and 99 Oak', null);
  ok(r2.recorded === false && !mm().length && /not sure which job/.test(repliesTo(ED)[0].body), 'two jobs → nothing recorded, the ask', r2);
  const r3 = await text(ED, 'expense $50 $20 T601', null);
  ok(r3.recorded === false && !mm().length, 'two amounts → nothing recorded');
  const r4 = await text(ED, 'spent all day at 214 Lakeview', null);
  ok(!(r4 && r4.textIn) && !mm().length, '"spent all day…" (no amount) is not an expense — goes on as before', r4); }

section('D. non-staff untouched; the follow-up photo');
seed();
{ const r = await text(CUST, 'expense 45.20 Home Depot 214 Lakeview', null, null, '16:30');
  ok(!(r && r.textIn) && !mm().length && !items().length && !SMS.some(x => /Logged|Not logged/.test(x.body)), 'the customer: untouched, no answer from here', r);
  const r2 = await text(STRANGER, 'expense 45.20 T601', media(1));
  ok(!(r2 && r2.textIn) && !mm().length && !RCPT.length, 'an unknown number with a photo: untouched');
  await text(SUBP, 'expense 45.20 T601', null); ok(!mm().length, 'a sub record: untouched');
  await text(ED, 'expense 45.20 Home Depot T601', null);
  NOW += 4 * 60e3;
  const r3 = await text(ED, '', media(1));
  const m = mm()[0];
  ok(r3.kind === 'expense receipt' && m.files.length === 1 && m.lostReceipt === false && m.exp.lostReceipt === false && m.receiptFound, 'a photo 4 min later → that expense\'s receipt', r3);
  ok(!RCPT.length && repliesTo(ED)[0].body === 'GrayCo: Receipt attached → $45.20 Home Depot (Lakeview Barn).', '"Receipt attached → $45.20 Home Depot (Lakeview Barn)."', repliesTo(ED));
  NOW += 60e3; const r4 = await text(ED, '', media(1));
  ok(r4.kind !== 'expense receipt' && mm()[0].files.length === 1, 'a second photo does not replace it');
  await text(ED, 'expense 20.00 T601', null); NOW += 11 * 60e3;
  const r5 = await text(ED, '', media(1));
  ok(r5.kind !== 'expense receipt' && !mm()[1].files.length, 'after 10 minutes → not attached'); }

section('E. STOP still wins');
seed();
{ const r = await text(ED, 'STOP', null, null, '17:00');
  ok(!(r && r.textIn) && !mm().length && !items().length, 'STOP from staff → not an expense / texted-in', r);
  put('gc_sms_state', { optout: { [ED]: '2026-12-01T00:00:00Z' } }, T.gc_lead_inbox_kv);
  const r2 = await text(ED, 'expense 45.20 T601', null);
  ok(!repliesTo(ED).length, 'a staff phone that texted STOP gets no answer', r2 && r2.sent); }

section('F. words');
{ const X = require(FN + '/_lib/textexpense.js'), n = Date.parse('2026-12-20T10:00:00-06:00');
  let p = X.parse('bought $18.50 screws at Joe Supply 12/18 company card 4321', n);
  ok(p.amount === 18.5 && p.vendor === 'Joe Supply' && p.what === 'screws' && p.date === '2026-12-18' && p.paidWith === 'company card' && p.cardLast4 === '4321', 'vendor "at …", what, date, company card + last 4', p);
  p = X.parse('expense 312 PO 4417', n); ok(p.amount === null && !p.amounts.length, 'a bare whole number is never an amount', p);
  p = X.parse('expense 312$ lumber PO 4417', n); ok(p.amount === 312 && p.amounts.length === 1, 'owner 12/20: "312$" (sign after) is an amount', p);
  p = X.parse('spent 1,250$ drywall 123 Oak St', n); ok(p.amount === 1250, '"1,250$" is an amount', p);
  p = X.parse('expense $1,250 personal 12/25', n); ok(p.amount === 1250 && p.paidWith === 'personal' && p.date === '2025-12-25', '$1,250, personal, a future date → last year', p);
  ok(!X.isExpenseText('customer paid $5000 T601') && X.isExpenseText('lost receipt T601'), 'expense words'); }

section('G. the page (patch_TEXTRECEIPT.py)');
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'txr-')), f = path.join(tmp, 'index.html');
  fs.copyFileSync(path.join(BUILD, 'index.html'), f);
  const o1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTRECEIPT.py'), f]).toString(), o2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TEXTRECEIPT.py'), f]).toString();
  const out = fs.readFileSync(f, 'utf8');
  ok(/patched/.test(o1) && /already patched/.test(o2), 'idempotent', [o1, o2]);
  const blk = out.slice(out.indexOf('<script id="gc-patch-textreceipt">')); const js = blk.slice(blk.indexOf('\n'), blk.indexOf('</script>'));
  ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(js), 'no alert / confirm / prompt');
  ok(out.split('patch TEXTRECEIPT */').length === 5, 'the four call sites');
  const W = { _crm: { expenses: [] } }; new Function('window', js)(W);
  const e = W._gcTextReceipt.stamp({ id: 'EXPM-1', amt: 45.2, source: 'email:📱 text' }, { id: 'MM-1', via: '📱 text', textExpense: true, files: [], exp: { vendor: 'Home Depot', paidWith: 'card', cardLast4: '4321', who: { name: 'Ed Field', email: 'ed@grayco-cs.com' }, when: '2026-12-09T21:30:00Z' } });
  ok(e.lostReceipt === true && e.source === 'text' && e.textedIn && e.postedBy === 'Ed Field' && e.postedAt && e.cardLast4 === '4321' && e.vendor === 'Home Depot', 'stamp: lostReceipt, source text, who, when, card', e);
  let L = [Object.assign({}, e, { desc: 'x (no receipt)' })]; W._crm.expenses = L; W._setExpenses = f2 => { L = f2(L); };
  const n2 = W._gcTextReceipt.sync([{ id: 'MM-1', textExpense: true, files: [{ name: 'r.jpg', ref: 'sb:crm-files/a.jpg' }], receiptFound: '2026-12-09T21:34:00Z' }]);
  ok(n2 === 1 && L[0].receipt === 'sb:crm-files/a.jpg' && L[0].lostReceipt === false && L[0].desc === 'x', 'sync: the photo goes on the booked expense', L[0]);
  fs.rmSync(tmp, { recursive: true, force: true }); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
