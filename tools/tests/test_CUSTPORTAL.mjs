// test_CUSTPORTAL.mjs [repo] [shot-dir] — patch CUSTHOME (owner 12/17): the customer portal for a made-up customer, desktop 1366 and phone 390.
//   · zero page errors, zero 4xx / 5xx answers, no sideways scroll;
//   · every Home section shows the job's own info (job, PM, papers to sign, schedule, photos, invoices, messages, warranty, house record);
//   · features the company keeps Hidden (⚙ Admin → 🏠 Customer portal home: maintenance plans, the referral program) are not on the page;
//   · with ⏸ data-entry mode ON the portal works the same (the portal is live in every way — only e-mails / texts are held);
//   · the ⚙ Admin control (tools/custhome_block.js over /custhome-core.js): On / Hidden switches, owner / admin only.
// Screenshots at 2×: portal_home_desktop.png, portal_home_phone.png, portal_home_phone_paused.png, admin_custhome.png.
// Offline: the customer-portal world (in-memory Supabase); made-up people only.
import path from 'path'; import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.argv[3] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/custportal/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const S = W.S;
W.setAt('2026-12-17T16:00:00Z');
W.seedSample({ crmDocs: false });
const srv = await W.startServer(), b = await W.launch();

async function look(kind, label){
  const ctx = await W.context(b, kind, kind === 'desktop' ? { dsf: 2, clock: true } : { clock: true });
  const pg = await ctx.newPage(), errs = [], bad = [];
  pg.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 200)));
  pg.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace(/#.*$/, '').slice(0, 120)); });
  await pg.goto(srv.ORIGIN + '/#t=' + S.link);
  await pg.waitForFunction(() => /Roof & Kitchen/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(3500);
  const v = await pg.evaluate(() => {
    const vis = sel => Array.prototype.some.call(document.querySelectorAll(sel), e => e.offsetParent !== null && e.getBoundingClientRect().height > 0);
    return { text: document.body.innerText, sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      plans: vis('#gcpp-maint'), referral: vis('#gcRefCard') || vis('#gcrefer'), photos: document.querySelectorAll('img').length };
  });
  await pg.screenshot({ path: path.join(SHOTS, 'portal_home_' + label + '.png'), fullPage: true });
  await ctx.close();
  return Object.assign(v, { errs, bad });
}
function checks(v, label){
  ok(!v.errs.length, label + ': zero page errors', v.errs);
  ok(!v.bad.length, label + ': zero 4xx / 5xx answers', v.bad);
  ok(v.sw <= v.iw + 1, label + ': no sideways scroll', { sw: v.sw, iw: v.iw });
  const T = v.text;
  const want = { job: /Roof & Kitchen/, pm: /Dana Rivers|Dana/, sign: /Estimate #1042|Kitchen remodel/, changeOrder: /Change order #2|architectural shingles/i,
    schedule: /Kitchen demolition|Final walkthrough|Roof tear-off|Materials delivered|schedule/i, update: /Materials are on site|shingles and underlayment/i, warranty: /warranty/i, payments: /1002|\$19,300|Progress draw|Payments|Invoice/i };
  const miss = Object.keys(want).filter(k => !want[k].test(T));
  ok(!miss.length, label + ': the Home sections show the job\'s own info (job, PM, papers to sign, change order, schedule, updates, warranty, payments)', miss);
  ok(v.photos >= 2, label + ': photos on the page', v.photos);
  ok(!v.plans && v.referral, label + ': maintenance plans are not on the page; the referral program is (a homeowner)', { plans: v.plans, referral: v.referral });
  ok(!/margin 31%|INTERNAL|Ridgeline|8,765\.43/.test(T), label + ': nothing internal (sub, margin, internal notes)', (T.match(/margin 31%|INTERNAL|Ridgeline|8,765\.43/) || [])[0]);
}
console.log('A. desktop');
checks(await look('desktop', 'desktop'), 'desktop');
console.log('B. phone 390');
checks(await look('phone', 'phone'), 'phone');
console.log('C. data-entry mode ON: the portal is the same');
W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' }); W.resetCaches();
const vp = await look('phone', 'phone_paused');
checks(vp, 'paused');
const msg = await W.handlerCall('portal-access', { action: 'c-send', text: 'Can the crew start at 8?' }, { 'x-portal-token': S.link });
ok(msg.status === 200 && msg.data.ok !== false, 'paused: the customer can still send a message to the PM', { s: msg.status, d: msg.data });
W.put('gc_automation_pause', { on: false });

console.log('D. ⚙ Admin → 🏠 Customer portal home');
const core = fs.readFileSync(path.join(ROOT, 'custhome-core.js'), 'utf8'), block = fs.existsSync(path.join(ROOT, 'tools/custhome_block.js')) ? fs.readFileSync(path.join(ROOT, 'tools/custhome_block.js'), 'utf8') : '';
const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const m = /<script id="gc-patch-custhome">\n([\s\S]*?)\n<\/script><!-- \/gc-patch-custhome -->/.exec(idx);
ok(!!m && m[1] === block.replace(/\n+$/, ''), 'index.html carries tools/custhome_block.js word for word; /custhome-core.js is loaded', !!m);
ok(/src="custhome-core\.js"/.test(idx), 'index.html loads /custhome-core.js');
ok(!/\b(alert|confirm|prompt)\(/.test(block.replace(/\/\*[\s\S]*?\*\//g, '')) && !/navy|#0F1D2F|#1e3a8a/i.test(block) && !/setInterval/.test(block), 'no pop-ups, no navy, no timers that reach the cloud');
async function adminShot(admin){
  const ctx = await W.context(b, 'desktop', { dsf: 2 }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  let saved = null, st = { ok: true, autoSend: true, plans: false, home: {} };
  await pg.route(/\/\.netlify\/functions\/portal$/, async r => { const bd = JSON.parse(r.request().postData() || '{}'); if (bd.set) { if (!admin) return r.fulfill({ status: 403, contentType: 'application/json', body: '{"ok":false,"error":"Only an owner or an admin"}' }); saved = bd.set; Object.assign(st.home, bd.set.home); } return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(st) }); });
  const HTML = '<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{font-family:system-ui;margin:16px;background:#f8fafc}</style></head><body><h2 style="font:800 18px system-ui">⚙ Admin → 🏠 Customer portal home</h2><div id="box"></div>'
    + '<script>window.__GC_AUTH__={isAdmin:function(){return ' + (admin ? 'true' : 'false') + ';}};window._gcAdmAddSection=function(c){window.__SEC=c;c.render(document.getElementById("box"));return true;};</script>'
    + '<script>' + core + '</script><script>' + block + '</script></body></html>';
  await pg.route(srv.ORIGIN + '/__custhome_admin', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
  await pg.goto(srv.ORIGIN + '/__custhome_admin', { waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('[data-ch-row="plans"]', { timeout: 10000 }).catch(() => {});
  const rows = await pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('[data-ch-row]'), r => r.getAttribute('data-ch-row') + ':' + (r.querySelector('[data-ch-state]') || {}).getAttribute('data-ch-state')));
  let after = null;
  if (admin) {
    await pg.screenshot({ path: path.join(SHOTS, 'admin_custhome.png'), fullPage: true });
    await pg.click('[data-ch-row="referral"] [data-ch-set="hidden"]');
    await pg.waitForSelector('[data-ch-msg]', { timeout: 5000 }).catch(() => {});
    after = await pg.evaluate(() => ({ st: (document.querySelector('[data-ch-row="referral"] [data-ch-state]') || {}).getAttribute('data-ch-state'), msg: (document.querySelector('[data-ch-msg]') || {}).textContent }));
  }
  const disabled = await pg.evaluate(() => Array.prototype.every.call(document.querySelectorAll('[data-ch-set]'), b => b.disabled));
  await ctx.close();
  return { rows, after, saved, disabled, errs };
}
const A1 = await adminShot(true);
ok(A1.rows.join() === 'plans:hidden,referral:on,review:on,heard:on,myhome:on,project:on,choices:on,needs:on,checklist:on,updates:on', 'defaults: maintenance plans Hidden (not finished); the finished features and the referral program On', A1.rows);
ok(A1.after && A1.after.st === 'hidden' && /saved/.test(A1.after.msg || '') && A1.saved && A1.saved.home && A1.saved.home.referral === 'hidden', 'an admin switches the referral program Hidden → saved (portal settings, set.home)', A1);
ok(!A1.errs.length, 'the admin control: zero page errors', A1.errs);
const A2 = await adminShot(false);
ok(A2.disabled && !A2.saved, 'not an owner / admin → read-only (every switch disabled)', A2);

await b.close(); await srv.close();
console.log('\nscreenshots: ' + SHOTS);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
