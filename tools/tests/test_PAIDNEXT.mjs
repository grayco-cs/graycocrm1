// test_PAIDNEXT.mjs <build-dir> [pictures] — patches PAIDNEXT + COWAITPC. The PM on a computer: Hannah paid her whole job on one invoice, so no tile may still ask for the
// $100 deposit; and the change order he saved without a photo says that the customer does not have it yet and opens the place to add it.
import { H, P, part, step, ok, open, until, sleep } from './wholepath_world.mjs';
await part('PAIDNEXT', '', async () => {
  const at = new Date(Date.now() - 6e5).toISOString(), day = at.slice(0, 10);
  const J = (id, name) => ({ id, name, client: name, clientPhone: '9015550311', address: '14 Birch Test Ln, Memphis, TN 38117', type: 'Residential Reno', status: 'approved', pm: P.pm[1], pmId: P.pm[0], contract: 6987.64, contractStatus: 'signed', autoPO: id.slice(-5), created: day, createdAt: at, updatedAt: at, createdBy: P.pm[1], drawMode: 'plan', drawPlan: { key: 'dep5050', label: 'Deposit + rest', total: 6987.64, rows: [{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: 100, lab: true }, { id: 'd2', name: 'Balance', when: 'final', type: 'rest', v: 0, walk: 'final', lab: true }] } });
  H.cset('projects', [J('PRJPAID01', 'Hannah Homeowner'), J('PRJPAID02', 'Harry Hallway')]);
  H.cset('invs', [{ id: 'INVPAID1', pid: 'PRJPAID01', type: 'client', client: 'Hannah Homeowner', num: 'INV-1', amt: 6987.64, status: 'paid', date: day, paidDate: day, createdAt: at }]);
  H.cset('cos', [{ id: 'COPAID1', pid: 'PRJPAID02', client: 'Harry Hallway', pm: P.pm[1], projName: 'Harry Hallway', date: day, created: day, createdAt: at, amt: 450, desc: 'Second niche in the shower', reason: 'Owner request', status: 'pending', approvedBy: 'pm' }]);
  H.cset('gc_automation_pause', { on: true, at, by: P.owner[1] });
  const c = await open('pm'), go = async id => { await c.ev(() => window._setView('projects')); await sleep(1500); await c.job(id); await c.has('← All Projects', 15000); await sleep(1500); };
  step('1 paid in full'); await go('PRJPAID01'); const t = (await c.text()).slice(0, 4000); ok('no "Next payment" on a job paid in full', /CONTRACT|Contract/.test(t) && !/next payment/i.test(t), (/next payment.{0,60}/is.exec(t) || [])[0]);
  step('2 not paid yet'); await go('PRJPAID02'); const u = (await c.text()).slice(0, 4000); ok('the $100 deposit is next', /next payment\s*\$100/i.test(u), (/next payment.{0,60}/is.exec(u) || [])[0]);
  step('3 the change order without a photo'); await c.page().locator('#root main button', { hasText: /^COs/ }).first().click(); const b = c.page().locator('#root main button', { hasText: 'Add a photo to send it' }).first(); ok('the list says the customer does not have it yet', await b.waitFor({ timeout: 12000 }).then(() => true, () => false)); await c.shot('paidnext_co');
  if (await b.count()) { await b.click(); const on = await until(() => c.ev(() => { const x = [...document.querySelectorAll('textarea[data-r]')].pop(); return x ? { v: x.value, open: !!x.offsetWidth } : null; }), 12000); ok('the reason + photo window opens with the reason he typed', !!on && on.open && on.v === 'Owner request', on); await c.shot('paidnext_proof'); }
  await c.done();
});
