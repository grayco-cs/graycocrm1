// test_SUGGESTINV_ui.mjs <build-dir> [shot-dir] — patch SUGGESTINV in a real browser (Chromium), offline: the REAL bid-hub.js / subportal.js on
// qaa_world's in-memory Supabase; made-up companies / e-mails / places only; e-mail captured where it would reach Resend — nothing leaves the
// machine. The clock of the bid-site e-mail hold is pinned to 6:30 PM Central (so "⏰ Sends 7:00 AM" shows).
//   C. the CRM page: the gc-patch-suggestinv block from the built index.html on a blank page, its bid-hub calls answered by the real function:
//      "📨 Suggested invites" → the list (why: trade • area), "⚠ License needed" not ticked, Select all / None, the count, "No plans on this
//      job yet — subs may skip it", "⏰ Sends 7:00 AM", "📨 Send N invites" → ONE op invite with exactly the ticked → held, nothing e-mailed;
//      the list then drops them; no dialogs / page errors; a phone fits (no sideways scroll); field staff → the server's refusal, nothing sent
//   S. the bid site (built subportal/): staff job page → ✉️ Invite subs → 📨 Suggested invites → the same list → Send → invite-send
//   F. owner 12/10 ⭐ favorites: ☆ → ⭐ on a suggested row (op substar; the row moves up and is ticked), on a 👷 Subs row (the CRM record's
//      ⭐ Preferred flag set; "⭐ Favorites only" hides the rest), on the bid site's approved subs (sub-star; "⭐ Favorites" filter)
//   Screenshots (deviceScaleFactor 2): <shots>/suggestinv_1.png (the CRM), <shots>/suggestinv_2.png (the bid site), <shots>/suggestinv_3.png (the stars)
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 800) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(200); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install(); delete process.env.SUB_BID_HOLD_OFF;
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const SN = require(path.join(BUILD, 'netlify/functions/_lib/subnotify.js'));
const CST = (d, h, mi) => Date.parse(d + 'T00:00:00Z') + (h + 6) * 3600e3 + (mi || 0) * 60e3;
SN._D.now = () => CST('2027-01-13', 18, 30); SN._reset();   /* 6:30 PM Central: the invites wait for 7:00 AM */

/* ── the world ── */
const OWN = 'owner@grayco-cs.com';
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }]);
W.H.cset('vendors', [
  { id: 'v_alpha', name: 'Alpha Painting', email: 'alpha@alphapaint.test', contact: 'Al Alpha', trade: 'Painting', isSub: true, serviceArea: 'Shelby County' },
  { id: 'v_beta', name: 'Beta Painting', email: 'beta@betapaint.test', trade: 'Painting', isSub: true },
  { id: 'v_delta', name: 'Delta Painting', email: 'delta@deltapaint.test', contact: 'Dee Delta', trade: 'Painting', isSub: true, subFlag: 'preferred', serviceArea: 'Shelby County' },
  { id: 'v_spark', name: 'Spark Electric', email: 'spark@sparkelec.test', trade: 'Electrical', isSub: true, serviceArea: 'Shelby County' },
  { id: 'v_gamma', name: 'Gamma Painting', email: 'gamma@gammapaint.test', trade: 'Painting', isSub: true, serviceArea: 'Nashville' },
  { id: 'v_bad', name: 'Bad Paint', email: 'bad@badpaint.test', trade: 'Painting', isSub: true, subFlag: 'dnu' },
  { id: 'v_blk', name: 'Blocked Paint', email: 'blk@blockpaint.test', trade: 'Painting', isSub: true },
  { id: 'v_wall', name: 'Wall Drywall', email: 'wall@walldry.test', trade: 'Drywall', isSub: true }]);
W.H.cset('subs', []);
W.H.cset('gc_sub_blocks', { v: 1, blocks: { sb1: { id: 'sb1', email: 'blk@blockpaint.test', domain: '', company: 'Blocked Paint', by: OWN, at: ago(5), active: true, history: [] } } });
for (const [e, n, r] of [[OWN, 'Demo Owner', 'admin'], ['crew@grayco-cs.com', 'Crew Member', 'staff']]) {
  DB.gc_staff.push({ email: e, name: n, role: r, active: true });
  const id = 'st_' + e.split('@')[0]; putRow('users', id, { id, email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email: e });
  ACC[e] = { pw: 'Pass-' + id, id: 'auth-' + id }; TOK['tk-' + e.split('@')[0]] = e;
}
putRow('users', 'u_site', { id: 'u_site', role: 'sub', approved: true, email: 'site@sitepaint.test', name: 'Sam Site', company: 'Site Painters', trades: ['Painting'], serviceArea: 'Shelby County', authUserId: 'auth-u_site', emailVerifiedAt: ago(500), lang: 'es' }, { user_id: 'u_site', email: 'site@sitepaint.test' });
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Clinic Repaint', address: '100 Demo St, Collierville, TN 38017', city: 'Collierville', county: 'Shelby', state: 'TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(20), tradesSought: 'Painting, Electrical', postedAt: ago(10), postedBy: OWN, pmId: 'st_owner', estimatorId: 'st_owner', createdAt: ago(10) }, { job_id: 'J1' });
putRow('jobs', 'J2', { id: 'J2', title: 'Demo Library Paint', address: '5 Demo Ave, Memphis, TN 38103', city: 'Memphis', county: 'Shelby', state: 'TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(25), grayCoRole: 'gc', tradesSought: 'Painting, Electrical', postedAt: ago(8), postedBy: OWN, pmId: 'st_owner', estimatorId: 'st_owner', createdAt: ago(8) }, { job_id: 'J2' });
putRow('jobs', 'J0', { id: 'J0', title: 'Demo Old Job', status: 'closed', visibility: 'private', draft: false, bidDueDate: DAY(-60), tradesSought: 'Painting', createdAt: ago(2000) }, { job_id: 'J0' });
putRow('bids', 'b_a0', { id: 'b_a0', jobId: 'J0', userEmail: 'alpha@alphapaint.test', amount: 9000, trade: 'Painting', submittedAt: ago(1500), accepted: true, crmAwardedAt: ago(1400) }, { job_id: 'J0', email: 'alpha@alphapaint.test' });
putRow('bids', 'b_b0', { id: 'b_b0', jobId: 'J0', userEmail: 'beta@betapaint.test', amount: 9900, trade: 'Painting', submittedAt: ago(1500) }, { job_id: 'J0', email: 'beta@betapaint.test' });

const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
let WHO = { email: OWN, name: 'Demo Owner', admin: true, role: 'admin' };
const HUB = [];
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const a = html.indexOf('<script id="gc-patch-suggestinv">'), BLK = a < 0 ? '' : html.slice(a, html.indexOf('</script>', a) + 9);
ok('0 the block is in the built index.html', !!BLK);

const NM = process.env.NODE_PATH ? process.env.NODE_PATH.split(':')[0] : '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules';
const { chromium } = require(path.join(NM, 'playwright'));
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = []; let dialogs = 0;
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:12px 16px;font:13px Inter,Arial,sans-serif;color:#1f2937;background:#f8fafc}</style></head>'
  + '<body><h2 style="margin:0 0 8px">🏗 Bid portal</h2><div id="host" style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px">Demo Clinic Repaint · 🔒 Private <span id="b"></span></div></body></html>';
async function crmPage(vp){
  const ctx = await browser.newContext({ viewport: vp || { width: 1100, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await p.route('**/*', async route => {
    const rq = route.request(), u = new URL(rq.url());
    if (/\/\.netlify\/functions\/bid-hub/.test(u.pathname)) {
      const qs = {}; u.searchParams.forEach((v, k) => { qs[k] = v; });
      HUB.push(rq.method() + ' ' + (rq.method() === 'GET' ? u.search : rq.postData()));
      const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, WHO);
      try { const o = await F.hub.handler({ httpMethod: rq.method(), headers: {}, queryStringParameters: qs, body: rq.postData() || '' }); return route.fulfill({ status: o.statusCode, contentType: 'application/json', body: o.body }); }
      finally { BI._test.staffAuth = ra; }
    }
    return route.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
  });
  await p.goto('https://crm.test/');
  await p.evaluate(() => { window.TOASTS = []; window._gcToast = m => { window.TOASTS.push(m); }; });
  await p.addScriptTag({ content: BLK.replace(/^<script[^>]*>|<\/script>$/g, '') });
  await p.evaluate(() => { document.getElementById('b').innerHTML = window._gcSuggestInv.btn('J1', 'Demo Clinic Repaint'); });
  return p;
}
const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const invRows = job => rowsOf('invites').filter(r => r.job_id === job && !(r.data || {}).archivedAt).map(r => r.email).sort();

try {
  console.log('C. the CRM page');
  const p = await crmPage();
  await p.click('[data-gcsi-open="J1"]');
  await p.waitForSelector('[data-gcsi-list]', { timeout: 20000 });
  const rows = await p.$$eval('[data-gcsi-row]', l => l.map(e => e.getAttribute('data-gcsi-row')));
  ok('C1 📨 Suggested invites → the list: ⭐ Delta first, Alpha (🏆 award), Beta (past bid), Site Painters, Spark — never ⛔ Do not use / ⛔ blocked / other trade / outside the area', rows.join() === 'delta@deltapaint.test,alpha@alphapaint.test,beta@betapaint.test,site@sitepaint.test,spark@sparkelec.test', rows);
  ok('C2 each row says why (trade • area): "Painting • serves Collierville, Shelby County, TN • 🏆 1 award"; the company name is not repeated as a person', !/Beta Painting · Beta Painting/.test(await txt(p, '[data-gcsi-row="beta@betapaint.test"]')) && /Painting • serves Collierville, Shelby County, TN • 🏆 1 award/.test(await txt(p, '[data-gcsi-row="alpha@alphapaint.test"]')) && /Painting • no service area on file • 1 past bid/.test(await txt(p, '[data-gcsi-row="beta@betapaint.test"]')));
  ok('C3 "⚠ License needed — Electrical — not ticked" on Spark; Beta (no service area on file) not ticked; the others ticked; "3 of 5 ticked"; "📨 Send 3 invites"', /⚠ License needed — Electrical — not ticked/.test(await txt(p, '[data-gcsi-row="spark@sparkelec.test"]')) && !(await p.isChecked('[data-gcsi-tick="spark@sparkelec.test"]'))
    && !(await p.isChecked('[data-gcsi-tick="beta@betapaint.test"]')) && await p.isChecked('[data-gcsi-tick="alpha@alphapaint.test"]') && /3 of 5 ticked/.test(await txt(p, '[data-gcsi-count]')) && /📨 Send 3 invites/.test(await txt(p, '[data-gcsi="send"]')));
  ok('C3b ⭐ Delta shows a ⭐ (a favorite); the others ☆', /⭐/.test(await txt(p, '[data-gcsi-row="delta@deltapaint.test"] [data-gcfav-star]')) && /☆/.test(await txt(p, '[data-gcsi-row="alpha@alphapaint.test"] [data-gcfav-star]')));
  ok('C4 no plans on the job → "⚠ No plans on this job yet — subs may skip it" above the button (it does not block)', /No plans on this job yet — subs may skip it/.test(await txt(p, '[data-gcsi-noplans]')) && !(await p.isDisabled('[data-gcsi="send"]')));
  ok('C5 6:30 PM → "⏰ Sends 7:00 AM" next to the button', /⏰ Sends 7:00 AM/.test(await txt(p, '[data-gcsi-hold]')));
  ok('C6 reading the list sent nothing and made no invite', MAIL.length === 0 && invRows('J1').length === 0 && HUB.every(h => /^GET /.test(h)), HUB);
  await p.screenshot({ path: path.join(SHOTS, 'suggestinv_1.png'), fullPage: false });
  await p.click('[data-gcsi="none"]');
  ok('C7 ☐ None → 0 ticked, "📨 Send 0 invites" disabled', /0 of 5 ticked/.test(await txt(p, '[data-gcsi-count]')) && await p.isDisabled('[data-gcsi="send"]'));
  await p.click('[data-gcsi="all"]');
  ok('C8 ☑ Select all → 4 of 5: every row but the ⚠ License needed one', /4 of 5 ticked/.test(await txt(p, '[data-gcsi-count]')) && !(await p.isChecked('[data-gcsi-tick="spark@sparkelec.test"]')) && await p.isChecked('[data-gcsi-tick="beta@betapaint.test"]'));
  await p.click('[data-gcsi-tick="spark@sparkelec.test"]');
  ok('C8b ticking the ⚠ one by hand still works (5 of 5), the warning stays on the row', /5 of 5 ticked/.test(await txt(p, '[data-gcsi-count]')) && await p.isChecked('[data-gcsi-tick="spark@sparkelec.test"]') && /License needed/.test(await txt(p, '[data-gcsi-row="spark@sparkelec.test"]')));
  await p.click('[data-gcsi-tick="spark@sparkelec.test"]'); await p.click('[data-gcsi-tick="beta@betapaint.test"]');
  ok('C9 untick two → "📨 Send 3 invites"', /📨 Send 3 invites/.test(await txt(p, '[data-gcsi="send"]')));
  await p.click('[data-gcsi="send"]');
  await until(async () => /invited/.test(await txt(p, '[data-gcsi-msg]')));
  const posts = HUB.filter(h => /^POST /.test(h)).map(h => JSON.parse(h.slice(5))).filter(x => x.op !== 'substar');
  ok('C10 ONE op invite with exactly the 3 ticked (the existing path)', posts.length === 1 && posts[0].op === 'invite' && posts[0].jobId === 'J1' && posts[0].emails.slice().sort().join() === 'alpha@alphapaint.test,delta@deltapaint.test,site@sitepaint.test', posts);
  ok('C11 held: "✉️ 3 invited · ⏰ Sends 7:00 AM (3 wait for the morning)"; nothing e-mailed; 3 invite rows', /✉️ 3 invited · ⏰ Sends 7:00 AM \(3 wait/.test(await txt(p, '[data-gcsi-msg]')) && MAIL.length === 0 && invRows('J1').join() === 'alpha@alphapaint.test,delta@deltapaint.test,site@sitepaint.test', [await txt(p, '[data-gcsi-msg]'), MAIL.length, invRows('J1')]);
  await until(async () => (await p.$$('[data-gcsi-row]')).length === 2);
  ok('C12 the list then shows only the two not sent (Beta, Spark)', (await p.$$eval('[data-gcsi-row]', l => l.map(e => e.getAttribute('data-gcsi-row')).join())) === 'beta@betapaint.test,spark@sparkelec.test');
  ok('C12b nobody was starred by any of that (no op substar)', !HUB.some(h => /substar/.test(h)));
  await p.keyboard.press('Escape');
  ok('C13 Esc closes it; no dialogs, no page errors', !(await p.$('#gcsi-ov')) && dialogs === 0 && errs.length === 0, errs);
  await p.context().close();

  const ph = await crmPage({ width: 390, height: 844 });
  await ph.click('[data-gcsi-open="J1"]'); await ph.waitForSelector('[data-gcsi-list]', { timeout: 20000 });
  ok('C14 a phone (390 px): the sheet fits, no sideways scroll; the Send button is on screen width', await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && (await ph.$eval('[data-gcsi="send"]', e => e.getBoundingClientRect().right)) <= 390);
  await ph.context().close();

  WHO = { email: 'crew@grayco-cs.com', name: 'Crew Member', admin: false, role: 'staff' };
  const pc = await crmPage();
  await pc.click('[data-gcsi-open="J1"]');
  await pc.waitForSelector('[data-gcsi-err]', { timeout: 20000 });
  ok('C15 field staff (may not invite) → the server says so; no list, no Send', /Only an admin, an Executive, the office, an estimator, a PM or an APM/.test(await txt(pc, '[data-gcsi-err]')) && !(await pc.$('[data-gcsi="send"]')));
  await pc.context().close();
  WHO = { email: OWN, name: 'Demo Owner', admin: true, role: 'admin' };

  console.log('\nF. ⭐ favorites (CRM)');
  putRow('jobs', 'J3', { id: 'J3', title: 'Demo Gym Paint', address: '9 Demo Rd, Memphis, TN 38103', city: 'Memphis', county: 'Shelby', state: 'TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(30), tradesSought: 'Painting', postedAt: ago(4), postedBy: OWN, createdAt: ago(4) }, { job_id: 'J3' });
  const pf = await crmPage({ width: 1100, height: 1000 });
  await pf.evaluate(() => { document.getElementById('b').innerHTML = window._gcSuggestInv.btn('J3', 'Demo Gym Paint'); });
  await pf.click('[data-gcsi-open="J3"]'); await pf.waitForSelector('[data-gcsi-list]', { timeout: 20000 });
  const f0r = await pf.$$eval('[data-gcsi-row]', l => l.map(e => e.getAttribute('data-gcsi-row')));
  ok('F1 Demo Gym Paint: ⭐ Delta, Alpha, Beta (no area — not ticked), Site Painters', f0r.join() === 'delta@deltapaint.test,alpha@alphapaint.test,beta@betapaint.test,site@sitepaint.test' && !(await pf.isChecked('[data-gcsi-tick="beta@betapaint.test"]')), f0r);
  await pf.click('[data-gcsi-row="beta@betapaint.test"] [data-gcfav-star]');
  await until(async () => (await pf.$$eval('[data-gcsi-row]', l => l.map(e => e.getAttribute('data-gcsi-row')).join())).startsWith('beta@') || (await pf.$$eval('[data-gcsi-row]', l => l[1] && l[1].getAttribute('data-gcsi-row'))) === 'beta@betapaint.test');
  const f1r = await pf.$$eval('[data-gcsi-row]', l => l.map(e => e.getAttribute('data-gcsi-row')));
  const sp1 = HUB.filter(h => /substar/.test(h)).map(h => JSON.parse(h.slice(5)));
  ok('F2 ☆ on Beta → ONE op substar (crmId v_beta, on) → ⭐ Beta moves up with the favorites and is ticked (no area on file, but a favorite); "is a favorite" toast', sp1.length === 1 && sp1[0].crmId === 'v_beta' && sp1[0].on === true && f1r.slice(0, 2).sort().join() === 'beta@betapaint.test,delta@deltapaint.test' && await pf.isChecked('[data-gcsi-tick="beta@betapaint.test"]') && /⭐/.test(await txt(pf, '[data-gcsi-row="beta@betapaint.test"] [data-gcfav-star]')) && /Beta Painting is a favorite/.test(JSON.stringify(await pf.evaluate(() => window.TOASTS))), { f1r, sp1 });
  await pf.click('[data-gcsi="fav"]');
  ok('F3 "⭐ Favorites (2)" shows only the starred', (await pf.$$eval('[data-gcsi-row]', l => l.map(e => e.getAttribute('data-gcsi-row')).sort().join())) === 'beta@betapaint.test,delta@deltapaint.test');
  await pf.click('[data-gcsi="fav"]');
  await pf.screenshot({ path: path.join(SHOTS, 'suggestinv_3.png'), fullPage: false });
  const lg = (await F.hub.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { subfavs: '1' }, body: '' }).catch(() => null));
  const FVm = require(path.join(BUILD, 'netlify/functions/_lib/subfav.js')), lg2 = await FVm.log(10);
  ok('F4 logged: who (the Owner) and when', lg2.length === 1 && lg2[0].by === OWN && lg2[0].on === true && !!lg2[0].at && lg2[0].crmId === 'v_beta', lg2);
  await pf.keyboard.press('Escape');
  /* the 👷 Subs list: a row's ☆ / ⭐ and "⭐ Favorites only" (the CRM's own table, here as plain rows) */
  await pf.evaluate(() => {
    window._crm = { vendors: [{ id: 'v_alpha', name: 'Alpha Painting', email: 'alpha@alphapaint.test', isSub: true, subFlag: '' }, { id: 'v_delta', name: 'Delta Painting', email: 'delta@deltapaint.test', isSub: true, subFlag: 'preferred' }, { id: 'v_bad', name: 'Bad Paint', email: 'bad@badpaint.test', isSub: true, subFlag: 'dnu' }], subs: [] };
    const G = window._gcSuggestInv, rows = window._crm.vendors;
    document.getElementById('host').insertAdjacentHTML('afterend', '<div id="subs" style="margin-top:12px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px"><h3 style="margin:0 0 6px">👷 Subs</h3><div id="fbar">' + G.favBar() + '</div><table class="gc-subcomp"><thead><tr><th>Name</th></tr></thead><tbody>'
      + rows.map(r => '<tr data-row="' + r.id + '"><td><b>' + r.name + '</b><div data-gcfav-row="' + r.id + '">' + G.starBtn(r) + '</div></td></tr>').join('') + '</tbody></table></div>');
  });
  await until(() => pf.evaluate(() => window._gcSuggestInv.favs().length > 0));
  ok('F5 👷 Subs rows: ☆ Alpha, ⭐ Delta; none on a ⛔ Do-not-use sub', /☆/.test(await txt(pf, '[data-gcfav-row="v_alpha"]')) && /⭐/.test(await txt(pf, '[data-gcfav-row="v_delta"]')) && !(await pf.$('[data-gcfav-row="v_bad"] [data-gcfav-star]')));
  await pf.click('[data-gcfav-row="v_alpha"] [data-gcfav-star]');
  await until(async () => /⭐/.test(await txt(pf, '[data-gcfav-row="v_alpha"]')));
  const recA = await pf.evaluate(() => window._crm.vendors.find(v => v.id === 'v_alpha'));
  ok('F6 ☆ on Alpha\'s row → op substar → ⭐; the CRM record\'s ⭐ Preferred flag set (who / when on it too)', /⭐/.test(await txt(pf, '[data-gcfav-row="v_alpha"]')) && recA.subFlag === 'preferred' && !!recA.subFlagAt && /Demo Owner|owner@/.test(recA.subFlagBy), recA);
  await pf.check('[data-gcfav-only]');
  ok('F7 "⭐ Favorites only" hides the rows that are not starred', await pf.isVisible('tr[data-row="v_alpha"]') && await pf.isVisible('tr[data-row="v_delta"]') && !(await pf.isVisible('tr[data-row="v_bad"]')));
  await pf.uncheck('[data-gcfav-only]');
  ok('F8 no dialogs, no page errors, no e-mail', dialogs === 0 && errs.length === 0 && MAIL.length === 0, errs);
  await pf.context().close();

  console.log('\nS. the bid site');
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop', { deviceScaleFactor: 2 });
  const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); P.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await P.goto('https://bids.test/');
  await W.bidsLogin(P, OWN, 'Pass-st_owner');
  await P.waitForSelector('h3:has-text("Demo Library Paint")', { timeout: 30000 }); await P.click('h3:has-text("Demo Library Paint")');
  await P.waitForSelector('[data-sugg-open]', { timeout: 20000 });
  ok('S1 the staff job page → ✉️ Invite subs has "📨 Suggested invites"', /Suggested invites/.test(await txt(P, '[data-sugg-open]')));
  await P.click('[data-sugg-open]');
  await P.waitForSelector('[data-sugg-list]', { timeout: 20000 });
  const srows = await P.$$eval('[data-sugg-row]', l => l.map(e => e.getAttribute('data-sugg-row')));
  ok('S2 the same list as the CRM (Memphis job): the ⭐ ones first (Alpha, Beta, Delta — starred above), then Site Painters, Spark', srows.slice(0, 3).sort().join() === 'alpha@alphapaint.test,beta@betapaint.test,delta@deltapaint.test' && srows.slice(3).join() === 'site@sitepaint.test,spark@sparkelec.test', srows);
  ok('S3 why (trade • area), "⚠ License needed" unticked, the plans warning, "⏰ Sends 7:00 AM", "📨 Send 4 invites"', /Painting • serves Memphis, Shelby County, TN/.test(await txt(P, '[data-sugg-row="alpha@alphapaint.test"]')) && /License needed — Electrical/.test(await txt(P, '[data-sugg-row="spark@sparkelec.test"]'))
    && !(await P.isChecked('[data-sugg-tick="spark@sparkelec.test"]')) && /No plans on this job yet — subs may skip it/.test(await txt(P, '[data-sugg-noplans]')) && /Sends 7:00 AM/.test(await txt(P, '[data-sugg-hold]')) && /Send 4 invites/.test(await txt(P, '[data-sugg-send]')) && /⭐/.test(await txt(P, '[data-sugg-star="beta@betapaint.test"]')) && /☆/.test(await txt(P, '[data-sugg-star="site@sitepaint.test"]')));
  await P.locator('[data-sugg]').scrollIntoViewIfNeeded();
  await P.locator('[data-sugg]').screenshot({ path: path.join(SHOTS, 'suggestinv_2.png') });
  await P.click('[data-sugg-none-btn]');
  ok('S4 None → Send disabled', await P.isDisabled('[data-sugg-send]'));
  await P.click('[data-sugg-all]');
  ok('S4b Select all skips the ⚠ License needed row (4 of 5)', !(await P.isChecked('[data-sugg-tick="spark@sparkelec.test"]')) && /4 of 5/.test(await txt(P, '[data-sugg-count]')));
  await P.click('[data-sugg-send]');
  await until(async () => /invited/.test(await txt(P, '[data-sugg-msg]')), 20000);
  ok('S5 Send → invite-send (the existing path): 4 invited, held for 7:00 AM, nothing e-mailed; rows made', /4 invited · ⏰ Sends 7:00 AM \(4\)/.test(await txt(P, '[data-sugg-msg]')) && MAIL.length === 0 && invRows('J2').join() === 'alpha@alphapaint.test,beta@betapaint.test,delta@deltapaint.test,site@sitepaint.test', [await txt(P, '[data-sugg-msg]'), invRows('J2')]);
  await until(async () => (await P.$$('[data-sugg-row]')).length === 1);
  ok('S6 the list then shows only Spark Electric; the job\'s invite list shows the 4', (await P.$$eval('[data-sugg-row]', l => l.map(e => e.getAttribute('data-sugg-row')).join())) === 'spark@sparkelec.test' && !!(await until(() => P.$('[data-invite-row="alpha@alphapaint.test"]'), 10000)));
  /* ⭐ on the bid site's approved subs */
  await P.click('text=' + 'Approved Subs').catch(() => {});
  await P.waitForSelector('[data-sub-star]', { timeout: 20000 });
  ok('S8 approved subs: a ☆ / ⭐ on each (Site Painters ☆) and "⭐ Favorites"', /☆/.test(await txt(P, '[data-sub-star="u_site"]')) && !!(await P.$('[data-fav-only]')));
  await P.click('[data-sub-star="u_site"]');
  await until(async () => /⭐/.test(await txt(P, '[data-sub-star="u_site"]')), 15000);
  const lg3 = await require(path.join(BUILD, 'netlify/functions/_lib/subfav.js')).log(10);
  ok('S9 ☆ → ⭐ Site Painters (sub-star, logged: the Owner, when; a bid-site account → by e-mail)', /⭐/.test(await txt(P, '[data-sub-star="u_site"]')) && lg3[0] && lg3[0].key === 'e:site@sitepaint.test' && lg3[0].by === OWN && lg3[0].on === true, lg3[0]);
  await P.click('[data-fav-only]');
  ok('S10 "⭐ Favorites" shows only the starred approved subs', (await P.$$('[data-sub-star]')).length === 1);
  await P.click('[data-fav-only]');
  ok('S7 no dialogs, no page errors', dialogs === 0 && errs.length === 0, errs);
  await ctx.close();
} catch (e) { ok('no crash: ' + String(e && e.message).slice(0, 300), false); }
await browser.close();
const bad = R.filter(x => !x).length;
console.log(bad ? bad + ' FAILED of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(bad ? 1 : 0);
