// PLANPIC (found while testing takeoffs, 12/25): a plan brought in as a PICTURE, as one PDF page or as a DXF was treated as if a person had drawn it:
// its walls, floors and doors went into the estimate with no "Not proven" mark. Now they wait for a person like every other sheet the computer reads.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PLANPIC.mjs      (made-up plan; nothing leaves this computer)
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else fail++; console.log((c ? '  ok  ' : '  FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 600))); };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(ROOT, u); if (u.endsWith('/')) f = path.join(f, 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); return fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port;
const AUTH = 'export async function requireSignIn(){ document.body.classList.remove("locked"); return true; } export function signOut(){} export function signedInEmail(){ return "est@example.test"; } export function gateNeeded(){ return false; }';

// the plan: a 56 x 32 ft house drawn with thick walls, as a picture and as a DXF
const W = [[0, 0, 56, 0], [56, 0, 56, 32], [56, 32, 0, 32], [0, 32, 0, 0], [0, 18, 56, 18], [22, 0, 22, 18], [36, 18, 36, 32]], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'planpic-'));
const g = (c, v) => c + '\n' + v + '\n', line = (a, b, c, d) => g(0, 'LINE') + g(8, 'A-WALL') + g(10, a) + g(20, b) + g(11, c) + g(21, d);
const face = ([a, b, c, d]) => b === d ? line(a, b + 0.25, c, d + 0.25) + line(a, b - 0.25, c, d - 0.25) : line(a + 0.25, b, c + 0.25, d) + line(a - 0.25, b, c - 0.25, d);
const dxf = path.join(tmp, 'house.dxf'), png = path.join(tmp, 'house.png');
fs.writeFileSync(dxf, g(0, 'SECTION') + g(2, 'HEADER') + g(9, '$INSUNITS') + g(70, 2) + g(0, 'ENDSEC') + g(0, 'SECTION') + g(2, 'ENTITIES') + W.map(face).join('') + g(0, 'ENDSEC') + g(0, 'EOF'));
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const ctx = await br.newContext({ viewport: { width: 1360, height: 900 } }), errs = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await ctx.route('**/planbuilder/js/auth.js', r => r.fulfill({ body: AUTH, contentType: 'text/javascript' }));
  await ctx.route(/\/\.netlify\/functions\//, r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false}' }));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/planbuilder/?nostart=1'); await p.waitForFunction(() => window.PlanBuilder && window.PlanBuilder.project, null, { timeout: 60000 });
  const b64 = await p.evaluate(walls => {
    const c = document.createElement('canvas'), k = 18; c.width = 60 * k + 80; c.height = 36 * k + 80; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#000'; x.lineWidth = 9; x.lineCap = 'square';
    walls.forEach(([a, b, d, e]) => { x.beginPath(); x.moveTo(60 + a * k, 60 + b * k); x.lineTo(60 + d * k, 60 + e * k); x.stroke(); });
    return c.toDataURL('image/png').split(',')[1]; }, W);
  fs.writeFileSync(png, Buffer.from(b64, 'base64'));
  const say = () => p.evaluate(async () => {
    const A = window.PlanBuilder, T = await import('/planbuilder/js/takeoff.js'), t = A.takeoffNow ? A.takeoffNow() : A.takeoff, L = (t.lines || []).filter(l => l.qty > 0);
    return { walls: A.level.walls.length, read: T.floorRead(A.level), out: T.noSizesOut(A.level), n: L.length, open: L.filter(l => !T.waits(l)).map(l => [l.name || l.desc, l.qty]).slice(0, 6), src: A.level.planSrc || null }; });
  for (const [what, file, width] of [['a picture', png, "56'"], ['a DXF drawing', dxf, '']]) {
    await p.evaluate(() => window.PlanBuilder.showImport()); await p.setInputFiles('#imp-file', file);
    await p.waitForFunction(() => { const w = document.querySelector('#imp-work'); return w && !w.hidden; }, null, { timeout: 60000 }); await p.waitForTimeout(700);
    if (width) { await p.fill('#imp-width', width); await p.waitForTimeout(600); }
    await p.evaluate(() => { const c = document.querySelector('#imp-3d'); if (c && c.checked) c.click(); document.querySelector('#imp-go').click(); });
    await p.waitForFunction(() => !document.querySelector('#imp-go'), null, { timeout: 30000 }); await p.waitForTimeout(500);
    const s = await say(); ok(s.walls >= 5, `${what}: the walls are drawn`, s);
    ok(s.read && s.out, `${what}: nobody has checked it: no size of it goes out by itself`, s);
    ok(!s.open.length, `${what}: every amount waits (Not proven / Needs measuring)`, s);
    p.evaluate(() => { const A = window.PlanBuilder; return A.okWalls([A.level.id]); }).catch(() => {}); await p.waitForTimeout(500);
    const b = await p.$('#pb-ask-ok'); if (b) await b.click().catch(() => {}); await p.waitForTimeout(400);
    const s2 = await say(); ok(!s2.read && s2.open.length > 0, `${what}: a person says the walls were checked: the amounts are given`, s2);
  }
  ok(!errs.length, 'no page errors', errs); await ctx.close();
  // the rough model from a photo with no width typed
  const { roughFromImage } = await import(path.join(ROOT, 'planbuilder/js/rough.js')), TK = await import(path.join(ROOT, 'planbuilder/js/takeoff.js'));
  const w = 1100, h = 700, d = new Uint8ClampedArray(w * h * 4).fill(255), px = v => v * 18 + 60;
  W.forEach(([a, b, c, e]) => { for (let y = px(Math.min(b, e)) - 4; y <= px(Math.max(b, e)) + 4; y++) for (let x = px(Math.min(a, c)) - 4; x <= px(Math.max(a, c)) + 4; x++) { const i = (y * w + x) * 4; d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; } });
  const R = roughFromImage({ width: w, height: h, data: d }, {}), L = R.project && R.project.levels[0];
  ok(L && L.walls.length >= 5 && TK.noSizesOut(L) && /guess/i.test(((L.wallsRead || {}).why || []).join(' ')), 'rough model from a photo with no width: held, says the size is a guess', L && L.wallsRead);
} catch (e) { ok(false, 'the run', String(e).slice(0, 500)); } finally { await br.close(); srv.close(); }
console.log(`test_PLANPIC: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
