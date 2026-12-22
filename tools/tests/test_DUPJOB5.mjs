// test_DUPJOB5.mjs <build-dir> [shots-dir] — patch DUPJOB5 (owner 12/14: two pipeline jobs for one caller, same phone, same PM, two POs).
// Offline. Made-up jobs, people and numbers only (555 numbers, sample names); every server dependency is a local fake; nothing live.
//   A  the shared rules (dupjob-core.js): the owner's case is one group (same phone), a closed job = repeat customer, a company phone is
//      only "likely", two site addresses never match, how each job was made
//   B  the daily Data check (onesource-core.js): a dup_contact flag with "Merge…"
//   C  the server intake (website-intake.js findCustomer): a call / LSA lead from an open job's customer is tied to it (attachToPid)
//   D  the patch: idempotent, the chip in the Projects row, the scripts
//   E  the CRM page (desktop 1440 + phone 390): an automatic job for the same phone is added to the open job; a repeat customer gets a
//      new job with the same customer; a server-tied lead is linked; Projects chip → Data check → Merge (pick the keeper, tap twice) →
//      children moved, the others archived "Merged into <PO>" → Undo puts it back; a person's New Project → "Open it / Create anyway"
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '/tmp/claude-0/s/056645135592/scratchpad/dupjob';
const MAINSHOT = '/tmp/claude-0/s/056645135592/scratchpad/shots/dupjob.png';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

const T = (d) => '2026-' + d + 'T15:00:00.000Z';
const JOBS = [
  { id: 'A', name: 'Mary Johnson', client: 'Johnson', clientPhone: '(901) 555-0142', status: 'bidding', autoPO: 'K101', pm: 'PM Sample', createdAt: T('12-01'), createdBy: 'Office Sample', portalPosts: [{ id: 'pp1', text: 'Welcome' }] },
  { id: 'B', name: 'Johnson', client: 'Johnson', phone: '901.555.0142', status: 'bidding', autoPO: 'K102', pm: 'PM Sample', createdAt: T('12-03'), createdFrom: 'estimate (📤 Send estimate)', createdBy: 'PM Sample', estimateId: 'E2',
    contacts: [{ id: 'c1', name: 'Spouse Sample' }], notes: 'Ask for the gate code.', activity: [{ id: 'a1', at: T('12-03'), text: 'Called back' }] },
  { id: 'C', name: 'Free estimate — Google LSA caller (8:09 AM)', clientPhone: '19015550142', status: 'bidding', autoPO: 'K103', leadId: 'LEADIN-l1', source: 'Google LSA', createdAt: T('11-30') },
  { id: 'D', name: 'Commercial bid inquiry — Sample Co — 5 Sample Plaza', client: 'Sample Co LLC', clientPhone: '9015550199', address: '5 Sample Plaza', status: 'bidding', autoPO: 'K104', createdAt: T('11-20') },
  { id: 'E', name: 'Sample Co warehouse', client: 'Sample Co LLC', clientPhone: '9015550199', address: '77 Other Rd', status: 'bidding', autoPO: 'K105', createdAt: T('11-21') },
  { id: 'F', name: 'Old roof', client: 'Pat Sample', clientPhone: '9015550111', status: 'completed', customerId: 'CU1', autoPO: 'K090', createdAt: T('06-01') },
  { id: 'G', name: 'Lee Other bath', client: 'Lee Other', clientPhone: '9015550777', status: 'active', autoPO: 'K106', createdAt: T('10-01') }];

/* ══ A ══ */
console.log('A the shared rules');
const C = require(path.join(build, 'dupjob-core.js'));
const G = C.groups(JOBS);
ok(G.length === 1 && G[0].pids.join() === 'A,B,C' && G[0].by.join() === 'phone' && G[0].sure, 'A1 the owner\'s case: "Mary Johnson" + "Johnson" + the LSA caller job are one customer (same phone, last 10 digits)', G.map(g => [g.pids, g.by]));
ok(G[0].keep.id === 'B', 'A2 the default keeper is the job with the most work on it (its estimate)', G[0].keep.id);
const mN = C.match({ id: 'N', name: 'Johnson — kitchen', client: 'Johnson', phone: '+1 901 555 0142' }, JOBS);
ok(mN.outcome === 'sure' && ['A', 'B', 'C'].includes(mN.job.id) && /same phone/.test(mN.why), 'A3 a new job with the same phone → sure', mN.why);
ok(C.match({ id: 'N', name: 'Jane Smith', client: 'Jane Smith', email: 'x@mail.test', clientPhone: '(901) 555-0142' }, JOBS).outcome === 'likely', 'A4 same phone but a different last name → likely (a person decides)');
const mR = C.match({ id: 'N', name: 'New gutters', client: 'Pat Sample', phone: '901-555-0111' }, JOBS);
ok(mR.outcome === 'none' && mR.repeatOf && mR.repeatOf.id === 'F' && mR.customer.customerId === 'CU1', 'A5 only a finished job → a new job is fine (repeat customer), linked to the same customer');
ok(C.match({ id: 'N', name: 'Another bid', client: 'Sample Co LLC', clientPhone: '9015550199' }, JOBS).outcome === 'likely', 'A6 a company phone (many projects) is only likely');
ok(!G.some(g => g.pids.includes('D')) && C.match({ id: 'N', name: 'Lee Other deck', client: 'Lee Other', clientPhone: '9015550777', address: '1 New St' }, [Object.assign({}, JOBS[6], { address: '9 Old St' })]).outcome === 'none', 'A7 two different site addresses never match (separate jobs for one customer)');
ok(C.addrKey('100 Oak Pkwy, Memphis TN, Bldg C') === C.addrKey('100 Oak Parkway Bldg C, Memphis') && C.addrKey('100 Oak Pkwy, Memphis TN, Bldg C') !== C.addrKey('100 Oak Pkwy, Memphis TN, Bldg D')
  && C.addrKey('100 Oak Pkwy, Apt 4B, Memphis, TN 38116') !== C.addrKey('100 Oak Pkwy, Memphis, TN 38116') && C.addrKey('100 Oak Pkwy, Memphis, TN 38116, USA') === C.addrKey('100 oak pkwy'), 'A8b an apartment / building typed after the city is its own job site (12/22)');
ok(C.addrKey('123 N. Main Street, Memphis') === C.addrKey('123 north main st') && C.addrKey('TBD') === '' && C.phone10('901-555-0142 ext 12') === '9015550142', 'A8 address / phone normalised');
ok(/Google LSA call lead/.test(C.originOf(JOBS[2])) && /estimate/.test(C.originOf(JOBS[1])) && /by Office Sample/.test(C.originOf(JOBS[0])), 'A9 how each job was made', [C.originOf(JOBS[0]), C.originOf(JOBS[1]), C.originOf(JOBS[2])]);
const mf = C.mergeFields(JOBS[0], JOBS[1], { who: 'Office Sample', at: T('12-14') });
ok(mf.dup.archived && mf.dup.mergedInto === 'A' && mf.dup.mergedNote === 'Merged into K101' && mf.keep.contacts.length === 1 && /gate code/.test(mf.keep.notes) && mf.keep.estimateIds.includes('E2') && !mf.dup.deleted, 'A10 merge fields: archived (not deleted) "Merged into K101", contacts / notes / estimate folded in');
const um = C.unmergeFields(mf.keep, mf.dup, {});
ok(!um.dup.archived && !um.dup.mergedInto && !(um.keep.contacts || []).length && um.keep.notes === undefined && um.keep.portalPosts.length === 1 && !(um.keep.mergedFrom || []).length, 'A11 undo takes out exactly what the merge added', um.keep);

/* ══ B ══ */
console.log('B the Data check');
const OS = require(path.join(build, 'onesource-core.js'));
const rep = OS.checkAll({ projects: JOBS }, { now: Date.parse(T('12-14')) });
const fl = rep.flags.filter(f => f.code === 'dup_contact');
ok(fl.length === 1 && fl[0].fix.act === 'dupMerge' && fl[0].fix.pids.join() === 'A,B,C' && fl[0].area === 'job' && /same phone/.test(fl[0].what), 'B1 dup_contact flag with "Merge…" for the open jobs that share a phone', fl.map(f => f.what));
ok(!/\(901\)|555-0142|9015550142/.test(fl[0].what), 'B2 the flag text names jobs, not the phone number');

/* ══ C ══ */
console.log('C the server intake');
const Mod = require('module'), portalPath = path.join(build, 'netlify/functions/portal.js');
const fake = new Mod(portalPath); fake.filename = portalPath; fake.loaded = true; fake.exports = { _core: { kvRead: async () => ({ projects: JOBS, customers: [], gc_deleted_projects: [] }) } };
require.cache[portalPath] = fake;
const WI = require(path.join(build, 'netlify/functions/website-intake.js'));
const c1 = await WI._lib.findCustomer({ name: 'Google LSA caller (9:15 AM)', phone: '(901) 555-0142', email: '', address: '' });
ok(c1 && c1.attach && ['A', 'B', 'C'].includes(c1.pid) && c1.open, 'C1 an LSA call from the open job\'s phone → tied to that job (attachToPid), no new job', c1);
const c2 = await WI._lib.findCustomer({ name: 'Pat Sample', phone: '901 555 0111', email: '' });
ok(c2 && !c2.attach && c2.pid === 'F', 'C2 a finished job\'s customer → existing customer only (a new job is fine)', c2);
const SRC = fs.readFileSync(path.join(build, 'netlify/functions/website-intake.js'), 'utf8');
ok(SRC.includes('leadExtra.attachToPid = cust.pid'), 'C3 fileLead marks the lead (every call / LSA / website / e-mail intake goes through it)');

/* ══ D ══ */
console.log('D the patch');
const IDX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(IDX.includes('src="dupjob-core.js"') && IDX.includes('src="dupjob.js"') && IDX.includes('(window._gcDupJob?window._gcDupJob.chip(jt,e):null)/* patch DUPJOB5 */'), 'D1 scripts + Projects row chip are in');
ok(IDX.indexOf('src="dupjob.js"') > IDX.indexOf('src="onesource.js"'), 'D2 loaded after the Data check');
const tmpD = fs.mkdtempSync('/tmp/dj-'), ti = path.join(tmpD, 'i.html'); fs.writeFileSync(ti, IDX);
const again = execFileSync('python3', [path.join(build, 'tools/patch_DUPJOB5.py'), ti]).toString().trim(); fs.rmSync(tmpD, { recursive: true });
ok(again === 'already patched', 'D3 the patch is idempotent', again);

/* ══ E ══ */
console.log('E the CRM page');
let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const DL = '/tmp/claude-0/s/056645135592/scratchpad/dl/';
const RE = [path.join(build, 'node_modules/react/umd/react.production.min.js'), DL + 'x_react-18.3.1.tgz/package/umd/react.production.min.js'].find(p => fs.existsSync(p));
const RD = [path.join(build, 'node_modules/react-dom/umd/react-dom.production.min.js'), DL + 'x_react-dom-18.3.1.tgz/package/umd/react-dom.production.min.js'].find(p => fs.existsSync(p));
ok(!!RE && !!RD, 'E0 React found for the page');
const DATA = { projects: JOBS, estimates: [{ id: 'E2', pid: 'B', name: 'Kitchen estimate' }], invs: [{ id: 'I9', pid: 'B', type: 'client', invNum: '9', amt: 0, status: 'draft' }],
  schedule: [{ id: 'S1', pid: 'C', title: 'Estimate visit' }], projectDocs: [{ id: 'PD1', pid: 'B', name: 'photo.jpg' }], gc_job_messages: [{ id: 'M1', pid: 'B', text: 'On my way' }],
  leads: [{ id: 'LEADIN-l1', name: 'Free estimate — Google LSA caller (8:09 AM)', projectId: 'C' }, { id: 'LEADIN-l2', name: 'Missed call — Lee Other', attachToPid: 'G', phone: '9015550777', customerMatch: 'phone', notes: 'Wants a second quote on the vanity.' }] };
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px system-ui,sans-serif;background:#f5f6f8;color:#111}#app{max-width:1000px;margin:0 auto;padding:16px}.row{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin-bottom:6px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}.row b{font-size:14px}.meta{color:#6b7280;font-size:12px;width:100%}</style></head><body><div id="app"></div>
<script>${fs.readFileSync(RE, 'utf8')}</script><script>${fs.readFileSync(RD, 'utf8')}</script>
<script>['alert','confirm','prompt'].forEach(function(k){ window[k] = function(){ window.__popup = k; return false; }; });
window._crm = ${JSON.stringify(DATA)};
window._crm.currentUser = { name: 'Office Sample', role: 'Admin' };
window._gcRP = { role: function(){ return 'admin'; } };
window.__nav = []; window._navToJob = function(id){ window.__nav.push(id); }; window._setView = function(v){ window.__view = v; };
window._setProjects = function(v){ var cur = window._crm.projects, next = typeof v === 'function' ? v(cur) : v; if (typeof window.__gcJobGuard === 'function') next = window.__gcJobGuard(next); window._crm.projects = next; window.__rerender && window.__rerender(); };
window._setLeads = function(v){ window._crm.leads = typeof v === 'function' ? v(window._crm.leads) : v; };
window._setInvoices = function(v){ window._crm.invs = typeof v === 'function' ? v(window._crm.invs) : v; };
</script>
<script>${fs.readFileSync(path.join(build, 'onesource-core.js'), 'utf8')}</script>
<script>${fs.readFileSync(path.join(build, 'onesource.js'), 'utf8')}</script>
<script>${fs.readFileSync(path.join(build, 'dupjob-core.js'), 'utf8')}</script>
<script>${fs.readFileSync(path.join(build, 'dupjob.js'), 'utf8')}</script>
<script>
var e = { jsx: function(t, p, k){ var q = Object.assign({}, p); var ch = q.children; delete q.children; return React.createElement(t, Object.assign(q, k != null ? { key: k } : {}), ch); } };
function Projects(){
  var tick = React.useState(0); window.__rerender = function(){ tick[1](function(x){ return x + 1; }); };
  var list = window._crm.projects.filter(function(p){ return !p.archived && !p.deleted; });
  return React.createElement('div', null, React.createElement('h2', { style: { margin: '0 0 10px' } }, 'Projects'), list.map(function(jt){
    return React.createElement('div', { className: 'row', key: jt.id, 'data-row': jt.id }, React.createElement('b', null, jt.name), (window._gcDupJob ? window._gcDupJob.chip(jt, e) : null),
      React.createElement('span', { className: 'meta' }, (jt.client || '—') + ' · ' + (jt.autoPO || '') + ' · ' + jt.status + (jt.pm ? ' · PM ' + jt.pm : '')));
  }));
}
ReactDOM.createRoot(document.getElementById('app')).render(React.createElement(Projects));
</script></body></html>`;
fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync(path.dirname(MAINSHOT), { recursive: true });
const browser = await chromium.launch();
const errs = [];
async function run(width){
  const tag = width > 800 ? 'desktop' : 'phone';
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.setContent(HTML, { waitUntil: 'load' }); await pg.waitForTimeout(300);
  /* automatic paths first (no click yet) */
  if (tag === 'desktop') {
    const r1 = await pg.evaluate(() => { const now = new Date().toISOString(); window._setProjects(function(l){ return [{ id: 'N1', name: 'Free estimate — Google LSA caller (9:15 AM)', clientPhone: '901-555-0142', leadId: 'LEADIN-l3', notes: 'Roof leak over the garage', createdAt: now }].concat(l); });
      const into = window._crm.projects.find(p => (p.activity || []).some(a => a.id === 'dupjob_t_N1')); return { has: window._crm.projects.some(p => p.id === 'N1'), into: into && into.id, leadIds: into && into.leadIds, redirect: window._gcJobRedirect.N1 }; });
    ok(!r1.has && ['A', 'B', 'C'].includes(r1.into) && r1.redirect === r1.into && (r1.leadIds || []).includes('LEADIN-l3'), 'E1 a job made by code for the same phone → no second job; the call goes onto the open job (note + lead id)', r1);
    const r2 = await pg.evaluate(() => { const now = new Date().toISOString(); window._setProjects(function(l){ return [{ id: 'N2', name: 'Pat Sample gutters', client: 'Pat Sample', clientPhone: '9015550111', createdAt: now }].concat(l); }); return window._crm.projects.find(p => p.id === 'N2'); });
    ok(r2 && r2.customerId === 'CU1' && r2.repeatOf === 'F', 'E2 a repeat customer (only a finished job) → the new job is made, with the same customer', r2);
    await pg.evaluate(() => window._gcDupJob.linkLeads()); await pg.waitForTimeout(100);
    const r3 = await pg.evaluate(() => ({ lead: window._crm.leads.find(l => l.id === 'LEADIN-l2'), g: window._crm.projects.find(p => p.id === 'G') }));
    ok(r3.lead.projectId === 'G' && r3.lead.dupjobLinked && (r3.g.activity || []).some(a => /vanity/.test(a.text)) && r3.g.leadIds.includes('LEADIN-l2'), 'E3 a lead the server tied to an open job is linked there with a note (no job made)', r3.lead);
  }
  /* the Projects chip */
  const chips = await pg.$$eval('[data-gc-dupjob-chip]', els => els.map(e => e.getAttribute('data-gc-dupjob-chip')).sort());
  ok(chips.join() === 'A,B,C', 'E4 ' + tag + ': "⧉ possible duplicate" on the three jobs of one customer only', chips);
  await pg.screenshot({ path: path.join(SHOTS, tag + '_1_projects_chip.png'), fullPage: true });
  await pg.click('[data-gc-dupjob-chip="B"]'); await pg.waitForSelector('[data-os-modal="admin"]');
  const flagT = await pg.$$eval('[data-os-flag="dup_contact"]', els => els.map(e => e.textContent));
  const tabOn = await pg.$eval('[data-os-area].on', el => el.getAttribute('data-os-area'));
  ok(flagT.length === 1 && /look like the same customer/.test(flagT[0]) && tabOn === 'job', 'E5 ' + tag + ': the chip opens the 🧮 Data check at "Jobs · duplicates"', { flagT, tabOn });
  await pg.click('[data-os-flag="dup_contact"] [data-os-fix]'); await pg.waitForSelector('[data-dj-merge]');
  const cols = await pg.$$eval('[data-dj-col]', els => els.map(e => e.getAttribute('data-dj-col')));
  const txt = await pg.textContent('[data-dj-merge]');
  ok(cols.length === 3 && /How it was made/.test(txt) && /Google LSA call lead/.test(txt) && /📤 Send estimate/.test(txt) && /Keep: Johnson/.test(txt), 'E6 ' + tag + ': the jobs side by side with how each was made; the default keeper is marked', cols);
  const hscroll = await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!hscroll, 'E7 ' + tag + ': no sideways scroll');
  if (tag === 'phone') { await pg.screenshot({ path: path.join(SHOTS, 'phone_2_merge.png') }); await ctx.close(); return; }
  await pg.click('[data-dj-keep="A"]'); await pg.waitForTimeout(50);
  await pg.screenshot({ path: MAINSHOT }); await pg.screenshot({ path: path.join(SHOTS, 'desktop_2_merge.png') });
  await pg.click('[data-dj-go]');
  ok(/Tap again to merge into Mary Johnson \(K101\)/.test(await pg.textContent('[data-dj-go]')) && !(await pg.evaluate(() => window._crm.projects.find(p => p.id === 'B').archived)), 'E8 the first tap only arms (nothing changes yet)');
  await pg.click('[data-dj-go]'); await pg.waitForTimeout(400);
  const m = await pg.evaluate(() => { const P = id => window._crm.projects.find(p => p.id === id); return { A: P('A'), B: P('B'), C: P('C'), est: window._crm.estimates[0].pid, inv: window._crm.invs[0].pid, sch: window._crm.schedule[0].pid, doc: window._crm.projectDocs[0].pid, msg: window._crm.gc_job_messages[0].pid, lead: window._crm.leads.find(l => l.id === 'LEADIN-l1').projectId }; });
  ok(m.B.archived && m.B.mergedInto === 'A' && m.B.mergedNote === 'Merged into K101' && m.C.archived && m.C.mergedNote === 'Merged into K101' && !m.B.deleted && !m.C.deleted, 'E9 the others are archived (never deleted) with "Merged into K101"', { B: m.B.mergedNote, C: m.C.mergedNote });
  ok(m.est === 'A' && m.inv === 'A' && m.sch === 'A' && m.doc === 'A' && m.msg === 'A' && m.lead === 'A', 'E10 estimates, invoices, schedule, files, job messages and the lead moved to the kept job', m);
  ok(m.A.contacts.length === 1 && /gate code/.test(m.A.notes) && m.A.activity.some(a => /Merged Johnson \(K102\)/.test(a.text)) && m.A.estimateIds.includes('E2') && m.A.portalPosts.length === 1, 'E11 notes, contacts, activity and the estimate link folded into the kept job');
  ok(!!(await pg.$('#gc-dj-toast [data-dj-undo]')) && !(await pg.$$('[data-gc-dupjob-chip]')).length, 'E12 toast with ↩ Undo; the chips are gone');
  await pg.evaluate(() => window._gcOneSrc.openAll());
  const fl2 = await pg.$$eval('[data-os-flag]', els => els.map(e => e.getAttribute('data-os-flag')));
  ok(!fl2.includes('dup_contact') && fl2.filter(x => x === 'dup_merged').length === 2, 'E13 the Data check: the duplicate is gone; the two merges are listed with "↩ Undo merge"', fl2);
  await pg.screenshot({ path: path.join(SHOTS, 'desktop_3_datacheck_undo.png') });
  await pg.click('[data-os-flag="dup_merged"] [data-os-fix]'); await pg.waitForTimeout(400);
  const u = await pg.evaluate(() => { const P = id => window._crm.projects.find(p => p.id === id); return { B: P('B'), C: P('C'), A: P('A'), est: window._crm.estimates[0].pid, msg: window._crm.gc_job_messages[0].pid, sch: window._crm.schedule[0].pid }; });
  const back = u.B.archived ? u.C : u.B;
  ok(!back.archived && !back.mergedInto && (back.id === 'B' ? u.est === 'B' && u.msg === 'B' : u.sch === 'C'), 'E14 ↩ Undo merge: that job is its own job again and its records go back', { id: back.id, est: u.est, sch: u.sch });
  await pg.evaluate(() => document.querySelectorAll('.gc-os-ov,.gc-dj-ov').forEach(x => x.remove()));
  /* a person's New Project for the same phone → the in-page question */
  await pg.click('h2');
  await pg.evaluate(() => { const now = new Date().toISOString(); window._setProjects(function(l){ return [{ id: 'N3', name: 'Johnson bathroom', client: 'Johnson', clientPhone: '901 555 0142', createdAt: now, createdBy: 'Office Sample' }].concat(l); }); });
  await pg.waitForSelector('[data-dj-ask="N3"]', { timeout: 3000 }).catch(() => {});
  const askT = await pg.textContent('[data-dj-ask="N3"]').catch(() => '');
  ok(/This looks like a job you already have/.test(askT) && /Create anyway/.test(askT) && /Open (Mary Johnson \(K101\)|Johnson \(K102\))/.test(askT) && !(await pg.evaluate(() => window._crm.projects.some(p => p.id === 'N3'))), 'E15 a person\'s new job → "This looks like <the open job> — Open it / Create anyway"; nothing made yet', askT.slice(0, 200));
  await pg.screenshot({ path: path.join(SHOTS, 'desktop_4_new_project_question.png') });
  await pg.click('[data-dj-create]'); await pg.waitForTimeout(200);
  const n3 = await pg.evaluate(() => window._crm.projects.find(p => p.id === 'N3'));
  ok(n3 && n3._dupOk && n3.dupjobOk && ['A', 'B'].includes(n3.dupjobOk.job), 'E16 "Create anyway" makes it as typed (remembered)', n3 && n3.dupjobOk);
  await pg.click('h2');
  await pg.evaluate(() => { const now = new Date().toISOString(); window._setProjects(function(l){ return [{ id: 'N4', name: 'Mary Johnson porch', client: 'Johnson', clientPhone: '9015550142', notes: 'Porch boards soft', createdAt: now }].concat(l); }); });
  await pg.waitForSelector('[data-dj-ask="N4"]', { timeout: 3000 }).catch(() => {});
  await pg.click('[data-dj-open]'); await pg.waitForTimeout(200);
  const n4 = await pg.evaluate(() => ({ has: window._crm.projects.some(p => p.id === 'N4'), nav: window.__nav.slice(-1)[0], note: window._crm.projects.some(p => (p.activity || []).some(a => a.id === 'dupjob_t_N4' && /Porch boards/.test(a.text))) }));
  ok(!n4.has && n4.note && n4.nav, 'E17 "Open it": no second job; what was typed is a note on the open job, which opens', n4);
  ok(!(await pg.evaluate(() => window.__popup)), 'E18 no alert / confirm / prompt');
  await ctx.close();
}
await run(1440); await run(390);
await browser.close();
ok(!errs.length, 'E19 no page errors', errs.slice(0, 5));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
