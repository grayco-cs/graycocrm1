// test_STALESTRIP_fn.mjs <repo> [index.html] — a PM opens a job, then ✅ Approvals, then 💬 Messages: the job's document strip and the past-due ranking do not come along.
// The page's own place() / click handler / mountRank() run on a small stand-in page.
import fs from 'fs'; import vm from 'vm';
const src = fs.readFileSync(process.argv[3] || process.argv[2] + '/index.html', 'utf8'); let ok = 0, bad = 0; const t = (c, m, x) => { c ? ok++ : bad++; console.log((c ? '  ok ' : '  FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); };
class N { constructor(tag, o) { this.tag = tag; this.kids = []; this.parentNode = null; this.at = {}; this.textContent = ''; Object.assign(this, o); }
  set innerHTML(v) { this.html = v; } get innerHTML() { return this.html || ''; } get children() { return this.kids; } get firstChild() { return this.kids[0] || null; }
  get nextSibling() { const p = this.parentNode; return p ? p.kids[p.kids.indexOf(this) + 1] || null : null; }
  insertBefore(n, r) { n.remove(); const i = r ? this.kids.indexOf(r) : -1; this.kids.splice(i < 0 ? this.kids.length : i, 0, n); n.parentNode = this; return n; } appendChild(n) { return this.insertBefore(n, null); }
  remove() { if (this.parentNode) { this.parentNode.kids.splice(this.parentNode.kids.indexOf(this), 1); this.parentNode = null; } }
  setAttribute(k, v) { this.at[k] = String(v); } getAttribute(k) { return k in this.at ? this.at[k] : null; } getClientRects() { let n = this; while (n.parentNode) n = n.parentNode; return n === body ? [1] : []; }
  walk() { return this.kids.reduce((a, k) => a.concat(k, k.walk()), []); }
  querySelector(q) { return this.querySelectorAll(q)[0] || null; } querySelectorAll(q) { const L = this.walk(); if (this.at['data-gcdu-host'] && /^\[data-gcdu/.test(q)) { return q === '[data-gcdu-readall]' ? [new N('b')] : [new N('div')]; }
    return q === 'h1' ? L.filter(n => n.tag === 'h1') : /gc-jobhead/.test(q) ? L.filter(n => n.cls === 'gc-jobhead') : q === 'main' ? L.filter(n => n.tag === 'main') : q === '[data-gcdu-host]' ? L.filter(n => n.at['data-gcdu-host']) : []; } }
const body = new N('body'), main = new N('main'); body.appendChild(main); const L = {}; const D = { createElement: g => new N(g), querySelector: q => body.querySelector(q), querySelectorAll: q => body.querySelectorAll(q), getElementById: i => body.walk().find(n => n.id === i) || null, addEventListener: (e, f) => { (L[e] = L[e] || []).push(f); } };
const cut = (a, b, from) => { const i = src.indexOf(a, from || 0), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const W = { _gcOpenProject: null }, q = []; const c = { W, window: W, D, document: D, console, setTimeout: f => q.push(f), ST: f => q.push(f), s: v => v == null ? '' : String(v), css() {}, canRead: () => true, paintHead() {}, paintUnsorted() {}, warn() {}, who: () => ({ kind: 'pm' }), S: { v: {} }, load() {}, rankHtml: () => 'ranking', invoicesTab: () => false };
vm.createContext(c); const di = src.indexOf('the job\'s strip: "📄 From this job'), li = src.indexOf('function invoicesHead(){');
vm.runInContext(cut('var HOST = {};', 'function cardsOf', di) + cut('function openPid(){', 'function unread', di) + cut('function place(){', '/* ── a paper the CRM made', di) + cut('function invoicesHead(){', 'function invoicesTab', li) + cut('function mountRank(', 'function rankSoon', li), c);
const ci = src.lastIndexOf("\n", src.indexOf("mountRank(false)", src.indexOf('the Invoices page drawn again by the app: put the ranking back'))), line = src.slice(ci, src.indexOf('\n', ci + 1)); vm.runInContext('D.addEventListener("click", function(){' + line + '\n}, true)', c);
const click = () => { (L.click || []).forEach(f => f({ target: null })); for (let i = 0; q.length && i < 50; i++) q.shift()(); }, strips = () => body.querySelectorAll('[data-gcdu-host]').length, rank = () => !!D.getElementById('gcln-rank');
/* the app draws every screen into the same box: its own parts are exchanged, anything a script put there stays */
const box = main.appendChild(new N('div')); const page = (name, open) => { [...box.kids].forEach(k => { if (k.react) k.remove(); }); W._gcOpenProject = open || null; const put = n => { n.react = 1; box.insertBefore(n, null); return n; };
  if (name === 'job') put(new N('div', { cls: 'gc-jobhead' })); if (name === 'approvals') put(new N('div', { id: 'gc-apx-mount' })); if (name === 'invoices') put(new N('div')).appendChild(new N('h1', { textContent: 'Invoices' })); };
page('loading', { id: 'P1' }); vm.runInContext('place()', c); page('job', { id: 'P1' }); click(); vm.runInContext('place()', c); t(strips() === 1 && body.querySelector('.gc-jobhead').nextSibling.at['data-gcdu-host'] === 'P1', 'the job page has the strip under its head', strips());
page('approvals', { id: 'P1' }); click(); vm.runInContext('place()', c); t(strips() === 0, '✅ Approvals (the job still counts as open): no "From this job’s documents"', strips()); t(rank(), 'the PM\'s past-due ranking is on ✅ Approvals');
page('messages'); click(); t(!rank(), '💬 Messages: no past-due ranking', rank()); t(strips() === 0, 'and no strip');
page('job', { id: 'P2' }); click(); vm.runInContext('place()', c); t(strips() === 1 && body.querySelectorAll('[data-gcdu-host]')[0].at['data-gcdu-host'] === 'P2', 'the next job has its own strip', strips()); page('approvals'); click(); t(rank() && !strips(), 'back on ✅ Approvals: the ranking is there again');
page('invoices'); click(); t(rank(), 'on Invoices: the ranking under its header'); const el = D.getElementById('gcln-rank'); el.mark = 1; click(); t((D.getElementById('gcln-rank') || {}).mark === 1, 'a click on the same page leaves it alone');
console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
