// test_NOLAUNCH.mjs <build-dir> [shot-dir] — patch NOLAUNCH (owner 12/23: "just delete launch job the entire feature. We will add project and
// add lead how we have been doing"). Offline harness, made-up people, leads and jobs only; nothing leaves this computer.
//   A. the page itself: no "Launch Job" in the tab lists, the search list, the help or the welcome
//   B. an admin on a desktop: a page left on 'launchjob' opens on a real screen (the CRM starts every page on the Dashboard); old code / an old link
//      asking for the screen opens ➕ New project over Projects, once; no Launch Job in the menu, the tab search or Show / Hide tabs; Fill from a lead; a partner's job → the form filled in → the approval clears;
//      the customer page's ＋ New project; the schedule's "+ Create project"; an invoice's New project form is as it was
//   C. a PM on a desktop: his won lead → ＋ Make it a project → the form is filled in → save → the project exists, is linked, is his; the lead is Won.
//      Press it again → opens that project (never a second one). Another PM's job at the same address: told, not shown.
//   D. a PM on a phone (390 px): the same; no Launch Job in More; the form fits; a won lead becomes a project
//   E. a Superintendent with an old saved view: no form, not a blank page
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_NOLAUNCH.mjs <build-dir> [shot-dir]     NL_ONLY=<letters>
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = process.env.NL_ONLY || 'ABCDE';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(process.cwd(), 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;
let bad = 0, n = 0; const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
const ok = (what, c, info) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + what + (!c && info !== undefined ? '  — ' + J(info).slice(0, 700) : '')); };
process.on('unhandledRejection', e => console.log('unhandled', String(e && e.message || e).slice(0, 200)));

/* ── A. the page's own text (comments aside) ── */
if (ONLY.includes('A')) {
  const idx = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8'), L = idx.split('\n');
  const lists = L.filter(l => /launchjob/.test(l)).map(l => l.replace(/\/\*.*?\*\//g, ''));
  const RE = /id: ?["']launchjob["']|["']\w+["'], ?["']launchjob["']|["']launchjob["'], ?["']\w+["']|launchjob["']?: ?["'1]/;
  const tabs = lists.filter(l => RE.test(l)).map(l => (l.match(new RegExp('.{0,60}(' + RE.source + ').{0,40}')) || [])[0]);
  ok('A1 no tab list, menu, role or search list names launchjob', tabs.length === 0, tabs.slice(0, 4));
  const help = L.filter(l => /^var BUILTIN = |^var VIDEOS = |_gcPlaybookHTML = |Add a Project<\/td>|title: 'Launch|\['🚀', /.test(l)).filter(l => /launch job|launch the job|launch a job/i.test(l)).map(l => l.slice(0, 60));
  ok('A2 the help, videos, playbook, tour and welcome do not send anyone to Launch Job', help.length === 0, help);
  ok('A3 the features list does not name it', !/launchjob/.test(fs.readFileSync(path.join(REPO, 'features-core.js'), 'utf8')));
  ok('A4 no button says Convert to job / New job with the rocket', !/data-d="convert">[^<]*(Convert|Launch)/.test(idx) && !/>🚀 New job</.test(idx));
}

/* ── the made-up world ── */
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = byId('u-wesley');
const PM = 'casey.samplepm@grayco-cs.com', PMN = 'Casey Samplepm', SUP = 'sam.super@grayco-cs.com', SUPN = 'Sam Super';
H.ACCOUNTS[PM] = { id: 'u-nl-pm', name: PMN, role: 'staff' }; H.ACCOUNTS[SUP] = { id: 'u-nl-sup', name: SUPN, role: 'staff' };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const lead = (id, x) => Object.assign({ id, client: 'Pat Sample', contactName: 'Pat Sample', firstName: 'Pat', lastName: 'Sample', phone: '901-555-0111', email: 'pat.sample@example.test', city: 'Memphis', state: 'TN', zip: '38103',
  type: 'Roofing', leadKind: 'Homeowner', trade: 'Roofing', stage: 'Won', wonAt: ago(40), source: 'Google', scope: 'Tear off and new shingles', estValue: 12500, pm: PMN, assignedTo: PMN, contactedAt: ago(58), createdAt: ago(60) /* older than the rule that makes a new lead's bid job by itself */, updatedAt: ago(1), leadOrigin: 'grayco' }, x);
function world(){
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Alex Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: PMN, email: PM, role: 'Project Manager', active: true }, { id: 'u3', name: SUPN, email: SUP, role: 'Superintendent', active: true },
    { id: 'u4', name: 'Lee Otherpm', email: 'lee.otherpm@example.test', role: 'Project Manager', active: true }]);
  cset('leads', [lead('NLW1', { name: 'Sample Porch Roof', address: '11 Sample St' }), lead('NLW2', { name: 'Demo Shed Roof', address: '12 Demo Ln', client: 'Dana Demo', contactName: 'Dana Demo', firstName: 'Dana', lastName: 'Demo', phone: '901-555-0122', email: 'dana@example.test' }),
    lead('NLW3', { name: 'Test Garage Roof', address: '13 Testing Ave', client: 'Terry Test', contactName: 'Terry Test', firstName: 'Terry', lastName: 'Test', phone: '901-555-0133', email: 'terry@example.test' }),
    lead('NLO1', { name: 'Lee Hidden Lead', address: '77 Hidden Rd', client: 'Hank Hidden', contactName: 'Hank Hidden', pm: 'Lee Otherpm', assignedTo: 'Lee Otherpm' })]);
  cset('projects', [{ id: 'NLP1', autoPO: 'R7001', name: 'Lee Secret Kitchen', client: 'Lou Secret', clientPhone: '901-555-0144', address: '44 Secret St, Memphis TN', pm: 'Lee Otherpm', status: 'active', contract: 55555, type: 'Residential Reno', createdAt: ago(20), updatedAt: ago(2) },
    { id: 'NLP2', autoPO: 'R7002', name: 'Casey Own Deck', client: 'Olive Own', clientPhone: '901-555-0155', address: '55 Own St, Memphis TN', pm: PMN, status: 'active', contract: 4000, type: 'Residential Reno', superintendent: SUPN, createdAt: ago(20), updatedAt: ago(2) }]);
  cset('customers', [{ id: 'NLC1', name: 'Cora Customer', phone: '901-555-0166', email: 'cora@example.test', address: '66 Billing Blvd, Memphis TN' }]);
  ['vendors', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'dailyLogs', 'estimates', 'subs'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
}
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
/* a page left on Launch Job, opened again signed in: the old view is what this computer remembers */
const OLDVIEW = () => { try { if (sessionStorage.getItem('nl_old') === '1') { sessionStorage.setItem('nl_old', '2'); localStorage.setItem('grayco_view', 'launchjob'); localStorage.setItem('gc_tabvis_seen_v1', JSON.stringify({ order: ['dashboard', 'launchjob', 'leads'], lab: { launchjob: { l: 'Launch Job', ic: '🚀' } } })); } } catch (e) {} };
H.onFn('texts', () => ({ ok: true, ready: true, paused: true })); H.onFn('lead-mail', () => ({ ok: true, entries: [] })); H.onFn('portal-access', () => ({ ok: true })); H.onFn('appr-away', () => ({ ok: true }));
async function boot(who, email, phone){
  const A = await H.computer(who, Object.assign({ build: REPO, init: [SEEN, OLDVIEW] }, phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }));
  await H.signIn(A, email, 30000);
  const up = () => waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 3 && (window._crm.leads || []).length), null, 90000);
  await up(); await A.ev(() => sessionStorage.setItem('nl_old', '1')); await A.page().reload({ waitUntil: 'domcontentloaded' }); await sleep(1500); await up();
  return A;
}
/* the page as it opened with the old view saved, then an old link / old code asking for the screen */
const opened = A => A.ev(() => ({ v: localStorage.getItem('grayco_view'), m: ((document.querySelector('#root main') || document.body).innerText || '').trim().length, form: !!document.getElementById('gc-np-ov') }));
const fine = v => v.m > 60 && v.v !== 'launchjob';
const oldLink = A => A.ev(() => { window._setView('launchjob'); });
const shot = async (A, f) => { if (SHOTS) try { await A.page().screenshot({ path: path.join(SHOTS, f) }); } catch (e) {} };
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR/i;
const errs = A => A.errs.filter(e => !NOISE.test(e)).concat(A.dialogs || []);
/* what the form shows */
const form = A => A.ev(() => { const o = document.getElementById('gc-np-ov'); if (!o) return null; const v = k => { const e = o.querySelector('[data-np="' + k + '"]'); return e ? e.value : null; }, d = o.querySelector('[role="dialog"]').getBoundingClientRect();
  return { cust: v('cust'), name: v('name'), addr: v('addr'), ph: v('ph'), em: v('em'), type: v('type'), pm: v('pm'), status: v('status'), contract: v('contract'), scope: v('scope'), source: v('source'), notes: v('notes'), leads: [...o.querySelectorAll('[data-np="fromlead"] option')].map(x => x.textContent),
    ok: (o.querySelector('[data-np="ok"]') || {}).textContent, dups: (o.querySelector('[data-np="dups"]') || {}).innerText || '', err: (o.querySelector('[data-np="err"]') || {}).textContent, text: o.innerText.replace(/\s+/g, ' ').slice(0, 900), w: Math.round(d.width), wide: o.scrollWidth > innerWidth + 1, custs: [...o.querySelectorAll('datalist option')].map(x => x.value) }; });
const formUp = async (A, ms) => { await waitFor(A, () => !!document.getElementById('gc-np-ov'), null, ms || 20000); await sleep(500); return form(A); };
const press = (A, k) => A.page().locator('#gc-np-ov [data-np="' + k + '"]').first().click({ timeout: 6000 }).then(() => true, () => false);
const setF = (A, k, v) => A.ev(([k, v]) => { const e = document.querySelector('#gc-np-ov [data-np="' + k + '"]'); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return e.value; }, [k, v]);
const projs = A => A.ev(() => JSON.parse(JSON.stringify(window._crm.projects || [])));
const leadOf = (A, id) => A.ev(id => { let L = null; try { window._setLeads(p => { L = p; return p; }); } catch (e) {} const l = (L || window._crm.leads || []).find(x => x && x.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const saved = (A, re) => waitFor(A, re => { const p = (window._crm.projects || []).find(x => x && new RegExp(re).test(x.name || '')); return p ? JSON.parse(JSON.stringify(p)) : null; }, re, 20000);
const inMenu = A => A.ev(() => [...document.querySelectorAll('nav button, aside button, nav a, aside a, [class*="more"] button')].filter(b => /launch job/i.test((b.textContent || '').trim())).map(b => b.textContent.trim().slice(0, 40)));
/* the lead's button, the ✅ Before you book panel when it asks */
async function toProject(A, id){
  await A.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(2500);
  await A.ev(id => { try { window._gcLeadsHub.close(); } catch (e) {} window._gcLeadsHub.open(id); }, id);
  await waitFor(A, () => !!document.querySelector('#gcl-drawer [data-d="convert"]'), null, 15000); await sleep(800);
  const show = () => A.ev(() => { const b = document.querySelector('#gcl-drawer [data-d="convert"]'); for (let d = b && b.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; if (b) b.scrollIntoView({ block: 'center' }); });
  await show();
  const label = await A.ev(() => (document.querySelector('#gcl-drawer [data-d="convert"]') || {}).textContent);
  const tap = async () => { await show(); return A.page().locator('#gcl-drawer [data-d="convert"]').click({ timeout: 8000 }).then(() => true, () => false); };
  await tap();
  const gcai = await waitFor(A, () => document.getElementById('gc-np-ov') ? 'form' : document.querySelector('#gcl-drawer .gcai') ? 'ask' : null, null, 6000);
  if (gcai === 'ask') {
    await A.page().locator('#gcl-drawer .gcai [data-gcai-kind="homeowner"]').first().click().catch(() => {}); await sleep(400);
    const l = await leadOf(A, id);
    for (const [f, v] of [['first', l.firstName], ['last', l.lastName], ['phone', l.phone], ['street', l.address], ['city', 'Memphis'], ['state', 'TN'], ['zip', '38103']]) { const b = A.page().locator('#gcl-drawer .gcai input[data-gcai-f="' + f + '"]').first(); if (await b.count() && !(await b.inputValue())) await b.fill(v); }
    const t = A.page().locator('#gcl-drawer .gcai select[data-gcai-f="trade"]').first(); if (await t.count() && !(await t.inputValue())) await t.selectOption({ index: 1 }).catch(() => {});
    await sleep(600); await tap();
  }
  return label;
}

/* ── B. the admin, desktop ── */
if (ONLY.includes('B')) {
  world(); const A = await boot('admin', ADM);
  const o0 = await opened(A); ok('B1 a page left on Launch Job opens again on a real screen, not a blank one', fine(o0), o0);
  await oldLink(A); const f0 = await formUp(A); await shot(A, 'nl_admin_oldview.png');
  const v0 = await A.ev(() => ({ v: localStorage.getItem('grayco_view'), h: ((document.querySelector('#root main') || {}).innerText || '').slice(0, 300) }));
  ok('B1 an old link to Launch Job opens ➕ New project over Projects', !!f0 && v0.v === 'projects' && /Project/.test(v0.h), { f0: !!f0, v0 });
  ok('B1 …the form says so, starts empty and offers "Fill from a lead"', !!f0 && /New project/.test(f0.text) && !/invoice/i.test(f0.text) && !f0.name && f0.leads.some(x => /Sample Porch Roof/.test(x)), f0);
  await press(A, 'x'); await sleep(1500);
  ok('B1 …once: closed stays closed', !(await form(A)) && (await A.ev(() => localStorage.getItem('grayco_view'))) === 'projects');
  ok('B2 no Launch Job in the menu', (await inMenu(A)).length === 0, await inMenu(A));
  const ix = await A.ev(() => ({ s: window._gcTabVisIndex([]).filter(t => /launch/i.test(t.id + t.label)), l: window._gcTabVis.list().filter(t => /launch/i.test(t.id + t.l)) }));
  ok('B2 …nor in 🔍 Search tabs or Show / Hide tabs (this computer remembered it)', !ix.s.length && !ix.l.length, ix);
  const typed = await A.ev(async () => { const i = document.getElementById('gc-navsearch'); if (!i) return 'no box'; i.focus(); i.value = 'launch job'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 400)); const t = [...document.querySelectorAll('.gc-nsr-item')].map(x => x.textContent); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); return t; });
  ok('B2 …typing "launch job" in the tab search finds nothing', Array.isArray(typed) && !typed.length, typed);
  /* old code that still asks for the screen; then Fill from a lead */
  await A.ev(() => window._setView('launchjob')); const f1 = await formUp(A);
  ok('B3 old code asking for the screen gets the same form', !!f1 && (await A.ev(() => localStorage.getItem('grayco_view'))) === 'projects', f1);
  await A.ev(() => { const s = document.querySelector('#gc-np-ov [data-np="fromlead"]'), o = s && [...s.options].find(o => /Demo Shed Roof/.test(o.textContent)); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } }); await sleep(900);
  const f2 = await form(A); await shot(A, 'nl_admin_fromlead.png');
  ok('B3 ✨ Fill from a lead fills the form (name, client, address, phone, e-mail, type, PM, amount)', !!f2 && f2.name === 'Demo Shed Roof' && f2.cust === 'Dana Demo' && /12 Demo Ln/.test(f2.addr) && /0122/.test(f2.ph) && f2.em === 'dana@example.test' && f2.type === 'Roofing' && f2.pm === PMN && f2.contract === '12500', f2);
  await press(A, 'ok'); let P = await saved(A, 'Demo Shed Roof'); await sleep(2500);
  let l = await leadOf(A, 'NLW2');
  ok('B3 …saved: the project is there, linked to the lead; the lead is Won', !!P && P.leadId === 'NLW2' && P.pm === PMN && !!P.autoPO && +P.contract === 12500 && l.stage === 'Won' && l.convertedTo === P.id && l.converted === true, { P, l: l && { st: l.stage, c: l.convertedTo } });
  /* no phone / e-mail: asked for (every job needs one); a type is asked for */
  await A.ev(() => window._setView('launchjob')); await formUp(A); await setF(A, 'name', 'Nobody Reachable'); await press(A, 'ok'); await sleep(400); const f3 = await form(A);
  ok('B4 a project with no type is asked for it', !!f3 && /type/i.test(f3.err), f3 && f3.err);
  await setF(A, 'type', 'Roofing'); await press(A, 'ok'); await sleep(400); const f4 = await form(A);
  ok('B4 …and for a phone or an e-mail', !!f4 && /phone or e-mail/i.test(f4.err) && !(await projs(A)).some(p => p.name === 'Nobody Reachable'), f4 && f4.err);
  await press(A, 'x');
  /* a partner's job */
  await A.ev(at => { localStorage.setItem('gc_office_tasks', JSON.stringify([{ id: 'NLT1', kind: 'partner_job', label: 'New job from Demo Partner', partner: 'Demo Partner', addedAt: at, updatedAt: at, done: false, job: { name: 'Partner Fence', client: 'Paul Partnerson', address: '88 Partner Pl', clientPhone: '901-555-0188', clientEmail: 'paul@example.test', scope: 'New fence', contract: 900, notes: 'Gate code 1' } }])); window._gcPartnerJobOpen(JSON.parse(localStorage.getItem('gc_office_tasks'))[0]); }, ago(0));
  const f5 = await formUp(A); await shot(A, 'nl_admin_partner.png');
  ok('B5 a partner\'s job: ✅ Approve opens the form filled in', !!f5 && f5.name === 'Partner Fence' && f5.cust === 'Paul Partnerson' && f5.contract === '900' && f5.scope === 'New fence' && f5.source === 'Demo Partner' && /Gate code 1/.test(f5.notes), f5);
  await setF(A, 'type', 'Other'); await setF(A, 'notes', ''); await press(A, 'ok'); P = await saved(A, 'Partner Fence');
  const t = await waitFor(A, () => { const x = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').find(x => x.id === 'NLT1'); return x && x.done ? x : null; }, null, 25000);
  ok('B5 …saved: the approval clears itself, tied to the project (also when the notes were wiped)', !!P && !!t && t.pid === P.id, { P: P && P.id, t });
  /* the customers list and the customer page */
  await A.ev(() => { window._gcNewJobForm({ client: 'Cora Customer', clientPhone: '901-555-0166', clientEmail: 'cora@example.test', billingAddress: '66 Billing Blvd, Memphis TN' }); }); const f6 = await formUp(A);
  ok('B6 a customer\'s ＋ New project: customer, phone and e-mail in; the job\'s address left to type', !!f6 && f6.cust === 'Cora Customer' && /0166/.test(f6.ph) && f6.addr === '', f6);
  await press(A, 'x');
  /* the schedule's "+ Create project" */
  await A.ev(() => { const i = document.createElement('input'); i.id = 'nl-sched'; document.body.appendChild(i); window._gcCreateProjectFromSchedule('Schedule Made Job', i); }); const f7 = await formUp(A);
  ok('B7 the schedule\'s "+ Create project" opens the form with the name', !!f7 && f7.name === 'Schedule Made Job', f7);
  await setF(A, 'type', 'Other'); await setF(A, 'ph', '901-555-0199'); await press(A, 'ok'); P = await saved(A, 'Schedule Made Job'); await sleep(1500);
  const sv = await A.ev(() => document.getElementById('nl-sched').value);
  ok('B7 …saved, and the schedule\'s box holds that project', !!P && sv === 'Schedule Made Job [' + P.autoPO + ']', sv);
  /* the invoice's own form */
  await A.ev(() => { window._gcNewProjectFor({ kind: 'client', client: 'Ivy Invoice', memo: 'Old gutters', amount: 300, date: '2025-02-01' }); }); const f8 = await formUp(A);
  ok('B8 an invoice\'s New project form is as it was', !!f8 && /invoice/i.test(f8.text) && f8.ok === 'Create project & use it' && f8.status === 'completed' && f8.scope === null, f8);
  await press(A, 'x');
  ok('B9 no page errors, no pop-ups', errs(A).length === 0, errs(A)); await A.close();
}

/* ── C. the PM, desktop ── */
if (ONLY.includes('C')) {
  world(); const A = await boot('pm', PM); const o0 = await opened(A); await oldLink(A); const f0 = await formUp(A);
  ok('C1 a PM\'s page left on Launch Job opens on a real screen', fine(o0), o0);
  ok('C1 …an old link opens the form for him too, PM = him, only his leads offered, no other PM\'s customers', !!f0 && f0.pm === PMN && f0.leads.some(x => /Sample Porch/.test(x)) && !f0.leads.some(x => /Lee Hidden/.test(x)) && !f0.custs.some(x => /Secret|Hidden/.test(x)), f0);
  await setF(A, 'addr', '44 Secret St, Memphis TN'); await sleep(700); const f1 = await form(A);
  ok('C1 …another PM\'s job at the same address: he is told to ask the office, its name / PO are not shown', !!f1 && /ask the office/i.test(f1.dups) && !/Secret Kitchen|R7001|Lou/.test(f1.dups), f1 && f1.dups);
  await press(A, 'x');
  ok('C2 no Launch Job in his menu', (await inMenu(A)).length === 0, await inMenu(A));
  const lab = await toProject(A, 'NLW1'); const f2 = await formUp(A); await shot(A, 'nl_pm_form.png');
  ok('C3 the won lead\'s button says ＋ Make it a project', /＋ Make it a project/.test(lab || ''), lab);
  ok('C3 …the form is filled in from the lead', !!f2 && f2.name === 'Sample Porch Roof' && f2.cust === 'Pat Sample' && /11 Sample St/.test(f2.addr) && !/Memphis.*Memphis/.test(f2.addr) && /0111/.test(f2.ph) && f2.em === 'pat.sample@example.test' && f2.type === 'Roofing' && f2.pm === PMN && f2.contract === '12500' && /shingles/.test(f2.scope) && /Google/.test(f2.source) && /From lead/.test(f2.notes), f2);
  await press(A, 'ok'); const P = await saved(A, 'Sample Porch Roof'); await sleep(3500); await shot(A, 'nl_pm_saved.png');
  const l = await leadOf(A, 'NLW1');
  ok('C4 saved: the project exists, his, with a PO, linked both ways; the lead is Won', !!P && P.leadId === 'NLW1' && P.fromLeadId === 'NLW1' && P.pm === PMN && !!P.autoPO && +P.contract === 12500 && /shingles/.test(P.scope) && P.status === 'bidding' && l.stage === 'Won' && l.convertedTo === P.id && l.projectId === P.id && l.status === 'converted', { P, l: l && { st: l.stage, s: l.status, c: l.convertedTo } });
  ok('C4 …his screen goes to that project', /Sample Porch Roof/.test(await A.ev(() => ((document.querySelector('#root main') || {}).innerText || '').slice(0, 3000))) && !(await form(A)));
  const list = k => { let v = cget(k); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} if (v && Array.isArray(v.v)) v = v.v; const m = cget(k + '__manifest'); if (m && m.chunked) { v = []; for (let i = 0; i < m.count; i++) { let c = cget(k + '__chunk' + i); if (typeof c === 'string') try { c = JSON.parse(c); } catch (e) {} v = v.concat(c || []); } } return Array.isArray(v) ? v : []; };
  let cl = false; for (let i = 0; i < 60 && !cl; i++) { cl = list('projects').some(p => p && P && p.id === P.id && p.leadId === 'NLW1'); if (!cl) await sleep(500); }
  ok('C4 …and it reaches the company copy', cl);
  const n0 = (await projs(A)).length;
  await A.ev(id => { window._gcNewJobForm({ leadId: id, name: 'Sample Porch Roof' }); }, 'NLW1'); await sleep(1500);
  ok('C5 the same lead again: opens that project, no second one', !(await form(A)) && (await projs(A)).length === n0);
  ok('C6 no page errors, no pop-ups', errs(A).length === 0, errs(A)); await A.close();
}

/* ── D. the PM, phone ── */
if (ONLY.includes('D')) {
  world(); const A = await boot('pmphone', PM, true); const o0 = await opened(A); await oldLink(A); const f0 = await formUp(A);
  ok('D1 phone: a page left on Launch Job opens on a real screen', fine(o0), o0); await shot(A, 'nl_phone_oldview.png');
  ok('D1 phone: an old link opens the form; it fits 390 px', !!f0 && f0.w <= 390 && !f0.wide, f0);
  await press(A, 'x'); await sleep(800);
  ok('D2 phone: no Launch Job in the menu / More', (await inMenu(A)).length === 0 && !(await A.ev(() => /Launch Job/i.test(document.body.innerText))), await inMenu(A));
  await A.ev(() => { window._gcNewJobForm(window._gcLeadFill.fill(window._gcLeadFill.list().find(l => l.id === 'NLW3'))); });
  const f1 = await formUp(A); await shot(A, 'nl_phone_form.png');
  ok('D3 phone: his won lead fills the form', !!f1 && f1.name === 'Test Garage Roof' && f1.cust === 'Terry Test' && f1.pm === PMN, f1);
  await A.page().locator('#gc-np-ov [data-np="ok"]').scrollIntoViewIfNeeded().catch(() => {}); await press(A, 'ok');
  const P = await saved(A, 'Test Garage Roof'); await sleep(3000); const l = await leadOf(A, 'NLW3'); await shot(A, 'nl_phone_saved.png');
  ok('D3 …saved, linked, the lead Won', !!P && P.leadId === 'NLW3' && l.convertedTo === P.id && l.stage === 'Won', { P, l: l && l.convertedTo });
  ok('D4 no page errors, no pop-ups', errs(A).length === 0, errs(A)); await A.close();
}

/* ── E. a Superintendent ── */
if (ONLY.includes('E')) {
  world(); const A = await boot('super', SUP); await sleep(9000); await shot(A, 'nl_super.png');
  const v = await A.ev(() => ({ v: localStorage.getItem('grayco_view'), m: ((document.querySelector('#root main') || document.body).innerText || '').trim().length }));
  ok('E1 a Superintendent\'s old saved view: no form (the office adds projects), not a blank page', !(await form(A)) && v.v !== 'launchjob' && v.m > 60, v);
  await A.ev(() => window._setView('launchjob')); await sleep(2500);
  ok('E2 …old code asking for it: no form, no error, not blank', !(await form(A)) && (await A.ev(() => localStorage.getItem('grayco_view'))) !== 'launchjob' && errs(A).length === 0, errs(A)); await A.close();
}
console.log((bad ? 'FAILED ' + bad + ' of ' : 'ALL PASS ') + n); process.exit(bad ? 1 : 0);
