// test_OWNRULES_fn.mjs [worktree] — patch OWNRULES (the owner's decisions of 12/9), the server side and the shared rules. Node only;
// everything mocked (Supabase REST: an in-memory gc_kv; Resend / Twilio: recorded, never sent). Made-up people by title, made-up jobs.
//   1. the rules (_lib/ownrules.js): change-order kinds and steps, the margin lines (insurance 30 / others 20 / the job's expected %),
//      the margin from the CRM's numbers (no contract / no costs → skipped; the lower of actual and projected), the alert decision
//      (once; again after a further 5 points; after it recovered and dropped again), the Owners' nudge record, the Friday lines
//   2. portal.js: a change order waits on the job's PM only (final, never an Owner's step), no PM → the office; a GC change order the
//      same; other kinds (APPRTRUST): an invoice → the PM (final), no one on the job → the office, a legal paper keeps the admin step
//   3. approving: the PM's approval is final; with no PM the office approves (final); a PM of another job is refused
//   4. the 7 AM digest's "who gets what" (auto-digest collect): no change order in an Owner's box (unless he is the PM); the office has
//      the no-PM one; an old change order left at the admin step goes to the office, not the Owners
//   5. the server helper for the office's lead assignment: ONE record for the Owners (by role — not an Executive), never twice
// Usage: node tools/tests/test_OWNRULES_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'URL', 'DEPLOY_PRIME_URL', 'APPR_PING_OFF', 'PORTAL_MAIL_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } }

const KV = new Map(), SENT = [];
const EM = { o1: 'owner-a@grayco-cs.com', o2: 'owner-b@grayco-cs.com', ex: 'exec-a@grayco-cs.com', pm: 'pm-a@grayco-cs.com', pm2: 'pm-b@grayco-cs.com', off: 'office-a@grayco-cs.com' };
const STAFF = { [EM.o1]: ['admin', 'Owner Alpha'], [EM.o2]: ['admin', 'Owner Beta'], [EM.off]: ['office', 'Office Demo'], [EM.pm]: ['Project Manager', 'Demo PM'], [EM.pm2]: ['Project Manager', 'Second PM'] };
const USERS = [
  { id: 'u1', name: 'Owner Alpha', email: EM.o1, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Owner Beta', email: EM.o2, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Exec Demo', email: EM.ex, role: 'Admin', adminTier: 'executive', active: true },
  { id: 'u4', name: 'Office Demo', email: EM.off, role: 'Office', active: true },
  { id: 'u5', name: 'Demo PM', email: EM.pm, role: 'Project Manager', title: 'Project Manager', active: true },
  { id: 'u6', name: 'Second PM', email: EM.pm2, role: 'Project Manager', active: true }];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_staff') return J(200, Object.keys(STAFF).map(x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] })));
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => decodeURIComponent(x).replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = decodeURIComponent(kq.replace(/^eq\./, '')); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = decodeURIComponent(kq.replace(/^eq\./, ''));
      if (m === 'PATCH') { const r = KV.get(key), at = decodeURIComponent((u.searchParams.get('updated_at') || '').replace(/^eq\./, '')); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at || new Date(Date.now() + Math.random()).toISOString() }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  SENT.push({ host: u.host, body: String(init.body || '').slice(0, 300) });
  return J(200, { id: 'x' + SENT.length, sid: 'SM' + SENT.length });
};

const R = require(path.join(SRC, '_lib/ownrules.js'));
console.log('1. the rules');
ok(['sign_change_order', 'gcp_co_contract', 'gcp_co_nudge', 'sign_co_nudge', 'co', 'change_order', { kind: 'sign_change_order' }].every(R.isCoKind), 'change-order kinds: the portal signature, a GC change order, the nudges');
ok(!['final_invoice', 'sign_contract', 'gcp_coi', 'contract', 'portal_docs', 'company_docs', 'coi', ''].some(R.isCoKind), 'not change orders: invoices, contracts, a COI, the portal notice');
ok(JSON.stringify(R.coSteps({ name: 'Demo PM', email: EM.pm })) === '["pm"]' && JSON.stringify(R.coSteps(null)) === '["office"]' && JSON.stringify(R.coSteps('Owner Alpha')) === '["pm"]', 'steps: the PM (final) · no PM → the office · an Owner who is the PM keeps it');
let t = R.threshold({}, true), t2 = R.threshold({}, false), t3 = R.threshold({ expectedMargin: 18 }, false), t4 = R.threshold({ expectedMargin: '25' }, true), t5 = R.threshold({ expectedMargin: 0 }, false), t6 = R.threshold({ expectedMargin: 150 }, false);
ok(t.pct === 30 && t.why === 'insurance' && t2.pct === 20 && t2.why === 'standard', 'lines: insurance 30 %, every other job 20 %', [t, t2]);
ok(t3.pct === 18 && t3.why === 'expected' && t4.pct === 25 && t5.pct === 20 && t6.pct === 20, 'the job\'s expected margin replaces the line (18 % commercial; 25 % on an insurance job); empty / 0 / nonsense → the standard line', [t3, t4, t5, t6]);
ok(R.marginOf({ revenue: 0, costs: 5000 }) === null && R.marginOf({ revenue: 10000, costs: 0 }) === null && R.marginOf({}) === null, 'no contract or no costs → skipped (null)');
let m = R.marginOf({ revenue: 10000, costs: 8500 }), m2 = R.marginOf({ revenue: 10000, costs: 7000, projMargin: 12.34 }), m3 = R.marginOf({ revenue: 10000, costs: 9000, projMargin: 25 });
ok(m.pct === 15 && m.which === 'actual' && m2.pct === 12.3 && m2.which === 'projected' && m2.actual === 30 && m3.pct === 10 && m3.which === 'actual', 'the margin: actual (15 %), the lower of actual and projected', [m, m2, m3]);
const D = (prev, pct, line) => R.decide(prev, pct == null ? null : { pct }, line);
let prev = null, seq = [];
[[25, 20], [15, 20], [13, 20], [10.5, 20], [10, 20], [21, 20], [19, 20], [17, 18]].forEach(([p, L]) => { const a = D(prev, p, L); seq.push(a);
  if (a === 'alert' || a === 'realert') prev = { alertPct: p, recovered: false }; else if (a === 'recover') prev = Object.assign({}, prev, { recovered: true }); });
ok(seq.join(',') === 'none,alert,none,none,realert,recover,alert,none', 'alerts: 25 none · 15 alert · 13 none · 10.5 none · 10 again (5 more points) · 21 recovered · 19 alert again · 17 vs 18 none (not 5 more)', seq);
ok(D(null, null, 20) === 'skip' && D(null, 19.9, 20) === 'alert' && D(null, 20, 20) === 'none', 'skipped with no numbers; exactly on the line is not under it');
const nt = R.assignNudgeTask({ lead: { id: 'L-1', name: 'Testcove Siding' }, to: 'Demo PM', toTitle: 'Project Manager', by: 'Office Demo', owners: [EM.o1, EM.o2, EM.o1] });
ok(nt.label === 'Office assigned Testcove Siding to Demo PM (Project Manager)' && nt.kind === 'given' && nt.fyi && nt.asgNudge && nt.linkLead === 'L-1' && JSON.stringify(nt.assignees) === JSON.stringify([EM.o1, EM.o2]), 'the nudge: "Office assigned <lead> to <name> (<title>)", a given To-Do for the Owners, linked to the lead', nt);
ok(nt.id === R.assignNudgeTask({ lead: { id: 'L-1' }, to: 'demo pm' }).id && nt.id !== R.assignNudgeTask({ lead: { id: 'L-1' }, to: 'Second PM' }).id, 'one record per lead + assignee (the same pick never twice)');
ok(JSON.stringify(R.ownerEmails(USERS)) === JSON.stringify([EM.o1, EM.o2]), 'Owners by role: Admin / owner — not an Executive, not the office', R.ownerEmails(USERS));
const fl = R.fridayLines([Object.assign({}, nt, { addedAt: '2026-12-08T15:00:00Z' }), Object.assign({}, nt, { id: 'old', addedAt: '2026-11-01T15:00:00Z' }),
  { id: 'OWNM_P1', ownMargin: true, pid: 'P1', label: 'Margin alert: A', alertPct: 12, done: false }, { id: 'OWNM_P2', ownMargin: true, pid: 'P2', label: 'Margin alert: B', alertPct: 4, done: false }, { id: 'OWNM_P3', ownMargin: true, pid: 'P3', label: 'x', done: true }], '2026-12-04T00:00:00Z');
ok(fl.assigned.length === 1 && fl.assigned[0].text === nt.label && fl.needsOwner.map(x => x.pid).join(',') === 'P2,P1', 'the Friday lines: the week\'s "Office assigned …" lines; Needs an Owner = the open margin alerts, worst first', fl);

console.log('2. portal.js: who a change order waits on');
const P = require(path.join(SRC, 'portal.js')), C = P._core;
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
function world(){
  KV.clear(); SENT.length = 0;
  setKv('users', USERS); setKv('gc_office_tasks', []); setKv('gc_approval_queue', []);
  setKv('projects', [{ id: 'P1', name: 'Testcove Kitchen', pm: 'Demo PM', status: 'active', contract: 40000 }, { id: 'P2', name: 'Testcove Porch', pm: '', status: 'active', contract: 9000 }, { id: 'P3', name: 'Testcove Roof', pm: 'Owner Alpha', status: 'active', contract: 22000 }]);
}
world();
const Q = async (id, kind, pid, pm) => { await C.queueApproval({ id, kind, pid, jobName: pid, pm, to: 'cust-' + id + '@example.test', subject: 'Please sign', html: '<p>x</p>', attachments: [], meta: {} }); return (getKv('gc_approval_queue') || []).find(x => x.id === id); };
const a1 = await Q('A1', 'sign_change_order', 'P1', { name: 'Demo PM', email: EM.pm });
const a2 = await Q('A2', 'sign_change_order', 'P2', null);
const a3 = await Q('A3', 'gcp_co_contract', 'P1', { name: 'Demo PM', email: EM.pm });
const a4 = await Q('A4', 'sign_change_order', 'P3', { name: 'Owner Alpha', email: EM.o1 });
const a5 = await Q('A5', 'final_invoice', 'P1', { name: 'Demo PM', email: EM.pm });
const a6 = await Q('A6', 'sign_contract', 'P2', null);
ok(a1 && JSON.stringify(a1.steps) === '["pm"]' && a1.step === 'pm', 'the customer\'s change order to sign: the job\'s PM only — his approval is final', a1 && a1.steps);
ok(a2 && JSON.stringify(a2.steps) === '["office"]' && a2.step === 'office', 'a job with no PM → the office (never the admin step)', a2 && a2.steps);
ok(a3 && JSON.stringify(a3.steps) === '["pm"]', 'a GC change order (was PM → admin): the PM only', a3 && a3.steps);
ok(a4 && JSON.stringify(a4.steps) === '["pm"]' && a4.pmEmail === EM.o1, 'an Owner who is the job\'s PM keeps it (his job)', a4 && [a4.steps, a4.pmEmail]);
/* APPRTRUST (owner 12/16: "I want less approvals as owners"): the PM's yes on an invoice is final too, and a card with no one on the job starts at
   the office (the admins after 24 h); what stays with the admins — e.g. a lien paper (legal) — still goes PM → admin, no PM → admin */
const a7 = await Q('A7', 'lien_waiver', 'P1', { name: 'Demo PM', email: EM.pm }), a8 = await Q('A8', 'lien_waiver', 'P2', null);
ok(a5 && JSON.stringify(a5.steps) === '["pm"]' && a5.holder && a5.holder.email === EM.pm && a6 && JSON.stringify(a6.steps) === '["office"]', 'other kinds: a final invoice → the job\'s PM (final); a contract with no PM → the office', [a5 && a5.steps, a6 && a6.steps]);
ok(a7 && JSON.stringify(a7.steps) === '["pm","admin"]' && a8 && JSON.stringify(a8.steps) === '["admin"]', 'a legal paper keeps the admin step (PM → admin; no PM → admin)', [a7 && a7.steps, a8 && a8.steps]);

console.log('3. approving');
const who = { o1: { ok: true, email: EM.o1, name: 'Owner Alpha', role: 'admin' }, off: { ok: true, email: EM.off, name: 'Office Demo', role: 'office' }, pm: { ok: true, email: EM.pm, name: 'Demo PM', role: 'Project Manager' }, pm2: { ok: true, email: EM.pm2, name: 'Second PM', role: 'Project Manager' } };
let r = await C.approvalAction({ op: 'approve', id: 'A1', noSend: true }, who.pm2);
ok(r.status === 403, 'a PM of another job cannot approve it', r);
r = await C.approvalAction({ op: 'approve', id: 'A1', noSend: true }, who.pm);
let x1 = (getKv('gc_approval_queue') || []).find(x => x.id === 'A1');
ok(r.status === 200 && x1.status === 'recorded' && x1.step === 'pm' && x1.approvals.length === 1 && x1.approvals[0].role === 'pm', 'the PM approves → done (no Owner step after him)', { r: r.out, x1 });
r = await C.approvalAction({ op: 'approve', id: 'A2', noSend: true }, who.pm);
ok(r.status === 403, 'the no-PM change order: a PM is not its approver', r);
r = await C.approvalAction({ op: 'approve', id: 'A2', noSend: true }, who.off);
let x2 = (getKv('gc_approval_queue') || []).find(x => x.id === 'A2');
ok(r.status === 200 && x2.status === 'recorded' && x2.approvals[0].role === 'office', 'the office approves the no-PM change order (final)', { r: r.out, x2 });
r = await C.approvalAction({ op: 'list' }, who.o1);
ok(r.status === 200 && r.out.items.some(x => x.id === 'A3'), 'an Owner can still see them on the list', r.out && r.out.items.map(x => x.id));

console.log('4. the 7 AM digest: who gets what');
world();
await Q('B1', 'sign_change_order', 'P1', { name: 'Demo PM', email: EM.pm });
await Q('B2', 'sign_change_order', 'P2', null);
await Q('B3', 'sign_change_order', 'P3', { name: 'Owner Alpha', email: EM.o1 });
await Q('B4', 'final_invoice', 'P1', { name: 'Demo PM', email: EM.pm });
await Q('B6', 'sign_contract', 'P2', null);
const ql = getKv('gc_approval_queue'); ql.push({ id: 'B5', kind: 'sign_change_order', jobId: 'P2', pm: '', steps: ['admin'], step: 'admin', status: 'waiting', createdAt: new Date().toISOString(), title: 'old change order', approvals: [] }); setKv('gc_approval_queue', ql);
const AD = require(path.join(SRC, '_lib/auto-digest.js'));
const box = await AD.collect(Date.now());
const keysFor = e => { const b = box.box || box; const l = (b[e] || b.get && b.get(e) || []); return (Array.isArray(l) ? l : []).map(i => String(i.key).replace('ap2:', '')); };
const bx = { o1: keysFor(EM.o1), o2: keysFor(EM.o2), off: keysFor(EM.off), pm: keysFor(EM.pm) };
ok(!bx.o2.some(k => /^B[1235]$/.test(k)) && !bx.o1.some(k => /^B[125]$/.test(k)), 'no change order in an Owner\'s box', bx);
ok(bx.o1.includes('B3'), '…except his own job as its PM', bx.o1);
ok(bx.pm.includes('B1') && bx.off.includes('B2') && bx.off.includes('B5'), 'the PM has his; the office has the no-PM one and the old admin-step one', bx);
ok(bx.pm.includes('B4') && bx.o1.includes('B6') && bx.o2.includes('B6'), 'other kinds unchanged (a final invoice at the PM step → the PM; a contract with no PM still reaches the Owners)', bx);

console.log('5. the office assigns a lead: the server helper');
world();
let n1 = await R.assignNudge(C, { lead: { id: 'L-7', name: 'Testcove Deck' }, to: 'Demo PM', by: 'Office Demo' });
let n2 = await R.assignNudge(C, { lead: { id: 'L-7', name: 'Testcove Deck' }, to: 'Demo PM', by: 'Office Demo' });
const ot = (getKv('gc_office_tasks') || []).filter(x => x.asgNudge);
ok(n1.ok && ot.length === 1 && ot[0].label === 'Office assigned Testcove Deck to Demo PM (Project Manager)' && JSON.stringify(ot[0].assignees) === JSON.stringify([EM.o1, EM.o2]), 'ONE record for the two Owners (not the Executive): "Office assigned Testcove Deck to Demo PM (Project Manager)"', { n1, ot });
ok(n2.ok && (getKv('gc_office_tasks') || []).length === 1, 'the same assignment again → no second record', getKv('gc_office_tasks'));
ok(!SENT.some(x => /twilio|resend/.test(x.host)), 'nothing texted or e-mailed by any of this', SENT.map(x => x.host));

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
