// test_PAYOPTS_fn.mjs [build-dir] — patch PAYOPTS (owner 12/9): the ways to pay an open invoice in the customer portal — Stripe card + bank
// (only when connected), Venmo Business (OFF by default; only on a job the office / an admin allowed — "not willy nilly"), check / call us.
// GrayCo absorbs every fee. Node only, the REAL functions on the offline world (custportal_world.mjs: in-memory Supabase, Resend recorded,
// nothing leaves the machine). Made-up people, jobs and money.
//   1 the setting: Owners / admins only (PM 403, office 403, signed out 401); a bad handle refused; saved server-side (service-only kv)
//   2 the public read: only the handle (allowed job) + the check wording — never who / when / the job list
//   3 Venmo hidden by default; "Allow Venmo" on a job: office / admin only (PM 403), who + when kept; visible on THAT job only; another
//     customer's job never gets the handle; the link carries the amount + "GrayCo invoice #… · PO …"
//   4 Stripe: hidden without keys; with keys shown; the Owner's switch off → hidden and checkout refused
//   5 "I paid with Venmo": pending (never paid), an office To-Do, no customer e-mail; wrong job / another customer refused; bad amount /
//     future day refused; a preview cannot report; Venmo on a job without "Allow Venmo" refused
//   6 the office decides: PM 403; Confirm → paid (method Venmo), the To-Do done; again → already; "I mailed a check" → Not received
//   7 ⏸ data-entry mode → no Venmo (check still shown)
import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const S = W.S;
const KEYS = { STRIPE_SECRET_KEY: 'sk_test_' + 'FakeForOfflineTests01', STRIPE_WEBHOOK_SECRET: 'whsec_' + 'FakeSigningSecretForTests' };   /* made-up test values, not keys */
const keysOn = () => Object.assign(process.env, KEYS), keysOff = () => { delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET; };
keysOff();
W.STAFF_TOKENS['Bearer good-office'] = 'office.sample@grayco-cs.com';
W.setDay();
const FN = () => require(path.join(W.FNDIR, 'portal-pay.js'));
const PO = () => require(path.join(W.FNDIR, '_lib/payopts.js'));
function reset(){ try { PO()._reset(); } catch (e) {} try { FN()._reset(); } catch (e) {} try { require(path.join(W.FNDIR, '_lib/pause.js')).reset(); } catch (e) {} W.resetCaches(); }
function seed(){
  W.seedSample({ photos: 5, crmDocs: false });
  W.TABLES.gc_staff = (W.TABLES.gc_staff || []).concat([{ email: 'office.sample@grayco-cs.com', name: 'Olive Office', role: 'office', active: true }]);
  reset();
}
async function staff(method, qs, auth, body){
  const r = await FN().handler({ httpMethod: method, headers: Object.assign({ origin: 'https://crm.grayco-cs.com' }, auth ? { authorization: auth } : {}), body: body ? JSON.stringify(body) : '', queryStringParameters: qs });
  let data = {}; try { data = JSON.parse(r.body || '{}'); } catch (e) {} return { status: r.statusCode, data, raw: r.body };
}
const ADMIN = 'Bearer good-admin', PM = 'Bearer good-pm', OFFICE = 'Bearer good-office';
const L = () => ({ 'x-portal-token': S.link }), LO = () => ({ 'x-portal-token': S.otherLink });
const view = async hd => { reset(); return (await W.handlerCall('portal', { action: 'view' }, hd || L())); };
const pp = (b, hd) => W.handlerCall('portal-pay', b, hd || L());
const ledger = () => W.get('gc_portal_payments') || [];
const tasks = () => W.get('gc_office_tasks') || [];
const today = () => { const d = new Date(Date.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const custMails = () => W.RESEND.filter(m => m && [].concat(m.to || []).some(a => /example\.com$/.test(String(a))));
const HANDLE = 'GrayCo-Sample1';

seed();
console.log('1. the setting — Owners / admins only, saved on the server');
{
  const a = await staff('GET', { opts: '1' }, ADMIN);
  ok(a.status === 200 && a.data.settings.venmo.on === false && a.data.settings.check.on === true && a.data.settings.stripe.on === true, 'defaults: Venmo off, check on, card / bank on (when connected)', a.data.settings);
  ok(a.data.stripe && a.data.stripe.ready === false && a.data.stripe.missing.join() === 'STRIPE_SECRET_KEY,STRIPE_WEBHOOK_SECRET' && !/sk_|whsec_/.test(a.raw), 'Stripe not connected: names the two Netlify variables, never a value', a.data.stripe);
  ok(/GrayCo Construction Services/.test(a.data.defaults.payTo) && /\d+ .+, .+ TN \d{5}/.test(a.data.defaults.address), 'check defaults from the company settings (name + mailing address)', a.data.defaults);
  for (const [who, tk] of [['PM', PM], ['office', OFFICE]]) {
    const g = await staff('GET', { opts: '1' }, tk), p = await staff('POST', { opts: '1' }, tk, { venmo: { on: true, handle: '@Hacker-Handle' } });
    ok(g.status === 403 && p.status === 403, who + ': cannot read or save the setting (403)', [g.status, p.status]);
  }
  ok((await staff('GET', { opts: '1' }, '')).status === 401, 'signed out: 401');
  const bad = await staff('POST', { opts: '1' }, ADMIN, { venmo: { on: true, handle: '@no' } });
  /* patch PORTALREVIEW (owner 12/13): Venmo was removed as a way to pay — a Venmo switch / handle is never turned on, whatever is sent */
  ok(bad.status === 200 && bad.data.settings.venmo.on === false && bad.data.settings.venmo.removed === true && bad.data.venmoRemoved === true, 'Venmo removed: a Venmo switch is not turned on', bad.data);
  const sv = await staff('POST', { opts: '1' }, ADMIN, { stripe: { on: true }, venmo: { on: true, handle: '@' + HANDLE }, check: { on: true, payTo: 'GrayCo Construction Services, LLC', address: '', note: 'Questions? Call 901-585-0944' } });
  ok(sv.status === 200 && sv.data.settings.venmo.on === false && sv.data.settings.check.payTo === 'GrayCo Construction Services, LLC' && sv.data.by === 'admin.sample@grayco-cs.com', 'the admin saves the pay options (check wording kept; Venmo stays off — PORTALREVIEW)', sv.data.settings);
  const rows = (W.TABLES.gc_lead_inbox_kv || []).filter(r => r.key === 'gc_pay_options');
  ok(rows.length === 1 && !W.get('gc_pay_options'), 'stored in the service-only kv (gc_lead_inbox_kv), not the browser-synced gc_kv', rows.length);
}

console.log('2–3. the public read; Venmo off by default, on only for an allowed job');
{
  const v = (await view()).data, P = v.payNow;
  ok(P && P.venmo === null && !(P.invoices.INVS2 || {}).venmo, 'master on but the job not allowed → no Venmo on the portal', P && P.venmo);
  ok(!JSON.stringify(v).includes(HANDLE), 'the handle is nowhere in the portal answer for a job without "Allow Venmo"');
  ok(P.check && P.check.payTo === 'GrayCo Construction Services, LLC' && /TN \d{5}/.test(P.check.address) && P.check.note === 'Questions? Call 901-585-0944', 'the check wording + mailing address (company address by default)', P.check);
  ok(!/admin\.sample|venmoJobs|"by"/.test(JSON.stringify(P)), 'the portal gets the public parts only (no who / when / job list)');
  const pmTry = await staff('POST', { venmojob: '1' }, PM, { pid: S.pid, on: true });
  ok(pmTry.status === 403, 'a PM / estimator cannot allow Venmo on a job (403)', pmTry.data);
  const pmRead = await staff('GET', { venmojob: '1', pid: S.pid }, PM);
  ok(pmRead.status === 200 && pmRead.data.allowed === false && pmRead.data.canEdit === false, 'the PM sees "not allowed", cannot change it', pmRead.data);
  const on = await staff('POST', { venmojob: '1' }, OFFICE, { pid: S.pid, on: true });
  ok(on.data.ok === false && on.data.removed === true && /Venmo was removed/.test(on.data.error), 'the office cannot allow Venmo on a job any more (removed, owner 12/13) — said plainly', on.data);
  const v2 = (await view()).data, e2 = v2.payNow.invoices.INVS2;
  ok(v2.payNow.venmo === null && e2 && !e2.venmo && !JSON.stringify(v2).includes('venmo.com'), 'no Venmo on the open invoice (removed)', v2.payNow.venmo);
  const u = e2 && e2.venmo ? new URL(e2.venmo.url) : null;
  ok(!u, 'no Venmo link anywhere (removed)', e2 && e2.venmo);
  ok(!(v2.payNow.invoices.INVS1 || {}).venmo, 'a paid invoice offers no Venmo');
  const vo = (await view(LO())).data;
  ok(!JSON.stringify(vo).includes(HANDLE) && vo.payNow && vo.payNow.venmo === null, 'another customer\'s job never gets the handle', vo.payNow && vo.payNow.venmo);
  ok(!JSON.stringify(v2).includes(S.sub) && !JSON.stringify(v2).includes('SUB-77'), 'no sub data in the portal answer');
}

console.log('4. Stripe — shown only when connected (and the Owner left it on)');
{
  let P = (await view()).data.payNow;
  ok(P.on === false && P.methods.length === 0 && P.processor === null, 'no keys: no card / bank at all', { on: P.on, m: P.methods });
  keysOn(); P = (await view()).data.payNow;
  ok(P.on === true && P.methods.map(m => m.id).join() === 'card,ach', 'keys set: card + bank shown', { on: P.on });
  await staff('POST', { opts: '1' }, ADMIN, { stripe: { on: false }, venmo: { on: true, handle: HANDLE }, check: { on: true } });
  P = (await view()).data.payNow; const c = await pp({ action: 'checkout', invoiceId: 'INVS2', method: 'card' });
  ok(P.on === false && P.methods.length === 0 && c.status === 409, 'the Owner switched card / bank off: hidden, checkout refused', { on: P.on, c: c.status });
  await staff('POST', { opts: '1' }, ADMIN, { stripe: { on: true }, venmo: { on: true, handle: HANDLE }, check: { on: true, payTo: 'GrayCo Construction Services, LLC' } });
  keysOff();
}

console.log('5. "I paid by check" — pending, never paid; an office To-Do (Venmo was removed 12/13: refused)');
let rid = '';
{
  const d = today();
  const wrong = await pp({ action: 'report', invoiceId: 'INVO1', method: 'venmo', amount: 100, date: d });
  ok(wrong.status === 404, 'another customer\'s invoice from this link → 404', wrong.data);
  const other = await pp({ action: 'report', invoiceId: 'INVS2', method: 'venmo', amount: 100, date: d }, LO());
  ok(other.status === 404, 'this job\'s invoice from another customer\'s link → 404', other.data);
  const otherV = await pp({ action: 'report', invoiceId: 'INVO1', method: 'venmo', amount: 100, date: d }, LO());
  ok(otherV.status === 409 && /not offered/.test(otherV.data.error), 'a Venmo report → refused (Venmo removed)', otherV.data);
  const vS = await pp({ action: 'report', invoiceId: 'INVS2', method: 'venmo', amount: 100, date: d });
  ok(vS.status === 409 && /not offered/i.test(vS.data.error) && !ledger().length, '…on this job too; nothing recorded', vS.data);
  const big = await pp({ action: 'report', invoiceId: 'INVS2', method: 'check', amount: 99999, date: d });
  ok(big.status === 400 && /more than/.test(big.data.error), 'more than the balance → refused', big.data);
  const fut = await pp({ action: 'report', invoiceId: 'INVS2', method: 'check', amount: 500, date: '2030-01-01' });
  ok(fut.status === 400, 'a future day → refused', fut.data);
  const prev = await pp({ action: 'report', invoiceId: 'INVS2', method: 'check', amount: 500, date: d, preview: true });
  ok(prev.status === 403 && prev.data.preview === true, 'a staff preview cannot report', prev.data);
  const mails0 = custMails().length;
  const r = await pp({ action: 'report', invoiceId: 'INVS2', method: 'check', amount: 19300, date: d, ref: '4821' });
  rid = r.data.id;
  const e = ledger().find(x => x.id === rid);
  ok(r.status === 200 && /^pr_/.test(rid) && e && e.status === 'reported' && e.method === 'check' && e.amount === 19300 && e.reported.ref === '4821', 'recorded as REPORTED (amount, day, last 4)', r.data);
  const again = await pp({ action: 'report', invoiceId: 'INVS2', method: 'check', amount: 19300, date: d, ref: '4821' });
  ok(again.data.again === true && again.data.id === rid && ledger().filter(x => /^pr_/.test(x.id)).length === 1, 'a double tap → the same report');
  const v = (await view()).data, inv = v.money.invoices.find(x => x.id === 'INVS2'), pe = v.payNow.invoices.INVS2;
  ok(inv.balance === 19300 && inv.status !== 'Paid' && pe.state === 'reported' && pe.reported.length === 1 && !pe.venmo, 'the invoice is NOT paid: still $19,300, "the office is confirming it", no second payment asked', { bal: inv.balance, st: pe.state });
  const t = tasks().find(x => x.id === 'payopts_' + rid);
  ok(t && t.kind === 'payopts_reported' && t.ppId === rid && t.done === false && /^Sample Customer says they paid \$19,300\.00 by check for invoice #1002 \(PO S1001\)/.test(t.label), 'the office To-Do: "<Customer> says they paid $X by check for invoice #…"', t && t.label);
  ok(custMails().length === mails0, 'nothing e-mailed or texted to the customer');
}

console.log('6. the office decides');
{
  const pm = await staff('POST', { decide: '1' }, PM, { id: rid, verdict: 'confirm' });
  ok(pm.status === 403 && ledger().find(x => x.id === rid).status === 'reported', 'a PM cannot confirm (403) — still pending', pm.data);
  const c = await staff('POST', { decide: '1' }, OFFICE, { id: rid, verdict: 'confirm' });
  const e = ledger().find(x => x.id === rid), t = tasks().find(x => x.id === 'payopts_' + rid);
  ok(c.status === 200 && c.data.status === 'paid' && e.status === 'paid' && e.method === 'check' && e.confirmedBy === 'Olive Office' && e.paidAt, 'Confirm received → paid, method check, who confirmed', c.data);
  ok(t && t.done === true && t.outcome === 'paid', 'the To-Do is done for everyone', t);
  const v = (await view()).data, inv = v.money.invoices.find(x => x.id === 'INVS2'), pe = v.payNow.invoices.INVS2;
  ok(inv.balance === 0 && inv.status === 'Paid' && pe.paid.length === 1 && pe.paid[0].method === 'Check' && pe.paid[0].reported === true, 'the portal shows the invoice paid (Check)', { bal: inv.balance, paid: pe.paid });
  const again = await staff('POST', { decide: '1' }, ADMIN, { id: rid, verdict: 'not_received' });
  ok(again.status === 200 && again.data.already === true && ledger().find(x => x.id === rid).status === 'paid', 'deciding again changes nothing');
  /* a check on a new open invoice */
  const invs = W.get('invs'); invs.push({ id: 'INVS3', pid: S.pid, po: 'S1001', invNum: '1003', type: 'client', drawType: 'Progress draw 2', amt: 2500, status: 'Sent', date: '2026-11-01', dueDate: '2026-11-20', emailedAt: '2026-11-01T15:00:00Z' }); W.put('invs', invs); reset();
  const r = await pp({ action: 'report', invoiceId: 'INVS3', method: 'check', amount: 2500, date: today(), ref: '1042' });
  const t2 = tasks().find(x => x.id === 'payopts_' + r.data.id);
  ok(r.status === 200 && t2 && /says they paid \$2,500\.00 by check for invoice #1003/.test(t2.label), '"I mailed a check" → reported + the To-Do', t2 && t2.label);
  const n = await staff('POST', { decide: '1' }, OFFICE, { id: r.data.id, verdict: 'not_received' });
  const v3 = (await view()).data, pe3 = v3.payNow.invoices.INVS3;
  ok(n.data.status === 'not_received' && pe3.state === 'payable' && pe3.notReceived && v3.money.invoices.find(x => x.id === 'INVS3').balance === 2500, 'Not received → the invoice stays open; the portal says it was not received', pe3);
  const wl = await staff('GET', { reported: '1' }, OFFICE);
  ok(wl.status === 200 && wl.data.waiting.length === 0 && (await staff('GET', { reported: '1' }, PM)).status === 403, 'the waiting list: office / admins only, nothing left waiting');
}

console.log('7. Venmo off on the job / data-entry mode');
{
  const off = await staff('POST', { venmojob: '1' }, ADMIN, { pid: S.pid, on: false });
  const v = (await view()).data;
  ok(off.data.allowed === false && v.payNow.venmo === null && !JSON.stringify(v).includes(HANDLE), 'turned off on the job → no Venmo, no handle');
  const r = await pp({ action: 'report', invoiceId: 'INVS3', method: 'venmo', amount: 100, date: today() });
  ok(r.status === 409, '"I paid with Venmo" refused once Venmo is off for the job', r.data);
  await staff('POST', { venmojob: '1' }, ADMIN, { pid: S.pid, on: true });
  W.put('gc_automation_pause', { on: true, by: 'test' });
  keysOn(); const vp = (await view()).data; keysOff();   /* card / bank connected: data-entry mode pauses online pay (Venmo is gone since 12/13) */
  ok(vp.payNow.venmo === null && !(vp.payNow.invoices.INVS3 || {}).venmo && vp.payNow.check && vp.payNow.paused === true, '⏸ data-entry mode: online pay paused, no Venmo; the check instructions stay', { v: vp.payNow.venmo, p: vp.payNow.paused });
  W.put('gc_automation_pause', { on: false });
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
