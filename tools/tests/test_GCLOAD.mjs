// patch GCLOAD (owner 12/25: "If there's any loading screen it should load with GrayCo logo (without construction services)", "animated"):
// opens every site the way it is on a slow signal (the page's own files never arrive) and looks at what is on the screen.
//   node tools/tests/test_GCLOAD.mjs [repo-dir] [shots-dir]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const root = path.resolve(process.argv[2] || '.'), shots = process.argv[3]; if (shots) fs.mkdirSync(shots, { recursive: true });
let bad = 0, n = 0; const t = (name, ok, more) => { n++; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || more == null ? '' : ' -> ' + String(more).slice(0, 260))); };
const TY = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png' };
let hold = () => false; const open = new Set();
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; if (hold(u)) { open.add(r); return; }
  const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': (TY[path.extname(f).slice(1)] || 'application/octet-stream') + (/html|js|css/.test(f) ? '; charset=utf-8' : '') });
  if (u === '/index.html') { const s = fs.readFileSync(f, 'utf8'), i = s.indexOf('<body', s.indexOf('\n</head>')); r.write(s.slice(0, s.indexOf('>', i) + 1) + '<p>…</p>'); open.add(r); return; }   // the CRM's page is still arriving
  r.end(fs.readFileSync(f)); });
await new Promise((k) => srv.listen(0, '127.0.0.1', k)); const base = 'http://127.0.0.1:' + srv.address().port;
const CASES = [['crm', '/index.html', () => false], ['portal', '/portal.html?t=made-up-for-the-test', (u) => /functions|portal-/.test(u)], ['bids', '/subportal/index.html', (u) => /subportal\/assets/.test(u)],
  ['planbuilder', '/planbuilder/index.html', (u) => /planbuilder\/js/.test(u)], ['3d', '/pascal3d/index.html?lead=made-up-for-the-test', (u) => /pascal3d\/assets\/.*js/.test(u)]];
const b = await chromium.launch();
for (const [name, url, h] of CASES) for (const phone of [false, true]) {
  hold = h; const c = await b.newContext(phone ? { ...devices['iPhone 14'], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }), p = await c.newPage(), tag = name + (phone ? ' phone' : ' computer');
  /* the CRM on a phone: somebody who is already signed in (their page never shows the sign-in form; a signed-out phone goes straight to it) */
  if (name === 'crm' && phone) await p.addInitScript(() => { const f = () => { const y = document.createElement('style'); y.textContent = ':is(html, body) > :not(body):has(#gc-auth-email){display:none!important}'; document.documentElement.appendChild(y); }; if (document.documentElement) f(); else new MutationObserver((m, o) => { if (document.documentElement) { o.disconnect(); f(); } }).observe(document, { childList: true }); });
  await p.route((x) => x.origin !== base, (x) => x.abort()); p.goto(base + url, { waitUntil: 'commit' }).catch(() => {}); await p.waitForSelector('.gclogo', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1300);
  const s = await p.evaluate(() => { const l = [...document.querySelectorAll('.gclogo')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 150 && r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(e).visibility === 'visible'; }), e = l[0]; if (!e) return { count: l.length };
    const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), L = [...e.querySelectorAll('.gclr,.gcll')];
    return { count: l.length, parts: L.length, mid: Math.abs(r.left + r.width / 2 - document.documentElement.clientWidth / 2), top: !!top && (e.contains(top) || top.contains(e)), run: L.every((x) => x.getAnimations().some((a) => a.playState === 'running')), words: e.textContent.replace(/<style>|\.gclogo.*$/gs, '') + (e.getAttribute('aria-label') || ''), wide: document.documentElement.scrollWidth <= innerWidth + 1 }; }).catch((e) => ({ err: e.message }));
  t(tag + ': one GrayCo logo on the screen, in the middle, nothing on top', s.count === 1 && s.mid < 12 && s.top && s.wide, JSON.stringify(s)); t(tag + ': it draws itself (3 roof lines, 6 letters)', s.parts === 9 && s.run, JSON.stringify(s)); t(tag + ': without "Construction Services"', s.words === 'GrayCo', s.words);
  if (shots) { const g = await c.newCDPSession(p), im = await Promise.race([g.send('Page.captureScreenshot', { format: 'png' }), new Promise((k) => setTimeout(k, 8000))]); t(tag + ': the screen is painted', !!im); if (im) fs.writeFileSync(path.join(shots, tag.replace(' ', '_') + '.png'), Buffer.from(im.data, 'base64')); } for (const r of open) r.destroy(); open.clear(); await Promise.race([c.close().catch(() => {}), new Promise((k) => setTimeout(k, 4000))]);
}
await b.close(); srv.closeAllConnections(); srv.close(); console.log('GCLOAD ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
