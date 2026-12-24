// test_INVHOLD_fn.mjs — an invoice waiting for its approval is not shown to the customer until a person approves it, through
// February 1, 2027 (owner 12/24: "2 until Feb 1, yes"). Made-up jobs only; the real portal functions on the offline portal world.
//   1 the customer opens the portal: no waiting invoice in the list, the amount due, the PDF or the pay button; no reminder, no statement
//   2 an invoice already sent, with a payment on it, or already seen by the customer stays where it is; so does an ordinary one
//   3 the staff list says which ones are not shown; approved → it shows; a staff preview does not count as the customer seeing it
//   4 February 1 is the last day (Memphis time), February 2 shows it by itself
// Usage: node tools/tests/test_INVHOLD_fn.mjs
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
W.setAt('2026-12-23T17:00:00Z'); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false });
const S = W.S, C = require(path.join(W.FNDIR, 'portal.js'))._core, AGO = m => new Date(Date.now() - m * 60000).toISOString(), DAY = 1440;
const inv = (id, pid, amt, o) => Object.assign({ id, pid, invNum: id, type: 'client', amt, status: 'sent', createdAt: AGO(3 * DAY), date: AGO(3 * DAY).slice(0, 10), dueDate: AGO(-20 * DAY).slice(0, 10), client: 'Sample Customer' }, o);
const invs = [inv('OLD1', S.pid, 1000, { createdAt: AGO(12 * DAY) }), inv('WAIT1', S.pid, 5000), inv('PART1', S.pid, 700, { status: 'partial', payments: [{ id: 'p1', amount: 100, date: AGO(DAY).slice(0, 10) }] }),
  inv('SENT1', S.pid, 300, { sentAt: AGO(DAY) }), inv('PEND1', S.pid, 2000, { status: 'pending' }), inv('NEW1', S.pid, 900, { createdAt: AGO(5) }), inv('HIST1', S.pid, 50, { importedHistory: true }),
  inv('SEEN1', S.other, 4000), inv('LATE1', S.pid, 610, { createdAt: AGO(30 * DAY), date: AGO(50 * DAY).slice(0, 10), dueDate: AGO(20 * DAY).slice(0, 10) })];
W.put('invs', invs); W.put('invoices', []);
const card = (id, st, o) => Object.assign({ id: 'appr_inv_' + id, kind: 'invoice', pid: S.pid, status: st, createdAt: AGO(DAY), meta: { invoiceId: id } }, o);
const setCards = l => W.put('gc_approval_queue', l);
setCards([card('WAIT1', 'waiting'), card('PART1', 'waiting'), card('SENT1', 'waiting'), card('SEEN1', 'waiting', { pid: S.other }), card('LATE1', 'waiting')]);
W.TABLES.gc_portal.find(r => r.token === S.otherLink).last_viewed_at = AGO(DAY);   /* that customer opened the portal after the invoice was made */
W.TABLES.gc_portal.find(r => r.token === S.link).last_viewed_at = AGO(40 * DAY);
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); };
const look = async (link, extra) => { fresh(); const r = await W.handlerCall('portal', Object.assign({ action: 'view' }, extra), { 'x-portal-token': link }); return r.data; };
const ids = v => v.money.invoices.map(x => x.id).sort();
const staffList = async () => { fresh(); return (await W.handlerCall('portal', { action: 'approval', op: 'list' }, { authorization: 'Bearer good-admin' })).data; };

console.log('1 the customer opens the portal');
let v = await look(S.link), L = ids(v), dueAll = v.money.due;
ok(!L.includes('WAIT1') && !L.includes('PEND1') && !L.includes('NEW1') && !L.includes('LATE1'), '1a the waiting, the pending and the just-made invoice are not listed', L);
ok(['OLD1', 'PART1', 'SENT1', 'HIST1'].every(x => L.includes(x)), '1b sent, part-paid, history and ordinary ones are still there', L);
{ const sum = v.money.invoices.reduce((t, x) => t + x.balance, 0); ok(Math.abs(dueAll - sum) < 0.01 && !JSON.stringify(v).includes('WAIT1'), '1c the amount due counts only what is shown; the waiting one is nowhere in what is sent', { dueAll, sum }); }
{ fresh(); const r = await W.handlerCall('portal', { action: 'invoice', id: 'WAIT1' }, { 'x-portal-token': S.link }); ok(r.data.ok !== true && !r.data.html, '1d its PDF cannot be opened from the portal', r.data.error); }
{ fresh(); const PP = require(path.join(W.FNDIR, '_lib/portalpay.js')), i = await C.buildView(await C.crmData(true), (await C.crmData(true)).projects.find(p => p.id === S.pid), { noGateQueue: true }); ok(!i.money.invoices.some(x => x.id === 'WAIT1'), '1e the online payment page has no such invoice', Object.keys(PP).length); }
{ fresh(); const r = await require(path.join(W.FNDIR, '_lib/offfeat.js')).statement({ pid: S.pid }, { email: 'admin.sample@grayco-cs.com' }), t = JSON.stringify(r); ok(!/WAIT1|PEND1/.test(t) && /OLD1/.test(t), '1f the customer statement leaves it out'); }
{ fresh(); const r = await require(path.join(W.FNDIR, '_lib/offfeat.js')).remind({ invoiceId: 'LATE1' }, { email: 'admin.sample@grayco-cs.com' }), t = JSON.stringify(r); ok(/not shown to the customer/i.test(t) && !W.get('gc_approval_queue').some(x => /arrem/.test(x.id) && x.meta.invoiceId === 'LATE1'), '1g no payment reminder for an invoice nobody approved', t.slice(0, 200)); }
console.log('2 what the customer already has stays');
v = await look(S.otherLink); ok(ids(v).includes('SEEN1'), '2a an invoice the customer already saw is never taken away', ids(v));
console.log('3 the staff side');
let sl = await staffList(); ok(sl.ok && Array.isArray(sl.invSeen) && sl.invSeen.includes('SEEN1') && !sl.invSeen.includes('WAIT1'), '3a the approvals list tells the CRM what the customer already saw', sl.invSeen);
const H = (() => { try { return require(path.join(W.ROOT, 'acctans-core.js')); } catch (e) { return null; } })();
if (H) { const why = id => H.hold.why(invs.find(x => x.id === id), { cards: sl.items, seen: sl.invSeen }); ok(why('WAIT1') && why('PEND1') && why('NEW1') && !why('OLD1') && !why('PART1') && !why('SENT1') && !why('SEEN1') && !why('HIST1'), '3b the CRM page gives the same answer as the portal'); } else ok(false, '3b the shared rule file is there');
await look(S.link, { preview: true }); sl = await staffList(); ok(sl.invSeen && !sl.invSeen.includes('WAIT1'), '3c a staff preview shows it to nobody');
setCards([card('WAIT1', 'sent', { sentAt: AGO(1) }), card('LATE1', 'rejected')]);
v = await look(S.link); L = ids(v); ok(L.includes('WAIT1') && !L.includes('LATE1') && v.money.due > dueAll + 4999, '3d ✅ Approve & send → it is there and counted; a refused one stays out', L);
setCards([card('OLD1', 'waiting'), card('LATE1', 'waiting')]); v = await look(S.link); ok(ids(v).includes('OLD1'), '3e a card made later does not hide an invoice this customer already opened', ids(v));
console.log('4 the last day');
setCards([card('WAIT1', 'sent'), card('LATE1', 'waiting')]);
W.setAt('2027-02-02T05:30:00Z'); v = await look(S.link); ok(!ids(v).includes('LATE1') && !ids(v).includes('PEND1'), '4a February 1, 11:30 PM in Memphis: still waiting', ids(v));
W.setAt('2027-02-04T18:00:00Z'); v = await look(S.link); L = ids(v); ok(!L.includes('LATE1') && !L.includes('PEND1'), '4b February 4: a card that is still waiting keeps its invoice hidden until a person decides (owner 12/24)', L);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
