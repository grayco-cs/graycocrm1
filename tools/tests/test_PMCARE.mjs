/* patch PMCARE tests: node tools/tests/test_PMCARE.mjs [repo] [--no-browser]   (PLAYWRIGHT_DIR, PMCARE_SHOTS)
   Owner 12/22: colors & options per apartment complex, and the 🚨 Emergency button that texts GrayCo AND the property's own
   maintenance person (a sub, or our tech). Made-up people only; the texts / e-mails are caught by the fake cloud below, never sent. */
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
const SHOTS = process.env.PMCARE_SHOTS || '/tmp/pmcare-shots';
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
const KV = {}, TABLES = { gc_portal: [], gc_portal_session: [], gc_staff: [], gc_portal_msg: [] }, FILES = {}, SENT = [], TEXTS = [], MAILS = [];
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
  if (u.hostname !== 'fake-propmgr.supabase.co') { SENT.push(u.hostname); const raw = String(o.body || ''); if (/twilio/.test(u.hostname)) { const p = new URLSearchParams(raw); TEXTS.push({ to: String(p.get('To')).slice(-10), body: p.get('Body') || '', call: /Calls/.test(u.pathname), raw }); return res(201, { sid: 'SM1' }); } if (/resend/.test(u.hostname)) { try { const m = JSON.parse(raw); MAILS.push({ to: [].concat(m.to).join(','), subject: m.subject, html: String(m.html || '') }); } catch (e) {} } return res(200, { id: 'x' }); }   /* mail / text / push providers: recorded, never reached */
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
['CUST_QUIET_OFF', 'PORTAL_MAIL_OFF', 'PORTAL_AUTO_EMAIL', 'URL', 'DEPLOY_PRIME_URL', 'ANTHROPIC_API_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);

process.env.TWILIO_ACCOUNT_SID = 'ACtest'; process.env.TWILIO_AUTH_TOKEN = 'test_only'; process.env.TWILIO_FROM = '+19015550999'; process.env.OWNER_EMAILS = 'ada.test@grayco-cs.com';
/* ═════════ the people, the jobs ═════════ */
const USERS = [{ name: 'Steven Park', email: 'steven.test@grayco-cs.com', role: 'Project Manager', active: true, phone: '901-555-0100' },
  { name: 'Olive Office', email: 'olive.test@grayco-cs.com', role: 'Office', active: true },
  { name: 'Ada Admin', email: 'ada.test@grayco-cs.com', role: 'Admin', active: true, phone: '901-555-0111' }, { name: 'Marcus Tech', email: 'marcus.test@grayco-cs.com', role: 'Maintenance Technician', active: true, phone: '901-555-0122' }, { name: 'Nora Nophone', email: 'nora.test@grayco-cs.com', role: 'Carpenter', active: true },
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
const SUBS = () => [{ id: 'S1', name: 'Ridgeway Roofing', contact: 'Rory Lane', phone: '901-555-0300', email: 'rory@ridgeway.test', trades: ['Roofing'] },
  { id: 'S2', name: 'Coolbreeze Air', contact: 'Cal Breeze', phone: '901-555-0301', email: 'cal@coolbreeze.test', trades: ['HVAC'] },
  { id: 'S3', name: 'Frostline Mechanical', contact: 'Fay Frost', phone: '901-555-0302', email: 'fay@frostline.test', trades: ['HVAC'], license: 'TN-CMC-000001', licenseNumbers: { TN: 'TN-CMC-000001' }, licenseExp: '2028-01-01', files: [{ kind: 'license', type: 'license', trade: 'HVAC', state: 'TN', name: 'hvac-license.pdf', exp: '2028-01-01', number: 'TN-CMC-000001' }] },
  { id: 'S4', name: 'Tubería Rápida', contact: 'Teo Ruiz', phone: '901-555-0303', email: 'teo@tuberia.test', trades: ['Plumbing'], lang: 'es' }];
function world(){
  for (const k of Object.keys(KV)) delete KV[k];
  put('users', USERS); put('customers', CUSTOMERS); put('projects', PROJECTS);
  put('subs', SUBS());
  put('gc_automation_pause', { on: true, at: '2026-12-01T00:00:00Z' });   /* data-entry mode ON, as it is live until Jan 1 */ put('gc_lead_inbox', []);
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
const FORBIDDEN = [/ridgeway/i, /frostline|coolbreeze|tuber/i, /marcus/i, /"maint/, /901-?555-?03/, /rory/i, /8765/, /31111/, /internal note/i, /margin/i, /bidAmt/i, /\bcost/i, /sb:crm-files/, /steven\.test@/i, /olive\.test@/i, /byEmail/, /"rk"/, /updatedBy/];
const PROFILE = { company: 'Lakeside Living Management', name: 'Lena Lake', title: 'Regional manager', phone: '901-555-0177', email: 'lena@lakeside.test', contactPref: 'portal',
  billing: { name: 'Accounts Payable', email: 'ap@lakeside.test', poRequired: true, poNote: 'PO from the regional office' },
  properties: [{ id: 'oak', name: 'Oak Court Apartments', addresses: ['100 Oak Court Dr, Memphis TN', '110 Oak Court Dr, Memphis TN'], units: 96 },
    { id: 'pine', name: 'Pine Ridge Villas', addresses: ['500 Pine Ridge Rd, Bartlett TN', '520 Pine Ridge Rd, Bartlett TN'], units: 140 }],
  budget: [{ item: 'Exterior paint — Bldg 3', propId: 'oak', when: 'Q2', amount: '18,500', status: 'planned' }, { item: 'Parking lot sealing', propId: 'pine', when: 'June', amount: 9200, status: 'planned' }] };


const HOSTFN = require(FNDIR + '/pm-emerg.js'), PC = require(FNDIR + '/_lib/pmcare.js'), EL = require(FNDIR + '/_lib/emergladder.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = async (method, o) => { const r = await HOSTFN.handler({ httpMethod: method, headers: { origin: 'https://crm.grayco-cs.com', 'x-forwarded-for': '10.9.' + (++ipn % 250) + '.1' }, queryStringParameters: method === 'GET' ? o : {}, body: method === 'POST' ? new URLSearchParams(o).toString() : '' }); return { status: r.statusCode, html: String(r.body) }; };
const mark = () => ({ t: TEXTS.length, m: MAILS.length }), since = k => ({ texts: TEXTS.slice(k.t).filter(x => !x.call), mails: MAILS.slice(k.m) });
const EMERG = (o, pm) => Object.assign({ action: 'project', property: 'pm:oak', workType: 'commaint', text: 'Water pouring through the ceiling into 3 units. Call Lena Lake at 901-555-0177, Oak Court Apartments', urgency: 'emergency', contact: 'call', name: 'Lena Lake', pm: Object.assign({ type: 'emergency', trade: 'water', building: '2', unit: '214', phone: '901-555-0177', access: 'Key at the leasing office' }, pm || {}) }, o || {});
const leadOf = id => (get('gc_lead_inbox') || []).find(x => x.leadExtra && x.leadExtra.portalRequest === id);
const rowOf = id => (get('gc_pm_emerg') || []).find(x => x.id === id);
const tokOf = id => rowOf(id).tok;
/* who the customer is: never in anything a sub gets */
const NAMES = [/lena/i, /lakeside/i, /oak court apartments/i, /555-?0177/, /@lakeside/i];
const clean = (x, what) => NAMES.forEach(re => assert.ok(!re.test(x), what + ' names the customer ' + re + ': ' + x));

console.log('NODE');
await t('🎨 colors: each complex keeps its own; a custom line and a photo; the other complex stays empty', async () => {
  let r = await P(pmFn, { action: 'profile-save', profile: PROFILE }, PMH); assert.strictEqual(r.status, 200, r.raw);
  r = await P(pmFn, { action: 'specs-save', propId: 'oak', specs: [{ id: 'roof', value: 'GAF Timberline, Weathered Wood' }, { id: 'int_wall', value: 'SW 7029 Agreeable Gray, eggshell' }, { id: 'c1', label: 'Mailbox color', value: 'Black' }, { id: 'carpet', value: '' }] }, PMH);
  assert.strictEqual(r.status, 200, r.raw); assert.deepStrictEqual(r.data.specs.map(x => x.id), ['roof', 'int_wall', 'c1']);
  r = await P(pmFn, { action: 'spec-photo', propId: 'oak', id: 'ext_door', file: { data: PNG(1), name: 'can.png' } }, PMH); assert.strictEqual(r.status, 200, r.raw); assert.ok(/^https:/.test(r.data.specs.find(x => x.id === 'ext_door').photo));
  await P(pmFn, { action: 'specs-save', propId: 'pine', specs: [{ id: 'roof', value: 'Tamko Heritage, Rustic Black' }] }, PMH);
  const h = await P(pmFn, { action: 'home' }, PMH), by = {}; h.data.profile.properties.forEach(p => { by[p.id] = p.specs; });
  assert.ok(/Weathered Wood/.test(JSON.stringify(by.oak)) && !/Weathered Wood/.test(JSON.stringify(by.pine)) && /Rustic Black/.test(JSON.stringify(by.pine)));
  assert.ok(h.data.specRows.roof && h.data.trades.length >= 9 && h.data.trades.filter(x => x.asap).map(x => x.id).sort().join() === 'fire,tarp,tree,water');
});
await t('🎨 an old page left open that saves the profile never wipes the colors; another customer cannot touch them', async () => {
  let r = await P(pmFn, { action: 'profile-save', profile: PROFILE }, PMH); assert.strictEqual(r.status, 200, r.raw);
  const p = get('gc_pm_profiles')[0].properties.find(x => x.id === 'oak'); assert.strictEqual(p.specs.length, 4); assert.ok(p.specs.find(x => x.id === 'ext_door').photo.ref);
  r = await P(pmFn, { action: 'specs-save', propId: 'oak', specs: [{ id: 'roof', value: 'Hijack' }] }, BH); assert.deepStrictEqual(r.data, { ok: true, pm: false });
  r = await P(pmFn, { action: 'specs-save', propId: 'nope', specs: [] }, PMH); assert.strictEqual(r.status, 404);
  r = await P(pmFn, { action: 'specs-save', propId: 'oak', specs: [{ id: 'roof', value: 'x' }], preview: true }, PMH); assert.strictEqual(r.status, 403);
});
await t('🎨 an ordinary request is a lead and carries the complex\'s colors by itself; no emergency goes out', async () => {
  const k = mark(), r = await P(reqFn, { action: 'project', property: 'pm:oak', workType: 'commaint', text: 'Please paint the hallway of 310', urgency: 'emergency', contact: 'portal', name: 'Lena Lake', pm: { type: 'work', unit: '310', need: 'paint' } }, PMH);
  assert.strictEqual(r.status, 200, r.raw); const l = leadOf(r.data.request.id);
  assert.ok(l && /Agreeable Gray/.test(l.leadExtra.pmSpecs) && /Weathered Wood/.test(JSON.stringify(l.notes)), JSON.stringify(l || {}).slice(0, 400));
  assert.ok(!l.emergPortal && !rowOf(r.data.request.id) && !(get(EL.KEY) || {})[l.id], 'the word "emergency" on the ordinary form never starts the chain'); assert.ok(since(k).texts.every(x => x.to === '9015550111'), 'only the admin\'s usual new-lead alert, as before: ' + JSON.stringify(since(k).texts));
});
await t('📥 owner 12/22: a request from ANY customer portal texts the owners a lead at once (it was filed as a bid invite: no text) — work, turn, service call, a homeowner', async () => {
  const adm = k => since(k).texts.filter(x => /5550111$/.test(x.to)).map(x => x.body);
  let k = mark(), r = await P(reqFn, { action: 'project', property: 'pm:pine', workType: 'roofing', text: 'Need a quote for the clubhouse roof', urgency: 'normal', contact: 'call', name: 'Lena Lake', pm: { type: 'work', unit: '204 & 206', need: 'roof' } }, PMH);
  assert.strictEqual(r.status, 200, r.raw); let b = adm(k); assert.strictEqual(b.length, 1, JSON.stringify(since(k))); assert.ok(/portal work request/.test(b[0]) && /Pine Ridge/.test(b[0]) && /Units 204 & 206/.test(b[0]) && /clubhouse roof/.test(b[0]) && !/EMERGENCY|BID INVITE/.test(b[0]), b[0]);
  k = mark(); r = await P(reqFn, { action: 'project', property: 'pm:oak', text: '', name: 'Lena Lake', pm: { type: 'emergency', trade: 'doors', when: 'week', phone: '9015550199', text: 'Front door will not lock', unit: 'Apt 4B' } }, PMH);
  assert.strictEqual(r.status, 200, r.raw); b = adm(k); assert.ok(b.length === 1 && /portal service call/.test(b[0]) && /Unit 4B/.test(b[0]) && !/EMERGENCY/.test(b[0]), JSON.stringify(since(k).texts));
  k = mark(); r = await P(reqFn, { action: 'project', property: 'pm:oak', text: '', name: 'Lena Lake', pm: { type: 'turn', unit: '12-B', checklist: ['paint'] } }, PMH); assert.strictEqual(r.status, 200, r.raw); b = adm(k); assert.ok(b.length === 1 && /unit turn/i.test(b[0]), JSON.stringify(b));
  k = mark(); r = await P(reqFn, { action: 'project', property: 'j:PJB', workType: 'roofing', text: 'I want a new roof on my garage', urgency: 'normal', contact: 'call', name: 'Bob' }, BH); assert.strictEqual(r.status, 200, r.raw); b = adm(k); assert.ok(b.length === 1 && /garage/.test(b[0]), JSON.stringify(since(k).texts));
  assert.ok(since(k).texts.every(x => !/5550100$/.test(x.to)), 'the PM is not texted: a lead is given by an admin / the office');
});
await t('🏘 owner 12/22: many buildings and unit numbers — a range, a list, "Bldg 2:", unit lists; the job lands under its property and the lead gets the building\'s own address', async () => {
  const keep = JSON.parse(JSON.stringify(get('gc_pm_profiles')[0])), pf = JSON.parse(JSON.stringify(keep));
  pf.properties.find(x => x.id === 'oak').addresses = ['Bldg 1: 100 Oak Court Dr, Memphis TN', '110-140 Oak Court Dr, Memphis TN', '200, 204 & 208 Oak Court Dr'].concat(Array.from({ length: 60 }, (_, i) => (900 + i) + ' Far Oak Ln')); pf.properties.find(x => x.id === 'oak').unitList = '101-124, A1-A12, Clubhouse';
  let r = await P(pmFn, { action: 'profile-save', profile: pf }, PMH); assert.strictEqual(r.status, 200, r.raw); const o = get('gc_pm_profiles')[0].properties.find(x => x.id === 'oak'); assert.strictEqual(o.addresses.length, 63); assert.strictEqual(o.unitList, '101-124, A1-A12, Clubhouse');
  r = await P(pmFn, { action: 'home' }, PMH); assert.strictEqual(r.data.jobs.find(j => j.id === 'J2').propId, 'oak', 'J2 is at 110 Oak Court Dr, inside the range'); assert.ok(!r.data.reqProps.some(p => /^j:J[12]$/.test(p.id)), JSON.stringify(r.data.reqProps));
  const send = async (building, unit) => { const q = await P(reqFn, { action: 'project', property: 'pm:oak', text: 'Please fix the hallway light ' + building, name: 'Lena Lake', pm: { type: 'work', need: 'paint', building, unit } }, PMH); assert.strictEqual(q.status, 200, q.raw); return leadOf(q.data.request.id); };
  assert.ok(/^120 Oak Court Dr/.test((await send('120', '#12')).leadExtra.address || (await send('Building 120', '12')).address), 'a number in the range'); 
  const l = await send('Bldg 9', 'PH-2'); assert.ok(l && /Building 9/.test(JSON.stringify(l.notes)) && /Unit PH-2/.test(JSON.stringify(l.notes)), 'a building we do not know is kept as typed');
  await P(pmFn, { action: 'profile-save', profile: keep }, PMH);
});
await t('👁 owner 12/22: staff see the property manager\'s real portal, read only; an APM / superintendent does not', async () => {
  let r = await call(acc, { action: 's-cust-preview', customerId: 'CUPM' }, OFFICE); assert.strictEqual(r.status, 200, r.raw); const pv = { 'x-portal-session': /#cp=([\w-]+)/.exec(r.data.url)[1] };
  r = await call(acc, { action: 'c-jobs' }, pv); assert.ok(r.data.pm === true && r.data.jobs.length === 4, r.raw); r = await call(pmFn, { action: 'home' }, pv); assert.ok(r.data.ok && r.data.profile.properties.length >= 2, r.raw.slice(0, 200));
  const n = store().length; for (const [f, b] of [[pmFn, { action: 'profile-save', profile: {} }], [pmFn, { action: 'board-post', propId: 'gen', text: 'hi' }], [reqFn, { action: 'project', property: 'pm:oak', text: 'should not send', pm: { type: 'work', need: 'paint' } }]]) { const q = await call(f, b, pv); assert.strictEqual(q.status, 403, q.raw); } assert.strictEqual(store().length, n);
  r = await call(acc, { action: 's-cust-preview', customerId: 'CUPM' }, SUPER); assert.strictEqual(r.status, 403); r = await call(acc, { action: 's-cust-preview', customerId: 'CUPM' }, { authorization: 'Bearer good-pm' }); assert.strictEqual(r.status, 200, 'their own jobs: ' + r.raw);
});
await t('🧰 contacts: a PM sets them; HVAC with no license, a person with no cell, a superintendent and an unknown sub are refused', async () => {
  const o = await call(pmFn, { action: 'staff-maint-options', cid: 'CUPM' }, OFFICE); assert.ok(o.data.subs.length === 4 && o.data.staff.some(x => x.id === 'marcus.test@grayco-cs.com'), o.raw);
  const sv = (picks, hd, propId) => call(pmFn, { action: 'staff-maint-save', cid: 'CUPM', propId: propId || '*', picks }, hd || { authorization: 'Bearer good-pm' });
  let r = await sv({ hvac: 'sub:S2' }); assert.strictEqual(r.status, 400); assert.ok(/No license on file/.test(r.data.error), r.raw);
  r = await sv({ plumbing: 'staff:nora.test@grayco-cs.com' }); assert.strictEqual(r.status, 400); assert.ok(/no cell/.test(r.data.error));
  r = await sv({ hvac: 'sub:NOPE' }); assert.strictEqual(r.status, 400);
  r = await sv({ roof: 'sub:S1' }, SUPER); assert.strictEqual(r.status, 403);
  r = await sv({ hvac: 'sub:S3', water: 'sub:S3', roof: 'sub:S1', plumbing: 'sub:S4' }); assert.strictEqual(r.status, 200, r.raw);
  r = await sv({ plumbing: 'staff:marcus.test@grayco-cs.com' }, null, 'pine'); assert.strictEqual(r.status, 200, r.raw);
  await P(pmFn, { action: 'profile-save', profile: PROFILE }, PMH); assert.ok(get('gc_pm_profiles')[0].maint['*'].hvac.id === 'S3', 'the manager saving their profile never clears the contacts');
  const c = await call(pmFn, { action: 'staff-pm', cid: 'CUPM' }, OFFICE); assert.strictEqual(c.data.maintNames['sub:S3'], 'Frostline Mechanical'); assert.strictEqual(c.data.mayMaint, true);
});
let hv = '';
await t('🚨 water emergency at 11 PM: a lead, GrayCo\'s emergency text, and the sub set for it is texted + e-mailed — with no customer name', async () => {
  const save = NOW; NOW = Date.parse('2026-12-22T05:00:00Z'); const k = mark();
  const r = await P(reqFn, EMERG(), PMH); assert.strictEqual(r.status, 200, r.raw); hv = r.data.request.id; await wait(50);
  assert.ok(/GrayCo has been alerted/.test(r.data.say));
  const l = leadOf(hv); assert.ok(l && l.emergency === true && l.emergPortal && /EMERGENCY/.test(l.title), JSON.stringify(l || {}).slice(0, 500));
  const s = since(k), sub = s.texts.filter(x => x.to === '9015550302'), us = s.texts.filter(x => x.to === '9015550111');
  assert.strictEqual(sub.length, 1, JSON.stringify(s.texts)); assert.ok(/EMERGENCY — Water damage or big leak at 100 Oak Court Dr/.test(sub[0].body) && /Unit 214/.test(sub[0].body) && /pm-emerg\?t=[0-9a-f]{48}/.test(sub[0].body) && /Water pouring/.test(sub[0].body), sub[0].body); clean(sub[0].body, 'the text');
  assert.strictEqual(us.length, 1, 'one emergency = one text to the admin: ' + JSON.stringify(us));
  assert.ok(us.some(x => /EMERGENCY/.test(x.body)), 'the admin is texted: ' + JSON.stringify(s.texts));
  const m = s.mails.filter(x => /fay@frostline/.test(x.to)); assert.strictEqual(m.length, 1, JSON.stringify(s.mails.map(x => x.to + ' ' + x.subject))); clean(m[0].subject + m[0].html, 'the e-mail'); assert.ok(/Key at the leasing office/.test(m[0].html));
  assert.ok(!s.texts.some(x => ['9015550300', '9015550301', '9015550303'].includes(x.to)), 'no other sub');
  if (process.env.SHOWTEXTS) console.log(s.texts.map(x => x.to + ' | ' + x.body).join('\n---\n'));
  assert.ok(s.texts.every(x => x.to !== '9015550177'), 'the customer is not texted');
  assert.ok(/text \+ e-mail sent to Frostline/.test(JSON.stringify(leadOf(hv).notes)), JSON.stringify(leadOf(hv).notes)); NOW = save;
});
await t('🚨 tapped twice → one emergency, one text', async () => {
  const save = NOW; NOW = Date.parse('2026-12-22T05:01:00Z'); const k = mark(), r = await P(reqFn, EMERG(), PMH); assert.strictEqual(r.data.request.id, hv); assert.strictEqual(r.data.repeat, true); assert.strictEqual(since(k).texts.length, 0); NOW = save;
});
await t('the sub\'s page: opening it changes nothing; no customer name; ✅ On my way stops our chain, the manager sees only "help is on the way"', async () => {
  const save = NOW; NOW = Date.parse('2026-12-22T05:02:00Z'); const tk = tokOf(hv);
  let g = await page('GET', { t: tk }); assert.strictEqual(g.status, 200); assert.ok(/100 Oak Court Dr/.test(g.html) && /On my way/.test(g.html)); clean(g.html, 'the page'); assert.strictEqual(rowOf(hv).answer, null);
  assert.strictEqual((await page('GET', { t: 'a'.repeat(48) })).status, 404); assert.strictEqual((await page('POST', { t: 'a'.repeat(48), a: 'going' })).status, 404);
  let h = await P(pmFn, { action: 'home' }, PMH); assert.strictEqual(h.data.requests.find(x => x.id === hv).emState, 'alerted');
  g = await page('POST', { t: tk, a: 'going' }); assert.strictEqual(g.status, 200, g.html.slice(-400)); assert.ok(/knows you are on the way/.test(g.html));
  h = await P(pmFn, { action: 'home' }, PMH); const q = h.data.requests.find(x => x.id === hv); assert.strictEqual(q.emState, 'onway'); assert.ok(q.emergency && q.trade === 'water');
  const BI = require(FNDIR + '/bid-inbox.js')._lib; NOW += 6 * 60e3; const k = mark(); await BI.emergLadder([]); assert.strictEqual(since(k).texts.length, 0, 'nobody else is texted'); assert.ok(/on the way/.test((get(EL.KEY) || {})[leadOf(hv).id].endWhy));
  const c = await call(pmFn, { action: 'staff-pm', cid: 'CUPM' }, OFFICE); const cr = c.data.care.find(x => x.id === hv); assert.ok(cr.answer === 'going' && cr.to === 'Frostline Mechanical'); NOW = save;
});
await t('then "I can\'t go" → GrayCo\'s emergency texts start again and the lead says so', async () => {
  const save = NOW; NOW = Date.parse('2026-12-22T05:15:00Z'); const k = mark(); await page('POST', { t: tokOf(hv), a: 'cant' });
  assert.ok(since(k).texts.some(x => x.to === '9015550111' && /EMERGENCY/.test(x.body)), JSON.stringify(since(k).texts)); assert.ok(/cannot go/.test(JSON.stringify(leadOf(hv).notes)));
  const h = await P(pmFn, { action: 'home' }, PMH); assert.strictEqual(h.data.requests.find(x => x.id === hv).emState, 'alerted'); NOW = save;
});
await t('🚨 our own maintenance tech: text + e-mail with the person to call (this complex\'s own pick beats all-properties)', async () => {
  const k = mark(), r = await P(reqFn, EMERG({ property: 'pm:pine', text: 'Pipe burst in the ceiling' }, { trade: 'plumbing', unit: 'C-12', building: 'C' }), PMH); assert.strictEqual(r.status, 200, r.raw);
  const s = since(k); assert.ok(s.texts.some(x => x.to === '9015550122' && /EMERGENCY — Plumbing at 500 Pine Ridge/.test(x.body)), JSON.stringify(s.texts)); assert.ok(!s.texts.some(x => x.to === '9015550303'), 'not the all-properties plumber'); assert.ok(s.mails.some(x => /marcus/.test(x.to)));
  const g = await page('GET', { t: tokOf(r.data.request.id) }); assert.ok(/Lena Lake/.test(g.html) && /9015550177/.test(g.html), 'our tech gets the person to call');
});
await t('🚨 a Spanish-speaking plumber gets Spanish; an emergency with nothing typed still goes', async () => {
  const k = mark(), r = await P(reqFn, EMERG({ text: '' }, { trade: 'plumbing', unit: '7' }), PMH); assert.strictEqual(r.status, 200, r.raw);
  const x = since(k).texts.find(y => y.to === '9015550303'); assert.ok(x && /SERVICIO \(24-48 horas\) — Plomería/.test(x.body), JSON.stringify(since(k).texts)); clean(x.body, 'the text');
});
await t('⏱ no heat at 11 PM (owner 12/22): NO emergency text to GrayCo; the HVAC sub is e-mailed now and texted at 7 AM; the manager is told 24 to 48 hours', async () => {
  const save = NOW; NOW = Date.parse('2026-12-23T05:00:00Z'); const k = mark(), r = await P(reqFn, EMERG({ text: 'No heat, need a new unit, emergency' }, { trade: 'hvac', unit: '410' }), PMH); await wait(50); assert.strictEqual(r.status, 200, r.raw);
  const s = since(k), l = leadOf(r.data.request.id); assert.deepStrictEqual(s.texts.map(x => x.to + ' ' + x.body), [], 'nobody is texted at night'); assert.ok(s.mails.some(x => /fay@frostline/.test(x.to) && /24 to 48/.test(x.subject + x.html)), JSON.stringify(s.mails.map(x => x.subject)));
  assert.ok(l && !l.emergPortal && !l.emergency && !(get(EL.KEY) || {})[l.id], 'no emergency chain'); assert.ok(/24 to 48 hours/.test(r.data.say) && r.data.asap === false, r.data.say); assert.strictEqual(EL.canStartEmergency(l), false);
  const h = await P(pmFn, { action: 'home' }, PMH); assert.strictEqual(h.data.requests.find(x => x.id === r.data.request.id).emState, 'urgent'); NOW = save;
});
await t('🚨 their words win: "Plumbing" + water coming through the ceiling at 11 PM is a real emergency', async () => {
  const save = NOW; NOW = Date.parse('2026-12-23T05:20:00Z'); const k = mark(), r = await P(reqFn, EMERG({ text: 'Huge leak, water coming through the ceiling' }, { trade: 'plumbing', unit: '411' }), PMH); await wait(50); assert.strictEqual(r.data.asap, true, r.raw); assert.ok(since(k).texts.some(x => x.to === '9015550111' && /EMERGENCY/.test(x.body)), JSON.stringify(since(k).texts)); NOW = save;
});
await t('⏱ nobody set (electrical) → a lead, staff see "Nobody set", no emergency text', async () => {
  const k = mark(), r = await P(reqFn, EMERG({ text: 'Sparks from the panel' }, { trade: 'electrical' }), PMH); assert.strictEqual(r.status, 200, r.raw);
  const s = since(k); assert.ok(!s.texts.some(x => /EMERGENCY/.test(x.body)), JSON.stringify(s.texts)); assert.ok(!s.texts.some(x => /^90155503/.test(x.to))); assert.ok(/nobody is set for Electrical/.test(rowOf(r.data.request.id).why) && /call someone/.test(JSON.stringify(leadOf(r.data.request.id).notes)));
});
await t('🚨 a sub who texted STOP is never texted: the e-mail still goes and staff are told', async () => {
  const MC = require(FNDIR + '/missed-call.js'), SA = require(FNDIR + '/_lib/smsalert.js'), was = SA._D.optouts; SA._D.optouts = async () => ({ '9015550300': true }); void MC;
  const k = mark(), r = await P(reqFn, EMERG({ text: 'Roof leaking into 3 units' }, { trade: 'roof', unit: '301' }), PMH); SA._D.optouts = was; assert.strictEqual(r.status, 200, r.raw);
  const s = since(k); assert.ok(!s.texts.some(x => x.to === '9015550300')); assert.ok(s.mails.some(x => /rory/.test(x.to))); assert.ok(/STOP/.test(JSON.stringify(leadOf(r.data.request.id).notes)));
});
await t('🚨 needs a type and a phone; the 10-a-day limit never blocks one; another customer / a preview cannot send one', async () => {
  assert.strictEqual((await P(reqFn, EMERG({}, { trade: 'nope' }), PMH)).data.field, 'trade'); assert.strictEqual((await P(reqFn, EMERG({}, { phone: '12' }), PMH)).data.field, 'phone');
  let limited = false; for (let i = 0; i < 12; i++) { const r = await P(reqFn, { action: 'project', property: 'pm:oak', workType: 'commaint', text: 'Small thing number ' + i, urgency: 'normal', contact: 'portal', name: 'Lena Lake', pm: { type: 'work', unit: 'z' + i, need: 'repair' } }, PMH); if (r.status === 429) limited = true; }
  assert.ok(limited, 'ordinary requests are limited'); const r = await P(reqFn, EMERG({ text: 'Water everywhere' }, { trade: 'water', unit: '99' }), PMH); assert.strictEqual(r.status, 200, r.raw);
  const n = (get('gc_pm_emerg') || []).length, b = await P(reqFn, EMERG({}, { unit: '55' }), BH); assert.strictEqual(b.status, 400); await P(reqFn, EMERG({ preview: true }, { unit: '56' }), PMH); assert.strictEqual((get('gc_pm_emerg') || []).length, n);
});
/* ═══ patch PMPLANS (owner 12/22): their plan is on their portal ═══ */
const REF = n => 'sb:crm-files/' + sha('plan' + n) + '.pdf';
await t('📋 a plan staff add on the customer or on one of their jobs is on their portal; money, sub and internal papers never are; GrayCo Care offers are off', async () => {
  const jobs = get('projects').filter(p => /oak court/i.test(p.address || '')), j = jobs[0], bj = get('projects').find(p => !/oak court|pine ridge/i.test(p.address || '')), D0 = get('projectDocs') || [];
  const doc = (id, name, o) => Object.assign({ id, pid: j.id, name, cat: 'Other', type: 'application/pdf', ref: REF(id), by: 'Olive Office', uploadedAt: '2026-12-22T15:00:00Z', source: 'post-job-files', portalShare: false }, o || {});
  put('projectDocs', D0.concat([doc('PL1', 'Oak Court 2027 Maintenance Plan.pdf'), doc('PL2', 'Gutter cleaning map.pdf'), doc('NO1', 'Rooftop Pros sub quote.pdf'), doc('NO2', 'Invoice 1044.pdf', { cat: 'Invoices' }), doc('NO3', 'Subcontract agreement.pdf'), doc('NO4', 'Payroll week 3.pdf'), doc('NO5', 'Roof material receipt.pdf', { cat: 'Receipts' }), doc('NO6', 'Old notes.pdf', { uploadedAt: '2026-11-02T15:00:00Z' }), doc('NO7', 'Internal plan.pdf', { internal: true }), doc('NO8', 'Other job plan maintenance plan.pdf', { pid: bj ? bj.id : 'x' })]));
  try { C._reset(); } catch (e) {}
  const add = (o, hd, cid) => call(pmFn, { action: 'staff-docs-add', cid: cid || 'CUPM', files: [Object.assign({ name: 'Pine Ridge maintenance plan.pdf', ref: REF('A'), propId: 'pine', type: 'application/pdf' }, o || {})] }, hd || OFFICE);
  let r = await add(); assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.saved, 1); r = await add(); assert.strictEqual(r.data.duplicates, 1); assert.strictEqual(r.data.saved, 0);
  assert.strictEqual((await add({}, SUPER)).status, 403); assert.strictEqual((await add({ ref: '../../etc' })).status, 400);
  let h = await P(pmFn, { action: 'home' }, PMH), n = h.data.plans.map(x => x.name); assert.deepStrictEqual(n.slice().sort(), ['Gutter cleaning map.pdf', 'Oak Court 2027 Maintenance Plan.pdf', 'Pine Ridge maintenance plan.pdf'], JSON.stringify(n));
  assert.strictEqual(h.data.plans.find(x => /Oak Court/.test(x.name)).propId, 'oak'); assert.ok(h.data.plans.every(x => /^https:/.test(x.url)));
  const c = await call(pmFn, { action: 'staff-pm', cid: 'CUPM' }, OFFICE), own = c.data.plans.find(x => /^CD-/.test(x.id)); await call(pmFn, { action: 'staff-doc-set', cid: 'CUPM', id: own.id, portal: false }, OFFICE);
  h = await P(pmFn, { action: 'home' }, PMH); assert.ok(!h.data.plans.some(x => /Pine Ridge/.test(x.name)), 'hidden'); await call(pmFn, { action: 'staff-doc-set', cid: 'CUPM', id: own.id, portal: true }, OFFICE);
  const other = await P(pmFn, { action: 'home' }, BH); assert.ok(!other.data.plans, 'a homeowner gets no list');
});
await t('the portal never got a sub\'s or our tech\'s name, a contact list, or a file path', async () => { const j = ALL.join('\n'); FORBIDDEN.forEach(re => assert.ok(!re.test(j), 'leaked ' + re + ': ' + (j.match(re) || [])[0])); });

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
        rs.writeHead(out.statusCode || 200, { 'Content-Type': (out.headers || {})['Content-Type'] || 'application/json' }); return rs.end(typeof out.body === 'string' ? out.body : JSON.stringify(out.body || {}));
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
  await ctx.route(/fake-propmgr\.supabase\.co/, rt => rt.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(ICON) }));
  const pg = await ctx.newPage();
  pg.on('pageerror', e => ERRS.push(e.message));
  if (process.argv.includes('--crawl')) {   /* every button of the property manager portal, phone and desktop (crawl_lib.mjs) */
    const CR = await import('./crawl_lib.mjs'), runs = []; await ctx.close();
    for (const kind of (process.env.CRAWL_KIND ? [process.env.CRAWL_KIND] : ['phone', 'desktop'])) {
      await call(pmFn, { action: 'staff-docs-add', cid: 'CUPM', files: [{ name: 'Oak Court 2027 maintenance plan.pdf', ref: 'sb:crm-files/' + sha('cr') + '.pdf', propId: 'oak' }] }, OFFICE);
      const rows = await CR.crawl({ site: 'pmportal', kind, user: 'pm', label: 'the property manager portal', startName: 'Home', isLocal: u => u.host.split(':')[0] === HOST || /fake-propmgr/.test(u.host), isPortalPage: u => u.host.split(':')[0] === HOST, isAway: hr => { try { return new URL(hr).host.split(':')[0] !== HOST; } catch (e) { return false; } },
        signedOut: async p => !!(await p.waitForSelector('#siEmail, #siLogin, #signinBox', { timeout: 15000 }).catch(() => null)), skip: [], okError: (n, c) => (/sign ?out|salir/i.test(c.label) && n.st === 404) || (n.action === 'c-team' && n.st === 403),   /* the team card is simply not shown to a shared link */
        newContext: async k => { const x = await browser.newContext(CR.DEVICE[k]); await x.addInitScript(s => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); localStorage.setItem('gc_lang', 'en'); localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_portal_pwset', '1'); } catch (e) {} }, SESS_PM); await x.route(/fake-propmgr\.supabase\.co/, rt => rt.fulfill({ status: 200, contentType: /\.pdf/.test(rt.request().url()) ? 'application/pdf' : 'image/png', body: /\.pdf/.test(rt.request().url()) ? CR.pdfOf('plan') : fs.readFileSync(ICON) })); await x.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' })); return x; },
        start: async p => { await p.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }).catch(() => {}); return !!(await p.waitForSelector('#pmx-emerg', { timeout: 45000 }).catch(() => null)); } });
      runs.push({ user: 'pm', label: 'property manager portal', kind, rows });
    }
    const bad = CR.report('pmportal', runs); await browser.close(); server.close(); process.exit(bad ? 1 : 0);
  }
  const shot = async (name, full) => { await sleep(350); const f = SHOTS + '/' + name + '.png'; await pg.screenshot({ path: f, fullPage: !!full }); return f; };
  await t('phone: 🎨 Colors & options — fill in one complex, a photo, one more line; the card shows it', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.goto(ORIGIN + '/'); await pg.waitForSelector('#pmx-emerg', { timeout: 25000 });
    await pg.click('[data-pmx-open="oak"]'); await pg.click('[data-pmx-colors="oak"]'); await pg.waitForSelector('#pmx-colsheet [data-spec="roof"]');
    await pg.fill('[data-spec="roof"]', 'GAF Timberline, Weathered Wood'); await pg.fill('[data-spec="ext_body"]', 'SW 7036 Accessible Beige'); await pg.fill('[data-spec="int_wall"]', 'SW 7029 Agreeable Gray, eggshell'); await pg.fill('[data-spec="ext_door"]', 'SW 6258 Tricorn Black');
    await pg.setInputFiles('[data-spec-photo="roof"]', ICON); await pg.click('#pmx-col-add'); await pg.fill('[data-spec-name]', 'Mailbox color'); await pg.fill('[data-spec-row]:last-child [data-spec]', 'Black');
    await pg.click('[data-col-prop="pine"]'); assert.ok(/not saved/.test(await pg.textContent('#pmx-colsheet .pmx-err'))); assert.strictEqual(await pg.inputValue('[data-spec="roof"]'), 'GAF Timberline, Weathered Wood');
    await pg.click('#pmx-col-save'); await pg.waitForFunction(() => /Saved/.test(document.getElementById('pmx-col-save').textContent), null, { timeout: 15000 });
    await pg.evaluate(() => { document.querySelector('#pmx-colsheet .pmx-err').textContent = ''; const x = document.querySelector('[data-spec="roof"]'); x.blur(); document.querySelector('[data-col-prop]').scrollIntoView({ block: 'start' }); }); await shot('2_colors');
    const o = get('gc_pm_profiles')[0].properties.find(x => x.id === 'oak'); assert.strictEqual(o.specs.length, 5); assert.ok(o.specs.find(x => x.id === 'roof').photo);
    await pg.click('[data-col-prop="pine"]'); assert.strictEqual(await pg.inputValue('[data-spec="roof"]'), '');
    await pg.click('#pmx-colsheet [data-pmx-close]'); await pg.waitForFunction(() => /Weathered Wood/.test((document.querySelector('[data-pmx-colors="oak"]') || {}).textContent || ''));
    await pg.evaluate(() => window.scrollTo(0, 0)); await shot('1_home', true); const wide = await pg.evaluate(() => document.documentElement.scrollWidth); assert.ok(wide <= 392, 'no sideways scroll: ' + wide);
  });
  await t('phone: ＋ Request work shows the colors on file; picking "Emergency" there opens the 🚨 form', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.click('#pmx-work'); await pg.waitForSelector('#pmx-reqsheet #pmx-prop'); await pg.selectOption('#pmx-prop', 'pm:oak'); assert.ok(/Agreeable Gray/.test(await pg.textContent('#pmx-onfile')));
    await pg.fill('#pmx-unit', '214'); await pg.click('#pmx-reqsheet button:has-text("Emergency")'); await pg.waitForSelector('#pmx-emsheet'); assert.strictEqual(await pg.inputValue('#pmx-em-unit'), '214'); assert.strictEqual(await pg.inputValue('#pmx-em-prop'), 'pm:oak');
    await pg.click('#pmx-emsheet [data-pmx-close]');
  });
  let id = '';
  await t('phone: 🚨 Emergency → type, property, unit, send with a photo → "GrayCo has been alerted"; the sub taps On my way → Home says help is on the way', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    const r0 = await call(pmFn, { action: 'staff-maint-save', cid: 'CUPM', propId: '*', picks: { hvac: 'sub:S3', water: 'sub:S3', roof: 'sub:S1', plumbing: 'staff:marcus.test@grayco-cs.com' } }, OFFICE); assert.strictEqual(r0.status, 200, r0.raw);
    await pg.click('#pmx-emerg'); await pg.waitForSelector('#pmx-emsheet'); await pg.click('#pmx-em-send'); assert.ok(/Tap what it is/.test(await pg.textContent('#pmx-emsheet .pmx-err')));
    assert.strictEqual(await pg.locator('#pmx-em-trades [data-trade]').count(), 4, 'only the four real emergencies'); await pg.click('[data-trade="water"]'); await pg.selectOption('#pmx-em-prop', 'pm:oak'); await pg.fill('#pmx-em-bldg', '2'); await pg.fill('#pmx-em-unit', '214'); await pg.fill('#pmx-em-text', 'Water pouring through the ceiling'); await pg.setInputFiles('#pmx-em-files', [ICON]);
    assert.ok((await pg.inputValue('#pmx-em-phone')).length >= 10); await pg.evaluate(() => document.querySelector('#pmx-emsheet').scrollTo && document.querySelector('#pmx-emsheet').scrollTo(0, 0)); await shot('3_emergency');
    await pg.click('#pmx-em-send'); await pg.waitForSelector('#pmx-em-thanks', { timeout: 20000 }); await pg.waitForFunction(() => !document.getElementById('pmx-em-done').disabled, null, { timeout: 15000 }); await shot('4_emergency_sent');
    id = store().filter(x => x.pmx && x.pmx.type === 'emergency').slice(-1)[0].id; assert.strictEqual(store().find(x => x.id === id).files.length, 1);
    await pg.click('#pmx-em-done'); await pg.waitForSelector('[data-pmx-req="' + id + '"]'); assert.ok(/GrayCo is alerted/.test(await pg.textContent('[data-pmx-req="' + id + '"]')));
    const p2 = await ctx.newPage(); await p2.goto(ORIGIN + '/.netlify/functions/pm-emerg?t=' + tokOf(id)); await sleep(300); await p2.screenshot({ path: SHOTS + '/5_sub_page.png', fullPage: true }); clean(await p2.textContent('body'), 'the page');
    await p2.click('button.go'); await p2.waitForSelector('.ok'); await p2.close();
    await pg.goto(ORIGIN + '/'); await pg.waitForFunction(i => /Help is on the way/.test((document.querySelector('[data-pmx-req="' + i + '"]') || {}).textContent || ''), id, { timeout: 25000 });
  });
  await t('phone: 🔧 Service call (owner 12/22) from one apartment — every kind, how soon; a lead, nobody at GrayCo gets an emergency text; the switch to 🚨 keeps what they typed', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.goto(ORIGIN + '/'); await pg.click('[data-pmx-open="pine"]', { timeout: 25000 }); await pg.click('[data-pmx-act="svc"]'); await pg.waitForSelector('#pmx-emsheet'); assert.ok(await pg.locator('#pmx-em-trades [data-trade]').count() >= 14); assert.strictEqual(await pg.inputValue('#pmx-em-prop'), 'pm:pine', 'this apartment is picked already'); await shot('12_service_call', true);
    await pg.fill('#pmx-em-unit', '31'); await pg.click('#pmx-em-switch'); assert.strictEqual(await pg.inputValue('#pmx-em-unit'), '31'); assert.strictEqual(await pg.locator('#pmx-em-trades [data-trade]').count(), 4); await pg.click('#pmx-em-switch');
    await pg.click('#pmx-em-send'); assert.ok(await pg.textContent('#pmx-emsheet .pmx-err')); await pg.click('[data-trade="doors"]'); await pg.click('#pmx-when [data-w="week"]'); await pg.fill('#pmx-em-text', 'Front door will not lock'); const k = mark();
    await pg.click('#pmx-em-send'); await pg.waitForSelector('#pmx-em-thanks', { timeout: 20000 }); assert.ok(/let you know when/.test(await pg.textContent('#pmx-emsheet'))); await shot('13_service_sent'); await wait(100);
    const rq = store()[store().length - 1], l = leadOf(rq.id); assert.deepStrictEqual([rq.pmx.trade, rq.pmx.when, rq.pmx.asap, rq.urgency], ['doors', 'week', false, 'soon']); assert.ok(l && !l.emergPortal && /service call: Doors/.test(JSON.stringify(l)), JSON.stringify(l).slice(0, 500)); assert.ok(!since(k).texts.some(x => /EMERGENCY/.test(x.body)));
    await pg.click('#pmx-em-done'); await pg.waitForSelector('[data-pmx-prop="pine"]'); await pg.click('#pmx-back'); await pg.waitForFunction(() => /GrayCo has it/.test((document.querySelector('[data-pmx-reqs]') || {}).textContent || ''));
  });
  await t('phone: 📋 Maintenance plan — staff add it on the CRM card (two files, one property), it is on the portal right away; Hide takes it off', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    await pg.goto(ORIGIN + '/crmstub.html'); await pg.waitForFunction(() => !!window._gcPropMgr);
    await pg.evaluate(() => { let n = 0; window._gcStoreFile = async f => ({ ref: 'sb:crm-files/' + String(++n).padStart(64, 'a') + '.pdf', name: f.name, type: 'application/pdf', size: 9 }); return window._gcCustomer360('CUPM'); });
    await pg.waitForSelector('[data-gcpm-docadd]', { timeout: 20000 }); await pg.click('[data-gcpm-docadd]'); await pg.click('[data-gcpm-docsave]'); assert.ok(/Pick at least one/.test(await pg.textContent('[data-gcpm-sheet] [data-gcpm-err]')));
    await pg.setInputFiles('[data-gcpm-docfiles]', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }); await pg.click('[data-gcpm-docsave]'); assert.ok(/Pick the property/.test(await pg.textContent('[data-gcpm-sheet] [data-gcpm-err]')), 'two properties: the right one is picked');
    await pg.selectOption('[data-gcpm-docprop]', 'oak'); await pg.setInputFiles('[data-gcpm-docfiles]', ['Oak Court 2027 maintenance plan.pdf', 'Roof inspection schedule 2027.pdf'].map(name => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }))); await shot('8_crm_add_plan');
    await pg.click('[data-gcpm-docsave]'); await pg.waitForFunction(() => document.querySelectorAll('[data-gcpm-doc]').length === 2, null, { timeout: 15000 }); await shot('9_crm_plans', true);
    await pg.goto(ORIGIN + '/'); await pg.waitForSelector('[data-pmx-open="oak"]', { timeout: 25000 }); await shot('10_portal_home_plan', true); await pg.click('[data-pmx-open="oak"]'); await pg.waitForSelector('[data-pmx-plans] a', { timeout: 25000 }); assert.strictEqual(await pg.locator('[data-pmx-prop="oak"] [data-pmx-plans] a').count(), 2, 'under Oak Court'); await shot('11_portal_apartment', true); await pg.click('#pmx-back'); await pg.click('[data-pmx-open="pine"]'); assert.strictEqual(await pg.locator('[data-pmx-plans]').count(), 0, 'not under Pine Ridge');
    await call(pmFn, { action: 'staff-docs-add', cid: 'CUPM', files: [{ name: 'Pine Ridge 2027 maintenance plan.pdf', ref: 'sb:crm-files/' + sha('pp') + '.pdf', propId: 'pine' }] }, OFFICE); await pg.goto(ORIGIN + '/'); await pg.click('[data-pmx-open="pine"]', { timeout: 25000 }); await pg.waitForSelector('[data-pmx-prop="pine"] [data-pmx-plans] a', { timeout: 25000 }); assert.strictEqual(await pg.locator('[data-pmx-prop="pine"] [data-pmx-plans] a').count(), 1);
    const id = get('gc_cust_docs').find(x => /Roof inspection/.test(x.name)).id; const r = await call(pmFn, { action: 'staff-doc-set', cid: 'CUPM', id, portal: false }, OFFICE); assert.strictEqual(r.status, 200);
    await pg.goto(ORIGIN + '/'); await pg.waitForSelector('[data-pmx-open="oak"]', { timeout: 25000 }); await shot('10_portal_home_plan', true); await pg.click('[data-pmx-open="oak"]'); await pg.waitForSelector('[data-pmx-plans] a', { timeout: 25000 }); assert.strictEqual(await pg.locator('[data-pmx-prop="oak"] [data-pmx-plans] a').count(), 1);
  });
  await t('📶 slow phone (12/22): the Home file arrives late, or fails once → still the apartments and 🚨 Emergency, never the plain job list; one job only → Home too', async () => {
    const home = async why => { await pg.waitForSelector('#pmx-emerg', { timeout: 12000 }).catch(() => { throw new Error(why + ': no Emergency button'); }); assert.ok(!(await pg.$('.jobrow[data-job]')), why + ': the plain job list'); };
    await pg.route(/portal-pm\.js/, async r => { await sleep(2500); await r.continue(); }); await pg.goto(ORIGIN + '/', { waitUntil: 'commit' }); await home('late file'); await pg.unroute(/portal-pm\.js/);
    let n = 0; await pg.route(/portal-pm\.js/, r => (++n === 1 ? r.abort() : r.continue())); await pg.goto(ORIGIN + '/'); await home('file failed once'); assert.ok(n >= 2); await pg.unroute(/portal-pm\.js/);
    await pg.route(/portal-access$/, async r => { if (!/c-jobs/.test(r.request().postData() || '')) return r.continue(); const a = await r.fetch({ url: r.request().url().replace('portal.localhost', '127.0.0.1') }), j = await a.json(); j.jobs = j.jobs.slice(0, 1); await r.fulfill({ response: a, json: j }); }); await pg.goto(ORIGIN + '/'); await home('one job'); await pg.unroute(/portal-access$/);
  });
  await t('📶 a dropped signal: opening the portal tries again by itself; Send says so and works on the next tap', async () => {
    if (await pg.$('#pmx-back')) await pg.click('#pmx-back');
    let n = 0; await pg.route(/functions\/portal-pm$/, r => (++n === 1 ? r.abort() : r.continue())); await pg.goto(ORIGIN + '/'); await pg.waitForSelector('#pmx-emerg', { timeout: 25000 }); assert.ok(n >= 2); await pg.unroute(/functions\/portal-pm$/);
    await pg.click('#pmx-emerg'); await pg.click('[data-trade="tarp"]'); await pg.selectOption('#pmx-em-prop', 'pm:pine'); await pg.fill('#pmx-em-unit', '9'); let k = 0; await pg.route(/functions\/portal-req$/, r => (++k === 1 ? r.abort() : r.continue()));
    await pg.click('#pmx-em-send'); await pg.waitForFunction(() => (document.querySelector('#pmx-emsheet .pmx-err') || {}).textContent, null, { timeout: 10000 }); assert.ok(await pg.isEnabled('#pmx-em-send')); await pg.click('#pmx-em-send'); await pg.waitForSelector('#pmx-em-thanks', { timeout: 20000 }); await pg.unroute(/functions\/portal-req$/); await pg.click('#pmx-em-done');
  });
  await t('CRM card: colors, who handles emergencies, the 🚨 answer; set a contact; edit a color', async () => {
    await pg.goto(ORIGIN + '/crmstub.html'); await pg.waitForFunction(() => !!window._gcPropMgr); await pg.evaluate(() => window._gcCustomer360('CUPM'));
    await pg.waitForFunction(() => /Frostline Mechanical is on the way/.test((document.querySelector('[data-gcpm-card]') || {}).textContent || ''), null, { timeout: 20000 });
    const tx = await pg.textContent('[data-gcpm-card]'); assert.ok(/Weathered Wood/.test(tx) && /Heating & air: Frostline Mechanical/.test(tx), tx.slice(0, 700)); await shot('6_crm_card', true);
    await pg.click('[data-gcpm-maint]'); await pg.waitForSelector('[data-gcpm-tr="hvac"]'); await shot('7_crm_who_handles');
    await pg.selectOption('[data-gcpm-tr="hvac"]', 'sub:S2'); await pg.click('[data-gcpm-sheet] [data-gcpm-save]'); await pg.waitForFunction(() => /No license on file/.test(document.querySelector('[data-gcpm-sheet] [data-gcpm-err]').textContent), null, { timeout: 10000 });
    await pg.selectOption('[data-gcpm-tr="hvac"]', 'staff:marcus.test@grayco-cs.com'); await pg.click('[data-gcpm-sheet] [data-gcpm-save]'); await pg.waitForFunction(() => /Heating & air: Marcus Tech/.test(document.querySelector('[data-gcpm-card]').textContent), null, { timeout: 15000 });
    await pg.click('[data-gcpm-colors="pine"]'); await pg.fill('[data-gcpm-spec="roof"]', 'Tamko Rustic Black'); await pg.click('[data-gcpm-sheet] [data-gcpm-save]'); await pg.waitForFunction(() => /Tamko Rustic Black/.test(document.querySelector('[data-gcpm-card]').textContent), null, { timeout: 15000 });
    assert.ok(get('gc_pm_profiles')[0].properties.find(x => x.id === 'oak').specs.find(x => x.id === 'roof').photo, 'the photo is still there');
  });
  await t('no page errors', async () => { assert.deepStrictEqual(ERRS, []); });
  await browser.close(); server.close();
}
console.log((failed ? 'FAILED ' : 'OK ') + passed + '/' + (passed + failed));
process.exit(failed ? 1 : 0);
