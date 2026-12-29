// test_PMDAYONE.mjs <repo> [shot-dir] — PMDAYONE (owner 12/16: "We are hiring 2 new project managers start of the year this has to be
// working order for them to use"). ONE end-to-end walk through a brand-new PM's first days, on the offline harness (made-up people,
// leads, jobs and subs only; nothing leaves this computer; never live data). Each check prints PASS / FAIL (or NOTE / INFO for
// things that are known not to be in this release) with a short screenshot name.
//   1. ⚙ Admin → 👤 Employees → + Add Employee (role Project Manager); the admin assigns him a lead; the new PM signs in for the first
//      time: a welcome / how-to, the PM's sidebar tabs, nothing admin-only (Budgets, Accounting, Payroll, Admin, other PMs' jobs and
//      leads, other PMs' contract amounts)
//   2. Leads: his assigned lead (and not another PM's); ＋ New lead with the GrayCo channel ("📱 Owner / admin sent it to me" is r266 —
//      noted when missing) → a 🏢 GrayCo lead; 📞 Call → ✅ Contacted; 📅 appointment → his schedule + the lead (+ the job later).
//      The 🙋 Unclaimed leads queue is r266 — skipped.
//   3. Estimate: 📐 Start estimate on the lead → a line → 💾 Save. ESTLOOP (unmerged): what happens to the lead / job is recorded (INFO)
//   4. Job: ＋ Make it a project (✅ Before you book) → ➕ New project → the job header + PM tabs; two schedule rows (one with a sub); the customer
//      portal (the REAL portal function) shows the customer-visible row only
//   5. Documents: 📎 Upload Files on the job → in the job's documents; the customer portal (after ✅ Approvals when gated); the sub portal
//      when shared (step 6)
//   6. Subs: 🤝 Give to a sub (the paper ticked) and 📢 Put on bid portal; no sub name / price ever in the customer's portal payload
//   7. 📌 Follow up from an admin → the PM's ✅ To-Do (+ the on-screen card)
//   8. Phone (390 px): sign-in, home, leads and the job — no sideways scroll; load time to usable on desktop and phone
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PMDAYONE.mjs <repo> [shot-dir]
//        PMD_ONLY=<regex of step numbers, e.g. "^(1|4)"> reruns some steps (the steps they need still run, unrecorded)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.PMD_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmdayone';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;
const ONLY = process.env.PMD_ONLY ? new RegExp(process.env.PMD_ONLY) : null;

/* ── the report ── */
const ROWS = [];
function rec(kind, id, what, shot, why){
  if (ONLY && !ONLY.test(id) && kind !== 'TIME') return;
  ROWS.push({ kind, id, what, shot, why });
  console.log(kind.padEnd(4) + ' ' + id.padEnd(5) + ' ' + what + (shot ? '  [' + shot + ']' : '') + (why && kind !== 'PASS' ? '  — ' + String(why).slice(0, 600) : ''));
}
const ok = (id, cond, what, shot, why) => rec(cond ? 'PASS' : 'FAIL', id, what, shot, why);
const note = (id, what, why) => rec('NOTE', id, what, '', why);
const info = (id, what, why) => rec('INFO', id, what, '', why);
const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };

/* ── made-up people (gated by ROLE) ── */
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = byId('u-wesley'), OFFICE = byId('u-office');
const NEWPM = 'casey.newpm@grayco-cs.com', NEWNAME = 'Casey Newpm';
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const LEE_CONTRACT = 55555, SUB_PRICE = 4321;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

function world(){
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Alex Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true },
    { id: 'u4', name: 'Lee Marsh', email: 'lee.marsh@example.test', role: 'Project Manager', active: true, payType: 'salary_commission', payRate: 77000 }]);
  cset('leads', [
    { id: 'LC1', name: 'Sample Porch Repair', client: 'Pat Sample', contactName: 'Pat Sample', phone: '901-555-0111', email: 'pat.sample@example.test', address: '11 Sample St, Memphis, TN 38103', type: 'Residential Reno', leadKind: 'Homeowner', stage: 'New Lead', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, createdAt: ago(0.2), updatedAt: ago(0.2) },
    { id: 'LL1', name: 'Lee Private Lead', client: 'Lou Sample', phone: '901-555-0112', address: '12 Sample St, Memphis TN', stage: 'Contacted', pm: 'Lee Marsh', assignedTo: 'Lee Marsh', createdAt: ago(3), updatedAt: ago(3) }]);
  cset('projects', [{ id: 'PL1', autoPO: 'R7001', name: 'Lee Private Kitchen', client: 'Lou Sample', address: '12 Sample St, Memphis TN', pm: 'Lee Marsh', status: 'active', contract: LEE_CONTRACT, contractSigned: true, type: 'Residential Reno', createdAt: ago(20), updatedAt: ago(2),
    subs: [{ subId: 'S1', name: 'Demo Deck Co', trade: 'Carpentry', status: 'Awarded', price: 9999 }] }]);
  cset('subs', [{ id: 'S1', name: 'Demo Deck Co', company: 'Demo Deck Co', trade: 'Carpentry', isSub: true, email: 'deck@demo-sub.test', phone: '901-555-0300', w9: true, coi: true, coiExp: '2030-01-01', wc: true }]);
  cset('estimates', [{ id: 'EL1', name: 'Lee Private Kitchen estimate', pid: 'PL1', status: 'Sent', totalCharge: LEE_CONTRACT, totalCost: 40000, lines: [{ id: 'l1', cat: 'Cabinets', desc: 'Cabinets', qty: 1, cost: 40000, charge: LEE_CONTRACT }] }]);
  ['vendors', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'customers', 'dailyLogs'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
}
/* a gc_kv list as the cloud holds it (a JSON string, an object with .v, or chunked) */
function cloudArr(k){
  let v = cget(k);
  const man = cget(k + '__manifest'); if (man && man.chunked) { v = []; for (let i = 0; i < man.count; i++) { let c = cget(k + '__chunk' + i); if (typeof c === 'string') try { c = JSON.parse(c); } catch (e) {} v = v.concat(c || []); } }
  if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {}
  if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v;
  return Array.isArray(v) ? v : [];
}
async function cloudWait(k, f, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 30000)) { const r = cloudArr(k).filter(f); if (r.length) return r; await sleep(500); } return []; }

/* ── node side: the server functions the steps reach (fakes; recorded) ── */
const BH = [], PA = [], NOTIFY = [];
H.onFn('bid-hub', x => { if (x.method === 'POST') { BH.push(x.body); return { ok: true, jobId: 'BJ' + BH.length, created: true, files: 0, notCopied: [] }; } return { ok: true, jobs: [], subs: [], bids: [], me: { email: '', admin: false, canInvite: true, canPublic: true } }; });
H.onFn('portal-access', x => { const b = x.body || {}; PA.push(b); if (b.action === 's-link' && b.op === 'account') return { ok: true, account: false }; if (b.action === 's-link-send') return { ok: true, sent: true, url: 'https://portal.example.test/x' }; return { ok: true }; });
H.onFn('texts', ({ query }) => query && query.status ? { ok: true, ready: true, paused: true, number: '(901) 555-0100' } : { ok: true });
H.onFn('lead-mail', () => ({ ok: true, address: 'lead+x@in.example.test', entries: [] }));
H.onFn('appr-away', x => { NOTIFY.push(x.body); return { ok: true, queued: true }; });

/* ── the browser ── */
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"],a[href*="mail.google.com"]'); if (a) e.preventDefault(); }, true);`;
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const PHONEUA = `(() => { try { Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ${JSON.stringify(UA)}, configurable: true }); Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true }); } catch (e) {} })()`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR/i;
const OPEN = [];
/* open a computer and sign in; returns { A, ms } where ms = page open → the CRM usable (signed in, data in, the menu / home drawn) */
async function boot(who, email, o){
  o = o || {};
  const t0 = Date.now();
  /* SETV is an init script too: the page can reload itself on its first open (an update); the helpers must still be there after it */
  const A = await H.computer(who, Object.assign({ build: REPO, init: [NOLINK, NOWRONG, SETV].concat(o.fresh ? [] : [SEEN]).concat(o.phone ? [PHONEUA] : []) }, o.phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }));
  OPEN.push(A);
  const okIn = await H.signIn(A, email, 30000);
  const ready = await waitFor(A, n => !!(window._setView && window._crm && (window._crm.users || []).length >= n && (window._crm.leads || []).length >= 1
    && ((document.querySelector('nav, aside') || {}).innerText || document.body.innerText || '').length > 200), o.users || 3, 120000);
  const ms = Date.now() - t0;
  await staleCheck(A);
  return { A, ms, okIn, ready: !!ready };
}
/* CTRFIX2 / STALEGATE: a copy whose BUILD_ID is older than version.txt holds every upload of the job list ("Updating…").
   Recorded once as a FAIL (a release problem in the build under test), then this copy is told it is current so the walk
   can go on and test the rest. */
let STALE = null;
/* the build under test: index.html's BUILD_ID and version.txt, read from the repo (r266 hotfix keeps them equal). Recorded once:
   PASS when they match, FAIL when they do not. The page is never forced "current" — a held job list is a real failure the rest shows. */
const REPO_BUILD = (() => { try { return (/var BUILD_ID = "([^"]{1,60})"/.exec(fs.readFileSync(path.join(REPO, 'index.html'), 'utf8')) || [])[1] || ''; } catch (e) { return ''; } })();
const REPO_VER = (() => { try { return fs.readFileSync(path.join(REPO, 'version.txt'), 'utf8').trim(); } catch (e) { return ''; } })();
async function staleCheck(A){
  if (STALE) return; STALE = true;
  const sg = await A.ev(async () => { const G = window._gcStaleGate; if (!G) return null; try { await G.check(); } catch (e) {} const i = G.info(); return { st: G.state(), mine: i.mine, live: i.live }; }).catch(() => null);
  rec(REPO_BUILD && REPO_BUILD === REPO_VER ? 'PASS' : 'FAIL', '0.S', 'the build is not "out of date" by its own check (index.html BUILD_ID = version.txt)', '', 'index.html ' + REPO_BUILD + ', version.txt ' + REPO_VER + ' · the page says ' + JSON.stringify(sg));
}
async function close(A){ try { await A.close(); } catch (e) {} const i = OPEN.indexOf(A); if (i >= 0) OPEN.splice(i, 1); }
const shot = async (A, n, full) => { try { await A.page().screenshot({ path: path.join(SHOTS, n), fullPage: !!full }); } catch (e) {} return n; };
const bodyText = A => A.ev(() => document.body.innerText.replace(/\s+/g, ' '));
const mainText = A => A.ev(() => ((document.querySelector('#root main') || document.body).innerText || '').replace(/\s+/g, ' '));
const navOf = A => A.ev(() => [...document.querySelectorAll('nav button, aside button, nav a, aside a')].filter(b => b.getClientRects().length).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
const view = (A, v) => A.ev(v => window._setView(v), v);
const errsOf = A => A.errs.filter(e => !NOISE.test(e));
const leadIn = (A, id) => A.ev(id => { let L = null; try { window._setLeads(p => { L = p; return p; }); } catch (e) {} const l = (L || window._crm.leads || []).find(x => x && x.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const leadsIn = A => A.ev(() => { let L = null; try { window._setLeads(p => { L = p; return p; }); } catch (e) {} return JSON.parse(JSON.stringify(L || window._crm.leads || [])); });
const projIn = (A, f) => A.ev(f => (window._crm.projects || []).filter(p => p && new RegExp(f).test(p.name || '')).map(p => JSON.parse(JSON.stringify(p))), f);
const schedIn = A => A.ev(() => { let L = null; try { window._setSchedule(p => { L = p; return p; }); } catch (e) {} return JSON.parse(JSON.stringify(L || window._crm.schedule || [])); });
/* a React-controlled box: the native setter + input / change */
const SETV = `window.__setv = (e, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value'); d.set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  window.__byLabel = (txt, root) => { const L = [...(root || document).querySelectorAll('label, div, span')].filter(x => __vis(x) && x.children.length <= 3 && new RegExp('^\\\\s*' + txt, 'i').test((x.innerText || '').trim())); for (const l of L) { const i = l.querySelector('input,select,textarea') || (l.nextElementSibling && l.nextElementSibling.matches && l.nextElementSibling.matches('input,select,textarea') ? l.nextElementSibling : null) || (l.parentElement && l.parentElement.querySelector('input,select,textarea')); if (i && __vis(i)) return i; } return null; };`;
const kit = A => A.ev(SETV);

/* the customer portal, through the REAL portal function (custportal_world: in-memory Supabase); the CRM cloud copied in */
let CPW = null;
async function customerView(pid){
  if (!CPW) { CPW = await import(pathToFileURL(path.join(REPO, 'tools/tests/custportal_world.mjs')).href); Date.now = CPW.realNow; }   /* the world moves node's clock to November: back to today */
  const W = CPW; Date.now = W.realNow;
  for (const k of Object.keys(W.KV)) delete W.KV[k];
  for (const k of Object.keys(W.TABLES)) delete W.TABLES[k];
  ['users', 'projects', 'schedule', 'projectDocs', 'subs', 'estimates', 'customers', 'invs', 'cos', 'punch', 'leads', 'vendors'].forEach(k => W.put(k, cloudArr(k)));
  W.put('changeOrders', []); W.put('gc_photos', []); W.put('gc_sign_requests', []); W.put('gc_claims', []); W.put('gc_automation_pause', { on: false });
  const gate = cloudArr('gc_portal_gate'), okIds = GATE_OK.map(g => g.id);   /* the cloud's gate rows (the CRM writes them) + the ones a person approved on ✅ Approvals (those win) */
  W.put('gc_portal_gate', (gate.length ? gate.filter(g => g && okIds.indexOf(g.id) < 0) : [{ id: '_meta', since: ago(30), gf: {} }]).concat(GATE_OK));
  const tok = W.tok(); (W.TABLES.gc_portal = W.TABLES.gc_portal || []).push({ token: tok, project_id: pid, revoked: false, created_at: ago(0) });
  W.resetCaches();
  const v = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': tok });
  return v;
}
const GATE_OK = [];   /* gate rows a person approved (✅ Approvals) */

/* ═══════════════════════════════════════ the walk ═══════════════════════════════════════ */
const T = {};
let A, P, L0 = [], NEWLEAD = null, JOB = null, DOC = null;
try {
  world();
  /* ──────────── 1. the admin adds the new PM ──────────── */
  console.log('\n1 · the admin adds a new PM; his first sign-in');
  ({ A } = await boot('admin', ADM, { users: 3 }));
  await kit(A); await sleep(3000);
  const navA = await navOf(A);
  const keepA = ['RoofScout', 'Cordova Club', 'Gmail', 'Business Brain', 'Products'].filter(w => !navA.some(n => n.indexOf(w) >= 0));
  ok('1.0', keepA.length === 0, 'the admin\'s sidebar keeps RoofScout, Cordova Club, Gmail, Business Brain and Products (Large Job CRMs is hidden for everybody since 12/28, patch MENUTIDY; only the PM role\'s day-one menu leaves them out)', '', 'missing: ' + keepA.join(', '));
  await view(A, 'admin'); await sleep(2500);
  const addBtn = await A.ev(() => { const b = [...document.querySelectorAll('button')].find(b => __vis(b) && /^\+ Add Employee$/.test(b.innerText.trim())); if (b) b.click(); return !!b; });
  await waitFor(A, () => !!(__byLabel('FULL NAME') && __byLabel('EMAIL') && __byLabel('ROLE')), null, 20000); await sleep(1500);   /* a busy computer draws the form later */
  const filled = await A.ev(([nm, em]) => {
    const n = __byLabel('FULL NAME'), e = __byLabel('EMAIL'), r = __byLabel('ROLE'), t = __byLabel('TITLE');
    if (!n || !e || !r) return { n: !!n, e: !!e, r: !!r };
    __setv(n, nm); __setv(e, em); const o = [...r.options].find(o => o.text === 'Project Manager'); if (o) __setv(r, o.value); if (t) __setv(t, 'Project Manager');
    let c = n; for (let i = 0; i < 12 && c; i++) { c = c.parentElement; if (c && [...c.querySelectorAll('button')].some(b => /^(Create Employee|Save)$/.test(b.innerText.trim()))) break; }
    const sv = c && [...c.querySelectorAll('button')].find(b => /^(Create Employee|Save)$/.test(b.innerText.trim()));
    if (sv) sv.click();
    return { n: true, e: true, r: r.value, role: o && o.text, saved: sv ? sv.innerText.trim() : false };
  }, [NEWNAME, NEWPM]);
  const urec = await cloudWait('users', u => u && String(u.email).toLowerCase() === NEWPM, 25000);
  const s1a = await shot(A, 's1_admin_add_pm.png');
  ok('1.1', addBtn && filled.saved && urec.length === 1 && /Project Manager/.test(urec[0].role) && urec[0].active !== false, 'Admin → 👤 Employees → + Add Employee: Casey Newpm saved with the Project Manager role', s1a, J({ addBtn, filled, urec }));
  /* the login itself is made by Supabase (team access / invite e-mail): the harness gets the made-up account */
  H.ACCOUNTS[NEWPM] = { id: 'u-casey', name: NEWNAME, role: 'staff' };
  /* the admin assigns him the website lead (the Leads row's assign picker) */
  await view(A, 'leads');
  await waitFor(A, () => !!document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LC1"] [data-gcl-asg]'), null, 30000);
  const asg = await A.ev(async nm => { const b = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LC1"] [data-gcl-asg]'); if (!b) return { err: 'no assign button' }; b.click(); await new Promise(z => setTimeout(z, 700));
    const p = document.getElementById('gcl-asgpick'); const names = p ? [...p.querySelectorAll('[data-asg-to]')].map(x => x.getAttribute('data-asg-to')) : []; const t = p && p.querySelector('[data-asg-to="' + nm + '"]'); if (t) t.click(); return { names, clicked: !!t }; }, NEWNAME);
  const asgCloud = await cloudWait('leads', l => l && l.id === 'LC1' && /Casey Newpm/.test(J([l.pm, l.assignedTo, l.estimator])), 25000);
  const s1b = await shot(A, 's1_admin_assign_lead.png');
  ok('1.2', asg.clicked && asgCloud.length === 1, 'the admin assigns the website lead to the new PM from the Leads row (he is in the picker right away)', s1b, J({ asg, cloud: asgCloud.map(l => [l.pm, l.assignedTo]) }));
  ok('1.3', errsOf(A).length === 0 && !A.dialogs.length, 'admin: no page errors, no pop-ups', '', J([errsOf(A), A.dialogs]));
  await close(A);

  /* the new PM signs in for the first time (an empty browser: no "seen the help" marks) */
  const b1 = await boot('newpm', NEWPM, { fresh: true, users: 4 }); P = b1.A; T.desk = b1.ms;
  await kit(P);
  rec('TIME', '1.T', 'desktop load time to usable (page open → signed in, data in, menu drawn): ' + (b1.ms / 1000).toFixed(1) + ' s', '');
  ok('1.4', b1.okIn && b1.ready, 'the new PM signs in (desktop) and the CRM opens as him', '', J(b1));
  const welcome = await waitFor(P, () => { const w = document.getElementById('_gcHelpWelcome'); if (w && w.hasAttribute('data-gc-welcome-folded')) { w.click(); return null; } return w ? w.innerText.replace(/\s+/g, ' ') : null; }, null, 25000);
  const helpBtn = await P.ev(() => { const b = document.getElementById('_gcHelpBtn'); return b ? __vis(b) : false; });
  const s1c = await shot(P, 's1_pm_first_screen.png');
  const home = await mainText(P);
  ok('1.5', !!welcome || helpBtn, 'first-time PM: a welcome / how-to shows (👋 New here? or the ❓ Help button)', s1c, J({ welcome, helpBtn, home: home.slice(0, 300) }));
  if (!welcome) note('1.5n', 'no "👋 New here?" welcome card for a first-time PM within 25 s', helpBtn ? 'only the ❓ Help button' : 'and no ❓ Help button visible on the desktop home');
  const tour = await P.ev(() => typeof window.gcGuidedTour === 'function');
  if (tour) { await P.ev(() => window.gcGuidedTour()); await sleep(600); const s1d = await shot(P, 's1_pm_tour.png');
    const cards = await P.ev(async () => { const out = []; for (let i = 0; i < 20; i++) { const b = document.getElementById('gc-tour-bg'); if (!b) break; const h = b.querySelector('h2'); out.push(h ? h.textContent : ''); const nx = document.getElementById('_tourNext'); if (!nx) break; nx.click(); await new Promise(z => setTimeout(z, 150)); } return out; });
    const t1 = cards.join(' | ');
    ok('1.6', cards.length > 0 && !/Bank|Card Transactions|CSV|P&L|Red Alert Bar|Invoices & Draws/i.test(t1), 'the guided tour a new PM is offered (all ' + cards.length + ' cards) is about a PM\'s work (not the bookkeeping routine)', s1d, t1);
    await P.ev(() => { const b = document.getElementById('gc-tour-bg'); if (b) b.remove(); }); }
  const nav = await navOf(P);
  const s1e = await shot(P, 's1_pm_sidebar.png');
  const want = ['Dashboard', 'To-Do', 'Leads', 'Projects', 'Estimates', 'Schedule', 'Subs', 'Docs'];
  const missing = want.filter(w => !nav.some(n => n.indexOf(w) >= 0));
  ok('1.7', missing.length === 0, 'the PM\'s sidebar has the tabs he needs (Dashboard, To-Do, Leads, Projects, Estimates, Schedule, Subs, Docs)', s1e, 'missing: ' + missing.join(', ') + ' · nav: ' + nav.join(' | '));
  const adminOnly = ['Payroll', 'Accounting', '⚙ Admin', 'Invoices', 'Payments', 'Integrations', 'Office'].filter(w => nav.some(n => n === w || n.endsWith(' ' + w) || n.indexOf(w) >= 0 && /Payroll|Accounting|Admin|Integrations/.test(w)));
  ok('1.8', adminOnly.length === 0, 'no admin-only tab in his sidebar (Payroll, Accounting, ⚙ Admin, ▥ Invoices, 💵 Payments, Integrations, 🏢 Office)', s1e, adminOnly.join(', '));
  const odd = nav.filter(n => /Marketing|Business Brain|Cordova Club|Large Job CRMs|RoofScout|Gmail|Products/.test(n));
  ok('1.8d', odd.length === 0, 'the PM role\'s day-one sidebar leaves out 📣 Marketing, 🏠 RoofScout, 🏢 Cordova Club, 📧 Gmail, 🧠 Business Brain, ▦ Products, 🏗 Large Job CRMs (owner 12/18; by role)', s1e, odd.join(' | '));
  const bud = await P.ev(() => ({ see: !!(window._gcBudgets && window._gcBudgets.canSee && window._gcBudgets.canSee()), open: window._gcBudgets && window._gcBudgets.open ? window._gcBudgets.open() : null }));
  await P.ev(() => { try { window._setView('taxcenter'); } catch (e) {} }); await sleep(2500);
  const budTab = await P.ev(() => !!document.querySelector('#gck-tabs [data-tab="k_bud"], [data-acu-go="bud"], #gbud-root'));
  ok('1.9', !bud.see && !bud.open && !budTab, 'no 💰 Budgets for a PM (no tab, open() refused)', '', J({ bud, budTab }));
  await view(P, 'payroll'); await sleep(2500);
  const pay = await mainText(P); const s1f = await shot(P, 's1_pm_payroll_try.png');
  ok('1.10', !/77,?000|Pay Structures|PM Commissions|salary_commission/i.test(pay), 'Payroll by URL: no pay rates, pay structures or commissions for a PM', s1f, pay.slice(0, 300));
  await view(P, 'projects'); await sleep(2500);
  const pj = await mainText(P); const s1g = await shot(P, 's1_pm_projects.png');
  ok('1.11', !/Lee Private Kitchen/.test(pj) && !/55,555/.test(pj), 'Projects: another PM\'s job (and its $55,555 contract) is not in his list', s1g, pj.slice(0, 400));
  await view(P, 'estimates'); await sleep(2500);
  const es = await mainText(P);
  ok('1.12', !/Lee Private Kitchen estimate/.test(es) && !/55,555/.test(es), 'Estimates: another PM\'s estimate is not listed', await shot(P, 's1_pm_estimates.png'), es.slice(0, 400));
  ok('1.13', errsOf(P).length === 0 && !P.dialogs.length, 'PM: no page errors, no pop-ups in his first look around', '', J([errsOf(P), P.dialogs]));

  /* ──────────── 2. leads ──────────── */
  console.log('\n2 · leads');
  await view(P, 'leads');
  await waitFor(P, () => !!document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id], #gc-leads-hub .gcl-card[data-gcl-id]'), null, 30000); await sleep(1500);
  const rows = await P.ev(() => [...document.querySelectorAll('#gc-leads-hub tr.gcl-lr[data-gcl-id], #gc-leads-hub .gcl-card[data-gcl-id]')].map(r => r.getAttribute('data-gcl-id')));
  const s2a = await shot(P, 's2_pm_leads.png');
  ok('2.1', rows.includes('LC1') && !rows.includes('LL1'), 'Leads: his assigned lead is listed; another PM\'s lead is not', s2a, J(rows));
  const pick = await P.ev(() => !!document.querySelector('#gc-leads-hub') && /Open to pick up/.test(document.getElementById('gc-leads-hub').innerText));
  note('2.0', 'the 🙋 Unclaimed leads queue is r266 — skipped' + (pick ? ' (r265 already shows a "🙋 Open to pick up" filter chip; not tested)' : ''), '');
  /* ＋ New lead */
  L0 = (await leadsIn(P)).map(l => l.id);
  await P.ev(() => { const b = document.querySelector('[data-gcl-new]'); if (b) b.click(); });
  const formUp = await waitFor(P, () => !!document.getElementById('gc-lo-form') && !!__byLabel('NAME'), null, 15000);
  const chans = await P.ev(() => { const s = document.querySelector('#gc-lo-form select[data-lo="ch"]'); return s ? [...s.options].map(o => o.value + '=' + o.text) : []; });
  const ownerSent = chans.find(c => /Owner \/ admin sent it to me|admin sent/i.test(c));
  if (!ownerSent) note('2.2n', '"📱 Owner / admin sent it to me" is not in r265\'s "Where did this lead come from?" list (arrives in r266) — used "☎️ Phone call to office"', chans.join(' | '));
  const nl = await P.ev(ch => {
    const f = (l, v) => { const i = __byLabel(l); if (!i) return false; if (i.tagName === 'SELECT') { const o = [...i.options].find(o => o.value === v || o.text === v); if (!o) return false; __setv(i, o.value); } else __setv(i, v); return true; };
    const r = { name: f('NAME', 'Sample Fence Gate'), phone: f('PHONE', '901-555-0222'), heard: f('HOW DID YOU HEAR', 'Phone call'), type: f('TYPE', 'Residential Reno'), addr: f('ADDRESS', '22 Sample Ave, Memphis, TN 38104'), notes: f('NOTES', 'Gate sags; wants a quote. (owner texted it to me)') };
    const s = document.querySelector('#gc-lo-form select[data-lo="ch"]'); if (s) { s.value = ch; s.dispatchEvent(new Event('change', { bubbles: true })); } r.ch = s && s.value;
    const own = document.querySelector('#gc-lo-form input[data-lo="own"]'); r.ownBox = own ? { checked: own.checked, disabled: own.disabled } : null;
    const asg = __byLabel('ASSIGNED PM'); r.assignOpts = asg ? [...asg.options].filter(o => !o.hidden && !o.disabled).map(o => o.text).filter(Boolean) : null; r.assignVal = asg && asg.value; r.assignLocked = !!(asg && asg.disabled);   /* hidden / disabled names are not offered (patch PMLEAD + ROLEDAY2 lock it to him) */
    return r; }, ownerSent ? ownerSent.split('=')[0] : 'office_call');
  const s2b = await shot(P, 's2_pm_new_lead_form.png');
  const saveLead = () => P.ev(() => { const b = [...document.querySelectorAll('#root main button')].find(b => __vis(b) && b.innerText.trim() === 'Save'); if (b) b.click(); return !!b; });
  const findNew = ms => waitFor(P, L0 => { let L = null; try { window._setLeads(p => { L = p; return p; }); } catch (e) {} const l = (L || []).find(x => x && L0.indexOf(x.id) < 0 && /Sample Fence Gate/.test(x.name || '')); return l ? JSON.parse(JSON.stringify(l)) : null; }, L0, ms);
  await saveLead();
  NEWLEAD = await findNew(8000);
  if (!NEWLEAD) {   /* the residential lead was refused: what the form said, then "Due info: Unknown yet" */
    nl.refused = await P.ev(() => (document.body.innerText.match(/⚠️[^\n]{0,140}/) || [''])[0]);
    nl.dueUnknown = await P.ev(() => { const i = __byLabel('DUE INFO'); if (!i) return 'no DUE INFO box'; if (i.tagName === 'SELECT') { const o = [...i.options].find(o => /Unknown/i.test(o.text) || o.value === '1'); if (!o) return 'no Unknown option'; __setv(i, o.value); return o.text; } if (i.type === 'checkbox') { if (!i.checked) i.click(); return 'ticked'; } return i.tagName; });
    await saveLead();
    NEWLEAD = await findNew(10000);
    note('2.2r', 'a residential lead a PM types in is refused until the BID DUE date + "due to" are filled or "Due info: Unknown yet" is picked', nl.refused + ' → ' + nl.dueUnknown + (NEWLEAD ? ' → saved' : ' → still not saved'));
  }
  if (!NEWLEAD) await P.ev(() => { const b = [...document.querySelectorAll('#root main button')].find(b => __vis(b) && /^(Cancel|✕)$/.test(b.innerText.trim())); if (b) b.click(); });
  if (NEWLEAD) { await sleep(4000); NEWLEAD = (await leadIn(P, NEWLEAD.id)) || NEWLEAD; }   /* the stamps a save adds a moment later (origin, assignment) */
  const s2c = await shot(P, 's2_pm_new_lead_saved.png');
  const own = l => !!l && ((l.pmOwn && l.pmOwn.state) || l.ownLead === true || l.commissionSource === 'self' || /self-generated|own lead/i.test(String(l.source || '') + String(l.leadSourceTag || '')));
  ok('2.2', !!formUp && !!NEWLEAD, 'Leads → ＋ New lead: the form opens with "Where did this lead come from?" and saves the lead', s2b, J({ formUp, nl }));
  ok('2.3', !!NEWLEAD && NEWLEAD.leadOrigin === 'grayco' && !own(NEWLEAD), 'the lead he typed in is a 🏢 GrayCo lead (not his own)', s2c, J(NEWLEAD && { origin: NEWLEAD.leadOrigin, originKeys: Object.keys(NEWLEAD).filter(k => /origin|channel|intake|own/i.test(k)), ch: NEWLEAD.intakeChannel, pmOwn: NEWLEAD.pmOwn, src: NEWLEAD.source, cs: NEWLEAD.commissionSource }));
  ok('2.4', !!NEWLEAD && /Casey Newpm/.test(J([NEWLEAD.pm, NEWLEAD.assignedTo, NEWLEAD.estimator])), 'the lead he added is his (assigned to him) so he can work it', s2c, J(NEWLEAD && { pm: NEWLEAD.pm, at: NEWLEAD.assignedTo, by: NEWLEAD.createdBy || NEWLEAD.addedBy, sel: nl.assignVal, opts: nl.assignOpts }));
  if (nl.assignOpts && nl.assignOpts.length > 1 && !nl.assignLocked) note('2.4n', 'the PM\'s add-lead form shows an "ASSIGNED PM / ESTIMATOR" list with every PM and the owner (the assign rule is office / admin only)', nl.assignOpts.join(' | '));
  /* 📞 Call → ✅ Contacted */
  await P.ev(() => { try { window._gcLeadsHub.close && window._gcLeadsHub.close(); } catch (e) {} window._gcLeadsHub.open('LC1'); });
  await waitFor(P, () => !!document.querySelector('#gcl-drawer a[data-d="log"][data-k="call"]'), null, 15000);
  const s2d = await shot(P, 's2_pm_lead_drawer.png');
  await P.ev(() => document.querySelector('#gcl-drawer a[data-d="log"][data-k="call"]').click()); await sleep(700);
  /* r265: 📞 Call opens a small "phone links" menu (📞 Call / 💬 Text from GrayCo number / 📋 Copy) — its 📞 Call */
  const callMenu = await P.ev(() => { const dr = document.getElementById('gcl-drawer'); const b = [...document.querySelectorAll('button, a')].filter(x => __vis(x) && !(dr && dr.contains(x) && x.matches('[data-d="log"]')) && /^📞\s*Call\b/.test((x.innerText || '').trim())).pop(); if (b) { const t = (b.parentElement || b).innerText.replace(/\s+/g, ' ').slice(0, 120); b.click(); return t; } return null; });
  if (callMenu) note('2.5n', '📞 Call on the lead opens a second little menu before it calls', callMenu);
  await sleep(400);
  await P.ev(() => window.dispatchEvent(new Event('blur'))); await sleep(3200); await P.ev(() => window.dispatchEvent(new Event('focus')));
  const strip = await waitFor(P, () => !!document.querySelector('#gcl-drawer [data-d="llout"][data-o="answered"]'), null, 8000);
  if (strip) { await P.page().click('#gcl-drawer [data-gcll-in="note"]').catch(() => {}); await P.page().keyboard.type('Talked to Pat — wants the porch looked at this week'); await P.ev(() => document.querySelector('#gcl-drawer [data-d="llout"][data-o="answered"]').click()); await sleep(1500); }
  const lc = await leadIn(P, 'LC1');
  const s2e = await shot(P, 's2_pm_call_logged.png');
  const calls = (lc.activity || []).filter(a => a.type === 'call');
  ok('2.5', lc.stage === 'Contacted' && !!lc.contactedAt && calls.length >= 1 && /Casey/.test(J(calls)), '📞 Call from the lead → logged with his name, the lead is ✅ Contacted', s2e, J({ stage: lc.stage, c: lc.contactedAt, calls, strip: !!strip }));
  /* 📅 appointment (the lead window's 📅 Set appointment — window._gcSendPm.appt; the desktop drawer has no button for it) */
  const drawerAppt = await P.ev(() => [...document.querySelectorAll('#gcl-drawer button, #gcl-drawer a')].some(b => /appointment/i.test(b.innerText)));
  if (!drawerAppt) note('2.6n', 'the desktop lead drawer has no "📅 Set appointment" button for a PM (it is in the texted lead link and GrayCo Field on a phone) — the test used the same code (_gcSendPm.appt)', '');
  const ap = await P.ev(d => window._gcSendPm.appt('LC1', { date: d, time: '10:00', kind: 'estimate', notes: 'Look at the porch' }), ymd(1));
  await sleep(2500);
  const sc = (await schedIn(P)).filter(x => x && x.leadId === 'LC1');
  const lc2 = await leadIn(P, 'LC1');
  await view(P, 'dashboard'); await sleep(3000);
  const dash = await mainText(P); const s2f = await shot(P, 's2_pm_home_schedule.png');
  ok('2.6', ap && ap.appt && sc.length === 1 && /Casey Newpm|casey\.newpm/i.test(sc[0].assignee), '📅 appointment saved on HIS schedule (assignee = him)', s2f, J({ ap: ap && { appt: ap.appt, schedule: ap.schedule, err: ap.error }, sc }));
  const dg = await P.ev(() => ({ h1: ((document.querySelector('#root main h1') || {}).textContent || ''), me: (window._gcMeNow || {}).name, row: ((window._crm.schedule || []).find(x => x && x.leadId === 'LC1') || {}), sv: typeof window._gcSchedVisible === 'function' ? window._gcSchedVisible((window._crm.schedule || []).filter(x => x && x.leadId === 'LC1')).length : 'n/a' }));
  ok('2.7', /💲 Estimate — (Sample Porch Repair|Pat Sample)/.test(dash), 'his home "📅 My schedule" shows the appointment', s2f, (dash.match(/My schedule.{0,200}/) || [dash.slice(0, 200)])[0] + ' · ' + J({ h1: dg.h1, me: dg.me, assignee: dg.row.assignee, by: dg.row.by, date: dg.row.date, scope: dg.row.scope, pid: dg.row.pid, schedVisible: dg.sv }));
  ok('2.8', lc2.apptDate === ymd(1) && (lc2.activity || []).some(a => /Appointment set/.test(a.text)), 'the lead shows the appointment (date + "📅 Appointment set" in its activity)', s2f, J({ d: lc2.apptDate, st: lc2.stage, act: (lc2.activity || []).map(a => a.text) }));
  ok('2.9', errsOf(P).length === 0 && !P.dialogs.length, 'leads: no page errors, no pop-ups', '', J([errsOf(P), P.dialogs]));

  /* ──────────── 3. estimate on the lead ──────────── */
  console.log('\n3 · estimate on the lead (ESTLOOP recorded, not failed)');
  const projBefore = (await projIn(P, '.')).map(p => p.id + ':' + p.status);
  await view(P, 'leads'); await sleep(2500);
  await P.ev(() => window._gcLeadsHub.open('LC1')); await sleep(1500);
  const seBtn = await P.ev(() => { const b = document.querySelector('#gcl-drawer [data-d="startest"]'); if (b) { const t = b.innerText; b.click(); return t; } return null; });
  const bOpen = await waitFor(P, () => { const o = document.getElementById('gc-qe'); return o && window._gcQuickEst.state().cur ? true : null; }, null, 30000);
  const stAfterStart = (await leadIn(P, 'LC1')).stage;
  const s3a = await shot(P, 's3_pm_estimate_builder.png');
  ok('3.1', !!seBtn && !!bOpen, 'lead drawer → 📐 Start estimate opens the simple estimate builder (QELINES)', s3a, J({ seBtn, bOpen }));
  const sv = !bOpen ? { clicked: null, msg: 'the builder did not open', mine: [] } : await (async () => { const g = P.page(); if (!(await g.$('#gc-qe [data-qe-lt="0:0"]'))) await g.click('#gc-qe [data-qe="add"]').catch(() => {});
    await g.click('#gc-qe [data-qe-lt="0:0"]'); await g.keyboard.type('Replace porch boards (sample)'); await g.fill('#gc-qe [data-qe-price="0"]', '3000'); await g.click('#gc-qe .hd [data-qe="save"]'); await sleep(2500);
    return P.ev(() => ({ clicked: '💾 Save', msg: (document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent, mine: (window._gcEstimatesState || window._crm.estimates || []).filter(e => e && e.leadId === 'LC1').map(e => ({ id: e.id, lead: e.leadId, pid: e.pid, st: e.status })) })); })();
  const estCloud = await cloudWait('estimates', e => e && e.leadId === 'LC1' && !e._isDraft, 25000);
  const s3b = await shot(P, 's3_pm_estimate_saved.png');
  ok('3.2', sv.mine.length >= 1 && estCloud.length >= 1 && estCloud[0].leadId === 'LC1', '💾 Save → the estimate is saved, linked to the lead, and reaches the cloud', s3b, J({ sv, cloud: estCloud.map(e => [e.id, e.leadId, e.pid, e.status]) }));
  await sleep(8000);   /* the pipeline loop (ESTPIPE / ESTLOOP) gets its turn */
  const projAfter = await projIn(P, '.');
  const stAfterSave = (await leadIn(P, 'LC1')).stage;
  const newJobs = projAfter.filter(p => !projBefore.some(x => x.startsWith(p.id + ':')));
  const estJob = projAfter.find(p => /Porch/.test(p.name));
  info('3.3', 'ESTLOOP (fix not merged): after Start estimate the lead stage was "' + stAfterStart + '", after Save "' + stAfterSave + '"; jobs made by the save: ' + (newJobs.map(p => p.name + ' (' + p.status + ')').join(', ') || 'none') + (estJob ? '; the porch job status: ' + estJob.status : ''),
    stAfterStart === 'Estimating' ? 'the lead moved to 📐 Estimating when the builder opened (by design: "Opens the Estimate Builder … and moves it to 📐 Estimating"), before anything was posted' : '');
  ok('3.4', !newJobs.some(p => /^estimating$/i.test(p.status)), 'saving a draft estimate did not make a job sitting in Estimating (ESTLOOP)', s3b, J(newJobs.map(p => [p.id, p.name, p.status])));
  ok('3.5', errsOf(P).length === 0 && !P.dialogs.length, 'estimate: no page errors, no pop-ups', '', J([errsOf(P), P.dialogs]));
  await P.page().click('#gc-qe .hd [data-qe="x"]').catch(() => {}); await sleep(800);

  /* ──────────── 4. the job ──────────── */
  console.log('\n4 · convert the lead to a job; job page; schedule; the customer portal');
  await view(P, 'leads'); await sleep(2500);
  await P.ev(() => { try { window._gcLeadsHub.close && window._gcLeadsHub.close(); } catch (e) {} window._gcLeadsHub.open('LC1'); }); await sleep(1500);
  await P.ev(() => { const b = document.querySelector('#gcl-drawer [data-d="convert"]'); const d = b && b.closest('details'); if (d && !d.open) d.querySelector('summary').click(); });
  await sleep(600);
  await P.ev(() => { const b = document.querySelector('#gcl-drawer [data-d="convert"]'), g = b && b.closest('[data-lpg]'); if (g && window._gcLeadPage) window._gcLeadPage.show(g.getAttribute('data-lpg')); }); await new Promise(r => setTimeout(r, 400));   /* owner 12/23: the parts of the lead page are closed until their More is pressed */
  const cv1 = await P.ev(() => { const b = document.querySelector('#gcl-drawer [data-d="convert"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); return b.innerText; });
  if (cv1) await P.page().locator('#gcl-drawer [data-d="convert"]').click({ timeout: 8000 }).catch(() => {});
  const gcai = await waitFor(P, () => !!document.querySelector('#gcl-drawer .gcai'), null, 6000);
  let gcaiWhy = '';
  if (gcai) {
    await P.page().locator('#gcl-drawer .gcai [data-gcai-kind="homeowner"]').first().click().catch(() => {}); await sleep(400);
    for (const [f, v] of [['first', 'Pat'], ['last', 'Sample'], ['phone', '901-555-0111'], ['street', '11 Sample St'], ['city', 'Memphis'], ['state', 'TN'], ['zip', '38103']]) { const l = P.page().locator('#gcl-drawer .gcai input[data-gcai-f="' + f + '"]').first(); if (await l.count()) { const v0 = await l.inputValue(); if (!v0) await l.fill(v); } }
    const tsel = P.page().locator('#gcl-drawer .gcai select[data-gcai-f="trade"]').first(); if (await tsel.count()) await tsel.selectOption({ label: 'Remodel' }).catch(() => tsel.selectOption({ index: 1 }));
    await sleep(600); gcaiWhy = await P.ev(() => (document.querySelector('#gcl-drawer .gcai [data-gcai-why]') || {}).textContent || '');
    await shot(P, 's4_pm_before_you_book.png');
    await P.page().locator('#gcl-drawer [data-d="convert"]').click({ timeout: 8000 }).catch(() => {});
  }
  const lj = await waitFor(P, () => !!document.getElementById('gc-np-ov'), null, 15000); await sleep(500);
  const ljv = await P.ev(() => { const g = k => { const i = document.querySelector('#gc-np-ov [data-np="' + k + '"]'); return i ? i.value : null; }; return { name: g('name'), addr: g('addr'), pm: g('pm'), phone: g('ph') }; });
  const s4a = await shot(P, 's4_pm_new_project.png');
  const auto = await P.ev(() => { const l = (window._crm.leads || []).find(x => x.id === 'LC1') || {}, p = (window._crm.projects || []).find(x => x.id === l.pid); return p ? { name: p.name, pm: p.pm, leadId: p.leadId } : null; });
  /* owner 12/28: the appointment makes the project by itself, so the lead offers the job, never a second one */
  ok('4.1', /Open the job/.test(cv1 || '') ? !lj && !!auto && /Sample Porch/.test(auto.name || '') && auto.pm === NEWNAME && auto.leadId === 'LC1' : !!cv1 && !!lj && /Sample Porch/.test(ljv.name || '') && ljv.pm === NEWNAME, 'the appointment made the project, PM = him: the lead says ◫ Open the job (or ＋ Make it a project opens the form filled from the lead)', s4a, J({ cv1, auto, gcai: !!gcai, gcaiWhy, ljv }));
  if (ljv.addr && /,\s*Memphis.*,\s*Memphis/i.test(ljv.addr)) note('4.1n', 'the form\'s Address repeats the city / state / ZIP', ljv.addr);
  if (lj) await P.page().locator('#gc-np-ov [data-np="ok"]').click().catch(() => {});
  const made = await waitFor(P, () => (window._crm.projects || []).filter(p => /Sample Porch/.test(p.name || '')).map(p => JSON.parse(JSON.stringify(p)))[0] || null, null, 30000);
  JOB = made;
  await sleep(3000);
  const s4b = await shot(P, 's4_pm_job_launched.png');
  const lc3 = await leadIn(P, 'LC1');
  ok('4.2', !!JOB && JOB.pm === NEWNAME, '＋ Make it a project → the job is made, PM = him', s4b, J(JOB && { id: JOB.id, st: JOB.status, pm: JOB.pm, po: JOB.autoPO }));
  ok('4.3', !!JOB && (String(JOB.leadId || JOB.fromLead || JOB.leadRef || '') === 'LC1' || [lc3.pid, lc3.jobId, lc3.projectId, lc3.convertedTo].map(String).includes(String(JOB.id))), 'the job and the lead know each other (job.leadId / lead.pid)', s4b, J({ job: JOB && { leadId: JOB.leadId, keys: Object.keys(JOB).filter(k => /lead/i.test(k)) }, lead: { st: lc3.stage, pid: lc3.pid, jobId: lc3.jobId, conv: lc3.converted } }));
  if (!JOB) {   /* the rest of the walk needs a job: one is put in the PM's list the way the form saves it (recorded above as a FAIL) */
    await P.ev(nm => { const j = { id: 'PJ_PMD', autoPO: 'U9001', name: 'Sample Porch Repair', client: 'Pat Sample', clientPhone: '901-555-0111', address: '11 Sample St, Memphis, TN 38103', pm: nm, status: 'bidding', type: 'Residential Reno', leadId: 'LC1', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      window._setProjects(p => (p || []).concat([j])); }, NEWNAME); await sleep(2000); JOB = (await projIn(P, 'Sample Porch'))[0];
  }
  /* the job page */
  await view(P, 'projects'); await sleep(1500);
  await P.ev(id => window._openJobDetail(window._crm.projects.find(p => p.id === id)), JOB.id); await sleep(3500);
  const jb = await P.ev(() => ({ btns: [...document.querySelectorAll('#root main button')].filter(__vis).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()), head: ((document.querySelector('.gc-jobhead') || document.querySelector('#root main')).innerText || '').replace(/\s+/g, ' ').slice(0, 400) }));
  const s4c = await shot(P, 's4_pm_job_page.png');
  const tabsWant = ['Overview', 'Schedule', 'Files & Docs', 'Estimates', 'Photos', 'Subs/Vendors', 'COs', '⋯ More'];   /* JOBMORE (owner 12/22): Logs and the rest are under ⋯ More */
  const tMiss = tabsWant.filter(t => !jb.btns.some(b => b.indexOf(t) >= 0));
  ok('4.4', /Sample Porch Repair/.test(jb.head) && /PM: Casey Newpm|Casey Newpm/.test(jb.head) && tMiss.length === 0, 'the job page: header (name, PO, address, PM) and the PM tabs (Overview, Schedule, Files & Docs, Estimates, Photos, Subs/Vendors, COs, ⋯ More)', s4c, J({ head: jb.head.slice(0, 200), tMiss }));
  const nBtns = jb.btns.length, dupTabs = ['Invoices', 'Docs', 'Payments', 'Put on bid portal'].filter(w => jb.btns.filter(b => b.indexOf(w) >= 0).length > 1);
  note('4.4n', 'the job page shows ' + nBtns + ' buttons at once; look-alike tabs: ' + (dupTabs.join(', ') || 'none'), jb.btns.filter(b => /Invoices|Docs|Payments|bid portal/.test(b)).join(' | '));
  /* the appointment booked before the job existed */
  const sb = await P.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Schedule \(\d+\)$/.test(x.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : null; });
  const apJob = await waitFor(P, () => { const a = document.getElementById('_gcApptSched'); return a && /Appointments \(1\)/.test(a.innerText) ? a.innerText.replace(/\s+/g, ' ').slice(0, 200) : null; }, null, 15000);
  ok('4.5', !!apJob, 'the job\'s Schedule tab shows the appointment he booked on the lead ("📅 Appointments (1)")', await shot(P, 's4_pm_job_appt.png'), J({ sb, apJob }));
  /* two schedule rows: one plain, one with the sub */
  const addRow = async (title, start, end, sub) => P.ev(([title, start, end, sub]) => {
    const b = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Add to Schedule'); if (!b) return 'no Add to Schedule';
    let c = b; for (let i = 0; i < 6 && c; i++) { c = c.parentElement; if (c.querySelectorAll('input').length >= 3) break; }
    const t = c.querySelector('input[placeholder^="e.g. Framing"]'), d = [...c.querySelectorAll('input[type=date]')], s = c.querySelector('input[placeholder="Sub name"]');
    if (!t || d.length < 2) return 'form not found';
    __setv(t, title); __setv(d[0], start); __setv(d[1], end); if (s && sub) __setv(s, sub);
    b.click(); return 'ok'; }, [title, start, end, sub]);
  const r1 = await addRow('Porch demo and new framing', ymd(3), ymd(4), ''); await sleep(1500);
  const r2 = await addRow('Deck boards and rails', ymd(6), ymd(7), 'Demo Deck Co'); await sleep(2500);
  await sleep(1500);
  const rowsAll = (await schedIn(P)).concat(await P.ev(() => JSON.parse(JSON.stringify(window._crm.schedule || []))), cloudArr('schedule')).filter(x => x && /Porch demo|Deck boards/.test(x.title || x.task || x.name || ''));
  const rowsJob = rowsAll.filter(x => String(x.pid || x.projectId || x.jobId || '') === String(JOB.id));
  const s4d = await shot(P, 's4_pm_schedule_rows.png');
  const titles = [...new Set(rowsJob.map(x => x.title || x.task))];
  ok('4.6', r1 === 'ok' && r2 === 'ok' && titles.length === 2, 'Schedule tab → Add to Schedule: two rows on the job (one with the sub; one entry per work day)', s4d, J({ r1, r2, titles, other: rowsAll.filter(x => !rowsJob.includes(x)).slice(0, 2).map(x => ({ t: x.title || x.task, pid: x.pid, pj: x.projectId, job: x.job })), rows: rowsJob.map(x => [x.title || x.task, x.date, x.vendor || x.sub, x.scope, x.customerVisible]) }));
  const schCloud = await cloudWait('schedule', x => x && x.pid === JOB.id && /Porch demo|Deck boards/.test(x.title || x.task || ''), 30000);
  const projCloud = await cloudWait('projects', p => p && p.id === JOB.id, 30000);
  const cv = projCloud.length ? await customerView(JOB.id) : { data: { error: 'the job never reached the cloud (cloud projects: ' + cloudArr('projects').map(p => p.id).join(',') + '; stale gate: ' + J(await P.ev(() => window._gcStaleGate && window._gcStaleGate.info()).catch(() => null)).slice(0, 200) + ')' } };
  const steps = ((cv.data && cv.data.job) || {}).steps || [];
  const stNames = steps.map(x => x.name);
  ok('4.7', cv.data && cv.data.ok && stNames.some(n => /Porch demo/.test(n)), 'the customer portal (real portal function) shows the customer-visible row "Porch demo and new framing"', 's4_customer_view.json', J({ err: cv.data && cv.data.error, steps: stNames, cloudRows: schCloud.length }));
  ok('4.8', !stNames.some(n => /Deck boards/.test(n)) && !/Demo Deck Co/.test(J(cv.data)), 'the sub\'s row stays off the customer portal until he taps "Show to customer"; no sub name in the payload', '', J(stNames));
  try { fs.writeFileSync(path.join(SHOTS, 's4_customer_view.json'), JSON.stringify(cv.data, null, 1)); } catch (e) {}
  ok('4.9', errsOf(P).length === 0 && !P.dialogs.length, 'job: no page errors, no pop-ups', '', J([errsOf(P), P.dialogs]));

  /* ──────────── 5. documents ──────────── */
  console.log('\n5 · a document on the job');
  await P.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs/.test(x.textContent.trim())); if (b) b.click(); }); await sleep(2500);
  const d0 = cloudArr('projectDocs').length;
  /* r265's 📎 Upload Files asks with window.prompt() (a CLAUDE.md "no prompt()" rule): answered here and recorded */
  await P.ev(() => { window.__pmdPrompts = []; window.__pmdPrompt0 = window.prompt; window.prompt = (m, d) => { window.__pmdPrompts.push(String(m).slice(0, 160)); return 'Scope and colors'; }; });
  const up = P.page().locator('label:has-text("📎 Upload Files") input[type=file], input[type=file][multiple]:not([accept*=".dwg"]):not([accept=".json"]):not([accept=".csv"])').first();
  let upOk = false; try { await up.setInputFiles({ name: 'Porch scope and colors.pdf', mimeType: 'application/pdf', buffer: PDF }); upOk = true; } catch (e) { upOk = 'setInputFiles: ' + String(e.message).slice(0, 120); }
  await sleep(2500);
  const dlg = await P.ev(() => [...document.body.children].filter(e => e.offsetHeight > 50 && getComputedStyle(e).position === 'fixed' && /customer|portal|categor|folder|Upload/i.test(e.innerText)).map(e => e.innerText.replace(/\s+/g, ' ').slice(0, 300)));
  const s5a = await shot(P, 's5_pm_upload.png');
  /* a "who can see it" / category sheet: the customer may see it, then Upload / Save */
  await P.ev(() => { const yes = document.querySelector('#gc-sheet [data-gc-docsee="1"]') || [...document.querySelectorAll('#gc-sheet button, #gc-sheet label')].filter(__vis).find(b => /Show to customer/i.test(b.innerText)) || [...document.querySelectorAll('button, label')].filter(__vis).find(b => /Yes — on the customer portal|Customer can see|Show to customer/i.test(b.innerText)); if (yes) yes.click(); });
  await sleep(500);
  await P.ev(() => { const go = [...document.querySelectorAll('#gc-sheet button')].filter(__vis).find(b => /^Upload$/.test(b.innerText.trim())) || [...document.querySelectorAll('button')].filter(__vis).find(b => /^(Upload|Save|📎 Upload|Upload \d+ files?|Done)$/.test(b.innerText.trim())); if (go) go.click(); });
  const docs = await cloudWait('projectDocs', d => d && /Porch scope and colors/.test(d.name || ''), 30000);
  DOC = docs[0] || null;
  const upPrompts = await P.ev(() => { const a = window.__pmdPrompts || []; if (window.__pmdPrompt0) window.prompt = window.__pmdPrompt0; return a; });
  const inFiles = await P.ev(id => { const p = window._crm.projects.find(p => p.id === id); return ((p && p.files) || []).filter(f => f && /Porch scope and colors/.test(f.name || '')).map(f => ({ name: f.name, cat: f.category || f.cat || f.type, data: /^data:/.test(f.data || f.url || '') })); }, JOB.id);
  ok('5.0', upPrompts.length === 0, '📎 Upload Files asks its question on the screen (no window.prompt() pop-up)', '', J(upPrompts));
  const listed = await waitFor(P, () => /Porch scope and colors/.test(document.querySelector('#root main').innerText) ? true : null, null, 10000);
  const s5b = await shot(P, 's5_pm_doc_listed.png');
  ok('5.1', upOk === true && !!DOC && DOC.pid === JOB.id && !!listed, '📎 Upload Files → the paper is in the job\'s documents (and in the cloud)', s5b, J({ upOk, d0, inProjectFiles: inFiles, doc: DOC && { id: DOC.id, pid: DOC.pid, cat: DOC.cat, portalShare: DOC.portalShare, ref: !!DOC.ref }, dlg }));
  if (DOC) {
    if (DOC.portalShare === true) await cloudWait('projectDocs', d => d && d.id === DOC.id && !!d.ref, 25000);   /* a paper for the customer is stored as a file (the portal shows stored files, never inline data) — a few seconds after the upload */
    let v5 = await customerView(JOB.id);
    let docNames = ((v5.data && (v5.data.docs || v5.data.documents)) || []).map(d => d.name || d.title || '');
    const shownNow = /Porch scope and colors/.test(J(v5.data));
    if (!shownNow) {
      info('5.2', 'a paper the PM uploads to Files & Docs is not on the customer portal yet: portalShare=' + DOC.portalShare + ' (PORTALGATE: a paper for the customer waits on ✅ Approvals; not marked for the customer = never)', J(docNames));
      /* he marks it for the customer and it is approved on ✅ Approvals (the gate row a person's ✅ writes) */
      await P.ev(id => { window._setProjectDocs(p => (p || []).map(d => d && d.id === id ? Object.assign({}, d, { portalShare: true, updatedAt: new Date().toISOString() }) : d)); }, DOC.id);
      await cloudWait('projectDocs', d => d && d.id === DOC.id && d.portalShare === true, 20000);
      GATE_OK.push({ id: 'd:' + DOC.id, pid: JOB.id, st: 'approved', by: NEWNAME, at: new Date().toISOString() });
      v5 = await customerView(JOB.id);
    }
    const shown = /Porch scope and colors/.test(J(v5.data));
    const dNow = cloudArr('projectDocs').find(d => d && d.id === DOC.id) || {};
    const dWhy = { portalShare: dNow.portalShare, ref: !!dNow.ref, inline: typeof dNow.data === 'string' ? dNow.data.slice(0, 5) + '…' + dNow.data.length : typeof dNow.data, cat: dNow.cat, portalSection: dNow.portalSection, kind: dNow.kind, needsReview: dNow.needsReview, review: dNow.review, internal: dNow.internal, subOnly: dNow.subOnly, src: dNow.source, gate: GATE_OK.map(g => g.id) };
    ok('5.3', shown, 'the paper shows on the customer portal' + (shownNow ? '' : ' once it is marked for the customer and approved on ✅ Approvals'), 's5_customer_view.json', J({ err: v5.data && v5.data.error, shownNow, doc: dWhy }));
    try { fs.writeFileSync(path.join(SHOTS, 's5_customer_view.json'), JSON.stringify(v5.data, null, 1)); } catch (e) {}
  } else ok('5.3', false, 'the paper shows on the customer portal', '', inFiles.length ? 'the upload went into the job\'s own files list (project.files, a data: URL), not projectDocs — the portal and the sub portal read projectDocs' : 'no document was saved');
  ok('5.4', errsOf(P).length === 0 && !P.dialogs.length, 'documents: no page errors, no pop-ups', '', J([errsOf(P), P.dialogs]));

  /* ──────────── 6. subs ──────────── */
  console.log('\n6 · subs: 🤝 Give to a sub and 📢 bid portal; nothing of the sub reaches the customer');
  await view(P, 'projects'); await sleep(1200);
  await P.ev(id => window._openJobDetail(window._crm.projects.find(p => p.id === id)), JOB.id); await sleep(3000);
  const gsOpen = await P.ev(() => { const b = document.getElementById('gcgs-head') || [...document.querySelectorAll('main button')].find(x => /^🤝 Give to a sub/.test(x.textContent.trim())); if (b) b.click(); return !!b; });
  await waitFor(P, () => !!document.querySelector('[data-gs-sub="S1"]'), null, 10000);
  await P.ev(() => { const s = document.querySelector('[data-gs-sub="S1"]'); if (s) s.click(); }); await sleep(500);
  const gsState = await P.ev(() => ({ give: (document.querySelector('[data-gs=give]') || {}).disabled, docs: [...document.querySelectorAll('[data-gs-doc]')].map(x => ({ id: x.getAttribute('data-gs-doc'), on: x.checked })), trade: (document.querySelector('[data-gs=trade]') || {}).value }));
  await P.ev(() => { document.querySelectorAll('[data-gs-doc]').forEach(x => { if (!x.checked) x.click(); }); });
  const s6a = await shot(P, 's6_pm_give_sub.png');
  await P.ev(() => { const g = document.querySelector('[data-gs=give]'); if (g && !g.disabled) g.click(); });
  const subRow = await waitFor(P, id => { const p = window._crm.projects.find(p => p.id === id); const r = p && (p.subs || []).find(x => x.subId === 'S1'); return r ? JSON.parse(JSON.stringify(r)) : null; }, JOB.id, 15000);
  ok('6.1', gsOpen && !!subRow && subRow.status === 'Awarded', '🤝 Give to a sub → Demo Deck Co is on the job (Awarded)', s6a, J({ gsOpen, gsState, subRow }));
  const shared = DOC ? await cloudWait('projectDocs', d => d && d.id === DOC.id && d.shareSubs === true, 20000) : [];
  ok('6.2', !DOC || (gsState.docs.some(d => d.id === DOC.id) && shared.length === 1 && shared[0].subOnly === 'S1'), 'the ticked paper is posted to that sub\'s portal only (shareSubs, subOnly)', s6a, J({ docs: gsState.docs, shared: shared.map(d => ({ shareSubs: d.shareSubs, subOnly: d.subOnly })) }));
  await P.ev(() => { document.querySelectorAll('.gcgs-ov').forEach(x => x.remove()); });
  /* the sub's price goes on the job the way the Subs/Vendors tab saves it (a staff-only number) */
  await P.ev(([id, price]) => window._setProjects(p => (p || []).map(j => j && j.id === id ? Object.assign({}, j, { subs: (j.subs || []).map(s => s.subId === 'S1' ? Object.assign({}, s, { price, bidAmt: price, notes: 'internal: slow on paperwork' }) : s), updatedAt: new Date().toISOString() }) : j)), [JOB.id, SUB_PRICE]);
  /* 📢 Put on bid portal */
  const n0 = BH.length;
  await P.ev(() => { const b = document.getElementById('gcbp-head') || [...document.querySelectorAll('main button')].find(x => /^📢 Put on bid portal/.test(x.textContent.trim())); if (b) b.click(); });
  const bpm = await waitFor(P, () => !!document.querySelector('#gcbp-modal [data-bp="post"]'), null, 15000);
  const bpTxt = await P.ev(() => { const m = document.getElementById('gcbp-modal'); if (!m) return ''; const t = [...m.querySelectorAll('[data-bp="trade"]')].find(x => /Fencing & decks|Framing/.test(x.textContent || x.value || (x.parentElement || {}).textContent)); if (t && !t.checked) t.click(); return m.innerText.replace(/\s+/g, ' ').slice(0, 300); });
  const s6b = await shot(P, 's6_pm_bid_portal_sheet.png');
  await P.ev(() => { const p = document.querySelector('#gcbp-modal [data-bp="post"]'); if (p) p.click(); });
  for (let i = 0; i < 30 && BH.length === n0; i++) await sleep(300);
  const bpErr = await P.ev(() => (document.querySelector('#gcbp-modal [data-bp-err]') || {}).textContent || '');
  const s6c = await shot(P, 's6_pm_bid_portal_posted.png');
  ok('6.3', !!bpm && BH.length > n0, '📢 Put on bid portal → the job goes to the bid site (one post)', s6c, J({ bpm, posted: BH.length - n0, bpErr, bpTxt: bpTxt.slice(0, 160) }));
  await P.ev(() => { const m = document.getElementById('gcbp-modal'); if (m) m.remove(); });
  await cloudWait('projects', p => p && p.id === JOB.id && (p.subs || []).some(s => s.subId === 'S1' && s.price === SUB_PRICE), 30000);
  const v6 = await customerView(JOB.id);
  const j6 = J(v6.data);
  ok('6.4', v6.data && v6.data.ok && !/Demo Deck Co|deck@demo-sub|555-0300|4,?321|slow on paperwork|Carpentry/.test(j6), 'the customer portal payload has no sub name, e-mail, phone, price or note', 's6_customer_view.json', J({ err: v6.data && v6.data.error, hits: (j6.match(/Demo Deck Co|deck@demo-sub|555-0300|4,?321|slow on paperwork|Carpentry/g) || []).slice(0, 5) }));
  try { fs.writeFileSync(path.join(SHOTS, 's6_customer_view.json'), JSON.stringify(v6.data, null, 1)); } catch (e) {}
  const post = BH[BH.length - 1] || {};
  ok('6.5', !/Pat Sample|901-555-0111|pat\.sample@/.test(J(post)), 'the bid-site post carries no customer name / phone / e-mail', '', J(post).slice(0, 300));
  ok('6.6', errsOf(P).length === 0 && !P.dialogs.length, 'subs: no page errors, no pop-ups', '', J([errsOf(P), P.dialogs]));
  await close(P);

  /* ──────────── 7. 📌 Follow up from an admin → the PM's To-Do ──────────── */
  console.log('\n7 · 📌 Follow up from an admin → the PM\'s To-Do');
  ({ A } = await boot('admin2', ADM, { users: 4 }));
  await kit(A); await sleep(3000);
  await view(A, 'leads'); await waitFor(A, () => !!window._gcLeadsHub && !!document.getElementById('gc-leads-hub'), null, 20000);
  await A.ev(() => window._gcLeadsHub.open('LC1')); await sleep(1500);
  /* the 📌 button is painted by patch NUDGE's 1.5 s tick (not by the drawer itself): on a busy machine it can take a few ticks */
  await waitFor(A, () => !!document.querySelector('#gcl-drawer [data-gcn-open^="lead|"]'), null, 15000);
  const fu = await A.ev(async () => { const b = document.querySelector('#gcl-drawer [data-gcn-open^="lead|"]') || document.querySelector('[data-gcn-open="lead|LC1"]'); if (!b) return { err: 'no 📌 Follow up button on the lead' }; const t = b.innerText; b.click(); await new Promise(z => setTimeout(z, 600));
    const m = document.getElementById('gcn-menu'); if (!m) return { t, err: 'no menu' }; const r = m.querySelector('[data-gcn-r="Call the customer"]'); if (r) r.click(); const n = m.querySelector('[data-gcn-note]'); if (n) { n.value = 'Call Pat back about the porch estimate'; } const go = m.querySelector('[data-gcn-go]'); const gt = go && go.innerText; if (go) go.click(); return { t, go: gt }; });
  const s7a = await shot(A, 's7_admin_follow_up.png');
  const task = await cloudWait('gc_office_tasks', t => t && t.kind === 'nudge' && t.nudgeId === 'LC1', 25000);
  ok('7.1', !fu.err && task.length === 1 && (task[0].assignees || []).includes(NEWPM), 'the admin: lead → "📌 Follow up – Casey" → saved for the PM (gc_office_tasks)', s7a, J({ fu, task: task.map(t => ({ a: t.assignees, l: t.label })) }));
  ok('7.2', errsOf(A).length === 0 && !A.dialogs.length, 'admin: no page errors, no pop-ups', '', J([errsOf(A), A.dialogs]));
  await close(A);
  const b7 = await boot('newpm2', NEWPM, { users: 4 }); P = b7.A; await kit(P);
  const card = await waitFor(P, () => { const c = document.getElementById('gcn-card'); return c ? c.innerText.replace(/\s+/g, ' ') : null; }, null, 15000);
  const navTodo = (await navOf(P)).find(n => /To-Do/.test(n)) || '';
  const s7b = await shot(P, 's7_pm_card.png');
  await view(P, 'todo'); await sleep(3000);
  /* the lists start folded now (📌 Yours 1): open it like a person */
  await P.ev(() => { document.querySelectorAll('.td2-sec.col > .td2-sh[data-td2="sec"]').forEach(b => b.click()); });
  const todo = await waitFor(P, () => /Follow-up from \w+: Call the customer/.test(document.body.innerText) ? (document.body.innerText.match(/📌 Follow-up from \w+: Call the customer[^\n]{0,120}/) || [''])[0] : null, null, 20000);
  const s7c = await shot(P, 's7_pm_todo.png');
  ok('7.3', !!todo, 'the PM\'s ✅ To-Do has "📌 Follow-up from <the admin>: Call the customer — Sample Porch Repair"', s7c, J({ todo, navTodo }));
  ok('7.4', !!card || /\d/.test(navTodo), 'he is told: the on-screen 👉 card or the To-Do count in the menu', card ? s7b : s7c, J({ card, navTodo }));
  ok('7.5', errsOf(P).length === 0 && !P.dialogs.length, 'PM (To-Do): no page errors, no pop-ups', '', J([errsOf(P), P.dialogs]));
  await close(P);

  /* ──────────── 8. a phone (390 px) ──────────── */
  console.log('\n8 · a phone, 390 px');
  const b8 = await boot('newpm-phone', NEWPM, { phone: true, fresh: true, users: 4 }); P = b8.A; T.phone = b8.ms; await kit(P);
  rec('TIME', '8.T', 'phone load time to usable: ' + (b8.ms / 1000).toFixed(1) + ' s (desktop ' + (T.desk / 1000).toFixed(1) + ' s)', '');
  await sleep(3000);
  const ph1 = await P.ev(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, t: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300), field: document.documentElement.classList.contains('_fieldmode') }));
  const s8a = await shot(P, 's8_phone_home.png');
  ok('8.1', b8.okIn && b8.ready && ph1.sw <= ph1.vw + 1, 'phone: he signs in, the home opens, no sideways scroll', s8a, J(ph1));
  const welcomeP = await waitFor(P, () => !!document.getElementById('_gcHelpWelcome') || !!document.querySelector('[data-fh-help], #gc-fh-help, .gc-fh-help'), null, 12000);
  if (!welcomeP) note('8.1n', 'no first-time welcome on the phone either (GrayCo Field has a ❓ How do I…? sheet, not shown by itself)', '');
  else { await sleep(800); await shot(P, 's8_phone_welcome.png');
    if (await P.ev(() => !!document.getElementById('_hwTour'))) { await P.ev(() => document.getElementById('_hwTour').click()); await sleep(700); await shot(P, 's8_phone_tour.png');
      await P.ev(() => { const n = document.getElementById('_tourNext'); if (n) n.click(); }); await sleep(400); await shot(P, 's8_phone_tour2.png');
      await P.ev(() => { const b = document.getElementById('gc-tour-bg'); if (b) b.remove(); }); } }
  await view(P, 'leads'); await sleep(3000);
  const ph2 = await P.ev(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, lead: /Sample Porch Repair|Sample Fence Gate/.test(document.body.innerText), other: /Lee Private Lead/.test(document.body.innerText) }));
  const s8b = await shot(P, 's8_phone_leads.png');
  ok('8.2', ph2.lead && !ph2.other && ph2.sw <= ph2.vw + 1, 'phone: Leads shows his leads (not another PM\'s), no sideways scroll', s8b, J(ph2));
  await view(P, 'projects'); await sleep(1500);
  await P.ev(id => { const j = window._crm.projects.find(p => p.id === id); if (typeof window._openJobDetail === 'function') window._openJobDetail(j); else if (window._navToJob) window._navToJob(id); }, JOB.id); await sleep(3500);
  const ph3 = await P.ev(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, job: /Sample Porch Repair/.test(document.body.innerText), sched: /Schedule/.test(document.body.innerText) }));
  const s8c = await shot(P, 's8_phone_job.png');
  ok('8.3', ph3.job && ph3.sw <= ph3.vw + 1, 'phone: the job opens (header + Schedule), no sideways scroll', s8c, J(ph3));
  ok('8.4', b8.ms <= 45000 && T.desk <= 45000, 'load time to usable within 45 s on desktop and phone (busy test machine)', '', J({ desk: T.desk, phone: b8.ms }));
  ok('8.5', errsOf(P).length === 0 && !P.dialogs.length, 'phone: no page errors, no pop-ups', '', J([errsOf(P), P.dialogs]));
  await close(P);
} catch (e) { rec('FAIL', 'X', 'the walk stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | '), ''); }
finally { for (const c of OPEN.slice()) { try { await c.close(); } catch (e) {} } }

const n = k => ROWS.filter(r => r.kind === k).length;
console.log('\nPMDAYONE ' + n('PASS') + ' pass, ' + n('FAIL') + ' fail, ' + n('NOTE') + ' notes, ' + n('INFO') + ' info · desktop ' + ((T.desk || 0) / 1000).toFixed(1) + ' s, phone ' + ((T.phone || 0) / 1000).toFixed(1) + ' s · screenshots: ' + SHOTS);
process.exit(n('FAIL') ? 1 : 0);
