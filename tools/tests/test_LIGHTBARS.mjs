// test_LIGHTBARS.mjs <build-dir> — patches LIGHTBARS + PORTALLIGHT (owner 12/27, pick 2): the dark left menu, the dark top bars and the dark top of the
// customer / sub portal are light; dark readable words, the page you are on clearly marked, the logo readable. Made-up data, no live site.
//   A. the CRM on a computer: menu, top bar, tab search.   C. the portal, phone and computer (portal.html alone, its server calls answered with nothing).
// Usage: node tools/tests/test_LIGHTBARS.mjs <dir with index.html>   (SHOTS=dir for pictures, ONLY=ABC)
import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs'; import http from 'http'; import { createRequire } from 'module';
const BUILD = path.resolve(process.argv[2] || '.'), ONLY = process.env.ONLY || 'BC' /* A (light menu) went with patch NAVYBACK: test_NAVYBACK */, SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* in the page: [contrast, light background?] of an element's own words */
const KIT = `window.__c = (function(){ var px = function(c){ var m = String(c).match(/[\\d.]+/g) || [0,0,0,0]; return [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1]; }, lum = function(c){ var f = function(v){ v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  var bg = function(e){ for (; e; e = e.parentElement) { var s = getComputedStyle(e); if (/gradient/.test(s.backgroundImage)) { var g = s.backgroundImage.match(/rgba?\\([^)]+\\)/g); if (g) return px(g[g.length - 1]); } var c = px(s.backgroundColor); if (c[3] > .5) return c; } return [255, 255, 255, 1]; };
  return function(e){ var b = lum(bg(e)), f = lum(px(getComputedStyle(e).color)); return { cr: +((Math.max(b, f) + .05) / (Math.min(b, f) + .05)).toFixed(2), light: b > .7, t: (e.innerText || '').trim().slice(0, 30) }; }; })()`;
try {
  if (ONLY.includes('A')) {
    const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
    const EM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley'), at = new Date().toISOString(); H.resetCloud();
    H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: EM, role: 'Admin', payType: 'owner', active: true }]);
    H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen Job', client: 'Pat Sample', address: '1 Demo St, Memphis, TN 38103', status: 'active', type: 'Remodel', createdAt: at, updatedAt: at }]);
    const c = await H.computer('Desk', { build: BUILD }); await H.signIn(c, EM, 45000); for (let i = 0, last = -1; i < 12; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
    await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && !!window._setView && !!document.querySelector('aside nav button'), null, 60000); await sleep(5000);
    await c.ev(() => window._setView('projects')); await sleep(3000); await c.ev(KIT);
    const m = await c.ev(() => { const b = [...document.querySelectorAll('aside nav button')].filter(x => x.offsetParent), on = b.filter(x => /inset/.test(getComputedStyle(x).boxShadow)); return { n: b.length, low: b.map(window.__c).filter(x => x.cr < 4.5 || !x.light), on: on.map(x => [x.innerText.trim(), getComputedStyle(x).fontWeight, getComputedStyle(x).boxShadow]), side: window.__c(document.querySelector('aside')) }; });
    ok(m.side.light, 'A1 the left menu is light', m.side); ok(m.n > 15 && !m.low.length, 'A2 every menu line: dark words on light (4.5 to 1 or better), ' + m.n + ' lines', m.low.slice(0, 6));
    ok(m.on.length === 1 && /Projects/.test(m.on[0][0]) && +m.on[0][1] >= 700, 'A3 the page you are on: one line, gold bar, bold', m.on);
    const tb = await c.ev(() => ['#gc-topbar', '#_masterSearch', '#gc-navsearch'].map(s => { const e = document.querySelector(s); return e ? [s, window.__c(e)] : [s, null]; })); ok(tb.every(x => !x[1] || x[1].light), 'A4 the top bar, the search bar and the tab search are light', tb);
    const co = await c.ev(async () => { const C = window._gcCo, was = C.filter(), out = []; for (const x of C.list()) { C.setFilter(x.id); await new Promise(r => setTimeout(r, 1200)); const e = document.querySelector('[data-gc-co-brand]'), s = e && [...e.querySelectorAll('div,span')].filter(d => !d.children.length && d.textContent.indexOf(x.short) >= 0)[0]; out.push([x.short, s ? window.__c(s) : null]); } C.setFilter(was); return out; });
    ok(co.length === 3 && co.every(x => x[1] && x[1].light && x[1].cr >= 4.5), 'A4b the company name under the logo reads, each of the 3', co); await sleep(1500);
    await c.page().click('#gc-navsearch'); await c.page().keyboard.type('sched', { delay: 30 }); await sleep(600); const r = await c.ev(() => [...document.querySelectorAll('#gc-navsearch-results .gc-nsr-item')].map(window.__c)); ok(r.length > 0 && r.every(x => x.light && x.cr >= 4.5), 'A5 the search results are readable', r.slice(0, 4));
    if (SHOTS) await c.page().screenshot({ path: SHOTS + '/light_menu_desk.jpg', type: 'jpeg', quality: 75 }); ok(!c.errs || !c.errs.length, 'A6 no page errors', (c.errs || []).slice(0, 3)); await c.close();
  }
  if (ONLY.includes('B')) {   /* the superintendent's phone: the Site Book title was white on the light page */
    const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
    const EM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-sbiffle'), at = new Date().toISOString(); H.resetCloud();
    H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'other@example.test', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Super', email: EM, role: 'Superintendent', title: 'Superintendent', active: true }]);
    H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen Job', client: 'Pat Sample', address: '1 Demo St, Memphis, TN 38103', superintendent: 'Demo Super', status: 'active', type: 'Remodel', createdAt: at, updatedAt: at }]);
    const c = await H.computer('Phone', { build: BUILD, mobile: true, init: `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} })()` }); await H.signIn(c, EM, 45000); for (let i = 0, last = -1; i < 20; i++) { const o = await c.ev(() => document.getElementById('gc-boot-cover') || !window._setView ? -2 : performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(3000); }
    await sleep(5000); await c.ev(() => { document.querySelectorAll('#_gcJobDash').forEach(x => x.remove()); window._setView('sitebook'); }); await H.waitFor(c, () => { const h = document.querySelector('#gc-rp-sb .sb-hd h2'); return h && h.offsetParent; }, null, 40000); await sleep(3000); await c.ev(KIT);
    const h = await c.ev(() => { const e = document.querySelector('#gc-rp-sb .sb-hd h2'); return e ? window.__c(e) : null; }); ok(h && h.cr >= 4.5, 'B1 phone, superintendent: the Site Book title reads', h); await c.close();
  }
  if (ONLY.includes('C')) {
    const { chromium } = createRequire(import.meta.url)('playwright'), T = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css' };
    const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split(/[?#]/)[0]), f = path.join(BUILD, p); if (p.startsWith('/.netlify')) { r.setHeader('content-type', 'application/json'); return r.end('{"ok":false}'); } if (!f.startsWith(BUILD) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(''); } r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
    await new Promise(k => srv.listen(0, '127.0.0.1', k)); const O = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch();
    for (const [k, w, h] of [['phone', 390, 844], ['computer', 1280, 800]]) {
      const pg = await b.newPage({ viewport: { width: w, height: h } }); await pg.route(u => !String(u).startsWith(O), x => x.abort()); await pg.goto(O + '/portal.html', { waitUntil: 'load' }); await sleep(1500); await pg.evaluate(KIT);
      const v = await pg.evaluate(async () => { const hd = document.querySelector('header'), im = hd.querySelector('img.logo'), cv = document.createElement('canvas'); for (const s of ['.hello', '.hbtns', 'header [hidden]']) document.querySelectorAll(s).forEach(e => { e.hidden = false; });
        cv.width = im.naturalWidth; cv.height = im.naturalHeight; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height).data; let on = 0, dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { on++; if (d[i] + d[i + 1] + d[i + 2] < 300) dark++; }
        const nav = document.createElement('nav'); nav.className = 'tabs'; nav.innerHTML = '<button aria-selected="true">Home</button><button aria-selected="false">Papers</button>'; document.body.appendChild(nav);
        const st = document.createElement('div'); st.className = 'sheet-top'; st.innerHTML = '<b>Paper</b><button class="x">x</button>'; document.body.appendChild(st); const Z = document.createElement('div'); Z.innerHTML = '<button class="lang">English</button><button class="out">Sign out</button>'; hd.appendChild(Z);
        const o = { head: window.__c(hd), words: [...hd.querySelectorAll('a,button,b,.sm,span')].filter(e => e.innerText && e.innerText.trim()).map(window.__c), logo: on ? dark / on : 0, tab: window.__c(nav.children[0]), tabs: [getComputedStyle(nav.children[0]).backgroundColor, getComputedStyle(nav.children[1]).backgroundColor, getComputedStyle(nav.children[0]).color, getComputedStyle(nav.children[1]).color], sheet: window.__c(st), x: window.__c(st.querySelector('.x')), theme: document.querySelector('meta[name="theme-color"]').content }; nav.remove(); st.remove(); Z.remove(); return o; });
      ok(v.head.light && v.head.cr >= 4.5, 'C1 portal, ' + k + ': the top is light with dark words', v.head); ok(!v.words.filter(x => x.cr < 4.5).length, 'C2 ' + k + ': every word and button in the top reads', v.words.filter(x => x.cr < 4.5)); ok(v.logo > .95, 'C3 ' + k + ': the logo is dark on the light top', v.logo);
      ok(v.tab.cr >= 4.5 && v.tab.light && (v.tabs[0] !== v.tabs[1] || v.tabs[2] !== v.tabs[3]), 'C4 ' + k + ': the tab you are on is marked and reads', v.tabs); ok(v.sheet.light && v.sheet.cr >= 4.5 && v.x.cr >= 4.5, 'C5 ' + k + ': the bar over an open paper is light', [v.sheet, v.x]); ok(/^#fff/i.test(v.theme), 'C6 ' + k + ': the phone\'s own bar matches', v.theme);
      if (SHOTS) await pg.screenshot({ path: SHOTS + '/light_portal_' + k + '.jpg', type: 'jpeg', quality: 75 }); await pg.close();
    }
    await b.close(); srv.close();
  }
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + (e && e.stack || e)); }
console.log(`LIGHTBARS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
