// test_SUBJOBS.mjs [build-dir] — patch SUBJOBS (owner 12/3: "When I click Subs and click the sub I should be able to click their sub portal on
// their profile. I want to be able to add jobs into their sub portals if they are on the jobs from here. Also add subs from projects, and when I
// add them there it adds the project in their portal.") Offline: the REAL portal-access.js on an in-memory Supabase; the CRM (index.html,
// harness_N) and portal.html in Chromium. Made-up data only; nothing leaves this computer.
//   A. server: the job-list rule (a Removed row takes the job off, even with a scope), the staff-only read-only previews (sub + customer),
//      "You've been added to <job>" (subs with a portal login, weekdays, once), s-login sent / opened;
//   B. the CRM: the sub's profile (🔗 Sub portal status, 🏗 Jobs), ➕ Add to a job → project.subs row → the portal lists it, Remove → archived and
//      gone from the portal, the 👷 add = the project hub tab add (same row), the hub's old list migrated on read (exact name only, "Link to …"
//      for the rest), the job's Subs & Vendors form (subId + e-mail fill + hint + Save to profile, archive instead of delete), 👁 previews,
//      🏠 Customer portal in the job header, role gating, no page errors, no blocking dialogs.
import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const HARN = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const HN = await import(pathToFileURL(HARN).href);
const em = (u, d) => u + '@' + d;
const ADMIN = Object.keys(HN.ACCOUNTS).find(e => HN.ACCOUNTS[e].id === 'u-wesley');
const EST = Object.keys(HN.ACCOUNTS).find(e => HN.ACCOUNTS[e].id === 'u-sbiffle');
const PMM = Object.keys(HN.ACCOUNTS).find(e => HN.ACCOUNTS[e].id === 'u-pm');
const OFFICE = Object.keys(HN.ACCOUNTS).find(e => HN.ACCOUNTS[e].id === 'u-office');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 'test-key', PORTAL_BASE_URL: 'https://portal.test' });
delete process.env.PORTAL_MAIL_OFF;
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

/* ═════ the made-up CRM ═════ */
const SUB = { id: 'SUBzedd1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Zedd', phone: '901-555-0141', email: em('zed', 'zedd.test'), isSub: true, trade: 'Drywall', w9: true, coi: true };
const SUB2 = { id: 'SUBdemo2', name: 'Demo Paint Co', company: 'Demo Paint Co', contact: 'Dee Demo', phone: '901-555-0142', email: '', isSub: true, trade: 'Paint' };
const SUB3 = { id: 'SUBdemo3', name: 'Quill Electric', company: 'Quill Electric', contact: 'Q Quill', phone: '901-555-0143', email: em('q', 'quill.test'), isSub: true, trade: 'Electrical' };
/* one person, two records (coordinator 12/3: a CRM record + the 'SBP…' record of their bid-site sign-up, tied by portalAliases) */
const G1 = { id: 'SUBfiig1', name: 'Jose Garza Tile', company: 'Jose Garza Tile', isSub: true, trade: 'Tile', portalAliases: ['SBPgarzatile'] };
const G2 = { id: 'SBPgarzatile', name: 'Jose Garza Tile', company: 'Jose Garza Tile', isSub: true, trade: 'Tile', bidPortalUserId: 'bp1' };
const RIV = { id: 'SUBriv1', name: 'Riverside Construction', company: 'Riverside Construction', isSub: true, trade: 'Framing' };
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PMM, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }];
const job = (id, name, po, extra) => Object.assign({ id, name, autoPO: po, address: po + ' Demo St, Memphis, TN', client: 'Pat ' + po, clientPhone: '901-555-0' + po.slice(1), clientEmail: em('pat' + po.toLowerCase(), 'cust.test'), pm: 'Demo PM', status: 'active', contract: 50000, subs: [], createdAt: now(), updatedAt: now() }, extra || {});
const J1 = job('PJ1', 'Zedd Kitchen', 'T601', { subs: [{ id: 'r1', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }] });
const J2 = job('PJ2', 'Old Bath', 'T602', { subs: [{ id: 'r2', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Removed', prevStatus: 'Awarded', removedAt: now(), removedBy: 'Demo PM' }] });
const J3 = job('PJ3', 'Lakeside Office', 'T603');
const J4 = job('PJ4', 'Hub Tower', 'T604');
const J5 = job('PJ5', 'Legacy Hub Job', 'T605');
const J6 = job('PJ6', 'Form Test House', 'T606');
const J7 = job('PJ7', 'Hub Tab Job', 'T607');
const J8 = job('PJ8', 'Brinkley Demo', 'T608', { subs: [{ id: 'rb1', name: 'Riverside Construction & Design', trade: 'Framing', status: 'Awarded' }, { id: 'rb2', name: 'Jose Garza', trade: 'Tile', status: 'Awarded' }] });
const J9 = job('PJ9', 'Alias Job', 'T609', { subs: [{ id: 'ra1', subId: G1.id, name: G1.name, trade: 'Tile', status: 'Awarded' }] });
const JOBS = [J1, J2, J3, J4, J5, J6, J7, J8, J9];
const ALLSUBS = [SUB, SUB2, SUB3, G1, G2, RIV];

let KV, T;
const MAILS = [];
function freshDb(){
  KV = { projects: JSON.parse(JSON.stringify(JOBS)), vendors: JSON.parse(JSON.stringify(ALLSUBS)), users: USERS };
  T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
    gc_staff: [{ email: ADMIN, role: 'admin', active: true, name: 'Wesley Johnson' }, { email: EST, role: 'staff', active: true, name: 'Demo Estimator' }, { email: PMM, role: 'staff', active: true, name: 'Demo PM' }, { email: OFFICE, role: 'office', active: true, name: 'Office Demo' }] };
}
freshDb();
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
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
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { const i = r.key ? tb.findIndex(x => x.key === r.key) : -1; if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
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
const SESS = 'S'.repeat(43), LINK = 'L'.repeat(43), SESS3 = 'Q'.repeat(43), LINK3 = 'K'.repeat(43);
T.gc_sub_link.push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now(), sent_at: now(), last_viewed_at: now() }, { token: LINK3, sub_id: SUB3.id, revoked: false, created_at: now() });
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SUB.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false },
  { id: sha(SESS3), kind: 'partner', sub_id: SUB3.id, links: [LINK3], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
async function portal(action, body, sess, extraHd){
  resetPA();
  const r = await PA.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://portal.test', 'x-portal-session': sess || SESS, 'x-nf-client-connection-ip': '10.9.' + (NET++ % 250) + '.1' }, extraHd || {}), body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
async function staff(action, body, email){
  resetPA();
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + (email || ADMIN) }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
const SESSG2 = 'G'.repeat(43), SESSG1 = 'H'.repeat(43);
function addPartner(sess, sid, link){ T.gc_sub_link.push({ token: link, sub_id: sid, revoked: false, created_at: now() }); T.gc_portal_session.push({ id: sha(sess), kind: 'partner', sub_id: sid, links: [link], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false }); }
addPartner(SESSG2, G2.id, 'g'.repeat(43)); addPartner(SESSG1, G1.id, 'h'.repeat(43));
const homeJobs = async (sess) => { const r = await portal('p-home', {}, sess); return r.st === 200 ? (r.d.jobs || []).map(j => j.id) : r; };

/* ─── A. the server ─── */
const SJ = PA._subjobs;
{
  const sb = { id: 'X1', name: 'X Co' };
  const P = (rows, id) => ({ id: id || 'P', subs: rows });
  ok('A1 subOnJob: a live row lists the job; a Removed row (status or removedAt) does not; rejected does not',
    SJ.subOnJob(P([{ subId: 'X1', status: 'Awarded' }]), sb, new Set()) === true && SJ.subOnJob(P([{ subId: 'X1', status: 'Removed' }]), sb, new Set()) === false &&
    SJ.subOnJob(P([{ subId: 'X1', status: 'Awarded', removedAt: now() }]), sb, new Set()) === false && SJ.subOnJob(P([{ subId: 'X1', status: 'Rejected' }]), sb, new Set()) === false);
  ok('A1 a scope sent on the job lists it — unless the sub\'s only rows there are Removed (the signed papers stay in records)',
    SJ.subOnJob(P([], 'P'), sb, new Set(['P'])) === true && SJ.subOnJob(P([{ subId: 'X1', status: 'Removed' }], 'P'), sb, new Set(['P'])) === false && SJ.subOnJob(P([{ subId: 'X1', status: 'Removed' }, { subId: 'X1', status: 'Awarded' }], 'P'), sb, new Set()) === true);
  ok('A1 a name-only row ties by the exact name (case / punctuation aside), never a near name', SJ.subOnJob(P([{ name: 'x co.' }]), sb, new Set()) === true && SJ.subOnJob(P([{ name: 'X Company' }]), sb, new Set()) === false);
  const jl = await homeJobs();
  ok('A2 the sub\'s portal lists the job they are on (Zedd Kitchen) and not the one they were Removed from (Old Bath)', Array.isArray(jl) && jl.includes(J1.id) && !jl.includes(J2.id), jl);
  T.gc_sub_scope.push({ id: 'SSC1', project_id: J2.id, sub_id: SUB.id, kind: 'scope', version: 1, status: 'accepted', title: 'Old scope', total: 100, data: { signature: { name: 'Zed' } }, created_at: now(), updated_at: now() });
  const jl2 = await homeJobs();
  ok('A2 a signed scope on the Removed job: the job stays off their list; the scope stays in gc_sub_scope (records)', Array.isArray(jl2) && !jl2.includes(J2.id) && T.gc_sub_scope.length === 1, jl2);
  /* previews: staff roles only */
  const a = await staff('s-sub-preview', { subId: SUB.id }, ADMIN), pm = await staff('s-sub-preview', { subId: SUB.id }, PMM), of = await staff('s-sub-preview', { subId: SUB.id }, OFFICE), es = await staff('s-sub-preview', { subId: SUB.id }, EST);
  ok('A3 👁 sub preview: admin, office and the PM get a 15-minute preview link (#sp=); an estimator is refused (403)', a.st === 200 && /^https:\/\/portal\.test\/#sp=[A-Za-z0-9_-]{43}$/.test(a.d.url) && pm.st === 200 && of.st === 200 && es.st === 403, { a, pm: pm.st, of: of.st, es });
  const nostaff = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify({ action: 's-sub-preview', subId: SUB.id }) });
  ok('A3 no CRM sign-in → refused', nostaff.statusCode === 401);
  const row = T.gc_portal_session.find(x => x.kind === 'preview');
  ok('A3 stored as a short-lived "preview" session (≈15 min), tied to the sub — no staff e-mail in it', !!row && row.sub_id === SUB.id && Date.parse(row.expires_at) - Date.now() < 16 * 60e3 && !JSON.stringify(row).includes(ADMIN), row);
  const PV = a.d.url.split('#sp=')[1];
  const pj = await homeJobs(PV);
  ok('A4 the preview shows exactly the sub\'s list (same jobs as their own sign-in)', Array.isArray(pj) && JSON.stringify(pj.slice().sort()) === JSON.stringify((await homeJobs()).slice().sort()), pj);
  T.gc_portal_msg.push({ id: 'Mx1', project_id: J1.id, party: 's:' + SUB.id, side: 'gc', author: 'Demo PM', text: 'Hello', created_at: now(), read_at: null });
  const pm1 = await portal('p-msgs', { projectId: J1.id }, PV);
  ok('A4 the preview reads the messages but marks nothing read', pm1.st === 200 && pm1.d.messages.length === 1 && T.gc_portal_msg.find(x => x.id === 'Mx1').read_at === null, pm1);
  const pjob = await portal('p-job', { projectId: J1.id }, PV);
  const pjs = JSON.stringify(pjob.d);
  ok('A4 customer data, the existing rule (SUBPHOTOS): name + phone only; the e-mail stays hidden unless the PM\'s "sub may see the customer" is on; no contract — the preview shows the same', pjob.st === 200 && pjs.includes(J1.clientPhone) && !pjs.includes(J1.clientEmail) && !pjs.includes('50000'), [pjs.includes(J1.clientPhone), pjs.includes(J1.clientEmail), pjs.includes('50000'), pjs.slice(Math.max(0, pjs.indexOf('50000') - 200), pjs.indexOf('50000') + 50)]);
  const writes = [['p-send', { projectId: J1.id, text: 'hi' }], ['p-sign-paper', { id: 'x' }], ['p-scope', { id: 'SSC1', op: 'sign' }], ['p-upload', { data: 'x', name: 'a.txt' }], ['p-invoice', { projectId: J1.id, amount: 10 }],
    ['p-lang', { lang: 'es' }], ['p-bid-save', { jobId: 'x' }], ['p-sched', { projectId: J1.id, op: 'save' }], ['p-codes', { projectId: J1.id }], ['p-progress', { projectId: J1.id, pct: 50 }]];
  const wr = []; for (const [act, b] of writes) { const r = await portal(act, b, PV); wr.push([act, r.st, !!r.d.preview]); }
  ok('A4 the preview cannot sign, submit, upload, invoice, message, schedule or read the access codes (403 "preview")', wr.every(x => x[1] === 403 && x[2]), wr);
  const ev0 = T.gc_sub_event.length, msg0 = T.gc_portal_msg.length;
  ok('A4 …and nothing was written for the sub (no events, no messages)', T.gc_sub_event.length === ev0 && T.gc_portal_msg.length === msg0);
  const who = await portal('whoami', {}, PV), cj = await portal('c-jobs', {}, PV);
  ok('A4 a preview token is never a sign-in (whoami / the customer door: not active)', !who.d.ok && !cj.d.ok, { who, cj });
  row.expires_at = new Date(Date.now() - 1000).toISOString();
  const exp = await portal('p-home', {}, PV);
  ok('A5 an expired preview opens nothing', exp.st !== 200 || !exp.d.ok, exp);
  /* the customer preview */
  const ca = await staff('s-cust-preview', { projectId: J1.id }, ADMIN), ce = await staff('s-cust-preview', { projectId: J1.id }, EST), cp = await staff('s-cust-preview', { projectId: J1.id }, PMM);
  ok('A6 👁 customer preview: admin / PM yes; an estimator who is not on the job: no', ca.st === 200 && /#cp=[A-Za-z0-9_-]{43}&job=PJ1$/.test(ca.d.url) && cp.st === 200 && ce.st === 403, { ca, ce: ce.st, cp: cp.st });
  KV.projects.find(p => p.id === J3.id).estimator = 'Demo Estimator';
  const ce2 = await staff('s-cust-preview', { projectId: J3.id }, EST);
  ok('A6 the job\'s own estimator may open it', ce2.st === 200, ce2);
  const CPV = ca.d.url.split('#cp=')[1].split('&')[0];
  const cjobs = await portal('c-jobs', {}, CPV), cmsg = await portal('c-msgs', { projectId: J1.id }, CPV), csend = await portal('c-send', { projectId: J1.id, text: 'x' }, CPV), cother = await portal('c-msgs', { projectId: J3.id }, CPV);
  ok('A6 the customer preview lists that job only, reads messages, cannot send (403) or open another job', cjobs.st === 200 && cjobs.d.jobs.length === 1 && cjobs.d.jobs[0].id === J1.id && cmsg.st === 200 && csend.st === 403 && !cother.d.ok, { cjobs, cmsg: cmsg.st, csend, cother });
  { const cs = JSON.stringify(cjobs.d) + JSON.stringify(cmsg.d); ok('A6 no sub data in the customer view (no sub name / id)', !cs.includes('Zedd Drywall') && !cs.includes(SUB.id), cs.slice(Math.max(0, cs.search(/Zedd Drywall|SUBzedd1/) - 200), cs.search(/Zedd Drywall|SUBzedd1/) + 60)); }
  const cAsSub = await portal('p-home', {}, CPV);
  ok('A6 a customer preview never opens the sub portal', cAsSub.st !== 200 || !cAsSub.d.ok);
  /* "You've been added" */
  const wk = SJ.weekendCT(Date.parse('2026-12-05T18:00:00Z')) && SJ.weekendCT(Date.parse('2026-12-06T18:00:00Z')) && !SJ.weekendCT(Date.parse('2026-12-07T18:00:00Z'));
  ok('A7 the no-weekend rule (Central time): Saturday / Sunday yes, Monday no', wk);
  KV.projects.find(p => p.id === J3.id).subs = [{ id: 'r9', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }, { id: 'r10', subId: SUB2.id, name: SUB2.name, status: 'Awarded' }];
  const n1 = await staff('s-job-added', { projectId: J3.id, subId: SUB.id }), n2 = await staff('s-job-added', { projectId: J3.id, subId: SUB.id }), n3 = await staff('s-job-added', { projectId: J3.id, subId: SUB2.id }), n4 = await staff('s-job-added', { projectId: J4.id, subId: SUB.id });
  const weekend = SJ.weekendCT();
  if (weekend) ok('A7 today is a Saturday / Sunday in Central time: nothing is sent', n1.d.skipped === 'weekend' && MAILS.length === 0, n1);
  else ok('A7 a sub with a portal login hears "You\'ve been added to …" once, to the sub only, with the job\'s deep link; a line in their thread', /* owner rule (12/18, _lib/subnotify.js): a routine notice is a line in the portal — the e-mail goes out only when that is switched on */ n1.d.ok && !n1.d.skipped && MAILS.length === (n1.d.sent ? 1 : 0) && (!n1.d.sent || (MAILS[0].to.join() === SUB.email && /You've been added to/.test(MAILS[0].subject) && (/#t=[A-Za-z0-9_-]+&amp;job=PJ3|#t=[A-Za-z0-9_-]+&job=PJ3/.test(MAILS[0].html)))) && T.gc_portal_msg.some(m => m.project_id === J3.id && /^👷 You were added/.test(m.text)), { n1, m: MAILS.map(m => [m.to, m.subject]) });
  ok('A7 never twice; a sub with no e-mail / not on the job: nothing', n2.d.sent === false && (weekend || n2.d.skipped === 'already told') && n3.d.sent === false && n4.d.skipped === 'not on the job' && MAILS.length <= 1, { n2, n3, n4 });
  ok('A7 no customer was e-mailed', !MAILS.some(m => m.to.some(t => /cust\.test/.test(t))));
  T.gc_portal.push({ token: 'C'.repeat(43), project_id: J1.id, revoked: false, created_at: now(), sent_at: now(), sent_via: 'email', last_viewed_at: null });
  const lg = await staff('s-login', { projectId: J1.id });
  /* duplicates: subId first, then an alias id, then (a row with no id) the exact name */
  const g2 = await homeJobs(SESSG2), g1 = await homeJobs(SESSG1);
  ok('A9 a job row tied to the CRM record shows in the portal of the same person\'s SBP… record (portalAliases), and in its own', Array.isArray(g2) && g2.includes(J9.id) && Array.isArray(g1) && g1.includes(J9.id), { g2, g1 });
  ok('A9 a near name ("Jose Garza" vs "Jose Garza Tile") with no subId lists nothing (until someone links it)', !g2.includes(J8.id) && !g1.includes(J8.id));
  const ids = SJ.subAliasIds(KV, G2);
  ok('A9 alias ids both ways (the SBP record ↔ the CRM record that lists it)', ids.includes(G1.id) && ids.includes(G2.id) && SJ.subAliasIds(KV, G1).includes(G2.id), ids);
  ok('A9 a row tied to another sub id never matches by name', SJ.rowIsSub({ subId: 'SUBother', name: G1.name }, G1) === false && SJ.rowIsSub({ name: 'jose garza tile' }, G1) === true && SJ.rowIsSub({ subId: G2.id }, G1) === true);
  ok('A8 s-login also says sent / opened (🏠 Customer portal)', lg.st === 200 && !!lg.d.sentAt && lg.d.sentVia === 'email' && lg.d.viewedAt === null && lg.d.loginWorks === true, lg.d);
}

/* ─── B. the CRM ─── */
freshDb(); MAILS.length = 0;
T.gc_sub_link.push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now(), sent_at: now(), last_viewed_at: now() }, { token: LINK3, sub_id: SUB3.id, revoked: false, created_at: now() });
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SUB.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
T.gc_portal.push({ token: 'C'.repeat(43), project_id: J6.id, revoked: false, created_at: now(), sent_at: now(), sent_via: 'email', last_viewed_at: now() });
addPartner(SESSG2, G2.id, 'g'.repeat(43));
HN.resetCloud();
HN.cset('users', USERS); HN.cset('projects', JOBS); HN.cset('vendors', ALLSUBS); HN.cset('subs', []);
const syncKV = () => { const p = HN.cget('projects'); if (Array.isArray(p)) KV.projects = p; const v = HN.cget('vendors'); if (Array.isArray(v)) KV.vendors = v; };
async function crm(email){
  const A = await HN.computer(email, { build: BUILD, viewport: { width: 1440, height: 900 } });
  A.calls = [];
  await A.ctx.route('**/.netlify/functions/portal-access*', async rt => {
    const rq = rt.request(); let b = {}; try { b = JSON.parse(rq.postData() || '{}'); } catch (e) {} A.calls.push(b.action + (b.op ? ':' + b.op : ''));
    syncKV(); resetPA();
    const hd = Object.assign({ origin: 'https://crm.grayco-cs.com' }, /^s-/.test(b.action) ? { authorization: 'Bearer staff:' + email } : {}, rq.headers()['x-portal-session'] ? { 'x-portal-session': rq.headers()['x-portal-session'] } : {});
    const resp = await PA.handler({ httpMethod: 'POST', headers: hd, body: rq.postData() || '{}' });
    return rt.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
  });
  await A.ctx.route('https://portal.test/**', rt => rt.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>portal</title>' }));   /* the 👁 tab: only its address is checked here */
  ok('B0 signed in (' + HN.ACCOUNTS[email].role + ')', await HN.signIn(A, email, 25000));
  await sleep(5000);
  return A;
}
const A = await crm(ADMIN);
const P = A.page();
const openSub = async (A, name) => {
  await A.ev(() => window._setView('projects')); await sleep(400);
  await A.ev(() => window._setView('subs'));
  const id = await A.ev(n => (window._gcSubJobs.exactSub(n) || {}).id, name);
  await HN.waitFor(A, n => [...document.querySelectorAll('b')].some(b => b.offsetParent && b.textContent.trim() === n), name, 15000);
  await A.ev(n => { const b = [...document.querySelectorAll('b')].find(x => x.offsetParent && x.textContent.trim() === n); if (b) b.click(); }, name);
  return HN.waitFor(A, id => { const h = document.querySelector('[data-gcsj-host="' + id + '"] [data-gcsj-sub]'); return h && !/Checking/.test(h.querySelector('[data-gcsj-link]').textContent) ? h.innerText : null; }, id, 15000);
};
let prof = await openSub(A, SUB.name);
ok('B1 the sub\'s profile shows 🔗 Sub portal with the link status (opened …) and Send link / Copy link / 👁 View their portal', !!prof && /🔗 Sub portal/.test(prof) && /Link opened/.test(prof) && /Send link/.test(prof) && /Copy link/.test(prof) && /View their portal/.test(prof), prof);
ok('B1 🏗 Jobs: the job they are on (name · PO · address), not the one they were removed from (that one under "Removed earlier")', !!prof && /Jobs \(1\)/.test(prof) && /Zedd Kitchen · PO T601/.test(prof) && /Removed earlier[^\n]*Old Bath/.test(prof), prof);
/* ➕ Add to a job */
await A.ev(() => document.querySelector('[data-gcsj-host] [data-gcsj="add"]').click());
await HN.waitFor(A, () => !!document.querySelector('#gcsj-pick #gcsj-q'), null, 5000);
await P.fill('#gcsj-pick #gcsj-q', 'T603');
const pickList = await A.ev(() => [...document.querySelectorAll('#gcsj-pick [data-pid]')].map(b => b.getAttribute('data-pid')));
ok('B2 ➕ Add to a job: search by PO finds the job', pickList.length === 1 && pickList[0] === J3.id, pickList);
await P.fill('#gcsj-pick #gcsj-q', 'lakeside');
await A.ev(() => document.querySelector('#gcsj-pick [data-pid="PJ3"]').click());
await P.fill('#gcsj-pick #gcsj-trade', 'Drywall finish');
await A.ev(() => document.querySelector('#gcsj-go').click());
const row3 = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.subId === 'SUBzedd1'); }, J3.id, 10000);
ok('B2 → a project.subs row: { subId, name, trade, status Awarded, w9, insured, addedBy, addedDate, addedVia }', !!row3 && row3.name === SUB.name && row3.trade === 'Drywall finish' && row3.status === 'Awarded' && row3.w9 === true && row3.insured === true && row3.addedBy && row3.addedDate && /^PSB/.test(row3.id), row3);
const cl3 = await HN.waitFor(A, () => true, null, 100) && await (async () => { for (let i = 0; i < 180; i++) { const p = (HN.cget('projects') || []).find(x => x.id === J3.id); if (p && (p.subs || []).some(r => r.subId === SUB.id)) return p; await sleep(250); } return null; })();
ok('B2 saved to the cloud like a person\'s job edit', !!cl3);
syncKV();
let jl = await homeJobs();
ok('B2 the sub\'s portal now lists Lakeside Office', Array.isArray(jl) && jl.includes(J3.id), jl);
prof = await HN.waitFor(A, () => { const h = document.querySelector('[data-gcsj-host]'); return h && /Lakeside Office/.test(h.innerText) ? h.innerText : null; }, null, 8000);
ok('B2 the profile lists it (Jobs (2))', !!prof && /Jobs \(2\)/.test(prof), prof);
/* tap a job → the job */
await A.ev(() => document.querySelector('[data-gcsj-host] [data-gcsj="open"][data-pid="PJ1"]').click());
const opened = await HN.waitFor(A, () => { const h = document.querySelector('main h1'); return h && h.textContent.trim() === 'Zedd Kitchen'; }, null, 15000);
ok('B2 tapping a job opens it', !!opened);
/* Remove from job */
prof = await openSub(A, SUB.name);
await A.ev(() => document.querySelector('[data-gcsj-host] [data-gcsj="remove"][data-pid="PJ3"]').click());
await HN.waitFor(A, () => !!document.querySelector('#gcsj-remove #gcsj-rm'), null, 5000);
await A.ev(() => document.querySelector('#gcsj-rm').click());
const rm = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); const r = p && (p.subs || []).find(r => r.subId === 'SUBzedd1'); return r && r.status === 'Removed' ? r : null; }, J3.id, 10000);
ok('B3 Remove from job archives the row (status Removed, removedAt / removedBy, prevStatus) — the row is still there', !!rm && !!rm.removedAt && !!rm.removedBy && rm.prevStatus === 'Awarded' && rm.id === row3.id, rm);
await sleep(1500); syncKV();
jl = await homeJobs();
ok('B3 …and Lakeside Office left the sub\'s portal', Array.isArray(jl) && !jl.includes(J3.id) && jl.includes(J1.id), jl);
/* re-adding revives the same row */
await A.ev(() => window._gcSubJobs.addToJob('PJ3', 'SUBzedd1', 'Drywall'));
await HN.waitFor(A, pid => (window._crm.projects.find(x => x.id === pid).subs || []).some(r => r.subId === 'SUBzedd1' && r.status === 'Awarded'), J3.id, 8000);   /* the page redraws a moment after the save */
const rv = await A.ev(pid => (window._crm.projects.find(x => x.id === pid).subs || []).filter(r => r.subId === 'SUBzedd1'), J3.id);
ok('B3 adding them back revives the same row (no duplicate; the removal kept in removedLog)', rv.length === 1 && rv[0].status === 'Awarded' && !rv[0].removedAt && rv[0].removedLog.length === 1, rv);

/* 👷 hub add  ==  💎 project hub tab add */
await A.ev(pid => window._gcSubHub.open(pid), J4.id);
await HN.waitFor(A, () => !!document.querySelector('#gcsub-hub [data-act="add-sub"]'), null, 8000);
await A.ev(() => document.querySelector('#gcsub-hub [data-act="add-sub"]').click());
await HN.waitFor(A, () => !!document.querySelector('#gcsub-add #as-sub'), null, 5000);
await P.selectOption('#gcsub-add #as-sub', SUB3.id); await P.fill('#gcsub-add #as-trade', 'Electrical');
await A.ev(() => document.querySelector('#as-go').click());
const hubRow = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.subId === 'SUBdemo3'); }, J4.id, 10000);
await A.ev(() => { ['gcsub-hub', 'gcsub-add'].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); }); });
const dlg0 = A.dialogs.length;
await A.ev(pid => window.gcProjectHub.addSub(pid), J7.id);
const tabSheet = await HN.waitFor(A, () => !!document.querySelector('#gcsub-add #as-sub'), null, 5000);
ok('B4 the 💎 project hub\'s "+ Add Sub" opens the 👷 add sheet (no prompts)', !!tabSheet && A.dialogs.length === dlg0, A.dialogs.slice(dlg0));
await P.selectOption('#gcsub-add #as-sub', SUB3.id); await P.fill('#gcsub-add #as-trade', 'Electrical');
await A.ev(() => document.querySelector('#as-go').click());
const tabRow = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.subId === 'SUBdemo3'); }, J7.id, 10000);
const shape = r => r && JSON.stringify(Object.keys(r).filter(k => k !== 'scope' && k !== 'scopeLog').sort()) + '|'   /* SUBSCOPE: a row added with the scope picker also carries its scope */ + [r.subId, r.name, r.trade, r.status, r.w9, r.insured, r.addedVia].join('|');
ok('B4 the project hub tab add and the 👷 add produce the same row (same fields, tied by subId)', !!hubRow && !!tabRow && shape(hubRow) === shape(tabRow), [hubRow, tabRow]);
await A.ev(() => { const e = document.getElementById('gcsub-add'); if (e) e.remove(); const h = document.getElementById('gc-projhub-root'); if (h) h.remove(); });
/* the 💎 hub's old browser-only list: migrated on read */
await A.ev(pid => { localStorage.setItem('gc_hub_' + pid + '_subs', JSON.stringify([{ id: 'HB1', name: 'Zedd Drywall LLC', trade: 'Drywall', phone: '', email: '', contract: '', note: '' }, { id: 'HB2', name: 'Demo Paint', trade: 'Paint', phone: '', email: '', contract: '', note: '' }])); }, J5.id);
await A.ev(async pid => { await window.gcProjectHub.openHub(pid); window.gcProjectHub.setTab('subs', pid); }, J5.id);
const mig = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.subId === 'SUBzedd1'); }, J5.id, 10000);
ok('B5 the hub\'s old list: the exact-name row is tied to the Subs list and put on the job (project.subs, subId)', !!mig && mig.status === 'Awarded', mig);
const unl = await HN.waitFor(A, () => { const r = document.querySelector('#gc-projhub-root [data-gcsj-unlinked]'); return r ? r.innerText : null; }, null, 8000);
const p5 = await A.ev(pid => (window._crm.projects.find(x => x.id === pid).subs || []).map(r => r.name), J5.id);
ok('B5 "Demo Paint" (not exact) is NOT auto-linked: the "not tied to a sub in the Subs list" note + a one-tap "Link to Demo Paint Co"', !!unl && /not tied to a sub in the Subs list/.test(unl) && /Link to Demo Paint Co/.test(unl) && !p5.includes('Demo Paint Co'), { unl, p5 });
await A.ev(() => document.querySelector('#gc-projhub-root [data-gcsj="hublink"]').click());
const linked = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.subId === 'SUBdemo2'); }, J5.id, 10000);
ok('B5 one tap links it (the same row shape)', !!linked && shape(linked).split('|')[0] === shape(hubRow).split('|')[0], linked);
await A.ev(() => { const h = document.getElementById('gc-projhub-root'); if (h) h.remove(); });

/* the job's Subs & Vendors form */
await A.ev(pid => { window._setView('projects'); window._navToJob(pid); }, J6.id);
await HN.waitFor(A, () => { const h = document.querySelector('main h1'); return h && h.textContent.trim() === 'Form Test House'; }, null, 15000);
await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^Subs\/Vendors/.test(x.textContent.trim())); if (b) b.click(); });
await HN.waitFor(A, () => [...document.querySelectorAll('button')].some(x => x.offsetParent && x.textContent.trim() === '+ Add Sub / Vendor'), null, 8000);
await A.ev(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '+ Add Sub / Vendor').click());
await HN.waitFor(A, () => !!document.querySelector('input[list="proj_sub_list"]'), null, 5000);
const formVals = () => A.ev(() => { const n = document.querySelector('input[list="proj_sub_list"]'); const box = n.closest('div[style]').parentElement.closest('div'); const em = document.querySelector('input[type="email"]'); const lab = l => { const x = [...document.querySelectorAll('label, div')].find(d => d.firstChild && d.firstChild.textContent === l && d.querySelector('input')); return x ? x.querySelector('input').value : null; };
  return { name: n.value, email: em ? em.value : null, phone: lab('Phone'), contact: lab('Contact Name'), hint: (document.querySelector('[data-gcsj-noemail]') || {}).textContent || '', save: (document.querySelector('[data-gcsj-saveemail]') || {}).textContent || '' }; });
await P.fill('input[type="email"]', '');
await P.fill('input[list="proj_sub_list"]', 'Zedd Drywall LLC');
let fv = await formVals();
ok('B6 picking a sub (exact name) fills the empty E-mail, Phone and Contact from their profile', fv.email === SUB.email && fv.phone === SUB.phone && fv.contact === SUB.contact, fv);
await P.fill('input[list="proj_sub_list"]', 'Zedd Drywall LL');
fv = await formVals();
ok('B6 a near name ties nothing (the filled fields go back to empty)', fv.email === '' && fv.phone === '', fv);
await P.fill('input[type="email"]', em('typed', 'by.person'));
await P.fill('input[list="proj_sub_list"]', 'Zedd Drywall LLC');
fv = await formVals();
ok('B6 what a person typed is never overwritten', fv.email === em('typed', 'by.person') && fv.phone === SUB.phone, fv);
await P.fill('input[type="email"]', '');
await P.fill('input[list="proj_sub_list"]', 'Demo Paint Co');
fv = await formVals();
ok('B6 a sub whose profile has no e-mail: "No e-mail on Demo Paint Co\'s profile — add one there to send their portal link."', fv.hint === 'No e-mail on Demo Paint Co\'s profile — add one there to send their portal link.' && fv.phone === SUB2.phone, fv);
await P.fill('input[type="email"]', em('dee', 'demopaint.test'));
fv = await formVals();
ok('B6 an e-mail typed here → a one-tap "Save to Demo Paint Co\'s profile" (not automatic)', fv.save === 'Save to Demo Paint Co\'s profile' && !(await A.ev(() => (window._crm.subs || []).concat(window._crm.vendors || []).find(x => x.id === 'SUBdemo2').email)), fv);
await A.ev(() => document.querySelector('[data-gcsj-saveemail]').click());
const savedEm = await HN.waitFor(A, () => { const x = (window._crm.subs || []).concat(window._crm.vendors || []).find(x => x.id === 'SUBdemo2'); return x && x.email; }, null, 8000);
ok('B6 tapping it saves the e-mail to the sub\'s profile', savedEm === em('dee', 'demopaint.test'), savedEm);
await A.ev(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Add to Project').click());
const fRow = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.name === 'Demo Paint Co'); }, J6.id, 10000);
ok('B7 the form\'s row is tied to the Subs list by subId (so the job shows in their portal)', !!fRow && fRow.subId === 'SUBdemo2' && !('_sjAuto' in fRow), fRow);
for (let i = 0; i < 180; i++) { const p = (HN.cget('projects') || []).find(x => x.id === J6.id); if (p && (p.subs || []).some(r => r.subId === SUB2.id && !r.removedAt)) break; await sleep(250); } syncKV();
const subSess2 = 'R'.repeat(43); T.gc_sub_link.push({ token: 'M'.repeat(43), sub_id: SUB2.id, revoked: false, created_at: now() }); T.gc_portal_session.push({ id: sha(subSess2), kind: 'partner', sub_id: SUB2.id, links: ['M'.repeat(43)], created_at: now(), expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: now(), revoked: false });
let jl2 = await homeJobs(subSess2);
ok('B7 Demo Paint Co\'s portal lists Form Test House', Array.isArray(jl2) && jl2.includes(J6.id), jl2);
/* Remove in the form: archive, no confirm dialog */
const dlg1 = A.dialogs.length;
const trash = await HN.waitFor(A, () => { const tr = [...document.querySelectorAll('tr')].find(x => x.offsetParent && /Demo Paint Co/.test(x.textContent) && x.querySelector('td')); const b = tr && [...tr.querySelectorAll('button, span')].find(x => x.textContent.trim() === '🗑'); if (b) { b.click(); return true; } return null; }, null, 8000);
ok('B7 the row\'s 🗑 in the Subs & Vendors table', !!trash);
const fRm = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); const r = p && (p.subs || []).find(r => r.name === 'Demo Paint Co'); return r && r.status === 'Removed' ? r : null; }, J6.id, 8000);
ok('B7 Remove in the form archives the row (kept, status Removed) — no blocking dialog', !!fRm && !!fRm.removedAt && A.dialogs.length === dlg1, { fRm, d: A.dialogs.slice(dlg1) });
await sleep(2500); syncKV();
jl2 = await homeJobs(subSess2);
ok('B7 …and the job left their portal', Array.isArray(jl2) && !jl2.includes(J6.id), jl2);

/* 🏠 Customer portal in the job header */
const cbtn = await HN.waitFor(A, () => { const b = document.getElementById('gcCustPortalBtn'), g = document.getElementById('_gcGPOpenBtn'); return b && g && b.parentElement === g.parentElement ? b.textContent : null; }, null, 10000);
ok('B8 the job header has "🏠 Customer portal" right next to 📸 Open in GrayCo Photos', cbtn === '🏠 Customer portal', cbtn);
await A.ev(() => document.getElementById('gcCustPortalBtn').click());
const cs = await HN.waitFor(A, () => { const s = document.getElementById('gcsj-cust'); return s && s.querySelector('[data-gcsj-login]') ? s.innerText : null; }, null, 10000);
ok('B8 the sheet: the login, sent / opened, 📨 Send welcome / login, 💬 Messages, 👁 View their portal', !!cs && /Login: /.test(cs) && /Sent .*email/.test(cs) && /opened/.test(cs) && /Send welcome/.test(cs) && /Messages/.test(cs) && /View their portal/.test(cs), cs);
ok('B8 no sub data in the customer sheet', !!cs && !/Zedd|Demo Paint|Quill/.test(cs), cs);
let popup = null; A.ctx.once('page', p => { popup = p; });
await A.ev(() => document.querySelector('#gcsj-cust [data-gcsj="cpreview"]').click());
await HN.waitFor(A, () => true, null, 100); for (let i = 0; i < 30 && !popup; i++) await sleep(200);
ok('B8 👁 View their portal → the server\'s read-only customer preview (#cp=…&job=PJ6) opens in a new tab', A.calls.includes('s-cust-preview') && !!popup && /#cp=[A-Za-z0-9_-]{43}&job=PJ6/.test(popup.url()), { calls: A.calls.slice(-5), url: popup && popup.url() });
if (popup) await popup.close().catch(() => {});
await A.ev(() => { const s = document.getElementById('gcsj-cust'); if (s) s.remove(); });
/* the 🏠 sheet's welcome reuses the hub's welcome sheet */
await A.ev(() => document.getElementById('gcCustPortalBtn').click());
await HN.waitFor(A, () => !!document.querySelector('#gcsj-cust [data-gcsj="welcome"]'), null, 8000);
await A.ev(() => document.querySelector('#gcsj-cust [data-gcsj="welcome"]').click());
const wl = await HN.waitFor(A, () => !!document.getElementById('gcsub-welcome'), null, 8000);
ok('B8 📨 Send welcome / login opens the existing welcome sheet', !!wl);
await A.ev(() => { const s = document.getElementById('gcsub-welcome'); if (s) s.remove(); });

/* 👁 the sub preview from the profile */
await openSub(A, SUB.name);
popup = null; A.ctx.once('page', p => { popup = p; });
await A.ev(() => document.querySelector('[data-gcsj-host] [data-gcsj="preview"]').click());
for (let i = 0; i < 30 && !popup; i++) await sleep(200);
const spUrl = popup ? popup.url() : '';
ok('B9 👁 View their portal (profile) → a server-made read-only preview (#sp=) in a new tab', A.calls.includes('s-sub-preview') && /#sp=[A-Za-z0-9_-]{43}$/.test(spUrl), { calls: A.calls.slice(-4), spUrl });
if (popup) await popup.close().catch(() => {});
/* the preview page itself (portal.html) */
const PV = spUrl.split('#sp=')[1];
const Pp = await A.ctx.newPage();
const perrs = []; Pp.on('pageerror', e => perrs.push(String(e.message).slice(0, 200)));
await Pp.addInitScript(() => { try { localStorage.setItem('gc_portal_s', 'REAL-SESSION-KEEP'); } catch (e) {} });
await Pp.goto('http://app.local/portal.html#sp=' + PV, { waitUntil: 'domcontentloaded' });
await Pp.waitForSelector('#tabs [data-tab="home"]', { timeout: 20000 }).catch(() => {}); await Pp.click('#tabs [data-tab="home"]').catch(() => {});   /* the portal opens on 🏠 Home (tiles); their jobs are on 🧰 My jobs */
const pvText = await HN.waitFor({ ev: (f, a) => Pp.evaluate(f, a) }, () => { const b = document.getElementById('gcPreviewBar'); const m = document.getElementById('main'); return b && m && /Zedd Kitchen/.test(m.innerText) ? b.textContent + ' || ' + m.innerText.slice(0, 400) : null; }, null, 20000);
ok('B9 portal.html: the preview opens the sub\'s own portal (their jobs) under a "Staff preview — read only" bar', !!pvText && /Staff preview/.test(pvText) && /read only|Read only/i.test(pvText) && /Zedd Kitchen/.test(pvText), pvText);
const kept = await Pp.evaluate(() => { const g = Storage.prototype.getItem; return { hash: location.hash }; });
const realS = await (async () => { const p2 = await A.ctx.newPage(); await p2.goto('http://app.local/robots.txt').catch(() => {}); const v = await p2.evaluate(() => localStorage.getItem('gc_portal_s')).catch(() => null); await p2.close(); return v; })();
ok('B9 the preview token is not kept in the address bar or the browser\'s storage (a real sign-in there is untouched)', !/sp=/.test(kept.hash) && realS === 'REAL-SESSION-KEEP', { kept, realS });
const pw = await Pp.evaluate(async t => { const r = await fetch('/.netlify/functions/portal-access', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-portal-session': t }, body: JSON.stringify({ action: 'p-send', projectId: 'PJ1', text: 'as the sub' }) }); return { st: r.status, d: await r.json() }; }, PV);
ok('B9 from the preview page a message as the sub is refused (403 preview)', pw.st === 403 && pw.d.preview === true, pw);
ok('B9 no page errors in the preview page', perrs.length === 0, perrs);
await Pp.close();

/* B13: Brinkley-like rows with no subId → one-tap "Link to <sub>"; duplicates count once */
await A.ev(async pid => { await window.gcProjectHub.openHub(pid); window.gcProjectHub.setTab('subs', pid); }, J8.id);
const lk = await HN.waitFor(A, () => { const b = [...document.querySelectorAll('#gc-projhub-root [data-gcsj="rowlink"]')]; return b.length ? b.map(x => x.textContent + '|' + x.getAttribute('data-sub') + '|' + x.getAttribute('data-row')) : null; }, null, 8000);
ok('B13 the job\'s untied rows ("Riverside Construction & Design", "Jose Garza") each get "Link to <sub>" — the two Garza records as one (the CRM record)', !!lk && lk.includes('Link to Riverside Construction|SUBriv1|rb1') && lk.filter(x => /Garza/.test(x)).length === 1 && lk.includes('Link to Jose Garza Tile|SUBfiig1|rb2'), lk);
ok('B13 …nothing linked on its own', await A.ev(pid => window._crm.projects.find(x => x.id === pid).subs.every(r => !r.subId), J8.id));
await A.ev(() => document.querySelector('#gc-projhub-root [data-gcsj="rowlink"][data-row="rb2"]').click());
const gl = await HN.waitFor(A, pid => { const r = window._crm.projects.find(x => x.id === pid).subs.find(r => r.id === 'rb2'); return r && r.subId ? r : null; }, J8.id, 10000);
ok('B13 one tap ties the row (subId; its name, trade and status kept; linkedBy)', !!gl && gl.subId === G1.id && gl.name === 'Jose Garza' && gl.trade === 'Tile' && gl.status === 'Awarded' && !!gl.linkedBy, gl);
for (let i = 0; i < 180; i++) { const p = (HN.cget('projects') || []).find(x => x.id === J8.id); if (p && p.subs.some(r => r.id === 'rb2' && r.subId)) break; await sleep(250); } syncKV();
const gj = await homeJobs(SESSG2);
ok('B13 …and the job shows in the portal of his SBP… sign-in (alias of the CRM record)', Array.isArray(gj) && gj.includes(J8.id) && gj.includes(J9.id), gj);
const gOn = await A.ev(() => window._gcSubJobs.jobsOf('SBPgarzatile').on.map(j => j.pid));
ok('B13 the duplicate record\'s profile Jobs list counts the alias rows as the same sub', gOn.includes('PJ8') && gOn.includes('PJ9'), gOn);
await A.ev(() => { const h = document.getElementById('gc-projhub-root'); if (h) h.remove(); });
const rprof = await openSub(A, RIV.name);
ok('B13 the sub\'s profile: "Not tied yet" — Brinkley Demo, row “Riverside Construction & Design” + "Link to Riverside Construction"', !!rprof && /Not tied yet \(1\)/.test(rprof) && /Brinkley Demo — row “Riverside Construction & Design”/.test(rprof) && /Jobs \(0\)/.test(rprof), rprof);
await A.ev(() => document.querySelector('[data-gcsj-host] [data-gcsj="rowlink"][data-row="rb1"]').click());
const rl = await HN.waitFor(A, pid => { const r = window._crm.projects.find(x => x.id === pid).subs.find(r => r.id === 'rb1'); return r && r.subId ? r : null; }, J8.id, 10000);
const rprof2 = await HN.waitFor(A, () => { const h = document.querySelector('[data-gcsj-host]'); return h && /Jobs \(1\)/.test(h.innerText) ? h.innerText : null; }, null, 8000);
ok('B13 tapping it ties the row and the job moves to their Jobs', !!rl && rl.subId === RIV.id && !!rprof2 && /Brinkley Demo/.test(rprof2) && !/Not tied yet/.test(rprof2), { rl, rprof2 });

ok('B10 no page errors in the CRM', A.errs.length === 0, A.errs.slice(0, 5));
ok('B10 no blocking dialogs (alert / confirm / prompt)', A.dialogs.length === 0, A.dialogs);
await A.close();

/* role gating: an estimator (not PM / office / admin) */
const E = await crm(EST);
const eprof = await openSub(E, SUB.name);
ok('B11 an estimator sees the portal status and jobs, but no 👁 View their portal / ➕ Add / Remove', !!eprof && /Sub portal/.test(eprof) && !/View their portal/.test(eprof) && !/Add to a job/.test(eprof) && !/Remove from job/.test(eprof), eprof);
await E.ev(pid => { window._setView('projects'); window._navToJob(pid); }, J1.id);
await HN.waitFor(E, () => !!document.getElementById('_gcGPOpenBtn'), null, 10000); await sleep(2500);
ok('B11 …and no 🏠 Customer portal on a job that is not theirs', !(await E.ev(() => !!document.getElementById('gcCustPortalBtn'))));
ok('B11 no page errors / dialogs', E.errs.length === 0 && E.dialogs.length === 0, E.errs.concat(E.dialogs).slice(0, 4));
await E.close();
const M = await crm(PMM);
const mprof = await openSub(M, SUB.name);
ok('B12 a PM sees 👁 View their portal and ➕ Add to a job (by role)', !!mprof && /View their portal/.test(mprof) && /Add to a job/.test(mprof), mprof);
ok('B12 no page errors / dialogs', M.errs.length === 0 && M.dialogs.length === 0, M.errs.concat(M.dialogs).slice(0, 4));
await M.close();

const n = R.filter(Boolean).length;
console.log('\nSUBJOBS ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
