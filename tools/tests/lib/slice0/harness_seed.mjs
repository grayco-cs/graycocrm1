// tools/tests/lib/slice0/harness_seed.mjs — the shared offline harness (../wN/harness_N.mjs) plus what the old "real-data mirror"
// tests leaned on, with MADE-UP data only (no live rows, no mirror file):
//   • every sign-in account has its password (ACCOUNTS[e].pw = 'pw', what the harness accepts);
//   • mclick(page, selector | Locator) — scroll into view and click (falls back to element.click()); true when something was clicked;
//   • seedRows(opts) / loadSeed(opts) — a small company: the team (the harness accounts), 24 jobs, customers, subs, vendors and a few
//     leads, as gc_kv rows. Tests add their own cards on top.
import * as H from '../wN/harness_N.mjs';
export * from '../wN/harness_N.mjs';
for (const e of Object.keys(H.ACCOUNTS)) if (!H.ACCOUNTS[e].pw) H.ACCOUNTS[e].pw = 'pw';

/* the old harness's pages answered page.goto() at "load"; this one's page keeps a request open, so a goto waits for the
   document (domcontentloaded) unless the test asks otherwise */
export async function computer(name, opt){
  const A = await H.computer(name, opt);
  const pg = A.page(), g = pg.goto.bind(pg);
  pg.goto = (u, o) => g(u, Object.assign({ waitUntil: 'domcontentloaded', timeout: 120000 }, o || {}));
  const rl = pg.reload.bind(pg); pg.reload = o => rl(Object.assign({ waitUntil: 'domcontentloaded', timeout: 120000 }, o || {}));
  return A;
}

export async function mclick(p, target){
  let loc = target;
  if (typeof target === 'string') loc = p.locator(target).first();
  if (!loc) return false;
  try { if (!(await loc.count())) return false; } catch (e) { return false; }
  await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
  try { await loc.click({ timeout: 5000 }); }
  catch (e) { try { await loc.evaluate(el => el.click()); } catch (e2) { return false; } }
  return true;
}

const ROLE = { admin: 'Admin', office: 'Office Admin', staff: 'Project Manager' };
export const TEAM = [
  { id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true },
  { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', profile: 'estimator', active: true },
  { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u-crew', name: 'Demo Crew', email: 'crew@grayco-cs.com', role: 'Field Technician', payType: 'hourly', active: true }
];
const STREETS = ['Oak', 'Maple', 'Cedar', 'Elm', 'Birch', 'Walnut', 'Pine', 'Willow', 'Ash', 'Poplar', 'Hickory', 'Magnolia'];
export function seedRows(opts){
  opts = opts || {};
  const now = Date.now(), iso = d => new Date(now - d * 864e5).toISOString(), day = d => iso(d).slice(0, 10);
  const n = opts.jobs || 24;
  const customers = [], projects = [];
  for (let i = 1; i <= n; i++) {
    const st = STREETS[i % STREETS.length], addr = (100 + i * 7) + ' ' + st + ' Seed St, Memphis, TN 381' + String(10 + (i % 30)).padStart(2, '0');
    const cust = 'Seed Customer ' + i;
    customers.push({ id: 'CUS_SEED' + i, name: cust, phone: '(555) 010-' + String(1000 + i).slice(-4), email: 'seed' + i + '@example.test', address: addr, createdAt: iso(90 - i) });
    projects.push({ id: 'PRJ_SEED' + i, name: cust + ' – ' + (i % 3 ? 'Kitchen remodel' : 'Roof replacement'), client: cust, customerId: 'CUS_SEED' + i, address: addr,
      status: i % 6 === 0 ? 'completed' : 'active', stage: i % 6 === 0 ? 'Completed' : 'Active', pm: 'Demo PM', estimator: 'Demo Estimator', type: i % 3 ? 'Residential' : 'Roofing',
      contract: 10000 + i * 500, autoPO: String(5000 + i), startDate: day(60 - i), created: day(80 - i), createdAt: iso(80 - i), updatedAt: iso(5) });
  }
  const subs = [
    { id: 'SUB_SEED1', name: 'Seed Electric LLC', company: 'Seed Electric LLC', trade: 'Electrical', email: 'office@seed-electric.test', phone: '(555) 020-0001', active: true },
    { id: 'SUB_SEED2', name: 'Seed Plumbing Co', company: 'Seed Plumbing Co', trade: 'Plumbing', email: 'jobs@seed-plumbing.test', phone: '(555) 020-0002', active: true },
    { id: 'SUB_SEED3', name: 'Seed Drywall Inc', company: 'Seed Drywall Inc', trade: 'Drywall', email: 'bids@seed-drywall.test', phone: '(555) 020-0003', active: true }];
  const vendors = [{ id: 'VEN_SEED1', name: 'Seed Lumber Supply', email: 'ar@seed-lumber.test', type: 'supplier' }];
  const leads = [1, 2, 3, 4, 5].map(i => ({ id: 'LEAD_SEED' + i, name: 'Seed Lead ' + i, client: 'Seed Lead ' + i, phone: '(555) 030-000' + i, email: 'lead' + i + '@example.test',
    address: (200 + i) + ' Lead Seed Ave, Memphis, TN 38117', stage: 'New Lead', status: 'new', source: i % 2 ? 'Website' : 'Referral', type: 'Residential',
    createdAt: iso(i), updatedAt: iso(i), assignedTo: '', pm: '' }));
  const rows = { users: TEAM, projects, customers, subs, vendors, leads, invs: [], invoices: [], expenses: [], schedule: [], gc_office_tasks: [], gc_tombstones: {} };
  return Object.keys(rows).map(k => ({ key: k, v: rows[k] }));
}
export function loadSeed(opts){
  H.resetCloud();
  const rows = seedRows(opts);
  rows.forEach(r => H.cset(r.key, r.v));
  return rows;
}
