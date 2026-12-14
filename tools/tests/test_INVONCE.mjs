/* patch INVONCE — one bid invite per sub per job · approved subs only · manual adds · Who to invite · strict trades · the sub's trades.
   Usage: node tools/tests/test_INVONCE.mjs [shots dir]
   The REAL bid-hub.js / subportal.js / subnotify.js on an in-memory Supabase; the CRM's ✉️ Invite subs block (from index.html) and the built
   bid site (subportal/) in Chromium. Made-up companies, people, places and e-mails only; e-mail is captured, nothing leaves the machine. */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || i === undefined ? '' : '  — ' + String(typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 700))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', SITE_ORIGIN: 'https://bids.test', CUST_QUIET_OFF: '1' });
['RESEND_API_KEY', 'TWILIO_ACCOUNT_SID', 'BID_PORTAL_AUTO', 'PORTAL_MAIL_OFF', 'SUB_BID_HOLD_OFF', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);
const DB = { rows: [], staff: [], kv: new Map() }, TOK = {}, ACC = {};
const nowIso = () => new Date().toISOString();
const putRow = (collection, id, data, extra) => { const r = Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: nowIso() }, extra || {}); const i = DB.rows.findIndex(x => x.key === r.key); if (i >= 0) DB.rows[i] = r; else DB.rows.push(r); return r; };
const rowsOf = c => DB.rows.filter(r => r.collection === c);
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => (/content-type/i.test(k) ? 'application/json' : null) }, json: async () => (typeof body === 'string' ? JSON.parse(body || 'null') : body), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const dec = v => decodeURIComponent(String(v || ''));
function query(rows, q){ for (const [k, v] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
  if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === dec(v.slice(3)));
  else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); } } return rows; }
async function sbFetch(url, init){
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  const auth = String((typeof hd.get === 'function' ? hd.get('Authorization') : (hd.Authorization || hd.authorization)) || '').replace(/^Bearer\s+/i, '');
  if (u.pathname === '/auth/v1/user') { const e = TOK[auth]; return e ? res(200, { id: ACC[e].id, email: e }) : res(401, {}); }
  if (u.pathname.startsWith('/auth/v1/')) return res(200, {});
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { JSON.parse(init.body).forEach(r => { const i = DB.rows.findIndex(x => x.key === r.key); const row = JSON.parse(JSON.stringify(r)); if (i >= 0) DB.rows[i] = Object.assign({}, DB.rows[i], row); else DB.rows.push(row); }); return res(201, []); }
    const rows = query(DB.rows.slice(), q);
    if (m === 'DELETE') { rows.forEach(r => DB.rows.splice(DB.rows.indexOf(r), 1)); return res(204, ''); }
    return res(200, JSON.parse(JSON.stringify(rows.sort((a, b) => (a.key < b.key ? -1 : 1)))));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, query(DB.staff.slice(), q));
  if (u.pathname === '/rest/v1/gc_kv' || u.pathname === '/rest/v1/gc_lead_inbox_kv') {
    if (m !== 'GET') { try { const b = JSON.parse(init.body || 'null'); (Array.isArray(b) ? b : [b]).forEach(x => { if (x && x.key) DB.kv.set(x.key, x.value); }); } catch (e) {} return res(201, []); }
    return res(200, query([...DB.kv.entries()].map(([key, value]) => ({ key, value, updated_at: nowIso() })), q));
  }
  if (u.pathname.startsWith('/rest/v1/')) return res(m === 'GET' ? 200 : 201, []);
  return res(404, {});
}
globalThis.fetch = async (url, init) => (new URL(String(url)).host === 'sb.test' ? sbFetch(String(url), init) : res(404, {}));

const SPF = require(path.join(ROOT, 'netlify/functions/subportal.js'));
const HB = require(path.join(ROOT, 'netlify/functions/bid-hub.js'))._test;
const INO = require(path.join(ROOT, 'netlify/functions/_lib/invonce.js'));
const SN = require(path.join(ROOT, 'netlify/functions/_lib/subnotify.js'));
const SM = require(path.join(ROOT, 'sub-match.js'));
const IVF = require(path.join(ROOT, 'invite-fit.js'));
const BM = require(path.join(ROOT, 'netlify/functions/_lib/bidmail.js'));
/* the mail and the sub-notice queue, in memory; the clock pinned (Central) */
const MAIL = []; SPF._hub.sendMail = async (to, subject, html) => { MAIL.push({ to: String(to), subject, html }); return true; };
let QST = null; SN._D.state = async () => QST; SN._D.cas = async fn => { const v = fn(QST ? JSON.parse(JSON.stringify(QST)) : null); if (v !== undefined) QST = v; return true; };
SN._D.readSettings = async () => null; SN._D.writeSettings = async () => true;
const CST = (h, mi) => Date.parse('2027-01-13T00:00:00Z') + (h + 6) * 3600e3 + (mi || 0) * 60e3;
SN._D.now = () => CST(10, 0); SN._reset();

/* ── made-up world ── */
const ADMIN = { email: 'owner@staff.example', name: 'Demo Owner', admin: true, estimator: false, office: false, canInvite: true, canInviteSubs: true };
const OFFICE = { email: 'office@staff.example', name: 'Demo Office', admin: false, estimator: false, office: true, canInvite: true, canInviteSubs: true, role: 'office' };
DB.staff.push({ email: ADMIN.email, name: ADMIN.name, role: 'admin', active: true }, { email: OFFICE.email, name: OFFICE.name, role: 'office', active: true }, { email: 'bidadmin@staff.example', name: 'Demo Bid Admin', role: 'admin', active: true });
DB.kv.set('users', [{ id: 'st1', name: 'Demo Owner', email: ADMIN.email, role: 'Owner' }, { id: 'st2', name: 'Demo Office', email: OFFICE.email, role: 'Office' }, { id: 'st3', name: 'Demo Crew Lead', email: 'crewlead@grayco-cs.com', role: 'Foreman' }]);
const subs = [
  { id: 's_both', name: 'Bluff City Interiors', company: 'Bluff City Interiors', email: 'est@bluffcity.example', contact: 'Ben Sample', trade: 'Framing', trades: ['Framing', 'Drywall'], city: 'Memphis', state: 'TN', zip: '38103', web: 'bluffcity.example',
    contacts: [{ name: 'Caleb Example', email: 'caleb@otherco.example', role: '' }, { name: 'Bea Sample', email: 'bea@bluffcity.example', role: 'PM' }] },
  { id: 's_frame', name: 'Delta Framing', company: 'Delta Framing', email: 'bids@deltaframe.example', contact: 'Dee Example', trade: 'Framing', trades: ['Framing'], city: 'Olive Branch', state: 'MS', zip: '38654' },
  { id: 's_far', name: 'Far Away Drywall', company: 'Far Away Drywall', email: 'office@fardrywall.example', trade: 'Drywall', trades: ['Drywall'], city: 'Nashville', state: 'TN', zip: '37203' },
  { id: 's_unk', name: 'No Place Drywall', company: 'No Place Drywall', email: 'hi@noplace.example', trade: 'Drywall', trades: ['Drywall'] },
  { id: 's_floor', name: 'Roofline Flooring', company: 'Roofline Flooring', email: 'sales@roofline.example', trade: 'Flooring', trades: ['Flooring', 'Drywall', 'Paint'], city: 'Memphis', state: 'TN', zip: '38103' },
  { id: 's_roof', name: 'Summit Roofing', company: 'Summit Roofing', email: 'bid@summitroof.example', trade: 'Roof repair', trades: ['Roof repair'], city: 'Memphis', state: 'TN', zip: '38103' },
  { id: 's_pend', name: 'Pending Partitions', company: 'Pending Partitions', email: 'new@pendingco.example', trade: 'Drywall', trades: ['Drywall'], city: 'Memphis', state: 'TN', zip: '38103' },
];
DB.kv.set('subs', subs);
DB.kv.set('gc_geo_places', { 'z:38103': [35.149, -90.049], 'z:38654': [34.955, -89.829], 'z:37203': [36.150, -86.790], 'z:38017': [35.042, -89.664] });
const uBase = { role: 'sub', approved: true, createdAt: nowIso(), lang: 'en' };
putRow('users', 'u_both', Object.assign({}, uBase, { id: 'u_both', authUserId: 'auth-both', email: 'est@bluffcity.example', name: 'Ben Sample', company: 'Bluff City Interiors', trades: ['Framing', 'Drywall'], businessZip: '38103', businessState: 'TN', crmSubId: 's_both' }), { user_id: 'u_both', email: 'est@bluffcity.example' });
putRow('users', 'u_caleb', Object.assign({}, uBase, { id: 'u_caleb', authUserId: 'auth-caleb', approved: false, email: 'caleb@otherco.example', name: 'Caleb Example', company: 'Bluff City Interiors', trades: ['Flooring'] }), { user_id: 'u_caleb', email: 'caleb@otherco.example' });
putRow('users', 'u_pend', Object.assign({}, uBase, { id: 'u_pend', authUserId: 'auth-pend', approved: false, email: 'new@pendingco.example', name: 'Pat Pending', company: 'Pending Partitions', trades: ['Drywall'] }), { user_id: 'u_pend', email: 'new@pendingco.example' });
putRow('users', 'u_den', Object.assign({}, uBase, { id: 'u_den', authUserId: 'auth-den', approved: false, deniedAt: nowIso(), email: 'no@deniedco.example', name: 'Dan Denied', company: 'Denied Drywall', trades: ['Drywall'] }), { user_id: 'u_den', email: 'no@deniedco.example' });
ACC['est@bluffcity.example'] = { id: 'auth-both' };
const DUE = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Clinic Buildout', address: '100 Sample St, Collierville, TN 38017', zip: '38017', status: 'open', visibility: 'private', tradesSought: 'Framing, Drywall', bidDueDate: DUE, createdAt: nowIso() });
putRow('jobs', 'J2', { id: 'J2', title: 'Demo Roof Swap', address: '5 Sample Ave, Memphis, TN 38103', zip: '38103', status: 'open', visibility: 'private', tradesSought: 'Roofing', bidDueDate: DUE, createdAt: nowIso() });
const invOf = (job, e) => rowsOf('invites').map(r => r.data).filter(d => d.jobId === job && d.email === e && !d.archivedAt);

console.log('A. the rules (pure)');
{
  const p = INO.plan([{ email: 'a@x.example', crmId: 'c1', trades: ['Framing', 'Drywall'] }], [{ id: 'i1', email: 'a@x.example', subKey: 'id:c1', trades: ['Framing'], mailedAt: nowIso() }], ['Drywall']);
  ok('A1 invited for Framing, now Drywall → add (no message); the note', p[0].action === 'add' && INO.note(p[0]) === 'Already invited (Framing) — Drywall will be added, no new message', p);
  const p2 = INO.plan([{ email: 'a@x.example', crmId: 'c1', trades: ['Framing', 'Drywall'] }], [{ id: 'i1', email: 'a@x.example', subKey: 'id:c1', trades: ['Framing'], sendsAt: nowIso() }], ['Drywall']);
  ok('A2 the first invite still waiting → merge into that one message', p2[0].action === 'merge' && /same message/.test(INO.note(p2[0])), p2);
  const p3 = INO.plan([{ email: 'a@x.example', coId: 'c1', trades: ['Framing', 'Drywall'] }, { email: 'b@x.example', coId: 'c1' }], [], ['Framing', 'Drywall']);
  ok('A3 two trades at once → one new invite listing both; the same company\'s 2nd e-mail is a dup (no 2nd message)', p3[0].action === 'new' && p3[0].all.join() === 'Framing,Drywall' && p3[1].action === 'dup', p3);
  ok('A4 approval status: pending / denied / archived / approved', INO.statusOf({ role: 'sub', approved: false }) === 'pending' && INO.statusOf({ role: 'sub', approved: false, deniedAt: 'x' }) === 'denied' && INO.statusOf({ role: 'sub', approved: true, archivedAt: 'x' }) === 'archived' && INO.statusOf({ role: 'sub', approved: true }) === '');
  ok('A5 manual-add words (approver vs not)', INO.manualSay('pending', true) === 'Sending this approves them in the portal' && /Previously denied — sending approves them/.test(INO.manualSay('denied', true)) && /stay in Pending Approvals/.test(INO.manualSay('pending', false)));
  ok('A6 strict trades: Flooring/Drywall/Paint and Sitework/Demolition/Concrete are not Roofing; "Roof repair" is', !IVF.strictHit(['Flooring', 'Drywall', 'Paint'], ['Roofing']) && !IVF.strictHit(['Sitework', 'Demolition', 'Concrete'], ['Roofing']) && IVF.strictHit(['Roof repair'], ['Roofing']) && !IVF.strictHit(['Commercial painting'], ['Commercial roofing']));
  ok('A7 reach: 100 mi from Collierville has Memphis, not Nashville; no place → unknown; states', INO.reachOf({ ll: [35.149, -90.049] }, [35.042, -89.664], {}) === 'in' && INO.reachOf({ ll: [36.15, -86.79] }, [35.042, -89.664], {}) === 'out' && INO.reachOf({}, [35.042, -89.664], {}) === 'unknown' && INO.reachOf({ states: ['MS'] }, null, { mode: 'states', states: ['MS'] }) === 'in');
  const rec = subs[0];
  ok('A8 "Contact may not belong to this company": caleb@otherco vs bluffcity.example; bea@bluffcity is fine', SM.contactForeign(rec, 'caleb@otherco.example') === true && SM.contactForeign(rec, 'bea@bluffcity.example') === false);
  const pa = SM.portalApply([{ email: 'caleb2@otherco.example', company: 'Bluff City Interiors', status: 'pending', contact: 'Caleb Two' }], [Object.assign({}, rec, { contacts: [] })], {});
  ok('A9 the source: a PENDING sign-up matching only by company name is not merged into the approved company (review instead)', !Object.keys(pa.upd).length && !pa.add.length && pa.review.length === 1, pa);
  ok('A10 addenda / reminders once per sub per job (alias / 2nd row of the same sub skipped)', BM.onceList([{ email: 'a@x.example', data: { email: 'a@x.example', subKey: 'id:c1' } }, { email: 'b@x.example', data: { email: 'b@x.example', subKey: 'id:c1' } }, { email: 'c@x.example', data: { email: 'c@x.example', aliasOf: 'a@x.example' } }]).join() === 'a@x.example');
}

console.log('B. the picker list (server)');
const pool = await HB.subsList('J1');
const em = pool.map(x => x.email);
ok('B1 approved subs listed; pending / denied sign-ups never (not even as another company\'s contact); no GrayCo employee', em.includes('est@bluffcity.example') && em.includes('bea@bluffcity.example') && !em.includes('new@pendingco.example') && !em.includes('no@deniedco.example') && !em.includes('caleb@otherco.example') && !em.some(e => /grayco-cs\.com|staff\.example/.test(e)), em);
ok('B2 places for "Who to invite": Memphis zip → lat/lng; no place → none', !!(pool.find(x => x.email === 'est@bluffcity.example') || {}).ll && !(pool.find(x => x.email === 'hi@noplace.example') || {}).ll);
const jr = await HB.jobReach('J1');
ok('B3 the job\'s place (Collierville zip)', jr && Array.isArray(jr.ll), jr);

console.log('C. one invite per sub (server)');
MAIL.length = 0;
let r = await HB.invite(ADMIN, { jobId: 'J1', emails: ['est@bluffcity.example', 'bids@deltaframe.example'], trades: ['framing'], tradeNames: ['Framing'] });
ok('C1 Framing → 2 invites, 2 e-mails; each lists only its own trade', r.invited === 2 && MAIL.length === 2 && MAIL.every(m => /You are invited to bid: Framing\./.test(m.html)) && invOf('J1', 'est@bluffcity.example')[0].trades.join() === 'Framing', { r, MAIL: MAIL.map(m => m.to) });
let dry = await HB.invite(ADMIN, { jobId: 'J1', emails: ['est@bluffcity.example'], trades: ['drywall'], tradeNames: ['Drywall'], dry: true });
ok('C2 before sending (dry): "Already invited (Framing) — Drywall will be added, no new message"; nothing written', dry.dry && dry.count === 0 && dry.notes.some(n => n.note === 'Already invited (Framing) — Drywall will be added, no new message') && invOf('J1', 'est@bluffcity.example')[0].trades.length === 1, dry);
MAIL.length = 0;
r = await HB.invite(ADMIN, { jobId: 'J1', emails: ['est@bluffcity.example'], trades: ['drywall'], tradeNames: ['Drywall'] });
ok('C3 then Drywall → NO new e-mail; the ONE invite row now has Framing + Drywall', MAIL.length === 0 && r.invited === 0 && r.added && invOf('J1', 'est@bluffcity.example').length === 1 && invOf('J1', 'est@bluffcity.example')[0].trades.join() === 'Framing,Drywall', { r, MAIL });
MAIL.length = 0;
r = await HB.invite(ADMIN, { jobId: 'J1', emails: ['office@fardrywall.example', 'hi@noplace.example'], trades: ['framing', 'drywall'], tradeNames: ['Framing', 'Drywall'] });
ok('C4 several trades at once → one message per sub (only the trades that are theirs: Drywall)', MAIL.length === 2 && MAIL.every(m => /You are invited to bid: Drywall\./.test(m.html)), MAIL.map(m => m.to));
/* the first invite still waiting (7 PM) → merged into the same message */
SN._D.now = () => CST(19, 0); SN._reset(); MAIL.length = 0; QST = null;
putRow('jobs', 'J3', { id: 'J3', title: 'Demo Night Job', address: '9 Sample Rd, Memphis, TN 38103', zip: '38103', status: 'open', visibility: 'private', tradesSought: 'Framing, Drywall', bidDueDate: DUE });
r = await HB.invite(ADMIN, { jobId: 'J3', emails: ['est@bluffcity.example'], trades: ['framing'], tradeNames: ['Framing'] });
const q1 = (QST && QST.q || []).length;
r = await HB.invite(ADMIN, { jobId: 'J3', emails: ['est@bluffcity.example'], trades: ['drywall'], tradeNames: ['Drywall'] });
const q = (QST && QST.q) || [];
ok('C5 quiet hours: the invite waits (no e-mail); a 2nd trade re-writes that ONE waiting message (Framing, Drywall)', MAIL.length === 0 && q1 === 1 && q.length === 1 && /Framing, Drywall/.test(q[0].html) && r.merged, { q1, n: q.length, r });
SN._D.now = () => CST(10, 0); SN._reset();

console.log('D. approved only + manual adds (server)');
MAIL.length = 0;
r = await HB.invite(ADMIN, { jobId: 'J1', emails: ['new@pendingco.example'], trades: ['drywall'], tradeNames: ['Drywall'] });
ok('D1 a pending sub picked from a list → refused, nothing sent', !r.invited && r.refused && r.refused[0].status === 'pending' && MAIL.length === 0 && !invOf('J1', 'new@pendingco.example').length, r);
r = await HB.invite(ADMIN, { jobId: 'J2', all: true, trades: ['roofing'], tradeNames: ['Roofing'], reach: { mode: 'all' } });
const j2 = rowsOf('invites').map(x => x.data).filter(d => d.jobId === 'J2').map(d => d.email);
ok('D2 "Invite all Roofing" → only the sub whose listed trade is Roofing (not "Roofline Flooring")', j2.join() === 'bid@summitroof.example', j2);
dry = await HB.invite(OFFICE, { jobId: 'J1', emails: ['new@pendingco.example'], manual: ['new@pendingco.example'], trades: ['drywall'], tradeNames: ['Drywall'], dry: true });
ok('D3 typed by hand by someone who may not approve → allowed, the note says they stay pending', dry.count === 1 && dry.notes.some(n => n.action === 'manual' && /stay in Pending Approvals/.test(n.note)), dry);
dry = await HB.invite(ADMIN, { jobId: 'J1', emails: ['new@pendingco.example', 'no@deniedco.example'], manual: ['new@pendingco.example', 'no@deniedco.example'], trades: ['drywall'], tradeNames: ['Drywall'], dry: true });
ok('D4 an approver\'s hand-add: "Sending this approves them in the portal" / "Previously denied — sending approves them"', dry.notes.some(n => n.email === 'new@pendingco.example' && n.note === 'Sending this approves them in the portal') && dry.notes.some(n => n.email === 'no@deniedco.example' && /^Previously denied — sending approves them/.test(n.note)), dry);
MAIL.length = 0;
r = await HB.invite(ADMIN, { jobId: 'J1', emails: ['new@pendingco.example'], manual: ['new@pendingco.example'], trades: ['drywall'], tradeNames: ['Drywall'] });
const up = rowsOf('users').find(x => x.id === 'u_pend').data;
ok('D5 sent → e-mailed, and the account is approved "by Demo Owner via manual bid invite"', MAIL.length === 1 && up.approved === true && up.approvedNote === 'approved by Demo Owner via manual bid invite' && up.approvedVia === 'manual bid invite', { up: { a: up.approved, n: up.approvedNote }, r });
MAIL.length = 0;
r = await HB.invite(OFFICE, { jobId: 'J1', emails: ['brandnew@newsub.example'], manual: ['brandnew@newsub.example'], trades: ['drywall'], tradeNames: ['Drywall'] });
ok('D6 someone not in the portal, typed by hand (non-approver) → sent; the invite stays pending on sign-up', MAIL.length === 1 && invOf('J1', 'brandnew@newsub.example')[0].approveOnSignup === false && invOf('J1', 'brandnew@newsub.example')[0].manual === true);
r = await HB.invite(ADMIN, { jobId: 'J1', emails: ['fresh@newsub.example'], manual: ['fresh@newsub.example'], trades: ['framing'], tradeNames: ['Framing'] });
const fi = invOf('J1', 'fresh@newsub.example')[0];
ok('D7 an approver\'s hand-add of someone new → their invite approves them on sign-up (who is kept)', fi.approveOnSignup === true && fi.approvedBy === ADMIN.email);
/* a queued invite to a sub not approved (not a hand-add) is held, not sent */
QST = { q: [{ id: 'q_x', ch: 'mail', key: 'no@deniedco.example', kind: 'bid_invite', subject: 'GrayCo invited you to bid: X', html: '<p>x</p>', inviteId: 'i_held', jobId: 'J1', at: nowIso() }], mail: {}, text: {}, log: [] };
putRow('invites', 'i_held', { id: 'i_held', jobId: 'J1', email: 'no@deniedco.example', token: 'a'.repeat(32), sendsAt: nowIso() }, { job_id: 'J1', email: 'no@deniedco.example' });
MAIL.length = 0; await SN.flush();
ok('D8 a queued invite to a denied sub → held (still queued), not sent', MAIL.length === 0 && QST.q.length === 1 && !QST.q[0].sending, QST.q);

console.log('E. the sub\'s view + the bid site lists (server)');
TOK['t-both'] = 'est@bluffcity.example';
const call = async (body, tok) => { const x = await SPF.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); return { code: x.statusCode, j: JSON.parse(x.body || '{}') }; };
const ld = await call({ action: 'load', keys: ['jobs', 'invites'] }, 't-both');
const j1 = ((ld.j.data || {}).jobs || []).find(j => j.id === 'J1');
ok('E1 the sub\'s job lists BOTH trades they were invited for (theirs only — no other sub, no price)', j1 && (j1.myTrades || []).join() === 'Framing,Drywall' && !JSON.stringify(ld.j).includes('deltaframe') && !JSON.stringify(ld.j).includes('fardrywall'), j1 && j1.myTrades);
const tokRow = invOf('J1', 'est@bluffcity.example')[0];
const info = await SPF.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', 'content-type': 'application/json', 'x-nf-client-connection-ip': '10.9.9.9' }, body: JSON.stringify({ action: 'invite-info', invite: tokRow.token, job: 'J1' }) });
ok('E2 the invite landing page gets the trades', (JSON.parse(info.body).trades || []).join() === 'Framing,Drywall', info.body);
ACC['bidadmin@staff.example'] = { id: 'auth-bidadmin' }; TOK['t-adm'] = 'bidadmin@staff.example';
putRow('users', 'u_adm', { id: 'u_adm', authUserId: 'auth-bidadmin', role: 'admin', approved: true, email: 'bidadmin@staff.example', name: 'Demo Bid Admin' }, { user_id: 'u_adm', email: 'bidadmin@staff.example' });
const la = await call({ action: 'load', keys: ['invites'] }, 't-adm');
const held = ((la.j.data || {}).invites || []).find(i => i.id === 'i_held');
ok('E3 staff list: an invite to a not-approved sub (not a hand-add) is marked notApproved', held && held.notApproved === 'denied', held);
const ap = await call({ action: 'invite-approve', id: 'i_held' }, 't-adm');
ok('E4 ✅ Approve there → the account approved (logged who / how)', ap.j.ok && rowsOf('users').find(x => x.id === 'u_den').data.approved === true && /bid invite list/.test(rowsOf('users').find(x => x.id === 'u_den').data.approvedNote), ap.j);
const dir = await call({ action: 'crm-subs', contacts: true, jobId: 'J1' }, 't-adm');
const dirMail = JSON.stringify(dir.j.subs || []);
ok('E5 the bid site\'s invite search: no pending sign-up\'s e-mail under another company; staff never listed', dir.code === 200 && !dirMail.includes('caleb@otherco.example') && !/grayco-cs\.com/.test(dirMail), dir.j.error || '');

/* ── the screens ── */
console.log('F. the screens (Chromium)');
const { chromium } = require('playwright');
const browser = await chromium.launch();
putRow('jobs', 'J4', { id: 'J4', title: 'Demo Office Fit-out', address: '20 Sample Blvd, Collierville, TN 38017', zip: '38017', status: 'open', visibility: 'private', tradesSought: 'Framing, Drywall', bidDueDate: DUE });
await HB.invite(ADMIN, { jobId: 'J4', emails: ['est@bluffcity.example'], trades: ['framing'], tradeNames: ['Framing'] });   /* invited for Framing first */
const errs = [];
/* F1 the CRM's ✉️ Invite subs (the gc-patch-sys block from index.html; bid-hub answered by the real functions) */
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const a = html.indexOf('<script id="gc-patch-sys">'), b = html.indexOf('</script>', a);
  const BLK = html.slice(a + '<script id="gc-patch-sys">'.length, b);
  ok('F0 the block and the patch are in index.html', a > 0 && BLK.includes('_gcInvOnce') && html.includes('<script src="invonce-ui.js" defer></script>'));
  const pageHtml = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,Arial;margin:0;background:#fff}#gcsys-modal{position:fixed;inset:0;overflow:auto;background:rgba(15,23,42,.35)}#gcsys-modal>div{background:#fff;max-width:760px;margin:20px auto;padding:16px;border-radius:12px}.b{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}.pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:12px;margin-left:4px}.row{display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-bottom:1px solid #f1f5f9}.mut{color:#64748b}.chips{display:flex;flex-wrap:wrap;gap:6px}</style></head><body><div id="b"></div>'
    + ['invite-fit.js', 'trades-core.js', 'invonce-ui.js'].map(f => '<script>' + fs.readFileSync(path.join(ROOT, f), 'utf8') + '</script>').join('') + '<script>window.__GC_AUTH__={email:function(){return "owner@staff.example"},isAdmin:function(){return true}};</script><script>' + BLK + '</script></body></html>';
  const shot = async (w, h, name, mobile) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: !!mobile, hasTouch: !!mobile });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push('crm: ' + e.message)); p.on('dialog', d => { errs.push('dialog'); d.dismiss(); });
    await p.route('**/*', async rt => { const u = new URL(rt.request().url());
      if (u.pathname === '/.netlify/functions/bid-hub') {
        let out; if (rt.request().method() === 'GET') out = { ok: true, subs: await HB.subsList(u.searchParams.get('job')), reach: await HB.jobReach(u.searchParams.get('job')) };
        else { const body = JSON.parse(rt.request().postData() || '{}'); out = body.op === 'invite' ? await HB.invite(ADMIN, body) : { ok: true }; }
        return rt.fulfill({ status: out.code || 200, contentType: 'application/json', body: JSON.stringify(out) }); }
      if (u.host === 'crm.test') return rt.fulfill({ status: 200, contentType: 'text/html', body: pageHtml });
      return rt.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
    await p.goto('https://crm.test/');
    await p.waitForFunction(() => window._gcSys && window._gcSys.bp && window._gcSys.bp.invite);
    await p.evaluate(() => window._gcSys.bp.invite('J4'));
    await p.waitForSelector('#gcsys-modal [data-inv1-reach]', { timeout: 15000 });
    /* pick Drywall only (Framing off) → Bluff City (invited for Framing) gets the note */
    const on = await p.$$eval('#gcsys-modal [data-sys="trade"]', l => l.map(x => x.getAttribute('data-t') + ':' + x.className));
    for (const x of on) { const [k, c] = x.split(':'); if (k === 'framing' && / on/.test(c)) await p.click('#gcsys-modal [data-sys="trade"][data-t="framing"]'); if (k === 'drywall' && !/ on/.test(c)) await p.click('#gcsys-modal [data-sys="trade"][data-t="drywall"]'); }
    if (!(await p.$('#gcsys-modal [data-sys="trade"][data-t="drywall"]'))) { /* no chips → set the trade directly */ }
    await p.click('#gcsys-modal [data-sys="pick"][data-e="est@bluffcity.example"]').catch(() => {});
    await p.click('#gcsys-modal [data-sys="send"]');
    await p.waitForSelector('#gcsys-modal [data-inv1-asknotes]', { timeout: 15000 }).catch(() => {});
    const txt = await p.evaluate(() => document.querySelector('#gcsys-modal').innerText);
    const fit = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name), fullPage: true });
    await ctx.close();
    return { txt, fit };
  };
  const d = await shot(1440, 1000, 'invonce_staff_desktop.png');
  ok('F1 staff send screen: "Already invited (Framing) — Drywall will be added, no new message"; "Who to invite" + "N subs match"; Location unknown listed apart', /Already invited \(Framing\) — Drywall will be added, no new message/.test(d.txt) && /Who to invite/.test(d.txt) && /\d+ subs? match/.test(d.txt) && /Location unknown/.test(d.txt), d.txt.slice(0, 1500));
  ok('F2 no foreign contact (a pending sign-up), no employee in the picker', !/otherco|grayco-cs|staff\.example/.test(d.txt));
  const m = await shot(390, 844, 'invonce_staff_phone.png', true);
  ok('F3 phone 390: fits, same note', m.fit && /Drywall will be added, no new message/.test(m.txt));
}
/* F4 the bid site: the sub's job list shows both trades */
{
  const sp = async (w, h, name, mobile) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: !!mobile, hasTouch: !!mobile, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 't-both', refresh_token: 'r-both', expires_at: Math.floor(Date.now() / 1000) + 3600, email: 'est@bluffcity.example', uid: 'auth-both', role: 'sub', roleKnown: true, validatedAt: Date.now() })); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push('bids: ' + e.message));
    await p.route('**/*', async rt => { const rq = rt.request(), u = new URL(rq.url());
      if (u.host === 'sb.test' || /supabase\.co$/.test(u.host)) { if (rq.method() === 'OPTIONS') return rt.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); const x = await sbFetch('https://sb.test' + u.pathname + u.search, { method: rq.method(), headers: rq.headers(), body: rq.postData() }); return rt.fulfill({ status: x.status, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: await x.text() }); }
      if (u.host !== 'bids.test') return rt.abort();
      if (u.pathname === '/.netlify/functions/subportal') { const x = await SPF.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://bids.test' }, rq.headers()), body: rq.postData() || '' }); return rt.fulfill({ status: x.statusCode, contentType: 'application/json', body: x.body }); }
      if (/^\/\.netlify\/functions\//.test(u.pathname)) return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
      const f = path.join(ROOT, 'subportal', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)), f2 = path.join(ROOT, decodeURIComponent(u.pathname));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return rt.fulfill({ path: f });
      if (fs.existsSync(f2) && fs.statSync(f2).isFile()) return rt.fulfill({ path: f2 });
      return rt.fulfill({ status: 404, body: '' }); });
    await p.goto('https://bids.test/');
    const got = await p.waitForSelector('[data-inv-trades]', { timeout: 30000 }).catch(() => null);
    const v = got ? await got.getAttribute('data-inv-trades') : '';
    const fit = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name), fullPage: false });
    await ctx.close(); return { v, fit };
  };
  const a = await sp(1440, 1000, 'invonce_sub_desktop.png');
  ok('F4 the sub\'s bid portal lists both invited trades (Framing, Drywall)', a.v === 'Framing|Drywall', a);
  const b = await sp(390, 844, 'invonce_sub_phone.png', true);
  ok('F5 phone 390: the same, fits', b.v === 'Framing|Drywall' && b.fit, b);
}
await browser.close();
ok('F6 no page errors, no dialogs', !errs.length, errs);
const bad = R.filter(x => !x).length;
console.log((bad ? 'FAIL ' : 'PASS ') + (R.length - bad) + '/' + R.length);
process.exit(bad ? 1 : 0);
