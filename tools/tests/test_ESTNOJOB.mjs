// test_ESTNOJOB.mjs <build-dir> [pictures] — patch ESTNOJOB: the office opens a job, looks through its tabs, reloads, presses a few buttons and goes to
// Estimates. The company's estimates are still the one real estimate — in the cloud, on this computer and on the PM's. Made-up people only.
import { H, P, part, step, ok, note, open, row, rows, until, sleep } from './wholepath_world.mjs';
await part('ESTNOJOB', '', async () => {
  const at = new Date(Date.now() - 6e5).toISOString(), day = at.slice(0, 10);
  const J = (id, name) => ({ id, name, client: name, clientPhone: '9015550311', address: '14 Birch Test Ln, Memphis, TN 38117', type: 'Residential Reno', status: 'approved', pm: P.pm[1], contract: 5000, autoPO: 'W1201', created: day, createdAt: at, updatedAt: at, createdBy: P.office[1] });
  H.cset('projects', [J('PRJWALK1', 'Hannah Homeowner'), J('PRJWALK2', 'Harry Hallway')]);
  /* the second row is what older versions left behind: a job copied into the estimates */
  H.cset('estimates', [{ id: 'EP1', pid: 'PRJWALK1', name: 'Bath estimate', client: 'Hannah Homeowner', jobType: 'Residential', status: 'Sent', totalCharge: 5000, quoteTotal: 5000, date: day, createdAt: at, firstSavedAt: at, savedAt: at, updatedAt: at, lines: [{ id: 'L1', desc: 'New hall bathroom', qty: 1, unit: 'LS', type: 'labor', cost: 3000, charge: 5000 }] },
    Object.assign(J('PRJWALK2', 'Harry Hallway'), { lines: [], mats: [], labor: [] })]);
  const ids = () => rows('estimates').map(e => e.id).sort().join(',');
  step('1 the office opens a job and looks around'); let c = await open('office'); await c.view('projects'); await c.has('Hannah Homeowner', 20000); await c.job('PRJWALK1'); await c.has('← All Projects', 15000);
  for (const t of [/Progress/, /Files/, /Invoices & Payments/, /Overview/]) { const b = c.page().locator('#root main button', { hasText: t }).first(); if (await b.count()) await b.click({ timeout: 6000 }).catch(() => {}); await sleep(500); }
  await sleep(4000); ok('the estimates in the cloud are still the two rows that were there', ids() === 'EP1,PRJWALK2', ids());
  step('2 he reloads the page with the job open and presses a few things'); await c.page().reload(); await c.wait(() => !!(window._crm && (window._crm.projects || []).length && document.querySelector('#root main')), null, 60000); await sleep(6000);
  await c.page().locator('#root main h1, #root main h2, #root main b').first().click({ timeout: 5000 }).catch(() => {}); await sleep(5000); ok('still nothing added after the reload', ids() === 'EP1,PRJWALK2', ids());
  step('3 the Estimates list'); await c.view('estbuilder'); await c.has('Bath estimate', 25000); await sleep(1500); const t = await c.text(); await c.shot('estnojob_office');
  ok('the real estimate is there', t.includes('Bath estimate')); ok('a job is not shown as an estimate', !(await c.ev(() => window._gcEST3.list().some(e => /^PRJ/.test(e.id)))), await c.ev(() => window._gcEST3.list().map(e => [e.id, e.name])));
  step('4 the job itself'); await c.view('projects'); await sleep(1500); await c.job('PRJWALK2'); await c.has('← All Projects', 15000); await sleep(1500); const n = await c.ev(() => ([...document.querySelectorAll('#root main button')].map(b => b.innerText.trim()).find(t => /Estimates/.test(t)) || '')); ok('Harry\'s job has no estimate', !/\([1-9]/.test(n), n);
  await c.done();
});
