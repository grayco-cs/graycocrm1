// test_ADDJOBPHONE.mjs <build-dir> — the owner, 12/23, iPhone on the road: "Everything is very slow and can't add into in here, it's froze" (＋ Add job).
// An admin's iPhone (slow processor, office-size made-up data, storage nearly full, 400 kbps) opens the app, taps ＋ Add job right away and types every
// box: each letter shows within half a second, the form and what is typed stay, the page never stands still for over a second, the job is made.
import { pathToFileURL } from 'url'; import fs from 'fs';
const build = process.argv[2], RATE = +(process.env.RATE || 4), H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const src = fs.readFileSync(new URL('./test_APPLAG.mjs', import.meta.url), 'utf8');   /* the same office-size data, iPhone and weak line */
const part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const { seed, INIT, LINE, ADMIN } = new Function('H', 'JSONx', part('const ADMIN =', '/* ── a weak line') + '\nconst KBPS = 400, LAT = 300;\n' + part('const LINE =', 'async function line(r)') + '\nreturn { seed, INIT, LINE, ADMIN };')(H);
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 1200))); };
const sleep = H.sleep; let c;
try {
  seed(); c = await H.computer('Phone', { build, mobile: true, init: LINE + ';' + INIT }); const p = c.page();
  ok(await H.signIn(c, ADMIN, 60000), 'the admin signs in on the phone'); await sleep(12000);
  await c.ev(() => sessionStorage.setItem('__line', '1'));
  const cdp = await c.ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  if (process.env.PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); }
  const t0 = Date.now(); await p.reload({ waitUntil: 'commit', timeout: 60000 });
  const btn = '[data-pmf-a="addjob"],[data-a="addjob"],[data-ra-a="addjob"],[data-fh="addjob"]';
  ok(!!(await H.waitFor(c, b => !![...document.querySelectorAll(b)].find(e => e.offsetWidth), btn, 90000)), 'the Home shows ＋ Add job'); console.log('    after ' + (Date.now() - t0) + ' ms');
  if (process.env.PROF) await cdp.send('Profiler.start');
  /* a finger, not a script: tap where it is; what is really under the finger is noted */
  const finger = async (sel, arg) => { const r = await c.ev(b => { const e = [...document.querySelectorAll(b)].find(x => x.offsetWidth); if (!e) return null; const q = e.getBoundingClientRect(); if (q.top < 60 || q.bottom > innerHeight - 90) e.scrollIntoView({ block: 'center' }); const k = e.getBoundingClientRect(), x = k.left + k.width / 2, y = k.top + k.height / 2, h = document.elementFromPoint(x, y); return { x, y, hit: !!h && (h === e || e.contains(h)), top: h ? h.tagName + '#' + h.id + '.' + String(h.className).slice(0, 40) : '' }; }, sel); if (r) await p.touchscreen.tap(r.x, r.y); return r; };
  await c.ev(() => { window.__gap = []; let l = performance.now(); const f = () => { const n = performance.now(); if (n - l > 400) window.__gap.push([Math.round(l / 1000), Math.round(n - l)]); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  /* who takes the cursor: every tap, focus and blur with the code that did it */
  await c.ev(() => { const F = window.__foc = [], t = () => Math.round(performance.now()), d = e => e ? (e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 24)) : String(e), st = () => String(new Error().stack).split('\n').slice(3, 9).map(x => x.trim().replace(/^at /, '').replace(/http:\/\/app\.local\//, '')).join(' < ');
    ['focusin', 'focusout'].forEach(k => window.addEventListener(k, e => { if (F.length < 400) F.push([t(), k, d(e.target), d(e.relatedTarget), st()]); }, true));
    ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'click'].forEach(k => { window.addEventListener(k, e => { const r = [t(), k, d(e.target)]; if (F.length < 400) F.push(r); setTimeout(() => { if (e.defaultPrevented) r.push('PREVENTED'); }, 0); if (k !== 'click') { const pd = e.preventDefault.bind(e); e.preventDefault = () => { r.push('prevented by ' + st()); pd(); }; const sp = e.stopImmediatePropagation.bind(e); e.stopImmediatePropagation = () => { r.push('stopped by ' + st()); sp(); }; } }, { capture: true, passive: false }); }); });
  const k0 = Date.now(), t1 = await finger(btn); ok(t1 && t1.hit, 'nothing lies over the ＋ Add job button', t1);
  ok(!!(await H.waitFor(c, () => !!document.getElementById('gc-aj-name'), null, 30000)), 'the form opens'); const op = Date.now() - k0; ok(op < 1500, 'within 1.5 s of the tap', op); const miss = [];
  const T = [['name', 'Tess Roadside'], ['phone', '9015550177'], ['addr', '77 Made Up Ln'], ['scope', 'new gutters front and back']], slow = [], lost = [];
  const from = await c.ev(() => performance.now());
  const loop = async (id, txt) => { await c.ev(i => { const e = document.getElementById('gc-aj-' + i); if (e) e.value = ''; }, id); const f = await finger('#gc-aj-' + id); await sleep(250); if (!f || !f.hit) miss.push([id, f]); let so = '';
    for (const ch of txt) { so += ch; const k = Date.now(); await p.keyboard.type(ch); const v = await c.ev(i => new Promise(r => requestAnimationFrame(() => { const e = document.getElementById('gc-aj-' + i); r(e ? [e.value, document.activeElement === e] : null); })), id); const ms = Date.now() - k; if (ms > 500) slow.push([id, ch, ms]); if (!v || v[0] !== so) { lost.push([id, so, v]); if (!v) return; so = v[0]; } await sleep(90); } };
  for (const [id, t] of T) await loop(id, t);
  while (Date.now() - t0 < 60000 && !lost.length) { await loop('email', 'tess@example.com'); await sleep(1500); }   /* the first minute after opening */
  const lt = (await c.ev(f => window.__al.lt.filter(x => x[0] >= f), from)).filter(x => x[1] > 1000);
  if (process.env.PROF) { const { profile } = await cdp.send('Profiler.stop'); fs.writeFileSync(process.env.PROF, JSON.stringify(profile)); }
  if (process.env.GC_SHOTS) await p.screenshot({ path: process.env.GC_SHOTS + '/addjob_phone.png' });
  ok(!miss.length, 'a tap on a box lands in the box', miss.slice(0, 5)); console.log('    stood still (at second, ms): ' + JSON.stringify(await c.ev(() => window.__gap)));
  ok(!lost.length, 'every letter stays in its box, and the form stays', lost.slice(0, 6)); if (lost.length) console.log('    cursor: ' + JSON.stringify(await c.ev(x => window.__foc.slice(0, 40), 0)).slice(0, 6000)); ok(slow.length <= 3 && !slow.some(x => x[2] > 1000), 'every letter shows within half a second', slow); ok(!lt.length, 'the page never stands still for over a second', lt);
  await finger('[data-go]');
  ok(!!(await H.waitFor(c, () => (window._crm.projects || []).some(x => x && x.address === '77 Made Up Ln' && x.client === 'Tess Roadside'), null, 20000)), 'Add job → the job is in the CRM');
  ok(!!(await H.waitFor(c, () => !document.getElementById('gc-aj-name'), null, 20000)), 'and the form closes');
  ok(!(await c.ev(() => window.__al.err)).length, 'no page errors', await c.ev(() => window.__al.err));
} catch (e) { ok(false, 'the run went through', String(e && e.stack || e).slice(0, 600)); }
if (c) await c.close().catch(() => {}); console.log(fail ? 'ADDJOBPHONE ' + pass + '/' + (pass + fail) + ' FAILED' : 'ADDJOBPHONE ' + pass + '/' + pass); process.exit(fail ? 1 : 0);
