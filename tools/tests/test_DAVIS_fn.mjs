/* test_DAVIS_fn.mjs — patch DAVIS on the server: the REAL portal-access.js / davis-bacon.js / _lib/davisbacon.js on custportal_world's
   fake database. Made-up job, subs and workers only; nothing leaves this computer. Data-entry mode is ON throughout.
   Usage: env -u NODE_OPTIONS TZ=America/Chicago node tools/tests/test_DAVIS_fn.mjs [pdf dir] */
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs');
const { put, get, RESEND, CALLS, handlerCall, S } = W, OUT = process.argv[2] || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const fn = n => require(path.join(W.FNDIR, n));
const ADMIN = { authorization: 'Bearer good-admin' }, PM = { authorization: 'Bearer good-pm' };
const SUB = { id: 'SUBD', name: 'Demo Paint LLC', company: 'Demo Paint LLC', contact: 'Dana Example', address: '12 Sample Ave, Memphis, TN 38100', email: 'dana@demopaint.test' };
const SUB2 = { id: 'SUBE', name: 'Example Floors LLC', contact: 'Eli Example', address: '14 Sample Ave, Memphis, TN 38100', email: 'eli@examplefloors.test' };
const BIDDER = { id: 'SUBB', name: 'Only Bidding Co', email: 'b@bidding.test' };
const INK = (k) => [Array.from({ length: 20 }, (_, i) => [20 + i * 12, 100 + (i % 2 ? 1 : -1) * (10 + k * 3)])];
const CONSENT = { agree: true, version: 'v1' };
try {
  W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches(); W.fullClock(); W.setAt('2026-12-19T16:00:00Z');   /* Saturday, 10 AM Central */
  put('gc_automation_pause', { on: true, until: '2027-01-01', by: 'Demo Owner' }); try { fn('_lib/pause.js').reset(); } catch (e) {}
  const DB = fn('_lib/davisbacon.js'), PA = fn('portal-access.js');
  const row = (x, st) => ({ id: 'R' + x.id, subId: x.id, name: x.name, trade: 'Paint', status: st });
  const base = { createdAt: '2026-12-26T15:00:00Z' /* new since it went live */, status: 'active', address: '200 Demo St, Memphis, TN 38100', pm: S.pm.name, type: 'Commercial Reno', sector: 'Commercial' };
  put('projects', get('projects').concat([
    Object.assign({}, base, { id: 'PDB', name: 'Secret Agency Repairs', client: 'City of Secretville', autoPO: 'D101', subs: [row(SUB, 'Awarded'), row(SUB2, 'Awarded'), row(BIDDER, 'Bidding')],
      davisBacon: { contractNo: 'DEMO-77', wdNo: 'WD-DEMO-1', classes: [{ name: 'Painter', rate: 20, fringe: 4 }, { name: 'Laborer', rate: 15, fringe: 3 }], sendTo: { name: 'Demo Agency', email: 'payroll@agency.test' } } }),
    Object.assign({}, base, { id: 'PDB2', name: 'Second Public Job', address: '300 Demo St, Memphis, TN 38100', client: 'City of Secretville', autoPO: 'D102', subs: [row(SUB, 'Awarded')], davisBacon: { contractNo: 'DEMO-78', wdNo: 'WD-DEMO-1', classes: [{ name: 'Painter', rate: 20, fringe: 4 }] } }),
    Object.assign({}, base, { id: 'PRIV', name: 'Demo Cafe', client: 'Demo Cafe LLC', autoPO: 'D103', subs: [row(SUB, 'Awarded')] })]));
  put('subs', get('subs').concat([SUB, SUB2, BIDDER])); W.resetCaches();
  const mail0 = RESEND.length, calls0 = CALLS.length;
  const ctxOf = async id => Object.assign(await PA._core.partnerCtx({ sub_id: id }), { ip: '10.1.2.3', ua: 'test' });
  const deps = { cleanStrokes: x => (Array.isArray(x) ? x : []), signRefs: async refs => Object.fromEntries(refs.map(r => [r, 'https://files.test/' + r])), storeFile: async (b, n) => ({ ref: W.storeFile(Buffer.from('%PDF-1.4 hand'), 'pdf', 'application/pdf'), name: n, type: 'application/pdf' }) };
  const p = async (sub, body) => { try { return await DB.partner(await ctxOf(sub), body, deps); } catch (e) { return Object.assign({ ok: false, status: e.status, error: e.message }, e.extra || {}); } };
  const staff = (b, h) => handlerCall('davis-bacon', b, h || ADMIN);
  const cards = () => (get('gc_appr_cards') || []).filter(c => c.kind === 'davis_bacon');

  console.log('1. the week opens; the sub sees a packet with everything about the company and job, nothing about workers');
  const o1 = await staff({ op: 'open', pid: 'PDB', subId: 'SUBD', week: '2026-12-19' }), o1b = await staff({ op: 'open', pid: 'PDB', subId: 'SUBD', week: '2026-12-16' });
  ok(o1.data.made === true && o1b.data.made === false, 'opened once; the same week again opens nothing', [o1.data, o1b.data]);
  await staff({ op: 'open', pid: 'PDB2', subId: 'SUBD', week: '2026-12-19' });
  ok((await staff({ op: 'state' }, PM)).status === 403, 'a PM does not get the payroll list (pay)');
  const st0 = (await staff({ op: 'state' })).data; ok(st0.ok && st0.jobs.map(j => j.pid).sort().join() === 'PDB,PDB2' && st0.jobs.find(j => j.pid === 'PDB').subs.map(x => x.id).join() === 'SUBD,SUBE', 'the office sees both public jobs, not the private one; a bidder is not on the job', st0.jobs && st0.jobs.map(j => [j.pid, j.subs]));
  let home = await PA._core.pHome(await ctxOf('SUBD')); const ID = 'PDB|SUBD|2026-12-19', ID2 = 'PDB2|SUBD|2026-12-19';
  ok(home.davis && home.davis.open.length === 2 && !JSON.stringify(home.davis).includes('Secret'), 'the portal’s home lists both weeks by address — never the customer or job name', home.davis);
  let g = await p('SUBD', { op: 'get', id: ID });
  ok(g.ok && g.company === 'Demo Paint LLC' && /12 Sample Ave/.test(g.sheet.address) && g.sheet.signer === 'Dana Example' && g.cfg.wdNo === 'WD-DEMO-1' && g.sheet.payrollNo === '1' && g.sheet.workers.length === 0 && g.lastWorkers.length === 0, 'company, owner, address, contract, wage determination, week and payroll no. are filled in; workers blank', g);
  ok((await p('SUBE', { op: 'get', id: ID })).status === 404, 'another sub can’t open it');
  const bl = await p('SUBD', { op: 'blank', id: ID }); ok(bl.ok && /^https/.test(bl.url), 'blank sheets to print', bl);

  console.log('2. save as they type; a whole Social Security number is never kept');
  const w1 = { id: 'w1', name: 'Worker One', last4: '1234', kind: 'w2', exempt: '1', cls: 'Painter', hrs: ['', '9', '9', '9', '9', '', ''], rate: '26', fica: '50', wh: '20', other: '', otherWhat: '' };
  const sheet = o => Object.assign({ workers: [w1], fringe: 'cash', payrollNo: '1', waiverAmt: '1800', signer: 'Dana Example', title: 'Owner' }, o);
  const s1 = await p('SUBD', { op: 'save', id: ID, rev: 0, sheet: sheet({ fringe: '' }) }), sBad = await p('SUBD', { op: 'save', id: ID, rev: 1, sheet: sheet({ workers: [Object.assign({}, w1, { last4: '123-45-6789' })] }) });
  ok(s1.ok && s1.rev === 1 && sBad.status === 400 && !JSON.stringify(get('gc_davis:PDB') || W.TABLES.gc_lead_inbox_kv || '').includes('123-45-6789'), 'the draft is saved; nine digits are refused and not written', [s1, sBad]);
  const cf = await p('SUBD', { op: 'save', id: ID, rev: 0, sheet: sheet() }); ok(cf.conflict === true && cf.rev === 1 && cf.sheet.workers[0].name === 'Worker One', 'an old phone does not overwrite newer typing', cf);
  { const sv = (dev, at, rev, fringe) => p('SUBD', { op: 'save', id: ID, rev, dev, at, sheet: sheet({ fringe }) }); const a1 = await sv('phoneA', 100, 1, 'plan'), a2 = await sv('phoneA', 200, 1, 'cash'), late = await sv('phoneA', 150, 1, 'plan'), other = await sv('phoneB', 300, 1, 'plan'), now = (await DB.doc('PDB')).packets['SUBD|2026-12-19'];
    ok(a1.ok && a2.ok && late.ok && other.conflict === true && now.draft.fringe === 'cash', 'the page closed while a save was on its way: the same phone’s newest typing wins, a late old one is ignored, another phone still asks', [a1, a2, late, other]); }
  await p('SUBD', { op: 'save', id: ID2, rev: 0, sheet: sheet({ workers: [Object.assign({}, w1, { hrs: ['', '', '', '', '', '6', ''] })] }) });

  console.log('3. what can’t be signed');
  const SIGN = o => Object.assign({ op: 'sign', id: ID, sheet: sheet(), name: 'Dana Example', title: 'Owner', agree: true, esignConsent: CONSENT, strokes: INK(1) }, o);
  const c1 = await p('SUBD', SIGN({ sheet: sheet({ fringe: '' }) })); ok(c1.status === 400 && c1.problems.some(x => x.code === 'fringe') && c1.problems.some(x => x.code === 'db3'), 'no fringe box, and the worker’s DB-3 is missing', c1);
  ok((await p('SUBD', SIGN({ sheet: sheet({ workers: [] }) }))).problems.some(x => x.code === 'noworkers'), 'a blank sheet');
  ok((await p('SUBD', { op: 'ack', id: ID, worker: w1, strokes: INK(1), rep: INK(1), repName: 'Dana Example', repTitle: 'Owner' })).status === 400, 'the owner’s signature on the worker’s line is refused');
  const ak = await p('SUBD', { op: 'ack', id: ID, worker: w1, strokes: INK(2), rep: INK(1), repName: 'Dana Example', repTitle: 'Owner' }); ok(ak.ok, 'the worker signs their own DB-3', ak);
  ok((await p('SUBD', SIGN({ sheet: sheet({ workers: [Object.assign({}, w1, { rate: '23.99' })] }) }))).problems.some(x => x.code === 'below'), 'a rate under rate + fringe');
  ok((await p('SUBD', SIGN({ strokes: [] }))).status === 400, 'no finger signature');

  console.log('4. signed → PDF, one card for the office + admins');
  const sg = await p('SUBD', SIGN()); ok(sg.ok && sg.status === 'signed', 'signed', sg);
  const D1 = await DB.doc('PDB'), pk = D1.packets['SUBD|2026-12-19'], r = pk.cur.rows[0];
  ok(r.hours === 36 && r.otHours === 0 && r.weekHours === 42 && pk.cur.sig.date === '2026-12-19', 'hours, the week over both jobs, and the date the server set', r);
  const file = W.FILES[pk.cur.ref.replace('sb:crm-files/', '')], buf = file && file.bytes; const txt = buf ? buf.toString('latin1') : '';
  ok(/^%PDF/.test(txt) && (txt.match(/\/Type \/Page /g) || []).length === 4 && /CERTIFIED PAYROLL/.test(txt) && /STATEMENT OF COMPLIANCE/.test(txt) && /CONDITIONAL WAIVER/.test(txt) && /FORM DB-3/.test(txt) && !/Secret Agency|Secretville/.test(txt), 'one PDF: payroll, statement, waiver, the new worker’s DB-3; no customer name', txt.length);
  if (OUT && buf) fs.writeFileSync(path.join(OUT, 'finished_packet.pdf'), buf);
  ok(/Certified Payroll/.test(pk.cur.name) && /WE 2026-12-19/.test(pk.cur.name), 'named for the job files', pk.cur.name);
  ok(cards().length === 1 && cards()[0].title === 'Demo Paint LLC’s payroll for week ending 12/19/2026 is in' && cards()[0].roles.join() === 'admin,office', 'ONE notice, to the admins and the office', cards());
  ok((await p('SUBD', { op: 'save', id: ID, rev: 9, sheet: sheet() })).status === 409, 'a signed week can’t be changed');
  const g2 = await p('SUBD', { op: 'get', id: ID2 }); ok(g2.lastWorkers.length === 1 && g2.lastWorkers[0].hrs.join('') === '' && g2.lastWorkers[0].rate === '26' && g2.acks.length === 1, '“last week’s workers” is offered (hours blank); the DB-3 is not asked again', g2.lastWorkers);
  const other = fn('_lib/../../../davisbacon-core.js'); const cc = other.calc(sheet({ workers: [Object.assign({}, w1, { hrs: ['', '', '', '', '', '6', ''] })] }), g2.others, 'PDB2').rows[0]; ok(cc.otHours === 2 && cc.hours === 6, 'the second job carries the 2 overtime hours (36 + 6)', cc);

  console.log('5. the office checks it');
  const v = (await staff({ op: 'packet', id: ID })).data; ok(v.ok && v.rows[0].min === 24 && v.waiverAmt === 1800, 'the review shows rate against the required one', v);
  ok((await staff({ op: 'ok', id: ID }, PM)).status === 403 && (await staff({ op: 'back', id: ID, note: '' })).status === 400, 'a PM can’t OK it; sending back needs a note');
  ok((await staff({ op: 'back', id: ID, v: 1, note: 'Fix the Tuesday hours' })).data.ok, 'sent back with a note');
  g = await p('SUBD', { op: 'get', id: ID }); ok(g.status === 'back' && g.note === 'Fix the Tuesday hours' && g.sheet.workers[0].name === 'Worker One', 'the sub sees the note and their numbers', g.note);
  await p('SUBD', SIGN({ sheet: sheet({ workers: [Object.assign({}, w1, { hrs: ['', '9', '8', '9', '9', '', ''] })] }) }));
  const st1 = (await staff({ op: 'state', pid: 'PDB' })).data.jobs[0]; ok(st1.files.length === 2 && st1.files[0].archived === true && !st1.files[1].archived && st1.files[0].id !== st1.files[1].id, 'the corrected one replaces it, the first is archived', st1.files);
  ok(!JSON.stringify(st1.files).includes(pk.cur.ref) && (await staff({ op: 'doc', id: ID, doc: st1.files[1].id })).data.url && (await staff({ op: 'doc', id: ID, doc: st1.files[1].id }, PM)).status === 403, 'the job’s list has a stand-in address; the file itself only for the office and admins');
  const inbox = await fn('_lib/davisbacon.js').onInboxDecision({ meta: { packet: ID, v: 2 } }, 'approved', { name: 'Demo Admin', email: 'a@x.test' }); ok(inbox.ok && inbox.status === 'ok', 'OK from ✅ Approvals', inbox);

  console.log('6. no work, by hand');
  await staff({ op: 'open', pid: 'PDB', subId: 'SUBE', week: '2026-12-19' });
  const nw = await p('SUBE', { op: 'nowork', id: 'PDB|SUBE|2026-12-19' }); ok(nw.status === 'nowork', '“No work this week” is one tap', nw);
  await staff({ op: 'open', pid: 'PDB', subId: 'SUBE', week: '2026-12-12' }); const E = 'PDB|SUBE|2026-12-12';
  await p('SUBE', { op: 'upload', id: E, file: 'x', name: 'sheet.pdf' }); const us = await p('SUBE', { op: 'upload-send', id: E }); ok(us.status === 'signed' && (await staff({ op: 'packet', id: E })).data.files.length === 1, 'a photo / PDF of the filled-out sheet goes to the office too', us);
  ok(RESEND.length === mail0 && !CALLS.slice(calls0).some(c => /resend|twilio|telnyx|sms/i.test(JSON.stringify(c))), 'nothing e-mailed or texted to anybody', RESEND.slice(mail0).map(m => m.subject));
  console.log('7. every Saturday, by itself');
  const AR = fn('_lib/automations.js'), run = async () => { W.resetCaches(); const r = await handlerCall('davis-bacon-scheduled', { next_run: 'x' }, {}); return r.data; };
  ok((await handlerCall('davis-bacon-scheduled', {}, {})).status === 403, 'only the schedule can start it');
  W.setAt('2026-12-25T16:00:00Z'); ok(/^Fri/.test((await run()).wait), 'Friday: nothing'); W.setAt('2026-12-26T14:05:00Z'); ok(/^Sat 8/.test((await run()).wait), 'Saturday 8 AM in Memphis: not yet');
  W.setAt('2026-12-26T15:05:00Z'); const r1 = await run(), r2 = await run(); ok(r1.jobs === 2 && r1.opened === 3 && r2.opened === 0, 'Saturday 9 AM: one packet per sub per public job (3); a second run opens nothing; not the private job, not the bidder', [r1, r2]);
  home = await PA._core.pHome(await ctxOf('SUBE')); ok(home.davis.open.length === 1 && home.davis.open[0].week === '2026-12-26', 'it is on that sub’s Home', home.davis.open);
  W.setAt('2027-01-09T15:05:00Z'); const r3 = await run(); ok(r3.opened === 6, 'a missed Saturday is caught up (2 weeks × 3)', r3);
  const on0 = AR.isOn; AR.isOn = async k => k === 'davis_saturday' ? false : on0(k); W.setAt('2027-01-16T15:05:00Z'); ok((await run()).off === true, 'the switch in ⚙ Automations stops it'); AR.isOn = on0;
  ok(RESEND.length === mail0 && !CALLS.slice(calls0).some(c => /resend|twilio|telnyx|sms/i.test(JSON.stringify(c))), 'no text and no e-mail went out');
  console.log('8. no paperwork, no pay');
  put('invs', (get('invs') || []).concat([{ id: 'B1', type: 'sub', pid: 'PDB', subId: 'SUBD', sub: SUB.name, amt: 500, date: '2026-12-18', recvDate: '2026-12-18', status: 'approved' }, { id: 'B2', type: 'sub', pid: 'PDB', subId: 'SUBD', sub: SUB.name, amt: 700, date: '2026-12-30', recvDate: '2026-12-30', status: 'approved' },
    { id: 'B3', type: 'sub', pid: 'PRIV', subId: 'SUBD', sub: SUB.name, amt: 900, date: '2026-12-30', recvDate: '2026-12-30', status: 'approved' }])); W.resetCaches();
  const HL = (await staff({ op: 'holds' }, PM)).data, CORE = require(path.join(W.ROOT, 'davisbacon-core.js')), J1 = HL.ok && HL.holds.PDB, bh = d => CORE.billHold({ packets: J1.subs.SUBD.weeks, first: J1.subs.SUBD.first, date: d, today: HL.today }).map(x => x.week).join();
  ok(HL.ok && HL.canRelease === false && !/rate|gross|amt|last4/.test(JSON.stringify(HL)), 'a PM sees which papers are missing, never a pay number', HL.error);
  ok(J1 && bh('2026-12-18') === '' && bh('2026-12-30') === '2026-12-26,2027-01-02' && !HL.holds.PRIV, 'the bill for the OK’d week is free; the later one waits for two weeks; a private job never waits', J1 && [bh('2026-12-18'), bh('2026-12-30')]);
  home = await PA._core.pHome(await ctxOf('SUBD')); ok(home.davis && home.davis.hold.map(x => x.week).join() === '2026-12-26,2027-01-02' && !JSON.stringify(home.davis.hold).includes('Secret'), 'the sub sees the same two weeks in their portal', home.davis && home.davis.hold);
  const R26 = 'PDB|SUBD|2026-12-26'; ok((await staff({ op: 'release', id: R26, why: 'agency has it' }, PM)).status === 403 && (await staff({ op: 'release', id: R26, why: '' })).status === 400, 'only an admin releases, and only with a reason');
  ok((await staff({ op: 'release', id: R26, why: 'the agency has the paper copy' })).data.ok && (await DB.doc('PDB')).packets['SUBD|2026-12-26'].released.why === 'the agency has the paper copy' && (await DB.doc('PDB')).log.some(l => /RELEASED/.test(l.what)), 'released: who, when and why are kept');
  home = await PA._core.pHome(await ctxOf('SUBD')); ok(home.davis.hold.map(x => x.week).join() === '2027-01-02' && home.davis.open.some(x => x.id === R26), 'one week left; the released week is still theirs to fill out', home.davis.hold);
  console.log('9. our own people’s payroll');
  const OW = fn('_lib/davisown.js'); OW.D.clocks = async () => [{ key: 'gc_timeclock_hal', value: [] }];
  const hal = { id: 'U7', name: 'Hal Hourly', email: 'hal@example.com', role: 'Crew', active: true }, sal = { id: 'U8', name: 'Sam Salary', email: 'sam@example.com', role: 'Superintendent', active: true }, nora = { id: 'U9', name: 'Nora Norate', email: 'nora@example.com', role: 'Crew', active: true };
  put('users', get('users').concat([hal, sal, nora])); put('payrollProfiles', [{ userId: 'U7', email: hal.email, name: hal.name, payType: 'hourly', hourlyRate: 30, rateHistory: [{ field: 'hourlyRate', from: 28, to: 30, effective: '2027-01-17' }] }, { userId: 'U8', email: sal.email, name: sal.name, payType: 'salary', annualSalary: 1 }, { userId: 'U9', email: nora.email, name: nora.name, payType: 'hourly' }]);
  const pu = (id, u, date, a, b, segs) => ({ id, user: u.name, date, clockIn: a, clockOut: b, jobSegs: segs, updatedAt: date });
  put('timesheets', ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14'].map((d, i) => pu('T' + i, hal, d, '07:00', '18:00', [{ pid: 'PDB', at: '07:00' }, { pid: 'PRIV', at: '16:00' }])).concat([pu('T9', sal, '2027-01-11', '08:00', '12:00', [{ pid: 'PDB', at: '08:00' }]), pu('T10', nora, '2027-01-20', '08:00', '12:00', [{ pid: 'PDB', at: '08:00' }])])); put('payrollRuns', []);
  W.setAt('2027-01-16T15:05:00Z'); const r5 = await run(); ok(r5.own === 1 && (await DB.doc('PDB')).packets['OWN|2027-01-16'], 'Saturday also opens our own payroll for the job somebody hourly worked on', r5);
  const OID = 'PDB|OWN|2027-01-16'; ok((await staff({ op: 'own-get', id: OID }, PM)).status === 403, 'a PM can’t open it (pay rates)');
  let o = (await staff({ op: 'own-get', id: OID })).data;
  ok(o.ok && o.rows.length === 1 && o.rows[0].hours === 36 && o.rows[0].weekHours === 44 && o.rows[0].otHours === 4 && o.rows[0].rate === 28, 'hours on this job from the time clock (36 of 44), overtime over 40, and the rate that was in effect that week', o.rows && o.rows.map(r => [r.hours, r.weekHours, r.otHours, r.rate]));
  ok(o.notes.some(n => /Sam Salary/.test(n)) && o.problems.some(x => /classification/.test(x)) && o.problems.some(x => /last 4/.test(x)) && o.problems.some(x => /Needs info — type the FICA/.test(x)) && o.approved === false, 'salaried people are named, not listed; what is missing is Needs info', [o.notes, o.problems]);
  ok((await staff({ op: 'own-save', id: OID, people: { U7: { last4: '123456789' } } })).status === 400, 'a whole Social Security number is refused');
  o = (await staff({ op: 'own-save', id: OID, fringe: 'cash', people: { U7: { cls: 'Painter', last4: '4321', exempt: '1', fica: '80.10', wh: '55' } } })).data; ok(o.ok && o.problems.length === 0 && o.rows[0].min === 24, 'filled in: nothing is missing', o.problems || o);
  const OS = x => Object.assign({ op: 'own-sign', id: OID, name: 'Demo Admin', title: 'President', agree: true, strokes: INK(1) }, x), s0 = await staff(OS()); ok(s0.status === 400 && /not approved yet/.test(s0.data.error), 'hours not on an approved payroll: the signer has to say he checked them', s0.data);
  ok((await staff(OS({ hoursOk: true }), PM)).status === 403, 'only an admin signs'); put('payrollRuns', [{ id: 'RUN1', status: 'approved', from: '2027-01-07', to: '2027-01-20', approvedAt: '2027-01-21' }]);
  const s1o = await staff(OS()); const op1 = (await DB.doc('PDB')).packets['OWN|2027-01-16']; const otx = op1.cur && W.FILES[op1.cur.ref.replace('sb:crm-files/', '')].bytes.toString('latin1'); ok(s1o.data.ok && op1.status === 'ok' && /CERTIFIED PAYROLL/.test(otx) && !/CONDITIONAL WAIVER/.test(otx), 'signed by an admin: payroll + statement, no lien waiver', s1o.data); if (OUT && otx) fs.writeFileSync(path.join(OUT, 'our_payroll.pdf'), Buffer.from(otx, 'latin1'));
  W.setAt('2027-01-23T15:05:00Z'); await run(); o = (await staff({ op: 'own-get', id: 'PDB|OWN|2027-01-23' })).data; ok(o.ok && o.rows[0].name === 'Nora Norate' && !o.rows[0].cls && o.problems.some(x => /Nora Norate: Needs info — no hourly rate/.test(x)), 'no rate on payroll = Needs info, never a guess', o.problems);
  put('timesheets', get('timesheets').concat([pu('T20', hal, '2027-01-19', '08:00', '12:00', [{ pid: 'PDB', at: '08:00' }])])); o = (await staff({ op: 'own-get', id: 'PDB|OWN|2027-01-23' })).data; const hr = o.workers.find(w => w.key === 'U7'); ok(hr && hr.cls === 'Painter' && hr.last4 === '4321' && hr.fica === '' && o.rows.find(r => r.key === 'U7').rate === 30, 'next week the classification and last 4 are remembered for this job; the new rate; deductions blank', hr);
  ok(!JSON.stringify((await staff({ op: 'holds' }, PM)).data).includes('OWN') && !JSON.stringify(await PA._core.pHome(await ctxOf('SUBD'))).includes('OWN|'), 'our own payroll never shows to a sub and holds nobody’s pay');
  { console.log('10. the papers go with the bill');
  const C0 = fn('portal.js')._core, SD = fn('_lib/davissend.js'), approve = id => handlerCall('portal', { action: 'approval', op: 'approve', id }, ADMIN), sentOf = async (pid) => Object.values((await DB.doc(pid)).packets).filter(x => x.sent).map(x => x.id).sort();
  put('projects', get('projects').map(x => /^(PDB|PRIV)$/.test(x.id) ? Object.assign({}, x, { clientEmail: 'ap@agency.test', clientName: 'Agency AP' }) : x));
  put('invs', (get('invs') || []).concat([{ id: 'INVD', pid: 'PDB', type: 'client', number: '901', status: 'sent', date: '2027-01-17', total: 5000, amount: 5000, items: [{ desc: 'Work', amount: 5000 }] }, { id: 'INVP', pid: 'PRIV', type: 'client', number: '902', status: 'sent', date: '2027-01-17', total: 700, amount: 700, items: [{ desc: 'Work', amount: 700 }] }])); W.resetCaches();
  const qd = await C0.queueInvoiceMail('INVD'), qp = await C0.queueInvoiceMail('INVP'); ok(qd.out.queued && qp.out.queued, 'both invoices wait in Approvals', [qd.out, qp.out]);
  const pl = (await staff({ op: 'send-plan', card: 'appr_inv_INVD' }, PM)).data; const okd = Object.values((await DB.doc('PDB')).packets).filter(x => /^(ok|nowork)$/.test(x.status) && x.week <= '2027-01-17').map(x => x.id).sort();
  ok(pl.on && pl.block === true && pl.ready.map(x => x.id).sort().join() === okd.join() && okd.includes('PDB|OWN|2027-01-16') && okd.some(x => /SUBD/.test(x)) && pl.missing.length > 0 && !/rate|gross|\d{4}\.\d\d/.test(JSON.stringify(pl)) && pl.cc === 'payroll@agency.test', 'the send screen lists what goes and what is missing by sub and week, no pay', pl);
  ok(!pl.ready.concat(pl.missing).some(x => x.week > '2027-01-17'), 'only weeks up to the invoice’s date');
  ok((await staff({ op: 'send-plan', card: 'appr_inv_INVP' })).data.on === false, 'a private job’s invoice: nothing to do with this');
  let m0 = RESEND.length, a1 = await approve('appr_inv_INVD'); ok(!a1.data.ok && /Certified payroll is missing/.test(a1.data.error) && /week ending/.test(a1.data.error) && RESEND.length === m0 && !(await sentOf('PDB')).length, 'approving it with a week missing sends nothing and says which', a1.data);
  ok((await staff({ op: 'send-choice', card: 'appr_inv_INVD', go: 'ready' }, PM)).status === 403, 'the office or an admin decides'); const c9 = (await staff({ op: 'send-choice', card: 'appr_inv_INVD', go: 'ready' })).data; ok(c9.ok && c9.block === false && c9.choice.go === 'ready', 'a person chose: send what we have', c9);
  a1 = await approve('appr_inv_INVD'); const em = RESEND[RESEND.length - 1] || {}, pack = arr => (arr || []).find(x => /^Certified payroll/.test(x.filename)), pd = pack(em.attachments), pt = pd ? Buffer.from(pd.content, 'base64').toString('latin1') : '';
  ok(a1.data.ok && RESEND.length === m0 + 1 && em.to.includes('ap@agency.test') && em.cc.includes('payroll@agency.test') && em.attachments.length >= 2 && /CERTIFIED PAYROLL PACKET/.test(pt) && /To follow/.test(pt) && !/CONDITIONAL WAIVER|1,800/.test(pt) && /Hal Hourly/.test(pt), 'the one invoice e-mail carries the invoice + one packet (ours and the subs’; never a sub’s lien waiver or what we pay them; what follows later is named)', [a1.data, em.to, em.cc, (em.attachments || []).map(x => x.filename)]);
  if (OUT && pd) fs.writeFileSync(path.join(OUT, 'packet_with_invoice.pdf'), Buffer.from(pd.content, 'base64'));
  ok((await sentOf('PDB')).join() === okd.join(), 'each one is marked sent', await sentOf('PDB')); const jb = (await staff({ op: 'state', pid: 'PDB' })).data.jobs[0]; ok(jb.sends.length === 1 && /ap@agency/.test(jb.sends[0].to) && jb.sends[0].bill === 'Invoice #901', 'the job says when, to whom and with which bill', jb.sends);
  m0 = RESEND.length; const a2 = await approve('appr_inv_INVP'); ok(a2.data.ok && RESEND.length === m0 + 1 && !pack(RESEND[m0].attachments), 'the private job’s invoice goes as always', a2.data);
  /* a GC's pay app, later: only what has not gone yet */
  const GI = { id: 'appr_gcp_pa_T1', kind: 'gcp_payapp_invoice', jobId: 'PDB', to: 'billing@gc.test', subject: 'Pay application #2', html: '<p>Hello</p>', attachments: [], createdAt: '2027-01-23T15:00:00Z', meta: { gcp: 'payapp', pid: 'PDB', payappId: 'T1' } };
  const ns = await p('SUBD', { op: 'nowork', id: 'PDB|SUBD|2027-01-23', name: 'Dana Example', title: 'Owner', agree: true, esignConsent: CONSENT, strokes: INK(1) }); let pg = await SD.plan(GI); ok(pg.bill === 'Pay application #2' && !pg.ready.some(x => okd.includes(x.id)) && pg.ready.some(x => x.id === 'PDB|SUBD|2027-01-23' && x.nowork), 'the next bill lists only new weeks', [ns, pg && pg.ready]);
  m0 = RESEND.length; const g1 = await fn('_lib/gcp.js').onApproved(GI, new Date().toISOString()); ok(!g1.ok && /missing/.test(g1.error) && RESEND.length === m0, 'the GC pay app waits the same way', g1); await SD.choose(GI, 'none', { name: 'Demo Admin' });
  const g2 = await fn('_lib/gcp.js').onApproved(GI, new Date().toISOString()); ok(g2.ok && RESEND.length === m0 + 1 && !pack(RESEND[m0].attachments) && !(await sentOf('PDB')).includes('PDB|SUBD|2027-01-23'), '“send without them” sends the bill alone and marks nothing', g2);
  /* the payer's own site: open the packet, hand it in, mark it */
  const pk1 = (await staff({ op: 'pack', pid: 'PDB' })).data; ok(pk1.ok && /^https/.test(pk1.url) && pk1.ready.length >= 1, 'the packet can be opened from the job', pk1); const ps = (await staff({ op: 'pack-sent', pid: 'PDB', ids: pk1.ready.map(x => x.id), to: 'Agency website' })).data; ok(ps.ok && ps.n === pk1.ready.length && (await staff({ op: 'pack', pid: 'PDB' })).data.ok === false, 'marked handed in; nothing is left to send', ps);
  /* a mistake found later: sent back after the OK → the corrected one goes again */
  const bk = await staff({ op: 'back', id: ID, note: 'Wrong class for Worker One' }); ok(bk.data.ok && (await DB.doc('PDB')).packets['SUBD|2026-12-19'].status === 'back', 'an OK’d payroll can still be sent back', bk.data);
  { const g0 = DB.D.get; DB.D.get = async () => { throw new Error('store down'); }; const pr = await SD.attach({ kind: 'invoice', jobId: 'PRIV', meta: { invoiceId: 'INVP' } }), pu = await SD.attach({ kind: 'invoice', jobId: 'PDB', meta: { invoiceId: 'INVD' } }); DB.D.get = g0; ok(pr === null && pu && pu.ok === false, 'the payroll store is down: a private job’s bill still goes, a public one waits', [pr, pu]); }
  ok(await SD.left({ ok: true, headers: { get: k => k === 'x-gc-paused' ? '1' : null } }) === false && SD.lastDay('12/01/2026 – 12/31/2026') === '2026-12-31', 'an e-mail held by data-entry mode is not “sent”'); }
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('DAVIS_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
