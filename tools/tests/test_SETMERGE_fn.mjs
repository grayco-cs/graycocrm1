// test_SETMERGE_fn.mjs <build-dir> — settings changed on one computer reach the others and are not put back by the next save there: payroll
// settings, check cut-off / pay day, license and insurance dates, who brought a job in. Two computers and a made-up cloud run the
// real pull merge, the real upload merge, the live push and the payroll settings store, all cut from index.html. Made-up data only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const B = path.resolve(process.argv[2] || '.'), T = fs.readFileSync(path.join(B, 'index.html'), 'utf8'), L = T.split('\n');
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 420))); };
const J = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const between = (a, b) => { const i = T.indexOf(a), j = T.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return T.slice(i, j); };
const MERGE = between('var PULL_SKIP = { navOrders:1', '/* before each push: the localStorage-backed lists'), POST = between('(function(){\n  var prevFetch = window.fetch;\n  var CCW = {};', "\n\n/* the Data Manager \"Export All Data\"");
const pk = L.findIndex(x => x.startsWith('async function pushKey(')), LIVE = []; for (const n of ['recIdOf', 'isRecList', 'learnRow', 'learnDrain', 'learn', 'deadFor', 'union', 'sigOf', 'pushKey']) { let i = L.findIndex((x, k) => k > pk - 400 && (x.startsWith('function ' + n + '(') || x.startsWith('async function ' + n + '('))), j = i; try { new vm.Script(L[i]); } catch (e) { while (L[++j] !== '}'); } LIVE.push(L.slice(i, j + 1).join('\n')); }
const si = L.findIndex(x => x.startsWith('var SET_DEFAULT = {')), STORE = L.slice(si, L.findIndex((x, k) => k > si && x.startsWith('window._gcPayrollSettings = settings'))).join('\n');
const LS = { gc_checkrun_settings: 1, gc_job_source: 1, gc_compliance_dates: 1 };
const cloud = {}; let down = false;
const net = async (url, o) => { if (o && o.method === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => { cloud[r.key] = J(r.value); }); return { ok: true, status: 201 }; } if (down) return { ok: false, status: 503, json: async () => ({}) }; const k = decodeURIComponent(/key=eq\.([^&]+)/.exec(url)[1]); return { ok: true, status: 200, json: async () => cloud[k] === undefined ? [] : [{ value: J(cloud[k]) }] }; };
function computer(init){   /* init: what the browser holds as the page opens */
  const ls = {}, disk = {}, w = { console, Date, JSON, Promise, Object, Array, String, Number, Math, performance: { now: () => 0 }, localStorage: { getItem: k => k in ls ? ls[k] : null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } }, fetch: net };
  Object.keys(init || {}).forEach(k => { ls[k] = JSON.stringify(init[k]); });
  w.window = w; w._ccSyncKeys = []; w.__gcUL = {}; w.idbGet = async k => disk[k] === undefined ? null : J(disk[k]); w.idbSet = async (k, v) => { disk[k] = J(v); return true; }; vm.createContext(w);
  vm.runInContext('(function(){function union(a,b){return b}\n' + MERGE + '\n' + POST + '\n})()', w);
  vm.runInContext('(function(){' + 'var learnQ=[],learnT=null,seenRec={},seenVal={},UL={},cloudSig={},sent={},ownStamp={},stats={skipped:0,pushes:0,pushMs:[]},_rsigStep=null;function rsig(r){return JSON.stringify(r)}function stampOfRec(r){return String(r&&r.updatedAt||"")}function editAtOf(){return new Date().toISOString()}function expectEcho(){}function lsBacked(){return false}\n' +
    LIVE.join('\n') + '\nvar localValue=function(k){return window.__val(k)};window.__push=function(k){return pushKey(k,{u:"https://x.test",k:"k"})};window.__seen=learn;})()', w);
  vm.runInContext('(function(){var K_SET="payrollSettings";function get(k){return idbGet(k)}function put(k,v){return idbSet(k,v)}\n' + STORE + '\nwindow.PS={settings:settings,save:saveSettings};})()', w);
  const val = k => LS[k] ? (ls[k] === undefined ? undefined : JSON.parse(ls[k])) : J(disk[k]); w.__val = async k => val(k);
  return { w, val, put: (k, v) => { if (LS[k]) ls[k] = JSON.stringify(v); else disk[k] = J(v); }, pull: async k => { disk[k] = J(await w._gcPullMerge(k, J(cloud[k]), await w.idbGet(k))); if (LS[k]) disk[k] = val(k); }, live: k => w.__push(k),
    main: k => w.fetch('https://x.test/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value: val(k) }) }), settings: () => w.PS.settings(), save: s => w.PS.save(s), learnAll: k => w.__seen(k, val(k)) };
}
const OLD = { nextCheckNo: 1001, sutaRate: 0.027, ssWageBase: 184500, taxYear: 2026, stateTax: { MS: { rates: { 2027: 0.0375 } } } };
for (const way of ['live', 'main']) {
  cloud.payrollSettings = J(OLD); const own = computer(), off = computer();
  for (const c of [own, off]) { c.put('payrollSettings', OLD); await c.pull('payrollSettings'); c.learnAll('payrollSettings'); }
  const held = await off.settings();   /* the office has the Settings page open since this morning */
  let s = await own.settings(); s = Object.assign({}, s, { sutaRate: 0.041, ssWageBase: 190800, taxYear: 2027, stateTax: { MS: { rates: { 2027: 0.0325 } } } }); await own.save(s); await own[way]('payrollSettings');
  await off.pull('payrollSettings'); const o = await off.settings();
  ok(way + ': the office computer has the owner\'s new rates after a pull', o.sutaRate === 0.041 && o.ssWageBase === 190800 && o.taxYear === 2027 && o.stateTax.MS.rates[2027] === 0.0325, o);
  o.nextCheckNo = 1004; await off.save(o); await off[way]('payrollSettings');
  let c = cloud.payrollSettings; ok(way + ': approving payroll there sends the check number and keeps the new rates', c.nextCheckNo === 1004 && c.sutaRate === 0.041 && c.taxYear === 2027 && c.stateTax.MS.rates[2027] === 0.0325, c);
  await off.save(Object.assign({}, held, { companyAddr: '1 Demo St' })); await off[way]('payrollSettings'); c = cloud.payrollSettings;
  ok(way + ': a page opened before the change saves only what was typed', c.companyAddr === '1 Demo St' && c.sutaRate === 0.041 && c.nextCheckNo === 1004, c);
  await own.pull('payrollSettings'); const m = await own.settings(); ok(way + ': the owner\'s computer has the office\'s changes', m.nextCheckNo === 1004 && m.companyAddr === '1 Demo St' && m.sutaRate === 0.041, m);
  /* both print checks before hearing of each other */
  const a = await own.settings(), b = await off.settings(); a.nextCheckNo = 1006; b.nextCheckNo = 1009; await own.save(a); await off.save(b); await off[way]('payrollSettings'); await own[way]('payrollSettings');
  ok(way + ': check numbers used on both computers: the highest stays', cloud.payrollSettings.nextCheckNo === 1009, cloud.payrollSettings.nextCheckNo);
  for (const [k, v0, v1, why] of [['gc_checkrun_settings', { cutoffDay: 3, payDay: 5 }, { cutoffDay: 2, payDay: 4 }, 'check cut-off and pay day'], ['gc_job_source', { P1: 'company', P2: 'self' }, { P1: 'self', P2: 'self' }, 'who brought the job in'],
    ['gc_compliance_dates', { items: [{ id: 'license', date: '2026-12-31' }, { id: 'gl', date: '2027-03-01' }] }, { items: [{ id: 'license', date: '2027-12-31' }, { id: 'gl', date: '2027-03-01' }] }, 'the renewed license date']]) {
    cloud[k] = J(v0); for (const q of [own, off]) { q.put(k, v0); await q.pull(k); q.learnAll(k); }
    own.put(k, v1); await own[way](k); await off.pull(k); ok(way + ': ' + why + ' shows on the other computer', JSON.stringify(off.val(k)) === JSON.stringify(v1), off.val(k));
    await off[way](k); ok(way + ': … and its next save does not put the old one back', JSON.stringify(cloud[k]) === JSON.stringify(v1), cloud[k]);
  }
  own.put('gc_job_source', { P2: 'self' }); await own[way]('gc_job_source'); await off.pull('gc_job_source'); await off[way]('gc_job_source');
  ok(way + ': a job set back to "auto" stays on auto', !('P1' in cloud.gc_job_source) && !('P1' in off.val('gc_job_source')), [cloud.gc_job_source, off.val('gc_job_source')]);
  off.put('gc_checkrun_settings', { cutoffDay: 1, payDay: 4 }); await off.pull('gc_checkrun_settings'); ok(way + ': a change not sent yet survives a pull', off.val('gc_checkrun_settings').cutoffDay === 1);
}
/* first run after this update: nothing remembered yet */
{ const c = computer(); c.put('payrollSettings', OLD); cloud.payrollSettings = Object.assign(J(OLD), { sutaRate: 0.041 }); await c.pull('payrollSettings'); ok('first pull after the update: the cloud\'s newer rate is taken', (await c.settings()).sutaRate === 0.041); }
/* a computer that was out of date on release day: no shared copy, and the kept pull mark skips the list, so its upload comes first */
for (const way of ['live', 'main']) {
  const NEW = Object.assign(J(OLD), { sutaRate: 0.041, taxYear: 2027 });
  let c = computer(); c.put('payrollSettings', OLD); cloud.payrollSettings = J(NEW); await c[way]('payrollSettings');
  ok(way + ': no shared copy: its old rates never go over the cloud\'s', cloud.payrollSettings.sutaRate === 0.041 && cloud.payrollSettings.taxYear === 2027, cloud.payrollSettings);
  ok(way + ': … and it still asks for the cloud\'s copy', !!(c.w._gcSetSync.need && (await c.w._gcSetSync.need()).payrollSettings)); await c.pull('payrollSettings'); ok(way + ': … takes it, and asks no more', (await c.settings()).sutaRate === 0.041 && !(await c.w._gcSetSync.need()).payrollSettings);
  c = computer(); c.put('payrollSettings', OLD); cloud.payrollSettings = J(NEW); { const s = await c.settings(); s.nextCheckNo = 1010; s.ssWageBase = 200000; await c.save(s); } await c[way]('payrollSettings');
  ok(way + ': what a person changed there before the first pull does go up', cloud.payrollSettings.ssWageBase === 200000 && cloud.payrollSettings.nextCheckNo === 1010 && cloud.payrollSettings.sutaRate === 0.041, cloud.payrollSettings);
  await c.pull('payrollSettings'); ok(way + ': … and stays after the pull', (await c.settings()).ssWageBase === 200000 && (await c.settings()).taxYear === 2027);
  for (const [k, a, b] of [['gc_checkrun_settings', { cutoffDay: 3 }, { cutoffDay: 2 }], ['gc_job_source', { P1: 'company' }, { P1: 'self' }], ['gc_compliance_dates', { items: [{ id: 'gl', date: '2026-12-31' }] }, { items: [{ id: 'gl', date: '2027-12-31' }] }]]) { c = computer({ [k]: a }); cloud[k] = J(b); await c[way](k); ok(way + ': the same for ' + k, JSON.stringify(cloud[k]) === JSON.stringify(b), cloud[k]);
    c = computer({ [k]: a }); cloud[k] = J(b); const e = Object.assign(J(a), { extra: 'typed' }); await new Promise(z => setTimeout(z, 5)); c.put(k, e); await c[way](k); ok(way + ': … and a change made there goes up beside them', JSON.stringify(cloud[k]) === JSON.stringify(Object.assign(J(b), { extra: 'typed' })), cloud[k]); }
}
/* patch PAYFULL2: a new computer that has not got the bank payment files yet saves these settings: nothing of that history is lost, and an answer given there stays */
for (const way of ['live', 'main']) { const K = 'gc_checkrun_settings', f = (d, o) => Object.assign({ date: d, at: d + 'T10:00:00Z', by: 'Demo', paid: { B1: 5 } }, o), all = { cutoffDay: 2, requireCompliance: false, bankFiles: [f('2026-12-24'), f('2027-01-08')], payNowLog: [{ at: '2026-12-20', invId: 'OLD', amt: 5 }] };
  let c = computer(); cloud[K] = J(all); await c.pull(K); c.put(K, { cutoffDay: 2, requireCompliance: false, payCal: { v: 1 } }); await c[way](K); ok(way + ': bank payment files and the pay-now log stay in the cloud', cloud[K].bankFiles.length === 2 && cloud[K].payNowLog.length === 1 && cloud[K].payCal.v === 1, cloud[K]);
  c = computer(); cloud[K] = J(all); await c.pull(K); const v = c.val(K); v.bankFiles[0].off = { B1: { why: 'not sent' } }; c.put(K, v); cloud[K].bankFiles.push(f('2027-01-22')); await c[way](K); ok(way + ': an answer given here and a file made elsewhere are both kept', cloud[K].bankFiles.length === 3 && !!cloud[K].bankFiles[0].off, cloud[K].bankFiles); }
{ const c = computer(); c.put('payrollSettings', OLD); cloud.payrollSettings = Object.assign(J(OLD), { sutaRate: 0.041 }); down = true; await c.main('payrollSettings').catch(() => {}); down = false; ok('the cloud\'s copy cannot be read: nothing is written over it', cloud.payrollSettings.sutaRate === 0.041, cloud.payrollSettings); }
{ const i = T.indexOf('var _changed = _heads.filter(function(h){'), j = T.indexOf('try{ var _scD = window._gcStoreCut', i), a = T.lastIndexOf("if(!Array.isArray(_heads)) throw", i), AF = Object.getPrototypeOf(async function(){}).constructor;
  const run = async need => { const mark = '2026-12-25T00:00:00Z', w = { _gcSetSync: { need: async () => need } }; return (await new AF('window', '_heads', '_pmHeadsNow', '_pmSeedHeads', '_lastPull', '_pmSnapKeep', '_pmStat', T.slice(a, j) + ';return _changed;')(w, [{ key: 'payrollSettings', updated_at: mark }, { key: 'leads', updated_at: mark }], {}, { payrollSettings: mark, leads: mark }, { payrollSettings: mark, leads: mark }, {}, { unchanged: 0, changed: 0 })).map(h => h.key).join(); };
  ok('the pull takes the list although its kept mark says "unchanged", only while there is no shared copy', await run({ payrollSettings: 1 }) === 'payrollSettings' && await run({}) === '', [await run({ payrollSettings: 1 }), await run({})]); }
console.log('SETMERGE: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
