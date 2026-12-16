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

/* a made-up lead corpus (320 leads + 40 customers) for the spam / gibberish detector's "no false positives" check: ordinary
   names (some with Mc / Mac / De / O' / hyphens / middle initials), local addresses, short and long plain-English requests */
export function fakeLeadRows(){
  const first = ['James', 'Mary', 'Robert', 'Patricia', 'John', 'Jennifer', 'Michael', 'Linda', 'David', 'Elizabeth', 'William', 'Barbara', 'Richard', 'Susan',
    'Joseph', 'Jessica', 'Thomas', 'Sarah', 'Charles', 'Karen', 'Christopher', 'Lisa', 'Daniel', 'Nancy', 'Matthew', 'Betty', 'Anthony', 'Margaret', 'Mark', 'Sandra',
    'DeShawn', 'LaToya', 'Jose', 'Maria', 'Nguyen', 'Xavier', 'Zoe', 'Bo', 'Al', 'Ty'];
  const last = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson',
    'Anderson', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'McDonald', 'MacKenzie', "O'Brien", 'DeLaRosa', 'Smith-Jones', 'Vanderbilt', 'Xu', 'Ng', 'Okafor', 'Washington'];
  const towns = ['Memphis, TN', 'Bartlett, TN', 'Cordova, TN', 'Germantown, TN', 'Collierville, TN', 'Lakeland, TN', 'Arlington, TN', 'Millington, TN', 'Southaven, MS', 'Olive Branch, MS', 'West Memphis, AR'];
  const streets = ['Poplar Ave', 'Summer Ave', 'Walnut Grove Rd', 'Germantown Pkwy', 'Kirby Rd', 'Stage Rd', 'Raleigh LaGrange Rd', 'Goodlett Farms Pkwy', 'Elm St', 'Oak Hollow Cv'];
  const asks = ['Need a roof estimate after the storm, a few shingles are missing.', 'Water leak under the kitchen sink, floor is soft.', 'Looking to remodel our master bath — walk-in shower.',
    'Can someone look at hail damage? Insurance adjuster is coming Friday.', 'Siding is coming loose on the back of the house.', 'We want a quote for a new deck, about 12x16.',
    'Basement flooded last night, need water removal ASAP.', 'Mold in the bathroom ceiling, how much to fix?', 'Gutters need replacing, two story house.',
    'Commercial tenant finish, 2,400 sq ft office space. Plans attached.', 'Please call me about drywall repair in two bedrooms.', 'Fire damage in the garage, insurance claim #A12-3345.',
    'Kitchen cabinets and countertops — what would that run?', 'Tree fell on the carport.', 'Need an estimate', 'roof leak', 'Hi, can you call me back? Thanks!',
    'Interested in new windows for the whole house (14 windows).', 'Our HOA requires the fence repaired by the 30th.', 'Ceiling stain growing in the living room after rain.'];
  const rows = [], cust = [];
  for (let i = 0; i < 320; i++) {
    const f = first[i % first.length], l = last[(i * 7) % last.length], mid = i % 9 === 0 ? ' ' + 'ABCDEFGHJKLMNPRSTW'[i % 18] + '.' : '';
    const n = f + mid + ' ' + l, town = towns[i % towns.length];
    rows.push({ id: 'FAKE-L' + i, name: (i % 5 === 0 ? 'Roof — ' : i % 5 === 1 ? 'Water loss — ' : '') + n, contactName: n, client: n,
      address: (100 + (i * 37) % 9800) + ' ' + streets[i % streets.length], city: town.split(', ')[0], state: town.split(', ')[1],
      message: asks[i % asks.length], email: (f + '.' + l).toLowerCase().replace(/[^a-z.]/g, '') + (i % 3 ? '@gmail.com' : i % 3 === 1 ? '@yahoo.com' : '@outlook.com'),
      company: i % 11 === 0 ? l + ' Property Management LLC' : '' });
  }
  for (let i = 0; i < 40; i++) cust.push({ id: 'FAKE-C' + i, name: first[(i * 3) % first.length] + ' ' + last[(i * 5) % last.length], address: (200 + i) + ' ' + streets[i % streets.length] + ', ' + towns[i % towns.length] });
  return [{ key: 'leads', value: rows }, { key: 'customers', value: cust }];
}
export function fakeLeadFile(){
  const dir = path.join(os.tmpdir(), 'gc-test-seed'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'fake_leads.json'); fs.writeFileSync(f, JSON.stringify(fakeLeadRows())); return f;
}
