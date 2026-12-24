/* test_CACHEFIX.mjs [repo] — the CRM opened a second time must not download its program files again (12/24: Chrome fetched all of them, about 10 MB, each time).
   Reads the real _headers file, puts them together as Netlify does (every matching block, the later one wins per name) and opens a page twice in a real Chrome. Offline. */
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright'), root = path.resolve(process.argv[2] || '.'); let bad = 0, n = 0;
const ok = (g, t, x) => { n++; if (!g) bad++; console.log(g ? '  ok  ' : '  FAIL', t, g ? '' : JSON.stringify(x)); };
const B = []; let cur = null; for (const l of fs.readFileSync(path.join(root, '_headers'), 'utf8').split('\n')) { if (/^\s*(#|$)/.test(l)) continue; if (!/^\s/.test(l)) { cur = { p: l.trim(), h: [] }; B.push(cur); } else { const i = l.indexOf(':'); cur.h.push([l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]); } }
const hit = (p, u) => p.endsWith('*') ? u.startsWith(p.slice(0, -1)) : p === u, H = u => { const o = {}; B.filter(b => hit(b.p, u)).forEach(b => b.h.forEach(([k, v]) => { o[k] = v; })); return o; };
const got = {}, srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; got[u] = (got[u] || 0) + 1; const h = H(u); delete h['content-security-policy']; delete h['strict-transport-security'];
  r.writeHead(200, Object.assign(h, { 'content-type': u.endsWith('.js') ? 'text/javascript' : 'text/html' })); r.end(u.endsWith('.js') ? '1;' : '<script src="/gcb/a1.js"></script><script src="/pascal3d/assets/b2.js"></script><script src="/fieldwatch.js"></script>'); });
await new Promise(d => srv.listen(0, '127.0.0.1', d)); const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch(), c = await b.newContext();
for (let i = 0; i < 2; i++) { const p = await c.newPage(); await p.goto(url, { waitUntil: 'load' }); await p.close(); }
ok(got['/gcb/a1.js'] === 1, 'opened twice: a program file (/gcb) comes down once', got); ok(got['/pascal3d/assets/b2.js'] === 1, 'the same for the 3D model page', got);
ok(got['/'] === 2, 'the page itself is asked for each time (a new version shows at once)', got); ok(got['/fieldwatch.js'] === 2, 'a file without a hash in its name is asked for each time', got);
for (const u of ['/', '/index.html', '/version.txt', '/crm-push-sw.js', '/portal.html', '/portal-app.js', '/subportal/index.html']) ok(/no-cache|no-store/.test(H(u)['cache-control'] || ''), u + ' is still never kept without a check', H(u));
await b.close(); srv.close(); console.log((bad ? 'CACHEFIX: ' + bad + ' failed of ' : 'CACHEFIX: all passed ') + n); process.exit(bad ? 1 : 0);
