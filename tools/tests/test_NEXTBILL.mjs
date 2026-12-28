// test_NEXTBILL.mjs <build-dir> [pictures] — patch NEXTBILL: the customer signed "$100 at Deposit, the rest at the end". The office opens the job's Invoices & Payments
// and presses Save without changing anything: $100 is billed, not the whole job. The next time the form offers the rest. A job without a schedule is as before.
import { H, P, part, step, ok, note, open, row, rows, until, sleep } from './wholepath_world.mjs';
await part('NEXTBILL', '', async () => {
  const at = new Date(Date.now() - 6e5).toISOString(), day = at.slice(0, 10);
  const J = (id, name, x) => Object.assign({ id, name, client: name, clientPhone: '9015550311', address: '14 Birch Test Ln, Memphis, TN 38117', type: 'Residential Reno', status: 'approved', pm: P.pm[1], contract: 6987.64, contractStatus: 'signed', autoPO: id.slice(-5), created: day, createdAt: at, updatedAt: at, createdBy: P.office[1] }, x);
  H.cset('projects', [J('PRJBILL01', 'Hannah Homeowner', { drawMode: 'plan', drawPlan: { key: 'dep5050', label: 'Deposit + rest', total: 6987.64, rows: [{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: 100, lab: true }, { id: 'd2', name: 'Balance', when: 'final', type: 'rest', v: 0, walk: 'final', lab: true }] } }), J('PRJBILL02', 'Harry Hallway', { contract: 4000 })]);
  /* the automatic deposit draft is not what is tested here: it is off (data-entry pause) */
  H.cset('gc_automation_pause', { on: true, at, by: P.owner[1] });
  const c = await open('office'), form = () => c.ev(() => ({ type: (document.getElementById('gc-pi-type') || {}).value, amt: (document.getElementById('gc-pi-amt') || {}).value, note: (document.getElementById('gc-pi-note') || {}).textContent }));
  const go = async (id, name) => { await c.ev(() => window._setView('projects')); await sleep(1500); await c.job(id); await c.has('← All Projects', 15000); await c.page().locator('#root main button', { hasText: 'Invoices & Payments' }).first().click(); await until(() => c.ev(() => !!document.getElementById('gc-pi-amt')), 15000); await sleep(1200); };
  step('1 Hannah: a deposit and the rest'); await go('PRJBILL01'); const f = await form(); await c.shot('nextbill_1'); ok('the form starts with the $100 deposit', +f.amt === 100 && f.type === 'Deposit', f); ok('and says where it comes from', /payment schedule/.test(f.note || ''), f.note);
  await c.page().locator('#gc-projinv-mount button', { hasText: 'Save Invoice' }).click(); const iv = await until(() => rows('invoices').concat(rows('invs')).find(i => i && i.pid === 'PRJBILL01' && +i.amt), 30000); ok('$100 is on the invoice, for everyone', !!iv && +iv.amt === 100, iv && { amt: iv.amt, t: iv.drawType, d: iv.drawIds });
  step('2 the next one'); await sleep(2500); const g = await form(); ok('the form now offers the rest', Math.abs(+g.amt - 6887.64) < .01 && g.type === 'Final Payment', g); ok('and says it is not reached yet, the deposit is a draft', /not reached/.test(g.note || '') && /\$100/.test(g.note || ''), g.note); await c.shot('nextbill_2');
  step('3 Harry has no schedule'); await go('PRJBILL02'); const h = await form(); ok('as before: what is left of the contract', +h.amt === 4000, h);
  await c.done();
});
