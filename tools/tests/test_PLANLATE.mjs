// test_PLANLATE.mjs — PlanBuilder opened from a job while the CRM is slow to answer. What a person did: he pressed PlanBuilder on a job, did not wait,
// started his own plan and drew. Then the answer came and an empty plan stood where his was. Made-up data, no network.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PLANLATE.mjs      (PBROOT=<another copy> tests that one)
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), pw = require('playwright'), ROOT = path.resolve(process.env.PBROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m, x === undefined ? '' : JSON.stringify(x).slice(0, 600)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms)), until = async (g, ms = 20000) => { const t = Date.now(); for (;;) { const v = await Promise.resolve(g()).catch(() => null); if (v) return v; if (Date.now() - t > ms) return null; await sleep(150); } };
/* the CRM page around it: the job's plans are answered when the test lets them go (window.__go) */
const CRM = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style><script>
var T = window.__T = { plans: [], saved: [], asked: 0 }; window.__wait = new Promise(function(r){ window.__go = r; });
window._gcPBEST = { savePlan: async r => { T.saved.push(JSON.parse(JSON.stringify(r))); return { ok: true, plan: { id: r.id, updatedAt: r.updatedAt } }; }, plans: async () => { T.asked++; await window.__wait; return T.plans; }, jobs: async () => T.nojobs ? [] : [{ id: 'J1', name: 'Sample Kitchen Job', client: 'Sample Customer', address: '1 Example St', kind: 'job' }, { id: 'J2', name: 'Other Job', client: 'Other Customer', address: '2 Example St', kind: 'job' }], on: () => {} };
</script><iframe id="pb"></iframe>`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/__crm') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(CRM); } let f = path.join(ROOT, u); if (u.endsWith('/')) f = path.join(f, 'index.html'); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port, br = await pw.chromium.launch();
/* o.yesterday: the plan that was open last, of another job: 'drawn' or 'empty'. o.nojobs: the list of jobs does not load */
async function start(plans, o = {}) {
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('**/planbuilder/js/auth.js', r => r.fulfill({ body: 'export async function requireSignIn(){ document.body.classList.remove("locked"); return true; } export function signOut(){} export function signedInEmail(){ return "a@example.test"; } export function gateNeeded(){ return false; }', contentType: 'text/javascript' }));
  await ctx.route(/\/\.netlify\/functions\//, r => r.fulfill({ contentType: 'application/json', body: '{"ok":false}' })); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/__crm', { timeout: 90000 });
  if (o.yesterday) {
    await p.evaluate(() => { document.getElementById('pb').src = '/planbuilder/?nostart=1'; }); const y = await until(() => p.frames().find(x => /nostart/.test(x.url())), 30000); await y.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project && window.PlanBuilder.easy, null, { timeout: 90000 });
    await y.evaluate(async kind => { const M = await import('/planbuilder/js/model.js'), st = await import('/planbuilder/js/store.js'), q = M.fromTemplate(kind === 'drawn' ? 'ranch' : 'blank', PlanBuilder.catalog); q.name = 'Plan of yesterday'; q.crmJob = { pid: 'J2', name: 'Other Job', kind: 'job' }; q.client = 'Other Customer'; q.address = '2 Example St'; PlanBuilder.open(q, true); st.saveProject(PlanBuilder.project); }, o.yesterday);
    await p.evaluate(() => { document.getElementById('pb').src = 'about:blank'; }); await sleep(400); await p.evaluate(() => { window.__T.saved = []; window.__T.asked = 0; });
  }
  if (o.nojobs) await p.evaluate(() => { window.__T.nojobs = 1; });
  await p.evaluate(l => { window.__T.plans = l; const f = document.getElementById('pb'); f.setAttribute('data-pid', 'J1'); f.src = '/planbuilder/?job=J1'; }, plans || []);
  const f = await until(() => p.frames().find(x => /job=J1/.test(x.url())), 30000); await until(() => p.evaluate(() => window.__T.asked > 0), 90000); await f.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project && document.getElementById('btn-pbe-start') && window.PlanBuilder.easy, null, { timeout: 90000 });
  return { ctx, p, f, errs, go: () => p.evaluate(() => window.__go()) };
}
const now = f => f.evaluate(() => { const P = PlanBuilder.project; return { id: P.id, name: P.name, walls: P.levels[0].walls.length, job: P.crmJob ? P.crmJob.pid : '', client: P.client || '', address: P.address || '' }; });
const sentFor = (p, id) => p.evaluate(id => [...new Set(window.__T.saved.filter(r => r.id === id).map(r => r.pid))], id);
/* he starts his own plan the way the page offers it, and draws four walls with the mouse */
async function draws(S) {
  const { p, f } = S; await f.evaluate(() => document.getElementById('btn-pbe-start').click()); await f.click('#pbe-start [data-go="draw"]'); await f.waitForSelector('#pbe-setup');
  await f.evaluate(() => { const b = [...document.querySelectorAll('#pbe-setup button')].find(x => /later|not now|skip/i.test(x.textContent)); (b || document.querySelector('#pbe-setup [data-x]')).click(); }); await until(() => f.evaluate(() => PlanBuilder.tool === 'wall'));
  const o = await p.locator('#pb').boundingBox(), c = await f.evaluate(() => { const r = document.getElementById('plan').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  for (const [x, y] of [[0.3, 0.3], [0.65, 0.3], [0.65, 0.7], [0.3, 0.7], [0.3, 0.3]]) { await p.mouse.click(o.x + c[0] + c[2] * x, o.y + c[1] + c[3] * y); await sleep(250); }
  await f.evaluate(() => { PlanBuilder.plan.finishTool(); PlanBuilder.setTool('select'); });
}
try {
  console.log('HE DRAWS BEFORE THE ANSWER COMES');
  { const S = await start(), { p, f, errs } = S; await draws(S); const mine = await now(f); ok(mine.walls >= 4 && !mine.job, 'his own plan, with walls, while the job is still looked up', mine);
    await S.go(); await sleep(4500); const at = await now(f); ok(at.id === mine.id && at.walls === mine.walls, 'the answer comes: his plan is still on the screen, with its walls', { mine, at });
    const kept = await f.evaluate(id => { const l = JSON.parse(localStorage.getItem('pb.project.v1.' + id) || 'null'); return l ? l.levels[0].walls.length : 0; }, mine.id); ok(kept === mine.walls, 'it is in this browser\'s list of plans', kept);
    ok(at.id === mine.id && at.job === 'J1', 'it belongs to the job now', at); const sent = await p.evaluate(id => window.__T.saved.filter(r => r.id === id).map(r => [r.pid, r.data && r.data.levels[0].walls.length]).pop(), mine.id); ok(sent && sent[0] === 'J1' && sent[1] === mine.walls, 'and it is saved in the CRM, with its walls', sent || 'never sent'); ok(!errs.length, 'no page errors', errs); await S.ctx.close(); }
  console.log('HE WAITS');
  { const S = await start(), { f } = S; const b = await now(f); await S.go(); const at = await until(async () => { const n = await now(f); return n.id !== b.id && n; }); ok(at && at.job === 'J1' && at.name === 'Sample Kitchen Job', 'a new plan for the job opens, as before', at);
    const pl = await f.evaluate(() => { const P = JSON.parse(JSON.stringify(PlanBuilder.project)); return P; }); await S.ctx.close();
    /* the job has a plan in the CRM */
    const rec = { id: 'prj-crm', pid: 'J1', kind: 'job', name: 'Plan in the CRM', updatedAt: '2026-12-20T10:00:00.000Z', data: { ...pl, id: 'prj-crm', name: 'Plan in the CRM' } };
    const S2 = await start([rec]); await S2.f.evaluate(() => { PlanBuilder.level.rooms.pop(); PlanBuilder.commit('A room less'); }); await S2.f.evaluate(() => { PlanBuilder.doUndo(); }); await S2.go();
    ok(await until(async () => (await now(S2.f)).id === 'prj-crm'), 'a change and an Undo on the plan that was showing: the job\'s own plan still opens', await now(S2.f)); await S2.ctx.close();
    const S3 = await start([rec]); await draws(S3); const m3 = await now(S3.f); await S3.go(); await sleep(3500); const a3 = await now(S3.f); ok(a3.id === m3.id && a3.walls === m3.walls, 'the job has a plan already and he started another: his stays on the screen', { m3, a3 }); await S3.ctx.close(); }
  console.log('YESTERDAY HE WORKED ON ANOTHER JOB');
  for (const y of ['drawn', 'empty']) {
    const S = await start([], { yesterday: y }), { p, f, errs } = S, b = await now(f); ok(b.job === 'J2', 'the page first shows yesterday\'s plan of the other job (' + y + ')', b); await draws(S); const mine = await now(f); ok(mine.walls >= 4 && mine.id !== b.id, 'he starts a new plan and draws', mine);
    await S.go(); await sleep(4500); const at = await now(f); ok(at.id === mine.id && at.walls === mine.walls, 'his plan stays on the screen', { mine, at }); ok(at.job === 'J1' && at.client === 'Sample Customer' && at.address === '1 Example St', 'it is on the job he opened, with that customer and address', at);
    const to = await sentFor(p, mine.id); ok(to.join() === 'J1', 'in the CRM it is only on that job, never on the other one', to); const old = await f.evaluate(id => { const q = JSON.parse(localStorage.getItem('pb.project.v1.' + id) || 'null'); return q && [q.name, q.crmJob && q.crmJob.pid, q.levels[0].walls.length > 0]; }, b.id); ok(old && old[0] === 'Plan of yesterday' && old[1] === 'J2' && old[2] === (y === 'drawn'), 'yesterday\'s plan is as it was', old); ok(!errs.length, 'no page errors', errs); await S.ctx.close();
  }
  console.log('A TEMPLATE FROM THE LIST OF PROJECTS');
  { const S = await start([], { yesterday: 'drawn' }), { p, f } = S; await f.evaluate(() => PlanBuilder.showProjects()); await f.waitForSelector('.grid-cards .card button'); await f.evaluate(() => { const c = [...document.querySelectorAll('.grid-cards .card')].find(x => /ranch/i.test(x.innerText)) || document.querySelectorAll('.grid-cards .card')[1]; c.querySelector('button').click(); }); const mine = await now(f); await S.go(); await sleep(4500); const at = await now(f); ok(at.id === mine.id && at.job === 'J1', 'a plan started from a template goes on the job too', { mine, at }); ok((await sentFor(p, mine.id)).join() === 'J1', 'and into the CRM', await sentFor(p, mine.id)); await S.ctx.close(); }
  console.log('HE OPENS AN OLDER PLAN MEANWHILE');
  { const S = await start(), { p, f } = S; const id = await f.evaluate(async () => { const M = await import('/planbuilder/js/model.js'), st = await import('/planbuilder/js/store.js'), q = M.fromTemplate('ranch', PlanBuilder.catalog); q.name = 'An older plan'; st.saveProject(q); PlanBuilder.open(st.loadProject(q.id)); return q.id; }); await S.go(); await sleep(3500); const at = await now(f), line = await f.locator('#job-line').innerText().catch(() => ''); ok(at.id === id && !at.job && !(await sentFor(p, id)).length && /not on a job yet/.test(line), 'it stays, and it is put on no job by itself: the line asks', { at, line }); await S.ctx.close(); }
  console.log('THE LIST OF JOBS DOES NOT LOAD');
  { const S = await start([], { nojobs: true }), { p, f, errs } = S; await draws(S); const mine = await now(f); await S.go(); await sleep(3500); const at = await now(f), line = await f.locator('#job-line').innerText().catch(() => ''); ok(at.id === mine.id && !at.job && /This plan is not on a job yet/.test(line), 'his plan stays, and a line says it is not on a job yet', { at, line });
    if (process.env.PIC) await p.screenshot({ path: process.env.PIC }); if (await f.locator('#job-line select').count()) { await f.locator('#job-line select').focus(); await sleep(300); const o1 = await f.locator('#job-line option').allInnerTexts(); await p.evaluate(() => { window.__T.nojobs = 0; }); await f.evaluate(() => document.activeElement.blur()); await f.locator('#job-line select').focus(); await until(async () => (await f.locator('#job-line option').count()) > o1.length, 5000); const o2 = await f.locator('#job-line option').allInnerTexts(); ok(o1.length === 2 && o2.some(x => /Other Job/.test(x)), 'the choice: the job he came from, and all jobs as soon as the list is there', { o1, o2 });
      await f.selectOption('#job-line select', { index: 1 }); await sleep(3000); const z = await now(f); ok(z.job === 'J1' && (await sentFor(p, mine.id)).join() === 'J1' && await f.locator('#job-line').count() === 0, 'picked: it is on the job and in the CRM, and the line is gone', { z, sent: await sentFor(p, mine.id) }); } else ok(false, 'the choice of job is there'); ok(!errs.length, 'no page errors', errs); await S.ctx.close(); }
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.message || e)); }
await br.close(); srv.close(); console.log(`\ntest_PLANLATE: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
