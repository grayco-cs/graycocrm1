// test_LEADTAKEOFF.mjs <build-dir>: owner 12/22 "plan builder needs to be getting plans automatically from leads and making me a scope still with a 3d
// rendering" + "PMs get reviews of these jobs". From a lead: ⚡ Takeoff, scope & 3D opens the written scope of that lead, and the 3D view of it.
// A PM's To-Do "Review before we bid" opens the same scope. Marketing has no takeoff data. No money words in the scope.
import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.resolve(process.argv[2] || '.', 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 500))); };
const build = path.resolve(process.argv[2] || '.'), D = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10), ACC = H.ACCOUNTS, by = r => Object.keys(ACC).find(k => ACC[k].role === r);
const ADM = by('admin'), PM = 'demo.pm@example.com', MK = 'demo.mk@example.com';
ACC[PM] = { id: 'uid-pm', name: 'Demo Pm', role: 'staff' }; ACC[MK] = { id: 'uid-mk', name: 'Demo Marketing', role: 'staff' }; H.resetCloud();
const PMN = PM && ACC[PM].name;
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }].concat([{ id: 'u2', name: PMN, email: PM, role: 'Project Manager', payType: 'salary', active: true }, { id: 'u3', name: ACC[MK].name, email: MK, role: 'Marketing Manager', payType: 'salary', active: true }]));
H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Client', status: 'Active', pm: PMN, pmEmail: PM, createdAt: D(-5), updatedAt: D(-1) }]);
H.cset('leads', [{ id: 'LT1', name: 'Demo School Roof', type: 'Commercial', leadType: 'Commercial', stage: 'New Lead', priority: 9, bidDue: D(6), pm: PMN, pmEmail: PM, assignedTo: PMN, assignedToEmail: PM, pmId: 'u2', assignedBy: ACC[ADM].name, assignedAt: new Date().toISOString(), pmAssign: { email: PM, name: PMN, by: ACC[ADM].name, byEmail: ADM, role: 'admin', at: new Date().toISOString() }, createdAt: D(-2), updatedAt: D(-1) }]);
H.cset('gc_office_tasks', [{ id: 'pmbidreview_LT1', kind: 'pmbidreview', label: '📋 Review before we bid — Demo School Roof — due soon', note: 'Scope and takeoff are ready, with the 3D model.', leadId: 'LT1', assignees: [PM], assignee: PMN, shared: false, prio: 'high', due: D(6), addedBy: 'Bid review', addedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), done: false }]);
const REC = { v: 1, jobId: 'LT1', at: new Date().toISOString(), planFiles: [{ name: 'plans.pdf' }], model3d: { ref: 'gc_autotakeoff3d_LT1', levels: 1, rooms: 4, openings: 6, flags: [] }, trades: { paint: { items: [{ id: 'a', item: 'Wall paint', size: 'eggshell', qty: 2400, unit: 'sq ft', ref: 'A-601', confidence: 'blue' }] }, doors: { items: [{ id: 'b', item: 'Hollow metal door', size: '3-0 x 7-0', qty: 6, unit: 'each', ref: 'A-600', confidence: 'blue' }, { id: 'c', item: 'Door closers', qty: null, unit: 'each', ref: 'A-600' }] } } };
const asked = [];
async function go(who, email, opt) {
  const c = await H.computer('lt-' + who, Object.assign({ build }, opt || {}));
  await c.ctx.route(/\/\.netlify\/functions\/autotakeoff(\?|$)/, async r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {} asked.push(who + ':' + b.action + ':' + b.jobId);
    const rec = b.jobId === 'LT1' ? REC : null; await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b.action === 'get' ? { ok: true, record: rec, can: { prices: who === 'admin' } } : { ok: true, queue: [] }) }); });
  await H.signIn(c, email, 9000); await H.waitFor(c, () => !!window._gcLeadsHub && !!window._gcAutoTakeoff && (window._crm && window._crm.projects || []).length > 0, null, 60000); await H.sleep(2500);
  /* the CRM opens once more right after sign-in: wait until the page stands still */
  for (let n = 0, still = 0; n < 60 && still < 4; n++) { await H.sleep(1500); still = await c.ev(() => typeof window._setView === 'function' && !!window._gcLeadsHub && !!window._gcAutoTakeoff && (window._crm && window._crm.projects || []).length > 0).catch(() => false) ? still + 1 : 0; }
  return c;
}
const vis = c => c.ev(() => { const p = document.getElementById('gc-at-panel'); return p && p.innerText.replace(/\s+/g, ' ').slice(0, 1500); });
async function fromLead(c, who) {
  await c.ev(() => window._setView('leads')); await H.sleep(1500); await c.ev(() => window._gcLeadsHub.open('LT1')); await H.sleep(900);
  const b = c.page().locator('#gcl-drawer [data-d="takeoff"]').first(); ok(await b.count() === 1, who + ': the lead has ⚡ Takeoff, scope & 3D');
  /* since 12/23 the parts of a lead are closed to one line: More ▾ first */
  const more = c.page().locator('#gcl-drawer [data-lpn="at"]').first(); ok(await more.count() === 1, who + ': the lead has the Auto takeoff part');
  if (await more.getAttribute('aria-expanded', { timeout: 30000 }).catch(() => '') !== 'true') await more.click({ timeout: 30000 }).catch(e => ok(false, who + ': More opens it', String(e).slice(0, 600))); await H.sleep(1200);
  await b.click({ timeout: 30000 }).catch(e => ok(false, who + ': it can be tapped', String(e).slice(0, 300))); await H.sleep(1500);
  const t = await vis(c); ok(/Scope from the plans/.test(t || '') && /Wall paint/.test(t) && /2,?400/.test(t) && /Hollow metal door/.test(t), who + ': the written scope of THIS lead, trade by trade, with quantities', t);
  ok(/needs info/i.test(t || ''), who + ': a quantity that was not read says "needs info", never a guess', t);
  ok(!/\$\s?\d/.test(t || ''), who + ': no price in the scope');
  await c.page().screenshot({ path: path.join(process.env.GC_SHOTS || '/tmp', 'leadtakeoff_' + who + '.png') });
  await c.page().locator('#gc-at-panel [data-p="3d"]').first().click({ timeout: 30000 }).catch(e => ok(false, who + ': 🧊 View 3D can be tapped', String(e).slice(0, 300))); await H.sleep(1200);
  const u = await c.ev(() => { const f = document.querySelector('#gc-at-3d iframe'); return f && f.getAttribute('src'); }); ok(/autotakeoff=LT1/.test(u || ''), who + ': 🧊 View 3D opens this lead\'s model', u);
  await c.ev(() => { ['gc-at-3d', 'gc-at-panel'].forEach(i => { const e = document.getElementById(i); if (e) e.remove(); }); });
}
if (!process.env.WHO || process.env.WHO === 'admin') await fromLead(await go('admin', ADM), 'admin');
if (!process.env.WHO || process.env.WHO === 'pm') { const c = await go('pm', PM); await c.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^Later$/.test(x.textContent.trim())); if (b) b.click(); }); await fromLead(c, 'pm'); }
if (!process.env.WHO || process.env.WHO === 'phone') { const c = await go('phone', PM, { mobile: true }); await c.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^Later$/.test(x.textContent.trim())); if (b) b.click(); });
  ok(!(await c.ev(() => /phone links:/.test(document.body.innerText))), 'no stray code note printed on the page');
  await c.ev(() => window._setView('todo')); await H.sleep(2500); ok(await c.ev(() => /\b1 to-do\b/.test(document.body.innerText) && /📋 Review before we bid — Demo School Roof/.test(document.body.innerText)), 'PM phone: the review is on the To-Do list', await c.ev(() => document.body.innerText.slice(0, 500)));
  const r = c.page().locator('button', { hasText: /^📋 Review$/ }).first(); await r.click({ timeout: 30000 }).catch(async e => { await c.page().screenshot({ path: path.join(process.env.GC_SHOTS || '/tmp', 'leadtakeoff_phone_fail.png') }); ok(false, 'PM phone: 📋 Review can be tapped', String(e).slice(0, 600)); }); await H.sleep(1500);
  const t = await vis(c); ok(/Scope from the plans/.test(t || '') && /Wall paint/.test(t), 'PM phone: 📋 Review opens the scope', t); await c.page().screenshot({ path: path.join(process.env.GC_SHOTS || '/tmp', 'leadtakeoff_phone.png') }); }
if (MK && (!process.env.WHO || process.env.WHO === 'mk')) { const c = await go('mk', MK); await c.ev(() => window._setView('leads')); await H.sleep(1500); await c.ev(() => window._gcLeadsHub.open('LT1')); await H.sleep(900);
  ok(await c.ev(() => !document.querySelector('#gcl-drawer [data-d="takeoff"]')), 'marketing: no takeoff button'); }
console.log('LEADTAKEOFF ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
