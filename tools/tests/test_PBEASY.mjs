// test_PBEASY.mjs [shot-dir] — patch PBEASY (owner 12/15): PlanBuilder easier to use, asks instead of guessing, pops out 3D,
// walks and records a walk-through, sends it through the CRM's own portal-post path, and turns a phone photo (or a pencil
// sketch) of a plan into the existing plan of a remodel. Offline: a local static server, made-up plans drawn in the test,
// a stand-in text reader; nothing leaves this computer, no live data.
//   1. start page: few big plain choices (Upload plans / Photo / Job / Draw / Recent / Pop out 3D) + one "More tools"; fits 390 px
//   2. setup questions: shown, pre-filled only from the plans / job / drawing and marked so, unknown → "Needs info", saved on the
//      plan and reused; scale per sheet shown with "That scale is right" / set by measuring
//   3. the estimate asks one-line questions where unsure (and saves the answer)
//   4. 🧊 Pop out 3D asks for the wall height and roof first (never assumed), builds the 3D at the entered height, labels
//      "assumed: … — change" only for what the person entered; fits 390 px
//   5. walk mode at eye height, moves; recording makes a non-empty video in Chromium; nothing is sent by itself; 📤 Send goes
//      through window._gcPBEST.postWalk (the CRM's portal-post path) and is staff-only by role; no prices in the post
//   6. photo of a printed plan (upside down, tilted, on a table): cropped, straightened, turned upright from the words, scale from
//      a room size (confirmed), walls traced; tap a wall to drop it; → existing plan; remodel: remove a wall (load-bearing asked),
//      join / convert / split rooms, list of changes (no prices, labor "Sub needed"); 3D of the new design
//   7. pencil sketch on grid paper: cleaned up, grid found → "each square = ?" asked, then traced
//   8. no alert / confirm / prompt; no page errors
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- pure parts (Node)
const SU = await import(pathToFileURL(path.join(ROOT, 'planbuilder/js/pbsetup.js')).href);
const PH = await import(pathToFileURL(path.join(ROOT, 'planbuilder/js/pbphoto.js')).href);
{
  const L = { id: 'L1', name: 'First floor', height: 9, walls: [{ id: 'w1', a: { x: 0, y: 0 }, b: { x: 12, y: 0 }, phase: 'demo' }], rooms: [{ points: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 10 }, { x: 0, y: 10 }] }], openings: [] };
  const P = { levels: [L], setup: { remodel: true, answers: {}, changes: [] } };
  const need = SU.needsInfo(P).map(n => n.key);
  ok(need.includes('wallHeight_L1') && need.includes('prime') && need.includes('loadBearing_w1'), 'unknowns are "Needs info" (wall height, prime / sub, load-bearing), never filled in', need);
  ok(SU.prefill(P).sf && SU.prefill(P).sf.src === 'drawing' && SU.prefill(P).sf.value === 120, 'building SF pre-filled from the drawing and marked so');
  ok(!SU.prefill(P).wallHeight_L1, 'a wall height that is only the drawing default is not pre-filled');
  L.heightSrc = 'section A301'; L.height = 10;
  ok(SU.prefill(P).wallHeight_L1 && SU.prefill(P).wallHeight_L1.src === 'plans', 'a wall height read from the plans is pre-filled "from plans"');
  ok(SU.prefill(P, { type: 'Roofing' }).jobType.value === 'roofing' && SU.prefill(P, { type: 'Roofing' }).jobType.src === 'job', 'job type pre-filled from the CRM job and marked "from the job"');
  ok(SU.gcBlock(P) === 'ask', 'GC block: prime unknown → ask (no GC lines on a guess)');
  SU.setAnswer(P, 'prime', 'sub'); ok(SU.gcBlock(P) === 'no' && P.setup.answers.prime.src === 'you', 'GC block only when prime; the answer is marked "you entered"');
  const ch = SU.changeList(P); ok(ch[0] && ch[0].kind === 'remove-wall' && ch[0].qty === 12 && ch[0].labor === 'Sub needed' && /Needs info/.test(ch[0].note) && !('price' in ch[0]), 'change list: measured length, labor "Sub needed", load-bearing "Needs info", no price', ch);
  ok(Math.abs(PH.parseDimPair('106" x 128"').a - 10.5) < 0.01 && Math.abs(PH.parseDimPair('106" x 128"').b - 12.667) < 0.01, 'a phone photo\'s "106\\" x 128\\"" reads as 10\'6" × 12\'8"');
  ok(Math.abs(PH.parseDimPair("4'10\" x 5'1\"").a - 4.8333) < 0.01, "4'10\" x 5'1\" reads");
  const words = [{ text: 'Bedroom', x: 100, y: 100, w: 70, h: 14, conf: 95, line: 0 }, { text: "12'0\"", x: 90, y: 120, w: 40, h: 14, conf: 90, line: 1 }, { text: 'x', x: 134, y: 120, w: 8, h: 14, conf: 90, line: 1 }, { text: "10'0\"", x: 146, y: 120, w: 40, h: 14, conf: 90, line: 1 }];
  const dims = PH.readDims(words); ok(dims.length === 1 && dims[0].name === 'Bedroom' && dims[0].a === 12 && dims[0].b === 10, 'room label + size read from the words', dims);
  const segs = [{ a: { x: 0, y: 0 }, b: { x: 240, y: 0 }, t: 10 }, { a: { x: 0, y: 200 }, b: { x: 240, y: 200 }, t: 10 }, { a: { x: 0, y: 0 }, b: { x: 0, y: 200 }, t: 10 }, { a: { x: 240, y: 0 }, b: { x: 240, y: 200 }, t: 10 }];
  const sc = PH.scaleFromBoxes([{ name: 'Bedroom', a: 12, b: 10, x: 120, y: 100, text: "12' x 10'" }], segs);
  ok(sc && Math.abs(sc.k - 12 / 230) < 0.002, 'scale from the room around the label (walls with gaps are fine)', sc && sc.k);
}

// ---------------------------------------------------------------- the browser part
const PBEASY_JS = (() => { const s = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); const i = s.indexOf('__GC_PATCH_PBEASY__'); if (i < 0) return ''; const a = s.lastIndexOf('<script>', i), b = s.indexOf('</script>', i); return s.slice(a + 8, b); })();
ok(!!PBEASY_JS, 'the CRM has the walk-through post path (patch PBEASY in index.html)');
const CRM_HTML = `<!doctype html><meta charset="utf-8"><title>CRM stand-in</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style>
<script>
window.__T = { posts: [], stored: [], saved: 0, email: 'est@example.test' };
window._crm = { users: [ { name: 'Demo Estimator', email: 'est@example.test', role: 'Estimator', active: true }, { name: 'Demo Tech', email: 'tech@example.test', role: 'Field Tech', active: true } ] };
window.__GC_AUTH__ = { email: () => window.__T.email, isAdmin: () => false };
window._gcStoreFile = async (f, meta) => { window.__T.stored.push({ name: meta.name, kind: meta.kind, pid: meta.pid, type: f.type, size: f.size }); return { ref: 'crm-files/' + meta.pid + '/' + meta.name, name: meta.name, size: f.size }; };
window.__T.jobs = [{ id: 'J1', po: 'PO-1', name: 'Demo Remodel', client: 'Demo Client', type: 'Remodel', portalPosts: [] }];
window._gcAut = { proj: id => window.__T.jobs.find(j => j.id === id) || null, saveProject: async (id, fn) => { const p = window.__T.jobs.find(j => j.id === id); const r = fn(p); window.__T.saved++; return r; } };
window._gcPBEST = { savePlan: async () => ({ ok: true }), plans: async () => [], jobs: async () => [{ id: 'J1', name: 'Demo Remodel', client: 'Demo Client', address: '1 Demo St', kind: 'job', type: 'Remodel' }], me: () => ({ email: window.__T.email, name: 'Demo Estimator', role: 'estimator' }), on: () => {}, priceData: async () => ({}), priceChanges: () => [], setPrice: async () => ({}), propose: async () => ({}), openEstimate: () => {} };
</script><script>${PBEASY_JS}</script><iframe id="pb" src="/planbuilder/?nostart=1"></iframe>`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/__t/crm.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(CRM_HTML); }
  let fp = path.join(ROOT, u); if (u.endsWith('/')) fp = path.join(fp, 'index.html');
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(''); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port;
const { chromium } = require('playwright');
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const AUTH_STUB = 'export async function requireSignIn(){ document.body.classList.remove("locked"); return true; } export function signOut(){} export function signedInEmail(){ return "est@example.test"; } export function gateNeeded(){ return false; }';
async function open(url, view) {
  const ctx = await br.newContext({ viewport: view, isMobile: view.width < 500, hasTouch: view.width < 500 });
  await ctx.route('**/planbuilder/js/auth.js', r => r.fulfill({ body: AUTH_STUB, contentType: 'text/javascript' }));
  await ctx.route(/\/\.netlify\/functions\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'offline test' }) }));
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());   // nothing leaves this computer (fonts, the text reader's CDN)
  await ctx.addInitScript(() => { window.__dialogs = 0; window.alert = window.confirm = window.prompt = function () { window.__dialogs++; }; });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', x => errs.push(x.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + url);
  return { ctx, p, errs };
}
const shot = async (p, name, el) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); if (el) { const h = await p.$(el); if (h) return h.screenshot({ path: path.join(SHOTS, name + '.png') }); } await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const fits = (p, sel) => p.evaluate(s => { const els = [...document.querySelectorAll(s)]; return els.length > 0 && document.documentElement.scrollWidth <= innerWidth + 1 && els.every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }); }, sel);
const ready = p => p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.easy && window.PlanBuilder.project, null, { timeout: 60000 });

// a made-up printed plan photographed upside down and tilted on a table; red / blue marks at the plan's top-left / bottom-right
// let the stand-in text reader know which way the picture is turned (it only "reads" an upright picture well)
const PLAN_LABELS = [{ t: 'Bedroom', x: 6, y: 9 }, { t: "12'0\" x 20'0\"", x: 6, y: 10.4 }, { t: 'Bedroom', x: 21, y: 4.4 }, { t: "18'0\" x 10'0\"", x: 21, y: 5.8 }, { t: 'Bath', x: 16.5, y: 14.4 }, { t: "9'0\" x 10'0\"", x: 16.5, y: 15.8 }];
function makePhoto({ pencil = false, grid = false, turn = 182, labels = [] } = {}) {
  const S = 24, ox = 90, oy = 80, pw = 30 * S + 2 * ox, ph = 20 * S + 2 * oy;
  const paper = document.createElement('canvas'); paper.width = pw; paper.height = ph; const x = paper.getContext('2d');
  x.fillStyle = pencil ? '#f4f1e8' : '#fafafa'; x.fillRect(0, 0, pw, ph);
  if (grid) { x.strokeStyle = '#b9d3e6'; x.lineWidth = 1; for (let g = 0; g <= pw; g += S) { x.beginPath(); x.moveTo(g + 0.5, 0); x.lineTo(g + 0.5, ph); x.stroke(); } for (let g = 0; g <= ph; g += S) { x.beginPath(); x.moveTo(0, g + 0.5); x.lineTo(pw, g + 0.5); x.stroke(); } }
  const P = (fx, fy) => [ox + fx * S, oy + fy * S];
  const wall = (a, b, c, d) => { x.strokeStyle = pencil ? '#6b6b6b' : '#111'; x.lineWidth = pencil ? 5 : 12; x.lineCap = 'square'; x.beginPath(); const [x1, y1] = P(a, b), [x2, y2] = P(c, d); if (pencil) { x.moveTo(x1, y1); const n = 8; for (let i = 1; i <= n; i++) x.lineTo(x1 + (x2 - x1) * i / n + (Math.random() - 0.5) * 1.5, y1 + (y2 - y1) * i / n + (Math.random() - 0.5) * 1.5); } else { x.moveTo(x1, y1); x.lineTo(x2, y2); } x.stroke(); };
  wall(0, 0, 30, 0); wall(0, 20, 30, 20); wall(0, 0, 0, 20); wall(30, 0, 30, 20);
  wall(12, 0, 12, 4); wall(12, 7, 12, 20); wall(12, 10, 30, 10); wall(21, 10, 21, 20);
  x.fillStyle = pencil ? '#555' : '#222'; x.textAlign = 'center'; x.font = (pencil ? 'italic ' : '') + '600 17px Arial';
  labels.forEach(l => { const [a, b] = P(l.x, l.y); x.fillText(l.t, a, b); });
  x.fillStyle = '#e00000'; x.beginPath(); x.arc(30, 30, 9, 0, 7); x.fill(); x.fillStyle = '#0030e0'; x.beginPath(); x.arc(pw - 30, ph - 30, 9, 0, 7); x.fill();
  const c = document.createElement('canvas'); c.width = 1300; c.height = 1000; const y = c.getContext('2d');
  y.fillStyle = '#3b2a1e'; y.fillRect(0, 0, c.width, c.height);
  y.save(); y.translate(c.width / 2, c.height / 2); y.rotate(turn * Math.PI / 180); y.drawImage(paper, -pw / 2, -ph / 2); y.restore();
  if (pencil) { const gr = y.createLinearGradient(0, 0, c.width, c.height); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)'); y.fillStyle = gr; y.fillRect(0, 0, c.width, c.height); }
  return c.toDataURL('image/png');
}
// the stand-in text reader: finds the red / blue marks, and "reads" the labels only when the picture is upright
const OCR_STUB = (labels) => ({
  recognize: async canvas => {
    const W = canvas.width, H = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, W, H).data, find = (fn) => { let sx = 0, sy = 0, n = 0; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4; if (fn(d[i], d[i + 1], d[i + 2])) { sx += x; sy += y; n++; } } return n ? { x: sx / n, y: sy / n } : null; };
    const red = find((r, g, b) => r > 180 && g < 80 && b < 80), blue = find((r, g, b) => b > 180 && r < 80 && g < 100);
    if (!red || !blue || !(red.x < blue.x && red.y < blue.y)) return [{ text: 'l|', conf: 20, x: 10, y: 10, w: 10, h: 10, line: 0 }];
    const S = 24, ox = 90, oy = 80, pw = 30 * S + 2 * ox, ph = 20 * S + 2 * oy, sx = (blue.x - red.x) / (pw - 60), sy = (blue.y - red.y) / (ph - 60);
    const out = []; labels.forEach((l, li) => { const px = red.x + (ox + l.x * S - 30) * sx, py = red.y + (oy + l.y * S - 30) * sy; const parts = l.t.split(' '); let cx = px - parts.length * 22; parts.forEach(t => { out.push({ text: t, conf: 92, x: cx, y: py - 12, w: t.length * 8, h: 14, line: li }); cx += t.length * 8 + 6; }); });
    return out;
  }
});

try {
  // ---------------------------------------------------------------- 1. start page (desktop + 390 px)
  { const { ctx, p, errs } = await open('/planbuilder/', { width: 1440, height: 900 });
    await ready(p); await p.waitForSelector('#pbe-start', { timeout: 20000 });
    const ch = await p.$$eval('#pbe-start .pbe-3 [data-go], #pbe-start .pbe-row3 [data-go]', l => l.map(b => b.dataset.go + ':' + b.textContent.trim()));   /* patch PBSIMPLE: three large choices, a quiet row under them; the tools are in More */
    ok(ch.length === 7 && ['draw', 'upload', 'photo', 'design', 'job', 'recent', 'pop3d'].every(k => ch.some(c => c.startsWith(k + ':'))) && await p.locator('#pbe-start .pbe-3 > *').count() === 3, 'start page: three large plain choices, and the job, the recent plans and the 3D of this plan under them', ch);
    ok(await p.locator('#pbe-start [data-tool]').count() === 0, 'advanced tools are not on the start page');
    ok(await p.evaluate(() => ['#btn-projects', '#btn-pbm-eb', '#btn-catalog', '#btn-rend', '#btn-pbt', '#pbf-standards'].every(q => !!document.querySelector('#pbf-panel ' + q))), '…they are all in More (templates, estimate builder, catalog …)');
    await shot(p, 'start_desktop');
    await p.click('#pbe-start [data-go="recent"]'); ok(!(await p.$eval('#pbe-start [data-recent]', e => e.hidden)), 'Open recent lists the plans in this browser');
    ok(!!(await p.$('#pbf-panel #btn-pbe-start')), '“Start page” in More brings it back');
    // Draw by hand → the setup questions first
    await p.click('#pbe-start [data-go="draw"]'); await p.waitForSelector('#pbe-setup', { timeout: 5000 });
    ok(!(await p.$('#pbe-start')) && !!(await p.$('#pbe-setup')), 'Draw by hand → a blank plan and the setup questions first');
    const rows = await p.$$eval('#pbe-setup [data-qrow]', l => l.map(r => r.dataset.qrow));
    ok(['jobType', 'scope', 'prime', 'sf', 'stories', 'roof', 'ceiling', 'flooring'].every(k => rows.includes(k)) && rows.some(k => /^wallHeight_/.test(k)), 'setup asks job type, scope, prime/sub, size, stories, wall height, roof, ceiling, flooring', rows);
    ok(await p.$eval('#pbe-setup [data-needs]', e => /Needs info/.test(e.textContent)), 'unknown answers are listed as "Needs info"');
    ok(errs.length === 0, 'no page errors (start page, desktop)', errs);
    await ctx.close(); }
  { const { ctx, p, errs } = await open('/planbuilder/', { width: 390, height: 844 });
    await ready(p); await p.waitForSelector('#pbe-start', { timeout: 20000 });
    ok(await fits(p, '#pbe-start .pbe-c'), 'start page fits a 390 px phone (no sideways scroll, every choice on screen width)');
    const big = await p.$$eval('#pbe-start .pbe-3 > .pbe-c', l => l.map(b => b.getBoundingClientRect().height));
    ok(big.every(hh => hh >= 48), 'the choices are big enough to tap (≥ 48 px)', big);
    await shot(p, 'start_phone');
    await p.click('#pbe-start [data-go="draw"]'); await p.waitForSelector('#pbe-setup');
    ok(await fits(p, '#pbe-setup .pbe-q'), 'setup questions fit 390 px');
    await shot(p, 'setup_phone');
    ok(errs.length === 0, 'no page errors (phone)', errs);
    await ctx.close(); }

  // ---------------------------------------------------------------- 2–5 in the CRM stand-in (PlanBuilder in its frame)
  { const { ctx, p, errs } = await open('/__t/crm.html', { width: 1440, height: 900 });
    let fr = null; for (let i = 0; i < 120 && !fr; i++) { await sleep(250); fr = p.frames().find(f => /\/planbuilder\//.test(f.url())); }
    await fr.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.easy && window.PlanBuilder.project, null, { timeout: 60000 });
    await fr.evaluate(() => { window.__errs = []; window.addEventListener('error', e => window.__errs.push(String(e.message))); window.__dialogs = 0; window.alert = window.confirm = window.prompt = () => { window.__dialogs++; }; });
    // a plan with a read plan set: one sheet, a wall height from the sections
    await fr.evaluate(() => { const A = window.PlanBuilder; const p = JSON.parse(JSON.stringify(A.project)); p.id = 'prj_t1'; p.name = 'Test plan'; p.planLayers = { sheets: [{ number: 'A101', title: 'FIRST FLOOR PLAN', kind: 'plan', scale: '1/4" = 1\'-0"' }, { number: 'A201', title: 'ELEVATIONS', kind: 'elevation', scale: '' }] }; p.levels[0].heightSrc = 'section A301'; p.levels[0].height = 10; delete p.setup; p.crmJob = { pid: 'J1', name: 'Demo Remodel', kind: 'job' }; A.open(p, true); });
    await fr.evaluate(() => window.PlanBuilder.easy.openSetup({}));
    await fr.waitForSelector('#pbe-setup');
    const src = await fr.$$eval('#pbe-setup [data-qrow]', l => Object.fromEntries(l.map(r => [r.dataset.qrow, (r.querySelector('.pbe-src') || {}).textContent || ''])));
    const lv = await fr.evaluate(() => window.PlanBuilder.project.levels[0].id);
    ok(src['wallHeight_' + lv] === 'from plans' && src.sf === 'from plans' && src['sheetKind_A101'] === 'from plans', 'pre-filled answers are marked "from plans"', src);
    ok(src.prime === 'Needs info' && src.ceiling === 'Needs info' && src.flooring === 'Needs info', 'what nobody said is "Needs info" — never a guess', src);
    const sc = await fr.$eval('#pbe-setup [data-qrow="sheetScale_A101"]', e => e.textContent);
    ok(/1\/4" = 1'-0"/.test(sc) && /That scale is right/.test(sc) && /measuring/.test(sc), 'scale per sheet: shows the scale it read, asks to confirm or set it by measuring', sc);
    await fr.click('#pbe-setup [data-q="sheetScale_A101"][data-v="ok"]');
    await fr.click('#pbe-setup [data-q="sheetScale_A201"][data-v="measure"]');
    await fr.fill('#pbe-setup [data-mk="sheetScale_A201"]', "10'"); await fr.fill('#pbe-setup [data-mm="sheetScale_A201"]', '2.5'); await fr.press('#pbe-setup [data-mm="sheetScale_A201"]', 'Tab');
    await fr.click('#pbe-setup [data-q="jobType"][data-v="residential"]');
    await fr.click('#pbe-setup [data-q="prime"][data-v="sub"]');
    const after = await fr.$$eval('#pbe-setup [data-qrow]', l => Object.fromEntries(l.map(r => [r.dataset.qrow, (r.querySelector('.pbe-src') || {}).textContent || ''])));
    ok(after.jobType === 'you entered' && after.prime === 'you entered' && after['sheetScale_A101'] === 'you entered' && after['sheetScale_A201'] === 'you entered', 'answers typed / picked are marked "you entered"', after);
    await shot(p, 'setup_desktop');
    await fr.click('#pbe-setup [data-save]');
    const saved = await fr.evaluate(() => { const A = window.PlanBuilder; return new Promise(r => setTimeout(() => r({ mem: A.project.setup, ls: JSON.parse(localStorage.getItem('pb_prj_' + A.project.id) || 'null') }), 1600)); });
    const stored = await fr.evaluate(async () => { const st = await import('./js/store.js'); const x = st.loadProject(window.PlanBuilder.project.id); return x && x.setup; });
    ok(saved.mem && saved.mem.done && saved.mem.answers.prime.value === 'sub' && saved.mem.answers['sheetScale_A201'].value.startsWith('set:') && saved.mem.answers.sf.src === 'plans', 'answers saved on the plan, pre-fills kept with where they came from', saved.mem && Object.keys(saved.mem.answers));
    ok(stored && stored.answers && stored.answers.jobType && stored.answers.jobType.value === 'residential', 'saved with the plan (re-opened from this browser it has them)');
    // reuse: reopen setup → still answered
    await fr.evaluate(() => window.PlanBuilder.easy.openSetup({})); await fr.waitForSelector('#pbe-setup');
    ok(await fr.$eval('#pbe-setup [data-q="prime"][data-v="sub"]', e => e.getAttribute('aria-pressed') === 'true'), 'answers are reused next time');
    await fr.click('#pbe-setup [data-x]');

    // 3. the estimate asks one line where unsure
    await fr.evaluate(() => window.PlanBuilder.setView('estimate')); await sleep(600);
    const ask = await fr.$$eval('#pbe-ask [data-iq]', l => l.map(x => x.dataset.iq + '|' + x.querySelector('.t').textContent));
    ok(ask.some(a => a.startsWith('ceiling|')) && ask.some(a => a.startsWith('flooring|')), 'the estimate asks one-line questions where it is unsure (ceiling, flooring)', ask);
    await fr.selectOption('#pbe-ask [data-iq="ceiling"] select', 'act'); await fr.click('#pbe-ask [data-iq="ceiling"] [data-iset]'); await sleep(400);
    ok(await fr.evaluate(() => { const a = window.PlanBuilder.project.setup.answers.ceiling; return a && a.value === 'act' && a.src === 'you'; }), 'an inline answer is saved as "you entered"');
    ok(!(await fr.$('#pbe-ask [data-iq="ceiling"]')), 'the answered question goes away');
    // the first estimate of a plan with no answers: it opens at once, its questions stand in it with a button to all of them (patch PBSIMPLE: no sheet over the numbers)
    await fr.evaluate(async () => { const A = window.PlanBuilder; await A.setView('plan'); A.easy.noAuto = false; const p = JSON.parse(JSON.stringify(A.project)); p.id = 'prj_auto'; delete p.setup; A.open(p, true); await A.setView('estimate'); });
    await fr.waitForSelector('#pbe-ask [data-isetup]', { timeout: 5000 }).catch(() => {});
    ok(await fr.evaluate(() => { const h = document.querySelector('.est-head'), a = document.getElementById('pbe-ask'); return !document.getElementById('pbe-setup') && !!a && /Needs info: [1-9]/.test(a.textContent) && h.getBoundingClientRect().top < a.getBoundingClientRect().top && !!window.PlanBuilder.project.setup.asked; }), 'the first estimate opens at once and asks its setup questions in it, under the name');
    await fr.click('#pbe-ask [data-isetup]'); ok(!!(await fr.waitForSelector('#pbe-setup [data-qrow="jobType"]', { timeout: 5000 }).catch(() => null)), '…one tap opens all the setup questions'); await fr.click('#pbe-setup [data-x]');
    ok(await fr.evaluate(async () => { const A = window.PlanBuilder; await A.setView('plan'); await A.setView('estimate'); const s = !document.getElementById('pbe-setup'); A.easy.noAuto = true; return s; }), '…and no sheet comes by itself on the next estimate');

    // 4. Pop out 3D: asks first, then builds at the entered height
    await fr.evaluate(() => { const A = window.PlanBuilder; const p = JSON.parse(JSON.stringify(A.project)); p.id = 'prj_t2'; p.name = 'Basic plan'; delete p.planLayers; delete p.setup; p.roofs = []; const L = p.levels[0]; delete L.heightSrc; L.height = 9; L.walls = []; L.rooms = []; L.openings = []; L.items = []; A.open(p, true); });
    await fr.evaluate(async () => { const M = await import('./js/model.js'); const A = window.PlanBuilder, L = A.level; M.setDrawPhase('new'); const pts = M.rectPts(0, 0, 14, 12), pts2 = M.rectPts(14, 0, 10, 12); M.addRoom(L, pts, { name: 'Living' }); M.wallsForRoom(L, pts, A.project.settings); M.addRoom(L, pts2, { name: 'Bedroom' }); M.wallsForRoom(L, pts2, A.project.settings); A.commit('test rooms'); });
    await fr.evaluate(() => window.PlanBuilder.easy.popOut3D()); await fr.waitForSelector('#pbe-setup');
    const q3d = await fr.$$eval('#pbe-setup [data-qrow]', l => l.map(r => r.dataset.qrow));
    ok(q3d.some(k => /^wallHeight_/.test(k)) && q3d.includes('roof') && q3d.length <= 3, 'Pop out 3D asks only what the 3D needs and the plans don\'t say (wall height, roof)', q3d);
    const lv2 = await fr.evaluate(() => window.PlanBuilder.level.id);
    await fr.fill(`#pbe-setup [data-q="wallHeight_${lv2}"]`, "8'"); await fr.press(`#pbe-setup [data-q="wallHeight_${lv2}"]`, 'Tab');
    await fr.click('#pbe-setup [data-q="roof"][data-v="none"]');
    await fr.click('#pbe-setup [data-save]');
    await fr.waitForFunction(() => window.PlanBuilder.view === '3d' && window.PlanBuilder.view3d && document.getElementById('pbe-3dbar'), null, { timeout: 30000 });
    await sleep(1200);
    const h3 = await fr.evaluate(() => { const v = window.PlanBuilder.view3d; let top = -1e9; v.root.updateMatrixWorld(true); v.root.traverse(o => { if (o.isMesh && o.userData.pick && o.userData.pick.kind === 'wall' && o.geometry) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); top = Math.max(top, b.max.y); } }); return { top, lh: window.PlanBuilder.level.height, roofs: window.PlanBuilder.project.roofs.length }; });
    ok(Math.abs(h3.top - 8) < 0.05 && h3.lh === 8 && h3.roofs === 0, '🧊 the 3D opens from the basic plan at the entered wall height (8\')', h3);
    const bar = await fr.$eval('#pbe-3dbar', e => e.textContent);
    ok(/assumed: Wall height 8'/.test(bar) && /change/.test(bar), 'the 3D labels "assumed: Wall height 8\' — change" (an answer the person entered)', bar);
    await shot(p, '3d_desktop');

    // 5. walk at eye height; moves
    const rid = await fr.evaluate(() => window.PlanBuilder.level.rooms.find(r => r.name === 'Living').id);
    await fr.evaluate(r => window.PlanBuilder.easy.startWalk(r), rid); await sleep(500);
    const c0 = await fr.evaluate(() => { const c = window.PlanBuilder.view3d.camera.position; return { x: c.x, y: c.y, z: c.z }; });
    ok(Math.abs(c0.y - 5.4) < 0.01 && c0.x > 0 && c0.x < 14, 'walk mode starts in the picked room at eye height (5\'5" under an 8\' ceiling)', c0);
    await fr.focus('body').catch(() => {}); await p.keyboard.down('KeyW'); await fr.waitForFunction(c => { const q = window.PlanBuilder.view3d.camera.position; return Math.hypot(q.x - c.x, q.z - c.z) > 0.5; }, c0, { timeout: 8000 }).catch(() => {}); await p.keyboard.up('KeyW');   /* held until he has moved: a busy computer draws few steps a second */
    const c1 = await fr.evaluate(() => { const c = window.PlanBuilder.view3d.camera.position; return { x: c.x, y: c.y, z: c.z }; });
    ok(Math.hypot(c1.x - c0.x, c1.z - c0.z) > 0.5 && Math.abs(c1.y - 5.4) < 0.01, 'W walks forward at eye height', { c0, c1 });
    await shot(p, 'walk_desktop');
    // record along a path
    await fr.evaluate(() => { window.PlanBuilder.easy.close('pbe-vid'); });
    const before = await p.evaluate(() => ({ posts: window.__T.jobs[0].portalPosts.length, stored: window.__T.stored.length }));
    await fr.evaluate(() => window.PlanBuilder.easy.record([{ x: 4, y: 6 }, { x: 10, y: 6 }, { x: 18, y: 6 }]));
    await fr.waitForFunction(() => window.PlanBuilder.easy.recording && window.PlanBuilder.easy.recording.state === 'done', null, { timeout: 60000 });
    const rec = await fr.evaluate(() => ({ size: window.PlanBuilder.easy.recording.size, type: window.PlanBuilder.easy.recording.type }));
    ok(rec.size > 1000 && /^video\//.test(rec.type), 'recording the walk-through makes a non-empty video in Chromium', rec);
    ok(!!(await fr.$('#pbe-vid [data-dl][download]')), 'the video can be downloaded');
    const mid = await p.evaluate(() => ({ posts: window.__T.jobs[0].portalPosts.length, stored: window.__T.stored.length }));
    ok(mid.posts === before.posts && mid.stored === before.stored, 'nothing is sent by itself after recording');
    // send — estimator (staff by role)
    await fr.click('#pbe-vid [data-send]'); await fr.waitForSelector('#pbe-send');
    await shot(p, 'send_desktop');
    ok(await fr.$eval('#pbe-send [data-post]', b => !b.disabled), 'an estimator (by role) may send');
    await fr.click('#pbe-send [data-post]');
    await fr.waitForFunction(() => /Posted/.test((document.querySelector('#pbe-send [data-sst]') || {}).textContent || ''), null, { timeout: 20000 });
    const post = await p.evaluate(() => window.__T.jobs[0].portalPosts.slice(-1)[0]);
    ok(post && /^pp_walk_/.test(post.id) && post.walk && /^video\//.test(post.walk.type) && post.files.length === 1 && /jpe?g/.test(post.files[0].type), 'Send goes through the portal-post path (project.portalPosts: poster + video)', post);
    ok(post && !/\$|price|qty|quantity|takeoff/i.test(JSON.stringify(post)), 'the post has no prices, quantities or takeoff', post);
    // a field tech (not staff for sends, by role) is refused at the CRM
    await p.evaluate(() => { window.__T.email = 'tech@example.test'; });
    const tech = await fr.evaluate(async () => { const B = window.parent._gcPBEST; return { role: B.walkRole(), r: await B.postWalk('J1', { video: new Blob(['x'.repeat(2000)], { type: 'video/webm' }), text: 'hi' }) }; });
    ok(tech.role === '' && tech.r.ok === false, 'a role without send rights is refused by the CRM (roles, never names)', tech);
    await p.evaluate(() => { window.__T.email = 'est@example.test'; });
    await fr.evaluate(() => { window.PlanBuilder.easy.close('pbe-send'); window.PlanBuilder.easy.close('pbe-vid'); });

    // 6. photo of a printed plan → existing plan → remodel
    await fr.evaluate(([stub, labels]) => { window.__pbeOCR = (new Function('return (' + stub + ')'))()(labels); }, [OCR_STUB.toString(), PLAN_LABELS]);
    const photo = await fr.evaluate(`(${makePhoto.toString()})({ turn: 182, labels: ${JSON.stringify(PLAN_LABELS)} })`);
    await fr.evaluate(() => window.PlanBuilder.easy.openPhoto());
    await fr.evaluate(async (url) => { const img = new Image(); await new Promise(r => { img.onload = r; img.src = url; }); await window.PlanBuilder.easy.photoImage(img, 'Demo plan photo.png'); }, photo);
    const ph1 = await fr.evaluate(() => { const S = window.PlanBuilder.easy.photo; return { turn: S.turn, skew: S.skew, labels: S.labels.length, k: S.k, w: S.base.width, h: S.base.height, rooms: S.plan && S.plan.rooms.map(r => r.name + ':' + Math.round(r.area)), walls: S.plan && S.plan.walls.length }; });
    ok(ph1.turn === 180, 'the upside-down photo is turned upright from the words', ph1);
    ok(Math.abs(Math.abs(ph1.skew) - 2) < 0.6, 'the tilt is straightened', ph1);
    ok(ph1.w < 1200 && ph1.h < 900, 'the table around the paper is cropped off', ph1);
    ok(ph1.labels >= 2 && ph1.k > 0, 'room sizes read from the words set the scale', ph1);
    const conf = await fr.$eval('#pbe-photo [data-scale-auto]', e => e.textContent).catch(() => '');
    ok(/Is that right\?/.test(conf), 'the scale from the labels is shown for the person to confirm', conf);
    await fr.click('#pbe-photo [data-sc="yes"]');
    ok(ph1.rooms && ph1.rooms.some(r => /^Bedroom:2[2-5]\d$/.test(r)), 'the 12\' × 20\' bedroom traces at about 240 SF', ph1.rooms);
    await shot(p, 'photo_traced');
    // tap a wall to drop it, tap again to keep it
    const n0 = await fr.evaluate(() => window.PlanBuilder.easy.photo.plan.walls.length);
    const wpt = await fr.evaluate(() => { const S = window.PlanBuilder.easy.photo, w = S.plan.walls[0]; return { x: (w.a.x + w.b.x) / 2 / S.k, y: (w.a.y + w.b.y) / 2 / S.k }; });
    await fr.evaluate(q => window.PlanBuilder.easy.photoTap(q), wpt);
    ok(await fr.evaluate(() => window.PlanBuilder.easy.photo.removed.size === 1), 'tapping a traced wall drops it');
    await fr.evaluate(q => window.PlanBuilder.easy.photoTap(q), wpt);
    ok(await fr.evaluate(() => window.PlanBuilder.easy.photo.removed.size === 0), 'tapping it again keeps it');
    await fr.click('#pbe-photo [data-use]'); await sleep(500);
    const ex = await fr.evaluate(() => { const L = window.PlanBuilder.level; return { walls: L.walls.length, existing: L.walls.filter(w => w.phase === 'existing').length, rooms: L.rooms.map(r => r.name), remodel: !!document.getElementById('pbe-rm'), photo: !!window.PlanBuilder.project.planPhoto }; });
    ok(ex.walls >= 6 && ex.existing === ex.walls && ex.remodel && ex.photo, 'the traced plan becomes the EXISTING plan and remodel mode opens', ex);
    // remodel: remove the wall between the two right-hand rooms → join; convert; split
    const wid = await fr.evaluate(() => { const L = window.PlanBuilder.level; const w = L.walls.filter(w => Math.abs(w.a.y - w.b.y) < 0.5).map(w => ({ w, len: Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), y: w.a.y })).sort((a, b) => a.len - b.len); const ys = L.walls.flatMap(w => [w.a.y, w.b.y]); const mid = (Math.min(...ys) + Math.max(...ys)) / 2; const c = L.walls.find(w => Math.abs(w.a.y - w.b.y) < 0.5 && Math.abs(w.a.y - mid) < 1.5); return c && c.id; });
    ok(!!wid, 'found the interior wall to take out');
    await fr.evaluate(id => window.PlanBuilder.select({ kind: 'wall', id }), wid); await sleep(150);
    await fr.click('#pbe-rm [data-r="rmwall"]'); await sleep(300);
    const wd = await fr.evaluate(id => window.PlanBuilder.level.walls.find(w => w.id === id).phase, wid);
    ok(wd === 'demo', 'Remove wall marks it demolished (dashed red), it is not deleted');
    const rq = await fr.evaluate(async () => { const SU = await import('./js/pbsetup.js'); return SU.needsInfo(window.PlanBuilder.project).filter(n => n.group === 'Remodel').map(n => n.key); });
    ok(rq.some(k => /^loadBearing_/.test(k)) && rq.includes('ceilingHeight'), 'remodel questions ask (never assume) whether the wall is load-bearing, and the ceiling height', rq);
    const rmBar = await fr.$eval('#pbe-rm', e => e.textContent);
    if (/Join them as/.test(rmBar)) { await fr.click('#pbe-rm [data-join="Master bedroom"]'); await sleep(300); }
    const rid2 = await fr.evaluate(() => { const L = window.PlanBuilder.level; const r = L.rooms.filter(r => r.phase !== 'demo').sort((a, b) => b.points.length - a.points.length || 0)[0]; const big = L.rooms.slice().sort((a, b) => { const A = x => Math.abs(x.points.reduce((s, p, i, P) => s + p.x * P[(i + 1) % P.length].y - P[(i + 1) % P.length].x * p.y, 0) / 2); return A(b) - A(a); })[0]; return big.id; });
    await fr.evaluate(id => window.PlanBuilder.select({ kind: 'room', id }), rid2); await sleep(150);
    await fr.click('#pbe-rm [data-r="split"]'); await fr.waitForSelector('#pbe-split');
    ok(await fr.$eval('#pbe-split [data-sz]', e => /Office: .+ × .+ · Master bath: .+ × .+/.test(e.textContent)), 'split: a draggable line shows the two room sizes (office / master bath)');
    const box = await fr.$eval('#pbe-split [data-scv]', c => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const sz0 = await fr.$eval('#pbe-split [data-sz]', e => e.textContent);
    await p.mouse.move(0, 0);
    await fr.evaluate(b => { const c = document.querySelector('#pbe-split [data-scv]'); const ev = (t, x) => c.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: b.y + b.h / 2, pointerId: 1, bubbles: true })); ev('pointerdown', b.x + b.w * 0.4); ev('pointermove', b.x + b.w * 0.35); ev('pointerup', b.x + b.w * 0.35); }, box);
    const sz1 = await fr.$eval('#pbe-split [data-sz]', e => e.textContent);
    ok(sz0 !== sz1, 'dragging the line changes the sizes', { sz0, sz1 });
    await fr.click('#pbe-split [data-apply]'); await sleep(400);
    const after2 = await fr.evaluate(() => { const L = window.PlanBuilder.level; return { rooms: L.rooms.map(r => r.name + (r.remodel ? '*' : '')), newWalls: L.walls.filter(w => w.phase === 'new').length, split: window.PlanBuilder.project.setup.answers.splitLine }; });
    ok(after2.rooms.includes('Office*') && after2.rooms.includes('Master bath*') && after2.newWalls >= 1 && after2.split && after2.split.src === 'you', 'split puts in the new wall and two new rooms; the split line is saved as an answer', after2);
    const lst = await fr.evaluate(async () => { const SU = await import('./js/pbsetup.js'); return SU.changeList(window.PlanBuilder.project); });
    ok(lst.some(c => c.kind === 'remove-wall') && lst.some(c => c.kind === 'add-wall') && lst.some(c => c.kind === 'convert') && lst.every(c => c.labor === 'Sub needed' && !('price' in c)), 'the list of changes: removed / new walls, converted rooms — labor "Sub needed", no prices', lst.map(c => c.text));
    const fx = await fr.evaluate(async () => { const SU = await import('./js/pbsetup.js'); return SU.questionsFor(window.PlanBuilder.project).map(q => q.key); });
    ok(fx.includes('fixtures'), 'a new bath asks which fixtures are wanted (shower / tub / vanity / toilet)', fx);
    await fr.evaluate(() => window.PlanBuilder.select(null)); await sleep(200);
    await shot(p, 'remodel_existing_vs_new');
    await fr.click('#pbe-rm [data-r="list"]'); await fr.waitForSelector('#pbe-changes');
    ok(await fr.$eval('#pbe-changes', e => /Remove wall/.test(e.textContent) && /Sub needed/.test(e.textContent) && !/\$\s?\d/.test(e.textContent)), 'the changes sheet shows the list, no dollar amounts');
    await fr.evaluate(() => window.PlanBuilder.easy.close('pbe-changes'));
    // 3D of the new design (asks the wall height again for this plan: it is a new plan)
    await fr.click('#pbe-rm [data-r="3d"]'); await fr.waitForSelector('#pbe-setup');
    const lv3 = await fr.evaluate(() => window.PlanBuilder.level.id);
    await fr.fill(`#pbe-setup [data-q="wallHeight_${lv3}"]`, "8'"); await fr.press(`#pbe-setup [data-q="wallHeight_${lv3}"]`, 'Tab');
    await fr.click('#pbe-setup [data-q="roof"][data-v="none"]'); await fr.click('#pbe-setup [data-save]');
    await fr.waitForFunction(() => window.PlanBuilder.view === '3d' && document.getElementById('pbe-3dbar'), null, { timeout: 30000 }); await sleep(1500);
    await shot(p, '3d_new_layout');
    ok(await fr.evaluate(() => window.PlanBuilder.view3d.opts.phaseView === 'after'), 'the 3D shows the new design (finished: removed walls gone)');

    // 7. pencil sketch on grid paper
    await fr.evaluate(() => { window.__pbeOCR = { recognize: async () => [] }; });   // handwriting: nothing read → ask
    const pencil = await fr.evaluate(`(${makePhoto.toString()})({ pencil: true, grid: true, turn: 1.5, labels: ${JSON.stringify(PLAN_LABELS)} })`);
    await fr.evaluate(() => window.PlanBuilder.easy.openPhoto());
    await fr.evaluate(async (url) => { const img = new Image(); await new Promise(r => { img.onload = r; img.src = url; }); await window.PlanBuilder.easy.photoImage(img, 'Pencil sketch.png'); }, pencil);
    const pg = await fr.evaluate(() => { const S = window.PlanBuilder.easy.photo; return { grid: S.grid, k: S.k, walls: S.px.walls.length }; });
    ok(pg.grid >= 20 && pg.grid <= 28 && !pg.k, 'grid paper found (square ≈ 24 px); no scale guessed', pg);
    ok(await fr.$eval('#pbe-photo [data-gridq]', e => /each square/.test(e.textContent) && /Needs info/.test(e.textContent)), 'it asks "each square is how big?"');
    await fr.fill('#pbe-photo [data-gridft]', "1'"); await fr.click('#pbe-photo [data-gridset]');
    const pg2 = await fr.evaluate(() => { const S = window.PlanBuilder.easy.photo; return { grid: S.grid, segs: S.det.segs.length, dark: S.det.dark, thick: S.det.minThick, pxw: S.px.walls.length, k: S.k, walls: S.plan && S.plan.walls.length, w: S.plan && Math.max(...S.plan.walls.flatMap(w => [w.a.x, w.b.x])) - Math.min(...S.plan.walls.flatMap(w => [w.a.x, w.b.x])) }; });
    ok(pg2.k > 0 && pg2.walls >= 4 && Math.abs(pg2.w - 30) < 2, 'the pencil sketch is cleaned up and traced to scale (30\' wide)', pg2);
    await shot(p, 'pencil_traced');
    await fr.evaluate(() => window.PlanBuilder.easy.close('pbe-photo'));

    const fe = await fr.evaluate(() => ({ errs: window.__errs, dialogs: window.__dialogs }));
    ok(fe.dialogs === 0, 'no alert / confirm / prompt');
    ok(fe.errs.length === 0 && errs.length === 0, 'no page errors (CRM stand-in)', fe.errs.concat(errs));
    await ctx.close(); }

  // ---------------------------------------------------------------- 390 px: the 3D bar and the send sheet fit
  { const { ctx, p, errs } = await open('/planbuilder/?nostart=1', { width: 390, height: 844 });
    await ready(p);
    await p.evaluate(async () => { const M = await import('./js/model.js'); const A = window.PlanBuilder; const p0 = M.newProject('Phone plan'); A.open(p0, true); const L = A.level; const pts = M.rectPts(0, 0, 12, 10); M.addRoom(L, pts, { name: 'Bedroom' }); M.wallsForRoom(L, pts, A.project.settings); A.commit('room'); });
    await p.evaluate(() => window.PlanBuilder.easy.popOut3D()); await p.waitForSelector('#pbe-setup');
    const lv = await p.evaluate(() => window.PlanBuilder.level.id);
    await p.fill(`#pbe-setup [data-q="wallHeight_${lv}"]`, "9'"); await p.press(`#pbe-setup [data-q="wallHeight_${lv}"]`, 'Tab');
    await p.click('#pbe-setup [data-q="roof"][data-v="gable"]'); await sleep(200);
    ok(!!(await p.$('#pbe-setup [data-qrow="roofPitch"]')), 'a gable roof asks its pitch (not assumed)');
    await p.fill('#pbe-setup [data-q="roofPitch"]', '6'); await p.press('#pbe-setup [data-q="roofPitch"]', 'Tab');
    await p.click('#pbe-setup [data-save]');
    await p.waitForFunction(() => window.PlanBuilder.view === '3d' && document.getElementById('pbe-3dbar'), null, { timeout: 30000 }); await sleep(1500);
    ok(await fits(p, '#pbe-3dbar button'), '3D bar fits 390 px');
    ok(await p.evaluate(() => window.PlanBuilder.project.roofs.length === 1 && window.PlanBuilder.project.roofs[0].pitch === 6), 'the roof is made from the answers (gable 6/12)');
    await shot(p, '3d_phone');
    await p.evaluate(() => window.PlanBuilder.easy.startWalk(window.PlanBuilder.level.rooms[0].id)); await sleep(600);
    ok(await p.evaluate(() => !document.getElementById('walk-pad').hidden), 'walk on a phone: the ▲ ▼ ⟲ ⟳ pad shows');
    await shot(p, 'walk_phone');
    ok(errs.length === 0, 'no page errors (phone 3D)', errs);
    await ctx.close(); }
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
await br.close(); srv.close();
console.log(`\nPBEASY: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
