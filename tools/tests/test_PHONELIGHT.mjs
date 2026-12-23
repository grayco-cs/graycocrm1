// test_PHONELIGHT.mjs <build-dir> — patch PHONELIGHT (owner 12/23: "I don't know if we should even have plan builder and those crazy apps on our app.
// Desktop yes … We can show the 3D rendering, just that … give it instructions scopes etc in job notes … Don't break the app taking this off").
// Real taps, made-up data, no live site.
//   P. a phone, admin and PM: no way into PlanBuilder / RoofScout / takeoff on Home, ☰ More, All systems, Search, a job, a lead; 🧊 View the 3D only
//      where a model is built (a PlanBuilder plan, an ⚡ auto takeoff), turn / walk, no tools, nothing written; 📐 Notes for the plan is kept on the
//      job / the lead; an old saved view or link shows the card, and its notes box works.
//   D. the computer: PlanBuilder (with the note on top), RoofScout and their buttons as before.   W. the notes stay out of the customer's weekly update.
// Usage: node tools/tests/test_PHONELIGHT.mjs <dir with index.html + planbuilder/>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url'; import { createRequire } from 'module'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), { sleep } = H, require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), ONLY = process.env.ONLY || 'WPD', SHOTS = process.env.SHOTS || '', ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = byId('u-wesley'), PM = byId('u-pm'), at = new Date().toISOString();
const imp = f => import(pathToFileURL(path.join(ROOT, 'planbuilder/js', f)).href), { fromTemplate } = await imp('model.js'), { DEFAULT_CATALOG } = await imp('catalog.js');
const plan = (id, name) => Object.assign(fromTemplate('ranch', DEFAULT_CATALOG), { id, name });
function seed(){
  H.resetCloud(); const pj = (id, name, x) => ({ id, name, client: 'Sample Customer', address: id.slice(1) + ' Demo St, Memphis, TN 38103', pm: 'Demo PM', status: 'active', type: 'Remodel', createdAt: at, updatedAt: at, ...x }), ld = (id, name) => ({ id, name, client: name + ' Person', stage: 'New Lead', source: 'Website', address: '7 Demo St, Memphis, TN 38103', phone: '9015557500', pm: 'Demo PM', pmEmail: PM, createdAt: at, updatedAt: at });
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', title: 'Project Manager', active: true }]);
  H.cset('projects', [pj('P1', 'Demo Drawn Job'), pj('P2', 'Demo Auto Job'), pj('P3', 'Demo Plain Job')]); H.cset('leads', [ld('L1', 'Demo Drawn Lead'), ld('L2', 'Demo Plain Lead')]);
  H.cset('gc_pb_plans', [{ id: 'plan1', pid: 'P1', name: 'Demo plan', data: plan('plan1', 'Demo plan'), updatedAt: at }, { id: 'plan2', pid: 'L1', name: 'Lead plan', data: plan('plan2', 'Lead plan'), updatedAt: at }]);
  for (const k of ['subs', 'vendors', 'schedule', 'customers', 'projectDocs', 'punch', 'timesheets', 'gc_photos']) H.cset(k, []);
}
H.onFn('autotakeoff', ({ body }) => body.action === 'model-get' ? { ok: true, plan: { name: 'Auto', updatedAt: at, data: plan('auto', 'Auto model') } } : body.action === 'get' ? { ok: true, record: body.jobId === 'P2' ? { trades: {}, status: 'done', model3d: { ref: 'demo-ref' } } : null, can: {} } : { ok: true, marks: [] });
const IPH = `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} })()`;
async function open(email, phone){
  const c = await H.computer(phone ? 'Phone' : 'Desk', phone ? { build: BUILD, mobile: true, init: IPH } : { build: BUILD }); await H.signIn(c, email, 45000);
  for (let i = 0, last = -1; i < 20; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._setView, null, 60000); if (phone) await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000); await sleep(5000);
  await c.ev(() => document.querySelectorAll('#gc-ai-day,#_gcHelpWelcome,#gc-update-bar,#gc-bw-update').forEach(x => x.remove())); return c;
}
/* a first day: the welcome card comes up over the page; put away with Later, as a person does */
const later = c => c.ev(() => { const w = document.getElementById('_gcHelpWelcome'), b = w && [...w.querySelectorAll('button')].find(x => /^Later$/.test(x.textContent.trim())); if (b) b.click(); });
const tap = async (c, sel, ms) => { await later(c); const b = await c.ev(sel => { const e = [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length).pop(); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel); if (!b) return false; await c.page().touchscreen.tap(b.x, b.y); await sleep(ms || 900); return true; };
/* every builder button a person can see here */
const builders = c => c.ev(() => [...document.querySelectorAll('button,a,[role=button],[role=menuitem],[role=option],option')].filter(e => e.getClientRects().length && !e.closest('.gc-pl-card')).map(e => (e.textContent || '').replace(/\s+/g, ' ').trim()).filter(t => t.length < 170 && /PlanBuilder|RoofScout|Pascal|Takeoff Manager|Import Takeoff|Open in takeoff|^\W*Takeoff$|Measure \/ Plans|[Mm]easure (the )?roof|Roof from address|3D model\b|3D (design )?studio/.test(t)));
const seen = (c, sel) => c.ev(sel => [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length).length, sel);
const cloud = (k, id) => (H.cget(k) || []).find(x => x.id === id) || {};
const until = async (f, ms) => { for (const t0 = Date.now(); Date.now() - t0 < (ms || 30000);) { const v = await f(); if (v) return v; await sleep(600); } return null; };
async function look(c, sel, name, shot){
  await c.ev(sel => { const e = [...document.querySelectorAll(sel)].pop(); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await sleep(900); ok(await tap(c, sel, 1500), name + ': 🧊 View the 3D is there'); const fr = await until(async () => c.page().frames().find(f => /planbuilder\/.*look=1/.test(f.url())) || null, 15000); if (!fr) { ok(false, name + ': it opens'); return; }
  const up = await until(() => fr.evaluate(() => !!(window.__look && window.__look.v)).catch(() => false), 60000); ok(up, name + ': the model opens', await fr.evaluate(() => document.body.innerText.slice(0, 200)).catch(e => String(e))); if (!up) return; await sleep(2500);
  if (shot && SHOTS) await c.page().screenshot({ path: SHOTS + '/' + shot + '.png' });
  const v = await fr.evaluate(() => { const top = e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (t === e || e.contains(t)); }; return { b: [...document.querySelectorAll('button,a,input,select')].filter(e => e.getClientRects().length && top(e)).map(e => e.textContent.trim()), cv: [...document.querySelectorAll('canvas')].filter(e => e.getClientRects().length && top(e)).length, money: /\$\d/.test(document.body.innerText) }; });
  ok(v.b.join('|') === '🔄 Turn|🚶 Walk|⤢ Whole' && v.cv === 1 && !v.money, name + ': only Turn, Walk and Whole on the model, no prices', v);
  const pos = () => fr.evaluate(() => window.__look.v.camera.position.toArray().map(x => Math.round(x * 100) / 100)), a = await pos(); await fr.locator('[data-look=walk]').tap(); await sleep(1500); const b = await pos();
  await fr.locator('.look-pad [data-k=KeyW]').dispatchEvent('pointerdown'); await sleep(1200); await fr.locator('.look-pad [data-k=KeyW]').dispatchEvent('pointerup'); const d = await pos(); if (shot && SHOTS) await c.page().screenshot({ path: SHOTS + '/' + shot + '_walk.png' });
  ok(a.join() !== b.join() && b.join() !== d.join() && b[1] > 2 && b[1] < 9, name + ': Walk stands inside at eye height and moves', { a, b, d }); await fr.locator('[data-look=reset]').tap(); await sleep(800);
  await tap(c, '#gc-pl-3d [data-pl-x3]'); ok(await until(async () => !(await seen(c, '#gc-pl-3d')), 25000), name + ': ✕ closes it');
}

if (ONLY.includes('W')) {
  console.log('W. The customer’s weekly update'); const f = require(path.join(ROOT, 'netlify/functions/weekly-update.js'))._test.factsFor({ id: 'P1', name: 'Demo', client: 'Sample Customer', updates: [{ text: '📐 For the plan: move the kitchen wall', at, plan: true }, { text: 'Framing is done', at }] }, { schedule: [], logs: [], photos: [], gc_photos: [] }, new Date(), null);
  ok(/Framing is done/.test(JSON.stringify(f)) && !/For the plan|kitchen wall/.test(JSON.stringify(f)), 'the job’s update is in it, the plan note is not', f);
}
if (ONLY.includes('P')) for (const [who, email] of [['admin', ADMIN], ['PM', PM]].filter(x => !process.env.WHO || x[0] === process.env.WHO)) {
  console.log('P. Phone, ' + who); seed(); const c = await open(email, true); let b = await builders(c); ok(!b.length, 'Home: no builder', b);
  await tap(c, '#gc-fh-tabs [data-t="more"]', 1500); b = await builders(c); ok((await c.ev(() => document.querySelectorAll('.gc-fh-sheet button').length)) > 3 && !b.length, '☰ More: no builder', b); if (who === 'PM' && SHOTS) await c.page().screenshot({ path: SHOTS + '/more_menu.png' });
  await c.ev(() => document.querySelectorAll('.gc-fh-sheet').forEach(x => x.remove())); await tap(c, '#_gcFieldHubBtn', 1500); b = await builders(c); ok(!b.length, '💎 Menu: no builder', b);
  await c.ev(() => { window._gcUniversalSearch && window._gcUniversalSearch(); }); await sleep(900); await c.page().keyboard.type('roofscout', { delay: 15 }); await sleep(1500); b = await builders(c); ok(!b.length, 'Search “roofscout”: no builder', b);
  await c.page().keyboard.press('Escape'); await c.page().reload(); await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 3 && !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000); await sleep(5000); await c.ev(() => document.querySelectorAll('#gc-ai-day,#_gcHelpWelcome,#gc-update-bar').forEach(x => x.remove()));
  await c.ev(() => window._gcJobDashboard('P1')); await sleep(5000); await later(c); b = await builders(c); ok(!b.length, 'job page: no builder', b);
  await tap(c, '#_gcJobDash [data-fs-j="more"]', 1500); b = await builders(c); ok(!b.length, 'job page, ➕ More: no builder', b); if (who === 'PM' && SHOTS) { await c.ev(() => { const e = document.querySelector('#gc-pl-j3'); e && e.scrollIntoView({ block: 'center' }); }); await sleep(500); await c.page().screenshot({ path: SHOTS + '/job_more.png' }); }
  await look(c, '#_gcJobDash [data-pl-3d]', 'a plan drawn in PlanBuilder', who === 'PM' ? 'view3d' : ''); ok(cloud('gc_pb_plans', 'plan1').updatedAt === at, 'looking changes nothing in the plan');
  ok(await tap(c, '#_gcJobDash [data-pl-note]'), 'job page: 📐 Notes for the plan'); await tap(c, '#gc-pl-sh textarea', 200); await c.page().keyboard.type('Move the kitchen wall 2 ft', { delay: 10 }); if (who === 'PM' && SHOTS) await c.page().screenshot({ path: SHOTS + '/plan_note.png' }); await tap(c, '#gc-pl-sh [data-pl-save]', 1500);
  ok(await until(() => (cloud('projects', 'P1').updates || []).some(u => /^📐 For the plan: Move the kitchen wall 2 ft$/.test(u.text) && u.by && u.at)), 'the note is on the job, marked', cloud('projects', 'P1').updates || 'none'); ok(!(await seen(c, '#gc-pl-sh')), 'and its page closed');
  await c.ev(() => window._gcJobDashboard('P3')); await sleep(4000); ok(!(await seen(c, '[data-pl-3d]')), 'a job with nothing built: no 3D button');
  await c.ev(() => window._gcJobDashboard('P2')); await sleep(4000); await look(c, '#_gcJobDash [data-pl-3d]', 'an ⚡ auto takeoff', who === 'PM' ? 'view3d_auto' : '');
  /* a lead */
  await c.ev(() => window._gcOpenLead('L1')); await sleep(4500); b = await builders(c); ok(!b.length, 'lead page: no builder', b); ok((await seen(c, '[data-pl-3d="L1"]')) === 1 && (await seen(c, '[data-pl-note="L1"]')) === 1, 'lead page: 🧊 View the 3D and 📐 Notes for the plan'); if (who === 'PM' && SHOTS) await c.page().screenshot({ path: SHOTS + '/lead.png' });
  await tap(c, '[data-pl-note="L1"]'); await tap(c, '#gc-pl-sh textarea', 200); await c.page().keyboard.type('Metal roof', { delay: 10 }); await tap(c, '#gc-pl-sh [data-pl-save]', 1500); ok(await until(() => /📐 For the plan: Metal roof/.test(cloud('leads', 'L1').notes || '')), 'the note is on the lead', cloud('leads', 'L1').notes);
  /* an old way in */
  await c.ev(() => { try { sessionStorage.setItem('grayco_openpid', 'P3'); } catch (e) {} try { window._gcLeadsHub.close(); } catch (e) {} document.querySelectorAll('#_gcJobDash,#gc-ps-page').forEach(x => x.remove()); window._setView('planbuilder'); }); await sleep(2500); let t = await c.ev(() => { const e = document.querySelector('[data-pl-page]'); return e && e.getClientRects().length ? e.innerText : ''; });
  if (/Leave notes here/.test(t)) { ok(/built on the computer/.test(t) && !(await seen(c, 'iframe')), 'an old saved PlanBuilder view: the card, not the builder'); await tap(c, '[data-pl-page] textarea', 200); await c.page().keyboard.type('Ten foot ceilings', { delay: 10 }); await tap(c, '[data-pl-page] [data-pl-save]', 1500); ok(await until(() => (cloud('projects', 'P3').updates || []).some(u => /For the plan: Ten foot ceilings/.test(u.text))), 'a note left there is on the job'); ok(!(await c.ev(() => (document.querySelector('[data-pl-page] textarea') || {}).value)), 'and the box is empty again'); if (who === 'PM' && SHOTS) await c.page().screenshot({ path: SHOTS + '/old_view.png' }); }
  else ok(!(await seen(c, 'iframe[src*="planbuilder"]')), 'an old saved PlanBuilder view: no builder', t);
  await c.ev(() => window._setView('roofscout')); await sleep(2000); ok(!(await seen(c, 'iframe[src*="roofscout"]')), 'an old saved RoofScout view: no builder');
  await c.ev(() => { window.open('/planbuilder/?job=P1'); }); await sleep(1200); t = await c.ev(() => (document.querySelector('#gc-pl-sh') || {}).innerText || ''); ok(/built on the computer/.test(t) && /Demo Drawn Job/.test(t) && /Move the kitchen wall/.test(t), 'an old link: the card, with the job and its notes', t); await tap(c, '#gc-pl-sh [data-pl-back]'); ok(!(await seen(c, '#gc-pl-sh')), '‹ Back closes it');
  await c.close();
}
if (ONLY.includes('D')) {
  console.log('D. The computer'); seed(); H.cset('projects', H.cget('projects').map(p => p.id === 'P1' ? { ...p, updates: [{ text: '📐 For the plan: Move the kitchen wall 2 ft', by: 'Demo PM', at, plan: true }] } : p)); const c = await open(ADMIN, false);
  ok(!(await c.ev(() => document.documentElement.classList.contains('_gcpl') || document.querySelectorAll('[data-gc-pl-hide]').length)), 'nothing is marked away');
  await c.ev(() => { sessionStorage.setItem('grayco_openpid', 'P1'); window._setView('planbuilder'); }); ok(await H.waitFor(c, () => !!document.querySelector('iframe[src*="/planbuilder/?job=P1"]'), null, 30000), 'PlanBuilder opens on the job');
  const h = await c.ev(() => { const e = document.querySelector('[data-pl-head]'); if (!e) return ''; e.open = true; return e.innerText; }); ok(/For the plan: 1 note/.test(h) && /Move the kitchen wall/.test(h), 'the note stands at the top of PlanBuilder', h); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/desk_planbuilder.png' });
  await c.ev(() => window._setView('systems')); await sleep(2500); const b = await builders(c); ok(b.some(t => /RoofScout/.test(t)), 'All systems still has RoofScout', b); await c.ev(() => window._setView('roofscout')); await sleep(2000); ok(await seen(c, 'iframe[src*="roofscout"]'), 'RoofScout opens'); await c.close();
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
