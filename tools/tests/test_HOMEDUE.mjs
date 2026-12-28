// test_HOMEDUE.mjs <build-dir> [pictures] — patch HOMEDUE: a homeowner's website request does not give the PM "Add the bid due date" on ✅ To-Do; a commercial
// bid invite without a due date still does. Made-up people only.
import { H, P, part, step, ok, open, until, sleep } from './wholepath_world.mjs';
await part('HOMEDUE', '', async () => {
  const at = new Date(Date.now() - 36e5).toISOString(), L = (id, name, x) => Object.assign({ id, name, stage: 'New Lead', pm: P.pm[1], pmEmail: P.pm[0], bidStatus: 'Reviewing', date: at.slice(0, 10), createdAt: at, updatedAt: at, createdBy: 'Lead Inbox', phone: '(901) 555-0311', email: id.toLowerCase() + '@example.test', contactName: name, inboxState: 'new', inboxId: 'LI-' + id, inboxAt: at, bidDue: '', gc: '', bidNumber: '', address: '14 Birch Test Ln, Memphis, TN 38117' }, x);
  H.cset('leads', [L('LH1', 'Hannah Homeowner', { type: 'Residential Reno', leadKind: 'Residential', source: 'Website (grayco-cs.com)' }), L('LB1', 'Sample Dental Office', { type: 'Commercial Reno', leadKind: 'Commercial', source: 'BuildingConnected', bidRole: 'sub', dueToCompany: 'Alpha Demo Construction' })]);
  step('Pat opens ✅ To-Do'); const c = await open('pm'); await until(() => c.ev(() => (window._crm.leads || []).length >= 2), 40000); await c.tap('aside >> text=To-Do'); await sleep(3500);
  const t = await until(async () => { const x = await c.ev(() => document.querySelector('#root main').innerText.replace(/\s+/g, ' ')); return /Sample Dental/.test(x) && x; }, 20000) || await c.text(); await c.shot('homedue_todo');
  ok('the commercial bid without a due date is on the list', /Add the bid due date: Sample Dental Office/.test(t), t.slice(0, 900)); ok('the homeowner is not asked for a bid due date', !/bid due date: Hannah/i.test(t) && !/bids are missing their due date/.test(t), (/.{60}(Hannah|missing their).{80}/.exec(t) || [])[0]); await c.done();
});
