// cutpage.mjs — runs pieces of the real page (index.html) in a small made-up world: function tests with no browser and nothing live.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
export function page(build) {
  const dir = path.resolve(build || '.'), L = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').split('\n');
  const line = (t, from = 0) => { for (let i = from; i < L.length; i++) if (L[i].includes(t)) return i; return -1; };
  /* the whole <script> block that holds this text */
  const block = t => { const n = line(t); if (n < 0) throw new Error('not on the page: ' + t); let a = n; while (!/<script[ >]/.test(L[a])) a--; let b = n; while (!/^\s*<\/script>/.test(L[b])) b++; const first = L[a].replace(/^.*?<script[^>]*>/, ''); return [first].concat(L.slice(a + 1, b)).join('\n'); };
  /* from the line with this text to the next line that is exactly `end` */
  const cut = (t, end) => { const a = line(t); if (a < 0) throw new Error('not on the page: ' + t); let b = a; while (L[b] !== end) b++; return L.slice(a, b + 1).join('\n'); };
  return { dir, L, line, block, cut, OneSrc: require(path.join(dir, 'onesource-core.js')), PayCore: require(path.join(dir, 'payreview-core.js')) };
}
export function el() { const o = { style: {}, dataset: {}, children: [], innerHTML: '', textContent: '', className: '', appendChild(c) { this.children.push(c); return c; }, insertBefore(c) { this.children.push(c); return c; }, remove() {}, setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, querySelector() { return el(); }, querySelectorAll() { return []; }, classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} } }; return o; }
/* made-up records in; the page's setters change them at once */
export function world(P, o = {}) {
  const store = Object.assign({}, o.store), says = [], made = [], w = { __store: store, __says: says, __made: made, __later: [] };
  Object.assign(w, { window: w, self: w, console: { log() {}, warn() {}, error() {} }, navigator: {}, location: { href: '', pathname: '/' }, Promise, Date: o.Date || Date, Math, JSON, parseFloat, isFinite,
    document: { hidden: false, body: el(), documentElement: el(), head: el(), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement() { const e = el(); made.push(e); return e; } },
    addEventListener() {}, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    alert: m => says.push(String(m)), setTimeout: (f, ms) => { w.__later.push(f); return w.__later.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
    GCOneSrc: P.OneSrc, _gcPayReviewCore: P.PayCore, _gcDay: () => o.day || '2026-12-29', _gcToast: m => says.push(String(m)),
    _crm: { projects: o.projects || [], invoices: o.invoices || [], expenses: o.expenses || [], punchlist: o.punchlist || [], users: o.users || [], changeOrders: o.changeOrders || [] } });
  w._setInvoices = f => { w._crm.invoices = typeof f === 'function' ? f(w._crm.invoices) : f; }; w._setProjects = f => { w._crm.projects = typeof f === 'function' ? f(w._crm.projects) : f; };
  w._setExpenses = f => { w._crm.expenses = typeof f === 'function' ? f(w._crm.expenses) : f; };
  w.run = src => vm.runInContext(src, w); w.later = () => { const l = w.__later.splice(0); l.forEach(f => { try { f(); } catch (e) {} }); };
  return vm.createContext(w);
}
export function tally() { const t = { pass: 0, fail: 0 }; t.ok = (c, m, info) => { if (c) { t.pass++; console.log('  ✓ ' + m); } else { t.fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } }; t.end = () => { console.log((t.fail ? 'FAIL' : 'PASS') + ' ' + t.pass + ' passed, ' + t.fail + ' failed'); process.exit(t.fail ? 1 : 0); }; return t; }
