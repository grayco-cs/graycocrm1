// test_BIDMANUAL_SITE.mjs <build-dir> [shot-dir] — patch BIDMANUAL (owner 12/1) in the browser: the built bid site (subportal/) in Chromium
// against the REAL subportal.js on qaa_world's in-memory Supabase (made-up data only; e-mail captured, nothing leaves the machine).
//   · Material quotes card: ABC Supply's 3-line quote → Accept opens the inline part picker (no popup) → tick patio doors + windows, decline
//     the rest with a reason → "Partly accepted (2 of 3 · $X of $55,536.39)", ✓ / ✕ per line, the draft PO + e-mail said inline
//   · Sub bids card: a bid with one PDF per scope → Accept → amount per file → partly accepted; the estimate line = the accepted amount
//   · ＋ Add a bid we got outside the portal (both cards): the form, "Not on the GrayCo portal — 📨 Invite to sign up" ticked by default →
//     saved, tagged "entered by GrayCo (not from portal)", the invite e-mailed; in ⏸ data-entry mode the invite still goes (owner 11/20); with bid-site e-mail off it is held and it says so
//   · other staff (not admin / estimator / office / the job's PM) see no Accept / Add buttons
//   · the supplier sees "Partly accepted" with the accepted lines on their quote
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await sleep(250); } return false; };
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
const F = W.fns(BUILD);
const PAUSE = require(path.join(BUILD, 'netlify/functions/_lib/pause.js'));
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('gc_supplier_pos', []);
W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }]);
W.H.cset('projects', [{ id: 'P1', name: 'Los Gatos Remodel', address: '2817 Los Gatos Ct', autoPO: 'K729', status: 'active' }]);
for (const [e, n, r] of [['owner@grayco-cs.com', 'Demo Owner', 'admin'], ['field@grayco-cs.com', 'Fred Field', 'staff']]) {
  DB.gc_staff.push({ email: e, name: n, role: r, active: true });
  const id = 'st_' + e.split('@')[0]; putRow('users', id, { id, email: e, name: n, role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: id, email: e });
  ACC[e] = { pw: 'Pass-' + id, id: 'auth-' + id };
}
putRow('users', 'u_sup', { id: 'u_sup', role: 'supplier', approved: true, email: 'tom@abcsupply.test', name: 'Tom Madden', company: 'ABC Supply', authUserId: 'auth-sup', emailVerifiedAt: now }, { user_id: 'u_sup', email: 'tom@abcsupply.test' });
ACC['tom@abcsupply.test'] = { pw: 'Sup-Pass-1', id: 'auth-sup' };
putRow('users', 'u_plumb', { id: 'u_plumb', role: 'sub', approved: true, email: 'dan@demoplumb.test', name: 'Dan Drain', company: 'Demo Plumbing LLC', trades: ['Plumbing'], authUserId: 'auth-plumb' }, { user_id: 'u_plumb', email: 'dan@demoplumb.test' });
/* STALE (patch PAPERWAIT / PORTALOPEN): a bid is accepted only with the sub's papers on file — Dan has his W-9 and COIs (made-up, valid) */
putRow('subdocs', 'u_plumb', { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: k, type: k, fileName: k + '.pdf', expirationDate: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10) })) }, { user_id: 'u_plumb' });
putRow('jobs', 'J1', { id: 'J1', title: 'Los Gatos Remodel', address: '2817 Los Gatos Ct', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), grayCoRole: 'gc', tradesSought: 'Plumbing, HVAC', pmId: 'st_owner', estimatorId: 'st_owner', crmProjectId: 'P1', poNumber: 'K729', suppliersCanQuote: true, createdAt: now }, { job_id: 'J1' });
putRow('mquotes', 'mq1', { id: 'mq1', jobId: 'J1', userId: 'u_sup', userCompany: 'ABC Supply', userName: 'Tom Madden', userEmail: 'tom@abcsupply.test', status: 'submitted', submittedAt: now,
  lines: [{ id: 'a', desc: 'Patio doors', qty: 2, unit: 'ea', unitPrice: 6000, total: 12000 }, { id: 'b', desc: 'Siding', qty: 1, unit: 'LS', unitPrice: 18000, total: 18000 }, { id: 'c', desc: 'Windows', qty: 20, unit: 'ea', unitPrice: 1000, total: 20000 }],
  subtotal: 50000, tax: 5000, freight: 536.39, total: 55536.39, leadTime: '3 weeks', validUntil: DAY(30),
  docs: [{ id: 'd1', name: 'grayco-los gatos patio doors.pdf', fileRef: 'u/u_sup/a.pdf' }, { id: 'd2', name: 'grayco-los gatos sidings.pdf', fileRef: 'u/u_sup/b.pdf' }, { id: 'd3', name: 'grayco-los gatos windows.pdf', fileRef: 'u/u_sup/c.pdf' }] }, { job_id: 'J1', user_id: 'u_sup' });
putRow('bids', 'b1', { id: 'b1', jobId: 'J1', userId: 'u_plumb', userCompany: 'Demo Plumbing LLC', userName: 'Dan Drain', userEmail: 'dan@demoplumb.test', amount: 9000, trade: 'Plumbing', submittedAt: now, scope: 'Rough-in and fixtures',
  docs: [{ id: 'p1', name: 'rough-in.pdf', fileRef: 'u/u_plumb/r.pdf' }, { id: 'p2', name: 'fixtures.pdf', fileRef: 'u/u_plumb/f.pdf' }] }, { job_id: 'J1', user_id: 'u_plumb' });

const { chromium } = require(path.join(process.env.NODE_PATH || '/opt/node22/lib/node_modules', 'playwright')  /* MISSING FILE: the old scratch node_modules is gone */);
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = []; let dialogs = 0;
const page = async (ctx, url) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); await p.goto(url || 'https://bids.test/'); return p; };
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
try {
  const A = await page(await W.bidsCtx(browser, BUILD, F, 'desktop', { deviceScaleFactor: 2 }));
  await W.bidsLogin(A, 'owner@grayco-cs.com', 'Pass-st_owner');
  await A.waitForSelector('h3:has-text("Los Gatos Remodel")', { timeout: 30000 });
  await A.click('h3:has-text("Los Gatos Remodel")');
  await A.waitForSelector('[data-mq-admin]', { timeout: 15000 });
  await A.waitForSelector('[data-bm-addbtn="mquotes"]', { timeout: 10000 });
  ok('1 both cards have "＋ Add a bid we got outside the portal"', !!(await A.$('[data-bm-addbtn="mquotes"]')) && !!(await A.$('[data-bm-addbtn="bids"]')));

  /* ═══ material quote: partial accept ═══ */
  await A.click('[data-mq-accept="mq1"]');
  await A.waitForSelector('[data-bm-picker="mq1"] [data-bm-check="l:a"]', { timeout: 10000 });
  const pk = await text(A, '[data-bm-picker="mq1"]');
  ok('2 Accept opens the inline picker (no popup): each line with qty / unit / price and a checkbox', /Patio doors/.test(pk) && /2 ea × \$6,000\.00/.test(pk) && /Siding/.test(pk) && /Windows/.test(pk) && dialogs === 0, pk);
  await A.check('[data-bm-check="l:a"]'); await A.check('[data-bm-check="l:c"]');
  await A.check('[data-bm-rest="decline"]'); await A.fill('[data-bm-reason]', 'Siding from the GC\'s own supplier');
  const go = await text(A, '[data-bm-go]');
  ok('3 the button says what is accepted: 2 selected ($32,000.00)', /Accept 2 selected \(\$32,000\.00\)/.test(go), go);
  await A.locator('[data-bm-picker="mq1"]').scrollIntoViewIfNeeded();
  if (SHOTS) await A.locator('[data-mq-admin]').screenshot({ path: path.join(SHOTS, 'bidmanual_partial_picker.png') });
  await A.click('[data-bm-go]');
  ok('4 saved: quote partial, siding declined with the reason', await until(() => rowData('mquotes/mq1').status === 'partial' && rowData('mquotes/mq1').partState['l:b'].state === 'declined'), rowData('mquotes/mq1'));
  await A.waitForSelector('[data-mq-row="mq1"][data-mq-st="partial"]', { timeout: 10000 });
  const lab = await text(A, '[data-mq-label="mq1"]');
  ok('5 the row says "Partly accepted (2 of 3 · $X of $55,536.39)"; ✓ / ✕ per line', /Partly accepted \(2 of 3 · \$[\d,.]+ of \$55,536\.39\)/.test(lab) && !!(await A.$('[data-mq-row="mq1"] tr[data-mq-line-state="declined"]')) && (await A.$$('[data-mq-row="mq1"] tr[data-mq-line-state="accepted"]')).length === 2, lab);
  const nt = await text(A, '[data-bm-note="mq1"]');
  ok('6 said inline: e-mailed (accepted parts only) + the draft PO on the CRM job', /e-mailed/.test(nt) && /draft PO K729-Q1/.test(nt) && MAIL.some(m => (m.to || []).includes('tom@abcsupply.test') && /Part of your quote/.test(m.subject)), nt);

  /* ═══ sub bid: one PDF per scope ═══ */
  await A.click('[data-bid-row="b1"] button:has-text("Accept")');
  await A.waitForSelector('[data-bm-picker="b1"] [data-bm-amount="f:p1"]', { timeout: 10000 });
  await A.check('[data-bm-check="f:p1"]'); await A.fill('[data-bm-amount="f:p1"]', '4000');
  await A.click('[data-bm-picker="b1"] [data-bm-go]');
  ok('7 accept by file with its amount → partly accepted, $4,000 of $9,000', await until(() => rowData('bids/b1').partial === true && rowData('bids/b1').acceptedAmount === 4000), rowData('bids/b1'));
  await A.waitForSelector('[data-bid-partial="b1"]', { timeout: 10000 });
  ok('8 the bid shows "✂ Partly accepted (1 of 2 · $4,000.00 of $9,000.00)" and $4,000 of $9,000', /Partly accepted \(1 of 2 · \$4,000\.00 of \$9,000\.00\)/.test(await text(A, '[data-bid-partial="b1"]')) && /4,000\s+of \$9,000/.test(await text(A, '[data-bid-acc="b1"]')));
  ok('9 the estimate line is the ACCEPTED amount (4000), not the bid (9000)', await until(() => rowsOf('estimates').some(e => (e.data.lineItems || []).some(li => li.bidId === 'b1' && Number(li.unitPrice) === 4000))), rowsOf('estimates').map(e => e.data.lineItems));

  /* ═══ ＋ Add a bid we got outside the portal ═══ */
  await A.click('[data-bm-addbtn="bids"]');
  await A.waitForSelector('[data-bm-add="bids"]');
  await A.fill('[data-bm-f="company"]', 'Delta Plumbing & Gas'); await A.fill('[data-bm-f="contact"]', 'Gus Gas');
  await A.fill('[data-bm-f="email"]', 'gus@deltaplumb.test'); await A.fill('[data-bm-f="phone"]', '901-555-0199');
  await A.selectOption('[data-bm-f="trade"]', 'Plumbing'); await A.fill('[data-bm-f="amount"]', '12500');
  await A.fill('[data-bm-f="validUntil"]', DAY(30)); await A.selectOption('[data-bm-f="via"]', 'paper');
  await A.fill('[data-bm-f="inclusions"]', 'All rough-in and trim'); await A.fill('[data-bm-f="exclusions"]', 'Permits');
  await A.locator('[data-bm-add="bids"] input[type=file]').setInputFiles({ name: 'delta-plumbing-bid.pdf', mimeType: 'application/pdf', buffer: W.PDF(1) });
  await A.click('[data-bm-f="contact"]');   /* blur → the portal check */
  await A.waitForSelector('[data-bm-acct="off"]', { timeout: 10000 });
  ok('10 "Not on the GrayCo portal" with "📨 Invite to sign up" ticked by default', /Not on the GrayCo portal/.test(await text(A, '[data-bm-acct="off"]')) && await A.isChecked('[data-bm-invite-on]'));
  await A.locator('[data-bm-add="bids"]').scrollIntoViewIfNeeded();
  if (SHOTS) await A.locator('[data-bm-add="bids"]').screenshot({ path: path.join(SHOTS, 'bidmanual_add_bid_invite.png') });
  await A.click('[data-bm-save]');
  const mb = () => rowsOf('bids').map(r => r.data).find(d => d.userCompany === 'Delta Plumbing & Gas');
  ok('11 saved as a bid (sp_rows bids, source manual, the PDF uploaded) and the invite e-mailed', await until(() => mb() && mb().source === 'manual' && mb().docs.length === 1 && /^staff\//.test(mb().docs[0].fileRef || '') && mb().invite && mb().invite.state === 'sent') && MAIL.some(m => (m.to || []).includes('gus@deltaplumb.test') && /invited you to bid/.test(m.subject)), mb());
  await A.waitForSelector('[data-bm-manual="' + mb().id + '"]', { timeout: 10000 });
  const mt = await text(A, '[data-bm-manual="' + mb().id + '"]');
  ok('12 tagged "✍ Entered by GrayCo (not from portal)", "Not on the GrayCo portal", 📨 Invite sent', /Entered by GrayCo \(not from portal\)/.test(mt) && /Not on the GrayCo portal/.test(mt) && /Invite sent/.test(mt), mt);

  /* material quotes card: bid-site e-mail off → the invite is held, said inline (data-entry mode would not hold it — owner 11/20) */
  process.env.PORTAL_MAIL_OFF = '1';
  await A.click('[data-bm-addbtn="mquotes"]');
  await A.waitForSelector('[data-bm-add="mquotes"]');
  await A.fill('[data-bm-add="mquotes"] [data-bm-f="company"]', 'Cool Air HVAC Supply'); await A.fill('[data-bm-add="mquotes"] [data-bm-f="email"]', 'cora@coolair.test');
  await A.selectOption('[data-bm-add="mquotes"] [data-bm-f="trade"]', 'HVAC');
  await A.click('[data-bm-add="mquotes"] [data-bm-addline]'); await A.click('[data-bm-add="mquotes"] [data-bm-addline]');
  await A.fill('[data-bm-add="mquotes"] [data-bm-line="0"] [data-bm-l="desc"]', 'Condenser 3 ton'); await A.fill('[data-bm-add="mquotes"] [data-bm-line="0"] [data-bm-l="qty"]', '2'); await A.fill('[data-bm-add="mquotes"] [data-bm-line="0"] [data-bm-l="price"]', '6000');
  await A.fill('[data-bm-add="mquotes"] [data-bm-line="1"] [data-bm-l="desc"]', 'Air handler'); await A.fill('[data-bm-add="mquotes"] [data-bm-line="1"] [data-bm-l="qty"]', '2'); await A.fill('[data-bm-add="mquotes"] [data-bm-line="1"] [data-bm-l="price"]', '5000');
  await A.click('[data-bm-add="mquotes"] [data-bm-f="contact"]');
  await A.waitForSelector('[data-bm-add="mquotes"] [data-bm-acct="off"]', { timeout: 10000 });
  await A.click('[data-bm-add="mquotes"] [data-bm-save]');
  const mq = () => rowsOf('mquotes').map(r => r.data).find(d => d.userCompany === 'Cool Air HVAC Supply');
  ok('13 the manual material quote is saved (2 lines, $22,000); e-mail off holds the invite — nothing sent', await until(() => mq() && mq().total === 22000 && mq().invite && mq().invite.state === 'held') && !MAIL.some(m => (m.to || []).includes('cora@coolair.test')), mq());
  await A.waitForSelector('[data-bm-manual="' + mq().id + '"] [data-bm-invite-state="held"]', { timeout: 10000 });
  ok('14 said inline: "Bid-site e-mail is off — the invite is held"', /e-mail is off/.test(await text(A, '[data-bm-manual="' + mq().id + '"]')));
  /* the manual quote accepts in part like a portal one */
  await A.click('[data-mq-accept="' + mq().id + '"]');
  await A.waitForSelector('[data-bm-picker="' + mq().id + '"] [data-bm-check="l:m1"]', { timeout: 10000 });
  await A.check('[data-bm-picker="' + mq().id + '"] [data-bm-check="l:m1"]'); await A.click('[data-bm-picker="' + mq().id + '"] [data-bm-go]');
  ok('15 the manual quote accepts in part (condenser only)', await until(() => mq().status === 'partial' && mq().acceptedTotal === 12000), mq());
  delete process.env.PORTAL_MAIL_OFF; W.H.cset('gc_automation_pause', { on: true, why: 'test' }); PAUSE.reset && PAUSE.reset();
  await A.click('[data-bm-invite="' + mq().id + '"]');
  ok('16 e-mail on (⏸ data-entry mode ON) → 📨 Invite to sign up (a click) sends it', await until(() => MAIL.some(m => (m.to || []).includes('cora@coolair.test'))) && await until(() => mq().invite.state === 'sent'));

  /* ═══ other staff: no Accept / Add ═══ */
  const X = await page(await W.bidsCtx(browser, BUILD, F, 'desktop'));
  await W.bidsLogin(X, 'field@grayco-cs.com', 'Pass-st_field');
  await X.waitForSelector('h3:has-text("Los Gatos Remodel")', { timeout: 30000 });
  await X.click('h3:has-text("Los Gatos Remodel")');
  await X.waitForSelector('[data-mq-admin]', { timeout: 15000 }); await sleep(1500);
  ok('17 other staff (not admin / estimator / office / the PM): no Accept, no Add-a-bid', !(await X.$('[data-bm-addbtn]')) && !(await X.$('[data-mq-accept]')) && !(await X.$('[data-bid-row] button:has-text("Accept")')));

  /* ═══ the supplier sees which lines were accepted ═══ */
  const S = await page(await W.bidsCtx(browser, BUILD, F, 'desktop'));
  await W.bidsLogin(S, 'tom@abcsupply.test', 'Sup-Pass-1');
  await S.waitForSelector('h3:has-text("Los Gatos Remodel")', { timeout: 30000 });
  await S.click('h3:has-text("Los Gatos Remodel")');
  await S.waitForSelector('[data-mq-status="partial"]', { timeout: 15000 });
  const sv = await text(S, '[data-mq-form]');
  ok('18 the supplier: "Partly accepted (2/3 …)" and ✓ patio doors, ✓ windows, ✕ siding (with why)', /Partly accepted/.test(sv) && /✓ Patio doors/.test(sv) && /✓ Windows/.test(sv) && /✕ Siding/.test(sv) && /own supplier/.test(sv), sv);
  ok('19 no page errors, no blocking popups', errs.length === 0 && dialogs === 0, { errs, dialogs });
} finally { await browser.close(); }
const n = R.filter(Boolean).length; console.log('BIDMANUAL_SITE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
