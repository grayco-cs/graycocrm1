/* patch BIDPDF2 — node tools/tests/test_BIDPDF2.mjs [build dir]   (made-up subs, jobs and staff; an in-memory Supabase; nothing leaves this
   computer; then — when playwright is there — the built bid site in Chromium against the real subportal.js, and the CRM's ✅ Approvals
   card in the offline CRM harness against the real portal.js; SHOTS=<dir> → screenshots)
   Owner 12/10: "Let them submit PDFs of the bid, requirement. If they don't, then put approval for the bid to the estimator, then it can be
   included or not."
   · a bid with a PDF flows as before (counted in the leveling, its PDF on the staff bid row)
   · a bid with no PDF → pending_review "Needs estimator OK": not in the leveling / comparison / award / the subs' ranking; a ✅ Approvals card
     (kind bid_review, nothing sent) + To-Do for the job's estimator (never an Owner / Admin by role; nobody → the office)
   · ✅ Include → counted like a normal bid; ✖ Don't include → archived as excluded (kept, never purged), optional reason
   · the sub's page: "Under review" / "Included" / "Not included"; no e-mail, no text to the sub
   · the automatic approvals (Feb 1 2027) never send this kind by itself
   patch BIDPDF3 (owner 12/10 follow-up: "If they put their PDF in they don't have to type in the prices, exclusions etc. It's only required
   if no PDF."): a PDF bid with every box empty goes and counts; no PDF → Bid Amount, Scope Included, Exclusions required (inline, no popup);
   no PDF + filled → the review; a PDF bid with no amount: "📎 See PDF" + ✎ Enter amount (estimator / office / admin) in 📊 All bids,
   after the priced bids, 🏆 Award still works */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import os from 'os'; import { fileURLToPath, pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const FN = path.join(ROOT, 'netlify/functions');
const SCR = (process.env.TMPDIR || '/tmp') /* MISSING FILE: old scratch dir gone; output goes to the temp dir */;
const SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're-test' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'PORTAL_AUTO_EMAIL', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
async function t(name, fn){ try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e && e.message ? e.message.slice(0, 900) : e); } }
const yes = (c, m) => { if (!c) throw new Error(m || 'expected true'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); };
const now = new Date().toISOString(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/* the CRM harness (its in-memory gc_kv is shared with the functions here, so the CRM page sees what they wrote) — optional */
let HN = null; try { HN = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href); } catch (e) { HN = null; }
const LOCALKV = new Map();
const kvMap = HN ? HN.cloud : LOCALKV;
let KVAT = 0;
const kvPut = (k, v) => kvMap.set(k, { key: k, value: v, updated_at: new Date(Date.now() + (++KVAT)).toISOString() });
const kvList = k => { const r = kvMap.get(k), v = r && r.value; return typeof v === 'string' ? JSON.parse(v || '[]') : (v || []); };

/* ── made-up GrayCo people: roles decide, never names. The estimator is the harness's estimator account. ── */
const WES = 'wjohnson@grayco-cs.com', EST = 'sbiffle@grayco-cs.com', PM = 'pm@grayco-cs.com', OFF = 'office@grayco-cs.com';
const USERS = [{ id: 'U_w', name: 'Wesley Johnson', email: WES, role: 'Admin', payType: 'owner', active: true },
  { id: 'U_n', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'U_est', name: 'Demo Estimator', email: EST, role: 'Estimator', phone: '901-555-0103', active: true },
  { id: 'U_pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'U_off', name: 'Office Demo', email: OFF, role: 'Office', active: true }];
const PROJECTS = [{ id: 'P1', name: 'Sample Clinic', pm: 'Demo PM', estimator: 'Demo Estimator', status: 'Estimating' }, { id: 'P3', name: 'Sample Owner-Estimated', pm: 'Demo PM', estimator: 'Wesley Johnson' }];
kvPut('users', USERS); kvPut('projects', PROJECTS); kvPut('leads', []); kvPut('gc_office_tasks', '[]'); kvPut('gc_job_messages', '[]'); kvPut('gc_approval_queue', '[]'); kvPut('gc_automation_pause', { on: false });
const STAFF = [{ email: WES, name: 'Wesley Johnson', role: 'admin', active: true }, { email: 'ngray@grayco-cs.com', name: 'Nick Gray', role: 'admin', active: true },
  { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: OFF, name: 'Office Demo', role: 'office', active: true }];
const SP = new Map(), MAIL = [], EXT = [];
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0), clone(){ return this; }, headers: { get: () => null } });
const dec = v => decodeURIComponent(String(v || ''));
function rowsFor(q){
  let rows = [...SP.values()];
  for (const [k, v] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dec(v.slice(3)));
    else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); } }
  return rows.sort((a, b) => a.key < b.key ? -1 : 1);
}
async function sbFetch(url, init){
  init = init || {}; const u = new URL(String(url)), q = u.searchParams, m = (init.method || 'GET').toUpperCase();
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { JSON.parse(init.body).forEach(r => SP.set(r.key, Object.assign({}, SP.get(r.key) || {}, JSON.parse(JSON.stringify(r))))); return res(201, []); }
    const rows = rowsFor(q); if (m === 'DELETE') { rows.forEach(r => SP.delete(r.key)); return res(204, ''); }
    return res(200, rows);
  }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => kvPut(r.key, r.value)); return res(201, []); }
    if (m === 'PATCH') { const k = dec((q.get('key') || '').replace(/^eq\./, '')); const b = JSON.parse(init.body); kvPut(k, b.value); return res(200, [{ key: k }]); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? dec(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dec(k.replace(/^eq\./, ''))];
    return res(200, keys.filter(x => kvMap.has(x)).map(x => ({ key: x, value: kvMap.get(x).value, updated_at: kvMap.get(x).updated_at })));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, STAFF);
  if (u.pathname === '/auth/v1/user') { const a = String((init.headers || {}).Authorization || (init.headers || {}).authorization || '').replace(/^Bearer\s+/i, ''); return TOK[a] ? res(200, { id: ACC[TOK[a]].id, email: TOK[a] }) : res(401, {}); }
  if (u.pathname.startsWith('/storage/v1/object/sign/') && m === 'POST') { let b = {}; try { b = JSON.parse(init.body || '{}'); } catch (e) {} if (Array.isArray(b.paths)) return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/bids/' + p + '?token=t' }))); }   /* patch BIDPDF3: a batch sign */
  if (u.pathname.startsWith('/storage/v1/')) return res(200, { url: '/object/upload/sign/x?token=t', signedURL: '/object/sign/x?token=t' });
  return res(200, []);
}
global.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host === 'sb.test') return sbFetch(url, init);
  EXT.push(u.host); return res(404, {});
};
const TOK = {}, ACC = { 'sam@sampledrywall.test': { pw: 'Sub-Pass-123', id: 'auth-s' }, 'pat@samplepaint.test': { pw: 'Sub-Pass-456', id: 'auth-p' } };
const SPM = require(path.join(FN, 'subportal.js')), HUB = SPM._hub, BRV = require(path.join(FN, '_lib/bidreview.js'));
const BH = require(path.join(FN, 'bid-hub.js'))._test, PORTAL = require(path.join(FN, 'portal.js'))._core, AA = require(path.join(FN, '_lib/autoappr.js'));
const put = (c, d, extra) => SP.set(c + '/' + d.id, Object.assign({ key: c + '/' + d.id, collection: c, id: d.id, job_id: c === 'jobs' || c === 'plans' ? d.id : (d.jobId || null), user_id: d.userId || null, email: d.email || null, data: d, updated_at: now }, extra || {}));
const row = k => SP.get(k) && SP.get(k).data;
const BOSS = /Wesley Johnson|wjohnson@|Nick Gray|ngray@/;

/* made-up subs (papers on file) and one open bid job: Demo Estimator is its estimator, an admin posted it */
const SUB = { id: 'u_sam', role: 'sub', approved: true, email: 'sam@sampledrywall.test', name: 'Sam Sample', company: 'Sample Drywall LLC', phone: '901-555-0141', trades: ['Drywall'], profileDone: true, serviceArea: 'Memphis' };
const SUB2 = { id: 'u_pat', role: 'sub', approved: true, email: 'pat@samplepaint.test', name: 'Pat Sample', company: 'Sample Paint Co', phone: '901-555-0142', trades: ['Drywall'], profileDone: true, serviceArea: 'Memphis' };
[SUB, SUB2].forEach(u => { put('users', u, { user_id: u.id, email: u.email });
  put('subdocs', { id: u.id, items: [{ id: 'd1', type: 'w9', fileRef: 'u/' + u.id + '/w9.pdf' }, { id: 'd2', type: 'insurance_general', expirationDate: day(200), fileRef: 'u/' + u.id + '/gl.pdf' }, { id: 'd3', type: 'insurance_workers_comp', expirationDate: day(150), fileRef: 'u/' + u.id + '/wc.pdf' }] }, { user_id: u.id }); });
put('users', { id: 'st_wowner', role: 'admin', email: WES, name: 'Wesley Johnson' }, { email: WES });
put('users', { id: 'st_est', role: 'admin', email: EST, name: 'Demo Estimator' }, { email: EST });
const JOB = { id: 'j_clinic', title: 'Sample Clinic Remodel', address: '100 Sample Pkwy', status: 'open', visibility: 'public', draft: false, bidDueDate: day(9), postedAt: now, createdAt: now, tradesSought: 'Drywall',
  pmEmail: WES, pmName: 'Wesley Johnson', estimatorId: 'st_est', postedBy: WES, crmProjectId: 'P1', contacts: { estName: 'Demo Estimator', estPhone: '901-555-0103', estEmail: EST } };
put('jobs', JOB); put('plans', { id: 'j_clinic', items: [] });
/* the estimator IS an admin → the office */
put('jobs', { id: 'j_adminest', title: 'Sample Admin-Estimated Job', status: 'open', visibility: 'public', draft: false, bidDueDate: day(8), postedAt: now, tradesSought: 'Drywall', estimatorEmail: WES, postedBy: WES, contacts: { estName: 'Wesley Johnson', estEmail: WES } });
put('plans', { id: 'j_adminest', items: [] });
put('jobs', Object.assign({}, JOB, { id: 'j_lev', title: 'Sample Leveling Job' })); put('plans', { id: 'j_lev', items: [] });   /* patch BIDPDF3 */
const whoSub = u => ({ email: u.email, isAdmin: false, isSub: true, approved: true, profile: u });
const pdf = (u, n) => ({ id: 'a_' + n, name: n + '.pdf', size: 1200, type: 'application/pdf', fileRef: 'u/' + u.id + '/' + n + '.pdf' });
const bid = (u, id, amount, docs, jobId) => ({ id, jobId: jobId || 'j_clinic', userId: u.id, amount, scope: 'Hang and finish 2nd floor', inclusions: 'Board, tape, mud', exclusions: 'Paint', notes: '', docs: docs || [], submittedAt: now });
const save = (u, b) => HUB.saveCollection(whoSub(u), 'bids', [b], [], {});
const card = id => kvList('gc_approval_queue').find(x => x.id === id);
const todo = id => kvList('gc_office_tasks').find(x => x.id === id);
const subLoad = async (email, pw) => {
  const tok = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[tok] = email;
  const r = await SPM.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.grayco-cs.com', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.1.1.' + Math.floor(Math.random() * 200) }, body: JSON.stringify({ action: 'load', keys: ['bids'] }) });
  return JSON.parse(r.body);
};
const ESTWHO = { email: EST, name: 'Demo Estimator', admin: false, estimator: true, office: false, canInvite: true, canPublic: true };

console.log('BIDPDF2 — the rule (_lib/bidreview.js)');
await t('a PDF = type application/pdf or a .pdf name; onSave: no PDF → pending_review, a PDF → none, an included bid stays included', async () => {
  eq([BRV.hasPdf([{ name: 'a.PDF' }]), BRV.hasPdf([{ type: 'application/pdf', name: 'x' }]), BRV.hasPdf([{ name: 'photo.jpg', type: 'image/jpeg' }]), BRV.hasPdf([])], [true, true, false, false]);
  const b1 = { id: 'x', docs: [] }; eq(BRV.onSave(null, b1, now), { queue: true }); eq(b1.pdfReview.state, 'pending_review');
  const b2 = Object.assign({}, b1, { docs: [{ name: 'bid.pdf' }] }); const r2 = BRV.onSave(b1, b2, now); yes(r2.close === true && !b2.pdfReview, JSON.stringify(b2));
  const inc = { id: 'y', docs: [], pdfReview: { state: 'included' } }, b3 = Object.assign({}, inc); eq(BRV.onSave(inc, b3, now), {}); eq(b3.pdfReview.state, 'included');
  eq([BRV.held({ pdfReview: { state: 'pending_review' } }), BRV.held({ pdfReview: { state: 'not_included' } }), BRV.held({ pdfReview: { state: 'included' } }), BRV.held({})], [true, true, false, false]);
});
await t('automatic approvals (from Feb 1 2027) never send a bid_review card by itself — server rule, page copy, and a second lock in onApproved', async () => {
  const x = { id: 'q', kind: 'bid_review', status: 'waiting', createdAt: '2027-03-02T15:00:00Z' };
  eq(AA.excluded(x, {}), 'estimator'); eq(AA.dueAt(x, {}), 0); eq(AA.isDue(x, {}, Date.parse('2027-03-10T15:00:00Z')), false);
  const r = await BRV.onApproved({ kind: 'bid_review', autoApproved: { at: now }, meta: { bidId: 'nope' } }); yes(r.ok === false && /never approved by itself/.test(r.error), JSON.stringify(r));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); yes(/if \(k === 'bid_review'\) return 'estimator';/.test(html) && /estimator: 'a bid with no PDF — the estimator decides'/.test(html), 'the page\'s _gcAutoAp copy has it too');
});

console.log('BIDPDF2 — a bid WITH a PDF (as today)');
await t('saved, no review, counted in the leveling (bid-hub ?subbids) with its PDF on the row; no ✅ Approvals card', async () => {
  MAIL.length = 0;
  await save(SUB2, bid(SUB2, 'b_pdf', 9800, [pdf(SUB2, 'paint-bid')]));
  const d = row('bids/b_pdf'); yes(d && !d.pdfReview, JSON.stringify(d && d.pdfReview));
  const l = await BH.subBids('j_clinic'); const r = l.find(x => x.id === 'b_pdf');
  yes(r && r.amount === 9800 && r.hasPdf === true && r.files.some(f => f.name === 'paint-bid.pdf'), JSON.stringify(r).slice(0, 300));
  eq((await BH.heldBids('j_clinic')).length, 0); yes(!kvList('gc_approval_queue').some(x => x.meta && x.meta.bidId === 'b_pdf'), 'no card');
});

console.log('BIDPDF3 — the boxes are only required with no PDF');
const blank = (u, id, docs, jobId) => ({ id, jobId: jobId || 'j_lev', userId: u.id, amount: '', scope: '', inclusions: '', exclusions: '', notes: '', docs: docs || [], submittedAt: now });
await t('the rule: a PDF → nothing required; no PDF → Bid Amount, Scope Included and Exclusions (Inclusions never was); 0 / blank is "no amount"', async () => {
  eq(BRV.needs({ docs: [{ name: 'b.pdf' }] }), []); eq(BRV.needs({ docs: [] }), ['amount', 'scope', 'exclusions']);
  eq(BRV.needs({ docs: [], amount: 5, scope: 'x', exclusions: 'y' }), []); eq(BRV.needs({ docs: [], amount: 0, scope: 'x', exclusions: 'y' }), ['amount']);
  eq(BRV.needSay(['amount', 'scope', 'exclusions']), 'No PDF attached — fill in Bid Amount, Scope Included and Exclusions (or attach your bid PDF).');
  eq([BRV.amountIn(''), BRV.amountIn('0'), BRV.amountIn('$48,250.50'), BRV.amountIn(-3)], [null, null, 48250.5, null]);
});
await t('a PDF with every box empty → accepted, a normal bid (no review), counted with amount null — never 0, never read from the PDF', async () => {
  MAIL.length = 0;
  await save(SUB, blank(SUB, 'b_lev_pdf', [pdf(SUB, 'lev-bid')]));
  const d = row('bids/b_lev_pdf'); yes(d && d.amount === null && !d.pdfReview, JSON.stringify(d).slice(0, 300));
  yes(!kvList('gc_approval_queue').some(x => x.meta && x.meta.bidId === 'b_lev_pdf'), 'no card');
  const l = await BH.subBids('j_lev'); const r = l.find(x => x.id === 'b_lev_pdf'); yes(r && r.amount === null && r.hasPdf, JSON.stringify(r).slice(0, 300));
  eq((await BH.heldBids('j_lev')).length, 0);
  const nb = MAIL.find(m => /New bid/.test(m.subject || '')); yes(!nb || (/amount is in their PDF/.test(nb.html) && !/\$0\.00/.test(nb.html)), nb && nb.html.slice(0, 400));
});
await t('no PDF with the boxes empty → refused (400) with the words, nothing saved, no card; one box at a time names only what is missing', async () => {
  let e = null; try { await save(SUB2, blank(SUB2, 'b_lev_none', [])); } catch (x) { e = x; }
  yes(e && (e.status === 400 || e.statusCode === 400) && e.message === 'No PDF attached — fill in Bid Amount, Scope Included and Exclusions (or attach your bid PDF).', e && e.message);
  yes(!row('bids/b_lev_none'), 'not saved'); yes(!kvList('gc_approval_queue').some(x => x.meta && x.meta.bidId === 'b_lev_none'), 'no card');
  e = null; try { await save(SUB2, Object.assign(blank(SUB2, 'b_lev_none', []), { amount: 4100, scope: 'Tape and finish' })); } catch (x) { e = x; }
  yes(e && /fill in Exclusions \(or attach/.test(e.message), e && e.message);
});
await t('no PDF with Bid Amount, Scope and Exclusions filled → saved and sent to the estimator\'s review (as built)', async () => {
  await save(SUB2, Object.assign(blank(SUB2, 'b_lev_none', []), { amount: 4100, scope: 'Tape and finish', exclusions: 'Paint' }));
  eq(row('bids/b_lev_none').pdfReview.state, 'pending_review'); yes(kvList('gc_approval_queue').some(x => x.kind === 'bid_review' && x.meta.bidId === 'b_lev_none'), 'card');
  await BH.bidReview(ESTWHO, { jobId: 'j_lev', id: 'b_lev_none', include: true });   /* counted from here on: 4100 is the priced bid in the leveling */
});
await t('leveling: the no-amount PDF bid sorts after the priced bids (never the low bid; the sub ranking too); 🏆 Award still works on it', async () => {
  const l = (await BH.subBids('j_lev')).map(x => [x.id, x.amount]); eq(l, [['b_lev_none', 4100], ['b_lev_pdf', null]]);
  put('jobs', Object.assign({}, row('jobs/j_lev'), { bidResultsSharing: 'full' }));
  const me = (await subLoad(SUB.email)).data.bids.find(x => x.id === 'b_lev_pdf'); eq([me._rank, me._total, me._amounts.map(a => a.amount)], [2, 2, [4100, null]]);
  put('jobs', Object.assign({}, row('jobs/j_lev'), { bidResultsSharing: 'private' }));
  const a = await BH.award({ email: EST, name: 'Demo Estimator', estimator: true /* STALE (SUBREVIEW canAward: admin / estimator / the job's PM) */, canPublic: true, admin: false }, { jobId: 'j_lev', id: 'b_lev_pdf', source: 'site', on: true, mail: false });
  yes(a && !a.code, JSON.stringify(a).slice(0, 300)); yes((await BH.subBids('j_lev')).find(x => x.id === 'b_lev_pdf').awarded, 'awarded');
  await BH.award({ email: EST, name: 'Demo Estimator', estimator: true /* STALE (SUBREVIEW canAward: admin / estimator / the job's PM) */, canPublic: true }, { jobId: 'j_lev', id: 'b_lev_pdf', source: 'site', on: false, mail: false });
});
await t('✎ Enter amount: by role (a PM 403); numbers only; logged; the sub\'s own typed amount is never overwritten; the sub does not see it as theirs', async () => {
  const pmr = await BH.bidAmount({ email: PM, name: 'Demo PM', admin: false, estimator: false, office: false }, { jobId: 'j_lev', id: 'b_lev_pdf', amount: '3,000' }); eq(pmr.code, 403);
  eq((await BH.bidAmount(ESTWHO, { jobId: 'j_lev', id: 'b_lev_pdf', amount: 'abc' })).code, 400);
  const r = await BH.bidAmount(ESTWHO, { jobId: 'j_lev', id: 'b_lev_pdf', amount: '3,950' }); yes(r.ok && r.amount === 3950, JSON.stringify(r));
  const d = row('bids/b_lev_pdf'); yes(d.amount === 3950 && d.amountStaff.by === EST && d.amountLog.length === 1 && d.amountLog[0].from === null, JSON.stringify(d.amountLog));
  const l = await BH.subBids('j_lev'); eq(l.map(x => [x.id, x.amount, x.amountBy || '']), [['b_lev_pdf', 3950, 'Demo Estimator'], ['b_lev_none', 4100, '']]);
  eq((await BH.bidAmount(ESTWHO, { jobId: 'j_lev', id: 'b_lev_none', amount: '1' })).code, 409, 'a no-PDF bid keeps the sub\'s number');
  const mine = (await subLoad(SUB.email)).data.bids.find(x => x.id === 'b_lev_pdf'); yes(mine.amount === null && !mine.amountStaff && !mine.amountLog, JSON.stringify(mine).slice(0, 300));
  await save(SUB, blank(SUB, 'b_lev_pdf', [pdf(SUB, 'lev-bid')])); eq(row('bids/b_lev_pdf').amount, 3950, 'the sub re-saving blank keeps GrayCo\'s amount');
  await save(SUB, Object.assign(blank(SUB, 'b_lev_pdf', [pdf(SUB, 'lev-bid')]), { amount: '3,800' })); const d2 = row('bids/b_lev_pdf');
  yes(d2.amount === 3800 && !d2.amountStaff && d2.amountLog.length === 1, 'their own number wins: ' + JSON.stringify([d2.amount, d2.amountStaff]));
  await save(SUB, blank(SUB, 'b_lev_pdf', [pdf(SUB, 'lev-bid')])); eq(row('bids/b_lev_pdf').amount, null, 'back to "no amount" for the UI part');
});

console.log('BIDPDF2 — a bid with NO PDF');
let CARDID = '';
await t('pending_review; a ✅ Approvals card (bid_review, channel crm, step pm) for the job\'s estimator; a To-Do; never an admin; no e-mail', async () => {
  MAIL.length = 0; EXT.length = 0;
  await save(SUB, bid(SUB, 'b_nopdf', 8700, [{ id: 'a_ph', name: 'site.jpg', type: 'image/jpeg', size: 100, fileRef: 'u/u_sam/site.jpg' }]));
  const d = row('bids/b_nopdf'); eq(d.pdfReview.state, 'pending_review');
  const c = kvList('gc_approval_queue').find(x => x.kind === 'bid_review' && x.meta.bidId === 'b_nopdf'); yes(c, 'card'); CARDID = c.id;
  eq([c.status, c.step, c.steps, c.channel, c.pmEmail, c.pm, c.to], ['waiting', 'pm', ['pm'], 'crm', EST, 'Demo Estimator', '']);
  yes(!BOSS.test(JSON.stringify(c)), 'no admin on the card'); yes(/Sample Drywall LLC/.test(c.title) && /8,700/.test(c.title), c.title);
  const td = todo(c.id); yes(td && td.assignees.join() === EST && !td.done && td.prio === 'high', JSON.stringify(td));
  eq([d.pdfReview.toEmail, d.pdfReview.toRole, d.pdfReview.apprId], [EST, 'estimator', c.id]);
  yes(!MAIL.some(m => [].concat(m.to).some(a => /sampledrywall/.test(a))), 'no e-mail to the sub: ' + JSON.stringify(MAIL.map(m => m.to)));
  yes(!EXT.some(h => /twilio/.test(h)), 'no text');
});
await t('not counted: out of ?subbids (leveling / low bid / scope comparison), in `held`; 🏆 Award and the bid site\'s Accept refuse it', async () => {
  const l = await BH.subBids('j_clinic'); yes(!l.some(x => x.id === 'b_nopdf'), 'not in the leveling list');
  const h = await BH.heldBids('j_clinic'); eq(h.map(x => [x.id, x.review.state, x.review.to]), [['b_nopdf', 'pending_review', 'Demo Estimator']]);
  const a = await BH.award({ email: EST, name: 'Demo Estimator', estimator: true /* STALE (SUBREVIEW canAward: admin / estimator / the job's PM) */, canPublic: true, admin: false }, { jobId: 'j_clinic', id: 'b_nopdf', source: 'site', on: true, mail: false });
  yes(a.code === 409 && /no PDF/.test(a.error), JSON.stringify(a)); yes(!row('bids/b_nopdf').accepted, 'not awarded');
  let err = null; try { await HUB.bidmanual.bidParts({ email: WES, isAdmin: true, profile: { id: 'st_wowner', name: 'Wesley Johnson' } }, { kind: 'bids', id: 'b_nopdf', accept: '*' }); } catch (e) { err = e; }
  yes(err && (err.status === 409 || err.statusCode === 409) && /estimator/.test(err.message), err && err.message);
  /* 🏆 Award of the PDF bid does not mark the held bid "Not selected" */
  await BH.award({ email: EST, name: 'Demo Estimator', estimator: true /* STALE (SUBREVIEW canAward: admin / estimator / the job's PM) */, canPublic: true, admin: false }, { jobId: 'j_clinic', id: 'b_pdf', source: 'site', on: true, mail: false });
  yes(!row('bids/b_nopdf').rejected, 'the held bid is untouched by the award'); await BH.award({ email: EST, name: 'Demo Estimator', estimator: true /* STALE (SUBREVIEW canAward: admin / estimator / the job's PM) */, canPublic: true }, { jobId: 'j_clinic', id: 'b_pdf', source: 'site', on: false, mail: false });
});
await t('the sub\'s page: "under_review" (no names, no reason); the other sub\'s ranking leaves it out', async () => {
  put('jobs', Object.assign({}, row('jobs/j_clinic'), { bidResultsSharing: 'rank' }));
  const r = await subLoad(SUB.email); const b = (r.data.bids || []).find(x => x.id === 'b_nopdf');
  yes(b && b.reviewState === 'under_review' && !b.pdfReview && !BOSS.test(JSON.stringify(b)) && !/Demo Estimator/.test(JSON.stringify(b)), JSON.stringify(b).slice(0, 400));
  const r2 = await subLoad(SUB2.email); const b2 = (r2.data.bids || []).find(x => x.id === 'b_pdf'); eq([b2._rank, b2._total], [1, 1], 'ranked among counted bids only');
  put('jobs', Object.assign({}, row('jobs/j_clinic'), { bidResultsSharing: 'private' }));
});
await t('the estimator\'s push goes through staffpush (🌙 quiet hours by tier) — to the estimator only; the office fallback gets no push', async () => {
  const P = []; const deps = { push: { send: async (to, p) => { P.push(to); return { held: to }; } } };
  const b = Object.assign({}, row('bids/b_nopdf'), { id: 'b_tmp', pdfReview: { state: 'pending_review', at: now, n: 1 } });
  await BRV.queue(b, row('jobs/j_clinic'), deps); eq(P, [[EST]]);
  const SQ = require(path.join(FN, '_lib/staffquiet.js')), at = Date.parse(new Date().toISOString().slice(0, 10) + 'T19:30:00-06:00');
  eq([SQ.quietFor(at, SQ.DEF, EST, {}), SQ.quietFor(at, SQ.DEF, WES, { [WES]: true })], [true, false], 'employee quiet at 7:30 PM, owner not yet');
  P.length = 0; await BRV.queue(Object.assign({}, b, { id: 'b_tmp2' }), row('jobs/j_adminest'), deps); eq(P, [], 'office: no push');
  const c = kvList('gc_approval_queue').find(x => x.meta && x.meta.bidId === 'b_tmp2'); eq([c.pmEmail, c.pm], [OFF, 'Office'], 'an admin estimator → the office (never the admin)');
  const L = kvList('gc_approval_queue').filter(x => !/^bidrev_b_tmp/.test(x.id)); kvPut('gc_approval_queue', JSON.stringify(L));
  kvPut('gc_office_tasks', JSON.stringify(kvList('gc_office_tasks').filter(x => !/^bidrev_b_tmp/.test(x.id))));
});
await t('a no-PDF bid on a job with an admin estimator → the office\'s card + To-Do (admin nowhere)', async () => {
  await save(SUB, bid(SUB, 'b_off', 5000, [], 'j_adminest'));
  const c = kvList('gc_approval_queue').find(x => x.meta && x.meta.bidId === 'b_off'); yes(c && c.pmEmail === OFF && !BOSS.test(JSON.stringify(c)), JSON.stringify(c));
  eq(todo(c.id).assignees, [OFF]);
});
await t('the sub adds a PDF to the pending bid → a normal bid at once: counted, card closed, To-Do done', async () => {
  await save(SUB, Object.assign(bid(SUB, 'b_off', 5000, [pdf(SUB, 'dw-bid')], 'j_adminest')));
  yes(!row('bids/b_off').pdfReview, 'review gone'); yes((await BH.subBids('j_adminest')).some(x => x.id === 'b_off'), 'counted');
  const c = kvList('gc_approval_queue').find(x => x.meta && x.meta.bidId === 'b_off'); eq(c.status, 'sent'); eq(todo(c.id).done, true);
});

console.log('BIDPDF2 — the estimator decides');
await t('by role: a PM (not an estimator / office / admin) may not decide from the bid hub', async () => {
  const r = await BH.bidReview({ email: PM, name: 'Demo PM', admin: false, estimator: false, office: false }, { jobId: 'j_clinic', id: 'b_nopdf', include: true });
  eq(r.code, 403); eq(row('bids/b_nopdf').pdfReview.state, 'pending_review');
});
await t('✅ Include on ✅ Approvals (the real portal.js approval, as the estimator) → counted like a normal bid; nothing sent; To-Do done', async () => {
  MAIL.length = 0;
  const a = await PORTAL.approvalAction({ op: 'approve', id: CARDID }, { email: EST, name: 'Demo Estimator', role: 'staff' });
  yes(a.status === 200 && a.out.ok, JSON.stringify(a.out).slice(0, 300)); eq(card(CARDID).status, 'sent');
  eq(row('bids/b_nopdf').pdfReview.state, 'included'); yes((await BH.subBids('j_clinic')).some(x => x.id === 'b_nopdf'), 'in the leveling now');
  eq(todo(CARDID).done, true); eq(MAIL.length, 0, 'nothing e-mailed');
  eq((await subLoad(SUB.email)).data.bids.find(x => x.id === 'b_nopdf').reviewState, 'included');
  await save(SUB, bid(SUB, 'b_nopdf', 8900, [])); eq(row('bids/b_nopdf').pdfReview.state, 'included', 'an included bid stays included when the sub updates it');
});
let CARD2 = '';
await t('✖ Don\'t include from the bid hub (estimator, reason) → archived as excluded, kept; the card closes; the sub sees "Not included"', async () => {
  await save(SUB2, bid(SUB2, 'b_nopdf2', 7600, []));
  CARD2 = kvList('gc_approval_queue').find(x => x.meta && x.meta.bidId === 'b_nopdf2').id;
  const r = await BH.bidReview(ESTWHO, { jobId: 'j_clinic', id: 'b_nopdf2', include: false, reason: 'Missing the alternates' });
  yes(r.ok && r.state === 'not_included', JSON.stringify(r));
  const d = row('bids/b_nopdf2'); yes(d && d.archivedAt && d.pdfReview.reason === 'Missing the alternates' && d.pdfReview.decidedBy === 'Demo Estimator', JSON.stringify(d.pdfReview));
  eq(card(CARD2).status, 'rejected'); eq(todo(CARD2).done, true);
  const h = await BH.heldBids('j_clinic'); eq(h.map(x => [x.id, x.review.state, x.review.reason]), [['b_nopdf2', 'not_included', 'Missing the alternates']]);
  const b = (await subLoad(SUB2.email)).data.bids.find(x => x.id === 'b_nopdf2'); yes(b.reviewState === 'not_included' && !/alternates|Demo Estimator/.test(JSON.stringify(b)), JSON.stringify(b).slice(0, 300));
});
await t('archive, never purge: the sub cannot change or delete a "Not included" bid; staff delete on the bid site keeps it too', async () => {
  let e1 = null; try { await save(SUB2, bid(SUB2, 'b_nopdf2', 7000, [pdf(SUB2, 'late')])); } catch (e) { e1 = e; }
  yes(e1 && /did not include/.test(e1.message), e1 && e1.message);
  await HUB.saveCollection(whoSub(SUB2), 'bids', [], ['b_nopdf2'], {}); yes(!!row('bids/b_nopdf2'), 'still there after the sub\'s delete');
  await HUB.saveCollection({ email: WES, isAdmin: true, profile: { id: 'st_wowner', name: 'Wesley Johnson' } }, 'bids', [], ['b_nopdf2'], {}); yes(!!row('bids/b_nopdf2'), 'still there after a staff delete');
});
await t('✖ Don\'t include on ✅ Approvals with a reason (real portal.js reject) → not_included + the reason', async () => {
  await save(SUB2, bid(SUB2, 'b_nopdf3', 6100, [], 'j_clinic'));
  const id = kvList('gc_approval_queue').find(x => x.meta && x.meta.bidId === 'b_nopdf3').id;
  const a = await PORTAL.approvalAction({ op: 'reject', id, reason: 'Scope too thin' }, { email: EST, name: 'Demo Estimator', role: 'staff' });
  yes(a.status === 200 && a.out.ok, JSON.stringify(a.out).slice(0, 200)); eq([row('bids/b_nopdf3').pdfReview.state, row('bids/b_nopdf3').pdfReview.reason], ['not_included', 'Scope too thin']);
  const a2 = await PORTAL.approvalAction({ op: 'approve', id, noSend: true }, { email: EST, name: 'Demo Estimator', role: 'staff' }); yes(!a2.out.ok, 'decided — no second answer');
});
await t('the patch is idempotent (a rerun prints "already patched"); no alert / confirm / new timers / navy / model names in what it adds', async () => {
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'bidpdf2-')); fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(tmp, 'index.html'));
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_BIDPDF.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  fs.rmSync(tmp, { recursive: true, force: true }); yes(/already patched/.test(out), out);
  const add = fs.readFileSync(path.join(ROOT, 'tools/patch_BIDPDF.py'), 'utf8') + fs.readFileSync(path.join(FN, '_lib/bidreview.js'), 'utf8');
  yes(!/(^|[^.\w$])(alert|confirm|prompt)\s*\(/.test(add) && !/setInterval|RI\.call|setTimeout/.test(add), 'no popups / timers');
  yes(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(add) && !/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1e40af/i.test(add), 'no model names, no navy');
});

/* ── UI 1: the built bid site (subportal/) in Chromium against the real subportal.js ── */
let chromium = null; try { ({ chromium } = require(path.join(process.env.NODE_PATH || '/opt/node22/lib/node_modules', 'playwright'))   /* MISSING FILE: the old scratch node_modules is gone */); } catch (e) { chromium = null; }
if (!chromium || !fs.existsSync(path.join(ROOT, 'subportal/index.html'))) console.log('  (UI part skipped: no playwright / no built subportal)');
else {
  console.log('BIDPDF2 — the bid site (UI)');
  put('jobs', { id: 'j_ui', title: 'Sample Daycare Addition', address: '7 Demo Rd', status: 'open', visibility: 'public', draft: false, bidDueDate: day(10), postedAt: now, tradesSought: 'Drywall', createdAt: now,
    estimatorId: 'st_est', postedBy: WES, crmProjectId: 'P1', contacts: { estName: 'Demo Estimator', estPhone: '901-555-0103', estEmail: EST } });
  put('plans', { id: 'j_ui', items: [] });
  const SBH = 'ieeonhpfahmwwecizdut.supabase.co';
  const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errs = [], dialogs = [];
  await ctx.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.host === SBH && u.pathname === '/auth/v1/token') {
      const b = JSON.parse(rq.postData() || '{}'); let email = '';
      if (u.searchParams.get('grant_type') === 'password') { const a = ACC[String(b.email).toLowerCase()]; if (!a || a.pw !== b.password) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); email = String(b.email).toLowerCase(); }
      else { email = TOK[String(b.refresh_token).replace(/^r-/, '')]; if (!email) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); }
      const tok = 't-' + crypto.randomBytes(6).toString('hex'); TOK[tok] = email;
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ access_token: tok, refresh_token: 'r-' + tok, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: ACC[email].id, email } }) });
    }
    if (u.host !== 'bids.test') return r.abort('blockedbyclient');
    if (u.pathname === '/.netlify/functions/subportal') {
      const resp = await SPM.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.0.0.' + Math.floor(Math.random() * 200) }, rq.headers()), body: rq.postData() || '' });
      return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
    }
    if (u.pathname.indexOf('/.netlify/functions/') === 0) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    const f = path.join(ROOT, 'subportal', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
    return r.fulfill({ status: 404, body: '' });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs.push(d.type()); d.dismiss().catch(() => {}); });
  await p.goto('https://bids.test/');
  await t('UI: Submit Bid has "📎 Your bid (PDF) *" (PDF only) and, with no PDF, the inline note — no popup', async () => {
    await p.waitForSelector('input[type=email]', { timeout: 30000 });
    await p.fill('input[type=email]', SUB.email); await p.fill('input[type=password]', 'Sub-Pass-123'); await p.press('input[type=password]', 'Enter');
    await p.waitForSelector('text=Sample Daycare Addition', { timeout: 30000 }); await p.click('text=Sample Daycare Addition');
    await p.waitForSelector('[data-bid-pdf]', { timeout: 20000 });
    const v = await p.evaluate(() => { const w = document.querySelector('[data-bid-pdf]'); return { label: w.innerText, accept: w.querySelector('input[type=file]').getAttribute('accept'), note: (document.querySelector('[data-bid-nopdf]') || {}).innerText || '', w: document.documentElement.scrollWidth }; });
    yes(/YOUR BID \(PDF\)|Your bid \(PDF\)/i.test(v.label) && /\*/.test(v.label) && /pdf/.test(v.accept), JSON.stringify(v));
    eq(v.note.trim(), 'No PDF attached — the estimator will review before your bid is counted.'); yes(v.w <= 391, 'no sideways scroll ' + v.w);
    /* patch BIDPDF3: the PDF comes first; with no PDF, Bid Amount / Scope Included / Exclusions carry the * */
    const st = await p.evaluate(() => { const lab = sel => { const f = document.querySelector(sel); const l = f && f.closest('div').querySelector('label'); return l ? l.innerText : ''; };
      const all = [...document.querySelectorAll('[data-bid-pdf],[data-bid-amount]')]; return { first: all[0] && all[0].hasAttribute('data-bid-pdf'), amt: lab('[data-bid-amount]'), sc: lab('[data-bid-scope]'), ex: lab('[data-bid-exclusions]'), inc: lab('[data-bid-inclusions]') }; });
    yes(st.first && /\*/.test(st.amt) && /\*/.test(st.sc) && /\*/.test(st.ex) && !/\*/.test(st.inc), JSON.stringify(st));
    if (SHOTS) { await p.evaluate(() => document.querySelector('[data-bid-form]').scrollIntoView({ block: 'start' })); await p.screenshot({ path: path.join(SHOTS, 'bidpdf2_1_form_pdf_field.png') }); }
  });
  await t('UI (BIDPDF3): no PDF + the boxes empty → Submit is refused in the form (which boxes, marked red) — no popup, nothing saved', async () => {
    await p.click('[data-bid-submit]');
    await p.waitForSelector('[data-bid-err]', { timeout: 5000 });
    const v = await p.evaluate(() => ({ err: document.querySelector('[data-bid-err]').innerText, miss: [...document.querySelectorAll('[data-miss="1"]')].map(e => Object.keys(e.dataset).filter(k => /^bid/.test(k))[0]) }));
    yes(/No PDF attached — fill in Bid Amount, Scope Included and Exclusions/.test(v.err), v.err); eq(v.miss.sort(), ['bidAmount', 'bidExclusions', 'bidScope']);
    eq([...SP.values()].filter(r => r.collection === 'bids' && r.job_id === 'j_ui').length, 0, 'nothing saved'); eq(dialogs, [], 'no popup');
    if (SHOTS) { await p.evaluate(() => document.querySelector('[data-bid-pdf]').scrollIntoView({ block: 'start' })); await p.evaluate(() => window.scrollBy(0, -70)); await p.screenshot({ path: path.join(SHOTS, 'bidpdf2_2_no_pdf_note.png') }); }
    await p.fill('[data-bid-amount]', '12,400'); await p.fill('[data-bid-scope]', 'Hang and finish the addition');
    yes(!(await p.$('[data-bid-amount][data-miss="1"]')) && !!(await p.$('[data-bid-exclusions][data-miss="1"]')), 'a box filled loses its red');
  });
  await t('UI: picking a PDF lists it and the note goes; a non-PDF is refused (toast, no popup); removed again → the note is back', async () => {
    const inp = await p.$('[data-bid-pdf] input[type=file]');
    await inp.setInputFiles({ name: 'daycare-bid.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%made-up\n') });
    await p.waitForFunction(() => /daycare-bid\.pdf/.test(document.querySelector('[data-bid-pdf]').innerText), null, { timeout: 10000 });
    yes(!(await p.$('[data-bid-nopdf]')), 'note gone with a PDF');
    const cov = await p.evaluate(() => { const lab = sel => document.querySelector(sel).closest('div').querySelector('label').innerText; return { miss: document.querySelectorAll('[data-miss="1"]').length, err: !!document.querySelector('[data-bid-err]'), hint: (document.querySelector('[data-bid-pdfcovers]') || {}).innerText || '', amt: lab('[data-bid-amount]'), sc: lab('[data-bid-scope]'), ex: lab('[data-bid-exclusions]') }; });
    yes(cov.miss === 0 && !cov.err && cov.hint.trim() === 'Your PDF covers it — typing these is optional.' && !/\*/.test(cov.amt + cov.sc + cov.ex), JSON.stringify(cov));   /* patch BIDPDF3 */
    if (SHOTS) { await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('[data-bid-pdf]').scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SHOTS, 'bidpdf2_3_pdf_attached.png') }); }
    await inp.setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('xx') });
    await p.waitForTimeout(400); yes(!/photo\.jpg/.test(await p.innerText('[data-bid-pdf]')), 'a JPG is not taken as the bid PDF');
    await p.click('[data-bid-pdf] button[title=Remove]');
    await p.waitForSelector('[data-bid-nopdf]', { timeout: 5000 });
  });
  await t('UI: Submit with no PDF (Amount, Scope, Exclusions filled) → it goes ("⏳ Under review"), the estimator\'s card is made; no popup', async () => {
    await p.fill('[data-bid-exclusions]', 'Paint, insulation');
    await p.click('[data-bid-submit]');
    await p.waitForSelector('[data-bid-review="under_review"]', { timeout: 20000 });
    yes(/Under review/.test(await p.innerText('[data-bid-review]')));
    const mine = [...SP.values()].filter(r => r.collection === 'bids' && r.job_id === 'j_ui').map(r => r.data);
    yes(mine.length === 1 && mine[0].pdfReview.state === 'pending_review', JSON.stringify(mine.map(x => x.pdfReview)));
    const c = kvList('gc_approval_queue').find(x => x.meta && x.meta.bidId === mine[0].id); yes(c && c.pmEmail === EST, JSON.stringify(c && c.pmEmail));
    eq(dialogs, [], 'no alert / confirm');
    if (SHOTS) { await p.evaluate(() => document.querySelector('[data-bid-review]').scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SHOTS, 'bidpdf2_4_under_review.png') }); }
  });
  await t('UI: no page errors', async () => { eq(errs, []); });
  await browser.close();
}

/* ── UI 2: the CRM — the estimator's ✅ Approvals card (offline CRM harness; the portal function is the REAL portal.js approvalAction) ── */
if (!HN || !chromium || process.env.NO_CRM === '1') console.log('  (CRM part skipped: no harness / playwright)');
else {
  console.log('BIDPDF2 — the CRM (estimator\'s ✅ Approvals)');
  ['subs', 'expenses', 'customers', 'schedule', 'estimates', 'vendors', 'invoices', 'gc_expense_approvals', 'gc_sub_approvals'].forEach(k => { if (!kvMap.has(k)) kvPut(k, []); });
  const SEEN = [];
  HN.onFn('portal', async ({ body }) => {
    const b = body || {}; if (b.action !== 'approval') return { ok: true };
    if (b.op !== 'list') SEEN.push(b);
    const a = await PORTAL.approvalAction(b, { email: EST, name: 'Demo Estimator', role: 'staff' });
    return { status: a.status, body: a.out };
  });
  const uiBid = [...SP.values()].find(r => r.collection === 'bids' && r.job_id === 'j_ui').data, uiCard = kvList('gc_approval_queue').find(x => x.meta && x.meta.bidId === uiBid.id);
  let C = null;
  try {
    C = await HN.computer('EST', { build: ROOT });
    let lastNav = Date.now(); C.page().on('framenavigated', f => { if (f === C.page().mainFrame()) lastNav = Date.now(); });
    /* the CRM settled as the estimator: the sign-in reloads are over, the page's scripts are in, the signed-in person is known */
    const settled = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 90000)) { const ok = await C.ev(() => !!(window._gcBidHeld && window._gcBidAmt && window._gcBidRedraw && window._gcSys && window._gcSys.state && window._gcSys.state().role)).catch(() => false); if (ok && Date.now() - lastNav > 3000) return true; await HN.sleep(300); } return false; };
    await HN.signIn(C, EST, 30000);
    await HN.waitFor(C, () => { const a = window._gcCustApprovals && window._gcCustApprovals(); return a && (a.mine || []).some(x => x.kind === 'bid_review'); }, null, 90000);
    await t('CRM: the estimator\'s ✅ Approvals card — "✅ Include" / "✖ Don\'t include", reason box, nothing sent, waits for the estimator', async () => {
      for (let i = 0; i < 3; i++) {
        if (!(await C.ev(() => !!document.querySelector('[data-gc-ap2="green"] ._ap2Card')))) await C.ev(() => { if (window._gcOpenPmApprovals) window._gcOpenPmApprovals(); else if (window._gcOpenApprovals) window._gcOpenApprovals(); });
        if (await HN.waitFor(C, id => !!document.querySelector('._ap2Card[data-id="' + id + '"]'), uiCard.id, 20000)) break;
      }
      const v = await C.ev(id => { const c = [...document.querySelectorAll('._ap2Card[data-id="' + id + '"]')].pop(); return c ? { t: c.innerText, yes: c.querySelector('._ap2Yes').innerText, no: c.querySelector('._ap2No').innerText, why: !!c.querySelector('._ap2Why') } : null; }, uiCard.id);
      yes(v && /Include/.test(v.yes) && /Don't include/.test(v.no) && v.why, JSON.stringify(v));
      yes(/nothing is sent/.test(v.t) && /Waits for Demo Estimator/.test(v.t) && /no PDF/.test(v.t) && /Never goes out by itself|never goes by itself|Needs a person/i.test(v.t), v.t.slice(0, 600));
      if (SHOTS) { await C.ev(id => { const c = [...document.querySelectorAll('._ap2Card[data-id="' + id + '"]')].pop(); c.scrollIntoView({ block: 'center' }); }, uiCard.id); await C.page().screenshot({ path: path.join(SHOTS, 'bidpdf2_5_estimator_approval.png') }); }
    });
    await t('CRM: a reason + ✖ Don\'t include → the real server: the bid is archived as not included, with the reason; the card says so', async () => {
      await C.ev(id => { const c = [...document.querySelectorAll('._ap2Card[data-id="' + id + '"]')].pop(); const w = c.querySelector('._ap2Why'); w.value = 'No breakdown'; c.querySelector('._ap2No').click(); }, uiCard.id);
      const n = await HN.waitFor(C, id => { const c = [...document.querySelectorAll('._ap2Card[data-id="' + id + '"]')].pop(); const t = c && c.innerText; return t && /Not included/.test(t) ? t : null; }, uiCard.id, 20000);
      yes(n, 'card note'); yes(SEEN.some(b => b.op === 'reject' && b.reason === 'No breakdown'), JSON.stringify(SEEN));
      const d = [...SP.values()].find(r => r.key === 'bids/' + uiBid.id).data; eq([d.pdfReview.state, d.pdfReview.reason, !!d.archivedAt], ['not_included', 'No breakdown', true]);
      if (SHOTS) await C.page().screenshot({ path: path.join(SHOTS, 'bidpdf2_6_not_included.png') });
    });
    await t('CRM: 📊 All bids — the held bids: "⏳ Needs estimator OK — not counted yet" with ✅ Include / ✖ Don\'t include, and "✖ Not included (archived)"', async () => {
      const held = await BH.heldBids('j_clinic');
      yes(await settled(), 'the CRM is settled as the estimator');   /* under load the sign-in reload can come late; a reload wipes this test's box */
      await C.ev(h => { const box = document.createElement('div'); box.id = 'bh-test'; box.style.cssText = 'position:fixed;top:60px;left:20px;z-index:2147483000;background:#fff;padding:12px;width:760px'; document.body.appendChild(box);
        window._gcBidHeld.paint(box, h.concat([{ id: 'b_wait', company: 'Sample Tile Co', amount: 4300, trade: 'Drywall', at: new Date().toISOString(), files: [], review: { state: 'pending_review', to: 'Demo Estimator', toRole: 'estimator' } }]), 'j_clinic'); }, held);
      /* patch BIDREDRAW: drawn before the signed-in estimator's record is known, the box is drawn again (with the buttons) once it is */
      await HN.waitFor(C, () => !!document.querySelector('#bh-test [data-bidheld="inc"][data-id="b_wait"]'), null, 60000);
      const v = await C.ev(() => { const box = document.getElementById('bh-test'); return { t: box.innerText, inc: !!box.querySelector('[data-bidheld="inc"][data-id="b_wait"]'), exc: !!box.querySelector('[data-bidheld="exc"][data-id="b_wait"]') }; });
      yes(v.inc && v.exc && /Needs estimator OK — not counted yet \(1\)/.test(v.t) && /Not included \(archived\)/.test(v.t), JSON.stringify(v).slice(0, 400));
      if (SHOTS) { const el = await C.page().$('#bh-test'); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, 'bidpdf2_7_bidhub_held.png') }); }
      await C.ev(() => document.getElementById('bh-test').remove());
    });
    await t('CRM (BIDREDRAW): drawn while the signed-in person is not known yet → no buttons; once known → drawn again with ✅ Include / ✖ Don\'t include', async () => {
      const held = await BH.heldBids('j_clinic');
      const v = await C.ev(h => { const me = window._gcMeNow; window._gcMeNow = null;   /* the record not loaded yet (as just after the page opens) */
        const box = document.createElement('div'); box.id = 'bh-race'; box.style.cssText = 'position:fixed;top:60px;left:20px;z-index:2147483000;background:#fff;padding:12px;width:760px'; document.body.appendChild(box);
        window._gcBidHeld.paint(box, h.concat([{ id: 'b_race', company: 'Sample Race Co', amount: 5100, trade: 'Drywall', at: new Date().toISOString(), files: [], review: { state: 'pending_review', to: 'Demo Estimator', toRole: 'estimator' } }]), 'j_clinic');
        const before = !!box.querySelector('[data-bidheld="inc"][data-id="b_race"]'); window.__raceMe = me; return { before, role: window._gcSys.state().role }; }, held);
      yes(!v.before && !v.role, 'no buttons while nobody is known ' + JSON.stringify(v));
      await C.ev(() => { window._gcMeNow = window.__raceMe; delete window.__raceMe; });   /* the record arrives */
      const after = await HN.waitFor(C, () => !!document.querySelector('#bh-race [data-bidheld="inc"][data-id="b_race"]') && !!document.querySelector('#bh-race [data-bidheld="exc"][data-id="b_race"]'), null, 10000);
      yes(after, 'drawn again with the buttons once the estimator is known');
      await C.ev(() => document.getElementById('bh-race').remove());
    });
    await t('CRM (BIDPDF3): 📊 All bids — the PDF bid with no amount: "📎 See PDF" (one tap opens it), after the priced bid, not the low bid; 🏆 Award there', async () => {
      const BHC = []; HN.onFn('bid-hub', async ({ body, query }) => {
        if (body && body.op === 'bidamount') { BHC.push(body); const r = await BH.bidAmount(ESTWHO, body); return r.code ? { status: r.code, body: { error: r.error } } : r; }
        if (query && query.subbids) return { ok: true, jobId: query.subbids, bids: await BH.subBids(query.subbids), held: await BH.heldBids(query.subbids) };
        return { ok: true };
      });
      await HN.waitFor(C, () => !!(window._gcSys && window._gcSys.state && window._gcSys.state().role), null, 60000);
      await C.ev(() => { window.__raceMe = window._gcMeNow; window._gcMeNow = null; });   /* patch BIDREDRAW: opened while the signed-in person is not known yet */
      await C.ev(() => { [...document.querySelectorAll('body > div')].filter(ov => ov.style && ov.style.position === 'fixed' && /My Approvals/.test((ov.textContent || '').slice(0, 300))).forEach(ov => ov.remove()); window._gcBidEst.open('j_lev'); });   /* the ✅ Approvals window from the tests above is closed first */
      const ok = await HN.waitFor(C, () => !!document.querySelector('[data-bidamt-cell="b_lev_pdf"]'), null, 30000); yes(ok, 'the See PDF cell');
      const pre = await C.ev(() => { const c = document.querySelector('[data-bidamt-cell="b_lev_pdf"]'); return { enter: !!c.querySelector('[data-bidamt-in]'), award: !!c.closest('tr').querySelector('[data-be="award"]') }; });
      yes(!pre.enter && !pre.award, 'BIDREDRAW: no ✎ Enter amount / 🏆 Award while nobody is known ' + JSON.stringify(pre));
      await C.ev(() => { window._gcMeNow = window.__raceMe; delete window.__raceMe; });   /* the record arrives → the window is drawn again */
      yes(await HN.waitFor(C, () => { const c = document.querySelector('[data-bidamt-cell="b_lev_pdf"]'); return !!(c && c.querySelector('[data-bidamt-in]') && c.closest('tr').querySelector('[data-be="award"]')); }, null, 10000), 'BIDREDRAW: drawn again with ✎ Enter amount and 🏆 Award once the estimator is known');
      const v = await C.ev(() => { const rows = [...document.querySelectorAll('tr[data-be-bid]')]; const c = document.querySelector('[data-bidamt-cell="b_lev_pdf"]'); const tr = c.closest('tr');
        return { order: rows.map(r => r.getAttribute('data-be-bid')), see: c.querySelector('[data-bidamt="pdf"]').innerText, enter: !!c.querySelector('[data-bidamt-in]'), low: tr.classList.contains('low'), award: !!tr.querySelector('[data-be="award"]'), noLow: !!document.querySelector('tr[data-be-bid="portal:b_lev_none"] [data-be-low], tr[data-be-bid="subportal:b_lev_none"] [data-be-low]') }; });
      yes(/b_lev_none$/.test(v.order[0]) && /b_lev_pdf$/.test(v.order[1]) && /See PDF/.test(v.see) && v.enter && !v.low && v.award, JSON.stringify(v));
      const opened = await C.ev(() => { const was = window._gcOpenRef, was2 = window._gcDownloadRef, was3 = window.open; let got = null; window._gcOpenRef = (r, n) => { got = n; }; window._gcDownloadRef = (r, n) => { got = got || n; }; window.open = u => { got = got || u; };
        document.querySelector('[data-bidamt="pdf"][data-id="b_lev_pdf"]').click(); window._gcOpenRef = was; window._gcDownloadRef = was2; window.open = was3; return got; });
      yes(opened && /lev-bid\.pdf|^https?:/.test(String(opened)), 'one tap opens the PDF: ' + opened);
      if (SHOTS) { await C.ev(() => document.querySelector('[data-bidamt-cell="b_lev_pdf"]').scrollIntoView({ block: 'center' })); await C.page().screenshot({ path: path.join(SHOTS, 'bidpdf2_8_leveling_see_pdf.png') }); }
      await C.ev(() => { const i = document.querySelector('[data-bidamt-in="b_lev_pdf"]'); i.value = 'abc'; document.querySelector('[data-bidamt="save"][data-id="b_lev_pdf"]').click(); });
      eq(BHC.length, 0, 'not a number → not sent');
      await C.ev(() => { const i = document.querySelector('[data-bidamt-in="b_lev_pdf"]'); i.value = '3,950'; document.querySelector('[data-bidamt="save"][data-id="b_lev_pdf"]').click(); });
      const by = await HN.waitFor(C, () => { const e = document.querySelector('[data-bidamt-by="b_lev_pdf"]'); return e ? e.innerText : null; }, null, 20000);
      yes(by && /entered by Demo Estimator from the PDF/.test(by), String(by)); eq(BHC.map(b => [b.op, b.id, b.amount]), [['bidamount', 'b_lev_pdf', '3,950']]);
      const v2 = await C.ev(() => { const rows = [...document.querySelectorAll('tr[data-be-bid]')]; return { order: rows.map(r => r.getAttribute('data-be-bid')), low: rows[0].classList.contains('low'), amt: rows[0].getAttribute('data-amount') }; });
      yes(/b_lev_pdf$/.test(v2.order[0]) && v2.low && v2.amt === '3950', 'now compared — the low bid: ' + JSON.stringify(v2));
      eq(row('bids/b_lev_pdf').amount, 3950);
    });
    await t('CRM: no popups, no page errors from this patch', async () => { eq(C.dialogs, []); yes(!C.errs.some(e => /bidheld|bidamt|BIDPDF|_ap2Why|bid_review/.test(e)), JSON.stringify(C.errs)); });
  } catch (e) { fail++; console.log('  ✗ CRM part', e && e.message); }
  try { if (C) await C.close(); } catch (e) {}
}
console.log('BIDPDF2 ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
