// test_EXEC.mjs <build-dir> — patch EXEC in the browser (offline harness, Chromium; made-up people only; nothing leaves this computer).
// Owner (12/7): Owners (every power) and Executives (General Manager …: every admin power except the owner-only switches).
//   1. an Owner: the sign-in module says Owner; ⚙ Admin has 👑 Owners & Executives and 🧾 Executive activity and every owner-only row
//   2. an Executive (no switches): an admin (admin screens open, ordinary admin rows there); the owner-only rows / screens are not there
//      (💎 Team access, Offboarding, Pay structures, Backups / Export, Import, API access, Data-entry mode, Cash forecast, Executive activity);
//      💎 Team access called directly → a note, no window; a CSV download → refused, no file; the bank details → masked (no number)
//   3. the same Executive with the Team + Export switches: 💎 Team access opens; a CSV download goes and is reported (the Owners' text)
//   4. 👑 Owners & Executives (the Owner): the Owners, the Executive with title / code / five switches; 🔒 Lock now needs a second tap,
//      then exec-admin lock; Save sends the switches; an Executive sees the list read-only (switches disabled, no Lock)
//   5. Owner 1 / Owner 2 (the owners' texts): never an Executive, even one whose Employee title says "Owner 2"
//   6. no pop-ups, no page errors
//   7. terminated: the Owner saves the people list with the Executive's status Terminated → the server is asked to lock at once
//      (a PM let go: no call); the card then says "🔒 Locked (terminated)"
import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.');
const SP0 = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, resetCloud, sleep } = H;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };

H.ACCOUNTS['gm@grayco-cs.com'] = { id: 'u-gm', name: 'Demo GM', role: 'admin' };
const USERS = [
  { id: 'u-wesley', name: 'Owner Demo A', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', active: true },
  { id: 'u-nick', name: 'Owner Demo B', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-gm', name: 'Demo GM', email: 'gm@grayco-cs.com', role: 'Admin', adminTier: 'executive', execTitle: 'General Manager', title: 'Owner 2', active: true },
  { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true },
  { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }];
resetCloud();
cset('users', USERS);
cset('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active', autoPO: 'T101' }]);
cset('gc_ach_details', { bankName: 'Sample Bank', accountName: 'Sample Co', routing: '000111222', account: '9876543210' });
cset('gc_automation_pause', { on: false });

/* the server's answers (the real rules are tested in test_EXEC_fn.mjs) */
const CALLS = [];
let GRANTS = {}, LOCKED = {};
const LIST = () => ({ ok: true, ready: true, owners: [{ email: 'wjohnson@grayco-cs.com', name: 'Owner Demo A' }, { email: 'ngray@grayco-cs.com', name: 'Owner Demo B' }],
  executives: [{ email: 'gm@grayco-cs.com', name: 'Demo GM', title: 'General Manager', code: 'XGM12', grants: Object.assign({ team: false, pay: false, keys: false, purge: false, export: false }, GRANTS), locked: !!LOCKED.locked, lockHow: LOCKED.lockHow || '' }],
  grants: [] });
H.onFn('exec-admin', async ({ body, query, method, A }) => {
  CALLS.push({ who: A.name, method, action: (body && body.action) || query.action, body });
  if (method === 'GET' && query.action === 'me') return { ok: true, tier: {}, executives: ['gm@grayco-cs.com'] };
  if (method === 'GET' && query.action === 'list') return LIST();
  if (method === 'GET' && query.action === 'activity') return { ok: true, audit: [{ id: 1, at: new Date().toISOString(), actor_email: 'gm@grayco-cs.com', actor_title: 'General Manager', actor_code: 'XGM12', action: 'update', target: 'projects', cnt: 0 }], holds: [{ id: 7, at: new Date().toISOString(), actor_title: 'General Manager', actor_code: 'XGM12', kind: 'kv_update', target: 'projects', cnt: 25, status: 'held' }] };
  if (body && body.action === 'terminated') return { ok: true, locked: [{ email: 'gm@grayco-cs.com', ok: true }] };
  if (body && body.action === 'export') return GRANTS.export ? { ok: true } : { status: 403, body: { ok: false, error: 'Owner-only' } };
  return { ok: true, email: body && body.email, locked: body && body.action === 'lock', signInBlocked: true };
});
H.onFn('staff-admin', async ({ query }) => query.action === 'list' ? { staff: [{ email: 'pm@grayco-cs.com', name: 'Demo PM', role: 'staff', active: true }, { email: 'gm@grayco-cs.com', name: 'Demo GM', role: 'admin', active: true }] } : { email: '', role: 'admin' });
/* the gc_staff row of the Executive carries the tier (what docs/executive-role.sql adds) */
const tierInit = grants => `(() => { const F = window.fetch; window.fetch = function(u, o){ const p = F.apply(this, arguments); try { if (String(u && u.url || u).indexOf('/rest/v1/gc_staff') > -1 && /gm%40grayco-cs\\.com|gm@grayco-cs\\.com/.test(String(u && u.url || u))) {
  return p.then(r => r.clone().json().then(rows => { (Array.isArray(rows) ? rows : []).forEach(x => { if (x && x.email === 'gm@grayco-cs.com') Object.assign(x, { admin_tier: 'executive', exec_title: 'General Manager', exec_code: 'XGM12', exec_grants: ${JSON.stringify(grants)} }); });
    return new Response(JSON.stringify(rows), { status: r.status, headers: { 'Content-Type': 'application/json' } }); }, () => r)); } } catch (e) {} return p; }; })();`;
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
const ready = A => H.waitFor(A, () => !!(window.__gcExec && window.__gcExec.me().known && window._gcAdm && window._gcExecUI && (window._gcAdmCustom || []).some(c => c.id === 'execs')), null, 90000);
const secs = A => A.ev(() => window._gcAdm.sections().map(s => ({ id: s.id, rows: s.rows.map(r => r.t) })));
const rowsOf = L => L.reduce((a, s) => a.concat(s.rows), []);
const OWNERONLY_ROWS = [/^Team access/, /^Offboarding/, /^Pay structures/, /^Backups/, /^Daily backups/, /^Export a backup/, /^Import a backup/];

/* ── 1. an Owner ── */
const O = await H.computer('wjohnson@grayco-cs.com', { build: BUILD });
await H.signIn(O, 'wjohnson@grayco-cs.com', 20000);
await ready(O); await sleep(1500);
const om = await O.ev(() => window.__gcExec.me());
ok('1a. an Owner: admin, Owner, not an Executive', om.admin && om.owner && !om.exec, om);
const os = await secs(O), oRows = rowsOf(os);
ok('1b. ⚙ Admin has 👑 Owners & Executives and 🧾 Executive activity', os.some(s => s.id === 'execs') && os.some(s => s.id === 'execlog'), os.map(s => s.id));
ok('1c. … and every owner-only row (Team access, Pay structures, Backups, Export, Import) and screen (API access, Data-entry mode)', OWNERONLY_ROWS.every(rx => oRows.some(t => rx.test(t))) && os.some(s => s.id === 'api') && os.some(s => s.id === 'pause'), oRows.filter(t => OWNERONLY_ROWS.some(rx => rx.test(t))));
ok('1d. Owner 1 / Owner 2: the Owners — never the Executive whose Employee title says "Owner 2"', await O.ev(() => { const o = window._gcRoleHolders.owners(); return !!o[0] && o[0].email === 'wjohnson@grayco-cs.com' && !(o[1] && o[1].email === 'gm@grayco-cs.com') && !window._gcRoleHolders.ownerEmails().includes('gm@grayco-cs.com'); }));
/* 4. the Owners & Executives section, as the Owner */
await O.ev(() => { const box = document.createElement('div'); box.id = 'zz-exec-box'; box.style.cssText = 'position:fixed;left:0;top:0;width:390px;max-height:100vh;overflow:auto;background:#fff;z-index:2147483600'; document.body.appendChild(box); window._gcAdmCustom.find(c => c.id === 'execs').render(box); });
const card = await H.waitFor(O, () => { const b = document.getElementById('zz-exec-box'), c = b && b.querySelector('[data-ex="gm@grayco-cs.com"]'); if (!c) return null;
  return { text: b.innerText, sw: c.querySelectorAll('[data-g]').length, dis: [...c.querySelectorAll('[data-g]')].some(x => x.disabled), lock: !!c.querySelector('[data-x="lock"]'), title: (c.querySelector('[data-f="title"]') || {}).value, wide: b.scrollWidth > b.clientWidth + 2 }; }, null, 20000);
ok('4a. 👑 Owners & Executives: the Owners and the Executive (title, code, five switches the Owner can change, 🔒 Lock now)', card && /Owners \(2\)/.test(card.text) && /Owner Demo A/.test(card.text) && card.title === 'General Manager' && /XGM12/.test(card.text) && card.sw === 5 && !card.dis && card.lock, card);
ok('4b. … no sideways scroll at phone width', card && !card.wide, card);
await O.ev(() => document.querySelector('#zz-exec-box [data-ex="gm@grayco-cs.com"] [data-x="lock"]').click());
await sleep(400);
const armed = await O.ev(() => (document.querySelector('#zz-exec-box [data-ex="gm@grayco-cs.com"] [data-x="lock"]') || {}).textContent);
ok('4c. 🔒 Lock now asks for a second tap in place (no pop-up) and sends nothing yet', /Tap again/.test(armed || '') && !CALLS.some(c => c.action === 'lock'), armed);
await O.ev(() => document.querySelector('#zz-exec-box [data-ex="gm@grayco-cs.com"] [data-x="lock"]').click());
await H.waitFor(O, () => /Locked/.test((document.getElementById('zz-exec-box') || {}).innerText || ''), null, 10000);
ok('4d. the second tap → exec-admin lock for that Executive', CALLS.some(c => c.action === 'lock' && c.body.email === 'gm@grayco-cs.com'), CALLS.map(c => c.action));
await O.ev(() => { const c = document.querySelector('#zz-exec-box [data-ex="gm@grayco-cs.com"]'); c.querySelector('[data-g="export"]').checked = true; c.querySelector('[data-x="save"]').click(); });
await sleep(800);
const sv = CALLS.filter(c => c.action === 'tier').pop();
ok('4e. Save sends the title and the five switches', sv && sv.body.tier === 'executive' && sv.body.title === 'General Manager' && sv.body.grants && sv.body.grants.export === true && sv.body.grants.pay === false, sv);
await O.ev(() => { const box = document.createElement('div'); box.id = 'zz-act-box'; document.body.appendChild(box); window._gcAdmCustom.find(c => c.id === 'execlog').render(box); });
const act = await H.waitFor(O, () => { const b = document.getElementById('zz-act-box'); return b && /Waiting for an Owner \(1\)/.test(b.innerText) ? b.innerText : null; }, null, 10000);
ok('4f. 🧾 Executive activity: what waits for an Owner (Approve / Turn down) and the changes', act && /General Manager · XGM12/.test(act) && /Approve/.test(act) && /projects/.test(act), act);
const nTerm = () => CALLS.filter(c => c.action === 'terminated').length;
await O.ev(U => { const L = U.map(u => u.email === 'pm@grayco-cs.com' ? Object.assign({}, u, { status: 'Terminated' }) : u); window._supaUpsert('users', L); }, USERS);
await sleep(4000);
ok('7a. a PM marked Terminated: no lock call (not an Executive)', nTerm() === 0, CALLS.map(c => c.action));
await O.ev(U => { const L = U.map(u => u.email === 'gm@grayco-cs.com' ? Object.assign({}, u, { status: 'Terminated' }) : u); window._supaUpsert('users', L); }, USERS);
await H.waitFor(O, () => /Locked \(terminated\)/.test(document.body.innerText), null, 9000);
ok('7b. the Executive marked Terminated and saved → exec-admin "terminated" once, no extra tap; a note says so', nTerm() === 1 && await O.ev(() => /Locked \(terminated\)/.test(document.body.innerText)), CALLS.map(c => c.action));
await O.ev(U => { window._supaUpsert('users', U.map(u => u.email === 'gm@grayco-cs.com' ? Object.assign({}, u, { status: 'Terminated' }) : u)); }, USERS);
await sleep(3500);
ok('7c. saved again: not asked twice', nTerm() === 1);
ok('7e. the CRM\'s own list save (Employees status) goes through the same check', await O.ev(() => { const real = window._gcExecOnUsers; let seen = null; window._gcExecOnUsers = v => { seen = v; }; try { window._gcCustAllSaw('users', [{ email: 'gm@grayco-cs.com', status: 'Terminated' }]); } finally { window._gcExecOnUsers = real; } return !!(seen && seen[0] && seen[0].status === 'Terminated'); }));
LOCKED = { locked: true, lockHow: 'terminated' };
await O.ev(() => { const b = document.getElementById('zz-exec-box'); b.innerHTML = ''; window._gcAdmCustom.find(c => c.id === 'execs').render(b); });
const lt = await H.waitFor(O, () => { const c = document.querySelector('#zz-exec-box [data-ex="gm@grayco-cs.com"]'); return c ? { t: c.innerText, unlock: !!c.querySelector('[data-x="unlock"]') } : null; }, null, 10000);
ok('7d. the card: "🔒 Locked (terminated)" with Unlock', lt && /Locked \(terminated\)/.test(lt.t) && lt.unlock, lt);
LOCKED = {};
ok('1e. the Owner: no pop-ups, no page errors', O.dialogs.length === 0 && errsOf(O).length === 0, { d: O.dialogs, e: errsOf(O) });
await O.close();

/* ── 2. an Executive with no switches ── */
GRANTS = {};
const G = await H.computer('gm@grayco-cs.com', { build: BUILD, init: tierInit({}) });
await H.signIn(G, 'gm@grayco-cs.com', 20000);
await ready(G); await sleep(1500);
const gm = await G.ev(() => window.__gcExec.me());
ok('2a. an Executive: an admin (every admin check passes), not an Owner, titled', gm.admin && gm.exec && !gm.owner && gm.title === 'General Manager' && await G.isAdmin(), gm);
ok('2b. the admin screens open for them (⚙ Admin)', await G.ev(() => window._gcAdm.state().admin === true));
const gs = await secs(G), gRows = rowsOf(gs);
ok('2c. the owner-only rows are not there (Team access, Offboarding, Pay structures, Backups, Daily backups, Export, Import)', !gRows.some(t => OWNERONLY_ROWS.some(rx => rx.test(t))), gRows.filter(t => OWNERONLY_ROWS.some(rx => rx.test(t))));
ok('2d. … nor the owner-only screens (API access, Data-entry mode, Cash forecast, Executive activity)', !gs.some(s => ['api', 'pause', 'cashfc', 'execlog'].includes(s.id)), gs.map(s => s.id));
ok('2e. the ordinary admin work is all there (Approvals, Sync health, PM notifications, 👑 Owners & Executives …)', gRows.some(t => /^Approvals — everything waiting/.test(t)) && gRows.some(t => /^Sync health/.test(t)) && gRows.some(t => /^PM notifications/.test(t)) && gs.some(s => s.id === 'execs'), gRows.length);
await G.ev(() => window._gcTeamAccess());
await sleep(600);
const ta = await G.ev(() => ({ modal: /Team access — who can sign in/.test(document.body.innerText), note: /Owner-only: Team access/.test(document.body.innerText) }));
ok('2f. 💎 Team access called directly: no window, an "Owner-only" note', !ta.modal && ta.note, ta);
const dl = await G.ev(() => { let clicked = 0; const a = document.createElement('a'); a.href = 'data:text/csv,a'; a.download = 'customers.csv'; a.addEventListener('click', e => { clicked++; e.preventDefault(); }); document.body.appendChild(a); a.click(); a.remove(); return clicked; });
await sleep(300);
ok('2g. a customer list download (CSV): refused, no file', dl === 0, dl);
/* gc_ach_details loads later (on use); put the copy on this computer as the cloud would */
await G.ev(() => { localStorage.setItem('gc_ach_details', JSON.stringify({ bankName: 'Sample Bank', routing: '000111222', account: '9876543210' })); window._gcEditACHDetails(); });
await sleep(300);
const ach = await G.ev(() => ({ t: document.body.innerText, full: document.body.innerHTML.indexOf('9876543210') > -1 }));
ok('2h. the bank details: masked for an Executive ("set ✓ …3210"), the number never in the page', /Only an Owner sees or changes the bank numbers/.test(ach.t) && /…3210/.test(ach.t) && !ach.full, { full: ach.full });
await G.ev(() => { const box = document.createElement('div'); box.id = 'zz-exec-box'; document.body.appendChild(box); window._gcAdmCustom.find(c => c.id === 'execs').render(box); });
const gcard = await H.waitFor(G, () => { const c = document.querySelector('#zz-exec-box [data-ex="gm@grayco-cs.com"]'); return c ? { dis: [...c.querySelectorAll('[data-g]')].every(x => x.disabled), lock: !!c.querySelector('[data-x="lock"]'), owner: !!c.querySelector('[data-x="toowner"]') } : null; }, null, 15000);
ok('2i. 👑 Owners & Executives for an Executive: read-only switches, no Lock, no Make Owner', gcard && gcard.dis && !gcard.lock && !gcard.owner, gcard);
ok('2j. the Executive: no pop-ups, no page errors', G.dialogs.length === 0 && errsOf(G).length === 0, { d: G.dialogs, e: errsOf(G) });
await G.close();

/* ── 3. the same Executive with the Team + Export switches ── */
GRANTS = { team: true, export: true };
const G2 = await H.computer('gm@grayco-cs.com', { build: BUILD, init: tierInit({ team: true, export: true }) });
await H.signIn(G2, 'gm@grayco-cs.com', 20000);
await ready(G2); await sleep(1500);
const g2 = await secs(G2), g2Rows = rowsOf(g2);
ok('3a. a granted switch opens its area: Team access and Backups / Export rows are there; Pay structures / Import still not', g2Rows.some(t => /^Team access/.test(t)) && g2Rows.some(t => /^Export a backup/.test(t)) && !g2Rows.some(t => /^Pay structures/.test(t)) && !g2Rows.some(t => /^Import a backup/.test(t)), g2Rows.filter(t => /^(Team access|Export a backup|Pay structures|Import a backup)/.test(t)));
await G2.ev(() => window._gcTeamAccess());
const ta2 = await H.waitFor(G2, () => /Team access — who can sign in/.test(document.body.innerText), null, 8000);
ok('3b. 💎 Team access opens', !!ta2);
const n0 = CALLS.filter(c => c.action === 'export').length;
const dl2 = await G2.ev(() => { let clicked = 0; const a = document.createElement('a'); a.href = 'data:text/csv,a'; a.download = 'customers.csv'; a.addEventListener('click', e => { clicked++; e.preventDefault(); }); document.body.appendChild(a); a.click(); a.remove(); return clicked; });
await sleep(800);
ok('3c. a CSV download goes — and is reported to the server (the Owners get a text)', dl2 === 1 && CALLS.filter(c => c.action === 'export').length === n0 + 1 && CALLS.filter(c => c.action === 'export').pop().body.what === 'customers.csv', { dl2, calls: CALLS.filter(c => c.action === 'export') });
ok('3d. no pop-ups, no page errors', G2.dialogs.length === 0 && errsOf(G2).length === 0, { d: G2.dialogs, e: errsOf(G2) });
await G2.close();

const failed = R.filter(x => !x).length;
console.log((failed ? 'FAILED ' : 'OK ') + (R.length - failed) + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
