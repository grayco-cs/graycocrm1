/* Made-up stand-in for the old real-data mirror (rows {key, v, updated_at}) for test_DATAFULL.mjs: 360 jobs at every stage
   with a mix of complete and missing data, a team, customers, schedule (some drafts / automatic markers), claims, docs.
   Deterministic (fixed seed). No real names or data. */
import { TEAM } from './harness_seed.mjs';
export function datafullRows(){
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const yes = p => rnd() < p;
  const PMS = ['Demo PM', 'Demo Estimator', 'Wesley Johnson'];
  const STREETS = ['Oak', 'Maple', 'Cedar', 'Elm', 'Birch', 'Walnut', 'Pine', 'Willow'];
  const TYPES = ['Roof Replacement', 'Kitchen Remodel', 'Bath Remodel', 'Water Mitigation', 'Siding', 'Tenant Finish-Out'];
  const customers = [], projects = [], schedule = [], gc_claims = [], projectDocs = [], leads = [];
  for (let i = 1; i <= 80; i++) customers.push({ id: 'C_DF' + i, name: 'Sample Customer' + i + ' Person', phone: '90155' + String(10000 + i).slice(-5),
    email: 'cust' + i + '@example.test', preferredContact: 'Text', billingSame: true });
  for (let i = 1; i <= 360; i++) {
    const addr = (100 + i) + ' ' + STREETS[i % STREETS.length] + ' Sample Rd, Memphis, TN 38117';
    const type = TYPES[i % TYPES.length];
    const p = { id: 'PRJ_DF' + i, autoPO: 'S' + (5000 + i), name: 'Sample job ' + i, type };
    if (i <= 120) {   /* bidding: complete when name + address + type are there */
      p.status = 'Bidding'; p.address = addr;
      if (i % 9 === 0) p.type = 'Residential';             /* a plain type → "pick one" */
      if (i % 13 === 0) delete p.address;
      if (i % 3 === 0) p.pm = PMS[i % 3];                    /* most bids have no PM yet */
    } else {
      p.status = i % 17 === 0 ? 'On Hold' : 'Active';
      p.address = yes(0.92) ? addr : '';
      p.pm = i % 23 === 0 ? '' : PMS[i % 3];
      if (yes(0.8)) p.customerId = 'C_DF' + (1 + (i % 80));
      if (yes(0.7)) p.clientPhone = '9015551' + String(100 + (i % 900)).padStart(3, '0');
      if (yes(0.75)) p.contract = 5000 + i * 37;
      if (yes(0.5)) p.contractSigned = true;
      if (yes(0.6)) p.startDate = '2026-10-' + String(1 + (i % 28)).padStart(2, '0');
      if (yes(0.55)) p.photoCount = 3 + (i % 9);
      if (i % 10 === 0) { p.isInsurance = true; if (yes(0.6)) p.claimNumber = 'CLM-DF-' + i; if (yes(0.5)) p.dateOfLoss = '2026-09-1' + (i % 9); if (yes(0.5)) p.adjuster = { name: 'Adj ' + i, phone: '9015550' + String(100 + i).slice(-3) }; }
      if (/Tenant/.test(type)) { if (yes(0.5)) p.gcContact = 'GC contact ' + i; if (yes(0.5)) p.customerPO = 'CPO-' + i; if (yes(0.5)) p.retainagePct = 5; }
      const r = rnd();
      if (r < 0.5) schedule.push({ id: 'SC_DF' + i, pid: p.id, date: '2026-11-0' + (1 + (i % 9)), title: 'Work day', by: 'Office Demo', acceptedBy: p.pm || 'Office Demo' });
      else if (r < 0.7) schedule.push({ id: 'SC_DF' + i, pid: p.id, date: '2026-11-04', title: 'Draft task', by: 'Automations', draft: true, tpl: 'res' },
        { id: 'SC_DFb' + i, pid: p.id, date: '2026-11-04', title: 'Start — ' + p.name, by: 'Auto', _autoBookend: true, type: 'milestone' });
      if (yes(0.3)) projectDocs.push({ id: 'D_DF' + i, projectId: p.id, cat: 'Contracts', name: 'Signed contract ' + i + '.pdf', type: 'application/pdf' });
    }
    projects.push(p);
  }
  /* a few complete / lost jobs, checked or skipped by stage */
  for (let i = 1; i <= 12; i++) projects.push({ id: 'PRJ_DFC' + i, autoPO: 'S' + (6000 + i), name: 'Finished job ' + i, type: 'Siding', status: i % 4 === 0 ? 'Lost' : 'Complete',
    address: (900 + i) + ' Done Rd', pm: PMS[i % 3], customerId: 'C_DF' + i, contract: 9000, contractSigned: true, completionDate: i % 2 ? '2026-10-20' : '' });
  for (let i = 1; i <= 8; i++) leads.push({ id: 'L_DF' + i, name: 'Sample lead ' + i, createdAt: '2026-10-0' + i + 'T15:00:00Z', source: i % 2 ? 'Website' : '', pm: i % 3 ? 'Demo PM' : '', nextStep: i % 2 ? 'Call back' : '' });
  const at = '2026-11-01T12:00:00.000Z';
  const rows = { users: TEAM, customers, projects, schedule, gc_claims, projectDocs, leads, invs: [], estimates: [], gc_deleted_projects: [] };
  return Object.keys(rows).map(k => ({ key: k, v: rows[k], updated_at: at }));
}
