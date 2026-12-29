/* test_CRAWL_CUSTPORTAL.mjs <repo> [phone|desktop|all] — patch CRAWL (owner 12/17: "are everything we've been installing being tested,
   especially any portal or customer or anything public that other people use — they have to work for sure, all buttons").
   The CUSTOMER PORTAL (portal.grayco-cs.com: portal.html + portal-app.js), click every button, on a 390 px phone and a desktop.
   Offline: custportal_world.mjs — the REAL netlify functions behind a local server that applies netlify.toml's portal rules, a fake
   Supabase / Resend / CompanyCam, and a FAKE payment processor (api.stripe.com answered in this process; the checkout page is a local
   stand-in). The made-up SAMPLE job (Sample Customer, 123 Sample St). Nothing leaves this computer.
     1 the sign-in page (nobody signed in): every control (Forgot password, the code, sign-up, language …)
     2 sign in as the made-up customer (e-mail + starter password → "Make your own password" → home)
     3 every screen reachable from the nav (Home · Photos · Documents · Payments · Messages, and the sheets / pages a tap opens, two levels
       down): every visible control tapped (crawl_lib.mjs: dead taps, JS errors, blank screens, broken pictures, 4xx / 5xx, undefined /
       null / NaN on the page, sideways scroll on the phone, covered controls); Sign out tapped last
     4 the buttons that send, pay or sign, with good input: message to GrayCo, sign a change order (drawn), request a change, add photos,
       💳 Pay now → Card (the processor mock is called; the page goes to its secure page), open the invoice
   Report: a table per device — screen → button → result. Screenshots of broken buttons: CRAWL_SHOTS (scratch). Exit 1 on any FAIL. */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
import * as C from './crawl_lib.mjs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEVS = (process.argv[3] && process.argv[3] !== 'all') ? process.argv[3].split(',') : ['phone', 'desktop'];
const W = await import(pathToFileURL(path.join(HERE, 'custportal_world.mjs')).href);
const S = W.S;

/* ── the FAKE payment processor (test_PORTALPAY's): api.stripe.com is answered here, never called ── */
const STRIPE = { calls: [], n: 0 };
{ const worldFetch = globalThis.fetch;
  const form = b => { const o = {}; String(b || '').split('&').filter(Boolean).forEach(kv => { const i = kv.indexOf('='); o[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); }); return o; };
  globalThis.fetch = async (url, o) => {
    const u = new URL(String(url));
    if (u.hostname === 'api.stripe.com') { o = o || {}; const f = form(o.body); STRIPE.calls.push({ path: u.pathname, form: f }); const id = 'cs_test_fake' + (++STRIPE.n);
      return { ok: true, status: 200, json: async () => ({ id, object: 'checkout.session', url: 'https://checkout.stripe.test/c/pay/' + id, amount_total: +f['line_items[0][price_data][unit_amount]'] }), headers: { get: () => null } }; }
    if (/(^|\.)twilio\.com$/.test(u.hostname)) return { ok: true, status: 201, json: async () => ({ sid: 'SMtest' }), text: async () => '{}', headers: { get: () => null } };   /* never a real text */
    return worldFetch(url, o);
  };
}
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test_' + 'FakeForOfflineTests01', STRIPE_WEBHOOK_SECRET: 'whsec_' + 'FakeSigningSecretForTests' });   /* made-up test values, not keys */
['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'].forEach(k => delete process.env[k]);

const CO3 = 'sr_' + S.pid + '_change_order_CO3';
function seed(){
  W.setDay(); W.seedSample({ crmDocs: false, photos: 11 });
  const inv = W.get('invs'); inv.push({ id: 'INVS3', pid: S.pid, po: 'S1001', invNum: '1003', type: 'client', drawType: 'Progress draw 2', amt: 2500, status: 'Sent', date: '2026-11-01', dueDate: '2026-11-20', emailedAt: '2026-11-01T15:00:00Z' }); W.put('invs', inv);
  W.resetCaches(); try { require(path.join(W.FNDIR, 'portal-pay.js'))._reset(); } catch (e) {}
}
function addCo3(){   /* a fresh change order to sign in the flows (the crawl may have signed / declined the others) */
  const r = W.get('gc_sign_requests').filter(x => x.id !== CO3);
  r.push({ id: CO3, pid: S.pid, kind: 'change_order', refId: 'CO3', title: 'Change order #3 — Skylight', amount: 900, status: 'pending', createdAt: '2026-11-01T15:00:00.000Z', lines: [{ l: 'Add one skylight over the kitchen', r: '$900.00' }] });
  W.put('gc_sign_requests', r); W.resetCaches();
}

const srv = await W.startServer();
const { chromium } = C.playwright();
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + W.HOST + ' 127.0.0.1', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + W.HOST] });
const ORIGIN = srv.ORIGIN;
const newContext = session => async kind => {
  const ctx = await browser.newContext(C.DEVICE[kind]);
  await ctx.route(W.SB + '/**', r => { const u = new URL(r.request().url()); const name = decodeURIComponent(u.pathname.replace(/^.*\/crm-files\//, '')); const f = W.FILES[name];
    return f ? r.fulfill({ status: 200, contentType: f.type || (/\.pdf$/.test(name) ? 'application/pdf' : 'image/jpeg'), body: f.bytes }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route(W.CC_IMG + '/**', r => { const f = W.FILES[new URL(r.request().url()).pathname.slice(1)]; return f ? r.fulfill({ status: 200, contentType: 'image/jpeg', body: f.bytes }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://checkout.stripe.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Fake checkout</title><h1 id="fakepay">Fake payment page (test stand-in)</h1>' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await ctx.addInitScript(([s]) => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); localStorage.setItem('gc_lang', 'en'); if (s) localStorage.setItem('gc_portal_s', s); } catch (e) {} }, [session || '']);
  return ctx;
};
const isLocal = u => u.host.split(':')[0] === W.HOST || u.host === W.SB_HOST || u.host === new URL(W.CC_IMG).host;
const isPortalPage = u => u.host.split(':')[0] === W.HOST && !/\.(pdf|jpe?g|png)$/i.test(u.pathname) && !/\/object\//.test(u.pathname);
const isAway = href => { try { return new URL(href).host.split(':')[0] !== W.HOST; } catch (e) { return false; } };
const signedOut = async pg => !!(await pg.waitForSelector('#siEmail, #siLogin, #signinBox', { timeout: 15000 }).catch(() => null));
/* expected answers: after Sign out the old session is gone; on the sign-in page a made-up e-mail / wrong code is refused with words */
const afterSignOut = (n, c) => /sign ?out|salir/i.test(c.label) && n.st === 404;
const SKIP = [];   /* nothing skipped beyond tel: / sms: / mailto: (href checked) and archive / delete (listed) — see crawl_lib.mjs */

const runs = [];
for (const kind of DEVS) {
  seed();
  console.log('\n═══ customer portal · ' + kind + ' ═══');
  const rows = [];
  /* 1. the sign-in page, nobody signed in */
  rows.push(...(await C.crawl({ site: 'custportal', kind, user: 'signin', label: 'the portal sign-in page', startName: 'Sign-in', newContext: newContext(''), isLocal, isPortalPage, isAway, signedOut, skip: SKIP, budget: 700,
    okError: (n) => /signin|signup|register|code|reset|forgot|verify|whoami|invite|trade/i.test(n.action) && n.st >= 400 && n.st < 500,
    start: async pg => { await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }).catch(() => {}); return !!(await pg.waitForSelector('#siEmail', { timeout: 45000 }).catch(() => null)); } })).map(r => Object.assign(r, { screen: 'Sign-in: ' + r.screen })));
  seed();
  /* 2. sign in as the made-up customer, the way a person does */
  let SESSION = '';
  { const ctx = await newContext('')(kind), pg = await ctx.newPage();
    const step = C.flowRunner({ site: 'custportal', user: 'customer', kind, pg, rows, isLocal, okStatus: (u, st, rq) => /portal-access/.test(u.pathname) && st === 401 });
    await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
    await step('sign in', 'e-mail + starter password → Log in → "Make your own password"', async () => {
      await pg.waitForSelector('#siEmail', { timeout: 45000 }); await pg.fill('#siEmail', S.customer.email); await pg.fill('#siPw', 'Sample'); await pg.click('#siLogin');
      await pg.waitForSelector('#siCode', { timeout: 30000 }); await pg.fill('#siCode', W.lastCode()); await pg.click('#siVerify');   /* patch FIRSTCODE: the e-mailed code */
      await pg.waitForSelector('#setPwStep', { timeout: 30000 }); return 'the set-your-own-password step'; });
    await step('sign in', 'a new password → Save → home (the job)', async () => {
      await pg.fill('#spNew', 'Birch-Lane-' + kind); await pg.fill('#spNew2', 'Birch-Lane-' + kind); await pg.click('#spSave');
      await pg.waitForSelector('#track', { timeout: 30000 }); SESSION = await pg.evaluate(() => localStorage.getItem('gc_portal_s') || '');
      return !!SESSION && 'home: ' + (await pg.innerText('#track')).replace(/\s+/g, ' ').slice(0, 80); });
    await ctx.close(); }
  /* 3. every screen, every control */
  if (SESSION) rows.push(...await C.crawl({ site: 'custportal', kind, user: 'customer', label: 'the customer portal', startName: 'Home', newContext: newContext(SESSION), isLocal, isPortalPage, isAway, signedOut, skip: SKIP, okError: afterSignOut,
    start: async pg => { await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }).catch(() => {}); return !!(await pg.waitForSelector('#track', { timeout: 45000 }).catch(() => null)); } }));
  /* 4. send / sign / pay with good input (a second sign-in with the customer's own password) */
  addCo3();
  { const ctx = await newContext('')(kind), pg = await ctx.newPage();
    const step = C.flowRunner({ site: 'custportal', user: 'customer', kind, pg, rows, isLocal });
    const tabTo = async k => { await pg.click('#tabs button[data-tab="' + k + '"]'); await C.sleep(700); };
    await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
    const ok = await step('sign in again', 'own password → home', async () => {
      await pg.waitForSelector('#siEmail', { timeout: 45000 }); await pg.fill('#siEmail', S.customer.email); await pg.fill('#siPw', 'Birch-Lane-' + kind); await pg.click('#siLogin');
      await pg.waitForSelector('#track', { timeout: 30000 }); return 'signed in'; });
    if (ok) {
      await step('message', 'Messages → type → Send → on the job for the PM + shown in the thread', async () => {
        await tabTo('msgs'); await pg.waitForSelector('#cMsgText', { timeout: 15000 }); const txt = 'Crawl check message (' + kind + ')';
        await pg.fill('#cMsgText', txt); await pg.click('#cMsgSend');
        const row = await C.until(() => (W.TABLES.gc_portal_msg || []).find(m => m.project_id === S.pid && m.side === 'them' && m.text === txt));
        const shown = await C.until(() => pg.evaluate(t => (document.getElementById('cMsgList') || {}).textContent.includes(t), txt));
        if (!row) throw new Error('no message reached the server'); if (!shown) throw new Error('the message is not shown in the thread');
        return 'portal-access c-send → gc_portal_msg row; the thread shows it'; });
      await step('sign', 'Change order #3: consent + name + drawn signature → Sign → ✓ Signed (server: signed, drawn)', async () => {
        await tabTo('home'); const sel = '#gcesign .es-item[data-id="' + CO3 + '"]'; await pg.waitForSelector(sel, { timeout: 20000 });
        await pg.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);
        for (const c of await pg.$$(sel + ' input[type=checkbox]')) if (!(await c.isChecked())) await c.check();
        await pg.fill(sel + ' input.sel-name', 'Sample Customer');
        const cv = await pg.$(sel + ' canvas'); await cv.scrollIntoViewIfNeeded(); const bb = await cv.boundingBox();
        await pg.mouse.move(bb.x + 20, bb.y + 30); await pg.mouse.down(); for (let i = 1; i < 15; i++) await pg.mouse.move(bb.x + 20 + i * 12, bb.y + 30 + (i % 3) * 8); await pg.mouse.up();
        await pg.click(sel + ' .es-sign');
        const st = await C.until(() => pg.evaluate(s => { const e = document.querySelector(s); return e && e.getAttribute('data-status') === 'signed' && e.textContent; }, sel), 25000);
        const sr = W.get('gc_sign_requests').find(x => x.id === CO3);
        if (!(sr && sr.status === 'signed' && sr.signed && sr.signed.drawn)) throw new Error('not signed on the server: ' + JSON.stringify(sr && { status: sr.status, signed: !!sr.signed }));
        if (!st || !/Signed by Sample Customer/.test(st)) throw new Error('the page does not say signed: ' + String(st).slice(0, 120));
        return 'portal-sign → signed (drawn); the page: "Signed by Sample Customer"'; });
      await step('request', '➕ Request a change → text → Send → thanks + the request in the CRM', async () => {
        await tabTo('home'); await pg.waitForSelector('#gcpr-change', { timeout: 15000 }); await pg.click('#gcpr-change'); await pg.waitForSelector('#gcpr-text');
        const txt = 'Crawl check: paint the front door (' + kind + ')'; await pg.fill('#gcpr-text', txt); await pg.click('#gcpr-send');
        await pg.waitForSelector('#gcpr-thanks', { timeout: 20000 });
        if (!(W.get('gc_portal_requests') || []).some(x => x.text === txt && x.pid === S.pid)) throw new Error('the request did not reach the server');
        await pg.click('#gcpr-done').catch(() => {}); return 'portal-req → gc_portal_requests; "thanks" shown'; });
      await step('photos', '＋ Add photos → a new picture → "1 photo added" + in GrayCo Photos as the customer\'s', async () => {
        await tabTo('photos'); await pg.waitForSelector('#gpAdd', { timeout: 20000 });
        const before = (W.get('gc_photos') || []).filter(x => x.source === 'customer').length;
        /* a picture of its own (other pixels): the crawl may already have sent the shared test photo, and the server keeps one copy per picture */
        const seedc = Date.now() % 200, png = C.pngOf(30 + seedc, kind === 'phone' ? 90 : 160, 220 - seedc, 64);
        await pg.setInputFiles('#gpAddFiles', { name: 'flow-photo-' + kind + '.png', mimeType: 'image/png', buffer: png });
        await pg.waitForFunction(() => /photo(s)? added/i.test((document.getElementById('gpAddMsg') || {}).textContent || ''), null, { timeout: 40000 });
        const after = (W.get('gc_photos') || []).filter(x => x.source === 'customer').length;
        if (after !== before + 1) throw new Error('photos on the server: ' + before + ' → ' + after);
        return 'portal photo-add → gc_photos (customer); the page: "' + (await pg.innerText('#gpAddMsg')).trim() + '"'; });
      await step('pay', '💳 Pay now → Card → the processor mock gets the checkout for the invoice\'s balance → the secure payment page', async () => {
        await tabTo('pay'); await pg.waitForSelector('[data-pp-now="INVS3"]', { timeout: 20000 });
        const n0 = STRIPE.calls.length; await pg.click('[data-pp-now="INVS3"]');
        await pg.waitForSelector('[data-pp-inv="INVS3"] [data-pp-m="card"]', { state: 'visible', timeout: 10000 });
        const said = await pg.innerText('[data-pp-inv="INVS3"] .pp-msg').catch(() => '');
        await Promise.all([pg.waitForURL(/checkout\.stripe\.test/, { timeout: 25000 }), pg.click('[data-pp-inv="INVS3"] [data-pp-m="card"]')]);
        const call = STRIPE.calls.slice(n0).pop();
        if (!call) throw new Error('the processor mock was never called');
        const amt = +call.form['line_items[0][price_data][unit_amount]'];
        if (!(amt >= 250000)) throw new Error('checkout amount ' + amt + ' (cents) — expected the $2,500.00 balance (+ any card fee)');
        return 'portal-pay checkout → processor mock (' + amt + ' cents, ' + (call.form['payment_method_types[0]'] || 'card') + ') · the page said "' + said.replace(/\s+/g, ' ').slice(0, 60) + '" → ' + pg.url(); });
      await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }); await pg.waitForSelector('#track', { timeout: 45000 }).catch(() => {});
      await step('invoice', 'Payments → 📄 View invoice → the invoice opens (its number and amount)', async () => {
        await tabTo('pay'); await pg.waitForSelector('[data-inv-open="INVS2"]', { timeout: 20000 });
        const pop = ctx.waitForEvent('page', { timeout: 20000 }); await pg.click('[data-inv-open="INVS2"]'); const ip = await pop;
        await ip.waitForSelector('#topTotal', { timeout: 25000 }); await C.sleep(800); const it = await ip.evaluate(() => document.body.innerText);
        await ip.close();
        if (!(/INVOICE/.test(it) && /\$19,300\.00/.test(it))) throw new Error('the invoice page: ' + it.slice(0, 120));
        return 'the invoice: INVOICE · $19,300.00'; });
    }
    await ctx.close(); }
  runs.push({ user: 'customer', label: 'customer portal', kind, rows });
}
await browser.close().catch(() => {}); await srv.close().catch(() => {});
const fails = C.report('custportal', runs);
process.exit(fails ? 1 : 0);
