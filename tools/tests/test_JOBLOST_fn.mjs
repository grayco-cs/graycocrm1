// test_JOBLOST_fn.mjs <build-dir> — Edit Project → Status "lost" → Save, and → "on_hold" and back (the real save, register, schedule and
// keep-forever code cut from index.html). The job's invoices, costs and accounting rows stay; it asks first, in the page; the coming schedule
// items are held (not taken off) and come back with the job. Made-up data only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const B = path.resolve(process.argv[2] || '.'), T = fs.readFileSync(path.join(B, 'index.html'), 'utf8'), L = T.split('\n');
const only = process.argv[3] || '';   /* 'lost' or 'hold': one half only */
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 400))); };
const script = has => { const i = T.indexOf(has); if (i < 0) throw new Error('not found: ' + has); const a = T.lastIndexOf('<script', i), b = T.indexOf('</script>', i); return T.slice(T.indexOf('>', a) + 1, b); };
/* the save: from the button's first line to its last statement for "lost" and on to the end of that branch */
const at0 = T.indexOf('const z=window._gcEditMix?window._gcEditMix.save(j,__emZ):__emZ;'), i1 = T.indexOf('if(z.status&&z.status!=="bidding"&&z.status!=="lost"&&j.status==="bidding")', at0);
const save = T.slice(at0, i1);
let a = L.findIndex(x => x.startsWith('window._gcPurgeJobFromRegister')), b = a; while (L[b] !== '};') b++; const purge = L.slice(a, b + 1).join('\n');
const day = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const flush = async () => { for (let q = 0; q < 80; q++) await null; };
async function world(){
  const disk = {}, ls = {}, toast = [], asks = [], tomb = []; function OS(){ this.name = 'kv'; } OS.prototype.put = function(v, k){ disk[k] = JSON.parse(JSON.stringify(v)); };
  const S = { projects: [{ id: 'P1', name: 'Test job', status: 'active', client: 'Made Up' }],
    invs: [{ id: 'I1', pid: 'P1', type: 'client', status: 'paid', amt: 4000 }, { id: 'I2', pid: 'P1', type: 'client', status: 'sent', amt: 1000 }], expenses: [{ id: 'E1', pid: 'P1', amt: 900 }, { id: 'E9', pid: 'P2', amt: 5 }],
    schedule: [{ id: 'S0', pid: 'P1', date: '2026-01-05', title: 'done' }, { id: 'S1', pid: 'P1', date: day(6), title: 'Inspection', scope: 'company' }, { id: 'S2', pid: 'P1', date: day(9), title: 'Drywall sub', scope: 'team' }, { id: 'S9', pid: 'P2', date: day(6) }],
    gcAcctRegister: [{ _id: 'R1', pid: 'P1', amt: 900 }, { _id: 'R9', pid: 'P2', amt: 5 }] };
  for (const k in S) disk[k] = JSON.parse(JSON.stringify(S[k]));
  const w = { console: { log(){}, warn(){} }, Date, JSON, Promise, Object, Array, String, Number, Math, isFinite, parseFloat, Map, WeakMap, IDBObjectStore: OS, addEventListener(){}, clearInterval(){}, clearTimeout(){}, setTimeout: fn => { Promise.resolve().then(fn); return 1; }, setInterval: () => 1,
    localStorage: { getItem: k => ls[k] || null, setItem: (k, v) => { ls[k] = String(v); } }, document: { hidden: false, addEventListener(){}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, setAttribute(){}, appendChild(){}, addEventListener(){}, remove(){} }), body: { appendChild(){}, contains: () => true }, head: { appendChild(){} } }, navigator: {} };
  w.window = w; const c = vm.createContext(w);
  w._crm = { get invoices(){ return S.invs; }, get projects(){ return S.projects; }, get schedule(){ return S.schedule; }, set schedule(v){ S.schedule = v; } };
  const setter = k => fn => { S[k] = typeof fn === 'function' ? fn(S[k]) : fn; };
  w.idbGet = async k => disk[k] === undefined ? null : JSON.parse(JSON.stringify(disk[k])); w.idbSet = async (k, v) => { new OS().put(v, k); }; w._supaUpsert = () => {};
  w._setSchedule = setter('schedule'); w._setInvoices = setter('invs'); w._setExpenses = setter('expenses');
  w._gcTombstoneInv = id => tomb.push(id); w._gcTombstone = (k, id) => tomb.push(k + ':' + id); w._gcAc = k => w.idbGet(k); w._gcAcW = (k, v) => w.idbSet(k, v); w.EXP_KEY = 'gcAcctRegister';
  w._gcFoAsk = msg => { asks.push(msg); return Promise.resolve(w.answer !== false); }; w._gcFoNote = m => toast.push(m);
  for (const src of [purge, script('window._gcSchedVisible = visible;'), script('window._gcSyncScheduleToStatus = function'), script("['_gcTombstone','_gcTombstoneInv'"), T.includes('window._gcLostAsk = function') ? script('window._gcLostAsk = function') : '' ]) vm.runInContext(src, c);
  await flush();
  const press = async (from, to) => { S.projects = [Object.assign({}, S.projects[0], { status: from })]; const btn = { isConnected: true, click: go };
    const fn = vm.runInContext('(function(j,__emZ,Wn,Pe,la,se,ke,De,__adE){' + save + '})', c);
    function go(){ const j = Object.assign({}, S.projects[0]); if (j.status === to) return; fn(j, Object.assign({}, j, { status: to }), setter('projects'), () => {}, S.schedule, t => toast.push(t), () => {}, () => {}, { currentTarget: btn }); }
    go(); await flush(); for (const k of ['projects', 'invs', 'expenses', 'schedule']) await w.idbSet(k, S[k]); await flush(); };
  return { S, disk, w, toast, asks, tomb, press };
}
const ids = l => l.map(x => x.id || x._id).join();
if (only !== 'hold') {
  let W; try { W = await world(); } catch (e) { ok('the page asks before a job goes lost (_gcLostAsk)', false, e.message); }
  if (W) {
    W.w.answer = false; await W.press('active', 'lost');
    ok('it asks first, in the page', W.asks.length === 1 && /lost/i.test(W.asks[0]) && !/\$|\d{3,}/.test(W.asks[0]), W.asks);
    ok('Cancel changes nothing', W.S.projects[0].status === 'active' && ids(W.S.invs) === 'I1,I2', W.S.projects);
    W.w.answer = true; await W.press('active', 'lost');
    ok('Yes: the job is lost', W.S.projects[0].status === 'lost', W.S.projects[0]);
    ok('every invoice stays, paid and open', ids(W.S.invs) === 'I1,I2' && W.tomb.length === 0, [W.S.invs, W.tomb]);
    ok('every cost stays', ids(W.S.expenses) === 'E1,E9', W.S.expenses);
    ok('every accounting row stays', ids(W.disk.gcAcctRegister) === 'R1,R9', W.disk.gcAcctRegister);
    ok('the message does not say accounting was cleared', W.toast.length > 0 && !/cleared/i.test(W.toast.join()), W.toast);
  }
  ok('no sweep takes the money rows of lost jobs off on opening the CRM', !/_gcPurgeJobFromRegister\(lost\[/.test(T));
}
if (only !== 'lost') {
  const W = await world().catch(e => { ok('the code runs', false, e.message); return null; });
  if (W) {
    await W.press('active', 'on_hold');
    ok('on hold: no schedule row is taken off', ids(W.S.schedule) === 'S0,S1,S2,S9', ids(W.S.schedule));
    ok('on hold: one line says how many went on hold', W.toast.some(t => /2 .*hold/i.test(t)), W.toast);
    ok('on hold: the calendars and reminders do not show them', ids(W.w._gcSchedVisible(W.S.schedule)) === 'S0,S9', ids(W.w._gcSchedVisible(W.S.schedule)));
    const V = (await import(path.join(B, 'netlify/functions/_lib/schedvis.js'))).default; ok('… and the server (portal, calendar link) agrees', ids(V.visible(W.S.schedule)) === 'S0,S9');
    ok('… and the sub texts skip them (tentative)', W.S.schedule.filter(x => /S1|S2/.test(x.id)).every(x => x.tentative === true && x.updatedAt));
    await W.press('on_hold', 'active');
    const s1 = W.S.schedule.find(x => x.id === 'S1'), s2 = W.S.schedule.find(x => x.id === 'S2');
    ok('active again: they are back as they were', ids(W.w._gcSchedVisible(W.S.schedule)) === 'S0,S1,S2,S9' && s1.scope === 'company' && s2.scope === 'team' && !s1.tentative && !s2.tentative, [s1, s2]);
  }
}
console.log('JOBLOST: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
