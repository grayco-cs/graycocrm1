/* PAYMARK (12/24): a card / online payment leaves two things on its invoice: the payment row (PMT-<id>) and the "booked" mark (onlinePays). When an older copy of
   the invoice wins, both stay, and every reader takes the row itself as the proof: the customer portal owes what the CRM owes, never less.
   The CRM's own merge and decisions, the real portal functions on the offline portal world. Made-up data only.
   Usage: node test_PAYMARK_fn.mjs [page build] [server build] */
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), html = fs.readFileSync(R + '/index.html', 'utf8');
const a0 = html.indexOf('window._gcEnsureRecordIds = function'), stick = (() => { const i = html.indexOf('>', html.indexOf('<script id="gc-patch-acctstick">')) + 1; return html.slice(i, html.indexOf('</script>', i)); })(), block = (() => { const i = html.lastIndexOf('<script', a0), j = html.indexOf('</script>', a0); return html.slice(html.indexOf('>', i) + 1, j); })();
function page() {
  const on = {}, disk = {}; class Store { constructor() { this.name = 'kv'; this.transaction = { db: { name: 'grayco_crm' } }; } put(v, k) { disk[k] = JSON.parse(JSON.stringify(v)); return {}; } }
  class Storage { getItem(k) { return this['_' + k] ?? null; } setItem(k, v) { this['_' + k] = String(v); } removeItem(k) { delete this['_' + k]; } }
  const doc = { addEventListener: (e, f) => (on[e] = on[e] || []).push(f), getElementById: () => null, hidden: false, body: null };
  const w = { document: doc, addEventListener() {}, console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, clearInterval() {}, Storage, IDBObjectStore: Store, localStorage: new Storage(), Date, JSON, Math, Promise, Object, Array, String, Number, RegExp, isFinite, parseFloat, parseInt, _crm: {} };
  w.window = w; w.self = w; w.globalThis = w; const cx = vm.createContext(w);
  for (const [n, c] of [['core', fs.readFileSync(R + '/onesource-core.js', 'utf8')], ['merge', block], ['stick', stick]]) vm.runInContext(c, cx, { filename: n });
  return { w, disk, write: (k, v) => new w.IDBObjectStore().put(JSON.parse(JSON.stringify(v)), k), click: () => (on.click || []).concat(on.pointerdown || []).forEach(f => f({ isTrusted: true, target: null })), merge: (a, b) => w._gcUnionMerge('invs', JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b))), pay: (r, p) => Object.assign({}, r, w.GCOneSrc.inv.withPayment(r, p), { updatedAt: new Date().toISOString() }), got: r => w.GCOneSrc.inv.got(r), bal: r => w.GCOneSrc.inv.balance(r) };
}
let n = 0, bad = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log(c ? '  ok  ' : '  FAIL', t, c ? '' : JSON.stringify(x)); };
const T = s => new Date(Date.now() + s * 1000).toISOString(), I = { id: 'R1', type: 'client', invNum: '7001', amt: 8000, status: 'sent', updatedAt: T(-9999) }, C = v => JSON.parse(JSON.stringify(v));
const pm = (id, a, s = 0, o) => Object.assign({ id, amount: a, date: '2026-12-24', method: 'Check', at: T(s) }, o); const see = (P, r) => (r.payments || []).filter(x => x.status !== 'void').map(x => x.id).sort().join('+') + ' ' + P.got(r) + ' ' + P.bal(r) + ' ' + r.status;

import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const SR = path.resolve(process.argv[3] || R), req = createRequire(import.meta.url), W = await import(pathToFileURL(SR + '/tools/tests/custportal_world.mjs').href); W.setAt('2026-12-24T17:00:00Z'); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false });
const S = W.S, CORE = req(SR + '/netlify/functions/portal.js')._core, OS = req(R + '/onesource-core.js'), IV = OS.inv, DAY = '2026-12-24', at = m => new Date(Date.UTC(2026, 11, 24, 12, m)).toISOString();
const card = (n, a, inv = 'C1') => ({ id: 'CARD-' + n, sid: 'cs_' + n, pid: S.pid, invId: inv, invNum: inv, amount: a, method: 'card', status: 'paid', paidAt: at(n), createdAt: at(n) });
const base = (o) => Object.assign({ id: 'C1', pid: S.pid, invNum: 'C1', type: 'client', amt: 5000, status: 'sent', date: '2026-11-01', sentDate: '2026-11-01', sentAt: '2026-11-01T15:00:00Z', dueDate: '2026-12-01', due: '2026-12-01', updatedAt: at(0) }, o);
/* what bookPays does */
const book = (r, e, m) => { const n = Object.assign({}, r, { onlinePays: (r.onlinePays || []).concat([e.id]) }), g = IV.withPayment(n, { id: 'PMT-' + e.id, type: 'Payment', amount: e.amount, date: DAY, method: 'Stripe card (online)', portalPay: e.id, by: 'Customer portal', at: e.paidAt }); return Object.assign(n, g || {}, { updatedAt: at(m) }); };
const typed = (r, a, m) => Object.assign({}, r, IV.withPayment(r, { id: 'PAY-' + m, type: 'Payment', amount: a, date: DAY, method: 'Check', at: at(m) }), { updatedAt: at(m) }), stale = (r, m) => Object.assign({}, r, { status: 'overdue', updatedAt: at(m) });
/* the lists of two computers and the cloud, through the CRM's own merge */
const meet = (...copies) => { const P = page(); P.write('invs', [C(copies[0])]); let l = [C(copies[0])]; for (const c of copies.slice(1)) { l = P.merge(l, [C(c)]); P.write('invs', l); l = P.disk.invs; } return C(l.find(x => x.id === copies[0].id)); };
const portal = async (r, es) => { W.put('invs', [r]); W.put('invoices', []); W.put('gc_portal_payments', es); W.put('gc_approval_queue', []); W.TABLES.gc_portal.find(x => x.token === S.link).last_viewed_at = at(1); CORE._reset(); if (W.resetCaches) W.resetCaches(); const v = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link })).data, x = ((v.money || {}).invoices || []).find(y => y.id === r.id); return x ? { owed: x.balance, due: v.money.due, pay: v.payNow && v.payNow.invoices && v.payNow.invoices[r.id] ? v.payNow.invoices[r.id].state : '' } : { owed: null }; };
const unb = (r, es) => OS.checkAll({ projects: [{ id: S.pid, name: 'Sample' }], invs: [r], gc_portal_payments: es }, {}).flags.filter(f => f.code === 'portal_pay_unbooked').length;
const same = async (name, r, es, want) => { const p = await portal(r, es), crm = IV.balance(r), u = unb(r, es); ok(Math.abs(p.owed - want) < 0.005 && Math.abs(crm - want) < 0.005 && Math.abs(p.due - Math.max(0, want)) < 0.005 && u === 0, `${name}: the portal and the CRM both say ${want} is owed`, { portal: p, crm, 'false "not booked" lines': u, marks: r.onlinePays, rows: (r.payments || []).map(x => x.id) }); return r; };
const e1 = card(1, 500), e2 = card(2, 700), b0 = base();
console.log('1. an older copy wins');
await same('card payment, the overdue sweep of an old copy', meet(book(b0, e1, 5), stale(b0, 30)), [e1], 4500);
await same('… the other way round', meet(stale(b0, 30), book(b0, e1, 5)), [e1], 4500);
await same('two card payments, one booked on each computer', meet(book(b0, e1, 5), book(b0, e2, 6)), [e1, e2], 3800);
await same('… and then an old copy', meet(book(book(b0, e1, 5), e2, 6), stale(b0, 30)), [e1, e2], 3800);
await same('card and a typed check', meet(book(b0, e1, 5), typed(b0, 1000, 7)), [e1], 3500);
await same('card and a typed check, then an old copy', meet(typed(book(b0, e1, 5), 1000, 7), stale(b0, 30)), [e1], 3500);
{ const dep = card(3, 5000); const r = await same('a deposit paid online in full', meet(book(base({ type: 'client', drawType: 'deposit' }), dep, 5), stale(b0, 30)), [dep], 0); ok(r.status === 'paid', '… and it is marked paid', r.status); }
console.log('2. the card payment is taken off or given back by a person');
{ const bk = book(b0, e1, 5), off = Object.assign({}, bk, IV.withoutPayment(bk, 'PMT-' + e1.id, 'by a person'), { updatedAt: at(9) }); await same('taken off, then an old copy that has it', meet(off, stale(bk, 30)), [e1], 5000); const r = meet(off, stale(b0, 30)); await same('taken off, then an old copy from before it', r, [e1], 5000);
  await same('… also when that copy has no mark at all', (x => { delete x.onlinePays; return x; })(C(r)), [e1], 5000);
  const back = Object.assign({}, bk, IV.withPayment(bk, { id: 'PAY-R', type: 'Refund', amount: -500, date: DAY, at: at(9) }), { updatedAt: at(9) }); await same('given back (refund), then an old copy', meet(back, stale(b0, 30)), [e1], 5000); }
console.log('3. invoices that are damaged already');
{ const row = (x => { delete x.onlinePays; return x; })(book(b0, e1, 5)); await same('the row is there, the mark is not', row, [e1], 4500); const again = book(row, e1, 40); ok(IV.got(again) === 500 && IV.rows(again).length === 1, 'booked again by a page: still once', IV.got(again));
  const mark = Object.assign({}, b0, { onlinePays: [e1.id] }), led = [{ id: 'PMT-' + e1.id, type: 'Payment', amount: 500, date: DAY, at: e1.paidAt, portalPay: e1.id }]; const f = OS.checkAll({ projects: [{ id: S.pid, name: 'Sample' }], invs: [mark], gc_portal_payments: [e1], invoicePayments: { C1: led } }, {}).flags.filter(x => x.code === 'ledger_off'); ok(f.length === 1 && IV.missing(mark, led).length === 1, 'the mark is there, the row is not: Data check has "Put it back"', f.map(x => x.what));
  const fixed = IV.join(mark, { id: 'C1', payments: IV.missing(mark, led) }); await same('… put back with one tap', fixed, [e1], 4500); }
console.log('4. really not booked yet'); { const p = await portal(b0, [e1]); ok(p.owed === 4500 && unb(b0, [e1]) === 1, 'just paid, no page has booked it: the customer sees it at once, Data check has the line', { p, u: unb(b0, [e1]) }); }
console.log('5. the minutes of the release: a page with this version, a server that only knows the mark'); for (const [n, r, l] of [['one card payment', meet(book(b0, e1, 5), stale(b0, 30)), [e1]], ['two', meet(book(b0, e1, 5), book(b0, e2, 6)), [e1, e2]]]) ok(l.every(e => (r.onlinePays || []).includes(e.id)), n + ': the mark is kept with the row', r.onlinePays);
{ const P = page(); P.write('invs', [C(b0)]); P.click(); P.write('invs', [book(b0, e1, 5)]); await new Promise(r => setTimeout(r, 3)); const two = book(P.disk.invs[0], e2, 6); const cloud = [C(two)]; const m = P.merge(P.disk.invs, cloud)[0]; ok(['CARD-1', 'CARD-2'].every(x => (m.onlinePays || []).includes(x)), 'a mark somebody saved with a click never pushes out a later one', m.onlinePays); await same('… and the money', m, [e1, e2], 3800); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
