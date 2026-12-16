// test_NIGHTSCHED.mjs <dir with index.html> — patch NIGHTSCHED on the real CRM in the offline harness (GC_HARNESS = harness_N.mjs).
// Made-up data, no network.
//   A. computer (Admin, 1440): the schedule list is on top, the 🧰 Schedule tools row below it (unchanged); no stray comment words
//      at the bottom of the page.
//   B. phone (PM, field view, 390): the same — the list first, the 🧰 Schedule tools row below it, the old buttons no longer above
//      it; 🏖 Who's out opens as a bottom sheet ON TOP (a tap lands in it) and ✕ closes it (desktop: Who's out + Drive times drawers); no sideways scroll; no stray comment words.
//   C. no page errors, no alert / confirm / prompt. Screenshots desktop 1440 + phone 390 (DSF 2).
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/night-sched/'   /* screenshots: the temp folder */;
process.env.NODE_PATH = process.env.NODE_PATH || '/opt/node-tools/node_modules';
const { chromium } = createRequire(process.env.NODE_PATH + '/')('playwright');
const _launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => { const b = await _launch(...a); const nc = b.newContext.bind(b); b.newContext = o => nc(Object.assign({}, o, { deviceScaleFactor: 2 })); return b; };
const { computer, sleep, waitFor, resetCloud, cset, signIn } = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };
const pad = n => String(n).padStart(2, '0'), ymd = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
const d = n => { const x = new Date(); x.setHours(12); x.setDate(x.getDate() + n); return ymd(x); };

resetCloud();
const ADMIN = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com';
cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Crew One', email: 'crew@grayco-cs.com', role: 'Field', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Roof Replacement', autoPO: 'A101', pm: 'Demo PM', status: 'Active' }, { id: 'P2', name: 'Sample Office Remodel', autoPO: 'B202', pm: 'Demo PM', status: 'Active' }]);
cset('schedule', [
  { id: 'S1', pid: 'P1', title: 'Tear-off', date: d(0), endDateSch: d(2), vendor: 'Demo Roofing', by: 'Demo Owner', scope: 'company', type: 'sub' },
  { id: 'S2', pid: 'P1', title: 'Site visit', date: d(1), time: '09:00', assignee: 'Demo PM', by: 'Demo PM', scope: 'company', type: 'work' },
  { id: 'S3', pid: 'P2', title: 'Framing', date: d(2), endDateSch: d(5), assignee: 'Crew One', by: 'Demo Owner', scope: 'company', type: 'work' },
  { id: 'S4', pid: 'P1', title: 'Site meet', date: d(0), time: '10:00', assignee: 'Demo Owner', by: 'Demo Owner', scope: 'company', type: 'work' }]);

const STRAY = /Made by on every approval card|opens every file shape fresh/;
const look = c => c.ev(() => {
  const top = el => el ? el.getBoundingClientRect().top + scrollY : null, vis = el => !!(el && el.getClientRects().length);
  const tbl = document.querySelector('#root main table'), row = document.getElementById('gc-st-row');
  const above = [...document.querySelectorAll('#gc-sp-bar, main [data-gcss-open]:not([data-st-k]), #gc-to-schedbar')].filter(vis).map(e => e.id || e.textContent.trim().slice(0, 30));
  return { field: document.documentElement.classList.contains('_fieldmode'), table: vis(tbl) ? top(tbl) : null, row: vis(row) ? top(row) : null,
    rowTxt: row ? row.innerText.replace(/\s+/g, ' ') : '', above, body: document.body.innerText.slice(-4000), wide: document.documentElement.scrollWidth - innerWidth };
});

/* the open drawer: its card is on top (a tap lands IN it, not on the backdrop) and ✕ Close is reachable */
const drawerState = (c, id) => c.ev(id => {
  const card = document.getElementById(id), hd = document.getElementById('gc-st-head');
  if (!card || !hd) return { open: false };
  const r = card.getBoundingClientRect(), hr = hd.getBoundingClientRect(), cb = hd.querySelector('button').getBoundingClientRect();
  const atCard = document.elementFromPoint(r.left + Math.min(60, r.width / 2), r.top + Math.min(40, r.height / 2)), atClose = document.elementFromPoint(cb.left + cb.width / 2, cb.top + cb.height / 2);
  const bd = document.getElementById('gc-st-bd');
  return { open: card.classList.contains('gc-st-open') && r.width > 100 && r.height > 60, head: hd.textContent, cardOnTop: !!(atCard && card.contains(atCard)), closeOnTop: !!(atClose && hd.contains(atClose)),
    dim: bd ? getComputedStyle(bd).backgroundColor : '', bdPage: !!(bd && bd.classList.contains('gc-pu-page')), wide: document.documentElement.scrollWidth - innerWidth };
}, id);
const clickClose = c => c.page().evaluate(() => { const b = document.querySelector('#gc-st-head button'); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }).then(([x, y]) => c.page().mouse.click(x, y));
async function toSched(c){
  await waitFor(c, () => typeof window._setView === 'function', null, 20000); await sleep(2500);
  await c.ev(() => window._setView('schedule'));
  await waitFor(c, () => !!document.getElementById('gc-st-row') && !!document.querySelector('#root main table'), null, 20000); await sleep(1200);
  for (const t of ['Close', 'Got it!', 'Later']) await c.ev(t => [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === t && b.getClientRects().length && !b.closest('#gc-st-head')).forEach(b => b.click()), t).catch(() => {});
  await sleep(800);
}

console.log('A. computer (Admin)');
const A = await computer('NIGHTSCHED-A', { build });
try {
  ok(await signIn(A, ADMIN, 20000), 'admin signed in');
  await toSched(A);
  const st = await look(A);
  ok(!st.field && st.table != null && st.row != null && st.row > st.table, 'desktop: the schedule list on top, 🧰 Schedule tools below it', st);
  ok(/Schedule tools/.test(st.rowTxt) && /Weather day/.test(st.rowTxt) && /Who’s out/.test(st.rowTxt), 'desktop: the tools row has its buttons', st.rowTxt);
  ok(!STRAY.test(st.body), 'desktop: no stray comment words at the bottom of the page');
  await A.page().screenshot({ path: SHOTS + 'nightsched_desktop_schedule.png', fullPage: true });
  for (const [k, id, nm] of [['out', 'gc-to-schedbar', 'Who’s out'], ['drive', 'gc-sp-drive', 'Drive times']]) {
    await A.ev(k => { const b = document.querySelector('#gc-st-row [data-st-k="' + k + '"]'); b && b.click(); }, k); await sleep(700);
    const dr = await drawerState(A, id);
    ok(dr.open && new RegExp(nm).test(dr.head) && dr.cardOnTop && dr.closeOnTop && /0\.45/.test(dr.dim), 'desktop: ' + nm + ' drawer opens ON TOP of the dim backdrop, ✕ Close reachable', dr);
    if (k === 'drive') await A.page().screenshot({ path: SHOTS + 'nightsched_desktop_drive_drawer.png' });
    await clickClose(A); await sleep(500);
    ok(await A.ev(() => !document.querySelector('.gc-st-open') && !document.getElementById('gc-st-bd')), 'desktop: ✕ Close closes ' + nm);
  }
  ok(A.errs.length === 0, 'desktop: no page errors', A.errs);
  ok(A.dialogs.length === 0, 'desktop: no alert / confirm / prompt', A.dialogs);
} catch (e) { ok(false, 'exception (desktop) ' + (e && e.stack || e)); } finally { await A.close(); }

console.log('B. phone (PM, field view)');
const B = await computer('NIGHTSCHED-B', { build, mobile: true });
try {
  ok(await signIn(B, PM, 20000), 'PM signed in on a phone');
  await toSched(B);
  let st = await look(B);
  ok(st.field, 'phone: the field view is on', st.field);
  ok(st.table != null && st.row != null && st.row > st.table, 'phone: the schedule list on top, 🧰 Schedule tools below it', { table: st.table, row: st.row });
  ok(st.above.length === 0, 'phone: Weather day / Drive times / Sub schedules / Who’s out no longer sit above the schedule', st.above);
  ok(/Weather day/.test(st.rowTxt) && /Drive times/.test(st.rowTxt) && /Sub schedules/.test(st.rowTxt) && /Who’s out/.test(st.rowTxt), 'phone: the row has Weather day, Drive times, Sub schedules, Who’s out', st.rowTxt);
  ok(st.wide <= 1, 'phone: no sideways scroll', st.wide);
  ok(!STRAY.test(st.body), 'phone: no stray comment words at the bottom of the page');
  await B.page().screenshot({ path: SHOTS + 'nightsched_phone_schedule.png' });
  await B.ev(() => { const r = document.getElementById('gc-st-row'); r.scrollIntoView({ block: 'center' }); });
  await sleep(300);
  await B.page().screenshot({ path: SHOTS + 'nightsched_phone_tools_row.png' });
  await B.ev(() => { const b = document.querySelector('#gc-st-row [data-st-k="out"]'); b && b.click(); }); await sleep(700);
  const dr = await drawerState(B, 'gc-to-schedbar');
  ok(dr.open && /Who’s out/.test(dr.head) && dr.cardOnTop && dr.closeOnTop && !dr.bdPage && dr.wide <= 1, 'phone: 🏖 Who’s out opens as a sheet on top (tap lands in it), ✕ Close reachable', dr);
  await B.page().screenshot({ path: SHOTS + 'nightsched_phone_whosout.png' });
  await clickClose(B); await sleep(500);
  ok(await B.ev(() => !document.querySelector('.gc-st-open') && !document.getElementById('gc-st-bd')), 'phone: ✕ closes the sheet');
  ok(B.errs.length === 0, 'phone: no page errors', B.errs);
  ok(B.dialogs.length === 0, 'phone: no alert / confirm / prompt', B.dialogs);
} catch (e) { ok(false, 'exception (phone) ' + (e && e.stack || e)); } finally { await B.close(); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
