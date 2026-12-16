// test_WELCOME.mjs <build-dir> [screenshot dir] — patch WELCOME (owner 12/4), the browser side: 👤 Customer 360 → Overview shows
// "👋 Welcome sent ✓ <date>", the appointments (✓ Confirmed / ⚠ Customer replied), the "set customer type" hint with its Send button,
// 👋 Resend welcome (the office / an admin / a PM — the server's canSend), the admins' "new project" text switch. Offline harness,
// made-up people; the server answers are fakes (the real rules are in test_WELCOME_fn.mjs).
// Usage: node test_WELCOME.mjs <dir with index.html> [screenshot dir]   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, onFn, ACCOUNTS } = H;
const build = process.argv[2], SHOTS = process.argv[3] || '';
if (!build) { console.error('usage: node test_WELCOME.mjs <dir with index.html> [screenshot dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const CUSTS = [
  { id: 'C-1', name: 'Cara Newman', type: 'homeowner', phone: '9015557301', email: 'cara@example.com', created: '2027-01-05' },
  { id: 'C-unk', name: 'Uma Unknown', phone: '9015557910', email: 'uma@example.com', created: '2026-03-01' }];
function world(){
  resetCloud();
  cset('users', [
    { id: 'u-wesley', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', active: true },
    { id: 'u-office', name: 'Office Demo', email: mail('u-office'), role: 'Office', phone: '9015552004', active: true },
    { id: 'u-pm', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', title: 'Project Manager', phone: '9015552003', active: true }]);
  cset('customers', CUSTS);
  cset('projects', [{ id: 'P-1', name: 'Newman Kitchen', client: 'Cara Newman', customerId: 'C-1', status: 'estimating', pm: 'Demo PM', createdAt: ago(30) },
    { id: 'P-unk1', name: 'Unknown Shed', client: 'Uma Unknown', customerId: 'C-unk', status: 'estimating', createdAt: ago(5) }]);
  cset('schedule', []); cset('leads', []);
}
/* the fake server: ?wel=1 (status / send / setting) */
const POSTS = []; let SENT = 0, NEWPROJ = true;
onFn('texts', ({ query, body, A }) => {
  if (!query.wel) return { ok: true, items: [] };
  const role = A && A.name === 'PM' ? 'pm' : A && A.name === 'Admin' ? 'admin' : A && A.name === 'Field' ? 'field' : 'office';
  const canSend = role !== 'field', canSet = role === 'admin';
  if (body && body.op) POSTS.push({ role, body });
  if (body && body.op === 'setting') { if (!canSet) return { status: 403, body: { ok: false, error: 'Only an admin changes this setting.' } }; NEWPROJ = body.newProjText !== false; return { ok: true, settings: { newProjText: NEWPROJ } }; }
  if (body && body.op === 'send') { if (!canSend) return { status: 403, body: { ok: false, error: 'Only an admin, the office or a PM sends the welcome.' } }; SENT++; return { ok: true, sent: true, text: 'sent', email: 'sent' }; }
  if (query.cust === 'C-1') return { ok: true, custId: 'C-1', canSend, canSet, settings: { newProjText: NEWPROJ },
    welcome: { status: 'sent', at: '2027-01-05T16:00:00Z', sentAt: SENT ? new Date().toISOString() : '2027-01-05T16:00:05Z', via: SENT ? 'resent by Office Demo' : 'appointment', how: 'text + e-mail' },
    hint: null, items: [], log: [{ at: '2027-01-05T16:00:05Z', what: '👋 Welcome text + e-mail sent' }],
    appts: [{ id: 'S-1', when: 'Thu 1/7 at 2:30 PM', status: 'set', confirmedAt: '2027-01-06T15:00:00Z', reply: null }, { id: 'S-2', when: 'Fri 1/15 at 9:00 AM', status: 'set', confirmedAt: '', reply: { at: '2027-01-14T15:00:00Z', text: 'Can we move it to noon?' } }] };
  return { ok: true, custId: query.cust, canSend, canSet, settings: { newProjText: NEWPROJ }, welcome: null, hint: { pid: 'P-unk1', job: 'Unknown Shed', why: 'set customer type' }, items: [], log: [], appts: [] };
});
async function boot(who, acct){
  const A = await computer(who, { build, viewport: { width: 1280, height: 900 } });
  A.acceptConfirm = false;
  ok(await signIn(A, acct), who + ' signed in');
  await sleep(1500);
  await A.ev(c => { if (!Array.isArray(window._graycoCustomers) || !window._graycoCustomers.length) window._graycoCustomers = c; }, CUSTS);
  return A;
}
async function open360(A, id){
  await waitFor(A, () => typeof window._gcCustomer360 === 'function', null, 60000);   /* its script may still be loading on a busy machine — wait for it */
  await A.ev(id => window._gcCustomer360(id), id);
  return waitFor(A, () => { const b = document.querySelector('[data-gcwel-box]'); return b && !/Loading/.test(b.textContent) ? b.textContent : ''; }, null, 15000);
}
async function close360(A){ await A.ev(() => { document.querySelectorAll('.gcd1-pn, .gcd1-ov, [data-gcwel-box]').forEach(x => { const o = x.closest('.gcd1-ov') || x; o.remove(); }); }); }

(async () => {
  world();
  console.log('1. the office: Customer 360 → "Welcome sent ✓", the appointments, Resend welcome');
  const O = await boot('Office', mail('u-office'));
  let t = await open360(O, 'C-1');
  ok(/👋 Welcome sent ✓ 1\/5\/2027/.test(t || ''), '"👋 Welcome sent ✓ <date>" on the customer', t);
  ok(/✓ Confirmed/.test(t) && /⚠ Customer replied: “Can we move it to noon\?”/.test(t), 'the appointments: ✓ Confirmed / ⚠ Customer replied', t);
  ok(/👋 Welcome text \+ e-mail sent/.test(t), 'the log line', t);
  ok(!(await O.ev(() => !!document.querySelector('[data-gcwel-set]'))), 'the office does not see the admin setting');
  if (SHOTS) await O.page().screenshot({ path: SHOTS + '/welcome_office.png' });
  await O.ev(() => document.querySelector('[data-gcwel="welcome"]').click());
  const m = await waitFor(O, () => { const x = document.querySelector('[data-gcwel-msg]'); return x && /Welcome sent/.test(x.textContent) ? x.textContent : ''; });
  ok(SENT === 1 && /✓ Welcome sent \(text \+ e-mail\)/.test(m || '') && POSTS.some(p => p.body.op === 'send' && p.body.custId === 'C-1' && p.body.kind === 'welcome'), '👋 Resend welcome → ?wel=1 send, shown inline', { m, POSTS });
  const look = await O.ev(() => { const b = document.querySelector('[data-gcwel-box]'); const bg = getComputedStyle(b).backgroundColor; return { bg, html: b.innerHTML, btn: getComputedStyle(b.querySelector('button.g')).backgroundColor }; });
  ok(!/crm\.grayco-cs\.com/.test(look.html), 'no crm. link in the card');
  ok(!/rgb\(15, 29, 47\)|rgb\(15, 36, 64\)|rgb\(30, 58, 138\)|rgb\(23, 37, 84\)/.test(look.bg + look.btn), 'no navy in the staff card', look);
  await close360(O);
  t = await open360(O, 'C-unk');
  ok(/New-project text not sent — set customer type/.test(t || '') && await O.ev(() => !!document.querySelector('[data-gcwel="newproj"][data-pid="P-unk1"]')), 'a repeat customer with no type: the hint + 🆕 Send new-project text', t);
  await O.ev(() => document.querySelector('[data-gcwel="newproj"]').click());
  await waitFor(O, () => { const x = document.querySelector('[data-gcwel-msg]'); return x && /sent/.test(x.textContent); });
  ok(POSTS.some(p => p.body.kind === 'newproj' && p.body.pid === 'P-unk1'), 'Send new-project text → ?wel=1 send (newproj, the job)', POSTS.slice(-1));
  ok(!O.dialogs.length && !O.errs.filter(e => /gcwel|_gcWelcome/.test(e)).length, 'no pop-ups, no page errors from the card', { d: O.dialogs, e: O.errs.slice(0, 5) });
  await O.close();

  console.log('2. an admin: the "new project" text switch');
  const Ad = await boot('Admin', mail('u-wesley'));
  t = await open360(Ad, 'C-1');
  ok(await Ad.ev(() => { const c = document.querySelector('[data-gcwel-set]'); return !!c && c.checked; }), 'admins see the switch, ON by default');
  await Ad.ev(() => { const c = document.querySelector('[data-gcwel-set]'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); });
  const ms = await waitFor(Ad, () => { const x = document.querySelector('[data-gcwel-msg]'); return x && /Saved/.test(x.textContent) ? x.textContent : ''; });
  ok(!NEWPROJ && /new project” text off/.test(ms || ''), 'turned off → saved (inline)', ms);
  if (SHOTS) await Ad.page().screenshot({ path: SHOTS + '/welcome_admin.png' });
  await Ad.close();

  console.log('3. a PM sees Resend (the server says canSend)');
  const Pm = await boot('PM', mail('u-pm'));
  t = await open360(Pm, 'C-1');
  ok(await Pm.ev(() => !!document.querySelector('[data-gcwel="welcome"]')) && !(await Pm.ev(() => !!document.querySelector('[data-gcwel-set]'))), 'a PM: 👋 Resend welcome, no admin switch');
  await Pm.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
