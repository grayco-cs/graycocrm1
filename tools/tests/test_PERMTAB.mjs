// test_PERMTAB.mjs <build-dir> — PERMTAB (owner 11/19) + PERMTAB2 (owner 12/1: "the permitted jobs tab needs to be in the leads tab in
// those buttons"). Offline harness, made-up permits / people.
//   1. admin, desk: the Leads toolbar row has ONE "🏗 Permitted jobs" button (no separate "Permits"), same height / row as its neighbours;
//      it shows patch PERMITS' screen under the Leads header (permits, filters); ➕ Lead still works; hub redraws / a chip click keep the
//      button; List switches back; no "Permitted jobs" in the left menu or the app's tab list, not pinnable; old links
//      (window._setView('permitjobs')) open Leads → 🏗 Permitted jobs; a saved "permitjobs" + reload gives a real page, and the next Leads
//      visit opens on the list;
//   2. the office on a phone: the button, the screen fits; 3. an estimator (had the tab): the button, no menu item;
//   4. a PM: no button, no menu item, an old link gives the Leads list (never a blank page);
//   5. the marketing role (had a menu item the app never opened for him, no Leads screen): no menu item, an old link opens no permits;
//   no page errors anywhere.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, onFn, ACCOUNTS } = H;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const build = process.argv[2];
if (!build) { console.error('usage: node test_PERMTAB.mjs <dir with index.html>'); process.exit(2); }
ACCOUNTS['mm@grayco-cs.com'] = { id: 'u-mm', name: 'Demo Marketer', role: 'staff' };
const ITEMS = () => [
  { key: 'nash:demo1', src: 'nashville', number: 'T2026-0001', type: 'Building Residential - Rehab', subtype: 'Roof', address: '101 Demo St', city: 'Nashville', zip: '37201', value: 85000, contractor: 'Demo Builders LLC', contractorPhone: '6155550100', issued: '2026-11-17', state: 'new', hint: 'construction', reasons: ['roof'], cos: ['construction'] },
  { key: 'nash:demo2', src: 'nashville', number: 'T2026-0002', type: 'Building Commercial - Alteration', address: '202 Sample Ave', city: 'Nashville', zip: '37203', value: 410000, contractor: 'Sample Contracting Inc', issued: '2026-11-16', state: 'new', hint: 'construction', reasons: ['interior'], cos: ['construction'] }];
const CALLS = [];
onFn('permit-watch', ({ body }) => {
  CALLS.push(body);
  if (body && body.action === 'list') return { ok: true, items: ITEMS(), total: 2, counts: { new: 2, lead: 0, dismissed: 0, filtered: 0 }, status: { nashville: { at: new Date().toISOString(), kept: 2 } }, settings: { nashville: { on: true }, shovels: { on: false } }, active: { nashville: true, shovels: false }, shovelsConfigured: false, admin: true };
  if (body && body.action === 'set-state') return { ok: true, item: Object.assign({}, ITEMS().find(x => x.key === body.id) || {}, { state: body.state, leadId: body.leadId || '' }) };
  return { ok: true };
});
function seed(){
  resetCloud(); const at = new Date().toISOString();
  cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
    { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true },
    { id: 'u-mm', name: 'Demo Marketer', email: 'mm@grayco-cs.com', role: 'Marketing Manager', active: true },
    { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
  cset('leads', [{ id: 'L1', name: 'Demo lead', stage: 'New Lead', createdAt: at, updatedAt: at }]);
}
const tabBtn = () => [...document.querySelectorAll('#gc-leads-hub .gclu-views [data-gcl-v]')].map(b => b.getAttribute('data-gcl-v') + '=' + b.textContent.trim());
const menuPJ = () => [...document.querySelectorAll('aside button, nav button, aside a, nav a, [role=menu] button')].filter(b => /Permitted jobs/.test(b.textContent || '')).map(b => b.textContent.trim());
const pjShown = () => { const w = document.getElementById('gcl-pj-wrap'), hub = document.getElementById('gc-leads-hub'), b = hub && hub.querySelector('[data-gcl-v="permits"]');
  return { view: localStorage.getItem('grayco_view'), vis: !!(w && w.getClientRects().length), after: !!(w && w.previousElementSibling === hub), rows: w ? w.querySelectorAll('tr[data-k]').length : 0, on: !!(b && b.classList.contains('on')) }; };
async function boot(who, mail, opt){
  const A = await computer(who, Object.assign({ build }, opt || {}));
  ok(who + ': signs in', await signIn(A, mail, 20000));
  for (let i = 0; i < 30; i++) { await sleep(1000); try { if (await A.ev(() => typeof window._setView === 'function' && !!window._gcPermTab && !!document.querySelector('aside button, nav button'))) break; } catch (e) {} }
  await sleep(4000);
  return A;
}
const OPEN = [];
try {
  /* ── 1. admin, desk ── */
  seed();
  const A = await boot('Admin', 'wjohnson@grayco-cs.com'); OPEN.push(A);
  ok('admin: no "Permitted jobs" in the left menu', (await A.ev(menuPJ)).length === 0, await A.ev(menuPJ));
  ok('admin: the app\'s tab list (RP.menu) has no permitjobs', await A.ev(() => { try { const r = window._gcRP.menu([{ id: 'permitjobs', l: 'Permitted jobs', ic: '🏗️' }, { id: 'leads', l: 'Leads' }], null); return !(r || []).some(g => g && g.id === 'permitjobs'); } catch (e) { return 'err ' + e.message; } }));
  ok('admin: Permitted jobs is not pinnable as a tab any more', await A.ev(() => !window._gcNavPins || !window._gcNavPins.allowed || !window._gcNavPins.allowed('permitjobs')));
  await A.ev(() => window._setView('leads')); await sleep(3000);
  const v = await A.ev(tabBtn);
  ok('the toolbar row has ONE "🏗 Permitted jobs" button (no separate "Permits")', v.filter(x => /Permit/.test(x)).length === 1 && v.includes('permits=🏗 Permitted jobs') && v.indexOf('permits=🏗 Permitted jobs') > v.indexOf('list=📋 List'), v);
  const hts = await A.ev(() => [...document.querySelectorAll('#gc-leads-hub .gclu-views [data-gcl-v]')].map(b => ({ v: b.getAttribute('data-gcl-v'), h: Math.round(b.getBoundingClientRect().height), top: Math.round(b.getBoundingClientRect().top), cls: b.className })));
  const pjb = hts.find(x => x.v === 'permits'), lb = hts.find(x => x.v === 'list');
  ok('Permitted jobs is in the 🔎 Find work menu, not one more button on the row (PAGEMORE, owner 12/22)', pjb && lb && pjb.h === 0 && lb.h > 0, hts);
  await A.page().locator('[data-pgm=find]').click(); await sleep(400);
  await A.page().locator('#gc-jobmore button', { hasText: 'Permitted jobs' }).click();
  await waitFor(A, () => document.querySelectorAll('#gcl-pj-wrap #gc-pj tr[data-k]').length >= 2, null, 15000);
  const st = await A.ev(pjShown);
  ok('it opens the Permitted jobs screen in Leads (under the header, the button lit)', st.vis && st.after && st.rows === 2 && st.on && st.view === 'leads', st);
  const txt = await A.ev(() => { const w = document.getElementById('gcl-pj-wrap'); return { t: w.textContent, filt: w.querySelectorAll('select, input').length }; });
  ok('the screen is unchanged: permits (address, type, value, contractor) and its filters', /101 Demo St/.test(txt.t) && /Building Residential - Rehab/.test(txt.t) && /\$85,000|\$85k/.test(txt.t) && /Demo Builders LLC/.test(txt.t) && txt.filt >= 2, txt);
  await A.ev(() => document.querySelector('#gcl-pj-wrap [data-pj-a="lead"][data-k="nash:demo1"]').click());
  await waitFor(A, () => (window._crm.leads || []).some(l => l.permitKey === 'nash:demo1'), null, 10000);
  ok('➕ Lead still makes the CRM lead (and tells the server)', await A.ev(() => (window._crm.leads || []).some(l => l.permitKey === 'nash:demo1' && /^LPMT_/.test(l.id))) && CALLS.some(c => c.action === 'set-state' && c.id === 'nash:demo1' && c.state === 'lead'), CALLS);
  for (let i = 0; i < 3; i++) { await A.ev(() => { try { window._gcLeadsHub.redraw(); } catch (e) {} }); await sleep(500); }
  const st2 = await A.ev(pjShown), v2 = await A.ev(tabBtn);
  ok('after hub redraws: the button and the screen stay', st2.vis && st2.on && v2.includes('permits=🏗 Permitted jobs'), { st2, v2 });
  await A.ev(() => document.querySelector('#gc-leads-hub [data-gcl-v="list"]').click()); await sleep(1500);
  const chip = await A.ev(() => { const c = document.querySelector('#gc-leads-hub [data-gclu-chip]'); if (c) c.click(); return c ? c.getAttribute('data-gclu-chip') : null; }); await sleep(1500);
  const st3 = await A.ev(pjShown), v3 = await A.ev(tabBtn);
  ok('List switches back (screen hidden); after a chip click the button is still there', chip && !st3.vis && v3.includes('permits=🏗 Permitted jobs'), { chip, st3, v3 });
  await A.ev(() => document.querySelector('#gc-leads-hub [data-gcl-v="permits"]').click()); await sleep(1500);
  ok('and the button opens it again', (await A.ev(pjShown)).vis);
  await A.ev(() => window._setView('dashboard')); await sleep(1500);
  await A.ev(() => window._setView('permitjobs')); await sleep(3000);
  const ol = await A.ev(pjShown);
  ok('old link window._setView("permitjobs") → Leads → 🏗 Permitted jobs', ol.view === 'leads' && ol.vis && ol.on, ol);
  await A.ev(() => window._setView('dashboard')); await sleep(1000);
  await A.ev(() => localStorage.setItem('grayco_view', 'permitjobs'));
  await A.page().reload(); await sleep(12000);
  const rl = await A.ev(() => ({ view: localStorage.getItem('grayco_view'), txt: (document.querySelector('main') || document.body).innerText.trim().length }));
  ok('a saved screen "permitjobs" + reload: a real page (the app starts on its Dashboard), not a blank one', rl.view !== 'permitjobs' && rl.txt > 200, rl);
  await A.ev(() => window._setView('leads')); await sleep(3000);
  const rl2 = await A.ev(pjShown);
  ok('and a later visit to Leads opens on the list (no stale jump to Permitted jobs)', rl2.view === 'leads' && !rl2.vis && !rl2.on, rl2);
  ok('admin: no "Permitted jobs" in the left menu after the reload either', (await A.ev(menuPJ)).length === 0, await A.ev(menuPJ));
  ok('no page errors (admin)', !A.errs.length, A.errs);
  await A.close(); OPEN.length = 0;

  /* ── 2. the office on a phone ── */
  seed();
  const O = await boot('Office', 'office@grayco-cs.com', { mobile: true }); OPEN.push(O);
  await O.ev(() => window._setView('leads')); await sleep(3000);
  ok('office: the button is there', (await O.ev(tabBtn)).includes('permits=🏗 Permitted jobs'), await O.ev(tabBtn));
  await O.ev(() => document.querySelector('#gc-leads-hub [data-gcl-v="permits"]').click());
  await waitFor(O, () => document.querySelectorAll('#gcl-pj-wrap #gc-pj [data-k]').length >= 2, null, 15000);
  const so = await O.ev(() => ({ n: document.querySelectorAll('#gcl-pj-wrap [data-k]').length, sw: document.documentElement.scrollWidth, vw: innerWidth }));
  ok('office phone: the permits show and the page does not scroll sideways', so.n >= 2 && so.sw <= so.vw + 1, so);
  ok('office: no "Permitted jobs" menu item', (await O.ev(menuPJ)).length === 0, await O.ev(menuPJ));
  ok('no page errors (office)', !O.errs.length, O.errs);
  await O.close(); OPEN.length = 0;

  /* ── 3. an estimator (had the tab) ── */
  seed();
  const E = await boot('Estimator', 'sbiffle@grayco-cs.com'); OPEN.push(E);
  ok('estimator: no "Permitted jobs" menu item', (await E.ev(menuPJ)).length === 0, await E.ev(menuPJ));
  await E.ev(() => window._setView('leads')); await sleep(3000);
  ok('estimator: the button is there (he could see the tab)', (await E.ev(tabBtn)).includes('permits=🏗 Permitted jobs'), await E.ev(tabBtn));
  await E.ev(() => document.querySelector('#gc-leads-hub [data-gcl-v="permits"]').click());
  ok('estimator: it opens the screen', !!(await waitFor(E, () => document.querySelectorAll('#gcl-pj-wrap #gc-pj tr[data-k]').length >= 2, null, 15000)));
  ok('no page errors (estimator)', !E.errs.length, E.errs);
  await E.close(); OPEN.length = 0;

  /* ── 4. a PM ── */
  seed();
  const P = await boot('PM', 'pm@grayco-cs.com'); OPEN.push(P);
  await P.ev(() => window._setView('leads')); await sleep(3000);
  const vp = await P.ev(tabBtn);
  ok('PM: no Permitted jobs button (role gate)', vp.length > 0 && !vp.some(x => /^permits=/.test(x)), vp);
  ok('PM: no menu item', (await P.ev(menuPJ)).length === 0, await P.ev(menuPJ));
  await P.ev(() => window._setView('dashboard')); await sleep(1000);
  await P.ev(() => window._setView('permitjobs')); await sleep(3000);
  const pp = await P.ev(() => ({ view: localStorage.getItem('grayco_view'), hub: !!document.getElementById('gc-leads-hub'), pj: !!document.querySelector('#gcl-pj-wrap #gc-pj') && document.getElementById('gcl-pj-wrap').getClientRects().length > 0 }));
  ok('PM: an old link gives the Leads list (not a blank page, no permits)', pp.view === 'leads' && pp.hub && !pp.pj, pp);
  ok('no page errors (PM)', !P.errs.length, P.errs);
  await P.close(); OPEN.length = 0;

  /* ── 5. the marketing role (users-list role "Marketing Manager"): on main the menu showed the tab but the app never opened it for
        him (not one of his screens); he has no Leads screen — now: no menu item, and an old link still gives no permits / no Leads ── */
  seed();
  const M = await boot('MM', 'mm@grayco-cs.com'); OPEN.push(M);
  ok('marketing: no "Permitted jobs" menu item', (await M.ev(menuPJ)).length === 0, await M.ev(menuPJ));
  await M.ev(() => window._setView('permitjobs')); await sleep(3000);
  const mo = await M.ev(() => ({ view: localStorage.getItem('grayco_view'), pj: !!document.querySelector('#gc-pj'), hub: !!document.getElementById('gc-leads-hub'), txt: (document.querySelector('main') || document.body).innerText.trim().length }));
  ok('marketing: an old link gives one of his own screens (no permits, no Leads, not blank)', mo.view !== 'permitjobs' && !mo.pj && !mo.hub && mo.txt > 200, mo);
  ok('no page errors (marketing)', !M.errs.length, M.errs);
} catch (e) { ok('crash: ' + (e && e.stack), false); }
for (const x of OPEN) { try { await x.close(); } catch (e) {} }
const nF = R.filter(x => !x).length;
console.log(nF ? 'FAILED ' + (R.length - nF) + '/' + R.length : 'PERMTAB ' + R.length + '/' + R.length);
process.exit(nF ? 1 : 0);
