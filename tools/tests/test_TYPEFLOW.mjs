// test_TYPEFLOW.mjs <build-dir> — owner 12/23: "You should be able to enter information in boxes. What are you testing if it's not the flow of the company."
// The everyday phone forms, the way people use them: the app just opened, a slow phone (x4), 400 kbps. Each button on the Home is tapped with a finger; in what
// opens, the boxes that show are tapped the moment they are drawn and typed in. Checks: something opens, the boxes stay where they are (a box that moves under
// the finger is a missed tap), every tap puts the cursor in, every letter stays. Nothing is sent. Env: WHO=admin|pm, RATE.
import { pathToFileURL } from 'url'; import fs from 'fs';
const build = process.argv[2], RATE = +(process.env.RATE || 4), H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const src = fs.readFileSync(new URL('./test_APPLAG.mjs', import.meta.url), 'utf8'), part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const { seed, INIT, LINE, ADMIN, PM } = new Function('H', 'JSONx', part('const ADMIN =', '/* ── a weak line') + '\nconst KBPS = 400, LAT = 300;\n' + part('const LINE =', 'async function line(r)') + '\nreturn { seed, INIT, LINE, ADMIN, PM: typeof PM === "undefined" ? null : PM };')(H);
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const sleep = H.sleep, who = process.env.WHO === 'pm' && PM ? PM : ADMIN; let c;
try {
  seed(); c = await H.computer('Phone', { build, mobile: true, init: LINE + ';' + INIT }); const p = c.page();
  ok(await H.signIn(c, who, 60000), 'signed in on the phone'); await sleep(12000);
  await c.ev(() => sessionStorage.setItem('__line', '1'));
  const cdp = await c.ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await p.reload({ waitUntil: 'commit', timeout: 60000 });
  const HOME = '#_gcJobPick .gc-ra-top button';
  ok(!!(await H.waitFor(c, b => [...document.querySelectorAll(b)].filter(e => e.offsetWidth).length > 3, HOME, 90000)), 'the Home is there');
  const idOf = e => (e.getAttribute('data-pmf-a') || e.getAttribute('data-ra-a') || e.getAttribute('data-gcne') || e.getAttribute('data-fa') || '') + '|' + (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const list = () => c.ev(([b, f]) => { const id = eval(f); return [...document.querySelectorAll(b)].filter(e => e.offsetWidth).map(id); }, [HOME, '(' + idOf + ')']);
  let btns = await list(); console.log('    on the Home: ' + btns.join(' · '));
  if (process.env.ONLY) btns = btns.filter(b => new RegExp(process.env.ONLY, 'i').test(b));
  const tap = async (x, y) => { await p.touchscreen.tap(x, y); };
  let boxes = 0, forms = 0; const tEnd = Date.now() + +(process.env.MS || 85000);
  for (const b of btns) {
    if (Date.now() > tEnd) { console.log('    (time) not reached: ' + b); continue; }
    /* back on the Home, as Back would */
    await c.ev(() => { document.querySelectorAll('body > .gc-fh-sheet, body > .gc-ra-sheet').forEach(x => x.remove()); for (let i = 0; i < 6 && window._gcNavLayers && window._gcNavLayers().filter(e => e.id !== '_gcJobPick').length; i++) window._gcNavBack(); const h = document.querySelector('#gc-fh-tabs [data-t="home"]'); if (h) h.click(); });
    await H.waitFor(c, b => [...document.querySelectorAll(b)].filter(e => e.offsetWidth).length > 3, HOME, 12000); await sleep(500);
    const at = await c.ev(([h, f, want]) => { const id = eval(f), e = [...document.querySelectorAll(h)].filter(e => e.offsetWidth).find(e => id(e) === want) || [...document.querySelectorAll(h)].filter(e => e.offsetWidth).find(e => id(e).split('|')[0] === want.split('|')[0] && want[0] !== '|'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return { x, y, hit: !!t && (t === e || e.contains(t)), top: t && (t.id || t.className) }; }, [HOME, '(' + idOf + ')', b]);
    if (!at) { console.log('    gone from the Home: ' + b); continue; }
    if (!at.hit) ok(false, b + ' — nothing lies over the button', at);
    await c.ev(() => { window.__pos = new Map(); window.__mv = []; const s0 = performance.now(), base = new Set([...document.querySelectorAll('input,textarea,select')]); window.__new = () => [...document.querySelectorAll('input,textarea')].filter(e => !base.has(e) && !/^(hidden|checkbox|radio|file|range|color|button|submit|date|time|datetime-local|month)$/.test(e.type) && !e.readOnly && !e.disabled && e.offsetWidth > 30 && getComputedStyle(e).visibility !== 'hidden');
      const st = window.__tk = {}; const f = () => { if (window.__tk !== st) return; const act = document.activeElement; window.__new().slice(0, 6).forEach(e => { const y = Math.round(e.getBoundingClientRect().top), o = window.__pos.get(e); if (o === undefined) window.__pos.set(e, y); else if (Math.abs(o - y) > Math.max(14, e.offsetHeight * 0.55)) { if (!window.__scr) window.__mv.push([Math.round(performance.now() - s0), e.id || e.placeholder || e.name, o, y]); window.__pos.set(e, y); } }); requestAnimationFrame(f); }; f(); window.__scr = 0; });
    await tap(at.x, at.y);
    const got = await H.waitFor(c, () => window.__new().length > 0, null, 4000);
    if (!got) { console.log('    no box to type in: ' + b); continue; }
    forms++; const bad = [];
    for (let i = 0; i < 3; i++) {
      const q = await c.ev(i => { const L = window.__new(), e = L[i]; if (!e) return null; window.__cur = e; let r = e.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 100) { window.__scr = 1; e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect(); } const x = r.left + Math.min(r.width / 2, 120), y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return { x, y, n: e.id || e.placeholder || e.name || e.className, t: e.type, v: e.value, hit: t === e || (t && (t.contains(e) || e.contains(t))), top: t && (t.id || String(t.className).slice(0, 40)) }; }, i);
      if (!q) break; boxes++; await tap(q.x, q.y); await sleep(120); const w = /^(number|tel)$/.test(q.t) ? '12' : 'Tess';
      for (const ch of w) { await p.keyboard.type(ch); await sleep(50); } await sleep(150);
      const v = await c.ev(() => { const e = window.__cur, a = document.activeElement; return { v: e.isConnected ? e.value : (a && a.placeholder && a.placeholder === e.placeholder ? a.value : '(box replaced)'), on: a === e, act: a && (a.tagName + '#' + a.id) }; });
      if (!String(v.v).replace(/\D/g, w === '12' ? '' : '$&').includes(w)) bad.push([q.n, q.hit ? '' : 'covered by ' + q.top, v]);
      await c.ev(() => { window.__scr = 0; window.__pos = new Map(); });
    }
    const mv = await c.ev(() => { const m = window.__mv; window.__tk = null; return m; });
    ok(!bad.length, b + ' — typing goes in', bad); ok(!mv.filter(m => m[0] < 700 || !/^receipt/.test(b)).length, b + ' — the boxes stay put', mv);
  }
  console.log('    forms ' + forms + ', boxes typed in ' + boxes); ok(boxes > 0, 'boxes were typed in');
  ok(!(c.errors || []).length, 'no page errors', c.errors);
} catch (e) { ok(false, 'the run went through', String(e && e.stack || e).slice(0, 600)); }
if (c) await c.close().catch(() => {}); console.log(fail ? 'TYPEFLOW ' + pass + '/' + (pass + fail) + ' FAILED' : 'TYPEFLOW ' + pass + '/' + pass); process.exit(fail ? 1 : 0);
