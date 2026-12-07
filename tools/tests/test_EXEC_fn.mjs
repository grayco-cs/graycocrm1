// test_EXEC_fn.mjs [build-dir] — patch EXEC, the server side: Owners and Executives (netlify/functions/_lib/exec.js, exec-admin.js,
// staff-admin.js, texts.js, partner-api.js, automation-pause.js, send-email.js, missed-call.js, exec-watch-scheduled.js, _lib/owners.js).
//   Made-up people, a mocked Supabase (sign-in, gc_staff with the tier columns, gc_exec_audit / gc_exec_holds, auth admin) in this
//   process; texts to the Owners are recorded, never sent. Nothing leaves this computer.
//   A. who: tierOf / can — an Owner every switch, an Executive only what an Owner turned on; before docs/executive-role.sql every admin is an Owner
//   B. 💎 Team access (staff-admin): an Executive without the Team switch is refused; with it: adds staff, never an admin, never touches an Owner
//   C. exec-admin: an Owner makes an Executive (title, switches); an Executive never makes an Owner, never changes switches; before the SQL → 409
//   D. 🔒 Lock: an Owner locks an Executive (gc_staff off + sign-in banned + Owners texted) → every staff check refuses them; by text "LOCK <code>"
//      from an Owner's cell; a text from anyone else does nothing; an Executive cannot lock
//   E. owner alert routing (texts.js owners / alerts / callchain): refused for an Executive, unchanged for an Owner and the office
//   F. secrets: a new API code (partner-api create) → Owners only (an Executive even with the keys switch, the office and a PM are refused);
//      the codes list needs the keys switch
//   G. exports: an Executive without the Export switch is refused; with it allowed, audited, and the Owners get a text
//   H. mass customer messages: an Executive's 11th news e-mail in 10 minutes is HELD (202), the Owners get a text; an approved hold lets it go
//   I. destructive tools: data-entry mode (automation-pause) needs the purge switch for an Executive; an Owner as before
//   J. an Executive is never Owner 1 / Owner 2 (owners.js) — the owners' texts stay with the Owners
//   K. exec-watch-scheduled: a held bulk change (made by the database) → one text to the Owners, marked as told
//   L. 🔒 Lock cuts everything: every session revoked, the API codes they made off, their portal sessions and Google connection
//      off (someone else's untouched); Unlock brings Team access and sign-in back but NOT the codes / connections
//   M. terminated: an Executive marked terminated / offboarded in Employees is locked with no extra tap (exec-admin, the 10-minute
//      watch, or the database's pending mark) → "Locked (terminated)"; unlock refused while still terminated; a PM let go: untouched
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', CRM_URL: 'https://crm.grayco-cs.com', RESEND_API_KEY: 're_test_only' });
['OWNER_EMAILS', 'LEAD_ADMINS', 'STAFF_EMAILS', 'SUPABASE_SERVICE_ROLE_KEY', 'SMS_ALERTS_OFF', 'EXEC_WATCH_OFF'].forEach(k => delete process.env[k]);

let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const section = t => console.log('== ' + t);

/* ── the mocked Supabase: a few tables, PostgREST-ish filters ── */
const T = { gc_staff: [], gc_exec_audit: [], gc_exec_holds: [], gc_kv: [], gc_lead_inbox_kv: [], gc_portal_session: [] };
const RPC = [];
let READY = true;   /* docs/executive-role.sql has run (the tier columns exist) */
const AUTHU = [], BANS = {};
let seq = 0;
function resetStaff(){
  T.gc_staff = [
    { email: 'own1@grayco-cs.com', name: 'Owner A', role: 'admin', active: true },
    { email: 'own2@grayco-cs.com', name: 'Owner B', role: 'admin', active: true },
    { email: 'gm@grayco-cs.com', name: 'Demo GM', role: 'admin', active: true, admin_tier: 'executive', exec_title: 'General Manager', exec_grants: {}, exec_code: 'XGM12', exec_locked_at: null },
    { email: 'coo@grayco-cs.com', name: 'Demo COO', role: 'admin', active: true, admin_tier: 'executive', exec_title: 'COO', exec_grants: { team: true, keys: true, export: true, purge: true }, exec_code: 'XCO34', exec_locked_at: null },
    { email: 'office@grayco-cs.com', name: 'Office', role: 'staff', active: true, profile: 'office' },
    { email: 'pm@grayco-cs.com', name: 'Demo PM', role: 'staff', active: true, profile: 'pm' },
    { email: 'pm2@grayco-cs.com', name: 'Demo PM2', role: 'staff', active: true, profile: 'pm' }
  ].map(r => READY ? Object.assign({ admin_tier: null, exec_title: null, exec_grants: {}, exec_code: null, exec_locked_at: null }, r) : (({ admin_tier, exec_title, exec_grants, exec_code, exec_locked_at, ...x }) => x)(r));
  T.gc_exec_audit = []; T.gc_exec_holds = [];
  AUTHU.length = 0; T.gc_staff.forEach((r, i) => AUTHU.push({ id: 'auth-' + i, email: r.email })); for (const k in BANS) delete BANS[k];
}
const USERS = [
  { id: 'U1', name: 'Owner A', email: 'own1@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', phone: '9015550101', active: true },
  { id: 'U2', name: 'Owner B', email: 'own2@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 2', phone: '9015550102', active: true },
  { id: 'U3', name: 'Demo GM', email: 'gm@grayco-cs.com', role: 'Admin', adminTier: 'executive', phone: '9015550103', active: true },
  { id: 'U4', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', phone: '9015550104', active: true },
  { id: 'U5', name: 'Office', email: 'office@grayco-cs.com', role: 'Office', phone: '9015550105', active: true }
];
function res(status, body){ const t = typeof body === 'string' ? body : JSON.stringify(body); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t, headers: { get: () => 'application/json' } }; }
const dv = v => decodeURIComponent(String(v || ''));
function filt(rows, q){
  for (const [k, v0] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    const v = String(v0);
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dv(v.slice(3)));
    else if (v.startsWith('gte.')) rows = rows.filter(r => String(r[k] || '') >= dv(v.slice(4)));
    else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    else if (v.startsWith('in.')) { const l = dv(v.slice(3)).replace(/^\(|\)$/g, '').split(','); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
const NOTEXIST = ['admin_tier', 'exec_title', 'exec_grants', 'exec_code', 'exec_locked_at'];
global.fetch = async function(url, opts){
  opts = opts || {}; const u = new URL(String(url)); const m = (opts.method || 'GET').toUpperCase();
  const h = opts.headers || {}; const auth = String(h.Authorization || h.authorization || '');
  if (/api\.twilio\.com|api\.resend\.com/.test(u.host)) return res(201, { sid: 'SMx', id: 'em' });
  if (u.pathname === '/auth/v1/user') { const e = auth.replace(/^Bearer tok-/, ''); return /@/.test(e) ? res(200, { id: 'id-' + e, email: e }) : res(401, { msg: 'JWT expired' }); }
  if (u.pathname === '/auth/v1/admin/users' && m === 'GET') return res(200, { users: AUTHU });
  const um = /^\/auth\/v1\/admin\/users\/(.+)$/.exec(u.pathname);
  if (um && m === 'PUT') { const b = JSON.parse(opts.body || '{}'); BANS[dv(um[1])] = b.ban_duration; return res(200, {}); }
  if (u.pathname.startsWith('/auth/v1/')) return res(200, {});
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm && tm[1] in T) {
    const tb = tm[1];
    if (!READY && (tb === 'gc_exec_audit' || tb === 'gc_exec_holds')) return res(404, { code: 'PGRST205', message: 'schema cache' });
    if (m === 'GET') return res(200, filt(T[tb], u.searchParams));
    let b = {}; try { b = JSON.parse(opts.body || '{}'); } catch (e) {}
    if (m === 'PATCH') {
      if (!READY && tb === 'gc_staff' && Object.keys(b).some(k => NOTEXIST.includes(k))) return res(400, { message: "Could not find the 'admin_tier' column of 'gc_staff' in the schema cache" });
      const hit = filt(T[tb], u.searchParams); hit.forEach(r => Object.assign(r, b)); return res(200, hit);
    }
    if (m === 'POST') {
      const rows = (Array.isArray(b) ? b : [b]).map(r => Object.assign({ id: ++seq, at: new Date().toISOString() }, r));
      rows.forEach(r => { const kk = r.key ? 'key' : r.email && tb === 'gc_staff' ? 'email' : null; const ex = kk ? T[tb].find(x => x[kk] === r[kk]) : null; if (ex) Object.assign(ex, r); else T[tb].push(r); });
      return res(201, rows);
    }
    if (m === 'DELETE') { const hit = filt(T[tb], u.searchParams); T[tb] = T[tb].filter(r => !hit.includes(r)); return res(204, ''); }
  }
  if (u.pathname === '/rest/v1/rpc/gc_exec_end_sessions') { const b = JSON.parse(opts.body || '{}'); RPC.push(b.p_email); return res(200, 3); }
  if (/^\/rest\/v1\/rpc\//.test(u.pathname)) return res(200, true);
  if (/^\/rest\/v1\//.test(u.pathname)) return res(m === 'GET' ? 200 : 201, []);
  return res(200, {});
};
const tok = e => 'tok-' + e;
const ev = (who, method, qs, body) => ({ httpMethod: method, headers: Object.assign({ origin: 'https://crm.grayco-cs.com' }, who ? { authorization: 'Bearer ' + tok(who) } : {}), queryStringParameters: qs || {}, body: body == null ? '' : JSON.stringify(body) });
async function call(h, e){ const r = await h(e); let b = {}; try { b = JSON.parse(r.body || '{}'); } catch (x) {} return { code: r.statusCode, body: b }; }

const E = require(FN + '/_lib/exec.js');
const TEXTS = [];
E._D.text = async (emails, text) => { TEXTS.push({ to: emails.slice().sort(), text }); return { sent: emails.length }; };
E._D.people = async () => ({ users: USERS, staff: T.gc_staff });
const fresh = () => { Object.keys(require.cache).forEach(k => { if (/_lib\/exec\.js$/.test(k)) { const X = require.cache[k].exports; ['own1@grayco-cs.com', 'own2@grayco-cs.com', 'gm@grayco-cs.com', 'coo@grayco-cs.com', 'office@grayco-cs.com', 'pm@grayco-cs.com', 'pm2@grayco-cs.com'].forEach(X.forget); } }); };
resetStaff(); fresh();

/* ── A ── */
section('A. who');
{
  const o = E.tierOf(T.gc_staff[0]), g = E.tierOf(T.gc_staff[2]), c = E.tierOf(T.gc_staff[3]), pm = E.tierOf(T.gc_staff[5]);
  ok(o.owner && o.admin && !o.exec, 'an admin with no tier is an Owner');
  ok(g.exec && g.admin && !g.owner && g.title === 'General Manager', 'an Executive is an admin, not an Owner, with a title');
  ok(E.GRANTS.every(k => E.can(o, k)), 'an Owner has every owner-only switch');
  ok(E.GRANTS.every(k => !E.can(g, k)), 'an Executive with no switches: none of the owner-only areas');
  ok(E.can(c, 'team') && E.can(c, 'export') && !E.can(c, 'pay'), 'an Executive gets exactly the switches an Owner turned on');
  ok(!pm.admin && !E.can(pm, 'team'), 'a PM is not an admin');
  ok(E.tierOf({ email: 'x@grayco-cs.com', role: 'admin', active: true }).owner === true, 'before docs/executive-role.sql (no admin_tier column) every admin is an Owner');
  ok(E.tierOf({ email: 'x@grayco-cs.com', role: 'admin', active: false, admin_tier: 'executive', exec_locked_at: '2026-12-07' }).admin === false, 'a locked (inactive) Executive is not an admin');
  const SR = require(FN + '/_lib/staff-role.js');
  ok(SR.isAdmin({ role: 'admin', email: 'gm@grayco-cs.com' }) === true, 'the shared "is an admin" rule lets an Executive in (gc_staff role admin)');
}

/* ── B ── */
section('B. 💎 Team access (staff-admin)');
{
  const SA = require(FN + '/staff-admin.js').handler;
  let r = await call(SA, ev('gm@grayco-cs.com', 'GET', { action: 'list' }));
  ok(r.code === 200 && Array.isArray(r.body.staff), 'an Executive sees the Team access list (any admin may)', r);
  r = await call(SA, ev('gm@grayco-cs.com', 'POST', {}, { action: 'add', email: 'new@grayco-cs.com', name: 'New', role: 'staff' }));
  ok(r.code === 403 && /Owner-only/.test(r.body.error), 'an Executive WITHOUT the Team switch cannot add a sign-in', r);
  r = await call(SA, ev('gm@grayco-cs.com', 'POST', {}, { action: 'remove', email: 'pm@grayco-cs.com' }));
  ok(r.code === 403, '… nor remove one', r);
  r = await call(SA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'add', email: 'new2@grayco-cs.com', name: 'New', role: 'admin' }));
  ok(r.code === 403 && /cannot add an admin/.test(r.body.error), 'an Executive WITH the Team switch still cannot add an admin (an Owner)', r);
  r = await call(SA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'reset', email: 'own1@grayco-cs.com' }));
  ok(r.code === 403 && /Owner/.test(r.body.error), '… nor reset an Owner\'s password', r);
  r = await call(SA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'remove', email: 'own2@grayco-cs.com' }));
  ok(r.code === 403, '… nor remove an Owner', r);
  r = await call(SA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'start-password', all: true, password: 'abcdefghijk' }));
  ok(r.code === 403, '… nor set a starting password for everyone', r);
  r = await call(SA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'add', email: 'hire@grayco-cs.com', name: 'Hire', role: 'staff' }));
  ok(r.code === 200 && r.body.ok, 'an Executive WITH the Team switch adds a staff sign-in', r);
  ok(T.gc_exec_audit.some(a => a.actor_email === 'coo@grayco-cs.com' && /team:add/.test(a.action)), '… and it is in the Executive activity log');
  r = await call(SA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'add', email: 'own3@grayco-cs.com', name: 'Owner C', role: 'admin' }));
  ok(r.code === 200 && r.body.role === 'admin', 'an Owner adds an Owner as before', r);
  r = await call(SA, ev('gm@grayco-cs.com', 'GET', { action: 'me' }));
  ok(r.code === 200 && r.body.tier && r.body.tier.exec === true && r.body.tier.title === 'General Manager', '"who am I" tells the Executive their tier', r.body);
}

/* ── C ── */
section('C. exec-admin: making Owners and Executives');
resetStaff(); fresh();
{
  const XA = require(FN + '/exec-admin.js').handler;
  let r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'pm@grayco-cs.com', tier: 'executive', title: 'Operations Manager', grants: { export: true } }));
  const row = T.gc_staff.find(x => x.email === 'pm@grayco-cs.com');
  ok(r.code === 200 && row.role === 'admin' && row.admin_tier === 'executive' && row.exec_title === 'Operations Manager' && row.exec_grants.export === true && row.exec_grants.team === false && /^X[A-Z2-9]{4}$/.test(row.exec_code), 'an Owner makes a PM an Executive (title, switches, a lock code)', row);
  ok(TEXTS.some(t => /Operations Manager/.test(t.text) && t.to.join() === 'own1@grayco-cs.com,own2@grayco-cs.com'), 'the Owners get a text about it');
  r = await call(XA, ev('gm@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'pm2@grayco-cs.com', tier: 'owner' }));
  ok(r.code === 403 && /Owner/.test(r.body.error), 'an Executive can never make an Owner', r);
  r = await call(XA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'gm@grayco-cs.com', tier: 'owner' }));
  ok(r.code === 403, '… not even with the Team switch, not even another Executive', r);
  r = await call(XA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'own2@grayco-cs.com', tier: 'staff' }));
  ok(r.code === 403 && T.gc_staff.find(x => x.email === 'own2@grayco-cs.com').role === 'admin', 'an Executive can never remove an Owner', r);
  r = await call(XA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'pm2@grayco-cs.com', tier: 'executive', title: 'Estimating Director', grants: { pay: true } }));
  ok(r.code === 403 && /switches/.test(r.body.error), 'an Executive with the Team switch cannot hand out owner-only switches', r);
  r = await call(XA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'pm2@grayco-cs.com', tier: 'executive', title: 'Estimating Director' }));
  ok(r.code === 200 && T.gc_staff.find(x => x.email === 'pm2@grayco-cs.com').admin_tier === 'executive', '… but can make an Executive (all switches off)', r);
  r = await call(XA, ev('gm@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'pm2@grayco-cs.com', tier: 'staff' }));
  ok(r.code === 403, 'an Executive WITHOUT the Team switch cannot make or remove Executives', r);
  r = await call(XA, ev('gm@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'gm@grayco-cs.com', tier: 'executive', title: 'GM', grants: { pay: true, team: true } }));
  ok(r.code === 403 && !T.gc_staff.find(x => x.email === 'gm@grayco-cs.com').exec_grants.pay, 'an Executive cannot change their own switches', r);
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'own2@grayco-cs.com', tier: 'staff' }));
  ok(r.code === 200, 'an Owner may take Owner away from another Owner (not the last one)', r);
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'own1@grayco-cs.com', tier: 'staff' }));
  ok(r.code === 400 && /last Owner/.test(r.body.error), '… never the last Owner', r);
  r = await call(XA, ev('gm@grayco-cs.com', 'GET', { action: 'list' }));
  ok(r.code === 200 && r.body.ready === true && r.body.executives.some(x => x.email === 'gm@grayco-cs.com' && x.title === 'General Manager'), 'an Executive sees the Owners & Executives list', r.body);
  r = await call(XA, ev('gm@grayco-cs.com', 'GET', { action: 'activity' }));
  ok(r.code === 403, 'an Executive cannot see the Executive activity log', r);
  r = await call(XA, ev('own1@grayco-cs.com', 'GET', { action: 'activity' }));
  ok(r.code === 200 && Array.isArray(r.body.audit), 'an Owner sees the Executive activity log', r);
  r = await call(XA, ev('pm@grayco-cs.com', 'GET', { action: 'list' }));
  ok(r.code === 200, '(the PM made an Executive above now sees it too)', r);
  r = await call(XA, ev('office@grayco-cs.com', 'GET', { action: 'list' }));
  ok(r.code === 403, 'the office (not an admin) does not', r);
  READY = false; resetStaff(); fresh();
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'tier', email: 'pm@grayco-cs.com', tier: 'executive', title: 'GM' }));
  ok(r.code === 409 && /executive-role\.sql/.test(r.body.error) && T.gc_staff.find(x => x.email === 'pm@grayco-cs.com').role === 'staff', 'before docs/executive-role.sql: "run it first", nothing changed', r);
  r = await call(XA, ev('own1@grayco-cs.com', 'GET', { action: 'list' }));
  ok(r.code === 200 && r.body.ready === false && r.body.owners.length === 4 && !r.body.executives.length, '… the list says not turned on yet; every admin is an Owner', r.body);
  READY = true; resetStaff(); fresh();
}

/* ── D ── */
section('D. 🔒 Lock');
{
  const XA = require(FN + '/exec-admin.js').handler, SA = require(FN + '/staff-admin.js').handler;
  TEXTS.length = 0;
  let r = await call(XA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'lock', email: 'gm@grayco-cs.com' }));
  ok(r.code === 403, 'an Executive cannot lock anyone', r);
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'lock', email: 'own2@grayco-cs.com' }));
  ok(r.code === 400, 'an Owner is never locked this way', r);
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'lock', email: 'gm@grayco-cs.com' }));
  const g = T.gc_staff.find(x => x.email === 'gm@grayco-cs.com');
  ok(r.code === 200 && g.active === false && !!g.exec_locked_at, 'an Owner locks an Executive: Team access off at once', g);
  ok(BANS['auth-2'] === '876000h' && r.body.signInBlocked === true, '… the sign-in is banned (signed out everywhere: no session can refresh)', BANS);
  ok(TEXTS.some(t => /LOCKED/.test(t.text)), '… the Owners get a text');
  ok(T.gc_exec_audit.some(a => a.action === 'lock' && a.target === 'gm@grayco-cs.com'), '… and it is in the log');
  r = await call(SA, ev('gm@grayco-cs.com', 'GET', { action: 'me' }));
  ok(r.code === 403, 'a locked Executive is refused by every staff check', r);
  r = await call(XA, ev('own1@grayco-cs.com', 'GET', { action: 'list' }));
  ok(r.body.executives.some(x => x.email === 'gm@grayco-cs.com' && x.locked), 'the list shows them 🔒 Locked', r.body.executives);
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'unlock', email: 'gm@grayco-cs.com' }));
  ok(r.code === 200 && g.active === true && !g.exec_locked_at && BANS['auth-2'] === 'none', 'an Owner unlocks', g);
  E.forget('gm@grayco-cs.com');
  /* by text */
  const MC = require(FN + '/missed-call.js');
  const sent = [];
  let x = await E.smsLock('+19015550104', 'LOCK XCO34', (to, t) => sent.push(t));
  ok(x === null && T.gc_staff.find(r => r.email === 'coo@grayco-cs.com').active === true, '"LOCK <code>" from a cell that is not an Owner\'s does nothing (the normal text path goes on)');
  x = await E.smsLock('+19015550101', 'lock xco34', (to, t) => sent.push(t));
  ok(x && x.locked === true && T.gc_staff.find(r => r.email === 'coo@grayco-cs.com').active === false, '"LOCK <code>" from an Owner\'s cell locks that Executive', x);
  ok(sent.some(t => /locked/i.test(t)), '… and answers the Owner');
  x = await E.smsLock('+19015550102', 'LOCK General Manager', () => {});
  ok(x && x.locked === true && T.gc_staff.find(r => r.email === 'gm@grayco-cs.com').active === false, '"LOCK <title>" works when one Executive has that title', x);
  x = await E.smsLock('+19015550101', 'LOCK nobody', () => {});
  ok(x && x.locked === false, 'an unknown code: nothing is locked, the Owner is told', x);
  ok(typeof MC.handler === 'function', 'missed-call.js loads with the LOCK hook');
  resetStaff(); fresh();
}

/* ── E ── */
section('E. owner alert routing (texts.js)');
{
  ok(!!(await E.textsGate({ ok: true, email: 'coo@grayco-cs.com' }, { owners: '1' }, 'POST')), 'an Executive cannot change Owner 1 / Owner 2');
  ok(!!(await E.textsGate({ ok: true, email: 'coo@grayco-cs.com' }, { alerts: '1' }, 'POST')), '… nor the 📱 text alerts');
  ok(!!(await E.textsGate({ ok: true, email: 'gm@grayco-cs.com' }, { callchain: '1' }, 'POST')), '… nor the 📞 call order');
  ok((await E.textsGate({ ok: true, email: 'gm@grayco-cs.com' }, { owners: '1' }, 'GET')) === null, '… but sees them');
  ok((await E.textsGate({ ok: true, email: 'own1@grayco-cs.com' }, { owners: '1' }, 'POST')) === null, 'an Owner changes them as before');
  ok((await E.textsGate({ ok: true, email: 'office@grayco-cs.com' }, { alerts: '1' }, 'POST')) === null, 'the office as before');
  const TX = require(FN + '/texts.js').handler;
  const r = await call(TX, ev('gm@grayco-cs.com', 'POST', { owners: '1' }, { owner1: 'U3', owner2: '' }));
  ok(r.code === 403 && /Owner/.test(r.body.error), 'texts.js ?owners POST by an Executive → 403', r);
}

/* ── F ── */
section('F. secrets: API codes');
{
  const PA = require(FN + '/partner-api.js').handler;
  let r = await call(PA, ev('coo@grayco-cs.com', 'POST', { act: 'create' }, { partner: 'Demo Partner', scopes: ['lead'] }));
  ok(r.code === 403 && !r.body.key, 'an Executive — even with the keys switch — never makes (sees) an API code', r);
  r = await call(PA, ev('office@grayco-cs.com', 'POST', { act: 'create' }, { partner: 'Demo Partner', scopes: ['lead'] }));
  ok(r.code === 403 && !r.body.key, 'the office never does', r);
  r = await call(PA, ev('pm@grayco-cs.com', 'POST', { act: 'create' }, { partner: 'Demo Partner', scopes: ['lead'] }));
  ok(r.code === 403 && !r.body.key, 'a PM never does', r);
  r = await call(PA, ev('own1@grayco-cs.com', 'POST', { act: 'create' }, { partner: 'Demo Partner', scopes: ['lead'] }));
  ok(r.code === 200 && typeof r.body.key === 'string' && r.body.key.length > 10, 'an Owner makes one and sees it once', { code: r.code, err: r.body.error });
  r = await call(PA, ev('gm@grayco-cs.com', 'GET', { keys: '1' }));
  ok(r.code === 403, 'the codes list needs the keys switch (an Executive without it is refused)', r);
  r = await call(PA, ev('coo@grayco-cs.com', 'GET', { keys: '1' }));
  ok(r.code === 200 && Array.isArray(r.body.keys) && r.body.keys.every(k => !k.hash && !k.key), 'with the switch: the list (never a code or its hash)', r.body);
}

/* ── G ── */
section('G. exports');
{
  const XA = require(FN + '/exec-admin.js').handler;
  TEXTS.length = 0;
  let r = await call(XA, ev('gm@grayco-cs.com', 'POST', {}, { action: 'export', what: 'customers.csv' }));
  ok(r.code === 403 && /Exports/.test(r.body.error), 'an Executive without the Export switch: no export', r);
  r = await call(XA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'export', what: 'GrayCo full backup.json' }));
  ok(r.code === 200 && r.body.ok, 'with it: allowed', r);
  ok(TEXTS.some(t => /exported/.test(t.text) && /COO/.test(t.text) && t.to.length === 2), '… and the Owners get a text', TEXTS);
  ok(T.gc_exec_audit.some(a => a.action === 'export' && /full backup/.test(a.target)), '… and it is logged');
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'export', what: 'x.csv' }));
  ok(r.code === 200 && TEXTS.filter(t => /exported/.test(t.text)).length === 1, 'an Owner exports without any text', r);
  r = await call(XA, ev('pm@grayco-cs.com', 'POST', {}, { action: 'export', what: 'x.csv' }));
  ok(r.code === 200, 'others: the screen decides, as before (this only adds the Executive rule)', r);
}

/* ── H ── */
section('H. mass customer messages');
{
  TEXTS.length = 0; T.gc_exec_audit = [];
  const who = { ok: true, email: 'coo@grayco-cs.com' };
  let held = null;
  for (let i = 0; i < 10; i++) { const g = await E.massGate(who, 'email', 1); if (g) { held = g; break; } }
  ok(held === null, 'ten customer e-mails in 10 minutes go');
  held = await E.massGate(who, 'email', 1);
  ok(held && held.status === 202 && held.held, 'the 11th is HELD for an Owner', held);
  ok(T.gc_exec_holds.some(h => h.kind === 'mass_email' && h.status === 'held'), '… recorded in gc_exec_holds');
  ok(TEXTS.some(t => /Held for an Owner/.test(t.text)), '… and the Owners get a text', TEXTS);
  ok((await E.massGate({ ok: true, email: 'own1@grayco-cs.com' }, 'email', 50)) === null, 'an Owner is never held');
  const XA = require(FN + '/exec-admin.js').handler;
  const id = T.gc_exec_holds.find(h => h.kind === 'mass_email').id;
  let r = await call(XA, ev('coo@grayco-cs.com', 'POST', {}, { action: 'decide', id, approve: true }));
  ok(r.code === 403, 'an Executive cannot approve their own hold', r);
  r = await call(XA, ev('own2@grayco-cs.com', 'POST', {}, { action: 'decide', id, approve: true }));
  ok(r.code === 200 && r.body.hold.status === 'approved', 'an Owner approves it', r);
  ok((await E.massGate(who, 'email', 1)) === null, '… then the Executive may send (within the hour)');
  const SE = require(FN + '/send-email.js').handler;
  T.gc_exec_audit = []; T.gc_exec_holds = [];
  for (let i = 0; i < 10; i++) await E.massGate({ ok: true, email: 'gm@grayco-cs.com' }, 'email', 1);
  r = await call(SE, ev('gm@grayco-cs.com', 'POST', {}, { to: 'customer@example.com', subject: 'News', html: '<p>Hi</p>', from: 'GrayCo News <news@grayco-cs.com>' }));
  ok(r.code === 202 && r.body.held === true, 'send-email: a news@ e-mail over the limit by an Executive → 202 held', r);
  const t = await E.textsGate({ ok: true, email: 'gm@grayco-cs.com' }, { send: '1' }, 'POST');
  ok(t === null, 'a single customer text by an Executive goes (counted)');
}

/* ── I ── */
section('I. destructive tools');
{
  const AP = require(FN + '/automation-pause.js').handler;
  let r = await call(AP, ev('gm@grayco-cs.com', 'POST', {}, { on: true }));
  ok(r.code === 403 && /Owner-only/.test(r.body.error), 'data-entry mode: an Executive without the purge switch is refused', r);
  r = await call(AP, ev('coo@grayco-cs.com', 'POST', {}, { on: false }));
  ok(r.code !== 403, 'with the switch: as for any admin', r);
  r = await call(AP, ev('own1@grayco-cs.com', 'POST', {}, { on: false }));
  ok(r.code !== 403, 'an Owner as before', r);
  r = await call(AP, ev('gm@grayco-cs.com', 'GET', {}));
  ok(r.code === 200, 'every staff member still SEES whether it is on', r);
}

/* ── J ── */
section('J. an Executive is never one of the owners');
{
  const O = require(FN + '/_lib/owners.js');
  const users = USERS.concat([{ id: 'U9', name: 'Exec Titled', email: 'coo@grayco-cs.com', role: 'Admin', title: 'Owner 2', active: true }]);
  const adm = O.admins(users, T.gc_staff).map(x => x.email);
  ok(adm.includes('own1@grayco-cs.com') && adm.includes('own2@grayco-cs.com') && !adm.includes('gm@grayco-cs.com') && !adm.includes('coo@grayco-cs.com'), 'owners.js: the Owners, never an Executive (even one whose title says Owner 2)', adm);
  const res2 = O.resolve(users, T.gc_staff, {}).map(x => x.slot + ':' + x.email);
  ok(res2.join() === '1:own1@grayco-cs.com,2:own2@grayco-cs.com', 'Owner 1 / Owner 2 by title, unchanged', res2);
  const ev2 = O.everyone(users, T.gc_staff, { owner1: 'U1' }).map(x => x.email);
  ok(!ev2.includes('gm@grayco-cs.com'), 'the "every admin while a slot is not set" fallback never texts an Executive', ev2);
}

/* ── K ── */
section('K. exec-watch-scheduled');
{
  TEXTS.length = 0;
  T.gc_exec_holds = [{ id: 501, at: new Date().toISOString(), actor_email: 'gm@grayco-cs.com', actor_code: 'XGM12', actor_title: 'General Manager', kind: 'kv_update', target: 'projects__chunk1', cnt: 25, status: 'held', alerted_at: null }];
  const W = require(FN + '/exec-watch-scheduled.js');
  let r = await W.handler({ body: '{}' });
  ok(r.statusCode === 403, 'not a scheduled call → refused');
  r = await W.handler({ body: JSON.stringify({ next_run: 'x' }) });
  ok(r.statusCode === 200 && TEXTS.length === 1 && /General Manager/.test(TEXTS[0].text) && /25/.test(TEXTS[0].text) && /LOCK XGM12/.test(TEXTS[0].text), 'a held bulk change → one text to the Owners with the LOCK code', TEXTS);
  ok(!!T.gc_exec_holds[0].alerted_at, '… marked as told');
  r = await W.handler({ body: JSON.stringify({ next_run: 'x' }) });
  ok(TEXTS.length === 1, '… and never told twice');
  READY = false; resetStaff();
  r = await W.handler({ body: JSON.stringify({ next_run: 'x' }) });
  ok(r.statusCode === 200 && /no table/.test(r.body), 'before docs/executive-role.sql: nothing to do, no error', r.body);
  READY = true; resetStaff();
}

/* ── L ── */
section('L. 🔒 Lock cuts every session, code and connection');
{
  resetStaff(); fresh(); TEXTS.length = 0; RPC.length = 0;
  const XA = require(FN + '/exec-admin.js').handler;
  const crypto = require('crypto'); const hm = v => crypto.createHmac('sha256', 'svc-test').update(v).digest('hex');
  T.gc_lead_inbox_kv = [
    { key: 'gc_partner_keys', updated_at: '2026-12-01T00:00:00.000Z', value: [
      { id: 'PK_a', partner: 'Supplier A', hash: 'h1', createdByEmail: 'gm@grayco-cs.com', revoked: false },
      { id: 'PK_b', partner: 'Supplier B', hash: 'h2', createdByEmail: 'own1@grayco-cs.com', revoked: false }] },
    { key: 'gcal_token_gm@grayco-cs.com', value: { access_token: 'at-test', refresh_token: 'rt-test', expiry: 1 } },
    { key: 'gcal_token_own1@grayco-cs.com', value: { access_token: 'at-o', refresh_token: 'rt-o', expiry: 1 } }];
  T.gc_portal_session = [
    { id: 's1', kind: 'customer', ident: hm('e:gm@grayco-cs.com'), revoked: false },
    { id: 's2', kind: 'customer', ident: hm('p:9015550103'), revoked: false },
    { id: 's3', kind: 'customer', ident: hm('e:own1@grayco-cs.com'), revoked: false }];
  let r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'lock', email: 'gm@grayco-cs.com' }));
  ok(r.code === 200 && RPC.includes('gm@grayco-cs.com') && r.body.sessionsEnded === true, 'Lock revokes every Supabase session / refresh token of that person (server-only database call)', { r: r.body, RPC });
  const keys = T.gc_lead_inbox_kv.find(x => x.key === 'gc_partner_keys').value;
  ok(keys.find(k => k.id === 'PK_a').revoked === true && keys.find(k => k.id === 'PK_b').revoked === false && r.body.codesOff === 1, 'the API codes they made are turned off — an Owner\'s are not', keys);
  ok(T.gc_portal_session.find(x => x.id === 's1').revoked && T.gc_portal_session.find(x => x.id === 's2').revoked && !T.gc_portal_session.find(x => x.id === 's3').revoked, 'their portal sessions (by e-mail and by cell) end — an Owner\'s stay', T.gc_portal_session);
  const gt = T.gc_lead_inbox_kv.find(x => x.key === 'gcal_token_gm@grayco-cs.com').value;
  ok(!gt.refresh_token && !gt.access_token && gt.revoked === true && !!T.gc_lead_inbox_kv.find(x => x.key === 'gcal_token_own1@grayco-cs.com').value.refresh_token, 'their Google connection is removed (the token is gone) — an Owner\'s stays');
  ok(TEXTS.some(t => /LOCKED/.test(t.text) && /API code/.test(t.text)), 'the Owners\' text says what was turned off', TEXTS);
  ok(T.gc_exec_audit.some(a => a.action === 'lock' && a.detail && a.detail.codes === 1 && a.detail.portal === 2), '… and the log records it');
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'unlock', email: 'gm@grayco-cs.com' }));
  ok(r.code === 200 && r.body.tokensBack === false && keys.find(k => k.id === 'PK_a').revoked === true && T.gc_portal_session.find(x => x.id === 's1').revoked && !T.gc_lead_inbox_kv.find(x => x.key === 'gcal_token_gm@grayco-cs.com').value.refresh_token,
    'Unlock: Team access and sign-in back, but the codes / portal / Google stay off (an Owner re-issues)', r.body);
  RPC.length = 0;
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'lock', email: 'own2@grayco-cs.com' }));
  ok(r.code === 400 && !RPC.length, 'an Owner is never locked — no session of theirs is touched');
}

/* ── M ── */
section('M. terminated → locked, no extra tap');
{
  resetStaff(); fresh(); TEXTS.length = 0; RPC.length = 0;
  const XA = require(FN + '/exec-admin.js').handler, W = require(FN + '/exec-watch-scheduled.js');
  const gmU = USERS.find(u => u.email === 'gm@grayco-cs.com'), pmU = USERS.find(u => u.email === 'pm@grayco-cs.com');
  let r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'terminated' }));
  ok(r.code === 200 && !r.body.locked.length && T.gc_staff.find(x => x.email === 'gm@grayco-cs.com').active === true, 'nobody marked terminated: nothing is locked', r.body);
  gmU.status = 'Terminated'; pmU.status = 'Terminated';
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'terminated' }));
  const g = T.gc_staff.find(x => x.email === 'gm@grayco-cs.com');
  ok(r.code === 200 && g.active === false && !!g.exec_locked_at && g.exec_lock_how === 'terminated' && BANS['auth-2'] === '876000h' && RPC.includes('gm@grayco-cs.com'), 'an Owner marks the Executive Terminated in Employees → locked (Team access off, sessions revoked, sign-in banned) with no extra tap', g);
  ok(TEXTS.some(t => /LOCKED \(terminated\)/.test(t.text)), '… the Owners get "LOCKED (terminated)"', TEXTS);
  ok(T.gc_staff.find(x => x.email === 'pm@grayco-cs.com').active === true, 'a PM let go is not touched here (not an Executive)');
  r = await call(XA, ev('own1@grayco-cs.com', 'GET', { action: 'list' }));
  ok(r.body.executives.some(x => x.email === 'gm@grayco-cs.com' && x.locked && x.lockHow === 'terminated'), 'the list shows "Locked (terminated)"', r.body.executives);
  r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'unlock', email: 'gm@grayco-cs.com' }));
  ok(r.code === 409 && g.active === false, 'unlock is refused while they are still terminated in Employees', r.body);
  const n = TEXTS.length; r = await call(XA, ev('own1@grayco-cs.com', 'POST', {}, { action: 'terminated' }));
  ok(TEXTS.length === n && !r.body.locked.length, 'run again: nothing more (no second text)');
  /* the database marked it first (a pending lock) → the 10-minute watch finishes it */
  resetStaff(); fresh(); TEXTS.length = 0; RPC.length = 0;
  Object.assign(T.gc_staff.find(x => x.email === 'coo@grayco-cs.com'), { active: false, exec_locked_at: '2026-12-07T10:00:00.000Z', exec_lock_how: 'terminated (pending)' });
  r = await W.handler({ body: JSON.stringify({ next_run: 'x' }) });
  const c = T.gc_staff.find(x => x.email === 'coo@grayco-cs.com');
  ok(r.statusCode === 200 && c.exec_lock_how === 'terminated' && BANS['auth-3'] === '876000h' && c.exec_locked_at === '2026-12-07T10:00:00.000Z', 'the database\'s pending lock (status saved by anyone) is finished by the 10-minute watch: banned, codes off, Owners told', { c, BANS });
  process.env.EXEC_WATCH_OFF = '1'; gmU.status = 'Offboarded';
  r = await W.handler({ body: JSON.stringify({ next_run: 'x' }) });
  ok(T.gc_staff.find(x => x.email === 'gm@grayco-cs.com').active === false, 'EXEC_WATCH_OFF stops only the hold texts — a terminated Executive is still locked', r.body);
  delete process.env.EXEC_WATCH_OFF;
  r = await call(XA, ev('gm@grayco-cs.com', 'POST', {}, { action: 'terminated' }));
  ok(r.code === 403, 'the locked Executive cannot call it (no longer staff)', r);
  delete gmU.status; delete pmU.status;
  resetStaff(); fresh();
}

console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
