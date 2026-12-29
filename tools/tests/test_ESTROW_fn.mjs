// test_ESTROW_fn.mjs <build-dir> — patch ESTROW, the rules (owner 12/28: "all of these say review and I know we are estimating"): a table of bids and what each one's
// status must be, the pairs that are one project and the ones that are not, 900 leads + 2,000 estimates in one go. Made-up data, no browser.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { performance } from 'perf_hooks';
const require = createRequire(import.meta.url), B = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const html = fs.readFileSync(path.join(B, 'index.html'), 'utf8'), src = fs.readFileSync(path.join(B, 'tools/estrow_core.js'), 'utf8');
ok(html.includes(src.trim()), 'index.html carries the rules word for word'); ok(html.split('__GC_PATCH_ESTROW__ = true').length === 2, 'the block is there once');
const C = require(path.join(B, 'tools/estrow_core.js')), D = n => '2026-12-' + n + 'T15:00:00.000Z', line = [{ desc: 'Made-up line', qty: 1, cost: 5 }];
const L = o => Object.assign({ id: 'L1', name: 'Demo Library Roof', bidStatus: 'Reviewing', bidDue: '2027-01-06T14:30', leadKind: 'Commercial' }, o);
const E = o => Object.assign({ id: 'E1', name: 'Something', status: 'draft', createdBy: 'Demo Estimator', createdAt: D(20), savedAt: D(20), lines: line, totalCharge: 100 }, o);
const st = (l, o) => { const r = C.build(Object.assign({ leads: [l], estimates: [], projects: [] }, o)).of(l); return [r.status, r.why, r.at.slice(0, 10)]; };
const T = [
  ['no estimate', L(), {}, ['Reviewing', '', '']],
  ['an estimate with a line, tied to the lead', L(), { estimates: [E({ leadId: 'L1' })] }, ['Estimating', 'estimate started', '2026-12-20']],
  ['an amount and no line', L(), { estimates: [E({ leadId: 'L1', lines: [] })] }, ['Estimating', 'estimate started', '2026-12-20']],
  ['an empty estimate row', L(), { estimates: [E({ leadId: 'L1', lines: [{ id: 'x' }], totalCharge: 0 })] }, ['Reviewing', '', '']],
  ['only the automatic preliminary estimate', L(), { estimates: [E({ leadId: 'L1', auto: true, createdBy: 'Auto takeoff' })] }, ['Reviewing', '', '']],
  ['the automatic one after a person changed it', L(), { estimates: [E({ leadId: 'L1', auto: true, createdBy: 'Auto takeoff', editedBy: 'Demo Estimator' })] }, ['Estimating', 'estimate started', '2026-12-20']],
  ['a deleted estimate', L(), { estimates: [E({ leadId: 'L1' })], gone: () => true }, ['Reviewing', '', '']],
  ['the estimate is on the job made from the lead', L(), { projects: [{ id: 'P1', leadId: 'L1' }], estimates: [E({ pid: 'P1' })] }, ['Estimating', 'estimate started', '2026-12-20']],
  ['the same name and the same address', L({ address: '12 Demo Street, Memphis, TN' }), { estimates: [E({ name: 'Demo Library Roof', address: '12 Demo St' })] }, ['Estimating', 'estimate started', '2026-12-20']],
  ['the same name only', L(), { estimates: [E({ name: 'Demo Library Roof' })] }, ['Reviewing', '', '']],
  ['two estimates that both could be it', L({ address: '12 Demo Street' }), { estimates: [E({ name: 'Demo Library Roof', address: '12 Demo St' }), E({ id: 'E2', name: 'Demo Library Roof', address: '12 Demo St' })] }, ['Reviewing', '', '']],
  ['the same name and bid number', L({ bidNumber: 'ITB 27-014' }), { estimates: [E({ name: 'ITB 27-014 - Demo Library Roof', bidNumber: 'ITB 27-014' })] }, ['Estimating', 'estimate started', '2026-12-20']],
  ['an estimate of another lead with this name', L({ address: '12 Demo St' }), { estimates: [E({ leadId: 'LX', name: 'Demo Library Roof', address: '12 Demo St' })] }, ['Reviewing', '', '']],
  ['our own PDF put on it', L({ ourEst: [{ id: 'f1', ref: 'r', name: 'a.pdf', at: D(21) }] }), {}, ['Estimating', 'estimate PDF added', '2026-12-21']],
  ['plans attached, nothing else', L({ docs: [{ ref: 'r', name: 'plans.pdf' }], plansLinks: [{ url: 'https://x.test' }] }), {}, ['Reviewing', '', '']],
  ['a plan a person priced', L(), { plans: [{ id: 'pl1', pid: 'L1', by: 'Demo Estimator', updatedAt: D(19), est: { lines: line, total: 5 } }] }, ['Estimating', 'plan priced', '2026-12-19']],
  ['the automatic plan', L(), { plans: [{ id: 'auto_L1', pid: 'L1', by: 'Auto', est: { lines: line, total: 5 } }] }, ['Reviewing', '', '']],
  ['a takeoff a person started', L(), { takeoffs: [{ id: 't1', pid: 'L1', status: 'draft', createdBy: 'Demo Estimator', createdAt: D(18) }] }, ['Estimating', 'takeoff started', '2026-12-18']],
  ['sent from the CRM', L(), { estimates: [E({ leadId: 'L1', status: 'Sent', sentPdf: { sentAt: D(22) }, sentDate: '2026-12-22' })] }, ['Submitted', 'estimate sent', '2026-12-22']],
  ['a brought-in paper that only says "sent"', L(), { estimates: [E({ leadId: 'L1', status: 'sent', source: 'upload', sentDate: '2026-12-22' })] }, ['Estimating', 'estimate started', '2026-12-20']],
  ['saved as "submitted" in small letters', L({ bidStatus: 'submitted', submittedAt: D(23) }), {}, ['Submitted', 'submitted', '2026-12-23']],
  ['marked submitted a day after it was sent', L({ bidStatus: 'Submitted', submittedAt: D(23), bidStatusAt: D(23) }), { estimates: [E({ leadId: 'L1', sentPdf: { sentAt: D(22) } })] }, ['Submitted', 'submitted', '2026-12-22']],
  ['an estimate from two years ago, same name and address', L({ createdAt: D(10), address: '12 Demo St' }), { estimates: [E({ name: 'Demo Library Roof', address: '12 Demo St', createdAt: '2024-12-01T15:00:00.000Z', savedAt: '2024-12-02T15:00:00.000Z', sentDate: '2024-12-02' })] }, ['Reviewing', '', '']],
  ['an old estimate on a job the new bid also points to', L({ createdAt: D(10), pid: 'P1' }), { projects: [{ id: 'P1', proposalSentAt: '2024-12-02T15:00:00.000Z' }], estimates: [E({ pid: 'P1', createdAt: '2024-12-01T15:00:00.000Z', sentDate: '2024-12-02' })] }, ['Reviewing', '', '']],
  ['Won stays', L({ bidStatus: 'Reviewing', stage: 'Won' }), { estimates: [E({ leadId: 'L1' })] }, ['Won', '', '']],
  ['Lost stays', L({ stage: 'Lost' }), { estimates: [E({ leadId: 'L1' })] }, ['Lost', '', '']],
  ['No bid stays', L({ notBidding: true }), { estimates: [E({ leadId: 'L1' })] }, ['No bid', '', '']],
];
for (const [n, l, o, want] of T) { const g = st(l, o); ok(JSON.stringify(g) === JSON.stringify(want), n + ' → ' + want[0], g); }
{ /* a person sets it back to Reviewing: it stays until something new happens */
  const e = E({ leadId: 'L1' }), a = L(), seen = C.build({ leads: [a], estimates: [e] }).of(a).seen, b = L({ bidStatusAt: D(23), bidStatusBy: 'Demo Estimator', bidStatusSeen: seen });
  ok(st(b, { estimates: [e] })[0] === 'Reviewing' && /set by Demo/.test(st(b, { estimates: [e] })[1]), 'set back to Reviewing by hand: it stays', st(b, { estimates: [e] }));
  ok(st(b, { estimates: [Object.assign({}, e, { updatedAt: D(24), savedAt: D(24) })] })[0] === 'Reviewing', 'saved again with nothing changed: it still stays');
  ok(st(b, { estimates: [Object.assign({}, e, { totalCharge: 900, updatedAt: D(24) })] })[0] === 'Estimating', 'the estimate changed: Estimating again');
  ok(st(b, { estimates: [Object.assign({}, e, { sentPdf: { sentAt: D(24) } })] })[0] === 'Submitted', 'it was sent after that: Submitted');
  const early = L({ bidStatusAt: D(23), bidStatusBy: 'Demo Estimator', bidStatusSeen: [] });
  ok(st(early, { estimates: [e] })[0] === 'Reviewing', 'picked before this computer had the (older) estimate: it is not "new" when it arrives', st(early, { estimates: [e] }));
  ok(st(early, { plans: [{ id: 'pl1', pid: 'L1', by: 'Demo Estimator', createdAt: D(18), updatedAt: D(18), est: { lines: line, total: 5 } }] })[0] === 'Reviewing', 'the same with a plan that arrives later');
  const c = L({ bidStatus: 'Estimating', bidStatusAt: D(23), bidStatusSeen: C.build({ leads: [a], estimates: [Object.assign({}, e, { sentPdf: { sentAt: D(22) } })] }).of(a).seen });
  ok(st(c, { estimates: [Object.assign({}, e, { sentPdf: { sentAt: D(22) } })] })[0] === 'Estimating', 'set from Submitted back to Estimating by hand: it stays');
}
{ /* two leads merged: the estimate that belonged to the copy still counts, also when the copy is gone */
  const k = L({ mergedFrom: ['L0'] }), copy = L({ id: 'L0', archived: true, mergedInto: 'L1' }), e = E({ leadId: 'L0' });
  for (const [n, list] of [['the copy is archived', [k, copy]], ['the copy is gone', [k]]]) { const X = C.build({ leads: list, estimates: [e] }); ok(X.of(k).status === 'Estimating' && X.estimates(k).length === 1, 'merged leads, ' + n + ': the estimate counts for the one that is left', X.of(k)); } }
const P = [
  ['a bid number in front of one', { name: '63801 - Demo Aquatic Center' }, { name: 'Demo Aquatic Center' }, true],
  ['two bid numbers, one name, one due day', { name: '63801 - Demo State Park Cabins', bidNumber: '63801' }, { name: 'RFQ 32110-27 - Demo State Park Cabins', bidNumber: '32110-27' }, true],
  ['Phase 1 and Phase 2', { name: 'Demo Mill Phase 1' }, { name: 'Demo Mill Phase 2' }, false],
  ['different due days', { name: 'Demo Mill' }, { name: 'Demo Mill', bidDue: '2027-01-09' }, false],
  ['different streets', { name: 'Demo Mill', address: '1 Demo St' }, { name: 'Demo Mill', address: '9 Test Rd' }, false],
  ['a name everybody uses', { name: 'Roof Replacement' }, { name: 'Roof Replacement' }, false],
  ['a suite number is not a bid number', { name: 'Suite 200 - Demo Dental' }, { name: 'Suite 300 - Demo Dental' }, false],
  ['two schools with their number in front', { name: 'PS118 - Demo Gymnasium Floor' }, { name: 'PS119 - Demo Gymnasium Floor' }, false],
  ['two stores of one chain', { name: '#1201 - Demo Dollar Remodel' }, { name: '#1202 - Demo Dollar Remodel' }, false],
  ['two stores, three digits', { name: '#118 - Demo Dollar Remodel' }, { name: '#131 - Demo Dollar Remodel' }, false],
  ['two bid numbers of one list', { name: '27-014 - Demo Dollar Remodel', source: 'Plan room' }, { name: '27-215 - Demo Dollar Remodel', source: 'Plan room' }, false],
  ['two years', { name: '2026 - Demo Paving' }, { name: '2027 - Demo Paving' }, false],
  ['two packages', { name: 'Demo Mill - Bid Package 1' }, { name: 'Demo Mill - Bid Package 2' }, false],
  ['the same street, one without a due day', { name: 'Demo Mill', address: '1 Demo St', bidDue: '' }, { name: 'Demo Mill', address: '1 Demo Street' }, true],
];
for (const [n, a, b, want] of P) { const g = C.sameBid(L(Object.assign({ id: 'A' }, a)), L(Object.assign({ id: 'B' }, b))); ok(g === want, n + (want ? ' → one row' : ' → two rows'), g); }
{ const a = L({ id: 'A', name: '63801 - Demo Aquatic Center' }), b = L({ id: 'B', name: 'Demo Aquatic Center' }), X = C.build({ leads: [a, b], estimates: [E({ leadId: 'B' })] });
  ok(X.of(a).status === 'Estimating' && X.of(b).status === 'Estimating' && X.group(a).length === 2 && X.estimates(a).length === 1, 'the estimate of one counts for both');
  const c = Object.assign({}, a, { bidStatus: 'No bid', notBidding: true }), Y = C.build({ leads: [c, b], estimates: [] }); ok(Y.of(b).status === 'Reviewing', 'one copy passed on before: the other bid is not hidden');
  const d = Object.assign({}, c, { bidStatusFor: ['B'] }), Z = C.build({ leads: [d, b], estimates: [] }); ok(Z.of(b).status === 'No bid', 'the one row was set to No bid: both are'); }
{ const ls = [], es = []; for (let i = 0; i < 900; i++) ls.push(L({ id: 'S' + i, name: 'Sample Project ' + (i % 880) + ' Annex', address: i + ' Demo St' })); for (let i = 0; i < 2000; i++) es.push(E({ id: 'Q' + i, leadId: i % 3 ? 'S' + (i % 900) : '', name: 'Sample Project ' + (i % 880) + ' Annex', address: i + ' Demo St' }));
  const t0 = performance.now(), X = C.build({ leads: ls, estimates: es }); const t1 = performance.now(); ls.forEach(l => X.of(l)); const t2 = performance.now(); for (let k = 0; k < 20; k++) ls.forEach(l => X.of(l)); const t3 = performance.now();
  ok(t1 - t0 < 400 && t2 - t1 < 200 && (t3 - t2) / 20 < 5, `900 leads + 2,000 estimates: ${Math.round(t1 - t0)} ms once, ${Math.round(t2 - t1)} ms the first look, ${((t3 - t2) / 20).toFixed(2)} ms each next one`); }
console.log(`ESTROW_fn: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
