/* patch PROPMGR tests: node tools/tests/test_PROPMGR.mjs [repo] [--no-browser]
   Made-up property managers, customers and jobs only; every network call is answered by the in-memory fakes below (a fake
   Supabase: gc_kv, the portal link / session / message tables, file storage) — nothing leaves this computer, nothing is sent.
   NODE: a property manager (CRM customer Type "Property Manager") with 2 properties and 4 jobs signs in → c-jobs says pm →
         Home lists all 4 jobs grouped by property · a work request with 2 photos and a unit turn → both in the CRM (Lead Inbox
         lead tagged Property manager + property + unit, ✅ Approvals card with the photos) and on their Home as "Requested" ·
         a board post → staff see it (Property boards) and reply → the manager sees the reply · budget items edited → staff see
         them (amounts only for roles that see money) · another customer sees none of it · no sub / cost / note / staff e-mail leaks.
   BROWSER (phone 390×844, deviceScaleFactor 2): the PM Home, a project page (Photos / Invoices tabs), Request work and Unit turn
         sent with photos, the message board, the profile with budget items; the CRM's 🏢 Property manager card (propmgr-crm.js on
         a small stand-in of the Customer 360 sheet, the real staff function behind it). Screenshots → $PROPMGR_SHOTS. */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ARGROOT = process.argv.slice(2).find(a => !a.startsWith('--'));
const ROOT = ARGROOT ? path.resolve(ARGROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FNDIR = path.join(ROOT, 'netlify/functions');
const SHOTS = process.env.PROPMGR_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/propmgr';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const PW = process.env.PLAYWRIGHT_DIR || SP + '/node_modules/playwright/index.js';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tok = () => b64u(crypto.randomBytes(32));
const sha = x => crypto.createHash('sha256').update(x).digest('hex');

const realNow = Date.now;
let NOW = Date.parse('2026-12-21T17:00:00Z');   /* Monday 11:00 Central */
Date.now = () => NOW;

/* ═════════ the fake cloud ═════════ */
const KV = {}, TABLES = { gc_portal: [], gc_portal_session: [], gc_staff: [], gc_portal_msg: [] }, FILES = {}, SENT = [];
let tick = 0;
function put(key, v){ KV[key] = { value: typeof v === 'string' ? v : JSON.stringify(v), at: new Date(NOW + (++tick)).toISOString() }; }
function get(key){ const r = KV[key]; if (!r) return undefined; let v = r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }
function res(status, body, hd){ return { ok: status < 400, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), headers: { get: k => (hd || {})[String(k).toLowerCase()] || null }, arrayBuffer: async () => new ArrayBuffer(0) }; }
function match(row, k, cond){
  const v = row[k];
  if (cond.startsWith('eq.')) return String(v) === decodeURIComponent(cond.slice(3));
  if (cond.startsWith('in.')) return decodeURIComponent(cond.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(v));
  if (cond === 'is.null') return v == null;
  return true;
}
function filt(rows, u){ const skip = ['select', 'order', 'limit', 'on_conflict', 'offset']; let out = rows; for (const [k, c] of u.searchParams) if (!skip.includes(k)) out = out.filter(r => match(r, k, c)); return out; }
const STAFF_TOKENS = { 'Bearer good-pm': 'steven.test@grayco-cs.com', 'Bearer good-office': 'olive.test@grayco-cs.com', 'Bearer good-super': 'sam.test@grayco-cs.com' };
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const method = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  const u = new URL(url);
  if (u.hostname !== 'fake-propmgr.supabase.co') { SENT.push(u.hostname); return res(200, { id: 'x' }); }   /* mail / text / push providers: recorded, never reached */
  const hd = o.headers || {};
  if (u.pathname === '/auth/v1/user') { const a = hd.Authorization || hd.authorization || ''; const e = STAFF_TOKENS[a] || ''; return e ? res(200, { id: 'u', email: e }) : res(401, {}); }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) { const b = JSON.parse(o.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); }
  if (u.pathname.startsWith('/storage/v1/object/crm-files/')) { if (method === 'POST') { FILES[u.pathname.slice(29)] = o.body.length; return res(200, {}); } return res(404, {}); }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return res(404, { code: 'PGRST205', message: 'schema cache' });
  if (u.pathname === '/rest/v1/gc_kv') {
    if (method === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => put(r.key, r.value)); return res(201, []); }
    if (method === 'PATCH') {
      const k = decodeURIComponent((u.searchParams.get('key') || '').slice(3)), at = decodeURIComponent((u.searchParams.get('updated_at') || '').slice(3));
      if (!KV[k] || (at && KV[k].at !== at)) return res(200, []);
      const b = JSON.parse(o.body); put(k, b.value); return res(200, [{ key: k }]);
    }
    const eq = u.searchParams.get('key') || '';
    const keys = eq.startsWith('eq.') ? [decodeURIComponent(eq.slice(3))] : eq.startsWith('in.') ? decodeURIComponent(eq.slice(3)).replace(/^\(|\)$/g, '').split(',').map(k => k.replace(/"/g, '')) : [];
    return res(200, keys.filter(k => KV[k]).map(k => ({ key: k, value: KV[k].value, updated_at: KV[k].at })));
  }
  const tm = /^\/rest\/v1\/(gc_portal|gc_portal_session|gc_staff|gc_portal_msg)$/.exec(u.pathname);
  if (tm) {
    const T = TABLES[tm[1]];
    if (method === 'GET') return res(200, filt(T, u));
    if (method === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => T.push(Object.assign({ created_at: new Date(NOW).toISOString() }, r))); return res(201, []); }
    if (method === 'PATCH') { const rows = filt(T, u), b = JSON.parse(o.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
  }
  return res(200, []);
};
process.env.SUPABASE_URL = 'https://fake-propmgr.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'sb_secret_test_only';
process.env.RESEND_API_KEY = 're_test_only';
['CUST_QUIET_OFF', 'PORTAL_MAIL_OFF', 'PORTAL_AUTO_EMAIL', 'URL', 'DEPLOY_PRIME_URL', 'ANTHROPIC_API_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);

/* ═════════ the people, the jobs ═════════ */
const USERS = [{ name: 'Steven Park', email: 'steven.test@grayco-cs.com', role: 'Project Manager', active: true, phone: '901-555-0100' },
  { name: 'Olive Office', email: 'olive.test@grayco-cs.com', role: 'Office', active: true },
  { name: 'Sam Super', email: 'sam.test@grayco-cs.com', role: 'Superintendent', active: true }];
TABLES.gc_staff.push({ email: 'steven.test@grayco-cs.com', name: 'Steven Park', role: 'staff', active: true }, { email: 'olive.test@grayco-cs.com', name: 'Olive Office', role: 'office', active: true },
  { email: 'sam.test@grayco-cs.com', name: 'Sam Super', role: 'staff', active: true });
const CUSTOMERS = [
  { id: 'CUPM', name: 'Lakeside Living Management', company: 'Lakeside Living Management', contact: 'Lena Lake', email: 'lena@lakeside.test', phone: '901-555-0177', type: 'property_manager' },
  { id: 'CU2', name: 'Bob Bravo', email: 'bob@example.test', address: '2 Bravo St, Cordova TN' }];
const PM_JOBS = [
  { id: 'J1', name: 'Oak Court — Bldg 1 roof', client: 'Lakeside Living Management', customerId: 'CUPM', clientEmail: 'lena@lakeside.test', address: '100 Oak Court Dr, Memphis TN', pm: 'Steven Park', status: 'In progress', pct: 40, startDate: '2026-12-01', endDate: '2027-01-09',
    contract: 48000, costTotal: 31111.11, internalNotes: 'internal note: margin is thin', subs: [{ id: 'PS1', subId: 'S1', name: 'Ridgeway Framing', bidAmt: 8765 }] },
  { id: 'J2', name: 'Oak Court — Unit 204 water damage', client: 'Lakeside Living Management', customerId: 'CUPM', clientEmail: 'lena@lakeside.test', address: '110 Oak Court Dr, Memphis TN', unit: '204', pm: 'Steven Park', status: 'Scheduled', startDate: '2027-01-05' },
  { id: 'J3', name: 'Pine Ridge — clubhouse paint', client: 'Lakeside Living Management', customerId: 'CUPM', clientEmail: 'lena@lakeside.test', address: '500 Pine Ridge Rd, Bartlett TN', pm: 'Steven Park', status: 'Complete', pct: 100 },
  { id: 'J4', name: 'Pine Ridge — Bldg C siding', client: 'Lakeside Living Management', customerId: 'CUPM', clientEmail: 'lena@lakeside.test', address: '520 Pine Ridge Rd, Bartlett TN', pm: 'Steven Park', status: 'Estimate sent' }];
const PROJECTS = PM_JOBS.concat([{ id: 'PJB', name: 'Bravo Siding', client: 'Bob Bravo', customerId: 'CU2', clientEmail: 'bob@example.test', address: '2 Bravo St, Cordova TN', pm: 'Steven Park', status: 'Active' }]);
function world(){
  for (const k of Object.keys(KV)) delete KV[k];
  put('users', USERS); put('customers', CUSTOMERS); put('projects', PROJECTS);
  put('subs', [{ id: 'S1', name: 'Ridgeway Framing', contact: 'Rory Lane', phone: '901-555-0300', email: 'rory@ridgeway.test' }]);
  put('gc_automation_pause', { on: false }); put('gc_lead_inbox', []);
}
const LINKS = { J1: tok(), J2: tok(), J3: tok(), J4: tok() }, LINK_B = tok(), SESS_PM = tok();
Object.keys(LINKS).forEach(k => TABLES.gc_portal.push({ token: LINKS[k], project_id: k, revoked: false }));
TABLES.gc_portal.push({ token: LINK_B, project_id: 'PJB', revoked: false });
TABLES.gc_portal_session.push({ id: sha(SESS_PM), kind: 'customer', ident: 'e:lena@lakeside.test', links: Object.values(LINKS), expires_at: new Date(NOW + 30 * 864e5).toISOString(), revoked: false });
world();

const pmFn = require(FNDIR + '/portal-pm.js');
const reqFn = require(FNDIR + '/portal-req.js');
const acc = require(FNDIR + '/portal-access.js');
const C = require(FNDIR + '/portal.js')._core;
let ipn = 0;
const ev = (b, hd) => ({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://portal.grayco-cs.com', 'x-forwarded-for': '10.8.' + (++ipn % 250) + '.' + (ipn % 200) }, hd || {}), body: JSON.stringify(b) });
const call = async (fn, b, hd) => { const r = await fn.handler(ev(b, hd)); return { status: r.statusCode, data: JSON.parse(r.body || '{}'), raw: r.body }; };
const PMH = { 'x-portal-session': SESS_PM }, BH = { 'x-portal-token': LINK_B };
const OFFICE = { authorization: 'Bearer good-office' }, SUPER = { authorization: 'Bearer good-super' };
const PNG = n => 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.from('photo' + n)]).toString('base64');
const ALL = [];
const P = async (fn, b, hd) => { const r = await call(fn, b, hd); ALL.push(r.raw); return r; };
const aq = () => (get(C.AQ_KEY) || []);
const store = () => (get('gc_portal_requests') || []);
const FORBIDDEN = [/ridgeway/i, /rory/i, /8765/, /31111/, /internal note/i, /margin/i, /bidAmt/i, /\bcost/i, /sb:crm-files/, /steven\.test@/i, /olive\.test@/i, /byEmail/, /"rk"/, /updatedBy/];
const PROFILE = { company: 'Lakeside Living Management', name: 'Lena Lake', title: 'Regional manager', phone: '901-555-0177', email: 'lena@lakeside.test', contactPref: 'portal',
  billing: { name: 'Accounts Payable', email: 'ap@lakeside.test', poRequired: true, poNote: 'PO from the regional office' },
  properties: [{ id: 'oak', name: 'Oak Court Apartments', addresses: ['100 Oak Court Dr, Memphis TN', '110 Oak Court Dr, Memphis TN'], units: 96 },
    { id: 'pine', name: 'Pine Ridge Villas', addresses: ['500 Pine Ridge Rd, Bartlett TN', '520 Pine Ridge Rd, Bartlett TN'], units: 140 }],
  budget: [{ item: 'Exterior paint — Bldg 3', propId: 'oak', when: 'Q2', amount: '18,500', status: 'planned' }, { item: 'Parking lot sealing', propId: 'pine', when: 'June', amount: 9200, status: 'planned' }] };

console.log('NODE');
let workId = '', turnId = '';
await t('c-jobs: the property manager\'s sign-in says pm (CRM Type "Property Manager"); another customer\'s link does not', async () => {
  let r = await call(acc, { action: 'c-jobs' }, PMH);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.pm, true); assert.strictEqual(r.data.jobs.length, 4);
  r = await call(acc, { action: 'c-jobs' }, BH); assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.pm, false);
});
await t('Home before a profile: all 4 jobs, plain status words; another customer gets pm:false', async () => {
  const r = await P(pmFn, { action: 'home' }, PMH);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.pm, true);
  assert.deepStrictEqual(r.data.jobs.map(j => j.id).sort(), ['J1', 'J2', 'J3', 'J4']);
  assert.strictEqual(r.data.profile.company, 'Lakeside Living Management');
  const j1 = r.data.jobs.find(j => j.id === 'J1'), j3 = r.data.jobs.find(j => j.id === 'J3'), j2 = r.data.jobs.find(j => j.id === 'J2');
  assert.strictEqual(j1.status, 'In progress'); assert.strictEqual(j1.next, '2027-01-09'); assert.strictEqual(j3.status, 'Complete'); assert.strictEqual(j2.status, 'Scheduled'); assert.strictEqual(j2.unit, '204');
  const b = await P(pmFn, { action: 'home' }, BH); assert.deepStrictEqual(b.data, { ok: true, pm: false });
});
await t('profile + yearly budget items saved by the manager → Home groups by property', async () => {
  let r = await P(pmFn, { action: 'profile-save', profile: PROFILE }, PMH);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.profile.budget.length, 2); assert.strictEqual(r.data.profile.budget[0].amount, 18500);
  r = await P(pmFn, { action: 'home' }, PMH);
  const by = {}; r.data.jobs.forEach(j => { by[j.propId] = (by[j.propId] || []).concat(j.id); });
  assert.deepStrictEqual(by, { oak: ['J1', 'J2'], pine: ['J3', 'J4'] });
  assert.ok(r.data.reqProps.some(p => p.id === 'pm:oak' && /Oak Court Apartments/.test(p.label)), JSON.stringify(r.data.reqProps));
  const b = await P(pmFn, { action: 'profile-save', profile: { company: 'Hijack' } }, BH); assert.deepStrictEqual(b.data, { ok: true, pm: false });
  assert.strictEqual((get('gc_pm_profiles') || []).length, 1);
});
await t('＋ Request work with 2 photos → Lead Inbox lead (tagged Property manager + property + unit) + ✅ Approvals card with the photos', async () => {
  const r = await P(reqFn, { action: 'project', property: 'pm:oak', workType: 'commaint', text: 'Ceiling stain in the hall closet, looks like a slow leak', urgency: 'soon', contact: 'portal', name: 'Lena Lake',
    pm: { type: 'work', building: '2', unit: '214', need: 'water', access: 'Key at the leasing office', po: 'PO-7781' } }, PMH);
  assert.strictEqual(r.status, 200, r.raw); workId = r.data.request.id;
  assert.ok(/Water damage — Oak Court Apartments, Unit 214/.test(r.data.request.title), r.data.request.title);
  for (const n of [1, 2]) { const a = await P(reqFn, { action: 'attach', id: workId, file: { data: PNG(n), name: 'leak' + n + '.png' } }, PMH); assert.strictEqual(a.status, 200, a.raw); }
  const s = store().find(x => x.id === workId);
  assert.ok(s && s.files.length === 2 && s.pmx.unit === '214' && s.pmx.po === 'PO-7781' && s.where === 'Building 2, Unit 214' && s.workType === 'restoration' && s.cid === 'CUPM', JSON.stringify(s));
  assert.ok(/Access \/ best time: Key at the leasing office/.test(s.text) && /PO #: PO-7781/.test(s.text));
  const lead = (get('gc_lead_inbox') || []).find(x => x.leadExtra && x.leadExtra.portalRequest === workId);
  assert.ok(lead && lead.leadExtra.propertyManager === true && lead.leadExtra.pmUnit === '214' && lead.leadExtra.customerId === 'CUPM' && lead.leadExtra.tags.includes('Property manager') && lead.leadExtra.tags.includes('Unit 214'), JSON.stringify(lead || {}).slice(0, 500));
  const card = aq().find(x => x.id === 'appr_preq_' + workId);
  assert.ok(card && card.status === 'waiting' && /🏢/.test(card.title) && card.priority === 'high', JSON.stringify(card || {}).slice(0, 300));
  const sg = await call(reqFn, { action: 'staff-get', id: workId }, OFFICE);
  assert.strictEqual(sg.data.request.files.length, 2); assert.ok(sg.data.request.files.every(f => /^https:\/\/fake-propmgr\.supabase\.co\/storage\/v1\/object\/sign\//.test(f.url)));
});
await t('＋ Unit turn (move-out, ready-by, checklist, photo) → in the CRM the same way; Home shows both as requested', async () => {
  const r = await P(reqFn, { action: 'project', property: 'pm:pine', workType: 'commaint', text: '', urgency: 'normal', contact: 'portal', name: 'Lena Lake',
    pm: { type: 'turn', building: 'C', unit: 'C-12', moveOut: '2026-12-28', readyBy: '2027-01-06', checklist: ['paint', 'flooring', 'cleaning', 'nope'] } }, PMH);
  assert.strictEqual(r.status, 200, r.raw); turnId = r.data.request.id;
  await P(reqFn, { action: 'attach', id: turnId, file: { data: PNG(3), name: 'unit.png' } }, PMH);
  const s = store().find(x => x.id === turnId);
  assert.deepStrictEqual(s.pmx.checklist, ['paint', 'flooring', 'cleaning']); assert.ok(/UNIT TURN — Unit C-12/.test(s.text) && /Ready by: 2027-01-06/.test(s.text) && /Checklist: Paint, Flooring, Cleaning/.test(s.text), s.text);
  assert.ok((get('gc_lead_inbox') || []).some(x => x.leadExtra && x.leadExtra.portalRequest === turnId && x.leadExtra.pmType === 'turn'));
  assert.ok(aq().some(x => x.id === 'appr_preq_' + turnId && /Unit turn/.test(x.title)));
  const h = await P(pmFn, { action: 'home' }, PMH);
  const w = h.data.requests.find(x => x.id === workId), u = h.data.requests.find(x => x.id === turnId);
  assert.ok(w && w.open && w.status === 'received' && w.propId === 'oak' && w.unit === '214' && w.files === 2, JSON.stringify(w));
  assert.ok(u && u.turn === true && u.readyBy === '2027-01-06' && u.propId === 'pine', JSON.stringify(u));
});
await t('the office turns the request into a job → the manager sees "Job set up" with the job', async () => {
  const lead = (get('gc_lead_inbox') || []).find(x => x.leadExtra && x.leadExtra.portalRequest === workId);
  put('projects', PROJECTS.map(p => p.id === 'J2' ? Object.assign({}, p, { fromLeadId: lead.id }) : p)); try { C._reset(); } catch (e) {}
  const h = await P(pmFn, { action: 'home' }, PMH), w = h.data.requests.find(x => x.id === workId);
  assert.strictEqual(w.progressStep, 'job'); assert.strictEqual(w.jobId, 'J2'); assert.strictEqual(w.open, false);
  put('projects', PROJECTS); try { C._reset(); } catch (e) {}
});
await t('💬 board: the manager posts (with a photo) → staff see it in Property boards → staff reply → the manager reads it', async () => {
  const sent0 = SENT.length;
  let r = await P(pmFn, { action: 'board-post', propId: 'oak', text: 'Pool gate latch is broken again', file: { data: PNG(9), name: 'gate.png' } }, PMH);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.messages.length, 1); assert.ok(r.data.messages[0].files[0].url);
  const l = await call(pmFn, { action: 'staff-list' }, OFFICE);
  const th = l.data.threads.find(x => x.cid === 'CUPM' && x.propId === 'oak'); assert.ok(th && th.unread === 1 && th.label === 'Oak Court Apartments' && /Pool gate/.test(th.lastText), JSON.stringify(l.data));
  r = await call(pmFn, { action: 'staff-board-reply', cid: 'CUPM', propId: 'oak', text: 'Got it — Carlos will fix it tomorrow morning.' }, OFFICE);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.messages.length, 2);
  assert.strictEqual((await call(pmFn, { action: 'staff-list' }, OFFICE)).data.threads.find(x => x.propId === 'oak').unread, 0);
  let h = await P(pmFn, { action: 'home' }, PMH); assert.strictEqual(h.data.unread.oak, 1);
  r = await P(pmFn, { action: 'board', propId: 'oak' }, PMH);
  assert.ok(r.data.messages[1].us && /Olive · GrayCo/.test(r.data.messages[1].by) && /Carlos/.test(r.data.messages[1].text), JSON.stringify(r.data.messages));
  h = await P(pmFn, { action: 'home' }, PMH); assert.ok(!h.data.unread.oak);
  r = await P(pmFn, { action: 'board', propId: 'nope' }, PMH); assert.strictEqual(r.status, 404);
  assert.strictEqual(SENT.slice(sent0).filter(x => /twilio|resend|sendgrid/i.test(x)).length, 0, 'nothing texted or e-mailed from the board: ' + SENT.slice(sent0).join(','));
});
await t('CRM 🏢 card data: the office sees properties, budget items with amounts, both requests and all 4 jobs; a super sees no amounts', async () => {
  const r = await call(pmFn, { action: 'staff-pm', cid: 'CUPM' }, OFFICE);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.pm, true); assert.strictEqual(r.data.money, true);
  assert.deepStrictEqual(r.data.profile.budget.map(b => b.amount), [18500, 9200]);
  assert.deepStrictEqual(r.data.jobs.map(j => j.propId), ['oak', 'oak', 'pine', 'pine']);
  const w = r.data.requests.find(x => x.id === workId), u = r.data.requests.find(x => x.id === turnId);
  assert.ok(w && w.unit === '214' && w.files === 2 && w.need === 'Water damage' && w.po === 'PO-7781'); assert.ok(u && u.turn && u.checklist.join() === 'Paint,Flooring,Cleaning');
  const sp = await call(pmFn, { action: 'staff-pm', cid: 'CUPM' }, SUPER);
  assert.strictEqual(sp.data.money, false); assert.ok(sp.data.profile.budget.every(b => !('amount' in b)), JSON.stringify(sp.data.profile.budget));
  const no = await call(pmFn, { action: 'staff-pm', cid: 'CUPM' }); assert.strictEqual(no.status, 401);
  /* a super's save keeps the amounts as they were */
  const s2 = await call(pmFn, { action: 'staff-profile-save', cid: 'CUPM', profile: Object.assign({}, sp.data.profile, { budget: sp.data.profile.budget.map(b => Object.assign({}, b, { amount: 1 })) }) }, SUPER);
  assert.strictEqual(s2.status, 200, s2.raw);
  const h = await P(pmFn, { action: 'home' }, PMH); assert.deepStrictEqual(h.data.profile.budget.map(b => b.amount), [18500, 9200]);
});
await t('another customer sees none of it: no requests, no board, no profile; a dead code gets the portal\'s answer', async () => {
  const m = await P(reqFn, { action: 'mine' }, BH); assert.ok(!m.raw.includes(workId) && !m.raw.includes(turnId) && !/Oak Court|Pine Ridge|Lakeside/.test(m.raw), m.raw.slice(0, 300));
  const b = await P(pmFn, { action: 'board', propId: 'oak' }, BH); assert.deepStrictEqual(b.data, { ok: true, pm: false });
  const bp = await P(pmFn, { action: 'board-post', propId: 'oak', text: 'hi' }, BH); assert.deepStrictEqual(bp.data, { ok: true, pm: false });
  const x = await P(reqFn, { action: 'project', property: 'pm:oak', workType: 'commaint', text: 'Sneaky request on their property', pm: { type: 'work', need: 'paint' } }, BH); assert.strictEqual(x.status, 400);
  const d = await call(pmFn, { action: 'home' }, { 'x-portal-token': tok() }); assert.strictEqual(d.status, 404);
  const pv = await call(pmFn, { action: 'board-post', propId: 'oak', text: 'preview', preview: true }, PMH); assert.strictEqual(pv.status, 403);
});
await t('no sub, cost, internal note, staff e-mail or file path in anything the portal got', async () => {
  const joined = ALL.join('\n');
  FORBIDDEN.forEach(re => assert.ok(!re.test(joined), 'leaked ' + re + ': ' + (joined.match(re) || [])[0]));
});

/* ═════════ the browser ═════════ */
if (!process.argv.includes('--no-browser')) {
  console.log('BROWSER');
  const { chromium } = require(PW);
  const OFF = realNow() - NOW;
  Date.now = () => realNow() - OFF;
  world(); put('gc_pm_profiles', [Object.assign(require(FNDIR + '/_lib/propmgr.js').clean(PROFILE, {}), { cid: 'CUPM' })]);
  try { C._reset(); } catch (e) {}
  const PORT = 19500 + Math.floor(Math.random() * 400), HOST = 'portal.localhost', ORIGIN = 'http://' + HOST + ':' + PORT;
  /* the CRM stand-in: the Customer 360 sheet's shape (.gcd1-pn → .gcd1-card[data-sec=top]) and the CRM sign-in, with the real propmgr-crm.js */
  const CRMSTUB = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px Inter,Arial;background:#f8fafc}.gcd1-pn{background:#fff;padding:12px}.gcd1-card{border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:8px 0}.gcd1-card h3{margin:0 0 6px}</style></head><body>'
    + '<script>window.__GC_AUTH__={fresh:function(){return Promise.resolve({access_token:"good-office"});}};window._graycoCustomers=' + JSON.stringify(CUSTOMERS) + ';'
    + 'window._gcCustomer360=function(id){var c=window._graycoCustomers.filter(function(x){return x.id===id;})[0];var pn=document.createElement("div");pn.className="gcd1-pn";pn.innerHTML="<div class=gcd1-hd><h2>👤 "+c.name+"</h2><div>property manager · 4 jobs</div></div><div class=gcd1-bd><div class=gcd1-card data-sec=top><h3>👤 Overview</h3><div>"+c.contact+" · "+c.phone+"</div></div><div class=gcd1-card data-sec=jobs><h3>🏗 Jobs</h3></div></div>";document.body.appendChild(pn);return Promise.resolve();};</script>'
    + '<script src="/propmgr-crm.js"></script></body></html>';
  const server = http.createServer((rq, rs) => {
    let body = ''; rq.on('data', c => { body += c; }); rq.on('end', async () => {
      const u = new URL(rq.url, ORIGIN);
      if (u.pathname.startsWith('/.netlify/functions/')) {
        const name = u.pathname.split('/').pop().replace(/[^a-z0-9-]/gi, ''), f = path.join(FNDIR, name + '.js');
        if (!fs.existsSync(f)) { rs.writeHead(404, { 'Content-Type': 'application/json' }); return rs.end('{}'); }
        const headers = Object.assign({}, rq.headers, { origin: 'https://portal.grayco-cs.com', 'x-forwarded-for': '10.66.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) });
        let out; try { out = await require(f).handler({ httpMethod: rq.method, headers, body, queryStringParameters: Object.fromEntries(u.searchParams), rawUrl: u.href, path: u.pathname }); } catch (e) { out = { statusCode: 500, body: JSON.stringify({ ok: false, error: String(e && e.message) }) }; }
        rs.writeHead(out.statusCode || 200, { 'Content-Type': 'application/json' }); return rs.end(typeof out.body === 'string' ? out.body : JSON.stringify(out.body || {}));
      }
      if (u.pathname === '/crmstub.html') { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return rs.end(CRMSTUB); }
      let f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/portal.html' : u.pathname));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) f = path.join(ROOT, 'portal.html');
      const ct = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg' }[path.extname(f)] || 'application/octet-stream';
      rs.writeHead(200, { 'Content-Type': ct + (/text|json|javascript/.test(ct) ? '; charset=utf-8' : '') }); fs.createReadStream(f).pipe(rs);
    });
  });
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + HOST + ' 127.0.0.1', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + HOST] });
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
  const ERRS = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ICON = path.join(ROOT, 'portal-icon-192.png'), ICON2 = path.join(ROOT, 'portal-icon-180.png');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: ANDROID });
  await ctx.addInitScript(s => { try { if (location.pathname !== '/crmstub.html') { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_portal_pwset', '1'); } } catch (e) {} }, SESS_PM);
  const pg = await ctx.newPage();
  pg.on('pageerror', e => ERRS.push(e.message));
  const shot = async (name, full) => { await sleep(350); const f = SHOTS + '/' + name + '.png'; await pg.screenshot({ path: f, fullPage: !!full }); return f; };
  await t('phone: the PM Home lists all 4 projects grouped by property, ＋ Request work / ＋ Unit turn up top', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.goto(ORIGIN + '/');
    await pg.waitForSelector('[data-pmx-home]', { timeout: 25000 });
    await shot('1a_pm_list', true); assert.strictEqual(await pg.locator('[data-pmx-open]').count(), 2);
    await pg.click('[data-pmx-open="oak"]'); const oak = await pg.$$eval('[data-pmx-prop="oak"] [data-pmx-job]', a => a.map(x => x.getAttribute('data-pmx-job')));
    await shot('1b_pm_apartment', true); await pg.click('#pmx-back'); await pg.click('[data-pmx-open="pine"]'); const pine = await pg.$$eval('[data-pmx-prop="pine"] [data-pmx-job]', a => a.map(x => x.getAttribute('data-pmx-job')));
    assert.deepStrictEqual(oak.sort(), ['J1', 'J2']); assert.deepStrictEqual(pine.sort(), ['J3', 'J4']); await pg.click('#pmx-back');
    assert.ok(await pg.isVisible('#pmx-work') && await pg.isVisible('#pmx-turn'));
    const tx = await pg.textContent('main'); assert.ok(/Oak Court Apartments/.test(tx) && /Pine Ridge Villas/.test(tx) && !/Ridgeway|48,000|31111/.test(tx), tx.slice(0, 400));
    const wide = await pg.evaluate(() => document.documentElement.scrollWidth); assert.ok(wide <= 392, 'no sideways scroll: ' + wide);
    await shot('1_pm_home', true);
  });
  /* owner 12/23 (patch ACCTBOARD): "all of these little jobs also have a spot in their portal as completed active etc whatever status it is in one spot" */
  await t('phone: an account\'s small jobs show in one spot, Active and Completed, each with its status; no price, note or crew', async () => {
    const WOS = [{ id: 'WO-1', title: 'Replace faucet', unit: 'Unit 4B', status: 'done', doneAt: '2026-12-18', price: 240, notes: 'SECRETNOTE', crew: 'SECRETCREW' }, { id: 'WO-2', title: 'Fix stair light', unit: 'Bldg C', status: 'in_progress', price: 7777 }, { id: 'WO-3', title: 'Patch drywall', unit: 'Unit 12', status: 'done', doneAt: '2026-12-20', price: 180 }];
    put('projects', PROJECTS.map(p => p.id === 'J1' ? Object.assign({}, p, { acctJob: true, workOrders: WOS }) : p)); put('invs', [{ id: 'IV9', type: 'client', pid: 'J1', woIds: ['WO-1', 'WO-3'], lines: [{ woId: 'WO-1', amt: 240 }, { woId: 'WO-3', amt: 180 }], amt: 420, status: 'sent', invNum: '1601', date: '2026-12-21' }]); try { C._reset(); } catch (e) {}
    await pg.reload(); await pg.waitForSelector('[data-pmx-open="oak"]'); await pg.click('[data-pmx-open="oak"]'); await pg.waitForSelector('[data-pmx-small]');
    const x = await pg.evaluate(() => ({ parts: [...document.querySelectorAll('[data-pmx-smallh]')].map(e => e.textContent), rows: [...document.querySelectorAll('[data-pmx-small]')].map(e => e.innerText.replace(/\s+/g, ' ')), all: document.documentElement.outerHTML }));
    assert.deepEqual(x.parts, ['Active (1)', 'Completed (2)']); assert.ok(/Bldg C: Fix stair light In progress/.test(x.rows[0]) && x.rows.slice(1).every(r => /Invoiced/.test(r)), JSON.stringify(x.rows)); assert.ok(!/SECRETNOTE|SECRETCREW|7777|7,777/.test(x.all));
    await shot('1c_pm_smalljobs', true); put('projects', PROJECTS); put('invs', []); try { C._reset(); } catch (e) {} await pg.reload(); await pg.waitForSelector('[data-pmx-open="oak"]');
  });
  await t('phone: tap a project → its page with Photos and Invoices tabs; ‹ All projects comes back to the PM Home', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.click('[data-pmx-open="oak"]'); await pg.click('[data-pmx-job="J1"]');
    await pg.waitForSelector('#tabs:not([hidden]) [data-tab="photos"]', { timeout: 20000 });
    assert.ok(await pg.$('[data-tab="pay"]'), 'Invoices tab');
    await shot('2_project_page');
    await pg.click('[data-tab="photos"]'); await sleep(700); await shot('2b_project_photos');
    if (await pg.isVisible('[data-tab="pay"]')) { await pg.click('[data-tab="pay"]'); await sleep(700); await shot('2c_project_invoices'); }
    await pg.evaluate(() => window.scrollTo(0, 0));
    /* button crawl 12/22: "‹ All projects" left the job and 11 cards asked the server for "no job" (404 each) */
    const refused = []; const onReq = q => { const m = /functions\/([\w-]+)/.exec(q.url()); if (!m || q.method() !== 'POST') return; let b = {}; try { b = JSON.parse(q.postData() || '{}'); } catch (e) { /* not JSON */ } if (/^(selections|portal-extra|portal-sign|walkthrough|portal-plus|portal-home|cust-care|homesel)$/.test(m[1]) && !b.projectId || (m[1] === 'portal' && /^(referral|crew)$/.test(b.action) && !b.projectId)) refused.push(m[1] + ':' + (b.action || '')); };
    pg.on('request', onReq);
    await pg.click('#allJobs'); await pg.waitForSelector('[data-pmx-prop="oak"]', { timeout: 15000 });   /* back to the same apartment */
    await pg.waitForTimeout(1200); pg.off('request', onReq); assert.deepStrictEqual(refused, [], 'cards asked for a job that is not open: ' + refused.join(' '));
  });
  await t('phone: ＋ Request work with 2 photos → sent; shows on Home as "Requested — GrayCo is reviewing"', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.click('#pmx-work'); await pg.waitForSelector('#pmx-reqsheet #pmx-need');
    await pg.selectOption('#pmx-prop', 'pm:oak'); await pg.fill('#pmx-bldg', '3'); await pg.fill('#pmx-unit', '310');
    await pg.selectOption('#pmx-need', 'paint'); await pg.fill('#pmx-text', 'Hallway walls scuffed outside 310, touch-up paint please');
    await pg.setInputFiles('#pmx-files', [ICON, ICON2]); await pg.fill('#pmx-access', 'Office opens 9 AM'); await pg.fill('#pmx-po', 'PO-9001');
    assert.strictEqual(await pg.$$eval('#pmx-reqsheet .pmx-chip', a => a.length), 2);
    await shot('3_request_work_form');
    await pg.click('#pmx-send'); await pg.waitForSelector('#pmx-thanks', { timeout: 20000 });
    const s = store().filter(x => /scuffed outside 310/.test(x.text)).slice(-1)[0];
    assert.ok(s && s.files.length === 2 && s.pmx.unit === '310' && s.pmx.po === 'PO-9001', JSON.stringify(s || {}));
    await pg.click('#pmx-done'); await pg.waitForSelector('[data-pmx-req="' + s.id + '"]');
    assert.ok(/Requested — GrayCo is reviewing/.test(await pg.textContent('[data-pmx-req="' + s.id + '"]')));
  });
  await t('phone: ＋ Unit turn with the checklist and a photo → sent', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.click('#pmx-turn'); await pg.waitForSelector('#pmx-reqsheet #pmx-checklist');
    await pg.selectOption('#pmx-prop', 'pm:pine'); await pg.fill('#pmx-unit', 'B-7');
    await pg.fill('#pmx-moveout', '2026-12-30'); await pg.fill('#pmx-readyby', '2027-01-08');
    for (const k of ['paint', 'flooring', 'cleaning', 'appliances']) await pg.check('#pmx-checklist [data-ck="' + k + '"]');
    await pg.setInputFiles('#pmx-files', [ICON]);
    await shot('4_unit_turn_form');
    await pg.click('#pmx-send'); await pg.waitForTimeout(400);   /* no PO typed, and this company said every job needs one: asked once, then it goes */
    assert.ok(/needs a PO number/.test(await pg.textContent('#pmx-reqsheet .pmx-err')) && !(await pg.$('#pmx-thanks')), 'the missing PO is asked for');
    await pg.click('#pmx-send'); await pg.waitForSelector('#pmx-thanks', { timeout: 20000 });
    const s = store().filter(x => x.pmx && x.pmx.type === 'turn' && x.pmx.unit === 'B-7').slice(-1)[0];
    assert.ok(s && s.files.length === 1 && s.pmx.checklist.join() === 'paint,flooring,cleaning,appliances' && s.pmx.readyBy === '2027-01-08', JSON.stringify(s || {}));
    await pg.click('#pmx-done'); await pg.waitForSelector('[data-pmx-home]');
  });
  await t('phone: 💬 message board — post with a photo; the staff reply shows', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.click('[data-pmx-open="oak"]'); await pg.click('[data-pmx-boardbtn="oak"]'); await pg.waitForSelector('#pmx-boardsheet');
    await pg.fill('#pmx-post', 'Can someone look at the pool gate latch this week?');
    await pg.setInputFiles('#pmx-postfile', ICON);
    await pg.click('#pmx-postgo'); await pg.waitForFunction(() => document.querySelectorAll('#pmx-msgs [data-pmx-msg]').length >= 1, null, { timeout: 15000 });
    const r = await call(pmFn, { action: 'staff-board-reply', cid: 'CUPM', propId: 'oak', text: 'Yes — Carlos will be there Wednesday at 10.' }, OFFICE); assert.ok(r.data.ok, r.raw);
    await pg.click('#pmx-boardsheet [data-thread="gen"]'); await sleep(400); await pg.click('#pmx-boardsheet [data-thread="oak"]');
    await pg.waitForFunction(() => document.querySelectorAll('#pmx-msgs [data-pmx-msg]').length >= 2, null, { timeout: 15000 });
    assert.ok(/Carlos will be there/.test(await pg.textContent('#pmx-msgs')));
    await shot('5_message_board');
    await pg.click('#pmx-boardsheet [data-pmx-close]'); await pg.waitForSelector('[data-pmx-prop="oak"]');
  });
  await t('phone: 👤 Profile & yearly budget — add a budget item and save → staff see it', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.click('#pmx-profile'); await pg.waitForSelector('#pmx-profsheet #pmx-pf-company');
    await pg.click('#pmx-pf-additem');
    const n = await pg.$$eval('[data-pf-bitem]', a => a.length); const i = n - 1;
    await pg.fill('[data-pf-bitem="' + i + '"]', 'Roof inspection — all buildings'); await pg.fill('[data-pf-bwhen="' + i + '"]', 'March'); await pg.fill('[data-pf-bamt="' + i + '"]', '2500');
    await pg.evaluate(() => { document.querySelector('#pmx-pf-budget').scrollIntoView({ block: 'start' }); });
    await shot('6_profile_budget');
    await pg.click('#pmx-pf-save'); await pg.waitForSelector('#pmx-profsheet', { state: 'detached', timeout: 15000 });
    const r = await call(pmFn, { action: 'staff-pm', cid: 'CUPM' }, OFFICE);
    assert.ok(r.data.profile.budget.some(b => /Roof inspection/.test(b.item) && b.amount === 2500), JSON.stringify(r.data.profile.budget));
  });
  await t('phone: a tap beside a half-written request keeps it; beside an empty one closes it', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.click('#pmx-work'); await pg.waitForSelector('.pmx-ov textarea');
    const beside = () => pg.evaluate(() => document.querySelector('.pmx-ov').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await pg.fill('.pmx-ov textarea', 'Gutter came down behind building 2'); await beside(); await sleep(200);
    assert.strictEqual(await pg.$eval('.pmx-ov textarea', e => e.value), 'Gutter came down behind building 2');
    await pg.click('[data-pmx-close]'); await pg.waitForSelector('.pmx-ov', { state: 'detached' });
    await pg.click('#pmx-work'); await pg.waitForSelector('.pmx-ov textarea'); await beside(); await pg.waitForSelector('.pmx-ov', { state: 'detached', timeout: 3000 });
  });
  await t('phone: the page was left open; GrayCo answers a request; she looks again → the new state shows without closing the page', async () => {
    await pg.waitForSelector('[data-pmx-req]'); await sleep(500);
    const L = store(), it = L.find(x => x.status !== 'declined' && !(x.pmx && x.pmx.type === 'emergency')); assert.ok(it);
    put('gc_portal_requests', L.map(x => x.id === it.id ? Object.assign({}, x, { status: 'declined', updatedAt: new Date().toISOString() }) : x)); try { C._reset(); } catch (e) {}
    const was = await pg.$eval('[data-pmx-reqs]', e => e.innerText);
    await pg.evaluate(() => { const o = Date.now; Date.now = () => o() + 36e5; document.dispatchEvent(new Event('visibilitychange')); });
    await pg.waitForFunction(w => { const e = document.querySelector('[data-pmx-reqs]'); return e && e.innerText !== w; }, was, { timeout: 8000 });
    put('gc_portal_requests', L); try { C._reset(); } catch (e) {}
  });
  await t('phone: the CRM 🏢 Property manager card (Customer 360) — properties, budget, requests, jobs, the board reply box; 💬 Messages lists the board', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.goto(ORIGIN + '/crmstub.html');
    await pg.waitForFunction(() => !!window._gcPropMgr);
    await pg.evaluate(() => window._gcCustomer360('CUPM'));
    await pg.waitForFunction(() => { const el = document.querySelector('[data-gcpm-card]'); return !!(el && /Oak Court Apartments/.test(el.textContent) && /Unit turn/.test(el.textContent)); }, null, { timeout: 20000 });
    const txt = await pg.textContent('[data-gcpm-card]');
    assert.ok(/Pine Ridge Villas/.test(txt) && /Roof inspection/.test(txt) && /\$2,500/.test(txt) && /Unit 310/.test(txt) && /Oak Court — Bldg 1 roof/.test(txt), txt.slice(0, 600));
    await pg.evaluate(() => document.querySelector('[data-gcpm-card]').scrollIntoView({ block: 'start' }));
    await shot('7_crm_staff_view', true);
    await pg.click('[data-gcpm-card] [data-gcpm-board="oak"]');
    await pg.waitForFunction(() => { const el = document.querySelector('[data-gcpm-sheet] [data-gcpm-msgs]'); return !!(el && /pool gate/i.test(el.textContent)); }, null, { timeout: 15000 });
    await shot('8_crm_board_reply');
    const html = await pg.evaluate(() => { window._gcPmBoardHtml(); return new Promise(r => setTimeout(() => r(window._gcPmBoardHtml()), 1500)); });
    assert.ok(/Property boards/.test(html) && /Lakeside Living Management — Oak Court Apartments/.test(html), html.slice(0, 300));
  });
  await t('no page errors', async () => { assert.deepStrictEqual(ERRS, []); });
  await browser.close(); server.close();
}
console.log((failed ? 'FAILED ' : 'OK ') + passed + '/' + (passed + failed));
process.exit(failed ? 1 : 0);
