// test_DUPFIX.mjs — patch DUPFIX pure rules (tools/dupfix_core.js). Made-up records only.
// Usage: node tools/tests/test_DUPFIX.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const K = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dupfix_core.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };
const NOW = Date.parse('2026-12-11T15:00:00Z'), ago = d => new Date(NOW - d * 864e5).toISOString();

// 1. existingJob: the 12/11 case (desk job with the estimate linked; the estimate pipeline must link, not make)
const desk = { id: 'PRJa', autoPO: 'B196', name: 'Alex Sample', customerId: 'C1', address: '12 Oak Street, Town', status: 'estimating', createdAt: ago(3), estimateId: 'E1', leadId: 'L1' };
const g = { ids: ['E1'], ests: [{ id: 'E1', customerId: 'C1', address: '12 Oak St' }], address: '12 Oak St' };
let r = K.existingJob(g, { projects: [desk], leads: [], now: NOW });
ok(r && r.job.id === 'PRJa', 'estimateId on a live job → that job');
for (const [f, v] of [['estimateFrom', { estId: 'E1' }], ['contractFrom', { estId: 'E1' }], ['estSigned', { estId: 'E1' }], ['estPick', 'E1'], ['bidEstId', 'E1'], ['estPipe', { ids: ['E1'] }], ['estimateIds', ['E1']]]) {
  const p = { id: 'P2', name: 'x', [f]: v, createdAt: ago(5) };
  r = K.existingJob({ ids: ['E1'], ests: [{ id: 'E1' }] }, { projects: [p], now: NOW });
  ok(r && r.job.id === 'P2', 'named by ' + f);
}
r = K.existingJob(g, { projects: [Object.assign({}, desk, { archived: true })], now: NOW });
ok(!r, 'an archived job does not count');
r = K.existingJob({ ids: ['E9'], ests: [{ id: 'E9', pid: 'PRJa' }] }, { projects: [Object.assign({}, desk, { estimateId: '' })], now: NOW });
ok(r && r.job.id === 'PRJa', "the estimate's own pid");
r = K.existingJob({ ids: ['E9'], ests: [{ id: 'E9', leadId: 'L1' }] }, { projects: [Object.assign({}, desk, { estimateId: '' })], now: NOW });
ok(r && r.job.id === 'PRJa', "the estimate's lead has a job (job.leadId)");
r = K.existingJob({ ids: ['E9'], ests: [{ id: 'E9', leadId: 'L7' }] }, { projects: [Object.assign({}, desk, { estimateId: '', leadId: '' })], leads: [{ id: 'L7', projectId: 'PRJa' }], now: NOW });
ok(r && r.job.id === 'PRJa', "the lead's projectId");
const bare = Object.assign({}, desk, { estimateId: '', leadId: '' });
r = K.existingJob({ ids: ['E9'], ests: [{ id: 'E9', customerId: 'C1', address: '12 Oak Street' }], address: '12 Oak Street' }, { projects: [bare], now: NOW });
ok(r && r.job.id === 'PRJa', 'same customer + address in 60 days');
r = K.existingJob({ ids: ['E9'], ests: [{ id: 'E9', customerId: 'C1', address: '12 Oak Street' }] }, { projects: [Object.assign({}, bare, { createdAt: ago(90) })], now: NOW });
ok(!r, 'same customer + address, older than 60 days → no match');
r = K.existingJob({ ids: ['E9'], ests: [{ id: 'E9', customerId: 'C1', address: 'Town, TN' }] }, { projects: [Object.assign({}, bare, { address: 'Town, TN' })], now: NOW });
ok(!r, 'a town-only address never matches');
r = K.existingJob({ ids: ['E9'], ests: [{ id: 'E9' }] }, { projects: [desk], now: NOW });
ok(!r, 'a new estimate with nothing in common → null (a job may be made)');

// 2. dupOf
const dup = { id: 'PRJ_epx', autoPO: 'G9817', name: 'Alex Sample', estimateId: 'E1', createdAt: ago(0), status: 'estimating' };
const I = K.index([desk, dup]);
ok(K.dupOf(dup, I) && K.dupOf(dup, I).id === 'PRJa', 'the newer job is the duplicate of the older one');
ok(!K.dupOf(desk, I), 'the older job is not flagged');
ok(K.label(desk) === 'B196', 'label is the PO');

// 3. AUTOSTAGE work rows
const ms = { type: 'milestone', title: 'Apartment fire — Project Start', date: '2027-01-04' };
ok(K.stageWork([ms], false, 1).length === 0, 'unsigned estimating: a Project Start milestone does not count');
ok(K.stageWork([ms], true, 1).length === 1, 'signed: the start milestone counts');
ok(K.stageWork([ms], false, 2).length === 1, 'approved: the start milestone counts');
ok(K.stageWork([{ type: 'start', title: 'Start' }], false, 0).length === 0, 'unsigned bidding: a "start" row does not count');
ok(K.stageWork([{ type: 'crew', title: 'Demo' }], false, 1).length === 1, 'unsigned: a crew work day counts');
ok(K.stageWork([{ type: 'job', title: 'Framing', subName: 'Sam Sub' }], false, 1).length === 1, 'unsigned: a row with a sub counts');
ok(K.stageWork([{ type: 'work', title: 'Demo', createdBy: 'auto' }], false, 1).length === 0, 'unsigned: a row a robot placed does not count');

// 4. AWARDSUB
const auto = { name: 'Apartment fire- other buildings', status: 'active', statusLog: [{ from: 'estimating', to: 'active', at: ago(0.1), by: 'auto', why: 'work is scheduled' }] };
ok(!K.personWon(auto), 'an automatic move to Active is not a win');
ok(K.personWon({ status: 'won', statusLog: [{ to: 'won', by: 'Riley Owner', at: ago(1) }] }), 'a person set Won');
ok(K.personWon({ status: 'active', contractSignedAt: ago(1), statusLog: auto.statusLog }), 'a signed job counts');
ok(K.personWon({ status: 'approved' }), 'no automatic move logged → a person set it');
ok(K.personWon(Object.assign({}, auto, { _fe: { status: { v: 'active', at: ago(0.01), by: 'Riley Owner' } } })), 'a person re-picked the status after the automatic move');
let n = K.noSubNotice({ name: 'Job A', status: 'won' }, ['Framing', 'HVAC', 'Siding']);
ok(n.title === 'Job A won — no sub picked yet for: Framing, HVAC, Siding', 'one notice, all trades', n);
n = K.noSubNotice({ name: 'Job A', status: 'active' }, ['Framing']);
ok(/is active — no sub picked yet for: Framing$/.test(n.title) && !/\bwon\b/.test(n.title), '"is active" for an active job', n);

// 5. lead / customer picks
const rfpLead = { id: 'LEADIN-abc', name: 'RFP 0101 MOTOR REPAIRS', address: '1 Plant Rd' };
const fw = { id: 'P10', name: 'First Watch', address: '1 Plant Rd' };
ok(K.pickLead([rfpLead], [fw], fw, { id: 'E10' }) === null, 'no lead by address alone');
ok(K.pickLead([rfpLead], [fw], fw, { id: 'E10', leadId: 'LEADIN-abc' }) === rfpLead, 'the estimate names the lead');
const pm = { id: 'P11', name: 'Proud Moments', address: '1 Plant Rd', leadId: 'LEADIN-abc' };
ok(K.pickLead([rfpLead], [fw, pm], fw, { id: 'E10', leadId: 'LEADIN-abc' }) === null, 'never one lead on two different-named jobs');
const own = { id: 'L5', client: 'Dana Home', address: '5 Elm St' };
ok(K.pickLead([own], [], { id: 'P5', client: 'Dana Home', address: '5 Elm Street' }, null) === own, 'exact name + address → the lead');
const rfpCust = { id: 'CUSA_1', name: 'RFP 0101 MOTOR REPAIRS', source: 'Job' }, dana = { id: 'C5', name: 'Dana Home', address: '5 Elm St' };
ok(K.pickCustomer([rfpCust, dana], { id: 'P10', name: 'First Watch' }, { id: 'E10' }, null, []) === null, 'no customer without a name + address match');
ok(K.pickCustomer([rfpCust], { id: 'P10', name: 'First Watch', customerId: 'CUSA_1', leadId: 'LEADIN-abc' }, null, null, []) === null, 'a wrong customer already on the job is not carried');
ok(K.pickCustomer([dana, { id: 'C6', name: 'Dana Home', address: '9 Pine St' }], { id: 'P5', client: 'Dana Home', address: '5 Elm Street' }, null, null, []) === dana, 'exact name + address → the customer');
ok(!!K.custLooksWrong({ name: 'First Watch', client: 'RFP 010427AF TROLLEY MOTOR' }, null, {}), 'client = RFP title → flagged');
ok(!!K.custLooksWrong({ name: 'First Watch', client: '', leadId: 'LEADIN-abc' }, rfpCust, {}), 'Lead Inbox customer with a bid title → flagged');
ok(!K.custLooksWrong({ name: 'First Watch', client: 'Harbor Build LLC', leadId: 'LEADIN-x' }, { name: 'Harbor Build LLC', source: 'Job' }, {}), 'a real GC customer is not flagged');
ok(!K.custLooksWrong({ name: 'First Watch', client: 'RFP 1 X', clientCheck: { state: 'kept', to: 'RFP 1 X' } }, null, {}), 'kept in Client check → not flagged');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
