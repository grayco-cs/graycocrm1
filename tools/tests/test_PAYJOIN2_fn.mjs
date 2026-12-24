/* PAYJOIN: the CRM's own merge and decisions layer (cut from index.html), run without a browser: a payment typed by one person never
   pushes out another's. Made-up data only. Usage: node test_PAYJOIN2_fn.mjs [build-dir] */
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
// a page that runs the old version (r316) and one with the fix share the cloud's decisions
const A = page(), B = page(); for (const x of [A, B]) x.write('invs', [I]);
A.click(); A.write('invs', [A.pay(I, pm('P1', 1000))]); B.click(); B.write('invs', [B.pay(I, pm('P2', 500, 1))]);
let cloud = A.merge(A.disk.invs, []); cloud = B.merge(B.disk.invs, cloud); A.write('invs', A.merge(cloud, A.disk.invs)); ok(see(A, A.disk.invs[0]) === 'P1+P2 1500 6500 partial' && see(B, cloud[0]) === 'P1+P2 1500 6500 partial', 'two people, same invoice', [see(A, A.disk.invs[0]), see(B, cloud[0])]);
const D = A.w._gcDecisions.all(); ok(D.invpay && D.invpay.R1.P1 && !D.invpay.R1.P1.del, 'the fact "P1 added" is kept', Object.keys(D)); ok(D.invs.R1.payments.v.length === 2, 'the entry old pages read holds both', D.invs.R1.payments.v.map(x => x.id));
// taken off by a person: an old copy cannot bring it back
A.click(); const cut = Object.assign({}, A.disk.invs[0], A.w.GCOneSrc.inv.withoutPayment(A.disk.invs[0], 'P1', 'typed twice'), { updatedAt: T(5) }); A.write('invs', [cut]);
const old = Object.assign(C(cloud[0]), { updatedAt: T(500) }); ok(see(A, A.merge(A.disk.invs, [old])[0]) === 'P2 500 7500 partial', 'taken off stays off (old copy, newer stamp)', see(A, A.merge(A.disk.invs, [old])[0])); A.write('invs', [old]); ok(see(A, A.disk.invs[0]) === 'P2 500 7500 partial', '… and when an old list is written on this computer', see(A, A.disk.invs[0]));
ok(A.w._gcDecisions.all().invs.R1.payments.v.length === 1, 'the old-page entry follows'); 
// the screen had not caught up: its list lacks the card payment
const S = page(); S.write('invs', [I]); const card = S.pay(I, pm('CARD', 500)); S.write('invs', [card]); S.click(); S.write('invs', [Object.assign({}, I, { notes: 'call them', updatedAt: T(9) })]); ok(see(S, S.disk.invs[0]) === 'CARD 500 7500 partial' && S.disk.invs[0].notes === 'call them', 'a note saved from a screen that did not know the card payment', S.disk.invs[0]);
ok(!(S.w._gcDecisions.all().invpay || {}).R1 || !Object.values(S.w._gcDecisions.all().invpay.R1).some(x => x.del), 'no "taken off" is invented');
// one person alone: the page's own sent/overdue sweep read the list just before a payment was saved and wrote it just after, with a newer stamp (typed with a click, and booked by the page itself)
for (const who of ['typed', 'booked by the page']) { const L = page(); L.write('invs', [I]); const read = C(L.disk.invs); if (who === 'typed') L.click(); L.write('invs', [L.pay(I, pm('P1', 1500))]); read[0].status = 'overdue'; read[0].updatedAt = T(1); L.write('invs', read); ok(see(L, L.disk.invs[0]) === 'P1 1500 6500 partial', 'alone, the sweep in the same second: ' + who, see(L, L.disk.invs[0])); }
// a payment typed on a page that still runs the old version: only its own whole list (in the shared decisions) has it, and a newer list of this version is already there
{ const N = page(), at0 = T(-60), old = JSON.stringify({ d: { invs: { R1: { payments: { at: at0, by: 'someone', src: 'person', v: [pm('P1', 1000, -90), pm('OLDPAGE', 700, -60)] } } } }, dirty: false }); N.write('invs', [I]); N.click(); N.write('invs', [N.pay(I, pm('P1', 1000, -90))]);
  if (!N.w._gcDecisions.merge) ok(false, 'typed on an old page: put back by a page with this version'); else { N.w._gcDecisions.merge(JSON.parse(old).d); const r = N.merge(N.disk.invs, []); ok(see(N, r[0]) === 'OLDPAGE+P1 1700 6300 partial', 'typed on an old page: put back by a page with this version', see(N, r[0]));
    N.write('invs', r); N.click(); N.write('invs', [Object.assign({}, N.disk.invs[0], N.w.GCOneSrc.inv.withoutPayment(N.disk.invs[0], 'OLDPAGE', 'twice'), { updatedAt: T(5) })]); N.w._gcDecisions.merge(JSON.parse(old).d); ok(see(N, N.merge(N.disk.invs, [])[0]) === 'P1 1000 7000 partial', '… and taken off by a person it stays off', see(N, N.merge(N.disk.invs, [])[0])); } }
// marked paid by hand later; then a late payment row
const M = page(); M.write('invs', [I]); M.click(); M.write('invs', [M.pay(I, pm('P1', 1000))]); await new Promise(r => setTimeout(r, 5)); M.click(); M.write('invs', [Object.assign({}, M.disk.invs[0], { status: 'paid', paid: true, paidDate: '2026-12-24', updatedAt: T(3) })]); ok(M.bal(M.merge(M.disk.invs, [Object.assign(M.pay(I, pm('P3', 200)), { updatedAt: T(50) })])[0]) === 0, 'marked paid by a person stays paid', M.merge(M.disk.invs, [Object.assign(M.pay(I, pm('P3', 200)), { updatedAt: T(50) })])[0]);
// overdue decided elsewhere later does not hide a part payment
const O = page(); O.write('invs', [I]); O.click(); O.write('invs', [O.pay(I, pm('P1', 1000))]); O.w._gcDecide('invs', 'R1', { status: 'overdue' }, { at: T(60) }); ok(see(O, O.merge(O.disk.invs, [I])[0]) === 'P1 1000 7000 partial', 'overdue later: still partly paid', see(O, O.merge(O.disk.invs, [I])[0]));
// a voided invoice
const V = page(); V.write('invs', [I]); V.click(); V.write('invs', [V.pay(I, pm('P1', 1000))]); await new Promise(r => setTimeout(r, 5)); V.click(); V.write('invs', [Object.assign({}, V.disk.invs[0], { status: 'void', updatedAt: T(3) })]); ok(V.merge(V.disk.invs, [Object.assign(C(I), { updatedAt: T(90) })])[0].status === 'void', 'void stays void');
ok(fs.readFileSync(R + '/tools/acctstick_tail.js', 'utf8').trim() === stick.trim(), 'tools/acctstick_tail.js is the block, word for word');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
