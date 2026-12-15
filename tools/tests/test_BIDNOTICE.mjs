/* patch BIDNOTICE — 📣 Notice to bidders (a job) / to all bidders (Admins) · Copy BCC / CSV · opt-outs · one e-mail each · subs see theirs.
   Usage: node tools/tests/test_BIDNOTICE.mjs [shots dir]
   The REAL bid-notice.js / _lib/bidnotice.js / subportal.js / bid-hub.js (addendum) on an in-memory Supabase; the page script
   (bidnotice-ui.js) in Chromium for the screenshots. Made-up companies, people and e-mails only; e-mail is captured, nothing leaves. */
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || i === undefined ? '' : '  — ' + String(typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 700))); };

Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', SITE_ORIGIN: 'https://bids.test', CUST_QUIET_OFF: '1' });
['RESEND_API_KEY', 'TWILIO_ACCOUNT_SID', 'PORTAL_MAIL_OFF', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);
const DB = { rows: [], staff: [], kv: new Map() };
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
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') {
      const ign = /ignore-duplicates/.test(String(hd.Prefer || hd.prefer || '')), made = [];
      JSON.parse(init.body).forEach(r => { const i = DB.rows.findIndex(x => x.key === r.key); const row = JSON.parse(JSON.stringify(r));
        if (i >= 0) { if (!ign) DB.rows[i] = Object.assign({}, DB.rows[i], row); } else { DB.rows.push(row); made.push(row); } });
      return res(201, ign ? made : []);
    }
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
  if (u.pathname.startsWith('/storage/v1/object/sign/')) { const b = JSON.parse(init.body || '{}'); return res(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/x/' + p + '?token=t' }))); }
  return res(404, {});
}
globalThis.fetch = async (url, init) => (new URL(String(url)).host === 'sb.test' ? sbFetch(String(url), init) : res(404, {}));

const SPF = require(path.join(ROOT, 'netlify/functions/subportal.js'));
const BN = require(path.join(ROOT, 'netlify/functions/_lib/bidnotice.js'));
const FN = require(path.join(ROOT, 'netlify/functions/bid-notice.js'));
/* captured mail; the guards that read other stores, pinned */
const MAIL = [];
const CUSTOMER = 'homeowner@customer.example', STAFFMAIL = 'helper@grayco-cs.com', SWITCHED_OFF = 'office@foxtrotfloors.example';
let QUIET = 0;
Object.assign(BN.D, {
  sleep: async () => {}, quietUntil: async () => QUIET,
  staffCheck: async () => e => /@grayco-cs\.com$/.test(String(e)),
  customers: async () => new Set([CUSTOMER]),
  contactOff: async emails => new Set(emails.filter(e => e === SWITCHED_OFF)),
  newsOff: async () => new Set(), blocked: async () => () => false,
  send: async (to, subject, html) => { MAIL.push({ to, subject, html }); return true; }
});

/* ── a made-up world ── */
const ADMIN = { ok: true, email: 'owner@grayco-cs.com', name: 'Demo Owner', admin: true };
const PM = { ok: true, email: 'pm@grayco-cs.com', name: 'Demo PM', admin: false };
const OTHER = { ok: true, email: 'other@grayco-cs.com', name: 'Demo Staff', admin: false };
const uBase = { role: 'sub', approved: true, createdAt: nowIso(), lang: 'en' };
const U = {
  u1: ['Alpha Drywall', 'est@alphadrywall.example', ['Drywall']], u2: ['Beta Painting', 'bids@betapaint.example', ['Painting']], u3: ['Gamma Electric', 'jobs@gammaelec.example', ['Electrical']],
  u4: ['Delta Plumbing', 'est@deltaplumb.example', ['Plumbing']], u5: ['Echo Roofing', 'est@echoroof.example', ['Roofing']], u6: ['Foxtrot Floors', SWITCHED_OFF, ['Flooring']],
  u8: ['Hotel Masonry', 'est@hotelmasonry.example', ['Masonry']], u9: ['India Concrete', 'hi@indiaconcrete.example', ['Concrete']]
};
Object.keys(U).forEach(id => putRow('users', id, Object.assign({}, uBase, { id, email: U[id][1], name: U[id][0].split(' ')[0] + ' Example', company: U[id][0], trades: U[id][2], serviceArea: id === 'u8' ? 'Tupelo, MS' : 'Memphis, TN', approved: id !== 'u9' }), { user_id: id, email: U[id][1] }));
putRow('users', 'u7', Object.assign({}, uBase, { id: 'u7', role: 'supplier', email: 'sales@golfsupply.example', name: 'Golf Example', company: 'Golf Supply', trades: ['Materials'], serviceArea: 'Memphis, TN' }), { user_id: 'u7', email: 'sales@golfsupply.example' });
putRow('users', 'st_owner', { id: 'st_owner', role: 'admin', approved: true, email: ADMIN.email, name: 'Demo Owner' }, { user_id: 'st_owner', email: ADMIN.email });
const DUE = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
putRow('jobs', 'J1', { id: 'J1', title: 'Maple Street Clinic', address: '100 Sample St', status: 'open', visibility: 'private', poNumber: 'E900', bidDueDate: DUE, pmEmail: PM.email, pmName: 'Demo PM', tradesSought: 'Drywall, Painting', createdAt: nowIso() }, { job_id: 'J1' });
const inv = (id, email, trades) => putRow('invites', id, { id, jobId: 'J1', email, trades: trades || [], at: nowIso() }, { job_id: 'J1', email });
inv('i1', U.u1[1], ['Drywall']); inv('i2', U.u2[1], ['Painting']); inv('i3', U.u3[1]); inv('i6', SWITCHED_OFF); inv('ic', CUSTOMER); inv('is', STAFFMAIL); inv('in', 'newbid@kiloco.example', ['Painting']);
const act = (id, uid, kind) => putRow('activity', id, { id, jobId: 'J1', userId: uid, kind, at: nowIso() }, { job_id: 'J1', user_id: uid });
act('a1', 'u1', 'view'); act('a2', 'u1', 'download'); act('a3', 'u2', 'view'); act('a5', 'u5', 'download');
putRow('intents', 'J1__u1', { id: 'J1__u1', jobId: 'J1', userId: 'u1', intent: 'yes', at: nowIso() }, { job_id: 'J1', user_id: 'u1' });
putRow('intents', 'J1__u3', { id: 'J1__u3', jobId: 'J1', userId: 'u3', intent: 'no', at: nowIso() }, { job_id: 'J1', user_id: 'u3' });
putRow('bids', 'b4', { id: 'b4', jobId: 'J1', userId: 'u4', userEmail: U.u4[1], amount: 1, at: nowIso() }, { job_id: 'J1', user_id: 'u4' });
putRow('bids', 'b9', { id: 'b9', jobId: 'J1', userId: 'u7', manual: true, at: nowIso() }, { job_id: 'J1', user_id: 'u7' });   /* hand-entered: puts nobody on the mailing */

/* the HTTP door, with who-is-asking pinned by token */
const WHO = { 'tok-admin': ADMIN, 'tok-pm': PM, 'tok-other': OTHER };
const subWho = id => { const r = rowsOf('users').find(x => x.id === id); return { email: r.data.email, isSub: true, isSupplier: r.data.role === 'supplier', approved: r.data.approved === true, profile: r.data }; };
FN._W.staff = async ev => WHO[String((ev.headers || {}).authorization || '').replace(/^Bearer\s+/, '')] || null;
FN._W.sub = async ev => { const t = String((ev.headers || {}).authorization || '').replace(/^Bearer\s+/, ''); return /^tok-u/.test(t) ? subWho(t.slice(4)) : null; };
const call = async (tok, body) => { const r = await FN.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); return Object.assign({ _code: r.statusCode }, JSON.parse(r.body)); };

console.log('A. the audience per group');
let a = await call('tok-admin', { op: 'audience', scope: 'job', jobId: 'J1' });
ok('A1 counts: invited 4 · viewed 2 · downloaded 2 · bidding 1 · submitted 1 · not bidding 1', a.counts && a.counts.invited === 4 && a.counts.viewed === 2 && a.counts.downloaded === 2 && a.counts.bidding === 1 && a.counts.submitted === 1 && a.counts.notBidding === 1, a.counts);
ok('A2 default (all but Not bidding) → 5 people; the "no" sub left out', a.total === 5 && !a.people.some(p => p.company === 'Gamma Electric'), a.people && a.people.map(p => p.company));
ok('A3 left out and counted: 1 opted out (🔕), 1 customer, 1 staff; a hand-entered bid adds nobody', a.excluded.optedOut === 1 && a.excluded.customer === 1 && a.excluded.staff === 1 && !a.people.some(p => p.company === 'Golf Supply'), a.excluded);
let b = await call('tok-admin', { op: 'audience', scope: 'job', jobId: 'J1', filter: { cats: ['downloaded'] } });
ok('A4 "Downloaded plans" only → 2 (Alpha, Echo)', b.total === 2 && b.people.map(p => p.company).sort().join() === 'Alpha Drywall,Echo Roofing', b.people);
b = await call('tok-admin', { op: 'audience', scope: 'job', jobId: 'J1', filter: { cats: ['invited', 'notBidding'] } });
ok('A5 + "Not bidding" ticked → the "no" sub is in (Invited 4)', b.total === 4 && b.people.some(p => p.company === 'Gamma Electric'), b.people && b.people.map(p => p.company));
b = await call('tok-admin', { op: 'audience', scope: 'job', jobId: 'J1', filter: { trades: ['Painting'] } });
ok('A6 by trade: Painting → Beta + the invited-for-Painting e-mail (no account yet)', b.total === 2 && b.people.some(p => p.company === 'Beta Painting') && b.people.some(p => !p.account), b.people);
b = await call('tok-admin', { op: 'audience', scope: 'portal', filter: {} });
ok('A7 whole portal: approved subs + suppliers only (not the unapproved, not the opted-out, not staff) → 7', b.total === 7 && !b.people.some(p => p.company === 'India Concrete' || p.company === 'Foxtrot Floors' || p.role === 'admin'), b.people && b.people.map(p => p.company));
const b2 = await call('tok-admin', { op: 'audience', scope: 'portal', filter: { area: 'tupelo' } }), b3 = await call('tok-admin', { op: 'audience', scope: 'portal', filter: { roles: 'supplier' } }), b4 = await call('tok-admin', { op: 'audience', scope: 'portal', filter: { activeDays: 7 } });
ok('A8 portal filters: area "Tupelo" → 1 · suppliers → 1 · active in 7 days → the 5 with activity / answers / own bids (not a hand-entered one)', b2.total === 1 && b3.total === 1 && b4.total === 5, [b2.total, b3.total, b4.total]);

console.log('B. who may');
const p1 = await call('tok-pm', { op: 'audience', scope: 'job', jobId: 'J1' });
ok('B1 the job\'s PM may (job notice) — and sees no e-mail addresses', p1._code === 200 && p1.total === 5 && !p1.people.some(p => p.email), p1._code);
const p2 = await call('tok-pm', { op: 'audience', scope: 'portal' }), p3 = await call('tok-pm', { op: 'bcc', scope: 'job', jobId: 'J1' }), p4 = await call('tok-pm', { op: 'send', scope: 'portal', subject: 'x', body: 'y', expect: 7 });
ok('B2 a non-admin: no portal-wide audience, no BCC / CSV, no portal-wide send (403)', p2._code === 403 && p3._code === 403 && p4._code === 403, [p2._code, p3._code, p4._code]);
const p5 = await call('tok-other', { op: 'audience', scope: 'job', jobId: 'J1' }), p6 = await call('tok-u1', { op: 'audience', scope: 'job', jobId: 'J1' });
ok('B3 staff not on the job (403) · a sub never (403)', p5._code === 403 && p6._code === 403, [p5._code, p6._code]);
const bc = await call('tok-admin', { op: 'bcc', scope: 'portal', filter: {} });
ok('B4 Admin 📋 BCC list: 7 addresses, comma list, CSV header; never a customer / staff / opted-out address', bc.total === 7 && bc.bcc.split(', ').length === 7 && /^Name,Company,E-mail/.test(bc.csv) && ![CUSTOMER, STAFFMAIL, SWITCHED_OFF].some(e => bc.bcc.includes(e) || bc.csv.includes(e)), bc.total);

console.log('C. send — one e-mail each, nobody sees another bidder');
const draft = { op: 'send', scope: 'job', jobId: 'J1', subject: 'Pre-bid walk moved to Friday', body: 'The walk is now Friday 9 AM at the north door.' };
const pv = await call('tok-pm', Object.assign({}, draft, { op: 'preview' }));
ok('C1 preview: the e-mail as a bidder sees it, 5 people, no real address in it', pv.total === 5 && /Pre-bid walk moved to Friday/.test(pv.html) && !Object.values(U).some(u => pv.html.includes(u[1])), pv.total);
const stale = await call('tok-pm', Object.assign({}, draft, { expect: 9 }));
ok('C2 a count that changed since the preview → asked again (409), nothing sent', stale._code === 409 && MAIL.length === 0, stale);
const s1 = await call('tok-pm', Object.assign({}, draft, { expect: 5 }));
const tos = MAIL.map(m => m.to);
ok('C3 sent: 5 e-mails, each to ONE address (no list)', s1.status === 'sent' && MAIL.length === 5 && tos.every(t => typeof t === 'string' && t.indexOf(',') < 0), { s1, tos });
ok('C4 no e-mail names another recipient', MAIL.every(m => tos.every(t => t === m.to || !m.html.includes(t))));
ok('C5 never to the customer, staff, the 🔕 switched-off sub or the "not bidding" sub', ![CUSTOMER, STAFFMAIL, SWITCHED_OFF, U.u3[1]].some(e => tos.includes(e)), tos);
ok('C6 each e-mail has its own unsubscribe link and "Open the job"', MAIL.every(m => /Unsubscribe from bid notices/.test(m.html) && /\?open=J1/.test(m.html)));
const again = await BN.runBatch(s1.id); const claim2 = await BN.D.claim({ collection: 'bnsent', id: s1.id + '__x', data: {} }).then(() => BN.D.claim({ collection: 'bnsent', id: s1.id + '__x', data: {} }));
ok('C7 one send per person per notice: running it again sends nothing; the ledger claim works once', MAIL.length === 5 && again.status === 'sent' && claim2 === false && rowsOf('bnsent').filter(r => r.data && r.data.noticeId === s1.id).length === 5);
const job1 = rowsOf('jobs').find(r => r.id === 'J1').data;
ok('C8 logged on the job (who / when)', (job1.log || []).some(l => /📣 Notice to bidders: Pre-bid walk moved to Friday — 5 people/.test(l.what)));
const lg = await call('tok-pm', { op: 'log', scope: 'job', jobId: 'J1' });
ok('C9 the job\'s log lists who got it and when (no addresses for a non-admin)', lg.notices.length === 1 && lg.notices[0].to.length === 5 && lg.notices[0].to.every(t => t.at && !t.email), lg.notices[0] && lg.notices[0].to);

console.log('D. opt-outs + quiet hours');
const tokU2 = BN.unsubToken(U.u2[1]);
const un = await FN.handler({ httpMethod: 'POST', headers: {}, body: 'unsub=' + encodeURIComponent(tokU2) });
const unBad = await FN.handler({ httpMethod: 'POST', headers: {}, body: 'unsub=' + encodeURIComponent(tokU2.slice(0, -2) + 'zz') });
a = await call('tok-admin', { op: 'audience', scope: 'job', jobId: 'J1' });
ok('D1 the unsubscribe link records it (a tampered link does not); next list leaves them out', un.statusCode === 200 && /unsubscribed/.test(un.body) && unBad.statusCode === 400 && a.total === 4 && a.excluded.optedOut === 2, [un.statusCode, unBad.statusCode, a.total, a.excluded]);
MAIL.length = 0; QUIET = Date.now() + 5 * 3600e3;
const q1 = await call('tok-admin', { op: 'send', scope: 'job', jobId: 'J1', subject: 'Bid date reminder', body: 'Bids are due soon.', filter: { cats: ['bidding'] }, expect: 1 });
ok('D2 quiet hours: saved for 7 AM, nothing sent now', q1.status === 'scheduled' && !!q1.sendsAt && MAIL.length === 0, q1);
const q2 = await call('tok-admin', { op: 'send', scope: 'job', jobId: 'J1', subject: 'Walk tomorrow', body: 'See you at 9.', filter: { cats: ['bidding'] }, expect: 1 });
const qn1 = await call('tok-pm', { op: 'sendnow', id: q2.id }), qMail = MAIL.length, qn2 = await call('tok-admin', { op: 'sendnow', id: q2.id });
ok('D2b quiet hours: an Admin\'s "Send now" sends it now (a PM cannot — 403)', q2.status === 'scheduled' && qn1._code === 403 && qMail === 0 && qn2.status === 'sent' && MAIL.length === 1, [q2.status, qn1._code, qn2.status, MAIL.length]);
MAIL.length = 0;
QUIET = 0; let sw = await BN.runBatch(q1.id);
ok('D3 before 7 AM the hourly run still waits', sw.status === 'scheduled' && MAIL.length === 0, sw);
const nq = rowsOf('bnotices').find(r => r.id === q1.id); nq.data.sendsAt = new Date(Date.now() - 1000).toISOString();
sw = await BN.sweep();
ok('D4 at 7 AM the hourly run sends it (Alpha only)', MAIL.length === 1 && MAIL[0].to === U.u1[1], MAIL.map(m => m.to));

console.log('E. addendum + what subs see');
MAIL.length = 0;
const ad = await call('tok-pm', { op: 'send', scope: 'job', jobId: 'J1', subject: 'Revised door hardware', body: 'Door hardware schedule revised — see the addendum.', filter: { cats: ['downloaded'] }, showAll: true,
  addendum: { on: true, title: 'Revised door hardware' }, files: [{ name: 'doors-rev2.pdf', size: 1000, type: 'application/pdf', fileRef: 'staff/2026-12/abcd-doors-rev2.pdf' }], expect: 2 });
const jobA = rowsOf('jobs').find(r => r.id === 'J1').data, addA = (jobA.addenda || [])[0] || {};
ok('E1 the addendum is posted on the job\'s Addenda (#1, with its file) and its e-mail record says sent by the notice', ad.status === 'sent' && ad.addendum && ad.addendum.num === 1 && addA.num === 1 && (addA.files || [])[0] && addA.files[0].name === 'doors-rev2.pdf' && addA.notice && addA.notice.status === 'sent', { ad, addA });
ok('E2 the notice e-mail links the addendum (2 e-mails, "Addendum #1")', MAIL.length === 2 && MAIL.every(m => /Addendum #1/.test(m.html)), MAIL.map(m => m.to));
const portal = await call('tok-admin', { op: 'send', scope: 'portal', subject: 'Office closed Dec 24–25', body: 'Merry Christmas from GrayCo.', filter: { roles: 'sub' }, banner: true, expect: (await call('tok-admin', { op: 'audience', scope: 'portal', filter: { roles: 'sub' } })).total });
ok('E3 Admin portal-wide notice goes', portal.status === 'sent' && portal.sent >= 4, portal);
const m1 = await call('tok-u1', { op: 'mine', jobId: 'J1' }), m3 = await call('tok-u3', { op: 'mine', jobId: 'J1' }), m2 = await call('tok-u2', { op: 'mine', jobId: 'J1' }), m8 = await call('tok-u8', { op: 'mine' });
const subj = l => (l.notices || []).map(n => n.subject);
ok('E4 Alpha (got all four) sees them on the job; the addendum is listed', subj(m1).length === 4 && (m1.notices.find(n => n.addendum) || {}).addendum.num === 1, subj(m1));
ok('E5 Gamma ("not bidding", not e-mailed) sees only the job-wide one ("show on the job page") — not the walk notice', subj(m3).join() === 'Revised door hardware', subj(m3));
ok('E6 Beta (invited, got the first) sees that + the job-wide one', subj(m2).sort().join('|') === 'Pre-bid walk moved to Friday|Revised door hardware', subj(m2));
ok('E7 Hotel Masonry (cannot see this private job) sees no job notice, but the bid-site news banner', subj(m8).length === 0 && (m8.news || []).some(n => n.subject === 'Office closed Dec 24–25'), m8);
ok('E8 a sub\'s view never carries an address or who else got it', ![m1, m2, m3, m8].some(x => /@/.test(JSON.stringify(x).replace(/https?:\/\/[^"]+/g, ''))), JSON.stringify(m1).slice(0, 300));

/* ── screenshots: the composer (CRM look) + a sub's job notices / news (bid site) ── */
if (SHOTS) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const UI = fs.readFileSync(path.join(ROOT, 'bidnotice-ui.js'), 'utf8');
  const crmPage = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px system-ui;background:#f6f7f9}</style></head><body><div id="gc-sys-bp" style="padding:16px"><h2>🏗 Bid portal</h2><div class="bar"></div></div><script src="/bidnotice-ui.js"></script></body></html>';
  const bidPage = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/bidnotice-ui.js"></script><style>body{margin:0;font:14px Inter,system-ui;background:#F6F3EC}</style></head><body><div id="root" style="max-width:900px;margin:0 auto;padding:16px">'
    + '<div class="fade-in"><button style="margin-bottom:20px">‹ Back</button><div data-bn-job="J1"></div><h2 style="font-family:Oswald,system-ui">Maple Street Clinic</h2><div data-po-header="1"># PO E900</div><div style="background:#fff;border-radius:10px;padding:14px;margin-top:12px" id="bid-addenda">Addenda<div data-addendum="1" style="margin-top:8px;border:1px solid #e2e8f0;border-radius:8px;padding:10px">Addendum #1 — Revised door hardware</div></div></div></div></body></html>';
  const bidHome = bidPage.replace(/<div class="fade-in">[\s\S]*<\/div><\/div><\/body>/, '<h2 style="font-family:Oswald,system-ui">Jobs to bid</h2><div data-jobfilt="1"><button>Open</button></div><div style="background:#fff;border-radius:10px;padding:14px">Maple Street Clinic · due ' + DUE + '</div></div></body>');
  async function ctxFor(width, tok, html, base){
    const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 1000 : 860 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(t => { try { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: t, refresh_token: 'r', email: 'x@example.com' })); } catch (e) {} }, tok);
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url());
      if (u.pathname === '/bidnotice-ui.js') return route.fulfill({ status: 200, contentType: 'application/javascript', body: UI });
      if (u.pathname === '/.netlify/functions/bid-notice') { const r = await FN.handler({ httpMethod: route.request().method(), headers: { authorization: route.request().headers().authorization || '' }, body: route.request().postData() || '' }); return route.fulfill({ status: r.statusCode, contentType: 'application/json', body: r.body }); }
      if (u.pathname === base) return route.fulfill({ status: 200, contentType: 'text/html', body: html });
      return route.fulfill({ status: 404, body: '' });
    });
    return ctx;
  }
  for (const [w, tag] of [[1440, 'desktop'], [390, 'phone']]) {
    let ctx = await ctxFor(w, 'tok-admin', crmPage, '/');
    let page = await ctx.newPage(); await page.goto('https://crm.test/');
    await page.waitForSelector('[data-bn-all]', { timeout: 8000 });
    await page.evaluate(() => window._gcBidNotice.open('J1', 'Maple Street Clinic'));
    await page.waitForSelector('[data-bn-total="5"]', { timeout: 8000 }).catch(() => {});
    await page.fill('#gcbn [data-k="subject"]', 'Site walk moved to Friday 9 AM');
    await page.fill('#gcbn [data-k="body"]', 'Hi all — the pre-bid walk moved to Friday at 9 AM (north door). Bids are still due on the same date.');
    await page.screenshot({ path: path.join(SHOTS, tag + '_1_compose.png') });
    await page.click('#gcbn [data-a="preview"]'); await page.waitForSelector('#gcbn [data-bn-preview]', { timeout: 8000 });
    await page.evaluate(() => { const b = document.querySelector('#gcbn .bd'); b.scrollTop = b.scrollHeight; });
    await page.screenshot({ path: path.join(SHOTS, tag + '_2_preview.png') });
    if (tag === 'desktop') ok('S1 the composer shows the group counts and the total (5)', await page.$eval('[data-count="invited"]', e => e.textContent) !== '…');
    await page.evaluate(() => window._gcBidNotice.close()); await page.evaluate(() => window._gcBidNotice.openPortal());
    await page.waitForSelector('#gcbn [data-a="bcc"]', { timeout: 8000 }); await page.waitForFunction(() => !/Counting/.test(document.querySelector('#gcbn .sum').textContent));
    await page.screenshot({ path: path.join(SHOTS, tag + '_3_all_bidders.png') });
    if (tag === 'desktop') { ok('S4 all bidders: the 🙏 Plan fix apology ready-made button is there (not on a job notice)', !!(await page.$('#gcbn [data-a="tpl"][data-t="apology"]')));
      await page.click('#gcbn [data-a="tpl"][data-t="apology"]');
      const sj = await page.$eval('#gcbn [data-k="subject"]', e => e.value), bd = await page.$eval('#gcbn [data-k="body"]', e => e.value);
      ok('S5 one tap fills the subject and the message (nothing is sent)', /plan downloads are fixed/.test(sj) && /portal\.grayco-cs\.com/.test(bd) && !(await page.$('#gcbn [data-bn-progress]')), { sj, n: bd.length });
      await page.screenshot({ path: path.join(SHOTS, tag + '_3b_apology.png') }); }
    await ctx.close();
    ctx = await ctxFor(w, 'tok-u1', bidPage, '/subportal/');
    page = await ctx.newPage(); await page.goto('https://bids.test/subportal/');
    await page.waitForSelector('[data-bn-subjob]', { timeout: 8000 }).catch(() => {});
    if (tag === 'desktop') ok('S2 bid site: the sub sees "📣 Notices from GrayCo" on the job', !!(await page.$('[data-bn-subjob]')));
    await page.screenshot({ path: path.join(SHOTS, tag + '_4_sub_job_notices.png') });
    await ctx.close();
    ctx = await ctxFor(w, 'tok-u8', bidHome, '/subportal/');
    page = await ctx.newPage(); await page.goto('https://bids.test/subportal/');
    await page.waitForSelector('[data-bn-news]', { timeout: 8000 }).catch(() => {});
    if (tag === 'desktop') ok('S3 bid site home: the news banner for every bidder', !!(await page.$('[data-bn-news]')));
    await page.screenshot({ path: path.join(SHOTS, tag + '_5_sub_home_news.png') });
    await ctx.close();
  }
  await browser.close();
}

const pass = R.filter(Boolean).length;
console.log('\n' + (pass === R.length ? 'PASS' : 'FAIL') + ' ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
