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

console.log('G. "Are you bidding?" (bid intent + the one nudge)');
const BI = require(path.join(ROOT, 'netlify/functions/_lib/bidintent.js'));
const AUTO = require(path.join(ROOT, 'netlify/functions/_lib/automations.js'));
const BIF = require(path.join(ROOT, 'netlify/functions/bid-intent.js'));
ok('G1 bid_intent_nudge registered, ON by default; its sub notice kind is a bid notice (quiet hours hold it)', AUTO.BY.bid_intent_nudge && AUTO.BY.bid_intent_nudge.defaultOn === true && SN.BY.bid_intent && SN.BY.bid_intent.group === 'Bids');
{ const d = Date.parse('2027-02-01T12:00:00Z'), due = d + 10 * 864e5, h = 3600e3;
  ok('G2 the timing rule: downloaded → 2 days after the first download or 5 days before due (first); viewed only → 7 days before due; neither → never',
    BI.nudgeAt({ dueMs: due, firstDownload: d }) === d + 2 * 864e5 && BI.nudgeAt({ dueMs: d + 4 * 864e5, firstDownload: d }) === d - 864e5 && BI.nudgeAt({ dueMs: due, firstView: d }) === due - 7 * 864e5 && BI.nudgeAt({ dueMs: due }) === null && !!h); }
const NOW = SN._D.now(), dayOf = ms => new Date(ms - 6 * 3600e3).toISOString().slice(0, 10), agoIso = dd => new Date(NOW - dd * 864e5).toISOString();
putRow('users', 'u_delta', Object.assign({}, uBase, { id: 'u_delta', authUserId: 'auth-delta', email: 'bids@deltaframe.example', name: 'Dee Example', company: 'Delta Framing', trades: ['Framing'], phone: '9015550101' }), { user_id: 'u_delta', email: 'bids@deltaframe.example' });
putRow('users', 'u_far', Object.assign({}, uBase, { id: 'u_far', authUserId: 'auth-far', email: 'office@fardrywall.example', name: 'Fay Example', company: 'Far Away Drywall', trades: ['Drywall'] }), { user_id: 'u_far', email: 'office@fardrywall.example' });
const mkJob = (id, days, extra) => putRow('jobs', id, Object.assign({ id, title: 'Demo ' + id + ' Package', address: '1 Sample Way, Memphis, TN 38103', zip: '38103', status: 'open', visibility: 'public', tradesSought: 'Framing, Drywall', bidDueDate: dayOf(NOW + days * 864e5), createdAt: agoIso(5) }, extra || {}));
const WHO = { u_both: ['Ben Sample', 'Bluff City Interiors'], u_delta: ['Dee Example', 'Delta Framing'], u_far: ['Fay Example', 'Far Away Drywall'] };
const act = (job, uid, kind, ago) => putRow('activity', 'a_' + job + '_' + uid + '_' + kind, { id: 'a_' + job + '_' + uid + '_' + kind, jobId: job, userId: uid, userName: WHO[uid][0], userCompany: WHO[uid][1], kind, at: agoIso(ago) }, { job_id: job, user_id: uid });
mkJob('J5', 10); act('J5', 'u_both', 'download', 3); act('J5', 'u_both', 'view', 3); act('J5', 'u_delta', 'view', 1); act('J5', 'u_far', 'view', 2);
const SENT = []; const send0 = SN.send; SN.send = async n => { SENT.push(n); return send0(n); };
MAIL.length = 0; QST = null;
let sw = await BI.nudgeSweep();
const nm = MAIL.filter(m => /Are you bidding/.test(m.subject));
ok('G3 downloaded 3 days ago, no answer → ONE e-mail with three one-tap links; only viewed, due in 10 days → nothing', nm.length === 1 && nm[0].to === 'est@bluffcity.example' && (nm[0].html.match(/\/\.netlify\/functions\/bid-intent\?t=/g) || []).length === 3 && /Yes, I&#39;m bidding|Yes, I'm bidding/.test(nm[0].html) && /No, not this one/.test(nm[0].html) && /Not sure yet/.test(nm[0].html), { sw, to: MAIL.map(m => m.to) });
ok('G4 it names no other sub and no price', !/deltaframe|fardrywall|Delta Framing|Far Away|\$\s?\d/.test(nm[0] ? nm[0].html : 'x'));
ok('G5 no Twilio → no text asked for', SENT.length === 1 && !SENT[0].phone && !SENT[0].text);
MAIL.length = 0; sw = await BI.nudgeSweep();
ok('G6 the next run → nothing (max one nudge per sub per bid)', MAIL.length === 0 && sw.sent === 0, sw);
const lnk = (nm[0] ? nm[0].html : '').match(/bid-intent\?t=([^"&<]+)/g) || [], tokOf = i => decodeURIComponent(lnk[i].split('t=')[1]);
const tokNo = lnk.map((x, i) => tokOf(i)).find(k => (BI.readToken(k) || {}).intent === 'no');
const pg = await BIF.handler({ httpMethod: 'GET', queryStringParameters: { t: tokNo } });
const afterGet = rowsOf('intents').some(r => r.data.jobId === 'J5' && r.data.userId === 'u_both');
const pRes = await BIF.handler({ httpMethod: 'POST', body: JSON.stringify({ t: tokNo }) });
const pWhy = await BIF.handler({ httpMethod: 'POST', body: JSON.stringify({ t: tokNo, reason: 'far' }) });
const intJ5 = rowsOf('intents').map(r => r.data).find(d => d.jobId === 'J5' && d.userId === 'u_both');
const badTok = await BIF.handler({ httpMethod: 'POST', body: JSON.stringify({ t: tokNo.slice(0, -2) + (tokNo.slice(-2) === 'AA' ? 'BB' : 'AA') }) });
ok('G7 one tap, no sign-in: the page records it by a POST (a link scanner\'s GET saves nothing); the reason is optional; a changed token is refused',
  pg.statusCode === 200 && /Saving your answer/.test(pg.body) && !afterGet && pRes.statusCode === 200 && intJ5 && intJ5.intent === 'no' && intJ5.reason === 'far' && intJ5.via === 'link' && badTok.statusCode === 400, { p: pRes.body, intJ5, bad: badTok.statusCode });
/* viewed only, due within 7 days → nudged; answered → never; past due → never */
mkJob('J6', 5); act('J6', 'u_delta', 'view', 1);
mkJob('J7', 10); act('J7', 'u_far', 'download', 4); putRow('intents', 'J7__u_far', { id: 'J7__u_far', jobId: 'J7', userId: 'u_far', intent: 'yes', at: agoIso(1) }, { job_id: 'J7', user_id: 'u_far' });
mkJob('J8', -1); act('J8', 'u_far', 'download', 6);
process.env.TWILIO_ACCOUNT_SID = 'AC-test-not-real'; DB.rows.find(r => r.key === 'users/u_delta').data.crmSubId = 's_frame'; DB.kv.set('gc_sub_texts', { subs: { s_frame: { self: true, phone: '9015550101' } } });   /* the sub's own opt-in (the schedule-texts switch) */
MAIL.length = 0; SENT.length = 0; sw = await BI.nudgeSweep();
ok('G8 only viewed but due in 5 days → nudged; answered "yes" → not; past the due date → not', MAIL.filter(m => /Are you bidding/.test(m.subject)).map(m => m.to).join() === 'bids@deltaframe.example' && SENT.every(n => n.jobId === 'J6'), { to: MAIL.map(m => m.to), sw });
ok('G9 Twilio set up AND the sub opted in → the text goes with it (three links in it)', SENT.length === 1 && SENT[0].phone === '9015550101' && (String(SENT[0].text).match(/bid-intent\?t=/g) || []).length === 3);
delete process.env.TWILIO_ACCOUNT_SID;
/* quiet hours → the nudge waits for 7 AM (queued, not sent) */
SN._D.now = () => CST(19, 30); SN._reset(); QST = null; MAIL.length = 0;
mkJob('J9', 9); act('J9', 'u_far', 'download', 3);
sw = await BI.nudgeSweep();
const q9 = ((QST && QST.q) || []).filter(x => x.kind === 'bid_intent');
ok('G10 7:30 PM → no e-mail now; it waits in the queue for 7 AM (and still counts as the one nudge)', MAIL.length === 0 && q9.length === 1 && !!rowsOf('duenotes').find(r => r.id === 'bin__J9__u_far'), { q: (QST && QST.q || []).map(x => x.kind), sw });
SN._D.now = () => CST(10, 0); SN._reset(); QST = null; SN.send = send0;
/* the sub sees only their own answer; staff see everyone's */
TOK['t-delta'] = 'bids@deltaframe.example'; ACC['bids@deltaframe.example'] = { id: 'auth-delta' };
putRow('intents', 'J5__u_delta', { id: 'J5__u_delta', jobId: 'J5', userId: 'u_delta', userEmail: 'bids@deltaframe.example', intent: 'yes', expectedBy: dayOf(NOW + 6 * 864e5), at: agoIso(0) }, { job_id: 'J5', user_id: 'u_delta', email: 'bids@deltaframe.example' });
const subI = await call({ action: 'load', keys: ['intents'] }, 't-delta'), subS = await call({ action: 'my-bidstate' }, 't-delta');
const stfI = await call({ action: 'load', keys: ['intents'] }, 't-adm');
const j5 = ((stfI.j.data || {}).intents || []).filter(x => x.jobId === 'J5');
ok('G11 a sub never gets anyone else\'s answer (load intents → none; my-bidstate → only their own)', ((subI.j.data || {}).intents || []).length === 0 && Object.keys((subS.j.intentInfo) || {}).every(k => (subS.j.intentInfo[k] || {}).intent) && !JSON.stringify(subS.j).includes('far') && (subS.j.intentInfo || {}).J5 && subS.j.intentInfo.J5.intent === 'yes', { subI: subI.j, subS: subS.j.intentInfo });
ok('G12 staff get each answer with its reason / expected date', j5.some(x => x.userId === 'u_both' && x.intent === 'no' && x.reason === 'far') && j5.some(x => x.userId === 'u_delta' && x.intent === 'yes' && x.expectedBy), j5);
const ch = await call({ action: 'bid-intent', jobId: 'J5', intent: 'maybe' }, 't-delta');
ok('G13 the answer can be changed later (yes → not sure yet)', ch.j.ok && rowsOf('intents').find(r => r.id === 'J5__u_delta').data.intent === 'maybe', ch.j);
await call({ action: 'bid-intent', jobId: 'J5', intent: 'yes', expectedBy: dayOf(NOW + 6 * 864e5) }, 't-delta');

console.log('H. bid-site manual adds = approval (approvers only)');
putRow('users', 'u_pend2', Object.assign({}, uBase, { id: 'u_pend2', authUserId: 'auth-p2', approved: false, email: 'two@pendtwo.example', name: 'Pia Pending', company: 'Pend Two Drywall', trades: ['Drywall'] }), { user_id: 'u_pend2', email: 'two@pendtwo.example' });
putRow('users', 'u_pend3', Object.assign({}, uBase, { id: 'u_pend3', authUserId: 'auth-p3', approved: false, email: 'three@pendthree.example', name: 'Pol Pending', company: 'Pend Three Drywall', trades: ['Drywall'] }), { user_id: 'u_pend3', email: 'three@pendthree.example' });
ACC['office@staff.example'] = { id: 'auth-office' }; TOK['t-off'] = 'office@staff.example';
putRow('users', 'u_off', { id: 'u_off', authUserId: 'auth-office', role: 'admin', approved: true, email: 'office@staff.example', name: 'Demo Office' }, { user_id: 'u_off', email: 'office@staff.example' });
MAIL.length = 0;
let h1 = await call({ action: 'invite-send', jobId: 'J1', emails: ['two@pendtwo.example'] }, 't-adm');
const p2 = rowsOf('users').find(x => x.id === 'u_pend2').data;
ok('H1 an admin types a pending sub\'s e-mail on the bid site → sent, and they are approved "by … via manual bid invite"', h1.code === 200 && MAIL.length === 1 && p2.approved === true && p2.approvedVia === 'manual bid invite' && /via manual bid invite/.test(p2.approvedNote) && (h1.j.approved || []).includes('two@pendtwo.example'), { h1: h1.j.error || h1.j.approved, p2: p2.approvedNote });
let h2 = await call({ action: 'invite-send', jobId: 'J1', emails: ['three@pendthree.example', 'newbie@freshsub.example'] }, 't-off');
const p3 = rowsOf('users').find(x => x.id === 'u_pend3').data, nb = invOf('J1', 'newbie@freshsub.example')[0], i3 = invOf('J1', 'three@pendthree.example')[0];
ok('H2 the office (not an approver) does the same → sent, but they stay pending (their invite never approves them)', h2.code === 200 && p3.approved === false && i3 && i3.approveOnSignup === false && i3.manual === true && nb && nb.approveOnSignup === false, { e: h2.j.error, p3: p3.approved, i3, nb });
let h3 = await call({ action: 'invite-send', jobId: 'J1', emails: ['brandnew2@freshsub.example'] }, 't-adm');
const nb2 = invOf('J1', 'brandnew2@freshsub.example')[0];
ok('H3 an admin\'s hand-add of someone new → their invite approves them on sign-up (who is kept)', h3.code === 200 && nb2 && nb2.approveOnSignup === true && nb2.approvedBy === 'bidadmin@staff.example', nb2);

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
    const picks = await p.$$eval('#gcsys-modal [data-sys="pick"][data-e]', l => l.map(x => x.getAttribute('data-e')));
    const fit = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name), fullPage: true });
    await ctx.close();
    return { txt, fit, picks };
  };
  const d = await shot(1440, 1000, 'invonce_staff_desktop.png');
  ok('F1 staff send screen: "Already invited (Framing) — Drywall will be added, no new message"; "Who to invite" + "N subs match"; Location unknown listed apart', /Already invited \(Framing\) — Drywall will be added, no new message/.test(d.txt) && /Who to invite/.test(d.txt) && /\d+ subs? match/.test(d.txt) && /Location unknown/.test(d.txt), d.txt.slice(0, 1500));
  /* F2 was a false alarm: the modal's own help text says "a private link to this job on bids.grayco-cs.com", which the old /grayco-cs/ text
     check matched. The check is now on what really matters — every person row (data-e) and any staff / pending e-mail address in the text. */
  /* who must never be a row: every bid-site account NOT approved at this moment (pending sub D5 / denied E4 / H1 were approved by the steps
     above on purpose, so they are fine now) + staff / employees */
  const notOk = rowsOf('users').map(r => r.data).filter(u => /^(sub|supplier)$/.test(u.role) && u.approved !== true).map(u => u.email);
  ok('F2 no foreign contact (a pending sign-up), no employee in the picker', d.picks.length > 0 && notOk.includes('caleb@otherco.example') && notOk.includes('three@pendthree.example') && !d.picks.some(e => notOk.includes(e) || /@grayco-cs\.com|staff\.example/.test(e)) && !/caleb@otherco|three@pendthree|@grayco-cs\.com|@staff\.example|Caleb Example/.test(d.txt), { picks: d.picks, notOk });
  const m = await shot(390, 844, 'invonce_staff_phone.png', true);
  ok('F3 phone 390: fits, same note', m.fit && /Drywall will be added, no new message/.test(m.txt));
}
/* F4 the bid site: the sub's job list shows both trades */
{
  const sp = async (w, h, name, mobile, o) => {
    o = o || {};
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: !!mobile, hasTouch: !!mobile, serviceWorkers: 'block' });
    const au = o.auth || { access_token: 't-both', refresh_token: 'r-both', email: 'est@bluffcity.example', uid: 'auth-both', role: 'sub' };
    await ctx.addInitScript(a => { try { localStorage.setItem('gc_auth_v1', JSON.stringify(Object.assign({ expires_at: Math.floor(Date.now() / 1000) + 3600, roleKnown: true, validatedAt: Date.now() }, a))); } catch (e) {} }, au);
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
    await p.goto('https://bids.test/' + (o.q || ''));
    if (o.run) { const r = await o.run(p).catch(e => ({ err: String(e && e.message || e).slice(0, 300) })); const fit = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name), fullPage: false }); await ctx.close(); return Object.assign({ fit }, r); }
    const got = await p.waitForSelector('[data-inv-trades]', { timeout: 30000 }).catch(() => null);
    if (got) await got.scrollIntoViewIfNeeded().catch(() => {});
    const v = got ? await got.getAttribute('data-inv-trades') : '';
    const fit = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name), fullPage: false });
    await ctx.close(); return { v, fit };
  };
  const a = await sp(1440, 1000, 'invonce_sub_desktop.png');
  ok('F4 the sub\'s bid portal lists both invited trades (Framing, Drywall)', a.v === 'Framing|Drywall', a);
  const b = await sp(390, 844, 'invonce_sub_phone.png', true);
  ok('F5 phone 390: the same, fits', b.v === 'Framing|Drywall' && b.fit, b);
  /* F7 the sub opens a job → "Are you bidding this?" at the top; "No" → the optional reasons; the plans are not blocked */
  const ask = async p => { const el = await p.waitForSelector('[data-bidintent="J4"]', { timeout: 30000 }); await el.scrollIntoViewIfNeeded(); const txt = await el.innerText();
    return { txt }; };
  const c1 = await sp(1440, 1000, 'invonce_intent_ask_desktop.png', false, { q: '?open=J4', run: ask });
  ok('F7 the sub\'s job page asks "Are you bidding this?" [Yes, I\'m bidding] [No, not this one] [Not sure yet]', /Are you bidding this\?/.test(c1.txt || '') && /Yes, I.m bidding/.test(c1.txt) && /No, not this one/.test(c1.txt) && /Not sure yet/.test(c1.txt), c1);
  const c2 = await sp(390, 844, 'invonce_intent_no_phone.png', true, { q: '?open=J4', run: async p => { await ask(p); await p.click('[data-bidintent-no="J4"]'); const r = await p.waitForSelector('[data-bidintent-reasons="J4"]', { timeout: 10000 }); await r.scrollIntoViewIfNeeded(); return { txt: await (await p.$('[data-bidintent="J4"]')).innerText() }; } });
  ok('F8 phone: "No, not this one" saved, the optional reasons offered, fits; the answer can be changed', /Not bidding this one/.test(c2.txt || '') && /Too far/.test(c2.txt) && /Change/.test(c2.txt) && c2.fit && rowsOf('intents').find(r => r.id === 'J4__u_both').data.intent === 'no', c2);
  /* F9 staff: the job's activity cards — badges next to views / downloads, the summary, "Not bidding" at the bottom */
  const staffRun = async p => { const s = await p.waitForSelector('[data-bi-summary]', { timeout: 30000 }); await s.scrollIntoViewIfNeeded(); const sum = await s.innerText();
    const badges = await p.$$eval('[data-bi-badge]', l => l.map(x => x.getAttribute('data-bi-badge') + '|' + x.innerText)); return { sum, badges }; };
  const ADM = { access_token: 't-adm', refresh_token: 'r-adm', email: 'bidadmin@staff.example', uid: 'auth-bidadmin', role: 'admin' };
  const s1 = await sp(1440, 1000, 'invonce_intent_staff_desktop.png', false, { q: '?open=J5', auth: ADM, run: staffRun });
  ok('F9 staff card badges: "Bidding · by <date>" (green), "Not bidding · too far" (gray), "No answer"; summary "Bidding 1 · Not bidding 1 · No answer 1"; not bidding last',
    /Bidding 1 · Not bidding 1 · No answer 1/.test(s1.sum || '') && (s1.badges || []).some(b => /^yes\|Bidding · by \d{4}-/.test(b)) && (s1.badges || []).some(b => b === 'no|Not bidding · too far') && (s1.badges || []).some(b => b === 'none|No answer') && /^no\|/.test((s1.badges || []).slice(-1)[0] || ''), s1);
  const s2 = await sp(390, 844, 'invonce_intent_staff_phone.png', true, { q: '?open=J5', auth: ADM, run: staffRun });
  ok('F10 staff phone 390: the same, fits', /Bidding 1/.test(s2.sum || '') && s2.fit, s2);
}
await browser.close();
ok('F6 no page errors, no dialogs', !errs.length, errs);
const bad = R.filter(x => !x).length;
console.log((bad ? 'FAIL ' : 'PASS ') + (R.length - bad) + '/' + R.length);
process.exit(bad ? 1 : 0);
