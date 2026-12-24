/* HELDCHECK (12/24): an approved message that waits (after hours → 9 AM, data-entry mode → January 4) is looked at again right before it goes.
   Each case does what a person did: Send in the evening, change the record, the morning run. Offline world, made-up people only.
   Usage: node tools/tests/test_HELDCHECK_fn.mjs [group …] */
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
const S = W.S, only = process.argv.slice(2), on = k => !only.length || only.includes(k);
W.setAt('2027-01-12T18:00:00Z'); W.fullClock();
const C = require(path.join(W.FNDIR, 'portal.js'))._core, P = require(path.join(W.FNDIR, '_lib/pause.js'));
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); try { P.reset(); } catch (e) {} };
const card = id => (W.get('gc_approval_queue') || []).find(x => x.id === id), mails = () => W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to || '')));
const appr = async (op, id, extra) => { fresh(); return W.handlerCall('portal', Object.assign({ action: 'approval', op, id }, extra || {}), { Authorization: 'Bearer good-admin' }); };
const EVE = '2027-01-13T02:30:00Z', LATE = '2027-01-13T03:00:00Z', MORN = ['2027-01-13T15:05:00Z', '2027-01-13T15:15:00Z', '2027-01-13T15:25:00Z'];   /* 8:30 PM · 9 PM · from 9:05 AM Central */
const inv = o => Object.assign({ id: 'N1', pid: S.pid, invNum: '1042', type: 'client', amt: 900, status: 'sent', createdAt: '2027-01-12T17:00:00Z', date: '2027-01-12', dueDate: '2027-02-11', due: '2027-02-11', updatedAt: '2027-01-12T17:00:00Z' }, o);
const job = f => W.put('projects', W.get('projects').map(p => p.id === S.pid ? Object.assign({}, p, f) : p));
W.seedSample({ photos: 0, crmDocs: false }); const cp = o => JSON.parse(JSON.stringify(o)), K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
function world(iso, paused){ W.setAt(iso); back(W.KV, K0); back(W.TABLES, T0); W.RESEND.length = 0; W.put('gc_approval_queue', []); W.put('gc_office_tasks', []); W.put('gc_tombstones', {}); W.put('gc_tombstones_cleared', {}); W.put('gc_deleted_projects', []);
  W.put('gc_automation_pause', paused ? { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' } : { on: false }); W.put('invoices', []); W.put('invs', [inv()]); fresh(); }
const queue = async o => { fresh(); await C.queueApproval(Object.assign({ pid: S.pid, jobName: 'Sample', pm: null, to: S.customer.email, attachments: [], meta: {} }, o)); };
const runs = async l => { const out = []; for (const t of l) { W.setAt(t); fresh(); out.push(await C.releaseScheduled({})); } return out; };
const invCard = async () => { fresh(); return C.queueInvoiceMail('N1', { email: 'admin.sample@grayco-cs.com' }); };
const st = id => { const c = card(id); return c ? [c.status, c.note || '', c.lastError || ''] : null; };

if (on('1')) { console.log('1 approved at 8:30 PM, changed at 9 PM, the 9 AM run');
  const cases = [
    ['voided', () => W.put('invs', [inv({ status: 'void', voidedAt: LATE, updatedAt: LATE })]), 'expired', /voided on January 12/],
    ['put back to draft', () => W.put('invs', [inv({ status: 'draft', updatedAt: LATE })]), 'expired', /back to draft/],
    ['paid by check', () => W.put('invs', [inv({ status: 'paid', paid: true, payments: [{ id: 'p', amt: 900, amount: 900, date: '2027-01-12' }], updatedAt: LATE })]), 'expired', /paid/],
    ['deleted (mark, still in the list)', () => W.put('gc_tombstones', { 'invs:N1': LATE }), 'expired', /deleted/],
    ['deleted (mark, out of the list)', () => { W.put('gc_tombstones', { 'invs:N1': LATE }); W.put('invs', [inv({ id: 'X9' })]); }, 'expired', /deleted/],
    ['the amount changed', () => W.put('invs', [inv({ amt: 400, updatedAt: LATE })]), 'waiting', /changed since it was approved.*\$900\.00.*\$400\.00/],
    ['partly paid', () => W.put('invs', [inv({ payments: [{ id: 'p', amt: 300, amount: 300, date: '2027-01-12' }], updatedAt: LATE })]), 'waiting', /changed since it was approved/],
    ['the due date changed', () => W.put('invs', [inv({ dueDate: '2027-03-01', due: '2027-03-01', updatedAt: LATE })]), 'waiting', /due date/],
    ['the customer’s e-mail changed', () => job({ clientEmail: 'new.address@example.com' }), 'waiting', /e-mail/],
    ['the job’s address changed', () => job({ address: '12 Newer Ln, Memphis, TN 38103' }), 'waiting', /address/],
    ['the job was archived', () => job({ portalOff: { at: LATE, by: 'x' }, status: 'archived' }), 'waiting', /archived/],
    ['the job was deleted', () => W.put('gc_deleted_projects', [S.pid]), 'expired', /job was deleted/],
  ];
  for (const [how, edit, want, say] of cases) { world(EVE); await invCard(); const a = await appr('approve', 'appr_inv_N1'), c0 = card('appr_inv_N1'); if (!c0 || c0.status !== 'scheduled') { ok(false, how + ': waits for the morning', [a.data, c0]); continue; }
    W.setAt(LATE); edit(); await runs(MORN); const c = st('appr_inv_N1'); ok(mails().length === 0 && c[0] === want && say.test(c[1] + ' ' + c[2]), how + ' → not sent, the card says why', { mails: mails().map(m => m.subject), c }); }
  world(EVE); await invCard(); await appr('approve', 'appr_inv_N1'); await runs(MORN); ok(mails().length === 1 && card('appr_inv_N1').status === 'sent', 'nothing changed → it goes, once', [mails().length, st('appr_inv_N1')]);
}
if (on('2')) { console.log('2 changed since it was approved: a person looks again');
  world(EVE); await invCard(); await appr('approve', 'appr_inv_N1'); W.setAt(LATE); W.put('invs', [inv({ amt: 400, updatedAt: LATE })]); await runs(MORN); const c = card('appr_inv_N1');
  ok(/\$400\.00/.test(c.title + c.subject) && !/\$900/.test(c.title + c.subject + c.html), '2a the card now shows the new amount, the old one is gone', [c.title, c.subject]);
  ok((W.get('gc_office_tasks') || []).some(t => /appr_inv_N1/.test(t.id + (t.apprId || '')) && !t.done), '2b a To-Do says so', W.get('gc_office_tasks'));
  const r = await appr('approve', 'appr_inv_N1'); ok(r.data.sent === true && mails().length === 1 && /\$400/.test(mails()[0].subject + mails()[0].html) && !/\$900/.test(mails()[0].subject + mails()[0].html), '2c approved again in the day → the new amount goes', [r.data, mails().map(m => m.subject)]);
  world(EVE); await queue({ id: 'REM1', kind: 'payment_reminder', subject: 'Friendly reminder: invoice #1042 — $900.00', html: '<p>Balance $900.00</p>', meta: { invoiceId: 'N1', invoiceNumber: '1042', balance: 900 } }); await appr('approve', 'REM1'); W.setAt(LATE); W.put('invs', [inv({ amt: 400, updatedAt: LATE })]); await runs(MORN);
  const r2 = await appr('approve', 'REM1'); ok(mails().length === 0 && card('REM1').status === 'waiting' && /words/i.test(JSON.stringify(r2.data)), '2d a reminder with the old amount in its words cannot go until the words are changed', [st('REM1'), r2.data && r2.data.error]);
  const r3 = await appr('approve', 'REM1', { edit: { subject: 'Reminder: invoice #1042 — $400.00', text: 'Balance $400.00' } }); ok(mails().length === 1 && r3.data.sent === true, '2e words changed → it goes', r3.data);
}
if (on('3')) { console.log('3 not readable → it waits');
  world(EVE); await invCard(); await appr('approve', 'appr_inv_N1'); const keep = W.get('invs'); W.put('invs', []); let o = await runs([MORN[0]]); ok(mails().length === 0 && card('appr_inv_N1').status === 'scheduled', '3a the invoice list comes back empty (no delete mark) → still waiting, not sent, not dropped', [st('appr_inv_N1'), o]);
  W.put('invs', keep); await runs([MORN[1]]); ok(mails().length === 1 && card('appr_inv_N1').status === 'sent', '3b readable again → the next run sends it', st('appr_inv_N1'));
}
if (on('4')) { console.log('4 the other papers');
  const PAPER = async (id, o, edit) => { world(EVE); await queue(Object.assign({ id, subject: 'Paper', html: '<p>Hello</p>' }, o)); await appr('approve', id); const s0 = card(id) && card(id).status; W.setAt(LATE); edit(); await runs(MORN); return { s0, c: st(id), n: mails().length }; };
  const est = f => W.put('estimates', W.get('estimates').map(e => e.id === 'ESAMPLE1' ? Object.assign({}, e, f) : e)), sig = f => W.put('gc_sign_requests', (W.get('gc_sign_requests') || []).map(e => /ESAMPLE1/.test(e.id) ? Object.assign({}, e, f) : e));
  const SR = 'sr_' + S.pid + '_estimate_ESAMPLE1';
  let r = await PAPER('E1', { kind: 'contract', meta: { ref: 'ESAMPLE1' } }, () => est({ status: 'Approved', signedAt: LATE })); ok(r.s0 === 'scheduled' && r.n === 0 && r.c[0] === 'expired' && /signed|approved/.test(r.c[1]), '4a an estimate signed in the evening', r);
  r = await PAPER('E2', { kind: 'contract', meta: { ref: 'ESAMPLE1' } }, () => est({ totalCharge: 51000 })); ok(r.n === 0 && r.c[0] === 'waiting' && /changed since it was approved/.test(r.c[2]), '4b its price changed', r);
  r = await PAPER('E3', { kind: 'estimate_followup', meta: { signRequestId: SR } }, () => sig({ status: 'signed', signedAt: LATE })); ok(r.n === 0 && r.c[0] === 'expired' && /signed/.test(r.c[1]), '4c an estimate follow-up after it was signed', r);
  r = await PAPER('E4', { kind: 'closeout' }, () => job({ status: 'active' })); 
  r = await PAPER('E5', { kind: 'portal_link', html: '<p><a href="{{PORTAL_LINK}}">Open</a></p>' }, () => job({ portalOff: { at: LATE, by: 'x' } })); ok(r.n === 0 && r.c[0] === 'expired' && /portal/.test(r.c[1]), '4d a portal invite, the portal turned off', r);
  r = await PAPER('E6', { kind: 'lead_first_contact', pid: 'LD1', meta: {} }, () => W.put('leads', [{ id: 'LD1', name: 'Lena Lead', status: 'lost' }])); ok(r.n === 0 && r.c[0] === 'expired' && /lost/.test(r.c[1]), '4e a first message to a lead that was lost', r);
  r = await PAPER('E7', { kind: 'pay_app', meta: { number: 3, amount: 5000 } }, () => job({ payApps: [{ id: 'PA3', number: 3, status: 'void' }] })); ok(r.n === 0 && r.c[0] === 'expired', '4f a pay application that was voided', r);
  r = await PAPER('E8', { kind: 'document', meta: { ref: 'T1' } }, () => 0); ok(r.n === 1 && r.c[0] === 'sent', '4g a paper nothing changed on still goes', r);
  r = await PAPER('E9', { kind: 'closeout' }, () => 0); ok(r.n === 1 && r.c[0] === 'sent', '4h a completion package still goes', r);
}
if (on('5')) { console.log('5 data-entry mode → January 4');
  const NY = ['2027-01-04T15:05:00Z', '2027-01-04T15:15:00Z', '2027-01-04T15:25:00Z', '2027-01-04T15:35:00Z'];
  world('2026-12-28T17:00:00Z', true); W.put('invs', [inv({ createdAt: '2026-12-28T16:00:00Z', date: '2026-12-28', updatedAt: '2026-12-28T16:00:00Z' })]); await invCard(); await appr('approve', 'appr_inv_N1'); ok(card('appr_inv_N1').pauseHeld === true, '5a held until January 4', st('appr_inv_N1'));
  W.setAt('2026-12-30T17:00:00Z'); W.put('invs', [inv({ status: 'void', voidedAt: '2026-12-30T17:00:00Z', updatedAt: '2026-12-30T17:00:00Z' })]); await runs(NY); ok(mails().length === 0 && card('appr_inv_N1').status === 'expired' && /Not sent: the invoice was voided on December 30/.test(card('appr_inv_N1').note), '5b voided on December 30 → “Not sent: the invoice was voided on December 30”', st('appr_inv_N1'));
  world('2026-12-28T17:00:00Z', true); W.put('invs', [inv({ createdAt: '2026-12-28T16:00:00Z', date: '2026-12-28', updatedAt: '2026-12-28T16:00:00Z' })]); await invCard(); await appr('approve', 'appr_inv_N1'); W.setAt('2026-12-30T17:00:00Z'); W.put('invs', [inv({ amt: 400, createdAt: '2026-12-28T16:00:00Z', date: '2026-12-28', updatedAt: '2026-12-30T17:00:00Z' })]); await runs(NY);
  ok(!mails().length && card('appr_inv_N1').status === 'waiting', '5h the amount changed on December 30 → back to a person', st('appr_inv_N1')); W.setAt('2027-01-04T16:10:00Z'); const a5 = await appr('approve', 'appr_inv_N1'); ok(a5.data.sent === true && /\$400/.test(mails()[0].subject), '5i their yes in January sends the new amount', a5.data.error || mails().map(m => m.subject));
  world('2026-12-10T17:00:00Z', true); for (let i = 1; i <= 5; i++) { W.setAt('2026-12-1' + i + 'T17:00:00Z'); await queue({ id: 'OLD' + i, kind: 'document', subject: 'Paper ' + i, html: '<p>' + i + '</p>', meta: { ref: 'T' + i } }); await appr('approve', 'OLD' + i); }
  W.setAt('2026-12-29T17:00:00Z'); await queue({ id: 'NEW1', kind: 'document', subject: 'New paper', html: '<p>n</p>', meta: { ref: 'N' } }); await appr('approve', 'NEW1'); await runs(NY);
  ok(mails().length === 1 && /New paper/.test(mails()[0].subject), '5c on January 4 only the one approved this week goes by itself', mails().map(m => m.subject)); const old = [1, 2, 3, 4, 5].map(i => card('OLD' + i)); ok(old.every(x => x.status === 'waiting' && x.stillSend && /Still send this\?/.test(x.lastError)), '5d the older ones come back as “Still send this?”, nothing is lost', old.map(x => [x.status, x.lastError]));
  const t = (W.get('gc_office_tasks') || []).filter(x => !x.done && /still send/i.test(x.label || '')); ok(t.length === 1 && /5/.test(t[0].label), '5e one To-Do for all of them', (W.get('gc_office_tasks') || []).map(x => x.label));
  const n = (W.get('gc_office_tasks') || []).length; fresh(); W.setAt('2027-01-05T16:00:00Z'); await C.escalateDue({}); ok((W.get('gc_office_tasks') || []).length === n, '5f a day later no To-Do for each one', (W.get('gc_office_tasks') || []).map(x => x.label));
  W.setAt('2027-01-04T16:10:00Z'); const a = await appr('approve', 'OLD2'); ok(a.data.sent === true && mails().length === 2, '5g a person says yes → it goes', a.data);
}
if (on('6')) { console.log('6 the written rules around January 4');
  const NY = ['2027-01-04T14:30:00Z', '2027-01-04T15:05:00Z', '2027-01-04T15:15:00Z', '2027-01-04T15:25:00Z'], todos = () => (W.get('gc_office_tasks') || []).filter(x => /still send/i.test(x.label || '')), HOLD = require(path.join(W.FNDIR, '_lib/custquiet.js'));
  world('2026-12-15T16:00:00Z', true); for (let i = 1; i <= 20; i++) await queue({ id: 'D' + i, kind: 'document', title: 'Paper ' + i, subject: 'Paper ' + i, html: '<p>' + i + '</p>', meta: { ref: 'T' + i } });
  { const l = W.get('gc_approval_queue'); l.forEach(x => { x.status = 'scheduled'; x.pauseHeld = true; x.pauseHeld0 = true; x.scheduledAt = '2026-12-15T16:00:00Z'; x.releaseAt = '2027-01-01T06:00:00.000Z'; x.approvals = [{ step: x.step, by: 'Avery Admin', role: 'admin', at: '2026-12-15T16:00:00Z' }]; }); W.put('gc_approval_queue', l); }
  await queue({ id: 'NEVER', kind: 'document', title: 'Never approved', subject: 'Never approved', html: '<p>x</p>', meta: { ref: 'NV' } });
  await runs(NY); const l1 = W.get('gc_approval_queue').filter(x => /^D/.test(x.id)); ok(!mails().length && l1.every(x => x.status === 'waiting' && x.stillSend) && todos().length === 1 && /20 messages/.test(todos()[0].label) && todos()[0].link === '#approvals', '6a 20 old ones: none goes, one To-Do that opens the list', [mails().length, todos().map(x => x.label)]);
  W.put('gc_office_tasks', W.get('gc_office_tasks').map(x => /still send/i.test(x.label || '') ? Object.assign({}, x, { done: true }) : x)); await runs(['2027-01-05T15:05:00Z', '2027-01-06T15:05:00Z', '2027-01-07T15:05:00Z']); fresh(); await C.escalateDue({});
  ok(!mails().length && todos().length === 1 && todos()[0].done && W.get('gc_approval_queue').filter(x => /^D/.test(x.id)).every(x => x.log.filter(y => /Still send this/.test(y.what)).length === 1), '6b asked once, not again the next days', todos());
  W.setAt('2027-01-08T02:00:00Z'); let r = await appr('approve', 'D3'); ok(r.data.scheduled === true && !mails().length && card('D3').releaseAt === '2027-01-08T15:00:00.000Z', '6c a yes at 8 PM waits for 9 AM', [r.data, card('D3').releaseAt]);
  await runs(['2027-01-08T14:55:00Z']); const early = mails().length; await runs(['2027-01-08T15:05:00Z', '2027-01-08T15:15:00Z', '2027-01-11T15:15:00Z']); ok(early === 0 && mails().length === 1 && /Paper 3/.test(mails()[0].subject) && card('D3').status === 'sent', '6d not at 8:55 AM; at 9 AM once; it is not asked a second time', [early, mails().map(m => m.subject), st('D3')]);
  W.setAt('2027-02-03T17:00:00Z'); fresh(); await C.autoApproveDue({}); await runs(['2027-02-03T17:20:00Z', '2027-02-04T17:20:00Z']); ok(mails().length === 1 && card('NEVER').status === 'waiting', '6e nothing goes that nobody approved, not in February either', [mails().map(m => m.subject), st('NEVER')]);
  world('2026-12-15T16:00:00Z', true); await queue({ id: 'WEL', kind: 'portal_link', title: 'Invite', subject: 'Your GrayCo project page', html: '<p><a href="{{PORTAL_LINK}}">Open</a></p>', steps: ['admin'], officeOk: true, meta: { welcomeAppr: true } }); r = await appr('approve', 'WEL'); const n0 = mails().length; await runs(NY); ok(n0 === 1 && mails().length === 1 && card('WEL').status === 'sent', '6f the welcome with the portal link goes the day it is approved, and not again on January 4', [n0, mails().length, st('WEL')]);
  world('2026-12-16T02:30:00Z', true); const send = () => HOLD.run('customer', () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'portal@grayco-cs.com', to: [S.customer.email], subject: 'Welcome to GrayCo', html: '<p>Your portal</p>' }) }), { mainFive: 'welcome:W1', pid: S.pid });
  await send(); const night = mails().length; for (const x of ['2026-12-16T15:05:00Z', '2026-12-16T15:15:00Z', '2027-01-04T15:05:00Z', '2027-01-04T15:15:00Z']) { W.setAt(x); fresh(); await HOLD.release({}); await C.releaseScheduled({}); } ok(night === 0 && mails().length === 1 && !todos().length, '6g the automatic welcome made at night in data-entry mode goes at 9 AM, once, never asked about', [night, mails().length, todos().length]);
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
