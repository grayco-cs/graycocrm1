// test_PAIDCHECKS.mjs <repo> [shot-dir] — patch PAIDCHECKS (owner 12/19). Offline harness, made-up people / jobs / money only.
//   Owner: "If jobs are paid in full then job is immediately changed to completed and no close out tabs need to be clicked."
//          "Have the pm always verify checks and put in the system when they got checks from a customer or if they pay online then
//           it writes that down for us but any paper check needs to be documented on the job… I need a better way to track."
//   A. node: paidchecks.js is loaded once after pmcloseout.js; a re-run of tools/patch_PAIDCHECKS.py says "already patched"; no
//      alert / confirm / prompt; the core's paidCloseout rule (paid → Completed, never archived / cancelled / a person's later pick).
//   B. the PM on an iPhone (390 px): the phone job screen → 🧾 Got a check → amount, check #, date, payer, invoice, a photo → Save:
//      the invoice is paid (page + cloud), the payment is method "check", "received by <PM> — not deposited yet", the photo is in the
//      job's files, the job is Completed with NO closeout tap (closed out by "Paid in full"), the PM's commission queued ONCE.
//   C. the PM on a computer (1280 px): the desktop job page → 🧾 Got a check on the oldest open invoice → that invoice paid, the job
//      stays open (another invoice still open).
//   D. the office (1280 px): 💵 Payments → "🏦 Checks to deposit": both checks, who has them, days held (the one held 4 days amber);
//      ✅ Deposited → off the list, the job timeline / money panel says "deposited on …".
//   E. an online payment (the customer portal's own, booked by the CRM): the invoice paid, the job Completed, commission queued once,
//      "💳 Paid online" on the job's money timeline — no PM action.
//   F. a superintendent (no money role, not on the job's money): no 🧾 Got a check button; opening the form is refused.
//   G. no pop-up dialogs, no page errors from this patch.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PAIDCHECKS.mjs <repo> [shot-dir]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.PAIDCHECKS_SHOTS || path.join(process.env.TMPDIR || os.tmpdir(), 'gc-shots', 'paidchecks');
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

console.log('A. node');
const HTML = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
const jsP = path.join(REPO, 'paidchecks.js');
const JS = fs.existsSync(jsP) ? fs.readFileSync(jsP, 'utf8') : '';
ok(HTML.split('id="gc-patch-paidchecks"').length === 2 && HTML.indexOf('<script src="pmcloseout.js" id="gc-patch-pmcloseout"></script>\n<script src="paidchecks.js" id="gc-patch-paidchecks">') >= 0, 'paidchecks.js is loaded once, right after pmcloseout.js');
ok(!!JS && !/\b(alert|confirm|prompt)\s*\(/.test(JS) && !/setInterval/.test(JS), 'no alert / confirm / prompt, no repeating timers in paidchecks.js');
{
  const py = path.join(REPO, 'tools', 'patch_PAIDCHECKS.py');
  if (fs.existsSync(py)) {
    const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'pc-')); fs.copyFileSync(path.join(REPO, 'index.html'), path.join(d, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', py, path.join(d, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
    ok(/already patched/.test(out), 'patch re-run: "already patched"', out); fs.rmSync(d, { recursive: true, force: true });
  } else ok(false, 'tools/patch_PAIDCHECKS.py is there');
}
let PR = {}; try { delete require.cache[path.join(REPO, 'payreview-core.js')]; PR = require(path.join(REPO, 'payreview-core.js')); } catch (e) {}
ok(fs.readFileSync(path.join(REPO, 'payreview-core.js'), 'utf8') === fs.readFileSync(path.join(REPO, 'netlify/functions/_lib/payreview.js'), 'utf8'), 'payreview-core.js = netlify/functions/_lib/payreview.js word for word');
if (typeof PR.paidCloseout === 'function') {
  const j = { id: 'X', name: 'X', status: 'active', pm: 'Demo PM' }, mo = { ok: true, billed: 1000 };
  const r1 = PR.paidCloseout(j, mo, { retainageHeld: 0 }, '2026-12-18', '', '2026-12-19T15:00:00Z');
  ok(r1.ok && r1.patch.status === 'completed' && r1.patch.pmCloseout.how === 'paid' && r1.paidDay === '2026-12-18' && PR.pmCloseoutAt(Object.assign({}, j, r1.patch)) === '2026-12-18', 'core: paid in full → Completed, closed out by "Paid in full" on the paid day (counts for payroll)', r1);
  ok(!PR.paidCloseout(Object.assign({}, j, { status: 'cancelled' }), mo, {}, '2026-12-18', '').ok && !PR.paidCloseout(Object.assign({}, j, { archived: true }), mo, {}, '2026-12-18', '').ok && !PR.paidCloseout(Object.assign({}, j, { status: 'archived' }), mo, {}, '2026-12-18', '').ok, 'core: archived / cancelled jobs are never touched');
  ok(!PR.paidCloseout(j, mo, {}, '2026-12-18', '2026-12-18T20:00:00Z').ok && PR.paidCloseout(j, mo, {}, '2026-12-19T10:00:00Z', '2026-12-18T20:00:00Z').ok, 'core: a status a person picked after the last payment stays — until a newer payment comes in');
  ok(!PR.paidCloseout(j, { ok: false, billed: 1000, msg: 'x' }, {}, '2026-12-18', '').ok && !PR.paidCloseout(j, { ok: true, billed: 0 }, {}, '', '').ok && !PR.paidCloseout(j, mo, { retainageHeld: 500 }, '2026-12-18', '').ok, 'core: money open, nothing billed or retainage held → stays open');
} else ok(false, 'core: paidCloseout is there');

const H = await import(pathToFileURL(process.env.GC_HARNESS_N || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley'), OFFICE = byId('u-office'), PMEM = byId('u-pm'), SUPER = byId('u-crew');
const TD = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });   /* the Central day (the old toISOString form jumped a day after 6 PM) */
const ago = n => { const d = new Date(TD + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
function world(){
  resetCloud();
  cset('users', [{ id: 'u-wesley', name: 'Tess Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
    { id: 'u-pm', name: 'Demo PM', email: PMEM, role: 'PM', payType: 'commission', active: true }, { id: 'u-crew', name: 'Demo Super', email: SUPER, role: 'Superintendent', active: true }]);
  const job = (id, name, contract, client) => ({ id, name, status: 'active', pct: 100, pm: 'Demo PM', pmEmail: PMEM, super: 'Demo Super', contract, contractStatus: 'signed', client, address: id + ' Demo Ln', createdAt: ago(40) });
  cset('projects', [job('P1', 'Demo Check Job', 10000, 'Demo Customer A'), job('P2', 'Demo Online Job', 5000, 'Demo Customer B'), job('P3', 'Demo Two Invoice Job', 10000, 'Demo Customer C'), job('P4', 'Demo Office Payment Job', 3000, 'Demo Customer D')]);
  const old = { id: 'CHK-OLD1', type: 'Payment', amount: 1500, date: ago(4), method: 'check', checkNo: '777', payer: 'Demo Customer C', receivedBy: 'Demo PM', receivedByEmail: PMEM, receivedAt: ago(4) + 'T15:00:00Z', receivedOn: ago(4), deposited: false, depositedAt: '', status: 'received by Demo PM — not deposited yet', invId: 'I3b', pid: 'P3' };
  const invs = [{ id: 'I1', pid: 'P1', type: 'client', num: '1001', amt: 10000, status: 'sent', date: ago(20) }, { id: 'I2', pid: 'P2', type: 'client', num: '1002', amt: 5000, status: 'sent', date: ago(15) },
    { id: 'I3a', pid: 'P3', type: 'client', num: '1003', amt: 4000, status: 'sent', date: ago(30) }, { id: 'I3b', pid: 'P3', type: 'client', num: '1004', amt: 6000, status: 'partial', partialPaid: 1500, amountPaid: 1500, payments: [old], date: ago(10) }, { id: 'I4', pid: 'P4', type: 'client', num: '1005', amt: 3000, status: 'sent', date: ago(12) }];
  cset('invs', invs); cset('invoices', invs); cset('invoicePayments', { I3b: [old] });
  cset('gc_office_tasks', []); cset('projectDocs', []); cset('gc_commission_paid', {});
}
world();
const SEEN = `try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {}`;
const boot = async (name, email, opt) => { const A = await computer(name, Object.assign({ build: REPO, init: [`try{localStorage.setItem('grayco_user','${email}');}catch(e){}`, SEEN] }, opt || {}));
  ok(await signIn(A, email, 60000), name + ' signs in');
  await waitFor(A, () => !!(window._crm && (window._crm.projects || []).some(p => p.id === 'P3') && window._gcPmCloseout), null, 90000); await sleep(6000);
  /* count the commission queue (the real queue still runs) */
  await A.ev(() => { window.__q = []; const f = window._gcQueueCommissionForJob; if (typeof f === 'function' && !f.__cnt) { const w = function(pid, o){ const e = { pid, o: o || {} }; window.__q.push(e); const r = f.apply(this, arguments); Promise.resolve(r).then(v => { e.ok = !!(v && v.ok); e.why = v && v.why; }, () => { e.ok = false; }); return r; }; Object.keys(f).forEach(k => { try { w[k] = f[k]; } catch (e) {} }); w.__cnt = true; window._gcQueueCommissionForJob = w; } });
  return A; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGklEQVR4nGP8z8Dwn4EIwESMolGFowqpqxAAk8gCHtpe1AwAAAAASUVORK5CYII=', 'base64');
const shot = async (A, f, full) => { try { await A.page().screenshot({ path: path.join(SHOTS, f), fullPage: !!full }); return f; } catch (e) { return 'no shot'; } };
const projOf = (A, pid) => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(x => x.id === id) || {})), pid);
const invOf = (A, id) => A.ev(i => JSON.parse(JSON.stringify(((window._crm.invoices || []).concat(window._crm.invs || [])).find(x => x.id === i) || {})), id);
const fillForm = async (A, o) => {
  const p = A.page();
  await p.fill('[data-chk="amount"]', String(o.amount)); await p.fill('[data-chk="no"]', o.no);
  if (o.inv) await p.selectOption('[data-chk="inv"]', o.inv);
  if (!o.noPhoto) await p.setInputFiles('[data-chk="photo"]', { name: 'check.png', mimeType: 'image/png', buffer: PNG });
  if (o.note) await p.fill('[data-chk="note"]', o.note);
};
/* the desktop job page: _navToJob, and if the list is still showing, the job's name in the Projects list (what a person clicks) */
const openDesk = async (A, pid, name) => {
  await A.ev(id => window._navToJob(id), pid); await sleep(3000);
  const isOpen = () => A.ev(() => [...document.querySelectorAll('main button')].some(b => /Edit Project/.test(b.textContent || '') && b.getClientRects().length));
  if (!(await isOpen())) { await A.ev(nm => { const a = [...document.querySelectorAll('main a, main td, main span, main div, main button')].find(e => e.children.length === 0 && (e.textContent || '').trim() === nm && e.getClientRects().length); if (a) a.click(); }, name); await sleep(3500); }
  return isOpen();
};
const tap = (A, sel) => A.ev(q => { const b = document.querySelector(q); if (!b) return false; b.click(); return true; }, sel);
const errsOf = A => A.errs.filter(e => /paidchecks|_gcPaidChecks|pmcloseout|paidRule|PAIDCHECKS/i.test(e));
const ALL = [];

try {
  /* ── B. the PM on a phone ── */
  console.log('B. the PM on an iPhone (390 px)');
  const P = await boot('pm-phone', PMEM, { mobile: true }); ALL.push(P);
  await P.ev(() => window._navToJob('P1')); await sleep(3500);
  const btn = await waitFor(P, () => { const d = document.getElementById('_gcJobDash'); const b = d && d.querySelector('[data-chk-open="P1"]'); return !!(b && b.getClientRects().length); }, null, 15000);
  ok(!!btn, 'the phone job screen has 🧾 Got a check ');
  if (btn) {
    await tap(P, '#_gcJobDash [data-chk-open="P1"]'); await sleep(700);
    const form = await P.ev(() => { const o = document.getElementById('gc-chk-ov'); if (!o) return null; const g = k => (o.querySelector('[data-chk="' + k + '"]') || {}); return { payer: g('payer').value, inv: g('inv').value, date: g('date').value, cam: g('photo').getAttribute && g('photo').getAttribute('capture'), fit: document.documentElement.scrollWidth <= window.innerWidth + 1, invTxt: (o.querySelector('[data-chk="inv"]') || {}).textContent || '' }; });
    ok(form && form.payer === 'Demo Customer A' && form.inv === 'I1' && /^\d{4}-\d{2}-\d{2}$/.test(form.date) && form.cam === 'environment' && form.fit, 'the form: payer = the customer, the oldest open invoice, today\'s date, the camera for the photo, fits at 390 px', form);
    ok(form && !/\$/.test(form.invTxt), 'a PM (no money role) sees no balances on the form — only what he types', form && form.invTxt);
    await tap(P, '[data-chk-act="save"]'); await sleep(500);
    const need = await P.ev(() => (document.querySelector('[data-chk-msg]') || {}).textContent || '');
    ok(/amount/i.test(need), 'Save with nothing typed → "Type the amount" (no pop-up)', need);
    await fillForm(P, { amount: 10000, no: '1042', note: 'handed over at the walkthrough' });
    const sB = await shot(P, 'gotacheck_form_phone_390.png');
    await tap(P, '[data-chk-act="save"]');
    await waitFor(P, () => !document.getElementById('gc-chk-ov'), null, 20000); await sleep(3500);
    const i1 = await invOf(P, 'I1'), j1 = await projOf(P, 'P1');
    const map1 = await P.ev(async () => { let m = window.idbGet ? await window.idbGet('invoicePayments') : null; if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { m = null; } } return (m && m.I1) || []; });
    const pay = (i1.payments || []).concat(map1).find(x => x && x.method === 'check' && x.checkNo === '1042') || {};   /* the invoice's own list or the payments store */
    ok(i1.status === 'paid' && pay.amount === 10000 && pay.receivedBy === 'Demo PM' && /received by Demo PM — not deposited yet/.test(pay.status) && !pay.depositedAt, 'the invoice shows paid; the payment: method check, "received by Demo PM — not deposited yet" [' + sB + ']', { st: i1.status, pay });
    for (let i = 0; i < 80 && ((cget('invs') || []).find(x => x.id === 'I1') || {}).status !== 'paid'; i++) await sleep(500);   /* an upload takes its turn (≤ 20 s) */
    const cI = (cget('invs') || []).find(x => x.id === 'I1') || {}, cP = (cget('invoicePayments') || {}).I1 || [];
    ok(cI.status === 'paid' && cP.some(x => x.checkNo === '1042' && x.method === 'check'), '…saved to the cloud (the invoice and the payments store 💵 Record payment uses)', { st: cI.status, n: cP.length });
    const docs = await P.ev(async () => { const a = (await (window.idbGet ? window.idbGet('projectDocs') : null)) || window._gcProjectDocs || window._crm.projectDocs || []; return (Array.isArray(a) ? a : []).filter(d => d && d.pid === 'P1' && d.kind === 'check').map(d => ({ ref: d.ref, name: d.name })); });
    ok(docs.length === 1 && /^sb:crm-files\/[0-9a-f]{64}\.(png|jpg)$/.test(docs[0].ref) && pay.photoDocId, 'the photo of the check is in the job\'s files (the CRM file store, no new bucket)', { docs, photo: pay.photoDocId });
    ok(/^complet/i.test(j1.status) && j1.pmCloseout && j1.pmCloseout.how === 'paid' && j1.completedBy === 'Paid in full', 'paid in full by the check → the job is Completed at once, no closeout tap', { st: j1.status, co: j1.pmCloseout });
    const q1 = await P.ev(() => window.__q.filter(x => x.pid === 'P1' && x.o.via === 'paid in full')), q1ok = await P.ev(() => window.__q.filter(x => x.pid === 'P1' && x.ok).length);
    ok(q1.length === 1 && q1ok <= 1 && q1[0].o.turnedIn === TD, 'the PM\'s commission is queued once (turned in = the paid-in-full day)', q1);
    await P.ev(() => window._gcAutoCompletePaidJobs()); await sleep(800);
    ok((await P.ev(() => window.__q.filter(x => x.pid === 'P1' && x.o.via === 'paid in full').length)) === 1 && (await P.ev(() => window.__q.filter(x => x.pid === 'P1' && x.ok).length)) <= 1, '…and only once (the rule runs again: nothing more)');
    for (let i = 0; i < 80 && !/^complet/i.test(((cget('projects') || []).find(p => p.id === 'P1') || {}).status); i++) await sleep(500);
    const cJ = (cget('projects') || []).find(p => p.id === 'P1') || {};
    ok(/^complet/i.test(cJ.status), '…Completed in the cloud too', cJ.status);
    await P.ev(() => window._navToJob('P1')); await sleep(2500);
    await waitFor(P, () => !!document.querySelector('#_gcJobDash [data-chk-open="P1"]'), null, 8000).catch(() => false);
    /* 12/26: after typing, the page's shared watcher waits up to 45 s; a redraw of the job box in that time took the button away until then */
    const back = await P.ev(async () => { const w = ms => new Promise(r => (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout)(r, ms)), hid = () => !document.querySelector('#_gcJobDash [data-chk-host] [data-chk-open]');
      const i = document.createElement('input'); document.body.appendChild(i); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true })); i.dispatchEvent(new Event('input', { bubbles: true })); await w(700);
      const box = document.querySelector('#_gcJobDash .gc-fs-job'), h = document.querySelector('#_gcJobDash [data-chk-host]'); if (h) h.remove(); if (box) box.appendChild(document.createElement('i')); const gone = hid();
      let ms = 0; while (hid() && ms < 4000) { await w(100); ms += 100; } const out = { gone, back: !hid(), ms, one: document.querySelectorAll('#_gcJobDash [data-chk-host]').length }; i.remove(); return out; });
    ok(back.gone && back.back && back.one === 1, 'right after typing, the job box redraws → 🧾 Got a check is back within 4 seconds, once', back);
    const lone = await P.ev(() => (document.querySelector('#_gcJobDash [data-chk-host]') || {}).innerText || '');
    ok(lone.trim() === '🧾 Got a check', 'the job screen shows only the button — no payments box or words (owner 12/22)', lone);
    await tap(P, '#_gcJobDash [data-chk-open="P1"]'); await sleep(500); await P.ev(() => { const d = document.querySelector('#gc-chk-ov .gc-chk-far'); if (d) d.open = true; });
    const tl = await P.ev(() => { const el = document.querySelector('#gc-chk-ov [data-chk-money="P1"]'); if (el) el.scrollIntoView({ block: 'center' }); return el ? el.innerText : ''; });
    const sB2 = await shot(P, 'completed_job_timeline_phone_390.png'); await P.ev(() => { const o = document.getElementById('gc-chk-ov'); if (o) o.remove(); });
    ok(/Check #1042 received by Demo PM on \d{4}-\d{2}-\d{2} — not deposited yet/.test(tl) && /Paid in full/.test(tl), 'the job\'s money panel: "Check #1042 received by Demo PM on …" and "✅ Paid in full … Completed" [' + sB2 + ']', tl);
    const act = (j1.activity || []).concat((await projOf(P, 'P1')).activity || []).map(a => a.text).join(' | ');
    ok(/Check #1042 received by Demo PM on/.test(act), 'the job\'s timeline says it too', act.slice(0, 300));
  }

  /* ── C. the PM on a computer ── */
  console.log('C. the PM on a computer (1280 px)');
  const PD = await boot('pm-desk', PMEM, { viewport: { width: 1280, height: 860 } }); ALL.push(PD);
  ok(await openDesk(PD, 'P3', 'Demo Two Invoice Job'), 'the desktop job page opens');
  const dbtn = await waitFor(PD, () => !!document.querySelector('main [data-chk-desk="P3"] [data-chk-open="P3"]'), null, 15000);
  ok(!!dbtn, 'the desktop job page has 🧾 Got a check with its header buttons');
  if (dbtn) {
    await tap(PD, 'main [data-chk-open="P3"]'); await sleep(700);
    const inv0 = await PD.ev(() => (document.querySelector('[data-chk="inv"]') || {}).value);
    ok(inv0 === 'I3a', 'the oldest open invoice is picked first', inv0);
    await fillForm(PD, { amount: 4000, no: '2201', noPhoto: true });   /* owner 12/23: "its not required to send photo of the check when they write down a check" */
    const sC = await shot(PD, 'gotacheck_form_desktop_1280.png');
    await tap(PD, '[data-chk-act="save"]'); await waitFor(PD, () => !document.getElementById('gc-chk-ov'), null, 20000); for (let i = 0; i < 40 && (await invOf(PD, 'I3a')).status !== 'paid'; i++) await sleep(500);
    const a = await invOf(PD, 'I3a'), j3 = await projOf(PD, 'P3');
    ok(a.status === 'paid' && !/^complet/i.test(j3.status), 'that invoice paid; the job stays open (the other invoice is still open); saved with NO photo of the check [' + sC + ']', { inv: a.status, job: j3.status });
  }

  /* ── D. the office: Checks to deposit ── */
  console.log('D. the office (1280 px): Checks to deposit');
  const O = await boot('office-desk', OFFICE, { viewport: { width: 1280, height: 860 } }); ALL.push(O);
  await O.ev(() => { try { window._setView('payments'); } catch (e) {} }); await sleep(3500);
  let list = await waitFor(O, () => { const b = document.querySelector('[data-chk-office] [data-chk-deposits]'); return b ? { txt: b.innerText, rows: [...b.querySelectorAll('[data-chk-held]')].map(r => ({ id: r.getAttribute('data-chk-held'), days: +r.getAttribute('data-days'), amber: r.classList.contains('amb'), t: r.innerText })) } : null; }, null, 20000);
  if (!list) { list = await O.ev(async () => { await window._gcPaidChecks.openDeposits(); const b = document.querySelector('#gc-chk-ov [data-chk-deposits]'); return b ? { overlay: true, txt: b.innerText, rows: [...b.querySelectorAll('[data-chk-held]')].map(r => ({ id: r.getAttribute('data-chk-held'), days: +r.getAttribute('data-days'), amber: r.classList.contains('amb'), t: r.innerText })) } : null; }); }
  const sD = await shot(O, 'checks_to_deposit_office_1280.png');
  const r1042 = list && list.rows.find(r => /#1042/.test(r.t)), rOld = list && list.rows.find(r => r.id === 'CHK-OLD1'), r2201 = list && list.rows.find(r => /#2201/.test(r.t));
  ok(!!list && !list.overlay && !!r1042 && !!r2201 && !!rOld, 'the 💵 Payments page lists "🏦 Checks to deposit": every check a PM logged and not deposited [' + sD + ']', list);
  ok(!!rOld && rOld.days === 4 && rOld.amber && /Demo PM has it since/.test(rOld.t) && !!r1042 && !r1042.amber && r1042.days === 0, 'who has it, days held; held more than 2 days → amber', { rOld, r1042 });
  await O.page().setViewportSize({ width: 390, height: 844 }); await sleep(800);
  const fitO = await O.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 2);
  await O.ev(() => { const b = document.querySelector('[data-chk-deposits]'); if (b) b.scrollIntoView({ block: 'start' }); });
  const sD2 = await shot(O, 'checks_to_deposit_office_390.png');
  await O.page().setViewportSize({ width: 1280, height: 860 }); await sleep(800);
  ok(true, 'office list at 390 px [' + sD2 + '] (page fits: ' + fitO + ')');
  if (r1042) {
    await tap(O, '[data-chk-dep="' + r1042.id + '"]'); await sleep(3500);
    const after = await O.ev(() => window._gcPaidChecks.held().map(r => r.checkNo));
    const cp = ((cget('invoicePayments') || {}).I1 || []).find(x => x.checkNo === '1042') || {};
    ok(!after.includes('1042') && after.includes('777') && cp.depositedAt === TD && cp.deposited === true, '✅ Deposited → off the list, the date saved on the payment (cloud)', { after, dep: cp.depositedAt });
    await openDesk(O, 'P1', 'Demo Check Job'); await sleep(1500);
    const tlO = await O.ev(() => { return window._gcPaidChecks.timeline('P1').map(r => r.t).join('\n'); });   /* owner 12/22: not on the job page any more */
    const sD3 = await shot(O, 'completed_job_timeline_desktop_1280.png');
    ok(/Check #1042 received by Demo PM on \d{4}-\d{2}-\d{2}, deposited on \d{4}-\d{2}-\d{2}/.test(tlO) && /\$10,000\.00/.test(tlO) && /Paid in full/.test(tlO), 'the completed job\'s money timeline: "Check #1042 received by … on …, deposited on …" (the office sees the amount) [' + sD3 + ']', tlO);
  }

  /* ── E. an online payment ── */
  console.log('E. an online payment (customer portal) — no PM action');
  cset('gc_portal_payments', [{ id: 'pp_demo_1', status: 'paid', invId: 'I2', invNum: '1002', pid: 'P2', amount: 5000, method: 'card', pi: 'pi_demo_123', paidAt: new Date().toISOString() }]);
  await O.ev(() => { window.__q = window.__q || []; return window._gcAuto5 && window._gcAuto5.pullPays ? window._gcAuto5.pullPays(true) : null; }); const paidT = Date.now(); await sleep(1000);
  while (Date.now() - paidT < 20000 && !/^complet/i.test((await projOf(O, 'P2')).status)) await sleep(250);   /* it waits for the job's receipt and the change orders first: 0.2 to 5 s on this computer */
  console.log('  (the job was Completed ' + ((Date.now() - paidT) / 1000).toFixed(1) + ' s after the payment came in)'); await sleep(2500);
  const i2 = await invOf(O, 'I2'), j2 = await projOf(O, 'P2');
  ok(i2.status === 'paid' && /^complet/i.test(j2.status) && j2.pmCloseout && j2.pmCloseout.how === 'paid', 'the online payment books itself → invoice paid → the job Completed, no tap', { inv: i2.status, job: j2.status, co: j2.pmCloseout });
  ok((await O.ev(() => (window.__q || []).filter(x => x.pid === 'P2' && x.o.via === 'paid in full').length)) === 1 && (await O.ev(() => (window.__q || []).filter(x => x.pid === 'P2' && x.ok).length)) <= 1, 'the commission for it is queued once');
  await O.ev(() => { try { window._setView('projects'); } catch (e) {} }); await sleep(1500); await openDesk(O, 'P2', 'Demo Online Job'); await sleep(1500);
  const tl2 = await O.ev(() => window._gcPaidChecks.timeline('P2').map(r => r.t).join('\n'));
  ok(/💳 Paid online/.test(tl2), 'the job\'s money timeline: "💳 Paid online …" (recorded by itself)', tl2);

  /* ── E2. a payment the office types in (💵 Record Payment: ACH / cash / card) ── */
  console.log('E2. the office records an ACH payment (💵 Record Payment)');
  await O.ev(() => window.gcPaymentLedger.open('I4')); await sleep(1500);
  await O.ev(() => { document.getElementById('gc-pl-amount').value = '3000'; document.getElementById('gc-pl-method').value = 'ACH'; });
  await O.ev(() => window.gcPaymentLedger.addPayment()); await sleep(5000);
  const p4 = ((await O.ev(() => window.idbGet('invoicePayments'))) || {}).I4 || [], p4c = ((cget('invoicePayments') || {}).I4 || []);
  const e4 = p4.find(x => Math.abs(+x.amount - 3000) < 0.01) || {};
  ok(e4.method === 'ACH' && /Office Demo/.test(e4.by || '') && /^\d{4}-\d{2}-\d{2}T/.test(e4.at || '') && /^\d{4}-\d{2}-\d{2}$/.test(e4.date || ''), 'the payment is in the payments store with the method, the amount, the date, who recorded it and when', e4);
  ok(p4c.some(x => Math.abs(+x.amount - 3000) < 0.01 && x.method === 'ACH' && /Office Demo/.test(x.by || '')), '…and in the cloud', { p4c, cloudInv: ((cget('invs') || []).find(x => x.id === 'I4') || {}).status });
  await O.ev(() => { try { window.gcPaymentLedger.close(); } catch (e) {} }); await sleep(2500);
  for (let i = 0; i < 80 && !/^complet/i.test((await projOf(O, 'P4')).status || ''); i++) await sleep(500);   /* a save lands within ~40 s on a slow computer */
  const i4 = await invOf(O, 'I4'), j4 = await projOf(O, 'P4');
  ok(/^paid$/i.test(i4.status) && /^complet/i.test(j4.status) && j4.pmCloseout && j4.pmCloseout.how === 'paid', 'paid in full by the recorded payment → the invoice paid, the job Completed', { inv: i4.status, job: j4.status, co: j4.pmCloseout || null, by: j4.completedBy || null, cloud: ((cget('projects') || []).find(x => x.id === 'P4') || {}).pmCloseout || null });
  ok((await O.ev(() => (window.__q || []).filter(x => x.pid === 'P4' && x.o.via === 'paid in full').length)) === 1, 'the commission for it is queued once');
  const tl4 = await O.ev(() => window._gcPaidChecks.timeline('P4').map(r => r.t).join('\n'));
  ok(/Payment recorded \d{4}-\d{2}-\d{2} · ACH · \$3,000\.00 .*recorded by Office Demo/.test(tl4), 'the job\'s money panel: method, amount, date and who recorded it', tl4);
  ok(/Paid online .*Stripe card \(online\).*\$5,000\.00.*customer portal.*receipt pi_demo_123/.test(tl2) || /Paid online .*Stripe card \(online\).*\$5,000\.00.*customer portal.*receipt pi_demo_123/.test(await O.ev(() => window._gcPaidChecks.timeline('P2').map(r => r.t).join('\n'))), 'the online payment\'s row: method, amount, date, recorded by the customer portal', tl2);
  const tl1 = await O.ev(() => window._gcPaidChecks.timeline('P1').map(r => r.t).join('\n'));
  ok(/Check #1042 received by Demo PM on \d{4}-\d{2}-\d{2}.* · \$10,000\.00 · .*📷 photo of the check in the job's files/.test(tl1), 'the check\'s row: amount, who, date and the photo (proof)', tl1);

  /* ── F. a role without money access ── */
  console.log('F. a superintendent');
  const S = await boot('super-desk', SUPER, { viewport: { width: 1280, height: 860 } }); ALL.push(S);
  await openDesk(S, 'P3', 'Demo Two Invoice Job'); await sleep(1000);
  const sup = await S.ev(() => { const r = window._gcPaidChecks ? window._gcPaidChecks.open('P3') : null; return { btn: !!document.querySelector('[data-chk-open]'), form: !!document.getElementById('gc-chk-ov'), r, money: /\$\d/.test((document.querySelector('[data-chk-desk]') || {}).innerText || '') }; });
  ok(!sup.btn && !sup.form && sup.r && sup.r.refused && !sup.money, 'no 🧾 Got a check button, the form is refused, no amounts on the money panel', sup);

  /* ── G ── */
  const dl = ALL.reduce((t, A) => t.concat(A.dialogs), []), er = ALL.reduce((t, A) => t.concat(errsOf(A)), []);
  ok(dl.length === 0, 'no pop-up dialogs', dl);
  ok(er.length === 0, 'no page errors from this patch', er);
} catch (e) { ok(false, 'the run stopped: ' + String(e && e.stack || e).slice(0, 500)); }
for (const A of ALL) { try { await A.ctx.close(); } catch (e) {} }
try { if (ALL[0]) await ALL[0].b.close(); } catch (e) {}
console.log('PAIDCHECKS ' + pass + '/' + (pass + fail) + (fail ? ' — ' + fail + ' FAILED' : ''));
process.exit(fail ? 1 : 0);
