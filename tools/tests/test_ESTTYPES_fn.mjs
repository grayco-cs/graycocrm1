// test_ESTTYPES_fn.mjs <build-dir> — patch ESTTYPES on the REAL bid-hub.js (qaa_world's in-memory Supabase; made-up people / jobs; offline).
// Owner 12/9: "any PM can post line items / trades for any jobs on the portal as bid items." Posting BID ITEMS (selected scopes): Owners,
// executives, the office, estimators and ANY project manager — by role, never a name. Field roles (superintendent / foreman) cannot.
// The whole-job post and awarding keep their old rules. Only the selected trades go up; a second post adds, never drops a scope.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
W.install();
const F = W.fns(BUILD);
W.H.resetCloud(); W.H.cset('leads', []);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' },
  { id: 'c2', name: 'Job Pm', email: 'pm@grayco-cs.com', role: 'Project Manager' },
  { id: 'c3', name: 'Other Pm', email: 'pm2@grayco-cs.com', role: 'Project Manager' },
  { id: 'c4', name: 'Field Super', email: 'super@grayco-cs.com', role: 'Superintendent' },
  { id: 'c5', name: 'Field Lead', email: 'fore@grayco-cs.com', role: 'Foreman' },
  { id: 'c6', name: 'Desk Staff', email: 'desk@grayco-cs.com', role: 'Office Manager' }]);
W.H.cset('projects', [{ id: 'P1', name: 'Demo Ground Up', address: '1 Demo Rd', autoPO: 'Q901', status: 'active', pm: 'Job Pm' }]);
DB.gc_staff.push({ email: 'owner@grayco-cs.com', role: 'admin', active: true }, { email: 'pm@grayco-cs.com', role: 'staff', active: true }, { email: 'pm2@grayco-cs.com', role: 'staff', active: true },
  { email: 'super@grayco-cs.com', role: 'staff', active: true }, { email: 'fore@grayco-cs.com', role: 'staff', active: true }, { email: 'desk@grayco-cs.com', role: 'staff', profile: 'office', active: true });
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const hub = async (who, method, q, body) => { const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, who);
  try { const o = await F.hub.handler({ httpMethod: method, headers: {}, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : '' }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BI._test.staffAuth = ra; } };
const P = (email, name, x) => Object.assign({ email, name, admin: false, role: 'staff' }, x || {});
const OWNER = P('owner@grayco-cs.com', 'Demo Owner', { admin: true, role: 'admin' }), PM = P('pm@grayco-cs.com', 'Job Pm'), PM2 = P('pm2@grayco-cs.com', 'Other Pm'),
  SUPER = P('super@grayco-cs.com', 'Field Super'), FORE = P('fore@grayco-cs.com', 'Field Lead'), DESK = P('desk@grayco-cs.com', 'Desk Staff');
const items = (...t) => t.map(x => ({ trade: x, scope: '• ' + x + ' scope — 1 lump sum', lines: 1 }));
const body = (x) => Object.assign({ op: 'postjob', pid: 'P1', estId: 'E1', title: 'Demo Ground Up', address: '1 Demo Rd', projectName: 'Q901 · Demo Ground Up', po: 'Q901', files: [], links: [] }, x);

/* the role reader */
const role = async who => { const w = Object.assign({ office: /office/.test(s(who.prof)) }, who); return F.hub._test.bidItemRole(w); };
const s = v => (v == null ? '' : String(v));
ok('bidItemRole: a PM who is not on the job → pm', (await role(PM2)) === 'pm');
ok('bidItemRole: superintendent / foreman → none', (await role(SUPER)) === '' && (await role(FORE)) === '');

/* A. any PM posts bid items for a job they are not PM on */
let r = await hub(PM2, 'POST', {}, body({ trades: ['Framing'], bidItems: items('Framing') }));
const jid = r.j && r.j.jobId, job = jid ? rowData('jobs/' + jid) : null;
ok('A1 a PM (not this job’s PM) posts the Framing bid item → 200', r.code === 200 && !!jid, r);
ok('A2 only the selected trade goes up, with its scope; the record says who / by role', job && job.tradesSought === 'Framing' && job.tradeScopes.length === 1 && /Framing scope/.test(job.tradeScopes[0].scope) && job.bidItemsPosted[0].role === 'pm' && job.bidItemsPosted[0].by === 'pm2@grayco-cs.com', job && { t: job.tradesSought, ts: job.tradeScopes, bp: job.bidItemsPosted });
ok('A3 a bid-items post is private (invited subs) and the scope line names only the bid items', job && job.visibility === 'private' && /^Bid items: Framing/.test(job.scope), job && { v: job.visibility, s: job.scope });
r = await hub(PM2, 'POST', {}, body({ trades: ['Concrete'], bidItems: items('Concrete') }));
const j2 = rowData('jobs/' + jid);
ok('A4 a second post adds Concrete to the same bid job (never a second job, Framing kept)', r.code === 200 && r.j.jobId === jid && /Framing/.test(j2.tradesSought) && /Concrete/.test(j2.tradesSought) && j2.tradeScopes.length === 2, { r: r.j, t: j2 && j2.tradesSought });
/* B. field roles */
r = await hub(SUPER, 'POST', {}, body({ trades: ['Drywall'], bidItems: items('Drywall') }));
ok('B1 a superintendent cannot post bid items (403)', r.code === 403, r);
r = await hub(FORE, 'POST', {}, body({ trades: ['Drywall'], bidItems: items('Drywall') }));
ok('B2 a foreman cannot post bid items (403)', r.code === 403, r);
ok('B3 nothing changed for the refused posts', !/Drywall/.test(rowData('jobs/' + jid).tradesSought));
/* C. other roles */
r = await hub(DESK, 'POST', {}, body({ jobId: jid, trades: ['Roofing'], bidItems: items('Roofing') }));
ok('C1 the office posts bid items', r.code === 200, r);
r = await hub(PM, 'POST', {}, body({ jobId: jid, trades: ['Masonry'], bidItems: items('Masonry') }));
ok('C2 the job’s own PM posts bid items', r.code === 200, r);
/* D. only this action is opened */
W.H.cset('projects', [{ id: 'P1', name: 'Demo Ground Up', address: '1 Demo Rd', autoPO: 'Q901', status: 'active', pm: 'Job Pm' }, { id: 'P2', name: 'Another Demo Job', address: '2 Demo Rd', status: 'active', pm: 'Job Pm' }]);
r = await hub(PM2, 'POST', {}, { op: 'postjob', pid: 'P2', title: 'Another Demo Job', address: '2 Demo Rd', trades: ['Drywall'], files: [], links: [] });
ok('D1 the whole-job post (no bid items) keeps its rule: a PM not on that job is refused', r.code === 403, r);
putRow('bids', 'b1', { id: 'b1', jobId: jid, userId: 'u_a', userEmail: 'a@sub.test', userCompany: 'Demo Framers', trade: 'Framing', amount: 42000 }, { job_id: jid, user_id: 'u_a' });
r = await hub(PM2, 'POST', {}, { op: 'award', jobId: jid, bidId: 'b1' });
ok('D2 awarding keeps its rule (a PM gets no award rights from posting bid items)', r.code === 403, r);
r = await hub(OWNER, 'GET', { subbids: jid });
ok('D3 the received sub bids come back for the estimate line (staff)', r.code === 200 && (r.j.bids || []).some(b => b.amount === 42000 && /Framing/i.test(b.trade || 'Framing')), r.j);
console.log(R.filter(Boolean).length + '/' + R.length + (R.every(Boolean) ? ' ALL PASS' : ' SOME FAIL'));
process.exit(R.every(Boolean) ? 0 : 1);
