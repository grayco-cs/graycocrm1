// Made-up company data in the shape of a gc_kv mirror ([{ key, value, updated_at }]) for the tests that used to read a
// real-data mirror. Nothing here is real: demo people (the offline harness's sign-in accounts), demo jobs, leads, invoices,
// schedule rows. fakeMirrorFile() writes it to os.tmpdir() and returns the path.
import fs from 'fs'; import os from 'os'; import path from 'path';

const DAY = 864e5;
export function fakeMirrorRows(now = Date.now()){
  const iso = d => new Date(d).toISOString();
  const ymd = d => iso(d).slice(0, 10);
  const ago = n => iso(now - n * DAY);
  const users = [
    { id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
    { id: 'u2', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true, phone: '9015550101' },
    { id: 'u3', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Manager', active: true },
    { id: 'u4', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', payType: 'commission', active: true, phone: '9015550111' },
    { id: 'u5', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true },
    { id: 'u6', name: 'Demo Crew', email: 'crew@grayco-cs.com', role: 'Superintendent', active: true }];
  const streets = ['Demo St', 'Sample Ave', 'Test Rd', 'Example Ln', 'Mock Dr', 'Fake Blvd'];
  const towns = ['Bartlett TN', 'Cordova TN', 'Germantown TN', 'Collierville TN', 'Lakeland TN', 'Arlington TN'];
  const kinds = ['Kitchen Remodel', 'Roof Replacement', 'Bath Remodel', 'Water Loss', 'Siding', 'Deck'];
  const projects = [], invs = [], leads = [], schedule = [];
  for (let i = 0; i < 24; i++) {
    const id = 'FP' + (i + 1), po = 'PO-' + (3001 + i), amt = 5000 + i * 750;
    const st = i < 14 ? 'Active' : i < 20 ? 'In Progress' : 'Completed';
    projects.push({ id, po, autoPO: po, name: 'Demo ' + kinds[i % kinds.length] + ' ' + (i + 1), client: 'Sample Customer ' + (i + 1),
      address: (100 + i) + ' ' + streets[i % streets.length] + ', ' + towns[i % towns.length], pm: 'Demo PM', estimator: 'Demo Estimator',
      superintendent: 'Demo Crew', status: st, contract: amt, contractSigned: true, pct: (i * 7) % 100, createdAt: ago(40 - i), updatedAt: ago(i % 9) });
    invs.push({ id: 'FI' + (i + 1), pid: id, type: 'client', num: String(5001 + i), amt: Math.round(amt / 2), status: i % 3 ? 'paid' : 'sent',
      date: ymd(now - (i % 25) * DAY), paidAt: i % 3 ? ago(i % 25) : '' });
    schedule.push({ id: 'FS' + (i + 1), pid: id, projectId: id, title: 'Work day — ' + projects[i].name, start: ymd(now + ((i % 10) - 3) * DAY),
      end: ymd(now + ((i % 10) - 3) * DAY), crew: 'Demo Crew', type: 'work', createdAt: ago(5) });
  }
  for (let i = 0; i < 30; i++) {
    leads.push({ id: 'FL' + (i + 1), name: kinds[i % kinds.length] + ' estimate', client: 'Sample Lead ' + (i + 1), phone: '90155520' + String(10 + i),
      email: 'lead' + (i + 1) + '@example.com', address: (500 + i) + ' ' + streets[i % streets.length] + ', ' + towns[i % towns.length],
      stage: i < 10 ? 'New Lead' : i < 20 ? 'Estimate Sent' : i < 25 ? 'Won' : 'Lost', source: ['Website', 'Google', 'Referral', 'Angi'][i % 4],
      pm: 'Demo PM', estimator: 'Demo Estimator', createdAt: ago(i), updatedAt: ago(i / 2) });
  }
  const reviews = [1, 2, 3].map(i => ({ id: 'FR' + i, name: 'Sample Reviewer ' + i, stars: 5, text: 'Great demo work.', at: ago(i * 3) }));
  const kv = { users, projects, invs, leads, schedule, reviews, cos: [], punch: [], timesheets: [], subs: [], vendors: [], expenses: [] };
  return Object.keys(kv).map(key => ({ key, value: kv[key], updated_at: iso(now) }));
}
export function fakeMirrorFile(name = 'fake_mirror', now){
  const dir = path.join(os.tmpdir(), 'gc-test-seed'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, name + '.json'); fs.writeFileSync(f, JSON.stringify(fakeMirrorRows(now)));
  return f;
}
