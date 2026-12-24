// test_NEWPERSON.mjs <build-dir> [shot-dir] — owner 12/24: "I need to make sure I can add new pms soon." An owner on a PHONE adds a Project
// Manager, an Assistant PM, a Superintendent, an Insurance PM and an office person with ⚙ Admin → + Add Employee: one form, one time, and
// each can sign in, on a phone, to the right home with the right limits. Then: somebody typed in once already (on the Employees list with
// the same e-mail; with another e-mail; or only on the sign-in list) → never two records, nothing lost; EDIT to another role changes what
// they can open; somebody who leaves. The server (positions.js) is a small fake built on the shared rules; made-up people, nothing leaves.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url';
const require = createRequire(import.meta.url), HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href), T = require(path.join(HERE, '../../netlify/functions/_lib/positions-team.js'));
const DESK = process.env.DESK === '1';   /* the owner adds, and the new person signs in, on a computer */
let n = 0, bad = 0; const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null, ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const OWN = 'olive.owner@example.test', NOISE = /ResizeObserver|Script error|Failed to fetch|net::ERR|Load failed|AbortError/i, iso = d => new Date(Date.now() - d * 864e5).toISOString();
H.ACCOUNTS[OWN] = { id: 'u-own', name: 'Olive Owner', role: 'admin' };
const STAFF = {};   /* the sign-in list */ const CALLS = [];
const sign = (email, name, pid) => { STAFF[email] = { email, name, position: pid }; H.ACCOUNTS[email] = H.ACCOUNTS[email] || { id: 'u-' + email.replace(/[^a-z]/g, ''), name, role: 'staff' }; H.SS.staff[email] = { profile: T.LEGACY[pid].profile }; };
const listOut = () => ({ ok: true, ready: true, routing: {}, people: Object.values(STAFF).map(p => ({ email: p.email, name: p.name, title: '', position: p.position, positionTitle: T.effective({}, p.position).title, extras: { add: [], remove: [] } })), picker: T.PICKER, kinds: T.ALERT_KINDS, levels: T.LEVELS,
  positions: T.list({}).map(p => Object.assign({}, p, { holders: 0, version: 0 })), me: { email: OWN, owner: true, exec: false, canManage: true, canAdd: true, positionId: 'owner', caps: T.effective({}, 'owner').caps } });
H.onFn('positions', ({ body: b, method, query }) => {
  if (method === 'GET') return query.action === 'history' ? { ok: true, audit: [] } : listOut(); CALLS.push(b);
  if (b.action === 'add-person') { if (STAFF[b.email]) return { status: 409, body: { ok: false, error: 'That e-mail is already on the team. Use “Change position” on their row.' } };
    const p = T.effective({}, b.position), L = T.legacyFor(p); sign(b.email, b.name, b.position);
    return { ok: true, email: b.email, created: true, tempPassword: 'Demo7TempPass9xY', position: { id: p.id, title: p.title, base: p.base }, legacy: L, person: { name: b.name, email: b.email, role: L.peopleRole, title: b.title || p.title, phone: b.cell, payType: L.payType || b.pay, startDate: b.startDate, positionId: p.id } }; }
  if (b.action === 'assign') { if (!STAFF[b.email]) return { status: 404, body: { ok: false, error: 'That person is not on the Team access list yet — use ➕ Add a person.' } }; sign(b.email, STAFF[b.email].name, b.position); const p = T.effective({}, b.position); return { ok: true, email: b.email, position: p, legacy: T.legacyFor(p), saved: true, note: '' }; }
  return { ok: true };
});
H.onFn('exec-admin', ({ query }) => query.action === 'me' ? { ok: true, tier: { owner: true }, executives: [] } : { ok: true, ready: true, owners: [], executives: [], grants: [] });
H.onFn('staff-admin', ({ query, body: sb }) => sb && sb.action === 'remove' ? (CALLS.push(sb), delete STAFF[sb.email], { ok: true, email: sb.email, removed: true, signInBlocked: true }) : query.action === 'list' ? { staff: Object.values(STAFF).map(p => ({ email: p.email, name: p.name, role: 'staff', active: true })) } : { email: OWN, role: 'admin' });
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Olive Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Lee Marsh', email: 'lee.marsh@example.test', role: 'Project Manager', active: true, payType: 'salary' },
  { id: 'u7', name: 'Dana Typed', email: 'dana.typed@example.test', role: 'Project Manager', active: true, payType: 'revenue_pct', commPct: 7, baseSalary: 41000, phone: '901-555-0133' },
  { id: 'u8', name: 'Robin Twice', email: 'robint@example.test', role: 'Project Manager', active: true, payType: 'salary', salary: '52000' }]);
H.cset('projects', [{ id: 'P1', autoPO: 'R1', name: 'Mock Kitchen One', client: 'Avery Sample', address: '1 Mock St, Memphis, TN', pm: 'Lee Marsh', status: 'active', contract: 55555, contractStatus: 'signed', createdAt: iso(9), updatedAt: iso(1) }]);
H.cset('leads', [{ id: 'L1', name: 'Mock Porch Lead', client: 'Blake Demoson', phone: '9015553001', pm: 'Lee Marsh', stage: 'Contacted', createdAt: iso(2), updatedAt: iso(1) }]);
['subs', 'vendors', 'customers', 'schedule', 'estimates', 'invs', 'cos', 'punch', 'expenses', 'timesheets', 'projectDocs', 'gc_office_tasks'].forEach(k => H.cset(k, [])); H.cset('gc_automation_pause', { on: false });
sign('sky.signed@example.test', 'Sky Signed', 'pm');   /* on the sign-in list only */

const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
async function boot(email, fresh, desk){ const A = await H.computer(email + n, { build: BUILD, mobile: !desk, init: [NOWRONG].concat(fresh ? [] : [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }]) }); A.in = await H.signIn(A, email, 60000); await H.waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length), null, 90000); A.phone = !desk; if (A.phone) await H.waitFor(A, () => document.documentElement.classList.contains('_fieldmode') && !!document.querySelector('#_gcJobPick.gc-fh,#_gcJobDash'), null, 60000).catch(() => 0); await H.sleep(5000); return A; }
const pic = (A, f) => OUT ? A.page().screenshot({ path: path.join(OUT, f + '.jpg'), type: 'jpeg', quality: 60, scale: 'device', timeout: 15000 }).catch(() => {}) : 0;
/* a finger on a button that can be seen */
let taps = 0;
async function tap(A, rx, ms){ await H.waitFor(A, r => { const x = new RegExp(r, 'i'); return [...document.querySelectorAll('button,[role=button],summary')].some(b => b.getClientRects().length && x.test((b.innerText || '').replace(/\s+/g, ' ').trim())); }, rx, 25000).catch(() => 0); const h = await A.page().evaluateHandle(r => { const x = new RegExp(r, 'i'); return [...document.querySelectorAll('button,[role=button],summary')].filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && x.test((b.innerText || '').replace(/\s+/g, ' ').trim())).pop() || null; }, rx); const e = h.asElement(); if (!e) return false; await e.scrollIntoViewIfNeeded().catch(() => {}); try { await e.click({ timeout: 8000 }); } catch (x) { return false; } taps++; await H.sleep(ms || 900); return true; }
const recs = f => { let v = H.cget('users'); if (typeof v === 'string') v = JSON.parse(v); return (v || []).filter(f); };
const wait = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 25000)) { if (f()) return true; await H.sleep(400); } return !!f(); };
const people = (A, k) => A.ev(k => window._crm.users.filter(u => u.name === k).map(u => ({ id: u.id, email: u.email, role: u.role, pay: u.payType, c: u.commPct, b: u.baseSalary, s: u.salary, ph: u.phone, active: u.active })), k);

/* the way a person gets there. A phone: ☰ More → 👥 Team access → ➕ Add a person (Admin is not on the phone); a computer: Admin → + Add Employee */
const isPhone = P => P.phone !== undefined ? P.phone : P.ev(() => document.documentElement.classList.contains('_fieldmode'));
const emps = async P => { await P.ev(() => window._setView('admin')); await H.sleep(3500); await tap(P, '^👤 Employees', 3000); };   /* ⚙ Admin → 👤 Employees */
async function start(P){
  if (await isPhone(P)) for (let i = 0; i < 3; i++) {   /* the page still draws itself the first seconds after a sign-in on a slow computer: from Home again, like a person */
    await P.ev(() => { document.querySelectorAll('#gc-auth-modal-Dialog').forEach(e => e.remove()); }); taps = 0; const st = [];
    for (const [r, ms] of [['Home$', 1500], ['More$', 2000], ['Team access', 2500], ['^\\+ Add a person$', 3500]]) { const y = await tap(P, r, ms); st.push(r + ':' + (y ? 1 : 0)); if (!y) break; }
    if (st.length === 4 && / ?:1$/.test(st[3])) return true; console.log('  (try ' + (i + 1) + ': ' + st.join(' ') + ')'); await pic(P, 'try_' + i);
  }
  for (let i = 0; i < 3; i++) { await emps(P); if (await tap(P, '^\\+ Add Employee$', 3000)) return true; } return false;   /* a slow computer: Admin draws late */
}
const A = await boot(OWN, false, DESK);
async function form(p, P){ P = P || A; taps = 0; const again = await P.ev(() => { const b = document.querySelector('[data-gpt] [data-a="again"]'); return !!(b && b.offsetParent); });
  const t = again ? await tap(P, '^\\+ Add another person$') : await start(P); let up = await P.ev(() => { const i = document.querySelector('[data-gpt] [data-f="name"]'); return !!(i && i.offsetParent); }); if (!up) return { t, up };
  const G = P.page(); for (const f of ['name', 'cell', 'email']) await G.fill('[data-gpt] [data-f="' + f + '"]', p[f] || ''); await G.selectOption('[data-gpt] select[data-f="position"]', p.pos); const pay0 = await G.inputValue('[data-gpt] select[data-f="pay"]'); if (p.pay !== '') await G.selectOption('[data-gpt] select[data-f="pay"]', p.pay || 'salary'); return { t, up, pay0 }; }
const add = () => tap(A, '^\\+ Add them and make the sign-in$', 2500);
const answer = () => A.ev(() => { const b = document.querySelector('[data-gpt]'); return b ? b.innerText : ''; });

const NEW = [{ k: 'pm', name: 'Casey Newpm', pos: 'pm', role: 'Project Manager' }, { k: 'apm', name: 'Andy Newapm', pos: 'apm', role: 'Assistant Project Manager' }, { k: 'super', name: 'Sam Newsuper', pos: 'superintendent', role: 'Superintendent' },
  { k: 'ins', name: 'Ines Newins', pos: 'insurance_pm', role: 'Insurance' }, { k: 'office', name: 'Fran Newoffice', pos: 'office', role: 'Office' }].filter(p => !ONLY || ONLY.test(p.k));
NEW.forEach((p, i) => { p.email = p.name.toLowerCase().replace(' ', '.') + '@example.test'; p.cell = '901-555-014' + i; });
for (const p of NEW) {
  const f = await form(p); if (p.k === 'pm') { await pic(A, 'add_1_form'); ok(DESK ? 'ADD the form with everything on it opens on a computer: Admin, Employees, + Add Employee' : 'ADD the form with everything on it opens on the phone: More, Team access, Add a person', f.up, f); }
  if (f.up && p.k === 'pm') { ok('ADD pm: Pay starts at "Pick one", with "Hourly people clock in."', f.pay0 === '' && /Hourly people clock in\./.test(await answer()), f);
    const c = await A.ev(() => { const b = document.querySelector('[data-gpt] [data-a="add"]'), g = getComputedStyle(b); return [g.backgroundColor, g.color]; }); ok('ADD pm: the main button is green with white letters', c[0] === 'rgb(21, 128, 61)' && c[1] === 'rgb(255, 255, 255)', c);
    await A.page().selectOption('[data-gpt] select[data-f="pay"]', '').catch(() => 0); }
  if (f.up && p.k === 'pm') { await add(); ok('ADD pm: without Pay nobody is added, and it says what is missing', /Pick Hourly or Salary/.test(await answer()) && !CALLS.some(c => c.action === 'add-person') && !STAFF[p.email], CALLS); await A.page().selectOption('[data-gpt] select[data-f="pay"]', 'salary'); taps--; await H.sleep(400); }
  if (f.up) { ok('ADD ' + p.k + ': no sideways scroll', await A.ev(w => document.documentElement.scrollWidth <= w, DESK ? 1445 : 392)); await add(); }
  const okc = await wait(() => recs(u => u.email === p.email).length === 1), a = await answer(); if (p.k === 'pm') { await A.ev(() => { const x = document.querySelector('[data-added]'); if (x) x.scrollIntoView({ block: 'center' }); }); await pic(A, 'add_2_done'); }
  ok('ADD ' + p.k + ': one form, ' + taps + ' taps: on the list once as ' + p.role + ', and they have a sign-in', okc && recs(u => u.email === p.email)[0].role === p.role && recs(u => u.email === p.email)[0].signInEmail === p.email && !!STAFF[p.email] && /Demo7TempPass9xY/.test(a), { on: recs(u => u.email === p.email), signin: !!STAFF[p.email], a: a.slice(0, 200) });
}
if (!ONLY || ONLY.test('twice')) {
  ok('ADD the sign-in can be copied, and it says what to do next', !!(await A.ev(() => document.querySelector('[data-a="copysign"]'))) && /give them a lead/.test(await answer()));
  /* on the Employees list already, same e-mail */
  if ((await form({ name: 'Dana Typed', cell: '', email: 'dana.typed@example.test', pos: 'pm' })).up) await add(); let l = await people(A, 'Dana Typed');
  ok('TWICE on the list with this e-mail: still one record, pay and phone kept, and a sign-in', l.length === 1 && l[0].id === 'u7' && l[0].pay === 'revenue_pct' && +l[0].c === 7 && +l[0].b === 41000 && l[0].ph === '901-555-0133' && !!STAFF['dana.typed@example.test'], l);
  /* on the list with another e-mail */
  if ((await form({ name: 'Robin Twice', cell: '9015550188', email: 'robin.twice@example.test', pos: 'pm' })).up) await add(); const q = await answer(); await A.ev(() => { const x = document.querySelector('[data-twin]'); if (x) x.scrollIntoView({ block: 'center' }); }); await pic(A, 'add_3_same_person');
  ok('TWICE on the list with another e-mail: it asks if it is the same person, nothing made yet', /already on the Employees list/.test(q) && !STAFF['robin.twice@example.test'], q.slice(0, 300));
  await tap(A, '^Yes, use that record$', 2500); l = await people(A, 'Robin Twice'); ok('TWICE … yes: one record, the new e-mail, pay kept, and a sign-in', l.length === 1 && l[0].id === 'u8' && l[0].email === 'robin.twice@example.test' && l[0].s === '52000' && !!STAFF['robin.twice@example.test'], l);
  /* only on the sign-in list */
  if ((await form({ name: 'Sky Signed', cell: '9015550199', email: 'sky.signed@example.test', pos: 'apm' })).up) await add(); l = await people(A, 'Sky Signed');
  ok('TWICE a sign-in but not on the list: put on the list as the APM, no new password', l.length === 1 && l[0].role === 'Assistant Project Manager' && STAFF['sky.signed@example.test'].position === 'apm' && /could sign in already/.test(await answer()), { l, a: (await answer()).slice(0, 300) });
  /* both */
  if ((await form({ name: 'Dana Typed', cell: '', email: 'dana.typed@example.test', pos: 'apm' })).up) await add(); l = await people(A, 'Dana Typed');
  ok('TWICE on both already: nothing changes and it says so', l.length === 1 && l[0].role === 'Project Manager' && /already on the team and can sign in/.test(await answer()), { l, a: (await answer()).slice(0, 300) });
  ok('TWICE the cloud has each of them once', await wait(() => ['Dana Typed', 'Robin Twice', 'Sky Signed'].every(k => recs(u => u.name === k).length === 1)), recs(u => /Dana|Robin|Sky/.test(u.name)).map(u => [u.id, u.name, u.email]));
}
{ const l = await A.ev(() => (window._pmList(window._crm.users) || []).map(u => u.name)), want = NEW.filter(p => /^(pm|apm|ins)$/.test(p.k)).map(p => p.name), not = NEW.filter(p => /^(super|office)$/.test(p.k)).map(p => p.name);
  ok('PICK the new PM, Assistant PM and Insurance PM can be picked as the PM of a job; the superintendent and the office cannot', want.every(x => l.includes(x)) && !not.some(x => l.includes(x)), l); }
ok('ADMIN no page error, no pop-up', !A.errs.filter(e => !NOISE.test(e)).length && !A.dialogs.length, [A.errs, A.dialogs]);
await A.close();

/* each signs in on a phone for the first time */
const LIM = { pm: { jobs: 0, leads: 0 }, apm: { jobs: 1, leads: 0, nomoney: 1 }, super: { jobs: 0, leads: 0, nomoney: 1 }, ins: { jobs: 0, leads: 0 }, office: { jobs: 1, leads: 1 } };
for (const p of NEW) {
  if (!STAFF[p.email]) { ok('IN ' + p.k + ': can sign in', false, 'no sign-in was made'); continue; }
  const B = await boot(p.email, true, DESK); await H.waitFor(B, () => !!(window._crm && Array.isArray(window._crm.leads) && Array.isArray(window._crm.projects) && (!document.documentElement.classList.contains('_fieldmode') || document.querySelector('#_gcJobPick.gc-fh'))), null, 90000); await H.waitFor(B, e => window._crm.projects.length > 0 && (window._crm.users || []).some(u => u && String(u.email).toLowerCase() === e), p.email, 60000).catch(() => 0); await H.waitFor(B, () => typeof window._gcIAmApm === 'function' && !!window._gcLeadScope && !!window._gcPayReviewCore && typeof window._gcApprovalSet === 'function', null, 90000).catch(() => 0); /* a slow phone: the last pieces of the page */ await H.sleep(5000); await pic(B, 'in_' + p.k); const L = LIM[p.k];
  await H.waitFor(B, () => !!(window._crm && Array.isArray(window._crm.leads) && Array.isArray(window._crm.projects) && window._crm.projects.length && typeof window._gcIAmApm === 'function' && window._gcLeadScope), null, 90000).catch(() => 0);   /* a busy machine: the page may have loaded itself once more meanwhile */
  const v = await B.ev(() => { const jobs = window._gcProjSeesAll && window._gcProjSeesAll() ? window._crm.projects : window._gcProjScope(window._crm.projects), LS = window._gcLeadScope; return { role: (window._gcRP && window._gcRP.role()) || '', pos: (window.GC && GC.position && GC.position() || {}).id, jobs: jobs.length, leads: window._crm.leads.filter(l => !LS || LS.has(l)).length, admin: !!window.__GC_AUTH__.isAdmin(), w: document.documentElement.scrollWidth, t: document.body.innerText }; });
  ok('IN ' + p.k + ': signs in on the ' + (DESK ? 'computer' : 'phone') + ' (' + (v.role || v.pos) + ')', B.in && !v.admin && v.t.length > 150, { in: B.in, t: v.t.slice(0, 200) });
  ok('IN ' + p.k + ': the right limits (' + L.jobs + ' of the other PM\'s jobs, ' + L.leads + ' of his leads)', v.jobs === L.jobs && v.leads === L.leads, { jobs: v.jobs, leads: v.leads, role: v.role, pos: v.pos });
  if (!L.jobs) ok('IN ' + p.k + ': nothing of the other PM on the home screen', !/Mock Kitchen|Mock Porch|Lee Marsh|55,555/.test(v.t), v.t.match(/.{0,40}(Mock Kitchen|Mock Porch|Lee Marsh|55,555).{0,40}/));
  if (p.k === 'pm') { if (!DESK) { const h = await B.ev(() => (document.querySelector('.fh-s') || {}).innerText || ''); ok('IN pm: the home says the position that was picked', /Project Manager/.test(h) && !/Residential/.test(h), h);
      await H.waitFor(B, () => !!document.querySelector('#_gcHelpWelcome[data-gc-welcome-folded]'), null, 30000).catch(() => 0); const g = await B.ev(() => { const t = document.querySelector('#_gcHelpWelcome[data-gc-welcome-folded]'), s = document.querySelector('.fh-s'), q = document.querySelector('#gc-rpb-q'), hd = document.querySelector('.fh-top'); if (!t) return { none: 1 }; const a = t.getBoundingClientRect(), over = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top; }; return { s: over(s), h: over(document.querySelector('.fh-h')), q: over(q), below: a.bottom <= hd.getBoundingClientRect().bottom + 1, a: [a.top, a.bottom, hd.getBoundingClientRect().bottom] }; }); ok('IN pm: "Start here" has its own row, not over the name', !g.none && !g.s && !g.h && !g.q && g.below, g); }
    ok('IN pm: no clock-in for somebody on salary', !(await B.ev(() => [...document.querySelectorAll('#_gcJobPick button')].some(b => b.getClientRects().length && /Clock in/.test(b.innerText)))), 'Clock in'); }
  if (p.k === 'apm') { if (DESK) { await B.ev(() => window._gcField && window._gcField.open && window._gcField.open()); await H.sleep(1500); }   /* a computer has the phone-style home behind a button */
    const h = await H.waitFor(B, () => { const e = document.querySelector('.fh-s'); return e && /Assistant PM/.test(e.innerText) ? e.innerText : null; }, null, 15000); ok('IN apm: the home says Assistant PM, not a PM', /Assistant PM/.test(h || '') && !/Residential PM/.test(v.t), [h, (v.t.match(/.{0,30}Residential PM/) || [])[0]]);
    const g = await B.ev(() => { const P = window._crm.projects.find(x => x.id === 'P1'), C = window._gcPayReviewCore, m = window._gcMeNow || {}; return { job: !!P, pmOfIt: !!(C && C.isJobPm({ id: m.id, name: 'Andy Newapm', email: 'andy.newapm@example.test' }, P)), appr: (window._gcApprovalSet() || {}).total, apm: window._gcIAmApm() }; });
    await B.ev(() => window._setView('approvals')); await H.sleep(3500); const r = await B.ev(() => [...document.querySelectorAll('.apx-row')].filter(e => e.getClientRects().length).map(e => e.innerText.slice(0, 80)));
    await B.ev(() => (window._gcJobDashboard || window._gcOpenJobProfile)('P1')); await H.sleep(4500); const c = await B.ev(() => [...document.querySelectorAll('[data-pmco="complete"],[data-pmco="force"],[data-pmco="confirm"]')].filter(e => e.getClientRects().length).map(e => e.innerText));
    ok('IN apm: another PM\'s job: no approvals of his, no closing out', g.job && g.apm && !g.pmOfIt && !g.appr && !r.length && !c.length, { g, r, c }); await B.ev(() => window._gcField && window._gcField.open && window._gcField.open()); await H.sleep(1500); }
  { const o = await B.ev(() => { const t = document.querySelector('#_gcHelpWelcome[data-gc-welcome-folded]'); if (!t || !t.getClientRects().length) return []; const a = t.getBoundingClientRect(); return [...document.querySelectorAll('button,a,[role=button]')].filter(b => !t.contains(b) && b.getClientRects().length).filter(b => { const r = b.getBoundingClientRect(), x = (Math.max(r.left, a.left) + Math.min(r.right, a.right)) / 2, y = (Math.max(r.top, a.top) + Math.min(r.bottom, a.bottom)) / 2; if (!(r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top)) return false; t.style.setProperty('visibility', 'hidden'); const e = document.elementFromPoint(x, y); t.style.removeProperty('visibility'); return !!e && b.contains(e); /* what lies under another page is not covered by the tag */ }).map(b => b.innerText.trim().slice(0, 30)); }); ok('IN ' + p.k + ': the Start here tag covers no button', !o.length, o); await pic(B, 'home_' + p.k); }
  let money = ''; if (L.nomoney) for (const w of ['dashboard', 'projects', 'payroll', 'invoices']) { await B.ev(w => window._setView(w), w); await H.sleep(2500); const t = await B.ev(() => document.body.innerText); const hit = /[\s\S]{0,60}(?:55,555|77,000|52000|52,000)[\s\S]{0,30}/.exec(t); if (hit) { money += w + ': ' + hit[0].replace(/\s+/g, ' ') + ' '; await pic(B, 'money_' + p.k + '_' + w); } }
  if (L.nomoney) ok('IN ' + p.k + ': no contract or pay amounts on any screen', !money, money);
  ok('IN ' + p.k + ': the first screen fits the ' + (DESK ? 'computer' : 'phone') + ', no page error, no pop-up', v.w <= (DESK ? 1445 : 392) && !B.errs.filter(e => !NOISE.test(e)).length && !B.dialogs.length, [v.w, B.errs, B.dialogs]); await B.close();
}

/* another role, and leaving (an owner on the computer) */
if (!ONLY || ONLY.test('edit')) {
  const D = await boot(OWN, false, true); await emps(D); const who = 'dana.typed@example.test';
  if (!STAFF[who]) sign(who, 'Dana Typed', 'pm');
  const ed = await D.ev(em => { const tr = [...document.querySelectorAll('tr')].find(r => r.innerText.includes('Dana Typed')); const b = tr && [...tr.querySelectorAll('button')].find(b => /^EDIT$/.test(b.innerText.trim())); if (b) b.click(); return !!b; }, who); await H.sleep(1500);
  const set = await D.ev(() => { const s = [...document.querySelectorAll('main select')].find(s => s.offsetParent && [...s.options].some(o => o.text === 'Superintendent')); if (!s) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, [...s.options].find(o => o.text === 'Superintendent').value); s.dispatchEvent(new Event('change', { bubbles: true })); return true; }); await H.sleep(600);
  await D.ev(() => { const s = [...document.querySelectorAll('main select')].find(s => s.offsetParent && [...s.options].some(o => o.text === 'Superintendent')); let c = s; for (let i = 0; i < 14 && c; i++) { c = c.parentElement; const b = c && [...c.querySelectorAll('button')].find(b => /^(Save Changes|Save|Save Employee)$/i.test(b.innerText.trim())); if (b) { b.click(); return true; } } return false; }); await H.sleep(2500); await wait(() => STAFF[who].position === 'superintendent', 8000); await pic(D, 'edit_role');
  await H.waitFor(D, () => window._crm.users.some(u => u.name === 'Dana Typed' && u.role === 'Superintendent'), null, 20000); await wait(() => STAFF[who].position === 'superintendent' && recs(u => u.name === 'Dana Typed' && u.role === 'Superintendent').length === 1);
  const l = await people(D, 'Dana Typed'); ok('EDIT PM → Superintendent: the list and what they can open both change; pay kept', ed && set && l.length === 1 && l[0].role === 'Superintendent' && recs(u => u.name === 'Dana Typed')[0].role === 'Superintendent' && STAFF[who].position === 'superintendent' && l[0].pay === 'revenue_pct', { ed, set, l, st: STAFF[who] });
  await D.ev(() => window._gcOpenOffboarding()); await H.sleep(1200); await D.ev(() => { document.getElementById('_ob_who').value = 'Dana Typed'; }); await tap(D, '^Mark as no longer employed$', 1200); await tap(D, '^Mark$', 2500); await H.waitFor(D, () => /sign-in has ended|not ended yet/i.test((document.getElementById('_ob_msg') || {}).innerText || ''), null, 30000).catch(() => 0);
  const m = await D.ev(() => (document.getElementById('_ob_msg') || {}).innerText || ''); await pic(D, 'leaves');
  ok('LEAVES: marked, and the same press ended the sign-in: said after the server confirmed it', /marked as departed/.test(m) && /sign-in has ended/i.test(m) && !STAFF[who] && CALLS.filter(c => c.action === 'remove' && c.email === who).length === 1, m);
  ok('LEAVES: not in any picker any more, the record is kept', !!(await H.waitFor(D, () => window._crm.users.some(u => u.name === 'Dana Typed') && !window._gcActivePeople().some(u => u.name === 'Dana Typed'), null, 10000)) && await D.ev(() => window._crm.users.some(u => u.name === 'Dana Typed') && !window._gcActivePeople().some(u => u.name === 'Dana Typed')));
  ok('EDIT / LEAVES no page error', !D.errs.filter(e => !NOISE.test(e)).length, D.errs);
  /* and comes back */
  await D.page().reload({ waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {}); await H.waitFor(D, () => !!(window._setView && window._gcPosTeam && window._crm && window._crm.users.length), null, 90000); await H.sleep(5000);
  const bk = await form({ name: 'Dana Typed', cell: '', email: who, pos: 'pm' }, D); await tap(D, '^\\+ Add them and make the sign-in$', 4000);
  ok('BACK: hired again: one record, a current person again, pay kept', await D.ev(() => { const l = window._crm.users.filter(u => u.name === 'Dana Typed'); return l.length === 1 && l[0].payType === 'revenue_pct' && window._gcActivePeople().some(u => u.name === 'Dana Typed'); }), await people(D, 'Dana Typed'));
}
console.log('NEWPERSON: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
