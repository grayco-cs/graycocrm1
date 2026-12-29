/* START8 (owner 12/28: "lets move the jan 4 date to jan 8"): everything that starts by itself starts Friday January 8, 2027, 9:00 AM Central. Nothing goes on
   January 4 to 7 that would not have gone on January 3, also when the old day (or an earlier one) is saved in the database.
   Offline world, made-up people. Usage: node tools/tests/test_START8_fn.mjs <build-dir> */
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); };
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
const SMS = [], f0 = globalThis.fetch; globalThis.fetch = async (u, o) => /api\.twilio\.com/.test(String((u && u.url) || u)) ? (SMS.push(Object.fromEntries(new URLSearchParams(o.body))), new Response(JSON.stringify({ sid: 'SM' + SMS.length }), { status: 201 })) : f0(u, o);
const S = W.S; W.setAt('2027-01-03T16:00:00Z'); W.fullClock(); W.newOnly(true);
const L = f => require(path.join(W.FNDIR, f)), C = L('portal.js')._core, P = L('_lib/pause.js'), PW = L('_lib/personwall.js'), CQ = L('_lib/custquiet.js'), G = L('_lib/golive.js'), NC = L('_lib/newcust.js'), REL = L('cust-release.js'), DP = L('_lib/designprice.js');
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); P.reset(); PW._reset(); G.resetCutoff(); NC._reset(); };
W.seedSample({ photos: 0, crmDocs: false }); const cp = o => JSON.parse(JSON.stringify(o)), K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
const out = () => W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to || ''))).length + SMS.length, tasks = () => W.get('gc_office_tasks') || [], add = (k, x) => W.put(k, (W.get(k) || []).concat([x]));
const ON = { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' };
function world(iso, o){ o = o || {}; W.setAt(iso); back(W.KV, K0); back(W.TABLES, T0); W.TABLES.gc_portal_lock = []; W.RESEND.length = 0; SMS.length = 0; ['gc_approval_queue', 'gc_office_tasks', 'invs', 'invoices', 'schedule', 'gc_portal_auto_posts', 'gc_portal_requests', 'gc_sign_requests'].forEach(k => W.put(k, []));
  W.put('gc_automation_pause', o.flag || ON); W.put('gc_golive', Object.assign({ backfill: { state: 'done' } }, o.golive)); W.put('gc_cust_quiet', {}); fresh(); }
const auto = async (to, meta) => { const b = out(); fresh(); await CQ.run('customer', () => to.includes('@') ? fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x' }, body: JSON.stringify({ from: 'a@grayco-cs.com', to: [to], subject: 'News ' + Math.random(), html: '<p>' + Math.random() + '</p>' }) })
  : fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST', body: new URLSearchParams({ To: to, From: '+19015550000', Body: 'Hi ' + Math.random() }).toString() }), meta); return out() - b; };
const cust = (n, o) => Object.assign({ id: 'C' + n, name: 'Casey ' + n, phone: '901-555-0' + n, email: 'casey' + n + '@example.com', address: n + ' Oak St, Memphis, TN 38117' }, o);
const CLOCK = [['2027-01-03T16:00:00Z', 'January 3, 10:00 AM'], ['2027-01-04T15:01:00Z', 'January 4, 9:01 AM'], ['2027-01-08T05:59:00Z', 'January 7, 11:59 PM'], ['2027-01-08T14:59:00Z', 'January 8, 8:59 AM'], ['2027-01-08T15:01:00Z', 'January 8, 9:01 AM']];

console.log('1 the clock, with nothing saved, and with the old day (or an earlier one) saved');
const SAVED = [['nothing saved', {}], ['plan and cutoff January 4', { golive: { plan: { date: '2027-01-04', by: 'x' }, cutoff: { date: '2027-01-04', by: 'x' } } }], ['plan January 1, cutoff January 6', { golive: { plan: { date: '2027-01-01', by: 'x' }, cutoff: { date: '2027-01-06', by: 'x' } } }], ['paused again on January 5', { flag: { on: true, at: '2027-01-05T15:00:00Z', by: 'x' } }], ['the setting lost', { flag: 'xyz' }], ['a go-live "off" of January 4', { flag: { on: false, by: 'go-live', at: '2027-01-04T15:00:00Z' } }]];
for (const [say, o] of SAVED) { const got = [];
  for (const [iso, t] of CLOCK) { world(iso, o); add('customers', cust('100', { createdAt: '2027-01-04T14:00:00Z' }));
    const paused = await P.isPaused({ fresh: true }); await G.loadCutoff(true); const row = { paused, live: G.live(), jan: G.inJanuary(), started: NC.started(), card: G.welcomeApprOn() };
    const tick = await G.tick({}); row.ran = /running|done/.test(tick.goliveState || ''); row.sent = await auto(S.customer.email, { mainFive: 'ctext_due:a' }) + await auto('+19015550100', { auto: true }); got.push([t, row]); }
  ok(got.slice(0, 4).every(x => x[1].paused && !x[1].live && !x[1].jan && !x[1].started && x[1].card && !x[1].ran && !x[1].sent), '1 ' + say + ': January 3, January 4 9:01, January 7 23:59 and January 8 8:59 are all "not yet", nothing goes', got);
  ok((r => !r.paused && r.live && r.jan && r.started && !r.card && r.ran && !r.sent)(got[4][1]), '1b ' + say + ': January 8, 9:01 AM it has started; people from before still get nothing', got[4]); }
{ W.setAt('2027-01-03T16:00:00Z'); fresh(); const E = Date.parse('2027-01-08T15:00:00Z'); await G.loadCutoff(true);
  ok(P.ENDS_AT === E && NC.START === E && G.startMs() === E && NC.NEW_DAY === Date.parse('2027-01-08T06:00:00Z') && DP.START === '2027-01-08' && P.ENDS_LABEL === 'Jan 8' && L('_lib/reftext.js').FROM === 'January 8', '1c one moment everywhere: Friday January 8, 2027, 9:00 AM Central');
  ok(new Date(E).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'long' }) === 'Friday' && G.januaryEndDay() === '2027-02-01', '1d the January scope still ends February 1', G.januaryEndDay()); }

console.log('2 who is new');
world('2027-01-08T16:00:00Z', { flag: { on: false } }); add('customers', cust('205', { createdAt: '2027-01-05T16:00:00Z' })); add('customers', cust('207', { createdAt: '2027-01-08T05:59:00Z' })); add('customers', cust('208', { createdAt: '2027-01-08T06:01:00Z' }));
W.setAt('2027-01-12T17:00:00Z'); { const r = [await auto('casey205@example.com', { auto: true }), await auto('casey207@example.com', { auto: true }), await auto('casey208@example.com', { auto: true })]; ok(r.join() === '0,0,1', '2a added January 5 or January 7, 11:59 PM: from before, nothing; added January 8, 00:01: new', r); }
world('2027-01-05T17:00:00Z'); add('customers', cust('215', { createdAt: '2027-01-05T16:00:00Z' })); { const r = [await auto('casey215@example.com', { mainFive: 'welcome:a', apptWelcome: 'a' }), await auto('casey215@example.com', { mainFive: 'ctext_due:a' })]; ok(r.join() === '1,0', '2b January 5: the welcome to somebody added that day goes, as it does today; a reminder does not', r); }
{ const c = await REL._t.runRelease({}); W.setAt('2027-01-07T17:00:00Z'); fresh(); const m = await NC.remember(); ok(!m.closed && !m.error, '2c who is known is still being written down on January 7', [m, c && c.ok]); }

console.log('3 the saved plan: an admin\'s later day is kept, an earlier one is refused');
world('2027-01-03T16:00:00Z', { golive: { plan: { date: '2027-01-15', by: 'x' }, cutoff: { date: '2027-01-15', by: 'x' } } }); await G.loadCutoff(true); { const v = await G.view(); ok(v.plan.date === '2027-01-15' && G.cutoffDay() === '2027-01-15', '3a January 15 stays', v.plan); }
{ const d = await G.admin('date', { date: '2027-01-04' }, { name: 'A' }); ok(d.ok === false && /January 8, 2027/.test(d.error), '3b an old page that saves January 4 is refused, with the new day', d); }
world('2027-01-03T16:00:00Z', { golive: { plan: { date: '2027-01-04' } } }); { const v = await G.view(), a = G.announceText(v.plan); ok(v.plan.date === '2027-01-08' && !/January 4/.test(JSON.stringify(v) + a) && /Friday, January 8/.test(a), '3c the go-live card and the note to staff say Friday, January 8', [v.plan, a.slice(0, 200)]); }
world('2027-01-03T16:00:00Z'); { const t = await G.tick({}); W.setAt('2027-01-07T16:00:00Z'); fresh(); const t2 = await G.tick({}); ok(!t.announced && t2.announced === true, '3d staff read "tomorrow" on January 7, not on January 3', [t, t2]); }

console.log('4 what waited');
world('2026-12-29T17:00:00Z'); W.put('gc_approval_queue', [{ id: 'OLD1', kind: 'document', status: 'scheduled', pauseHeld: true, byCrm: true, releaseAt: '2027-01-04T15:00:00.000Z', title: 'Paper', subject: 'Paper 1', html: '<p>x</p>', channel: 'email', to: S.customer.email, jobId: S.pid, jobName: 'Sample', meta: {}, approvals: [], createdAt: '2026-12-29T16:00:00Z' },
  { id: 'OLD5', kind: 'document', status: 'waiting', byCrm: true, title: 'Paper', subject: 'Paper 5', html: '<p>x</p>', channel: 'email', to: S.customer.email, jobId: S.pid, jobName: 'Sample', meta: {}, approvals: [], createdAt: '2027-01-05T16:00:00Z' }]);
W.put('gc_office_tasks', [{ id: 'before_jan4_list', kind: 'before_start', label: '📋 1 message from before January 4: not sent', note: 'x\n• Jan 2 · Pat Sample · Earlier paper', done: false }]); fresh();
for (const t of ['2027-01-04T15:05:00Z', '2027-01-05T17:00:00Z', '2027-01-07T20:00:00Z', '2027-01-08T14:59:00Z']) { W.setAt(t); fresh(); await REL._t.runRelease({}); }
{ const c = id => W.get('gc_approval_queue').find(x => x.id === id); ok(out() === 0 && c('OLD1').status === 'scheduled' && c('OLD5').status === 'waiting', '4a a held card that still carries "January 4, 9 AM" stays held until January 8', W.get('gc_approval_queue').map(x => [x.id, x.status]));
  for (const t of ['2027-01-08T15:05:00Z', '2027-01-08T15:15:00Z', '2027-01-11T17:00:00Z']) { W.setAt(t); fresh(); await REL._t.runRelease({}); }
  const l = tasks().filter(x => x.kind === 'before_start'); ok(out() === 0 && c('OLD1').status === 'expired' && c('OLD5').status === 'expired', '4b January 8: closed with the reason (one of January 5 too), not sent', W.get('gc_approval_queue').map(x => [x.id, x.status, x.note]));
  ok(l.length === 1 && l[0].id === 'before_jan4_list' && /^📋 3 messages from before January 8/.test(l[0].label) && /Earlier paper/.test(l[0].note), '4c still ONE office list, the old one carried on', tasks().map(x => [x.id, x.label])); }

console.log('5 the words, and the design price To-Do');
{ const real = DP._D.now, on = t => { DP._D.now = () => Date.parse(t); return DP.todo(DP.shape({}), {}).on; }; let r; try { r = [on('2027-01-04T15:01:00Z'), on('2027-01-08T05:59:00Z'), on('2027-01-08T14:00:00Z')]; } catch (e) { r = String(e && e.message); } DP._D.now = real; ok(JSON.stringify(r) === '[false,false,true]', '5a the design price To-Do starts January 8', r); }
world('2027-01-05T17:00:00Z'); { const r = JSON.parse((await L('automation-pause.js').handler({ httpMethod: 'GET', headers: { authorization: 'Bearer good-admin' } })).body); ok(r.paused === true && r.endsLabel === 'Jan 8' && r.endsAt === '2027-01-08T15:00:00.000Z' && r.ended === false, '5b the ⏸ button\'s answer names January 8', r); }
{ /* no sentence of a page or a server file names the old day any more; notes that say what the owner said in December stay */
  const root = W.ROOT, files = ['index.html', 'portal.html', 'portal-app.js', 'apprtrust-core.js', 'designprice-ui.js', 'schedreview.js', 'welcomeappr-ui.js', 'billmethods.js'].concat(fs.readdirSync(W.FNDIR).filter(f => /\.js$/.test(f)).map(f => 'netlify/functions/' + f), fs.readdirSync(W.FNDIR + '/_lib').filter(f => /\.js$/.test(f)).map(f => 'netlify/functions/_lib/' + f)), left = [];
  const keep = /[Oo]wner 12\/2\d|jan4 = new Date|"Company - R/;
  for (const f of files) fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((l, i) => { const m = /Jan(uary|\.)? 4\b|2027-01-04|1\/4\/2027/.exec(l); if (m && !keep.test(l.slice(Math.max(0, m.index - 160), m.index + 60))) left.push(f + ':' + (i + 1) + ' ' + l.slice(Math.max(0, m.index - 50), m.index + 50)); });
  ok(!left.length, '5c no page and no server file still says January 4', left); }
console.log('\nSTART8 ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
