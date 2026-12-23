// test_BIDSURE.mjs <build-dir> — patch BIDSURE: on the CRM's 🏗 Bid portal page, Public / Private, ⏸ Close bidding and 🗄 Archive ask on the
// page (no browser box): Cancel does nothing, Yes sends exactly one request. Made-up jobs; nothing leaves this computer.
import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const build = process.argv[2] || '.'; let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
H.resetCloud(); const ADM = 'wjohnson@grayco-cs.com', at = new Date().toISOString(), due = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
H.cset('users', [{ id: 'U2', name: 'Wesley Johnson', email: ADM, role: 'Admin', active: true, payType: 'owner' }]);
const JOBS = [{ id: 'J1', title: 'Demo Club Remodel', status: 'open', visibility: 'private', due, trades: ['Roofing'], postedAt: at, createdAt: at, lifecycle: 'open' }], POSTS = [];
H.onFn('bid-hub', ({ body: b }) => { if (b && b.op && !/^(list|jobs|me)$/.test(b.op)) POSTS.push(b); return { ok: true, jobs: JOBS, subs: [], bids: [], me: { email: ADM, admin: true, canInvite: true, canPublic: true } }; });
const C = await H.computer('DESK', { build }), dlg = [];
try {
  C.page().on('dialog', d => { dlg.push(d.message()); d.dismiss().catch(() => {}); });
  await H.signIn(C, ADM, 9000); await H.waitFor(C, () => window._gcBidPost && window._setView && window._gcSure ? 1 : 0, null, 60000); await H.sleep(3000);
  await C.ev(() => window._setView('bidportal')); await H.waitFor(C, () => document.querySelector('[data-sys][data-job="J1"]') ? 1 : 0, null, 20000); await H.sleep(1500);
  if (process.env.DBG) console.log(await C.ev(() => [...document.querySelectorAll('[data-sys]')].map(b => b.getAttribute('data-sys') + (b.offsetParent ? '' : '(hidden)')).join(' ')));
  const press = async a => { if (a !== 'togvis') { await C.ev(() => { if (!document.querySelector('[data-sys="closebid"][data-job="J1"]')) document.querySelector('[data-sys="menu"][data-job="J1"]').click(); }); await H.sleep(500); }
    return C.ev(a => { const b = document.querySelector('[data-sys="' + a + '"][data-job="J1"]'); if (!b) return false; b.click(); return true; }, a); };
  const ask = () => H.waitFor(C, () => { const o = document.getElementById('gc-sheet'); return o && o.innerText; }, null, 4000);
  const answer = re => C.ev(re => { const b = [...document.querySelectorAll('#gc-sheet button')].find(x => new RegExp(re).test(x.textContent.trim())); if (b) b.click(); return !!b; }, re);
  for (const [a, words, op] of [['togvis', /PUBLIC/, /visib/], ['closebid', /Close bidding/, /bidding/], ['takeoff', /Archive/, /unpost/]]) {
    let n = POSTS.length; ok(await press(a), a + ': the button is there'); const q = await ask(); await answer('^Cancel'); await H.sleep(700);
    ok(words.test(q || '') && POSTS.length === n, a + ': asked on the page; Cancel sends nothing', { q, p: POSTS.slice(n) });
    n = POSTS.length; await press(a); await ask(); await C.ev(() => { document.querySelectorAll('[data-sys][data-job="J1"]').forEach(b => { const p = b.closest('.menu,[role=menu]') || b; p.outerHTML = p.outerHTML; }); if (window.__menuGone) document.querySelectorAll('[role=menu]').forEach(m => m.remove()); });   /* the list is drawn again while the question is open */ if (process.env.GC_SHOTS && a === 'closebid') await C.page().screenshot({ path: process.env.GC_SHOTS + '/bidsure.png' }); await answer('^(Yes|Archive)'); await H.sleep(1500); const p = POSTS.slice(n);
    ok(p.length === 1 && op.test(JSON.stringify(p[0])), a + ': Yes sends it once', p);
  }
  ok(!dlg.length, 'no browser box', dlg); ok(!C.errs.length, 'no page errors', C.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await C.close().catch(() => {}); console.log('BIDSURE ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
