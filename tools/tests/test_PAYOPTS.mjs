// test_PAYOPTS.mjs [build-dir] — patch PAYOPTS in the browser (Playwright; offline; made-up people, jobs and money):
//   A  the customer portal (the REAL functions on custportal_world.mjs, a phone 390×844): Venmo hidden by default (master on, job not
//      allowed); once the office allows it on the job: "Pay with Venmo" (venmo.com/u/<handle>, amount + note), the amount / note to copy,
//      the check instructions; "I paid with Venmo" → the form → "the office is confirming it" — the invoice NOT paid; no sideways
//      scroll; no pop-ups / page errors. Screenshot → shots/payopts_portal.png
//   B  the CRM (harness_N.mjs; portal-pay.js answered by the REAL function in the same world):
//      B1 an Owner: ⚙ Admin → 💳 Customer payments — Stripe "Not connected" + the setup steps, a bad handle refused in the page, saved;
//         screenshot → shots/payopts_settings.png
//      B2 the office: no 💳 Customer payments in its ⚙ Admin; the To-Do "<Customer> says they paid $X by Venmo …" → ✓ Confirm received
//         → paid (method Venmo): the To-Do done, the invoice Paid in the CRM with a "Venmo (confirmed by the office)" ledger row;
//         screenshot (the 💵 Payment Ledger with a waiting report) → shots/payopts_office.png
//      B3 a PM: "Venmo for this job" shows, but "Only the office or an admin can change this" (no button)
//   C  the portal again: the invoice shows paid (Venmo)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || (process.env.TMPDIR || '/tmp') + '/shots';   // screenshots: the temp folder
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const S = W.S;
delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET;
W.STAFF_TOKENS['Bearer good-office'] = 'office.sample@grayco-cs.com';
W.setDay();
const FN = () => require(path.join(W.FNDIR, 'portal-pay.js'));
function reset(){ try { require(path.join(W.FNDIR, '_lib/payopts.js'))._reset(); } catch (e) {} try { FN()._reset(); } catch (e) {} try { require(path.join(W.FNDIR, '_lib/pause.js')).reset(); } catch (e) {} W.resetCaches(); }
async function staff(method, qs, auth, body){
  const r = await FN().handler({ httpMethod: method, headers: Object.assign({ origin: 'https://crm.grayco-cs.com' }, auth ? { authorization: auth } : {}), body: body ? JSON.stringify(body) : '', queryStringParameters: qs });
  let data = {}; try { data = JSON.parse(r.body || '{}'); } catch (e) {} return { status: r.statusCode, data };
}
const HANDLE = 'GrayCo-Sample1';
W.seedSample({ photos: 5, crmDocs: false });
W.TABLES.gc_staff = (W.TABLES.gc_staff || []).concat([{ email: 'office.sample@grayco-cs.com', name: 'Olive Office', role: 'office', active: true }]);
reset();
await staff('POST', { opts: '1' }, 'Bearer good-admin', { stripe: { on: true }, venmo: { on: true, handle: '@' + HANDLE }, check: { on: true, payTo: 'GrayCo Construction Services, LLC', note: 'Questions? Call 901-585-0944' } });
const today = () => { const d = new Date(Date.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
async function shot(pg, file, w, hgt, mobile){
  const cdp = await pg.context().newCDPSession(pg);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: 2, mobile: !!mobile }); await sleep(700);
  await pg.screenshot({ path: path.join(SHOTS, file), fullPage: !mobile }); await cdp.detach().catch(() => {});
}
async function openPay(srv, browser, watch){
  const ctx = await W.context(browser, 'phone'), pg = await ctx.newPage(); watch(pg);
  await ctx.route('https://venmo.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Fake Venmo</title><h1>Fake Venmo</h1>' }));
  await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#tabs button[data-tab="pay"]', { timeout: 20000 });
  await pg.click('#tabs button[data-tab="pay"]'); await pg.waitForSelector('[data-pp-inv="INVS2"]', { timeout: 10000 });
  return { ctx, pg };
}
let reportId = '';
/* ══ A. the portal ══ */
console.log('A. the customer portal (phone)');
{
  const srv = await W.startServer(), browser = await W.launch();
  const errs = [], dialogs = [];
  const watch = pg => { pg.on('pageerror', e => errs.push(String(e && e.message))); pg.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); }); };
  try {
    let { ctx, pg } = await openPay(srv, browser, watch);
    const off = await pg.evaluate(h => ({ venmo: !!document.querySelector('[data-po-opt="venmo"]'), handle: document.body.innerText.includes(h), check: !!document.querySelector('[data-pp-inv="INVS2"] [data-po-opt="check"]'), stripe: !!document.querySelector('[data-pp-now]') }), HANDLE);
    ok(!off.venmo && !off.handle && off.check && !off.stripe, 'by default: no Venmo (the handle nowhere on the page), the check option shown, no card / bank (Stripe not connected)', off);
    await ctx.close();
    const al = await staff('POST', { venmojob: '1' }, 'Bearer good-office', { pid: S.pid, on: true }); reset();
    ok(al.data.allowed === true, 'the office allows Venmo on this job (server)');
    ({ ctx, pg } = await openPay(srv, browser, watch));
    const v = await pg.evaluate(() => { const b = document.querySelector('[data-pp-inv="INVS2"]'); const a = b.querySelector('a[data-po-venmo]');
      return { href: a && a.href, t: a && a.textContent, target: a && a.target, handle: (b.querySelector('[data-po-handle]') || {}).textContent, amt: (b.querySelector('[data-po-amount]') || {}).textContent, note: (b.querySelector('[data-po-note]') || {}).textContent,
        copies: b.querySelectorAll('[data-po-copy]').length, chk: (b.querySelector('[data-pp-check]') || {}).textContent, payTo: (b.querySelector('[data-po-payto]') || {}).textContent, addr: (b.querySelector('[data-po-addr]') || {}).textContent,
        paid1: !!document.querySelector('[data-pp-inv="INVS1"] [data-po-venmo]'), wide: document.documentElement.scrollWidth - window.innerWidth }; });
    const u = v.href ? new URL(v.href) : null;
    ok(u && u.origin === 'https://venmo.com' && u.pathname === '/u/' + HANDLE && u.searchParams.get('amount') === '19300.00' && u.searchParams.get('note') === 'GrayCo invoice #1002 · PO S1001' && u.searchParams.get('txn') === 'pay' && v.target === '_blank', '"Pay with Venmo" → venmo.com/u/<handle> with amount + note (new tab)', v.href);
    ok(v.t === 'Pay with Venmo · $19,300.00' && v.handle === '@' + HANDLE && v.amt === '19300.00' && v.note === 'GrayCo invoice #1002 · PO S1001' && v.copies === 2, 'the handle, the amount and the note shown, with Copy buttons', v);
    ok(v.chk === 'Pay by check or call us at 901-585-0944.' && v.payTo === 'GrayCo Construction Services, LLC' && /TN \d{5}/.test(v.addr || ''), 'the check instructions: payable to, mailing address', v);
    ok(!v.paid1 && v.wide <= 1, 'no Venmo on the paid invoice; no sideways scroll on a phone', v);
    await pg.evaluate(() => { const r = document.querySelector('[data-pp-inv="INVS2"]').closest('.inv'); window.scrollTo(0, r.getBoundingClientRect().top + window.scrollY - 70); });
    await shot(pg, 'payopts_portal.png', 390, 844, true);
    await pg.click('[data-pp-inv="INVS2"] [data-po-copy="note"]'); await sleep(300);
    ok(/Copied/.test(await pg.textContent('[data-pp-inv="INVS2"] [data-po-copy="note"]')), 'Copy → "✓ Copied" (no pop-up)');
    await pg.click('[data-pp-inv="INVS2"] [data-po-paid="venmo"]');
    const form = '[data-pp-inv="INVS2"] [data-po-form="venmo"]';
    await pg.waitForSelector(form + ':not([hidden])', { timeout: 5000 });
    const pre = await pg.evaluate(f => ({ amt: document.querySelector(f + ' [data-po-amt]').value, day: document.querySelector(f + ' [data-po-day]').value }), form);
    ok(pre.amt === '19300.00' && /^\d{4}-\d{2}-\d{2}$/.test(pre.day), 'the "I paid with Venmo" form: amount = the balance, today', pre);
    await pg.fill(form + ' [data-po-ref]', '4821'); await pg.fill(form + ' [data-po-day]', today());
    await pg.click(form + ' [data-po-send="venmo"]');
    await pg.waitForSelector('[data-pp-inv="INVS2"] [data-po-pending]', { timeout: 15000 }).catch(() => {});
    const after = await pg.evaluate(() => { const b = document.querySelector('[data-pp-inv="INVS2"]'); return { pend: (b.querySelector('[data-po-pending]') || {}).textContent || '', venmo: !!b.querySelector('[data-po-venmo]'), row: (b.closest('.inv') || b.parentNode).textContent }; });
    const e = (W.get('gc_portal_payments') || []).find(x => /^pr_/.test(x.id)); reportId = e && e.id;
    ok(/^⏳ Thank you — you told us you paid \$19,300\.00 by Venmo/.test(after.pend) && /office is confirming it/.test(after.pend) && !after.venmo, '"I paid" → "the office is confirming it", no second Pay with Venmo', after.pend);
    ok(e && e.status === 'reported' && !/Paid/.test(after.row.replace(/Partly paid|paid with|paid \$|you paid|told us you paid/gi, '')), 'the invoice is NOT marked paid (reported only)', e && e.status);
    ok(!dialogs.length && !errs.length, 'no pop-ups, no page errors', { dialogs, errs: errs.slice(0, 4) });
    await ctx.close();
  } catch (e) { ok(false, 'the portal part ran', String(e && e.stack || e).slice(0, 600)); }
  finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
}

/* ══ B. the CRM ══ */
console.log('B. the CRM');
{
  const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
  const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
  const OWNER = byId('u-wesley'), OFFICE = byId('u-office'), PM = byId('u-pm');
  const TOK = { Owner: 'Bearer good-admin', Office: 'Bearer good-office', PM: 'Bearer good-pm' };
  const SHARED = ['gc_portal_payments', 'gc_office_tasks'];
  /* portal-pay.js: the REAL function (the world's server-side store); the shared lists copied across both ways */
  H.onFn('portal-pay', async ({ query, method, body, A }) => {
    SHARED.forEach(k => { const v = H.cget(k); if (v !== undefined) W.put(k, v); });
    const r = await FN().handler({ httpMethod: method, headers: { origin: 'https://crm.grayco-cs.com', authorization: TOK[A.name] || '' }, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : '', queryStringParameters: query });
    SHARED.forEach(k => { const v = W.get(k); if (v !== undefined) H.cset(k, v); });
    let j = {}; try { j = JSON.parse(r.body || '{}'); } catch (e) {}
    return { status: r.statusCode, body: j };
  });
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner One', email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }, { id: 'u4', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  H.cset('projects', [{ id: S.pid, name: 'Sample Customer — Roof & Kitchen', client: 'Sample Customer', address: S.customer.address, autoPO: 'S1001', pm: 'Demo PM', status: 'active', contract: 48250 }]);
  H.cset('invs', [{ id: 'INVS2', pid: S.pid, po: 'S1001', invNum: '1002', type: 'client', drawType: 'Progress draw', amt: 19300, status: 'sent', date: '2026-10-30' }]);
  H.cset('invoices', []); H.cset('invoicePayments', {}); H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []); H.cset('expenses', []);
  SHARED.forEach(k => H.cset(k, W.get(k) || []));
  let A = null, B = null, C = null;
  try {
    console.log(' B1. an Owner: ⚙ Admin → 💳 Customer payments');
    A = await H.computer('Owner', { build, viewport: { width: 1366, height: 900 } });
    ok(await H.signIn(A, OWNER, 30000), 'the Owner signs in');
    await H.waitFor(A, () => !!window._gcPayOpts && !!window._gcAdm && (window._crm && window._crm.projects || []).length >= 1, null, 45000); await sleep(1500);
    ok(await A.ev(() => (window._gcAdm.sections() || []).some(x => x.id === 'payopts')), 'the Admin hub lists 💳 Customer payments');
    await A.ev(() => window._gcPayOpts.open());
    const box = await H.waitFor(A, () => { const b = document.querySelector('[data-po-box]'); return b && b.querySelector('[data-po-stripe]') ? 1 : null; }, null, 30000);
    ok(box === 1, 'the section opens');
    const st = await A.ev(() => ({ s: document.querySelector('[data-po-stripe]').textContent, steps: (document.querySelector('[data-po-steps]') || {}).textContent || '', h: document.querySelector('[data-po-f="handle"]').value, jobs: document.querySelector('[data-po-vjob]') ? document.querySelector('[data-po-vjob]').textContent : '', wait: document.querySelectorAll('[data-po-wait]').length }));
    ok(st.s === 'Not connected — add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Netlify' && /Developers → API keys/.test(st.steps) && /portal-pay\?hook=stripe/.test(st.steps) && /checkout\.session\.async_payment_failed/.test(st.steps) && /Environment variables/.test(st.steps), 'Stripe: "Not connected — add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Netlify" + the steps (keys, webhook endpoint + events, Netlify)', st.s);
    ok(st.h === '@' + HANDLE && /Sample Customer — Roof & Kitchen/.test(st.jobs) && /allowed by Olive Office/.test(st.jobs), 'the handle, and the job Venmo is allowed on (who)', st);
    ok(st.wait === 1, 'the customer-reported payment waiting is listed', st.wait);
    await A.page().fill('[data-po-f="handle"]', '@no');
    await A.page().click('[data-po-act="save"]'); await sleep(400);
    ok(/handle looks wrong/.test(await A.page().textContent('[data-po-msg]')), 'a bad handle → refused in the page (nothing saved)');
    await A.page().fill('[data-po-f="handle"]', '@' + HANDLE); await A.page().fill('[data-po-f="note"]', 'Questions? Call 901-585-0944 — thank you!');
    await A.page().click('[data-po-act="save"]');
    ok(await H.waitFor(A, () => /Saved/.test((document.querySelector('[data-po-msg]') || {}).textContent || '') ? 1 : null, null, 15000) === 1, 'saved (on the server)');
    reset(); ok((await staff('GET', { opts: '1' }, 'Bearer good-admin')).data.settings.check.note === 'Questions? Call 901-585-0944 — thank you!', 'the server has the new check line');
    ok(await A.ev(() => { const s = getComputedStyle(document.querySelector('[data-po-act="save"]')).backgroundColor; return !/rgb\((1[0-9]|2[0-9]|3[0-9]), (2[0-9]|3[0-9]|4[0-9]|5[0-9]), (5[0-9]|6[0-9]|7[0-9]|8[0-9]|9[0-9]|1[0-2][0-9])\)/.test(s); }), 'no navy on the page');
    await A.ev(() => document.querySelector('[data-po-box]').scrollIntoView({ block: 'start' }));
    await shot(A.page(), 'payopts_settings.png', 1366, 1500, false);
    ok(!A.dialogs.length, 'no pop-ups', A.dialogs);
    await A.close(); A = null;

    console.log(' B2. the office: the To-Do → ✓ Confirm received');
    B = await H.computer('Office', { build, viewport: { width: 1366, height: 900 } });
    ok(await H.signIn(B, OFFICE, 30000), 'the office signs in');
    await H.waitFor(B, () => !!window._gcPayOpts && !!window._gcTD2 && !!window._gcAuto5 && (window._crm.projects || []).length >= 1, null, 60000); await sleep(1500);
    ok(await B.ev(() => !window._gcAdm || !(window._gcAdm.sections() || []).some(x => x.id === 'payopts')), 'the office\'s ⚙ Admin has no 💳 Customer payments');
    await B.ev(() => window._gcAuto5.pullPays(true)); await sleep(1200);
    await B.ev(() => window.gcPaymentLedger.open('INVS2'));
    const led = await H.waitFor(B, () => { const p = document.querySelector('#gc-pl-box [data-po-pend]'); const j = document.querySelector('#gc-pl-box [data-po-job] [data-po-jstate]'); return p && j ? { p: p.textContent, j: j.textContent, btn: !!document.querySelector('#gc-pl-box [data-po-jact]') } : null; }, null, 20000);
    ok(led && /NOT confirmed, not counted as paid/.test(led.p) && /says they paid \$19,300\.00 by Venmo/.test(led.p), 'the 💵 Payment Ledger: the customer-reported payment, marked waiting (not counted)', led);
    ok(led && /Allowed — by Olive Office/.test(led.j) && led.btn, '"Venmo for this job": allowed (who), the office can change it', led);
    await shot(B.page(), 'payopts_office.png', 1366, 900, false);
    await B.ev(() => window.gcPaymentLedger.close());
    const found = await B.ev(() => window._gcTD2.find(/says they paid \$19,300\.00 by Venmo/).map(x => ({ key: x.key, act: x.act && x.act.l, act2: x.act2 && x.act2.l, cat: x.cat })));
    ok(found.length === 1 && found[0].act === '✓ Confirm received' && found[0].act2 === '✕ Not received' && found[0].cat === 'money', 'the To-Do: "Sample Customer says they paid $19,300.00 by Venmo …" — ✓ Confirm received / ✕ Not received', found);
    await B.ev(() => window._gcTD2.open()); await sleep(1500);
    const clicked = await B.ev(() => { const rows = [...document.querySelectorAll('.td2-row[data-k]')].filter(r => /says they paid \$19,300\.00 by Venmo/.test(r.textContent)); const o = rows[0] && rows[0].querySelector('[data-td2="open"].td2-act'); if (!o) return { rows: rows.length }; o.click(); const b = document.querySelector('#gc-td2-panel [data-p="main"]'); if (!b) return { rows: 'no panel' }; const t = b.textContent; b.click(); return { t }; });
    ok(clicked && /Confirm received/.test(clicked.t || ''), 'one tap on "✓ Confirm received" in the To-Do', clicked);
    const paid = await H.waitFor(B, () => { const i = (window._crm.invoices || window._crm.invs || []).find(x => x.id === 'INVS2'); return i && /^paid$/i.test(i.status) ? i.status : null; }, null, 40000);
    const e = (W.get('gc_portal_payments') || []).find(x => x.id === reportId);
    ok(e && e.status === 'paid' && e.method === 'venmo' && e.confirmedBy === 'Olive Office', 'the server: paid, method Venmo, confirmed by the office', e && { s: e.status, by: e.confirmedBy });
    ok(!!paid, 'the CRM: the invoice is Paid', paid);
    const row = await B.ev(async () => { let v = await window.idbGet('invoicePayments'); if (typeof v === 'string') v = JSON.parse(v); return ((v || {}).INVS2 || [])[0] || null; });
    ok(row && row.method === 'Venmo (confirmed by the office)' && row.amount === 19300 && /confirmed received by Olive Office/.test(row.note), 'its ledger row: method "Venmo (confirmed by the office)"', row);
    const done = await H.waitFor(B, () => window._gcTD2.find(/says they paid \$19,300\.00 by Venmo/).length === 0 ? 1 : null, null, 15000);
    ok(done === 1 && (W.get('gc_office_tasks') || []).find(t => t.id === 'payopts_' + reportId).done === true, 'the To-Do is done (for everyone)');
    ok(!B.dialogs.length && !B.errs.filter(x => !/favicon|ERR_|net::/.test(x)).length, 'no pop-ups, no page errors', { d: B.dialogs, e: B.errs.slice(0, 3) });
    await B.close(); B = null;

    console.log(' B3. a PM: sees "Venmo for this job", cannot change it');
    C = await H.computer('PM', { build, viewport: { width: 390, height: 844 }, mobile: true });
    ok(await H.signIn(C, PM, 30000), 'the PM signs in');
    await H.waitFor(C, () => !!window._gcPayOpts && !!window.gcPaymentLedger && (window._crm.projects || []).length >= 1, null, 60000); await sleep(1000);
    await C.ev(() => window.gcPaymentLedger.open('INVS2'));
    const pj = await H.waitFor(C, () => { const j = document.querySelector('#gc-pl-box [data-po-job]'); return j && /Venmo for this job:/.test(j.textContent) && !/checking/.test(j.textContent) ? { t: j.textContent, btn: !!j.querySelector('[data-po-jact]') } : null; }, null, 20000);
    ok(pj && /Only the office or an admin can change this/.test(pj.t) && !pj.btn, 'the PM: no Allow / Turn off button', pj);
    ok((await staff('POST', { venmojob: '1' }, 'Bearer good-pm', { pid: S.pid, on: false })).status === 403, 'the server refuses a PM (403)');
    ok(await C.ev(() => document.documentElement.scrollWidth - window.innerWidth <= 1), 'phone width: no sideways scroll');
    await C.close(); C = null;
  } catch (e) { ok(false, 'the CRM part ran', String(e && e.stack || e).slice(0, 700)); }
  finally { for (const X of [A, B, C]) { try { if (X) await X.close(); } catch (e) {} } }
}

/* ══ C. the portal again ══ */
console.log('C. the portal shows it paid');
{
  reset();
  const srv = await W.startServer(), browser = await W.launch();
  try {
    const { ctx, pg } = await openPay(srv, browser, () => {});
    const t = await pg.evaluate(() => { const b = document.querySelector('[data-pp-inv="INVS2"]'); return { paid: (b.querySelector('[data-pp-paid]') || {}).textContent || '', venmo: !!b.querySelector('[data-po-venmo]'), pill: (b.closest('.inv').querySelector('.pill') || {}).textContent }; });
    ok(/✓ Paid \$19,300\.00 · Venmo/.test(t.paid) && !t.venmo && t.pill === 'Paid', 'the invoice: "✓ Paid $19,300.00 · Venmo", no Pay buttons', t);
    await ctx.close();
  } catch (e) { ok(false, 'the last portal part ran', String(e && e.stack || e).slice(0, 600)); }
  finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
Date.now = W.realNow;
process.exit(fail ? 1 : 0);
