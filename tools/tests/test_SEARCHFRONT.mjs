// test_SEARCHFRONT.mjs <build-dir> — a PM on a phone had the search open, opened another sheet over it and pressed "Search Everything": nothing
// happened (the open search only got the cursor, under the other sheet). Now it comes on top, once, with what was typed. Made-up people, offline.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 400))); };
const PM = 'pat.pm@example.test'; H.ACCOUNTS[PM] = { id: 'u-pm', name: 'Pat Pm', role: 'staff' }; H.resetCloud();
H.cset('users', [{ id: 'u-pm', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true, payType: 'salary' }]);
H.cset('projects', [{ id: 'P1', name: 'Mock Kitchen One', client: 'Avery Sample', address: '1 Mock St', pm: 'Pat Pm', status: 'active' }]);
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const A = await H.computer('sf', { build: BUILD, mobile: true, init: [NOWRONG, () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] });
await H.signIn(A, PM, 60000); await H.waitFor(A, () => !!(window._gcUniversalSearch && window._gcUniversalSearch.__apf && window._crm && (window._crm.users || []).length), null, 90000); await H.sleep(4000);
const top = () => A.ev(() => { const l = document.querySelectorAll('#_usInput'), i = l[l.length - 1]; if (!i) return [0]; const r = i.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return [l.length, e === i, i.value]; });
await A.ev(() => window._gcUniversalSearch()); await H.sleep(600); await A.page().fill('#_usInput', 'Mock'); let t = await top(); ok('the search opens', t[0] === 1 && t[1], t);
await A.ev(() => { const s = document.querySelector('#_usInput').closest('._gcSheetOv').cloneNode(false); s.id = 'mockcover'; s.textContent = 'Another sheet'; document.body.appendChild(s); }); t = await top(); ok('another sheet covers it', t[0] === 1 && !t[1], t);
await A.ev(() => window._gcUniversalSearch()); await H.sleep(600); t = await top(); ok('"Search Everything" again: the same search is on top, one of it, with what was typed', t[0] === 1 && t[1] && t[2] === 'Mock', t);
await A.ev(() => document.querySelector('#_usClose').click()); await H.sleep(300); t = await top(); ok('← Back closes it', t[0] === 0, t);
console.log('SEARCHFRONT: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
