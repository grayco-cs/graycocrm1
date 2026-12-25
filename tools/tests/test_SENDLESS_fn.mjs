// test_SENDLESS_fn.mjs [index.html] — patch SENDLESS, in node (vm), MADE-UP records only (owner 12/24: "27mb at once shouldn't happen").
// Two pages open at once: neither may take out what the other just saved, and a click never marks a whole big list as changed.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const html = fs.readFileSync(path.resolve(process.argv[2] || 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const block = id => { const i = html.indexOf('<script id="' + id + '">'); return html.slice(html.indexOf('>', i) + 1, html.indexOf('</script>', i)); };
const J = JSON.stringify, C = x => JSON.parse(J(x)), T = s => new Date(Date.parse('2026-12-25T04:00:00Z') + s * 1000).toISOString();
function page(){ const w = {}; w.localStorage = { getItem: () => null }; w.IDBObjectStore = function(){}; w.IDBObjectStore.prototype.put = function(){}; w.indexedDB = { open: () => ({}) };
  vm.runInContext(block('gc-patch-job3'), vm.createContext({ window: w, console, JSON, Date, Object, Array, String, Math, isNaN })); return w._gcJob3; }
const up = (j3, list, cloud) => { const b = { key: 'projects', value: C(list) }; j3.wire(b, C(cloud), 'projects'); return b.value; };
const start = [{ id: 'A', name: 'Sample Kitchen', status: 'bidding', updatedAt: T(0), notesList: [{ id: 'n1', t: 'one' }] }];
const open = l => { const p = page(); p.seen(C(l)); p.disk(C(l)); return p; };

{ /* 1. page B's save has an OLDER clock time than what page A last sent; B's new field and note must stay in the cloud */
  const a = open(start), aList = [Object.assign(C(start[0]), { pct: 10, updatedAt: T(7) })];
  a.sent([{ key: 'projects', value: C(aList) }], 'projects');
  const cloud = [Object.assign(C(aList[0]), { estValue: 9000, notesList: [{ id: 'n1', t: 'one' }, { id: 'n2', t: 'from B' }], updatedAt: T(5) })];
  const mine = [Object.assign(C(aList[0]), { pct: 20, updatedAt: T(9) })];
  const o = up(a, mine, cloud)[0];
  ok(o.estValue === 9000, "a field another page just added stays, also when its clock time is a little older", o);
  ok(o.notesList.length === 2, "a note another page just added stays", o.notesList); ok(o.pct === 20, 'my own change goes up'); }
{ /* 2. same stamp, but this page's copy never got the field: "not received yet" is not "deleted" */
  const p = open(start), cloud = [Object.assign(C(start[0]), { estValue: 9000, updatedAt: T(5) })];
  p.seen(C(cloud)); const half = [Object.assign(C(start[0]), { updatedAt: T(5) })]; p.disk(C(half));
  const later = [Object.assign(C(half[0]), { pct: 30, updatedAt: T(8) })], c2 = [Object.assign(C(cloud[0]), { client: 'Sample', updatedAt: T(6) })];
  const o = up(p, later, c2)[0]; ok(o.estValue === 9000 && o.client === 'Sample' && o.pct === 30, 'a field this page has not received yet is not deleted', o); }
{ /* 3. the same stamp here and in the cloud, the cloud has more */
  const p = open(start), c = [Object.assign(C(start[0]), { estValue: 9000, updatedAt: T(8) })], o = up(p, [Object.assign(C(start[0]), { updatedAt: T(8) })], c)[0];
  ok(o.estValue === 9000, 'same time stamp, the cloud has more: it stays', o); }
{ /* 4. real deletes still work: a field and a note taken off here */
  const s2 = [Object.assign(C(start[0]), { estValue: 5000 })], p = open(s2), r = C(s2[0]); delete r.estValue; r.notesList = []; r.updatedAt = T(9);
  const o = up(p, [r], [Object.assign(C(s2[0]), { client: 'New', updatedAt: T(4) })])[0];
  ok(o.estValue === undefined && o.notesList.length === 0 && o.client === 'New', 'what a person takes off here stays off', o); }
{ /* 5. a copy with an OLDER stamp and older values never turns a value back */
  const p = open(start), sent = [Object.assign(C(start[0]), { status: 'active', updatedAt: T(20) })]; p.sent([{ key: 'projects', value: C(sent) }], 'projects');
  const o = up(p, sent, [Object.assign(C(start[0]), { updatedAt: T(1) })])[0]; ok(o.status === 'active', 'an old copy in the cloud never turns a value back', o); }
{ /* 6. two pages with automatic fill-ins, taking turns: it settles, and nothing is lost */
  const P = [open(start), open(start)], L = [C(start), C(start)]; let cloud = C(start), sends = 0;
  L[0] = [Object.assign(L[0][0], { estValue: 100, updatedAt: T(7) })]; L[1] = [Object.assign(L[1][0], { jobYear: 2026, updatedAt: T(5) })];
  for (let k = 0; k < 12; k++) { const i = k % 2, o = up(P[i], L[i], cloud); if (J(o) !== J(cloud)) { sends++; cloud = C(o); P[i].sent([{ key: 'projects', value: C(o) }], 'projects', {}); L[i] = C(o); }
    const q = 1 - i; P[q].seen(C(cloud)); if (k > 0 && Date.parse(cloud[0].updatedAt) >= Date.parse(L[q][0].updatedAt)) { L[q] = C(cloud); P[q].disk(C(L[q])); } }
  ok(cloud[0].estValue === 100 && cloud[0].jobYear === 2026 && sends <= 3, 'two pages filling in at once settle after ' + sends + ' sends with both changes kept', { sends, cloud }); }

{ /* 7. seen 12/24 in the measurement: a page sends a copy OLDER than the one it already received (nobody else saved since) */
  const p = open(start), full = [Object.assign(C(start[0]), { estValue: 9000, status: 'active', notesList: [{ id: 'n1', t: 'one' }, { id: 'n2', t: 'two' }], updatedAt: T(9) })];
  p.seen(C(full)); p.disk(C(full)); let o = up(p, [Object.assign(C(start[0]), { jobYear: 2026, updatedAt: T(2) })], full)[0];
  ok(o.estValue === 9000 && o.status === 'active' && o.notesList.length === 2, 'an older copy sent late takes nothing out', o); ok(o.jobYear === 2026, 'what only it has is still added', o);
  o = up(p, C(start), full); ok(J(o) === J(full), 'an older copy with nothing new: the list goes back word for word (so nothing is sent)', o); }
{ /* 8. an automatic step takes that older copy and stamps it "now" */
  const p = open(start), full = [Object.assign(C(start[0]), { estValue: 9000, status: 'active', updatedAt: T(9) })];
  p.seen(C(full)); p.disk(C(full)); const o = up(p, [Object.assign(C(start[0]), { jobYear: 2026, updatedAt: T(12) })], full)[0];
  ok(o.estValue === 9000 && o.status === 'active' && o.jobYear === 2026, 'an old copy stamped "now" by an automatic step takes nothing out', o); }
{ /* 9. but a person's own change right after receiving stays, also back to the old value or emptied */
  const p = open(start), full = [Object.assign(C(start[0]), { estValue: 9000, status: 'active', updatedAt: T(9) })]; p.seen(C(full)); p.disk(C(full));
  const now = new Date(Date.now() + 1000).toISOString(), r = Object.assign(C(full[0]), { status: 'bidding', updatedAt: now, _fe: { status: { at: now, v: 'bidding' }, estValue: { at: now } } }); delete r.estValue;
  const o = up(p, [r], full)[0]; ok(o.status === 'bidding' && o.estValue === undefined, "a person's own change back stays", o); }

{ /* 10. a coworker deleted a note and emptied a field; an old copy that still has them does not bring them back, a note only it has does come in */
  const s2 = [Object.assign(C(start[0]), { estValue: 5000, notesList: [{ id: 'n1', t: 'one' }, { id: 'n2', t: 'two' }] })], p = open(s2), less = [Object.assign(C(s2[0]), { notesList: [{ id: 'n1', t: 'one' }], updatedAt: T(9) })]; delete less[0].estValue;
  p.seen(C(less)); p.disk(C(less)); let o = up(p, s2, less); ok(J(o) === J(less), 'an old copy never brings back what a coworker deleted', o);
  const mine = C(s2); mine[0].notesList.push({ id: 'n9', t: 'written with no signal' }); mine[0].updatedAt = T(5); o = up(p, mine, less)[0];
  ok(o.notesList.map(x => x.id).join() === 'n1,n9' && o.estValue === undefined, 'a note written here before the newer copy came in is still added', o);
  mine[0].updatedAt = T(12); o = up(p, mine, less)[0]; ok(o.notesList.map(x => x.id).join() === 'n1,n9' && o.estValue === undefined, 'the same with a newer stamp', o); }

{ /* 11. the same automatic note made by two people's pages: the one in the cloud stays, on every page; so nothing is sent back and forth */
  const note = (by, n) => ({ estValue: 100, estimateFrom: { file: 'Sample estimate', estId: 'E1', amount: 100, at: T(n), by }, contractLog: [{ id: 'c' + n, at: T(n), by, how: 'estimate', src: { estId: 'E1', amount: 100, signedAt: T(n) } }],
    _fe: { estValue: { v: 100, at: T(n), by, was: [] }, estimateFrom: { v: { file: 'Sample estimate', estId: 'E1', amount: 100, at: T(n), by }, at: T(n), by, was: [] } }, gcTouch: { at: T(3), by: 'Office', who: { a: T(3), b: T(2) } }, updatedBy: by, updatedAt: T(n) });
  const c = [Object.assign(C(start[0]), note('Office', 5))], g = page(); if (!g.settle) ok(false, 'the same automatic note from two pages: no rule yet');
  else { for (const n of [3, 5, 9]) { const m = [Object.assign(C(start[0]), note('Pat Pm', n), { gcTouch: { at: T(3), by: 'Office', who: { b: T(2), a: T(3) } } })], b = { key: 'projects', value: m }; g.settle(b, C(c), 'projects'); ok(J(b.value) === J(c), 'the same automatic note from two pages (mine ' + (n - 5) + ' s): the cloud keeps its own, word for word', b.value); }
    let m = [Object.assign(C(start[0]), note('Pat Pm', 9))]; m[0].estValue = 250; m[0].estimateFrom.amount = 250; m[0]._fe.estValue.v = 250; let b = { key: 'projects', value: m }; g.settle(b, C(c), 'projects'); ok(b.value[0].estValue === 250 && b.value[0].estimateFrom.amount === 250, 'another amount is a real change and goes up', b.value);
    m = [Object.assign(C(c[0]), { notesList: [{ id: 'n1', t: 'one' }, { id: 'x', t: 'called', by: 'Pat', at: T(9) }], updatedAt: T(9) })]; b = { key: 'projects', value: m }; g.settle(b, C([Object.assign(C(c[0]), { notesList: [{ id: 'n1', t: 'one' }, { id: 'y', t: 'called', by: 'Office', at: T(8) }] })]), 'projects'); ok(b.value[0].notesList[1].id === 'x', 'two people\'s own notes with the same words are not touched by this rule'); } }

{ /* 12. the contract log: the same event logged by two pages (each had seen another status) is one line; a new event is added; no line is ever lost */
  const g = page(), e = (id, by, n, amt, st) => ({ id, at: T(n), by, how: 'estimate', src: { estId: 'E1', amount: amt, signedAt: T(n) }, was: { contract: 0, status: st }, now: { estValue: amt } });
  const c = [Object.assign(C(start[0]), { contractLog: [e('c1', 'Office', 5, 100, 'bidding')], _fe: { contractLog: { v: [e('c1', 'Office', 5, 100, 'bidding')], at: T(5), by: 'office' } } })];
  const go = log => { const b = { key: 'projects', value: [Object.assign(C(c[0]), { contractLog: log, _fe: { contractLog: { v: log, at: T(8), by: 'pat' } }, updatedAt: T(9) })] }; if (g.settle) g.settle(b, C(c), 'projects'); return b.value; };
  ok(J(go([e('c2', 'Pat', 7, 100, 'estimating')])) === J(c), 'the same event logged twice: the cloud\'s line, nothing to send');
  ok(J(go([e('c1', 'Office', 5, 100, 'bidding'), e('c2', 'Pat', 7, 100, 'estimating')])) === J(c), 'both lines side by side: one line, nothing to send');
  ok(go([e('c3', 'Pat', 7, 250, 'estimating')])[0].contractLog.map(x => x.id).join() === 'c1,c3', 'another amount: both lines stay'); ok(go([e('c4', 'Pat', 7 + 3600, 100, 'bidding')])[0].contractLog.map(x => x.id).join() === 'c1,c4', 'the same amount an hour later is its own line'); }

{ /* 13. seen 12/25: a half copy (its edit note says 9000, the field itself is missing) is not a deletion, older or newer than the common copy */
  for (const n of [4, 12]) { const p = open(start), full = [Object.assign(C(start[0]), { estValue: 9000, estimateFrom: { estId: 'E1' }, _fe: { estValue: { v: 9000, at: T(5) } }, updatedAt: T(9) })]; p.seen(C(full)); p.disk(C(full));
    const half = [Object.assign(C(full[0]), { _fe: { estValue: { v: 9000, at: T(6) }, estimateFrom: { v: { estId: 'E1' }, at: T(6) } }, updatedAt: T(n) })]; delete half[0].estValue; delete half[0].estimateFrom;
    const o = up(p, half, full)[0]; ok(o.estValue === 9000 && !!o.estimateFrom, 'a half copy never empties a field (' + (n < 9 ? 'older' : 'newer') + ' stamp)', o); } }

{ /* 14. a person switches something on, then off again (no edit note on that field): off stays off. Also when a coworker switched it on. */
  let p = open([Object.assign(C(start[0]), { flag: false })]); const row = (f, n, x) => [Object.assign(C(start[0]), { flag: f, updatedAt: T(n) }, x || {})];
  p.seen(C(row(false, 3, { client: 'Sample' }))); p.disk(C(row(false, 3, { client: 'Sample' })));   /* a coworker's other change came in meanwhile */
  p._touch && p._touch(); let on = row(true, 10, { client: 'Sample' }), o = up(p, on, row(false, 3, { client: 'Sample' })); ok(o[0].flag === true, 'switched on'); p.sent([{ key: 'projects', value: C(o) }], 'projects', {});
  o = up(p, row(false, 15, { client: 'Sample' }), on); ok(o[0].flag === false, 'on, then off again within a minute: off', o);
  p = open(row(false, 0)); p.seen(C(row(true, 9))); p.disk(C(row(true, 9))); p._touch && p._touch(); o = up(p, row(false, 15), row(true, 9)); ok(o[0].flag === false, 'a coworker switched it on, I switch it off: off', o);
  p = open(row(false, 0)); p.seen(C(row(true, 9))); p.disk(C(row(true, 9))); o = up(p, row(false, 15), row(true, 9)); ok(o[0].flag === true, 'nobody touched this page since: its old copy does not switch it back', o); }

/* ── the big list (over 2,000 rows) on this computer: only what changed is marked changed ── */
{ const i = html.indexOf('/* patch RTSTAMP: for a big list'), a = html.indexOf('var _wkLast', i), b = html.indexOf('function _oneWrite(', a);
  const mk = () => { const w = { __GC_IS_ACTIVE__: true }, out = {}; const cx = vm.createContext({ window: w, WeakSet, Map, JSON, Date, Array, Object, String, Math, out });
    vm.runInContext('var CORE = { projectDocs: 1 }; function _oneWrite(k, v){ out.v = v; return v; }\n' + html.slice(a, b) + '\nout.write = writeKV; out.seed = typeof _wkSeed === "function" ? _wkSeed : function(){};', cx); return out; };
  const docs = () => Array.from({ length: 2500 }, (_, n) => ({ id: 'D' + n, name: 'Plan ' + n, updatedAt: T(0), savedAt: T(0) })), changed = l => l.filter(d => d.updatedAt !== T(0)).length;
  let o = mk(); o.seed('projectDocs', docs()); let l = docs(); l[3].name = 'Plan 3 new'; l.push({ id: 'NEW', name: 'Added' }); o.write('projectDocs', l);
  ok(changed(l) === 2, 'one document renamed + one added while clicking: 2 marked, not all', changed(l));
  ok(l[2500].savedAt && l[2500].updatedAt, 'the added one has its time');
  o.write('projectDocs', l = C(l).map(d => d)); const n0 = l.filter(d => Date.now() - Date.parse(d.updatedAt) < 1e6).length;
  let l2 = C(l); const keep = J(l2); o.write('projectDocs', l2); ok(J(l2) === keep, 'the same list written again: nothing marked', n0);
  l2 = C(l2); delete l2[9].name; o.write('projectDocs', l2); ok(l2[9].updatedAt !== T(0), 'a field taken off marks that one');
  o = mk(); l = docs(); o.write('projectDocs', l); ok(changed(l) === 0, 'the first write after opening (nothing to compare with) marks nothing that already has a time', changed(l)); }
{ /* 20. on, then off again, with the database that keeps the words of a record in ITS own order (length, then letters). A person's undo stays. (review of r355) */
  const jb = v => Array.isArray(v) ? v.map(jb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => [k, jb(v[k])])) : v, wait = ms => new Promise(r => setTimeout(r, ms));
  const s0 = [{ id: 'A', name: 'Sample Kitchen', status: 'active', hot: false, updatedAt: T(0), notesList: [{ id: 'n1', text: 'one', at: 'x' }], punch: [{ id: 'p1', text: 'paint', done: false }] }], row = (o, n, x) => [Object.assign(C(o[0]), { updatedAt: T(n) }, x)];
  const note = { notesList: [{ id: 'n1', text: 'one', at: 'x' }, { id: 'n2', text: 'mine', at: 'y', by: 'Pat' }] };
  const save = (p, db, l) => { const b = { key: 'projects', value: C(l) }, cl = C(db.v); p.disk(C(l)); const m = p.wire(b, cl, 'projects'); p.settle(b, cl, 'projects'); db.v = jb(C(b.value)); p.sent([b], 'projects', m); return db.v[0]; };
  for (const back of [false, true]) { const how = back ? ' (the list is read back after each save)' : '', go = async (first, on, off) => { const db = { v: jb(s0) }, p = open(C(db.v)); p._touch(); await wait(3); let l = s0; for (const x of [first, on, off]) { l = row(l, Date.now() % 1e4 + 1, x); save(p, db, l); if (back) { p.seen(C(db.v)); p.disk(C(l)); } } return db.v[0]; };
    let o = await go(note, { punch: [{ id: 'p1', text: 'paint', done: true }] }, { punch: [{ id: 'p1', text: 'paint', done: false }] }); ok(o.punch[0].done === false && o.notesList.length === 2, 'a punch item ticked, then unticked: stays unticked' + how, o.punch);
    o = await go(note, { hot: true }, { hot: false }); ok(o.hot === false, 'a switch on, then off: stays off' + how, o.hot);
    o = await go({ punch: [{ id: 'p1', text: 'paint', done: false }, { id: 'p2', text: 'trim', done: false }] }, note, { notesList: [{ id: 'n1', text: 'one', at: 'x' }] }); ok(o.notesList.length === 1 && o.punch.length === 2, 'a note added, then deleted: stays gone' + how, o.notesList); }
  const db = { v: jb(s0) }, p = open(C(db.v)); p._touch(); await wait(3); db.v = jb(row(db.v, 9, { client: 'Sample Two' })); const on = row(s0, 20, { hot: true }); save(p, db, on); const o = save(p, db, row(on, 30, { hot: false }));
  ok(o.hot === false && o.client === 'Sample Two', 'a coworker saved in between, on, then off: off, and the coworker\'s change stays', [o.hot, o.client]); }
{ /* 21. JOB3 step B, now and then (12/25): this computer's start-up save is on its disk only; an upload that is the cloud's own copy goes out first; then the older copy with the start-up save.
      The PM's new RFI was "deleted" by a page that had never shown it. */
  const wait = ms => new Promise(r => setTimeout(r, ms)), R = (...a) => a.map(i => ({ id: i, n: i })), mk = (n, r, x) => [Object.assign({ id: 'A', name: 'Sample Kitchen', status: 'active', rfis: r, updatedAt: T(n) }, x || {})];
  const send = (p, body, cloud) => { const b = { key: 'projects', value: C(body) }, cl = C(cloud); const m = p.wire(b, cl, 'projects'); p.settle(b, cl, 'projects'); p.sent([b], 'projects', m); return C(b.value); };
  const page1 = () => { const p = open(mk(20, R('R1'), { addrSameAt: 'x' })); p.seen(mk(10, R('R1', 'R2'))); return p; };
  let p = page1(), cloud = mk(10, R('R1', 'R2')); cloud = send(p, mk(10, R('R1', 'R2')), cloud); await wait(3); p.disk(mk(20, R('R1'), { addrSameAt: 'x' }));
  let o = send(p, mk(20, R('R1'), { addrSameAt: 'x' }), cloud)[0]; ok(o.rfis.length === 2 && o.addrSameAt === 'x', "yesterday's copy with a start-up save: the PM's new item stays, the start-up save goes up", o);
  p = page1(); cloud = send(p, mk(10, R('R1', 'R2')), mk(10, R('R1', 'R2'))); await wait(3); p.disk(C(cloud)); p._touch(); o = send(p, [Object.assign(C(cloud[0]), { rfis: R('R1'), updatedAt: new Date(Date.now() + 1000).toISOString() })], cloud)[0]; ok(o.rfis.length === 1, 'a person who sees it and takes it off: it is off', o); }
{ /* 22. weak signal: a person taps again WHILE an upload is on its way. Their last tap counts (review of r355). */
  let now = 1.8e12; class D extends Date { constructor(...a){ a.length ? super(...a) : super(now); } static now(){ return now; } } const iso = () => new Date(now).toISOString();
  const world = () => { now = 1.8e12; const w = { localStorage: { getItem: () => null }, indexedDB: { open: () => ({}) } }; w.IDBObjectStore = function(){}; w.IDBObjectStore.prototype.put = function(){};
    vm.runInContext(block('gc-patch-job3'), vm.createContext({ window: w, console, JSON, Date: D, Object, Array, String, Math, isNaN })); const p = w._gcJob3, W = { db: [{ id: 'A', name: 'Sample', updatedAt: iso(), hot: false, notesList: [{ id: 'n1', text: 'one' }] }] }; W.l = C(W.db); p.seen(C(W.db)); p.disk(C(W.db));
    W.edit = x => { now += 300; p._touch(); now += 20; W.l = p.fresh(W.l, [Object.assign(C(W.l[0]), x, { updatedAt: iso() })]); p.disk(C(W.l)); }; W.other = x => { now += 500; W.db = [Object.assign(C(W.db[0]), x, { updatedAt: iso() })]; };
    W.start = () => { const t0 = now, b = { key: 'projects', value: C(W.l) }; now += 400; const c = C(W.db); now += 100; const m = p.wire(b, c, 'projects', t0); p.settle(b, c, 'projects'); W.db = C(b.value); return lost => { now += 2000; if (!lost) p.sent([b], 'projects', m); }; }; return W; };
  const N = (...l) => ({ notesList: l.map(i => ({ id: i, text: i })) });
  for (const [n, a, z, get] of [['switch', { hot: true }, { hot: false }, r => r.hot === false], ['note', N('n1', 'n2'), N('n1'), r => r.notesList.length === 1]]) {
    let w = world(); w.edit(a); w.start()(true); let r = w.start(); w.edit(z); r(); w.start()(); ok(get(w.db[0]), n + ': on, the answer got lost, sent again, off while that is on its way: off', w.db[0]);
    w = world(); w.other(a); w.edit(a); r = w.start(); w.edit(z); r(); w.start()(); ok(get(w.db[0]), n + ': a coworker had put it on too, I tap on, then off while it is on its way: off', w.db[0]); }
  ok(/var t0 = Date\.now\(\), ini0 = ini/.test(html) && /_gcJob3\.wire\(b, cloud, KEY, t0\)/.test(html), 'the job upload tells when it began'); }
console.log('\n' + pass + ' ok, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
