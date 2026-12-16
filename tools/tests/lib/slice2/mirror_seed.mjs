// A small MADE-UP company in the shape of a gc_kv mirror ({ key, value, updated_at } rows), for tests that used to read a mirror
// of the live data (mirror.json / kvnow.json in an old session folder). Never real data: made-up people (the offline harness's
// accounts), jobs, amounts and addresses only. seedRows() → a fresh array each call; writeSeed() → a temp .json file path.
// Tests still take a real mirror path as an argument when someone passes one; without it they use this seed.
import fs from 'fs'; import os from 'os'; import path from 'path';

const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = n => ymd(new Date(Date.now() + n * 864e5));

export function seedRows(opts){
  opts = opts || {};
  const old = new Date(Date.now() - 3 * 3600e3).toISOString();   /* an hour+ old, like a real cloud (the catch-up poll leaves it) */
  const at = new Date(Date.now() - 30 * 864e5).toISOString();
  const users = [
    { id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true, phone: '9015550101' },
    { id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true, phone: '9015550102' },
    { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', payType: 'hourly', rate: 20, active: true, phone: '9015550103' },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', payType: 'salary', active: true, phone: '9015550104' },
    { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', payType: 'salary', active: true, phone: '9015550105' },
    { id: 'u-crew', name: 'Demo Crew', email: 'crew@grayco-cs.com', role: 'Field Tech', payType: 'hourly', rate: 18, active: true, phone: '9015550106' }
  ].concat(opts.users || []);
  const projects = [
    { id: 'P1', name: 'Demo Hollis Kitchen', client: 'Demo Hollis', address: '100 Demo Lane, Memphis, TN 38104', status: 'Active', type: 'Residential', pm: 'Demo PM', contract: 24000, autoPO: 'D101', created: day(-40), startDate: day(-30), savedAt: at, updatedAt: at },
    { id: 'P2', name: 'Demo Brent Bath', client: 'Demo Brent', address: '200 Sample St, Germantown, TN 38138', status: 'Active', type: 'Residential', pm: 'Demo Estimator', contract: 15000, autoPO: 'D102', created: day(-25), startDate: day(-20), savedAt: at, updatedAt: at },
    { id: 'P3', name: 'Demo Clinic Remodel', client: 'Demo Clinic LLC', address: '300 Example Ave, Memphis, TN 38117', status: 'Active', type: 'Commercial', pm: 'Demo PM', contract: 82000, autoPO: 'D103', created: day(-60), startDate: day(-50), savedAt: at, updatedAt: at },
    { id: 'P4', name: 'Demo Old Deck', client: 'Demo Old', address: '400 Finished Rd, Cordova, TN 38016', status: 'completed', type: 'Residential', pm: 'Demo PM', contract: 6000, autoPO: 'D104', created: day(-200), savedAt: at, updatedAt: at }
  ].concat(opts.projects || []);
  const invs = [
    { id: 'I1', type: 'client', pid: 'P1', invNum: '5001', amt: 12000, status: 'paid', paid: 12000, paidDate: day(-10), date: day(-20), due: day(-5), savedAt: at, updatedAt: at },
    { id: 'I2', type: 'client', pid: 'P1', invNum: '5002', amt: 6000, status: 'sent', paid: 0, date: day(-12), due: day(-2), savedAt: at, updatedAt: at },
    { id: 'I3', type: 'client', pid: 'P3', invNum: '5003', amt: 20000, status: 'sent', paid: 0, date: day(-3), due: day(27), savedAt: at, updatedAt: at },
    { id: 'I4', type: 'sub', pid: 'P3', invNum: 'S-77', vendor: 'Demo Drywall LLC', amt: 7000, status: 'pending', date: day(-4), savedAt: at, updatedAt: at }
  ].concat(opts.invs || []);
  const expenses = [
    { id: 'E1', pid: 'P1', type: 'purchase', vendor: 'Demo Lumber Yard', desc: 'lumber', amt: 1400, category: 'Materials', status: 'approved', approved: true, date: day(-15), payMethod: 'Credit Card', savedAt: at, updatedAt: at },
    { id: 'E2', pid: 'P3', type: 'purchase', vendor: 'Demo Supply Co', desc: 'studs + track', amt: 2600, category: 'Materials', status: 'approved', approved: true, date: day(-8), payMethod: 'Check', savedAt: at, updatedAt: at }
  ].concat(opts.expenses || []);
  const leads = [
    { id: 'L1', name: 'Demo Lead One', phone: '9015550201', email: 'lead1@example.test', source: 'Website', stage: 'New Lead', status: 'new', createdAt: day(-2) + 'T15:00:00Z', created: day(-2), assignedTo: 'Demo PM' },
    { id: 'L2', name: 'Demo Lead Two', phone: '9015550202', source: 'Facebook/Instagram Ads', stage: 'Estimate Sent', status: 'contacted', createdAt: day(-9) + 'T15:00:00Z', created: day(-9), assignedTo: 'Demo Estimator' },
    { id: 'L3', name: 'Demo Lead Three', phone: '9015550203', source: 'Referral', stage: 'Won', status: 'won', projectId: 'P2', createdAt: day(-30) + 'T15:00:00Z', created: day(-30) }
  ].concat(opts.leads || []);
  const estimates = [
    { id: 'EST1', name: 'Demo Hollis Kitchen — base', pid: 'P1', status: 'Sent', estimator: 'Demo Estimator', date: day(-35), lines: [{ id: 'l1', desc: 'Cabinet install', cost: 3000, qty: 1, type: 'labor' }], totalCost: 3000, totalCharge: 4000, savedAt: at, updatedAt: at }
  ];
  const timeEntries = [
    { id: 'T1', userId: 'u-crew', user: 'Demo Crew', pid: 'P1', date: day(-3), hours: 8, savedAt: at, updatedAt: at },
    { id: 'T2', userId: 'u-office', user: 'Office Demo', pid: '', date: day(-3), hours: 8, savedAt: at, updatedAt: at }
  ];
  const base = { users, projects, invs, expenses, leads, estimates, timeEntries, subs: [], schedule: [], changeOrders: [], gc_office_tasks: [], gc_approval_queue: [] };
  Object.assign(base, opts.extra || {});
  return Object.keys(base).map(k => ({ key: k, value: base[k], updated_at: old }));
}

export function writeSeed(name, opts){
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gc-seed-')), (name || 'seed') + '.json');
  fs.writeFileSync(f, JSON.stringify(seedRows(opts)));
  return f;
}

// The same made-up company as a tools/qa snapshot folder (<root>/<stamp>/rows.ndjson, what qa_lib.latestSnap / readSnap read),
// for tests written against a real-data snapshot. Returns the snapshot ROOT (pass it to latestSnap) — a temp folder.
export function writeSnapRoot(opts){
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-snap-')), dir = path.join(root, '2026-12-01T000000Z');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'rows.ndjson'), seedRows(opts).map(r => JSON.stringify(r)).join('\n') + '\n');
  return root;
}
