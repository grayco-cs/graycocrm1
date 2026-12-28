// test_BOOKTHREE.mjs <build-dir> [shots dir] [prefix] — patch BOOKTHREE (owner 12/28, pick 4): name, phone and address book a new customer and an
// appointment, on the phone and the computer; the rest is asked at the visit; doubles are still caught (same phone, address, name).
// What a PM really does, with made-up people. Offline harness (GC_HARNESS), nothing leaves the machine. BT_ONLY=phone|computer runs one half.
import { pathToFileURL } from 'url'; import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs', build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', PRE = process.argv[4] || 'pick4_after', ONLY = process.env.BT_ONLY || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const H = await import(pathToFileURL(HARNESS).href), { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn, ACCOUNTS } = H;
const mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id), ago = h => new Date(Date.now() - h * 3600e3).toISOString(), d10 = v => String(v || '').replace(/\D/g, '').slice(-10);
const ymd = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
function world(){
  resetCloud();
  cset('users', [{ id: 'u-wesley', name: 'Owner One', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: mail('u-office'), role: 'Office', active: true }, { id: 'u-pm', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', payType: 'salary_commission', cell: '9015550111', active: true }]);
  cset('projects', [{ id: 'P1', autoPO: 'A1001', name: 'Demo Roof Job', client: 'Jamie Oldjob', clientPhone: '(901) 555-0130', address: '1 Demo St, Memphis, TN 38103', type: 'Roofing', pm: 'Demo PM', status: 'active', createdAt: ago(400), updatedAt: ago(30) }]);
  cset('schedule', []); cset('customers', [{ id: 'C-robin', name: 'Robin Repeat', phone: '(901) 555-0150', address: '70 Pine Ave, Memphis, TN 38104', type: 'Homeowner', createdAt: ago(900), updatedAt: ago(900) }]);
  cset('leads', [{ id: 'L-dana', name: 'Dana Leadson', client: 'Dana Leadson', contactName: 'Dana Leadson', phone: '(901) 555-0142', address: '9 Elm Cove, Bartlett', source: 'Referral', stage: 'New Lead', pm: 'Demo PM', pmEmail: mail('u-pm'), createdAt: ago(3), updatedAt: ago(3) }]);
}
onFn('texts', ({ query, body }) => query.open ? { ok: true, sid: body.sid, leadId: 'L-dana', name: 'Dana', mine: true, first: false, sentBy: 'Office Demo', sentAt: ago(1), sentAtLabel: 'today', to: 'Demo PM', toEmail: mail('u-pm'), note: '' } : { ok: true, items: [], pms: [], people: [], events: [] });
const until = async (f, ms) => { const t = Date.now(); let v; while (Date.now() - t < (ms || 30000)) { try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(400); } return null; };
const FS = '.gc-pmf-sheet[data-pmf-sheet="form"]', OPEN = [];
const leadsOf = n => (cget('leads') || []).filter(l => l && !l.deleted && l.client === n), custOf = n => (cget('customers') || []).filter(c => c && !c.deleted && c.name === n), jobsOf = id => (cget('projects') || []).filter(p => p && !p.deleted && (p.leadId === id || p.fromLeadId === id));
const view = A => A.ev(fs => { const o = document.querySelector(fs); if (!o) return null; const vis = e => !!e && !e.hidden && e.getClientRects().length > 0, m = o.querySelector('[data-f="cmatch"]'), b = o.querySelector('[data-pmf-a="save"]'); return { off: b && b.disabled, why: (o.querySelector('[data-gcai-why]') || {}).textContent || '', miss: [...o.querySelectorAll('.gcai-r.miss')].map(x => x.getAttribute('data-gcai-row')), match: vis(m) ? m.innerText : '', err: (o.querySelector('[data-f="err"]') || {}).textContent || '', head: (o.querySelector('.gcai-h') || {}).textContent || '', rows: [...o.querySelectorAll('.gcai [data-gcai-row]')].map(x => x.getAttribute('data-gcai-row')), wide: document.documentElement.scrollWidth <= innerWidth + 1 }; }, FS);
const shot = async (A, n) => { if (SHOTS) { await A.ev(fs => { const p = document.querySelector(fs + ' .gcai'); if (p) p.scrollIntoView({ block: 'start' }); }, FS); await sleep(400); await A.page().screenshot({ path: SHOTS + '/' + PRE + '_' + n + '.png' }).catch(() => {}); } };
async function openNew(A){ await A.ev(() => { document.querySelectorAll('.gc-ra-sheet').forEach(o => o.remove()); window._gcPmField.appt({}); }); await waitFor(A, () => !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="with"]'), null, 15000); await A.page().selectOption(FS + ' [data-f="with"]', 'new'); await sleep(500); }
async function type(A, v){ for (const f of Object.keys(v)) { await A.page().locator(FS + ' .gcai [data-gcai-f="' + f + '"]').fill(v[f], { timeout: 8000 }); await sleep(60); } }
async function when(A, d, t){ await A.page().fill(FS + ' [data-f="date"]', ymd(d)); await A.page().fill(FS + ' [data-f="time"]', t); }
const save = A => A.page().locator(FS + ' [data-pmf-a="save"]').click({ timeout: 6000 }).catch(() => {});
async function start(label, id, mobile){
  const A = await computer(label, { build, mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 } }); OPEN.push(A); A.acceptConfirm = false;
  ok(await signIn(A, mail(id), 25000), label + ': signed in'); await waitFor(A, () => !!(window._crm && (window._crm.leads || []).length && (window._crm.customers || []).length && window._gcApptInfo && window._gcPmField && (window._crm.users || []).length), null, 90000); await sleep(2500); return A;
}
async function three(A, n, first, last, phone, street, shotName){
  await openNew(A); let v = await view(A); ok(v && v.off && v.miss.join() === 'name,contact,addr', n + ': an empty form asks for the name, the phone and the address, nothing else', v);
  await type(A, { first, last, phone, street }); await when(A, 2, '10:30'); await sleep(200); v = await view(A);
  ok(v && !v.off && !v.miss.length && v.wide, n + ': name, phone and address typed: the button is on', v); await shot(A, shotName); await save(A);
  const full = [first, last].filter(Boolean).join(' '), l = await until(() => leadsOf(full)[0], 40000);
  ok(!!l && d10(l.phone) === d10(phone) && l.address === street, n + ': the lead is in the CRM with the three', l || await view(A));
  ok(!!l && !!(await until(() => (cget('schedule') || []).some(r => r.leadId === l.id && r.date === ymd(2)))), n + ': the appointment is on the schedule'); ok(custOf(full).length === 1, n + ': one customer', custOf(full).length);
  const j = l && await until(() => jobsOf(l.id)[0], 45000); ok(!!j && jobsOf(l.id).length === 1 && j.client === full, n + ': one job, as before', j && j.client); if (j) { await sleep(1500); ok(!(jobsOf(l.id)[0] || {}).type, n + ': the job does not say Commercial (or anything) nobody said', (jobsOf(l.id)[0] || {}).type); } return l;
}
try {
  if (ONLY !== 'computer') {
    world(); const P = await start('PM phone', 'u-pm', true);
    const l = await three(P, 'phone', 'Casey', 'Newperson', '901-555-0171', '88 Birch Rd', 'phone');
    ok(!!l && !l.custKind && !l.customerType && !l.isInsurance, 'phone: what nobody said stays empty (no made-up customer type)', l && [l.custKind, l.customerType]);
    /* doubles */
    await openNew(P); await type(P, { first: 'Other', last: 'Caller', phone: '(901) 555-0142', street: '5 New Rd' }); await sleep(300); let v = await view(P); ok(/lead “Dana Leadson” has this phone/.test(v.match), 'the same phone is seen while typing', v); await when(P, 3, '09:00'); await save(P); await sleep(900);
    ok(leadsOf('Other Caller').length === 0 && /no second lead/.test((await view(P) || {}).err || ''), 'the same phone: no second lead', await view(P));
    await type(P, { phone: '901-555-0172', street: '9 Elm Cove' }); await save(P); await sleep(900); ok(leadsOf('Other Caller').length === 0 && /has this address/.test((await view(P) || {}).match || ''), 'the same address: no second lead', await view(P));
    await type(P, { first: 'Dana', last: 'Leadson', phone: '901-555-0173', street: '31 Far St' }); await sleep(200); await save(P); await sleep(900); v = await view(P);
    ok(v && /has this name/.test(v.match) && /Use this one/.test(v.match) && /Different person/.test(v.match) && leadsOf('Dana Leadson').length === 1, 'the same name (other phone, other address): it asks first', v); if (SHOTS) { await P.ev(fs => { const m = document.querySelector(fs + ' [data-f="cmatch"]'); if (m) m.scrollIntoView({ block: 'center' }); }, FS); await sleep(300); await P.page().screenshot({ path: SHOTS + '/' + PRE + '_samename_phone.png' }); }
    await P.page().locator(FS + ' [data-pfl-not]').click({ timeout: 5000 }).catch(() => {}); await sleep(300); await save(P); ok(!!(await until(() => leadsOf('Dana Leadson').length === 2, 25000)), 'Different person: booked as a new customer', leadsOf('Dana Leadson').length);
    await sleep(1500); await openNew(P); await type(P, { first: 'Robin', last: 'Repeat', phone: '901-555-0174', street: '12 Moved St' }); await sleep(300); v = await view(P); ok(v && /customer “Robin Repeat” has this name/.test(v.match), 'a customer from before with this name is seen', v);
    await P.page().locator(FS + ' [data-pfl-use="c:C-robin"]').click({ timeout: 5000 }).catch(() => {}); await when(P, 4, '11:00'); await save(P); const lr = await until(() => leadsOf('Robin Repeat')[0], 30000); ok(!!lr && lr.customerId === 'C-robin' && custOf('Robin Repeat').length === 1, 'Use this one: the new lead is on that customer, no second customer', lr && [lr.customerId, custOf('Robin Repeat').length]);
    /* a company's name */
    await sleep(1500); await openNew(P); await type(P, { first: 'Sample', last: 'Builders LLC', phone: '901-555-0175', street: '40 Trade Pkwy' }); await when(P, 4, '13:00'); await save(P); const lc = await until(() => { const x = (cget('leads') || []).find(y => y && /Sample Builders/.test(y.client || '')); return x && x.custKind ? x : null; }, 30000);
    const WL = require(path.join(build, 'netlify/functions/_lib/welcome.js')); ok(!!lc && lc.custKind === 'gc' && WL.custKind(null, null, lc, {}) === 'gc', 'a company\'s name is kept as commercial, so the welcome rules read it as before', lc && [lc.custKind, lc.client]);
    /* the visit */
    await sleep(1500); const s0 = l && (cget('schedule') || []).find(r => r.leadId === l.id); await P.ev(id => { document.querySelectorAll('.gc-ra-sheet').forEach(o => o.remove()); window._gcPmField.item(id); }, s0 && s0.id);
    await sleep(1200);
    v = await view(P); ok(v && /Ask at the visit/.test(v.head) && v.rows.join() === 'kind,contact,addr,trade' && !v.off, 'the appointment opened again: "Ask at the visit" with what is still missing', v); await shot(P, 'visit_phone');
    await P.page().locator(FS + ' .gcai [data-gcai-kind="homeowner"]').click({ timeout: 5000 }).catch(() => {}); await type(P, { email: 'casey@example.com', city: 'Memphis', state: 'TN', zip: '38104' }).catch(() => {}); await P.page().locator(FS + ' .gcai [data-gcai-f="trade"]').selectOption('Remodel', { timeout: 5000 }).catch(() => {}); await save(P);
    const l2 = l && await until(() => { const x = (cget('leads') || []).find(y => y.id === l.id); return x && x.zip === '38104' ? x : null; }, 30000); ok(!!l2 && l2.custKind === 'homeowner' && l2.trade === 'Remodel' && l2.email === 'casey@example.com' && l2.client === 'Casey Newperson' && d10(l2.phone) === '9015550171', 'Save changes: it is on the lead, nothing else changed', l2 && [l2.custKind, l2.trade, l2.email, l2.zip]);
    const j2 = l && await until(() => { const x = jobsOf(l.id)[0]; return x && x.clientEmail && /38104/.test(x.address || '') ? x : null; }, 30000); ok(!!j2 && j2.custKind === 'homeowner' && jobsOf(l.id).length === 1, '…and on its job', j2 || (l && jobsOf(l.id)[0])); ok((cget('schedule') || []).filter(r => l && r.leadId === l.id).length === 1, '…and the appointment is there once');
    /* the lead window */
    await P.ev(() => { document.querySelectorAll('.gc-ra-sheet').forEach(o => o.remove()); window._gcSendPm.land('SPMBT1'); }); await waitFor(P, () => /Dana/.test((document.getElementById('gc-spm-land') || {}).innerText || ''), null, 40000); await P.page().locator('#gc-spm-land [data-spm-appt]').click(); await sleep(800);
    const w = await P.ev(() => { const b = document.querySelector('#gc-spm-land [data-spm-saveappt]'); return { off: b && b.disabled, why: (document.querySelector('#gc-spm-land [data-gcai-why]') || {}).textContent }; }); ok(w && w.off === false && /Ready to book/.test(w.why), 'the lead window: a lead with name, phone and address can be booked at once', w);
    if (SHOTS) await P.page().screenshot({ path: SHOTS + '/' + PRE + '_leadwindow_phone.png' }).catch(() => {});
    ok(!P.dialogs.length, 'phone: no pop-ups', P.dialogs); await P.close(); OPEN.length = 0;
  }
  if (ONLY !== 'phone') {
    /* a computer has no "New appointment" page: ＋ New lead on Leads, then 📅 Set appointment on the lead */
    world(); const O = await start('Admin computer', 'u-wesley', false); await O.ev(() => window._setView('leads')); ok(!!(await waitFor(O, () => { const b = document.querySelector('[data-gcl-new]'); return !!b && b.getClientRects().length > 0; }, null, 40000)), 'computer: Leads is open'); await sleep(1500); await O.ev(() => document.querySelector('[data-gcl-new]').click()); await sleep(2500);
    const typed = await O.ev(() => { const vis = e => !!e && e.getClientRects().length > 0, set = (e, v) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      const by = t => { for (const l of [...document.querySelectorAll('#root main label, #root main div, #root main span')].filter(x => vis(x) && x.children.length <= 3 && new RegExp('^\\s*' + t, 'i').test((x.innerText || '').trim()))) { const i = l.querySelector('input') || (l.nextElementSibling && l.nextElementSibling.matches('input') ? l.nextElementSibling : null) || l.parentElement.querySelector('input'); if (i && vis(i)) return i; } return null; };
      return [['NAME', 'Jordan Desk'], ['PHONE', '901-555-0181'], ['ADDRESS', '14 Maple Dr']].map(([l, v]) => { const i = by(l); if (i) set(i, v); return !!i; }); }); ok(typed.every(Boolean), 'computer: name, phone and address typed', typed); if (SHOTS) await O.page().screenshot({ path: SHOTS + '/' + PRE + '_newlead_computer.png' });
    await O.ev(() => { const b = [...document.querySelectorAll('#root main button')].find(x => x.getClientRects().length && x.innerText.trim() === 'Save'); if (b) b.click(); }); const dl = await until(() => (cget('leads') || []).find(x => x && /Jordan Desk/.test(x.name || x.client || '')), 40000); ok(!!dl && d10(dl.phone) === '9015550181' && /14 Maple/.test(dl.address || ''), 'computer: the lead is saved with only the three', dl);
    if (dl) { await O.ev(id => window._gcLeadsHub.open(id), dl.id); await waitFor(O, () => { const b = document.querySelector('#gcl-drawer [data-gc-pmappt]'); return !!b && b.getClientRects().length > 0; }, null, 15000); await O.page().locator('#gcl-drawer [data-gc-pmappt]').first().click({ timeout: 6000 }).catch(() => {}); await sleep(700); await O.page().locator('[data-pa="date"]').fill(ymd(2), { timeout: 6000 }).catch(() => {}); if (SHOTS) await O.page().screenshot({ path: SHOTS + '/' + PRE + '_computer.png' });
      await O.page().getByRole('button', { name: 'Save the appointment' }).click({ timeout: 6000 }).catch(() => {}); ok(!!(await until(() => (cget('schedule') || []).some(r => r.leadId === dl.id && r.date === ymd(2)), 30000)), 'computer: 📅 Set appointment asks nothing more: it is on the schedule', (cget('schedule') || []).slice(0, 2)); ok((cget('leads') || []).filter(x => !x.deleted && /Jordan Desk/.test(x.name || x.client || '')).length === 1, 'computer: one lead'); }
    const e = O.errs.filter(x => !/favicon|ERR_|net::|Failed to load|Failed to fetch/i.test(String(x))); ok(!e.length && !O.dialogs.length, 'computer: no errors, no pop-ups', e.slice(0, 3)); await O.close(); OPEN.length = 0;
  }
} catch (e) { ok(false, 'the run finished', String(e && e.stack || e).slice(0, 600)); } finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\nBOOKTHREE: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
