// tools/tests/lib/slice0/seed_demo.mjs — seedDemo(): a small made-up company in the shared offline harness's cloud
// (it replaces an old session's wDEMO/seed.mjs). Jobs P1–P6, leads L1–L3, customers, subs, the team. Made-up data only.
import { resetCloud, cset } from '../wN/harness_N.mjs';
export function seedDemo(opts){
  opts = opts || {};
  if (opts.reset !== false) resetCloud();
  const now = Date.now(), iso = d => new Date(now - d * 864e5).toISOString(), day = d => iso(d).slice(0, 10);
  cset('users', [
    { id: 'u-wesley', name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
    { id: 'u-nick', name: 'Demo Owner Two', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
    { id: 'u-office', name: 'Demo Office', email: 'office@grayco-cs.com', role: 'Office Admin', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', profile: 'estimator', active: true },
    { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
    { id: 'u-crew', name: 'Demo Crew', email: 'crew@grayco-cs.com', role: 'Field Technician', payType: 'hourly', active: true }]);
  const J = [['P1', 'Demo Roof Replacement', 'Roofing'], ['P2', 'Demo Kitchen Remodel', 'Residential'], ['P3', 'Demo Water Loss', 'Insurance'], ['P4', 'Demo Commercial Fit-out', 'Commercial'],
    ['P5', 'Demo Bathroom Remodel', 'Residential'], ['P6', 'Demo Siding Repair', 'Residential']];
  cset('customers', J.map(([id, name], i) => ({ id: 'C' + (i + 1), name: 'Demo Customer ' + (i + 1), phone: '(555) 040-000' + (i + 1), email: 'demo' + (i + 1) + '@example.test', address: (300 + i) + ' Demo Ln, Memphis, TN 38117' })));
  cset('projects', J.map(([id, name, type], i) => ({ id, name, type, client: 'Demo Customer ' + (i + 1), customerId: 'C' + (i + 1), address: (300 + i) + ' Demo Ln, Memphis, TN 38117',
    status: 'active', stage: 'Active', pm: 'Demo PM', estimator: 'Demo Estimator', contract: 12000 + i * 1000, autoPO: 'D10' + (i + 1), startDate: day(30 - i), created: day(40 - i), createdAt: iso(40 - i), updatedAt: iso(2) })));
  cset('leads', [1, 2, 3].map(i => ({ id: 'L' + i, name: 'Demo Lead ' + i, client: 'Demo Lead ' + i, phone: '(555) 050-000' + i, address: (400 + i) + ' Demo Ln, Memphis, TN 38117', stage: 'New Lead', status: 'new', source: 'Website', type: 'Residential', createdAt: iso(i), updatedAt: iso(i) })));
  cset('subs', [{ id: 'S1', name: 'Demo Electric LLC', company: 'Demo Electric LLC', trade: 'Electrical', email: 'office@demo-electric.test', active: true }]);
  cset('vendors', []); cset('invs', []); cset('invoices', []); cset('expenses', []); cset('schedule', []); cset('gc_office_tasks', []); cset('gc_tombstones', {});
}
