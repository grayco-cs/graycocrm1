// test_LEADSRC.mjs <build-dir> [--node-only] — patch LEADSRC (owner 12/10): the lead-source check. "Any lead in our CRM that we give to a
// PM or anyone counts as a GrayCo lead … only jobs that are not anywhere in our system are automatically that PM's lead … money, P&L and
// commissions need to be exactly right." + "It can also look through our emails to see if we emailed them before."
// Made-up people, jobs and customers only; nothing leaves this computer: the REAL lead-source and portal functions run in node on the
// harness's in-memory cloud (fetch mocked), the browser part (offline harness, Chromium) talks to those same functions.
//  node:
//   1. matching: phone (+1 / dashes / dots), e-mail in any case, address variants (unit, N., suffix, ZIP missing), name for commercial work only;
//      a record made AFTER the job is ignored; no match → "<creator>'s own lead (proposed)"; office creator → GrayCo
//   2. e-mail: a prior company e-mail → GrayCo; mail only in the creating PM's own mailbox → evidence only ("PM's own earlier e-mail");
//      mail after the create date → ignored; subjects / mailboxes only for the Owner / Admin role, never a body
//   3. the ✅ Approvals card: kind lead_source, Owner / Admin only, never auto-approved (autoappr excluded 'leadsrc' + a real auto run);
//      approve / record refused; the office and a PM cannot answer it; the Owner / Admin answers with lsdone
//   4. the switch: default ON; a PM and the office cannot turn it off (403), the Owner / Admin can; logged
//   5. money (hand-worked): pending → never in payable totals; unpaid → recalc; paid → untouched + an adjustment line;
//      📋 Leads given to PMs (rows, per-PM totals, ⚠ 3+ days, filters)
//   1l–1o. owner rule (12/10): an Owner / Admin (role or Owner seat) or GrayCo is never an own lead — GrayCo at once, no card, no review line
//  browser:
//   6. a new job made after the check started is stamped pending and gets a card (server answer + company e-mail); an old job is untouched
//   7. pending: _gcCalcCommission → $0 with "⏳ Lead source pending owner OK", payroll run refuses it, PM pay 0; statement screenshot
//   8. the card (screenshot): ✅ GrayCo lead → $3,600.00; 👤 own lead → $4,500.00 (by hand below); the decision is on the job and logged
//   9. a paid commission is never changed: a re-check + own lead → an adjustment card (+$900.00) → Add → a check for the difference;
//      an unpaid one is worked out again (the old working archived); no pop-ups
//  11. an Admin's own-lead credit on an existing job → GrayCo (no card, no commission change); own lead refused for an Admin
//  13. patch LEADSRC-AUTO (owner 12/14: "why is this a question, it's from our website"): node — company channels decided automatically
//      (website / mkt-public, missed call, bids@ inbox, plan room, LSA, RoofScout, made from a website lead), the ambiguous ones still asked
//      (a team member made it, a PM's own mailbox, an earlier lead a PM brought in, a PM's claim); the server never queues a card for an
//      automatic one; a waiting card closes through lsdone marked auto (Owner / Admin only). browser — a new website job is GrayCo at once,
//      no card, its commission counted ($3,600.00); a card already waiting is cleared as auto; a PM-made one is still asked (and says why);
//      ✏️ Change source (Owner / Admin) → own lead $4,500.00, logged. Screenshots desktop 1440 + phone 390.
//  12. 📊 Lead scoreboard → 📋 Leads given to PMs (Owner / Admin): rows, per-PM totals, ⚠ no touch 3+ days, PM / date filters (screenshot)
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), NODE_ONLY = process.argv.includes('--node-only');
const SP = '/tmp/claude-0/s/056645135592/scratchpad';
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, cget, cloud, resetCloud, sleep } = H;
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/leadsrc';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };

/* ── hand-worked commission (Demo PM's default structure: GrayCo lead 15% overhead / 40% to the PM; own lead 15% / 50% — the company default, COMMDEF15) ──
   revenue 20,000.00, job costs 8,000.00, no MS tax
   GrayCo lead: overhead 20,000 × 15% = 3,000.00; profit 20,000 − 3,000 − 8,000 = 9,000.00; PM 9,000 × 40% = 3,600.00
   own lead:    overhead 20,000 × 15% = 3,000.00; profit 20,000 − 3,000 − 8,000 = 9,000.00; PM 9,000 × 50% = 4,500.00
   paid 3,600.00 as GrayCo, confirmed own → adjustment 4,500.00 − 3,600.00 = +900.00 */
const REV = 20000, EXP = 8000, GRAY = 3600, OWN = 4500, ADJ = 900;

/* ── the node side: every fetch the functions make is answered here, from the harness cloud ── */
const INBOX = H.tables.gc_lead_inbox_kv;   /* the Lead Inbox / mail-index table */
let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
const ROLE = { admin: 'admin', office: 'office', staff: 'staff' };
function rows(M, u){
  const k = u.searchParams.get('key') || '';
  let list = [...M.values()];
  if (k.startsWith('in.')) { const keys = dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); list = list.filter(r => keys.includes(r.key)); }
  else if (k.startsWith('eq.')) list = list.filter(r => r.key === dv(k.slice(3)));
  else if (k.startsWith('like.')) { const p = dv(k.slice(5)).replace(/\*$/, ''); list = list.filter(r => r.key.startsWith(p)); }
  if (u.searchParams.get('limit')) list = list.slice(0, Number(u.searchParams.get('limit')));
  return list;
}
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com|api\.twilio\.com|googleapis|gmail/.test(url)) return res(500, { error: 'no outside access in this test' });
  const u = new URL(url), hd = o.headers || {};
  if (u.pathname === '/auth/v1/user') { const t = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+tok-/i, ''); return H.ACCOUNTS[t] ? res(200, { id: 'id-' + t, email: t }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = dv(u.searchParams.get('email') || '').replace(/^eq\./, ''); const a = H.ACCOUNTS[e]; return res(200, a ? [{ email: e, name: a.name, role: ROLE[a.role], active: true, profile: '' }] : []); }
  const M = u.pathname === '/rest/v1/gc_kv' ? cloud : u.pathname === '/rest/v1/gc_lead_inbox_kv' ? INBOX : null;
  if (M) {
    if (m === 'POST' || m === 'PATCH') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { const key = x.key || dv((u.searchParams.get('key') || '').replace(/^eq\./, '')); M.set(key, { key, value: x.value, updated_at: new Date(Date.now() + (++tick)).toISOString() }); }); return res(m === 'POST' ? 201 : 200, m === 'PATCH' ? [{ key: 'x' }] : []); }
    return res(200, rows(M, u));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://ieeonhpfahmwwecizdut.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS; delete process.env.STAFF_EMAILS;
const FN = path.join(BUILD, 'netlify/functions');
require(FN + '/_lib/pause.js').install();
const portal = require(FN + '/portal.js'); const C = portal._core;
const LSF = require(FN + '/lead-source.js');
const LC = require(FN + '/_lib/leadcheck.js');
const AA = require(FN + '/_lib/autoappr.js');
const OK4 = require(FN + '/_lib/office-kinds.js');
const PZ = require(FN + '/_lib/pause.js');

const NOW = Date.now(), DAY = 864e5, iso = t => new Date(t).toISOString();
const D60 = iso(NOW - 60 * DAY), D30 = iso(NOW - 30 * DAY), D20 = iso(NOW - 20 * DAY), D3 = iso(NOW - 3 * DAY), D1 = iso(NOW - 1 * DAY), H1 = iso(NOW - 3600e3);
const USERS = [
  { id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true },
  { id: 'u3', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true }];
function seedStores(){
  cset('users', USERS);
  cset('customers', [{ id: 'C1', name: 'Pat Sample', phone: '(901) 555-0142', createdAt: D30 }]);
  cset('leads', [{ id: 'L1', name: 'Kim Example', email: 'Kim.Example@Sample-Mail.test', status: 'Lost', createdAt: D30 }]);
  cset('gc_call_log', [{ id: 'CL1', callerNumber: '+1 901-555-0177', source: 'CallRail', start_time: D30 }, { id: 'CL2', callerNumber: '901.555.0199', source: 'CallRail', start_time: H1 }]);
  cset('gc_bid_board', [{ id: 'B1', name: 'Fellowship hall reroof', company: 'Riverside Baptist Church', createdAt: D30 }]);
  INBOX.set('gc_lead_inbox', { key: 'gc_lead_inbox', value: { items: [{ id: 'IN1', address: '4410 N. Oak Hollow Pass #2, Bartlett, TN 38135', source: 'Website (grayco-cs.com)', receivedAt: D30 }] }, updated_at: D30 });
  /* the mail index (metadata only, as mail-all keeps it) */
  INBOX.set('gc_mail_index__office@grayco-cs.com', { key: 'gc_mail_index__office@grayco-cs.com', updated_at: D20, value: [
    { id: 'm1', mid: '<m1@sample>', mailbox: 'office@grayco-cs.com', at: D20, from: 'Lee Prior <Lee.Prior@Sample-Mail.test>', to: ['office@grayco-cs.com'], subject: 'Roof leak at 512 Maple Ave', snippet: 'private body text', dir: 'in' },
    { id: 'm3', mid: '<m3@sample>', mailbox: 'office@grayco-cs.com', at: H1, from: 'late.mail@sample-mail.test', to: ['office@grayco-cs.com'], subject: 'New roof?', dir: 'in' }] });
  INBOX.set('gc_mail_index__pm@grayco-cs.com', { key: 'gc_mail_index__pm@grayco-cs.com', updated_at: D20, value: [
    { id: 'm2', mid: '<m2@sample>', mailbox: 'pm@grayco-cs.com', at: D20, from: 'pm@grayco-cs.com', to: ['dana.own@sample-mail.test'], subject: 'Quote for 300 Birch', dir: 'out' }] });
}
function seed(){ resetCloud(); INBOX.clear(); seedStores(); cset('gc_automation_pause', { on: false }); PZ.reset(); cset('gc_approval_queue', '[]'); cset('projects', []); }
const ev = (email, method, body, query) => ({ httpMethod: method, headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer tok-' + email }, queryStringParameters: query || {}, body: body ? JSON.stringify(body) : '' });
async function fn(email, body, query){ const r = await LSF.handler(ev(email, body ? 'POST' : 'GET', body, query)); return { code: r.statusCode, body: JSON.parse(r.body || '{}') }; }
const ADMIN = 'wjohnson@grayco-cs.com', OFFICE = 'office@grayco-cs.com', PM = 'pm@grayco-cs.com';
const propose = async (job, creator, who) => (await fn(who || PM, { action: 'propose', job: Object.assign({ createdAt: D1 }, job), creator: creator || 'Demo PM', at: D1 })).body.proposal;

/* ═════ node ═════ */
seed();
/* 1. matching */
let p = await propose({ id: 'J1', name: 'Phone job', phone: '901.555.0142' });
ok('1a. phone with dots matches the customer\'s "(901) 555-0142" → GrayCo lead — first seen <date> via customer record', p && p.proposed === 'company' && p.label === 'GrayCo lead — first seen ' + LC.ymd(D30) + ' via customer record' && p.matches[0].via.includes('phone'), p);
p = await propose({ id: 'J2', name: 'Call job', phone: '(901) 555-0177' });
ok('1b. "+1 901-555-0177" in the call log matches "(901) 555-0177" → via phone call', p && p.proposed === 'company' && /via phone call$/.test(p.label), p);
p = await propose({ id: 'J3', name: 'Mail job', email: 'KIM.EXAMPLE@sample-mail.TEST' });
ok('1c. e-mail in any case matches a LOST lead', p && p.proposed === 'company' && p.matches[0].store === 'leads' && p.matches[0].via.includes('e-mail') && p.matches[0].gone === true, p);
p = await propose({ id: 'J4', name: 'Addr job', address: '4410 Oak Hollow Pass, Unit 7, Bartlett, Tennessee 38135' });
ok('1d. address variant (no "N.", other unit, state spelled out) matches the web form', p && p.proposed === 'company' && p.matches[0].via.includes('address') && /web form/.test(p.label), p);
p = await propose({ id: 'J4b', name: 'Addr job 2', address: '4410 OAK HOLLOW' });
ok('1e. the same street with no suffix and no ZIP still matches', p && p.proposed === 'company', p);
p = await propose({ id: 'J4c', name: 'Addr job 3', address: '4410 Oak Hollow Pass, Bartlett TN 38017' });
ok('1f. the same street in ANOTHER ZIP does not match', p && p.proposed === 'self', p);
p = await propose({ id: 'J5', name: 'Church job', type: 'Commercial', company: 'Riverside Baptist Church', address: '9 Elm Rd 38002' });
ok('1g. commercial: the company name matches the bid board', p && p.proposed === 'company' && p.matches[0].via.includes('name') && p.matches[0].store === 'bids', p);
p = await propose({ id: 'J5b', name: 'Pat Sample', client: 'Pat Sample', address: '77 Fresh St 38017' });
ok('1h. residential: a name alone never matches → "Demo PM’s own lead (proposed)"', p && p.proposed === 'self' && p.owner === 'Demo PM' && p.label === 'Demo PM’s own lead (proposed)' && p.matchCount === 0, p);
p = await propose({ id: 'J6', name: 'Late call', phone: '9015550199' });
ok('1i. a call logged AFTER the job was made is ignored', p && p.proposed === 'self' && p.matchCount === 0, p);
p = await propose({ id: 'J7', name: 'Office typed', address: '12 Nowhere Ln 38017' }, 'Office Demo', OFFICE);
ok('1j. the office enters it with nothing earlier → GrayCo lead (gated by role)', p && p.proposed === 'company' && p.creatorKind === 'office', p);
p = await propose({ id: 'J8', name: 'Estimator typed', address: '13 Nowhere Ln 38017' }, 'Demo Estimator');
ok('1k. a non-PM staff creator with no match → their own lead (proposed) for the owner to decide', p && p.proposed === 'self' && p.owner === 'Demo Estimator' && p.creatorKind === 'staff', p);

/* 1o. owner rule (owner 12/10): "any lead from nick or grayco means grayco leads" · "nick or wesley / admins … we dont get commission" — by ROLE / SEAT */
p = await propose({ id: 'J9', name: 'Admin typed', address: '14 Nowhere Ln 38017' }, 'Wesley Johnson', ADMIN);
const st9 = LC.stampFields({ id: 'J9' }, p, { on: true, now: NOW });
ok('1l. an Admin / Owner creates it with no match → GrayCo lead at once (no card: decided, logged as the owner / admin rule)', p && p.proposed === 'company' && p.ownerRule === true && st9.leadSrcCheck.state === 'confirmed' && st9.commissionSource === 'company' && st9.leadSrcCheck.ownerRule === true, { p, st9 });
ok('1m. an Owner seat (by id) or "GrayCo" itself is an owner person; a PM is not; never by a name in code', LC.isOwnerPerson('Seat Holder', [{ id: 'u9', name: 'Seat Holder', role: 'Project Manager' }], [{ slot: 1, id: 'u9' }]) && LC.isOwnerPerson('GrayCo', USERS, []) && LC.isOwnerPerson('Wesley Johnson', USERS, []) && !LC.isOwnerPerson('Demo PM', USERS, []) && !LC.isOwnerPerson('Office Demo', USERS, []));
const ownJob = { id: 'PN', name: 'Outdoor Area', pm: 'Wesley Johnson', leadOwner: 'Wesley Johnson', commissionSource: 'self', ownLead: true, createdAt: D60 };
const orr = LC.ownerRule(ownJob, USERS, []), orf = LC.ownerFields(ownJob, orr, NOW);
ok('1n. an existing job credited as an Admin\'s own lead → mapped to GrayCo (no own-lead credit to an owner), logged', orr && orf.fields.commissionSource === 'company' && orf.fields.leadOwner === '' && orf.fields.leadSrcCheck.decided.source === 'company' && orf.entry.action === 'owner' && !LC.ownerRule({ id: 'PP', pm: 'Demo PM', leadOwner: 'Demo PM', commissionSource: 'self' }, USERS, []), { orr, orf });
cset('projects', [ownJob, { id: 'PR', name: 'Real question', pm: 'Demo PM', createdBy: 'Demo PM', leadOwner: 'Demo PM', commissionSource: 'self', ownLead: true, status: 'Active', phone: '901-555-0142', address: '1 Real Rd 38017', createdAt: D20 },
  { id: 'PG', name: 'GrayCo credited', pm: 'Demo PM', leadOwner: 'GrayCo', commissionSource: 'self', status: 'Active', createdAt: D20, address: '2 Real Rd 38017' }]);
const rv = await fn(ADMIN, null, { review: '1' });
ok('1o. Lead source to review: the Admin\'s and GrayCo\'s "own" leads are not review lines (ownerMapped → GrayCo); the real PM-vs-GrayCo question stays', rv.code === 200 && !rv.body.items.some(x => x.id === 'PN' || x.id === 'PG') && rv.body.ownerMapped.map(x => x.id).sort().join() === 'PG,PN' && rv.body.items.some(x => x.id === 'PR' && x.computed === 'company'), rv.body);
cset('projects', []);

/* 2. e-mail */
p = await propose({ id: 'E1', name: 'Mail before', email: 'lee.prior@sample-mail.test' });
ok('2a. a prior company e-mail (office mailbox) → GrayCo lead via e-mail received; mail was checked', p && p.proposed === 'company' && p.mailChecked === true && p.matches[0].store === 'mail' && p.matches[0].channel === 'e-mail received', p);
ok('2b. a PM calling it sees no subject, no mailbox, never a body', p && p.matches.every(m => !('subject' in m) && !('mailbox' in m) && !('text' in m) && !('snippet' in m)), p && p.matches);
let mm = await fn(ADMIN, { action: 'matches', job: { id: 'E1', name: 'Mail before', email: 'lee.prior@sample-mail.test', createdAt: D1 }, creator: 'Demo PM', at: D1 });
ok('2c. 🔎 Show matches (Owner / Admin): date, channel, mailbox, subject — never the body', mm.code === 200 && mm.body.proposal.matches[0].mailbox === 'office@grayco-cs.com' && mm.body.proposal.matches[0].subject === 'Roof leak at 512 Maple Ave' && mm.body.proposal.matches[0].at === iso(D20) && !JSON.stringify(mm.body).includes('private body text'), mm.body);
mm = await fn(PM, { action: 'matches', job: { id: 'E1' } });
ok('2d. 🔎 Show matches with subjects is refused to a PM (403)', mm.code === 403, mm);
p = await propose({ id: 'E2', name: 'PM mail', email: 'Dana.Own@sample-mail.test' });
ok('2e. mail only in the creating PM\'s own mailbox → evidence only ("PM’s own earlier e-mail"), still his own lead (proposed)', p && p.proposed === 'self' && p.matchCount === 0 && p.evidence.length === 1 && p.evidence[0].pmOwnMail === true && p.evidence[0].why === 'PM’s own earlier e-mail', p);
p = await propose({ id: 'E2b', name: 'PM mail, other creator', email: 'dana.own@sample-mail.test' }, 'Demo Estimator');
ok('2f. the same mail for someone else\'s job counts (it is company mail to them)', p && p.proposed === 'company', p);
p = await propose({ id: 'E3', name: 'Mail after', email: 'late.mail@sample-mail.test' });
ok('2g. mail AFTER the create date is ignored', p && p.proposed === 'self' && p.matchCount === 0 && p.evidence.length === 0, p);

/* 3. the card */
const job3 = { id: 'P3', name: 'Sample Card Job' };
const prop3 = await propose({ id: 'P3', name: 'Sample Card Job', phone: '901-555-0142' });
let q = await C.approvalAction({ op: 'queue', kind: 'lead_source', projectId: 'P3', job: job3, proposal: prop3 }, { email: PM, role: 'staff', name: 'Demo PM' });
const list = () => { const v = cget('gc_approval_queue'); return typeof v === 'string' ? JSON.parse(v) : (v || []); };
let card = list().find(x => x.id === 'appr_leadsrc_P3');
ok('3a. the card: "Confirm lead source: Sample Card Job — Proposed: GrayCo lead (matched customer record)"', q.status === 200 && card && card.title === 'Confirm lead source: Sample Card Job — Proposed: GrayCo lead (matched customer record)' && card.status === 'waiting', { q, card });
ok('3b. Owner / Admin only (office-kinds) and never auto-approved (autoappr → leadsrc)', OK4.isAdminOnly(card) && AA.excluded(card) === 'leadsrc' && AA.excluded({ kind: 'lead_source_adj' }) === 'leadsrc' && card.meta.adminOnly === true, card);
cset(AA.KEY, JSON.stringify({ on: true, start: iso(NOW - 40 * DAY).slice(0, 10), hours: 24 }));
{ const l = list(); const x = l.find(y => y.id === card.id); x.createdAt = x.updatedAt = iso(NOW - 5 * DAY); cset('gc_approval_queue', JSON.stringify(l)); }
await C.autoApproveDue({ now: NOW + 3 * DAY });
card = list().find(x => x.id === 'appr_leadsrc_P3');
ok('3c. a real auto-approve run 8 days later leaves it waiting', card.status === 'waiting', card.status);
let a = await C.approvalAction({ op: 'approve', id: card.id }, { email: ADMIN, role: 'admin', name: 'Wesley Johnson' });
ok('3d. "approve" is refused even for the admin (only its own buttons)', a.status === 400 && list().find(x => x.id === card.id).status === 'waiting', a);
a = await C.approvalAction({ op: 'lsdone', id: card.id, choice: 'company' }, { email: OFFICE, role: 'staff', name: 'Office Demo' });
const a2 = await C.approvalAction({ op: 'lsdone', id: card.id, choice: 'company' }, { email: PM, role: 'staff', name: 'Demo PM' });
ok('3e. the office and a PM cannot answer it (403)', a.status === 403 && a2.status === 403 && list().find(x => x.id === card.id).status === 'waiting', { a, a2 });
a = await C.approvalAction({ op: 'lsdone', id: card.id, choice: 'company' }, { email: ADMIN, role: 'admin', name: 'Wesley Johnson' });
card = list().find(x => x.id === 'appr_leadsrc_P3');
ok('3f. the Owner / Admin answers it: recorded with who / when / choice', a.status === 200 && card.status === 'recorded' && card.decision.choice === 'company' && card.decision.by === 'Wesley Johnson', a);

/* 4. the switch */
let s0 = await fn(PM, null, { cfg: '1' });
ok('4a. default ON; a PM sees canChange false', s0.code === 200 && s0.body.cfg.on === true && s0.body.canChange === false, s0);
let s1 = await fn(PM, { action: 'cfg', on: false }), s2 = await fn(OFFICE, { action: 'cfg', on: false });
ok('4b. a PM and the office cannot turn it off (403)', s1.code === 403 && s2.code === 403 && !cget(LC.KEY), { s1, s2 });
let s3 = await fn(ADMIN, { action: 'cfg', on: false });
ok('4c. the Owner / Admin can; no end date; logged in gc_leadsrc_decisions', s3.code === 200 && s3.body.cfg.on === false && !('until' in s3.body.cfg) && (cget(LC.LOG_KEY) || []).some(x => x.action === 'switch' && x.to === 'off' && x.by === 'Wesley Johnson'), s3);
await fn(ADMIN, { action: 'cfg', on: true });
ok('4d. setSwitch refuses the office / a PM by role', !LC.setSwitch({}, false, USERS[1], NOW).ok && !LC.setSwitch({}, false, USERS[2], NOW).ok && LC.setSwitch({}, false, USERS[0], NOW).ok);

/* 5. money, pure */
const cfgOn = { on: true, since: D3 };
const pend = { id: 'X1', createdAt: D1 }, old = { id: 'X0', createdAt: D60, commissionSource: 'self' };
ok('5a. a job made after the check started is pending (even before it is stamped); an older one is not', LC.isPending(pend, cfgOn) && !LC.isPending(old, cfgOn));
const tot = LC.payableTotal([{ id: 'X0', amount: OWN }, { id: 'X1', amount: GRAY }], r => r.id === 'X1');
ok('5b. payable total leaves the pending job out: 4,500.00 (not 8,100.00)', tot.total === OWN && tot.pending.length === 1 && tot.pendingText === LC.PENDING_TEXT, tot);
const unpaid = LC.commissionEffect({ entry: { amount: GRAY, source: 'gray' }, checkStatus: 'entered', newSource: 'self', newAmount: OWN });
const paid = LC.commissionEffect({ entry: { amount: GRAY, source: 'gray' }, checkStatus: 'written', newSource: 'self', newAmount: OWN });
const same = LC.commissionEffect({ entry: { amount: GRAY, source: 'gray' }, checkStatus: 'written', newSource: 'company', newAmount: GRAY });
ok('5c. unpaid → recalc 3,600 → 4,500; paid → adjustment +900.00 (never changed); same source → nothing', unpaid.action === 'recalc' && unpaid.to === OWN && paid.action === 'adjust' && paid.delta === ADJ && same.action === 'none', { unpaid, paid, same });
const dec = LC.decisionFields({ id: 'X1', name: 'x', commissionSource: '', leadSrcCheck: { state: 'pending', proposed: 'self', owner: 'Demo PM', log: [] } }, 'self', USERS[0], NOW, '');
ok('5d. a decision: fields every engine reads + one log line (who, when, old → new)', dec.fields.commissionSource === 'self' && dec.fields.leadOwner === 'Demo PM' && dec.fields.leadSrcCheck.state === 'confirmed' && dec.entry.by === 'Wesley Johnson' && dec.entry.to === 'self' && dec.fields.leadSrcCheck.log.length === 1, dec);
const SRC = require(FN + '/_lib/leadsource.js'), PT = require(FN + '/_lib/pmtrack.js');
const jd = Object.assign({ id: 'X2', pm: 'Demo PM', createdBy: 'Demo PM', enteredBy: 'Demo PM' }, LC.decisionFields({ id: 'X2', leadSrcCheck: { state: 'pending', proposed: 'company', log: [] } }, 'company', USERS[0], NOW, '').fields);
ok('5e. the older rules obey the owner\'s answer (leadsource.classify, pmtrack.creditRule)', SRC.classify(jd, {}).source === 'company' && PT.creditRule(jd, {}).source === 'company' && PT.decided(jd), { c: SRC.classify(jd, {}), r: PT.creditRule(jd, {}) });

const hr = LC.handedRows({ now: NOW, users: USERS, admin: true, from: iso(NOW - 40 * DAY).slice(0, 10), to: iso(NOW).slice(0, 10), leads: [
  { id: 'HA', name: 'A', pm: 'Demo PM', assignedAt: D20, activity: [{ type: 'call', at: iso(NOW - 19 * DAY) }], source: 'Plan room' },
  { id: 'HB', name: 'B', pm: 'Demo PM', assignedAt: D3, stage: 'Won', jobId: 'HJ' }, { id: 'HC', name: 'C', pm: 'Demo PM', assignedAt: D1, apptSetAt: D1 },
  { id: 'HD', name: 'D', pm: 'Wesley Johnson', assignedAt: D1 }, { id: 'HE', name: 'E', pm: 'Demo Estimator', assignedAt: D20, status: 'Lost' }], projects: [{ id: 'HJ', status: 'Active', contractAmount: '25,000' }] });
const hpm = hr.totals.find(x => x.pm === 'Demo PM'), hes = hr.totals.find(x => x.pm === 'Demo Estimator');
ok('5f. leads given to PMs: one row each (never an Admin), stage, ⚠ 3+ days without a touch, value once signed, source only for admins', hr.rows.length === 4 && !hr.rows.some(r => r.id === 'HD') && hr.rows.find(r => r.id === 'HA').stale && hr.rows.find(r => r.id === 'HA').days === 19 && hr.rows.find(r => r.id === 'HB').value === 25000 && hr.rows.find(r => r.id === 'HB').stage === 'signed' && hr.rows.find(r => r.id === 'HC').stage === 'appointment' && hr.rows.find(r => r.id === 'HA').source === 'Plan room', hr.rows);
ok('5g. per-PM totals: Demo PM given 3, contacted 3, appointment 2, signed 1, close 100%; the estimator 1 given, 0%', hpm && hpm.given === 3 && hpm.contacted === 3 && hpm.appt === 2 && hpm.signed === 1 && hpm.closePct === 100 && hes && hes.given === 1 && hes.closePct === 0, hr.totals);
const hr2 = LC.handedRows({ now: NOW, users: USERS, pm: 'Demo PM', from: iso(NOW - 2 * DAY).slice(0, 10), leads: [{ id: 'HA', pm: 'Demo PM', assignedAt: D20, source: 'Plan room' }, { id: 'HC', pm: 'Demo PM', assignedAt: D1 }, { id: 'HE', pm: 'Demo Estimator', assignedAt: D1 }] });
ok('5h. filter by PM and date range; no source column unless admin', hr2.rows.length === 1 && hr2.rows[0].id === 'HC' && !('source' in hr2.rows[0]), hr2.rows);

/* 13. patch LEADSRC-AUTO — node */
{
  const mk = (j, creator, who) => fn(who || ADMIN, { action: 'propose', job: Object.assign({ createdAt: D1 }, j), creator: creator || '', at: D1 }).then(r => r.body.proposal);
  const WEB = { id: 'W1', name: 'Commercial bid inquiry — Demo Builders Co — Nashville', source: 'Website (grayco-cs.com)', type: 'Commercial', company: 'Demo Builders Co', phone: '615-555-0101' };
  let a1 = await mk(WEB);
  const s1 = LC.stampFields(WEB, a1, { on: true, now: NOW });
  ok('13a. a website "Commercial bid inquiry" no one on the team made → GrayCo lead automatically (no card): decided "auto: company channel website form", not pending', a1 && a1.proposed === 'company' && a1.auto && a1.auto.channel === 'website form' && /automatic/.test(a1.label) &&
    s1.leadSrcCheck.state === 'confirmed' && s1.leadSrcCheck.decided.by === 'auto: company channel website form' && s1.commissionSource === 'company' && s1.leadSrcCheck.auto.channel === 'website form' && !LC.isPending(Object.assign({}, WEB, s1), { on: true, since: D3 }) && s1.leadSrcCheck.log.some(x => x.by === 'auto: company channel website form'), { a1, s1 });
  const ch = {};
  for (const [k, j] of [['mkt', { source: 'mkt-public' }], ['call', { origin: 'missed-call' }], ['bids', { origin: 'email', mailbox: 'bids@grayco-cs.com' }], ['plan', { source: 'BuildingConnected' }],
    ['lsa', { source: 'Google LSA', leadExtra: { mkSource: 'Google Ads', leadSource: 'Google LSA' } }], ['rs', { rsLeadId: 'RS9' }]]) { const r = await mk(Object.assign({ id: 'W_' + k, name: 'Sample ' + k, address: (k.length * 7) + ' Chan Rd 38017' }, j)); ch[k] = r && r.auto ? r.auto.channel : 'ASK: ' + (r && r.ask); }
  ok('13b. every company channel is automatic: mkt-public, missed call, bids@ inbox, plan room / bid board, ads / LSA, RoofScout', ch.mkt === 'website form' && ch.call === 'company phone' && ch.bids === 'company e-mail' && ch.plan === 'plan room / bid board' && ch.lsa === 'ads / Google LSA' && ch.rs === 'RoofScout', ch);
  cset('leads', (cget('leads') || []).concat([{ id: 'LW_SRC', name: 'Sample Web Lead', source: 'Website (grayco-cs.com)', websiteLead: true, createdAt: D1 }]));
  const a2 = await mk({ id: 'W2', name: 'Sample From Lead', fromLeadId: 'LW_SRC', address: '61 Lead Ln 38017' });
  ok('13c. a job made from a website lead (same moment) is automatic too', a2 && a2.auto && a2.auto.channel === 'website form', a2);
  const b1 = await mk(Object.assign({}, WEB, { id: 'W3' }), 'Demo PM', PM);
  const b2 = await mk({ id: 'W4', name: 'Sample PM Mailbox', origin: 'email', mailbox: 'pm@grayco-cs.com', address: '62 Box Ln 38017' });
  cset('leads', (cget('leads') || []).concat([{ id: 'LPM_OWN', name: 'Sample PM Own Lead', phone: '615-555-0177', pm: 'Demo PM', leadOwner: 'Demo PM', ownLead: true, createdAt: D20 }]));
  const b3 = await mk({ id: 'W5', name: 'Sample Brought In', source: 'Website (grayco-cs.com)', phone: '(615) 555-0177' });
  const b4 = await mk({ id: 'W6', name: 'Sample Claimed', source: 'Website (grayco-cs.com)', address: '63 Claim Ln 38017', ownLeadClaim: { pm: 'Demo PM', state: 'pending' } });
  ok('13d. still asked: a team member made it / a PM\'s own mailbox / an earlier lead a PM brought in / the PM claims it — each says why', [b1, b2, b3, b4].every(x => x && !x.auto) && /Demo PM \(a team member\) made or entered it by hand/.test(b1.ask) && /Demo PM’s own e-mail/.test(b2.ask) && /Demo PM brought in/.test(b3.ask) && /claims it/.test(b4.ask), [b1, b2, b3, b4].map(x => x && { p: x.proposed, auto: x.auto, ask: x.ask }));
  const c4 = LC.cardFor({ id: 'W5', name: 'x' }, b3, {});
  ok('13e. the card of an asked one carries the reason (and which PM the earlier lead belongs to)', c4.meta.ask === b3.ask && c4.meta.matches.some(m => m.own === 'Demo PM'), c4.meta);
  const nq = list().length;
  const q13 = await C.approvalAction({ op: 'queue', kind: 'lead_source', projectId: 'W1', job: { id: 'W1', name: WEB.name }, proposal: a1 }, { email: PM, role: 'staff', name: 'Demo PM' });
  ok('13f. the server never queues a card for an automatic GrayCo lead', q13.status === 200 && q13.out.auto === true && q13.out.queued === false && list().length === nq && !list().some(x => x.jobId === 'W1'), q13);
  const old = Object.assign({}, a1); delete old.auto;   /* a card made before this rule */
  await C.approvalAction({ op: 'queue', kind: 'lead_source', projectId: 'W7', job: { id: 'W7', name: 'Sample Waiting Web' }, proposal: old }, { email: PM, role: 'staff', name: 'Demo PM' });
  const z1 = await C.approvalAction({ op: 'lsdone', id: 'appr_leadsrc_W7', choice: 'company', auto: true, channel: 'website form' }, { email: PM, role: 'staff', name: 'Demo PM' });
  const z2 = await C.approvalAction({ op: 'lsdone', id: 'appr_leadsrc_W7', choice: 'company', auto: true, channel: 'website form', note: 'auto: company channel website form' }, { email: ADMIN, role: 'admin', name: 'Wesley Johnson' });
  const w7 = list().find(x => x.id === 'appr_leadsrc_W7');
  ok('13g. a waiting card that meets the rule closes through the normal door (lsdone), marked auto; a PM cannot close it', z1.status === 403 && z2.status === 200 && w7.status === 'recorded' && w7.decision.auto === true && w7.decision.by === 'auto: company channel website form' && w7.decision.clearedOn === 'Wesley Johnson', { z1, w7 });
  const lg = await fn(PM, { action: 'decision', entry: { job: 'W1', action: 'auto', to: 'company', matched: 'auto: company channel website form' } }), lo = await fn(PM, { action: 'decision', entry: { job: 'W1', action: 'override', to: 'self' } });
  ok('13h. the automatic answer is logged from any page; an override line only by the Owner / Admin', lg.code === 200 && lo.code === 403 && (cget(LC.LOG_KEY) || []).some(x => x.job === 'W1' && x.action === 'auto'), { lg, lo });
}

if (NODE_ONLY) { const f = R.filter(x => !x).length; console.log((f ? 'FAILED ' : 'ALL PASS ') + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0); }

/* ═════ browser ═════ */
fs.mkdirSync(SHOTS, { recursive: true });
seed();
cset(LC.KEY, { on: true, since: D3, history: [{ at: D3, by: 'default', from: '', to: 'on' }] });
const base = { pm: 'Demo PM', status: 'Active', updatedAt: D1 };
cset('projects', [
  Object.assign({ id: 'P_OLD', name: 'Sample Old Own Job', createdAt: D60, createdBy: 'Demo PM', commissionSource: 'self', ownLead: true, leadOwner: 'Demo PM', address: '5 Old Rd 38017', autoPO: 'T201' }, base),
  Object.assign({ id: 'P_NEW', name: 'Sample Fresh Reroof', createdAt: D1, createdBy: 'Demo PM', address: '77 Fresh St, Collierville TN 38017', clientName: 'Robin Fresh', autoPO: 'T202' }, base),
  Object.assign({ id: 'P_GC', name: 'Sample Known Customer', createdAt: D1, createdBy: 'Demo PM', phone: '901-555-0142', clientName: 'Pat Sample', autoPO: 'T203' }, base),
  Object.assign({ id: 'P_PAID', name: 'Sample Paid Job', createdAt: D60, createdBy: 'Demo PM', commissionSource: 'company', address: '8 Paid Ct 38017', autoPO: 'T204' }, base),
  Object.assign({ id: 'P_UNPAID', name: 'Sample Unpaid Job', createdAt: D60, createdBy: 'Demo PM', commissionSource: 'company', address: '9 Unpaid Ct 38017', autoPO: 'T205' }, base),
  Object.assign({}, base, { id: 'P_OWNER', name: 'Sample Outdoor Area', createdAt: D60, createdBy: 'Wesley Johnson', pm: 'Wesley Johnson', leadOwner: 'Wesley Johnson', ownLead: true, commissionSource: 'self', address: '3 Owner Ct 38017', autoPO: 'T206' }),
  Object.assign({}, base, { id: 'P_WEB', name: 'Commercial bid inquiry — Demo Builders Co — Nashville', createdAt: D1, source: 'Website (grayco-cs.com)', type: 'Commercial', company: 'Demo Builders Co', phone: '615-555-0101', address: '40 Demo Pike, Nashville TN 37203', autoPO: 'T208' }),
  Object.assign({}, base, { id: 'P_PMWEB', name: 'Sample PM Typed Website Job', createdAt: D1, createdBy: 'Demo PM', source: 'Website (grayco-cs.com)', address: '41 Typed Pike 38017', autoPO: 'T209' }),
  Object.assign({}, base, { id: 'P_WAIT', name: 'Sample Missed Call Job', createdAt: D1, origin: 'missed-call', phone: '615-555-0123', autoPO: 'T210',
    leadSrcCheck: { v: 1, state: 'pending', at: D1, creator: '', creatorKind: 'system', proposed: 'company', owner: '', label: 'GrayCo lead — not made by a person on the team', why: 'no earlier record; no team member made it', first: null, matches: [], evidence: [], mailChecked: true, cardId: 'appr_leadsrc_P_WAIT', log: [{ at: D1, by: 'auto', action: 'proposed', to: 'company' }] } }),
  Object.assign({}, base, { id: 'P_SIGNED', name: 'Sample Signed Job', createdAt: D20, leadId: 'LG_B', contractAmount: 25000, commissionSource: 'company', address: '4 Signed Ct 38017', autoPO: 'T207' })]);
cset('leads', [{ id: 'LG_A', name: 'Sample Stale Lead', pm: 'Demo PM', assignedAt: D20, createdAt: D20, stage: 'New Lead', source: 'Plan room', activity: [{ type: 'call', at: iso(NOW - 19 * DAY), text: 'called' }] },
  { id: 'LG_B', name: 'Sample Signed Lead', pm: 'Demo PM', assignedAt: D20, createdAt: D20, stage: 'Won', jobId: 'P_SIGNED' },
  { id: 'LG_C', name: 'Sample Appointment', pm: 'Demo PM', assignedAt: D1, createdAt: D1, stage: 'Site Visit', apptSetAt: D1 },
  { id: 'LG_E', name: 'Sample Lost Lead', pm: 'Demo Estimator', assignedAt: D20, createdAt: D20, stage: 'Lost' }]);
const COMMISSION = {
  P_PAID: { pm: 'Demo PM', amount: GRAY, source: 'gray', revenue: REV, msTax: 0, expenses: EXP, checkId: 'CHK_PAID', at: D20 },
  P_UNPAID: { pm: 'Demo PM', amount: GRAY, source: 'gray', revenue: REV, msTax: 0, expenses: EXP, checkId: 'CHK_UNPAID', at: D20 } };
const CHECKS = [{ id: 'CHK_PAID', status: 'written', amount: GRAY, type: 'commission', emp: 'Demo PM', jobId: 'P_PAID' }, { id: 'CHK_UNPAID', status: 'entered', amount: GRAY, type: 'commission', emp: 'Demo PM', jobId: 'P_UNPAID' }];
cset('gc_commission_paid', COMMISSION); cset('gc_check_queue', CHECKS);
await C.approvalAction({ op: 'queue', kind: 'lead_source', projectId: 'P_WAIT', job: { id: 'P_WAIT', name: 'Sample Missed Call Job' }, proposal: { proposed: 'company', creator: '', creatorKind: 'system', label: 'GrayCo lead — not made by a person on the team', why: 'no earlier record; no team member made it', first: null, matches: [], evidence: [], mailChecked: true } }, { email: PM, role: 'staff', name: 'Demo PM' });   /* a card made before LEADSRC-AUTO */
const whoOf = e => { const a = H.ACCOUNTS[e] || {}; return { email: e, name: a.name, role: a.role === 'staff' ? 'staff' : a.role }; };
H.onFn('portal', async ({ body, A }) => {
  if (body && body.action === 'approval') { const o = await C.approvalAction(body, whoOf(A.name)); return { status: o.status, body: o.out }; }
  return { ok: true };
});
H.onFn('lead-source', async ({ body, query, method, A }) => { const r = await LSF.handler(ev(A.name, method, method === 'POST' ? body : null, query)); return { status: r.statusCode, body: r.body }; });
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error|Failed to load resource/.test(e));
const A = await H.computer(ADMIN, { build: BUILD, dsf: 2 });
await H.signIn(A, ADMIN, 20000); await sleep(4000);
await H.waitFor(A, () => !!(window._gcLeadChk && window._gcLeadScore && document.readyState === 'complete'), null, 120000); await sleep(3000);
await A.ev(([c, q]) => { localStorage.setItem('gc_commission_paid', JSON.stringify(c)); localStorage.setItem('gc_check_queue', JSON.stringify(q)); }, [COMMISSION, CHECKS]);
await A.ev(() => window._gcLeadChk.loadCfg());
await A.ev(() => window._gcLeadChk.sweep());

/* 6. stamped + cards */
const st6 = await H.waitFor(A, () => { const P = (window._crm.projects || []); const g = id => P.find(p => p.id === id) || {}; const n = g('P_NEW').leadSrcCheck, c = g('P_GC').leadSrcCheck;
  return n && c && n.cardId && c.cardId && n.mailChecked ? { n, c, old: g('P_OLD').leadSrcCheck || null, oldSrc: g('P_OLD').commissionSource } : null; }, null, 60000);
ok('6a. a new job by a PM with no match anywhere (CRM + company e-mail) → pending "Demo PM’s own lead (proposed)" with a card', st6 && st6.n.state === 'pending' && st6.n.proposed === 'self' && st6.n.label === 'Demo PM’s own lead (proposed)' && st6.n.mailChecked === true, st6 && st6.n);
ok('6b. a new job whose phone a customer already had → pending "GrayCo lead — first seen … via customer record"', st6 && st6.c.state === 'pending' && st6.c.proposed === 'company' && st6.c.label === 'GrayCo lead — first seen ' + LC.ymd(D30) + ' via customer record', st6 && st6.c);
ok('6c. history is not recomputed: the job made before the check keeps its values (own lead, no check, no card)', st6 && st6.old === null && st6.oldSrc === 'self', st6 && { old: st6.old, src: st6.oldSrc });
const cards6 = list().filter(x => x.kind === 'lead_source' && /^P_(NEW|GC)$/.test(x.jobId));
ok('6d. two lead_source cards on ✅ Approvals, waiting, at the admin step', cards6.length === 2 && cards6.every(x => x.status === 'waiting' && x.step === 'admin'), cards6.map(x => [x.id, x.status, x.step]));
const at6 = await A.ev(() => window._gcLeadSrc2 && window._gcLeadSrc2.atCreate ? window._gcLeadSrc2.atCreate({ id: 'P_TYPED', name: 'Typed now', address: '1 Typed Way 38017' }, 'job', 'test') : null);
ok('6e. a job an Admin makes on this page (LEADSRC2 atCreate) is a GrayCo lead at once — no card (owner rule)', at6 && at6.leadSrcCheck && at6.leadSrcCheck.state === 'confirmed' && at6.leadSrcCheck.ownerRule === true && at6.commissionSource === 'company', at6 && at6.leadSrcCheck);

/* 7. pending money */
const m7 = await A.ev(async ([REV, EXP]) => { const c = window._gcCalcCommission({ pm: 'Demo PM', source: 'self', revenue: REV, expenses: EXP, jobId: 'P_NEW' });
  const q = await window._gcQueueCommissionForJob('P_NEW', { force: true }); const P = window._crm.projects.find(p => p.id === 'P_NEW');
  const pay = window._gcPmJobPay ? window._gcPmJobPay(P) : null;
  const o = window._gcCalcCommission({ pm: 'Demo PM', source: 'self', revenue: REV, expenses: EXP, jobId: 'P_OLD' });
  return { share: c.pmShare, steps: c.steps.map(s => s.label), gated: c.gated, q, paid: !!(JSON.parse(localStorage.getItem('gc_commission_paid') || '{}').P_NEW), pay: pay && { pending: pay.pending, share: pay.shareOf ? pay.shareOf('Demo PM') : null }, old: o.pmShare }; }, [REV, EXP]);
ok('7a. pending: the statement shows "⏳ Lead source pending owner OK" and $0 to pay', m7.share === 0 && m7.gated === true && m7.steps.includes(LC.PENDING_TEXT), m7);
ok('7b. pending: the payroll / check run refuses it (even forced); nothing written to gc_commission_paid', m7.q && m7.q.pending === true && m7.q.ok === false && !m7.paid, m7.q);
ok('7c. pending: PM pay 0', m7.pay && m7.pay.pending === true && m7.pay.share === 0, m7.pay);
ok('7d. the old job (before the check) still works out by hand: own lead $4,500.00', m7.old === OWN, m7.old);
await A.ev(([REV, EXP]) => window._gcShowCommission({ pm: 'Demo PM', source: 'self', revenue: REV, expenses: EXP, jobId: 'P_NEW' }), [REV, EXP]);
await sleep(600); await A.page().screenshot({ path: path.join(SHOTS, 'leadsrc_statement_pending.png') });
const stTxt = await A.ev(() => document.body.innerText.includes('⏳ Lead source pending owner OK'));
ok('7e. the commission statement on screen says "⏳ Lead source pending owner OK"', stTxt);
await A.ev(() => { document.querySelectorAll('div').forEach(d => { if (d.style && d.style.zIndex === '2147483500') d.remove(); }); });

/* 8. the card */
await A.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
const c8 = await H.waitFor(A, () => { const b = document.querySelector('[data-gcls-card="appr_leadsrc_P_NEW"]'), g = document.querySelector('[data-gcls-card="appr_leadsrc_P_GC"]');
  return b && g ? { t: (b.closest('._apCard,._ap2Card,[data-ap],.apx-row') || b).innerText, btn: [...b.querySelectorAll('[data-gcls-do]')].map(x => x.textContent.trim()) } : null; }, null, 40000);
ok('8a. the card: "Confirm lead source: Sample Fresh Reroof — Proposed: Demo PM’s own lead (no match found)" with ✅ GrayCo lead / 👤 Demo PM’s own lead / 🔎 Show matches', c8 && (list().find(x => x.id === 'appr_leadsrc_P_NEW') || {}).title === 'Confirm lead source: Sample Fresh Reroof — Proposed: Demo PM’s own lead (no match found)' && /Sample Fresh Reroof/.test(c8.t) && c8.btn[0] === '✅ GrayCo lead' && c8.btn[1] === '👤 Demo PM’s own lead' && /^🔎 Show matches/.test(c8.btn[2]), c8);
await A.ev(() => { const g = document.querySelector('[data-gcls-card="appr_leadsrc_P_GC"]'); g.scrollIntoView({ block: 'center' }); g.querySelector('[data-gcls-do="matches"]').click(); });
const sm = await H.waitFor(A, () => { const g = document.querySelector('[data-gcls-card="appr_leadsrc_P_GC"] [data-gcls-matches]'); return g && /customer record/.test(g.textContent) && !g.querySelector('[data-lsm-live]') ? g.textContent : null; }, null, 20000);
ok('8b. 🔎 Show matches lists the earlier customer record with its date and what matched', sm && sm.includes(LC.ymd(D30)) && /same phone/.test(sm), sm);
await sleep(300);
await A.page().locator('[data-gcls-card="appr_leadsrc_P_GC"]').evaluate(e => (e.closest('._apCard,._ap2Card,[data-ap],.apx-row') || e).scrollIntoView({ block: 'start' }));
await A.page().screenshot({ path: path.join(SHOTS, 'leadsrc_approval_card.png') });
await A.ev(() => document.querySelector('[data-gcls-card="appr_leadsrc_P_NEW"] [data-gcls-do="self"]').click());
await H.waitFor(A, () => /Saved: own lead/.test((document.querySelector('[data-gcls-card="appr_leadsrc_P_NEW"] [data-gcls-say]') || {}).textContent || ''), null, 20000);
await A.ev(() => document.querySelector('[data-gcls-card="appr_leadsrc_P_GC"] [data-gcls-do="company"]').click());
await H.waitFor(A, () => /Saved: GrayCo lead/.test((document.querySelector('[data-gcls-card="appr_leadsrc_P_GC"] [data-gcls-say]') || {}).textContent || ''), null, 20000);
const m8 = await A.ev(([REV, EXP]) => { const P = window._crm.projects, g = id => P.find(p => p.id === id);
  return { own: window._gcCalcCommission({ pm: 'Demo PM', source: 'gray', revenue: REV, expenses: EXP, jobId: 'P_NEW' }).pmShare, gray: window._gcCalcCommission({ pm: 'Demo PM', source: 'self', revenue: REV, expenses: EXP, jobId: 'P_GC' }).pmShare,
    n: { cs: g('P_NEW').commissionSource, st: g('P_NEW').leadSrcCheck.state, by: g('P_NEW').leadSrcCheck.decided.by, log: g('P_NEW').leadSrcCheck.log.map(x => x.action) }, c: { cs: g('P_GC').commissionSource, st: g('P_GC').leadSrcCheck.state } }; }, [REV, EXP]);
ok('8c. 👤 own lead confirmed → $4,500.00 (by hand), whatever source the caller passes', m8.own === OWN, m8);
ok('8d. ✅ GrayCo lead confirmed → $3,600.00 (by hand)', m8.gray === GRAY, m8);
ok('8e. the decision is on the job (commissionSource, confirmed, by the admin, its log proposed → decided)', m8.n.cs === 'self' && m8.n.st === 'confirmed' && m8.n.by === 'Wesley Johnson' && m8.n.log[0] === 'proposed' && m8.n.log[m8.n.log.length - 1] === 'decided' && m8.c.cs === 'company', m8);
await sleep(800);
const dlog = cget(LC.LOG_KEY) || [];
ok('8f. the server archive has the decided lines (who, old → new, what matched) and the cards are recorded', dlog.filter(x => x.action === 'decided').length === 2 && dlog.some(x => x.job === 'P_GC' && x.to === 'company' && /customer record/.test(x.matched)) && list().filter(x => x.kind === 'lead_source' && x.status === 'recorded' && /^P_(NEW|GC)$/.test(x.jobId)).length === 2, dlog.slice(-4));

/* 9. paid / unpaid commissions */
const r9 = await A.ev(() => window._gcLeadChk.recheck('P_PAID'));
const rc = list().find(x => x.id === r9.card);
const paidJob = await A.ev(() => { const j = window._crm.projects.find(p => p.id === 'P_PAID'); return { cs: j.commissionSource, lc: j.leadSrcCheck || null }; });
ok('9a. 🔎 Re-check only makes a card (the job is unchanged)', r9.ok && rc && rc.meta.recheck === true && rc.status === 'waiting' && paidJob.cs === 'company' && paidJob.lc === null, { r9, paidJob });
const d9 = await A.ev(async ([card]) => { const r = await window._gcLeadChk.decide('P_PAID', 'self', card); return { ok: r.ok, money: r.money, paid: JSON.parse(localStorage.getItem('gc_commission_paid')).P_PAID, chk: JSON.parse(localStorage.getItem('gc_check_queue')).find(c => c.id === 'CHK_PAID') }; }, [rc]);
await sleep(500);
const adjCard = list().find(x => x.kind === 'lead_source_adj');
ok('9b. paid commission untouched ($3,600.00, check still written)', d9.ok && d9.paid.amount === GRAY && d9.paid.source === 'gray' && d9.chk.status === 'written' && d9.chk.amount === GRAY, d9);
ok('9c. an adjustment line +$900.00 waits for the owner (Owner / Admin card, never automatic)', d9.money.action === 'adjust' && d9.money.delta === ADJ && adjCard && adjCard.meta.adj.delta === ADJ && adjCard.status === 'waiting' && AA.excluded(adjCard) === 'leadsrc' && OK4.isAdminOnly(adjCard), { m: d9.money, adjCard });
const a9 = await A.ev(async ([card]) => { const r = await window._gcLeadChk.adjust(card, true); const q = JSON.parse(localStorage.getItem('gc_check_queue')); return { ok: r.ok, chk: r.check, n: q.filter(c => c.jobId === 'P_PAID').length, adj: JSON.parse(localStorage.getItem('gc_commission_adjustments') || '[]') }; }, [adjCard]);
ok('9d. Add adjustment line → a commission check for exactly $900.00; the paid check is still there', a9.ok && a9.chk && a9.chk.amount === ADJ && a9.chk.status === 'entered' && a9.n === 2 && a9.adj.length === 1 && a9.adj[0].delta === ADJ, a9);
const r9u = await A.ev(() => window._gcLeadChk.recheck('P_UNPAID'));
const rcu = list().find(x => x.id === r9u.card);
const u9 = await A.ev(async ([card, REV, EXP]) => { const r = await window._gcLeadChk.decide('P_UNPAID', 'self', card); return { money: r.money, paid: JSON.parse(localStorage.getItem('gc_commission_paid')).P_UNPAID || null, chk: JSON.parse(localStorage.getItem('gc_check_queue')).find(c => c.id === 'CHK_UNPAID') || null,
  arch: JSON.parse(localStorage.getItem('gc_commission_recalc_archive') || '[]'), now: window._gcCalcCommission({ pm: 'Demo PM', source: 'gray', revenue: REV, expenses: EXP, jobId: 'P_UNPAID' }).pmShare }; }, [rcu, REV, EXP]);
ok('9e. unpaid commission is worked out again: the waiting check and old working archived (never purged), the job now pays $4,500.00', u9.money.action === 'recalc' && u9.money.from === GRAY && u9.money.to === OWN && !u9.chk && (u9.paid === null || u9.paid.amount === OWN) && u9.arch.length === 1 && u9.arch[0].entry.amount === GRAY && u9.arch[0].checks[0].id === 'CHK_UNPAID' && u9.now === OWN, u9);

/* 11. owner rule on the page: an Admin's own-lead credit → GrayCo, no card, no commission effect */
await A.ev(() => window._gcLeadChk.ownerSweep());
const o11 = await A.ev(() => { const j = window._crm.projects.find(p => p.id === 'P_OWNER'); return { cs: j.commissionSource, lo: j.leadOwner, lc: j.leadSrcCheck && { st: j.leadSrcCheck.state, src: j.leadSrcCheck.decided && j.leadSrcCheck.decided.source, owner: j.leadSrcCheck.ownerRule }, paid: Object.keys(JSON.parse(localStorage.getItem('gc_commission_paid') || '{}')).sort().join() }; });
await sleep(500);
ok('11a. an Admin\'s "own lead" (Owner / Admin role) is mapped to GrayCo, logged, with no card and no commission change', o11.cs === 'company' && o11.lc && o11.lc.src === 'company' && o11.lc.owner === true && !list().some(x => x.pid === 'P_OWNER') && (cget(LC.LOG_KEY) || []).some(x => x.job === 'P_OWNER' && x.action === 'owner') && !/P_OWNER/.test(o11.paid), o11);
const own11 = await A.ev(() => window._gcLeadChk.decide('P_OWNER', 'self', { meta: { recheck: true, proposed: 'self', owner: 'Wesley Johnson', pmName: 'Wesley Johnson' } }));
const cs11 = await A.ev(() => window._crm.projects.find(p => p.id === 'P_OWNER').commissionSource);
ok('11b. an own-lead credit can never go to an Owner / Admin (refused, the job stays GrayCo)', own11 && own11.ok === false && /Owner \/ Admin/.test(own11.error) && cs11 === 'company', { own11, cs11 });

/* 12. 📊 Lead scoreboard → 📋 Leads given to PMs (Owner / Admin) */
await A.ev(() => { window._gcLeadScore.open({ days: 90 }); });
const g12 = await H.waitFor(A, () => { const b = document.querySelector('#gc-lsc-ov [data-lsg-box]'); if (!b || !b.querySelector('[data-lsg-rows]')) return null;
  const rows = [...b.querySelectorAll('[data-lsg-row]')].map(r => [r.getAttribute('data-lsg-row')].concat([...r.cells].map(c => c.textContent.trim())));
  const tot = [...b.querySelectorAll('[data-lsg-pmrow]')].map(r => [...r.cells].map(c => c.textContent.trim())); return { rows, tot, head: [...b.querySelectorAll('[data-lsg-rows] th')].map(x => x.textContent) }; }, null, 60000);
const rA = g12 && g12.rows.find(r => r[0] === 'LG_A'), rB = g12 && g12.rows.find(r => r[0] === 'LG_B'), tPM = g12 && g12.tot.find(r => r[0] === 'Demo PM');
ok('12a. "📋 Leads given to PMs": one row per lead (date given, PM, GrayCo / own, stage, days since last touch, value once signed, source for the admin)', g12 && g12.rows.length === 4 && rA && rA[3] === 'Demo PM' && rA[4] === 'GrayCo lead' && rA[5] === 'Lead' && /⚠ 19 d/.test(rA[6]) && rA[8] === 'Plan room' && rB && rB[5] === 'Signed' && rB[7] === '$25,000' && g12.head.includes('Source'), g12);
ok('12b. per-PM totals: Demo PM given 3 · contacted 3 · appointment 2 · signed 1 · close 100% · ⚠ 1', tPM && tPM[1] === '3' && tPM[2] === '3' && tPM[3] === '2' && tPM[4] === '1' && tPM[5] === '100%' && /⚠ 1/.test(tPM[7]), g12 && g12.tot);
await A.page().locator('#gc-lsc-ov [data-lsg-box]').scrollIntoViewIfNeeded();
await A.page().screenshot({ path: path.join(SHOTS, 'leadsrc_leads_given_to_pms.png') });
await A.ev(() => { const b = document.querySelector('#gc-lsc-ov [data-lsg-box]'); const sel = b.querySelector('[data-lsg-pm]'); sel.value = 'Demo Estimator'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
const f12 = await A.ev(() => [...document.querySelectorAll('#gc-lsc-ov [data-lsg-row]')].map(r => r.getAttribute('data-lsg-row')));
await A.ev(([d]) => { const b = document.querySelector('#gc-lsc-ov [data-lsg-box]'); const sel = b.querySelector('[data-lsg-pm]'); sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); const f = b.querySelector('[data-lsg-from]'); f.value = d; f.dispatchEvent(new Event('change', { bubbles: true })); }, [iso(NOW - 2 * DAY).slice(0, 10)]);
const f12b = await A.ev(() => [...document.querySelectorAll('#gc-lsc-ov [data-lsg-row]')].map(r => r.getAttribute('data-lsg-row')));
ok('12c. filter by PM (Demo Estimator → the lost lead) and by date (last 2 days → the appointment)', f12.join() === 'LG_E' && f12b.join() === 'LG_C', { f12, f12b });
await A.ev(() => window._gcLeadScore.close());

/* 13. patch LEADSRC-AUTO — the page */
{
  const w = await H.waitFor(A, () => { const P = window._crm.projects, g = id => P.find(p => p.id === id) || {}; const a = g('P_WEB').leadSrcCheck, b = g('P_WAIT').leadSrcCheck, c = g('P_PMWEB').leadSrcCheck;
    return a && a.state === 'confirmed' && b && b.state === 'confirmed' && c && c.cardId ? { a, b, c, cs: g('P_WEB').commissionSource } : null; }, null, 60000);
  const cWeb = list().filter(x => x.jobId === 'P_WEB'), cWait = list().find(x => x.id === 'appr_leadsrc_P_WAIT'), cPm = list().find(x => x.jobId === 'P_PMWEB');
  ok('13i. a new website job no one on the team made: GrayCo lead at once (auto: company channel website form), no card on ✅ Approvals', w && w.a.decided.by === 'auto: company channel website form' && w.a.auto && w.cs === 'company' && cWeb.length === 0, { w: w && w.a, cWeb });
  ok('13j. a card already waiting that meets the rule is closed as auto (normal card door), the job decided "auto: company channel company phone"', w && w.b.decided.by === 'auto: company channel company phone' && cWait && cWait.status === 'recorded' && cWait.decision.auto === true, { b: w && w.b, cWait });
  ok('13k. a website job a PM typed in is still asked, and the card says why', w && w.c.state === 'pending' && cPm && cPm.status === 'waiting' && /Demo PM \(a team member\) made or entered it by hand/.test(cPm.meta.ask), { c: w && w.c, cPm });
  const m13 = await A.ev(async ([REV, EXP]) => { const c = window._gcCalcCommission({ pm: 'Demo PM', source: 'self', revenue: REV, expenses: EXP, jobId: 'P_WEB' }); return { share: c.pmShare, gated: !!c.gated, pend: window._gcLeadChk.pending(window._crm.projects.find(p => p.id === 'P_WEB')), st: window._gcLeadChk.statusText(window._crm.projects.find(p => p.id === 'P_WEB')).t }; }, [REV, EXP]);
  ok('13l. its money counts right away: GrayCo lead $3,600.00 (by hand), not pending; the job line says "automatic"', m13.share === GRAY && !m13.gated && m13.pend === false && /GrayCo lead — automatic: came in via website form/.test(m13.st), m13);
  await A.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
  const ask = await H.waitFor(A, () => { const b = document.querySelector('[data-gcls-card="appr_leadsrc_P_PMWEB"] [data-gcls-ask]'); return b ? b.textContent : null; }, null, 30000);
  ok('13m. the asked card on screen: "Asked because Demo PM (a team member) made or entered it by hand."', ask && /Asked because Demo PM \(a team member\) made or entered it by hand/.test(ask), ask);
  await A.page().locator('[data-gcls-card="appr_leadsrc_P_PMWEB"]').evaluate(e => (e.closest('._apCard,._ap2Card,[data-ap],.apx-row') || e).scrollIntoView({ block: 'start' }));
  await sleep(300); await A.page().screenshot({ path: path.join(SHOTS, 'desktop_asked_card.png') });
  const dz = await A.ev(() => { const b = document.querySelector('[data-gcls-card="appr_leadsrc_P_WAIT"]'); return b ? (b.querySelector('[data-gcls-auto]') || {}).textContent || b.textContent : 'not on the list'; });
  ok('13n. the cleared card shows "✓ GrayCo lead — auto: company channel company phone" (or has left the waiting list)', /auto: company channel company phone|not on the list/.test(dz), dz);
  await A.ev(() => window._gcLeadChk.openChange('P_WEB'));
  await sleep(400); await A.page().screenshot({ path: path.join(SHOTS, 'desktop_change_source.png') });
  const ch = await A.ev(() => { const o = document.getElementById('gcls-chg'); o.querySelector('[data-c-note]').value = 'Demo PM brought this customer in'; o.querySelector('[data-c="self"]').click(); return o.textContent.slice(0, 300); });
  const cs = await H.waitFor(A, () => { const s = document.querySelector('#gcls-chg [data-c-say]'); return s && /Saved: own lead/.test(s.textContent) ? s.textContent : null; }, null, 20000);
  await sleep(800);
  const o13 = await A.ev(([REV, EXP]) => { const j = window._crm.projects.find(p => p.id === 'P_WEB'); return { cs: j.commissionSource, owner: j.leadOwner, by: j.leadSrcCheck.decided.by, note: j.leadSrcCheck.decided.note, log: j.leadSrcCheck.log.map(x => x.by + ':' + x.action),
    share: window._gcCalcCommission({ pm: 'Demo PM', source: 'gray', revenue: REV, expenses: EXP, jobId: 'P_WEB' }).pmShare }; }, [REV, EXP]);
  const lg13 = (cget(LC.LOG_KEY) || []).filter(x => x.job === 'P_WEB').map(x => x.action);
  ok('13o. ✏️ Change source (Owner / Admin): own lead → $4,500.00 (by hand), logged on the job and in the archive (auto, then one override line)', cs && o13.cs === 'self' && o13.owner === 'Demo PM' && o13.by === 'Wesley Johnson' && /^Change source: Demo PM brought/.test(o13.note) && o13.share === OWN && lg13.join() === 'auto,override', { ch, o13, lg13 });
  await A.page().screenshot({ path: path.join(SHOTS, 'desktop_change_source_saved.png') });
  await A.ev(() => { const o = document.getElementById('gcls-chg'); if (o) o.remove(); });
  /* phone (390 wide) */
  const B = await H.computer(ADMIN, { build: BUILD, mobile: true, dsf: 2 });
  await H.signIn(B, ADMIN, 20000);
  await H.waitFor(B, () => !!(window._gcLeadChk && document.readyState === 'complete'), null, 120000); await sleep(3000);
  await B.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
  const pc = await H.waitFor(B, () => document.querySelector('[data-gcls-card="appr_leadsrc_P_PMWEB"]') ? true : null, null, 40000);
  if (pc) { await B.page().locator('[data-gcls-card="appr_leadsrc_P_PMWEB"]').evaluate(e => (e.closest('._apCard,._ap2Card,[data-ap],.apx-row') || e).scrollIntoView({ block: 'start' })); await sleep(300); }
  await B.page().screenshot({ path: path.join(SHOTS, 'phone_asked_card.png') });
  await B.ev(() => window._gcLeadChk.openChange('P_WAIT')); await sleep(400);
  await B.page().screenshot({ path: path.join(SHOTS, 'phone_change_source.png') });
  const wide = await B.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok('13p. phone: the asked card and ✏️ Change source fit 390 wide; no pop-ups, no page errors', !!pc && wide && B.dialogs.length === 0 && errsOf(B).length === 0, { pc, wide, d: B.dialogs, e: errsOf(B).slice(0, 5) });
  await B.close();
}

/* 10. the switch on the page: the Owner / Admin's panel has it */
const p10 = await A.ev(() => { const p = window._gcLeadChk.open(); return { toggle: !!p.querySelector('[data-a="toggle"]'), txt: p.textContent }; });
ok('10a. the panel shows "Lead-source check is ON" with the Owner / Admin\'s toggle', p10.toggle && /Lead-source check is ON/.test(p10.txt), p10);
ok('10b. no pop-ups (alert / confirm), no page errors', A.dialogs.length === 0 && errsOf(A).length === 0, { d: A.dialogs, e: errsOf(A).slice(0, 5) });
await A.close();
const f = R.filter(x => !x).length; console.log((f ? 'FAILED ' : 'ALL PASS ') + (R.length - f) + '/' + R.length + '  shots: ' + SHOTS);
process.exit(f ? 1 : 0);
