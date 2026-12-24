// test_HEALTH2.mjs <repo> — patch HEALTH2 (health sweep 12/19), as the person does it, on the offline harness (the real index.html).
// Made-up people and data only; nothing leaves this computer.
//   A. PM PHONE (390 px): a brand-new PM (first 14 days) opens the CRM on a phone → the 👋 Welcome / Getting started card opens and
//      every bottom tab (#gc-fh-tabs: 🏠 Home …) is still tappable while it is open (elementFromPoint at each tab's centre is that
//      tab, and a real tap on 🏠 Home reaches it). The card is intact: Getting started (your first days), ⚙ automations, How do I…,
//      ▶ tour / Later; it comes back after a reload (tabs still tappable); untouched 30 s it folds to "👋 Start here"; a tap opens it
//      again, still above the tabs. A 1280 px desk keeps the card at the bottom right. Screenshots 390 + 1280.
//   B. ADMIN WATCH CARDS: the page opened signed out (sign-in screen), the 📡 / 🩺 cards' wait for the sign-in ran out (their 3
//      minutes, fast-forwarded for those two waits only), then the admin signs in (no reload: the page is already theirs) → ⚙ Admin
//      settings has 📡 What broke for people and 🩺 App problems — without a reload. A PM signing in late gets neither.
//   C. the files: tools/patch_HEALTH2.py idempotent, the PMJAN block = tools/pmjan_block.js, no setInterval / alert / confirm /
//      prompt added, the watch cards add no timer.
// Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_HEALTH2.mjs <repo>
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/health2/shots';
fs.mkdirSync(SHOTS, { recursive: true });
const H = await import(pathToFileURL(path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const ONLY = process.argv[3] || 'all';
const AC = H.ACCOUNTS, mailOf = f => Object.keys(AC).find(e => f(AC[e]));
const ADMIN = mailOf(a => a.id === 'u-wesley'), NEWPM = mailOf(a => a.id === 'u-crew'), PM = mailOf(a => a.id === 'u-pm');
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const SEEN = `try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {}`;
/* the 📡 / 🩺 cards wait up to 3 minutes for the sign-in (180 × 1 s); here only THOSE two waits run fast, so "3 minutes later" is now */
const FAST3MIN = `(() => { let real; const mine = fn => typeof fn === 'function' && /\\+\\+tries > 180/.test(String(fn));
  Object.defineProperty(window, '__GC_NATIVE_SETTIMEOUT__', { configurable: true, get(){ if (!real) return undefined; return function(fn, ms){ const a = [].slice.call(arguments, 2); if (mine(fn)) window.__h2fast = (window.__h2fast || 0) + 1; return real.apply(this, [fn, mine(fn) ? 0 : ms].concat(a)); }; }, set(v){ real = v; } }); })();`;
function world(){
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
    { id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, startDate: '2025-03-01' },
    { id: 'u9', name: 'Casey Newhire', email: NEWPM, role: 'Project Manager', active: true, payType: 'salary', phone: '9015550160', startDate: ymd(0) }]);
  cset('projects', [{ id: 'PJH1', autoPO: 'R7201', name: 'Health Sample Kitchen', client: 'Kim Sample', address: '21 Sample Rd, Memphis, TN 38103', pm: 'Casey Newhire', status: 'active', type: 'Residential Reno', createdAt: new Date().toISOString() }]);
  cset('leads', [{ id: 'LH1', name: 'Health Sample Fence', client: 'Dee Sample', stage: 'New Lead', pm: 'Casey Newhire', createdAt: new Date().toISOString() }]);
  ['estimates', 'invs', 'schedule', 'punch', 'projectDocs', 'dailyLogs', 'changeOrders', 'subs'].forEach(k => cset(k, []));
}
const OPEN = [];
async function shot(A, name){ const f = path.join(SHOTS, name + '.png'); try { await A.page().screenshot({ path: f }); } catch (e) {} return f; }
/* every visible bottom tab: is the element at its centre the tab itself (not the card)? */
const TABS = () => { const bar = document.getElementById('gc-fh-tabs'); if (!bar || !bar.getClientRects().length) return null;
  const card = document.getElementById('_gcHelpWelcome'), cr = card && card.getClientRects().length ? card.getBoundingClientRect() : null;
  return { card: cr ? { top: Math.round(cr.top), bottom: Math.round(cr.bottom), h: Math.round(cr.height), folded: card.hasAttribute('data-gc-welcome-folded') } : null, vh: innerHeight,
    tabs: [...bar.querySelectorAll('button')].filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').map(b => { const r = b.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const at = document.elementFromPoint(x, y);
      return { t: b.getAttribute('data-t') || (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 20), x: Math.round(x), y: Math.round(y), ok: !!at && (at === b || b.contains(at)), at: at ? (at.id || at.tagName) + (at.closest('#_gcHelpWelcome') ? ' (in the card)' : '') : null }; }) }; };
const allOk = r => !!r && r.tabs.length >= 3 && r.tabs.every(x => x.ok);

/* ═════ A · PM phone ═════ */
if (ONLY === 'all' || ONLY === 'A') try {
  console.log('A · a new PM on a phone (390 px): the 👋 Welcome card and the bottom tabs');
  world();
  const A = await H.computer('newpm-phone', { build: REPO, init: [], mobile: true, viewport: { width: 390, height: 844 } }); OPEN.push(A);
  ok(await H.signIn(A, NEWPM, 30000), 'the new PM signs in on the phone');
  const card = await waitFor(A, () => { const g = document.getElementById('_gcHelpWelcome'); if (g && g.hasAttribute('data-gc-welcome-folded')) g.click(); return g && g.getClientRects().length && g.querySelector('[data-rd-first]') && document.getElementById('gc-fh-tabs') ? true : null; }, null, 60000);
  ok(!!card, 'the 👋 Welcome / Getting started card opens by itself, with the bottom tab bar under it');
  await sleep(9000);   /* past the card's own 2.5 / 3 / 8 s checks: the phone app's first draw is done */
  const r1 = await A.ev(TABS);
  await shot(A, 'A1_phone_390_card_open');
  ok(allOk(r1), 'every bottom tab is tappable while the card is open (elementFromPoint at each tab\'s centre is the tab)', r1);
  ok(!!r1 && !!r1.card && r1.card.h > 120 && r1.card.h <= r1.vh * 0.86, 'the card is still a bottom sheet (above the tabs), not squashed', r1 && r1.card);
  const parts = await A.ev(() => { const g = document.getElementById('_gcHelpWelcome'); return g ? { first: !!g.querySelector('[data-rd-first]'), how: !!g.querySelector('[data-rd-how]'), auto: !!g.querySelector('[data-rd-auto], [data-ma]'), tour: !!g.querySelector('#_hwTour'), later: !!g.querySelector('#_hwDismiss'), text: g.innerText.slice(0, 80) } : null; });
  ok(!!parts && parts.first && parts.how && parts.auto && parts.tour && parts.later && /Welcome/.test(parts.text), 'the card is intact: Getting started (first days), automations, How do I…, ▶ tour, Later', parts);
  /* a real tap on 🏠 Home (the page's own tab-tap hook records it) */
  const home = r1 && r1.tabs.find(x => /home/i.test(x.t)) || (r1 && r1.tabs[0]);
  if (home) { await A.ev(() => { window.__gcTabTapAt = 0; }); await A.page().mouse.click(home.x, home.y); await sleep(600); }
  const tapped = await A.ev(() => +window.__gcTabTapAt || 0);
  ok(!!home && tapped > 0, 'a real tap on 🏠 Home reaches the tab (not the card)', { home, tapped });
  ok(await A.ev(() => !!document.getElementById('_gcHelpWelcome')), 'the card is still open after tapping a tab');
  /* a reload: the card comes back, the tabs still tappable */
  await A.page().reload(); await sleep(1500);
  const back = await waitFor(A, () => { const g = document.getElementById('_gcHelpWelcome'); return g && g.getClientRects().length && document.getElementById('gc-fh-tabs') ? true : null; }, null, 60000);
  ok(!!back, 'after a reload the card comes back');
  await sleep(9000);
  const r2 = await A.ev(TABS);
  ok(allOk(r2) && !!r2.card, 'after the reload every bottom tab is still tappable with the card open', r2);
  await shot(A, 'A2_phone_390_after_reload');
  /* untouched 30 s → "👋 Start here"; a tap opens it again — above the tabs */
  const folded = await waitFor(A, () => { const g = document.getElementById('_gcHelpWelcome'); return g && g.hasAttribute('data-gc-welcome-folded') && /Start here/.test(g.textContent) ? true : null; }, null, 40000);
  ok(!!folded, 'untouched for 30 s it folds into "👋 Start here"');
  const r3 = await A.ev(TABS); ok(allOk(r3), 'folded: every tab tappable', r3);
  await shot(A, 'A3_phone_390_folded');
  await A.ev(() => document.getElementById('_gcHelpWelcome').click()); await sleep(800);
  const r4 = await A.ev(TABS);
  ok(!!r4 && !!r4.card && !r4.card.folded && allOk(r4), 'opened again from "Start here": the full card, every tab still tappable', r4);
  await shot(A, 'A4_phone_390_reopened');
  ok(!A.dialogs.length, 'no pop-ups', A.dialogs);
  await A.close(); OPEN.pop();
  /* the desk (1280 px): unchanged — bottom right */
  world();
  const B = await H.computer('newpm-desk', { build: REPO, init: [], viewport: { width: 1280, height: 900 } }); OPEN.push(B);
  await H.signIn(B, NEWPM, 30000);
  const dk = await waitFor(B, () => { const g = document.getElementById('_gcHelpWelcome'); if (!g || !g.getClientRects().length) return null; const r = g.getBoundingClientRect(); return { right: Math.round(innerWidth - r.right), bottom: Math.round(innerHeight - r.bottom), w: Math.round(r.width) }; }, null, 60000);
  await sleep(3000); await shot(B, 'A5_desk_1280_card');
  ok(!!dk && dk.w <= 400 && dk.right >= 16 && dk.right <= 40 && dk.bottom >= 16, 'the desk keeps the card at the bottom right (380 px)', dk);
  await B.close(); OPEN.pop();
} catch (e) { ok(false, 'A ran to the end', String(e && e.stack || e).slice(0, 600)); }
finally { while (OPEN.length) { try { await OPEN.pop().close(); } catch (e) {} } }

/* ═════ B · admin signs in late ═════ */
if (ONLY === 'all' || ONLY === 'B') try {
  console.log('B · an admin who signs in more than 3 minutes after the page opened');
  world();
  const A = await H.computer('admin-late', { build: REPO, init: [SEEN, FAST3MIN], viewport: { width: 1280, height: 900 } }); OPEN.push(A);
  ok(await H.signIn(A, ADMIN, 30000), 'the admin signs in (this computer\'s CRM now opens as them)');
  await waitFor(A, () => !!window._crm && !!window._gcAdmAddSection, null, 60000);
  await A.ev(() => window.__gcAuthSignOut('Signed out.')); await sleep(800);
  await A.page().reload(); await sleep(1500);
  await waitFor(A, () => !!document.getElementById('gc-auth-email') && !!window._gcCrmWatchUI && !!window._gcFieldWatchUI, null, 60000);
  const gaveUp = await waitFor(A, () => (window.__h2fast || 0) >= 360 ? window.__h2fast : null, null, 30000);
  const st0 = await A.ev(() => ({ gate: !!document.getElementById('gc-auth-email'), fw: window._gcFieldWatchUI.added(), cw: window._gcCrmWatchUI.added() }));
  ok(!!gaveUp && st0.gate && !st0.fw && !st0.cw, 'the page sat on the sign-in screen past the cards\' 3-minute wait (no card yet)', { gaveUp, st0 });
  await shot(A, 'B1_desk_1280_signin_late');
  const loads0 = await A.ev(() => performance.getEntriesByType('navigation').length + ':' + performance.timeOrigin);
  ok(await H.signIn(A, ADMIN, 30000), 'the admin signs in now');
  await sleep(1500);
  const loads1 = await A.ev(() => performance.getEntriesByType('navigation').length + ':' + performance.timeOrigin);
  const st1 = await waitFor(A, () => window._gcFieldWatchUI.added() && window._gcCrmWatchUI.added() ? true : null, null, 15000);
  ok(!!st1, 'signed in → the 📡 What broke and 🩺 App problems cards are added', await A.ev(() => ({ fw: window._gcFieldWatchUI.added(), cw: window._gcCrmWatchUI.added() })));
  ok(loads0 === loads1, 'without a reload of the page', { loads0, loads1 });
  await A.ev(() => window._setView('admin'));
  const hub = await waitFor(A, () => document.querySelector('#gc-adm-hub [data-adm-sec="fieldwatch"]') && document.querySelector('#gc-adm-hub [data-adm-sec="crmwatch"]') ? true : null, null, 20000);
  ok(!!hub, '⚙ Admin settings shows 📡 What broke for people and 🩺 App problems');
  await sleep(600); await shot(A, 'B2_desk_1280_admin_cards_after_late_signin');
  ok(!A.dialogs.length, 'no pop-ups', A.dialogs);
  await A.close(); OPEN.pop();
  /* a PM signing in late gets neither card (by role) */
  world();
  const P = await H.computer('pm-late', { build: REPO, init: [SEEN, FAST3MIN], viewport: { width: 1280, height: 900 } }); OPEN.push(P);
  await H.signIn(P, PM, 30000); await waitFor(P, () => !!window._crm, null, 60000);
  await P.ev(() => window.__gcAuthSignOut('Signed out.')); await sleep(800); await P.page().reload(); await sleep(1500);
  await waitFor(P, () => !!document.getElementById('gc-auth-email') && !!window._gcCrmWatchUI, null, 60000);
  await waitFor(P, () => (window.__h2fast || 0) >= 360 ? true : null, null, 30000);
  await H.signIn(P, PM, 30000); await sleep(2500);
  const pmc = await P.ev(() => ({ fw: window._gcFieldWatchUI.added(), cw: window._gcCrmWatchUI.added() }));
  ok(!pmc.fw && !pmc.cw, 'a PM who signs in late gets neither admin card', pmc);
  await P.close(); OPEN.pop();
} catch (e) { ok(false, 'B ran to the end', String(e && e.stack || e).slice(0, 600)); }
finally { while (OPEN.length) { try { await OPEN.pop().close(); } catch (e) {} } }

/* ═════ C · the files ═════ */
if (ONLY === 'all' || ONLY === 'C') try {
  console.log('C · the files');
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const i = html.indexOf('<script id="gc-patch-pmjan">') + '<script id="gc-patch-pmjan">'.length, j = html.indexOf('</script><!-- /PMJAN -->', i);
  ok(html.slice(i, j).trim() === fs.readFileSync(path.join(REPO, 'tools/pmjan_block.js'), 'utf8').trim(), 'index.html\'s PMJAN block = tools/pmjan_block.js word for word');
  ok(/patch HEALTH2: on a phone the sheet sits ABOVE the bottom tab bar/.test(html) && /dispatchEvent\(new Event\('gc-signed-in'\)\)/.test(html), 'index.html carries patch HEALTH2');
  const tmp = path.join(SHOTS, '.h2_index.html'); fs.copyFileSync(path.join(REPO, 'index.html'), tmp);
  let out = ''; try { out = execFileSync('python3', [path.join(REPO, 'tools/patch_HEALTH2.py'), tmp]).toString(); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out) && fs.readFileSync(tmp, 'utf8') === html, 'tools/patch_HEALTH2.py: a second run says "already patched" and changes nothing', out.trim()); fs.unlinkSync(tmp);
  for (const f of ['fieldwatch-ui.js', 'crmwatch-ui.js']) {
    const src = fs.readFileSync(path.join(REPO, f), 'utf8');
    ok(/addEventListener\('gc-signed-in', function\(\)\{ add\(\); \}\)/.test(src) && !/setInterval|alert\(|confirm\(|prompt\(/.test(src), f + ': tries again on the sign-in event — no new timer, no pop-ups');
  }
} catch (e) { ok(false, 'C ran to the end', String(e && e.stack || e).slice(0, 600)); }
console.log('\nHEALTH2: ' + pass + ' passed, ' + fail + ' failed   screenshots: ' + SHOTS);
process.exit(fail ? 1 : 0);
