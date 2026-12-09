// test_NOTIFYPROF.mjs <build-dir> [screenshot.png] — patch NOTIFYPROF in the browser (offline harness: made-up people, nothing leaves
// this computer; the server answers come from the real _lib/notifyprefs.js rules):
//   1. ⚙ Admin → 👤 Employees → 👁 Profile of a Project Manager with no cell: "🔔 Notifications & approvals" under the info boxes —
//      a TEXT and an E-MAIL switch per kind; "New leads assigned to me" text + e-mail ON (default), commercial bids e-mail OFF;
//      the "no cell number" warning; "Approvals they handle" (the PM step on by default); 📨 Send welcome text (admin)
//   2. a switch saves ONE person's row (only that switch is sent) and shows as chosen; the cell saves; the welcome text shows its result
//   3. the person's own view: their switches, not their approval duties (disabled), no welcome button
//   4. the 📱 Text alerts card sends only the row that changed, stamped _fe
//   5. "<name> has no cell number — add it in their profile to text them" (a note, not a popup)
//   6. no page errors, no dialogs
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOT = process.argv[3] || '';
const NP = require(path.join(build, 'netlify/functions/_lib/notifyprefs.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const PM = mail('u-pm'), ADM = mail('u-wesley');
const USERS = [
  { id: 'u1', name: 'Wesley Johnson', email: ADM, role: 'Admin', payType: 'owner', active: true, phone: '9015550001' },
  { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true, phone: '9015550002' },
  { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
  { id: 'u4', name: 'Demo PM', email: PM, role: 'Project Manager', title: 'Roofing PM', phone: '', active: true }];
function world(){
  H.resetCloud();
  H.cset('users', USERS);
  H.cset('projects', [
    { id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St', type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 18000, createdAt: ago(20), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-1002', name: 'Demo Kitchen', client: 'Demo Client B', address: '2 Demo St', type: 'Remodel', pm: 'Wesley Johnson', status: 'Active', contract: 42000, createdAt: ago(30), updatedAt: ago(2) },
    { id: 'P3', po: 'PO-1003', name: 'Demo Done Job', client: 'Demo Client C', address: '3 Demo St', type: 'Roofing', pm: 'Demo PM', status: 'completed', contract: 9000, createdAt: ago(90), updatedAt: ago(40) }]);
  H.cset('leads', []);
}
/* the server side, in memory, through the real notifyprefs rules */
const ROWS = {}, POSTS = [], ALERT_POSTS = [];
const owners = [ADM, mail('u-nick')];
function view(email, who){
  const u = USERS.find(x => x.email === email); if (!u) return { status: 404, body: { ok: false, error: 'Not an active staff member.' } };
  const W = NP.build({ people: ROWS }, { users: USERS, staff: [] }, owners), role = W.role(email), row = ROWS[email] || {};
  const crm = String(u.phone || '').replace(/\D/g, ''), al = String(row.phone || '');
  const admin = who === ADM || who === mail('u-nick');
  return { ok: true, email, name: u.name, role, roleLabel: NP.ROLE_LABEL[role], admin: owners.includes(email), row, eff: W.eff(email), defaults: NP.defaults(role, false),
    cell: { alerts: al, crm, effective: al || crm }, duties: NP.dutiesOf(W, email), chosen: row.set || [], kinds: NP.KINDS, dutyList: NP.DUTIES, _fe: row._fe || '',
    canAppr: admin, canEdit: admin || who === email, canWelcome: admin, self: who === email };
}
let ME = ADM;
H.onFn('texts', ({ query, body, method }) => {
  if (query.nprefs) {
    if (method === 'POST' && query.welcome) { const v = view(body.email, ME); return v.cell && v.cell.effective ? { ok: true, to: '(' + v.cell.effective.slice(0, 3) + ') ' + v.cell.effective.slice(3, 6) + '-' + v.cell.effective.slice(6) } : { ok: false, why: v.name + ' has no cell number — add it in their profile first' }; }
    if (method === 'POST') { POSTS.push(body); ROWS[body.email] = NP.applyPatch(ROWS[body.email] || {}, body.patch || {}, { canAppr: ME === ADM, canSystem: owners.includes(body.email), by: ME }); return view(body.email, ME); }
    return view(String(query.email || ME).toLowerCase(), ME);
  }
  if (query.alerts) {
    if (method === 'POST') { ALERT_POSTS.push(body); return { ok: true, settings: { people: Object.assign({}, ROWS) } }; }
    const staff = USERS.filter(u => u.active).map(u => ({ email: u.email, name: u.name, phone: String(u.phone || ''), admin: /admin/i.test(u.role), role: NP.roleOf(u, '', owners.includes(u.email)) }));
    const people = {}; staff.forEach(x => { people[x.email] = Object.assign(NP.effective(ROWS[x.email] || {}, x.role, false)); });
    return { ok: true, settings: { at: ago(3), people }, staff, roles: [], types: [], ready: true, from: '(901) 555-0099', paused: false };
  }
  return { ok: true };
});

world();
const A = await H.computer('admin', { build, viewport: { width: 1440, height: 900 } });
A.ctx.on('page', p => { p.close().catch(() => {}); });
const signed = await H.signIn(A, ADM, 20000);
await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 3 && window._setView && window._gcNotifProf), null, 90000);
await sleep(6000);
ok(signed, 'admin signed in; the patch is loaded (window._gcNotifProf)');
const p = A.page();
await p.evaluate(`window.__vis = e => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 2 && r.height > 2 && st.visibility !== 'hidden' && st.display !== 'none'; };
window.__click = re => { re = new RegExp(re); const b = [...document.querySelectorAll('button, [role=tab], a')].filter(__vis).find(e => re.test((e.innerText || '').trim())); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; }; true;`);

console.log('1. ⚙ Admin → 👤 Employees → 👁 Profile (a Project Manager with no cell)');
const openProfile = () => A.ev(async (PM) => {
  window._setView('admin'); await new Promise(z => setTimeout(z, 3000));
  for (let i = 0; i < 8; i++) {
    const row = [...document.querySelectorAll('tr')].filter(__vis).find(tr => (tr.innerText || '').indexOf(PM) >= 0 && [...tr.querySelectorAll('button')].some(b => /👁 Profile/.test(b.innerText)));
    if (row) { [...row.querySelectorAll('button')].find(b => /👁 Profile/.test(b.innerText)).click(); return true; }
    __click('Employees'); await new Promise(z => setTimeout(z, 1200));
  }
  return false;
}, PM);
const secNow = () => H.waitFor(A, () => { const s = document.querySelector('[data-gc-notifprof] .gcnp'); return s && s.getClientRects().length ? s.getAttribute('data-np-email') : ''; }, null, 12000);
let opened = await openProfile(), sec = await secNow();
if (!sec) { opened = await openProfile(); sec = await secNow(); }   /* the Admin page can still be loading its list the first time */
ok(opened, 'the 👁 Profile button of the PM opens his profile');
ok(sec === PM, 'the 🔔 Notifications & approvals section is on HIS profile (under the info boxes)', sec);
const r1 = await A.ev(() => {
  const s = document.querySelector('[data-gc-notifprof] .gcnp'); if (!s) return null;
  const row = k => s.querySelector('tr[data-kind="' + k + '"]'), box = (k, sel) => { const r = row(k); const b = r && r.querySelectorAll('td')[sel === 'm' ? 2 : 1].querySelector('input,select'); return b ? (b.tagName === 'SELECT' ? b.value : b.checked) : null; };
  return { title: s.querySelector('h4').innerText, kinds: [...s.querySelectorAll('tr[data-kind]')].map(r => r.getAttribute('data-kind')),
    asgT: box('assigned', 't'), asgM: box('assigned', 'm'), bidsT: box('bids', 't'), bidsM: box('bids', 'm'), newAllM: box('newAll', 'm'), cust: box('cust', 't'), custM: row('cust').querySelectorAll('td')[2].innerText.trim(),
    defAsg: !!row('assigned').querySelector('.gcnp-def'), warn: (s.querySelector('.gcnp-warn') || {}).innerText || '', cell: s.querySelector('[data-np-cell]').value,
    dutyPm: s.querySelector('[data-np="a:pm"]').checked, dutyAdmin: s.querySelector('[data-np="a:admin"]').checked, dutyDisabled: s.querySelector('[data-np="a:pm"]').disabled,
    welcome: !!s.querySelector('[data-np-go="welcome"]'), system: !!row('system'), text: s.innerText };
});
ok(r1 && /🔔 Notifications & approvals/.test(r1.title), 'the heading', r1 && r1.title);
ok(r1 && ['assigned', 'newAll', 'bids', 'resi', 'lsa', 'emerg', 'cust', 'subs', 'missed', 'approvals'].every(k => r1.kinds.includes(k)) && !r1.system, 'every kind is listed (system alerts: admins only, not for a PM)', r1 && r1.kinds);
ok(r1 && r1.asgT === true && r1.asgM === true && r1.defAsg, 'Project Manager default: "New leads assigned to me" text + e-mail ON (marked default)', r1);
ok(r1 && r1.bidsT === false && r1.bidsM === false && r1.newAllM === false && r1.cust === 'off' && r1.custM === '—', 'commercial bids / all new leads OFF by default; customer texts off (no e-mail kind)', r1);
ok(r1 && /Demo PM has no cell number/.test(r1.warn) && r1.cell === '', 'no cell on file → the warning, an empty cell box', r1 && r1.warn);
ok(r1 && r1.dutyPm === true && r1.dutyAdmin === false && !r1.dutyDisabled, 'Approvals they handle: the PM step on (today\'s rule), admin step off; an admin may change them', r1);
ok(r1 && r1.welcome, '📨 Send welcome text is there for an admin');

console.log('2. a switch saves one row; the cell; the welcome text');
await p.locator('[data-gc-notifprof] [data-np="m:bids"]').click();
await H.waitFor(A, () => /Saved/.test((document.querySelector('[data-gc-notifprof] [data-np-msg="save"]') || {}).innerText || ''), null, 6000);
ok(POSTS.length === 1 && POSTS[0].email === PM && JSON.stringify(POSTS[0].patch) === JSON.stringify({ mail: { bids: true } }), 'one click → ONE switch of ONE person is sent (never a whole list)', POSTS);
const r2 = await A.ev(() => { const s = document.querySelector('[data-gc-notifprof] .gcnp'), r = s.querySelector('tr[data-kind="bids"]'); return { on: s.querySelector('[data-np="m:bids"]').checked, def: !!r.querySelector('.gcnp-def') }; });
ok(r2.on && !r2.def, 'it stays on and is no longer "default" (his choice)', r2);
ok(ROWS[PM] && ROWS[PM]._fe && ROWS[PM].set.includes('m:bids'), 'the row is stamped _fe and the switch marked as chosen', ROWS[PM]);
await p.locator('[data-gc-notifprof] [data-np-cell]').fill('901-555-0123');
await p.locator('[data-gc-notifprof] [data-np-go="cell"]').click();
await H.waitFor(A, () => (document.querySelector('[data-gc-notifprof] [data-np-cell]') || {}).value === '(901) 555-0123', null, 6000);
const r3 = await A.ev(() => ({ cell: document.querySelector('[data-gc-notifprof] [data-np-cell]').value, warn: !!document.querySelector('[data-gc-notifprof] .gcnp-warn') }));
ok(r3.cell === '(901) 555-0123' && !r3.warn && ROWS[PM].phone === '9015550123', 'the cell saves (the same field the 📱 card uses) and the warning goes', r3);
await p.locator('[data-gc-notifprof] [data-np-go="welcome"]').click();
const wl = await H.waitFor(A, () => { const m = document.querySelector('[data-gc-notifprof] [data-np-msg="welcome"]'); return m && /Sent to/.test(m.innerText) ? m.innerText : ''; }, null, 6000);
ok(/✓ Sent to \(901\) 555-0123/.test(wl), 'Send welcome text → "Sent to (901) 555-0123" inline', wl);
if (SHOT) {
  const cdp = await A.ctx.newCDPSession(p);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1700, deviceScaleFactor: 2, mobile: false });
  await sleep(600);
  /* the app's own scroll box keeps its first height: for the picture only, the real section is lifted above the page (then put back) */
  await A.ev(() => { const el = document.querySelector('[data-gc-notifprof] .gcnp'); el.__css = el.style.cssText; el.style.cssText += ';position:fixed;top:70px;left:24px;width:1000px;z-index:2147483000;box-shadow:0 2px 12px rgba(0,0,0,.12)'; });
  await sleep(400);
  await p.locator('[data-gc-notifprof] .gcnp').screenshot({ path: SHOT });
  await A.ev(() => { const el = document.querySelector('[data-gc-notifprof] .gcnp'); el.style.cssText = el.__css || ''; });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  console.log('  (screenshot: ' + SHOT + ')');
}
const navy = await A.ev(() => { const isNavy = c => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c || ''); if (!m) return false; const r = +m[1], g = +m[2], b = +m[3]; return b >= 60 && b <= 160 && r < 60 && g < 80 && b - r > 40; };
  return [...document.querySelectorAll('[data-gc-notifprof], [data-gc-notifprof] *')].map(e => getComputedStyle(e)).filter(st => isNavy(st.backgroundColor) || isNavy(st.color) || isNavy(st.borderTopColor)).length; });
ok(!navy, 'no navy in the section');

console.log('3. the person\'s own view (duties: view only, no welcome button)');
ME = PM;
const own = await A.ev(async (PM) => { const box = document.createElement('div'); document.body.appendChild(box); await window._gcNotifProf.render(box, PM, { self: true });
  const r = { duties: [...box.querySelectorAll('[data-np^="a:"]')].map(x => x.disabled), sw: [...box.querySelectorAll('[data-np^="t:"],[data-np^="m:"]')].every(x => !x.disabled), welcome: !!box.querySelector('[data-np-go="welcome"]'), head: box.querySelector('h4').innerText };
  box.remove(); return r; }, PM);
ok(own.duties.length && own.duties.every(Boolean) && own.sw && !own.welcome && !/ — /.test(own.head), 'own profile: switches editable, approval duties disabled, no welcome button', own);
ME = ADM;

console.log('4. the 📱 Text alerts card sends only the changed row, stamped _fe');
const card = await A.ev(async () => { const box = document.createElement('div'); document.body.appendChild(box); window._gcSmsAlerts.render(box); for (let i = 0; i < 40 && !box.querySelector('.gcsa-row'); i++) await new Promise(z => setTimeout(z, 100));
  const link = /Notifications &amp; approvals|Notifications & approvals/.test(box.innerHTML);
  const tr = [...box.querySelectorAll('.gcsa-row')].find(r => r.getAttribute('data-email').indexOf('office') === 0); tr.querySelector('[data-k="missed"]').click();
  box.querySelector('[data-g="save"]').click(); await new Promise(z => setTimeout(z, 800)); box.remove(); return { link }; });
ok(card.link, 'the card points to the profiles (the same settings)');
ok(ALERT_POSTS.length === 1 && Object.keys(ALERT_POSTS[0].settings.people).length === 1 && Object.keys(ALERT_POSTS[0].settings.people)[0].indexOf('office') === 0 && ALERT_POSTS[0].settings.people[Object.keys(ALERT_POSTS[0].settings.people)[0]]._fe, 'only the office row that changed is sent, with _fe (the PM without a cell does not block the save)', ALERT_POSTS.map(x => Object.keys(x.settings.people)));

console.log('5. no cell → a note after the assignment');
const note = await A.ev(() => { window._gcNoCellNote({ ok: true, sent: 1, noCell: true, noCellName: 'Demo PM' }, 'Demo PM'); const n = document.querySelector('[data-gc-nocell]'); return n ? n.innerText : ''; });
ok(/Demo PM has no cell number — add it in ⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications → 📱 Cell for texts.* to text them/.test(note), 'the note says where to add it (an owner sees the 📱 Cell for texts place — PHONESAVE)', note);
ok(!(await A.ev(() => window._gcNoCellNote({ ok: true, sent: 1 }, 'X'))), 'a person with a cell: no note');

console.log('6. no page errors, no popups');
ok(!A.dialogs.length, 'no dialogs', A.dialogs);
const errs = A.errs.filter(e => !/favicon|ERR_|net::|Failed to load resource/i.test(String(e)));
ok(!errs.length, 'no page errors', errs.slice(0, 5));
await A.close();
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
