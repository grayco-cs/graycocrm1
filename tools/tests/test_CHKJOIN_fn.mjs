/* payroll settings and check numbers together: two computers, one next check number. node tools/tests/test_CHKJOIN_fn.mjs [repo] */
import fs from 'fs'; import path from 'path';
const L = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8').split('\n');
const cut = (a, end) => { const i = L.findIndex(x => x.startsWith(a)), j = L.findIndex((x, n) => n > i && end.test(x)); return L.slice(i, j + 1).join('\n'); };
const st = {}, isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
globalThis.window = { idbGet: async k => st[k], idbSet: async (k, v) => { st[k] = v; } };
new Function('window', 'isObj', cut('window._gcCheckCounter={', /^\};$/) + '\n' + cut('var SET3 = {', /^\}\)\(\);/))(window, isObj);
const S = window._gcSetSync, K = 'payrollSettings'; let bad = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
const base = { nextCheckNo: 1001, rate: 1 }, fresh = async () => { for (const k of Object.keys(st)) delete st[k]; await S.shared(K, base); };
for (const way of ['up', 'down']) {
  await fresh(); let r = await S[way](K, { nextCheckNo: 1005, rate: 1 }, { nextCheckNo: 1008, rate: 1 }); ok(r.nextCheckNo === 1008, way + ': both wrote checks, the larger number stays', r);
  await fresh(); r = await S[way](K, { nextCheckNo: 900, nextCheckSetAt: '2026-12-26T10:00:00Z', rate: 2 }, { nextCheckNo: 1008, rate: 1 }); ok(r.nextCheckNo === 900 && r.nextCheckSetAt && r.rate === 2, way + ': a person typed a lower number here while the other wrote checks: the typed one', r);
  await fresh(); r = await S[way](K, { nextCheckNo: 1008, rate: 1 }, { nextCheckNo: 900, nextCheckSetAt: '2026-12-26T10:00:00Z', rate: 3 }); ok(r.nextCheckNo === 900 && r.rate === 3, way + ': or typed it on the other one', r);
}
console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
