// Photo-quality still of any room: exports the scene from the built page and renders it offline with Blender Cycles.
//   node webdesigner/tools/render.mjs "space=kitchen&style=scandi" out.jpg [width] [height] [samples]
// Needs: playwright (global), Blender as a Python module (BLENDER_SITE, default /dev/shm/gcbl/site), python3.13.
// Work files go to WORK (default /dev/shm/gcbl/work). Nothing here runs in the public page.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..', 'dist'), WORK = process.env.WORK || '/dev/shm/gcbl/work', SITE = process.env.BLENDER_SITE || '/dev/shm/gcbl/site';
const [, , query = 'space=kitchen', out = 'still.jpg', w = '720', h = '450', samples = '64'] = process.argv; fs.mkdirSync(WORK, { recursive: true });
const name = query.replace(/[^a-z0-9]+/gi, '_'), glb = path.join(WORK, name + '.glb'), metaFile = path.join(WORK, name + '.json');
if (!process.env.REUSE || !fs.existsSync(glb)) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.gltf': 'model/gltf+json' };
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: +w, height: +h }, acceptDownloads: true }); pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await pg.goto('http://localhost:' + srv.address().port + '/?bare=1&q=mid&' + query, { timeout: 120000 }); await pg.waitForFunction(() => window.__gc && window.__gc.done, null, { timeout: 300000 }); await pg.waitForTimeout(1500);
  const [dl, meta] = await Promise.all([pg.waitForEvent('download', { timeout: 300000 }), pg.evaluate(async () => { const r = await window.__gc.Engine.exportScene(); const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = 'room.glb'; document.body.appendChild(a); a.click(); return r.meta; })]);
  await dl.saveAs(glb); fs.writeFileSync(metaFile, JSON.stringify(meta)); await b.close(); srv.close(); console.log('exported', glb, (fs.statSync(glb).size / 1048576).toFixed(1) + ' MB');
}
const r = spawnSync('nice', ['-n', '10', 'python3.13', path.join(here, 'render_blender.py'), glb, metaFile, path.resolve(out), w, h, samples, path.join(root, 'assets', 'hdr')], { env: Object.assign({}, process.env, { PYTHONPATH: SITE }), stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 26 });
console.log((r.stdout || '').split('\n').filter((l) => /^GC |Error|Traceback|error/i.test(l)).slice(-12).join('\n')); if (r.status) console.log((r.stderr || '').slice(-1500));
