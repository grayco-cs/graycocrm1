// test_APPRDONE_fn.mjs <build-dir> — patch APPRDONE, the server side (owner 12/10, ✅ Approvals with 21 cards: "did some of these already").
// Offline: the REAL server functions (portal-access.js, sub-accounts.js, subportal.js, _lib/subreacct.js, _lib/apprdone.js) on an in-memory
// Supabase (sp_rows, gc_kv, auth) + Resend. Made-up people and companies only; nothing leaves this computer.
//   A. the rules: a sign-up already done is never a card — sign-in turned off, archived, another account with the e-mail already approved,
//      one card per e-mail, a job-invite sign-up whose company is already a CRM sub; s-signups (read only) answers the done ones with
//      where / who / when
//   B. a decision on ANY path is stamped (bidsDecidedOn / By / At) and goes in 📜 approvals history once: ✅ Approvals, Subs list,
//      🔐 Sub portal accounts, the bid site's own Pending Approvals; deciding twice does nothing (no second e-mail); a sub revoked on the bid
//      site is DENIED (never a new sign-up card again); a sign-up denied / deleted on the bid site keeps an archived copy (never purged)
//   C. new-account requests: the quick fix (temporary password) closes the request at once (status 'closed', kept, password wiped; the bid
//      site says "GrayCo already fixed your account"); an owner's reacct-list closes the ones already done (signed in since / deleted),
//      the office's look changes nothing; history "closed — already done on … by …"
import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're_test', CUST_QUIET_OFF: '1', PORTAL_BASE_URL: 'https://portal.test', BIDS_URL: 'https://bids.test' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'STAFF_EMAILS', 'SUBPORTAL_NOTIFY', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const now = () => new Date().toISOString();
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const sp = (collection, id, data, extra) => Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: now() }, extra || {});
const OWN = 'owner@grayco.test', OFF = 'office@grayco.test';
const TOK = { 'tok-own': OWN, 'tok-off': OFF };
const AUTH = {};   /* e-mail → { id, pw, last } */
const KV = { vendors: [{ id: 'VEN-known', name: 'Known Tile LLC', company: 'Known Tile LLC', email: 'crew@knowntile.test', isSub: true, source: 'manual' }], subs: [], projects: [],
  users: [{ id: 'u1', name: 'Olive Owner', email: OWN, role: 'Admin', active: true }, { id: 'u2', name: 'Ofelia Office', email: OFF, role: 'Office Manager', active: true }], gc_sub_portal_settings: { deviceCode: 'off' } };
const T = { gc_portal_session: [], gc_portal_code: [], gc_portal_lock: [], gc_portal_login: [], gc_sub_device: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_sub_link: [], gc_portal: [],
  gc_staff: [{ email: OWN, name: 'Olive Owner', role: 'admin', active: true }, { email: OFF, name: 'Ofelia Office', role: 'office', active: true }], sp_rows: [] };
let MAIL = [];
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => (typeof body === 'string' ? JSON.parse(body || 'null') : body), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
const emailOfAuth = id => Object.keys(AUTH).find(k => AUTH[k].id === id);
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); return TOK[a] ? res(200, { id: (AUTH[TOK[a]] || {}).id || 'auth-staff-' + TOK[a], email: TOK[a] }) : res(401, {}); }
  if (u.pathname === '/auth/v1/admin/users' && m === 'GET') return res(200, { users: Object.keys(AUTH).map(e => ({ id: AUTH[e].id, email: e, last_sign_in_at: AUTH[e].last || null, user_metadata: { portal: 'sub' } })) });
  if (u.pathname.startsWith('/auth/v1/admin/users/')) {
    const id = decodeURIComponent(u.pathname.split('/').pop()), e = emailOfAuth(id); if (!e) return res(404, {});
    if (m === 'DELETE') { delete AUTH[e]; return res(200, {}); }
    if (m === 'PUT') { const b = JSON.parse(init.body); if (b.password) AUTH[e].pw = b.password; }
    return res(200, { id, email: e, last_sign_in_at: AUTH[e].last || null, user_metadata: { portal: 'sub' } });
  }
  if (u.pathname === '/auth/v1/admin/generate_link') return res(200, { action_link: 'https://sb.test/verify?type=recovery' });
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = x.value; }); return res(201, null); }
    if (m === 'PATCH') { const b = JSON.parse(init.body); keys.forEach(x => { KV[x] = b.value; }); return res(200, keys.map(x => ({ key: x, value: KV[x] }))); }
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: 'T0' })));
  }
  if (u.pathname.startsWith('/storage/v1/')) return res(200, []);
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body), oc = q.get('on_conflict'); (Array.isArray(b) ? b : [b]).forEach(r => { const i = oc ? tb.findIndex(x => x[oc] === r[oc]) : (r.key ? tb.findIndex(x => x.key === r.key) : -1); if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({}, r)); }); return res(201, null); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  return res(404, {});
};
const AS = require(path.join(BUILD, 'netlify/functions/_lib/apprdone.js'));
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const SPF = require(path.join(BUILD, 'netlify/functions/subportal.js'));
const SA = require(path.join(BUILD, 'netlify/functions/sub-accounts.js'));
let IPN = 0;
const call = async (fn, body, tok) => { try { PA._core._reset(); } catch (e) {} const r = await fn.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.8.' + (IPN++ % 250) + '.4', authorization: tok ? 'Bearer ' + tok : '' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, b: j }; };
const put = (u) => { const i = T.sp_rows.findIndex(r => r.key === 'users/' + u.id); const row = sp('users', u.id, u, { user_id: u.id, email: u.email }); if (i >= 0) T.sp_rows[i] = row; else T.sp_rows.push(row); if (u.authUserId && !emailOfAuth(u.authUserId)) AUTH[u.email] = { id: u.authUserId, pw: 'Pass-1111-x' }; };
const prof = id => (T.sp_rows.find(r => r.key === 'users/' + id) || {}).data;
const audit = () => { const v = KV.gc_appr_audit; const l = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(l) ? l : (l && Array.isArray(l.list) ? l.list : []); };
const sub = (id, co, extra) => Object.assign({ id, role: 'sub', approved: false, email: id.replace(/^u_/, '') + '@' + co.toLowerCase().replace(/[^a-z]+/g, '') + '.test', name: 'Pat ' + co.split(' ')[0], company: co, phone: '901-555-0' + (100 + Math.floor(Math.random() * 800)), trades: ['Drywall'], createdAt: ago(10), authUserId: 'auth-' + id, emailVerifiedAt: ago(9) }, extra || {});

/* ═══ A. the rules ═══ */
const P1 = sub('u_open', 'Open Drywall Co');
const P2 = sub('u_off', 'Off Paint Co', { signinDisabled: true, signinDisabledAt: ago(2), signinDisabledBy: OWN });
const P3 = sub('u_arch', 'Archived Roof Co', { archivedAt: ago(3), archivedBy: OWN });
const P4ok = sub('u_twinok', 'Twin Concrete', { approved: true, bidsApprovedAt: ago(30), bidsApprovedBy: 'Olive Owner', bidsDecidedOn: '🔐 Sub portal accounts' });
const P4 = sub('u_twin', 'Twin Concrete', { email: P4ok.email, createdAt: ago(5) });
const P5a = sub('u_dupA', 'Dup Masonry', { createdAt: ago(8) }), P5b = sub('u_dupB', 'Dup Masonry', { email: P5a.email, createdAt: ago(4) });
const P6 = sub('u_inv', 'Known Tile LLC', { email: 'crew@knowntile.test', approved: true, invitedJobId: 'BJ1', vetPending: true, createdAt: ago(6) });
const P7 = sub('u_inv2', 'New Invite Co', { approved: true, invitedJobId: 'BJ1', vetPending: true, createdAt: ago(6) });
[P1, P2, P3, P4ok, P4, P5a, P5b, P6, P7].forEach(put);
{
  const r = await call(PA, { action: 's-sync' }, 'tok-off');
  const ids = (r.b.bids || []).map(b => b.id).sort();
  ok('A1 s-sync: cards only for the sign-ups still waiting (open, the newest of two with one e-mail, an invited sub not in the CRM)', r.st === 200 && JSON.stringify(ids) === JSON.stringify(['u_dupB', 'u_inv2', 'u_open']), { st: r.st, ids, err: r.b.error });
  const g = await call(PA, { action: 's-signups' }, 'tok-off');
  const d = id => (g.b.done || []).find(x => x.id === id) || {};
  ok('A2 s-signups (read only): the same open ids', g.st === 200 && JSON.stringify((g.b.ids || []).slice().sort()) === JSON.stringify(ids), g.b);
  ok('A3 done: sign-in turned off → where 🔐 Sub portal accounts, by the owner', d('u_off').decision === 'denied' && d('u_off').where === '🔐 Sub portal accounts' && d('u_off').by === OWN && /turned off/.test(d('u_off').why), d('u_off'));
  ok('A4 done: archived', /archived/.test(d('u_arch').why), d('u_arch'));
  ok('A5 done: another account with this e-mail is already approved (where / who of that approval)', d('u_twin').decision === 'approved' && d('u_twin').where === '🔐 Sub portal accounts' && d('u_twin').by === 'Olive Owner' && d('u_twin').twinId === 'u_twinok', d('u_twin'));
  ok('A6 done: the older of two waiting sign-ups with one e-mail (one card per e-mail)', /second sign-up/.test(d('u_dupA').why) && d('u_dupA').dupOf === 'u_dupB', d('u_dupA'));
  ok('A7 done: a job-invite sign-up whose company is already a CRM sub (not one the portal made)', d('u_inv').decision === 'approved' && /Known Tile LLC/.test(d('u_inv').why), d('u_inv'));
  ok('A8 s-signups writes nothing (no profile changed)', JSON.stringify(prof('u_open')) === JSON.stringify(P1) && JSON.stringify(prof('u_off')) === JSON.stringify(P2));
  const pm = await call(PA, { action: 's-signups' }, '');
  ok('A9 s-signups needs a staff sign-in', pm.st === 401 || pm.st === 403, pm);
  ok('A10 closedLine: "closed — already done on <where> by <who> (why)"', AS.closedLine({ where: 'the bid site', by: 'Olive Owner', why: 'archived' }) === 'closed — already done on the bid site by Olive Owner (archived)');
}

/* ═══ B. every path stamps the decision and writes history once ═══ */
{
  MAIL = [];
  const a = await call(PA, { action: 's-bids-approve', id: 'u_open', approve: true, where: 'Subs → 🔨 Bid site requests' }, 'tok-off');
  const p = prof('u_open');
  ok('B1 Subs → 🔨 Bid site requests: approved, stamped where / who / when', a.st === 200 && a.b.ok && p.approved === true && p.bidsDecidedOn === 'Subs → 🔨 Bid site requests' && p.bidsDecidedBy === 'Ofelia Office' && !!p.bidsDecidedAt && p.bidsDecision === 'approved', { a: a.b, p });
  ok('B2 … one approval e-mail to the sub', MAIL.filter(x => (x.to || []).includes(P1.email)).length === 1, MAIL.map(x => x.subject));
  const h = audit().filter(x => x.key === 'bp:su:u_open');
  ok('B3 … 📜 approvals history: "Sign-up approved: Open Drywall Co" on Subs → 🔨 Bid site requests', h.length === 1 && h[0].decision === 'approved' && /Open Drywall Co/.test(h[0].title) && /Subs/.test(h[0].note), audit());
  MAIL = [];
  const a2 = await call(PA, { action: 's-bids-approve', id: 'u_open', approve: true }, 'tok-own');
  ok('B4 approving again (another computer\'s old card) → "already", who / where it was; no second e-mail, no second history line', a2.st === 200 && a2.b.already === true && a2.b.decidedOn === 'Subs → 🔨 Bid site requests' && MAIL.length === 0 && audit().filter(x => x.key === 'bp:su:u_open').length === 1, a2.b);
  const s2 = await call(PA, { action: 's-signups' }, 'tok-own');
  const d = (s2.b.done || []).find(x => x.id === 'u_open') || {};
  ok('B5 every computer learns it: s-signups → not open, done "approved on Subs → 🔨 Bid site requests by Ofelia Office"', !(s2.b.ids || []).includes('u_open') && d.decision === 'approved' && d.where === 'Subs → 🔨 Bid site requests' && d.by === 'Ofelia Office', d);
  /* 🔐 Sub portal accounts → approve */
  const S8 = sub('u_acct', 'Acct Paint Co'); put(S8);
  const a3 = await call(SA, { action: 'approve', id: 'u_acct', approve: true }, 'tok-own');
  ok('B6 🔐 Sub portal accounts ✅ approve → stamped "🔐 Sub portal accounts"', a3.st === 200 && prof('u_acct').bidsDecidedOn === '🔐 Sub portal accounts' && prof('u_acct').approved === true, { a3: a3.b, p: prof('u_acct') });
  /* ✅ Approvals deny (no where → ✅ Approvals) */
  const S9 = sub('u_deny', 'Deny Floors Co'); put(S9);
  const a4 = await call(PA, { action: 's-bids-approve', id: 'u_deny', approve: false }, 'tok-own');
  ok('B7 ✅ Approvals ✕ deny → bidsRevoked, stamped "✅ Approvals", history "denied"', a4.st === 200 && prof('u_deny').bidsRevoked === true && prof('u_deny').bidsDecidedOn === '✅ Approvals' && audit().some(x => x.key === 'bp:su:u_deny' && x.decision === 'denied'), prof('u_deny'));
  const a5 = await call(PA, { action: 's-bids-approve', id: 'u_deny', approve: false }, 'tok-off');
  ok('B8 denying again → "already", nothing re-written', a5.b.already === true && audit().filter(x => x.key === 'bp:su:u_deny').length === 1, a5.b);
  /* the bid site's own Pending Approvals (staff on bids.grayco-cs.com) */
  const S10 = sub('u_bid', 'Bidsite Glass Co'); put(S10);
  MAIL = [];
  const b1 = await call(SPF, { action: 'save', key: 'users', upsert: [Object.assign({}, prof('u_bid'), { approved: true })], del: [] }, 'tok-own');
  const pb = prof('u_bid');
  ok('B9 the bid site\'s Pending Approvals → Approve: stamped "the bid site" (who / when), approval e-mail as before', b1.st === 200 && pb.approved === true && pb.bidsDecidedOn === 'the bid site' && !!pb.bidsApprovedAt && pb.bidsRevoked === false && MAIL.some(x => (x.to || []).includes(S10.email)), { b1, pb });
  ok('B10 … 📜 history "Sign-up approved: Bidsite Glass Co" on the bid site; no card for it', audit().some(x => x.key === 'bp:su:u_bid' && x.decision === 'approved' && /the bid site/.test(x.note)) && !((await call(PA, { action: 's-signups' }, 'tok-own')).b.ids || []).includes('u_bid'));
  const b2 = await call(SPF, { action: 'save', key: 'users', upsert: [Object.assign({}, prof('u_bid'), { approved: false })], del: [] }, 'tok-own');
  const s3 = await call(PA, { action: 's-sync' }, 'tok-own');
  ok('B11 the bid site\'s Approved Subs → revoke: DENIED (bidsRevoked) — never a "New sub sign-up" card again', b2.st === 200 && prof('u_bid').bidsRevoked === true && !(s3.b.bids || []).some(x => x.id === 'u_bid'), { p: prof('u_bid'), bids: (s3.b.bids || []).map(x => x.id) });
  const S11 = sub('u_biddel', 'Gone Siding Co'); put(S11);
  const b3 = await call(SPF, { action: 'save', key: 'users', upsert: [], del: ['u_biddel'] }, 'tok-own');
  const arch = T.sp_rows.find(r => r.collection === 'acctarch' && r.data && r.data.profileId === 'u_biddel');
  ok('B12 the bid site\'s Deny (removes the account) → an archived copy is kept for good, history "denied on the bid site"', b3.st === 200 && !prof('u_biddel') && !!arch && arch.data.company === 'Gone Siding Co' && /denied on the bid site/.test(arch.data.archivedWhy) && audit().some(x => x.key === 'bp:su:u_biddel' && x.decision === 'denied'), { b3, arch: !!arch });
}

/* ═══ C. new-account requests ═══ */
{
  const OLD = sub('u_sam', 'Sample Concrete', { approved: true, bidsApprovedAt: ago(200) }); put(OLD);
  AUTH[OLD.email].last = ago(100);
  const FORM = { name: 'Sam Sample', company: 'Sample Concrete', phone: OLD.phone, businessCity: 'Memphis', businessState: 'TN', trades: ['Concrete'], lang: 'en' };
  const rq = await call(SPF, { action: 'reacct-request', email: OLD.email, password: 'Brand-New-2222', profile: FORM });
  const RQ = rq.b.requestId, K = rq.b.key;
  const row = id => (T.sp_rows.find(r => r.key === 'reacct/' + id) || {}).data || {};
  const l0 = await call(SA, { action: 'reacct-list' }, 'tok-own');
  ok('C1 a pending request is an owner\'s card', rq.st === 200 && (l0.b.requests || []).some(x => x.id === RQ), { rq: rq.b, l0: l0.b });
  const sp1 = await call(SA, { action: 'set-password', id: 'u_sam', generate: true }, 'tok-own');
  ok('C2 the quick fix (🎲 temporary password) closes the request at once: status "closed", kept, the sealed password wiped', sp1.st === 200 && sp1.b.reacctClosed === 1 && row(RQ).status === 'closed' && !row(RQ).pwSealed && /temporary password/.test(row(RQ).closedWhy) && row(RQ).closedOn === '🔐 Sub portal accounts', { sp1: sp1.b, r: row(RQ) });
  const h = audit().find(x => x.key === 'bp:ra:' + RQ);
  ok('C3 📜 history: "closed — already done on 🔐 Sub portal accounts by …"', !!h && h.decision === 'closed' && /^closed — already done on 🔐 Sub portal accounts by /.test(h.note), h);
  const st = await call(SPF, { action: 'reacct-status', requestId: RQ, key: K });
  ok('C4 the bid site\'s answer: "closed" — GrayCo already fixed the account (never "call the office" for a denial)', st.b.status === 'closed' && /already fixed your account/.test(st.b.message), st.b);
  const l1 = await call(SA, { action: 'reacct-list' }, 'tok-own');
  ok('C5 the card is gone; deciding it now → "already" (nothing made)', !(l1.b.requests || []).some(x => x.id === RQ) && (await call(SA, { action: 'reacct-decide', requestId: RQ, approve: true }, 'tok-own')).b.already === true);
  /* a second request; then they sign in to the old account → an owner's look closes it, the office's look does not */
  const rq2 = await call(SPF, { action: 'reacct-request', email: OLD.email, password: 'Brand-New-3333', profile: FORM });
  const RQ2 = rq2.b.requestId;
  AUTH[OLD.email].last = new Date(Date.now() + 1000).toISOString();
  const lo = await call(SA, { action: 'reacct-list' }, 'tok-off');
  ok('C6 signed in since the request: the office\'s look hides the card but changes nothing', lo.st === 200 && !(lo.b.requests || []).some(x => x.id === RQ2) && row(RQ2).status === 'pending', { lo: lo.b, r: row(RQ2).status });
  const lw = await call(SA, { action: 'reacct-list' }, 'tok-own');
  ok('C7 an owner\'s look closes it (idempotent: "closed", why "signed in", the list says which)', !(lw.b.requests || []).some(x => x.id === RQ2) && row(RQ2).status === 'closed' && /signed in/.test(row(RQ2).closedWhy) && (lw.b.closed || []).some(x => x.id === RQ2), { lw: lw.b, r: row(RQ2) });
  const lw2 = await call(SA, { action: 'reacct-list' }, 'tok-own');
  ok('C8 a second look: nothing more (no second history line)', !(lw2.b.closed || []).length && audit().filter(x => x.key === 'bp:ra:' + RQ2).length === 1);
  /* a request, then the account is deleted in 🔐 Sub portal accounts */
  AUTH[OLD.email].last = ago(100);
  const rq3 = await call(SPF, { action: 'reacct-request', email: OLD.email, password: 'Brand-New-4444', profile: FORM });
  const RQ3 = rq3.b.requestId;
  const del = await call(SA, { action: 'delete', id: 'u_sam', confirm: 'Sample Concrete' }, 'tok-own');
  const ac = T.sp_rows.find(r => r.collection === 'acctarch' && r.data && r.data.profileId === 'u_sam');
  ok('C9 the account deleted → its request closed ("the old account was deleted"), a copy of the account archived for good', del.st === 200 && row(RQ3).status === 'closed' && /deleted/.test(row(RQ3).closedWhy) && !!ac, { del: del.b, r: row(RQ3), ac: !!ac });
  ok('C10 every closed request is still there (never purged)', [RQ, RQ2, RQ3].every(id => !!T.sp_rows.find(r => r.key === 'reacct/' + id)));
}

const n = R.filter(Boolean).length; console.log('\nAPPRDONE_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
