// patch OWNERANS 6 (owner 12/15: "Sure we can do the undo on emails 10 seconds") — the CRM's ✉️ New e-mail box (window._gcCompose):
//   A. ✉️ Send → a "Sending… Undo" toast; nothing is posted for 10 s, then exactly one send-email post (the real 10 s default)
//   B. Undo → nothing is posted, the e-mail is open again with Send enabled and "Not sent — undone"
//   C. closing the box while it waits does not cancel it (it still goes once)
//   D. leaving the page (pagehide) while it waits sends it at once, keepalive
//   E. a message too big for keepalive (files from this device) goes right away — no Undo
//   F. no alert / confirm / prompt, no page errors, no new interval timer; the toast fits a phone (390 px)
// + patch OWNERANS 7 ("Yes hide QuickBooks wording"): with QuickBooks retired the QB # badges read "Acct #…" / "Accounting …", the copy
//   toast says "accounting", and no question box opens (the real QBCSV script cut from index.html)
// The page under test is the real gc-patch-ap2 script cut from index.html. Run: node tools/tests/test_OWNERANS_mail.mjs
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/ownerans';
fs.mkdirSync(SHOTS, { recursive: true });
const i0 = html.indexOf('window._gcCompose = function(o){'), a = html.indexOf('>', html.lastIndexOf('<script', i0)) + 1, b = html.indexOf('</script>', i0);
const AP2 = html.slice(a, b);
const page0 = '<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0;font-family:Arial;background:#fff"><div id="root"><main>CRM</main></div></body>';
const R = []; const ok = (c, m, x) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch();
async function open(width, ms){
  const ctx = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await ctx.newPage();
  const st = { posts: [], errs: [], dialogs: 0 };
  page.on('pageerror', e => st.errs.push(e.message)); page.on('dialog', d => { st.dialogs++; d.dismiss().catch(() => {}); });
  await page.route('http://crm.test/**', r => {
    const u = r.request().url();
    if (/send-email/.test(u)) { st.posts.push({ at: Date.now(), body: r.request().postData() || '', keepalive: null }); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) }); }
    if (/\.netlify\/functions\//.test(u)) return r.fulfill({ contentType: 'application/json', body: '{}' });
    return r.fulfill({ contentType: 'text/html; charset=utf-8', body: page0 });
  });
  await page.goto('http://crm.test/');
  await page.evaluate(ms => {
    window.__GC_AUTH__ = { email: () => 'pm.demo@grayco-cs.com', isAdmin: () => false };
    window._crm = { projects: [], users: [{ email: 'pm.demo@grayco-cs.com', name: 'Demo PM' }], projectDocs: [] };
    if (ms) window.__GC_MAIL_UNDO_MS__ = ms;
    window.__iv = 0; const si = window.setInterval; window.setInterval = function(){ window.__iv++; return si.apply(window, arguments); };
    window.alert = window.confirm = window.prompt = function(){ window.__dlg = (window.__dlg || 0) + 1; };
  }, ms || 0);
  await page.addScriptTag({ content: AP2 });
  await page.evaluate(() => { window.__iv0 = window.__iv; });
  return { ctx, page, st };
}
async function compose(page, body){
  await page.evaluate(b => window._gcCompose({ to: 'customer@example.test', subject: 'Test subject', body: b }), body || 'Hello from the CRM');
  await page.waitForSelector('#' + await page.evaluate(() => { const b = document.querySelector('._cmSend'); return b.closest('[id]').id; }));
  await page.click('._cmSend');
}

/* A — the real 10 s */
{
  const { ctx, page, st } = await open(1280);
  const t0 = Date.now(); await compose(page);
  await page.waitForSelector('#gc-mail-undo [data-mail-undo]', { timeout: 3000 });
  const toast = await page.evaluate(() => document.getElementById('gc-mail-undo').textContent);
  ok(/Sending/.test(toast) && /Undo/.test(toast), 'A1 ✉️ Send → a "Sending… Undo" toast', toast);
  await page.screenshot({ path: path.join(SHOTS, 'mailundo_desktop.png') });
  await sleep(8000);
  ok(st.posts.length === 0, 'A2 nothing is posted to send-email for the first 8 s', st.posts.length);
  await page.waitForFunction(() => /Sent/.test((document.querySelector('._cmNote') || {}).textContent || '') || /sent/.test((document.getElementById('gc-mail-undo') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
  const dt = st.posts.length ? st.posts[0].at - t0 : -1;
  ok(st.posts.length === 1 && dt >= 9500 && dt < 13000, 'A3 after 10 s exactly one send-email post (' + dt + ' ms)', st.posts.length);
  const p = st.posts[0] ? JSON.parse(st.posts[0].body) : {};
  ok(p.mode === 'personal' && p.to === 'customer@example.test' && p.subject === 'Test subject' && /Hello from the CRM/.test(p.html), 'A4 the post is the same e-mail as before (personal, to, subject, message)', p);
  ok(await page.evaluate(() => window.__iv === window.__iv0), 'F1 no interval timer was started by the send (one local timeout only)');
  ok(!st.errs.length && !st.dialogs && !(await page.evaluate(() => window.__dlg)), 'F2 no page errors, no alert / confirm / prompt', st.errs);
  await ctx.close();
}
/* B — Undo */
{
  const { ctx, page, st } = await open(1280, 1500);
  await compose(page);
  await page.waitForSelector('#gc-mail-undo [data-mail-undo]');
  await page.click('#gc-mail-undo [data-mail-undo]');
  await sleep(2500);
  const s = await page.evaluate(() => ({ toast: !!document.getElementById('gc-mail-undo'), open: !!document.querySelector('._cmSend'), dis: document.querySelector('._cmSend') && document.querySelector('._cmSend').disabled, note: (document.querySelector('._cmNote') || {}).textContent, body: (document.querySelector('._cmBody') || {}).value }));
  ok(st.posts.length === 0, 'B1 Undo → nothing is posted (waited past the timer)', st.posts.length);
  ok(!s.toast && s.open && !s.dis && /undone/i.test(s.note) && s.body === 'Hello from the CRM', 'B2 the e-mail is still open, Send enabled, "Not sent — undone", the message kept', s);
  await page.click('._cmSend'); await page.waitForSelector('#gc-mail-undo [data-mail-undo]'); await sleep(2500);
  ok(st.posts.length === 1, 'B3 Send again after Undo → it goes (once)', st.posts.length);
  await ctx.close();
}
/* C — closing the box keeps it queued */
{
  const { ctx, page, st } = await open(1280, 1500);
  await compose(page);
  await page.waitForSelector('#gc-mail-undo [data-mail-undo]');
  await page.click('._cmX');
  ok(!(await page.evaluate(() => !!document.querySelector('._cmSend'))) && st.posts.length === 0, 'C1 ✕ closes the box; the e-mail still waits (not cancelled, not sent yet)');
  await sleep(2500);
  ok(st.posts.length === 1, 'C2 … and goes once the 10 s are up', st.posts.length);
  await ctx.close();
}
/* D — leaving the page sends at once */
{
  const { ctx, page, st } = await open(1280);
  let keep = null;
  await page.evaluate(() => { const f = window.fetch; window.fetch = function(u, o){ if (/send-email/.test(u)) window.__keep = !!(o && o.keepalive); return f.apply(window, arguments); }; });
  await compose(page);
  await page.waitForSelector('#gc-mail-undo [data-mail-undo]');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await sleep(800);
  keep = await page.evaluate(() => window.__keep);
  ok(st.posts.length === 1 && keep === true, 'D1 leaving the page (pagehide) during the 10 s sends it at once, keepalive', { n: st.posts.length, keep });
  await sleep(10000);
  ok(st.posts.length === 1, 'D2 … and never twice (the 10 s timer does not send it again)', st.posts.length);
  await ctx.close();
}
/* E + phone */
{
  const { ctx, page, st } = await open(390, 1500);
  await compose(page, 'x'.repeat(70000));
  await sleep(700);
  ok(st.posts.length === 1 && !(await page.evaluate(() => !!document.querySelector('#gc-mail-undo [data-mail-undo]'))), 'E1 a message too big to send on the way out goes right away (no Undo) — never lost', st.posts.length);
  await page.evaluate(() => window._gcCompose({ to: 'customer@example.test', subject: 'S', body: 'short' }));
  await page.click('._cmSend'); await page.waitForSelector('#gc-mail-undo [data-mail-undo]');
  const fit = await page.evaluate(() => { const r = document.getElementById('gc-mail-undo').getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, sw: document.documentElement.scrollWidth }; });
  ok(fit.l >= 0 && fit.r <= fit.w && fit.sw <= fit.w, 'F3 phone (390 px): the toast fits, no sideways scroll', fit);
  await page.screenshot({ path: path.join(SHOTS, 'mailundo_phone.png') });
  ok(!st.errs.length && !st.dialogs, 'F4 phone: no page errors, no dialogs', st.errs);
  await ctx.close();
}
/* Q — QuickBooks wording (patch OWNERANS 7) */
{
  const q0 = html.indexOf('function qbW(){'), qa = html.indexOf('>', html.lastIndexOf('<script', q0)) + 1, qb = html.indexOf('</script>', q0);
  const page = await browser.newPage(); const errs = []; let dlg = 0; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { dlg++; d.dismiss().catch(() => {}); });
  await page.setContent('<body><table id="inv"><tr><td class="d">QuickBooks bill #85378 — ROUGH IN</td><td>$1,800.00</td></tr></table></body>');
  await page.evaluate(() => { window.__GC_QB_RETIRED__ = true; window._crm = { invs: [{ id: 'I1', source: 'quickbooks', type: 'sub', qbNum: '85378', qbKind: 'bill', qbId: '77' }], expenses: [], projects: [] }; });
  await page.addScriptTag({ content: html.slice(qa, qb) });
  const r = await page.evaluate(async () => { const h = window._gcQbBadge({ source: 'quickbooks', type: 'sub', qbNum: '85378', qbKind: 'bill', qbId: '77' }); window._gcQbDecorate(); await new Promise(z => setTimeout(z, 300));
    const b = document.querySelector('#inv .gc-qbnum'); if (b) b.click(); await new Promise(z => setTimeout(z, 200));
    return { h, deco: b && b.textContent, title: b && b.title, toast: [...document.body.querySelectorAll('div')].map(d => d.textContent).filter(t => /Copied/.test(t)).join('|') }; });
  ok(/>Acct #85378</.test(r.h) && /title="Accounting bill #85378/.test(r.h) && !/QuickBooks|qbo\.intuit/.test(r.h), 'Q1 retired: the number badge reads "Acct #85378", tooltip "Accounting bill …" (no QuickBooks word, no QuickBooks link)', r.h);
  ok(r.deco === 'Acct #85378' && /^Accounting #85378/.test(r.title), 'Q2 a list showing the old description gets the neutral "Acct #85378" badge', r);
  ok(/Copied accounting # 85378/.test(r.toast) && !dlg && !errs.length, 'Q3 a click copies it ("Copied accounting # 85378") — no question box, no page errors', { r, dlg, errs });
  await page.close();
}
await browser.close();
const fails = R.filter(x => !x).length;
console.log(`\nOWNERANS_mail ${R.length - fails}/${R.length} passed`);
process.exit(fails ? 1 : 0);
