// test_SMALLBACK.mjs <build-dir> — n28: a PM with a small old phone (360 and 320 px wide = large text / zoomed display) opens every Home button and
// a job's buttons: nothing sticks out on the right, no button is off the screen; the phone's Back closes the screen, comes back to Home and never
// leaves the app from a screen. Made-up data. Usage: SHOTS=<dir> W=360,320 node test_SMALLBACK.mjs <dir with index.html>
import path from 'path'; import { pathToFileURL } from 'url'; import { seedBig, IPHONE } from './speed_world.mjs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), sleep = H.sleep, build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const { mail } = seedBig(H); for (const [k, n] of [['projects', 40], ['customers', 60], ['invoices', 40], ['invs', 40], ['schedule', 300], ['subs', 40], ['vendors', 20], ['gc_office_tasks', 40], ['leads', 30], ['projectDocs', 20], ['expenses', 20], ['gc_sub_approvals', 4]]) H.cset(k, H.cget(k).slice(0, n));
const T0 = Date.now(), left = () => Date.now() - T0 < 350000;
const look = c => c.ev(() => { const iw = innerWidth, out = [], cut = []; const vis = e => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return null; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity < 0.1) return null; return r; };
  const scrolls = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 2) return true; } return false; };
  for (const e of document.querySelectorAll('button,a[href],input,select,textarea,h1,h2,h3')) { const r = vis(e); if (!r) continue; const x = Math.min(iw - 2, Math.max(2, r.left + 4)), y = Math.min(innerHeight - 2, Math.max(2, r.top + r.height / 2)), top = document.elementFromPoint(x, y); if (!top || !(e.contains(top) || top.contains(e))) continue;
    const t = (e.innerText || e.placeholder || e.id || '').replace(/\s+/g, ' ').slice(0, 40); if ((r.right > iw + 3 || r.left < -3) && !scrolls(e)) out.push(t + ' [' + Math.round(r.left) + '–' + Math.round(r.right) + ']'); else if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 4 && getComputedStyle(e).overflow !== 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis') cut.push(t); }
  const home = [...document.querySelectorAll('#_gcJobPick.gc-fh')].some(e => e.getClientRects().length), over = [...document.body.children].filter(e => e.id !== '_gcJobPick' && e.getClientRects().length && getComputedStyle(e).position === 'fixed' && e.offsetHeight > innerHeight * 0.55).map(e => e.id || String(e.className).slice(0, 40));
  return { sw: document.documentElement.scrollWidth, iw, out: out.slice(0, 6), cut: cut.slice(0, 5), home, over, at: location.href, field: document.documentElement.classList.contains('_fieldmode') }; });
for (const w of (process.env.W || '360,320').split(',').map(Number)) {
  if (!left()) { console.log('(time is up: ' + w + ')'); break; }
  const c = await H.computer('small' + w, { build, mobile: true, viewport: { width: w, height: w === 320 ? 568 : 740 }, init: [IPHONE] });
  try {
    if (!await H.signIn(c, mail('u-sbiffle'), 60000)) { ok(false, w + ' px: signed in'); continue; }
    await H.waitFor(c, () => document.querySelector('#_gcJobPick .gc-pmf-t'), null, 60000); await sleep(6000);
    const shot = n => process.env.SHOTS ? c.page().screenshot({ path: path.join(process.env.SHOTS, 'small' + w + '_' + n.replace(/\W+/g, '_') + '.png') }).catch(() => {}) : 0;
    const fits = async n => { const s = await look(c); await shot(n); ok(s.sw <= s.iw + 1 && !s.out.length, w + ' px · ' + n + ' fits', { sw: s.sw, out: s.out }); if (s.cut.length) console.log('      (words cut: ' + s.cut.join(' | ') + ')'); return s; };
    const h0 = await fits('Home'); await c.ev(() => { const p = document.getElementById('_gcJobPick'); if (p) p.scrollTop = 99999; const b = document.querySelector('#_gcJobPick .fh-body, #_gcJobPick .bd'); if (b) b.scrollTop = 99999; }); await sleep(400); await fits('Home, the lower part');
    const btns = await c.ev(() => { const o = []; for (const e of document.querySelectorAll('#_gcJobPick [data-pmf-a],#_gcJobPick [data-fs-dr],#_gcJobPick [data-ra-a],#gc-fh-tabs [data-t]')) { if (!e.getClientRects().length || e.tagName === 'A') continue; const k = ['data-pmf-a', 'data-fs-dr', 'data-ra-a', 'data-t'].find(a => e.hasAttribute(a)), v = e.getAttribute(k); if (/hide|home|photo|camera|receipt|next|call|route|voice|speak/.test(v)) continue; const q = '[' + k + '="' + v + '"]'; if (!o.some(x => x[0] === q)) o.push([q, (e.innerText || v).replace(/\s+/g, ' ').slice(0, 24)]); } return o; });
    console.log('    buttons: ' + btns.map(b => b[1]).join(' | '));
    const home = async () => { await c.ev(() => { const h = document.querySelector('#gc-fh-tabs [data-t="home"]'); if (h) h.click(); }); await sleep(900); };
    for (const [q, name] of btns.concat([['job', 'a job']])) { if (!left()) break; await home();
      const url0 = await c.ev(() => location.href); await c.page().touchscreen.tap(w / 2, 4).catch(() => {});   /* a finger, as a person: Back works only after a touch */
      if (q === 'job') await c.ev(() => window._gcJobDashboard('P7')); else await c.ev(q => { const e = [...document.querySelectorAll(q)].filter(x => x.getClientRects().length)[0]; if (e) e.click(); }, q);
      await sleep(2200); const s = await fits(name); const changed = !s.home || s.over.length > h0.over.length; if (!changed) { console.log('      (' + name + ': nothing opened over Home)'); continue; }
      await c.page().goBack({ timeout: 4000, waitUntil: 'commit' }).catch(() => {}); await sleep(1500); const b = await look(c).catch(e => ({ gone: String(e).slice(0, 100) })); ok(b.at && b.field && (b.home || b.over.length < s.over.length) && !/about:blank/.test(b.at), w + ' px · Back from ' + name + ' goes back in the app', { url0, b });
      if (!b.at || /about:blank/.test(b.at)) { await c.goto(); await sleep(7000); }
    }
    ok(!c.errs.length, w + ' px: no page errors', c.errs.slice(0, 3));
  } catch (e) { ok(false, w + ' px ran to the end', String(e && e.stack || e)); }
  await c.close();
}
try { if (H.closeAll) await H.closeAll(); } catch (e) {}
console.log('\nSMALLBACK ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
