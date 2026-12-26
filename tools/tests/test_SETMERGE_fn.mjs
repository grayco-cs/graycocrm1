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
const cloud = {};
const net = async (url, o) => { if (o && o.method === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => { cloud[r.key] = J(r.value); }); return { ok: true, status: 201 }; } const k = decodeURIComponent(/key=eq\.([^&]+)/.exec(url)[1]); return { ok: true, status: 200, json: async () => cloud[k] === undefined ? [] : [{ value: J(cloud[k]) }] }; };
function computer(){
  const ls = {}, disk = {}, w = { console, Date, JSON, Promise, Object, Array, String, Number, Math, performance: { now: () => 0 }, localStorage: { getItem: k => k in ls ? ls[k] : null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } }, fetch: net };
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
console.log('SETMERGE: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
