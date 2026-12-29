/* test_PAYROLLWALL_fn.mjs — patch PAYROLLWALL (owner's picture 12/28: about 20 "Put in a sub's portal" cards for GrayCo's own signed certified payroll).
   The real portal.js / portal-access.js / _lib/subsign.js on custportal_world's fake database. Made-up job, people and subs; nothing leaves this computer.
   The file names are the owner's pattern with a made-up job. Run: node tools/tests/test_PAYROLLWALL_fn.mjs */
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs');
const { put, get, RESEND, CALLS, handlerCall, S } = W;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const fn = n => require(path.join(W.FNDIR, n)), ADMIN = { authorization: 'Bearer good-admin' }, T0 = '2026-12-16T15:00:00.000Z';
const SUB = { id: 'SUBR', name: 'Riverbend Drywall LLC', contact: 'Rita Bend', email: 'rita@riverbend.test' }, OTH = { id: 'SUBO', name: 'Other Paint Co', contact: 'Olive Other', email: 'olive@otherpaint.test' };
const OWN = ['GrayCo_Certified_Payroll_03_Demo_School_WE_12-19-2026_SIGNED.pdf', 'GrayCo_Certified_Payroll_03_Demo_School_WE_12-19-2026_SIGNED.docx', 'GrayCo_Certified_Payroll_04_Demo_School_WE_12-26-2026_NO_WORK_SIGNED.pdf', 'GrayCo_Certified_Payroll_04_Demo_School_WE_12-26-2026_NO_WORK_SIGNED.docx', 'GrayCo_WH-347_Demo_School.pdf', 'WH-347 Week 2.pdf'];
const SUBS = ['Riverbend_Drywall_Certified_Payroll_01_Demo_School_WE_12-19-2026_SIGNED.pdf'];
try {
  const D = []; let n = 0;
  const doc = (name, o) => { const d = Object.assign({ id: 'PW' + (++n), pid: S.pid, name, cat: 'Certified Payroll', type: 'application/pdf', ref: W.storeFile(W.pdfOf(name.replace(/\.\w+$/, ''), ['Made up ' + n]), 'pdf', 'application/pdf'), by: 'Demo Owner', source: 'zip-import', zipBatch: 'B1', uploadedAt: T0, savedAt: T0, portalShare: true, portalLive: true, portalLiveAt: T0, portalLiveBy: 'Demo Owner' }, o || {}); D.push(d); return d; };
  const start = (docs) => { W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches(); W.fullClock(); W.setAt('2026-12-16T18:00:00Z'); put('gc_automation_pause', { on: true, until: '2027-01-01', by: 'Demo Owner' }); try { fn('_lib/pause.js').reset(); } catch (e) {}
    const j = get('projects'); j[0].subs.push({ id: 'R1', subId: SUB.id, name: SUB.name, status: 'Awarded' }, { id: 'R2', subId: OTH.id, name: OTH.name, status: 'Awarded' }); put('projects', j); put('subs', get('subs').concat([SUB, OTH])); put('projectDocs', get('projectDocs').concat(docs)); W.resetCaches(); };
  const C = fn('portal.js')._core, PA = fn('portal-access.js'), SS = fn('_lib/subsign.js');
  const cards = () => (get('gc_approval_queue') || []).filter(x => x && x.kind === 'portal_publish'), of = id => cards().find(x => (x.meta || {}).refId === id), scan = () => handlerCall('portal', { action: 'gate', op: 'scan', projectId: S.pid }, ADMIN);
  const custSees = async re => { W.resetCaches(); C._gateReset(); const d = await C.crmData(true); return re.test(JSON.stringify(await C.buildView(d, C.findProject(d, S.pid), { noGateQueue: true }))); };
  const subSees = async (id, re) => re.test(JSON.stringify(await PA._core.pHome(await PA._core.partnerCtx({ sub_id: id })))), approve = (id, x) => handlerCall('portal', Object.assign({ action: 'approval', op: 'approve', id }, x || {}), ADMIN);

  console.log('1. the owner\'s ZIP: his own payroll and a sub\'s signed one');
  const own = OWN.map(x => doc(x)), sg = SUBS.map(x => doc(x)); start(own.concat(sg)); const m0 = RESEND.length, c0 = CALLS.length;
  ok((await scan()).status === 200 && cards().filter(x => own.concat(sg).some(d => d.id === (x.meta || {}).refId)).length === 0 && !cards().some(x => /payroll|347/i.test(JSON.stringify(x))), 'no card for any of the ' + own.concat(sg).length + ' files', cards().map(x => x.title));
  ok(!(await custSees(/Certified.Payroll|WH.?347/i)), 'none is on the customer\'s page (the box an import starts with is not a person\'s tick)');
  ok(!(await subSees('SUBR', /Payroll|WH.?347/i)) && !(await subSees('SUBO', /Payroll|WH.?347/i)), 'none is in a sub\'s portal');
  ok(get('projectDocs').filter(d => /^PW/.test(d.id) && !d.deleted).length === 7, 'all of them are still on the job');

  console.log('2. a person\'s own tick for the customer still works; the folder "Show in Sub Portal" does not open our payroll');
  let l = get('projectDocs'); l.find(d => d.id === own[0].id).portalLiveAt = '2026-12-16T16:00:00.000Z'; put('projectDocs', l);
  ok(await custSees(/GrayCo.Certified.Payroll.03/), 'ticked on the paper later: the customer sees that one'); ok(!(await custSees(/NO.WORK/)), '... and only that one');
  start([doc(OWN[0], { portalShare: false, portalLive: false, shareSubs: true }), doc(SUBS[0], { portalShare: false, portalLive: false, shareSubs: true }), doc('Davis-Bacon wage determination.pdf', { cat: 'Other', portalShare: false, portalLive: false, shareSubs: true }), doc('Site plan.pdf', { cat: 'Plans', portalShare: false, portalLive: false, shareSubs: true })]);
  const pick = async id => { W.resetCaches(); const d = Object.assign({}, await C.crmData(true), { subs: get('subs') }); return JSON.stringify(PA._docver.subDocPick(d, C.findProject(d, S.pid), { id })); };
  const a = await pick('SUBR'), b = await pick('SUBO'); ok(!/GrayCo_Cert/.test(a + b), 'ours: no sub', [a, b]); ok(/Riverbend_Drywall_Cert/.test(a) && !/Riverbend_Drywall_Cert/.test(b), 'a sub\'s own: that sub only, not the other one', [a.length, b.length]); ok([a, b].every(x => /Site plan/.test(x) && /wage determination/.test(x)), 'a plan and a wage determination for the subs are unchanged');

  console.log('3. cards that wait from before');
  const o1 = doc(OWN[0]), o2 = doc(SUBS[0]), o3 = doc('Contract with Pat Sample.pdf', { cat: 'Contracts', source: 'intake', by: 'GrayCo', portalLive: false }), o4 = doc(OWN[2], { source: 'intake' });
  const old = (id, ds) => ({ id, kind: 'portal_publish', status: 'waiting', step: 'pm', steps: ['pm'], approvals: [], jobId: S.pid, pid: S.pid, jobName: 'Sample', title: '📄 Put in a sub’s portal — Document: ' + ds[0].name, createdAt: '2026-12-16T1' + ds.length + ':00:00.000Z', updatedAt: T0, meta: Object.assign({ gateKey: 'd:' + ds[0].id, type: 'd', refId: ds[0].id }, ds.length > 1 ? { batch: true, gateKeys: ds.map(d => 'd:' + d.id), rows: ds.map(d => ({ key: 'd:' + d.id, title: d.name, refId: d.id })) } : { subPaper: true }) });
  const seedOld = async () => { start([o1, o2, o3, o4]); await scan(); put('gc_approval_queue', (get('gc_approval_queue') || []).filter(x => x.kind !== 'portal_publish').concat([old('Q1', [o1]), old('Q2', [o2]), old('Q3', [o3, o4])])); put(C.GATE_KEY, (get(C.GATE_KEY) || []).filter(x => !/^d:PW/.test(x.id)).concat([o1, o2, o3, o4].map(d => ({ id: 'd:' + d.id, pid: S.pid, type: 'd', title: d.name, refId: d.id, st: 'pending', at: T0 })))); W.resetCaches(); C._gateReset(); };
  await seedOld(); const r3 = await scan(), q = id => cards().find(x => x.id === id);
  ok(['Q1', 'Q2'].every(i => q(i).status === 'recorded' && q(i).archived === true && /payroll|signed/i.test(q(i).closedWhy) && !q(i).approvals.length), 'they close by themselves, archived with the reason (2 closed)', [r3.data, q('Q1')]);
  ok(q('Q3').status === 'waiting' && q('Q3').meta.gateKeys.join() === 'd:' + o3.id && !/Payroll/.test(JSON.stringify(q('Q3').meta)), 'a card with another paper on it keeps only that one', q('Q3'));
  ok(!(get(SS.KEY) || []).some(x => /payroll/i.test(x.docName)) && !(await custSees(/Certified.Payroll/i)), 'nothing was put in a portal by it');

  console.log('4. somebody presses Approve on such an old card anyway');
  await seedOld();
  for (const [id, x] of [['Q1', {}], ['Q1b', { subPick: 'SUBR' }], ['Q2', { subPick: 'SUBO' }]]) { if (id === 'Q1b') { put('gc_approval_queue', get('gc_approval_queue').concat([old('Q1b', [o1])])); W.resetCaches(); } const r = await approve(id, x); ok(!r.data.subPortal && !(get(SS.KEY) || []).some(y => /payroll/i.test(y.docName)), id + ': it goes in no sub\'s portal', r.data); }
  put('gc_approval_queue', get('gc_approval_queue').concat([Object.assign(old('Q9', [o1]), { meta: { gateKey: 'd:GONE', type: 'd', refId: 'GONE' } })])); W.resetCaches(); const r9 = await approve('Q9'); ok(r9.status === 409 && /stays on the job/.test(r9.data.error) && q('Q9').status === 'recorded' && q('Q9').archived, 'a card whose file is gone closes too when it is pressed', [r9.data, q('Q9')]);
  const r4 = await approve('Q3'); ok(!(await custSees(/NO.WORK/)), 'a batch card: our payroll on it does not reach the customer\'s page', r4.data);

  console.log('5. the server\'s own wall (any door)');
  const mk = (d, sub) => SS.create({ pid: S.pid, subId: sub, docRef: d.ref, docName: d.name, title: d.name, portalOnly: true });
  ok(!(await mk(o1, 'SUBR')).ok, 'our payroll to a sub: refused'); ok(!(await SS.create({ pid: S.pid, subId: 'SUBR', docRef: o1.ref, docName: 'Paper.pdf', title: 'Please sign', portalOnly: true })).ok, '... also under another name (the same file)');
  ok(!(await mk(o2, 'SUBO')).ok, 'one sub\'s payroll to another sub: refused');
  ok((await SS.create({ pid: S.pid, subId: 'SUBR', docRef: o3.ref, docName: 'Lien waiver.pdf', title: 'Lien waiver', kind: 'lien', portalOnly: true })).ok, 'a normal paper for a sub goes as before');

  console.log('6. a blank sheet for a named sub works as before; an import makes no pile');
  const f1 = doc('FOR RITA TO SIGN - Certified Payroll.pdf', { source: 'upload', portalLive: false }), f2 = doc('Riverbend Drywall Certified Payroll blank.pdf', { source: 'upload', portalLive: false }), f3 = doc('Davis_Bacon_Forms.pdf', { cat: 'Other', source: 'upload', portalLive: false }), zs = [1, 2, 3, 4].map(i => doc('Sub scope area ' + i + '.pdf', { cat: 'Sub Docs' }));
  start([f1, f2, f3].concat(zs)); await scan();
  ok(of(f1.id) && /Riverbend Drywall LLC’s portal/.test(of(f1.id).title) && of(f2.id) && /Riverbend Drywall LLC’s portal/.test(of(f2.id).title), 'a card for that sub', cards().map(x => x.title));
  ok(of(f3.id) && (await approve(of(f3.id).id)).data.needSub === true, 'a blank Davis-Bacon form without a name: a person picks the sub, as before');
  const r6 = await approve(of(f1.id).id); ok(r6.data.ok && r6.data.subPortal === SUB.name && await subSees('SUBR', /FOR RITA/) && !(await subSees('SUBO', /FOR RITA/)), 'approved: in that sub\'s portal to sign, not in the other one\'s', r6.data);
  ok(!zs.some(d => of(d.id)), 'four sub papers of one ZIP without a certain sub: no cards', cards().map(x => x.title));
  ok(RESEND.length === m0 && !CALLS.slice(c0).some(c => /resend|twilio|telnyx|sms/i.test(c)), 'nothing was e-mailed or texted in the whole test');
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('PAYROLLWALL_fn ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
