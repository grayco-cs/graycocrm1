// portalsec_world.mjs — the made-up world of the portal sign-in tests (test_PORTALLIMIT_fn, test_FIRSTCODE_fn): the REAL portal-access.js / portal.js
// of the repo in argv[2] on an in-memory database with real unique keys (a second row with the same id = 409), made-up people only; data-entry
// mode ON and 11:40 PM Central for the whole run. Nothing leaves this computer.
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || '.'), F = ROOT + '/netlify/functions/';
for (const k of ['URL', 'DEPLOY_PRIME_URL', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'PORTAL_MAIL_OFF', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'ANTHROPIC_API_KEY']) delete process.env[k];
Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_KEY: 'made-up', SUPABASE_ANON_KEY: 'made-up', RESEND_API_KEY: 're_made_up', TZ: 'America/Chicago' });
const say = console.log, R = []; console.log = console.warn = console.error = () => {};
const ok = (n, c, i) => { R.push(!!c); say((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
/* the clock: 11:40 PM Central; tick(ms) moves it */
const RD = Date; let off = RD.parse('2026-12-29T05:40:00Z') - RD.now(); const tick = ms => { off += ms; };
globalThis.Date = class extends RD { constructor(...a){ if (a.length) super(...a); else super(RD.now() + off); } static now(){ return RD.now() + off; } };
/* the database */
const HITS = { on: false, n: {} }, T = {}, MAIL = [], TEXT = [], PK = { gc_kv: 'key', gc_guard_kv: 'key', gc_lead_inbox_kv: 'key', gc_portal_login: 'login', gc_portal: 'token' };
const hit = (r, k, c) => { const v = r[k] == null ? null : r[k]; let m; if (c === 'is.null') return v === null; if (c === 'not.is.null') return v !== null; if ((m = /^(eq|neq|gt|gte|lt|lte)\.(.*)$/s.exec(c))) { const a = String(v), b = m[2]; return m[1] === 'eq' ? a === b : m[1] === 'neq' ? a !== b : v === null ? false : m[1] === 'gt' ? a > b : m[1] === 'gte' ? a >= b : m[1] === 'lt' ? a < b : a <= b; }
  if ((m = /^in\.\((.*)\)$/s.exec(c))) return m[1].split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(v)); if ((m = /^cs\.(.*)$/s.exec(c))) return JSON.parse(m[1]).every(x => (v || []).includes(x)); if ((m = /^like\.(.*?)[*%]?$/s.exec(c))) return String(v).startsWith(m[1]); return true; };
const J = (b, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(String(url && url.url || url)), me = (o.method || 'GET').toUpperCase(); await new Promise(r => setTimeout(r, 1 + Math.random() * 4));
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(o.body)); return J({ id: 'm' + MAIL.length }); }
  if (u.host === 'api.twilio.com') { TEXT.push(String(o.body)); return J({ sid: 'SM' + String(TEXT.length).padStart(32, '0') }); }
  if (u.host !== 'db.test') return J({}, 404);
  if (u.pathname === '/auth/v1/user') { const a = String((o.headers || {}).Authorization || ''); return /good-admin/.test(a) ? J({ id: 'ua', email: 'owner@grayco-cs.com' }) : /good-pm/.test(a) ? J({ id: 'up', email: 'pam@grayco-cs.com' }) : J({}, 401); }
  if (u.pathname.startsWith('/auth/')) return J({ error: 'no' }, 400); if (u.pathname.startsWith('/storage/')) return J([]); if (u.pathname.includes('/rpc/')) { if (!HITS.on || !/gc_guard_hit/.test(u.pathname)) return J(1); const b = JSON.parse(o.body), k = b.p_k + '|' + Math.floor(Date.now() / 1000 / b.p_win); return J(HITS.n[k] = (HITS.n[k] || 0) + (b.p_n == null ? 1 : b.p_n)); }   /* HITS.on: the send counts for real (the 3 a day to one person) */
  const t = u.pathname.split('/').pop(), L = T[t] = T[t] || [], pk = PK[t] || 'id', q = [...u.searchParams].filter(([k]) => !['select', 'order', 'limit', 'on_conflict', 'offset', 'or'].includes(k)), rows = L.filter(r => q.every(([k, c]) => hit(r, k, c)));
  const at = new Date().toISOString(), pref = String((o.headers || {}).Prefer || '');
  if (me === 'GET') { let l = rows.slice(); const [c, d] = (u.searchParams.get('order') || '').split('.'); if (c) l.sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : 1) * (d === 'desc' ? -1 : 1)); return J(l.slice(0, +u.searchParams.get('limit') || 1e6)); }
  const b = JSON.parse(o.body || '{}'); if (me === 'PATCH') { rows.forEach(r => Object.assign(r, b)); return J(rows); } if (me === 'DELETE') return J([]);
  const out = []; for (const x of [].concat(b)) { const e = x[pk] == null ? null : L.find(r => r[pk] === x[pk]); if (e) { if (/ignore/.test(pref)) continue; if (!/merge/.test(pref)) return J({ code: '23505' }, 409); Object.assign(e, x); out.push(e); } else { const n = { created_at: at, updated_at: at, ...x }; L.push(n); out.push(n); } } return J(out, 201);
};
const kv = (k, v) => { T.gc_kv = (T.gc_kv || []).filter(r => r.key !== k); T.gc_kv.push({ key: k, value: v, updated_at: new Date().toISOString() }); };
const tk = c => (c + 'k'.repeat(43)).slice(0, 43);
function world(){
  HITS.n = {}; try { require(F + '_lib/personwall.js')._reset(); } catch (e) {}
  for (const k of Object.keys(T)) T[k] = []; MAIL.length = TEXT.length = 0;
  kv('gc_automation_pause', { on: true }); kv('invs', []);
  kv('users', [{ id: 'ua', name: 'Owner One', email: 'owner@grayco-cs.com', role: 'Admin', active: true }, { id: 'up', name: 'Pam Pm', email: 'pam@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'uo', name: 'Olive Office', email: 'olive@grayco-cs.com', role: 'Office', active: true }]);
  kv('customers', [{ id: 'c1', name: 'Pat Sample', firstName: 'Pat', email: 'pat@example.com', phone: '901-555-0142' }, { id: 'c2', name: 'Harbor Sample Construction, LLC', company: 'Harbor Sample Construction, LLC', email: 'ap@harbor.example' },
    { id: 'c3', name: 'Lee Couple', firstName: 'Lee', email: 'lee@example.com' }, { id: 'c4', name: 'Oak Sample Apartments', company: 'Oak Sample Apartments', email: 'office@oak.example', phone: '901-555-0150' }, { id: 'c5', name: 'Quinn Phoneonly', firstName: 'Quinn', phone: '901-555-0160' }]);
  const j = (id, client, x) => ({ id, name: 'Job ' + id, client, address: id + ' Sample St, Memphis', status: 'Active', contract: 48000, pm: 'Pam Pm', ...x });
  kv('projects', [j('P1', 'Pat Sample', { clientEmail: 'pat@example.com', clientPhone: '901-555-0142' }), j('P2', 'Harbor Sample Construction, LLC', { clientEmail: 'ap@harbor.example' }), j('P3', 'Lee Couple', { clientEmail: 'lee@example.com', email: 'sam@example.com' }),
    j('A1', 'Oak Sample Apartments', { clientEmail: 'office@oak.example', clientPhone: '901-555-0150', customerId: 'c4' }), j('A2', 'Oak Sample Apartments', { clientEmail: 'office@oak.example', customerId: 'c4' }), j('A3', 'Oak Sample Apartments', { customerId: 'c4' }), j('P5', 'Quinn Phoneonly', { clientPhone: '901-555-0160' })]);
  T.gc_staff = [{ id: 's1', email: 'owner@grayco-cs.com', name: 'Owner One', role: 'admin', active: true }, { id: 's2', email: 'pam@grayco-cs.com', name: 'Pam Pm', role: 'staff', active: true }];
  T.gc_portal = ['P1', 'P2', 'P3', 'A1', 'A2', 'A3', 'P5'].map((p, i) => ({ token: tk('L' + i), project_id: p, revoked: false }));
  try { PA._reset && PA._reset(); PA._t && PA._t._reset(); } catch (e) {}
}
const PA = require(F + 'portal-access.js'), PO = require(F + 'portal.js'); let ipn = 0;
const call = async (H, b, h = {}) => { const r = await H({ httpMethod: 'POST', headers: { origin: 'https://portal.grayco-cs.com', 'x-nf-client-connection-ip': h.ip || '203.0.113.' + (++ipn % 250), ...(h.s ? { 'x-portal-session': h.s } : {}), ...(h.t ? { 'x-portal-token': h.t } : {}), ...(h.staff ? { authorization: 'Bearer ' + h.staff } : {}) }, queryStringParameters: {}, body: JSON.stringify(b) }); let d = {}; try { d = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, d, raw: r.body || '' }; };
const acc = (b, h) => call(PA.handler, b, h), view = (pid, s, t) => call(PO.handler, { action: 'view', projectId: pid }, { s, t }), pw = (who, password, h) => acc({ action: 'signin-password', email: who, password }, h);
const codeOf = m => (/>\s*(\d{6})\s*</.exec(m && m.html || '') || [])[1]; const lastCode = to => codeOf(MAIL.filter(m => [].concat(m.to).includes(to)).pop());
const verify = (who, code, x, h) => acc({ action: 'signin-verify', who, code, first: true, ...x }, h);
async function firstTime(who, word, own, to){ await pw(who, word); const v = await verify(who, lastCode(to || who)); const c = await acc({ action: 'c-password', password: own }, { s: v.d.session }); return { v, c, s: v.d.session }; }
export { HITS, RD, say, ok, R, tick, T, MAIL, TEXT, kv, tk, world, PA, PO, call, acc, view, pw, codeOf, lastCode, verify, firstTime };
