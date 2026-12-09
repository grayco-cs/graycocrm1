// test_BIDUPD.mjs <build-dir> — patch BIDUPD (owner 12/9: "Don't show 'a new bid site is ready / update' for anyone but me. Just update it
// after they click out."). The BUILT bid site (subportal/) in Chromium on qaa_world's in-memory Supabase behind the REAL subportal.js.
// A newer bundle is faked by answering the page's own version check ("/?v=…") with an index.html that names another bundle; the tab being
// hidden / shown is simulated (document.hidden + visibilitychange). Made-up people only; nothing leaves this computer.
//   1. the server's me: owner true only for a GrayCo admin in the Owner tier (not an Executive, not a sub / supplier)
//   2. a sub: no bar; leaves the page (hidden) → the new version goes in (reload)
//   3. a sub with something typed in the bid form and not sent: hidden → NO reload (nothing lost); back to as it was → hidden → reload
//   4. an Executive (admin, not an Owner): no bar, reload on hidden
//   5. an Owner: the "newer version" bar with its Reload button; hidden → no silent reload; the button reloads
//   6. no new timers: the index still checks every 5 minutes (one setInterval 300000, one setTimeout 60000)
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(200); } return null; };
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
W.install();
const F = W.fns(BUILD);
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'STAFF_EMAILS'].forEach(k => delete process.env[k]);
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.1.1.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', EXE = 'gm@grayco-cs.com', PM = 'pm@grayco-cs.com', SUB = 'ann@demodrywall.test';
W.H.resetCloud(); W.H.cset('subs', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-gm', name: 'Demo Manager', email: EXE, role: 'Admin', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'PM', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true, admin_tier: null });
DB.gc_staff.push({ email: EXE, name: 'Demo Manager', role: 'admin', active: true, admin_tier: 'executive', exec_title: 'General Manager' });
DB.gc_staff.push({ email: PM, name: 'Demo PM', role: 'pm', active: true, admin_tier: null });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-own' }; ACC[EXE] = { pw: 'Exec-Pass-1', id: 'auth-gm' }; ACC[PM] = { pw: 'Pm-Pass-1', id: 'auth-pm' };
putRow('users', 'u_ann', { id: 'u_ann', role: 'sub', approved: true, email: SUB, name: 'Ann Board', company: 'Demo Drywall LLC', trade: 'Drywall', trades: ['Drywall'], phone: '9015550111', authUserId: 'auth-ann', emailVerifiedAt: ago(500) }, { user_id: 'u_ann', email: SUB });
ACC[SUB] = { pw: 'Drywall-Pass-1', id: 'auth-ann' };
putRow('jobs', 'J_UPD', { id: 'J_UPD', title: 'Demo Clinic Interior', address: '5 Demo Way, Demo TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), tradesSought: 'Drywall', postedAt: ago(10), createdAt: ago(10) }, { job_id: 'J_UPD' });

/* 1. the server */
try {
  const me = {}; for (const e of [OWN, EXE, PM, SUB]) me[e] = (await call(tokOf(e), { action: 'me' })).b;
  ok('1a an Owner (admin, Owner tier): me → owner true', me[OWN].role === 'admin' && me[OWN].owner === true, me[OWN]);
  ok('1b an Executive (admin, not an Owner): me → owner false', me[EXE].role === 'admin' && me[EXE].owner === false, me[EXE]);
  ok('1c other GrayCo staff (a PM): owner false', me[PM].owner === false, me[PM]);
  ok('1d a sub: owner false', me[SUB].role === 'sub' && me[SUB].owner === false, me[SUB]);
} catch (e) { ok('1 run', false, String(e && e.stack || e).slice(0, 800)); }

/* 6. the page's check: no new timers */
const idx = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), cur = (/assets\/(index-[\w-]+\.js)/.exec(idx) || [])[1];
const scr = (/<!-- patch BIDSTALE[\s\S]*?<script>([\s\S]*?)<\/script>/.exec(idx) || [])[1] || '';
ok('6a the version check is still every 5 minutes, first after a minute — no other timer', (scr.match(/setInterval\(/g) || []).length === 1 && /setInterval\(check, 300000\)/.test(scr) && (scr.match(/setTimeout\(/g) || []).length === 1 && /setTimeout\(check, 60000\)/.test(scr), scr.slice(-400));
ok('6b no popup (no alert / confirm) in the check', !/\b(alert|confirm|prompt)\(/.test(scr));
const NEWER = idx.replace(cur, 'index-Zz9NewerXy.js');

const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const browser = await PW.chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = []; let dialogs = 0;
async function site(email, pw){
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop');
  await ctx.route(u => { const x = new URL(u); return x.host === 'bids.test' && x.pathname === '/' && x.searchParams.has('v'); }, r => r.fulfill({ contentType: 'text/html', body: NEWER }));
  await ctx.addInitScript(() => {   /* the tab hidden / shown, as the browser would say it */
    let h = false;
    Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get(){ return h; } });
    Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get(){ return h ? 'hidden' : 'visible'; } });
    window.__tabHidden = v => { h = !!v; document.dispatchEvent(new Event('visibilitychange')); };
  });
  const P = await ctx.newPage();
  P.on('pageerror', e => errs.push(email + ': ' + String(e.message).slice(0, 200)));
  P.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await P.goto('https://bids.test/');
  await W.bidsLogin(P, email, pw);
  await P.waitForSelector('button:has-text("Log Out"), [data-jobtab]', { timeout: 30000 }).catch(() => {});
  await sleep(800);
  return { P, ctx };
}
const mark = P => P.evaluate(() => { window.__notReloaded = 1; });
const reloaded = P => until(() => P.evaluate(() => window.__notReloaded !== 1 && document.readyState === 'complete'), 8000);
const stillHere = async P => { await sleep(1500); return P.evaluate(() => window.__notReloaded === 1); };
const seeNewer = async P => { await P.evaluate(() => { window.__tabHidden(true); window.__tabHidden(false); }); return until(() => P.evaluate(() => window.__gcBidUpd && window.__gcBidUpd.stale()), 8000); };
const bar = P => P.evaluate(() => { const b = document.getElementById('gc-newver'); return b ? { text: b.innerText, btn: !!b.querySelector('button') } : null; });
const hide = P => P.evaluate(() => window.__tabHidden(true));
const show = P => P.evaluate(() => window.__tabHidden(false));

/* 2 + 3. a sub */
try {
  const { P, ctx } = await site(SUB, 'Drywall-Pass-1');
  ok('2a the sub is signed in (not an Owner)', !!(await until(() => P.evaluate(() => window.__gcBidOwner === false), 10000)));
  await P.waitForSelector('h3:has-text("Demo Clinic Interior")', { timeout: 20000 }); await P.click('h3:has-text("Demo Clinic Interior")');
  const sc = P.locator('[data-bid-scope]').first(); await sc.waitFor({ timeout: 20000 });
  await mark(P);
  ok('2b a newer version is noticed (the page\'s own check)', !!(await seeNewer(P)));
  ok('2c the sub sees NO "newer version" bar', (await sleep(1200), await bar(P)) === null && !/newer version/i.test(await P.evaluate(() => document.body.innerText)));
  ok('2d no reload while they are on the page', await P.evaluate(() => window.__notReloaded === 1));
  /* 3. something typed in the bid and not sent */
  await sc.click(); await sc.type('Hang and finish all walls, level 4.');
  await P.evaluate(() => document.activeElement && document.activeElement.blur());
  ok('3a typed and not sent → the page counts it as unsaved', await P.evaluate(() => window.__gcBidUpd.dirty()));
  await hide(P);
  ok('3b they click out with the bid half typed → NO reload (nothing lost)', await stillHere(P));
  await show(P);
  ok('3c back: what they typed is still there, still no bar', (await sc.inputValue()) === 'Hang and finish all walls, level 4.' && (await bar(P)) === null);
  await sc.click(); await sc.type('X'); await hide(P);
  ok('3d typing (the box still focused) and hidden → still no reload', await stillHere(P));
  await show(P);
  /* the box back as it was (nothing typed left) → the next click-out takes the new version */
  await sc.fill(''); await P.evaluate(() => document.activeElement && document.activeElement.blur());
  ok('3e nothing typed left → not unsaved', !(await P.evaluate(() => window.__gcBidUpd.dirty())));
  await hide(P);
  ok('2e the sub clicks out → the new version goes in silently (reload)', !!(await reloaded(P)));
  await sleep(800);
  ok('2f after the reload: still signed in, no bar', (await bar(P)) === null && !!(await until(() => P.evaluate(() => window.__gcBidOwner === false), 10000)));
  await ctx.close();
} catch (e) { ok('2 run', false, String(e && e.stack || e).slice(0, 800)); }

/* 4. an Executive and a PM: staff, not Owners */
for (const [who, pw, tag] of [[EXE, 'Exec-Pass-1', '4 an Executive'], [PM, 'Pm-Pass-1', '4 a PM']]) {
  try {
    const { P, ctx } = await site(who, pw);
    await until(() => P.evaluate(() => window.__gcBidOwner === false), 10000);
    await mark(P);
    ok(tag + ': the newer version is noticed', !!(await seeNewer(P)));
    ok(tag + ': no bar', (await sleep(1200), await bar(P)) === null);
    await P.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await hide(P);
    ok(tag + ': clicks out → reload', !!(await reloaded(P)));
    await ctx.close();
  } catch (e) { ok(tag + ' run', false, String(e && e.stack || e).slice(0, 800)); }
}

/* 5. an Owner */
try {
  const { P, ctx } = await site(OWN, 'Owner-Pass-1');
  ok('5a the Owner is signed in and known as an Owner (by role)', !!(await until(() => P.evaluate(() => window.__gcBidOwner === true), 10000)));
  await mark(P);
  ok('5b the newer version is noticed', !!(await seeNewer(P)));
  const b = await until(() => bar(P), 5000);
  ok('5c the Owner sees the "newer version of the bid site is ready" bar with its Reload button', !!b && /newer version of the bid site is ready/.test(b.text) && b.btn, b);
  await hide(P);
  ok('5d the Owner clicks out → no silent reload (the bar is theirs to use)', await stillHere(P));
  await show(P);
  await P.click('#gc-newver button');
  ok('5e the bar\'s Reload button reloads', !!(await reloaded(P)));
  await ctx.close();
} catch (e) { ok('5 run', false, String(e && e.stack || e).slice(0, 800)); }

ok('Z1 no page errors', errs.length === 0, errs);
ok('Z2 no blocking dialogs', dialogs === 0, dialogs);
await browser.close();
const n = R.filter(Boolean).length; console.log('\nBIDUPD ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
