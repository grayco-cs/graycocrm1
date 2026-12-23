/* test_DAVISCORE_fn.mjs — patch DAVIS: the Davis-Bacon rules (davisbacon-core.js). Made-up jobs and people only; no network.
   Usage: node tools/tests/test_DAVISCORE_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const C = require(path.join(ROOT, 'davisbacon-core.js'));
let pass = 0, fail = 0; const ok = (n, c, i) => { if (c) pass++; else { fail++; } console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || i === undefined ? '' : ' — ' + JSON.stringify(i).slice(0, 400))); };
const on = (job, ctx) => C.isOn(Object.assign({ createdAt: '2027-01-05T15:00:00Z' }, job), ctx).on;
/* 1. which jobs */
ok('public customers turn it on', ['State of Tennessee', 'City of Demo', 'Demo County Schools', 'Demo County Government', 'Sample Head Start', 'Demo Housing Authority', 'Department of Veterans Affairs', 'Demo Public Schools', 'Demo State University'].every(c => on({ client: c, type: 'Commercial Reno', sector: 'Commercial' })));
ok('private names do not', ['State Farm', 'Bluff City Auto', 'County Line BBQ', 'Federal Express Demo', 'Demo Christian School', 'St. Demo Elementary School', 'Old School Pizza', 'Capital City Cafe', 'Sample Homeowner'].filter(c => on({ client: c, type: 'Commercial Reno', sector: 'Commercial', name: c + ' remodel' })).length === 0);
ok('a homeowner never by itself, even with a public-looking job name', !on({ client: 'Sample Homeowner', sector: 'Residential', name: 'House by Demo Elementary School', type: 'Whole-Home Reno' }));
ok('a housing authority house does', on({ client: 'Demo Housing Authority', sector: 'Residential' }));
ok('customer type / job type government', on({ client: 'Demo Agency', type: 'Commercial TI' }, { customer: { type: 'Government' } }) && on({ client: 'Demo Agency', type: 'Government' }));
const bids = C.bidsOf({ id: 'P1', fromLead: 'L1' }, { bids: [{ id: 'B1', pid: 'P1', prevailingWage: true }, { id: 'B2', pid: 'P2', prevailingWage: true }], leads: [{ id: 'L1' }], jobs: [{ id: 'J1', crmLeadId: 'L1', requirements: { certifiedPayroll: true } }] });
ok('the job’s own bid records are found by id only', bids.map(b => b.id).join() === 'B1,L1,J1', bids);
ok('a bid that asks for prevailing wage / certified payroll', on({ client: 'Demo GC LLC', type: 'Commercial TI' }, { bids: [{ requirements: { certifiedPayroll: true } }] }) && on({ client: 'Demo GC LLC' , type: 'Commercial TI' }, { bids: [{ prevailingWage: true }] }) && !on({ client: 'Demo GC LLC', type: 'Commercial TI' }, { bids: [{ requirements: { bond: true } }] }));
ok('a person’s Off always wins, and so does On', !on({ client: 'City of Demo', davisBacon: { on: false } }) && on({ client: 'Sample Homeowner', sector: 'Residential', davisBacon: { on: true } }));
/* owner 12/23: public jobs that were already in the CRM wait for the office */
const old = { client: 'City of Demo', createdAt: '2026-11-02T15:00:00Z' }, oldR = C.isOn(old);
ok('a public job from before never turns itself on, and says why', !oldR.on && oldR.by === 'ask' && /turn it on/i.test(oldR.why), oldR);
ok('the office turns it on', C.isOn(Object.assign({ davisBacon: { on: true } }, old)).on);
ok('no date: the time in the job id decides', C.isOn({ client: 'City of Demo', id: 'PRJ' + Date.parse('2027-01-05').toString(36).toUpperCase() + 'AB' }).on && C.isOn({ client: 'City of Demo', id: 'PRJ' + Date.parse('2026-10-05').toString(36).toUpperCase() + 'AB' }).by === 'ask' && C.isOn({ client: 'City of Demo', id: 'P7' }).by === 'ask');
const cfg0 = C.cleanCfg({ on: true, classes: [{ name: 'Laborer', rate: '', fringe: '' }, { name: 'Painter', rate: '$20.50', fringe: '4' }] });
ok('a blank rate stays Needs info, never a number', cfg0.classes[0].rate === null && cfg0.classes[0].fringe === null && C.needs(cfg0).some(x => /Laborer: rate and fringe/.test(x)) && cfg0.classes[1].rate === 20.5, cfg0);
/* 2. the week and the math */
ok('a week is Sunday–Saturday', C.weekEnd('2026-12-13') === '2026-12-19' && C.weekEnd('2026-12-19') === '2026-12-19' && C.weekEnd('2026-12-20') === '2026-12-26' && C.weekDays('2026-12-19')[0] === '2026-12-13');
const cfg = { contractNo: 'C-1', wdNo: 'WD-1', classes: [{ name: 'Laborer', rate: 15, fringe: 3 }, { name: 'Painter', rate: 20, fringe: 4 }] };
const W = (o) => Object.assign({ id: 'w1', name: 'Demo Worker', last4: '1234', kind: 'w2', exempt: '1', cls: 'Laborer', hrs: ['', 10, 10, 10, 10, 6, ''], rate: '20', fica: '70.38', wh: '40', other: '', otherWhat: '' }, o);
const sh = (o) => Object.assign({ workers: [W()], fringe: 'cash', payrollNo: 1, waiverAmt: '1500', signer: 'Demo Owner', title: 'Owner' }, o);
const cx = (o) => Object.assign({ cfg, pid: 'P1', week: '2026-12-19', today: '2026-12-19', company: 'Demo Sub LLC', address: '1 Demo St' }, o);
let r = C.calc(sh(), [], 'P1').rows[0];
ok('46 hours: 40 straight + 6 over at 1.5', r.hours === 46 && r.otHours === 6 && r.gross === 980 && r.ot[5] === 6 && r.net === 980 - 110.38, r);
r = C.calc(sh({ workers: [W({ hrs: ['', 6, 6, 6, 6, 6, ''] })] }), [{ pid: 'P0', signed: false, rows: [W({ hrs: ['', 3, 3, 3, 3, 3, ''] })] }], 'P1').rows[0];
ok('overtime counts all the sub’s jobs that week', r.hours === 30 && r.weekHours === 45 && r.otHours === 5 && r.grossAll > r.gross, r);
r = C.calc(sh({ workers: [W({ hrs: ['', 6, 6, 6, 6, 6, ''] })] }), [{ pid: 'P9', signed: true, rows: [W({ hrs: ['', 3, 3, 3, 3, 3, ''], ot: ['', '', '', '', '', 2, ''] })] }], 'P1').rows[0];
ok('a sheet already signed keeps its overtime; this one carries the rest', r.otHours === 3, r);
/* 3. what stops a signature */
const codes = (s, c) => C.check(s, cx(c)).map(x => x.code);
ok('a complete sheet is ready', C.check(sh(), cx()).length === 0, C.check(sh(), cx()));
ok('a blank sheet can’t be signed', codes({ workers: [] }).includes('noworkers'));
ok('no fringe box ticked', codes(sh({ fringe: '' })).includes('fringe'));
ok('a worker without the last 4, or with 9 digits', codes(sh({ workers: [W({ last4: '' })] })).includes('last4') && codes(sh({ workers: [W({ last4: '123456789' })] })).includes('last4') && codes(sh({ workers: [W({ name: 'Demo Worker 123-45-6789' })] })).includes('ssn'));
ok('below rate + fringe', codes(sh({ workers: [W({ rate: '17.99' })] })).includes('below') && !codes(sh({ workers: [W({ rate: '18' })] })).includes('below') && !codes(sh({ workers: [W({ rate: '15' })], fringe: 'plan', plan: 'Demo Plan' })).includes('below'));
ok('a rate GrayCo has not typed yet blocks it', codes(sh(), { cfg: { contractNo: 'C', wdNo: 'W', classes: [{ name: 'Laborer' }] } }).includes('needrate'));
ok('the worker’s DB-3 is required once', codes(sh(), { acks: {} }).includes('db3') && !codes(sh(), { acks: { [C.personKey(W())]: true } }).includes('db3'));
ok('no hours, a day not here yet, the week not over, 25 hours', codes(sh({ workers: [W({ hrs: [] })] })).includes('hours') && codes(sh({ workers: [W({ hrs: ['', '', '', '', '', '', 5] })] }), { today: '2026-12-18' }).includes('future') && codes(sh(), { today: '2026-12-16' }).includes('early') && codes(sh({ workers: [W({ hrs: ['', 25] })] })).includes('hrs'));
ok('every message has Spanish', C.check(sh({ workers: [W({ last4: '', cls: '', rate: '' })], fringe: '', waiverAmt: '' }), cx({ company: '', address: '', acks: {} })).every(x => x.en && x.es && x.en !== x.es));
const car = C.carryWorkers([W()]); ok('last week’s workers: no hours, no deductions', car[0].name === 'Demo Worker' && car[0].rate === '20' && car[0].hrs.join('') === '' && car[0].fica === '');
/* 4. the pay hold */
const P = [{ week: '2026-12-05', status: 'ok' }, { week: '2026-12-12', status: 'signed' }, { week: '2026-12-19', status: 'nowork' }];
ok('a bill waits for its weeks', C.billHold({ packets: P, date: '2026-12-16', first: '2026-12-05' }).map(x => x.week).join() === '2026-12-12' && C.billHold({ packets: P.slice(0, 1), date: '2026-12-16', first: '2026-12-05' }).map(x => x.week + x.status).join() === '2026-12-12notopen,2026-12-19notopen' && C.billHold({ packets: [], date: '2026-11-25', first: '2026-12-05' }).length === 0 && C.billHold({ packets: P.map(x => Object.assign({ released: x.status === 'signed' }, x)), date: '2026-12-19', first: '2026-12-05' }).length === 0);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
