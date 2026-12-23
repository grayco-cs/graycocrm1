/* patch HOMESEL server tests: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_HOMESEL_fn.mjs [repo]
   Made-up customers, jobs and products only; every network call is answered by the in-memory fakes below (gc_kv with an
   updated_at check, the portal link / session tables, gc_staff, file storage, Resend / Twilio counters) — nothing leaves this computer.
   Checks: prices stripped from the customer's view unless "Show price to customer" is on · a customer reaches only their own
   property (another link, a body projectId, a sub session: nothing) · two jobs at one house share one record · the Product
   library grows (price, unit, vendor, date, photo) · the 6-month ⏳ rule, ✅ Keep, ✏️ Update · staff by role · a question → 💬
   Job Messages + 🔔 for the PM (never a text / e-mail) · two saves at once both land · the id rule is patch CH's. */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const FNDIR = path.join(ROOT, 'netlify/functions');
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tok = () => b64u(crypto.randomBytes(32));
const sha = x => crypto.createHash('sha256').update(x).digest('hex');
let NOW = Date.parse('2026-12-17T18:00:00Z');
Date.now = () => NOW;

/* ═════════ the fake cloud ═════════ */
const KV = {}, TABLES = { gc_portal: [], gc_portal_session: [], gc_staff: [] }, RESEND = [], TEXTS = [], STORE = {};
let tick = 0, PATCH_CONFLICTS = 0;
function put(key, v){ KV[key] = { value: v, at: new Date(NOW + (++tick)).toISOString() }; }
function get(key){ const r = KV[key]; if (!r) return undefined; let v = r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }
function res(status, body){ return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }; }
const dec = v => decodeURIComponent(String(v || ''));
function match(row, k, c){ const v = row[k]; if (c.startsWith('eq.')) return String(v) === dec(c.slice(3)); if (c.startsWith('in.')) return dec(c.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(v)); return true; }
function filt(rows, u){ const skip = ['select', 'order', 'limit', 'on_conflict', 'offset']; let out = rows; for (const [k, c] of u.searchParams) if (!skip.includes(k)) out = out.filter(r => match(r, k, c)); return out; }
const STAFF_TOKENS = { 'Bearer good-pm': 'pm.one@grayco-cs.test', 'Bearer good-office': 'office.one@grayco-cs.test', 'Bearer good-crew': 'crew.one@grayco-cs.test', 'Bearer good-pm2': 'pm.two@grayco-cs.test', 'Bearer good-super': 'super.one@grayco-cs.test' };
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const method = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  const u = new URL(url);
  if (u.hostname === 'api.resend.com') { RESEND.push(o.body); return res(200, { id: 'em' }); }
  if (u.hostname === 'api.twilio.com') { TEXTS.push(o.body); return res(201, {}); }
  if (u.hostname !== 'fake-homesel.supabase.co') return res(404, {});
  const hd = o.headers || {};
  if (u.pathname === '/auth/v1/user') { const e = STAFF_TOKENS[hd.Authorization || hd.authorization || '']; return e ? res(200, { id: 'u', email: e }) : res(401, {}); }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) { const b = JSON.parse(o.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); }
  if (u.pathname.startsWith('/storage/v1/object/')) { STORE[u.pathname] = (o.body || '').length; return res(200, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    const pref = String(hd.Prefer || hd.prefer || '');
    if (method === 'POST') {
      const b = JSON.parse(o.body), rows = Array.isArray(b) ? b : [b], out = [];
      rows.forEach(r => { if (/ignore-duplicates/.test(pref) && KV[r.key]) return; put(r.key, r.value); out.push({ key: r.key }); });
      return res(201, /return=representation/.test(pref) ? out : []);
    }
    if (method === 'PATCH') {
      const k = dec((u.searchParams.get('key') || '').slice(3)), want = u.searchParams.get('updated_at');
      if (!KV[k] || (want && KV[k].at !== dec(want.slice(3)))) { PATCH_CONFLICTS++; return res(200, []); }
      put(k, JSON.parse(o.body).value); return res(200, [{ key: k }]);
    }
    const eq = u.searchParams.get('key') || '';
    const keys = eq.startsWith('eq.') ? [dec(eq.slice(3))] : eq.startsWith('in.') ? dec(eq.slice(3)).replace(/^\(|\)$/g, '').split(',').map(k => k.replace(/"/g, '')) : [];
    return res(200, keys.filter(k => KV[k]).map(k => ({ key: k, value: KV[k].value, updated_at: KV[k].at })));
  }
  const tm = /^\/rest\/v1\/(gc_portal|gc_portal_session|gc_staff)$/.exec(u.pathname);
  if (tm) { const T = TABLES[tm[1]]; if (method === 'GET') return res(200, filt(T, u)); if (method === 'PATCH') { filt(T, u).forEach(r => Object.assign(r, JSON.parse(o.body))); return res(200, []); } return res(201, []); }
  return res(200, []);
};
process.env.SUPABASE_URL = 'https://fake-homesel.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'sb_secret_test_only';
process.env.RESEND_API_KEY = 're_test_only';
['CUST_QUIET_OFF', 'PORTAL_MAIL_OFF', 'URL', 'DEPLOY_PRIME_URL', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN'].forEach(k => delete process.env[k]);

/* ═════════ made-up people, jobs, products ═════════ */
const USERS = [{ name: 'Pat Manager', email: 'pm.one@grayco-cs.test', role: 'Project Manager', active: true },
  { name: 'Quinn Other', email: 'pm.two@grayco-cs.test', role: 'Project Manager', active: true },
  { name: 'Olive Office', email: 'office.one@grayco-cs.test', role: 'Office', active: true },
  { name: 'Carl Crew', email: 'crew.one@grayco-cs.test', role: 'Crew', active: true },
  { name: 'Sam Super', email: 'super.one@grayco-cs.test', role: 'Superintendent', active: true },
  { name: 'Erin Estimator', email: 'est.one@grayco-cs.test', role: 'Estimator', active: true }];
TABLES.gc_staff.push(...USERS.map(u => ({ email: u.email, name: u.name, role: /Office/.test(u.role) ? 'office' : 'staff', active: true })));
const PROJECTS = [
  { id: 'PJA', name: 'Alpha Kitchen', client: 'Ann Alpha', clientEmail: 'ann@example.test', address: '1 Alpha Lane, Bartlett TN', pm: 'Pat Manager', status: 'Active' },
  { id: 'PJA2', name: 'Alpha Reroof', client: 'Ann Alpha', clientEmail: 'ANN@example.test', address: '1 alpha ln., Bartlett, TN 38133', pm: 'Pat Manager', status: 'Active' },
  { id: 'PJB', name: 'Bravo Siding', client: 'Bob Bravo', clientEmail: 'bob@example.test', address: '2 Bravo St, Cordova TN', pm: 'Pat Manager', status: 'Active' },
  { id: 'PJC', name: 'Charlie Bid', client: 'Cat Charlie', clientEmail: 'cat@example.test', address: '3 Charlie Cv, Memphis TN', status: 'Bidding', estimator: 'Erin Estimator' }];
const LIBRARY = [
  { id: 'lib_old', cat: 'Paint', brand: 'Demo Paints', line: 'Interior Satin', color: 'Oat', price: 41.5, unit: 'gal', priceAt: '2026-03-02T12:00:00.000Z', at: '2026-03-02T12:00:00.000Z', updatedAt: '2026-03-02T12:00:00.000Z' },
  { id: 'lib_new', cat: 'Paint', brand: 'Demo Paints', line: 'Interior Satin', color: 'Linen', price: 42, unit: 'gal', priceAt: '2026-11-01T12:00:00.000Z', at: '2026-11-01T12:00:00.000Z', updatedAt: '2026-11-01T12:00:00.000Z' },
  { id: 'lib_noprice', cat: 'Siding', brand: 'Demo Siding', line: 'Lap', color: 'Sand', at: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'lib_seed', cat: 'Shingles', brand: 'Demo Roof', line: 'Line One', color: 'Gray', seed: true, at: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }];
function world(){ for (const k of Object.keys(KV)) delete KV[k]; put('users', USERS); put('projects', PROJECTS); put('selectionLibrary', LIBRARY); put('gc_automation_pause', { on: false }); }
const LINK_A = tok(), LINK_A2 = tok(), LINK_B = tok(), LINK_C = tok(), SUB_SESS = tok(), SESS_A = tok();
TABLES.gc_portal.push({ token: LINK_A, project_id: 'PJA', revoked: false }, { token: LINK_A2, project_id: 'PJA2', revoked: false }, { token: LINK_B, project_id: 'PJB', revoked: false }, { token: LINK_C, project_id: 'PJC', revoked: false });
TABLES.gc_portal_session.push({ id: sha(SUB_SESS), kind: 'partner', links: [LINK_A], expires_at: new Date(NOW + 30 * 864e5).toISOString(), revoked: false },
  { id: sha(SESS_A), kind: 'customer', links: [LINK_A], expires_at: new Date(NOW + 30 * 864e5).toISOString(), revoked: false });
world();

const HS = require(path.join(ROOT, 'homesel-core.js'));
const fn = require(FNDIR + '/homesel.js');
const C = require(FNDIR + '/portal.js')._core;
let ipn = 0;
const ALL = [];
const R = async (b, hd) => { try { C._reset(); } catch (e) {} const r = await fn.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://portal.grayco-cs.com', 'x-forwarded-for': '10.9.' + (++ipn % 250) + '.' + (ipn % 200) }, hd || {}), body: JSON.stringify(b) }); ALL.push({ b, hd: hd || {}, raw: r.body }); return { status: r.statusCode, data: JSON.parse(r.body || '{}'), raw: r.body }; };
const A = { 'x-portal-token': LINK_A }, A2 = { 'x-portal-token': LINK_A2 }, B = { 'x-portal-token': LINK_B }, CC = { 'x-portal-token': LINK_C };
const PM = { authorization: 'Bearer good-pm' }, OFF = { authorization: 'Bearer good-office' }, CREW = { authorization: 'Bearer good-crew' }, PM2 = { authorization: 'Bearer good-pm2' }, SUPER = { authorization: 'Bearer good-super' };
const PNG = 'data:image/png;base64,' + Buffer.from('fake-png-bytes-for-test-' + 'x'.repeat(40)).toString('base64');
const homeKeyA = HS.kvKey(HS.propKey(PROJECTS[0]));

console.log('CORE');
await t('the property key: one house for the same customer + street (any spelling), another customer or street is another house', async () => {
  assert.strictEqual(HS.propKey(PROJECTS[0]), HS.propKey(PROJECTS[1]), '1 Alpha Lane = 1 alpha ln.');
  assert.notStrictEqual(HS.propKey(PROJECTS[0]), HS.propKey(PROJECTS[2]));
  assert.notStrictEqual(HS.propKey(PROJECTS[0]), HS.propKey(Object.assign({}, PROJECTS[0], { clientEmail: 'new.owner@example.test', client: 'New Owner' })), 'a new owner at the same address is a new record');
  assert.ok(/^job_/.test(HS.propKey({ id: 'PJX', client: 'No Address' })), 'no address → kept with the job');
});
await t('the Product library id is patch CH\'s own rule (read from index.html)', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const i = html.indexOf('<script id="gc-patch-ch">'), blk = html.slice(i, html.indexOf('</script>', i));
  const pick = name => { const m = new RegExp('function ' + name + '\\([^)]*\\)\\{[^\\n]*\\}').exec(blk); assert.ok(m, name); return m[0]; };
  const libId = new Function(['function s(v){ return v == null ? "" : String(v).trim(); }', 'function low(v){ return s(v).toLowerCase(); }', pick('norm'), pick('hash'), pick('libId'), 'return libId;'].join('\n'))();
  assert.strictEqual(HS.libId('Paint', 'Demo Paints', 'Interior Satin', 'Oat'), libId('Paint', 'Demo Paints', 'Interior Satin', 'Oat'));
  assert.strictEqual(HS.libId('Flooring', ' X  Brand', 'LVP', ''), libId('flooring', 'x brand', 'lvp', ''));
});
await t('the 6-month price age: over 6 months → "⏳ Price from <Mon YYYY> — verify or keep"; fresh, no price or a starter entry → nothing', async () => {
  const a = HS.priceAge(LIBRARY[0], NOW);
  assert.ok(a && a.stale && a.label === '⏳ Price from Mar 2026 — verify or keep', JSON.stringify(a));
  assert.strictEqual(HS.priceAge(LIBRARY[1], NOW), null);
  assert.strictEqual(HS.priceAge(LIBRARY[3], NOW), null, 'no price → never a chip (no made-up price)');
  assert.strictEqual(HS.priceAge({ price: 5, priceAt: '2026-06-17T18:00:00.000Z' }, NOW), null, 'exactly 6 months: still fine');
  assert.ok(HS.priceAge({ price: 5, priceAt: '2026-06-17T17:59:00.000Z' }, NOW), 'one minute past 6 months');
  assert.ok(HS.priceAge({ price: 5, priceAt: '2025-08-31T12:00:00.000Z' }, Date.parse('2026-03-01T12:00:00Z')), 'Aug 31 + 6 months = Feb 28');
  assert.deepStrictEqual(HS.staleProducts(LIBRARY, NOW).map(x => x.rec.id), ['lib_old']);
});
await t('the customer shapes never carry a price unless shown; staff fields never go out', async () => {
  const e = { id: 'e1', cat: 'paint', product: 'P', price: 12, unit: 'gal', vendor: 'V', staffNote: 'secret', by: { kind: 'staff' } };
  const ce = HS.customerEntry(e, {}, 'en', {});
  assert.ok(!('price' in ce) && !('vendor' in ce) && !('staffNote' in ce), JSON.stringify(ce));
  assert.strictEqual(HS.customerEntry(Object.assign({}, e, { showPrice: true }), {}, 'en', {}).price, 12);
  const co = HS.customerOption({ id: 'o', label: 'L', price: 9, vendor: 'V', libId: 'x', photos: ['sb:crm-files/' + 'a'.repeat(64) + '.jpg'] }, {});
  assert.ok(!('price' in co) && !('vendor' in co) && !('libId' in co) && co.photos.length === 0, JSON.stringify(co));
});

console.log('SERVER');
let reqId = '', optShown = '', optHidden = '';
await t('staff post a "Please choose" with photo options and prices; the product list grows (price, unit, vendor, date, photo)', async () => {
  const ph = await R({ action: 'staff-photo', projectId: 'PJA', dataUrl: PNG }, PM);
  assert.strictEqual(ph.status, 200, ph.raw); assert.ok(/^sb:crm-files\/[0-9a-f]{64}\.png$/.test(ph.data.ref) && /^https:/.test(ph.data.url), ph.raw);
  const r = await R({ action: 'staff-request-save', projectId: 'PJA', request: { cat: 'tile', area: 'Kitchen', title: 'Kitchen backsplash — please choose', question: 'Samples are at the office.',
    options: [{ label: 'White subway 3x6', brand: 'Demo Tile Co', product: 'Subway 3x6', color: 'White', price: 3.25, unit: 'sf', vendor: 'Demo Supply', photos: [ph.data.ref], showPrice: true },
      { label: 'Gray herringbone', brand: 'Demo Tile Co', product: 'Herringbone', color: 'Gray', price: 123.45, unit: 'sf', vendor: 'Demo Supply' }, { label: 'No price option', color: 'Cream' }] } }, PM);
  assert.strictEqual(r.status, 200, r.raw);
  const q = r.data.requests[0]; reqId = q.id; optShown = q.options[0].id; optHidden = q.options[1].id;
  assert.strictEqual(q.options[1].price, 123.45, 'staff see every price');
  assert.ok(q.options[0].libId && q.options[1].libId && !q.options[2].libId, 'priced options are linked to the product list');
  const lib = get('selectionLibrary');
  assert.strictEqual(lib.length, LIBRARY.length + 2, 'two new products');
  const sub = lib.find(x => x.id === q.options[0].libId);
  assert.ok(sub.cat === 'Tile' && sub.brand === 'Demo Tile Co' && sub.line === 'Subway 3x6' && sub.color === 'White' && sub.price === 3.25 && sub.unit === 'sf' && sub.vendor === 'Demo Supply' && sub.priceAt === new Date(NOW).toISOString() && sub.priceBy === 'Pat Manager' && sub.photo === ph.data.ref, JSON.stringify(sub));
  assert.strictEqual(sub.id, HS.libId('Tile', 'Demo Tile Co', 'Subway 3x6', 'White'));
  assert.ok(KV[homeKeyA], 'stored on the house\'s own row');
});
await t('the customer\'s view: the price is stripped unless "Show price to customer" is on (enforced on the server)', async () => {
  const v = await R({ action: 'view' }, A);
  assert.strictEqual(v.status, 200, v.raw);
  const q = v.data.requests.find(x => x.id === reqId);
  assert.strictEqual(q.options.find(o => o.id === optShown).price, 3.25, 'shown');
  assert.ok(!('price' in q.options.find(o => o.id === optHidden)), 'hidden');
  assert.ok(!/123\.45/.test(v.raw) && !/Demo Supply/.test(v.raw) && !/libId|priceAt|priceBy|vendor|staffNote|sb:crm-files/.test(v.raw), v.raw.slice(0, 600));
  assert.ok(q.options[0].photos[0] && /^https:/.test(q.options[0].photos[0]), 'the photo as a short-lived link');
});
let entId = '';
await t('the customer adds / edits their own entries (existing / wanted) with a photo; staff-only statuses are refused; photos only from this house', async () => {
  const ph = await R({ action: 'photo', dataUrl: PNG.replace('fake', 'cust') }, A);
  assert.strictEqual(ph.status, 200, ph.raw);
  const foreign = 'sb:crm-files/' + 'b'.repeat(64) + '.jpg';
  const r = await R({ action: 'entry-save', entry: { cat: 'paint', area: 'Living room', product: 'Interior paint', brand: 'Demo Paints', color: 'Oat', code: 'DP-101', finish: 'Satin', status: 'approved', photos: [ph.data.ref, foreign], price: 1 } }, A);
  assert.strictEqual(r.status, 200, r.raw);
  const e = r.data.entries.find(x => x.area === 'Living room'); entId = e.id;
  assert.ok(e.mine && e.status === 'wanted' && e.photos.length === 1 && !('price' in e), JSON.stringify(e));
  const row = get(homeKeyA).entries.find(x => x.id === entId);
  assert.ok(!('price' in row) && row.photos.length === 1 && row.by.kind === 'customer', JSON.stringify(row));
  const r2 = await R({ action: 'entry-save', entry: { id: entId, cat: 'paint', area: 'Living room', product: 'Interior paint', color: 'Linen', status: 'existing' } }, A);
  assert.strictEqual(r2.data.entries.find(x => x.id === entId).color, 'Linen');
  assert.strictEqual(get(homeKeyA).entries.find(x => x.id === entId).photos.length, 1, 'an edit keeps the photo');
});
await t('two jobs at one house share one record; another customer, a body projectId or a sub\'s session reach nothing of it', async () => {
  const v2 = await R({ action: 'view' }, A2);
  assert.ok(v2.data.entries.some(x => x.id === entId) && v2.data.requests.some(x => x.id === reqId), 'the reroof job sees the same house');
  const vb = await R({ action: 'view', projectId: 'PJA' }, B);
  assert.strictEqual(vb.status, 200); assert.strictEqual(vb.data.entries.length, 0); assert.strictEqual(vb.data.requests.length, 0);
  assert.ok(!/Living room|Kitchen backsplash/i.test(vb.raw));
  const eb = await R({ action: 'entry-archive', id: entId }, B);
  assert.strictEqual(eb.status, 404, 'Bob cannot archive Ann\'s entry'); assert.ok(!get(homeKeyA).entries.find(x => x.id === entId).archived);
  const ab = await R({ action: 'answer', requestId: reqId, optionId: optShown }, B);
  assert.strictEqual(ab.status, 404, 'Bob cannot answer Ann\'s request'); assert.ok(!get(homeKeyA).requests.find(x => x.id === reqId).answer);
  const sub = await R({ action: 'view' }, { 'x-portal-session': SUB_SESS });
  assert.strictEqual(sub.status, 404, 'a sub\'s session: not active');
  const none = await R({ action: 'view' }, { 'x-portal-token': tok() });
  assert.strictEqual(none.status, 404);
  const ses = await R({ action: 'view', projectId: 'PJA' }, { 'x-portal-session': SESS_A });
  assert.strictEqual(ses.status, 200, ses.raw); assert.ok(ses.data.entries.some(x => x.id === entId), 'the signed-in customer');
  const sesB = await R({ action: 'view', projectId: 'PJB' }, { 'x-portal-session': SESS_A });
  assert.strictEqual(sesB.status, 404, 'a session cannot name another customer\'s job');
});
await t('the customer cannot edit or archive a staff entry', async () => {
  const s1 = await R({ action: 'staff-entry-save', projectId: 'PJA', entry: { cat: 'roofing', product: 'Line One', brand: 'Demo Roof', color: 'Gray', status: 'existing', price: 99, unit: 'sq', staffNote: 'staff eyes only' } }, PM);
  assert.strictEqual(s1.status, 200, s1.raw);
  const se = s1.data.entries.find(x => x.product === 'Line One');
  const c1 = await R({ action: 'entry-save', entry: { id: se.id, cat: 'roofing', product: 'Hacked' } }, A);
  assert.strictEqual(c1.status, 404, 'refused');
  assert.strictEqual(get(homeKeyA).entries.find(x => x.id === se.id).product, 'Line One', 'unchanged');
  await R({ action: 'entry-archive', id: se.id }, A);
  assert.ok(!get(homeKeyA).entries.find(x => x.id === se.id).archived);
  const v = await R({ action: 'view' }, A);
  assert.ok(!/staff eyes only|"price":99/.test(v.raw), 'staff note and the hidden price never go out');
});
await t('✅ OK this one: recorded on the request and in the home record (Approved, who and when); nothing e-mailed or texted', async () => {
  const r = await R({ action: 'answer', requestId: reqId, optionId: optShown, name: 'Ann Alpha' }, A);
  assert.strictEqual(r.status, 200, r.raw);
  const q = r.data.requests.find(x => x.id === reqId);
  assert.ok(q.state === 'answered' && q.answer.optionId === optShown && q.answer.by === 'Ann Alpha', JSON.stringify(q));
  const e = r.data.entries.find(x => x.status === 'approved');
  assert.ok(e && e.approvedBy === 'Ann Alpha' && e.approvedAt === new Date(NOW).toISOString() && e.area === 'Kitchen' && e.color === 'White' && e.price === 3.25, JSON.stringify(e));
  assert.ok(/Approved/.test(e.statusLabel));
  const r2 = await R({ action: 'answer', requestId: reqId, optionId: optHidden, name: 'Ann Alpha' }, A);
  const ents = r2.data.entries.filter(x => x.status === 'approved');
  assert.strictEqual(ents.length, 1, 'a changed answer updates the one line');
  assert.ok(!('price' in ents[0]) && !/123\.45/.test(r2.raw), 'the newly chosen option\'s hidden price stays hidden');
  const st = await R({ action: 'staff-get', projectId: 'PJA' }, PM);
  assert.strictEqual(st.data.requests.find(x => x.id === reqId).answers.length, 2, 'every answer kept (who / when)');
  assert.strictEqual(RESEND.length + TEXTS.length, 0);
});
await t('💬 a question → the request\'s thread + one 💬 Job Messages post with a 🔔 for the job\'s PM (never a text / e-mail); a bid → the estimator', async () => {
  const r = await R({ action: 'ask', requestId: reqId, text: 'Is the gray one in stock?', name: 'Ann Alpha' }, A);
  assert.strictEqual(r.status, 200, r.raw);
  assert.ok(r.data.requests.find(x => x.id === reqId).thread.some(m => m.text === 'Is the gray one in stock?'));
  const msgs = get('gc_job_messages') || [];
  assert.strictEqual(msgs.length, 1);
  const m = msgs[0];
  assert.ok(m.pid === 'PJA' && m.notify.length === 1 && m.notify[0].e === 'pm.one@grayco-cs.test' && m.notify[0].why === 'mention' && /Kitchen backsplash/.test(m.text), JSON.stringify(m));
  const who = fn._hs.tellWho({ users: USERS }, PROJECTS[3]);
  assert.deepStrictEqual(who.map(w => w.email), ['est.one@grayco-cs.test'], 'bidding → the estimator');
  const nobody = fn._hs.tellWho({ users: USERS }, { id: 'X', status: 'Active' });
  assert.deepStrictEqual(nobody.map(w => w.email), ['office.one@grayco-cs.test'], 'unassigned → the office');
  const rep = await R({ action: 'staff-reply', projectId: 'PJA', requestId: reqId, text: 'Yes — in stock this week.' }, PM);
  assert.strictEqual(rep.status, 200, rep.raw);
  const v = await R({ action: 'view' }, A);
  assert.ok(v.data.requests.find(x => x.id === reqId).thread.some(t2 => t2.who === 'GrayCo' && /in stock this week/.test(t2.text)));
  assert.strictEqual(RESEND.length + TEXTS.length, 0, 'nothing sent');
});
await t('staff by role: admin / office / estimator / the job\'s PM; another PM, crew and a super get no screen (and no prices)', async () => {
  assert.strictEqual((await R({ action: 'staff-get', projectId: 'PJA' }, OFF)).status, 200);
  for (const [h, n] of [[PM2, 'another PM'], [CREW, 'crew'], [SUPER, 'super']]) {
    const r = await R({ action: 'staff-get', projectId: 'PJA' }, h);
    assert.strictEqual(r.status, 403, n + ' ' + r.raw); assert.ok(!/123\.45/.test(r.raw));
  }
  assert.strictEqual((await R({ action: 'staff-get', projectId: 'PJA' }, {})).status, 401);
  assert.strictEqual((await R({ action: 'staff-get', projectId: 'PJA' }, { 'x-portal-token': LINK_A })).status, 401, 'a portal link is not a staff sign-in');
});
await t('⏳ the 6-month chip on staff views; ✅ Keep re-stamps the date and records who; ✏️ Update keeps the old price in its history', async () => {
  const s1 = await R({ action: 'staff-entry-save', projectId: 'PJA', entry: { cat: 'paint', area: 'Hall', libId: 'lib_old', brand: 'Demo Paints', product: 'Interior Satin', color: 'Oat', price: 41.5, unit: 'gal', status: 'existing' } }, PM);
  assert.strictEqual(s1.status, 200, s1.raw);
  const e = s1.data.entries.find(x => x.area === 'Hall');
  assert.strictEqual(e.priceAge, '⏳ Price from Mar 2026 — verify or keep', JSON.stringify(e));
  assert.ok(s1.data.stale.some(x => x.id === 'lib_old' && /Mar 2026/.test(x.label)));
  const v = await R({ action: 'view' }, A);
  assert.ok(!/⏳|verify or keep|Mar 2026/.test(v.raw), 'never on the customer side');
  const k = await R({ action: 'price-keep', libId: 'lib_old' }, OFF);
  assert.strictEqual(k.status, 200, k.raw);
  const rec = get('selectionLibrary').find(x => x.id === 'lib_old');
  assert.ok(rec.price === 41.5 && rec.priceAt === new Date(NOW).toISOString() && rec.priceKeptBy === 'Olive Office' && rec.priceKeeps[0].was === '2026-03-02T12:00:00.000Z', JSON.stringify(rec));
  assert.strictEqual(HS.priceAge(rec, NOW), null);
  const s2 = await R({ action: 'staff-get', projectId: 'PJA' }, PM);
  assert.strictEqual(s2.data.entries.find(x => x.area === 'Hall').priceAge, '', 'the chip is gone after Keep');
  const u = await R({ action: 'price-update', libId: 'lib_new', price: '44.25', unit: 'gal' }, PM);
  assert.strictEqual(u.status, 200, u.raw);
  const nr = get('selectionLibrary').find(x => x.id === 'lib_new');
  assert.ok(nr.price === 44.25 && nr.priceHistory[0].price === 42 && nr.priceBy === 'Pat Manager', JSON.stringify(nr));
  assert.strictEqual((await R({ action: 'price-keep', libId: 'lib_noprice' }, OFF)).status, 404, 'no price → nothing to keep (never invent one)');
  assert.strictEqual((await R({ action: 'price-keep', libId: 'lib_old' }, CREW)).status, 403);
});
await t('two saves to the same house at the same moment both land; two houses never touch each other', async () => {
  const before = PATCH_CONFLICTS;
  const [x, y] = await Promise.all([
    R({ action: 'staff-entry-save', projectId: 'PJA', entry: { cat: 'floors', area: 'Den', product: 'LVP one', status: 'existing' } }, PM),
    R({ action: 'entry-save', entry: { cat: 'cabinets', area: 'Kitchen', product: 'Shaker', color: 'White', status: 'wanted' } }, A2)]);
  assert.strictEqual(x.status, 200, x.raw); assert.strictEqual(y.status, 200, y.raw);
  const ents = get(homeKeyA).entries;
  assert.ok(ents.some(e => e.area === 'Den') && ents.some(e => e.product === 'Shaker'), 'both kept');
  void before;   /* whether they really collided depends on the machine's timing — what counts: both kept (above) */
  await R({ action: 'entry-save', entry: { cat: 'siding', product: 'Bravo siding', status: 'existing' } }, B);
  const kb = HS.kvKey(HS.propKey(PROJECTS[2]));
  assert.ok(KV[kb] && kb !== homeKeyA && !get(kb).entries.some(e => e.area === 'Den'));
  assert.ok(get(homeKeyA).entries.some(e => e.area === 'Den'), 'house A unchanged by house B');
});
await t('preview links are read-only; bad input is refused', async () => {
  assert.strictEqual((await R({ action: 'entry-save', preview: true, entry: { cat: 'paint', product: 'x' } }, A)).status, 403);
  assert.strictEqual((await R({ action: 'photo', dataUrl: 'data:text/html;base64,PHNjcmlwdD4=' }, A)).status, 400);
  assert.strictEqual((await R({ action: 'nope' }, A)).status, 400);
  const r = await R({ action: 'entry-save', entry: { cat: '<script>', product: '<img src=x onerror=1>Paint', status: 'x' } }, A);
  assert.strictEqual(r.status, 200); assert.ok(!/<img|<script/.test(r.raw));
});
await t('the customer view never carries a hidden price anywhere in this run', async () => {
  ALL.filter(x => x.hd['x-portal-token'] || x.hd['x-portal-session']).forEach(x => { assert.ok(!/123\.45|"vendor"|staffNote|priceAge|libId/.test(x.raw), x.b.action + ': ' + x.raw.slice(0, 300)); });
});
await t('static: no alert / confirm / prompt, no navy, no timers calling the cloud, no model names, no QuickBooks wording', async () => {
  for (const f of ['homesel-ui.js', 'homesel-portal.js', 'homesel-core.js', 'netlify/functions/homesel.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/\b(alert|confirm|prompt)\s*\(/.test(src), f + ': dialog');
    assert.ok(!/#0F1D2F|#1A3A5F|#0f2440|#1e3a5f|navy/i.test(src), f + ': navy');
    assert.ok(!/setInterval\s*\(/.test(src) && !/setTimeout\s*\(\s*(function\s*\(\)\s*\{\s*)?(load|call|api|pull)/.test(src), f + ': timer');
    assert.ok(!/claude|anthropic|gpt-|openai|gemini|sonnet|opus|haiku/i.test(src), f + ': model name');
    assert.ok(!/quickbooks|\bqbo?\b/i.test(src), f + ': QuickBooks wording');
  }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.strictEqual(html.split('src="homesel-ui.js"').length, 2, 'loaded once');
  assert.ok(html.indexOf('src="homesel-ui.js"') > html.indexOf('<script id="gc-patch-portalchoices">'), 'after patch PORTALCHOICES');
  const portal = fs.readFileSync(path.join(ROOT, 'portal.html'), 'utf8');
  assert.ok(/homesel-core\.js/.test(portal) && /homesel-portal\.js/.test(portal));
});
console.log((failed ? 'FAILED ' : 'OK ') + passed + '/' + (passed + failed));
process.exit(failed ? 1 : 0);
