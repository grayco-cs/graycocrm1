// test_PHONESEARCH_fn.mjs <repo> — 🔍 on the phone: a person types a name and taps what comes up. The app-wide name list (it only types the name again) must
// not come over the results. And "receipt" / "hours" lead to the page for them. The page's own scripts, no browser, nothing sent.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const R = path.resolve(process.argv[2] || '.'), H = fs.readFileSync(path.join(R, 'index.html'), 'utf8'); let n = 0, bad = 0;
const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  → ' + JSON.stringify(i).slice(0, 220))); };
const cut = (a, b, from) => { const i = H.indexOf(a, from || 0), j = H.indexOf(b, i); return H.slice(i, j); };
// 1. open the search, then let the app-wide scan look at its box
{
  const us = H.indexOf('GrayCo Universal Search + Customer Profiles (field)'), s = H.indexOf('>', H.lastIndexOf('<script', us)) + 1, code = H.slice(s, H.indexOf('</script>', us));
  const inp = { tagName: 'INPUT', type: 'text', placeholder: 'Search jobs, customers, subs, POs, address...', style: {}, addEventListener() {}, focus() {}, closest: () => null, getAttribute: () => null }, lists = [];
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, getAttribute: () => null, appendChild() {}, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, remove() {} });
  const doc = { createElement: () => { const o = el(); lists.push(o); return o; }, body: { appendChild() {} }, head: { appendChild() {} }, documentElement: el(), getElementById: i => i === '_usInput' ? inp : el(), querySelector: () => null, querySelectorAll: () => [inp], addEventListener() {}, contains: () => true, activeElement: null, readyState: 'complete' };
  const w = { document: doc, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, console: { log() {} }, localStorage: { getItem: () => null, setItem() {} }, _crm: { projects: [] }, addEventListener() {}, MutationObserver: class { observe() {} } }; w.window = w; vm.createContext(w);
  vm.runInContext(code, w); w._gcUniversalSearch(); lists.length = 0;
  vm.runInContext('var noAc=function(){return false};' + cut('function createAC(input){', 'function scanInputs(){') + cut('function scanInputs(){', 'scanInputs();new MutationObserver') + 'scanInputs();', w);
  ok('phone search: no second list of names is laid over the results', !lists.some(l => l.className === '_ac-list'), lists.map(l => l.className));
}
// 2. what people call it
{
  const i = H.indexOf('var SYN = ['), j = H.indexOf('\n', H.indexOf('function synFor(t)', i)), w = {}; vm.createContext(w);
  vm.runInContext('var low=function(s){return String(s||"").toLowerCase()},bare=function(s){return String(s||"").replace(/^[^A-Za-z0-9]+/,"").trim()};' + H.slice(i, j), w);
  for (const [page, word] of [['⚡ Quick Add', 'receipt'], ['⊞ Expenses', 'receipt'], ['⏱ Timesheets', 'hours']]) ok('"' + word + '" finds ' + page, w.synFor(page).split(' ').includes(word), w.synFor(page));
  ok('other pages are not found by "receipt"', !/receipt/.test(w.synFor('Projects') + w.synFor('🚚 Vehicles & gas')));
  const b = fs.readFileSync(path.join(R, 'tools/featsearch_block.js'), 'utf8'), x = b.indexOf('var SYN = ['); ok('the copy in tools has the same words', H.includes(b.slice(x, b.indexOf('\n', b.indexOf('function synFor(t)')))));
}
console.log('PHONESEARCH: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
