/* patch SIGNFIRST (owner 12/28): "all proposals have to be signed before the job can be active … a po is ok for small jobs, but not just a text … dont allow
   any pm to pass off a job without a signed contract estimate or proposal … yes 6" (a bid marked Won moves its job to Approved).
   The rule and the server's 15-minute job, with made-up lists in memory. No network. Run: TZ=America/Chicago node tools/tests/test_SIGNFIRST_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), opt = f => { try { return require(path.join(ROOT, f)); } catch (e) { return null; } };
let bad = 0, n = 0; const ok = (l, c, x) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + l + (c || x === undefined ? '' : '   → ' + JSON.stringify(x))); };
const SF = opt('signfirst-core.js'), SRV = opt('netlify/functions/_lib/signfirst-srv.js'), JW = require(path.join(ROOT, 'netlify/functions/_lib/jobwon.js')), AE = require(path.join(ROOT, 'netlify/functions/_lib/autoemail.js'));
const users = [{ id: 'u1', name: 'Alma Admin', role: 'admin', email: 'alma@example.com' }, { id: 'u2', name: 'Olive Office', role: 'Office Manager', email: 'olive@example.com' }, { id: 'u3', name: 'Pat Manager', role: 'Project Manager', email: 'pat@example.com' }, { id: 'u4', name: 'Abel Assist', role: 'Assistant PM', email: 'abel@example.com' }, { id: 'u5', name: 'Sue Super', role: 'Superintendent', email: 'sue@example.com' }];
const job = x => Object.assign({ id: 'J1', name: 'Birch Ln Bath', client: 'Dora Demo', status: 'bidding', type: 'Residential Reno', pm: 'Pat Manager', pmEmail: 'pat@example.com', contract: 8000, createdAt: '2026-12-20T15:00:00Z' }, x);
const doc = x => Object.assign({ id: 'D1', pid: 'J1', name: 'paper.pdf', ref: 'job-files/x.pdf', cat: 'Contracts' }, x), est = x => Object.assign({ id: 'E1', pid: 'J1', name: 'Bath estimate', status: 'sent', total: 8000 }, x);
const start = (p, L) => SF ? SF.canStart(p, SF.index(Object.assign({ projects: [p] }, L)), {}) : { ok: null }, done = (p, L) => SF ? SF.canFinish(p, SF.index(Object.assign({ projects: [p] }, L)), {}) : { ok: null };

console.log('1. what counts as signed');
ok('the shared rule is there', !!SF);
ok('nothing signed: no', start(job()).ok === false, start(job()));
ok('… and it says what is missing', /signs the estimate, the proposal or the contract/.test(start(job()).say || ''));
ok('a link to the signed contract, put on the job by staff', start(job({ contractStatus: 'signed', contractUrl: 'https://drive.example.test/file/d/demo/view' })).ok === true);
ok('… a word in that box is not a link', start(job({ contractStatus: 'signed', contractUrl: 'later' })).ok === false); ok('… a link without "signed" is not one', start(job({ contractStatus: 'sent', contractUrl: 'https://drive.example.test/file/d/demo/view' })).ok === false);
ok('… taken back: not signed', start(job({ contractStatus: 'signed', contractUrl: 'https://drive.example.test/file/d/demo/view', contractSignUndoneAt: '2026-12-23T15:00:00Z' })).ok === false);
ok('estimate signed in the portal', start(job(), { estimates: [est({ customerSigned: true, signedAt: '2026-12-22T15:00:00Z', signedBy: 'Dora Demo' })] }).ok === true);
ok('contract signed in the portal', start(job(), { reqs: [{ id: 'R1', projectId: 'J1', kind: 'contract', status: 'signed', signed: { at: '2026-12-22T15:00:00Z', name: 'Dora Demo' } }] }).ok === true);
ok('sent for signature, not signed', start(job(), { reqs: [{ id: 'R1', projectId: 'J1', kind: 'contract', status: 'sent' }] }).ok === false);
ok('a signed paper uploaded and marked signed', start(job({ paperSigned: { contract: { at: '2026-12-22T15:00:00Z', by: 'Olive Office', ref: 'x' } } })).ok === true);
ok('a contract file nobody marked signed', start(job(), { docs: [doc({ name: 'Contract.pdf' })] }).ok === false);
ok('a signed change order is not the contract', start(job(), { reqs: [{ id: 'R1', projectId: 'J1', kind: 'change_order', status: 'signed', signed: { at: '2026-12-22T15:00:00Z' } }] }).ok === false);
ok('a status "signed" somebody picked, a typed amount', start(job({ contractStatus: 'signed', contract: 9000 })).ok === false);
ok('a signature that was undone', start(job({ paperSigned: { contract: { at: '2026-12-22T15:00:00Z', undone: true } }, contractSignUndoneAt: '2026-12-23T15:00:00Z' })).ok === false);
ok('emergency mitigation: the signed work authorization', start(job({ type: 'Water Mitigation', isInsurance: true }), { reqs: [{ id: 'R1', projectId: 'J1', kind: 'document', title: 'Work Authorization', status: 'signed', signed: { at: '2026-12-22T15:00:00Z' } }] }).ok === true);
ok('emergency mitigation without it', start(job({ type: 'Water Mitigation', isInsurance: true })).ok === false && start(job({ type: 'Water Mitigation', isInsurance: true })).emergency === true);

console.log('2. a small job and its purchase order');
const small = x => job(Object.assign({ acctPid: 'A1', customerPO: 'WO-5512' }, x));
ok('PO number and the PO paper', start(small(), { docs: [doc({ cat: 'Purchase order', name: 'Customer PO WO-5512.pdf' })] }).how === 'po');
ok('PO number and their e-mail with it', start(small(), { docs: [doc({ cat: 'Email', source: 'email', name: 'e-mail approval WO-5512.eml' })] }).ok === true);
ok('a work order made from their account page', start(job({ fromWorkOrder: { pid: 'A1', files: [{ ref: 'job-files/wo.pdf', name: 'wo.pdf' }] }, customerPO: 'WO-1' })).ok === true);
ok('the number alone', start(small()).ok === false && start(small()).small === true, start(small()));
ok('only a text (a picture of it)', start(small(), { docs: [doc({ cat: 'Photos', name: 'screenshot text WO-5512.png' })] }).ok === false);
ok('only a text marked as their OK', start(small(), { docs: [doc({ okText: true, name: 'PO WO-5512 text.png' })] }).ok === false);
ok('our own PO number is not theirs', start(job({ acctPid: 'A1', autoPO: 'PO-1009', po: 'PO-1009' }), { docs: [doc({ cat: 'Purchase order' })] }).ok === false);
ok('a sub’s or supplier’s PO is not theirs', start(small(), { docs: [doc({ cat: 'Purchase order', supplier: 'Demo Supply' })] }).ok === false);
ok('a normal job with a PO still needs the signature', start(job({ customerPO: '4471' }), { docs: [doc({ cat: 'Purchase order' })] }).ok === false);
ok('the running account itself is not asked', start(job({ acctJob: true, status: 'active', contract: 0, source: 'running account' })).ok === true);

ok('words instead of a PO number ("said yes")', start(small({ customerPO: 'said yes' }), { docs: [doc({ cat: 'Purchase order' })] }).ok === false);
ok('a work order made its own job, only a phone picture on it', start(job({ fromWorkOrder: { pid: 'A1', files: [{ ref: 'job-files/i.jpg', name: 'IMG_2231.jpg' }] }, customerPO: 'WO-1' })).ok === false);
ok('… its paper as a picture that somebody added as the PO', start(job({ fromWorkOrder: { pid: 'A1', files: [{ ref: 'job-files/i.jpg', name: 'IMG_2231.jpg' }] }, customerPO: 'WO-1' }), { docs: [doc({ poProof: 'paper', name: 'Customer PO WO-1.jpg' })] }).ok === true);

console.log('2b. what is not the job’s signature');
ok('a job made an account while it is not signed', start(job({ acctJob: true, contract: 82000 })).ok === false && start(job({ acctJob: true, contract: 0 })).ok === false, start(job({ acctJob: true })));
ok('a running account that has a contract of its own', start(job({ acctJob: true, source: 'running account', contract: 82000 })).ok === false);
ok('an Admin only typed the contract amount', start(job({ contractOverride: { state: 'signed', valueOnly: true, by: 'Alma Admin', at: '2026-12-20T15:00:00Z' } })).ok === false);
ok('… an Admin set it to signed', start(job({ contractOverride: { state: 'signed', by: 'Alma Admin', at: '2026-12-20T15:00:00Z' } })).ok === true);
ok('a signed photo authorization', start(job(), { reqs: [{ id: 'R1', projectId: 'J1', kind: 'document', title: 'Photo Authorization', status: 'signed', signed: { at: '2026-12-22T15:00:00Z' } }] }).ok === false);
ok('a signed lift rental agreement', start(job(), { docs: [doc({ name: 'Rental agreement lift.pdf', signed: true, signedAt: '2026-12-22' })] }).ok === false);
ok('a signed construction agreement', start(job(), { docs: [doc({ name: 'Construction agreement.pdf', signed: true, signedAt: '2026-12-22' })] }).ok === true);
ok('a signed estimate for a change order', start(job(), { estimates: [est({ name: 'Change order 2', customerSigned: true })] }).ok === false && start(job(), { estimates: [est({ isChangeOrder: true, customerSigned: true })] }).ok === false);
const hold = (p, o) => SF ? !!SF.holdOf('on_hold', Object.assign(job({ status: 'active' }), p), SF.index({}), o || {}) : null;
ok('On hold with 5 % typed, never Active before', hold({ pct: 5, holdFrom: 'approved' }) === true && hold({ pct: 5, statusLog: [{ from: 'approved', to: 'on_hold' }] }) === true && hold({ pct: 5 }, { held: { J1: 'approved' } }) === true);
ok('On hold after it was Active: it goes on', hold({ holdFrom: 'active' }) === false && hold({ statusLog: [{ from: 'active', to: 'on_hold' }] }) === false && hold({ pct: 40 }) === false);

console.log('3. an Admin’s yes, and only an Admin’s');
const yes = (u, k) => ({ adminOk: { [k || 'start']: { at: '2026-12-28T18:00:00Z', role: 'admin', by: u.name, byEmail: u.email, byId: u.id, reason: 'Owner knows them' } } }), A = SF && SF.adminsOf(users);
ok('Admin', !!SF && SF.canStart(job(yes(users[0])), SF.index({}), { admins: A }).how === 'admin');
for (const u of users.slice(1)) ok(u.role + ': no', !!SF && SF.canStart(job(yes(u)), SF.index({}), { admins: A }).ok === false);
ok('a yes for the start is not a yes for turning it in', !!SF && SF.canFinish(job(yes(users[0])), SF.index({}), { admins: A }).ok === false && SF.canFinish(job(yes(users[0], 'done')), SF.index({}), { admins: A }).ok === true);
ok('turning in: signed yes, unsigned no, small job with its PO yes', done(job({ status: 'active' }), { estimates: [est({ customerSigned: true })] }).ok === true && done(job({ status: 'active' })).ok === false && done(small({ status: 'active' }), { docs: [doc({ cat: 'Purchase order' })] }).ok === true);

{ const w = x => job(Object.assign({ status: 'active', contract: 0, pmCloseout: { at: '2026-12-29T15:00:00Z', by: 'Pat Manager', noCharge: 'warranty' } }, x));
  ok('warranty work with its reason: nothing to sign', done(w()).ok === true && done(w()).how === 'free', done(w()));
  ok('… not with a price, not with an estimate, not with another reason', !done(w({ contract: 900 })).ok && !done(w(), { estimates: [est()] }).ok && !done(w({ pmCloseout: { noCharge: 'customer said ok' } })).ok && !done(w({ pmCloseout: {} })).ok); }
console.log('4. the server: every 15 minutes');
function world(kv, bids){ const W = { kv: Object.assign({ projects: [], leads: [], estimates: [], projectDocs: [], gc_sign_requests: [], users }, kv), saves: 0 };
  W.D = { read: async ks => { const o = {}; ks.forEach(k => { if (W.kv[k] !== undefined) o[k] = JSON.parse(JSON.stringify(W.kv[k])); }); return o; }, bids: async () => bids || [],
    save: async (k, fn) => { const L = W.kv[k] || [], c = fn(JSON.parse(JSON.stringify(L))); if (!c) return { ok: true }; W.saves++; W.kv[k] = (c.map ? L.map(c.map) : L).concat(c.add || []); return { ok: true }; } };
  W.t = Date.parse('2026-12-28T20:00:00Z'); W.run = async min => { W.t += (min || 0) * 6e4; return SRV ? SRV.run({ D: W.D, now: new Date(W.t).toISOString() }) : {}; }; W.p = id => W.kv.projects.find(p => p.id === id); W.set = (id, x) => { Object.assign(W.p(id), x); }; return W; }
{ const W = world({ projects: [job({ id: 'OLD', status: 'active' }), job({ id: 'NEW' }), job({ id: 'SIG' }), job({ id: 'ADM' }), job({ id: 'HOLD', status: 'on_hold', pct: 40 }), job({ id: 'END', status: 'active' }), job({ id: 'PAID', status: 'active' })] }); await W.run();
  W.set('NEW', { status: 'active', notes: 'typed with it', _fe: { status: { v: 'active', at: 'x' } } }); W.set('SIG', { status: 'active' }); W.kv.estimates.push(est({ pid: 'SIG', customerSigned: true })); W.set('ADM', Object.assign({ status: 'active' }, yes(users[0]))); W.set('HOLD', { status: 'active' }); W.set('END', { status: 'completed', completedAt: 'x' }); W.set('PAID', { status: 'completed', pmCloseout: { how: 'paid' } }); W.kv.projects.push(job({ id: 'MADE', status: 'active', createdAt: '2026-12-28T20:01:00Z' }));
  await W.run(5); ok('a save still on its way is left alone for a round', !!SRV && W.p('NEW').status === 'active'); const r = await W.run(15);
  ok('an unsigned start goes back, the rest of the save stays', W.p('NEW').status === 'bidding' && W.p('NEW').notes === 'typed with it' && (W.p('NEW')._fe.status || {}).v === 'bidding', [W.p('NEW'), r]);
  ok('a job made Active without a paper waits as Approved', W.p('MADE').status === 'approved', W.p('MADE').status);
  ok('completed without a paper: Active again', W.p('END').status === 'active' && !W.p('END').completedAt, W.p('END').status);
  ok('signed: stays Active', !!SRV && W.p('SIG').status === 'active'); ok('started by an Admin: stays Active', !!SRV && W.p('ADM').status === 'active');
  ok('already Active before: never moved back', !!SRV && W.p('OLD').status === 'active'); ok('back from On hold: stays Active', !!SRV && W.p('HOLD').status === 'active'); ok('every invoice paid: it closes as before', !!SRV && W.p('PAID').status === 'completed');
  const s0 = W.saves; await W.run(15); await W.run(15); ok('nothing changed: nothing is saved again', !!SRV && W.saves === s0, W.saves - s0);
  W.set('NEW', { status: 'active' }); W.kv.projectDocs.push(doc({ pid: 'NEW', signed: true, name: 'Signed contract.pdf' })); await W.run(15); await W.run(15); ok('signed later: it can start', !!SRV && W.p('NEW').status === 'active'); }
{ const W = world({ projects: ['A', 'B', 'C', 'D', 'E'].map(id => job({ id, status: 'approved' })).concat([job({ id: 'R', status: 'active', acctJob: true, contract: 0, source: 'running account' }), job({ id: 'OLDR', status: 'active', acctJob: true, contract: 0 })]) }); await W.run();
  W.set('A', { acctJob: true, status: 'active' }); W.set('B', { status: 'on_hold', pct: 5 }); W.set('C', { status: 'warranty', pct: 5 }); W.set('D', { status: 'active', contractOverride: { state: 'signed', valueOnly: true, by: 'Alma Admin', at: '2026-12-28T19:00:00Z' } }); await W.run(15); await W.run(15);
  W.set('A', { acctJob: false }); W.set('B', { status: 'active' }); W.set('C', { status: 'active' }); W.set('R', { acctJob: false, contract: 82000 }); await W.run(15); await W.run(15); await W.run(15);
  ok('the account switch does not start a job', W.p('A').status === 'approved', W.p('A').status); ok('nor does On hold or Warranty', W.p('B').status === 'on_hold' && W.p('C').status === 'warranty', [W.p('B').status, W.p('C').status]);
  ok('nor a typed contract amount', W.p('D').status === 'approved', W.p('D').status); ok('an account that becomes a job with a contract is a new start', W.p('R').status === 'approved', W.p('R').status); ok('an older account that is Active goes on', !!SRV && W.p('OLDR').status === 'active'); }
{ const W = world({ projects: [job({ id: 'P', status: 'active' })] }); W.kv.estimates = undefined; const r = await W.run(); ok('a list that did not load: nothing is judged', !!r.skipped, r); }
{ const W = world({ projects: [job({ id: 'X' })] }); await W.run(); W.set('X', Object.assign({ status: 'active' }, yes(users[2]))); await W.run(5); await W.run(15); ok('a PM’s own "yes" does not start it on the server either', W.p('X').status === 'bidding', W.p('X').status); }

console.log('5. Won');
const wonAt = '2026-12-28T21:00:00Z', lead = x => Object.assign({ id: 'L1', name: 'Birch bid', stage: 'Won', wonAt, projectId: 'J1' }, x);
{ const W = world({ projects: [job(), job({ id: 'J2', status: 'active' }), job({ id: 'J3', status: 'lost' }), job({ id: 'J4', status: 'estimating', bidJobId: 'B1' }), job({ id: 'J5' })], leads: [lead(), lead({ id: 'L2', projectId: 'J2' }), lead({ id: 'L3', projectId: 'J3' }), lead({ id: 'L5', projectId: 'J5', wonAt: '2026-11-02T15:00:00Z' })] }, [{ id: 'B1', status: 'won', wonAt }]);
  await W.run(60); ok('a lead marked Won: its job is Approved, not Active', W.p('J1').status === 'approved', W.p('J1').status); ok('a bid job marked Won: the same', W.p('J4').status === 'approved', W.p('J4').status);
  ok('Active and Lost jobs do not move', !!SRV && W.p('J2').status === 'active' && W.p('J3').status === 'lost'); ok('an old win is left as people left it', !!SRV && W.p('J5').status === 'bidding');
  W.set('J1', { status: 'bidding' }); await W.run(15); ok('once: a person may move it back', !!SRV && !!W.p('J1').wonMove && W.p('J1').status === 'bidding', W.p('J1').status);
  ok('no sub hears about it by that', JW.won({ id: 'B9', crmProjectId: 'J4' }, { projects: [Object.assign({}, job({ id: 'J4', status: 'approved', wonMove: { at: wonAt } }))] }) === false);
  ok('… and as before when it is signed or Active', JW.won({ id: 'B9', crmProjectId: 'J4' }, { projects: [job({ id: 'J4', status: 'active', wonMove: { at: wonAt } })] }) === true && JW.won({ id: 'B9', crmProjectId: 'J4' }, { projects: [job({ id: 'J4', status: 'approved' })] }) === true); }
console.log((bad ? 'FAILED ' + bad + ' of ' : 'PASSED ') + n); process.exit(bad ? 1 : 0);
