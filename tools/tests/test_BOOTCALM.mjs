// test_BOOTCALM.mjs [repo] — patch BOOTCALM (owner 12/22, speed): while the page is still being read, the screen / badge add-ons' repeating checks,
// delayed one-shots and page watchers wait; saves / sync keep running; everything starts when the page is read. A slow server, made-up page.
import fs from 'fs'; import path from 'path'; import http from 'http'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(process.argv[2] || '.'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const block = /<script id="gc-patch-quiet">[\s\S]*?<\/script>/.exec(html)[0];
let bad = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i))); if (!c) bad++; };
const T = (id, k) => `<script id="${id}">setInterval(function(){ N.${k}++; }, 100); setTimeout(function(){ N.${k}1++; }, 1000);
  new MutationObserver(function(ms){ N.${k}M++; ms.forEach(function(m){ [].forEach.call(m.addedNodes, function(x){ if (x.id === 'panel') N.${k}P++; }); }); }).observe(document.body, { childList: true });</script>`;
const srv = http.createServer((q, r) => {
  r.writeHead(200, { 'content-type': 'text/html' });
  r.write('<!doctype html><html><body><script>window.N={a:0,a1:0,aM:0,aP:0,s:0,s1:0,sM:0,sP:0};</script>' + block + T('gc-patch-nav2', 'a') + T('gc-patch-saves', 's') + '<div>' + ' '.repeat(2000) + '</div>');
  let n = 0; const iv = setInterval(() => { r.write('<script>window.x' + n + '=1;</script>\n'); if (++n === 10) r.write('<div id="panel">p</div>'); if (n === 20) { clearInterval(iv); r.end('<script>window.atEnd=JSON.parse(JSON.stringify(N));</script></body></html>'); } }, 100);
});
await new Promise(r => srv.listen(0, r));
const b = await chromium.launch(), url = 'http://localhost:' + srv.address().port;
const open = async off => {
  const c = await b.newContext(); if (off) await c.addInitScript(() => localStorage.setItem('gc_bootcalm_off', '1'));
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'load' }); const end = await p.evaluate(() => atEnd); await p.waitForTimeout(1600);
  const after = await p.evaluate(() => N); await c.close(); return { end, after, errs };
};
const [on, off] = await Promise.all([open(false), open(true)]);
ok(on.end.a === 0 && on.end.a1 === 0, '1 a screen add-on does not tick while the page is being read', on.end);
ok(on.end.s > 8 && on.end.s1 === 1, '2 a save add-on keeps ticking', on.end);
ok(on.after.a > 5, '3 the add-on ticks once the page is read', on.after);
ok(on.after.a1 === 1, '4 its delayed one-shot runs once, not lost and not twice', on.after);
ok(on.end.aP === 1, '5 its watcher still sees a real panel added while opening', on.end);
ok(on.end.aM < on.end.sM, '6 its watcher is not woken for code arriving', on.end);
ok(off.end.a > 8 && off.end.aM > on.end.aM, '7 the off switch puts it back as before', off.end);
ok(!on.errs.length && !off.errs.length, '8 no page errors', on.errs.concat(off.errs));
/* the page-watcher governor: 60 watchers waiting on a busy screen ask once together, and each still runs once afterwards */
const gov = /<script>\s*\/\* ===== MutationObserver governor[\s\S]*?<\/script>/.exec(html)[0];
const p2 = await (await b.newContext()).newPage(); await p2.goto('about:blank');
await p2.setContent('<body><script>window.cb=0;(function(){var s=window.setTimeout;window.setTimeout=function(f,m){return s.call(window,function(){cb++;return f();},m);};})();</script>' + gov + '<script>window.R=[];window.__GC_IS_ACTIVE__=true;for(let i=0;i<60;i++){R[i]=0;new MutationObserver(function(m){R[i]+=m.length;}).observe(document.body,{childList:true});}</script></body>');
await p2.waitForTimeout(500); await p2.evaluate(() => { R.fill(0); document.body.appendChild(document.createElement('p')); }); await p2.waitForTimeout(400);
const g1 = await p2.evaluate(async () => { cb = 0; await new Promise(r => { const t = performance.now(); (function f(){ performance.now() - t > 1000 ? r() : requestAnimationFrame(f); })(); }); return { cb, ran: R.filter(x => x).length }; });
await p2.evaluate(() => { window.__GC_IS_ACTIVE__ = false; }); await p2.waitForTimeout(700); const g2 = await p2.evaluate(() => R);
ok(g1.cb <= 8, '9 sixty waiting watchers wake the phone at most 8 times a second (it was 300)', g1);
ok(g1.ran === 0, '10 nothing runs while the person is busy, as before', g1);
ok(g2.every(x => x >= 1), '11 every watcher runs once the person is done, none lost', g2.filter(x => !x).length);
await b.close(); srv.close(); console.log(bad ? 'BOOTCALM ' + bad + ' FAILED' : 'BOOTCALM all passed'); process.exit(bad ? 1 : 0);
