// test_PAYAPPINV_fn.mjs <build-dir> — pay applications: which jobs, reading, the invoice, retainage, the server's refusal. Made-up data only.
//   owner 12/28: "only commercial jobs will have the pay app option, don't even show that button for insurance or residential jobs"
//   owner 12/28: pay applications are the invoices of those jobs, "be able to accept those as our invoices"
import path from 'path'; import { createRequire } from 'module'; import { tally } from './lib/cutpage.mjs'; import { words, YEAR } from './lib/payapp_pdf.mjs';
const B = path.resolve(process.argv[2] || '.'), rq = createRequire(import.meta.url), T = tally(), ok = T.ok;
const load = f => { try { return rq(path.join(B, f)); } catch (e) { return null; } };
const P = load('payapp-core.js'); ok(!!P, '0 the one rule is there (payapp-core.js)');
if (!P) { T.end(); process.exit(1); }

/* ── 1. every job type of the CRM, with and without marks ── */
const TYPES = ['Residential Reno', 'Commercial Reno', 'Commercial TI', 'Commercial (Government / School)', 'New Construction', 'Industrial', 'Fire Damage', 'Water Damage', 'Mitigation', 'Environmental', 'Insurance Claim', 'Program Work', 'Whole-Home Reno', 'Roofing', 'Addition', 'Kitchen', 'Bath', 'Other'];
const YES = ['Commercial Reno', 'Commercial TI', 'Commercial (Government / School)', 'Industrial'], NEVER = ['Residential Reno', 'Whole-Home Reno', 'Fire Damage', 'Water Damage', 'Mitigation', 'Insurance Claim'];
const J = m => Object.assign({ id: 'J1', name: 'Made-up job', client: 'Test Client', createdAt: '2026-12-27T12:00:00Z' }, m), show = (m, c) => P.offer(J(m), c).show;
for (const t of TYPES) {
  ok(show({ type: t }) === YES.includes(t), `1 ${t}, no other mark: ${YES.includes(t) ? 'pay apps' : 'nothing'}`, P.offer(J({ type: t })));
  ok(show({ type: t, sector: 'Residential' }) === YES.includes(t), `1 ${t}, marked Residential`, P.offer(J({ type: t, sector: 'Residential' })));
  ok(show({ type: t, sector: 'Commercial' }) === !NEVER.includes(t), `1 ${t}, marked Commercial: ${NEVER.includes(t) ? 'nothing' : 'pay apps'}`, P.offer(J({ type: t, sector: 'Commercial' })));
  for (const ins of [{ isInsurance: true }, { claimNumber: 'TEST-CLM-0001' }, { insuranceClaim: true }, { tpa: 'Contractor Connection' }, { drawMode: 'insurance' }, { companyId: 'mitigation' }, { claimId: 'CL1' }])
    ok(show(Object.assign({ type: t, sector: 'Commercial', isCommercial: true }, ins)) === false, `1 ${t} with ${Object.keys(ins)[0]}: never`, P.offer(J(Object.assign({ type: t }, ins))));
}
ok(!show({}) && !show({ type: '', sector: 'Commercial' }) && !P.offer(null).show, '1 a job without a type: nothing');
ok(!show({ type: 'Commercial TI' }, { lead: { id: 'L1', isInsurance: true } }), '1 its lead is an insurance lead: nothing');
ok(!show({ type: 'Roofing', name: 'Made-up family house', acctJob: true }) && !show({ type: 'Residential New Construction' }) && !show({ type: 'New Construction', sector: 'Residential' }), '1 a house roof, a new house, a house of a running account: nothing');
ok(!show({ type: 'Kitchen', gcJob: true }), '1 "we are hired by a GC" alone does not make it commercial');
/* 3. public and Davis-Bacon first, private commercial second */
const off = (m, c) => P.offer(J(m), c);
ok(off({ type: 'Commercial (Government / School)' }).first && off({ type: 'Commercial TI', client: 'City of Testville' }).first && off({ type: 'Commercial Reno', davisBacon: { on: true } }).first, '3 a public job, a city, Davis-Bacon on: the pay application comes first');
ok(off({ type: 'Commercial TI', client: 'Test Office Park LLC' }).show && !off({ type: 'Commercial TI', client: 'Test Office Park LLC' }).first, '3 a private commercial job: offered, the normal invoice stays first');
ok(off({ type: 'Roofing', client: 'City of Testville' }).first === true, '3 a roof for a city is public work: first');

/* ── 2. reading the paper: never a guess ── */
const f3 = P.parse(words(YEAR[2]).join('\n'), 'Pay App 3.pdf'), y3 = YEAR[2];
ok(f3.n === '3' && f3.periodFrom === y3.from && f3.periodTo === y3.to && f3.contract === y3.contract && f3.changeOrders === 0 && f3.completed === y3.completed && f3.retainage === y3.retainage && f3.previous === y3.previous && f3.due === y3.due && !f3.unread.length, '4 every figure of a good paper is read', f3);
ok(P.check(f3).ok, '4 and it adds up', P.check(f3));
{ const f1 = P.parse(words(YEAR[0]).join('  ').replace('CERTIFICATES FOR PAYMENT $0.00', 'CERTIFICATES FOR PAYMENT $ -'), ''); ok(f1.previous === 0 && f1.due === YEAR[0].due, '4 "$ -" is zero, and one long line reads the same', f1); }
{ const g = P.parse('Application No. 4\nPeriod to: 11/30/2026\n8. CURRENT PAYMENT DUE\n9. BALANCE TO FINISH, INCLUDING RETAINAGE', ''); ok(g.n === '4' && g.periodTo === '2026-11-30' && g.due == null && g.completed == null && g.unread.includes('due'), '4 what is not on the paper stays empty', g); }
{ const g = P.parse('1. ORIGINAL CONTRACT SUM\n4. TOTAL COMPLETED & STORED TO DATE\nTotal Retainage\n7. LESS PREVIOUS CERTIFICATES FOR PAYMENT\n8. CURRENT PAYMENT DUE\n$100,000.00\n$55,000.00\n$5,500.00\n$36,000.00\n$13,500.00', ''); ok(g.due == null && g.contract == null, '4 labels in one block and amounts in another: nothing is guessed', g); }
{ const g = P.parse('5. Retainage: a. 10% of completed work $5,000.00 b. 5% of stored material $250.00\n8. CURRENT PAYMENT DUE $13,500.00\n4. TOTAL COMPLETED & STORED TO DATE $55,000.00', ''); ok(g.retainage == null && g.due === 13500, '4 two retainage lines without a total: a person types it', g); }
{ const c = P.check({ n: 3, completed: 55000, retainage: 5500, previous: 36000, due: 15500 }); ok(!c.ok && c.bad.length === 1 && /\$13,500\.00/.test(c.bad[0]) && /\$15,500\.00/.test(c.bad[0]), '5 a paper that does not add up is said so, with both amounts', c); }
ok(P.check({ n: 3, completed: 55000, previous: 36000, due: 13500 }).need.length === 1, '5 an empty figure is asked for');

/* ── 3. one paper, one record ── */
const app = (a, m) => Object.assign({ id: 'PA' + a.n, n: a.n, periodFrom: a.from, periodTo: a.to, completed: a.completed, retainage: a.retainage, previous: a.previous, due: a.due, ref: 'sb:crm-files/' + String(a.n).repeat(64) + '.pdf', fileName: 'Pay app ' + a.n + '.pdf', source: 'upload', status: 'queued', approvalId: 'appr_payapp_J1_' + a.n }, m);
{ const j = J({ payApps: [app(YEAR[0])] }); ok(P.find(j, { n: 9 }, { ref: app(YEAR[0]).ref }).same && P.find(j, { n: 1 }, { ref: 'sb:crm-files/' + 'e'.repeat(64) + '.pdf' }).number && !Object.keys(P.find(j, { n: 2 }, { ref: 'x' })).length, '6 the same paper is known by its file, the same number by its number');
  const l = P.put(j.payApps, app(YEAR[0], { due: 17000, ref: 'sb:crm-files/' + 'e'.repeat(64) + '.pdf' }), 'Test Person', '2027-03-01T12:00:00Z'); ok(l.length === 1 && l[0].due === 17000 && l[0].versions.length === 1 && l[0].versions[0].due === 18000 && P.put(l, app(YEAR[0], { due: 17000, ref: l[0].ref }), 'x', 'y')[0].versions.length === 1, '6 a new version takes its place, the old figures and paper are kept; saved twice changes nothing', l); }

/* ── 4. the invoices of a year ── */
const MR = load('moneyreview.js'), OS = load('onesource-core.js'), PR = load('payreview-core.js'), BM = load('billmethods-core.js');
const cards = YEAR.map(a => ({ id: 'appr_payapp_J1_' + a.n, status: 'sent', sentAt: a.to + 'T15:00:00Z' }));
const apply = (invs, plans) => { for (const p of plans) { if (p.op === 'make') invs.push(p.inv); else Object.assign(invs.find(i => i.id === p.id), p.patch); } return invs; };
const job = J({ type: 'Commercial TI', contract: 100000, payApps: YEAR.map(a => app(a)) }), invs = apply([], MR.plans([job], [], cards));
ok(invs.length === 6 && invs.map(i => i.amt).join() === YEAR.map(a => a.due).join(), '7 six pay applications, two of the same amount: six invoices, each only its own period', invs.map(i => i.amt));
ok(invs.reduce((t, i) => t + i.amt, 0) === 110000, '7 with the change order and the retainage at the end they are the contract to date: 110,000');
ok(/^Pay application 3\b/.test(invs[2].desc) && invs[2].drawType === 'Pay application 3' && invs[2].fileRef === job.payApps[2].ref, '7 the title is "Pay application 3" and the paper is the uploaded one', invs[2]);
ok(MR.plans([job], invs, cards).length === 0, '7 run again: nothing more');
{ const j = J({ type: 'Commercial TI', payApps: [app(YEAR[0], { approvalId: '', status: 'sent', sentOutside: '2027-02-20' })] }), r = MR.plans([j], [], []); ok(r.length === 1 && r[0].op === 'make' && r[0].inv.status === 'sent' && r[0].inv.date === '2027-02-20' && r[0].inv.sentOutside === '2027-02-20', '8 "already sent" on Feb 20: its invoice is made with that date, no approval card', r); }
ok(MR.plans([J({ type: 'Commercial TI', payApps: [app(YEAR[0])] })], [], []).length === 0, '8 waiting for approval: no invoice yet');
{ const j = J({ payApps: [app(YEAR[0], { status: 'paid', paidAt: '2027-03-20' })] }), part = [Object.assign({}, invs[0], { status: 'partial', amountPaid: 10000, openBalance: 8000, payments: [{ id: 'p1', amount: 10000, date: '2027-03-15' }] })]; ok(MR.plans([j], part, cards).length === 0, '9 paid 10,000 of 18,000: the rest stays open, whatever the pay app says', MR.plans([j], part, cards)); }
{ const j = J({ payApps: [app(YEAR[0], { removed: true, status: 'void' })] }); ok(MR.plans([j], [], cards).length === 0, '9 a voided pay app makes no invoice'); }
/* retainage: held apart, a job with retainage held is not paid in full */
const at4 = J({ type: 'Commercial TI', contract: 100000, payApps: YEAR.slice(0, 5).map(a => app(a)) }), paid = l => l.map(i => Object.assign({}, i, { status: 'paid', amountPaid: i.amt, openBalance: 0, paidDate: '2027-11-20' }));
const co = [{ id: 'CO1', pid: 'J1', status: 'approved', amt: 10000 }], five = paid(invs.slice(0, 5));
ok(P.held(at4) === 11000 && MR.retainageOf(at4, five).receivable === 11000 && BM.summary(at4, five, { cos: co }).retainageHeld === 11000, '10 after number 5: 11,000 held, the same on every screen', [P.held(at4), BM.summary(at4, five, { cos: co }).retainageHeld]);
{ const r = PR.paidCloseout(at4, PR.moneyOpen(at4, five, co), { retainageHeld: P.held(at4) }, '2027-11-20T12:00:00Z', '', '2027-11-21T12:00:00Z'); ok(!r.ok, '10 five paid, the retainage still held: not paid in full', r); }
{ const all = paid(invs), r = PR.paidCloseout(job, PR.moneyOpen(job, all, co), { retainageHeld: P.held(job) }, '2028-01-20T12:00:00Z', '', '2028-01-21T12:00:00Z'); ok(r.ok && P.held(job) === 0, '10 the last one gives the retainage back and all are paid: paid in full', [r, P.held(job)]); }
ok(OS && Math.abs(five.reduce((t, i) => t + OS.inv.got(i), 0) - 99000) < 0.01, '10 received: 99,000');

/* ── 5. a payment schedule and pay applications: a person says which one bills ── */
{ const plan = { drawPlan: { key: 'c1040', rows: [{ id: 'a', pct: 100 }] }, sov: [{ id: 'x', desc: 'Work', value: 100 }] };
  ok(BM.usesPayApps(BM.setupOf(J(plan))) === true, '11 today: a schedule of values means pay applications');
  ok(!BM.usesPayApps(BM.setupOf(J(Object.assign({ billBy: 'schedule' }, plan)))), '11 a person picked the payment schedule: it bills again');
  ok(BM.usesPayApps(BM.setupOf(J({ billBy: 'payapps', billing: { method: 'progress', retainage: { work: 5 } } }))) && BM.setupOf(J({ billBy: 'payapps', billing: { method: 'progress', retainage: { work: 5 } } })).retainage.work === 5, '11 a person picked pay applications: the other way stops, its terms stay');
  ok(P.billBy({ billBy: 'payapps' }) === 'payapps' && P.billBy({}) === '', '11 nothing picked: as today'); }

/* ── 6. the server ── */
{
  const G = rq(path.join(B, 'netlify/functions/_lib/gcp.js')), GD = rq(path.join(B, 'netlify/functions/_lib/gcdocs.js')), C = rq(path.join(B, 'netlify/functions/portal.js'))._core;
  let queued = [], KV = {}; const O = { fetch: globalThis.fetch };
  process.env.SUPABASE_SERVICE_KEY = 'test'; process.env.SUPABASE_URL = 'http://db.test';
  globalThis.fetch = async (u, o) => { u = String(u); const mt = (o && o.method) || 'GET', j = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json', 'content-range': '0-0/1' } });
    if (!u.startsWith('http://db.test')) return j({}, 404);
    const key = (/key=eq\.([^&]+)/.exec(u) || [])[1]; if (mt === 'GET') { const ks = key ? [decodeURIComponent(key)] : decodeURIComponent((/key=in\.\(([^)]*)\)/.exec(u) || [, ''])[1]).replace(/"/g, '').split(','); return j(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k], updated_at: '2027-01-01T00:00:00Z' }))); }
    try { [].concat(JSON.parse(o.body)).forEach(r => { const k = r.key || (key && decodeURIComponent(key)); if (k) { if (/approval/i.test(k)) queued.push(k); KV[k] = r.value; } }); } catch (e) {} return j([{ key: key || 'x', value: 1 }]); };
  const data = { projects: [], customers: [], leads: [], users: [], gcs: [] }, who = { email: 'person@example.com', name: 'Test Person' };
  const body = { number: '1', period: 'to 2027-02-28', amount: 18000, retainage: 2000, ref: 'sb:crm-files/' + '1'.repeat(64) + '.pdf' };
  const add = async m => { try { return await G.payappAdd(data, J(Object.assign({ gcJob: true, gcContacts: [{ name: 'Test Billing', email: 'billing@example.com', role: 'billing' }] }, m)), body, who); } catch (e) { return { code: 500, out: { ok: false, error: String(e && e.message) } }; } };
  for (const [nm, m] of [['residential', { type: 'Residential Reno' }], ['insurance', { type: 'Commercial TI', isInsurance: true }], ['no type', {}]]) { const r = await add(m); ok(r.code === 409 && r.out.error === P.REFUSE && !queued.length, `12 the server refuses a new pay application on a ${nm} job, in plain words`, [r, queued]); }
  const r = await add({ type: 'Commercial TI' }); ok(r.code === 200 && r.out.ok && r.out.payapp.amount === 18000, '12 a commercial job: taken as before', r);
  queued = []; const s2 = await (async () => { try { return await G.payappAdd(data, J({ type: 'Commercial TI', gcJob: true, gcContacts: [{ name: 'Test Billing', email: 'billing@example.com', role: 'billing' }] }), Object.assign({ already: '2027-03-01' }, body, { number: '2' }), who); } catch (e) { return { code: 500, out: { error: String(e) } }; } })();
  ok(s2.code === 200 && s2.out.payapp.status === 'sent' && s2.out.payapp.sentAt.slice(0, 10) === '2027-03-01' && !queued.length && !s2.out.queued, '12 "already sent": written down with its date, no approval card, nothing goes out', [s2, queued]);
  if (G.payState) { const st = G.payState([{ id: 'G1', number: '1', amount: 18000, status: 'approved' }, { id: 'AIA_J1_2', number: '2', amount: 18000, status: 'sent' }], { invoices: [{ id: 'I1', pid: 'J1', type: 'client', payAppId: 'PA1', amt: 18000, status: 'paid', paidDate: '2027-04-01' }, { id: 'I2', pid: 'J1', type: 'client', payAppId: 'PA2', amt: 18000, status: 'partial', amountPaid: 5000, openBalance: 13000, payments: [{ id: 'x', amount: 5000 }] }] }, J({ payApps: [app(YEAR[0], { gcpId: 'G1' }), app(YEAR[1], { approvalId: 'appr_gcp_pa_AIA_J1_2' })] }));
    ok(st[0].status === 'paid' && st[0].paidAmount === 18000 && st[1].status === 'sent' && st[1].paidAmount === 5000, '13 the GC page shows what its invoice shows: paid, and 5,000 of 18,000 received', st); } else ok(false, '13 the GC page shows what its invoice shows');
  ok(typeof GD._sovOff === 'function' && GD._sovOff(J({ type: 'Residential Reno' }), data) && GD._sovOff(J({ type: 'Commercial TI', claimNumber: 'TEST-1' }), data) && !GD._sovOff(J({ type: 'Commercial TI' }), data), '14 no schedule of values is made for a house or an insurance job');
  /* 15 the approval card: a picture or an Excel sheet is a paper too, a new version has a card of its own and the old one no longer goes out */
  {
    const FO = rq(path.join(B, 'netlify/functions/field-ops.js'))._fo, H = c => c.repeat(64);
    const put = m => { KV.projects = [J(Object.assign({ clientEmail: 'billing@example.com' }, m))]; };
    const q = async m => { try { return await FO.queueDoc(Object.assign({ kind: 'pay_app', projectId: 'J1', number: 1, amount: 18000, retainage: 2000, subject: 'Pay Application #1', html: '<p>x</p>', ref: 'sb:crm-files/' + H('2') + '.pdf', fileName: 'Pay app 1.pdf' }, m), who); } catch (e) { return { status: 500, out: { error: String(e) } }; } };
    const cards = () => (Array.isArray(KV.gc_approval_queue) ? KV.gc_approval_queue : JSON.parse(KV.gc_approval_queue || '[]')).filter(x => x.kind === 'pay_app');
    put({ type: 'Residential Reno' }); const no = await q({}); ok(no.status === 409 && no.out.error === P.REFUSE && !cards().length, '15 no card on a residential job', no);
    put({ type: 'Commercial TI' });
    const a = await q({}); ok(a.out.ok && cards().length === 1 && cards()[0].status === 'waiting', '15 a commercial job: one card, it waits', [a, cards().map(x => x.id)]);
    const again = await q({}); ok(again.out.ok && cards().length === 1, '15 pressed twice: still one card', cards().map(x => x.id));
    const v2 = await q({ rev: 1, replaces: a.out.id, amount: 19000, ref: 'sb:crm-files/' + H('3') + '.xlsx', fileName: 'Pay app 1 new.xlsx' });
    const L = cards(); ok(v2.out.ok && L.length === 2 && L.filter(x => x.status === 'waiting').length === 1 && L.filter(x => x.status === 'waiting')[0].id === v2.out.id && L.filter(x => x.id === a.out.id)[0].status === 'rejected', '15 a new version (Excel): its own card, the old one is kept and no longer goes out', L.map(x => [x.id, x.status]));
    { const before = cards().length, st = await q({ stop: true, replaces: v2.out.id, ref: '', subject: '' }), M2 = cards(); ok(st.out.ok && st.out.stopped && M2.length === before && !M2.some(x => x.status === 'waiting'), '15 "already sent" for one that waits in Approvals: its card is taken back (kept), no new card, nothing goes out', [st, M2.map(x => [x.id, x.status])]);
      const other = await q({ stop: true, replaces: 'appr_payapp_J2_1' }); ok(!other.out.ok, '15 a card of another job is not touched', other); }
    const pic = await q({ number: 2, ref: 'sb:crm-files/' + H('4') + '.jpg', fileName: 'page.jpg' }); ok(pic.out.ok, '15 a picture is taken', pic);
    const bad = await q({ number: 3, ref: 'sb:crm-files/' + H('4') + '.exe' }); ok(!bad.out.ok, '15 any other file is not', bad);
  }
  /* 16 the invoice follows the approved version only, with its retainage and its paper */
  {
    const p1 = J({ type: 'Commercial TI', payApps: [app(YEAR[0], { v: 1, id: 'PAN_1', status: 'queued', approvalId: 'c2', ref: 'sb:crm-files/' + '3'.repeat(64) + '.pdf', fileName: 'new.pdf', due: 17000, retainage: 3000 })] });
    const inv = { id: 'IV1', pid: 'J1', type: 'client', source: 'pay-app', payAppId: 'PAN_1', payApp: '1', amt: 18000, amount: 18000, retainage: 2000, status: 'sent', fileRef: 'old', date: '2027-03-01' };
    ok(!MR.plans([p1], [inv], [{ id: 'c1', status: 'sent' }, { id: 'c2', status: 'waiting' }]).length, '16 a new version waits for approval: the invoice stays as it is', MR.plans([p1], [inv], [{ id: 'c1', status: 'sent' }, { id: 'c2', status: 'waiting' }]));
    const d = MR.plans([p1], [inv], [{ id: 'c2', status: 'sent', sentAt: '2027-03-05T15:00:00Z' }]); ok(d.length === 1 && d[0].id === 'IV1' && d[0].patch.amt === 17000 && d[0].patch.retainage === 3000 && d[0].patch.fileName === 'new.pdf', '16 approved: the same invoice, 17,000, 3,000 held, the new paper', d);
  }
  globalThis.fetch = O.fetch;
}
T.end();
