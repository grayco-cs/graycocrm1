// test_CUSTLINK.mjs <build-dir> — patch CUSTLINK (owner 11/20): 🧾 Missing job data → "Customer linked" → Fix on a job whose client was typed loosely,
// typed "river bend": the dialog's list finds "Riverbend Restoration Services, LLC" (punctuation / case ignored, partial words), the job's
// client is offered at the top, the old navy autocomplete ("📁 Projects") never opens over the dialog, Save links the customer and the
// checklist item clears. Made-up customers and jobs, offline harness wN/harness_N.mjs.
import fs from 'fs';
import { computer, signIn, sleep, cset, cget, resetCloud } from './lib/wN/harness_N.mjs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); };
const val = v => { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) {} } return v; };
/* made-up customers + jobs (in place of the old live-data snapshot): 60 customers, one of them "Riverbend Restoration Services, LLC";
   job S998 has the client typed as "River bend Restoration" and no customer linked */
const CUST = [], PROJ = [];
for (let i = 1; i <= 60; i++) CUST.push({ id: 'CUS_CL' + i, name: 'Seed Customer ' + i + (i % 4 ? '' : ' LLC'), email: 'cust' + i + '@example.test', phone: '(555) 060-' + String(1000 + i).slice(-4), address: (500 + i) + ' Link Seed Dr, Memphis, TN 38118' });
CUST.splice(17, 0, { id: 'CUS_RIVER', name: 'Riverbend Restoration Services, LLC', email: 'nicole@riverbend-resto.test', phone: '(555) 061-0001', address: '12 Riverbend Pl, Memphis, TN 38104' });
for (let i = 1; i <= 30; i++) PROJ.push({ id: 'PRJ_CL' + i, name: 'Seed Customer ' + i + ' – Repairs', client: 'Seed Customer ' + i, customerId: 'CUS_CL' + i, status: 'Active', autoPO: 'S' + (900 + i), pm: 'Office Demo', address: (500 + i) + ' Link Seed Dr, Memphis, TN 38118' });
PROJ.push({ id: 'PRJ_S998', name: 'Fire claim- Riverside', client: 'River bend Restoration', customerId: '', status: 'Bidding', autoPO: 'S998', type: 'Insurance', pm: 'Office Demo', address: '40 Riverside Dr, Jackson, TN 38301' });
const J998 = PROJ.find(p => p.autoPO === 'S998');
const MID = CUST.find(c => /riverbend restoration/i.test(c.name));
ok('seed: S998 (client "River bend Restoration", no customerId) and the "Riverbend Restoration Services, LLC" customer', J998 && !J998.customerId && MID, { j: J998 && J998.client, c: MID && MID.name });
J998.status = 'Active';   /* the "Customer linked" item is asked from the won stage */
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true }]);
cset('customers', CUST); cset('projects', PROJ); cset('projects__manifest', { count: 0, chunked: false });
const A = await computer('office@grayco-cs.com', { build: process.argv[2] });
try {
  await signIn(A, 'office@grayco-cs.com', 15000);
  const ready = async () => { for (let i = 0; i < 120; i++) { const r = await A.ev(pid => !!(window._gcDataFull && window._crm && (window._crm.customers || []).length > 50 && (window._crm.projects || []).some(p => p.id === pid)), J998.id); if (r) return true; await sleep(500); } return false; };
  ok('CRM up with the customers and jobs', await ready());
  const need0 = await A.ev(pid => window._gcDataFull.check(pid).need.map(x => x.key), J998.id);
  ok('S998 asks for "Customer linked"', need0.includes('customer'), need0);
  await A.ev(pid => window._gcDataFull.fix(pid, 'customer'), J998.id); await sleep(800);
  const d0 = await A.ev(() => { const f = document.getElementById('gc-df-fix'), sel = f && f.querySelector('select[data-k="customerId"]'); return f && { title: f.querySelector('.gc-df-fh b').textContent, n: sel.options.length - 1, first: sel.options[1] && sel.options[1].textContent, sel: sel.value }; });
  ok('the dialog opens with every customer; the job\'s client is the top suggestion (picked)', d0 && d0.title === 'Customer linked' && d0.n >= CUST.length - 5 && /^★ Riverbend Restoration/.test(d0.first) && d0.sel === MID.id, d0);
  await A.ev(() => { const s = document.querySelector('#gc-df-fix select[data-k="customerId"]'); s.value = ''; });
  await A.page().click('#gc-df-fix input[data-cs]'); await A.page().keyboard.type('river bend', { delay: 60 }); await sleep(1200);
  const d1 = await A.ev(() => { const f = document.getElementById('gc-df-fix'), sel = f.querySelector('select[data-k="customerId"]'); const ac = [...document.querySelectorAll('._ac-list.show')].map(x => x.textContent.slice(0, 80));
    return { opts: [...sel.options].slice(1).map(o => o.textContent), sel: sel.value, n: f.querySelector('[data-cs-n]').textContent, ac, acInit: !!f.querySelector('input[data-cs]')._acList }; });
  ok('"river bend" finds Riverbend Restoration Services, LLC', d1.opts.some(t => /Riverbend Restoration Services/.test(t)), d1);
  ok('no global autocomplete dropdown over the dialog', d1.ac.length === 0 && !d1.acInit, d1.ac);
  for (const [q, n] of [['RIVERBEND', 'no space, upper case'], ['restoration river', 'words in any order'], ['nicole@riverbend', 'the e-mail']]) {
    await A.page().fill('#gc-df-fix input[data-cs]', q); await A.ev(() => document.querySelector('#gc-df-fix input[data-cs]').dispatchEvent(new Event('input', { bubbles: true }))); await sleep(300);
    const o = await A.ev(() => [...document.querySelectorAll('#gc-df-fix select[data-k="customerId"] option')].slice(1).map(o => o.textContent));
    ok('"' + q + '" (' + n + ') finds it too', o.some(t => /Riverbend Restoration Services/.test(t)), o.slice(0, 3));
  }
  await A.page().fill('#gc-df-fix input[data-cs]', 'river bend'); await A.ev(() => document.querySelector('#gc-df-fix input[data-cs]').dispatchEvent(new Event('input', { bubbles: true }))); await sleep(300);
  await A.ev(id => { const s = document.querySelector('#gc-df-fix select[data-k="customerId"]'); s.value = id; }, MID.id);
  await A.page().click('#gc-df-fix [data-df="fixsave"]'); await sleep(2500);
  const after = await A.ev(pid => { const p = window._crm.projects.find(x => x.id === pid); return { cid: p.customerId, client: p.client, need: window._gcDataFull.check(pid).need.map(x => x.key), open: !!document.getElementById('gc-df-fix') }; }, J998.id);
  ok('Save links the customer to the job and the item clears', after.cid === MID.id && !after.need.includes('customer') && !after.open && after.client === J998.client, after);
  let cloud = null; for (let i = 0; i < 30 && !cloud; i++) { const v = val(cget('projects')); const p = (v || []).find(x => x.id === J998.id); if (p && p.customerId === MID.id) cloud = p; else await sleep(500); }
  ok('and it is saved to the cloud', !!cloud);
  /* INPUT PERFORMANCE FIX: a search box gets ONE settle event after typing stops (was: an input event every 150 ms, for ever) */
  await A.ev(() => { const i = document.createElement('input'); i.id = 'cl-srch'; i.placeholder = 'Search leads…'; i.style.cssText = 'position:fixed;top:120px;left:300px;z-index:2147483001'; i.__n = 0; i.addEventListener('input', () => { i.__n++; }); document.body.appendChild(i); });
  await A.page().click('#cl-srch'); await A.page().keyboard.type('abc', { delay: 40 }); await sleep(1500);
  const ev1 = await A.ev(() => document.getElementById('cl-srch').__n); await sleep(1500);
  const ev2 = await A.ev(() => document.getElementById('cl-srch').__n);
  ok('a search box: 3 keystrokes + 1 settle event, then quiet (no 150 ms loop)', ev1 === 4 && ev2 === 4, { ev1, ev2 });
  /* the old autocomplete still works outside dialogs, now white */
  await A.ev(() => { const i = document.createElement('input'); i.id = 'cl-ac'; i.placeholder = 'Client name'; i.style.cssText = 'position:fixed;top:160px;left:300px;width:300px;z-index:2147483001'; document.body.appendChild(i); });
  await sleep(900); await A.page().click('#cl-ac'); await A.page().keyboard.type('river bend', { delay: 40 }); await sleep(800);
  const pan = await A.ev(() => { const l = document.querySelector('._ac-list.show'); if (!l) return null; const cs = getComputedStyle(l), it = l.querySelector('._ac-item'); return { bg: cs.backgroundColor, fg: it && getComputedStyle(it).color, cat: getComputedStyle(l.querySelector('._ac-cat')).backgroundColor, text: l.textContent.slice(0, 80) }; });
  ok('outside a dialog the autocomplete still opens, white with dark text', pan && pan.bg === 'rgb(255, 255, 255)' && pan.fg === 'rgb(31, 41, 55)' && /S998/.test(pan.text), pan);
  const errs = A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::/i.test(e));
  ok('no page errors', errs.length === 0, errs.slice(0, 5));
} finally { await A.b.close().catch(() => {}); }
const f = R.filter(x => !x).length; console.log((f ? 'FAILED ' : 'ALL PASS ') + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
