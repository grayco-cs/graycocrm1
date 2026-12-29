/* STARTDATE (owner 12/24: "Start Jan 4 yes"): what waits for data-entry mode waits until Friday January 8, 2027, 9:00 AM Central (it was January 1, then January 4).
   Also a card that already carries a January 1 time, and also when an admin saved an earlier go-live day before. Offline world, made-up people only. */
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
const S = W.S; W.setAt('2027-01-02T17:00:00Z'); W.fullClock();
const L = f => require(path.join(W.FNDIR, f)), C = L('portal.js')._core, P = L('_lib/pause.js'), GL = L('_lib/golive.js'), CQ = L('_lib/custquiet.js');
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); try { P.reset(); } catch (e) {} GL.resetCutoff(); };
const card = id => (W.get('gc_approval_queue') || []).find(x => x.id === id), mails = () => W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to || '')));
W.seedSample({ photos: 0, crmDocs: false }); W.RESEND.length = 0;
for (const k of ['gc_approval_queue', 'gc_office_tasks', 'invoices']) W.put(k, []);
W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' });
W.put('invs', ['N1', 'N2'].map((id, i) => ({ id, pid: S.pid, invNum: '104' + i, type: 'client', amt: 900 + i, status: 'sent', createdAt: '2026-12-30T16:00:00Z', date: '2026-12-30', dueDate: '2027-02-11', due: '2027-02-11', updatedAt: '2026-12-30T16:00:00Z' })));
W.put('gc_golive', { plan: { date: '2027-01-01', by: 'x', setAt: '2026-12-10T12:00:00Z' }, cutoff: { date: '2026-12-29', by: 'x' }, backfill: { state: 'done' } });
for (const id of ['N1', 'N2']) { fresh(); await C.queueInvoiceMail(id, { email: 'admin.sample@grayco-cs.com' }); fresh(); await W.handlerCall('portal', { action: 'approval', op: 'approve', id: 'appr_inv_' + id }, { Authorization: 'Bearer good-admin' }); }
ok(['N1', 'N2'].every(i => (card('appr_inv_' + i) || {}).pauseHeld === true) && !mails().length, '1 two invoices approved on January 2 are held', W.get('gc_approval_queue').map(c => [c.id, c.status, c.releaseAt]));
ok(card('appr_inv_N1').releaseAt === '2027-01-08T15:00:00.000Z' && /January 8/.test(card('appr_inv_N1').heldSay), '1b the card says January 8, 9 AM', [card('appr_inv_N1').releaseAt, card('appr_inv_N1').heldSay]);
{ const l = W.get('gc_approval_queue'); l.find(c => c.id === 'appr_inv_N2').releaseAt = '2027-01-01T06:00:00.000Z'; W.put('gc_approval_queue', l); }   /* held before this change: it carries the old moment */
const text = tag => CQ.run(tag, () => P.shouldSkip('https://api.twilio.com/2010-04-01/Accounts/ACx/Messages.json', { method: 'POST', body: 'To=%2B19015550111&From=%2B19015550000&Body=Hi' }));
for (const [at, say] of [['2027-01-04T15:01:00Z', 'January 4, 09:01'], ['2027-01-08T05:59:00Z', 'January 7, 23:59'], ['2027-01-08T14:59:00Z', 'January 8, 08:59']]) {
  W.setAt(at); fresh(); await GL.loadCutoff(true); const tick = await GL.tick({}); fresh(); const paused = await P.isPaused({ fresh: true }); await GL.loadCutoff(true); const live = GL.live(), jan = GL.inJanuary(); await C.releaseScheduled({}); await C.releaseScheduled({ force: true });
  ok(paused && !live && !jan && !mails().length && ['N1', 'N2'].every(i => card('appr_inv_' + i).status === 'scheduled') && (W.get('gc_automation_pause') || {}).on === true && !/running|done/.test(((W.get('gc_golive') || {}).golive || {}).state || ''), '2 ' + say + ': still held, nothing sent, nothing started', { paused, live, jan, tick, m: mails().length, st: W.get('gc_approval_queue').map(c => c.status) });
  fresh(); ok(await text('customer') === true && await text('reply') === false && await text('emergency') === false, '2b ' + say + ': an automatic text is held; an answer / a code and an emergency go as before');
}
W.setAt('2027-01-08T15:00:00Z'); fresh(); await GL.loadCutoff(true); const t9 = await GL.tick({}); fresh(); await GL.loadCutoff(true);
ok(!(await P.isPaused({ fresh: true })) && GL.live() && GL.inJanuary() && /done|running/.test(t9.goliveState || ''), '3 January 8, 09:00: it starts', t9);
for (const m of ['00', '10', '20', '30']) { W.setAt('2027-01-08T15:' + m + ':00Z'); fresh(); await C.releaseScheduled({}); }
ok(mails().length === 2 && ['N1', 'N2'].every(i => card('appr_inv_' + i).status === 'sent'), '3b what waited goes from then on, each once', { m: mails().map(x => x.subject), st: W.get('gc_approval_queue').map(c => [c.status, c.note, c.lastError]) });
ok(GL.isOld('2027-01-03') === true && GL.isOld('2027-01-08') === false && GL.cutoffDay() === '2027-01-08', '4 a paper dated January 3 is old, one dated January 8 is not (whatever the hour); an earlier saved day does not count', GL.cutoffDay());
{ /* the setting itself is missing or broken: until the start that counts as "data-entry mode on"; only a saved "off" opens it */
  const at = async (iso, v) => { W.setAt(iso); W.put('gc_automation_pause', v); fresh(); return P.isPaused({ fresh: true }); }, bad = [null, {}, [], 'xyz', { at: 'x' }], before = [], after = [];
  for (const v of bad) { before.push(await at('2027-01-08T14:59:00Z', v)); after.push(await at('2027-01-08T15:00:00Z', v)); }
  ok(before.every(x => x === true) && after.every(x => x === false), '6 setting missing, empty, a list or rubbish: held until January 8, 9 AM, open from then on', { before, after });
  ok(await at('2027-01-03T15:00:00Z', { on: false, at: '2027-01-02T15:00:00Z' }) === false && await at('2027-01-12T15:00:00Z', { on: true, at: '2027-01-12T14:00:00Z' }) === true, '6b a saved "off" stays off; switched on again after the start stays on'); }
const d = await GL.admin('date', { date: '2027-01-02' }, { name: 'A' }); ok(d.ok === false && /January 8/.test(d.error), '5 an admin cannot set an earlier day', d);
console.log('\nSTARTDATE ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
