// test_AWARDWON_fn.mjs <build-dir>: owner 12/23 "We don't send awards emails to subs if we used their bid for our bid … No award emails or texts until it's
// actually awarded to us and them." The real bid site + CRM server code: use a sub's bid while bidding (both ways it can be done) → nothing leaves, the sub still
// sees "sent"; win the job → the picked sub gets ONE award e-mail, the others none; win / press again → no second one. Supplier quotes the same. Made-up data.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
W.install();
/* e-mail on (a test key), captured where it would reach Resend */
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { if (String(url).indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; } return f0(url, init); };
process.env.RESEND_API_KEY = 'test-mail-key'; delete process.env.PORTAL_MAIL_OFF; process.env.CUST_QUIET_OFF = '1'; delete process.env.TWILIO_ACCOUNT_SID;
const F = W.fns(BUILD);
const FN = path.join(BUILD, 'netlify/functions');
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false });
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }, { id: 'c2', name: 'Pat Pm', email: 'pm@grayco-cs.com', role: 'Project Manager' }]);
W.H.cset('projects', [{ id: 'P1', name: 'Demo Clinic Remodel', address: '1 Demo Rd', autoPO: 'Q601', status: 'active' }]);
W.H.cset('gc_supplier_pos', []);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true }, { email: 'pm@grayco-cs.com', name: 'Pat Pm', role: 'staff', active: true }, { email: 'est@grayco-cs.com', name: 'Other Staff', role: 'staff', active: true });
const staffRow = (id, email, name) => putRow('users', id, { id, email, name, phone: '901-555-0100', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email });
staffRow('st_owner', 'owner@grayco-cs.com', 'Demo Owner'); staffRow('st_pm', 'pm@grayco-cs.com', 'Pat Pm');
const sub = (id, email, company, x) => putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, name: company + ' Contact', company, trades: ['Drywall'], authUserId: 'auth-' + id }, x || {}), { user_id: id, email });
sub('u_a', 'a@sub.test', 'Alpha Drywall'); sub('u_b', 'b@sub.test', 'Beta Drywall', { lang: 'es' }); sub('u_sup', 'q@supply.test', 'Demo Supply', { role: 'supplier', crmVendorId: 'V1' });
const job = (id, x) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), pmId: 'st_pm', estimatorId: 'st_owner', grayCoRole: 'gc', tradesSought: 'Drywall', createdAt: now }, x), { job_id: id });
job('J_PUB', { title: 'Demo Clinic Remodel', crmProjectId: 'P1', poNumber: 'Q601', suppliersCanQuote: true, materialList: '200 sheets 5/8 Type X @ $14.50 ea\n40 boxes screws', budget: 250000, estValue: 199000, ourBid: 210000 });
job('J_PRIV', { title: 'Private Office Fit-out', visibility: 'private' });
job('J_PRIV2', { title: 'Another Private Job', visibility: 'private' });
job('J_WON', { title: 'Won School Job', suppliersCanQuote: true });
job('J_LOST', { title: 'Lost Church Job' });
job('J_LOST2', { title: 'Second Lost Job' });
putRow('bids', 'b_a', { id: 'b_a', jobId: 'J_WON', userId: 'u_a', userEmail: 'a@sub.test', userCompany: 'Alpha Drywall', amount: 50000 }, { job_id: 'J_WON', user_id: 'u_a' });
putRow('bids', 'b_b', { id: 'b_b', jobId: 'J_WON', userId: 'u_b', userEmail: 'b@sub.test', userCompany: 'Beta Drywall', amount: 52000 }, { job_id: 'J_WON', user_id: 'u_b' });
putRow('bids', 'b_l', { id: 'b_l', jobId: 'J_LOST', userId: 'u_a', userEmail: 'a@sub.test', userCompany: 'Alpha Drywall', amount: 9000 }, { job_id: 'J_LOST', user_id: 'u_a' });
putRow('bids', 'b_l2', { id: 'b_l2', jobId: 'J_LOST2', userId: 'u_a', userEmail: 'a@sub.test', userCompany: 'Alpha Drywall', amount: 9100 }, { job_id: 'J_LOST2', user_id: 'u_a' });
putRow('bids', 'b_p', { id: 'b_p', jobId: 'J_PUB', userId: 'u_a', userEmail: 'a@sub.test', userCompany: 'Alpha Drywall', amount: 61000 }, { job_id: 'J_PUB', user_id: 'u_a' });
putRow('mquotes', 'mq_w', { id: 'mq_w', jobId: 'J_WON', userId: 'u_sup', userEmail: 'q@supply.test', userCompany: 'Demo Supply', status: 'accepted', lines: [{ id: 'l1', desc: 'Type X board 5/8', spec: 'ASTM C1396', qty: 200, unit: 'sht', unitPrice: 14.5, total: 2900 }], total: 2900, leadTime: '1 week' }, { job_id: 'J_WON', user_id: 'u_sup' });
TOK['tk-owner'] = 'owner@grayco-cs.com'; TOK['tk-pm'] = 'pm@grayco-cs.com'; TOK['tk-a'] = 'a@sub.test'; TOK['tk-b'] = 'b@sub.test'; TOK['tk-sup'] = 'q@supply.test';
['a@sub.test', 'b@sub.test', 'q@supply.test'].forEach((e, i) => { ACC[e] = { pw: 'x', id: 'auth-' + ['u_a', 'u_b', 'u_sup'][i] }; });
ACC['owner@grayco-cs.com'] = { pw: 'x', id: 'auth-owner' }; ACC['pm@grayco-cs.com'] = { pw: 'x', id: 'auth-pm' };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.8.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const BI = require(path.join(FN, 'bid-inbox.js'));
const hub = async (who, method, q, body) => { const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, who);
  try { const o = await F.hub.handler({ httpMethod: method, headers: {}, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : '' }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BI._test.staffAuth = ra; } };
const OWNER = { email: 'owner@grayco-cs.com', name: 'Demo Owner', admin: true, role: 'admin' }, PM = { email: 'pm@grayco-cs.com', name: 'Pat Pm', admin: false, role: 'staff' }, OTHER = { email: 'est@grayco-cs.com', name: 'Other Staff', admin: false, role: 'staff' };
const mailTo = e => MAIL.filter(m => (m.to || []).includes(e));
const settle = () => new Promise(r => setTimeout(r, 30));


const JW = require(path.join(FN, '_lib/jobwon.js')), BM = require(path.join(FN, '_lib/bidmail.js')), raw = (c, id) => rowData(c + '/' + id);
const fresh = () => JW.reset(); F.sp._photoshare.fresh();
W.H.cset('projects', [{ id: 'P1', name: 'Demo Clinic Remodel', address: '1 Demo Rd', autoPO: 'Q601', status: 'active' }, { id: 'P2', name: 'Demo Library', address: '2 Demo Rd', status: 'estimating' }]);
W.H.cset('leads', [{ id: 'LD1', name: 'Demo Gym', stage: 'Bid Sent' }]);
job('J_LIB', { title: 'Demo Library', crmProjectId: 'P2', suppliersCanQuote: true }); job('J_GYM', { title: 'Demo Gym', crmLeadId: 'LD1' });
const PAPERS = id => putRow('subdocs', id, { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: 'd' + k, type: k, fileName: k + '.pdf', fileRef: 'u/' + id + '/' + k + '.pdf', expirationDate: k === 'w9' ? null : DAY(200) })) }, { user_id: id }); PAPERS('u_a'); PAPERS('u_b');
const bid = (id, j, u, amt, x) => putRow('bids', id, Object.assign({ id, jobId: j, userId: u, userEmail: u === 'u_a' ? 'a@sub.test' : 'b@sub.test', userCompany: u, trade: 'Drywall', amount: amt, submittedAt: now, docs: [{ name: 'bid.pdf' }] }, x || {}), { job_id: j, user_id: u });
bid('x1', 'J_LIB', 'u_a', 40000); bid('x2', 'J_LIB', 'u_b', 45000); bid('y1', 'J_GYM', 'u_a', 9000);
putRow('mquotes', 'q1', { id: 'q1', jobId: 'J_LIB', userId: 'u_sup', userEmail: 'q@supply.test', userCompany: 'Demo Supply', status: 'submitted', lines: [{ id: 'l1', desc: 'Board', qty: 10, unit: 'sht', unitPrice: 10, total: 100 }], total: 100 }, { job_id: 'J_LIB', user_id: 'u_sup' });
const seen = async (tok, id) => { const r = await call(tok, { action: 'load', keys: ['bids', 'mquotes'] }); const b = JSON.stringify(r.b); const all = []; (function w(o){ if (!o || typeof o !== 'object') return; if (o.id === id) all.push(o); Object.values(o).forEach(w); })(r.b); return { row: all[0], raw: b, code: r.code || r.status }; };
/* 1. the rule */
ok('won: a CRM job approved / active, the bid site ✔ Won, a won lead', JW.won({ id: 'a', crmProjectId: 'P1' }, { projects: [{ id: 'P1', status: 'active' }] }) && JW.won({ id: 'a', status: 'won' }, {}) && JW.won({ id: 'a', crmLeadId: 'l' }, { leads: [{ id: 'l', stage: 'Won' }] }));
ok('not won: bidding / estimating / lost / no link / lists not loaded', !JW.won({ id: 'a', crmProjectId: 'P' }, { projects: [{ id: 'P', status: 'estimating' }] }) && !JW.won({ id: 'a' }, {}) && !JW.won({ id: 'a', status: 'lost', crmProjectId: 'P' }, { projects: [{ id: 'P', status: 'active' }] }) && !JW.won({ id: 'a', crmProjectId: 'P' }, null));
/* 2. the CRM's button while bidding */
let r = await hub(OWNER, 'POST', {}, { op: 'award', jobId: 'J_LIB', source: 'portal', id: 'x1', on: true, trade: 'Drywall', mail: true, mailAgain: true, pm: { name: 'Pat Pm', email: 'pm@grayco-cs.com' }, exclusions: ['Taping — not in your bid'] }); await settle();
ok('CRM: use a bid before we win → selected, not awarded, and it says nothing was sent', r.code === 200 && r.j.selected === true && r.j.awarded === false && /not won/.test(r.j.mail.skipped), r);
ok('no e-mail to anyone', MAIL.length === 0, MAIL.map(m => m.subject));
ok('the other bid stays open (not "Not selected")', !raw('bids', 'x2').rejected);
/* 3. the bid site's Accept while bidding: the new and the old button, and a supplier quote */
r = await call('tk-owner', { action: 'bid-parts', kind: 'bids', id: 'y1', accept: ['all', 'f:0', 'f:bid.pdf'] }); if (r.code !== 200) { const pv = await call('tk-owner', { action: 'bid-parts', kind: 'bids', id: 'y1', preview: true }); r = await call('tk-owner', { action: 'bid-parts', kind: 'bids', id: 'y1', accept: pv.b.parts.map(p => p.key) }); }
ok('bid site: ✓ Accept before we win → accepted for us', raw('bids', 'y1').accepted === true, [r, raw('bids', 'y1')]); await settle();
r = await call('tk-owner', { action: 'bid-parts', kind: 'mquotes', id: 'q1', accept: ['l:l1'] }); await settle();
ok('a supplier quote accepted before we win', /accepted/.test(raw('mquotes', 'q1').status), [r, raw('mquotes', 'q1')]);
ok('still no e-mail to anyone', MAIL.length === 0, MAIL.map(m => m.subject));
/* 4. what they see */
let v = await seen('tk-a', 'x1'); ok('the sub still sees "sent", nothing about accepted / awarded / picked', v.row && !v.row.accepted && !/awardHeld|awardPm|Pat Pm/.test(JSON.stringify(v.row)), v.row || v.raw.slice(0, 300));
v = await seen('tk-sup', 'q1'); ok('the supplier too', v.row && v.row.status === 'submitted', v.row || v.raw.slice(0, 300));
let h = await BM.heldQuotes(); ok('the ten-minute check sends nothing while we are bidding', h.sent === 0 && h.waiting === 1 && MAIL.length === 0, h);
/* 5. we win */
W.H.cset('projects', [{ id: 'P1', name: 'Demo Clinic Remodel', status: 'active' }, { id: 'P2', name: 'Demo Library', address: '2 Demo Rd', status: 'approved', autoPO: 'Q777' }]); fresh();
r = await hub(OWNER, 'POST', {}, { op: 'award', jobId: 'J_LIB', source: 'portal', id: 'x1', on: true, auto: true, trade: 'Drywall', po: 'Q777' }); await settle();
ok('job won → awarded', r.code === 200 && r.j.awarded === true, r); let a = mailTo('a@sub.test');
ok('one award e-mail to the picked sub, with their PM and the question', a.length === 1 && /Awarded/.test(a[0].subject) && /Pat Pm/.test(a[0].html) && /Taping/.test(a[0].html), a.map(m => [m.subject, m.html.slice(0, 900)]));
ok('none to the other bidder', mailTo('b@sub.test').length === 0);
v = await seen('tk-a', 'x1'); ok('now the sub sees it', v.row && v.row.accepted === true, v.row);
r = await hub(OWNER, 'POST', {}, { op: 'award', jobId: 'J_LIB', source: 'portal', id: 'x1', on: true, auto: true, trade: 'Drywall' }); await settle(); ok('asked again → no second e-mail', mailTo('a@sub.test').length === 1);
h = await BM.heldQuotes(); await settle(); ok('the supplier gets one too', h.sent === 1 && mailTo('q@supply.test').length === 1, h); h = await BM.heldQuotes(); ok('once', h.sent === 0 && mailTo('q@supply.test').length === 1, h);
/* 6. a job already ours: Award works as before */
MAIL.length = 0; r = await hub(OWNER, 'POST', {}, { op: 'award', jobId: 'J_PUB', source: 'portal', id: 'b_p', on: true, trade: 'Drywall', mail: true }); await settle();
ok('a job we already have: 🏆 Award e-mails at once', r.j.awarded === true && r.j.mail.sent === true && mailTo('a@sub.test').length === 1, r);
/* 7. an old pick (made before this rule) on a job won now: no surprise e-mail */
bid('z1', 'J_LIB', 'u_b', 1000, { trade: 'Paint', accepted: true }); MAIL.length = 0; r = await hub(OWNER, 'POST', {}, { op: 'award', jobId: 'J_LIB', source: 'portal', id: 'z1', on: true, auto: true, trade: 'Paint' }); await settle(); ok('an old pick is awarded without an e-mail', r.j.awarded === true && MAIL.length === 0, [r, MAIL.map(m => m.subject)]);
/* 8. undo */
r = await hub(OWNER, 'POST', {}, { op: 'award', jobId: 'J_GYM', source: 'portal', id: 'y1', on: false }); ok('↩ do not use this bid → open again, nothing waits', r.code === 200 && !raw('bids', 'y1').accepted && !raw('bids', 'y1').awardHeld, raw('bids', 'y1'));
console.log('AWARDWON ' + R.filter(Boolean).length + '/' + R.length); process.exit(R.every(Boolean) ? 0 : 1);
