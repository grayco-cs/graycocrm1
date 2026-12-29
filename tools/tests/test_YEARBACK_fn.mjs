/* YEARBACK (owner 12/28: "I also will be entering information into 2026 when I'm in 2027 that needs to be let happen and make sure it accounts in
   the year we're adding info in"). The office types old work in on January 14, 2027. What leaves the server, and which day everything gets.
   1 old work sends nothing: active job + photos, finished job, a signed contract, an old lead, a job whose only old thing is its invoice, the "Old job" box
   2 a customer who is really new in January still gets the one welcome
   3 a check of October closes the job on its own day; New Year's Eve 7 PM is December 31
   4 lead numbers count the day of the work · 5 no "assigned to you" for old work
   Offline world, made-up people. Usage: node tools/tests/test_YEARBACK_fn.mjs [group …] */
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
const only = process.argv.slice(2).filter(x => /^\d$/.test(x)), on = k => !only.length || only.includes(k);
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); };
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
const SMS = [], f0 = globalThis.fetch;   /* texts are recorded, never sent */
globalThis.fetch = async (u, o) => /api\.twilio\.com/.test(String((u && u.url) || u)) ? (SMS.push(Object.fromEntries(new URLSearchParams(o.body))), new Response(JSON.stringify({ sid: 'SM' + SMS.length }), { status: 201 })) : f0(u, o);
const S = W.S; W.setAt('2027-01-14T16:00:00Z'); W.fullClock(); W.newOnly(true);
const L = f => require(path.join(W.FNDIR, f)), C = L('portal.js')._core, P = L('_lib/pause.js'), PW = L('_lib/personwall.js'), CQ = L('_lib/custquiet.js'), G = L('_lib/golive.js'), WEL = L('_lib/welcome.js'), REL = L('cust-release.js'), NC = L('_lib/newcust.js');
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); try { P.reset(); } catch (e) {} try { PW._reset(); } catch (e) {} try { G.resetCutoff(); } catch (e) {} NC._reset(); };
W.seedSample({ photos: 0, crmDocs: false }); const cp = o => JSON.parse(JSON.stringify(o)), K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
const out = () => W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to || ''))).length + SMS.length, said = () => W.RESEND.map(m => [m.to, m.subject]).concat(SMS.map(x => [x.To, x.Body]));
const add = (k, x) => W.put(k, (W.get(k) || []).concat([x]));
function world(iso){ W.setAt(iso); back(W.KV, K0); back(W.TABLES, T0); W.TABLES.gc_portal_lock = []; W.RESEND.length = 0; SMS.length = 0; ['gc_approval_queue', 'gc_office_tasks', 'invs', 'invoices', 'schedule', 'gc_photos', 'gc_portal_auto_posts', 'gc_portal_requests', 'gc_sign_requests'].forEach(k => W.put(k, []));
  W.put('gc_automation_pause', { on: false }); W.put('gc_cust_quiet', {}); WEL._D.portalUp = async () => ({ up: true }); fresh(); }
const run = async t => { W.setAt(t); fresh(); await REL._t.runRelease({}); fresh(); try { await L('_lib/custtext3.js').sweep({}); } catch (e) {} };
const cust = (n, o) => Object.assign({ id: 'YC' + n, name: 'Harper Sample' + n, phone: '901-555-08' + n, email: 'harper' + n + '@example.com', address: n + ' Sample Oak St, Memphis, TN 38117', createdAt: '2027-01-14T15:30:00Z', created: '2027-01-14' }, o);
const job = (c, o) => Object.assign({ id: 'YP' + c.id.slice(2), name: c.name + ' Deck', client: c.name, customerId: c.id, clientEmail: c.email, clientPhone: c.phone, address: c.address, pm: S.pm.name, status: 'active', contract: 5000, createdAt: '2027-01-14T15:31:00Z', created: '2027-01-14', createdVia: 'new-project', type: 'Residential Reno' }, o);
const photo = pid => ({ id: 'PH' + pid, jobId: pid, pid, at: '2027-01-14T16:05:00Z', createdAt: '2027-01-14T16:05:00Z', url: 'https://example.com/a.jpg' });
/* everything a person can type in for one customer, then the server's afternoon and the next days */
async function typed(c, p, more){ world('2027-01-14T15:20:00Z'); await run('2027-01-14T15:20:00Z'); W.setAt('2027-01-14T16:00:00Z'); if (c) add('customers', c); if (p) { add('projects', p); W.TABLES.gc_portal.push({ token: W.tok(), project_id: p.id, revoked: false, created_at: '2027-01-14T16:00:00Z' }); } if (more) more();
  for (const t of ['2027-01-14T16:10:00Z', '2027-01-14T16:20:00Z', '2027-01-14T16:40:00Z', '2027-01-14T18:00:00Z', '2027-01-15T16:00:00Z', '2027-01-15T16:10:00Z']) await run(t); return out(); }

if (on('1')) { console.log('1 old work typed in on January 14: nothing goes out');
  const scenes = [
    ['a started September 8, photos added', c => job(c, { startDate: '2026-09-08' }), p => add('gc_photos', photo(p.id))],
    ['b finished October 16, typed in as Completed, photos', c => job(c, { status: 'completed', startDate: '2026-09-08', completionDate: '2026-10-16', completedAt: '2027-01-14T15:31:00Z', closedOutAt: '2027-01-14T15:31:00Z' }), p => add('gc_photos', photo(p.id))],
    ['c contract marked signed today, sold in October', c => job(c, { soldAt: '2026-10-02', contractSignedAt: '2027-01-14T15:40:00Z' })],
    ['d only its invoice is from 2026', c => job(c, {}), p => { add('gc_photos', photo(p.id)); add('invs', { id: 'YI1', pid: p.id, type: 'client', amt: 1450, status: 'sent', date: '2026-10-14', due: '2026-11-13', sentDate: '2027-01-14', createdAt: '2027-01-14T15:50:00Z' }); }],
    ['e no old date anywhere, the box "Old job" is ticked', c => job(c, { dataEntry: { via: 'old-job', at: '2027-01-14T15:31:00Z' } }), p => add('gc_photos', photo(p.id))],
    ['i a running account whose small jobs are of December', c => job(c, { acctJob: true, workOrders: [{ id: 'WO-1', title: 'Faucet', status: 'done', requestedAt: '2026-12-09', doneAt: '2026-12-09', price: 90 }] }), p => add('gc_photos', photo(p.id))],
    ['f January 1, 2027 is before the start too', c => job(c, { startDate: '2027-01-01' }), p => add('gc_photos', photo(p.id))] ];
  let n = 11; for (const [say, mk, more] of scenes) { const c = cust(n++), p = mk(c); const sent = await typed(c, p, () => more && more(p)); ok(sent === 0, '1' + say, said()); ok((await NC.who(['e:' + c.email])) === 'before' || (await NC.who([c.email])) === 'before', '   … and the person counts as from before', [await NC.who([c.email]), NC.madeAt(p)]); }
  const l = Object.assign(cust(31), { id: 'LEAD1768405800000', date: '2026-09-02', createdBy: S.pm.name, addedBy: S.pm.name, stage: 'New', source: 'Word of mouth' }), was = () => (W.get('projects') || []).length;
  await typed(null, null, () => add('leads', l)); ok(out() === 0, '1g a lead of September 2 typed in by staff', said()); ok(!(W.get('projects') || []).some(p => /^PRJTX/.test(p.id)), '1h no job was made for it', (W.get('projects') || []).map(p => p.id));
  const typo = NC.madeAt({ createdAt: '2027-01-14T15:00:00Z', startDate: '2026-12-31T20:00' }); ok(typo && typo < NC.NEW_DAY, '1i the earliest of its days decides', typo);
}
if (on('2')) { console.log('2 really new in January');
  const c = cust(41), p = job(c, { startDate: '2027-02-01', status: 'estimating' });
  await typed(c, p, () => add('gc_photos', photo(p.id))); ok(SMS.length === 1 && /portal/.test(SMS[0].Body), '2a one welcome text with the portal link', said()); ok((await NC.who([c.email])) === 'new', '2b counts as new');
  const r = L('_lib/personwall.js'); void r; ok(NC.madeAt({ createdAt: '2027-01-14T15:00:00Z', soldAt: '2027-01-12', startDate: '2027-01-20' }) >= NC.NEW_DAY, '2c January dates stay new');
}
if (on('3')) { console.log('3 a check of October 30 typed in on January 14');
  const PR = L('_lib/payreview.js'), OS = require(path.resolve(W.FNDIR, '../../onesource-core.js')), mo = { ok: true, billed: 1450, open: 0 };
  const r = PR.paidCloseout({ id: 'Y1', status: 'active' }, mo, { paidDay: '2026-10-30' }, '2027-01-14T16:00:00Z', '2027-01-14T15:31:00Z', '2027-01-14T16:00:01Z');
  ok(r.ok && r.paidDay === '2026-10-30' && r.patch.completionDate === '2026-10-30' && r.patch.paidInFullAt === '2026-10-30' && r.patch.completedAt.slice(0, 10) === '2026-10-30', '3a done and paid in full on October 30, not today', r);
  const r2 = PR.paidCloseout({ id: 'Y2', status: 'active', completionDate: '2026-10-16' }, mo, { paidDay: '2026-10-30' }, '2027-01-14T16:00:00Z', '', '2027-01-14T16:00:01Z'); ok(r2.patch.completionDate === '2026-10-16' && r2.patch.completedAt.slice(0, 10) === '2026-10-16', '3b the finished day a person typed stays', r2.patch);
  const r3 = PR.paidCloseout({ id: 'Y3', status: 'active' }, mo, {}, '2027-01-14T16:00:00Z', '', '2027-01-14T16:00:01Z'); ok(r3.patch.completedAt === '2027-01-14T16:00:01Z' && r3.paidDay === '2027-01-14', '3c a payment of today: as before', r3.patch);
  const y = OS._u.ymd; ok(y && y('2027-01-01T01:00:00Z') === '2026-12-31' && y('2027-01-01T06:30:00.000Z') === '2027-01-01' && y('2027-01-01') === '2027-01-01' && y('2026-12-31T00:00:00.000Z') === '2026-12-31', '3d December 31, 7 PM in Memphis is December 31', y && [y('2027-01-01T01:00:00Z'), y('2026-12-31T00:00:00.000Z')]);
}
if (on('4')) { console.log('4 lead numbers');
  const M = L('_lib/mktmath.js'), D = { now: Date.parse('2027-01-14T18:00:00Z'), leads: [{ id: 'L1', name: 'Harper A', source: 'Google', date: '2026-09-02', createdAt: '2027-01-14T15:00:00Z', stage: 'New' }],
    projects: [{ id: 'P1', name: 'Harper B Deck', client: 'Harper B', source: 'Google', status: 'completed', contract: 900, startDate: '2026-09-08', completionDate: '2026-10-16', completedAt: '2027-01-14T15:00:00Z', createdAt: '2027-01-14T15:00:00Z', createdVia: 'new-project', dataEntry: { via: 'old-job' } }, { id: 'P2', name: 'Harper C', client: 'Harper C', source: 'Google', status: 'completed', contract: 700, completionDate: '2026-10-20', createdAt: '2027-01-14T15:00:00Z', createdVia: 'new-project' }], invs: [], customers: [], users: [] };
  const f = M.compute || M.build || M.model || M.run, r = f ? f(D, {}) : null, all = r && (r.leads || r.rows || []), day = x => x && (x.date || x.arrived || x.day); const T = JSON.stringify(all || Object.keys(M));
  ok(Array.isArray(all) && all.length === 3 && all.every(x => String(day(x)).slice(0, 4) === '2026'), '4a all three arrived in 2026, the old job is not left out', T); ok(Array.isArray(all) && all.filter(x => x.won).every(x => String(x.wonDate).slice(0, 4) === '2026'), '4b won in 2026', T);
}
if (on('5')) { console.log('5 no notice to the PM for old work');
  const J = L('_lib/jobassign.js'), nj = J.newJob || (J._t && J._t.newJob), t = Date.parse('2027-01-14T18:00:00Z'), a = o => nj && nj(Object.assign({ id: 'Q', createdAt: '2027-01-14T15:00:00Z' }, o), t);
  ok(nj && !a({ startDate: '2026-09-08' }) && !a({ dataEntry: { via: 'old-job' } }) && a({ startDate: '2027-01-20' }) && a({}), '5a old: no · new: yes', nj && [a({ startDate: '2026-09-08' }), a({})]);
}
if (on('6')) { console.log('6 a pile of old work, then every server job, day and night, for a week; and a new customer next to it');
  const JOBS = ['cust-release', 'portal-reminders', 'weekly-update', 'winback', 'gc-portal-daily', 'maint-scheduled', 'care11-scheduled', 'referral-scheduled', 'mkt-scheduled', 'mkt2-scheduled', 'field-auto', 'approval-escalate', 'x10-scheduled', 'sub-doc-expiry-scheduled'];
  for (const D of ['2027-01-14', '2027-03-03']) { const t0 = Date.parse(D + 'T16:00:00Z'), iso = h => new Date(t0 + h * 3600e3).toISOString(), ran = {}, st = { createdAt: iso(-.5), created: D };
    world(iso(-.7)); { const A = L('_lib/automations.js'), on = {}; A.LIST.forEach(x => { on[x.key] = true; }); W.put(A.KEY, on); }   /* every automation switched on */ await run(iso(-.7)); W.setAt(iso(-.5)); const old = [60, 61, 62, 63, 64].map(n => cust(n, st)), nw = cust(70, st), P = [job(old[0], { ...st, status: 'completed', completionDate: '2026-10-16', contractSignedOn: '2026-09-01' }), job(old[1], { ...st, startDate: '2026-12-01' }), job(old[2], { ...st, dataEntry: { via: 'old-job' } }), job(old[3], { ...st, status: 'completed', completedAt: iso(-.5), dataEntry: { via: 'old-job' }, paidInFull: true, paidInFullAt: D }), job(old[4], st), job(nw, { ...st, startDate: D })];
    old.concat(nw).forEach(c => add('customers', c)); P.forEach(p => { add('projects', p); add('gc_photos', { ...photo(p.id), at: iso(.1), createdAt: iso(.1) }); W.TABLES.gc_portal.push({ token: W.tok(), project_id: p.id, revoked: false, created_at: iso(-.5) }); });
    const inv = (p, o) => ['invs', 'invoices'].forEach(k => add(k, { id: 'YI' + p.id, invNum: 'Y' + p.id, pid: p.id, type: 'client', amt: 450, client: p.client, createdAt: iso(-.4), ...o })); inv(P[0], { status: 'paid', paid: true, date: '2026-10-20', paidDate: '2026-11-02' }); inv(P[1], { status: 'sent', date: '2026-12-15', due: D, sentDate: '2026-12-15' }); inv(P[4], { status: 'sent', date: '2026-11-14', due: iso(48).slice(0, 10), sentDate: '2026-11-14' });
    for (const h of [.2, .4, 1, 3, 8, 11, 15, 21, 24, 30, 48, 51, 72, 96, 120, 145, 168]) { await run(iso(h)); for (const f of JOBS) { fresh(); try { const m = L(f + '.js'); await m.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: '{"next_run":"x"}' }, {}); ran[f] = (ran[f] || 0) + 1; } catch (e) { ran[f + ' !'] = String(e && e.message).slice(0, 80); } } try { await L('_lib/custtext3.js').sweep({}); } catch (e) {} }
    const X = said(), hit = c => X.filter(m => { const z = JSON.stringify(m[0]); return z.indexOf(c.email) >= 0 || z.replace(/\D/g, '').indexOf(c.phone.replace(/\D/g, '')) >= 0; });
    ok(!old.some(c => hit(c).length), '6 ' + D + ': nobody from 2026 got anything', old.map(hit).filter(l => l.length)); ok(hit(nw).some(m => /portal/i.test(m[1])), '6 ' + D + ': the new customer got the welcome', X); console.log('    ' + JSON.stringify(ran) + ' · all that left: ' + JSON.stringify(X.map(m => [m[0], String(m[1]).slice(0, 60)]))); }
}
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
