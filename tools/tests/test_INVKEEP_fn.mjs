// test_INVKEEP_fn.mjs <build-dir> — patch INVKEEP: runs the job page's own "Save Invoice" (gcProjInvoices.create) against the page's own guard (_gcNewestMoney), both cut out of
// index.html. A background upload that read the list before the save writes its older list right after it: the new invoice must still be in what lands on the disk.
import fs from 'fs'; import path from 'path';
const dir = process.argv[2] || path.resolve(new URL('../..', import.meta.url).pathname), src = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
let good = 0, bad = 0; const ok = (n, c, x) => { c ? good++ : bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found: ' + a); return src.slice(i, j); };
const guardSrc = cut('var MONEY={invs:1,expenses:1,cos:1,changeOrders:1}, NEWEST={};', 'window._gcNewestMoney.forget=');
const createSrc = cut('  create: async function(asDraft){', '  createAndSend: async function(){').trim().replace(/,$/, '');
const old = { id: 'INVOLD1', pid: 'P1', amt: 55, status: 'draft', updatedAt: new Date(Date.now() - 36e5).toISOString() };
let disk = [old], n = 0, dead = {};
const window = { _crm: { invoices: [old] }, _gcDay: () => '2027-01-05', _gcSaidSent: r => r, _gcMergeInvoiceLists: (a, b) => { const m = new Map(); a.concat(b).forEach(r => m.set(r.id, r)); return [...m.values()]; }, _gcTombstones: () => dead };
new Function('window', guardSrc)(window);
const put = l => { disk = window._gcNewestMoney('invs', l); };   /* the floor under every IndexedDB write */
const val = { 'gc-pi-type': 'Deposit', 'gc-pi-amt': '100', 'gc-pi-date': '2027-01-05', 'gc-pi-due': '2027-02-04', 'gc-pi-desc': 'x', 'gc-pi-status': 'draft' };
const document = { getElementById: id => id === 'gc-projinv-mount' ? { _gcProj: { id: 'P1', name: 'Job', client: 'C' } } : id in val ? { value: val[id] } : null };
const form = new Function('window', 'document', 'idb', 'idbSet', 'uidStr', 'today', 'renderInvPayTab', 'setTimeout', 'return {' + createSrc + '}')(
  window, document, async k => k === 'invs' ? disk.slice() : [], async (k, v) => { if (k === 'invs') put(v); }, () => 'INV-' + (++n), () => '2027-01-05', () => {}, () => {});
const before = disk.slice(); const id = await form.create(true); ok('the form saved the $100 invoice', disk.some(r => r.id === id && r.amt === 100), disk);
put(before); ok('an upload’s older list lands: the invoice is still on this computer', disk.some(r => r.id === id), disk);
put(before); ok('and again', disk.some(r => r.id === id) && disk.length === 2, disk);
dead = { ['invs:' + id]: 1 }; put(before); ok('an invoice a person deleted does not come back', !disk.some(r => r.id === id), disk);
ok('the client invoice form saves its bill with a stamp too', /var invRec=\{id:'INV_'[^\n]*updatedAt:new Date\(\)\.toISOString\(\)/.test(src));
console.log('\nINVKEEP_fn: ' + good + ' of ' + (good + bad) + ' work'); process.exit(bad ? 1 : 0);
