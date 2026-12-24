// swharness.mjs — the offline harness (lib/wN/harness_demo.mjs) with a working service worker on a secure address: computer(…, { sw: true, https: true })
// and onStatic(fn): fn(url) → { path | body, contentType, status, headers } or null (the build folder's file). The copy is made in a temp folder at each run,
// so there is one harness to keep. Made-up data only; nothing leaves the machine.
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../wN'), SRC = path.join(DIR, 'harness_demo.mjs');
export async function load(){
  let t = fs.readFileSync(SRC, 'utf8'); const rep = (a, b) => { if (t.split(a).length !== 2) throw new Error('swharness: not found once: ' + a.slice(0, 60)); t = t.replace(a, () => b); };
  rep("serviceWorkers: 'block'", "serviceWorkers: opt.sw ? 'allow' : 'block'");
  rep("page.goto('http://app.local/'", "page.goto((opt.https ? 'https' : 'http') + '://app.local/'");
  rep("from './scopestore_fake.mjs'", 'from ' + JSON.stringify(pathToFileURL(path.join(DIR, 'scopestore_fake.mjs')).href));
  rep("      let p = decodeURIComponent(u.pathname); if (p === '/' || p.endsWith('/')) p += 'index.html';", "      { const s = STATIC ? await STATIC(u, rq, A) : null; if (s) return s.abort ? r.abort('internetdisconnected') : r.fulfill(s.path ? { status: s.status || 200, path: s.path, contentType: s.contentType, headers: s.headers } : { status: s.status || 200, body: s.body, contentType: s.contentType, headers: s.headers }); }\n      let p = decodeURIComponent(u.pathname); if (p === '/' || p.endsWith('/')) p += 'index.html';");
  t = t.split('import.meta.url').join(JSON.stringify(pathToFileURL(SRC).href)) + '\nlet STATIC = null; export function onStatic(f){ STATIC = f; }\n';
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'swh-')), f = path.join(d, 'h.mjs'); fs.writeFileSync(f, t);
  try { return await import(pathToFileURL(f).href); } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
