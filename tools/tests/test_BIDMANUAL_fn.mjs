// test_BIDMANUAL_fn.mjs <build-dir> — patch BIDMANUAL (owner 12/1) on the REAL subportal.js / bid-hub.js / _lib/bidparts.js / _lib/pause.js
// (qaa_world's in-memory Supabase; made-up data only; e-mail captured where it would reach Resend — nothing leaves the machine).
//   Owner: "if they send in multiple quotes be able to accept some part of the quote and not all when we accept, also be able to manually add
//   bids here we got off portal … if they aren't in the portal then send invite to email to sign up in portal"
//   · partial accept of a material quote (lines) and a sub bid (one PDF per scope, amount typed): status "Partly accepted (2 of 3 · $X of $Y)",
//     the rest declined with a reason or left open; history kept; the e-mail lists only the accepted parts; the draft PO only the accepted
//     lines; the CRM's 📨 Bids / estimate use the accepted amount; the supplier / sub sees which parts (no GrayCo names)
//   · who: admin / estimator / office, the job's PM on their own job — not other staff, never a sub
//   · ＋ Add a bid we got outside the portal: stored + listed like a portal bid (source manual, enteredBy); matched to a portal account by e-mail,
//     then company name / phone; the invite only when not a portal account; never to a customer; it goes out in ⏸ data-entry mode like every bid-site invite (owner 11/20); e-mail off holds it (said so);
//     the invited company signs up → the manual bid is on their new account (and a same-e-mail sign-up once confirmed)
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
const F = W.fns(BUILD);
const PAUSE = require(path.join(FN, '_lib/pause.js'));
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.resetCloud(); W.H.cset('leads', [{ id: 'L1', name: 'Pat Homeowner', email: 'homeowner@cust.test' }]); W.H.cset('schedule', []);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }, { id: 'c2', name: 'Erin Estimator', email: 'est@grayco-cs.com', role: 'Estimator' }]);
W.H.cset('projects', [{ id: 'P1', name: 'Los Gatos Remodel', address: '2817 Los Gatos Ct', autoPO: 'K729', status: 'active', email: 'client@cust.test' }]);
W.H.cset('gc_supplier_pos', []);
for (const [e, n, r] of [['owner@grayco-cs.com', 'Demo Owner', 'admin'], ['est@grayco-cs.com', 'Erin Estimator', 'staff'], ['office@grayco-cs.com', 'Olive Office', 'office'], ['pm@grayco-cs.com', 'Pete PM', 'staff'], ['field@grayco-cs.com', 'Fred Field', 'staff']]) {
  DB.gc_staff.push({ email: e, name: n, role: r, active: true });
  const id = 'st_' + e.split('@')[0]; putRow('users', id, { id, email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email: e });
  TOK['tk-' + e.split('@')[0]] = e; ACC[e] = { pw: 'x', id: 'auth-' + e.split('@')[0] };
}
putRow('users', 'u_sup', { id: 'u_sup', role: 'supplier', approved: true, email: 'tom@abcsupply.test', name: 'Tom Madden', company: 'ABC Supply', phone: '901-555-0111', authUserId: 'auth-sup', crmVendorId: 'V1' }, { user_id: 'u_sup', email: 'tom@abcsupply.test' });
putRow('users', 'u_plumb', { id: 'u_plumb', role: 'sub', approved: true, email: 'dan@demoplumb.test', name: 'Dan Drain', company: 'Demo Plumbing LLC', phone: '(901) 555-0122', trades: ['Plumbing'], authUserId: 'auth-plumb' }, { user_id: 'u_plumb', email: 'dan@demoplumb.test' });
/* STALE (patch PAPERWAIT / PORTALOPEN): a bid is accepted only with the sub's papers on file — Dan has his W-9 and COIs (made-up, valid) */
putRow('subdocs', 'u_plumb', { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: k, type: k, fileName: k + '.pdf', expirationDate: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10) })) }, { user_id: 'u_plumb' });
TOK['tk-sup'] = 'tom@abcsupply.test'; TOK['tk-plumb'] = 'dan@demoplumb.test';
const job = (id, x) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), grayCoRole: 'gc', tradesSought: 'Plumbing, HVAC', createdAt: now }, x), { job_id: id });
job('J1', { title: 'Los Gatos Remodel', address: '2817 Los Gatos Ct', pmId: 'st_pm', crmProjectId: 'P1', poNumber: 'K729', suppliersCanQuote: true });
job('J2', { title: 'Other Job', address: '9 Demo Rd', pmId: 'st_owner' });
putRow('mquotes', 'mq1', { id: 'mq1', jobId: 'J1', userId: 'u_sup', userCompany: 'ABC Supply', userName: 'Tom Madden', userEmail: 'tom@abcsupply.test', status: 'submitted', submittedAt: now,
  lines: [{ id: 'a', desc: 'Patio doors', qty: 2, unit: 'ea', unitPrice: 6000, total: 12000 }, { id: 'b', desc: 'Siding', qty: 1, unit: 'LS', unitPrice: 18000, total: 18000 }, { id: 'c', desc: 'Windows', qty: 20, unit: 'ea', unitPrice: 1000, total: 20000 }],
  subtotal: 50000, tax: 5000, freight: 536.39, total: 55536.39, leadTime: '3 weeks', validUntil: DAY(30),
  docs: [{ id: 'd1', name: 'grayco-los gatos patio doors.pdf', fileRef: 'u/u_sup/a.pdf' }, { id: 'd2', name: 'grayco-los gatos sidings.pdf', fileRef: 'u/u_sup/b.pdf' }, { id: 'd3', name: 'grayco-los gatos windows.pdf', fileRef: 'u/u_sup/c.pdf' }] }, { job_id: 'J1', user_id: 'u_sup' });
putRow('bids', 'b1', { id: 'b1', jobId: 'J1', userId: 'u_plumb', userCompany: 'Demo Plumbing LLC', userName: 'Dan Drain', userEmail: 'dan@demoplumb.test', amount: 9000, trade: 'Plumbing', submittedAt: now,
  docs: [{ id: 'p1', name: 'rough-in.pdf', fileRef: 'u/u_plumb/r.pdf' }, { id: 'p2', name: 'fixtures.pdf', fileRef: 'u/u_plumb/f.pdf' }] }, { job_id: 'J1', user_id: 'u_plumb' });
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.7.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const html = m => String(m && m.html || '');

/* ═══ who may ═══ */
let r;
const perm = async (tk, jobId) => (await call(tk, { action: 'bid-perm', jobId })).b;
ok('1 roles: admin, estimator (the CRM people list says Estimator), office can on any job; the PM on their own job; other staff cannot',
  (await perm('tk-owner', 'J1')).can && (await perm('tk-est', 'J2')).can && (await perm('tk-office', 'J2')).can && (await perm('tk-pm', 'J1')).can && !(await perm('tk-pm', 'J2')).can && !(await perm('tk-field', 'J1')).can);
r = await call('tk-plumb', { action: 'bid-perm', jobId: 'J1' });
ok('2 a sub / supplier: 403', r.code === 403);
r = await call('tk-field', { action: 'bid-parts', kind: 'mquotes', id: 'mq1', accept: ['l:a'] });
ok('3 other staff cannot accept (403), nothing changes', r.code === 403 && rowData('mquotes/mq1').status === 'submitted', r);

/* ═══ partial accept: a material quote by lines ═══ */
let m0 = MAIL.length;
r = await call('tk-pm', { action: 'bid-parts', kind: 'mquotes', id: 'mq1', accept: ['l:a', 'l:c'] });
let q = rowData('mquotes/mq1');
const expAcc = Math.round((32000 + 5536.39 * 32000 / 50000) * 100) / 100;   /* tax + freight prorated by the accepted lines */
ok('4 accept 2 of 3 lines → status partial, "Partly accepted (2 of 3 · $X of $55,536.39)", accepted total (tax + freight prorated)', r.code === 200 && q.status === 'partial' && q.acceptedTotal === expAcc && /^Partly accepted \(2 of 3 · \$[\d,.]+ of \$55,536\.39\)$/.test(r.b.summary.label) && q.partState['l:b'].state === 'open', { r: r.b.summary, q: q.status, t: q.acceptedTotal, expAcc });
ok('5 history: who, when, which lines (acceptLog)', q.acceptLog.length === 1 && q.acceptLog[0].by === 'pm@grayco-cs.com' && q.acceptLog[0].acceptedLabels.join() === 'Patio doors,Windows', q.acceptLog);
const qm = MAIL.slice(m0).find(x => (x.to || []).includes('tom@abcsupply.test'));
ok('6 the supplier\'s e-mail: "Part of your quote was accepted", lists patio doors + windows and the accepted total — not siding', !!qm && /Part of your quote was accepted/.test(qm.subject) && /Patio doors/.test(html(qm)) && /Windows/.test(html(qm)) && !/Siding/.test(html(qm)) && html(qm).indexOf(expAcc.toLocaleString('en-US', { minimumFractionDigits: 2 })) > -1, qm && qm.subject);
let pos = W.H.cget ? W.H.cget('gc_supplier_pos') : null; if (typeof pos === 'string') pos = JSON.parse(pos);
const PO = (Array.isArray(pos) ? pos : []).find(p => p.id === 'PO_mq_mq1');
ok('7 a DRAFT supplier PO on the linked CRM job with ONLY the accepted lines (never sent by itself)', !!PO && PO.status === 'draft' && PO.pid === 'P1' && PO.items.map(i => i.desc).join() === 'Patio doors,Windows' && PO.cost === expAcc && PO.supplier === 'ABC Supply', PO || pos);
r = await call('tk-owner', { action: 'bid-parts', kind: 'mquotes', id: 'mq1', decline: ['l:b'] });
ok('8 declining the rest needs a reason', r.code === 400 && /why/i.test(r.b.error), r);
r = await call('tk-owner', { action: 'bid-parts', kind: 'mquotes', id: 'mq1', decline: ['l:b'], reason: 'Siding by the GC\'s own supplier' });
q = rowData('mquotes/mq1');
ok('9 the rest declined with a reason: still partial; 2 history entries; no new "accepted" e-mail', r.code === 200 && q.status === 'partial' && q.partState['l:b'].state === 'declined' && q.partState['l:b'].reason && q.acceptLog.length === 2 && !MAIL.slice(m0 + 1).some(x => /accepted/i.test(x.subject)), q.partState);
r = await call('tk-sup', { action: 'load', keys: ['mquotes'] });
const sq = (r.b.data.mquotes || []).find(x => x.id === 'mq1') || {};
ok('10 the supplier sees which lines were accepted / declined (and why), never GrayCo\'s log or names', sq.status === 'partial' && sq.partState['l:a'].state === 'accepted' && sq.partState['l:b'].state === 'declined' && !sq.acceptLog && JSON.stringify(sq).indexOf('pm@grayco-cs.com') < 0, sq);
r = await call('tk-sup', { action: 'save', key: 'mquotes', upsert: [Object.assign({}, sq, { lines: [{ desc: 'cheaper', qty: 1, unitPrice: 1 }] })] });
ok('11 a partly-accepted quote is locked for the supplier (409)', r.code === 409 && rowData('mquotes/mq1').lines.length === 3, r);
r = await call('tk-sup', { action: 'load', keys: ['jobs'] });
/* an admin save from an older page keeps the decision (the server's) */
await call('tk-owner', { action: 'save', key: 'mquotes', upsert: [Object.assign({}, rowData('mquotes/mq1'), { partState: {}, acceptLog: [], gcNote: 'PO next week' })] });
q = rowData('mquotes/mq1');
ok('12 a page save never wipes the part decisions or the history', q.status === 'partial' && q.acceptLog.length === 2 && q.partState['l:a'].state === 'accepted' && q.gcNote === 'PO next week', q);

/* ═══ partial accept: a sub bid with one PDF per scope ═══ */
m0 = MAIL.length;
r = await call('tk-office', { action: 'bid-parts', kind: 'bids', id: 'b1', accept: ['f:p1'] });
ok('13 a file part with no price: the amount must be entered', r.code === 400 && /amount/i.test(r.b.error), r);
r = await call('tk-office', { action: 'bid-parts', kind: 'bids', id: 'b1', accept: ['f:p1'], amounts: { 'f:p1': 4000 } });
let b = rowData('bids/b1');
ok('14 accept by file + amount → accepted, partial, acceptedAmount 4000, "Partly accepted (1 of 2 · $4,000.00 of $9,000.00)"', r.code === 200 && b.accepted === true && b.partial === true && b.acceptedAmount === 4000 && r.b.summary.label === 'Partly accepted (1 of 2 · $4,000.00 of $9,000.00)', { s: r.b.summary, b });
const bm = MAIL.slice(m0).find(x => (x.to || []).includes('dan@demoplumb.test'));
ok('15 the sub\'s e-mail: "Part of your bid was accepted" — rough-in.pdf $4,000.00, not fixtures', !!bm && /Part of your bid was accepted/.test(bm.subject) && /rough-in\.pdf/.test(html(bm)) && /4,000\.00/.test(html(bm)) && !/fixtures/.test(html(bm)), bm && bm.subject);
const HUB = require(path.join(FN, 'bid-hub.js'))._test;
let sbs = await HUB.subBids('J1');
const hb = sbs.find(x => x.id === 'b1') || {};
/* AWARDSUB 12b318e (owner 12/3): accepting a bid on the bid site is not an award — it shows Selected; GrayCo's award / the won job awards it */
ok('16 the CRM\'s 📨 Bids (bid-hub) uses the accepted amount (4000, the sent 9000 kept as bidAmount) and says "Partly accepted …" — Selected, not yet awarded', hb.amount === 4000 && hb.bidAmount === 9000 && hb.partial === true && /Partly accepted/.test(hb.partLabel) && hb.selected === true && hb.awarded === false && hb.notSelected === false, hb);
r = await call('tk-plumb', { action: 'load', keys: ['bids'] });
const sb = (r.b.data.bids || []).find(x => x.id === 'b1') || {};
ok('17 the sub sees which file was accepted (and the amount), no GrayCo names / log', sb.partial === true && sb.partState['f:p1'].state === 'accepted' && sb.partState['f:p1'].amount === 4000 && sb.partState['f:p2'].state === 'open' && !sb.acceptLog, sb);
{ const PAB = require(path.join(FN, 'portal-access.js'))._bids, o = PAB.myBidOut(rowData('bids/b1'));
  ok('17b the sub PORTAL (portal.grayco-cs.com 📋 Jobs to bid) shows it too: partial, $4,000, ✓ rough-in.pdf / ○ fixtures.pdf, no GrayCo names', o.partial === true && o.acceptedAmount === 4000 && o.parts.map(p => p.state + ':' + p.label).join() === 'accepted:rough-in.pdf,open:fixtures.pdf' && JSON.stringify(o).indexOf('office@grayco-cs.com') < 0, o); }
/* the old one-button Undo on an older page (accepted → false) → every part open again, kept in the history */
await call('tk-owner', { action: 'save', key: 'bids', upsert: [Object.assign({}, rowData('bids/b1'), { accepted: false, acceptedAt: null, acceptedBy: null })] });
b = rowData('bids/b1');
ok('18 the old Undo → every part open, not accepted, history kept (never purged)', b.accepted === false && !b.partial && b.partState['f:p1'].state === 'open' && b.acceptLog.length === 2, b);

/* ═══ ＋ Add a bid we got outside the portal ═══ */
r = await call('tk-owner', { action: 'bid-acct', email: 'new@deltaplumb.test', company: 'Delta Plumbing & Gas' });
ok('19 bid-acct: a new company / e-mail is not on the portal', r.code === 200 && r.b.onPortal === false, r.b);
r = await call('tk-owner', { action: 'bid-acct', email: 'other@x.test', company: 'Demo Plumbing L.L.C.' });
ok('20 bid-acct: matched by company name when the e-mail differs (the shared sub matcher)', r.b.onPortal === true && r.b.userId === 'u_plumb' && /company/.test(r.b.why), r.b);
r = await call('tk-owner', { action: 'bid-acct', email: '', company: 'Nobody Co', phone: '901.555.0122' });
ok('21 bid-acct: the same phone but another company name is not taken for that company, only named as a maybe (patch SUBASK)', r.b.onPortal === false && !r.b.userId && /same phone, another company name/.test(JSON.stringify(r.b.maybe || '')), r.b);
r = await call('tk-owner', { action: 'bid-acct', email: '', company: '', phone: '901.555.0122' });
ok('21b bid-acct: matched by phone when no company name is typed', r.b.onPortal === true && r.b.userId === 'u_plumb', r.b);
m0 = MAIL.length;
r = await call('tk-est', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: 'Delta Plumbing & Gas', contact: 'Gus Gas', email: 'NEW@deltaplumb.test', phone: '901-555-0199', trade: 'Plumbing', amount: '12,500',
  lines: [{ desc: 'Rough-in', amount: 7500 }, { desc: 'Fixtures set', amount: 5000 }], inclusions: 'All rough-in and trim', exclusions: 'Permits', validUntil: DAY(30), receivedAt: DAY(-1), via: 'paper',
  docs: [{ name: 'delta-plumbing-bid.pdf', fileRef: 'staff/2026-12/delta.pdf', type: 'application/pdf' }], invite: true });
const MB = r.b.record || {};
const mrow = DB.sp_rows.find(x => x.key === 'bids/' + MB.id) || {};
ok('22 the manual bid is stored where portal bids are (sp_rows bids), source manual, enteredBy, received on paper, the PDF', r.code === 200 && mrow.collection === 'bids' && mrow.job_id === 'J1' && MB.source === 'manual' && MB.enteredBy.email === 'est@grayco-cs.com' && MB.receivedVia === 'paper' && MB.amount === 12500 && MB.trade === 'Plumbing' && MB.docs[0].name === 'delta-plumbing-bid.pdf' && MB.userCompany === 'Delta Plumbing & Gas', { r: r.b, mrow });
const inv = MAIL.slice(m0).find(x => (x.to || []).includes('new@deltaplumb.test'));
const invRow = rowsOf('invites').find(x => x.email === 'new@deltaplumb.test');
ok('23 not a portal account → the bid-portal invite e-mail for THIS job (sign-up link with the invite token), stamped on the bid', r.b.account.onPortal === false && r.b.invite.state === 'sent' && !!inv && /GrayCo invited you to bid: Los Gatos Remodel/.test(inv.subject) && invRow && html(inv).indexOf(invRow.data.token) > -1 && invRow.data.manual[0].id === MB.id && rowData('bids/' + MB.id).invite.state === 'sent', { inv: inv && inv.subject, i: r.b.invite });
r = await call('tk-owner', { action: 'load', keys: ['bids'] });
ok('24 listed with the portal bids (the bid site\'s bids)', (r.b.data.bids || []).some(x => x.id === MB.id && x.source === 'manual'));
sbs = await HUB.subBids('J1');
ok('25 listed in the CRM\'s 📨 Bids too: source manual, "entered by", same trade as the portal bid (compares)', sbs.some(x => x.id === MB.id && x.source === 'manual' && x.manual && x.enteredBy === 'Erin Estimator' && x.trade === 'Plumbing' && x.amount === 12500) && sbs.some(x => x.id === 'b1'), sbs.map(x => [x.id, x.source, x.trade, x.amount]));
r = await call('tk-owner', { action: 'bid-parts', kind: 'bids', id: MB.id, accept: ['l:m1'], decline: ['l:m2'], reason: 'fixtures by owner' });
ok('26 a manual bid accepts in part like a portal bid; no "accepted" e-mail before they are on the portal (said why)', r.code === 200 && rowData('bids/' + MB.id).acceptedAmount === 7500 && r.b.summary.state === 'partial' && r.b.mail.sent === false && /not on the portal/.test(r.b.mail.skipped), r.b);
m0 = MAIL.length;
r = await call('tk-owner', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: 'Demo Plumbing LLC', email: 'dan@demoplumb.test', trade: 'Plumbing', amount: 8800, via: 'email', invite: true });
ok('27 a company ON the portal (same e-mail): the manual bid goes on their account; no invite', r.code === 200 && r.b.account.onPortal && r.b.record.userId === 'u_plumb' && !r.b.invite && !MAIL.slice(m0).some(x => /invited you/.test(x.subject)), r.b);
r = await call('tk-plumb', { action: 'load', keys: ['bids'] });
ok('28 …and they see it on the portal (entered by GrayCo), without GrayCo\'s names', (r.b.data.bids || []).some(x => x.source === 'manual' && x.amount === 8800 && !x.enteredBy));
r = await call('tk-owner', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: 'Pat Homeowner', email: 'homeowner@cust.test', amount: 100, invite: true });
ok('29 never an invite to a customer\'s e-mail (a CRM lead)', r.code === 200 && r.b.invite.state === 'refused' && !MAIL.some(x => (x.to || []).includes('homeowner@cust.test')), r.b.invite);
r = await call('tk-field', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: 'X', amount: 1 });
ok('30 other staff cannot add a bid (403)', r.code === 403);
r = await call('tk-owner', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: '', amount: 1 });
ok('31 company is required', r.code === 400);

/* ═══ ⏸ data-entry mode: the invite goes out like every bid-site invite (owner 11/20, BIDINVITE); e-mail off → held ═══ */
W.H.cset('gc_automation_pause', { on: true, why: 'data entry (test)' }); PAUSE.reset && PAUSE.reset();
m0 = MAIL.length;
r = await call('tk-owner', { action: 'bid-manual', kind: 'mquotes', jobId: 'J1', company: 'Cool Air HVAC Supply', contact: 'Cora Cool', email: 'cora@coolair.test', trade: 'HVAC', amount: 22000, leadTime: '2 weeks', validUntil: DAY(20), via: 'email', invite: true,
  lines: [{ desc: 'Condenser 3 ton', qty: 2, unitPrice: 6000 }, { desc: 'Air handler', qty: 2, unitPrice: 5000 }] });
const MQ = r.b.record || {};
const cm = MAIL.slice(m0).find(x => (x.to || []).includes('cora@coolair.test'));
ok('32 data-entry mode ON: the manual quote is saved and the invite still goes out (a sub / supplier invite, owner 11/20): a supplier sign-up link (as=supplier) for this job', r.code === 200 && MQ.source === 'manual' && MQ.lines.length === 2 && MQ.total === 22000 && r.b.invite.state === 'sent' && !!cm && /as=supplier/.test(html(cm).replace(/&amp;/g, '&')), r.b.invite);
process.env.PORTAL_MAIL_OFF = '1';
m0 = MAIL.length;
r = await call('tk-owner', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: 'Frost Mechanical', email: 'fay@frostmech.test', trade: 'HVAC', amount: 18000, via: 'phone', invite: true });
const FQ = r.b.record || {};
ok('33 bid-site e-mail OFF (PORTAL_MAIL_OFF): the invite is HELD — nothing sent — and it says so', r.code === 200 && r.b.invite.state === 'held' && /e-mail is off/.test(r.b.invite.why) && !MAIL.slice(m0).some(x => (x.to || []).includes('fay@frostmech.test')) && rowsOf('invites').some(x => x.email === 'fay@frostmech.test' && x.data.heldAt), r.b.invite);
delete process.env.PORTAL_MAIL_OFF; W.H.cset('gc_automation_pause', { on: false }); PAUSE.reset && PAUSE.reset();
r = await call('tk-office', { action: 'bid-invite', kind: 'bids', id: FQ.id });
ok('33b e-mail on → 📨 Invite (a person\'s click) sends it; both tries kept on the bid', r.code === 200 && r.b.invite.state === 'sent' && MAIL.slice(m0).some(x => (x.to || []).includes('fay@frostmech.test') && /invited you to bid/.test(x.subject)) && rowData('bids/' + FQ.id).inviteLog.length === 2, r.b);

/* ═══ sign-up links the manual bid ═══ */
const tokOf = e => rowsOf('invites').find(x => x.email === e).data.token;
r = await call('', { action: 'register', email: 'new@deltaplumb.test', password: 'Delta-Pass-1', invite: tokOf('new@deltaplumb.test'), job: 'J1', profile: { description: 'We do this trade on commercial and multifamily jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Gus Gas', company: 'Delta Plumbing & Gas', phone: '901-555-0199', businessCity: 'Memphis', businessState: 'TN', trades: ['Plumbing'] } });
const du = rowsOf('users').find(x => x.email === 'new@deltaplumb.test');
const linked = rowData('bids/' + MB.id);
ok('34 the invited company signs up with the invite link → its manual bid is on the new account (who / when kept)', r.code === 200 && du && linked.userId === du.id && /invite/.test(linked.linkedVia) && linked.source === 'manual' && linked.log.length === 2, { r: r.b, l: linked && [linked.userId, linked.linkedVia] });
TOK['tk-delta'] = 'new@deltaplumb.test'; ACC['new@deltaplumb.test'].id = du.data.authUserId;
r = await call('tk-delta', { action: 'load', keys: ['bids'] });
const db = (r.b.data.bids || []).find(x => x.id === MB.id) || {};
ok('35 they see it on the portal with the parts GrayCo accepted (rough-in) and declined (fixtures)', db.partState && db.partState['l:m1'].state === 'accepted' && db.partState['l:m2'].state === 'declined' && !db.acceptLog && !db.enteredBy, db);
putRow('subdocs', du.id, { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: k, type: k, fileName: k + '.pdf', expirationDate: DAY(200) })) }, { user_id: du.id });   /* papers on file: the lock itself answers */
r = await call('tk-delta', { action: 'save', key: 'bids', upsert: [Object.assign({}, db, { amount: 1 })] });
ok('36 they cannot change what GrayCo entered / decided (409)', r.code === 409 && rowData('bids/' + MB.id).amount === 12500, r);
/* a sign-up with the same e-mail (no invite link) → linked once the e-mail is confirmed */
const SPX = require(path.join(FN, 'subportal.js'))._hub.bidmanual;
r = await call('tk-owner', { action: 'bid-manual', kind: 'bids', jobId: 'J1', company: 'Hot Air HVAC', email: 'hal@hotair.test', trade: 'HVAC', amount: 30000, invite: false });
const HB = r.b.record;
ok('37 "invite" unticked → saved, no invite sent', r.code === 200 && !r.b.invite && !MAIL.some(x => (x.to || []).includes('hal@hotair.test')), r.b);
r = await call('', { action: 'register', email: 'hal@hotair.test', password: 'HotAir-Pass-1', profile: { description: 'We do this trade on commercial and multifamily jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Hal Hot', company: 'Hot Air HVAC', phone: '901-555-0177', businessCity: 'Memphis', businessState: 'TN', trades: ['HVAC'] } });
ok('38 a self sign-up (same e-mail) is not linked before the e-mail is confirmed', r.code === 200 && !rowData('bids/' + HB.id).userId, rowData('bids/' + HB.id));
{ const C = require('crypto'), row = rowsOf('users').find(x => x.email === 'hal@hotair.test'), tok = C.randomBytes(32).toString('base64url');
  row.data.emailVerify = { hash: C.createHash('sha256').update(tok).digest('hex'), exp: new Date(Date.now() + 864e5).toISOString() }; await call('', { action: 'signup-confirm', token: tok }); }
const hu = rowsOf('users').find(x => x.email === 'hal@hotair.test');
ok('39 …and linked once confirmed', rowData('bids/' + HB.id).userId === hu.id && /same e-mail/.test(rowData('bids/' + HB.id).linkedVia), rowData('bids/' + HB.id));
/* the PO follows: nothing accepted any more → the draft PO is cancelled (kept, never deleted) */
r = await call('tk-owner', { action: 'bid-parts', kind: 'mquotes', id: 'mq1', reopen: ['l:a', 'l:b', 'l:c'] });
pos = W.H.cget ? W.H.cget('gc_supplier_pos') : null; if (typeof pos === 'string') pos = JSON.parse(pos);
const PO2 = (pos || []).find(p => p.id === 'PO_mq_mq1');
ok('40 every line reopened → status submitted again; the draft PO cancelled (kept); the history has all 3 steps (the page save added none)', r.code === 200 && rowData('mquotes/mq1').status === 'submitted' && PO2 && PO2.status === 'cancelled' && rowData('mquotes/mq1').acceptLog.length === 3, { po: PO2, l: rowData('mquotes/mq1').acceptLog.length });
const fails = R.filter(x => !x).length;
console.log(fails ? 'FAILED ' + fails + ' of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(fails ? 1 : 0);
