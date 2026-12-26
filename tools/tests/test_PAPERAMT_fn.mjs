// test_PAPERAMT_fn.mjs <build-dir> — a superintendent opens the job's papers: no contract amount in any of the built-in papers, the priced
// ones are not in his lists, and saving the job's set keeps them. A PM still gets the amount. The real library blocks, made-up job.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const T = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'), L = T.split('\n');
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 500))); };
const block = mark => { const i = T.indexOf(mark), a = T.lastIndexOf('<script', i); return T.slice(T.indexOf('>', a) + 1, T.indexOf('</script>', i)); };
let noMoney = true; const els = {}, clicks = [];
const mk = () => ({ style: {}, setAttribute(){}, appendChild(){}, addEventListener(){}, remove(){}, innerHTML: '', textContent: '', querySelectorAll: () => [], querySelector: () => null });
const doc = { addEventListener: (t, h) => { if (t === 'click') clicks.push(h); }, getElementById: id => els[id] || null, createElement: mk, querySelector: () => null, querySelectorAll: () => [], head: { appendChild(){} }, body: { appendChild(){} }, documentElement: { classList: { contains: () => false } }, readyState: 'complete' };
const w = { document: doc, setTimeout: () => 0, setInterval: () => 0, clearTimeout(){}, clearInterval(){}, addEventListener(){}, console: { log(){}, warn(){} }, localStorage: { getItem: () => null, setItem(){} }, navigator: {}, location: { search: '', href: '' }, fetch: () => Promise.reject(new Error('no net')), Promise, JSON, Date };
w.window = w; w._gcNoCustMoney = () => noMoney; w._jobTypeKey = t => String(t || 'residential').toLowerCase();
const saved = []; const job = { id: 'j1', name: 'Test office', client: 'Test Customer', address: '1 Test St', contract: 48250, type: 'commercial', docSet: { ids: ['gcb_contract', 'gcb_sov', 'gcb_subcontract'] } };
w._crm = { projects: [job] };
vm.createContext(w); vm.runInContext(block('__GC_PATCH_DOCLIB__ '), w); vm.runInContext(block('\nfunction forJob('), w);
const lib = w._gcDocLib.builtins(); w._fetchDocIndex = async () => lib.slice();
const amounts = async () => { const out = []; for (const t of lib) { let r = null; try { r = await w._gcDocLib.render(t.id, 'j1', { fields: { contract_amount: '$48,250.00' } }); } catch (e) {} if (/48,250/.test((r && r.page) || '')) out.push(t.id); } return out; };
let a = await amounts(); ok('no built-in paper shows him the contract amount', !a.length, a);
els._jdpOv = mk(); els._jdpBody = mk(); els._jdpMsg = mk();
w._jobDocPack('j1'); for (let i = 0; i < 20; i++) await null; await new Promise(r => setImmediate(r));
let ids = [...els._jdpBody.innerHTML.matchAll(/type="checkbox" data-id="([^"]+)"/g)].map(m => m[1]);
ok('the computer\'s "Documents for this Job" does not list the contract, schedule of values, pay application or lien notice for him', ids.length > 20 && !ids.some(x => /^gcb_(contract|sov|pay_app|payment_terms|change_order|lien_notice_ms)$/.test(x)), ids.filter(x => /contract|sov|pay|lien/.test(x)));
ok('… and still lists the sub papers and lien waivers', ids.some(x => /gcb_lien_uncond_final/.test(x)) && ids.includes('gcb_subcontract'), ids.filter(x => /waiver|punch|sub/.test(x)));
const kept = (w._jdpHidden || []).slice().sort().join(); ok('saving the set from his window keeps the papers he does not see on the job', kept === 'gcb_contract,gcb_sov' && /save\(W\._jdpPid, ids\.concat\(W\._jdpHidden/.test(T), kept);
const pi = L.findIndex(x => x.startsWith('    arr(set && set.ids).forEach(function(id){')); const phone = L.slice(pi, pi + 8).join('\n'), end = phone.indexOf('\n    });') + 8;
const list = () => vm.runInNewContext('var out=[];' + phone.slice(0, end) + ';out', { set: { ids: ['gcb_contract', 'gcb_sov', 'gcb_lien_notice_ms', 'gcb_subcontract'] }, W: w, lib, docs: [], arr: x => x || [], s: x => x == null ? '' : String(x), low: x => String(x || '').toLowerCase(), groupOf: () => 'x' }).map(x => x.id);
ok('the phone\'s Documents list leaves them out for him', list().join() === 'gcb_subcontract', list());
noMoney = false; a = await amounts(); ok('a PM still gets the contract filled in', a.includes('gcb_contract') && a.includes('gcb_sov'), a); ok('… and all four papers on the phone', list().length === 4, list());
console.log('PAPERAMT: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
