/* test_QUIETFINAL_fn (12/28): a job needs a paper before its final invoice, the final invoice is saved as a draft, and somebody opens the CRM. No pop-up may come up by itself; pressing Send still asks.
   No browser. node tools/tests/test_QUIETFINAL_fn.mjs <repo or folder with index.html> */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const html = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'); let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); };
const part = (S, a, b) => { const i = S.indexOf(a); if (i < 0) throw new Error('not found ' + a); return S.slice(i, S.indexOf(b, i) + b.length); };
const J = html.slice(html.indexOf('<script id="gc-patch-jobreq">')), guard = part(J, 'function heldFor(p){', '\n}\n') + part(J, 'function wrapInv(){', '\n}\n');
const scan = part(html, '  window._gcQueueInvoiceApproval = function(inv){', '  setInterval(scanNewDrafts, 60000);').replace(/setTimeout\([^;]*;|setInterval\([^;]*;/g, '');
function world(isAdmin){
  const asked = [], store = {}, sent = [], inv = [{ id: 'F1', pid: 'P1', type: 'client', status: 'draft', isFinal: true, amt: 10 }, { id: 'D1', pid: 'P1', type: 'client', status: 'draft', amt: 5 }];
  const w = { _crm: { invoices: inv }, confirm: m => { asked.push(m); return false; }, alert: m => { asked.push(m); }, _gcSendInvoiceNow: id => { sent.push(id); } };
  const ctx = vm.createContext({ window: w, W: w, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } }, JSON, Date, Object, parseFloat, console });
  const run = vm.runInContext('(function(){var DAY_MS=864e5' + (html.includes('var _qBatch = null;') ? ',_qBatch=null' : '') + ';' + scan + ';return scanNewDrafts;})()', ctx);
  vm.runInContext(`(function(){var s=function(v){return v==null?'':String(v)},log=function(){},admin=function(){return ${isAdmin}},finalMissing=function(){return [{k:'x',label:'Lien waiver'}]},proj=function(i){return {id:i,name:'Demo Job'}},
    invOf=function(id){return W._crm.invoices.find(function(i){return i.id===id})},isFinal=function(i){return !!i&&i.isFinal===true};${guard};wrapInv();})()`, ctx);
  return { run, asked, sent, w, q: () => JSON.parse(store.gc_invoice_approvals || '[]').map(a => a.invId).join() };
}
for (const [who, adm] of [['the admin', true], ['a PM', false]]) { const o = world(adm); o.run();
  ok(!o.asked.length, who + ' opens the CRM: no pop-up by itself', o.asked); ok(o.q() === 'D1', who + ': the held final invoice stays off the list, the other draft is on it', o.q());
  o.w._gcSendInvoiceNow('F1'); ok(o.asked.length >= 1 && /Lien waiver/.test(o.asked[0]) && !o.sent.length, who + ' presses Send on it: told what is missing, not sent', [o.asked.length, o.sent]); }
console.log(`\nQUIETFINAL ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
