// test_LEADPRIO.mjs <build-dir> — patch LEADPRIO (owner 12/14: "Auto default everyone on Leads to open up with priority 10, most important").
//   A. node: the patch re-run says "already patched"; the open state is ⭐ priority for every role.
//   B. the CRM (offline harness, made-up leads), owner on a desktop: Leads opens on List sorted priority 10 → 1, same priority by bid
//      due soonest then newest, no priority last, nothing hidden; a remembered channel filter does not narrow it; re-sorting by Due
//      works on the page and the next visit is back on priority; the Board columns are priority-first too.
//   C. an Estimator on a desktop (was: newest bid first) opens on priority too.
//   D. the owner on a phone (390 wide): the same order; screenshot.
// Usage: node tools/tests/test_LEADPRIO.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs; NODE_PATH with playwright)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/shots/';
fs.mkdirSync(SHOTS, { recursive: true });

console.log('A. node');
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lprio-')); const f = path.join(tmp, 'index.html'); fs.writeFileSync(f, T);
  const out = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_LEADPRIO.py'), f], { encoding: 'utf8' });
  ok('A1 re-run: "already patched", nothing changed', /already patched/.test(out) && fs.readFileSync(f, 'utf8') === T, out);
  fs.rmSync(tmp, { recursive: true, force: true });
}
ok('A2 the open state is priority-first for everyone (no estimator exception), no remembered channel', /lsort: 'prio', ldir: -1, imp: false, arch: false, ch: '' \};   \/\* patch LEADPRIO/.test(T) && !/lsort: amEstimator\(\)/.test(T));

const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const OWN = 'wjohnson@grayco-cs.com', EST = 'sbiffle@grayco-cs.com';
H.resetCloud();
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), ahead = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 16);
H.cset('users', [
  { id: 'u1', name: 'Wesley Johnson', email: OWN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }]);
const L = (id, name, prio, due, bornDays, extra) => Object.assign({ id, name, client: 'Sample Client ' + id, address: id + ' Demo St, Memphis TN', stage: 'New Lead', status: 'new', type: 'Commercial', bidRole: 'sub',
  pm: 'Demo Estimator', estimator: 'Demo Estimator', priority: prio, bidDue: due || '', createdAt: ago(bornDays), receivedAt: ago(bornDays), updatedAt: ago(bornDays) }, extra || {});
H.cset('leads', [
  L('LQ7', 'Sample H — no priority, due soonest', '', ahead(0.1), 4),
  L('LQ5', 'Sample E — priority 7', 7, ahead(1), 6),
  L('LQ1', 'Sample A — priority 10, due in 5 days', 10, ahead(5), 9),
  L('LQ6', 'Sample F — priority 3', 3, '', 2),
  L('LQ4', 'Sample D — priority 10, older', 10, '', 3),
  L('LQ8', 'Sample G — no priority, newest', '', '', 0.01),
  L('LQ2', 'Sample B — priority 10, due in 2 days', 10, ahead(2), 8),
  L('LQ3', 'Sample C — priority 10, newer', 10, '', 1)]);
const WANT = ['LQ2', 'LQ1', 'LQ3', 'LQ4', 'LQ5', 'LQ6', 'LQ7', 'LQ8'];
['projects', 'vendors', 'subs', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
H.onFn('bid-inbox', () => ({ ok: true, items: [] }));

const OPEN = [];
async function open(email, who, mobile){
  const c = await H.computer(who, { build: BUILD, mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.leads || []).length >= 8), null, 60000);
  await sleep(2500);
  return c;
}
/* leave Leads, then come back (a fresh visit) */
async function visit(c){
  return c.ev(async () => {
    window._setView('dashboard'); await new Promise(z => setTimeout(z, 1500));
    window._setView('leads');
    for (let i = 0; i < 40; i++) { await new Promise(z => setTimeout(z, 300)); if (document.querySelector('#gc-leads-hub tr.gcl-lr') && window._gcLeadsUI) break; }
    await new Promise(z => setTimeout(z, 800));
    const U = window._gcLeadsUI.ui();
    const dom = [...document.querySelectorAll('#gc-leads-hub tr.gcl-lr')].map(tr => tr.getAttribute('data-gcl-id') || (tr.querySelector('[data-gcl-id]') || {}).getAttribute && tr.querySelector('[data-gcl-id]').getAttribute('data-gcl-id')).filter(x => /^LQ/.test(x || ''));
    return { lsort: U.lsort, ldir: U.ldir, sort: U.sort, ch: U.ch, v: U.v, rows: window._gcLeadsUI.rows().filter(x => /^LQ/.test(x)), dom };
  });
}
const errsOf = c => c.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));

console.log('B. owner, desktop');
const A = await open(OWN, 'owner', false);
/* a remembered channel filter + an old remembered sort, as a past visit may have left */
const chan = await A.ev(email => { const k = (window._gcLeadChan.list || []).map(c => c[0]).find(x => x && x !== 'unknown') || 'website'; localStorage.setItem('gc_leads_ch:' + email, k); localStorage.setItem('gc_leads_ui_v2:' + email + ':all', JSON.stringify({ lsort: 'due', ldir: 1, sort: 'born' })); return k; }, OWN);
let r = await visit(A);
ok('B1 Leads opens on List, ⭐ Priority high → low (sort prio, descending)', r.v === 'list' && r.lsort === 'prio' && r.ldir === -1 && r.sort === 'prio', r);
ok('B2 order: priority 10 (due soonest, then newest), 7, 3, then no priority (due first, then newest) — all 8 shown', JSON.stringify(r.rows) === JSON.stringify(WANT), r.rows);
ok('B3 the rows on screen are in that order', JSON.stringify(r.dom.slice(0, 8)) === JSON.stringify(WANT), r.dom);
ok('B4 a remembered channel filter ("' + chan + '") does not narrow the list on open', r.ch === '' && r.rows.length === 8, r);
const hdr = await A.ev(async () => { const th = document.querySelector('#gc-leads-hub th[data-gcl-lsort="due"]'); th.click(); await new Promise(z => setTimeout(z, 900)); const U = window._gcLeadsUI.ui(); return { lsort: U.lsort, first: window._gcLeadsUI.rows().filter(x => /^LQ/.test(x))[0], pr: (document.querySelector('#gc-leads-hub th[data-gcl-lsort="prio"]') || {}).innerText }; });
ok('B5 Due header still re-sorts on the page (soonest due first)', hdr.lsort === 'due' && hdr.first === 'LQ7', hdr);
r = await visit(A);
ok('B6 the next visit opens on priority again', r.lsort === 'prio' && JSON.stringify(r.rows) === JSON.stringify(WANT), r);
const board = await A.ev(async () => { const b = document.querySelector('#gc-leads-hub [data-gcl-v="board"]'); if (!b) return { err: 'no board button' }; b.click(); await new Promise(z => setTimeout(z, 1200));
  const col = [...document.querySelectorAll('.gcl-col')].find(c => c.getAttribute('data-gcl-stage') === 'New Lead'); return { ids: col ? [...col.querySelectorAll('[data-gcl-id]')].map(x => x.getAttribute('data-gcl-id')).filter((x, i, a) => /^LQ/.test(x) && a.indexOf(x) === i) : [] }; });
ok('B7 Board: the New Lead column is priority-first too', JSON.stringify(board.ids) === JSON.stringify(WANT), board);
await A.ev(async () => { const b = document.querySelector('#gc-leads-hub [data-gcl-v="list"]'); if (b) b.click(); await new Promise(z => setTimeout(z, 800)); window.scrollTo(0, 0); });
await A.page().screenshot({ path: path.join(SHOTS, 'leadprio_desktop.png') });
ok('B8 no page errors, no dialogs', !errsOf(A).length && !(A.dialogs || []).length, errsOf(A));

console.log('C. estimator, desktop');
const E = await open(EST, 'estimator', false);
r = await visit(E);
const est = await E.ev(() => window._gcRP && window._gcRP.role && window._gcRP.role());
ok('C1 an Estimator (was newest-bid-first) opens on priority, in priority order', r.lsort === 'prio' && r.ldir === -1 && r.rows.length >= 2 && JSON.stringify(r.rows) === JSON.stringify(WANT.filter(x => r.rows.includes(x))), { est, r });

console.log('D. owner, phone');
const P = await open(OWN, 'phone', true);
r = await visit(P);
const WP = WANT.filter(x => r.rows.includes(x));   /* APPLEADS: on the phone an owner sees only priority 10 bid leads (by design) */
ok('D1 phone: Leads opens on priority, same order (the leads the phone shows)', r.lsort === 'prio' && r.rows.length >= 4 && JSON.stringify(r.rows) === JSON.stringify(WP) && JSON.stringify(r.dom.slice(0, WP.length)) === JSON.stringify(WP), r);
await P.ev(() => window.scrollTo(0, 0));
await P.page().screenshot({ path: path.join(SHOTS, 'leadprio_phone.png') });
ok('D2 no page errors on the phone', !errsOf(P).length, errsOf(P));

/* one combined picture: desktop + phone side by side */
try {
  const b = await H.computer('shot', { build: BUILD }); OPEN.push(b);
  const d64 = fs.readFileSync(path.join(SHOTS, 'leadprio_desktop.png')).toString('base64'), p64 = fs.readFileSync(path.join(SHOTS, 'leadprio_phone.png')).toString('base64');
  const pg = await b.ctx.newPage(); await pg.setViewportSize({ width: 1440 + 390 + 30, height: 900 });
  await pg.setContent('<body style="margin:0;background:#ddd;display:flex;gap:10px;padding:5px;align-items:flex-start"><img src="data:image/png;base64,' + d64 + '" style="width:1440px"><img src="data:image/png;base64,' + p64 + '" style="width:390px"></body>');
  await sleep(500); await pg.screenshot({ path: path.join(SHOTS, 'leadprio.png'), fullPage: true });
} catch (e) { console.log('  (combined screenshot skipped: ' + e.message + ')'); }

for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
