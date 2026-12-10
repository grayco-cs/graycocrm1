// test_ROLEADMIN.mjs [build-dir] — patch ROLEADMIN in the CRM (owner 12/10, ⚙ Admin → Admin settings → 👥 Team roles: "also create
// roles in this and orders of operation/importance if i need to from here"). Made-up people; the offline harness (nothing leaves the
// machine, no live data is read or written).
//   A. an Admin: 👥 Team roles shows 🧩 Roles; ➕ Create role "Field Coordinator" works like Project Manager + Can be PM on jobs →
//      saved to gc_kv gc_roles; ✏️ EDIT → Role offers it; assigning it writes role "Project Manager" + roleId; the Employees list shows
//      the name; the PM pickers take the person, the admin checks do not; Archive is blocked while assigned; Rename; ↑ / ↓ reorders
//      and the order is in the cloud; ➕ Add a person offers the role. Screenshots (desktop + phone, scale 2).
//   B. a fresh computer (the Admin again): the order came back from the cloud; the Employees list and the role holders follow it.
//   C. the person with the created role signs in: the PM's screens, not an admin; 🧩 Roles is read-only and a create is refused
//      (nothing written).
// Usage: timeout 900 node tools/tests/test_ROLEADMIN.mjs [build-dir]   (SHOTS=<dir> for the screenshots)
import path from 'path'; import fs from 'fs'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/roleadmin';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const OWN = 'oowner@grayco-cs.com', FC = 'fcoord@grayco-cs.com';
H.ACCOUNTS[OWN] = { id: 'u-olive', name: 'Olive Owner', role: 'admin' };
H.ACCOUNTS[FC] = { id: 'u-fran', name: 'Fran Coord', role: 'staff' };
H.resetCloud();
const at = new Date(Date.now() - 864e5).toISOString();
H.cset('users', [
  { id: 'u1', name: 'Olive Owner', email: OWN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Pat Pm', email: 'ppm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u3', name: 'Fran Coord', email: FC, role: 'Estimator', active: true },
  { id: 'u4', name: 'Sam Super', email: 'ssuper@grayco-cs.com', role: 'Superintendent', active: true },
  { id: 'u5', name: 'Ed Est', email: 'eest@grayco-cs.com', role: 'Estimator', active: true },
  { id: 'u6', name: 'Oona Office', email: 'ooffice@grayco-cs.com', role: 'Office Manager', active: true }]);
H.cset('projects', [{ id: 'RJ1', name: 'Demo Clinic TI', client: 'Demo Clinic LLC', type: 'Commercial TI', isCommercial: true, status: 'In Progress', pm: 'Pat Pm', address: '1 Demo Way, Memphis, TN', createdAt: at, updatedAt: at }]);
['leads', 'vendors', 'subs', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
H.onFn('texts', () => ({ ok: true }));
H.onFn('positions', ({ method }) => method === 'GET' ? { ok: true, ready: false, positions: [], people: [], routing: {}, me: { email: OWN, owner: true, exec: false, canManage: true, canAdd: true } } : { ok: false, error: 'not in this test' });
const HJS = () => {
  window.__vis = e => { if (!e) return false; const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.display !== 'none' && !!e.offsetParent; };
  window.__btn = (re, root) => [...(root || document).querySelectorAll('button')].filter(__vis).find(b => new RegExp(re).test((b.innerText || '').trim()));
  window.__row = name => [...document.querySelectorAll('#root tr')].filter(__vis).find(tr => (tr.innerText || '').includes(name));
  window.__nav = () => [...document.querySelectorAll('nav button, aside button')].map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  window.__set = (el, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value'); d.set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__sleep = ms => new Promise(z => setTimeout(z, ms));
  window.__pmg = async () => { window._gcPayTemplatesOpen(); for (let i = 0; i < 40 && !document.getElementById('gc-roleadm'); i++) await __sleep(250); return !!document.getElementById('gc-roleadm'); };
  window.__emp = async name => {
    window._setView('admin'); await __sleep(1500);
    for (let i = 0; i < 10 && !__row(name); i++) { const bk = __btn('Back to Employees'); if (bk) bk.click(); else { const b = __btn('^.{0,4}Employees$') || __btn('Employees'); if (b) b.click(); } await __sleep(900); }
    return !!__row(name);
  };
};
const OPEN = [];
const errsOf = c => c.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));
async function open(email, who, mobile){
  const c = await H.computer(who, { build: BUILD, mobile: !!mobile, viewport: mobile ? undefined : { width: 1440, height: 900 }, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 6 && window._gcRoleAdm && window._gcPmgRender), null, 90000);
  await H.sleep(2500); await c.ev(HJS);
  return c;
}
const roles = () => H.cget('gc_roles') || {};
const userRec = email => (H.cget('users') || []).find(u => u && u.email === email) || {};
fs.mkdirSync(SHOTS, { recursive: true });
let RID = '';
try {
  console.log('A. an Admin');
  const A = await open(OWN, 'owner');
  ok('A0 the Admin opens ⚙ Admin → 👥 Team roles: 🧩 Roles is there (Create role, the order list)', await A.ev(async () => (await __pmg()) && !!document.querySelector('#gc-roleadm [data-rla-create]') && !!document.querySelector('#gc-roleadm [data-rla-order]') && document.querySelectorAll('#gc-roleadm .ra-ord').length === 11));
  /* ➕ Create role */
  const mk = await A.ev(async () => {
    const box = document.getElementById('gc-roleadm');
    __set(box.querySelector('[data-rla-f="name"]'), 'Field Coordinator');
    document.querySelector('#gc-roleadm [data-rla-a="create"]').click(); await __sleep(300);
    const noBase = (document.querySelector('#gc-roleadm [data-rla-msg]') || {}).textContent || '';
    __set(document.querySelector('#gc-roleadm [data-rla-f="base"]'), 'Project Manager');
    const pm = document.querySelector('#gc-roleadm [data-rla-f="pm"]'); pm.checked = true; pm.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('#gc-roleadm [data-rla-a="create"]').click();
    for (let i = 0; i < 40 && !(window._gcRoleAdm.state().roles.length); i++) await __sleep(250);
    return { noBase, st: window._gcRoleAdm.state(), msg: (document.querySelector('#gc-roleadm [data-rla-msg]') || {}).textContent || '', bases: [...document.querySelectorAll('#gc-roleadm [data-rla-f="base"] option')].map(o => o.value) };
  });
  ok('A1 "Works like" is required; Admin / Owner are not offered as a base', /Pick what the role works like/.test(mk.noBase) && mk.bases.indexOf('Admin') < 0 && mk.bases.indexOf('Owner') < 0 && mk.bases.indexOf('Project Manager') > 0, mk);
  const r0 = Object.values(roles().roles || {})[0] || {};
  RID = r0.id || '';
  ok('A1 ➕ Create role → saved in gc_kv gc_roles: "Field Coordinator", works like Project Manager, Can be PM on jobs', r0.name === 'Field Coordinator' && r0.base === 'Project Manager' && r0.canPm === true && r0.canEstimate === false && /^r_field_coordinator_/.test(RID) && !!r0.updatedAt && !!r0.rev, { r0, msg: mk.msg });
  const bad = await A.ev(async () => {
    __set(document.querySelector('#gc-roleadm [data-rla-f="name"]'), 'Office Admin'); __set(document.querySelector('#gc-roleadm [data-rla-f="base"]'), 'Office Manager');
    document.querySelector('#gc-roleadm [data-rla-a="create"]').click(); await __sleep(400);
    return { msg: (document.querySelector('#gc-roleadm [data-rla-msg]') || {}).textContent || '', n: window._gcRoleAdm.state().roles.length };
  });
  ok('A1 a name that says Admin is refused (admin powers never come through a role)', /never says Admin/.test(bad.msg) && bad.n === 1 && Object.keys(roles().roles || {}).length === 1, bad);
  await A.ev(() => { __set(document.querySelector('#gc-roleadm [data-rla-f="name"]'), ''); __set(document.querySelector('#gc-roleadm [data-rla-f="base"]'), ''); });
  /* assign it: ✏️ EDIT → Role */
  const ed = await A.ev(async rid => {
    if (!(await __emp('Fran Coord'))) return { err: 'no Employees' };
    const tr = __row('Fran Coord'); const b = tr && [...tr.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'EDIT'); if (!b) return { err: 'no EDIT' }; b.click(); await __sleep(900);
    const sel = document.querySelector('select[data-gc-role-sel]'); if (!sel) return { err: 'no role select' };
    const opts = [...sel.options].map(o => ({ v: o.value, t: o.text }));
    __set(sel, 'role:' + rid); await __sleep(400);
    const v = document.querySelector('select[data-gc-role-sel]').value;
    const save = __btn('^Save Changes$'); if (!save) return { err: 'no save', opts }; save.click(); await __sleep(1500);
    const me = window._crm.users.find(u => u.email === 'fcoord@grayco-cs.com');
    return { opts, v, role: me && me.role, roleId: me && me.roleId, cell: ((__row('Fran Coord') || {}).innerText || '') };
  }, RID);
  ok('A2 ✏️ EDIT → Role offers the created role right after its base ("Field Coordinator (works like Project Manager)")', !!ed.opts && ed.opts.findIndex(o => o.v === 'role:' + RID) === ed.opts.findIndex(o => o.v === 'Project Manager') + 1 && ed.opts.some(o => /Field Coordinator \(works like Project Manager\)/.test(o.t)), ed);
  ok('A2 assigning it keeps the base role on the record (role Project Manager) + roleId; the Employees list shows "Field Coordinator"', ed.v === 'role:' + RID && ed.role === 'Project Manager' && ed.roleId === RID && /Field Coordinator/.test(ed.cell), ed);
  await H.waitFor(A, e => { const u = (window._crm.users || []).find(x => x.email === e); return !!(u && u.roleId); }, FC, 5000);
  let cu = userRec(FC); for (let i = 0; i < 30 && !(cu && cu.roleId); i++) { await H.sleep(1000); cu = userRec(FC); }   /* the cloud write is debounced; slow under load */
  ok('A2 the people list in the cloud has it (role Project Manager, roleId)', cu.role === 'Project Manager' && cu.roleId === RID, cu);
  /* the gates in the page */
  const gt = await A.ev(rid => { const u = window._crm.users.find(x => x.email === 'fcoord@grayco-cs.com'); const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-5000px;top:0'; document.body.appendChild(box); window._gcPmgRender(box);
    const jpm = [...box.querySelectorAll('[data-pmg="jpm"] option')].map(o => o.textContent); box.remove(); window._gcPayTemplatesOpen();
    return { canPm: !!window._gcCanPMUser(u), canPmName: !!window._gcCanPM('Fran Coord'), owner: !!(window._gcIsOwnerUser && window._gcIsOwnerUser(u)), admins: (window._gcOwnerNames ? window._gcOwnerNames() : []), jpm, label: window._gcRoleLabel(u), holderPm: (window._gcRoleHolders && window._gcRoleHolders.holder('pm') || {}).name, est: (window._gcRoleAdm.flag(u, 'canEstimate')) }; }, RID);
  ok('A3 the PM checks take the person (PM pickers, the Job team PM list); the admin checks do not (not an owner / admin)', gt.canPm && gt.canPmName && gt.jpm.includes('Fran Coord') && !gt.owner && !gt.admins.includes('Fran Coord') && !gt.est, gt);
  /* Archive is blocked while assigned */
  await A.ev(async () => { await __pmg(); });
  const ar = await A.ev(async rid => { const b = document.querySelector('#gc-roleadm [data-rla-role="' + rid + '"] [data-rla-a="arch"]'); if (!b) return { err: 'no archive button' }; b.click(); await __sleep(500);
    const viaSave = await window._gcRoleAdm.save(d => { d.roles[rid].archived = true; return rid; });
    return { msg: (document.querySelector('#gc-roleadm [data-rla-msg]') || {}).textContent || '', viaSave }; }, RID);
  ok('A4 Archive is blocked while the role is assigned (the button says who; a direct save is refused too)', /can’t be archived: 1 person has it \(Fran Coord\)/.test(ar.msg) && !ar.viaSave.ok && /still has this role/.test(ar.viaSave.msg) && roles().roles[RID].archived !== true, ar);
  /* Rename */
  const rn = await A.ev(async rid => { document.querySelector('#gc-roleadm [data-rla-role="' + rid + '"] [data-rla-a="ren"]').click(); await __sleep(200);
    __set(document.querySelector('#gc-roleadm [data-rla-ren]'), 'Project Coordinator'); document.querySelector('#gc-roleadm [data-rla-a="renSave"]').click();
    for (let i = 0; i < 30 && !/Renamed/.test((document.querySelector('#gc-roleadm [data-rla-msg]') || {}).textContent || ''); i++) await __sleep(200);
    return { msg: (document.querySelector('#gc-roleadm [data-rla-msg]') || {}).textContent || '', label: window._gcRoleLabel(window._crm.users.find(x => x.email === 'fcoord@grayco-cs.com')) }; }, RID);
  ok('A5 Rename: the role is "Project Coordinator" everywhere (the person\'s label too)', /Renamed/.test(rn.msg) && rn.label === 'Project Coordinator' && roles().roles[RID].name === 'Project Coordinator', rn);
  /* ↑ / ↓ */
  const before = await A.ev(() => window._gcRoleAdm.state());
  const mv = await A.ev(async rid => {
    const ups = async () => { const b = document.querySelector('#gc-roleadm [data-rla-ol] [data-rla-a="up"][data-k="' + rid + '"]'); if (!b || b.disabled) return false; b.click(); for (let i = 0; i < 30 && window._gcRoleAdm.state().saving; i++) await __sleep(150); await __sleep(250); return true; };
    await ups(); await ups(); await ups();   /* #3 → #1 … three taps (the last does nothing at the top) */
    const dn = document.querySelector('#gc-roleadm [data-rla-ol] [data-rla-a="down"][data-k="Office Manager"]'); dn.click(); for (let i = 0; i < 30 && !window._gcRoleAdm.state().saving; i++) await __sleep(50); for (let i = 0; i < 40 && window._gcRoleAdm.state().saving; i++) await __sleep(150);
    return { st: window._gcRoleAdm.state(), rows: [...document.querySelectorAll('#gc-roleadm .ra-ord .nm b')].map(x => x.textContent) };
  }, RID);
  const ol = (roles().order || {}).list || [];
  ok('A6 the default order before any move: built-ins in today\'s order, the created role after its base', !before.ordered && before.order.slice(0, 3).join('|') === 'Admin|Project Manager|' + RID, before.order);
  ok('A6 ↑ / ↓ reorder: the created role is #1, Office Manager moved one down — saved in the cloud (gc_roles.order)', ol[0] === RID && ol.indexOf('Office Manager') === mv.st.order.indexOf('Office Manager') && ol.indexOf('Office Manager') > before.order.indexOf('Office Manager') && mv.rows[0] === 'Project Coordinator', { ol, rows: mv.rows });
  const emp = await A.ev(async () => {
    window._setView('dashboard'); await __sleep(800); await __emp('Pat Pm');   /* a fresh Employees render */
    const NAMES = ['Olive Owner', 'Pat Pm', 'Fran Coord', 'Sam Super', 'Ed Est', 'Oona Office'];
    return [...document.querySelectorAll('#root tbody tr')].filter(__vis).filter(tr => [...tr.querySelectorAll('button')].some(b => (b.innerText || '').trim() === 'EDIT'))
      .map(tr => NAMES.find(n => (tr.innerText || '').includes(n)) || '').filter(Boolean); });
  ok('A7 the Employees list sorts by the saved rank (the created role first, then Admin …)', emp[0] === 'Fran Coord' && emp[1] === 'Olive Owner' && emp.indexOf('Oona Office') > emp.indexOf('Sam Super'), emp);
  /* ➕ Add a person */
  const ap = await A.ev(async rid => { const box = document.createElement('div'); document.body.appendChild(box); window._gcPosTeam.render(box); await __sleep(800);
    const sel = box.querySelector('select[data-f="position"]'); const o = sel && [...sel.options].find(x => x.value === 'role:' + rid);
    __set(sel, 'role:' + rid); await __sleep(400); const pv = (box.querySelector('[data-preview]') || {}).innerText || '';
    box.remove(); return { has: !!o, text: o && o.text, preset: window._gcRoleAdm.presetFor('role:' + rid), pv: pv.slice(0, 160) }; }, RID);
  ok('A8 ➕ Add a person offers the created role; it is sent as its base\'s position (pm); the preview says works like Project Manager', ap.has && /Project Coordinator/.test(ap.text) && ap.preset === 'pm' && /Project Coordinator[\s\S]*Works like: Project Manager/.test(ap.pv), ap);
  /* screenshots: desktop (scale 2) */
  await A.ev(async () => { await __pmg(); document.getElementById('gc-roleadm').scrollIntoView({ block: 'start' }); window.scrollBy(0, -10); });
  { const p = A.page(); const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 2, mobile: false }); await H.sleep(600);
    await A.ev(() => { document.getElementById('gc-roleadm').scrollIntoView({ block: 'start' }); }); await H.sleep(400);
    await p.screenshot({ path: path.join(SHOTS, 'roleadmin_desktop.png') }); }
  ok('A9 no page errors (Admin)', errsOf(A).length === 0, errsOf(A).slice(0, 3));
  ok('A9 no pop-ups (alert / confirm / prompt) from 🧩 Roles', A.dialogs.length === 0, A.dialogs);

  console.log('B. a fresh computer — the order and the roles come from the cloud');
  const B = await open(OWN, 'owner2');
  await H.waitFor(B, () => window._gcRoleAdm.state().loaded, null, 15000);
  const bs = await B.ev(() => { const st = window._gcRoleAdm.state(); const L = window._gcRoleAdm.sortPeople(window._crm.users.slice()); return { st, first: L[0] && L[0].name, label: window._gcRoleLabel(window._crm.users.find(x => x.email === 'fcoord@grayco-cs.com')) }; });
  ok('B1 the reorder persisted: the new computer reads the same order and the role', bs.st.ordered && bs.st.order[0] === RID && bs.st.order.join() === ol.join() && bs.label === 'Project Coordinator' && bs.first === 'Fran Coord', bs);
  const hold = await B.ev(() => { const RH = window._gcRoleHolders; return (RH.holder('pm') || {}).name; });
  ok('B2 the role holder ("the PM") follows the rank: the Project Coordinator (works like PM, ranked first) before Pat Pm', hold === 'Fran Coord', hold);
  ok('B3 no page errors (fresh computer)', errsOf(B).length === 0, errsOf(B).slice(0, 3));

  console.log('C. the person with the created role');
  const C = await open(FC, 'coord');
  await H.waitFor(C, () => window._gcRoleAdm.state().loaded, null, 15000);
  const me = await C.ev(async () => { let adm = false; try { adm = !!window.__GC_AUTH__.isAdmin(); } catch (e) {} return { role: window._gcRP && window._gcRP.role(), admin: adm, nav: __nav(), raAdmin: window._gcRoleAdm.isAdmin() }; });
  ok('C1 they work as a Project Manager (the PM\'s screens) and are not an admin (no ⚙ Admin / Payroll tab)', me.role === 'Project Manager' && !me.admin && !me.raAdmin && !me.nav.some(t => /(^|\s)(Admin|Payroll|P&L|Accounting)$/i.test(t)), me);
  const n0 = JSON.stringify(roles());
  const cr = await C.ev(async () => { const r = await window._gcRoleAdm.save(d => { d.roles.r_sneaky = { id: 'r_sneaky', name: 'Sneaky', base: 'Project Manager' }; return 'r_sneaky'; });
    const box = document.createElement('div'); box.innerHTML = window._gcRoleAdmHtml(); document.body.appendChild(box); await new Promise(z => setTimeout(z, 300));
    const ro = !!box.querySelector('[data-rla-ro]'), dis = [...box.querySelectorAll('[data-rla-a="create"], [data-rla-a="up"], [data-rla-a="down"], [data-rla-a="arch"]')].every(b => b.disabled);
    box.remove(); return { r, ro, dis }; });
  await H.sleep(800);
  ok('C2 a non-admin can\'t create a role: the section is read-only, a save is refused, nothing is written', !cr.r.ok && /Only an Admin/.test(cr.r.msg) && cr.ro && cr.dis && JSON.stringify(roles()) === n0, cr);
  ok('C3 no page errors (the person)', errsOf(C).length === 0, errsOf(C).slice(0, 3));

  /* screenshot: phone (scale 2) */
  const P = await open(OWN, 'phone', true);
  await P.ev(async () => { await __pmg(); document.getElementById('gc-roleadm').scrollIntoView({ block: 'start' }); });
  await H.sleep(800);
  const fit = await P.ev(() => ({ sw: document.getElementById('gc-roleadm').scrollWidth, cw: document.getElementById('gc-roleadm').clientWidth, vw: window.innerWidth, btn: (() => { const b = document.querySelector('#gc-roleadm .ra-ord button'); const r = b.getBoundingClientRect(); return [r.width, r.height]; })() }));
  const ckv = await P.ev(() => [...document.querySelectorAll('#gc-roleadm .ck input')].every(i => { const r = i.getBoundingClientRect(), s = getComputedStyle(i); return r.width >= 16 && r.height >= 16 && s.opacity !== '0' && s.visibility !== 'hidden'; }));
  ok('P1b on a phone the Can estimate / Can be PM checkboxes are visible', ckv, ckv);
  await P.ev(() => { document.querySelectorAll('body > *').forEach(n => { const s = getComputedStyle(n); if ((s.position === 'fixed' || s.position === 'sticky') && !n.contains(document.getElementById('gc-roleadm'))) n.style.visibility = 'hidden'; }); });
  const ckRow = await P.ev(() => [...document.querySelectorAll('#gc-roleadm .ck input')].every(i => { const a = i.getBoundingClientRect(), b = i.parentElement.getBoundingClientRect(); return a.top - b.top < 8; }));
  ok('P1c on a phone each checkbox sits beside the top line of its label', ckRow, ckRow);
  /* the app scrolls an inner pane, so grow the phone screen to the section's height for one shot of the whole section */
  const vp = P.page().viewportSize(), hh = await P.ev(() => document.getElementById('gc-roleadm').getBoundingClientRect().height);
  await P.page().setViewportSize({ width: vp.width, height: Math.ceil(hh) + 400 }); await H.sleep(900);
  const box = await P.ev(() => { const el = document.getElementById('gc-roleadm'); el.scrollIntoView({ block: 'start' }); const r = el.getBoundingClientRect(); return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: Math.min(r.width, innerWidth), height: Math.min(r.height, innerHeight - Math.max(0, r.top)) }; });
  await P.page().screenshot({ path: path.join(SHOTS, 'roleadmin_phone.png'), clip: box });
  await P.page().setViewportSize(vp);
  ok('P1 on a phone: the section fits the width; ↑ / ↓ are thumb-size', fit.sw <= fit.cw + 1 && fit.btn[0] >= 40 && fit.btn[1] >= 36, fit);
} catch (e) { ok('the CRM run finished', false, String(e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
const pass = R.filter(Boolean).length;
console.log((pass === R.length ? '' : 'FAILED ') + 'ROLEADMIN ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
