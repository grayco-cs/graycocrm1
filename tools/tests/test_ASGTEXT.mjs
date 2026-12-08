// test_ASGTEXT.mjs <build-dir> — patch ASGTEXT, the page (owner 12/8: "When I assign leads to people the PM should get a text for new
// lead"). Made-up data; roles only.
//   A. node (the gc-patch-asgtext block in a sandbox, and the patched hub / BIDMERGE helpers):
//      · stamp(): a held lead assigned by a person → hold "released by assignment" (to, who, when), one "⏳ Hold ended" entry, the
//        assignee's e-mail is the named person's (the suggested estimator's e-mail left behind is replaced)
//      · the watcher: a lead I assigned → ONE bid-inbox ?notify=1 { manual: true } with the stamped lead; again / a re-render → none;
//        reassigned → the new person once; automatic / someone else's / 📤 Send to PM → none; a co-assignee I added → once
//      · duplicate activity: (type, text, at) duplicates collapse on read and on every list write (window._setLeads), order kept;
//        the hub's logAct and BIDMERGE fromItem never append one twice
//      · the patch is idempotent ("already patched")
//   B. the CRM (offline harness): a held commercial plan-room lead with 5× "Assigned to" and 3× "+1 GC" duplicates → the panel shows
//      one of each; assigned in the lead panel → saved with the hold released, the person's e-mail, ONE "Assigned to" entry, reported
//      with manual: true; a held text in the text log → "⏳ text to <name> held until 7 AM (quiet hours)" on the lead; a commercial
//      roofing bid: the routing pass adds no PM, the Owner sees "💡 Suggested: send to the roofing manager", one tap adds him (by the
//      Owner) and reports him once with manual: true (the server texts him).
// Usage: node tools/tests/test_ASGTEXT.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs; GC_NO_BROWSER=1 → A only)
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(process.argv[2] || path.join(HERE, '../..'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep0 = ms => new Promise(r => setTimeout(r, ms));
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');

console.log('A. node');
const blk = /<script id="gc-patch-asgtext">([\s\S]*?)<\/script>/.exec(html);
ok(!!blk && html.split('__GC_PATCH_ASGTEXT__').length - 1 >= 2, 'the ASGTEXT block is in index.html');
const iso = ms => new Date(ms).toISOString(), NOW = Date.now();
const ME = { name: 'Office Admin', email: 'admin1@grayco-cs.com' };
const USERS = [ME, { name: 'Owner Two', email: 'owner2@grayco-cs.com' }, { name: 'Senior Est', email: 'est@grayco-cs.com' }, { name: 'Field PM', email: 'fpm@grayco-cs.com' }];
let LEADS = [], POSTS = [], STORE = {}, SETTER_CALLS = 0;
const W = { document: { hidden: false, addEventListener(){} }, console: { log(){} }, setTimeout: () => 0, setInterval: () => 0, addEventListener(){}, Promise, JSON, Date, Math, Object, Array, String, WeakMap,
  localStorage: { getItem: k => STORE[k] == null ? null : STORE[k], setItem: (k, v) => { STORE[k] = String(v); } },
  __GC_AUTH__: { email: () => ME.email }, _crm: { users: USERS },
  fetch: (url, o) => { POSTS.push({ url, body: JSON.parse(o.body) }); return Promise.resolve({ json: () => Promise.resolve({ ok: true }) }); },
  _gcLeadsHubKit: { all: () => LEADS, setLeads: mut => { const n = mut(LEADS.slice()); if (Array.isArray(n)) LEADS = n; return Promise.resolve(!!n); } } };
let REACT = [];
W._setLeads = function(arg){ SETTER_CALLS++; REACT = typeof arg === 'function' ? arg(REACT) : arg; };
vm.createContext(W); vm.runInContext('(function(window){' + blk[1] + '})(this)', W);
const A = W._gcAsgText;
ok(!!A && typeof W._gcActUniq === 'function', 'window._gcAsgText + window._gcActUniq');
const HOLD = { k: 'bid', field: 'estimator', label: 'Senior Estimator', name: 'Senior Est', email: 'est@grayco-cs.com', state: 'held', at: iso(NOW - 7 * 3600e3), until: iso(NOW + 3 * 3600e3) };
{
  const l = { id: 'L1', estimator: 'Owner Two', estimatorEmail: 'est@grayco-cs.com', pm: '', assignedAt: iso(NOW), assignedBy: ME.name, hold: Object.assign({}, HOLD), activity: [] };
  A.stamp(l, 'Owner Two', ME.name); A.stamp(l, 'Owner Two', ME.name);
  ok(l.hold.state === 'released by assignment' && l.hold.to === 'Owner Two' && l.hold.doneBy === ME.name && l.hold.doneAt === l.assignedAt && l.hold.was === 'held', 'stamp: the hold is released by the assignment (to, who, when)', l.hold);
  ok(l.activity.filter(a => /Hold ended — released by assignment to Owner Two \(suggested: Senior Est\)/.test(a.text)).length === 1, '…one "⏳ Hold ended" entry (stamped twice → still one)', l.activity);
  ok(l.estimatorEmail === 'owner2@grayco-cs.com', 'the e-mail is the named person\'s, not the suggested estimator\'s left behind', l.estimatorEmail);
  const m = { id: 'L1b', estimator: 'Owner Two', hold: Object.assign({}, HOLD, { state: 'manual' }), activity: [] };
  A.stamp(m, 'Owner Two', ME.name);
  ok(m.hold.state === 'released by assignment' && m.activity.length === 0, 'a hold the import marked "manual" reads "released by assignment" (no extra entry)', m);
}
/* the watcher */
const run = async () => { A.scan(); for (let i = 0; i < 20; i++) await sleep0(5); };
LEADS = [
  { id: 'L2', name: 'Clinic reno', type: 'Commercial Reno', estimator: 'Owner Two', estimatorEmail: 'est@grayco-cs.com', assignedAt: iso(NOW - 60e3), assignedBy: ME.name, hold: Object.assign({}, HOLD), activity: [{ type: 'assign', text: 'Assigned to Owner Two', at: iso(NOW - 60e3) }] },
  { id: 'L3', name: 'Auto one', pm: 'Field PM', assignedAt: iso(NOW - 60e3), assignedBy: 'Auto · Senior Roofing PM' },
  { id: 'L4', name: 'Someone else', pm: 'Field PM', assignedAt: iso(NOW - 60e3), assignedBy: 'Owner Two' },
  { id: 'L5', name: 'Old one', pm: 'Field PM', assignedAt: iso(NOW - 3 * 3600e3), assignedBy: ME.name },
  { id: 'L6', name: 'Sent to PM', pm: 'Field PM', assignedAt: iso(NOW - 60e3), assignedBy: ME.name, sentToPm: { at: iso(NOW - 60e3) } },
  { id: 'L7', name: 'Mine', pm: 'Office Admin', assignedAt: iso(NOW - 60e3), assignedBy: ME.name },
  { id: 'L8', name: 'Co', pm: 'Field PM', assignedAt: iso(NOW - 3 * 3600e3), assignedBy: 'Owner Two', coAssignees: [{ name: 'Owner Two', email: 'owner2@grayco-cs.com', at: iso(NOW - 30e3), by: ME.name }] }];
await run();
const nf = POSTS.filter(p => /bid-inbox\?notify=1/.test(p.url));
ok(nf.length === 2 && nf.every(p => p.body.manual === true), 'two reports, both manual: the lead I assigned and the co-assignee I added', POSTS.map(p => [p.body.lead.id, p.body.lead.pm || p.body.lead.estimator]));
const p2 = nf.find(p => p.body.lead.id === 'L2');
ok(p2 && p2.body.lead.estimator === 'Owner Two' && p2.body.lead.estimatorEmail === 'owner2@grayco-cs.com' && p2.body.lead.hold.state === 'released by assignment' && !p2.body.lead.activity, 'the report carries the stamped lead (the person\'s e-mail, the hold released), not its history', p2 && p2.body.lead);
const L2 = LEADS.find(l => l.id === 'L2');
ok(L2.hold.state === 'released by assignment' && L2.estimatorEmail === 'owner2@grayco-cs.com', 'the lead on the list is saved stamped', L2);
const p8 = nf.find(p => p.body.lead.id === 'L8');
ok(p8 && p8.body.lead.pm === 'Owner Two' && p8.body.lead.pmEmail === 'owner2@grayco-cs.com' && !p8.body.lead.estimator, 'the co-assignee is reported as the person to text', p8 && p8.body.lead);
POSTS = []; await run(); await run();
ok(POSTS.length === 0, 'scanned again (a re-render) → nothing reported twice', POSTS);
LEADS = LEADS.map(l => l.id === 'L2' ? Object.assign({}, l, { estimator: 'Field PM', assignedAt: iso(NOW) }) : l);
await run();
ok(POSTS.length === 1 && POSTS[0].body.lead.estimator === 'Field PM' && POSTS[0].body.lead.estimatorEmail === 'fpm@grayco-cs.com', 'reassigned → the new person is reported once', POSTS.map(p => p.body.lead));
/* duplicates */
{
  const T1 = iso(NOW - 5e3), T2 = iso(NOW - 4e3);
  const act = [];
  for (let i = 0; i < 5; i++) act.push({ type: 'assign', text: 'Assigned to Owner Two', at: T1, by: ME.name });
  for (let i = 0; i < 3; i++) act.push({ type: 'bidmerge', text: '+1 GC: Sample GC', at: T2, by: 'Lead Inbox' });
  act.push({ type: 'assign', text: 'Assigned to Owner Two', at: T2, by: ME.name }, { type: 'note', text: 'n' });
  const u = W._gcActUniq(act);
  ok(u.length === 4 && u[0].text === 'Assigned to Owner Two' && u[1].type === 'bidmerge' && u[2].at === T2 && u[3].type === 'note', 'Assigned ×5 and +1 GC ×3 (same time) collapse to one each; the same text at another time and an undated note stay; order kept', u);
  ok(W._gcActUniq(u) === u && act.length === 10, 'a clean list is returned as is; the stored history object is not changed', act.length);
  REACT = [{ id: 'X', activity: act }, { id: 'Y', activity: [{ type: 'note', text: 'a', at: T1 }] }];
  const y0 = REACT[1];
  W._setLeads(prev => prev.map(l => l.id === 'X' ? Object.assign({}, l, { stage: 'Contacted' }) : l));
  ok(REACT[0].activity.length === 4 && REACT[0].stage === 'Contacted' && REACT[1] === y0, 'a list write through window._setLeads (updater) drops exact duplicates; other leads untouched', REACT.map(l => l.activity.length));
  W._setLeads([{ id: 'Z', activity: act }]);
  ok(REACT[0].activity.length === 4, '…and an array write too');
}
/* the patched hub logAct and BIDMERGE fromItem */
{
  const la = /function logAct\(l, type, text\)\{[^\n]*/.exec(html);
  ok(!!la && /ASGTEXT/.test(la[0]), 'the hub\'s logAct carries the ASGTEXT guard');
  const ctx = { arr: v => Array.isArray(v) ? v : [], s: v => v == null ? '' : String(v).trim(), nowIso: () => '2026-12-08T19:36:30.000Z', myName: () => 'Office Admin', myEmail: () => '' };
  vm.createContext(ctx); vm.runInContext(la[0].replace(/\/\*[^*]*\*\/\s*$/, ''), ctx);
  const l = { activity: [] }; for (let i = 0; i < 5; i++) ctx.logAct(l, 'assign', 'Assigned to Owner Two');
  ok(l.activity.length === 1, 'logAct called 5 times in the same millisecond → ONE "Assigned to" entry', l.activity);
  const fi = /\/\* LD2 fromItem[^\n]*\n(function fromItem\(l, it\)\{[\s\S]*?\n\})/.exec(html);
  ok(!!fi, 'BIDMERGE fromItem found');
  const c2 = { arr: ctx.arr, s: ctx.s, BM: { tradesOf: () => [] } }; vm.createContext(c2); vm.runInContext(fi[1], c2);
  const h = { at: '2026-12-08T12:17:00Z', type: 'bidmerge', text: '+1 GC: Sample GC' };
  const lead = { activity: [] }; c2.fromItem(lead, { history: [h, h, h] }); c2.fromItem(lead, { history: [h, h, h] });
  ok(lead.activity.filter(a => a.type === 'bidmerge').length === 1, 'an item history holding "+1 GC" 3× (imported twice) → ONE line on the lead', lead.activity);
}
/* idempotent */
{
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'asg-')); const f = path.join(tmp, 'index.html'); fs.writeFileSync(f, html);
  const out = execFileSync('python3', [path.join(build, 'tools/patch_ASGTEXT.py'), f]).toString();
  ok(/already patched/.test(out) && fs.readFileSync(f, 'utf8') === html, 'the patch run again → "already patched", nothing changed', out);
  fs.rmSync(tmp, { recursive: true, force: true });
}
ok(/x\.held \? '⏳ text to ' \+ \(nm \|\| 'the PM'\) \+ ' held until 7 AM \(quiet hours\)/.test(html), 'TEXTLOG: a held text reads "⏳ text to <name> held until 7 AM (quiet hours)"');
ok(/fn\('bid-inbox\?notify=1', \{ body: \{ lead: l, manual: true \} \}\)/.test(html) && /fn\('bid-inbox\?notify=1', \{ lead: x, manual: true \}\)/.test(html), 'the Leads table assign and the LEADHOLD approve report as a person\'s assignment');

if (process.env.GC_NO_BROWSER) { console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0); }

console.log('B. the CRM (offline harness)');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, sleep, waitFor, cset, cget, signIn, ACCOUNTS, onFn } = H;
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin'), PMEM = Object.keys(ACCOUNTS).find(e => /^pm@/.test(e));
const PMN = ACCOUNTS[PMEM].name;
cset('users', Object.keys(ACCOUNTS).map(e => ({ id: ACCOUNTS[e].id, name: ACCOUNTS[e].name, email: e, role: ACCOUNTS[e].role === 'admin' ? 'Admin' : /^pm@/.test(e) ? 'Project Manager' : ACCOUNTS[e].role === 'office' ? 'Office' : 'Estimator', active: true })));
const ago = m => new Date(Date.now() - m * 60e3).toISOString();
const T1 = ago(50), T2 = ago(45);
const DUPS = [].concat(Array.from({ length: 5 }, () => ({ type: 'assign', text: 'Assigned to Somebody', at: T1, by: 'Admin' })), Array.from({ length: 3 }, () => ({ type: 'bidmerge', text: '+1 GC: Sample GC', at: T2, by: 'Lead Inbox' })));
const bhold = { k: 'bid', field: 'estimator', label: 'Senior Estimator', name: ACCOUNTS[Object.keys(ACCOUNTS).find(e => /^sbiffle@/.test(e))].name, email: Object.keys(ACCOUNTS).find(e => /^sbiffle@/.test(e)), state: 'held', at: ago(60), until: new Date(Date.now() + 4 * 3600e3).toISOString() };
cset('gc_team_settings', { leadRoles: { roofingMgr: { email: PMEM, name: PMN } } });
const ESTEM = Object.keys(ACCOUNTS).find(e => /^sbiffle@/.test(e));
cset('leads', [{ id: 'L_roof', name: 'Demo Warehouse Reroof', stage: 'New Lead', status: 'new', type: 'Commercial', leadKind: 'Commercial', source: 'MR plan room', createdAt: ago(30), updatedAt: ago(30), estimator: ACCOUNTS[ESTEM].name, estimatorEmail: ESTEM, assignedBy: 'Auto · Senior Estimator', assignedAt: ago(30), activity: [] }, { id: 'L_bid', name: 'Demo Clinic Interior Reno', stage: 'New Lead', status: 'new', type: 'Commercial Reno', leadKind: 'Commercial', source: 'MR plan room', city: 'Bartlett', createdAt: ago(60), updatedAt: ago(60), hold: bhold, activity: DUPS }]);
cset('gc_text_log', [{ id: 'Theld1', dir: 'out', held: true, who: PMN, email: PMEM, leadId: 'L_bid', type: 'assigned', at: ago(40), text: 'GrayCo: new lead assigned to you — Demo Clinic Interior Reno, Bartlett — open: crm.grayco-cs.com/#leads&lead=L_bid' }]);
const lead = id => { let v = cget('leads'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return (Array.isArray(v) ? v : []).find(l => l && l.id === id) || null; };
const NOT = [];
onFn('bid-inbox', rq => { if (rq.query && rq.query.notify) NOT.push(rq.body); return { ok: true, items: [], settings: {}, notices: [] }; });
const cpu = await computer('ASG', { build });
try {
  await signIn(cpu, ADMIN, 12000);
  const p = cpu.page();
  await p.evaluate(() => window._setView && window._setView('leads'));
  await waitFor(cpu, () => !!document.querySelector('#gc-leads-hub tr[data-gcl-id="L_bid"]') && !!window._gcAsgText, null, 60000);
  await p.evaluate(() => window._gcLeadsHub.open('L_bid'));
  const tl = await waitFor(cpu, () => { const d = document.getElementById('gcl-drawer'); return d && /Assigned to Somebody/.test(d.textContent) ? d.textContent : null; }, null, 15000);
  const cnt = (t, rx) => (String(t || '').match(rx) || []).length;
  ok(cnt(tl, /Assigned to Somebody/g) === 1 && cnt(tl, /\+1 GC: Sample GC/g) === 1, 'the lead panel shows "Assigned to" ×5 and "+1 GC" ×3 duplicates ONCE each', { a: cnt(tl, /Assigned to Somebody/g), g: cnt(tl, /\+1 GC: Sample GC/g) });
  const opts = await p.evaluate(() => Array.from(document.querySelectorAll('#gcl-drawer select[data-d="assign"] option')).map(o => o.value));
  ok(opts.indexOf(PMN) >= 0, 'the lead panel offers the person', opts);
  await p.selectOption('#gcl-drawer select[data-d="assign"]', PMN);
  let x = null; for (let i = 0; i < 90 && !(x && (x.pm || x.estimator) === PMN && x.hold && x.hold.state !== 'held' && (x.activity || []).some(a => a.text === 'Assigned to ' + PMN)); i++) { await sleep(400); x = lead('L_bid'); }
  ok(x && (x.estimator || x.pm) === PMN && x.hold.state === 'released by assignment' && x.hold.to === PMN && x.hold.doneBy, 'assigned in the panel → saved with the hold "released by assignment" (to, who, when)', x && { est: x.estimator, pm: x.pm, hold: x.hold });
  ok(x && low(x.estimator ? x.estimatorEmail : x.pmEmail) === PMEM, 'the assignee\'s own e-mail is on the lead (the field the scoping and the text use)', x && { e: x.estimatorEmail, p: x.pmEmail });
  const acts = (x && x.activity) || [];
  ok(acts.filter(a => a.text === 'Assigned to ' + PMN).length === 1 && acts.filter(a => /Hold ended — released by assignment/.test(a.text)).length === 1, 'ONE "Assigned to" entry and ONE "⏳ Hold ended" entry', acts.map(a => a.text));
  await sleep(6000);
  const mine = NOT.filter(b => b && b.lead && b.lead.id === 'L_bid');
  ok(mine.some(b => b.manual === true && (b.lead.estimator || b.lead.pm) === PMN && low(b.lead.estimatorEmail || b.lead.pmEmail) === PMEM && b.lead.hold && b.lead.hold.state === 'released by assignment'), 'reported to bid-inbox ?notify=1 with manual: true, the person\'s e-mail and the hold released (the server texts once; the LA badge\'s older report without manual is told "already")', mine.map(b => ({ m: b.manual, e: b.lead.estimator, ee: b.lead.estimatorEmail })));
  ok(mine.length <= 3, 'not reported over and over (the panel + the watcher at most)', mine.length);
  const held = await waitFor(cpu, () => { const l = ((window._crm && window._crm.leads) || []).find(y => y && y.id === 'L_bid'); return l && (l.activity || []).some(a => /held until 7 AM \(quiet hours\)/.test(a.text)) ? (l.activity || []).filter(a => /held until 7 AM/.test(a.text)).map(a => a.text) : null; }, null, 60000);
  ok(held && held.length === 1 && new RegExp('⏳ text to ' + PMN + ' held until 7 AM \\(quiet hours\\)').test(held[0]), 'a held text in the text log → "⏳ text to <name> held until 7 AM (quiet hours)" on the lead', held);
  /* owner 12/8: no bid goes to a PM by itself; the roofing manager is a suggestion */
  await p.evaluate(() => window._gcLeadsHub.autoAssign(true)); await sleep(4000);
  const r0 = lead('L_roof');
  ok(r0 && !(r0.coAssignees || []).length && !r0.pm, 'the Leads routing pass adds no Senior Roofing PM to a commercial roofing bid', r0 && { co: r0.coAssignees, pm: r0.pm });
  await p.evaluate(() => window._gcLeadsHub.open('L_roof'));
  const box = await waitFor(cpu, () => { const b = document.querySelector('#gcl-drawer [data-asg-cobox]'); return b ? b.textContent : null; }, null, 15000);
  ok(box && new RegExp('Suggested: send to the roofing manager ' + PMN).test(box) && /Send to roofing manager/.test(box), 'the Owner sees "💡 Suggested: send to the roofing manager <name>?" with ➕ Send to roofing manager', box);
  const n0 = NOT.length;
  await p.click('#gcl-drawer [data-asg-co="L_roof"]');
  let r1 = null; for (let i = 0; i < 60 && !(r1 && (r1.coAssignees || []).length); i++) { await sleep(400); r1 = lead('L_roof'); }
  const c1 = r1 && (r1.coAssignees || [])[0];
  ok(c1 && c1.name === PMN && low(c1.email) === PMEM && c1.by && c1.role === 'roofing' && r1.estimator === ACCOUNTS[ESTEM].name, 'one tap → the roofing manager is the second person (by the Owner); the estimator keeps the bid', r1 && { co: r1.coAssignees, est: r1.estimator });
  ok((r1.activity || []).filter(a => /Sent to the .*roofing/i.test(a.text) || new RegExp('Sent to the .*' + PMN).test(a.text)).length === 1, 'one "➕ Sent to the … (roofing bid)" entry', (r1.activity || []).map(a => a.text));
  await waitFor(cpu, () => 1, null, 100); for (let i = 0; i < 30 && !NOT.slice(n0).some(b => b && b.lead && b.lead.id === 'L_roof'); i++) await sleep(400);
  const cr = NOT.slice(n0).filter(b => b && b.lead && b.lead.id === 'L_roof');
  ok(cr.length === 1 && cr[0].manual === true && cr[0].lead.pm === PMN && low(cr[0].lead.pmEmail) === PMEM && !cr[0].lead.estimator, 'reported once with manual: true as the person to text (the server texts him)', cr.map(b => ({ m: b.manual, pm: b.lead.pm, est: b.lead.estimator })));
  ok(!(await p.evaluate(() => !!document.querySelector('#gcl-drawer [data-asg-cobox]'))), 'the suggestion is gone once he is on it');
  ok(!cpu.errs.length, 'no page errors', cpu.errs.slice(0, 5));
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
try { await cpu.close(); } catch (e) {}
function low(v){ return String(v == null ? '' : v).trim().toLowerCase(); }
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
