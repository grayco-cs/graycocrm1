// CANCELONCE (12/22): a PM on a phone cancels an appointment — one question, then it is really off, also after a reload. Made-up data.
// test_PMFIELD.mjs <build-dir> — patch PMFIELD: GrayCo Field for PMs and the admin, on an iPhone (390x844, iPhone UA, touch).
//   A. node: the bar hook for every role (✅ Approvals bottom-left, 🏠 Home in the middle; 4-button bars keep Home left; Office gets 📸),
//      window._gcPayKind (commission / hourly / salary — PMs and admins are commission), the sections hook.
//   B. the CRM (offline harness, made-up data):
//      · PM: the bar · the home dashboard (Today · quick actions · Needs you · This week, big tap targets) · no 🤒 Call in sick /
//        ⏰ Running late anywhere, no clock nags · 📅 New appointment (a lead) → saved to the cloud schedule → on My Schedule →
//        on the Desk (a second browser, same cloud) → reload keeps it · edit / move · cancel · 🛠 Schedule work (a sub, 4 work days,
//        one group; patch SUBCONFIRM offers the sub) · a PM cannot schedule on / change another PM's job · ✏️ Update job in 3 taps
//        (stage + note saved on the job) · every quick tile and bar button opens something, Home brings the dashboard back.
//      · Nick (admin): the bar, the dashboard (company Today, the admin tiles), This week — the close rate counts jobs made from
//        leads as won and stale clean-ups not as lost; every number opens its list; a payroll / commission approval only under
//        Needs you and only for the admin; schedules work on any job; the job cards say "Customer portal"; 📋 Copy portal link.
//      · a Mitigation PM (limited to GrayCo Mitigation) and an Environmental PM: the same bar, the dashboard with their job-type tiles
//        (💧 Drying logs due · 🌀 Equipment out · 📄 Paperwork due), only their company's jobs and schedule, New appointment / Schedule
//        work / Update job on their jobs (the work carries the job's company).
//      · Office Manager (salary, no commission, limited to Mitigation): 🤒 Call in sick and ⏰ Running late are offered; the schedule
//        she sees is Mitigation's only.
// Usage: node test_PMFIELD.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import vm from 'vm';
/* patch APPTINFO: "✅ Before you book" on a new appointment for a lead / a new customer — fill what it still asks for (customer type, first +
   last name, mobile or e-mail, street / city / ZIP, type of work); the new-customer boxes are written from it. Returns false when it is not there. */
const aiFill = async (page, sc, v = {}) => {
  const P = sc + ' .gcai'; if (!(await page.locator(P).count())) return false;
  const D = Object.assign({ kind: 'homeowner', first: 'Demo', last: 'Person', phone: '(901) 555-0199', street: '1 Demo St', city: 'Memphis', zip: '38133', trade: 'Roofing' }, v);
  if (!(await page.locator(P + ' [data-gcai-kind][aria-pressed="true"]').count())) { await page.locator(P + ' [data-gcai-kind="' + D.kind + '"]').click(); await page.waitForTimeout(150); }
  for (const f of ['first', 'last', 'company', 'phone', 'email', 'street', 'city', 'zip']) { const L = page.locator(P + ' [data-gcai-f="' + f + '"]'); if (D[f] && await L.count() && (v[f] !== undefined || !(await L.inputValue()))) await L.fill(D[f]); }
  const T = page.locator(P + ' [data-gcai-f="trade"]'); if (await T.count() && !(await T.inputValue())) await T.selectOption(D.trade);
  await page.waitForTimeout(300); return true;
};
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_PMFIELD.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM'), OFFICE = acct('Office Demo'), MITPM = acct('Demo Estimator');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });   /* the phone's day (the harness browser runs on Chicago time), not the test machine's */
const TOK = 'A'.repeat(43);
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true, phone: '9015550111' },
  { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office Manager', payType: 'salary', active: true, companies: ['mitigation'] },
  { id: 'u3', name: 'Sam Mitig', email: MITPM, role: 'Mitigation Project Manager', payType: 'salary_commission', active: true, companies: ['mitigation'] },
  { id: 'u6', name: 'Molly Tech', role: 'Mitigation Technician', payType: 'hourly', active: true, companies: ['mitigation'] },
  { id: 'u5', name: 'Hourly Helper', role: 'Laborer', payType: 'hourly', active: true }]);
H.cset('projects', [
  { id: 'P1', po: 'PO-3001', name: 'Kitchen - Maple', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contract: 30000, contractSigned: true, updatedAt: ago(1), portalUrl: 'https://crm.example.test/portal.html#t=' + TOK },
  { id: 'P2', po: 'PO-3002', name: 'Roof - Oak', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Roofing', pm: 'Demo PM', status: 'In Progress', contract: 15000, contractSigned: true, updatedAt: ago(2) },
  { id: 'M1', name: 'Water loss - Birch', client: 'Sample Insured M', address: '404 Demo Ct', type: 'Water Damage', companyId: 'mitigation', pm: 'Sam Mitig', mitTech: 'Molly Tech', status: 'active', updatedAt: ago(1) },
  { id: 'M2', name: 'Fire - Cedar', client: 'Sample Insured F', address: '505 Demo Ct', type: 'Fire Damage', companyId: 'mitigation', pm: 'Sam Mitig', status: 'active', updatedAt: ago(2) },
  { id: 'E1', name: 'Lead trim - Pine', client: 'Sample Owner E', address: '606 Demo Ct', type: 'Environmental', companyId: 'environmental', notes: 'House built 1962 — lead paint on the window trim', pm: 'Sam Mitig', status: 'Pending', updatedAt: ago(1) },
  { id: 'P3', po: 'PO-3003', name: 'Office TI - Elm', client: 'Sample Biz', address: '303 Demo Blvd', type: 'Commercial TI', pm: 'Other PM', status: 'Active', contract: 90000, contractSigned: true, updatedAt: ago(3) }]);
H.cset('subs', [{ id: 'S1', name: 'Demo Drywall Co', company: 'Demo Drywall Co', trade: 'Drywall', phone: '9015550200' }, { id: 'S2', name: 'Sample Electric', trade: 'Electrical' }]);
H.cset('schedule', [
  { id: 'SCHa', pid: 'P1', title: 'Demo cabinets', date: ymd(0), time: '8:00 AM', vendor: 'Sample Electric', assignee: 'Sample Electric', type: 'work', scope: 'company', updatedAt: ago(1) },
  { id: 'SCHb', pid: 'P3', title: 'Framing', date: ymd(0), time: '7:00 AM', vendor: 'Sample Electric', type: 'work', scope: 'company', updatedAt: ago(1) },
  { id: 'SCHm', pid: 'M1', title: 'Dehu check', date: ymd(0), time: '9:00 AM', assignee: 'Molly Tech', type: 'work', scope: 'company', companyId: 'mitigation', updatedAt: ago(1) },
  { id: 'SCHe', pid: 'E1', title: 'Containment set-up', date: ymd(1), time: '8:00 AM', assignee: 'Sam Mitig', type: 'work', scope: 'company', companyId: 'environmental', updatedAt: ago(1) },
  { id: 'SCHc', pid: 'P2', title: 'Walkthrough — Sample Homeowner B', date: ymd(2), time: '2:00 PM', assignee: 'Demo PM', type: 'appointment', scope: 'company', updatedAt: ago(1) }]);
H.cset('leads', [
  { id: 'L1', name: 'Bath remodel', client: 'Lead Person A', pm: 'Demo PM', stage: 'New Lead', createdAt: ago(1), followUpDate: ymd(-2), address: '9 Lead Ln' },
  { id: 'L2', name: 'Deck', client: 'Lead Person B', pm: 'Demo PM', stage: 'Won', converted: true, convertedAt: ago(5), createdAt: ago(20) },
  { id: 'L3', name: 'Siding', client: 'Lead Person C', stage: 'Lost', lostAt: ago(3), createdAt: ago(30) },
  { id: 'L4', name: 'Old one', client: 'Lead Person D', stage: 'Lost', lostReason: 'old / stale', lostAt: ago(1), createdAt: ago(300) },
  { id: 'L5', name: 'Porch', client: 'Lead Person E', status: 'converted', converted: true, convertedAt: ago(10), jobId: 'P1', createdAt: ago(40) },
  { id: 'L7', name: 'Biohazard clean-up', client: 'Lead Person G', type: 'Trauma / biohazard', companyId: 'environmental', pm: 'Sam Mitig', stage: 'New Lead', createdAt: ago(0) },
  { id: 'L6', name: 'Warehouse TI bid', client: 'Sample GC Inc.', type: 'Commercial', stage: 'Lost', lostAt: ago(2), createdAt: ago(25) }]);
H.cset('invoices', [{ id: 'INV1', num: '1001', pid: 'P1', client: 'Sample Homeowner A', amt: 10000, date: ymd(-20), status: 'sent', payments: [{ date: ymd(0), amt: 4000 }] }]);
H.cset('projectDocs', []); H.cset('punch', []); H.cset('timesheets', []);
H.cset('gc_claims', [{ id: 'CL1', projectId: 'M1', title: 'Water loss - Birch', phase: 'Work', scope: 'mitigation', jobType: 'water', carrier: 'Sample Carrier', claimNumber: 'D-100', createdAt: ago(2), updatedAt: ago(0),
  equipment: [{ id: 'e1', kind: 'airmover', room: 'Basement', qty: 4, placedAt: ago(2) }, { id: 'e2', kind: 'dehu', room: 'Basement', qty: 1, placedAt: ago(2) }],
  moisture: [{ id: 'm1', room: 'Basement', material: 'Drywall', point: 'N1', reading: 30, goal: 12, date: ymd(-2) }] }]);

const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
const c = await H.computer('cancel', { build, mobile: true, init: IPHONE }); let popups = 0; c.page().on('dialog', () => popups++);
await H.signIn(c, PM, 9000);
await H.waitFor(c, () => window._gcPmField && (window._crm && window._crm.schedule || []).some(x => x && x.id === 'SCHc'), null, 60000);
await sleep(1500); await c.ev(() => window._gcPmField.item('SCHc')); await sleep(600);
await c.page().locator('.gc-pmf-sheet [data-pmf-a="cancel"]').first().tap(); await sleep(700);
ok(await c.ev(() => /It comes off the schedule for everyone/.test(document.body.innerText)), 'one tap on Cancel asks once');
if (process.env.SHOT) await c.page().screenshot({ path: process.env.SHOT });
await c.page().getByText('🗑 Cancel it', { exact: true }).first().tap({ timeout: 6000 }).catch(() => {});
let off = false; for (let i = 0; i < 80 && !off; i++) { await sleep(500); off = !(H.cget('schedule') || []).some(x => x.id === 'SCHc' && !x.deleted); }
ok(off, 'it is off the schedule in the cloud'); ok((H.cget('schedule') || []).some(x => x.id === 'SCHa'), 'the others stay'); ok(popups === 0, 'no browser pop-up');
await c.goto(); await H.waitFor(c, () => (window._crm && window._crm.schedule || []).length > 2, null, 60000); await sleep(1500);
ok(await c.ev(() => !(window._crm.schedule || []).some(x => x && x.id === 'SCHc')), 'after a reload it stays off');
await c.close().catch(() => {}); console.log('CANCELONCE failed ' + fail); process.exit(fail ? 1 : 0);
