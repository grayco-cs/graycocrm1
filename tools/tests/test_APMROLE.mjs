// test_APMROLE.mjs [build-dir] — patch APMROLE (owner 12/10: "Assistant project manager isn't a role yet, make it."). Made-up people,
// made-up jobs; nothing is sent (the offline harness), nobody's live role is touched.
//   U. node: the role names ("APM", "Assistant PM", "Assistant P.M.", "Assistant Project Manager") are one role; ➕ Add a person offers it;
//      positions: the APM preset — no owner / admin / payroll / accounting capability; the server gates that list the PM or the super
//      accept every name (notifyprefs, welcome, plan — the APM is also the super there, myscope, pmtext); the patch re-run is a no-op.
//   B. the CRM as an owner: ⚙ Admin → 👤 Employees → EDIT → Role offers "Assistant Project Manager" (an older "Assistant PM" keeps its
//      own value); the Job team PM list and the Super list both have every APM; the job form's PM list (_pmList) too; the daily safety
//      check on a commercial job counts the APM as the super; "the Superintendent" role holder falls back to the APM.
//   C. the CRM as an APM: works the PM screens + the Superintendent's tabs; the super's portal powers on the job where they are the
//      superintendent; no ⚙ Admin / Payroll / accounting tabs, not an admin.
// Usage: node tools/tests/test_APMROLE.mjs [build-dir]
import path from 'path'; import fs from 'fs'; import os from 'os'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const FN = path.join(BUILD, 'netlify/functions');
const VARIANTS = ['APM', 'apm', 'Assistant PM', 'assistant pm', 'Assistant Project Manager', 'ASSISTANT PROJECT MANAGER', 'Assistant  Project  Manager'];

/* ═════════════ U. node ═════════════ */
{
  const AR = require(path.join(FN, '_lib/apmrole.js'));
  ok('U1 every APM name is the APM role', VARIANTS.every(v => AR.isApmRole(v) && AR.normRole(v) === 'Assistant Project Manager'), VARIANTS.filter(v => !AR.isApmRole(v)));
  const NOT = ['Project Manager', 'Superintendent', 'Admin', 'Office Manager', 'Assistant Office Manager', 'Estimator', 'Field Supervisor', 'Assistant', 'Senior PM', ''];
  ok('U1 other roles are not the APM (Project Manager, Superintendent, Admin, Office Manager, Assistant Office Manager …)', NOT.every(v => !AR.isApmRole(v) && AR.normRole(v) === v), NOT.filter(v => AR.isApmRole(v)));
  ok('U1 a PM / super gate reads an APM as both; anyone else unchanged', /project manager/.test(AR.gateText('APM')) && /superintendent/.test(AR.gateText('Assistant PM')) && AR.gateText('Office') === 'Office');

  const T = require(path.join(FN, '_lib/positions-team.js'));
  const pick = (T.PICKER || []).find(x => x.id === 'apm');
  ok('U2 ➕ Add a person offers "Assistant Project Manager (APM)"; it writes the people role "Assistant Project Manager", staff, no payroll', !!pick && pick.label === 'Assistant Project Manager (APM)' && !pick.ownerOnly
    && T.LEGACY && T.LEGACY.apm.peopleRole === 'Assistant Project Manager' && T.LEGACY.apm.role === 'staff' && T.LEGACY.apm.payroll === false, { pick, legacy: T.LEGACY && T.LEGACY.apm });

  const C = require(path.join(FN, '_lib/positions-core.js'));
  const FORBID = c => C.OWNER_ONLY.indexOf(c) >= 0 || /^payroll\./.test(c) && c !== 'payroll.own' || /^legacy\./.test(c) || /^approvals\.(admin|payroll|costs|customer|feed|adspend)$/.test(c)
    || /^(access|positions|team|owners|secrets|security|settings|automations|export|data|audit)\./.test(c) || c === 'money.bank' || /^money\.(ledger|bank|payroll|accounting|pnl|tax)/.test(c);
  const ds = VARIANTS.map(v => C.derive({ ok: true, active: true, role: 'staff', profile: '', payroll: false, peopleRole: v, email: 'x@example.com' }));
  ok('U3 positions: every APM name derives the APM preset (staff tier)', ds.every(d => d.preset === 'apm' && d.tier === 'staff'), ds.map(d => d.preset + '/' + d.tier));
  ok('U3 the APM preset has the PM + super field powers (jobs, daily log, photos, portal posts, subs)', ['jobs.view', 'jobs.edit', 'jobs.create', 'field.dailylog', 'field.photos', 'portal.post', 'subs.view'].every(c => C.can(ds[4], c)), ds[4].caps);
  const bad = ds[4].caps.filter(FORBID);
  ok('U3 no owner / admin / payroll / accounting capability', bad.length === 0 && !C.isAdmin({ peopleRole: 'Assistant Project Manager' }), bad);

  const NP = require(path.join(FN, '_lib/notifyprefs.js'));
  ok('U4 alerts: every APM name gets the PM defaults (never owner / admin / office)', VARIANTS.every(v => NP.roleOf({ role: v }, 'staff', false) === 'pm'), VARIANTS.map(v => NP.roleOf({ role: v }, 'staff', false)));
  const WE = require(path.join(FN, '_lib/welcome.js'));
  ok('U5 server gate (welcome canSend — PMs and the office): every APM name', VARIANTS.every(v => WE.canSend({ role: v })) && !WE.canSend({ role: 'Field Technician' }));
  const PL = require(path.join(FN, '_lib/plan.js'));
  const pp = PL.people({ users: VARIANTS.map((v, i) => ({ email: 'apm' + i + '@example.com', name: 'Apm ' + i, role: v })).concat([{ email: 'tech@example.com', name: 'Tech', role: 'Field Technician' }]), staff: [] }, { owners: [] });
  const apms = pp.filter(p => /^apm/.test(p.email));
  ok('U5 server gate (plan — the daily plan): every APM name is an APM AND the super (the super\'s jobs, the safety sign-in); never money', apms.length === VARIANTS.length && apms.every(p => p.roles.apm && p.roles.super && !p.roles.admin && !p.money), apms.map(p => p.roles));
  const MS = require(path.join(FN, '_lib/myscope.js'));
  ok('U5 server gate (myscope): every APM name is in the PM family', VARIANTS.every(v => MS.person({ email: 'z@example.com', role: v }, {}, []).family === 'pm'));
  const PT = require(path.join(FN, '_lib/pmtext.js'));
  ok('U5 server gate (PMTEXT filing roles): every APM name may file by text', VARIANTS.every(v => PT.canFile({ role: v })));
  const src = f => fs.readFileSync(path.join(FN, f), 'utf8');
  ok('U5 server gates use the one APM rule (field dispatch to supers, LSA PMs, PO mail, sub portal, e-mail sender, approvals history)',
    /* patch ROLEADMIN: field-auto maps an Admin-made role to its built-in role first (roles.js gateText) and checks that */
    /apmrole\.js'\)\.isApmRole\((u\.role|r)\)/.test(src('field-auto.js')) && (/apmrole\.js'\)\.isApmRole\(u\.role\)/.test(src('field-auto.js')) || /const r = require\('\.\/_lib\/roles\.js'\)\.gateText\(u && u\.role, data\)/.test(src('field-auto.js'))) && /apmrole\.js'\)\.gateText/.test(src('_lib/smsalert.js')) && /apmrole\.js'\)\.gateText/.test(src('_lib/poguard.js'))
    && /apmrole\.js'\)\.gateText/.test(src('subportal.js')) && /apmrole\.js'\)\.gateText/.test(src('send-email.js')) && /apmrole\.js'\)\.gateText/.test(src('appr-away.js')) && /apmrole\.js'\)\.gateText/.test(src('auto-emails.js')));

  const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  ok('U6 the page carries the patch once', HTML.split('<script id="gc-patch-apmrole">').length === 2 && /zx=\["Admin","Project Manager","Assistant Project Manager"/.test(HTML));
  const blk = (HTML.match(/<script id="gc-patch-apmrole">[\s\S]*?<\/script>/) || [''])[0];
  ok('U6 nothing added calls alert() / confirm(), uses navy, a timer, or names a person', blk.length > 1000 && !/\balert\(|\bconfirm\(|setInterval|setTimeout/.test(blk) && !/#0f2440|#0a1628|navy/i.test(blk) && !/\b(Juan|Wesley|Nick|Glenn|Steven|Brittany|Malcolm)\b/.test(blk));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apmrole-')); const f = path.join(tmp, 'index.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), f);
  const out = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_APMROLE.py'), f], { encoding: 'utf8' });
  ok('U6 the patch re-run says "already patched" and changes nothing', /already patched/.test(out) && fs.readFileSync(f, 'utf8') === HTML, out);
  fs.rmSync(tmp, { recursive: true, force: true });
}

/* ═════════════ B / C. the CRM ═════════════ */
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const OWN = 'oowner@grayco-cs.com', AMY = 'aapm@grayco-cs.com';
H.ACCOUNTS[OWN] = { id: 'u-olive', name: 'Olive Owner', role: 'admin' };
H.ACCOUNTS[AMY] = { id: 'u-amy', name: 'Amy Apm', role: 'staff' };
H.resetCloud();
const at = new Date(Date.now() - 864e5).toISOString();
H.cset('users', [
  { id: 'u1', name: 'Olive Owner', email: OWN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Pat Pm', email: 'ppm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u3', name: 'Amy Apm', email: AMY, role: 'Assistant Project Manager', active: true },
  { id: 'u4', name: 'Ann Asst', email: 'aasst@grayco-cs.com', role: 'Assistant PM', active: true },
  { id: 'u5', name: 'Abe Short', email: 'ashort@grayco-cs.com', role: 'APM', active: true },
  { id: 'u6', name: 'Sam Super', email: 'ssuper@grayco-cs.com', role: 'Superintendent', active: true },
  { id: 'u7', name: 'Ed Est', email: 'eest@grayco-cs.com', role: 'Estimator', active: true }]);
H.cset('projects', [
  { id: 'AJ1', name: 'Demo Owner Office TI', client: 'Demo Owner LLC', type: 'Commercial TI', isCommercial: true, status: 'In Progress', pm: 'Olive Owner', superintendent: 'Amy Apm', address: '1 Demo Plaza, Memphis, TN', createdAt: at, updatedAt: at },
  { id: 'AJ2', name: 'Demo Warehouse Roof', client: 'Demo Storage LLC', type: 'Commercial Roofing', isCommercial: true, status: 'In Progress', pm: 'Olive Owner', superintendent: 'Abe Short', address: '2 Demo Rd, Memphis, TN', createdAt: at, updatedAt: at },
  { id: 'AJ3', name: 'Demo Bank Remodel', client: 'Demo Bank', type: 'Commercial TI', isCommercial: true, status: 'In Progress', pm: 'Pat Pm', address: '3 Demo Ave, Memphis, TN', createdAt: at, updatedAt: at },
  { id: 'AJ4', name: 'Demo Home Kitchen', client: 'Ann Demo', type: 'Residential', status: 'Active', pm: 'Amy Apm', address: '4 Demo Ln, Memphis, TN', createdAt: at, updatedAt: at }]);
['leads', 'vendors', 'subs', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
H.onFn('texts', () => ({ ok: true }));
const HJS = () => {
  window.__vis = e => { if (!e) return false; const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.display !== 'none' && !!e.offsetParent; };
  window.__btn = (re, root) => [...(root || document).querySelectorAll('button')].filter(__vis).find(b => new RegExp(re).test((b.innerText || '').trim()));
  window.__row = name => [...document.querySelectorAll('#root tr')].filter(__vis).find(tr => (tr.innerText || '').includes(name));
  window.__nav = () => [...document.querySelectorAll('nav button, aside button')].map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
};
const OPEN = [];
const errsOf = c => c.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));
async function desk(email, who){
  const c = await H.computer(who, { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 7 && (window._crm.projects || []).length >= 4 && window._gcApm && window._gcSafety), null, 90000);
  await H.sleep(3000); await c.ev(HJS);
  return c;
}
try {
  console.log('B. the CRM — the owner');
  const A = await desk(OWN, 'owner');
  const ed = await A.ev(async () => {
    window._setView('admin'); await new Promise(z => setTimeout(z, 2500));
    for (let i = 0; i < 8 && !__row('Ann Asst'); i++) { const bk = __btn('Back to Employees'); if (bk) bk.click(); else { const b = __btn('Employees'); if (b) b.click(); } await new Promise(z => setTimeout(z, 1000)); }
    const tr = __row('Ann Asst'); const b = tr && [...tr.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'EDIT'); if (!b) return { err: 'no EDIT' }; b.click();
    await new Promise(z => setTimeout(z, 900));
    const sel = [...document.querySelectorAll('select')].filter(__vis).find(x => [...x.options].some(o => o.text === 'Superintendent') && [...x.options].some(o => o.text === 'Estimator'));
    return sel ? { value: sel.value, opts: [...sel.options].map(o => o.text) } : { err: 'no role select' };
  });
  ok('B1 ⚙ Admin → 👤 Employees → EDIT → Role offers "Assistant Project Manager" (after Project Manager)', !!ed.opts && ed.opts.indexOf('Assistant Project Manager') === ed.opts.indexOf('Project Manager') + 1, ed);
  ok('B1 a person saved as "Assistant PM" keeps that role in the picker (Save never changes it)', ed.value === 'Assistant PM', ed);
  await A.ev(() => { try { window._setView('projects'); } catch (e) {} }); await H.sleep(800);

  const lists = await A.ev(async () => {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-5000px;top:0'; document.body.appendChild(box); window._gcPmgRender(box);
    await new Promise(r => setTimeout(r, 500));
    const names = sel => [...box.querySelectorAll('[data-pmg="' + sel + '"] option')].map(o => o.textContent).filter(t => t !== '—');
    const out = { pm: names('jpm'), sup: names('jsup'), pmList: window._pmList(window._crm.users).map(u => u.name) }; box.remove(); return out;
  });
  const APMS = ['Amy Apm', 'Ann Asst', 'Abe Short'];
  ok('B2 Job team: the PM list has every APM (they own jobs) — "Assistant Project Manager", "Assistant PM", "APM"', APMS.every(n => lists.pm.includes(n)) && lists.pm.includes('Pat Pm') && !lists.pm.includes('Ed Est') && !lists.pm.includes('Sam Super'), lists.pm);
  ok('B2 Job team: the Super / APM list has every APM and the superintendent, not the estimator', APMS.every(n => lists.sup.includes(n)) && lists.sup.includes('Sam Super') && !lists.sup.includes('Ed Est'), lists.sup);
  ok('B3 the job form\'s PM pick-list (_pmList) has every APM', APMS.every(n => lists.pmList.includes(n)) && !lists.pmList.includes('Ed Est'), lists.pmList);

  const sf = await A.ev(() => { const P = id => window._crm.projects.find(x => x.id === id); const d = id => { const E = window._gcSafety.evalJob(P(id)); const r = E.rows.find(x => x.id === 'daily'); return { fill: (r.fillers || []).map(x => x.name), st: r.status }; }; return { a: d('AJ1'), b: d('AJ2'), c: d('AJ3') }; });
  ok('B4 safety: an "Assistant Project Manager" as the job\'s superintendent does the daily safety check (not the PM)', sf.a.fill.join() === 'Amy Apm' && /missing|later/.test(sf.a.st), sf.a);
  ok('B4 safety: an "APM" counts the same', sf.b.fill.join() === 'Abe Short' && /missing|later/.test(sf.b.st), sf.b);
  ok('B4 safety: no super / APM on the job → not due (never the PM\'s)', sf.c.st === 'notdue', sf.c);
  const hold = await A.ev(() => { const RH = window._gcRoleHolders, U = window._crm.users; const with1 = RH.holder('super'); window._crm.users = U.filter(u => u.role !== 'Superintendent'); let without = null; try { without = RH.holder('super'); } finally { window._crm.users = U; } return { with1: with1 && with1.name, without: without && without.name }; });
  ok('B5 "the Superintendent" role holder: the superintendent; nobody in that role → an APM', hold.with1 === 'Sam Super' && APMS.includes(hold.without), hold);
  const va = await A.ev(() => { const v0 = window._gcApm.iAmApm(); window._gcVAS.set('Assistant PM'); const v1 = window._gcApm.iAmApm(), r1 = window._gcRP.role(); window._gcVAS.set(''); return { v0, v1, r1, v2: window._gcApm.iAmApm() }; });
  ok('B6 the owner is not an APM; 👁 View as Assistant PM previews the APM (PM screens + super)', !va.v0 && va.v1 && va.r1 === 'Project Manager' && !va.v2, va);
  ok('B7 no page errors (owner)', errsOf(A).length === 0, errsOf(A).slice(0, 3));

  console.log('C. the CRM — an APM signed in');
  const C = await desk(AMY, 'apm');
  await C.ev(() => { try { window._setView('dashboard'); } catch (e) {} }); await H.sleep(2500);
  const me = await C.ev(() => ({ st: window._gcApm.state(), role: window._gcRP.role(), admin: !!(window.__GC_AUTH__ && window.__GC_AUTH__.isAdmin && window.__GC_AUTH__.isAdmin()), nav: __nav(),
    sp1: !!(window._gcSuperPortal && window._gcSuperPortal.isSuper()), can1: !!window._gcSuperPortal.can(window._crm.projects.find(x => x.id === 'AJ1')), can3: !!window._gcSuperPortal.can(window._crm.projects.find(x => x.id === 'AJ3')),
    isPm: !!(window._gcIsPM && (localStorage.setItem('grayco_user', 'aapm@grayco-cs.com'), window._gcIsPM())) }));
  ok('C1 the APM works the PM screens (role Project Manager) and is an APM', me.st.apm && me.role === 'Project Manager' && me.isPm, me);
  ok('C1 the menu has every Superintendent tab the page offers (PM tabs + the super\'s: Site Book, Punch List, Subs, Photos, Forms …)', me.st.hooked && me.st.superTabs.length >= 5 && me.st.superTabs.every(id => me.st.menu.includes(id)) && me.st.superTabs.includes('sitebook'), me.st);
  /* patch PMPOSTALL (owner 12/21): "APMs don't have to be assigned to a job officially to add info or help run the project" — the APM's
     field powers (🔧 Sub portal, posts) are on every job now; the customer portal is not theirs (FIELDPORTAL perms().cust). */
  ok('C2 the super\'s field powers on the job where they are the superintendent — and, since PMPOSTALL, on every job', me.sp1 && me.can1 && me.can3, { sp1: me.sp1, can1: me.can1, can3: me.can3 });
  ok('C3 no owner / admin / payroll / accounting: not an admin; no Admin, Payroll, P&L, Tax, Invoices or Payments tab', !me.admin && !me.nav.some(t => /(^|\s)(Admin|Payroll|P&L|Tax Center|Invoices|Payments|Accounting)$/i.test(t)), me.nav);
  ok('C4 no page errors (APM)', errsOf(C).length === 0, errsOf(C).slice(0, 3));
} catch (e) { ok('the CRM run finished', false, String(e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
const pass = R.filter(Boolean).length;
console.log((pass === R.length ? '' : 'FAILED ') + 'APMROLE ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
