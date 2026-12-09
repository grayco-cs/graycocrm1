// test_EVE1208.mjs <build-dir> — patch EVE1208 part 1: a phone opening with a saved sign-in whose 1-hour token ran out, while the
// token renewal request hangs (an iPhone waking the app). Offline harness, made-up data; nothing leaves this computer.
//   A1 the last screen (GrayCo Field home) is painted from the phone's copy at once — no sign-in screen
//   A2 the renewal has a hard cap: two tries of 6 s, then the CRM works from the phone's copy ("offline") — no longer waits for ever
//   A3 the connection back ('online' event) → renewed at once (no wait for the 60 s retry), signed in with a fresh token
//   A4 a renewal that answers: online in a few seconds, one renewal request
// Usage: node test_EVE1208.mjs <dir with index.html>  (GC_HARNESS)
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_EVE1208.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[PM].name, email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-1', name: 'Demo Job', client: 'Sample Client', address: '1 Demo St', pm: H.ACCOUNTS[PM].name, status: 'Active' }]);
const IPHONE = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} }; d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'maxTouchPoints', 5); })()`;
const A = await H.computer('phone', { build, mobile: true, init: [IPHONE] });
ok(await H.signIn(A, PM), 'signed in once on the phone');
await H.sleep(4000);
let hang = false, renewals = 0;
await A.ctx.route(u => new URL(u).pathname === '/auth/v1/token', async r => {
  if (/refresh_token/.test(new URL(r.request().url()).search)) renewals++;
  if (hang) { await H.sleep(40000); return r.abort().catch(() => {}); }
  return r.fallback();
});
const st = () => A.ev(() => { let m = null, tk = ''; try { m = window.__GC_AUTH__.mode(); } catch (e) {} try { tk = JSON.parse(localStorage.getItem('gc_auth_v1')).access_token; } catch (e) {}
  return { mode: m, tk, gate: !!document.getElementById('gc-auth-email'), field: !!(document.getElementById('_gcFieldHomeOv') || document.getElementById('_gcJobPick') || document.getElementById('_gcJobDash')) }; }).catch(() => ({}));
const expire = () => A.ev(() => { const j = JSON.parse(localStorage.getItem('gc_auth_v1')); j.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem('gc_auth_v1', JSON.stringify(j)); localStorage.setItem('gc_auth_last_active', String(Date.now())); });

/* A1 / A2: the renewal hangs */
await expire(); const tk0 = (await st()).tk; hang = true; renewals = 0;
let t0 = Date.now(); await A.page().reload({ waitUntil: 'domcontentloaded' });
let painted = 0, offAt = 0, s = {};
while (Date.now() - t0 < 25000) { s = await st(); if (!painted && s.field && !s.gate) painted = Date.now() - t0; if (s.mode && s.mode !== 'none') { offAt = Date.now() - t0; break; } await H.sleep(250); }
ok(painted > 0 && painted < 8000 && !s.gate, 'A1 the Field home is painted from the phone\'s copy while the renewal hangs (' + painted + ' ms), no sign-in screen', { painted, s });
ok(offAt > 0 && offAt < 16000 && s.mode === 'offline', 'A2 the renewal gives up after its hard cap (two tries) and the CRM works from the phone\'s copy (' + offAt + ' ms)', { offAt, s, renewals });
ok(renewals === 2, 'A2b exactly two renewal tries (one fresh retry), no loop', renewals);

/* A3: the connection is back */
hang = false; const r0 = renewals; t0 = Date.now();
await A.ev(() => window.dispatchEvent(new Event('online')));
let onAt = 0; while (Date.now() - t0 < 8000) { s = await st(); if (s.mode === 'online') { onAt = Date.now() - t0; break; } await H.sleep(200); }
ok(onAt > 0 && onAt < 5000 && s.tk && s.tk !== tk0 && renewals === r0 + 1, 'A3 the connection back → renewed at once, signed in with a fresh token (' + onAt + ' ms)', { onAt, s, renewals });

/* A4: a renewal that answers */
await expire(); renewals = 0; t0 = Date.now(); await A.page().reload({ waitUntil: 'domcontentloaded' });
onAt = 0; while (Date.now() - t0 < 10000) { s = await st(); if (s.mode === 'online') { onAt = Date.now() - t0; break; } await H.sleep(200); }
ok(onAt > 0 && onAt < 5000 && renewals === 1 && !s.gate, 'A4 an expired token renewed normally: online in ' + onAt + ' ms, one renewal', { onAt, renewals, s });
ok(!A.errs.filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', A.errs.slice(0, 5));

await A.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
