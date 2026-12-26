// test_BRAINNOMONEY_fn.mjs <build-dir> — a superintendent, an Assistant PM and a field hand ask the Business Brain about a job: no amount
// comes back from any tool, the Assistant PM can ask about every job, a PM and the office keep their numbers, and the page never takes
// the Brain's window for a window about subs. Real server code and page rule; made-up records only.
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { createRequire } from 'module';
const B = path.resolve(process.argv[2] || '.'), BT = createRequire(import.meta.url)(path.join(B, 'netlify/functions/_lib/brain-tools.js'));
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 420))); };
const P = (name, role) => ({ id: name, name, email: name.toLowerCase().replace(' ', '.') + '@example.test', role, active: true });
const users = [P('Sam Super', 'Superintendent'), P('Ann Apm', 'Assistant Project Manager'), P('Fred Field', 'Field Technician'), P('Pat Manager', 'Project Manager'), P('Olive Office', 'Office Manager')];
const raw = { users,
  projects: [{ id: 'j1', name: 'Demo Clinic', client: 'Demo Health', status: 'active', pm: 'Pat Manager', superintendent: 'Sam Super', estimator: 'Fred Field', contract: 48250, deposit: 4825, autoPO: '26-101', address: '12 Sample Rd', startDate: '2026-12-01', endDate: '2027-02-01', scope: 'New walls. Contract is $48,250.', updates: [{ at: '2026-12-20', by: 'Pat Manager', text: 'Customer paid 12,345 today, start Monday 8 AM' }] }, { id: 'j2', name: 'Other Shop', status: 'active', pm: 'Someone Else', contract: 77000 }],
  invs: [{ id: 'i1', pid: 'j1', type: 'client', amt: 12345, status: 'sent', date: '2026-12-10' }], expenses: [{ id: 'e1', pid: 'j1', amt: 9100, category: 'Materials' }], cos: [{ id: 'c1', pid: 'j1', desc: 'Extra door', amt: 650, status: 'approved' }],
  estimates: [{ id: 'est1', pid: 'j1', totalCharge: 48250, totalCost: 30300, lines: [{ desc: 'Framing', total: 5150 }] }], leads: [{ id: 'l1', name: 'Demo lead', pm: 'Sam Super', estVal: 99000, bidDue: '2026-12-28' }], schedule: [{ id: 's1', pid: 'j1', date: '2026-12-29', title: 'Framing starts' }], gc_office_tasks: [] };
const MON = /48,?250|4,?825|12,?345|9,?100|\b650\b|30,?300|5,?150|77,?000|99,?000|marginPct":\d/;
const ask = u => { const v = BT.viewerOf({ ok: true, email: u.email, role: 'staff', name: u.name }, users), d = BT.scope(raw, v); const all = {}; Object.keys(BT.T).forEach(t => { all[t] = BT.runTool(t, { job: 'Demo Clinic', query: 'Demo' }, d, '2026-12-26T12:00:00Z'); }); return { v, d, all, tools: BT.toolDefs(v).map(t => t.name) }; };
for (const u of users.slice(0, 3)) {
  const r = ask(u), bad = Object.keys(r.all).filter(k => MON.test(JSON.stringify(r.all[k]))); ok(u.role + ': no tool gives an amount', !bad.length, bad.map(k => [k, r.all[k]]));
  ok(u.role + ': nor do the records behind the tools', !MON.test(JSON.stringify([r.d.jobs, r.d.leads, r.d.invoices, r.d.expenses, r.d.cos, r.d.estimates])), r.d.jobs);
  ok(u.role + ': the money tools are not offered', !r.tools.some(t => /money|receiv|estimate|payroll|source/.test(t)) && r.tools.includes('job_detail'), r.tools);
  const j = r.all.job_detail; ok(u.role + ': the job itself still answers (dates, schedule, notes, address)', j.name === 'Demo Clinic' && j.end === '2027-02-01' && j.upcomingSchedule.length === 1 && /start Monday 8 AM/.test(j.recentNotes[0].text) && j.address === '12 Sample Rd', j);
}
for (const u of users.slice(0, 3)) { const r = ask(u), z = JSON.stringify([r.all.find_jobs, r.all.job_detail, r.all.portfolio]); ok(u.role + ': no "$0 cost to date" and no "no change orders" (left out, not empty)', !/costToDate|changeOrders|pendingCOs|"[A-Za-z]*(COs|ToDate)"/.test(z), z); }
/* a role an admin created counts as the role it is based on */
{ const roles = { v: 1, roles: { r_site: { id: 'r_site', name: 'Site Boss', base: 'Superintendent', createdAt: '1' }, r_lead: { id: 'r_lead', name: 'Regional Builder', base: 'Project Manager', createdAt: '2' }, r_help: { id: 'r_help', name: 'Job Helper', base: 'Assistant Project Manager', createdAt: '3' } } };
  const v = (name, role) => { const u = P(name, role); return BT.viewerOf({ ok: true, email: u.email, role: 'staff', name }, users.concat([u]), { gc_roles: roles }); };
  ok('a created role based on Project Manager sees money', v('Rita Region', 'Regional Builder').noMoney === false, v('Rita Region', 'Regional Builder')); ok('… based on Superintendent sees none', v('Steve Site', 'Site Boss').noMoney === true);
  const h = v('Hal Helper', 'Job Helper'); ok('… based on Assistant PM: none, but every job', h.noMoney === true && h.everyJob === true, h); ok('a role nobody knows sees none', v('Uma Unknown', 'Wizard').noMoney === true);
  ok('the server reads the created roles for it', BT.KEYS.includes('gc_roles') || /gc_roles/.test(fs.readFileSync(path.join(B, 'netlify/functions/brain.js'), 'utf8'))); }
ok('the Assistant PM can ask about every job', ask(users[1]).d.jobs.length === 2); ok('the superintendent only about his own', ask(users[0]).d.jobs.length === 1);
{ const m = ask(users[3]), o = ask(users[4]); ok('a PM keeps the numbers of his job', m.all.job_detail.contract === 48250 && m.all.job_detail.invoiced === 12345 && m.d.jobs.length === 1 && m.tools.includes('receivables'), m.all.job_detail); ok('the office too', o.all.job_detail.contract === 48250 && o.d.jobs.length === 2); }
const L = fs.readFileSync(path.join(B, 'index.html'), 'utf8').split('\n'), a = L.findIndex(x => x.startsWith('function aboutSubs(')), b = L.findIndex((x, i) => i > a && x === '}'), one = re => L.filter((x, i) => i > a - 400 && i < a && re.test(x)).pop();
const c = {}; vm.runInNewContext("function s(v){return v==null?'':String(v).trim()} function unname(t){return String(t||'')}\n" + one(/^var WIN_OK =/) + '\n' + one(/^var TITLE_CUST =/) + '\n' + L.slice(a, b + 1).join('\n') + '\nthis.f=aboutSubs;', c);
ok('the page keeps hiding amounts in the Brain window after "What did the subs bid …?"', c.f({ id: 'gcb-ov', innerText: '🧠\nBusiness Brain\nLive CRM data · Sam Super\n❓ Help\nNew chat\n✕\nWhat did the subs bid on Demo Clinic?\nDemo Clinic: contract $48,250' }) === false); ok('… and still leaves a real sub bid window alone', c.f({ id: 'x', innerText: 'Sub bids — Demo Clinic\nABC Framing $5,000' }) === true);
console.log('BRAINNOMONEY: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
