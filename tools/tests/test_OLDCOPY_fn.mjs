// test_OLDCOPY_fn.mjs [build dir] — patch OLDCOPY (12/28, found by the checker's shuffled days without anybody closing a page, seeds 9 and 16): B writes a word on a bill. A comes back from half a minute without a signal: the word is on A's disk already, but A has
// a form open, so A's screen still shows the bill without it. A records something on ANOTHER bill: the whole list is saved from the screen, and the word B wrote was put down as "A took it off, just now" and
// went from the office and from every computer. Two computers on the page's real save code, made-up data, no browser. N=orders FROM=first seed
import path from 'path'; import { world } from './lib/savesim2.mjs';
const B0 = path.resolve(process.argv[2] || '.'), N = +process.env.N || 12, F = +process.env.FROM || 1, U0 = '2026-12-20T10:00:00.000Z'; let bad = 0, good = 0; const ok = (c, t, x) => { c ? good++ : bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x))); };
const bill = (id, amt) => ({ id, pid: 'J1', type: 'sub', sub: 'Sample Tile LLC', amt, status: 'approved', approved: true, date: '2026-12-01', recvDate: '2026-12-01', updatedAt: U0 });
async function round(seed, kind){
  const W = world(B0, seed, { raw: true }); W.cset('invs', [bill('ONE', 900), bill('TWO', 600)]); W.cset('expenses', [{ id: 'E0', pid: 'J1', desc: 'old', amount: 10, updatedAt: U0 }]); W.cset('projects', [{ id: 'J1', name: 'Sample', status: 'active', rfis: [], updatedAt: U0, savedAt: U0 }]);
  const A = W.computer('A', { build: B0, skew: 0 }), B = W.computer('B', { build: B0, skew: 0 }); await W.run(25000);
  const type = (x, id, f, v, stamp) => { x.act(); x.w._setInvoices(l => l.map(r => { if (r.id !== id) return r; const o = { ...r, [f]: v }; if (stamp !== false) o.updatedAt = new x.w.Date().toISOString(); return o; })); };
  type(A, 'TWO', 'memoA', 'typed here first'); await W.run(9000 + seed * 137 % 4000);
  if (kind === 'undo') {   /* a word typed here and taken off again here, by a form that sets no time: it is off */
    type(A, 'ONE', 'memoU', 'wrong bill', false); await W.run(1500 + seed * 311 % 9000); A.act(); A.w._setInvoices(l => l.map(r => { if (r.id !== 'ONE') return r; return { ...r, memoU: '' }; })); await W.run(60000); A.pull(); B.pull(); await W.run(20000);
    return [W.cget('invs'), A.list('invs'), B.list('invs')].every(l => { const r = l.find(r => r.id === 'ONE'); return !(r || {}).memoU; }); }
  if (kind === 'signal') { A.online(false); type(A, 'TWO', 'memoN', 'typed with no signal'); await W.run(22000 + seed * 311 % 9000); }
  type(B, 'ONE', 'memoB', 'gate code'); if (kind) A.sheet(20000); if (kind === 'signal') { await W.run(3000); A.act(); A.online(true); }
  for (let i = 0; i < 80 && !((A.diskList('invs') || []).find(r => r.id === 'ONE') || {}).memoB; i++) { if (i % 10 === 0) A.pull(); await W.run(100); }
  if (kind) await W.run(seed * 97 % 900); type(A, 'TWO', 'memo2', 'paid at the office'); await W.run(60000); A.sheet(-1); A.pull(); B.pull(); await W.run(20000);
  return [W.cget('invs'), A.list('invs'), B.list('invs')].every(l => (l.find(r => r.id === 'ONE') || {}).memoB && (l.find(r => r.id === 'TWO') || {}).memo2); }
for (const [kind, t] of [['signal', 'A was without a signal for half a minute and has a form open: the word a coworker wrote on another bill stays'], ['sheet', 'a form is open on A: the word a coworker wrote on another bill stays'], ['', 'no form open: the same'], ['undo', 'a word typed and taken off again on the same page is off']]) { const w = []; for (let s = F; s < F + N; s++) if (!await round(s, kind)) w.push(s); ok(!w.length, `${t} (${N - w.length} of ${N} orders)`, w); }
console.log(`OLDCOPY_fn: ${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
