// test_INVRULE_fn.mjs — who sends an invoice (owner 12/24: "If pm sends invoice send invoice if pm has an automatic invoice then approve until
// Feb 1 then we can go live"). Made-up jobs only; the real portal functions on the offline portal world: nothing leaves this computer.
//   1 a PM presses Send on his own job's invoice: the customer has it at once, no approval card
//   2 twice, a slow phone, two people: one message
//   3 somebody else's job, an APM, a superintendent: no
//   4 change-order work not done, no e-mail or phone, no amount, paid: a plain reason, nothing changed
//   5 the page closed right after Send: the next signed-in page finishes it; a stamp by somebody who may not send makes a card
//   6 one the CRM made: a card for the job's PM until Jan 31 11:59 PM; from Feb 1 12:00 AM (Memphis) a new one goes by itself at 9 AM, one at a time;
//     what already waits on Feb 1 stays on its card and stays hidden
//   7 no APM on an invoice card: not in the chain, the To-Do or the approval; a card from before too; only an APM on the job → the office
//   8 data-entry mode still holds a person's Send
// Usage: node tools/tests/test_INVRULE_fn.mjs
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); };
W.setAt('2027-01-12T17:00:00Z'); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false });
const S = W.S, C = require(path.join(W.FNDIR, 'portal.js'))._core, PM = S.pm.email;
const APM = 'apm.sample@grayco-cs.com', SUP = 'super.sample@grayco-cs.com', OFF = 'office.sample@grayco-cs.com';
Object.assign(W.STAFF_TOKENS, { 'Bearer good-apm': APM, 'Bearer good-super': SUP, 'Bearer good-office': OFF });
for (const [email, name] of [[APM, 'Avery Apm'], [SUP, 'Sam Super'], [OFF, 'Olive Office']]) W.TABLES.gc_staff.push({ email, name, role: 'staff', active: true });
const TOK = { pm: 'Bearer good-pm', admin: 'Bearer good-admin', apm: 'Bearer good-apm', super: 'Bearer good-super', office: 'Bearer good-office' };
const users0 = W.get('users').concat([{ id: 'UA', name: 'Avery Apm', email: APM, role: 'APM', active: true }, { id: 'US', name: 'Sam Super', email: SUP, role: 'Superintendent', active: true }, { id: 'UO', name: 'Olive Office', email: OFF, role: 'Office Manager', active: true }]);
const jobs0 = W.get('projects');
const inv = (id, o) => Object.assign({ id, pid: S.pid, invNum: id, type: 'client', amt: 900, status: 'sent', createdAt: new Date(Date.now() - 60000).toISOString(), date: new Date().toISOString().slice(0, 10), dueDate: '2027-03-15', client: 'Sample Customer' }, o);
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); };
const setup = (iso, l, o) => { o = o || {}; W.setAt(iso); W.put('users', users0); W.put('projects', jobs0.map(p => p.id === S.pid ? Object.assign({}, p, o.job) : p)); W.put('invs', l()); W.put('invoices', []); W.put('changeOrders', o.cos || []); W.put('gc_approval_queue', o.cards || []); W.put('gc_office_tasks', []); W.put('gc_appr_trust', o.trust || {}); W.put('gc_cust_quiet', {}); W.RESEND.length = 0; fresh(); };
const call = async (who, b) => { fresh(); const r = await W.handlerCall('portal', Object.assign({ action: 'approval' }, b), { authorization: TOK[who] }); return Object.assign({ http: r.status || r.statusCode }, r.data); };
const press = (who, id, x) => call(who, Object.assign({ op: 'invsend', invoiceId: id }, x));
const cards = () => W.get('gc_approval_queue') || [], card = id => cards().find(x => x.meta && x.meta.invoiceId === id) || null;
const mails = () => W.RESEND.filter(x => !/@grayco-cs\.com/.test(JSON.stringify(x.to || (x.body && x.body.to) || ''))).length;
const seen = async id => { fresh(); const r = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link }); return r.data.money.invoices.some(x => x.id === id); };
const D1 = '2027-01-12T17:00:00Z';

console.log('1 the PM presses Send');
setup(D1, () => [inv('A1', { status: 'draft' })]);
let r = await press('pm', 'A1', { check: true }); ok(r.ok && r.ready && !cards().length, '1a the page asks first: it can go, nothing made yet', r);
W.put('invs', [inv('A1', { sendPress: { by: S.pm.name, email: PM, at: new Date().toISOString() } })]);
r = await press('pm', 'A1'); ok(r.ok && r.sent && /^Sent to /.test(r.say || ''), '1b "Sent to …"', r);
ok(card('A1') && card('A1').status === 'sent' && !cards().some(x => x.status === 'waiting'), '1c no approval card waits', cards().map(x => [x.id, x.status, x.lastError]));
ok(await seen('A1'), '1d the customer sees it in the portal'); const n1 = mails(); ok(n1 === 1 || card('A1').channel === 'portal', '1e one message, the way this customer is reached', [n1, card('A1').channel]);
console.log('2 once');
r = await press('pm', 'A1'); ok(r.ok && r.already && mails() === n1, '2a pressed again: already sent, nothing more goes', r);
setup(D1, () => [inv('A2')]); { const l = await Promise.all([press('pm', 'A2'), press('pm', 'A2'), press('admin', 'A2')]); ok(l.every(x => x.ok || x.retry) && cards().length === 1 && mails() <= 1 && card('A2').status === 'sent', '2b three presses at the same moment: one card record, one message', [l.map(x => [x.ok, x.error]), cards().length, mails()]); }
console.log('2x his own save is still on its way (it takes up to half a minute)');
const pr = o => Object.assign({ status: 'sent', sendPress: { by: S.pm.name, email: PM, at: new Date(Date.now()).toISOString() }, updatedAt: new Date(Date.now()).toISOString() }, o), sums = async () => { fresh(); const x = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link }); return x.data.money.invoices.filter(y => /^X/.test(y.id)).map(y => [y.id, y.amount, y.status].join('|')); };
setup(D1, () => [inv('X1', { status: 'draft', amt: 700, updatedAt: '2027-01-12T10:00:00Z' })]); W.put('gc_inv_sent', []);
r = await press('pm', 'X1', { inv: inv('X1', pr({ amt: 950 })) }); { const v = await sums(); ok(r.ok && card('X1').status === 'sent' && W.get('invs')[0].status === 'draft' && v.length === 1 && /^X1\|950(\.00)?\|/.test(v[0]), '2c sent with the amount on his screen, and the portal shows it at once', [r, v]); }
W.put('invs', [inv('X1', pr({ amt: 950, status: 'void', updatedAt: '2027-01-12T10:00:01Z' }))]); ok(!(await sums()).length, '2d voided on another computer: gone from the portal');
W.put('invs', []); r = await press('pm', 'X2', { inv: inv('X2', pr()) }); ok(r.ok && card('X2').status === 'sent' && (await sums()).some(x => /^X2/.test(x)), '2e a brand-new invoice the list does not have yet: sent', r);
W.put('invs', [inv('X3', { amt: 500, updatedAt: '2027-01-12T17:30:00Z' })]); r = await press('pm', 'X3', { inv: inv('X3', pr({ amt: 400, updatedAt: '2027-01-12T16:00:00Z' })) }); ok(!r.ok && r.changed && !card('X3'), '2f changed on another computer after his screen: says so, nothing goes', r);
W.put('invs', [inv('X4', { pid: S.other, status: 'draft', updatedAt: '2027-01-12T10:00:00Z' })]); W.put('projects', W.get('projects').map(p => p.id === S.other ? Object.assign({}, p, { pm: 'Somebody Else', pmEmail: '' }) : p)); r = await press('pm', 'X4', { inv: inv('X4', pr()) }); ok(!r.ok && !card('X4'), '2g another PM’s invoice moved to his own job on the way: no', r);
setup(D1, () => [inv('X5', { status: 'draft', coId: 'CO1', coWait: { at: '2027-01-10T12:00:00Z', coId: 'CO1' }, updatedAt: '2027-01-12T10:00:00Z' })], { cos: [{ id: 'CO1', pid: S.pid, status: 'approved', desc: 'Pantry', amt: 900 }] }); r = await press('pm', 'X5', { inv: inv('X5', pr({ coId: 'CO1' })) }); ok(!r.ok && r.coWait && !card('X5'), '2h the wait mark cannot be left out of the press', r); W.put('gc_inv_sent', []);
console.log('3 who may');
setup(D1, () => [inv('B1'), inv('B2', { pid: S.other })], { job: { apm: 'Avery Apm', superintendent: 'Sam Super' } });
r = await press('apm', 'B1'); ok(!r.ok && r.http === 403 && !cards().length, '3a an APM cannot', r); r = await press('super', 'B1'); ok(!r.ok && r.http === 403 && !cards().length, '3b a superintendent cannot', r);
W.put('projects', W.get('projects').map(p => p.id === S.other ? Object.assign({}, p, { pm: 'Somebody Else', pmEmail: '' }) : p)); r = await press('pm', 'B2'); ok(!r.ok && r.notYours && !cards().length, '3c a PM cannot send another PM’s invoice', r);
r = await press('office', 'B1'); ok(r.ok && card('B1').status === 'sent', '3d the office can', r);
console.log('4 it cannot go: a plain reason, nothing changed');
setup(D1, () => [inv('C1', { status: 'draft', coId: 'CO1', coWait: { at: '2027-01-10T12:00:00Z', coId: 'CO1' } })], { cos: [{ id: 'CO1', pid: S.pid, status: 'approved', desc: 'Pantry', amt: 900 }] });
r = await press('pm', 'C1', { check: true }); ok(!r.ok && r.coWait && /work is not marked done/.test(r.error), '4a the change-order work is not done', r);
W.put('invs', [inv('C1', { status: 'sent', coId: 'CO1', coWait: { at: '2027-01-10T12:00:00Z', coId: 'CO1' } })]); r = await press('pm', 'C1'); ok(!r.ok && r.coWait && !cards().length && !mails(), '4b … also when it was already marked sent', r);
setup(D1, () => [inv('C2', { status: 'draft' }), inv('C3', { status: 'draft', amt: 0 }), inv('C4', { status: 'paid', paid: true })]);
r = await press('pm', 'C3', { check: true }); ok(!r.ok && r.noAmount, '4c no amount', r); r = await press('pm', 'C4', { check: true }); ok(!r.ok && r.paid, '4d paid', r);
{ const cu = W.get('customers'), T = W.TABLES.gc_portal.map(x => Object.assign({}, x)); const strip = o => { const x = Object.assign({}, o); ['clientEmail', 'customerEmail', 'email', 'clientPhone', 'customerPhone', 'phone', 'emails', 'phones', 'cell', 'mobile'].forEach(k => delete x[k]); return x; };
  W.put('customers', cu.map(strip)); W.put('projects', jobs0.map(strip)); W.TABLES.gc_portal.forEach(x => { x.last_viewed_at = null; if ('email' in x) x.email = ''; if ('phone' in x) x.phone = ''; });
  r = await press('pm', 'C2', { check: true }); ok(!r.ok && r.noContact && /No e-mail or cell phone/.test(r.error) && !cards().length && W.get('invs')[0].status === 'draft', '4e no e-mail and no phone: says so, the invoice stays as it was', r);
  W.put('customers', cu); W.TABLES.gc_portal.splice(0, W.TABLES.gc_portal.length, ...T); }
console.log('5 the page closed right after Send');
setup(D1, () => [inv('E1', { sendPress: { by: S.pm.name, email: PM, at: new Date().toISOString() } }), inv('E2', { sendPress: { by: 'Avery Apm', email: APM, at: new Date().toISOString() } }), inv('E3', { sendLog: [{ by: S.pm.name, at: new Date().toISOString() }], sentHow: 'Gmail' })]);
r = await press('pm', 'E1', { check: true }); W.put('gc_approval_queue', []); r = await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'E1' }); ok(r.ok && card('E1').status === 'sent' && card('E1').byClick.email === PM, '5a another signed-in page finishes the PM’s Send', card('E1') && [card('E1').status, card('E1').lastError]);
r = await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'E2' }); ok(card('E2') && card('E2').status === 'waiting', '5b a stamp by somebody who may not send: a card', r);
r = await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'E3' }); ok(r.ok && r.byHand && !card('E3') && await seen('E3'), '5c already sent from his own e-mail: no card, no second message, in the portal', r);
console.log('6 one the CRM made');
const auto = (id, o) => inv(id, Object.assign({ createdBy: 'draw-plan' }, o)), J31 = '2027-02-01T05:59:00Z', F1 = '2027-02-01T06:00:00Z';
setup(J31, () => [auto('F1')]); r = await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'F1' });
ok(card('F1') && card('F1').status === 'waiting' && card('F1').holder.email === PM && !mails() && !(await seen('F1')), '6a Jan 31, 11:59 PM: a card for the job’s PM, hidden from the customer', card('F1') && [card('F1').status, card('F1').holder]);
W.setAt('2027-02-01T17:00:00Z'); await require(path.join(W.FNDIR, 'portal.js'))._core.releaseScheduled({}).catch(() => 0); await C.queueNewInvoices({}); if (C.autoApproveDue) await C.autoApproveDue({}); W.setAt('2027-02-04T17:00:00Z'); if (C.autoApproveDue) await C.autoApproveDue({});
ok(card('F1').status === 'waiting' && !mails() && !(await seen('F1')), '6b on Feb 1 (and 3 days on) it is still on its card and still hidden', card('F1').status);
r = await call('pm', { op: 'approve', id: 'appr_inv_F1' }); ok(r.ok && card('F1').status === 'sent' && await seen('F1'), '6c the PM’s OK sends it', r);
setup(F1, () => [auto('G1', { createdAt: '2027-02-01T06:00:00.000Z', date: '2027-02-01' }), auto('G2', { createdAt: '2027-02-01T05:59:59.000Z', date: '2027-01-31' }), inv('G3', { createdAt: '2027-02-01T06:00:00.000Z' })]);
for (const i of ['G1', 'G2', 'G3']) await call('admin', { op: 'queue', kind: 'invoice', invoiceId: i });
ok(card('G1').status === 'scheduled' && !mails() && /T15:00/.test(card('G1').releaseAt), '6d Feb 1, 12:00 AM: a new one goes by itself, at 9 AM', [card('G1').status, card('G1').releaseAt]);
ok(card('G2').status === 'waiting', '6e made at 11:59 PM the night before: a card'); ok(card('G3').status === 'waiting', '6f made by a person and never sent by one: a card');
setup('2027-02-03T16:00:00Z', () => ['H1', 'H2', 'H3'].map(i => auto(i)), { trust: {} }); for (const i of ['H1', 'H2', 'H3']) await call('admin', { op: 'queue', kind: 'invoice', invoiceId: i });
ok(cards().every(x => x.status === 'scheduled') && !mails(), '6g three on one day: none leaves in the same moment', cards().map(x => x.status));
W.setAt('2027-02-03T16:20:00Z'); fresh(); await C.releaseScheduled({}); ok(cards().filter(x => x.status === 'sent').length === 1, '6h … one per run', cards().map(x => [x.status, x.lastError]));
{ /* the daily limit of automatic messages per person (mailguard.js answers 429, nothing goes out) */
  const MG = require(path.join(W.FNDIR, '_lib/mailguard.js')), old = MG.outGuard; let stop = true; const asked = [];
  MG.outGuard = async (lk, o, x) => { asked.push(lk); return stop ? { fake: { ok: false, status: 429, headers: { get: k => k === 'x-gc-guard' ? 'limit' : null }, text: async () => '{"error":"Not sent: daily limit reached","capped":true}', json: async () => ({ error: 'Not sent: daily limit reached', capped: true }) }, why: 'daily limit reached' } : old.call(MG, lk, o, x); };
  (W.TABLES.gc_portal || []).forEach(x => { x.last_viewed_at = null; });   /* a customer who is not on the portal gets the e-mail */
  setup('2027-02-16T16:00:00Z', () => [auto('L1')]); await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'L1' }); W.setAt('2027-02-16T16:20:00Z'); fresh(); await C.releaseScheduled({}); let c = card('L1');
  ok(asked.length > 0 && c.status === 'scheduled' && c.cappedAt && c.releaseAt === '2027-02-17T15:00:00.000Z' && !c.sentAt && !c.autoFailed && !mails() && !(await seen('L1')), '6n stopped by the daily limit: not sent, no failed card, still hidden, it goes the next day at 9 AM', [asked, c.status, c.releaseAt, c.lastError, mails()]);
  W.setAt('2027-02-16T18:00:00Z'); fresh(); await C.releaseScheduled({}); ok(card('L1').status === 'scheduled', '6o … not tried again the same day'); stop = false;
  W.setAt('2027-02-17T15:20:00Z'); fresh(); await C.releaseScheduled({}); ok(card('L1').status === 'sent' && await seen('L1') && card('L1').log.filter(x => /most automatic messages/.test(x.what)).length === 1, '6p … the next day it goes, once', [card('L1').status, card('L1').lastError]); MG.outGuard = old; }
setup('2027-02-03T16:00:00Z', () => [auto('K1')], { trust: { pm: { [PM]: { mode: { invoice: { mode: 'ask', at: D1, by: S.pm.name } } } } } }); await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'K1' }); ok(card('K1').status === 'waiting', '6i a PM who chose "Ask each time" keeps getting the card', card('K1').status);
{ /* "make this invoice" cards (deposit after signing, a milestone, the final invoice): one OK, no second card; from Feb 1 by themselves */
  const D = (id, created, amt) => ({ id: 'appr_draw_draft_' + id, kind: 'draw_draft', pid: S.pid, jobName: 'Sample', title: 'Deposit invoice', channel: 'crm', to: '', html: '<p>x</p>', attachments: [], pm: { name: S.pm.name, email: PM },
    meta: { server: true, neverAuto: true, amount: amt, apply: { op: 'create_invoice', target: id, pid: S.pid, data: { invoice: inv(id, { status: 'draft', amt, createdBy: 'signature kickoff (approved card)', createdAt: created }) } } } });
  const ap = () => W.get('gc_srv_apply') || [], q = id => cards().find(x => x.id === 'appr_draw_draft_' + id);
  setup(J31, () => []); W.put('gc_srv_apply', []); await C.queueApproval(D('N1', '2027-02-01T05:59:00Z', 700)); ok(q('N1').status === 'waiting' && q('N1').holder.email === PM && !ap().length, '6j Jan 31: the deposit card waits for the PM', q('N1'));
  setup('2027-01-28T17:00:00Z', () => []); W.put('gc_srv_apply', []); await C.queueApproval(D('N1', '2027-01-28T17:00:00Z', 700)); r = await call('pm', { op: 'approve', id: 'appr_draw_draft_N1' }); ok(r.ok && ap().length === 1 && ap()[0].approvedEmail === PM, '6k his OK carries who he is: the page makes the invoice as sent by him', ap());
  setup('2027-02-01T17:00:00Z', () => []); W.put('gc_srv_apply', []); await C.queueApproval(D('N2', '2027-02-01T06:00:00Z', 700)); await C.releaseScheduled({}).catch(() => 0); ok(ap().length === 1 && ap()[0].approvedEmail === '', '6l from Feb 1 the invoice is made without a card (and then goes in its turn)', [q('N2') && q('N2').status, ap()]);
  await C.queueApproval(D('N3', '2027-02-01T06:00:00Z', null)); ok(q('N3').status === 'waiting', '6m … not when the amount is unknown', q('N3').status); }
console.log('7 no APM on an invoice card');
setup(D1, () => [auto('L1')], { job: { apm: 'Avery Apm' } }); await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'L1' });
{ const x = card('L1'), t = JSON.stringify(W.get('gc_office_tasks')); ok(x.chain.length === 1 && x.holder.email === PM && t.includes(PM) && !t.includes(APM), '7a the card and its To-Do are the PM’s', [x.chain, t.slice(0, 300)]); }
r = await call('apm', { op: 'approve', id: 'appr_inv_L1' }); ok(r.http === 403 && card('L1').status === 'waiting', '7b the APM cannot approve it', r.error);
{ const old = Object.assign({}, card('L1'), { chain: [{ role: 'apm', name: 'Avery Apm', email: APM }, { role: 'pm', name: S.pm.name, email: PM }], holder: { role: 'apm', name: 'Avery Apm', email: APM }, holderSince: D1 }), solo = Object.assign({}, old, { id: 'appr_inv_L2', pm: '', pmEmail: '', chain: [old.chain[0]] });
  W.put('gc_approval_queue', [old, solo]); r = await call('apm', { op: 'approve', id: 'appr_inv_L1' }); ok(r.http === 403, '7c … nor one made before this rule', r); fresh(); await C.trustSweep({}); const l = cards(); ok(l[0].holder.email === PM && l[0].chain.length === 1 && l[1].step === 'office', '7d the old card moves to the PM; with only an APM on it, to the office', l.map(x => [x.step, x.holder])); }
console.log('8 data-entry mode');
setup('2026-12-28T17:00:00Z', () => [inv('M1')]); W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z' }); require(path.join(W.FNDIR, '_lib/pause.js')).reset(); r = await press('pm', 'M1'); ok(r.ok && (r.held || card('M1').channel === 'portal') && !mails(), '8a held until Jan 1, and it says so', [r, card('M1') && [card('M1').status, card('M1').channel]]);
W.setAt('2027-01-01T18:00:00Z'); fresh(); await C.releaseScheduled({}); ok(card('M1').status === 'sent', '8b it goes when data-entry mode ends', [card('M1').status, card('M1').lastError]);
console.log('9 the invoice a press brings along (faults found by the testers, 12/24)');
const OLD = '2027-01-12T10:00:00Z', nowI = () => new Date(Date.now()).toISOString(), prs = o => Object.assign({ status: 'sent', sendPress: { by: S.pm.name, email: PM, at: nowI() }, updatedAt: nowI() }, o), kept = () => W.get('gc_inv_sent') || [];
const rowOf = async id => { fresh(); const x = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link }); return x.data.money.invoices.find(y => y.id === id) || null; };
const begin = (l, o) => { setup(D1, l, o); W.put('gc_inv_sent', []); W.put('gc_tombstones', {}); W.put('gc_tombstones_cleared', {}); };
begin(() => [inv('T1', { status: 'draft', amt: 100, updatedAt: OLD }), inv('T2', { status: 'draft', amt: 200, updatedAt: OLD })]);
{ const l = await Promise.all([press('pm', 'T1', { was: OLD, inv: inv('T1', prs({ amt: 111 })) }), press('office', 'T2', { was: OLD, inv: inv('T2', prs({ amt: 222 })) })]); const a = await rowOf('T1'), b = await rowOf('T2'); ok(l.every(x => x.ok) && a && a.amount === 111 && b && b.amount === 222, '9a two people send two invoices at the same moment: both show with their own amount', [l, a, b]); }
begin(() => [inv('Q2', { status: 'draft', amt: 900, dueDate: '2027-04-30', desc: 'Corrected by an admin', updatedAt: '2027-01-12T16:59:59Z' })]);
r = await press('pm', 'Q2', { was: OLD, inv: inv('Q2', prs({ desc: 'Old words' })) }); ok(!r.ok && r.changed && !cards().length && !kept().some(e => e.inv), '9b an admin changed the due date and the words meanwhile (same amount): "changed on another computer", nothing goes', r);
r = await press('pm', 'Q2', { check: true, inv: inv('Q2', { status: 'draft', desc: 'Old words', updatedAt: OLD }) }); ok(!r.ok && r.changed, '9b2 … also at the first question', r);
{ const at = '2027-01-12T09:00:00Z'; begin(() => [inv('Q3', { status: 'draft', amt: 900, createdAt: at, updatedAt: '2027-01-12T10:00:00.001Z', sentDate: '' })]); r = await press('pm', 'Q3', { was: '2027-01-12T10:00:00.000Z', inv: inv('Q3', prs({ createdAt: at })) }); } ok(r.ok, '9c only a clean-up touched it meanwhile: it goes', r);
{ begin(() => []); const j0 = W.get('projects'), nj = Object.assign({}, j0.find(p => p.id === S.pid), { id: 'PNEW9', name: 'New job' }), v = inv('NJ1', prs({ pid: 'PNEW9' })); r = await press('pm', 'NJ1', { inv: v }); const n1 = kept().filter(e => e.id === 'NJ1').length; W.put('projects', j0.concat([nj])); W.put('invs', [v]); fresh(); await C.queueNewInvoices({}); const c = card('NJ1');
  ok(!r.ok && r.retry && n1 === 1 && c && /sent|scheduled/.test(c.status) && c.byClick, '9c2 the job and the invoice were not in the cloud yet: his Send is remembered and it goes by itself once they are', [r, n1, c && [c.status, c.lastError]]);
  r = await press('apm', 'NJ2', { inv: inv('NJ2', prs({ pid: 'PNEW8' })) }); ok(!r.ok && !kept().some(e => e.id === 'NJ2'), '9c3 … not for an APM', r); W.put('projects', j0); }
{ const v = inv('Q4', prs({ amt: 950 })); begin(() => [inv('Q4', { status: 'draft', amt: 900, updatedAt: OLD })]); W.put('invs', [v]); r = await press('pm', 'Q4', { was: OLD, inv: v }); ok(r.ok, '9d his own save was faster than the second try: it goes', r); }
begin(() => [inv('P1', { status: 'draft', amt: 900, updatedAt: '2027-01-12T16:59:00Z', payments: [{ id: 'p', amt: 500, date: '2027-01-12' }], paidAmt: 500 })]);
r = await press('pm', 'P1', { was: '2027-01-12T16:59:00Z', inv: inv('P1', prs({ payments: [], paidAmt: 0 })) }); { const y = await rowOf('P1'); ok(y && y.balance === 400, '9e the payment on the saved invoice stays, whatever the press says', [r, y]); }
begin(() => []); r = await press('pm', 'P2', { was: '', inv: inv('P2', prs({ payments: [{ id: 'x', amt: 900 }], paid: true })) }); { const y = await rowOf('P2'); ok(y && y.balance === 900, '9f a press cannot make an invoice paid', [r, y]); }
begin(() => [inv('B1', { status: 'draft', amt: 900, updatedAt: OLD })]); r = await press('pm', 'B1', { was: OLD, inv: inv('B1', prs({ amt: 50, photo: 'x'.repeat(320000) })) }); ok(!r.ok && r.retry && !cards().length, '9g too big to send along, another amount than the saved one: not sent, tried again when it is saved', r);
W.put('invs', [inv('B1', prs({ amt: 50, updatedAt: '2027-01-12T17:00:03Z' }))]); r = await press('pm', 'B1', { was: OLD, inv: inv('B1', prs({ amt: 50, photo: 'x'.repeat(320000) })) }); ok(r.ok, '9g2 … saved with the same amount: it goes', r);
for (const v of [{ id: 'other', type: 'client', pid: S.pid }, [1], 'x', 5]) { begin(() => [inv('Z1', { status: 'draft', updatedAt: OLD })]); r = await press('pm', 'Z1', { inv: v }); ok(!r.ok && !cards().length, '9h an odd record is never ignored silently: ' + JSON.stringify(v).slice(0, 20), r); }
begin(() => [inv('F1', { status: 'draft', amt: 700, updatedAt: OLD })]); r = await press('pm', 'F1', { was: OLD, inv: inv('F1', prs({ amt: 950, updatedAt: '2027-03-12T17:00:00Z' })) }); { const a = await rowOf('F1'); W.setAt('2027-01-12T17:20:00Z'); W.put('invs', [inv('F1', { status: 'sent', amt: 600, updatedAt: '2027-01-12T17:15:00Z', emailedAt: 'x' })]); const b = await rowOf('F1'); ok(r.ok && a.amount === 950 && b && b.amount === 600, '9i his clock is two months ahead: an admin’s change a quarter of an hour later counts', [a, b]); }
begin(() => [inv('D1', { status: 'draft', amt: 700, updatedAt: OLD })]); { const rec = inv('D1', prs({ amt: 950 })); r = await press('pm', 'D1', { was: OLD, inv: rec }); W.put('invs', [rec]); const a = await rowOf('D1'); W.put('invs', []); W.put('gc_tombstones', { 'invs:D1': '2027-01-12T17:05:00Z' }); W.setAt('2027-01-12T17:06:00Z'); const b = await rowOf('D1'); ok(r.ok && a && !b, '9j sent, then deleted in the CRM: gone from the portal at once', [a, b]);
  W.setAt('2027-03-13T17:00:00Z'); ok(!(await rowOf('D1')), '9j2 … and two months later'); }
begin(() => [inv('D2', { status: 'draft', amt: 700, updatedAt: OLD })]); { r = await press('pm', 'D2', { was: OLD, inv: inv('D2', prs({ amt: 950 })) }); W.put('invs', [inv('OTHER', { status: 'draft' })]); const a = await rowOf('D2'); W.setAt('2027-01-12T18:30:00Z'); const b = await rowOf('D2'); ok(!a && !b, '9k taken out as a duplicate without a delete mark: not laid back in', [a, b]); }
begin(() => [inv('OTHER', { status: 'draft' })]); { const D9 = () => ({ kvListRead: C.kvListRead, kvListUpdate: C.kvListUpdate, kvRead: C.kvRead, amount: C.invAmount, todo: async (id, title, o) => { todo.push([id, title, o.note]); return true; } }), todo = [], IS = require(path.join(W.FNDIR, '_lib/invsend.js'));
  r = await press('pm', 'N1', { was: '', inv: inv('N1', prs()) }); const a = await rowOf('N1'); await IS.unsaved(D9()); const n0 = todo.length; W.setAt('2027-01-12T18:10:00Z'); W.put('invs', []); await IS.unsaved(D9()); const n1 = todo.length; W.put('invs', [inv('OTHER', { status: 'draft' })]); await IS.unsaved(D9()); await IS.unsaved(D9());
  ok(r.ok && a && n0 === 0 && n1 === 0 && todo.length === 1 && /N1/.test(todo[0][1]), '9l his computer never saved it: after an hour the office gets one To-Do; an empty list proves nothing', [n0, n1, todo]);
  begin(() => []); todo.length = 0; const rec = inv('N2', prs()); await press('pm', 'N2', { was: '', inv: rec }); W.put('invs', [rec]); W.setAt('2027-01-12T18:10:00Z'); await IS.unsaved(D9()); ok(!todo.length, '9l2 saved in time: no To-Do', todo); }
begin(() => [inv('E9', { sendPress: { by: S.pm.name, email: PM, at: nowI() } })]); r = await call('admin', { op: 'queue', kind: 'invoice', invoiceId: 'E9' }); ok(card('E9') && card('E9').status === 'waiting' && !mails(), '9m the PM’s stamp in the saved list, but the server never saw him press: a card, not a send', [r, card('E9') && card('E9').status]);
begin(() => [inv('C9', { status: 'draft', coId: 'CO1', coWait: { at: '2027-01-10T12:00:00Z', coId: 'CO1' }, updatedAt: OLD })], { cos: [{ id: 'CO1', pid: S.pid, status: 'approved', desc: 'Pantry', amt: 900 }] }); r = await press('pm', 'C9', { was: OLD, inv: inv('C9', prs({ coId: '', coWait: null, coWaitReleasedAt: nowI() })) }); ok(!r.ok && !cards().length && !(await rowOf('C9')), '9n a press without the change order on it does not end the wait for its work', r);
{ const A = require(path.join(W.ROOT, 'acctans-core.js')).send, f = Date.parse('2027-02-03T16:00:00Z'), o = x => A.goesAlone(inv('O', Object.assign({ status: 'draft', createdBy: 'draw-plan', createdAt: '2027-01-20T15:00:00Z', date: '2027-01-20' }, x)), f);
  ok(!o() && !o({ updatedAt: '2027-02-02T15:00:00Z', savedAt: '2027-02-02T15:00:00Z', date: '2027-02-02' }) && o({ createdAt: '2027-02-01T06:00:00Z' }) && o({ coWaitReleasedAt: '2027-02-02T15:00:00Z' }), '9o a draw draft from January stays with a person after Feb 1, also when somebody corrected it in February'); }
begin(() => [inv('S1', { type: 'sub', sub: 'Demo Tile LLC', status: 'unpaid', updatedAt: OLD })]); r = await press('pm', 'S1', { inv: inv('S1', prs()) }); ok(!r.ok && !cards().length && !(await rowOf('S1')), '9p the number of a sub’s bill sent as a customer invoice: refused', r);
{ const vm = require('vm'), fs = require('fs'), mark = async o => { const w = { GCAcctAns: require(path.join(W.ROOT, 'acctans-core.js')), GCSentProof: require(path.join(W.ROOT, 'sentproof-core.js')), _crm: { invoices: [inv('O1', Object.assign({ status: 'draft', createdBy: 'draw-plan', createdAt: '2027-02-02T15:00:00Z' }, o))], projects: jobs0, users: users0 }, __GC_AUTH__: { email: () => PM, isAdmin: () => false }, setTimeout, console, _supaUpsert() {} }; w.window = w; w._setInvoices = f => { w._crm.invoices = f(w._crm.invoices); };
  vm.runInNewContext(fs.readFileSync(path.join(W.ROOT, 'invsend.js'), 'utf8'), { window: w, document: {}, localStorage: { getItem: () => null, setItem() {} }, console, Date, JSON, Object, Array, String, setTimeout }); w._gcInvSend.sweep(Date.parse('2027-02-03T16:00:00Z')); return w._crm.invoices[0].status; };
  const l = [await mark(), await mark({ autoSentAt: '2027-02-02T16:00:00Z' }), await mark({ sentBy: 'Pat Pm' }), await mark({ draftBy: 'Olive Office' })]; ok(l.join() === 'sent,draft,draft,draft', '9q after Feb 1: a new one goes by itself; one that was out and that somebody put back to draft never does', l); }
{ const A = require(path.join(W.ROOT, 'acctans-core.js')).send, d = o => A.dueOn(o, '2027-01-12');
  ok(d({}) === '2027-02-11' && d({ payTerms: 'net15' }) === '2027-01-27' && d({ payTerms: 'Net 15', due: '2027-01-05' }) === '2027-01-27' && d({ payTerms: 'receipt' }) === '2027-01-12' && d({ due: '2027-01-20' }) === '2027-01-20' && d({ due: '2027-01-05', dueTyped: true }) === '2027-01-05', '9r the due date it goes out with: one still to come or typed stays; none or one already passed starts from the day it is sent, with its own terms', [d({}), d({ payTerms: 'net15' })]); }
console.log('10 deleted in the CRM, an old computer put it back in the cloud’s list');
const good = o => inv('G1', Object.assign({ amt: 950, _approvedAt: D1, _approvedBy: 'Pat', emailedAt: D1, updatedAt: D1, dueDate: '2027-02-12' }, o));
begin(() => [good()]); ok(await rowOf('G1'), '10a not deleted: shown'); W.put('gc_tombstones', { 'invoices:G1': '2027-01-13T17:00:00Z' }); ok(!(await rowOf('G1')), '10b deleted: not in the portal');
{ W.setAt('2027-03-16T15:00:00Z'); fresh(); for (const m of ['auto-ar', 'due31']) await require(path.join(W.FNDIR, '_lib/' + m + '.js')).run({ now: Date.now() }); ok(!cards().some(x => (x.meta || {}).invoiceId === 'G1'), '10c no past-due reminder', cards().map(x => x.id)); const pj = await W.handlerCall('portal-pay', { action: 'checkout', invoiceId: 'G1', method: 'card' }, { 'x-portal-token': S.link }); ok(!(pj.data && pj.data.ok), '10d no card payment', pj.data); W.setAt(D1); }
W.put('gc_tombstones_cleared', { 'invs:G1': '2027-01-14T17:00:00Z' }); ok(await rowOf('G1'), '10e brought back: in the portal again'); W.put('gc_tombstones', { 'invs:G1': '2027-01-15T17:00:00Z' }); ok(!(await rowOf('G1')), '10f deleted once more after that: gone');
W.put('invs', [good({ payments: [{ id: 'p', amt: 300, date: '2027-01-13' }] })]); { const y = await rowOf('G1'); ok(y && y.balance === 650, '10g with a payment on it: the customer keeps seeing it', y); }
W.put('gc_tombstones', {}); W.put('invs', [good()]); ok(await rowOf('G1'), '10h no delete mark (a slow or half-loaded list): nothing is taken away');

console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
