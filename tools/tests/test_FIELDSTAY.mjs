// test_FIELDSTAY.mjs <build-dir> — the phone stays the phone app (n28: "the app sometimes drops from the phone app into the full CRM a few
// seconds after opening"). An old timer from the first phone view looks 1.2 s after the start whether one of three screens is up; a person who
// has already tapped a button on Home (Leads, Schedule ...) has another page of the phone app open, and the timer threw the phone into the desk.
//   1. a PM opens the app on an iPhone and taps a Home button the moment Home is there: 12 s later it is still the phone app (every button);
//   2. nobody touches it: still the phone app;  3. a computer still opens the Desk;  4. the patch run twice says "already patched".
// Made-up data. Usage: node test_FIELDSTAY.mjs <dir with index.html>
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
import { seedBig, IPHONE, WATCH } from './speed_world.mjs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), sleep = H.sleep, build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const { mail } = seedBig(H);
const HOME = `(() => { const t = setInterval(() => { const M = window.__sw, w = window.__wantTap || sessionStorage.__wantTap; if (!M || M.tap) return; const b = document.querySelector('#_gcJobPick .fh-tiles [data-tile], #_gcJobPick [data-hq]'); if (!b) return; M.home = M.home || Math.round(performance.now()); if (!w) return;
  const e = [...document.querySelectorAll('#_gcJobPick [data-tile], #_gcJobPick [data-hq], #_gcJobPick [data-pmf-a], #_gcJobPick [data-fs-dr], #gc-fh-tabs [data-t]')].find(x => (x.dataset.tile || x.dataset.hq || x.dataset.pmfA || x.dataset.fsDr || x.dataset.t) === w && x.getClientRects().length); if (!e) return; M.tap = Math.round(performance.now()); e.click(); }, 20); })();`;
const S = c => c.ev(() => ({ field: document.documentElement.classList.contains('_fieldmode'), at: window.__sw.fm, tap: window.__sw.tap, home: window.__sw.home, desk: [...document.querySelectorAll('#root aside')].some(e => e.getClientRects().length > 0), txt: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 80), sw: document.documentElement.scrollWidth, iw: innerWidth }));
let c;
try {
  c = await H.computer('stay', { build, mobile: true, init: [IPHONE, WATCH, HOME] });
  ok(await H.signIn(c, mail('u-sbiffle'), 60000), 'a PM signs in on an iPhone');
  await H.waitFor(c, () => window.__sw.home, null, 90000); await sleep(4000);
  const tiles = await c.ev(() => [...new Set([...document.querySelectorAll('#_gcJobPick [data-tile], #_gcJobPick [data-hq], #_gcJobPick [data-pmf-a], #_gcJobPick [data-fs-dr], #gc-fh-tabs [data-t]')].filter(x => x.getClientRects().length).map(x => x.dataset.tile || x.dataset.hq || x.dataset.pmfA || x.dataset.fsDr || x.dataset.t))]);
  console.log('    Home buttons: ' + tiles.join(', '));
  const list = [''].concat(process.env.TILES ? process.env.TILES.split(',') : tiles.filter(t => !/photo|receipt|home|hide|next|call|voice/.test(t)).slice(0, 12));
  const T0 = Date.now();
  for (const t of list) {
    if (Date.now() - T0 > 270000) { console.log('    (time is up: not done ' + t + ')'); continue; }
    await c.ev(v => { sessionStorage.__wantTap = v; }, t);
    await c.page().reload({ waitUntil: 'commit' }); await H.waitFor(c, w => window.__sw && (w ? window.__sw.tap : window.__sw.home), t, 60000); await sleep(9000);
    const s = await S(c); ok(s.field && !s.desk && s.sw <= s.iw + 1, (t ? 'Home button "' + t + '" tapped at once' : 'nobody touches it') + ': still the phone app after 9 s', s);
    if (process.env.SHOTS && !s.field) await c.page().screenshot({ path: path.join(process.env.SHOTS, 'stay_' + (t || 'none') + '.png') });
  }
  await c.close();
  c = await H.computer('desk', { build, viewport: { width: 1366, height: 768 }, init: [WATCH] }); await H.signIn(c, mail('u-sbiffle'), 60000); await H.waitFor(c, () => [...document.querySelectorAll('#root aside')].some(e => e.getClientRects().length > 0), null, 60000); await sleep(3000);
  const d = await S(c); ok(!d.field && d.desk, 'a computer opens the Desk', d); await c.close();
  const py = path.join(process.cwd(), 'tools/patch_FIELDSTAY.py');
  if (fs.existsSync(py)) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stay-')); fs.copyFileSync(path.join(process.cwd(), 'index.html'), path.join(dir, 'index.html')); ok(/already patched/.test(execFileSync('python3', ['-B', py, dir], { encoding: 'utf8' })), 'the patch a second time: "already patched"'); fs.rmSync(dir, { recursive: true, force: true }); }
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log('\nFIELDSTAY ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
