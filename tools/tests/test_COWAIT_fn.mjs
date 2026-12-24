/* COWAIT (12/24, money test step 1l): a change-order invoice was sent, waited for the work, "CO work done" was tapped, and the cloud's waiting copy came
   back at the next sync. It must stay "sent": it had become "pending", which hides it from the customer. The CRM's own merge, decisions and cardsrc.js,
   run without a browser. Made-up data only. Usage: node test_COWAIT_fn.mjs [build-dir] */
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
import { createRequire } from 'module';
const cs = fs.readFileSync(R + '/cardsrc.js', 'utf8'), cut = f => { const i = cs.indexOf('function ' + f + '('); return i < 0 ? '' : cs.slice(i, cs.indexOf('\n', i)); };
const F = new Function('const s = v => v == null ? "" : String(v).trim(); ' + cut('released') + '\n' + cut('newer') + '; return { released, newer: typeof newer === "function" ? newer : x => x };')(), HOLD = createRequire(import.meta.url)(R + '/acctans-core.js').hold;
const R3 = { id: 'R3', pid: 'RES', type: 'client', drawType: 'change_order', coId: 'CO1', amt: 1500, status: 'sent', date: '2026-12-24', updatedAt: T(-10) }, seen = m => !HOLD.why(m, { now: Date.now(), cards: [], seen: [] });
for (const [what, tap] of [['the tap has a newer time', true], ['an older page made the tap (no newer time)', false]]) {
  const P = page(); P.write('invs', [I, R3]); P.click(); P.write('invs', [I, Object.assign({}, R3, { status: 'draft', coWaitWas: 'sent', coWait: { at: T(-5), why: 'change order work not done yet' } })]);
  const cloud = Object.assign(C(P.disk.invs[1]), { updatedAt: T(tap ? -1 : 3) }); await new Promise(r => setTimeout(r, 5)); P.click();
  let out = F.released(Object.assign({}, P.disk.invs[1], { coWorkDone: { at: T(0) } })); if (tap) out = F.newer(out, T(0)); P.write('invs', [I, out]);
  let m = P.merge(P.disk.invs, [I, cloud]).find(x => x.id === 'R3'); if (tap) ok(!m.coWait && m.status === 'sent', what + ': the waiting copy does not come back', m); else ok(!!m.coWait, what + ': the waiting copy comes back', m);
  if (m.coWait) m = F.released(Object.assign({}, m)); ok(m.status === 'sent' && !m.coWait && seen(m), '… it is sent, and the customer sees it', { status: m.status, why: HOLD.why(m, { now: Date.now(), cards: [], seen: [] }) }); }
ok(F.newer({ updatedAt: T(9) }, T(0)).updatedAt > T(8), 'newer than a copy from a computer whose clock is ahead'); ok(F.released({ status: 'draft', coWait: {} }).status === 'pending' && F.released({ status: 'draft', coWait: {}, coWaitWas: 'approved' }).status === 'approved', 'a draft with no older status waits for approval; else it gets the older one');
/* the 2-second check puts a CO invoice on draft; the cloud's copy, saved at the same time as this one, is still "sent" */
{ const G = new Function('const s = v => v == null ? "" : String(v).trim(); const Object0 = Object; ' + ['newer', 'drafted', 'undone'].map(cut).join('\n') + '; return typeof drafted === "function" ? { drafted, undone } : { drafted: x => Object.assign({}, x, { coWaitWas: x.status, status: "draft", coWait: { at: new Date().toISOString() } }), undone: () => false };')();
  const P = page(), d = G.drafted(R3, T(0)), m = P.merge([d], [R3])[0]; ok(m.status === 'draft' && m.coWait, 'put on draft: the sent copy in the cloud does not take it back at the next sync', { status: m.status, coWait: !!m.coWait });
  const half = Object.assign({}, R3, { coWaitWas: 'sent', coWait: { at: T(-5) } }); ok(G.undone(half) && G.drafted(half, T(0)).status === 'draft' && G.drafted(half, T(0)).coWaitWas === 'sent', 'one that was taken back before (wait mark on it, "sent" again) goes on draft again');
  ok(!G.undone(Object.assign({}, half, { updatedAt: T(-1) })) && !G.undone(Object.assign({}, half, { status: 'paid' })) && !G.undone(d), 'a status somebody saved after the mark stays'); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
