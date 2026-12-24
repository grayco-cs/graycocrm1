// test_PORTALREVIEW.mjs <build-dir> [shots-dir] — patch PORTALREVIEW (owner 12/13, Review 4: the customer portal decisions).
// Offline. Made-up people, jobs and money only; a FAKE card processor (api.stripe.com answered here); nothing live.
//   A  pure rules: card fee (OFF by default, only ticked states, card only, max 3 %); Venmo removed (never offered, history kept);
//      CRM-made papers vs uploads; ⚡ switches (gate ON, invite OFF until go-live, weekly + docs notice OFF); the index.html patch
//   B  the real functions (custportal_world.mjs):
//      B1 starter password → a 'pwchange' session that opens nothing; the first name refused; own password → a normal session
//      B2 new-job link e-mail: never before the go-live (even switched on); from Jan 1 no approval needed (portal_link only)
//      B3 card fee: the portal shows it before paying, the payment page has it as its own line, bank has none, the ledger keeps the
//         invoice amount apart, the webhook pays amount + fee; Venmo report refused
//      B4 papers: a CRM-made paper shows by itself, an upload waits for Approvals, a ✕ on Approvals wins
//   C  the pages (browser, desktop 1440 + phone 390): forced "Set your own password"; Pay now with the card fee; ⚙ Admin → 💳 Customer
//      payments (card fee section, Venmo removed) — no pop-ups, no page errors, no sideways scroll on a phone
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '';
const REFUSE = { once: false };   /* one server refusal, for the Admin re-render check */
if (!process.env.PLAYWRIGHT_DIR) { try { process.env.PLAYWRIGHT_DIR = require.resolve('playwright'); } catch (e) { process.env.PLAYWRIGHT_DIR = '/opt/node-tools/node_modules/playwright/index.js'; } }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const FN = path.join(build, 'netlify', 'functions');

/* ══ A. pure rules ══ */
console.log('A1 card fee rules');
const CF = require(path.join(FN, '_lib/cardfee.js'));
const TNJOB = { address: '123 Sample St, Memphis, TN 38103' }, MSJOB = { address: '1 Elm St, Olive Branch, MS 38654' };
ok(CF.norm(null).on === false && CF.norm(null).pct === 3 && CF.norm(null).states.length === 0, 'A1a default: OFF, 3 %, no states');
ok(!CF.feeFor(null, TNJOB, 'card', 100).applies, 'A1b OFF → no fee');
const on = { on: true, pct: 3, states: ['TN'] };
const f1 = CF.feeFor(on, TNJOB, 'card', 411.11);
ok(f1.applies && f1.fee === 12.33 && f1.total === 423.44, 'A1c on + TN job + card → 3 % ($12.33 on $411.11)', f1);
ok(!CF.feeFor(on, TNJOB, 'ach', 411.11).applies, 'A1d bank (ACH) is always free');
ok(!CF.feeFor(on, MSJOB, 'card', 411.11).applies && !CF.feeFor(on, { address: 'no state here' }, 'card', 50).applies, 'A1e a state not ticked / unknown state → no fee');
ok(CF.norm({ pct: 9 }).pct === 3 && !CF.clean({ on: true, pct: 4, states: ['TN'] }).ok && !CF.clean({ on: true, pct: 3, states: [] }).ok && CF.clean({ on: true, pct: '2.5', states: ['tn', 'XX1'] }).set.states.join() === 'TN', 'A1f max 3 % (refused over it), at least one state when on, states cleaned');

console.log('A2 Venmo removed (history kept)');
const PO = require(path.join(FN, '_lib/payopts.js'));
const POKV = { v: { stripe: { on: true }, venmo: { on: true, handle: 'GrayCo-Sample' }, check: { on: true }, venmoJobs: { PSAMPLE1: { by: 'Office', at: '2026-12-01' } } } };
PO._D.kvGet = async () => POKV.v; PO._D.kvCas = async (k, f) => { POKV.v = f(POKV.v); return POKV.v; };
let set = await PO.settings(true);
ok(PO.VENMO_REMOVED === true && PO.publicOf(set, 'PSAMPLE1').venmo === null, 'A2a a job that HAD Venmo allowed: the portal gets no Venmo');
ok(set.venmo.handle === 'GrayCo-Sample' && set.venmoJobs.PSAMPLE1, 'A2b the old handle and the per-job record stay readable (archive)');
const sj = await PO.setJob('PSAMPLE1', true, { name: 'Office' });
ok(!sj.ok && sj.removed, 'A2c "Allow Venmo" can no longer be turned on', sj);
const sv = await PO.save({ stripe: { on: true }, venmo: { on: true, handle: 'Other-Handle' }, check: { on: true } }, 'admin@example.test');
ok(sv.ok && POKV.v.venmo.on === false && POKV.v.venmo.handle === 'GrayCo-Sample' && POKV.v.venmoJobs.PSAMPLE1, 'A2d a save stores Venmo OFF and keeps the old handle + job records', POKV.v.venmo);
const rv = await PO.report({ pid: 'PSAMPLE1' }, { method: 'venmo', amount: 10, date: '2026-12-01' }, { id: 'PSAMPLE1' }, { id: 'I1' }, { open: 100 }, {});
ok(rv.status === 409 && /not offered/.test(rv.out.error), 'A2e a new "I paid with Venmo" report is refused', rv);
const sv2 = await PO.save({ stripe: { on: true }, check: { on: true }, surcharge: { on: true, pct: 3, states: ['TN'] } }, 'admin@example.test');
ok(sv2.ok && sv2.set.surcharge.on === true && PO.staffView(sv2.set).settings.surcharge.states.join() === 'TN' && PO.staffView(sv2.set).venmoRemoved, 'A2f the card fee setting saves (Admin) and shows on the Owner page');
ok(!(await PO.save({ surcharge: { on: true, pct: 5, states: ['TN'] } }, 'a')).ok, 'A2g a card fee over 3 % is refused');

console.log('A3 papers: made by the CRM vs uploaded');
const PP2 = require(path.join(FN, '_lib/portalpapers.js'));
ok(PP2.crmMade('e:E1', { id: 'E1', status: 'Sent', source: 'estimate_builder' }), 'A3a a CRM estimate whose send was approved (status sent) → by itself');
ok(!PP2.crmMade('e:E2', { id: 'E2', status: 'Draft' }) && !PP2.crmMade('e:E3', { id: 'E3', status: 'Sent', source: 'pdf' }) && !PP2.crmMade('e:E4', { id: 'E4', status: 'sent', gdocUrl: 'https://docs.google.com/document/d/x' }), 'A3b a draft, an uploaded PDF estimate, a Google Doc → wait for the PM');
ok(PP2.crmMade('d:D1', { id: 'D1', source: 'generated', portalShare: true }) && PP2.crmMade('d:D2', { source: 'estimate-sent', sentPdf: true }) && PP2.crmMade('d:D3', { source: 'portal-signature' }) && PP2.crmMade('d:D4', { source: 'sched-doc' }), 'A3c generated / sent-estimate PDF / signed copy / schedule papers → by themselves');
ok(!PP2.crmMade('d:D5', { source: 'upload', portalShare: true }) && !PP2.crmMade('d:D6', { name: 'x.pdf', portalShare: true }) && !PP2.crmMade('l:L1', { url: 'https://x' }) && !PP2.crmMade('d:D7', { source: 'generated', internal: true }) && !PP2.crmMade('d:D8', { source: 'generated', importedHistory: true }), 'A3d uploads, links, internal or history papers → never by themselves');

console.log('A4 switches');
const AU = require(path.join(FN, '_lib/automations.js'));
const def = AU.defaults ? AU.defaults() : {};
const row = k => (AU.LIST || []).find(x => x.key === k) || {};
ok(row('portal_gate_queue').defaultOn === true, 'A4a "New portal items → Approvals" ON by default (uploads get an Approvals card)');
ok(row('portal_invite_email').defaultOn === false && /go-live|January 4/.test(row('portal_invite_email').desc), 'A4b the new-job link e-mail is registered, OFF until the go-live');
ok(row('weekly_update').defaultOn === false && row('portal_docs_notice').defaultOn === false, 'A4c weekly customer update and "something new in your portal" e-mails OFF');
const GL = require(path.join(FN, '_lib/golive.js'));
ok(!GL.SWITCH.includes('portal_invite_email') && GL.SWITCH_OFF.includes('portal_invite_email') && !GL.SWITCH.includes('weekly_update') && GL.SWITCH_OFF.includes('portal_docs_notice'), 'A4d go-live (GOLIVESCOPE 12/16) leaves the link e-mail OFF (the welcome carries the link), the weekly update OFF, the docs e-mail OFF');
void def;

console.log('A5 the CRM page patch');
const IDX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(IDX.includes('__GC_PATCH_PORTALREVIEW__') && IDX.includes('data-pr-fee="1"') && IDX.includes('data-pr-venmo="removed"') && !IDX.includes('<option value="Venmo">Venmo</option>'), 'A5a index.html: card fee section, Venmo removed, no Venmo in Record a Payment');
const AUSRC = fs.readFileSync(path.join(FN, '_lib/automations.js'), 'utf8');
for (const k of ['portal_gate_queue', 'portal_invite_email', 'weekly_update', 'portal_docs_notice']) { const re = new RegExp("^  \\['" + k + "'.*$", 'm'); ok((IDX.match(re) || [])[0] === (AUSRC.match(re) || [])[0], 'A5b the page list matches the server list: ' + k); }
const tmp = path.join(os.tmpdir(), 'pr_idx_' + process.pid + '.html'); fs.writeFileSync(tmp, IDX);
const again = execFileSync('python3', [path.join(build, 'tools/patch_PORTALREVIEW.py'), tmp]).toString(); fs.unlinkSync(tmp);
ok(/already patched/.test(again), 'A5c the patch is idempotent (second run: already patched)');

/* ══ B. the real functions ══ */
const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const S = W.S;
const STRIPE = { calls: [], n: 0 };
const worldFetch = globalThis.fetch;
function parseForm(b){ const o = {}; String(b || '').split('&').filter(Boolean).forEach(kv => { const i = kv.indexOf('='); o[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); }); return o; }
globalThis.fetch = async (url, o) => {
  const u = new URL(String(url));
  if (u.hostname === 'api.stripe.com') {
    o = o || {}; const call = { method: o.method || 'GET', path: u.pathname, form: parseForm(o.body) }; STRIPE.calls.push(call);
    const id = 'cs_test_fake' + (++STRIPE.n);
    return { ok: true, status: 200, json: async () => ({ id, object: 'checkout.session', url: 'https://checkout.stripe.test/c/pay/' + id }), headers: { get: () => null } };
  }
  return worldFetch(url, o);
};
const KEYS = { STRIPE_SECRET_KEY: 'sk_test_' + 'FakeForOfflineTests01', STRIPE_WEBHOOK_SECRET: 'whsec_' + 'FakeSigningSecretForTests' };   /* made-up test values */
W.setDay();
function seed(){ W.seedSample({ photos: 5, crmDocs: false }); W.TABLES.gc_portal_session = []; W.TABLES.gc_portal_login = []; W.TABLES.gc_portal_lock = []; W.resetCaches(); try { require(path.join(W.FNDIR, 'portal-pay.js'))._reset(); } catch (e) {} }
seed();
const acc = (b, hd) => W.handlerCall('portal-access', b, hd);
console.log('B1 starter password → forced change (server)');
{
  let r = await W.firstSignin(S.customer.email, 'Sample');   /* patch FIRSTCODE: + the e-mailed 6-digit code */
  ok(r.status === 200 && r.data.ok && r.data.mustChange === true && r.data.kind === 'customer', 'B1a the starter (first name) signs in and says mustChange', r.data);
  const sess = r.data.session, rowS = W.TABLES.gc_portal_session.find(x => x.id === W.sha(sess));
  ok(rowS && rowS.kind === 'pwfirst', 'B1b the session is a "set your password first" session', rowS && rowS.kind);
  const hd = { 'x-portal-session': sess };
  r = await acc({ action: 'c-jobs' }, hd);
  ok(r.status === 404 && !r.data.ok, 'B1c it opens NOTHING else (c-jobs → not active)', r.status);
  const vw = await W.handlerCall('portal', { action: 'view', projectId: S.pid }, hd);
  ok(!vw.data.ok || !vw.data.job, 'B1d the job page refuses it too', vw.status);
  r = await acc({ action: 'c-password', password: 'short' }, hd);
  ok(r.status === 400 && /8 characters/.test(r.data.error || ''), 'B1e under 8 characters → refused', r.data);
  r = await acc({ action: 'c-password', password: 'Sample!!' }, hd);
  ok(r.status === 400 && /not your first name/.test(r.data.error || ''), 'B1f the first name (any case / punctuation) → refused', r.data);
  r = await acc({ action: 'c-password', password: 'Blue-house-77' }, hd);
  ok(r.status === 200 && r.data.ok, 'B1g their own password is saved', r.data);
  ok(W.TABLES.gc_portal_session.find(x => x.id === W.sha(sess)).kind === 'customer', 'B1h the same session is now a normal sign-in');
  r = await acc({ action: 'c-jobs' }, hd);
  ok(r.status === 200 && r.data.ok, 'B1i the portal opens now', r.status);
  r = await acc({ action: 'signin-password', email: S.customer.email, password: 'Blue-house-77' });
  ok(r.data.ok && r.data.mustChange === false && W.TABLES.gc_portal_session.find(x => x.id === W.sha(r.data.session)).kind === 'customer', 'B1j next sign-in with their own password: no forced step');
  r = await acc({ action: 'signin-password', email: S.customer.email, password: 'Sample' });
  ok(!r.data.session, 'B1k the starter no longer works once they chose their own');
  const raw = JSON.stringify(W.TABLES.gc_portal_login);
  ok(!raw.includes('Blue-house-77') && /scrypt\$/.test(raw), 'B1l only a fingerprint is stored');
}
console.log('B2 new-job portal link e-mail');
{
  const C = require(path.join(W.FNDIR, 'portal.js'))._core;
  W.put('gc_automations', { portal_invite_email: true });
  try { require(path.join(W.FNDIR, '_lib/automations.js'))._t.reset(); } catch (e) {}
  W.setAt('2026-12-14T16:00:00Z');
  const r = await C.sendLink(S.pid, {}, 'test');
  /* patch WELCOMEAPPR (owner 12/15): before Jan 1 the invite is an admin's ✅ Approvals card — still nothing is sent by itself */
  const aq0 = (function(){ const v = W.get('gc_approval_queue'); return Array.isArray(v) ? v : []; })().find(x => x.id === 'appr_link_' + S.pid);
  ok(r && (r.skipped ? /go-live|switched off|already signs in|not a new job|no portal-link message on entry/.test(r.skipped) : (r.todo && (!aq0 || (aq0.status === 'waiting' && aq0.meta.welcomeAppr === true)))) && !W.RESEND.some(m => JSON.stringify(m.to || '').includes(S.customer.email) && !/>\s*\d{6}\s*</.test(String(m.html)) /* patch FIRSTCODE: the code they asked for is not an invitation */), 'B2a before Jan 1 nothing goes by itself (an admin approval card at most)', r);
  ok(C.approvalNeeded('portal_link') === true, 'B2b before January 4: would still need a person');
  W.setAt('2027-01-05T16:00:00Z');
  ok(C.approvalNeeded('portal_link') === false && C.approvalNeeded('portal_docs') === true, 'B2c from January 4 the link e-mail needs no approval (automatic); other e-mails unchanged');
  W.setDay(); W.put('gc_automations', {});
}
console.log('B3 card fee + bank in the portal');
{
  seed(); Object.assign(process.env, KEYS); W.resetCaches();
  POKV.v = { stripe: { on: true }, check: { on: true }, venmo: { on: true, handle: 'GrayCo-Sample' }, venmoJobs: { [S.pid]: { by: 'Office', at: '2026-12-01' } }, surcharge: { on: true, pct: 3, states: ['TN'] } };
  await PO.settings(true);
  const L = { 'x-portal-token': S.link };
  const v = (await W.handlerCall('portal', { action: 'view' }, L)).data;
  const pe = v.payNow && v.payNow.invoices && v.payNow.invoices.INVS2;
  ok(v.payNow && v.payNow.on && v.payNow.cardFee && v.payNow.cardFee.card.pct === 3, 'B3a the portal knows "card adds 3 %" for this TN job', v.payNow && v.payNow.cardFee);
  ok(pe && pe.cardFee && pe.cardFee.fee === Math.round(pe.pay * 3) / 100 && pe.cardFee.total === Math.round((pe.pay + pe.cardFee.fee) * 100) / 100, 'B3b each open invoice: the fee and the total, before paying', pe && pe.cardFee);
  ok(!v.payNow.venmo && !(pe && pe.venmo), 'B3c no Venmo, even on a job that had it allowed');
  const n0 = STRIPE.calls.length;
  let r = await W.handlerCall('portal-pay', { action: 'checkout', invoiceId: 'INVS2', method: 'card' }, L);
  const card = STRIPE.calls[n0];
  ok(r.data.ok && card && card.form['line_items[1][price_data][unit_amount]'] === String(Math.round(pe.cardFee.fee * 100)) && /Card fee \(3%\)/.test(card.form['line_items[1][price_data][product_data][name]'] || '') && card.form['payment_method_types[0]'] === 'card', 'B3d card → the payment page shows the invoice + its own "Card fee (3%)" line', card && card.form);
  const led = W.get('gc_portal_payments') || [], e = led[led.length - 1];
  ok(e && e.amount === pe.pay && e.fee === pe.cardFee.fee && e.method === 'card', 'B3e the ledger keeps the invoice amount and the fee apart (only the amount goes on the invoice)', e && { a: e.amount, f: e.fee });
  r = await W.handlerCall('portal-pay', { action: 'checkout', invoiceId: 'INVS2', method: 'ach' }, L);
  const ach = STRIPE.calls[STRIPE.calls.length - 1];
  ok(r.data.ok && ach.form['payment_method_types[0]'] === 'us_bank_account' && !('line_items[1][price_data][unit_amount]' in ach.form), 'B3f bank (ACH) → no fee line', ach && ach.form);
  const raw = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: e.sid, client_reference_id: e.id, metadata: { pp: e.id }, amount_total: Math.round((e.amount + e.fee) * 100), currency: 'usd', payment_status: 'paid', payment_intent: 'pi_test_1' } } });
  const t = Math.floor(Date.now() / 1000), sig = 't=' + t + ',v1=' + crypto.createHmac('sha256', KEYS.STRIPE_WEBHOOK_SECRET).update(t + '.' + raw).digest('hex');
  const hk = await require(path.join(W.FNDIR, 'portal-pay.js')).handler({ httpMethod: 'POST', headers: { 'stripe-signature': sig }, body: raw, queryStringParameters: { hook: 'stripe' } });
  const paid = (W.get('gc_portal_payments') || []).find(x => x.id === e.id);
  ok(JSON.parse(hk.body).status === 'paid' && paid.status === 'paid', 'B3g the processor confirms invoice + fee → paid (the CRM then posts it to the invoice)', hk.body);
  r = await W.handlerCall('portal-pay', { action: 'report', invoiceId: 'INVS2', method: 'venmo', amount: 10, date: '2026-11-20' }, L);
  ok(r.status === 409, 'B3h "I paid with Venmo" → refused', r.data);
  POKV.v.surcharge = { on: false, pct: 3, states: ['TN'] }; await PO.settings(true);
  const v2 = (await W.handlerCall('portal', { action: 'view' }, L)).data;
  ok(!v2.payNow.cardFee && !(v2.payNow.invoices.INVS2 || {}).cardFee, 'B3i card fee OFF (the default) → nothing added, nothing said');
  POKV.v.surcharge = { on: true, pct: 3, states: ['TN'] }; await PO.settings(true);
}
console.log('B4 papers: made by the CRM vs uploaded');
{
  const C = require(path.join(W.FNDIR, 'portal.js'))._core;
  const data = { projects: [{ id: 'PX', name: 'X' }] }, p = data.projects[0];
  const G = { ok: true, map: { 'd:DREJ': { st: 'rejected' } }, gf: {}, since: '' };
  const pend = [];
  ok(C.gateAllows(G, p, 'd:DGEN', { id: 'DGEN', source: 'generated', portalShare: true }, pend, { title: 'g' }) === true && !pend.length, 'B4a a generated paper shows by itself (no card)');
  ok(C.gateAllows(G, p, 'd:DUP', { id: 'DUP', name: 'survey.pdf', portalShare: true }, pend, { title: 'u', type: 'd' }) === false && pend.length === 1, 'B4b an uploaded file waits: one Approvals card for the PM');
  ok(C.gateAllows(G, p, 'd:DREJ', { id: 'DREJ', source: 'generated', portalShare: true }, [], {}) === false, 'B4c a ✕ on Approvals keeps even a CRM-made paper out');
  ok(C.gateAllows(G, p, 'e:ES', { id: 'ES', status: 'Sent', source: 'estimate_builder' }, [], {}) === true && C.gateAllows(G, p, 'e:EP', { id: 'EP', status: 'Sent', source: 'pdf' }, [], {}) === false, 'B4d a sent CRM proposal by itself; an uploaded PDF proposal waits');
}

/* ══ C. the pages ══ */
console.log('C. the pages (desktop 1440 + phone 390)');
{
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (pg, name) => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }); };
  const srv = await W.startServer(), browser = await W.launch();
  const errs = [], dialogs = [];
  const watch = pg => { pg.on('pageerror', e => errs.push(String(e && e.message))); pg.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); }); };
  const ctxOf = async kind => {
    if (kind === 'phone') return W.context(browser, 'phone');
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' });   /* desktop 1440, sharp screenshots */
    await c.route(W.SB + '/**', r => { const u = new URL(r.request().url()); const f = W.FILES[u.pathname.replace(/^.*\/crm-files\//, '')]; return f ? r.fulfill({ status: 200, contentType: f.type || 'application/pdf', body: f.bytes }) : r.fulfill({ status: 404, body: '' }); });
    await c.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await c.addInitScript(() => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); } catch (e) {} });
    return c;
  };
  try {
    for (const kind of ['desktop', 'phone']) {
      seed(); W.TABLES.gc_portal_login = []; W.resetCaches();
      const ctx = await ctxOf(kind); const pg = await ctx.newPage(); watch(pg);
      await pg.goto(srv.ORIGIN + '/'); await pg.waitForSelector('#siEmail', { timeout: 20000 });
      await pg.fill('#siEmail', S.customer.email); await pg.fill('#siPw', 'Sample'); await pg.click('#siLogin');
      await pg.waitForSelector('#firstCodeBox #siCode', { timeout: 15000 }); await pg.fill('#siCode', W.lastCode()); await pg.click('#siVerify');   /* patch FIRSTCODE */
      await pg.waitForSelector('#setPwStep', { timeout: 15000 });
      const st = await pg.evaluate(() => ({ tabs: !document.getElementById('tabs') || document.getElementById('tabs').hidden, txt: document.getElementById('setPwStep').innerText, wide: document.documentElement.scrollWidth - window.innerWidth }));
      ok(st.tabs && /Set your own password/.test(st.txt) && /not your first name/.test(st.txt), kind + ': the starter sign-in → "Set your own password" before anything else', st.txt.slice(0, 160));
      await pg.fill('#spNew', 'Sample!!'); await pg.fill('#spNew2', 'Sample!!'); await pg.click('#spSave');
      await pg.waitForFunction(() => /first name|starting one/.test((document.getElementById('spErr') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
      const e1 = await pg.evaluate(() => (document.getElementById('spErr') || {}).textContent || '');
      ok(/first name|starting one/.test(e1), kind + ': the first name as the new password → refused in the page', e1);
      await shot(pg, 'portal_setpw_' + kind);
      if (kind === 'phone') ok(st.wide <= 1, 'phone: no sideways scroll', st.wide);
      await pg.fill('#spNew', 'Blue-house-77'); await pg.fill('#spNew2', 'Blue-house-77'); await pg.click('#spSave');
      await pg.waitForSelector('#tabs:not([hidden])', { timeout: 20000 }).catch(() => {});
      const open = await pg.evaluate(() => !document.getElementById('setPwStep') && !!document.querySelector('#tabs button'));
      ok(open, kind + ': saved → the portal opens');
      await ctx.close();
      /* Pay now with the card fee (link) */
      seed(); Object.assign(process.env, KEYS); W.resetCaches(); await PO.settings(true);
      const c2 = await ctxOf(kind); const p2 = await c2.newPage(); watch(p2);
      await p2.goto(srv.ORIGIN + '/#t=' + S.link); await p2.waitForSelector('#tabs button[data-tab="pay"]', { timeout: 20000 });
      await p2.click('#tabs button[data-tab="pay"]'); await p2.waitForSelector('[data-pp-now="INVS2"]', { timeout: 10000 });
      await p2.click('[data-pp-now="INVS2"]');
      const pay = await p2.evaluate(() => { const b = document.querySelector('[data-pp-inv="INVS2"]'); return { msg: (b.querySelector('.pp-msg[role=status]') || {}).textContent || '', btns: [...b.querySelectorAll('[data-pp-m]')].map(x => x.textContent), venmo: /venmo/i.test(document.body.innerText), wide: document.documentElement.scrollWidth - window.innerWidth }; });
      ok(/Bank account: no fee\. Card: \$[\d,.]+ card fee \(3%\)/.test(pay.msg) && /\+3% card fee/.test(pay.btns[0] || '') && /no fee/.test(pay.btns[1] || ''), kind + ': Pay now shows the card fee BEFORE paying; bank says no fee', pay);
      ok(!pay.venmo, kind + ': no Venmo anywhere on the page');
      if (kind === 'phone') ok(pay.wide <= 1, 'phone: no sideways scroll on Payments', pay.wide);
      await p2.evaluate(() => { const b = document.querySelector('[data-pp-inv="INVS2"]'); if (b) b.scrollIntoView({ block: 'center' }); });
      await shot(p2, 'portal_payfee_' + kind);
      await c2.close();
      /* ⚙ Admin → 💳 Customer payments (the CRM's own section script, its server answers from the real payopts rules) */
      const blk = IDX.slice(IDX.indexOf('<script id="gc-patch-payopts">'), IDX.indexOf('</script>', IDX.indexOf('<script id="gc-patch-payopts">')) + 9);
      const c3 = await ctxOf(kind); const p3 = await c3.newPage(); watch(p3);
      await c3.route('**/admin-test.html', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;background:#f8fafc;font-family:Inter,Arial,sans-serif}h3{margin:0 0 10px}</style></head><body><h3>⚙ Admin → 💳 Customer payments</h3><div id="box"></div>' + blk + '<script>var e=(window._gcAdmCustom||[]).filter(function(x){return x.id==="payopts";})[0];e.render(document.getElementById("box"));</script></body></html>' }));
      await c3.route('**/.netlify/functions/portal-pay**', async r => {
        const u = new URL(r.request().url()), m = r.request().method();
        if (u.searchParams.get('ping')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ready: true, mode: 'test', missing: [] }) });
        if (u.searchParams.get('reported')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, waiting: [] }) });
        if (u.searchParams.get('opts')) { if (m === 'POST' && REFUSE.once) { REFUSE.once = false; return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'The card fee is not allowed for that state yet.' }) }); }
          if (m === 'POST') { const sv = await PO.save(JSON.parse(r.request().postData() || '{}'), 'admin.sample@grayco-cs.com'); if (!sv.ok) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify(sv) }); }
          return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({ ok: true }, PO.staffView(await PO.settings(true)))) }); }
        return r.fulfill({ status: 400, body: '{}' });
      });
      POKV.v = { stripe: { on: true }, check: { on: true }, venmo: { on: false, handle: 'GrayCo-Sample' }, venmoJobs: { [S.pid]: { by: 'Office', at: '2026-12-01' } } };
      await p3.goto(srv.ORIGIN + '/admin-test.html'); await p3.waitForSelector('[data-pr-fee="1"]', { timeout: 15000 });
      const ad = await p3.evaluate(() => ({ fee: !!document.querySelector('[data-po-f="feeOn"]'), feeOn: document.querySelector('[data-po-f="feeOn"]').checked, states: [...document.querySelectorAll('[data-po-st]')].map(x => x.getAttribute('data-po-st')).join(), venmo: (document.querySelector('[data-pr-venmo]') || {}).innerText || '', venmoInputs: !!document.querySelector('[data-po-f="venmoOn"],[data-po-f="handle"]'), wide: document.documentElement.scrollWidth - window.innerWidth }));
      ok(ad.fee && ad.feeOn === false && ad.states === 'TN,MS,AR' && /removed|no longer offered/.test(ad.venmo) && /Archived: handle @GrayCo-Sample/.test(ad.venmo) && !ad.venmoInputs, kind + ': Admin card fee section (OFF), Venmo shown as removed + archived', ad);
      await p3.check('[data-po-f="feeOn"]'); await p3.click('[data-po-act="save"]');
      await p3.waitForFunction(() => /at least one state/.test((document.querySelector('[data-po-msg]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
      const m1 = await p3.evaluate(() => document.querySelector('[data-po-msg]').textContent);
      ok(/at least one state/.test(m1), kind + ': turning it on with no state ticked → asked to tick a state (in the page)', m1);
      /* the re-render after a server refusal keeps what was typed / ticked */
      await p3.check('[data-po-st="TN"]'); await p3.fill('[data-po-f="feePct"]', '2.5'); REFUSE.once = true; await p3.click('[data-po-act="save"]');
      await p3.waitForFunction(() => /not allowed/.test((document.querySelector('[data-po-msg]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
      const kept = await p3.evaluate(() => ({ on: document.querySelector('[data-po-f="feeOn"]').checked, tn: document.querySelector('[data-po-st="TN"]').checked, pct: document.querySelector('[data-po-f="feePct"]').value, msg: document.querySelector('[data-po-msg]').textContent, fm: document.querySelector('[data-po-feemsg]').textContent }));
      ok(kept.on && kept.tn && kept.pct === '2.5' && /not allowed/.test(kept.msg) && /not allowed/.test(kept.fm), kind + ': a refused save keeps the ticks and the % as typed (no reset to the saved settings)', kept);
      await p3.fill('[data-po-f="feePct"]', '3'); await p3.click('[data-po-act="save"]');
      await p3.waitForFunction(() => /Saved/.test((document.querySelector('[data-po-msg]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
      ok(POKV.v.surcharge && POKV.v.surcharge.on === true && POKV.v.surcharge.states.join() === 'TN' && POKV.v.venmo.handle === 'GrayCo-Sample', kind + ': saved: card fee on for TN; the old Venmo handle kept', POKV.v);
      if (kind === 'phone') ok(ad.wide <= 1, 'phone: no sideways scroll in Admin', ad.wide);
      await p3.evaluate(() => document.querySelector('[data-pr-fee]').scrollIntoView({ block: 'start' }));
      await shot(p3, 'admin_payments_' + kind);
      await c3.close();
      POKV.v.surcharge = { on: true, pct: 3, states: ['TN'] };
    }
    ok(!dialogs.length, 'no alert / confirm / prompt pop-ups', dialogs);
    ok(!errs.filter(e => !/favicon|ERR_|net::/.test(e)).length, 'no page errors', errs.slice(0, 4));
  } catch (e) { ok(false, 'the page part ran', String(e && e.stack || e).slice(0, 800)); }
  finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
}

console.log(`\nPORTALREVIEW ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
