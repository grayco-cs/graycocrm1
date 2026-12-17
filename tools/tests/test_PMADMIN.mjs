// test_PMADMIN.mjs <repo> — owner 12/17, on the Estimator's computer (📢 bid portal form "Everything the bid portal needs", People tab):
//   "He should be able to add admin as PMs too … not just those 2." + "It also has already been in front of [the Owners]. They approved
//   the job for [the Estimator] to bid."
// Made-up people with those ROLES (2 PMs, 2 Admins = Owner 1 / Owner 2, 1 Estimator); the page's portform block runs in a node vm.
//   1. the PM picker lists the 2 PMs AND the 2 Admins ("· Admin"), for the Estimator (not an admin) too;
//   2. an admin picks an Admin as PM → the lead's PM is that admin (the Leads table reads lead.pm);
//   3. the Estimator saves the form on a lead an Owner already assigned to him for bidding → his PM pick is not held for approval again;
//   4. the Estimator saves on a lead nobody approved → still held ("waiting for Owner approval").
//   5. commission with an Admin as the PM: the LEADORIGIN rule unchanged (a PM ticks "my own lead", an Admin approves; another PM
//      cannot), an Admin's own lead stays GrayCo's, the job's PM-share calculation credits the Admin who is the PM;
//   6. 📋 My day: an Admin who is the PM on a live job gets the morning card (his jobs only); an Admin with no jobs of his does not;
//   7. the PM-scoped lists (scopestore): a job / lead with an Admin as PM is his (who[] has his e-mail), he reads everything (scope all),
//      another PM does not read it, and an Admin-PM lead is claimed (never in 🙋 Unclaimed); the server never scopes an Admin (myscope);
//   8. the Estimator pickers (owner: "the estimator only does commercial estimates"): on a residential lead / job a non-admin
//      sees "Estimator only does commercial" (locked bid-portal picker, no Estimator-only names in the drawer / builder lists);
//      an admin still picks the Estimator; a commercial record keeps him for everyone.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PMADMIN.mjs <repo>
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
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
  try { vm.runInContext(scriptById('gc-patch-estres'), W); } catch (e) {}   /* patch ESTRES (absent before it) */
  vm.runInContext(scriptById('gc-patch-portform'), W);
  return W;
}
/* the commission script (WHEN COMMISSION IS PAID …) in a vm */
function scriptAround(marker){ const i = HTML.indexOf(marker); if (i < 0) throw new Error('marker not found: ' + marker); const a = HTML.lastIndexOf('<script', i), b = HTML.indexOf('</script>', i); return HTML.slice(HTML.indexOf('>', a) + 1, b); }
function stubW(){
  const el = () => ({ style: {}, classList: { add(){}, remove(){}, contains(){ return false; } }, setAttribute(){}, getAttribute(){ return null; }, appendChild(){}, insertBefore(){}, addEventListener(){}, querySelector(){ return null; }, querySelectorAll(){ return []; }, remove(){}, innerHTML: '', isConnected: true });
  const LS = {};
  const document = { hidden: false, visibilityState: 'visible', readyState: 'complete', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener(){}, createElement: el, head: el(), body: el(), documentElement: el() };
  const W = { console: { log(){}, warn(){}, error(){} }, document, Promise, Date, JSON, Math, String, Array, Object, RegExp, Number, Boolean, Error, Intl, isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    localStorage: { getItem: k => (k in LS ? LS[k] : null), setItem: (k, v) => { LS[k] = String(v); }, removeItem: k => { delete LS[k]; } }, setTimeout: () => 0, setInterval: () => 0, clearTimeout(){}, clearInterval(){}, addEventListener(){}, dispatchEvent(){}, CustomEvent: function(){}, location: { hash: '' }, innerWidth: 1200 };
  W.window = W; W.self = W; return W;
}
function commissionPage(){ const W = stubW(); vm.createContext(W); vm.runInContext(scriptAround('WHEN COMMISSION IS PAID, AND WHAT EACH KIND OF JOB PAYS'), W); return W; }
async function myDayFor(meU, projects, schedule){
  const W = stubW();
  W._crm = { users: Object.values(P), projects, schedule, estimates: [], invoices: [] };
  W.__GC_AUTH__ = { email: () => meU.email, isAdmin: () => meU.role === 'Admin' };
  W.__GC_AI_NOW__ = Date.parse('2026-12-16T13:30:00Z');   /* Wed 7:30 AM Central */
  W.fetch = async () => ({ ok: true, json: async () => ({ ok: true, cfg: null }) });
  vm.createContext(W);
  vm.runInContext(scriptAround('__GC_AUTOIDEAS_CORE__'), W);
  vm.runInContext(scriptAround('W._gcAutoIdeasUI = {'), W);
  if (!W._gcAutoIdeasUI) return { error: 'no _gcAutoIdeasUI' };
  try { return await W._gcAutoIdeasUI.check('test'); } catch (e) { return { error: String(e && e.message || e) }; }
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

  console.log('5. commission with an Admin as the PM (the LEADORIGIN rule unchanged)');
  const LO = require(path.join(REPO, 'netlify', 'functions', '_lib', 'lead-origin.js'));
  const ku = (u, k) => Object.assign({}, u, { kind: k });
  let c1 = LO.atCreate({ id: 'L5', name: 'Sample Neighbor Roof', pm: P.pm1.name, createdAt: '2026-12-16T15:00:00Z' }, ku(P.pm1, 'pm'), { own: true, reason: 'my neighbor' }, { leads: [], customers: [] });
  ok(!c1.refused && LO.ownState(c1.lead) === 'pending', 'a PM ticks "my own lead" → waiting for an admin', c1);
  const d2 = LO.decideOwn(c1.lead, ku(P.pm2, 'pm'), 'approve');
  ok(!d2.ok, 'another PM cannot approve it', d2);
  const d1 = LO.decideOwn(c1.lead, ku(P.a2, 'admin'), 'approve');
  ok(d1.ok && d1.lead.commissionSource === 'self' && LO.ownPm(d1.lead) === P.pm1.name, 'an Admin (Owner 2) approves → the PM\'s own lead (commission source self)', d1.lead && { src: d1.lead.commissionSource, pm: LO.ownPm(d1.lead) });
  const c2 = LO.atCreate({ id: 'L6', name: 'Sample Office Remodel', pm: P.a1.name, createdAt: '2026-12-16T15:00:00Z' }, ku(P.a1, 'admin'), {}, { leads: [], customers: [] });
  ok(!c2.refused && c2.lead.leadOrigin === 'grayco' && c2.lead.pm === P.a1.name, 'an Admin who is the PM: his lead stays a GrayCo lead (the rule unchanged), the Admin stays its PM', c2.lead && { o: c2.lead.leadOrigin, pm: c2.lead.pm });
  const CW = (() => { try { return commissionPage(); } catch (e) { return { error: String(e && e.message || e) }; } })();
  const cj = CW._gcCommissionForJob ? CW._gcCommissionForJob({ id: 'J5', name: 'Sample Office Remodel', pm: P.a1.name, contract: 100000 }, { pm: P.a1.name, revenue: 100000, expenses: 40000 }) : null;
  ok(!!cj && cj.pm === P.a1.name && cj.pmShare > 0, 'the job\'s commission calculation credits the Admin who is the PM (PM share > 0)', cj ? { pm: cj.pm, pmShare: cj.pmShare, key: cj.sourceKey } : CW);

  console.log('6. 📋 My day with an Admin as the PM');
  const job = { id: 'J6', name: 'Sample Church Roof', client: 'Sample Church', pm: P.a1.name, status: 'Active', contract: 50000 };
  const appt = { id: 'S6', projectId: 'J6', date: '2026-12-16', time: '10:00', type: 'Appointment', title: 'Walkthrough with the customer' };
  const md1 = await myDayFor(P.a1, [job], [appt]);
  ok(md1.show === true, 'an Admin who is the PM on a live job gets the morning My day card', md1);
  const md2 = await myDayFor(P.a2, [job], [appt]);
  ok(md2.show !== true, 'an Admin with no job of his own does not', md2);
  const md3 = await myDayFor(P.pm1, [Object.assign({}, job, { pm: P.pm1.name })], [appt]);
  ok(md3.show === true, 'a PM still gets it (unchanged)', md3);
  const AIc = require(path.join(REPO, 'netlify', 'functions', '_lib', 'autoideas.js'));
  const dd = AIc.myDay({ projects: [job, { id: 'J7', name: 'Other', pm: P.pm1.name, status: 'Active' }], schedule: [appt, Object.assign({}, appt, { id: 'S7', projectId: 'J7' })] }, { email: P.a1.email, name: P.a1.name }, { now: Date.parse('2026-12-16T13:30:00Z') });
  ok(dd.appts.length === 1 && dd.appts[0].pid === 'J6', 'his My day lists his own job only', dd.appts);

  console.log('7. the PM-scoped lists (scopestore) with an Admin as the PM');
  const SC = require(path.join(REPO, 'scopestore-core.js'));
  const idx = SC.peopleIndex(Object.values(P), []);
  const who = SC.ownWho({ id: 'J6', pm: P.a1.name }, idx);
  ok(who.indexOf(P.a1.email) >= 0, 'a job with an Admin as PM is his (who[] has his e-mail)', who);
  const accA = { email: P.a1.email, role: 'admin', profile: '', active: true }, accP = { email: P.pm2.email, role: 'staff', profile: 'pm', active: true };
  const row = { kind: 'job', id: 'J6', who: who, cls: 'staff' };
  ok(SC.scopeOf(accA) === 'all' && SC.canRead('all', accA, row), 'the Admin reads it (and everything — scope all)');
  ok(SC.scopeOf(accP) === 'scoped' && !SC.canRead('scoped', accP, row), 'another PM does not read the Admin\'s job');
  ok(SC.queueCard({ id: 'L7', name: 'Sample House', pm: P.a1.name, type: 'Residential' }) === null, 'a lead with an Admin as PM is claimed — never in 🙋 Unclaimed');
  const MS = require(path.join(REPO, 'netlify', 'functions', '_lib', 'myscope.js'));
  ok(MS.person(P.a1, {}, []).scoped === false, 'the server never scopes an Admin (myscope: company-wide alerts)');

  console.log('8. the Estimator pickers on residential leads / jobs');
  const Wpe = page(P.pm1);
  ok(!!Wpe._gcEstPick, 'the page has the estimator-picker rule (window._gcEstPick)');
  if (Wpe._gcEstPick) {
    Wpe._gcOnlyEstimator = u => /^estimator$/i.test(u && u.role);
    const names = [P.pm1.name, P.est.name, P.a1.name];
    ok(Wpe._gcEstPick.filter(names, { type: 'Residential Reno' }).indexOf(P.est.name) < 0, 'a PM on a residential lead: no Estimator-only names');
    ok(Wpe._gcEstPick.filter(names, { type: 'Residential Reno' }, P.est.name).indexOf(P.est.name) >= 0, '…the name already on the record stays (nothing a person set is dropped)');
    ok(Wpe._gcEstPick.filter(names, { type: 'Commercial', isCommercial: true }).indexOf(P.est.name) >= 0, 'a commercial record keeps the Estimator for everyone');
    const Wae = page(P.a1); Wae._gcOnlyEstimator = Wpe._gcOnlyEstimator;
    ok(Wae._gcEstPick.filter(names, { type: 'Residential Reno' }).indexOf(P.est.name) >= 0, 'an admin can still pick the Estimator on a residential record');
    ok(Wpe._gcEstPick.NOTE === 'Estimator only does commercial', 'the note: "Estimator only does commercial"');
  } else for (let i = 0; i < 5; i++) ok(false, 'estimator-picker rule #' + (i + 1));
  const pf = scriptById('gc-patch-portform');
  ok(/kind === 'est' && _rec && W\._gcEstPick && !W\._gcEstPick\.admin\(\) && !W\._gcEstPick\.commercial\(_rec\)/.test(pf) && /W\._gcEstPick\.NOTE/.test(pf), 'the bid-portal form locks its 📐 Estimator picker on a residential record for a non-admin, with the note');
  ok(/W\._gcEstPick\.filter\(ppl, l, a\)/.test(HTML) && /data-estpick="1">' \+ esc\(_estNote\)/.test(HTML), 'the lead drawer\'s picker drops Estimator-only names on a residential lead for a non-admin, with the note');
  ok(/out=window\._gcEstPick\.filter\(out, \{ type: _t \? _t\.value : '' \}/.test(HTML), 'the Estimate Builder\'s Estimator list follows Job type (not Commercial → no Estimator-only names)');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
