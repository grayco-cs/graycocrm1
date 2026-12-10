// test_CUSTRACE.mjs <build-dir> — patch CUSTRACE (owner 12/4): a customer made on GrayCo Field is never lost, never doubled.
// Offline harness (GC_HARNESS = harness_N.mjs), made-up people / numbers; nothing leaves this computer.
//   0. the customers setter never goes round in a loop: when another guard (the tombstone guard) wrapped window._setCustomers
//      after the hold, a guard calling back in went round the chain until it gave up — the call did nothing (1 phone in 2 on the
//      harness, at random). Forced here the same way; window._setCustomers(...) must reach the screen.
//   1. the race, forced: a PM fills in 📅 New appointment → "＋ A new customer…"; while the form is open the cloud's customer list
//      (an office person added one) comes in on the pull and is held (patch ONLYYOU: she is typing). Save → the held list is let go.
//      Before: the older list was drawn over the save — the new customer gone from the phone and never uploaded.
//      Now: the phone keeps both (the new one and the office's), the cloud gets the new one once, nobody lost, nobody twice.
//   2. the desk (patch CUSTALL): a lead that arrives naming a customer the desk does not have yet (customerId, made a moment ago on
//      a phone) does not make a second customer from its phone; when the customer comes in, the lead is linked to it — once.
import { pathToFileURL } from 'url';
import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep, now = new Date().toISOString();
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = acct('u-wesley'), PM = acct('u-pm');
const ymd = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const digits = v => String(v || '').replace(/\D/g, '').slice(-10);
const C1 = { id: 'C1', name: 'Sample Homeowner', phone: '9015550100', type: 'Homeowner', updatedAt: now };
const C2 = { id: 'C2', name: 'Sample Builders LLC', phone: '9015550177', type: 'GC', updatedAt: now };
const C3 = { id: 'C3', name: 'Office Added Sample', phone: '9015550133', type: 'Homeowner', updatedAt: new Date(Date.now() + 1000).toISOString() };
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', phone: '9015550143', active: true }]);
  H.cset('customers', [C1, C2]);
  H.cset('projects', [{ id: 'P1', po: 'PO-P1', name: 'Sample Porch', client: 'Sample Homeowner', clientPhone: '(901) 555-0100', customerId: 'C1', pm: 'Demo PM', status: 'Active', address: '135 Sample St, Memphis TN 38117', updatedAt: '2026-01-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' }]);
  H.cset('leads', []);
  H.cset('schedule', []);
  for (const k of ['projectDocs', 'cos', 'invs', 'estimates']) H.cset(k, []);
}
const until = async (fn, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 30000)) { try { v = fn(); } catch (e) { v = null; } if (v) return v; await sleep(500); } return v; };
const screen = X => X.ev(() => { let l = null; try { const f = window.__gcSetCustomersNow || window._setCustomers; f(p => { l = p; return p; }); } catch (e) {} return (Array.isArray(l) ? l : []).map(c => c && { id: c.id, phone: c.phone, name: c.name }); });
const noTwice = list => { const ids = list.map(c => c && c.id), ph = list.map(c => c && digits(c.phone)).filter(Boolean); return new Set(ids).size === ids.length && new Set(ph).size === ph.length; };
const OPEN = [];
/* patch APPTINFO: "✅ Before you book" on a new appointment for a lead / a new customer — fill what it still asks for (customer type, first +
   last name, mobile or e-mail, street / city / ZIP, type of work); the new-customer boxes are written from it. Returns false when it is not there. */
const aiFill = async (page, sc, v = {}) => {
  const P = sc + ' .gcai'; if (!(await page.locator(P).count())) return false;
  const D = Object.assign({ kind: 'homeowner', first: 'Demo', last: 'Person', phone: '(901) 555-0199', street: '1 Demo St', city: 'Memphis', zip: '38133', trade: 'Roofing' }, v);
  if (!(await page.locator(P + ' [data-gcai-kind][aria-pressed="true"]').count())) { await page.locator(P + ' [data-gcai-kind="' + D.kind + '"]').click(); await page.waitForTimeout(150); }
  for (const f of ['first', 'last', 'company', 'phone', 'email', 'street', 'city', 'zip']) { const L = page.locator(P + ' [data-gcai-f="' + f + '"]'); if (D[f] && await L.count() && (v[f] !== undefined || !(await L.inputValue()))) await L.fill(D[f]); }
  const T = page.locator(P + ' [data-gcai-f="trade"]'); if (await T.count() && !(await T.inputValue())) await T.selectOption(D.trade);
  await page.waitForTimeout(300); return true;
};
try {
  world();
  console.log('1. GrayCo Field: the cloud\'s customer list held while she types, let go by her Save');
  const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
  const F = await H.computer('PM', { build, mobile: true, init: IPHONE }); OPEN.push(F);
  await H.signIn(F, PM, 9000);
  await H.waitFor(F, () => !!document.querySelector('#_gcJobPick .gc-pmf') && typeof window._gcCrossBrowserPull === 'function', null, 60000);
  await sleep(8000);   /* the start-up jobs settle */
  /* the tombstone guard's wrap, as it lands when it comes after the hold (forced: it is a matter of start-up timing) */
  await F.ev(() => { const orig = window._setCustomers; const t = function(a){ try { if (typeof a === 'function') a(((window._crm || {}).customers) || []); } catch (e) {} return orig.apply(this, arguments); }; t.__gcTombWrapped = true; window._setCustomers = t; });
  const live = await F.ev(async () => { window._setCustomers(p => { if (!Array.isArray(p)) return p; const c = p.slice(); c.__ctProbe = 1; return c; }); await new Promise(r => setTimeout(r, 400)); let cur = null; window.__gcSetCustomersNow(p => { cur = p; return p; }); await new Promise(r => setTimeout(r, 200)); return !!(cur && cur.__ctProbe === 1); });
  ok(live, 'window._setCustomers reaches the screen after another guard wrapped it (no loop that drops the call)');
  const page = F.page(), SH = '.gc-pmf-sheet[data-pmf-sheet="form"] ';
  await F.ev(() => document.querySelectorAll('.gc-ra-sheet,.gc-pmf-sheet').forEach(o => o.remove()));
  await page.locator('#_gcJobPick .gc-pmf-q [data-pmf-a="appt"]').tap();
  await H.waitFor(F, () => !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="with"]'), null, 15000);
  await page.selectOption(SH + '[data-f="with"]', 'new'); await sleep(300);
  if (!(await aiFill(page, SH, { first: 'Field', last: 'Sample Customer', phone: '(901) 555-0188', email: 'field.sample@example.com', street: '88 Sample Way', city: 'Memphis' }))) {
  await page.locator(SH + '[data-f="cname"]').tap();   /* she is in the form */
  await page.fill(SH + '[data-f="cname"]', 'Field Sample Customer');
  await page.fill(SH + '[data-f="cphone"]', '(901) 555-0188');
  await page.fill(SH + '[data-f="cemail"]', 'field.sample@example.com');
  await page.fill(SH + '[data-f="caddr"]', '88 Sample Way, Memphis TN'); }
  await page.fill(SH + '[data-f="date"]', ymd(2));
  await page.fill(SH + '[data-f="time"]', '10:30');
  await page.locator(SH + ((await page.locator(SH + '.gcai').count()) ? '.gcai [data-gcai-f="street"]' : '[data-f="caddr"]')).tap();
  await sleep(3500);   /* past the 3 s after her last tap on a button */
  /* the office adds a customer; the phone's pull brings the cloud's list in while she is still typing */
  H.cset('customers', [C1, C2, C3]);
  const held = await F.ev(async () => { try { window.__GC_MANUAL_SAVE__ = false; } catch (e) {} const allowed = typeof window._gcRedrawAllowed === 'function' ? window._gcRedrawAllowed() : null; await window._gcCrossBrowserPull(); return { allowed }; });
  await sleep(600);
  const s0 = await screen(F);
  ok(held.allowed === false && !s0.some(c => c && c.id === 'C3'), 'set-up: the pulled customer list is held while she types (not on the screen yet)', { held, s0 });
  await page.locator(SH + '[data-pmf-a="save"]').tap();
  const nl = await until(() => (H.cget('leads') || []).find(l => l && digits(l.phone) === '9015550188'));
  ok(!!nl && !!nl.customerId, 'Save: the lead is in the cloud, naming its customer', nl && { id: nl.id, customerId: nl.customerId });
  await sleep(3500);
  const s1 = await screen(F);
  ok(nl && s1.some(c => c && c.id === nl.customerId) && s1.some(c => c && c.id === 'C3') && ['C1', 'C2'].every(id => s1.some(c => c && c.id === id)), 'the phone\'s list keeps the new customer AND the office\'s (the held list merged, not drawn over the save)', s1);
  const nc = await until(() => { const L = H.cget('customers') || []; return nl && L.some(c => c && c.id === nl.customerId) && L.some(c => c && c.id === 'C3') ? L : null; }, 40000);
  const cl = H.cget('customers') || [];
  ok(!!nc && cl.filter(c => c && digits(c.phone) === '9015550188').length === 1 && ['C1', 'C2', 'C3'].every(id => cl.some(c => c && c.id === id)), 'the cloud: the new customer once, every other customer kept', cl.map(c => c && c.id));
  ok(noTwice(cl) && noTwice(s1), 'nobody twice (by id, by phone)', { cl: cl.map(c => c && [c.id, digits(c.phone)]) });
  ok(F.errs.length === 0 && F.dialogs.length === 0, 'no page errors, no dialogs (phone)', { errs: F.errs.slice(0, 3), dialogs: F.dialogs });
  await F.close(); OPEN.length = 0;

  console.log('2. the desk: a lead naming a customer that is still on its way — no second customer');
  world();
  const A = await H.computer('ADMIN', { build, viewport: { width: 1280, height: 900 } }); OPEN.push(A);
  await H.signIn(A, ADM, 9000);
  await H.waitFor(A, () => typeof window._gcCustAllState === 'function' && typeof window._gcCrossBrowserPull === 'function' && (window._crm && window._crm.projects || []).length >= 1, null, 60000);
  await sleep(8000);
  const at = new Date().toISOString();
  const CF = { id: 'CFLD_sample1', name: 'Phone Made Sample', phone: '(901) 555-0199', email: 'phone.made@example.com', address: '99 Sample Rd, Memphis TN', source: 'GrayCo Field', createdBy: 'Demo PM', createdAt: at, updatedAt: at, leadId: 'LFLD_sample1' };
  H.cset('leads', [{ id: 'LFLD_sample1', name: 'Phone Made Sample', client: 'Phone Made Sample', contactName: 'Phone Made Sample', phone: '(901) 555-0199', email: 'phone.made@example.com', address: '99 Sample Rd, Memphis TN', source: 'GrayCo Field', stage: 'Site Visit', status: 'new', pm: 'Demo PM', createdAt: at, updatedAt: at, customerId: 'CFLD_sample1' }]);
  await A.ev(() => window._gcCrossBrowserPull());
  await H.waitFor(A, () => ((window._crm && window._crm.leads) || []).some(l => l && l.id === 'LFLD_sample1'), null, 15000);
  await sleep(5000);
  const d1 = await screen(A), c1 = H.cget('customers') || [];
  ok(!d1.concat(c1).some(c => c && digits(c.phone) === '9015550199'), 'the lead came first: no customer made from its phone (it waits for its own)', { screen: d1.map(c => c && c.id), cloud: c1.map(c => c && c.id), st: await A.ev(() => window._gcCustAllState()) });
  H.cset('customers', (H.cget('customers') || []).concat([CF]));
  await A.ev(() => window._gcCrossBrowserPull());
  await sleep(6000);
  const d2 = await screen(A), c2 = H.cget('customers') || [];
  ok(d2.filter(c => c && digits(c.phone) === '9015550199').length === 1 && d2.some(c => c && c.id === 'CFLD_sample1') && c2.filter(c => c && digits(c.phone) === '9015550199').length <= 1, 'the customer came in: on the list once (its own record)', { screen: d2.map(c => c && c.id), cloud: c2.map(c => c && c.id) });
  ok(noTwice(d2) && noTwice(c2), 'nobody twice (by id, by phone)');
  ok(A.errs.length === 0 && A.dialogs.length === 0, 'no page errors, no dialogs (desk)', { errs: A.errs.slice(0, 3), dialogs: A.dialogs });
} catch (e) { fail++; console.log('  ✗ FAIL the test threw: ' + (e && e.stack || e)); }
for (const X of OPEN) { try { await X.close(); } catch (e) {} }
console.log((fail ? 'FAILED ' : '') + 'CUSTRACE ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
