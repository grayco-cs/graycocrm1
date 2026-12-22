// test_SIGNEDREP_fn.mjs [build dir] — patch SIGNEDREP (owner 12/16): "When I send in documents that are now signed that replaces the ones
// that aren't in portals and our documents and deleted the ones that are not signed because there is a signed to take its place. Don't
// delete the unsigned documents that don't have a signed replacement." + (12/16) "So when I get signatures on documents in portal they
// always supersede non signed documents keep unsigned paperwork in portals and in system. Delete unsigned paperwork if returned a different
// way and doubled up the document but it has a signed twin keep that one".
// Pure unit test of /signedrep-core.js (+ the docver-core / docsuper-core hooks it relies on). MADE-UP names (same shape as the real set).
//   1. the normalized name: number prefix, GrayCo, signed/executed/countersigned, "(1)", version noise, extension off; site qualifiers stay
//   2. a signed copy returned another way (upload / e-mail) replaces its ONE unsigned twin — archived, never deleted, "Replaced by signed
//      copy on <date>", hidden on the customer + sub portals (docver-core), the signed copy takes over the portal sharing
//   3. a paper signed in the portal (source portal-signature / portal-signature-sub) always supersedes the unsigned original
//   4. unsigned paperwork with no signed twin stays; a signed one is never archived for an unsigned one; a newer unsigned version stays
//   5. ambiguous (2+ unsigned candidates) → ask, never guess; a pick / "None"; ↩ Restore keeps it current for good
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SR = require(path.join(build, 'signedrep-core.js'));
const DV = require(path.join(build, 'docver-core.js'));
const DS = require(path.join(build, 'docsuper-core.js'));
const AT = '2026-12-16T15:00:00.000Z';
const REF = c => 'sb:crm-files/' + c.repeat(64) + '.pdf';
const D = (id, name, day, extra) => Object.assign({ id, pid: 'P1', name, ref: REF(id.slice(-1)), type: 'application/pdf', uploadedAt: '2026-12-' + day + 'T15:00:00Z', portalShare: true }, extra || {});

console.log('1. the normalized name');
{
  const n = SR.norm;
  ok(n('05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf') === 'rrp prerenovation acknowledgment des arc', 'number prefix, GrayCo, underscores, extension off; "Des Arc" stays', n('05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf'));
  ok(n('GrayCo_Signed_CDI_Contract_Phillips.pdf') === n('GrayCo_CDI_Contract_Phillips.pdf') && n('GrayCo_CDI_Contract_Phillips.pdf') === 'cdi contract phillips', '"Signed" anywhere comes off: GrayCo_Signed_CDI_Contract_Phillips = GrayCo_CDI_Contract_Phillips');
  ok(n('12_GrayCo_Site_Access_Work_Hours_Utilities_Authorization (1).pdf') === n('12_GrayCo_Site_Access_Work_Hours_Utilities_Authorization.pdf'), '"(1)" comes off');
  ok(n('01_GrayCo_CDI_Schedule_of_Values_Approval (1).pdf') === n('01_GrayCo_CDI_Schedule_of_Values_Approval.pdf'), 'Schedule of Values (1) = Schedule of Values');
  ok(n('Contract - Fully Executed - v2 - 2026-12-10.PDF') === 'contract' && n('Countersigned contract rev B.pdf') === 'contract' && n('Contract_unsigned.pdf') === 'contract', 'executed / countersigned / unsigned / v2 / rev B / dates / case come off');
  ok(n('05_GrayCo_RRP_PreRenovation_Acknowledgment_Brinkley.pdf') !== n('05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf') && n('GrayCo_CDI_Contract_Clarendon.pdf') !== n('GrayCo_Signed_CDI_Contract_Phillips.pdf'), 'site / center qualifiers stay: Des Arc ≠ Brinkley, Phillips ≠ Clarendon');
  ok(SR.looksSigned('GrayCo_Signed_CDI_Contract_Phillips.pdf') && SR.looksSigned('Contract executed.pdf') && SR.looksSigned('contract-countersigned.pdf') && !SR.looksSigned('Contract to be signed.pdf') && !SR.looksSigned('Contract_unsigned.pdf') && !SR.looksSigned('05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf'),
    'the upload box auto-ticks for signed / executed / countersigned in the name (not "to be signed" / "unsigned")');
  ok(SR.isSigned({ name: 'x.pdf', signedCopy: true }) && !SR.isSigned({ name: 'Signed x.pdf', signedCopy: false }) && SR.isSigned({ name: 'x.pdf', source: 'portal-signature' }) && SR.isSigned({ name: 'x.pdf', source: 'portal-signature-sub' }) && SR.isSigned({ name: 'x.pdf', customerSignedAt: '2026-12-01' }) && !SR.isSigned({ name: 'x.pdf' }),
    'signed: the ✍ box (ticked or unticked wins), a portal signature, a signed date; else not');
}

console.log('2. a signed copy returned another way replaces its unsigned twin');
const SET = () => [
  D('u1', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf', '01'),
  D('u2', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Brinkley.pdf', '01'),
  D('u3', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Phillips.pdf', '01'),
  D('u4', 'GrayCo_CDI_Contract_Phillips.pdf', '01', { shareSubs: true }),
  D('u5', 'GrayCo_CDI_Contract_Clarendon.pdf', '01'),
  D('u6', '12_GrayCo_Site_Access_Work_Hours_Utilities_Authorization.pdf', '01'),
  D('u7', '01_GrayCo_CDI_Schedule_of_Values_Approval.pdf', '01'),
  D('u8', '09_GrayCo_Lead_Safe_Pamphlet_Receipt.pdf', '01'),   /* no signed twin: stays */
  D('q1', 'GrayCo_CDI_Contract_Phillips.pdf', '01', { pid: 'P2' })   /* another job: never */
];
const SIGNED = [
  D('s1', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf', '15', { signedCopy: true, portalShare: false, ref: REF('a') }),
  D('s4', 'GrayCo_Signed_CDI_Contract_Phillips.pdf', '15', { portalShare: false, ref: REF('b') }),
  D('s6', '12_GrayCo_Site_Access_Work_Hours_Utilities_Authorization (1).pdf', '15', { signedCopy: true, ref: REF('c') }),
  D('s7', '01_GrayCo_CDI_Schedule_of_Values_Approval (1).pdf', '15', { signedCopy: true, ref: REF('d') })
];
{
  const L = SET().concat(SIGNED);
  const p1 = SR.plan(L, L.find(d => d.id === 's1'));
  ok(p1.action === 'replace' && p1.targets.map(d => d.id).join() === 'u1', 'signed RRP Des Arc (same name, ✍ ticked) → replaces only RRP Des Arc (not Brinkley / Phillips)', p1);
  const p4 = SR.plan(L, L.find(d => d.id === 's4'));
  ok(p4.action === 'replace' && p4.targets.map(d => d.id).join() === 'u4', '"GrayCo_Signed_CDI_Contract_Phillips" (no box — "Signed" in the name) → replaces Contract Phillips only (not Clarendon, not job P2)', p4);
  ok(SR.plan(L, L.find(d => d.id === 's6')).targets[0].id === 'u6' && SR.plan(L, L.find(d => d.id === 's7')).targets[0].id === 'u7', '"… (1).pdf" signed copies → their unsigned originals');
  ok(SR.plan(L, Object.assign({}, L.find(d => d.id === 's1'), { signedCopy: false })).action === 'none', 'the same file NOT marked signed → nothing replaced');
  const r = SR.sweep(L, { at: AT, by: 'Demo PM' });
  const by = id => r.list.find(d => d.id === id);
  ok(r.replaced.length === 4 && ['u1', 'u4', 'u6', 'u7'].every(id => by(id).docArchived === true && by(id).deleted !== true), 'the sweep: 4 unsigned twins archived (never deleted)', r.replaced);
  ok(['u2', 'u3', 'u5', 'u8', 'q1'].every(id => by(id).docArchived !== true && JSON.stringify(by(id)) === JSON.stringify(L.find(d => d.id === id))), 'unsigned papers with no signed twin are untouched (Brinkley, Phillips RRP, Clarendon contract, pamphlet receipt, the other job)');
  ok(r.list.length === L.length, 'nothing removed from the list');
  ok(by('u4').signedReplacedBy === 's4' && by('u4').supersededBy === 's4' && by('u4').supersededByName === 'GrayCo_Signed_CDI_Contract_Phillips.pdf' && by('u4').archivedBy === 'Demo PM' && by('u4').portalShare === true, 'the archived one points at its signed copy, by whom; its own portal choice kept for a restore', by('u4'));
  ok(SR.line(by('u4')) === 'Replaced by signed copy on Dec 16, 2026' && DS.archLine(by('u4')) === '🗄 Replaced by signed copy on Dec 16, 2026 · GrayCo_Signed_CDI_Contract_Phillips.pdf', 'the line in job documents: "Replaced by signed copy on Dec 16, 2026"', [SR.line(by('u4')), DS.archLine(by('u4'))]);
  ok(by('s4').portalShare === true && by('s4').shareSubs === true && by('s1').portalShare === true && by('s4').signedRepAt === AT, 'the signed copy takes over the sharing (customer portal, sub portal)', by('s4'));
  /* the portals: docver-core (customer portal = portal.js, sub portal = portal-access.js subDocPick) */
  const cust = DV.resolve(r.list.filter(d => d.pid === 'P1' && d.portalShare === true), { reqs: [] });
  ok(['u1', 'u4', 'u6', 'u7'].every(id => DV.hidden(cust, id)) && ['s1', 's4', 's6', 's7', 'u2', 'u3', 'u5', 'u8'].every(id => !DV.hidden(cust, id)), 'customer portal: the unsigned twins are off, the signed copies + every unsigned paper without a twin stay');
  const sub = DV.resolve(r.list.filter(d => d.pid === 'P1' && d.shareSubs === true));
  ok(DV.hidden(sub, 'u4') && !DV.hidden(sub, 's4'), 'sub portal: the unsigned contract is off, the signed one is there');
  const again = SR.sweep(r.list, { at: AT, by: 'x' });
  ok(!again.replaced.length && !Object.keys(again.changed).length, 'a second sweep changes nothing (done once)');
  /* a signed paper is never replaced by an unsigned one; a NEWER unsigned version stays */
  const L2 = [D('a1', 'Contract Phillips signed.pdf', '05'), D('a2', 'Contract Phillips.pdf', '10')];
  const r2 = SR.sweep(L2, { at: AT });
  ok(!r2.replaced.length && r2.list.every(d => d.docArchived !== true), 'an unsigned copy posted AFTER the signed one (a new version to sign) stays; the signed one is never archived', r2.list);
  const L3 = [D('b1', 'Contract Phillips signed.pdf', '05'), D('b2', 'Contract Phillips executed.pdf', '06')];
  ok(!SR.sweep(L3, { at: AT }).replaced.length, 'two signed copies: neither is archived');
  const L4 = [D('e1', 'Estimate 1046.pdf', '01', { estimateId: 'E1' }), D('e2', 'Estimate 1046 signed.pdf', '05')];
  { const r4 = SR.sweep(L4, { at: AT }).list; ok(r4.find(d => d.id === 'e1').docArchived === true && r4.find(d => d.id === 'e2').signedEstId === 'E1', 'an estimate\'s own PDF: its signed copy takes its place too (owner 12/22)'); }
}

console.log('3. signed in the portal: always supersedes the unsigned original');
{
  const reqs = [{ id: 'SR1', pid: 'P1', kind: 'document', status: 'signed', docRef: REF('k'), title: 'Site Access Authorization', signed: { at: '2026-12-14T10:00:00Z' } }];
  const L = [D('o1', '12_GrayCo_Site_Access_Work_Hours_Utilities_Authorization.pdf', '01', { ref: REF('k') }),
    D('o2', '09_GrayCo_Lead_Safe_Pamphlet_Receipt.pdf', '01'),
    { id: 'esdoc_SR1', pid: 'P1', name: 'Signed document.pdf', ref: REF('m'), source: 'portal-signature', signRequestId: 'SR1', signedAt: '2026-12-14T10:00:00Z', uploadedAt: '2026-12-14T10:00:00Z', portalShare: true }];
  /* before the CRM did anything: the portals already show only the signed one (docver-core, server side) */
  const pre = DV.resolve(L, { reqs });
  ok(DV.hidden(pre, 'o1') && !DV.hidden(pre, 'esdoc_SR1') && !DV.hidden(pre, 'o2'), 'docver (portals): the original of a portal signature is off at once — via the request\'s docRef; the unsigned pamphlet with no signature stays', ['o1', 'esdoc_SR1', 'o2'].map(id => DV.hidden(pre, id)));
  const L1 = L.map(d => d.id === 'esdoc_SR1' ? Object.assign({}, d, { signedFromRef: REF('k') }) : d);
  ok(DV.hidden(DV.resolve(L1), 'o1'), '…and with no request list at all (the sub portal) via signedFromRef on the signed copy');
  const subL = [D('x1', 'Sub agreement Ridge Drywall.pdf', '01', { ref: REF('s'), shareSubs: true, subOnly: 'SUB1', portalShare: false }),
    { id: 'ssd_X', pid: 'P1', name: 'Sub agreement Ridge Drywall - signed.pdf', ref: REF('t'), source: 'portal-signature-sub', signedFromRef: REF('s'), shareSubs: true, subOnly: 'SUB1', portalShare: false, signedAt: '2026-12-14T10:00:00Z' }];
  ok(DV.hidden(DV.resolve(subL), 'x1') && !DV.hidden(DV.resolve(subL), 'ssd_X'), 'a sub signing in the sub portal: the unsigned paper is off the sub portal, the signed one stays');
  /* the CRM sweep archives the original */
  const r = SR.sweep(L, { reqs, at: AT, by: 'Nick Gray' });
  const o1 = r.list.find(d => d.id === 'o1');
  ok(r.replaced.length === 1 && o1.docArchived === true && o1.signedReplacedBy === 'esdoc_SR1' && SR.line(o1) === 'Replaced by signed copy on Dec 16, 2026', 'the CRM: the original is archived "Replaced by signed copy on …" (the names differ — the request links them)', o1);
  ok(r.list.find(d => d.id === 'o2').docArchived !== true, 'the unsigned pamphlet receipt (never signed) stays in the system');
  const rs = SR.sweep(subL, { at: AT });
  ok(rs.replaced.length === 1 && rs.list.find(d => d.id === 'x1').docArchived === true, 'a sub portal signature: the CRM archives the unsigned sub paper too');
  /* a portal signature whose original is an estimate PDF: it takes its place (owner 12/22) */
  const Le = [D('e1', 'Estimate 1046.pdf', '01', { ref: REF('e'), estimateId: 'E1' }), { id: 'esdoc_E', pid: 'P1', name: 'Signed estimate.pdf', ref: REF('f'), source: 'portal-signature', signedFromRef: REF('e'), signedAt: '2026-12-14T10:00:00Z' }];
  { const rE = SR.sweep(Le, { at: AT }).list; ok(rE.find(d => d.id === 'e1').docArchived === true && rE.find(d => d.id === 'esdoc_E').docArchived !== true, 'an estimate PDF the customer signed in the portal: the signed copy takes its place'); }
}

console.log('4. unsigned paperwork with no signed twin stays — portals and system');
{
  const L = [D('n1', '09_GrayCo_Lead_Safe_Pamphlet_Receipt.pdf', '01'), D('n2', '03_GrayCo_Key_Dates_Schedule.pdf', '01'), D('n3', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Brinkley.pdf', '01'),
    D('n4', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf', '10', { signedCopy: true })];
  const r = SR.sweep(L, { at: AT });
  ok(!r.replaced.length && r.list.every(d => d.docArchived !== true), 'a signed Des Arc with no unsigned Des Arc → nothing archived (Brinkley is another site)');
  const res = DV.resolve(r.list);
  ok(['n1', 'n2', 'n3', 'n4'].every(id => !DV.hidden(res, id)), 'all of them stay on the portals');
}

console.log('5. ambiguous → ask; pick / None; ↩ Restore');
{
  const L = [D('m1', 'GrayCo_CDI_Contract_Phillips.pdf', '01', { ref: REF('1') }), D('m2', 'GrayCo CDI Contract Phillips.pdf', '02', { ref: REF('2') }),
    D('ms', 'GrayCo_Signed_CDI_Contract_Phillips.pdf', '15', { ref: REF('9') })];
  const p = SR.plan(L, L[2]);
  ok(p.action === 'ask' && p.choices.map(d => d.id).sort().join() === 'm1,m2', '2 unsigned candidates (different files) → ask "Which unsigned copy does this replace?", never guess', p);
  const r = SR.sweep(L, { at: AT });
  ok(!r.replaced.length && r.ask.length === 1 && r.ask[0].signed.id === 'ms' && r.list.every(d => d.docArchived !== true), 'the sweep asks (nothing archived)', r.ask);
  const pk = SR.pick(L, 'ms', 'm2', { at: AT, by: 'Demo PM' });
  ok(pk.list.find(d => d.id === 'm2').docArchived === true && pk.list.find(d => d.id === 'm1').docArchived !== true && pk.list.find(d => d.id === 'ms').signedRepPick === 'm2', 'a pick archives that one only');
  ok(!SR.sweep(pk.list, { at: AT }).ask.length, '…and it is not asked again');
  const pn = SR.pick(L, 'ms', 'none', { at: AT, by: 'Demo PM' });
  ok(pn.list.every(d => d.docArchived !== true) && pn.list.find(d => d.id === 'ms').signedRepPick === 'none' && !SR.sweep(pn.list, { at: AT }).ask.length, '"None" → nothing archived, not asked again');
  const same = [D('k1', 'Contract Phillips.pdf', '01', { ref: REF('7') }), D('k2', 'Contract Phillips (1).pdf', '02', { ref: REF('7') }), D('ks', 'Contract Phillips signed.pdf', '15', { ref: REF('8') })];
  ok(SR.plan(same, same[2]).action === 'replace' && SR.plan(same, same[2]).targets.length === 2, 'two candidates that are the very same file (same stored copy) → both replaced, no question');
  /* restore */
  const L2 = SET().concat(SIGNED), r2 = SR.sweep(L2, { at: AT, by: 'Demo PM' });
  const back = SR.restore(r2.list, 'u4', { at: '2026-12-16T16:00:00Z', by: 'Demo PM' });
  const u4 = back.list.find(d => d.id === 'u4'), s4 = back.list.find(d => d.id === 's4');
  ok(u4.docArchived === false && u4.signedTwinKeep === true && u4.restoredBy === 'Demo PM' && back.changed.u4, '↩ Restore: a current paper again, kept for good', u4);
  ok(s4.portalShare === false && s4.shareSubs !== true && !s4.signedRepInherit, '…the sharing the signed copy took over is given back as it was', s4);
  ok(!DV.hidden(DV.resolve(back.list.filter(d => d.pid === 'P1')), 'u4'), '…back on the portal');
  ok(!SR.sweep(back.list, { at: AT }).replaced.length, '…and the sweep never archives it again');
  const viaDs = DS.restore(r2.list.find(d => d.id === 'u1'), { at: AT, by: 'Nick Gray' });
  ok(viaDs.docArchived === false && viaDs.signedTwinKeep === true, '🗄 Show archived → ↩ Restore (docsuper) keeps it current for good too');
  const L3 = [D('p1', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf', '01'), D('p2', '05_GrayCo_RRP_PreRenovation_Acknowledgment_Des_Arc.pdf', '15', { signedCopy: true, ref: REF('z') })];
  const r3 = SR.sweep(L3, { at: AT }); const un = SR.unmark(r3.list, 'p2', { at: AT, by: 'x' });
  ok(r3.replaced.length === 1 && un.list.find(d => d.id === 'p1').docArchived === false && un.list.find(d => d.id === 'p2').signedCopy === false, 'unticking "✍ This is the signed copy" afterwards → the unsigned one is back and the upload is not signed');
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
