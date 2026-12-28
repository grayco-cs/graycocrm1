// test_INVKEEP.mjs <build-dir> [pictures] — patch INVKEEP: the office bills a job on a slow signal. The page's background upload has read the invoices and waits for the
// cloud; the person saves an invoice; the upload then writes the list it read (without the new invoice) back. The new invoice was gone, its PDF and approval card stayed.
// Seen in test_NEXTBILL on a busy computer. The page has a guard that puts a missing invoice back into an older list (_gcNewestMoney), but it only knows records with a save
// stamp, and the form's new invoice got its stamp 0.2 to 2 s later: an older list that landed first won. The rule tested: once saved, no later write of the list on this
// computer leaves the invoice out. The older list is made to land right after the form's own write and again a second later.
import { H, P, part, step, ok, open, rows, until, sleep } from './wholepath_world.mjs';
await part('INVKEEP', '', async () => {
  const at = new Date(Date.now() - 6e5).toISOString();
  const J = (id, name) => ({ id, name, client: name, clientPhone: '9015550311', address: '14 Birch Test Ln, Memphis, TN 38117', type: 'Residential Reno', status: 'approved', pm: P.pm[1], contract: 5000, contractStatus: 'signed', autoPO: id.slice(-4), created: at.slice(0, 10), updatedAt: at });
  const ids = ['PRJKEEP01', 'PRJKEEP02', 'PRJKEEP03'];
  H.cset('projects', ids.map((id, i) => J(id, 'Katie Keep' + (i + 1)))); H.cset('gc_automation_pause', { on: true, at, by: P.owner[1] });
  H.cset('invs', [{ id: 'INVOLD1', pid: 'PRJKEEP03', type: 'client', drawType: 'Deposit', desc: 'Older bill', amt: 55, date: at.slice(0, 10), status: 'draft', created: at.slice(0, 10), updatedAt: at }]);
  const c = await open('office');
  const go = async id => { await c.ev(() => window._setView('projects')); await sleep(1200); await c.job(id); await c.has('← All Projects', 15000); await c.page().locator('#root main button', { hasText: 'Invoices & Payments' }).first().click(); await c.page().waitForSelector('#gc-pi-amt', { timeout: 30000 }); await sleep(1200); };
  await c.ev(() => { window.__drops = []; const seen = {}, put = IDBDatabase.prototype.transaction && IDBObjectStore.prototype.put;
    /* what really lands on the disk: read back in the same transaction, right after each write of the list */
    IDBObjectStore.prototype.put = function (v, k) { const r = put.apply(this, arguments); if (k === 'invs' && window.__first) window.__first(v); if (k === 'invs' && this.name === 'kv') { const g = this.get('invs'); g.onsuccess = () => { const h = {}; (g.result || []).forEach(i => { if (i && i.id) h[i.id] = seen[i.id] = +i.amt; }); Object.keys(seen).forEach(id => { if (!(id in h)) window.__drops.push(seen[id]); }); }; } return r; }; });
  await c.ev(() => { window.__late = 0; Object.defineProperty(window, '__GC_IS_ACTIVE__', { configurable: true, get: () => false, set: () => {} });
    window.__arm = async () => { const old = JSON.parse(JSON.stringify(await window.idbGet('invs') || [])), land = () => { window.__late++; window.idbSet('invs', JSON.parse(JSON.stringify(old))); };
      window.__first = v => { if (Array.isArray(v) && v.length > old.length) { window.__first = null; land(); } }; return () => setTimeout(land, 1000); }; });
  const disk = () => c.ev(() => new Promise(r => { const q = indexedDB.open('grayco_crm', 3); q.onsuccess = e => { const g = e.target.result.transaction('kv').objectStore('kv').get('invs'); g.onsuccess = () => r((g.result || []).map(i => +i.amt)); }; }));
  const mem = () => c.ev(() => (window._crm.invoices || []).map(i => +i.amt));
  const want = [55];
  for (const [n, id] of ids.entries()) {
    step((n + 1) + ' ' + id + ': an invoice is saved while the upload is on its way'); await go(id); const v = 101 + n;
    /* typed and pressed in one go: the form redraws itself now and then */
    await c.ev(async x => { const late = await window.__arm(); document.getElementById('gc-pi-amt').value = String(x); [...document.querySelectorAll('#gc-projinv-mount button')].find(b => /Save Invoice/.test(b.textContent)).click(); late(); }, v); want.push(v);
    await sleep(6000); const d = await disk(), m = await mem();
    ok('the older list landed twice after the save', (await c.ev(() => window.__late)) === 2 * n + 2);
    ok('and stays, here and on the screen', want.every(x => d.includes(x) && m.includes(x)), { d, m, want });
  }
  const dr = await c.ev(() => window.__drops); ok('no write on this computer ever left a saved invoice out', !dr.length, dr);
  const all = await until(() => want.every(x => rows('invs').some(i => i && +i.amt === x)), 40000); ok('all are there for everyone, once each', !!all && rows('invs').filter(i => want.includes(+i.amt)).length === want.length, rows('invs').map(i => i.amt));
  await c.done();
});
