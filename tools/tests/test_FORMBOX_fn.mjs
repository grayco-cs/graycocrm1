// test_FORMBOX_fn.mjs <build-dir> — a change order is open in the pencil form while the office approves it or records the signature; then
// Save. The approval stays AND the new description is saved, whether the approval arrived before or after the save. The form's own Save
// line and the real merges are cut from index.html. Made-up data only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const T = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'), L = T.split('\n');
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 420))); };
const J = v => JSON.parse(JSON.stringify(v));
const w = { console: { log(){}, warn(){} }, localStorage: { getItem: () => null, setItem(){} } }; w.window = w; vm.createContext(w);
const fb = T.indexOf('<script id="gc-patch-formbox">'); if (fb > 0) vm.runInContext(T.slice(T.indexOf('>', fb) + 1, T.indexOf('</script>', fb)), w);
let a = L.findIndex(x => x.startsWith('var _gcsvBase = {}')), b = L.findIndex((x, i) => i > a && x.startsWith('/* SAVES: this computer has what the cloud lacks')); vm.runInContext(L.slice(a, b).join('\n'), w);
let e = L.findIndex(x => /^  window\._gcUnionMerge = function\(key, a, b\)/.test(x)), s = e; while (!/^\(function\(\)\{/.test(L[s])) s--; let t = e; while (!/^\}\)\(\);/.test(L[t])) t++; vm.runInContext(L.slice(s, t + 1).join('\n'), w);
/* the form's Save: from "if(E){" to "}else{" in the shared form */
const F = L.find(x => x.includes('N=Ee=>{const Je={};y.forEach(W=>{Je[W.k]=Ee[W.k]||W.def||""})')), at = F.indexOf('if(E){', F.indexOf('se("Required fields missing")')), SAVE = F.slice(at, F.indexOf('}else{const Ee={...z', at) + 1);
const CO = [{ k: 'pid' }, { k: 'desc' }, { k: 'amt' }, { k: 'status', def: 'pending' }];
function pencil(rec, fields){ const E = J(rec), z = {}; fields.forEach(d => { z[d.k] = E[d.k] || d.def || ''; }); return { E, z, fields }; }
function save(o, list, fid){ let out = list, said = ''; vm.runInNewContext('(function(E,z,y,Q,H,L,ke,_,q,De,w,se,window){' + SAVE + '})')(o.E, o.z, o.fields, fid || 'CO', list, null, {}, fn => { out = fn(out); }, () => 0, () => 0, () => 0, m => { said = m; }, w); return { rec: J(out)[0], list: J(out), said }; }
/* the app's writer stamps a changed record whose stamp did not move; the live upload (union) and the main one (_gcUnionMerge) */
const lk = L.findIndex(x => x.startsWith('async function pushKey(')), fns = ['recIdOf', 'isRecList', 'deadFor', 'union'].map(n => { let i = L.findIndex((x, k) => k > lk - 400 && x.startsWith('function ' + n + '(')), j = i; try { new vm.Script(L[i]); } catch (x) { while (L[++j] !== '}'); } return L.slice(i, j + 1).join('\n'); }).join('\n');
vm.runInContext('(function(){var UL={},seenRec={},seenVal={};window.__gcUL={};function learnDrain(){}function rsig(r){var o=Object.assign({},r);delete o.updatedAt;return JSON.stringify(o)}function stampOfRec(r){return String(r&&r.updatedAt||"")}' + fns + ';window.__live=function(k,c,l){return union(k,c,l,new Date().toISOString())}})()', w);
const base = { id: 'C1', pid: 'P1', desc: 'Extra framing', amt: 500, status: 'pending', updatedAt: '2026-12-20T14:00:00.000Z', files: [{ name: 'sketch.pdf' }] };
const signed = Object.assign({}, base, { status: 'approved', signedAt: '2026-12-20', signedBy: 'Pat Sample', updatedAt: '2026-12-20T15:02:00.000Z' });
const good = r => r.status === 'approved' && r.signedBy === 'Pat Sample' && r.desc === 'Extra framing, north wall';
{ const o = pencil(base, CO); o.z.desc = 'Extra framing, north wall'; const r = save(o, [signed]);
  ok('signed while the form was open: the approval stays and the new description is saved', good(r.rec), r.rec); ok('… stamped now, so it goes up', r.rec.updatedAt > signed.updatedAt, r.rec.updatedAt); ok('… and the person is told', /signed while you were editing/.test(r.said), r.said);
  const up = w._gcUnionMerge('cos', r.list, [J(signed)])[0], lv = w.__live('cos', [J(signed)], r.list)[0]; ok('… the same in the cloud, by both uploads', good(up) && good(lv), [up, lv]); }
{ const o = pencil(base, CO); o.z.desc = 'Extra framing, north wall'; const r = save(o, [base]); w._gcsvSeeCloud && w._gcsvSeeCloud('cos', [J(base)]);
  const up = w._gcUnionMerge('cos', r.list, [J(signed)])[0], lv = w.__live('cos', [J(signed)], r.list)[0], pull = w._gcUnionMerge('cos', [J(signed)], r.list)[0];
  ok('the approval arrives after the save: main upload keeps both', good(up), up); ok('… live upload keeps both', good(lv), lv); ok('… and another computer pulling it keeps both', good(pull), pull); }
{ const o = pencil(base, CO); o.z.amt = '900'; const r = save(o, [signed]); ok('a new amount on a change order signed meanwhile is not taken, and he is told to add a new one', r.rec.amt === 500 && r.rec.status === 'approved' && /new change order/.test(r.said), r); }
{ const o = pencil(base, CO); o.z.status = 'approved'; o.z.amt = '750'; const r = save(o, [base]); ok('approving in the form itself still works, with the new amount', r.rec.status === 'approved' && r.rec.amt === 750 && r.said === 'Updated', r);
  const back = pencil(r.rec, CO); back.z.status = 'pending'; const r2 = save(back, [r.rec]); const m = w._gcUnionMerge('cos', r2.list, [J(r.rec)])[0]; ok('setting it back to pending on purpose stays pending', r2.rec.status === 'pending' && m.status === 'pending', [r2.rec, m]);
  const again = pencil(r2.rec, CO); again.z.desc = 'Typed later'; const r3 = save(again, [r2.rec]), m3 = w._gcUnionMerge('cos', r3.list, [J(r.rec)])[0]; ok('… and an old approved copy does not come back over it', m3.status === 'pending' && m3.desc === 'Typed later', m3); }
{ const o = pencil(base, CO); o.z.files = [{ name: 'photo.jpg' }]; const r = save(o, [base]); ok('a file attached while editing is added to the ones already there', r.rec.files.length === 2, r.rec.files); }
{ const LOG = [{ k: 'date' }, { k: 'work' }, { k: 'problems' }], d = { id: 'D1', pid: 'P1', date: '2026-12-20', work: 'Framing', problems: '', updatedAt: '2026-12-20T14:00:00.000Z' }; const o = pencil(d, LOG); o.z.work = 'Framing, 2 rooms'; const r = save(o, [Object.assign({}, d, { problems: 'Rain at 2', updatedAt: '2026-12-20T15:00:00.000Z' })], 'LOG'); ok('daily log: a note another person added meanwhile stays', r.rec.work === 'Framing, 2 rooms' && r.rec.problems === 'Rain at 2', r.rec); }
console.log('FORMBOX: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
