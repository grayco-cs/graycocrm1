// test_POSTEAM.mjs <build-dir> — patch POSTEAM in the browser (offline harness, Chromium; made-up people only; nothing leaves this
// computer). The server's rules are tested in test_POSTEAM_fn.mjs; here positions.js answers from a small fake built on the same
// shared rules (netlify/functions/_lib/positions-team.js).
//   1. an Owner: ⚙ Admin has 🧩 Team & positions with inline tabs; ➕ Add a person shows the form and a live preview (tabs, data,
//      approvals, texts, routing, quiet hours); picking Estimator changes the preview; an extra power shows in it; Add → positions.js
//      add-person with the position and the extra; the temporary password is shown once in place; the people-list record is added
//   2. 🧩 Positions → Edit Estimator: a checklist + the alert table; Save sends the new table; Custom… → a new position (works like PM)
//   3. 🔔 Alerts table and 🔀 Routing render; no sideways scroll at phone width; no pop-ups, no page errors
//   4. screenshots (deviceScaleFactor 2): Add a person + preview (phone and wide), the positions editor
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const SP0 = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, resetCloud, sleep } = H;
const T = require(BUILD + '/netlify/functions/_lib/positions-team.js');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

H.ACCOUNTS['owner.demo@grayco-cs.com'] = { id: 'u-ownd', name: 'Owner Demo', role: 'admin' };
const USERS = [
  { id: 'u-ownd', name: 'Owner Demo', email: 'owner.demo@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', active: true },
  { id: 'u-pmd', name: 'Sample PM', email: 'pm.sample@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u-est', name: 'Sample Estimator', email: 'est.sample@grayco-cs.com', role: 'Estimator', active: true }];
resetCloud();
cset('users', USERS);
cset('gc_automation_pause', { on: false });

/* the fake positions.js */
const CALLS = [], CFG = { edits: {}, custom: {} };
let PEOPLE = [{ email: 'owner.demo@grayco-cs.com', name: 'Owner Demo', title: 'Owner 1', position: 'owner', positionTitle: 'Owner', explicit: false, extras: { add: [], remove: [] } },
  { email: 'pm.sample@grayco-cs.com', name: 'Sample PM', title: 'Project Manager', position: 'pm', positionTitle: 'Project Manager', explicit: false, extras: { add: [], remove: [] } },
  { email: 'est.sample@grayco-cs.com', name: 'Sample Estimator', title: 'Estimator', position: 'estimator', positionTitle: 'Estimator', explicit: false, extras: { add: [], remove: [] } }];
function listOut(){
  const cnt = {}; PEOPLE.forEach(p => { cnt[p.position] = (cnt[p.position] || 0) + 1; });
  return { ok: true, ready: true, routing: { bid: 'seat', insurance: 'seat', roofing: 'seat' }, people: PEOPLE, picker: T.PICKER, kinds: T.ALERT_KINDS, levels: T.LEVELS,
    positions: T.list(CFG).map(p => Object.assign({}, p, { holders: cnt[p.id] || 0, version: 0, preview: T.preview(p) })),
    me: { email: 'owner.demo@grayco-cs.com', owner: true, exec: false, canManage: true, canAdd: true, office: false, positionId: 'owner', caps: T.effective({}, 'owner').caps } };
}
H.onFn('positions', async ({ body, query, method }) => {
  CALLS.push({ method, action: (body && body.action) || query.action, body });
  if (method === 'GET' && (query.action || 'list') === 'list') return listOut();
  if (method === 'GET' && query.action === 'history') return { ok: true, audit: [{ at: new Date().toISOString(), actor: 'owner.demo@grayco-cs.com', action: 'add-person', position_id: 'estimator', staff_email: 'new.est@grayco-cs.com' }] };
  const b = body || {};
  if (b.action === 'add-person') { const p = T.effective(CFG, b.position), L = T.legacyFor(p);
    PEOPLE.push({ email: b.email, name: b.name, title: b.title || p.title, position: p.id, positionTitle: p.title, explicit: true, extras: { add: (b.extras && b.extras.add) || [], remove: [] } });
    return { ok: true, email: b.email, created: true, tempPassword: 'Demo7TempPass9xY', position: { id: p.id, title: p.title, base: p.base }, legacy: L,
      person: { name: b.name, email: b.email, role: L.peopleRole, title: b.title || p.title, phone: b.cell, payType: b.pay, startDate: b.startDate, positionId: p.id } }; }
  if (b.action === 'save') { const P = T.effective(CFG, b.id); CFG.edits[b.id] = { title: b.title, caps_add: b.caps.filter(c => P.caps.indexOf(c) < 0), caps_remove: P.caps.filter(c => b.caps.indexOf(c) < 0), scope: b.scope, alerts: b.alerts }; return { ok: true, position: T.effective(CFG, b.id), synced: 1 }; }
  if (b.action === 'create') { const id = 'p_service_manager_ab12'; CFG.custom[id] = { title: b.title, base: b.base }; return { ok: true, position: T.effective(CFG, id) }; }
  if (b.action === 'assign') return { ok: true, position: T.effective(CFG, b.position), legacy: T.legacyFor(T.effective(CFG, b.position)) };
  return { ok: true };
});
H.onFn('exec-admin', async ({ query }) => query.action === 'me' ? { ok: true, tier: { owner: true }, executives: [] } : { ok: true, ready: true, owners: [], executives: [], grants: [] });
H.onFn('staff-admin', async ({ query }) => query.action === 'list' ? { staff: [] } : { email: 'owner.demo@grayco-cs.com', role: 'admin', profile: '' });
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
const ready = A => H.waitFor(A, () => !!(window._gcPosTeam && window._gcAdm && (window._gcAdmCustom || []).some(c => c.id === 'posteam')), null, 90000);
const mount = (A, w) => A.ev(w => { const old = document.getElementById('zz-pt-box'); if (old) old.remove(); const box = document.createElement('div'); box.id = 'zz-pt-box';
  box.style.cssText = 'position:fixed;left:0;top:0;width:' + w + 'px;height:100vh;overflow:auto;background:#fff;z-index:2147483600;padding:12px;box-sizing:border-box'; document.body.appendChild(box); window._gcAdmCustom.find(c => c.id === 'posteam').render(box); }, w);
const boxText = A => A.ev(() => (document.getElementById('zz-pt-box') || {}).innerText || '');
const wide = A => A.ev(() => { const b = document.getElementById('zz-pt-box'); return b ? b.scrollWidth > b.clientWidth + 2 : true; });

/* ── 1. an Owner on a phone-width box ── */
const O = await H.computer('owner.demo@grayco-cs.com', { build: BUILD, mobile: true });
await H.signIn(O, 'owner.demo@grayco-cs.com', 20000);
await ready(O); await sleep(1200);
ok('1a. ⚙ Admin has 🧩 Team & positions', (await O.ev(() => window._gcAdm.sections().map(s => s.id))).includes('posteam'));
await mount(O, 390);
await H.waitFor(O, () => !!document.querySelector('#zz-pt-box [data-preview]') && window._gcPosTeam.state().loaded, null, 15000);
let t = await boxText(O);
ok('1b. inline tabs + the Add form + a preview', /Add a person/.test(t) && /Positions/.test(t) && /Alerts table/.test(t) && /Routing/.test(t) && /What a Project Manager gets/.test(t) && /Tabs and pages/.test(t) && /Data they see/.test(t) && /What they approve/.test(t) && /Texts and alerts/.test(t) && /Quiet hours/.test(t), t.slice(0, 600));
ok('1c. the picker lists the owner\'s positions + Custom…', await O.ev(() => { const o = [...document.querySelectorAll('#zz-pt-box select[data-f="position"] option')].map(x => x.textContent); return ['Owner', 'Office Manager', 'Project Manager', 'Senior Project Manager', 'Field Superintendent / Lead', 'Estimator', 'Senior Estimator', 'Roofing Manager', 'Marketing Manager', 'Sales / Canvasser', 'Insurance Restoration Manager', 'Bookkeeper', 'Crew / hourly'].every(n => o.some(x => x.indexOf(n) === 0)) && o.some(x => /^Custom/.test(x)); }));
await O.ev(() => { const s = document.querySelector('#zz-pt-box select[data-f="position"]'); s.value = 'estimator'; s.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(200); t = await boxText(O);
ok('1d. Estimator picked → his preview (Estimate Builder, only his own bids, never to a PM, 6 PM quiet)', /What an Estimator gets/.test(t) && /Estimate Builder/.test(t) && /only their own/.test(t) && /never to a PM/.test(t) && /6 PM/.test(t), t.slice(0, 900));
await O.ev(() => { const d = document.querySelector('#zz-pt-box details'); if (d) d.open = true; const c = document.querySelector('#zz-pt-box input[data-x="money.margins"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(200);
ok('1e. an extra power (Owners) shows in the preview', /Extra powers for this person/.test(await boxText(O)) && /margin/i.test(await O.ev(() => document.querySelector('#zz-pt-box [data-preview]').innerText)));
await O.ev(() => { const set = (f, v) => { const i = document.querySelector('#zz-pt-box [data-f="' + f + '"]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
  set('name', 'New Estimator Demo'); set('email', 'new.est@grayco-cs.com'); set('cell', '(901) 555-0123'); set('start', '2026-12-15'); set('pay', 'hourly'); });
ok('1f. no sideways scroll at phone width', !(await wide(O)));
await O.page().screenshot({ path: SHOTS + '/posteam_add_phone.png', fullPage: false }).catch(() => {});
await O.ev(() => { const b = document.querySelector('#zz-pt-box [data-preview]'); if (b) b.scrollIntoView(); });
await O.page().screenshot({ path: SHOTS + '/posteam_preview_phone.png', fullPage: false }).catch(() => {});
await O.ev(() => document.querySelector('#zz-pt-box [data-a="add"]').click());
await H.waitFor(O, () => !!document.querySelector('#zz-pt-box [data-added]'), null, 10000);
const add = CALLS.filter(c => c.action === 'add-person').pop();
ok('1g. Add → add-person with the position, the extra, cell, start date', add && add.body.position === 'estimator' && add.body.name === 'New Estimator Demo' && add.body.email === 'new.est@grayco-cs.com' && add.body.extras.add.join() === 'money.margins' && add.body.startDate === '2026-12-15' && add.body.cell === '(901) 555-0123', add && add.body);
t = await boxText(O);
ok('1h. the temporary password is shown once, in place', /Demo7TempPass9xY/.test(t) && /choose their own password/.test(t));
ok('1i. the people-list record is added (role Estimator, position)', await H.waitFor(O, () => (window._crm.users || []).some(u => u.email === 'new.est@grayco-cs.com' && u.role === 'Estimator' && u.positionId === 'estimator' && u.phone === '(901) 555-0123'), null, 5000));

/* ── 2. positions ── */
await O.ev(() => document.querySelector('#zz-pt-box [data-a="tab"][data-t="positions"]').click()); await sleep(300);
await O.ev(() => document.querySelector('#zz-pt-box [data-a="edit"][data-id="estimator"]').click()); await sleep(300);
t = await boxText(O);
ok('2a. Edit Estimator: alert table + power checklist + scope, inline (no pop-up)', /Edit: Estimator/.test(t) && /Texts and alerts for everyone in this position/.test(t) && /Powers/.test(t) && await O.ev(() => document.querySelectorAll('#zz-pt-box [data-editor] input[data-cap]').length > 60));
await O.ev(() => { const s = document.querySelector('#zz-pt-box [data-editor] select[data-lv="bids"]'); s.value = 'text'; s.dispatchEvent(new Event('change', { bubbles: true })); });
ok('2b. no sideways scroll in the editor', !(await wide(O)));
await O.ev(() => document.querySelector('#zz-pt-box [data-a="save"]').click());
await H.waitFor(O, () => /✓ Saved/.test((document.getElementById('zz-pt-box') || {}).innerText || ''), null, 8000);
const sv = CALLS.filter(c => c.action === 'save').pop();
ok('2c. Save sends the new alert table for the whole position', sv && sv.body.id === 'estimator' && sv.body.alerts.bids.level === 'text' && Array.isArray(sv.body.caps), sv && sv.body && sv.body.alerts && sv.body.alerts.bids);
await O.ev(() => document.querySelector('#zz-pt-box [data-a="tab"][data-t="add"]').click()); await sleep(200);
await O.ev(() => document.querySelector('#zz-pt-box [data-a="again"]').click()); await sleep(200);
await O.ev(() => { const s = document.querySelector('#zz-pt-box select[data-f="position"]'); s.value = '__custom'; s.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(200);
await O.ev(() => { const i = document.querySelector('#zz-pt-box [data-np="title"]'); i.value = 'Service Manager'; i.dispatchEvent(new Event('input', { bubbles: true })); const b = document.querySelector('#zz-pt-box [data-np="base"]'); b.value = 'pm'; b.dispatchEvent(new Event('change', { bubbles: true })); });
await O.ev(() => document.querySelector('#zz-pt-box [data-a="create"]').click());
await sleep(800);
const cr = CALLS.filter(c => c.action === 'create').pop();
ok('2d. Custom… → a new position (works like PM), then picked', cr && cr.body.title === 'Service Manager' && cr.body.base === 'pm' && await O.ev(() => document.querySelector('#zz-pt-box select[data-f="position"]').value === 'p_service_manager_ab12'), cr && cr.body);

/* ── 3. alerts, routing, people, history ── */
for (const tab of ['alerts', 'routing', 'people', 'history']) {
  await O.ev(tb => document.querySelector('#zz-pt-box [data-a="tab"][data-t="' + tb + '"]').click(), tab); await sleep(400);
  ok('3. ' + tab + ' renders, no sideways scroll', (await boxText(O)).length > 80 && !(await wide(O)));
}
ok('3e. the alert table lists every position', /Roofing Manager/.test(await O.ev(() => { document.querySelector('#zz-pt-box [data-a="tab"][data-t="alerts"]').click(); return document.getElementById('zz-pt-box').innerText; })));
ok('3f. no pop-ups, no page errors', O.dialogs.length === 0 && errsOf(O).length === 0, { d: O.dialogs, e: errsOf(O) });
await O.close();

/* ── 4. wide screenshots ── */
const W = await H.computer('owner.demo@grayco-cs.com', { build: BUILD, mobile: true, viewport: { width: 1280, height: 1000 } });
await H.signIn(W, 'owner.demo@grayco-cs.com', 20000);
await ready(W); await sleep(1000);
await mount(W, 1280);
await H.waitFor(W, () => !!document.querySelector('#zz-pt-box [data-preview]') && window._gcPosTeam.state().loaded, null, 15000);
await W.ev(() => { const s = document.querySelector('#zz-pt-box select[data-f="position"]'); s.value = 'estimator'; s.dispatchEvent(new Event('change', { bubbles: true }));
  const set = (f, v) => { const i = document.querySelector('#zz-pt-box [data-f="' + f + '"]'); i.value = v; }; set('name', 'New Estimator Demo'); set('email', 'new.est@grayco-cs.com'); set('cell', '(901) 555-0123'); });
await sleep(300);
await W.page().screenshot({ path: SHOTS + '/posteam_add_wide.png' }).catch(() => {});
await W.ev(() => document.querySelector('#zz-pt-box [data-a="tab"][data-t="positions"]').click()); await sleep(300);
await W.ev(() => { document.querySelector('#zz-pt-box [data-a="edit"][data-id="estimator"]').click(); });
await sleep(300);
await W.ev(() => { const e = document.querySelector('#zz-pt-box [data-editor]'); if (e) e.scrollIntoView(); });
await W.page().screenshot({ path: SHOTS + '/posteam_editor_wide.png' }).catch(() => {});
await W.ev(() => document.querySelector('#zz-pt-box [data-a="tab"][data-t="alerts"]').click()); await sleep(300);
await W.page().screenshot({ path: SHOTS + '/posteam_alerts_wide.png' }).catch(() => {});
ok('4. wide: no pop-ups, no page errors', W.dialogs.length === 0 && errsOf(W).length === 0, { d: W.dialogs, e: errsOf(W) });
await W.close();

const failed = R.filter(x => !x).length;
console.log((failed ? 'FAILED ' : 'OK ') + (R.length - failed) + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
