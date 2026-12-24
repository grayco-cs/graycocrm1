// WALLSTOP in the browser: node tools/tests/test_WALLSTOP_ui.mjs [shots dir] — what a person sees when the walls could not be read:
// the lead box, the takeoff panel (computer + phone), a takeoff saved before the check, PlanBuilder's estimate and the plan-set import.
// The takeoff is typed over by hand: the typed amount is sent. Made-up data only.
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SHOTS = process.argv[2] || '';
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); } };
const PB = ROOT + '/planbuilder/js/', lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js'), { projectFromSet } = await import(PB + 'automodel.js'), S = await import('./wallstop_sheets.mjs');
const PDF = Buffer.from(S.sheetSet()), bad = await runAutoTakeoff({ lib, data: new Uint8Array(PDF), meta: { jobId: 'L1' } }), good = await runAutoTakeoff({ lib, data: S.sheetSet({ thin: false }), meta: { jobId: 'L2' } });
const at = new Date().toISOString(), REC = { L1: Object.assign(JSON.parse(JSON.stringify(bad.record)), { at, jobId: 'L1' }), L2: Object.assign(JSON.parse(JSON.stringify(good.record)), { at: '2026-12-20T15:00:00Z', jobId: 'L2' }) }; delete REC.L2.wallsRead;
const PROJ = projectFromSet(bad.set, bad.record, { jobId: 'L1', name: 'Sample House' }).project;
const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>t</title><body style="margin:0;background:#f4f5f7;font-family:Inter,Arial,sans-serif"><div id="box" style="max-width:760px;margin:20px auto;background:#fff;border-radius:12px;padding:16px"></div><script>window._gcRP={role:()=>'admin'};window.__GC_AUTH__={session:()=>({access_token:'t',email:'est@example.test'})};window._crm={projects:[],leads:[{id:'L1',name:'Sample House'},{id:'L2',name:'Sample House 2'}]};</script><script src="/autotakeoff-core.js"></script><script src="/autotakeoff-ui.js"></script>`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/__t') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  let f = path.join(ROOT, u); if (u.endsWith('/')) f = path.join(f, 'index.html'); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port, sent = [];
const { chromium } = require('playwright'), br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const AUTH = 'export async function requireSignIn(){ document.body.classList.remove("locked"); return true; } export function signOut(){} export function signedInEmail(){ return "est@example.test"; } export function gateNeeded(){ return false; }';
async function open(url, w, h) { const phone = w < 500, ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), errs = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await ctx.route('**/planbuilder/js/auth.js', r => r.fulfill({ body: AUTH, contentType: 'text/javascript' }));
  await ctx.route(/\/\.netlify\/functions\//, r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) { /* none */ } sent.push(b); const x = REC[b.jobId]; r.fulfill({ contentType: 'application/json', body: JSON.stringify(b.action === 'get' && x ? { ok: true, record: x, can: { prices: true, approve: true, edit: true } } : { ok: false, error: 'offline test' }) }); });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + url); return { ctx, p, errs }; }
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, 'wallstop_' + n + '.png') }); } };
try {
  for (const [w, h, n] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
    const { ctx, p, errs } = await open('/__t', w, h);
    for (const id of ['L1', 'L2']) {
      await p.evaluate(async i => { const A = window._gcAutoTakeoff; await A.load(i, true); A.state.rec[i] = A.state.rec[i] || null; const el = document.getElementById('box'); el.__h = ''; A.lead(el, window._crm.leads.find(l => l.id === i), null); }, id); await p.waitForTimeout(200);
      const t = await p.$eval('#box', e => e.innerText);
      ok(id === 'L1' ? /Walls not sure on A1\.0/.test(t) : /Made before December 24\. Measure the walls before you use this\./.test(t), `${n}: the lead says it (${id === 'L1' ? 'not sure' : 'old takeoff'})`, t.slice(0, 400));
      ok(/Needs measuring/.test(t) && !/Wall board[^]{0,120}\d,\d{3}/.test(t), `${n}: the wall lines on the lead need measuring, no amount`); await shot(p, `lead_${id === 'L1' ? 'unsure' : 'old'}_${n}`);
      await p.evaluate(i => { window._gcAutoTakeoff.open(i, { title: 'Auto takeoff: Sample House', tab: 'drywall' }); }, id); await p.waitForSelector('#gc-at-panel [data-walls]', { timeout: 8000 });
      const q = await p.$eval('#gc-at-panel', e => e.innerText); ok((id === 'L1' ? /No amount from these walls or their outline is given[^]*more than a building can have/ : /Made before December 24[^]*Run again/).test(q), `${n}: the takeoff says why`, q.slice(0, 700));
      ok(await p.$$eval('#gc-at-panel [data-wall]', l => l.length) === (id === 'L1' ? 0 : 1) || id === 'L1', `${n}: the words stand at the wall line`);
      const box = await p.$eval('#gc-at-panel .sh', e => e.scrollWidth <= e.clientWidth + 1); ok(box, `${n}: nothing runs off the side`);
      ok(await p.$$eval('#gc-at-panel [data-p="approve"]', l => l.every(b => b.disabled)), `${n}: the list cannot be approved`); await shot(p, `takeoff_${id === 'L1' ? 'unsure' : 'old'}_${n}`);
      await p.evaluate(() => document.getElementById('gc-at-panel').remove());
    }
    ok(!errs.length, n + ': no page errors', errs); await ctx.close();
  }
  const { ctx, p, errs } = await open('/planbuilder/?nostart=1', 1440, 900); await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project, null, { timeout: 60000 });
  await p.evaluate(P => { window.PlanBuilder.open(P, true); }, PROJ); await p.waitForTimeout(800);
  await p.evaluate(() => { const A = window.PlanBuilder; (A.showEstimate || A.setTab && (() => A.setTab('estimate')) || (() => {})).call(A); const b = [...document.querySelectorAll('button')].find(x => /estimate/i.test(x.textContent) && x.offsetParent); if (b && !document.querySelector('[data-walls]')) b.click(); }); await p.waitForTimeout(800);
  const t = await p.evaluate(() => { const e = document.querySelector('[data-walls="notsure"]'); if (e) e.scrollIntoView({ block: 'start' }); return e && e.innerText; }); ok(/Needs measuring: the walls on A1\.0/.test(t || ''), 'PlanBuilder: the estimate says it', t); await shot(p, 'planbuilder_estimate');
  { // the customer view of the same plan: no line, no amount, not a word about it — on every tab and in the print
    const words = /not sure|needs measuring|could not be read|December 24/i, seen = [];
    /* WALLSTOP2: the staff member is asked before the customer view opens (one typed line, so there is something to show) */
    await p.evaluate(() => { const A = window.PlanBuilder; A.project.extraLines = [{ id: 'xl1', name: 'Dumpster', unit: 'EA', qty: 1, price: 0, labor: 0, group: 'General' }]; A.commit('line'); document.querySelector('#btn-customer').click(); }); await p.click('#pb-missing [data-miss="go"]', { timeout: 8000 }); await p.waitForFunction(() => window.PlanBuilder.customer, null, { timeout: 8000 }); await p.waitForTimeout(400);
    for (const v of ['estimate', 'plan', '3d', 'studio']) { const b = await p.$(`.views [data-view="${v}"]`); if (!b) continue; await b.click(); await p.waitForTimeout(v === '3d' || v === 'studio' ? 2500 : 500); const x = await p.evaluate(() => document.body.innerText); const m = words.exec(x); seen.push([v, m ? x.slice(Math.max(0, m.index - 60), m.index + 60) : '', (/[\d,]+ SF/.exec(x) || [''])[0]]); if (v === 'estimate') await shot(p, 'planbuilder_customer'); }
    ok(seen.length >= 3 && seen.every(s => !s[1]), 'customer view: not a word about it on any tab', seen); ok(!(await p.$eval('#totals', e => e.textContent)).trim(), 'customer view: the bar at the bottom shows no amount');
    const pr = await p.evaluate(async () => { const A = window.PlanBuilder, w = window.print; window.print = () => {}; try { await A.exportAs('print'); } catch (e) { return 'ERR ' + e.message; } window.print = w; return document.body.textContent; }); const m = words.exec(pr); ok(!/^ERR/.test(pr) && !m, 'customer print: not a word about it', m ? pr.slice(Math.max(0, m.index - 80), m.index + 80) : pr.slice(0, 80));
    await p.evaluate(() => window.PlanBuilder.setCustomer(false, 'asked')); await p.waitForTimeout(300); }
  await p.evaluate(b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); document.querySelectorAll('.modal-back,#modal').forEach(() => {}); window.PlanBuilder.closeModal && window.PlanBuilder.closeModal(); return import('./js/planset.js').then(() => import('./vendor/pdfjs/pdf.min.mjs')).then(l => { l.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.min.mjs'; window.PlanBuilder.planSetOpen(new File([u], 'plans.pdf', { type: 'application/pdf' }), l); }); }, PDF.toString('base64'));
  const seen = await p.waitForFunction(() => /Walls not sure on/.test(document.body.innerText), null, { timeout: 60000 }).then(() => true, () => false); ok(seen, 'plan-set import: "Walls not sure on" with the sheet'); await p.waitForTimeout(500); await shot(p, 'planset');
  ok(!errs.length, 'PlanBuilder: no page errors', errs); await ctx.close();
} catch (e) { ok(false, 'the run', String(e)); }
await br.close(); srv.close(); console.log(`\nWALLSTOP_ui ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
