// test_ROWFIX.mjs <build-dir> [shot-dir] — patch ROWFIX: every Projects row, its decorations and its click resolve by the job's own id.
// Offline harness (GC_HARNESS = harness_N.mjs), made-up jobs only. An Owner on the desktop:
//   A. patch_ROWFIX.py is idempotent; rowfix.js has no timers / dialogs.
//   B. Projects: each row carries data-pid; its PO, name, client + phone are that job's own; 💬 / 📸 / 🗑 name the row's job —
//      also for two jobs sharing PO M405 and two jobs sharing a name; a job id listed twice is drawn once.
//   C. sort (PO ▲ / ▼, Project), filter (status) and search (text) re-draw the list (React reuses the rows): still all consistent.
//   D. a decoration left naming another job (the old bug) is taken off by the self-check and put back for the row; a click on one
//      that still names another job opens the row's job; clicking a job name opens exactly that job (by id).
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. the files');
{ const tmp = path.join(process.env.TMPDIR || '/dev/shm', 'rowfix_' + process.pid + '.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), tmp);
  const rerun = execFileSync('python3', [path.join(BUILD, 'tools/patch_ROWFIX.py'), tmp]).toString(); fs.unlinkSync(tmp);
  ok(/already patched/.test(rerun), 'patch_ROWFIX.py again: "already patched"', rerun); }
const RF = fs.readFileSync(path.join(BUILD, 'rowfix.js'), 'utf8');
ok(!/setInterval\(|\balert\(|\bconfirm\(|\bprompt\(|fetch\(/.test(RF), 'rowfix.js: no timers, dialogs or network');
const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok(HTML.includes('"data-pid":jt.id/* patch ROWFIX */') && HTML.includes('<script src="rowfix.js"></script>'), 'the row carries data-pid; rowfix.js is loaded');

const H = await import(pathToFileURL(HARNESS).href);
const { sleep } = H;
const OWNER = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');
H.resetCloud();
H.cset('users', [{ id: H.ACCOUNTS[OWNER].id, name: H.ACCOUNTS[OWNER].name, email: OWNER, role: 'Admin', payType: 'owner', active: true },
  { id: 'u-pmx', name: 'Sample PM', email: 'pmx@example.test', role: 'Project Manager', active: true }]);
const J = (id, po, name, client, status, extra) => Object.assign({ id, autoPO: po, name, client, clientPhone: '555-01' + String(id.length + po.length).padStart(2, '0'), address: '1 Demo St, Sample City', pm: 'Sample PM', type: 'Commercial', status, contract: 0, pct: 0, startDate: '2026-0' + (1 + (id.charCodeAt(id.length - 1) % 8)) + '-10', created: '2026-01-05' }, extra || {});
const JOBS = [
  J('P-A', 'M405', 'Auditorium HVAC Replacement', 'Sample School District', 'estimating'),
  J('P-B', 'M405', 'Sheriff Office Remodel Demo', 'Sample County Office', 'active'),            /* the same PO as P-A */
  J('P-C', 'C210', 'Demo Roof Repair', 'Sample Client C', 'active'),
  J('P-D', 'C211', 'Demo Roof Repair', 'Sample Client D', 'bidding'),                          /* the same name as P-C */
  J('P-E', 'E300', 'Dup Copy One', 'Sample Client E', 'active'),
  J('P-E', 'E300', 'Dup Copy Two', 'Sample Client E2', 'active'),                              /* the same id twice */
  J('P-F', 'F410', 'Sample Gym Floor', 'Sample Client F', 'completed', { pct: 100 }),
  J('P-G', 'G520', 'Sample Lobby Paint', 'Sample Client G', 'estimating'),
  J('P-H', 'H630', 'Sample Parking Lot', 'Sample Client H', 'active'),
  J('P-I', 'A105', 'Sample Classroom Tile', 'Sample Client I', 'bidding')];
H.cset('projects', JOBS);
['leads', 'invoices', 'invs', 'estimates', 'schedule', 'customers', 'expenses', 'changeOrders', 'cos'].forEach(k => H.cset(k, []));

const W = [];
/* every row on screen against its own job record */
const audit = c => c.ev(() => {
  const by = {}; (window._crm.projects || []).forEach(p => { if (p && p.id && !by[p.id]) by[p.id] = p; });
  const rows = [...document.querySelectorAll('#root table[data-gcx-projects] > tbody > tr')].filter(r => r.cells.length > 5);
  const bad = [], ids = [];
  rows.forEach(tr => {
    const id = tr.getAttribute('data-pid'); ids.push(id); const p = by[id];
    if (!p) { bad.push({ id, why: 'no job' }); return; }
    const po = (tr.cells[0].querySelector('span') || {}).textContent || '';
    const nm = ((tr.cells[1].querySelector('b') || {}).textContent || '').trim();
    const cl = ((tr.cells[2].firstElementChild || {}).textContent || '').trim();
    const ph = tr.cells[2].textContent.indexOf(p.clientPhone) >= 0;
    if (po.trim() !== (p.autoPO || '—')) bad.push({ id, why: 'po', po });
    if (nm !== p.name) bad.push({ id, why: 'name', nm });
    if (cl !== p.client || !ph) bad.push({ id, why: 'client/phone', cl });
    tr.querySelectorAll('.__gcListMsgBtn').forEach(b => { if (b.getAttribute('data-pid') !== id) bad.push({ id, why: '💬', v: b.getAttribute('data-pid') }); });
    tr.querySelectorAll('.gcu-rowcam').forEach(b => { if (b.getAttribute('data-gcu-open') !== id) bad.push({ id, why: '📸', v: b.getAttribute('data-gcu-open') }); });
    tr.querySelectorAll('.gcx-bin2').forEach(b => { if (b.getAttribute('data-id') !== id) bad.push({ id, why: '🗑', v: b.getAttribute('data-id') }); });
  });
  const shown = rows.filter(tr => tr.getClientRects().length);   /* a folded "Finished" row is hidden: its 💬 comes when it is shown */
  const deco = shown.filter(tr => tr.querySelector('.__gcListMsgBtn') && tr.querySelector('.gcx-bin2') && tr.querySelector('.gcu-rowcam')).length;
  return { n: rows.length, shown: shown.length, ids, uniq: new Set(ids).size === ids.length, bad, deco, po: rows.map(tr => tr.cells[0].querySelector('span').textContent) };
});
const settle = async (c, n) => H.waitFor(c, k => { const rows = [...document.querySelectorAll('#root table[data-gcx-projects] > tbody > tr[data-pid]')];
  return rows.length === k && rows.filter(tr => tr.getClientRects().length).every(tr => tr.querySelector('.__gcListMsgBtn') && tr.querySelector('.gcx-bin2') && tr.querySelector('.gcu-rowcam')); }, n, 15000);
const sortBy = (c, label) => c.ev(l => { const th = [...document.querySelectorAll('#root table[data-gcx-projects] thead th')].find(t => t.textContent.replace(/[▲▼\s]/g, '') === l); th.click(); }, label);
const filterTo = (c, src) => c.ev(s => { window.__rfFilter = s ? new Function('p', s) : null; if (!window.__rfCo0) { window.__rfCo0 = window._gcCoJobs || (x => x); window._gcCoJobs = l => { const r = window.__rfCo0(l); return window.__rfFilter ? r.filter(window.__rfFilter) : r; }; } }, src);

try {
  console.log('B. Projects (an Owner, desktop)');
  const O = await H.computer('OWNER', { build: BUILD }); W.push(O);
  await H.signIn(O, OWNER, 9000);
  await H.waitFor(O, () => (window._crm && window._crm.projects || []).length >= 10 && window._gcRowFix ? 1 : 0, null, 60000);
  await O.ev(() => window._setView('projects'));
  await H.waitFor(O, () => !!document.querySelector('#root table[data-gcx-projects] tbody tr[data-pid]'), null, 30000);
  await O.ev(() => { try { localStorage.setItem('grayco_view', 'projects'); } catch (e) {} });
  await settle(O, 10);
  let a = await audit(O);
  ok(a.n === 10 && a.uniq, '10 rows, each its own job id (the CRM gives the second P-E copy its own id on load; the list draws one row per id)', a.ids);
  ok(!a.bad.length, 'every row: PO, name, client + phone from its own job; 💬 / 📸 / 🗑 name the row\'s job', a.bad);
  if (a.deco !== a.shown) { await settle(O, 10); a = await audit(O); }
  ok(a.deco === a.shown && a.shown >= 9, 'every row on screen has its 💬, 📸 and 🗑', [a.deco, a.shown]);
  const m405 = await O.ev(() => [...document.querySelectorAll('#root tbody tr[data-pid]')].filter(tr => /M405/.test(tr.cells[0].textContent)).map(tr => ({ id: tr.getAttribute('data-pid'), msg: tr.querySelector('.__gcListMsgBtn').getAttribute('data-pid'), cam: tr.querySelector('.gcu-rowcam').getAttribute('data-gcu-open') })));
  ok(m405.length === 2 && m405.every(x => x.msg === x.id && x.cam === x.id) && m405[0].id !== m405[1].id, 'two jobs on PO M405: each row\'s 💬 and 📸 open its own job', m405);
  if (SHOTS) { try { const cdp = await O.page().context().newCDPSession(O.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); await sleep(800); await O.page().screenshot({ path: path.join(SHOTS, 'rowfix_desktop_1440.png') }); await cdp.send('Emulation.clearDeviceMetricsOverride'); } catch (e) {} }

  console.log('C. sort, filter, search (React re-uses the rows)');
  for (const [lab, why] of [['PO#', 'PO ▲'], ['PO#', 'PO ▼'], ['Project', 'Project ▲'], ['Client', 'Client ▲']]) {
    const before = (await audit(O)).ids.join(',');
    await sortBy(O, lab); await sleep(400); await settle(O, 10); await sleep(600);
    a = await audit(O);
    ok(!a.bad.length && a.uniq && a.n === 10 && (lab !== 'PO#' || a.ids.join(',') !== before || why === 'PO ▲'), 'sorted ' + why + ': every row still its own job', { bad: a.bad, po: a.po });
  }
  await filterTo(O, 'return /estimating|active/.test(p.status)'); await sortBy(O, 'Project'); await sleep(400); await settle(O, 7); await sleep(600);
  a = await audit(O);
  ok(a.n === 7 && !a.bad.length && a.uniq, 'filtered to estimating / active (7 rows): every row its own job', a);
  await filterTo(O, 'return /m405|roof/i.test(p.autoPO + " " + p.name)'); await sortBy(O, 'Project'); await sleep(400); await settle(O, 4); await sleep(600);
  a = await audit(O);
  ok(a.n === 4 && !a.bad.length && a.uniq, 'searched "M405 / roof" (4 rows: both M405 jobs, both "Demo Roof Repair"): every row its own job', a);
  await filterTo(O, ''); await sortBy(O, 'PO#'); await sleep(400); await settle(O, 10); await sleep(600);
  a = await audit(O);
  ok(a.n === 10 && !a.bad.length, 'search cleared (10 rows): every row its own job', a.bad);

  console.log('D. the self-check, the click guard, the name click');
  const sc = await O.ev(async () => {
    const rows = [...document.querySelectorAll('#root tbody tr[data-pid]')]; const r0 = rows[0], r1 = rows[1];
    const id0 = r0.getAttribute('data-pid'), id1 = r1.getAttribute('data-pid');
    const logs = []; const ow = console.warn; console.warn = function(){ logs.push([].join.call(arguments, ' ')); return ow.apply(console, arguments); };
    r0.querySelector('.__gcListMsgBtn').setAttribute('data-pid', id1);   /* the old bug: a button kept from another job */
    r0.querySelector('.gcu-rowcam').setAttribute('data-gcu-open', id1);
    const isGone = () => !r0.querySelector('.__gcListMsgBtn[data-pid="' + id1 + '"]') && !r0.querySelector('.gcu-rowcam[data-gcu-open="' + id1 + '"]');
    const t0 = Date.now(); while (!isGone() && Date.now() - t0 < 6000) await new Promise(r => requestAnimationFrame(r));   /* the page's observer governor batches watchers (~0.4 s) */
    const gone = isGone();
    console.warn = ow;
    return { id0, id1, gone, logged: logs.filter(l => /ROWFIX/.test(l)).length, st: window._gcRowFix.state() };
  });
  ok(sc.gone && sc.logged >= 1 && sc.st.fixed >= 2, 'a 💬 / 📸 naming another job is re-pointed at the row\'s job on the next paint and logged once', sc);
  await settle(O, 10); await sleep(600);
  a = await audit(O);
  ok(!a.bad.length && a.deco === a.shown, '…every row on screen keeps its decorations, all naming the row\'s job', [a.bad, a.deco, a.shown]);
  const cg = await O.ev(() => {
    const tr = document.querySelectorAll('#root tbody tr[data-pid]')[2], id = tr.getAttribute('data-pid'), other = document.querySelectorAll('#root tbody tr[data-pid]')[3].getAttribute('data-pid');
    const got = []; const o = window._gcOpenJobMessages; window._gcOpenJobMessages = pid => got.push(pid);
    const b = tr.querySelector('.__gcListMsgBtn'); b.setAttribute('data-pid', other); b.click();   /* same task: before the self-check */
    window._gcOpenJobMessages = o; return { id, other, got };
  });
  ok(cg.got.length === 1 && cg.got[0] === cg.id, 'a click on a 💬 still naming another job opens the row\'s job', cg);
  for (const id of ['P-B', 'P-D', 'P-A']) {
    await O.ev(i => { document.querySelector('#root tbody tr[data-pid="' + i + '"] td:nth-child(2) > b').click(); }, id);
    const op = await H.waitFor(O, i => { const o = window._gcOpenProject; return o && o.id ? o.id : null; }, id, 8000);
    const nm = await O.ev(() => (document.querySelector('main h1, main h2') || {}).textContent || '');
    const want = JOBS.find(j => j.id === id).name;
    ok(op === id && nm.indexOf(want) >= 0, 'clicking "' + want + '" opens job ' + id, { op, nm });
    await O.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^\s*←\s*All Projects\s*$/.test(x.textContent)); if (b) b.click(); });
    await H.waitFor(O, () => !(window._gcOpenProject && window._gcOpenProject.id) && !!document.querySelector('#root tbody tr[data-pid]'), null, 8000); await sleep(400);
  }
  await settle(O, 10); await sleep(600);
  a = await audit(O);
  ok(!a.bad.length, 'back on the list: every row its own job', a.bad);
  const errs = O.errs.filter(e => !/ResizeObserver|Script error/i.test(e));
  ok(!errs.length && !O.dialogs.length, 'no page errors, no pop-ups', { errs, d: O.dialogs });
  if (SHOTS) {
    await O.page().setViewportSize({ width: 390, height: 844 });
    try { const cdp = await O.page().context().newCDPSession(O.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); } catch (e) {}
    await sleep(1500); await O.page().screenshot({ path: path.join(SHOTS, 'rowfix_phone_390.png') });
  }
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { for (const c of W) await c.b.close().catch(() => {}); }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
