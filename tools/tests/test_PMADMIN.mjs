// test_PMADMIN.mjs <repo> — owner 12/17, on the Estimator's computer (📢 bid portal form "Everything the bid portal needs", People tab):
//   "He should be able to add admin as PMs too … not just those 2." + "It also has already been in front of [the Owners]. They approved
//   the job for [the Estimator] to bid."
// Made-up people with those ROLES (2 PMs, 2 Admins = Owner 1 / Owner 2, 1 Estimator); the page's portform block runs in a node vm.
//   1. the PM picker lists the 2 PMs AND the 2 Admins ("· Admin"), for the Estimator (not an admin) too;
//   2. an admin picks an Admin as PM → the lead's PM is that admin (the Leads table reads lead.pm);
//   3. the Estimator saves the form on a lead an Owner already assigned to him for bidding → his PM pick is not held for approval again;
//   4. the Estimator saves on a lead nobody approved → still held ("waiting for Owner approval").
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PMADMIN.mjs <repo>
import path from 'path'; import fs from 'fs'; import vm from 'vm';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const REPO = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } }
const HTML = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
function scriptById(id){ const i = HTML.indexOf('<script id="' + id + '">'); if (i < 0) throw new Error('no ' + id); return HTML.slice(HTML.indexOf('>', i) + 1, HTML.indexOf('</script>', i)); }
const D = '@example.test';
const P = {
  pm1: { id: 'u1', name: 'Demo Pmone', email: 'pm1' + D, role: 'Project Manager', active: true },
  pm2: { id: 'u2', name: 'Demo Pmtwo', email: 'pm2' + D, role: 'Project Manager', active: true },
  a1: { id: 'u3', name: 'Demo Adminone', email: 'a1' + D, role: 'Admin', title: 'Owner 1', payType: 'owner', active: true },
  a2: { id: 'u4', name: 'Demo Admintwo', email: 'a2' + D, role: 'Admin', title: 'Owner 2', payType: 'owner', active: true },
  est: { id: 'u5', name: 'Demo Estim', email: 'est' + D, role: 'Estimator', active: true },
  off: { id: 'u6', name: 'Demo Officer', email: 'off' + D, role: 'Office', active: true } };
function page(meU){
  const el = () => ({ style: {}, classList: { add(){}, remove(){}, contains(){ return false; } }, setAttribute(){}, getAttribute(){ return null; }, appendChild(){}, addEventListener(){}, querySelector(){ return null; }, querySelectorAll(){ return []; }, remove(){} });
  const document = { hidden: true, readyState: 'complete', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener(){}, createElement: el, head: el(), body: el(), documentElement: el() };
  const W = { _crm: { users: Object.values(P), leads: [], projects: [] }, console: { log(){}, warn(){}, error(){} }, document, Promise, Date, JSON, Math, String, Array, Object, RegExp, Number, Boolean, Error, isFinite, parseInt, parseFloat, encodeURIComponent,
    localStorage: { getItem: () => null, setItem(){}, removeItem(){} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout(){}, clearInterval(){}, addEventListener(){}, dispatchEvent(){}, CustomEvent: function(){}, location: { hash: '' }, MutationObserver: function(){ this.observe = () => {}; } };
  W.window = W; W.self = W;
  W._gcMeNow = { name: meU.name, email: meU.email };
  W.__GC_AUTH__ = { email: () => meU.email, isAdmin: () => meU.role === 'Admin' };
  W._setLeads = f => { W._crm.leads = f(W._crm.leads); };
  W._setProjects = f => { W._crm.projects = f(W._crm.projects); };
  vm.createContext(W);
  vm.runInContext(scriptById('gc-patch-portform'), W);
  return W;
}
const tick = () => new Promise(r => setTimeout(r, 5));
(async () => {
  console.log('1. the PM picker');
  const We = page(P.est);
  const l1 = We._gcPortForm.people('pm', '');
  const names = l1.map(x => x.name);
  ok([P.pm1, P.pm2, P.a1, P.a2].every(u => names.includes(u.name)), 'the Estimator\'s PM picker shows both PMs and both Admins', l1);
  ok(l1.filter(x => x.tag === 'Admin').length === 2 && l1.filter(x => x.tag === 'PM').length === 2, 'labelled "· PM" / "· Admin"', l1);
  ok(!names.includes(P.est.name) && !names.includes(P.off.name), 'not the estimator-only person or the office', names);

  console.log('2. an admin picks an Admin as PM');
  const Wa = page(P.a1);
  Wa._crm.leads = [{ id: 'L1', name: 'Sample Fire Station Egress Addition', type: 'Commercial', estimator: P.est.name }];
  await Wa._gcPortForm.saveWho({ kind: 'L', id: 'L1' }, P.est.name, P.a2.name); await tick();
  const L1 = Wa._crm.leads[0];
  ok(L1.pm === P.a2.name && !L1.pmPending, 'the lead\'s PM is the Admin (the Leads table shows lead.pm)', L1);

  console.log('3. the Estimator on a lead the Owners already assigned to him');
  const We2 = page(P.est);
  We2._crm.leads = [{ id: 'L2', name: 'Sample Fire Station Egress Addition', type: 'Commercial', estimator: P.est.name, assignedBy: P.a1.name, assignedByAdmin: true, assignedAt: '2026-12-16T15:00:00Z' }];
  await We2._gcPortForm.saveWho({ kind: 'L', id: 'L2' }, P.est.name, P.pm1.name); await tick();
  const L2 = We2._crm.leads[0];
  ok(L2.pm === P.pm1.name && !(L2.pmPending && L2.pmPending.name), 'his PM pick is saved — not held for a second approval', L2);

  console.log('4. the Estimator on a lead nobody approved');
  const We3 = page(P.est);
  We3._crm.leads = [{ id: 'L3', name: 'Sample Library Roof', type: 'Commercial', estimator: P.est.name, assignedBy: P.est.name }];
  await We3._gcPortForm.saveWho({ kind: 'L', id: 'L3' }, P.est.name, P.pm2.name); await tick();
  const L3 = We3._crm.leads[0];
  ok(!L3.pm && L3.pmPending && L3.pmPending.name === P.pm2.name, 'still held: "PM picked — waiting for Owner approval"', L3);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
