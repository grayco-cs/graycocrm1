// r296 field-watch fixes: node tools/tests/test_FWR296.mjs [repo]
// What real people hit (made-up data only, no network):
//   1. a PM / estimator opening GrayCo Field (the To-Dos) or Approvals: the page asked bid-inbox ?planpick=1&admin=1 (the plan-room admin
//      list, Admin role only on the server) and ?planpick=1&ready=1 before it knew the role → GET bid-inbox 403. Now: only the roles
//      the server answers ask; while the role is not known yet nothing is asked.
//   2. an APM on GrayCo Field: the auto-takeoff queue runner sent POST autotakeoff queue-claim, which the server refuses that role
//      (autotakeoff-core canRun) → 403. Now: the page asks only when the same canRun rule passes, and stops after one refusal.
//   3. the bid site's plan viewer: a tap / pointer move on the plan while the page is still loading → Uncaught TypeError
//      "Cannot read properties of null (reading 'w')" (planmeasure.js Rinv, S.size is null). Now: no page error.
import { createRequire } from 'module';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

const html = fs.readFileSync(ROOT + '/index.html', 'utf8');
function block(id){ const a = html.indexOf('<script id="' + id + '">'); if (a < 0) throw new Error('no block ' + id); const b = html.indexOf('</script>', a); return html.slice(a + ('<script id="' + id + '">').length, b); }
const PLANPICK = block('gc-patch-planpick'), PPLOGIN = block('gc-patch-pplogin');

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/blank.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app"></div></body></html>'); }
  if (u.pathname === '/slow.png') return;   // never answers: the plan is "still loading"
  const files = ['/planmeasure.js', '/planmeasure-core.js', '/autotakeoff-core.js', '/autotakeoff-ui.js'];
  if (files.includes(u.pathname)) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return fs.createReadStream(ROOT + u.pathname).pipe(res); }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const { chromium } = require('playwright');
const browser = await chromium.launch();

// ── 1. the CRM's plan-room To-Do + Ready to post, as each role ──
async function crmAs(role, known, admin){
  const page = await browser.newPage(), hits = [], errs = [];
  page.on('pageerror', e => errs.push(String(e.message)));
  await page.route('**/.netlify/functions/**', r => {
    const u = r.request().url(); hits.push(r.request().method() + ' ' + u.replace(/^https?:\/\/[^/]+/, ''));
    const adm = /admin=1/.test(u) && !admin, rdy = /ready=1/.test(u) && !(admin || /estimat|office/i.test(role));
    r.fulfill({ status: adm || rdy ? 403 : 200, contentType: 'application/json', body: adm || rdy ? '{"error":"no"}' : '{"ok":true,"drafts":[],"sites":[]}' });
  });
  await page.goto(BASE + '/blank.html');
  await page.evaluate(({ role, known, admin }) => {
    window._gcTodoExt = []; window._gcMeNow = { role, email: 'pm.sample@example.test' };
    window._gcRoleOf = u => u && u.role;
    window.__GC_SEC2 = { access: () => ({ known, admin, office: /office/i.test(role) }) };
    window.__GC_AUTH__ = { email: () => 'pm.sample@example.test', isAdmin: () => admin };
    window._crm = { projects: [], leads: [] };
  }, { role, known, admin });
  for (const src of [PLANPICK, PPLOGIN]) await page.addScriptTag({ content: src });
  await page.evaluate(() => { (window._gcTodoExt || []).forEach(f => { try { f(); } catch (e) {} }); try { window._gcPPLogin && window._gcPPLogin.readyRows(); } catch (e) {} });
  await page.waitForTimeout(400);
  await page.close();
  return { hits: hits.filter(h => /bid-inbox/.test(h)), errs };
}
for (const [role, known] of [['Project Manager', true], ['APM', true], ['Estimator', true], ['Project Manager', false]]) {
  const r = await crmAs(role, known, false);
  ok(!r.hits.some(h => /planpick=1&admin=1/.test(h)), role + (known ? '' : ' (role not known yet)') + ': no plan-room admin list asked (server: Admin only) — ' + r.hits.join(', '));
  if (!/estimat/i.test(role)) ok(!r.hits.some(h => /ready=1/.test(h)), role + (known ? '' : ' (role not known yet)') + ': no Ready to post asked — ' + r.hits.join(', '));
}
{ const r = await crmAs('Estimator', true, false); ok(r.hits.some(h => /ready=1/.test(h)), 'an estimator still reads Ready to post — ' + r.hits.join(', ')); }
{ const r = await crmAs('Admin', true, true); ok(r.hits.some(h => /planpick=1&admin=1/.test(h)), 'an Admin still reads the plan-room list — ' + r.hits.join(', ')); }

// ── 2. the auto-takeoff queue runner, as an APM and as a PM ──
async function atAs(role){
  const page = await browser.newPage(), claims = [];
  await page.route('**/.netlify/functions/autotakeoff', r => {
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (b.action === 'queue-claim') claims.push(1);
    const C = require(ROOT + '/autotakeoff-core.js'), can = C.canRun({ ok: true, role, email: 'x@example.test' });
    r.fulfill({ status: can ? 200 : 403, contentType: 'application/json', body: JSON.stringify(can ? { ok: true, item: null } : { ok: false, code: 403, error: 'Not allowed.' }) });
  });
  await page.goto(BASE + '/blank.html');
  await page.evaluate(role => {
    window.__GC_AUTH__ = { session: () => ({ access_token: 'sample-token', email: 'apm.sample@example.test' }) };
    window._gcMeNow = { role, email: 'apm.sample@example.test' }; window._gcRoleOf = u => u && u.role;
    window.__GC_SEC2 = { access: () => ({ known: true, admin: false }) };
  }, role);
  await page.addScriptTag({ url: '/autotakeoff-core.js' }); await page.addScriptTag({ url: '/autotakeoff-ui.js' });
  await page.waitForTimeout(1500);
  await page.close();
  return claims.length;
}
ok(await atAs('APM') === 0, 'APM: no queue-claim the server refuses');
ok(await atAs('Project Manager') === 1, 'a PM still runs the queue (one claim)');

// ── 3. the plan viewer: tap and move on the plan while it is still loading ──
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errs = [];
  page.on('pageerror', e => errs.push(String(e.message)));
  await page.goto(BASE + '/blank.html');
  await page.addScriptTag({ url: '/planmeasure-core.js' }); await page.addScriptTag({ url: '/planmeasure.js' });
  await page.evaluate(() => { window.__h = GCPlanMeasure.open({ file: { name: 'Sample sheet.png', type: 'image/png', url: '/slow.png' }, load: () => Promise.resolve(null), save: () => Promise.resolve({ ok: true }) }); });
  await page.waitForTimeout(300);
  const vp = await page.evaluate(() => { const v = document.querySelector('.gcpm-vp') || document.querySelector('[class*="gcpm"] canvas'); if (!v) return null; const b = v.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
  ok(!!vp, 'the plan viewer opened');
  if (vp) { await page.mouse.move(vp[0], vp[1]); await page.mouse.down(); await page.mouse.up(); await page.mouse.move(vp[0] + 20, vp[1] + 10); await page.waitForTimeout(200); }
  ok(!errs.some(e => /reading 'w'|reading 'h'/.test(e)), 'no "Cannot read properties of null (reading \'w\')" on a tap before the plan loads — ' + errs.join(' | '));
  await page.close();
}

await browser.close(); server.close();
console.log(`FWR296: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
