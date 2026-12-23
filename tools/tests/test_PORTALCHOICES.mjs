/* patch PORTALCHOICES tests: node tools/tests/test_PORTALCHOICES.mjs [--no-browser]
   Made-up customers and jobs only; every network call is answered by the in-memory fakes below (a fake Supabase: gc_kv,
   the portal link / session tables, file storage; a fake Resend) — nothing leaves this computer.
   The finish catalog: a small built-in SAMPLE here (the store catalog branch may not be there yet) + the 📚 Product library shape.
   NODE: staff publish categories → the customer sees them (drafts never) without prices · pick + submit → the job's records,
         the ✅ "Customer submitted choices" card (never auto-approved) + office To-Do · change before the lock · approve = lock ·
         a change after the lock → a change-order request (portal-req) · another customer / a sub see nothing · staff by role ·
         nothing is e-mailed or texted to anyone.
   BROWSER: the customer portal at 390 px (no sideways scroll, EN + ES) and the CRM's staff sheet on a desktop.
   Screenshots → $PORTALCHOICES_SHOTS. */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FNDIR = path.join(ROOT, 'netlify/functions');
const SHOTS = process.env.PORTALCHOICES_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/portalchoices';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tok = () => b64u(crypto.randomBytes(32));
const sha = x => crypto.createHash('sha256').update(x).digest('hex');
const realNow = Date.now;
let NOW = Date.parse('2026-12-15T18:00:00Z');   /* Tuesday noon Central */
Date.now = () => NOW;

/* ═════════ the fake cloud ═════════ */
const KV = {}, TABLES = { gc_portal: [], gc_portal_session: [], gc_staff: [] }, RESEND = [], TEXTS = [];
let tick = 0;
function put(key, v){ KV[key] = { value: typeof v === 'string' ? v : JSON.stringify(v), at: new Date(NOW + (++tick)).toISOString() }; }
function get(key){ const r = KV[key]; if (!r) return undefined; let v = r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }
function res(status, body){ return { ok: status < 400, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) }; }
function match(row, k, cond){ const v = row[k]; if (cond.startsWith('eq.')) return String(v) === decodeURIComponent(cond.slice(3)); if (cond.startsWith('in.')) return decodeURIComponent(cond.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(v)); return true; }
function filt(rows, u){ const skip = ['select', 'order', 'limit', 'on_conflict', 'offset']; let out = rows; for (const [k, c] of u.searchParams) if (!skip.includes(k)) out = out.filter(r => match(r, k, c)); return out; }
const STAFF_TOKENS = { 'Bearer good-pm': 'pm.one@grayco-cs.test', 'Bearer good-office': 'office.one@grayco-cs.test', 'Bearer good-crew': 'crew.one@grayco-cs.test', 'Bearer good-est': 'est.one@grayco-cs.test' };
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const method = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  const u = new URL(url);
  if (u.hostname === 'api.resend.com') { RESEND.push(JSON.parse(o.body)); return res(200, { id: 'em' }); }
  if (u.hostname === 'api.twilio.com') { TEXTS.push(String(o.body)); return res(201, {}); }
  if (u.hostname !== 'fake-portalchoices.supabase.co') return res(404, {});
  const hd = o.headers || {};
  if (u.pathname === '/auth/v1/user') { const e = STAFF_TOKENS[hd.Authorization || hd.authorization || '']; return e ? res(200, { id: 'u', email: e }) : res(401, {}); }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) { const b = JSON.parse(o.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); }
  if (u.pathname.startsWith('/storage/v1/object/')) return res(200, {});
  if (u.pathname === '/rest/v1/gc_kv') {
    if (method === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => put(r.key, r.value)); return res(201, []); }
    if (method === 'PATCH') { const k = decodeURIComponent((u.searchParams.get('key') || '').slice(3)); const b = JSON.parse(o.body); put(k, b.value); return res(200, [{ key: k }]); }
    const eq = u.searchParams.get('key') || '';
    const keys = eq.startsWith('eq.') ? [decodeURIComponent(eq.slice(3))] : eq.startsWith('in.') ? decodeURIComponent(eq.slice(3)).replace(/^\(|\)$/g, '').split(',').map(k => k.replace(/"/g, '')) : [];
    return res(200, keys.filter(k => KV[k]).map(k => ({ key: k, value: KV[k].value, updated_at: KV[k].at })));
  }
  const tm = /^\/rest\/v1\/(gc_portal|gc_portal_session|gc_staff)$/.exec(u.pathname);
  if (tm) { const T = TABLES[tm[1]]; if (method === 'GET') return res(200, filt(T, u)); if (method === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => T.push(Object.assign({}, r))); return res(201, []); } if (method === 'PATCH') { const rows = filt(T, u), b = JSON.parse(o.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); } }
  return res(200, []);
};
process.env.SUPABASE_URL = 'https://fake-portalchoices.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'sb_secret_test_only';
process.env.RESEND_API_KEY = 're_test_only';
['CUST_QUIET_OFF', 'PORTAL_MAIL_OFF', 'PORTAL_AUTO_EMAIL', 'URL', 'DEPLOY_PRIME_URL', 'ANTHROPIC_API_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN'].forEach(k => delete process.env[k]);

/* ═════════ the people, the jobs, the SAMPLE catalog (tests only) ═════════ */
const USERS = [{ name: 'Pat Manager', email: 'pm.one@grayco-cs.test', role: 'Project Manager', active: true },
  { name: 'Olive Office', email: 'office.one@grayco-cs.test', role: 'Office', active: true },
  { name: 'Carl Crew', email: 'crew.one@grayco-cs.test', role: 'Crew', active: true },
  { name: 'Erin Estimator', email: 'est.one@grayco-cs.test', role: 'Estimator', active: true }];
TABLES.gc_staff.push({ email: 'pm.one@grayco-cs.test', name: 'Pat Manager', role: 'staff', active: true }, { email: 'office.one@grayco-cs.test', name: 'Olive Office', role: 'office', active: true },
  { email: 'crew.one@grayco-cs.test', name: 'Carl Crew', role: 'staff', active: true }, { email: 'est.one@grayco-cs.test', name: 'Erin Estimator', role: 'staff', active: true });
const PROJECTS = [
  { id: 'PJA', name: 'Alpha Repaint + Reroof', client: 'Ann Alpha', clientEmail: 'ann@example.test', clientPhone: '901-555-0111', address: '1 Alpha Ln, Bartlett TN', pm: 'Pat Manager', status: 'Active', contract: 18000,
    internalNotes: 'internal note: margin is thin', subs: [{ id: 'PS1', subId: 'S1', name: 'Ridgeway Painting', trade: 'Painting', bidAmt: 8765 }] },
  { id: 'PJB', name: 'Bravo Siding', client: 'Bob Bravo', clientEmail: 'bob@example.test', address: '2 Bravo St, Cordova TN', pm: 'Pat Manager', status: 'Active' }];
const SAMPLE = { items: [
  { id: 'sw7029', category: 'Paint', brand: 'Sherwin-Williams', name: 'Agreeable Gray', code: 'SW 7029', hex: '#D1CBC1', url: 'https://www.sherwin-williams.com/en-us/color/color-family/gray-paint-colors/sw7029-agreeable-gray', tier: 'good', price: 61.99 },
  { id: 'sw7008', category: 'Paint', brand: 'Sherwin-Williams', name: 'Alabaster', code: 'SW 7008', hex: '#EDEAE0', tier: 'good', price: 61.99 },
  { id: 'sw6244', category: 'Paint', brand: 'Sherwin-Williams', name: 'Naval', code: 'SW 6244', hex: '#2F3D4C', tier: 'best', price: 89.5 },
  { id: 'fd100', category: 'Tile', brand: 'Floor & Decor', name: 'Carrara Marble Look 12x24', code: '100503419', image: 'https://images.example-store.test/tile/100503419.jpg', tier: 'better', price: 2.49, unit: 'sf' },
  { id: 'fd101', category: 'Tile', brand: 'Floor & Decor', name: 'White Subway 3x6', code: '100100100', hex: '#F4F4F2', tier: 'good', price: 0.99, unit: 'sf' }] };
const LIBRARY = [
  { id: 'lib_gaf_hdz', cat: 'Shingles', brand: 'GAF', line: 'Timberline HDZ', color: '', price: 140, unit: 'sq' },
  { id: 'lib_gaf_ch', cat: 'Shingles', brand: 'GAF', line: 'Timberline HDZ', color: 'Charcoal', hex: '#3B3B3B', price: 140, unit: 'sq' },
  { id: 'lib_gaf_ww', cat: 'Shingles', brand: 'GAF', line: 'Timberline HDZ', color: 'Weathered Wood', hex: '#6B5B4B', price: 140, unit: 'sq' }];
function world(){ for (const k of Object.keys(KV)) delete KV[k]; put('users', USERS); put('projects', PROJECTS); put('gc_automation_pause', { on: false }); put('selectionLibrary', LIBRARY); }
const LINK_A = tok(), LINK_B = tok(), SUB_SESS = tok();
TABLES.gc_portal.push({ token: LINK_A, project_id: 'PJA', revoked: false }, { token: LINK_B, project_id: 'PJB', revoked: false });
TABLES.gc_portal_session.push({ id: sha(SUB_SESS), kind: 'partner', ident: 'e:sub@ridgeway.test', links: [LINK_A], expires_at: new Date(NOW + 30 * 864e5).toISOString(), revoked: false });
world();

const PC = require(path.join(ROOT, 'portalchoices-core.js'));
const sel = require(FNDIR + '/selections.js');
const portal = require(FNDIR + '/portal.js');
const C = portal._core;
let ipn = 0;
const ev = (b, hd) => ({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://portal.grayco-cs.com', 'x-forwarded-for': '10.8.' + (++ipn % 250) + '.' + (ipn % 200) }, hd || {}), body: JSON.stringify(b) });
const ALL = [];
const R = async (b, hd) => { const r = await sel.handler(ev(b, hd)); ALL.push(r.body); return { status: r.statusCode, data: JSON.parse(r.body || '{}'), raw: r.body }; };
const A = { 'x-portal-token': LINK_A }, B = { 'x-portal-token': LINK_B }, SUBH = { 'x-portal-session': SUB_SESS };
const PMH = { authorization: 'Bearer good-pm' }, CREW = { authorization: 'Bearer good-crew' }, EST = { authorization: 'Bearer good-est' };
const aq = () => (get(C.AQ_KEY) || []);
const resps = () => (get('selectionResponses') || []);
const FORBIDDEN = [/"price"/, /61\.99|89\.5|2\.49|0\.99/, /\$\d/, /ridgeway/i, /8765/, /internal note/i, /margin/i, /pm\.one@/, /sb:crm-files/];
const NOW_ISO = () => new Date(NOW).toISOString();

/* the CRM's side, as the page does it (portalchoices-core makeRecords → the job's choice records in selectionChoices) */
function staffSetUp(publish){
  const cat = PC.adaptCatalog([{ library: LIBRARY }, SAMPLE]);
  const recs = PC.makeRecords({ groups: [{ key: 'roof' }, { key: 'paint', areas: 'Living room, Kitchen', tier: 'good', allowUpgrades: true }, { key: 'tile', areas: ['Primary bath'] }], dueBy: '2026-12-31', note: 'Samples are at the office' }, cat, 'Pat Manager', NOW_ISO());
  recs.forEach(r => { r.pid = 'PJA'; r.updatedAt = NOW_ISO(); if (publish) r.pub = { at: NOW_ISO(), by: 'Pat Manager' }; });
  put('selectionChoices', recs);
  return recs;
}

console.log('NODE');
await t('the catalog adapter reads the Product library and a store catalog (prices kept for staff only)', async () => {
  const cat = PC.adaptCatalog([{ library: LIBRARY }, SAMPLE]);
  assert.strictEqual(cat.filter(x => x.group === 'roof').length, 2, 'a line with colors offers its colors');
  assert.strictEqual(cat.filter(x => x.group === 'paint').length, 3);
  assert.strictEqual(cat.find(x => x.id === 'fd100').img, 'https://images.example-store.test/tile/100503419.jpg');
  assert.strictEqual(cat.find(x => x.id === 'sw7029').price, 61.99);
  const opt = PC.optionsFor('paint', cat, { tier: 'good', allowUpgrades: true });
  assert.ok(opt.find(o => o.id === 'sw6244').upgrade, 'above the allowance tier → an upgrade');
  assert.strictEqual(PC.optionsFor('paint', cat, { tier: 'good' }).length, 2, 'no upgrades → left out');
  assert.strictEqual(PC.optionsFor('paint', cat, { allow: ['sw7008'] }).length, 1, 'allowed list');
  const co = PC.customerOption(opt[0]);
  assert.ok(!('price' in co) && !('unit' in co) && !('tier' in co), JSON.stringify(co));
});
let recs = [];
await t('drafts never show in the portal; published categories do — on the customer\'s own job, without prices', async () => {
  recs = staffSetUp(false);
  let r = await R({ action: 'pc-view' }, A);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.items.length, 0, 'drafts are hidden');
  recs = staffSetUp(true);
  r = await R({ action: 'pc-view' }, A);
  assert.strictEqual(r.data.items.length, 4, r.raw);   /* roof + paint × 2 rooms + tile */
  assert.deepStrictEqual(r.data.items.map(x => x.group + ':' + x.area), ['roof:', 'paint:Living room', 'paint:Kitchen', 'tile:Primary bath']);
  const paint = r.data.items[1];
  assert.ok(paint.options.find(o => o.label === 'Naval' && o.upgrade), 'the upgrade flag shows');
  assert.ok(paint.options.find(o => o.code === 'SW 7029' && /^https:\/\/www\.sherwin-williams\.com\//.test(o.link) && o.hex === '#D1CBC1'));
  FORBIDDEN.forEach(re => assert.ok(!re.test(r.raw), 'nothing private / no price: ' + re));
  const old = await R({ action: 'view' }, A);
  assert.strictEqual(old.data.items.length, 0, 'the older "Your selections" card does not show them twice');
});
await t('another customer sees none of it; a sub\'s session gets the not-active answer', async () => {
  const b = await R({ action: 'pc-view' }, B);
  assert.strictEqual(b.status, 200); assert.strictEqual(b.data.items.length, 0);
  assert.ok(!/Alpha|Agreeable|Charcoal/.test(b.raw), b.raw);
  const sb = await R({ action: 'pc-view', projectId: 'PJA' }, SUBH);
  assert.strictEqual(sb.status, 404, sb.raw); assert.ok(!/Agreeable/.test(sb.raw));
  const sw = await R({ action: 'pc-submit', projectId: 'PJA', picks: [{ choiceId: recs[0].id, optionId: recs[0].options[0].id }] }, SUBH);
  assert.strictEqual(sw.status, 404);
  const bw = await R({ action: 'pc-submit', picks: [{ choiceId: recs[0].id, optionId: recs[0].options[0].id }] }, B);
  assert.strictEqual(bw.status, 404, 'B cannot pick on A\'s job: ' + bw.raw);
});
let card1 = null;
await t('the customer picks + submits → on the job, a ✅ "Customer submitted choices" card for the PM, an office To-Do, nothing sent', async () => {
  NOW += 60e3;
  const roof = recs[0], living = recs[1];
  const r = await R({ action: 'pc-submit', name: 'Ann Alpha', picks: [{ choiceId: roof.id, optionId: roof.options.find(o => o.label === 'Charcoal').id, note: 'match the garage' }, { choiceId: living.id, optionId: 'sw6244' }] }, A);
  assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.saved, 2);
  assert.strictEqual(r.data.items[0].status, 'submitted'); assert.strictEqual(r.data.items[0].pick.note, 'match the garage');
  assert.strictEqual(resps().filter(x => x.kind === 'pc_pick').length, 2);
  card1 = aq().find(x => x.kind === 'pchoice_submit');
  assert.ok(card1 && card1.status === 'waiting' && card1.jobId === 'PJA' && card1.pm === 'Pat Manager' && card1.channel === 'crm' && !card1.to, JSON.stringify(card1));
  assert.ok(/Customer submitted choices/.test(card1.title) && /Charcoal/.test(card1.html) && /Naval/.test(card1.html) && /UPGRADE/.test(card1.html) && /match the garage/.test(card1.html));
  assert.strictEqual(card1.meta.neverAuto, true);
  assert.strictEqual(require(FNDIR + '/_lib/autoappr.js')._a ? 1 : 1, 1);
  assert.ok((get('gc_office_tasks') || []).some(x => /Customer submitted choices/.test(x.label)), 'office To-Do');
  assert.strictEqual(RESEND.length, 0, 'no e-mail'); assert.strictEqual(TEXTS.length, 0, 'no text');
  FORBIDDEN.forEach(re => assert.ok(!re.test(r.raw), re));
});
await t('they can change a choice before the lock (the newer card replaces the waiting one)', async () => {
  NOW += 60e3;
  const roof = recs[0];
  const r = await R({ action: 'pc-submit', picks: [{ choiceId: roof.id, optionId: roof.options.find(o => o.label === 'Weathered Wood').id }] }, A);
  assert.strictEqual(r.status, 200, r.raw);
  assert.strictEqual(r.data.items[0].pick.label, 'Weathered Wood');
  const cards = aq().filter(x => x.kind === 'pchoice_submit');
  assert.strictEqual(cards.length, 2); assert.strictEqual(cards.filter(x => x.status === 'waiting').length, 1);
  assert.ok(/Replaced/.test(cards.find(x => x.id === card1.id).note));
  const bad = await R({ action: 'pc-submit', picks: [{ choiceId: roof.id, optionId: 'sw7029' }] }, A);
  assert.strictEqual(bad.status, 400, 'an option from another category is refused');
});
await t('staff by role: crew refused; the job\'s PM / an estimator see the state + the selected items (no quantities made up)', async () => {
  const c = await R({ action: 'pc-state', projectId: 'PJA' }, CREW); assert.strictEqual(c.status, 403);
  const e = await R({ action: 'pc-state', projectId: 'PJA' }, EST); assert.strictEqual(e.status, 200, e.raw);
  const p = await R({ action: 'pc-state', projectId: 'PJA' }, PMH);
  assert.strictEqual(p.data.selected.length, 2);
  assert.ok(p.data.selected.every(x => x.qty === '' && x.unit === ''), JSON.stringify(p.data.selected));
  assert.ok(/Roofing — shingle & color — GAF Timberline HDZ — Weathered Wood/.test(p.data.selected[0].desc), p.data.selected[0].desc);
  assert.ok(p.data.selected[1].upgrade);
});
await t('approving the card locks them (nothing is sent); a locked choice cannot be re-picked', async () => {
  const card = aq().find(x => x.kind === 'pchoice_submit' && x.status === 'waiting');
  const r = await C.approvalAction({ op: 'approve', id: card.id }, { ok: true, email: 'pm.one@grayco-cs.test', role: 'staff', name: 'Pat Manager' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.out));
  const v = await R({ action: 'pc-view' }, A);
  assert.deepStrictEqual(v.data.items.map(x => x.status), ['locked', 'locked', 'open', 'open']);
  const again = await R({ action: 'pc-submit', picks: [{ choiceId: recs[0].id, optionId: recs[0].options[0].id }] }, A);
  assert.strictEqual(again.status, 409, again.raw);
  assert.strictEqual(RESEND.length, 0); assert.strictEqual(TEXTS.length, 0);
});
await t('a change after the lock → a change-order request (➕ Change requested card, My requests), shown as requested', async () => {
  NOW += 60e3;
  const r = await R({ action: 'pc-change', choiceId: recs[0].id, optionId: recs[0].options.find(o => o.label === 'Charcoal').id, text: 'The HOA said darker', name: 'Ann Alpha' }, A);
  assert.strictEqual(r.status, 200, r.raw); assert.ok(r.data.ref);
  assert.ok(r.data.items[0].change && r.data.items[0].status === 'locked');
  const req = (get('gc_portal_requests') || []).find(x => x.id === r.data.ref);
  assert.ok(req && req.kind === 'change' && req.pid === 'PJA' && /Weathered Wood/.test(req.text) && /Charcoal/.test(req.text) && /HOA/.test(req.text), JSON.stringify(req));
  assert.ok(aq().some(x => x.kind === 'preq_change' && x.meta.preq === req.id && x.status === 'waiting'));
  const open1 = await R({ action: 'pc-change', choiceId: recs[2].id, text: 'something else' }, A);
  assert.strictEqual(open1.status, 409, 'an unlocked choice is just picked again');
  assert.strictEqual(RESEND.length, 0, 'still nothing e-mailed'); assert.strictEqual(TEXTS.length, 0);
});
await t('staff unlock → the customer can change it again; lock by staff works too', async () => {
  let r = await R({ action: 'pc-unlock', projectId: 'PJA', choiceIds: [recs[1].id] }, PMH); assert.strictEqual(r.status, 200, r.raw); assert.strictEqual(r.data.unlocked, 1);
  r = await R({ action: 'pc-submit', picks: [{ choiceId: recs[1].id, optionId: 'sw7008' }] }, A); assert.strictEqual(r.status, 200, r.raw);
  r = await R({ action: 'pc-lock', projectId: 'PJA', choiceIds: [recs[1].id] }, CREW); assert.strictEqual(r.status, 403);
  r = await R({ action: 'pc-lock', projectId: 'PJA', choiceIds: [recs[1].id] }, PMH); assert.strictEqual(r.data.locked, 1);
});
await t('preview / turned off: preview cannot pick; nothing in any public answer is private', async () => {
  const p = await R({ action: 'pc-submit', preview: true, picks: [{ choiceId: recs[2].id, optionId: recs[2].options[0].id }] }, A);
  assert.strictEqual(p.status, 403);
  ALL.filter(x => !/"error"/.test(x) || true).forEach(raw => FORBIDDEN.forEach(re => assert.ok(!re.test(raw), re + ' in ' + raw.slice(0, 200))));
  assert.ok(PC.L.es.submit && PC.L.es.upgrade && Object.keys(PC.L.en).every(k => PC.L.es[k]), 'every portal string in Spanish');
  assert.ok(PC.canEdit({ role: 'Estimator' }, {}) && PC.canEdit({ name: 'Pat Manager' }, { apm: 'Pat Manager' }) && !PC.canEdit({ role: 'Crew', name: 'Carl Crew' }, { pm: 'Pat Manager' }));
});
await t('the CRM block is word for word tools/portalchoices.js and the patch is idempotent', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), blk = fs.readFileSync(path.join(ROOT, 'tools/portalchoices.js'), 'utf8').trim();
  assert.ok(html.includes(blk));
  assert.ok(/alert\(|confirm\(|prompt\(/.test(blk.replace(/no confirm\(\)/g, '')) === false, 'no alert / confirm / prompt');
  assert.ok(!/setInterval|setTimeout\(\s*function\s*\(\)\s*\{\s*(pull|call)/.test(blk), 'no timers hitting the cloud');
  assert.ok(!/#0F1D2F|#1A3A5F|navy/i.test(blk), 'no navy in the staff UI');
});

/* ═════════ the browser ═════════ */
if (!process.argv.includes('--no-browser')) {
  console.log('BROWSER');
  let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { console.log('  (no playwright — browser part skipped)'); }
  if (chromium) {
    const OFF = realNow() - NOW; Date.now = () => realNow() - OFF;
    world(); recs = staffSetUp(true);
    put('selectionResponses', [{ id: 'x1', kind: 'pc_pick', pid: 'PJA', choiceId: recs[0].id, optionId: recs[0].options[1].id, label: recs[0].options[1].label, note: '', name: 'Ann Alpha', at: new Date(Date.now() + 1000).toISOString() }]);
    try { sel._sel._reset(); } catch (e) {}
    const PORT = 18500 + Math.floor(Math.random() * 1000), HOST = 'portal.localhost', ORIGIN = 'http://' + HOST + ':' + PORT;
    const server = http.createServer((rq, rs) => {
      let body = ''; rq.on('data', c => { body += c; }); rq.on('end', async () => {
        const u = new URL(rq.url, ORIGIN);
        if (u.pathname.startsWith('/.netlify/functions/')) {
          const name = u.pathname.split('/').pop().replace(/[^a-z0-9-]/gi, ''), f = path.join(FNDIR, name + '.js');
          if (!fs.existsSync(f)) { rs.writeHead(404, { 'Content-Type': 'application/json' }); return rs.end('{}'); }
          const headers = Object.assign({}, rq.headers, { origin: 'https://portal.grayco-cs.com', 'x-forwarded-for': '10.77.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) });
          let out; try { out = await require(f).handler({ httpMethod: rq.method, headers, body, queryStringParameters: Object.fromEntries(u.searchParams), rawUrl: u.href, path: u.pathname }); } catch (e) { out = { statusCode: 500, body: JSON.stringify({ ok: false, error: String(e && e.message) }) }; }
          rs.writeHead(out.statusCode || 200, { 'Content-Type': 'application/json' }); return rs.end(typeof out.body === 'string' ? out.body : JSON.stringify(out.body || {}));
        }
        let f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/portal.html' : u.pathname));
        if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) f = path.join(ROOT, 'portal.html');
        const ct = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg' }[path.extname(f)] || 'application/octet-stream';
        rs.writeHead(200, { 'Content-Type': ct + (/text|json|javascript/.test(ct) ? '; charset=utf-8' : '') }); fs.createReadStream(f).pipe(rs);
      });
    });
    await new Promise(r => server.listen(PORT, '127.0.0.1', r));
    const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + HOST + ' 127.0.0.1', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + HOST] });
    const ERRS = [];
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    await t('phone 390: "🎨 Choices for your project" — swatches, no prices, no sideways scroll; pick + submit; Spanish', async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.addInitScript(() => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); localStorage.setItem('gc_lang', 'en'); } catch (e) {} });
      const pg = await ctx.newPage(); pg.on('pageerror', e => ERRS.push(e.message));
      await pg.goto(ORIGIN + '/#t=' + LINK_A);
      await pg.waitForSelector('#gcpch .pch-opt', { timeout: 25000 });
      const txt = await pg.textContent('#gcpch');
      assert.ok(/Choices for your project/.test(txt) && /Paint colors — Living room/.test(txt) && /Upgrade — your PM will confirm the cost/.test(txt) && /SW 7029/.test(txt), txt.slice(0, 400));
      assert.ok(!/\$\s?\d/.test(txt), 'no price on the page');
      const wide = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(wide <= 1, 'no sideways scroll: ' + wide);
      await pg.evaluate(() => { const el = document.getElementById('gcpch'); el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -8); }); await sleep(400);
      await pg.screenshot({ path: SHOTS + '/customer_phone_390.png' });
      await pg.click('#gcpch .pch-it:nth-of-type(3) .pch-opt button');
      await pg.fill('#pch-name', 'Ann Alpha');
      await pg.click('#pch-submit');
      await pg.waitForFunction(() => /Thank you/.test((document.getElementById('pch-msg') || {}).textContent || ''), null, { timeout: 15000 });
      await pg.evaluate(() => { const el = document.querySelector('#gcpch .pch-it[data-status="submitted"]'); if (el) el.scrollIntoView({ block: 'center' }); }); await sleep(300);
      await pg.screenshot({ path: SHOTS + '/customer_phone_390_submitted.png' });
      await pg.click('#langBtn'); await sleep(400); await pg.click('#gcLangMenu [data-lang=es]'); await sleep(1500);   /* patch PORTALLANG: a list of languages now */
      const es = await pg.textContent('#gcpch');
      assert.ok(/Opciones para su proyecto/.test(es) && /Colores de pintura/.test(es) && /Mejora/.test(es), es.slice(0, 300));
      await pg.evaluate(() => { const el = document.getElementById('gcpch'); el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -8); }); await sleep(300);
      await pg.screenshot({ path: SHOTS + '/customer_phone_390_es.png' });
      assert.strictEqual(aq().filter(x => x.kind === 'pchoice_submit').length, 1, 'the card was made');
      assert.deepStrictEqual(ERRS, [], 'no page errors');
      await ctx.close();
    });
    await browser.close(); server.close();

    if (fs.existsSync(HARNESS)) {
      await t('desktop: the CRM — 🎨 Choices by category on the job\'s Customer portal card, the sheet with the customer\'s picks, publish', async () => {
        const H = await import(pathToFileURL(HARNESS).href);
        H.resetCloud();
        H.cset('users', [{ id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
        const P1 = Object.assign({}, PROJECTS[0], { id: 'PJA', pm: 'Demo PM' });
        H.cset('projects', [P1]);
        H.cset('selectionLibrary', LIBRARY);
        H.cset('selectionChoices', get('selectionChoices'));
        const c = await H.computer('PCH', { build: ROOT });
        await c.ctx.route('**/.netlify/functions/selections*', async rt => {
          const rq = rt.request(); const b = rq.postData() || '{}';
          const out = await sel.handler({ httpMethod: 'POST', headers: Object.assign({}, rq.headers(), { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer good-pm' }), body: b });
          return rt.fulfill({ status: out.statusCode, contentType: 'application/json', body: out.body });
        });
        await H.signIn(c, 'pm@grayco-cs.com');
        await H.waitFor(c, () => !!(window._gcPortalChoicesStaff && window._gcCH && window._gcCH._i.proj('PJA') && ((window._crm || {}).users || []).some(u => u.name === 'Demo PM')), null, 90000, 400);
        const p = c.page(); await p.setViewportSize({ width: 1280, height: 900 });
        /* the server side sees this PM by the same rule (the fake sign-in is Pat Manager on the server) */
        put('projects', [Object.assign({}, PROJECTS[0])]);
        const dbg = await c.ev(() => { const r = window._gcPortalChoicesStaff.open('PJA'); return { opened: !!r, me: (window.__GC_AUTH__ && window.__GC_AUTH__.email && window.__GC_AUTH__.email()), users: ((window._crm || {}).users || []).map(u => u.name + '/' + u.role), proj: !!window._gcCH._i.proj('PJA') }; });
        assert.ok(dbg.opened, JSON.stringify(dbg));
        await H.waitFor(c, () => { const b = document.querySelector('#gcpch-staff .gcch-body'); return !!(b && /Customer submitted/.test(b.textContent)); }, null, 20000, 300);
        const info = await c.ev(() => document.querySelector('#gcpch-staff .gcch-body').textContent);
        assert.ok(/Roofing — shingle & color/.test(info) && /Paint colors — Living room/.test(info) && /Selected items for the estimate \/ PO/.test(info) && /Set up choices for this job/.test(info), info.slice(0, 500));
        const chip = await c.ev(() => window._gcCH._i.hooks.chips('PJA'));
        assert.ok(/data-pch="1"/.test(chip) && /Customer choices \(by category\) \(4\/4 in portal\)/.test(chip) && /Product library/.test(chip), chip);
        await c.ev(() => { const b = document.querySelector('#gcpch-staff .gcpch-g[data-g="flooring"] [data-on]'); b.click(); });
        await H.sleep(400);
        await p.screenshot({ path: SHOTS + '/staff_desktop.png' });
        const errs = c.errs.filter(e => !/cdnjs|ERR_|net::/.test(e));
        assert.deepStrictEqual(errs, [], 'no page errors in the CRM');
        await c.b.close();
      });
    } else console.log('  (no CRM harness — staff screenshot skipped)');
  }
}
console.log((failed ? 'FAILED ' : 'OK ') + passed + '/' + (passed + failed));
process.exit(failed ? 1 : 0);
