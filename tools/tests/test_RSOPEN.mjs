/* RSOPEN: RoofScout from the CRM's menu on a computer. What a person does: opens it while the outside map library is slow or blocked.
   Before the patch: an empty view until that library came. Made-up data; every request outside this machine is answered here or held.
   Run: node tools/tests/test_RSOPEN.mjs [build folder] ; SHOTS=folder for pictures */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2] || '.'), SHOTS = process.env.SHOTS || '';
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const PARENT = `<!doctype html><meta charset="utf-8"><body style="margin:0"><script>var S={access_token:'a',refresh_token:'r',email:'pat@staff.test',uid:'u1',expires_at:4102444800,role:'admin',roleKnown:true};
window.__GC_AUTH__={session:function(){return S},fresh:function(){return Promise.resolve(S)},isAdmin:function(){return true}};</script><iframe src="/roofscout/" style="width:100%;height:95vh;border:0"></iframe>`;
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split(/[?#]/)[0]); if (p === '/crm') { r.setHeader('content-type', 'text/html'); return r.end(PARENT); }
  if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.statusCode = 404; return r.end('{}'); } r.setHeader('content-type', TY[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const O = 'http://127.0.0.1:' + srv.address().port;
let bad = 0; const ok = (n, v, x) => { console.log((v ? 'PASS ' : 'FAIL ') + n + (v ? '' : ' — ' + JSON.stringify(x).slice(0, 300))); if (!v) bad++; };
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
const held = []; let hold = true;
await pg.route(u => !String(u).startsWith(O), rt => { const u = rt.request().url(); if (/unpkg/.test(u)) { if (hold) { held.push(rt); return; } return rt.abort(); } if (/supabase/.test(u)) return rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: /gc_staff/.test(u) ? JSON.stringify([{ email: 'pat@staff.test', name: 'Pat Staff', role: 'admin', active: true }]) : '[]' }); return rt.abort(); });
const see = () => { const f = pg.frames().find(x => /roofscout/.test(x.url())); return f ? f.evaluate(() => ({ t: document.body ? document.body.innerText.replace(/\s+/g, ' ').trim() : '', app: !!document.getElementById('app') && !document.getElementById('app').hidden, bar: document.querySelector('.topbar') ? getComputedStyle(document.querySelector('.topbar')).backgroundColor : '' })).catch(() => ({ t: '' })) : { t: '' }; };
await pg.goto(O + '/crm', { waitUntil: 'commit' }); const sl = ms => new Promise(r => setTimeout(r, ms));
let s = {}; for (let i = 0; i < 25 && !(s.t && (s.app || i > 20)); i++) { await sl(300); s = await see(); }
ok('1 the map library is slow: RoofScout is not an empty view', (s.t || '').length > 20, s);
ok('2 its sections are there (Map, Leads, Calls)', s.app && /Leads/.test(s.t) && /Calls/.test(s.t), s);
ok('3 where the map goes it says it is loading', /Loading the map/.test(s.t), s);
ok('4 its top bar is light', s.bar === 'rgb(255, 255, 255)', s.bar);
const fr = pg.frames().find(x => /roofscout/.test(x.url())); if (SHOTS) await pg.screenshot({ path: SHOTS + '/roofscout_desk.png' }).catch(() => {});
if (s.app) { await fr.click('[data-tab="leads"]'); await sl(400); ok('5 the Leads list opens without the map', !!(await fr.$('#lead-q')), await see()); await fr.click('[data-tab="map"]'); } else ok('5 the Leads list opens without the map', false, s);
hold = false; for (const r of held) await r.abort().catch(() => {}); await sl(900); s = await see();
ok('6 the library never comes: the page says so and still works', /needs an internet connection/.test(s.t || ''), s); ok('7 no page error', !errs.length, errs);
console.log(bad ? bad + ' failed' : 'ALL PASS'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
