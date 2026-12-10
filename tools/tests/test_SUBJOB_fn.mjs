// test_SUBJOB_fn.mjs [build-dir] — patch SUBJOB (owner 12/10: "i added sub here it should put the job in their portal, it made an auto
// pop up email i dont want that, i just want it in their portal"). Server side, offline: the REAL portal-access.js on an in-memory
// Supabase. Made-up data only; nothing leaves this computer.
//   1. a job row tied by the sub's record id → the job is in their portal; a row with no id but the sub's own e-mail → theirs too;
//      a row tied to ANOTHER sub's id never matches by e-mail / name; Removed (archived) → the job leaves their portal
//   2. s-link op 'account' (the row's "Not on the portal yet — 📨 Invite"): a link they opened / a partner session / an approved
//      bid-site sign-in tied to the record = yes; none = no; reads only (no link made, no e-mail)
//   3. the portal's job never carries other subs' rows / prices or the customer's e-mail (the existing whitelist)
import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const em = (u, d) => u + '@' + d;
const ADMIN = em('boss', 'staff.test');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 'test-key', PORTAL_BASE_URL: 'https://portal.test' });
delete process.env.PORTAL_MAIL_OFF;
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

const SA = { id: 'SUBalpha', name: 'Alpha Drywall', company: 'Alpha Drywall', email: em('a', 'alpha.test'), isSub: true, trade: 'Drywall' };
const SB = { id: 'SUBbeta', name: 'Beta Paint', company: 'Beta Paint', email: em('b', 'beta.test'), isSub: true, trade: 'Paint' };
const SC = { id: 'SUBgamma', name: 'Gamma Tile', company: 'Gamma Tile', email: em('g', 'gamma.test'), isSub: true, trade: 'Tile' };
const job = (id, name, subs) => ({ id, name, autoPO: 'T' + id, address: '1 Demo St', client: 'Pat Demo', clientPhone: '901-555-0100', clientEmail: em('pat', 'cust.test'), pm: 'Demo PM', status: 'active', contract: 77777, subs });
const J1 = job('PJ1', 'Added By Form', [{ id: 'r1', subId: SA.id, name: SA.name, trade: 'Drywall', status: 'In Progress', bidAmt: '1200' }, { id: 'r1b', subId: SB.id, name: SB.name, trade: 'Paint', status: 'Awarded', bidAmt: '98765' }]);
const J2 = job('PJ2', 'Email Only Row', [{ id: 'r2', name: 'Alpha (typed differently)', email: SA.email, trade: 'Drywall', status: 'Bidding' }]);
const J3 = job('PJ3', 'Other Sub Id', [{ id: 'r3', subId: SB.id, name: SA.name, email: SA.email, status: 'Awarded' }]);
const J4 = job('PJ4', 'Removed Here', [{ id: 'r4', subId: SA.id, name: SA.name, status: 'Removed', prevStatus: 'In Progress', removedAt: now(), removedBy: 'Demo PM' }]);
let KV = { projects: [J1, J2, J3, J4], vendors: [SA, SB, SC], users: [{ id: 'u1', name: 'Boss', email: ADMIN, role: 'Admin', payType: 'owner', active: true }] };
const T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
  gc_staff: [{ email: ADMIN, role: 'admin', active: true, name: 'Boss' }] };
const MAILS = [];
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host === 'api.resend.com') { MAILS.push(JSON.parse(init.body)); return res(200, { id: 'm1' }); }
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = typeof x.value === 'string' && /^[\[{]/.test(x.value) ? JSON.parse(x.value) : x.value; }); return res(201, null); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => tb.push(Object.assign({ created_at: now() }, r))); return res(201, Array.isArray(b) ? b : [b]); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return res(200, []);
  return res(404, {});
};
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const resetPA = () => { try { PA._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = 'S'.repeat(43), LINK = 'L'.repeat(43);
T.gc_sub_link.push({ token: LINK, sub_id: SA.id, revoked: false, created_at: now(), sent_at: now(), last_viewed_at: now() });
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SA.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
async function portal(action, body, sess){
  resetPA();
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-portal-session': sess || SESS, 'x-nf-client-connection-ip': '10.8.' + (NET++ % 250) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
async function staff(action, body){
  resetPA();
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + ADMIN }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
const SJ = PA._subjobs;

/* 1. the job ↔ the sub's portal */
ok('1 rowIsSub: the record id first', SJ.rowIsSub({ subId: SA.id, name: 'whatever' }, SA) === true);
ok('1 rowIsSub: a row with no id typed with the sub\'s own e-mail is theirs (any letter case)', SJ.rowIsSub({ name: 'Alpha (typed differently)', email: SA.email.toUpperCase() }, SA) === true);
ok('1 rowIsSub: a row tied to another sub\'s id never matches by e-mail or name', SJ.rowIsSub({ subId: SB.id, name: SA.name, email: SA.email }, SA) === false);
ok('1 rowIsSub: no id, no exact name, another e-mail → not theirs', SJ.rowIsSub({ name: 'Alpha', email: SB.email }, SA) === false && SJ.rowIsSub({ name: 'Alpha', email: '' }, SA) === false);
const home = await portal('p-home', {});
const ids = home.st === 200 ? (home.d.jobs || []).map(j => j.id) : [];
ok('1 the sub\'s portal: the job they were added to (In Progress, by id) and the e-mail-only row\'s job', ids.includes('PJ1') && ids.includes('PJ2'), home);
ok('1 …not a job whose row is tied to another sub, not the one they were Removed from (archived)', !ids.includes('PJ3') && !ids.includes('PJ4'), ids);
ok('1 the archived row is still in the CRM (never purged)', KV.projects.find(p => p.id === 'PJ4').subs.length === 1 && !!KV.projects.find(p => p.id === 'PJ4').subs[0].removedAt);
/* remove → gone; bring back → there */
KV.projects.find(p => p.id === 'PJ1').subs[0] = Object.assign({}, KV.projects.find(p => p.id === 'PJ1').subs[0], { prevStatus: 'In Progress', status: 'Removed', removedAt: now(), removedBy: 'Boss' });
const h2 = await portal('p-home', {});
ok('1 Removed (archived) from the job → the job leaves their portal', h2.st === 200 && !(h2.d.jobs || []).some(j => j.id === 'PJ1'), h2.d.jobs && h2.d.jobs.map(j => j.id));
const r0 = KV.projects.find(p => p.id === 'PJ1').subs[0]; KV.projects.find(p => p.id === 'PJ1').subs[0] = { id: r0.id, subId: r0.subId, name: r0.name, trade: r0.trade, status: 'In Progress', bidAmt: r0.bidAmt };
/* 3. what the portal's job carries */
const pj = await portal('p-job', { projectId: 'PJ1' });
const pjs = JSON.stringify(pj.d);
ok('3 the job opens for them', pj.st === 200 && /Added By Form/.test(pjs), pj.st);
ok('3 no other sub\'s row or price, no contract, no customer e-mail', !pjs.includes('Beta Paint') && !pjs.includes('98765') && !pjs.includes('77777') && !pjs.includes(em('pat', 'cust.test')), pjs.slice(0, 600));

/* 2. s-link op 'account' */
const links0 = T.gc_sub_link.length, sess0 = T.gc_portal_session.length;
const a1 = await staff('s-link', { subId: SA.id, op: 'account' });
ok('2 a sub who opened their link / has a partner session → account: true', a1.st === 200 && a1.d.account === true, a1);
const a2 = await staff('s-link', { subId: SB.id, op: 'account' });
ok('2 a sub with no portal login → account: false (the row says "Not on the portal yet — 📨 Invite")', a2.st === 200 && a2.d.account === false, a2);
T.sp_rows.push({ id: 'spg', collection: 'users', email: SC.email, data: { id: 'spg', role: 'sub', email: SC.email, crmSubId: SC.id, approved: true } });
const a3 = await staff('s-link', { subId: SC.id, op: 'account' });
ok('2 an approved bid-site sign-in tied to the record → account: true', a3.st === 200 && a3.d.account === true, a3);
T.sp_rows[0].data.approved = false;
const a4 = await staff('s-link', { subId: SC.id, op: 'account' });
ok('2 …not approved yet → false', a4.st === 200 && a4.d.account === false, a4);
ok('2 the check only reads: no link made, no session, no e-mail', T.gc_sub_link.length === links0 && T.gc_portal_session.length === sess0 && MAILS.length === 0, { l: T.gc_sub_link.length, s: T.gc_portal_session.length, m: MAILS.length });
const nos = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify({ action: 's-link', subId: SA.id, op: 'account' }) });
ok('2 staff only (no CRM sign-in → refused)', nos.statusCode === 401, nos.statusCode);

const n = R.filter(Boolean).length;
console.log('\nSUBJOB_fn ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
