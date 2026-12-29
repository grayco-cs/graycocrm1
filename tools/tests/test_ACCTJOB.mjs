// test_ACCTJOB.mjs <build-dir> [shot-dir] — patch ACCTJOB (owner 12/4): an apartment complex with many small repairs is ONE account job
// ("a running list of projects for them … all invoices will be separate but all the info is under 1 project, each one of the tasks can be
// invoiced separate and can be progressed separate for the portal"). Made-up people / companies / addresses only; nothing leaves this
// computer (the CRM runs on the offline harness; the portal on custportal_world's in-memory Supabase). Accounts are picked by ROLE.
//   A. node: the page carries _lib/acctjob.js, tools/acctjob_tail.js and tools/leadsrc2_tail.js word for word; the rules (which work order a
//      paper names, which account a new lead is at, a work order from a lead, an invoice only with a typed price, totals = the sum of the
//      work orders, the customer's view is customer-safe); the e-mailed PM invoice reader (_lib/subinv.js analyze, _lib/money-mail.js pmFix)
//      puts an invoice that names a work order on it, else on the account.
//   B. the office (desk): an existing job (with an invoice and a contract) made an account → nothing lost; ＋ Add work order (price blank —
//      never invented); 🧾 Invoice this refused until a price is typed, then a normal client draft invoice tagged with the work order; a
//      second work order → its own invoice; ✏️ Edit; 📅 / ▶ / ✓ progress per work order; 💵 a cost tagged to a work order (totals); ↗ Split
//      into its own job with its unpaid invoice (inline confirm, no pop-up); Edit Project keeps the work orders; a new lead at the account →
//      NOT merged by LEADSRC2, "🏢 Add as a work order" on the lead page → a work order, the lead archived (kept); a new job from an import
//      at the account → the same on the job page; an e-mailed PM invoice naming a unit → filed on that work order.
//   C. the PM in GrayCo Field (phone): the account's work orders with big buttons; ＋ Add, ▶ Start, ✓ Done in a couple of taps.
//   D. the customer portal: the account's work orders with their own status and invoice — never a price that was not invoiced, a note,
//      the crew or a cost; the invoice says which work order it is for; portal.html shows 🧰 Work orders.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const FN = path.join(BUILD, 'netlify/functions');
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (A, name) => { if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }).catch(() => {}); };
const AJ = require(path.join(FN, '_lib/acctjob.js'));

const ACCT_ADDR = '100 Annandale Pkwy, Demo City, TN 38999';
const ACCT0 = { id: 'P_ACCT', name: 'Demo Annandale Apartments', client: 'Demo Annandale Property Mgmt', clientEmail: 'manager@annandale-demo.test', clientPhone: '901-555-0400', address: ACCT_ADDR,
  type: 'Commercial', status: 'active', pm: 'Demo PM', autoPO: 'A777', contract: 1500, createdAt: ago(60), createdBy: 'Office Demo', commissionSource: 'company', leadSourceV: 2, notes: 'gate code in the office' };

/* ════ A. node ════ */
{
  const between = (a, b) => { const i = T.indexOf(a); if (i < 0) return null; const j = T.indexOf(b, i + a.length); return T.slice(i + a.length, j); };
  ok('A1 the page carries _lib/acctjob.js word for word', between('/*ACCTJOB*/ window._gcAcctJobLib = (function(){ var module = { exports: {} };\n', '\nreturn module.exports; })();') === fs.readFileSync(path.join(FN, '_lib/acctjob.js'), 'utf8'));
  ok('A2 …tools/acctjob_tail.js and tools/leadsrc2_tail.js word for word', between('<script id="gc-patch-acctjob">\n', '</script>').startsWith(fs.readFileSync(path.join(BUILD, 'tools/acctjob_tail.js'), 'utf8').trimEnd())   /* 📦 order materials was added behind it in the same script */
    && between('<script id="gc-patch-leadsrc2">\n', '</script>').startsWith(fs.readFileSync(path.join(BUILD, 'tools/leadsrc2_tail.js'), 'utf8').trimEnd()));
  ok('A3 no model names, no navy in the staff code', !/claude|gpt-|sonnet|opus|haiku/i.test(fs.readFileSync(path.join(BUILD, 'tools/acctjob_tail.js'), 'utf8') + fs.readFileSync(path.join(FN, '_lib/acctjob.js'), 'utf8'))
    && !/#0f2440|#1e3a5f|#0a1628|navy/i.test(fs.readFileSync(path.join(BUILD, 'tools/acctjob_tail.js'), 'utf8')));
  const p = Object.assign({}, ACCT0, { acctJob: true, workOrders: [
    { id: 'WO-1', title: 'Leaky kitchen faucet', unit: 'Unit 4B', status: 'done', price: 240, notes: 'tenant dog — INTERNAL', crew: 'Demo Plumbing Sub' },
    { id: 'WO-2', title: 'Broken window latch', unit: 'Apt 12', status: 'new', price: '' },
    { id: 'WO-3', title: 'Old gutter job', unit: 'Bldg C', status: 'done', price: 900, movedTo: { pid: 'P_X', name: 'Gutters (Bldg C)' }, archived: true }] });
  ok('A4 which work order a paper names: "WO-2" › the unit (Unit 4B / #4B) › its title; nothing named → none (stays on the account)',
    AJ.woFor(p, 'invoice for WO 2').id === 'WO-2' && AJ.woFor(p, 'Repairs at unit 4b').id === 'WO-1' && AJ.woFor(p, 'Bill: #4B faucet').id === 'WO-1' && AJ.woFor(p, 'replaced the broken window latch').id === 'WO-2' && AJ.woFor(p, 'pressure washing') === null && AJ.woFor(p, 'Bldg C gutters') === null);
  const L = { id: 'L9', name: 'Tenant Demo', phone: '901-555-0909', address: '100 Annandale Parkway Apt 7, Demo City TN', scope: 'Dryer vent clogged. Please fix soon', createdAt: ago(0) };
  const off = AJ.acctFor(L, [p, { id: 'P_OTHER', name: 'Other', address: '5 Elsewhere Rd', acctJob: true }]);
  ok('A5 a new lead at the account (another unit, "Parkway" vs "Pkwy") → that account (same address); a customer by name too; a stranger → none',
    off && off.p.id === 'P_ACCT' && off.how === 'address' && AJ.acctFor({ id: 'J', client: 'Demo Annandale Property Mgmt', address: '1 Other St' }, [p]).how === 'customer' && AJ.acctFor({ id: 'K', client: 'Someone Else', address: '1 Other St' }, [p]) === null);
  const fi = AJ.fromIntake(L, 'lead', ago(0), 'Office Demo');
  ok('A6 a work order from the lead: short title, the unit, what to fix, who asked, the date', fi.title === 'Dryer vent clogged' && fi.unit === 'Apt 7' && /Dryer vent clogged/.test(fi.what) && /Tenant Demo · 901-555-0909/.test(fi.requestedBy) && fi.from.id === 'L9');
  ok('A7 no price → no invoice (labor never invented); a typed price → a normal client draft invoice tagged with the work order (its line = the work order)',
    AJ.invoiceFor(p, p.workOrders[1]) === null && (function(){ const i = AJ.invoiceFor(p, p.workOrders[0], { at: '2026-12-04T10:00:00Z' }); return i.type === 'client' && i.status === 'draft' && i.pid === 'P_ACCT' && i.amt === 240 && i.woId === 'WO-1' && i.lines.length === 1 && i.lines[0].woId === 'WO-1' && /WO-1 — Leaky kitchen faucet \(Unit 4B\)/.test(i.drawType); })());
  const invs = [{ id: 'I1', type: 'client', pid: 'P_ACCT', woId: 'WO-1', amt: 240, status: 'sent' }, { id: 'I0', type: 'client', pid: 'P_ACCT', amt: 1500, status: 'paid' }, { id: 'IS', type: 'sub', pid: 'P_ACCT', woId: 'WO-1', amt: 100 }];
  const t = AJ.totals(p, invs, [{ id: 'E1', pid: 'P_ACCT', woId: 'WO-1', amt: 55 }, { id: 'E2', pid: 'P_ACCT', amt: 20 }]);
  ok('A8 status follows the invoices (invoiced → paid); totals = the sum of the work orders (the moved one left out, a sub invoice never counted)', t.byWo['WO-1'].status === 'invoiced' && t.invoiced === 240 && t.cost === 55 && t.untaggedCost === 20 && t.open === 1 && t.price === 240
    && AJ.statusOf(p, p.workOrders[0], [Object.assign({}, invs[0], { status: 'paid' })]) === 'paid' && AJ.statusOf(p, p.workOrders[2], invs) === 'moved', t);
  const cv = AJ.custView(p, invs, { I1: { id: 'I1', number: '1201', amount: 240, balance: 240, status: 'Sent' } });
  ok('A9 the customer\'s view: each work order with its own status and invoice; the moved one says so; never the price, notes, crew or a sub', cv.length === 3 && cv.find(x => x.id === 'WO-1').invoices[0].number === '1201' && cv.find(x => x.id === 'WO-3').movedTo === 'Gutters (Bldg C)'
    && !/INTERNAL|Demo Plumbing Sub|price|900/.test(JSON.stringify(cv)), cv);
  const sj = AJ.splitJob(p, p.workOrders[1], { at: '2026-12-04T10:00:00Z', by: 'Office Demo' });
  ok('A10 split → a normal job: the account\'s customer / address (+ the unit) / PM, the work order\'s notes, linked back', sj.client === ACCT0.client && /100 Annandale Pkwy.*Apt 12/.test(sj.address) && sj.pm === 'Demo PM' && sj.fromWorkOrder.woId === 'WO-2' && sj.fromWorkOrder.pid === 'P_ACCT' && sj.contract === 0 && !sj.acctJob);
  /* the e-mailed PM invoice reader */
  const SI = require(path.join(FN, '_lib/subinv.js')), MM = require(path.join(FN, '_lib/money-mail.js'));
  const data = { projects: [p, { id: 'P_RIDGE', name: 'Ridgeway Roof', client: 'Carla Ridgeway', address: '418 Demo Cove', status: 'active', pm: 'Demo PM' }], invs: [], invoices: [], subs: [], vendors: [] };
  const mail = (desc, n) => SI.analyze({ from: { email: 'pm@grayco-cs.com', name: 'Demo PM' }, subject: 'Invoice ' + n, text: 'Invoice ' + n + '\nBill to: Annandale Apartments\n' + desc + '\nTotal $240.00', date: new Date().toISOString() }, [],
    { data, read: { vendor: 'GrayCo Construction Services', customer: 'Annandale Apartments', total: 240, invoiceNumber: n, lines: [{ desc }], isInvoice: true, weOwe: true } });
  const m1 = await mail('Unit 4B kitchen faucet replaced', '1301'), m2 = await mail('Pressure washed the stairs', '1302');
  ok('A11 an e-mailed PM invoice to the account naming "Unit 4B" → a client invoice on the account, on that work order', m1.kind === 'client_invoice' && m1.route === 'book' && m1.job.pid === 'P_ACCT' && m1.job.wo && m1.job.wo.id === 'WO-1', { r: m1.route, j: m1.job });
  ok('A12 …one that names no work order → stays on the account (no work order)', m2.route === 'book' && m2.job.pid === 'P_ACCT' && m2.job.acct === true && m2.job.wo === null, m2.job);
  const rec = { id: 'MM-1', kind: 'sub_invoice', from: 'pm@grayco-cs.com', subject: 'Invoice', files: [], si: { v: 1, route: 'review', payee: 'sub', kind: 'sub_invoice', fromEmail: 'pm@grayco-cs.com', fromName: 'Demo PM',
    read: { vendor: 'GrayCo Construction Services', customer: 'Annandale Apartments', total: 180, invoiceNumber: '1303', lines: [{ desc: 'Apt 12 window latch' }] }, sub: { id: 'V-GC', name: 'GrayCo Construction Services', conf: 90 } } };
  MM.pmFix(rec, data);
  ok('A13 a kept PM invoice re-checked (GCINVFIX) on the account → the work order it names (Apt 12)', rec.si.route === 'book' && rec.si.job.pid === 'P_ACCT' && rec.si.job.wo && rec.si.job.wo.id === 'WO-2', rec.si.job);
}

/* ════ B. the office (desk) ════ */
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office'), PMAIL = Object.keys(H.ACCOUNTS).find(e => /^pm@/.test(e) || H.ACCOUNTS[e].name === 'Demo PM');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Admin', active: true },
  { id: 'u5', name: 'Demo PM', email: PMAIL, role: 'Project Manager', active: true }]);
H.cset('projects', [ACCT0,
  { id: 'P_RIDGE', name: 'Ridgeway Roof', client: 'Carla Ridgeway', address: '418 Demo Cove, Demo City, TN', type: 'Residential Reno', status: 'active', pm: 'Demo PM', autoPO: 'R505', createdAt: ago(30), createdBy: 'Office Demo', commissionSource: 'company', leadSourceV: 2 }]);
H.cset('invs', [{ id: 'INV_OLD', pid: 'P_ACCT', type: 'client', invNum: '1100', client: ACCT0.client, amt: 1500, date: ago(20).slice(0, 10), status: 'sent', sentDate: ago(20).slice(0, 10), desc: 'Clubhouse paint' }]);
H.cset('expenses', [{ id: 'EXP1', pid: 'P_ACCT', vendor: 'Demo Supply Co', amt: 42.5, date: ago(1).slice(0, 10), desc: 'faucet cartridge', category: 'Materials', status: 'approved', approved: true }]);
H.cset('leads', []); H.cset('projectDocs', []); H.cset('schedule', []);

const A = await H.computer('office', { build: BUILD });
ok('B0 signed in as the office', await H.signIn(A, OFFICE, 25000));
for (let i = 0; i < 2; i++) { await H.waitFor(A, () => !!(window._gcAcctJob && window._gcLeadSrc2 && window._navToJob && window._crm && (window._crm.projects || []).length >= 2 && window._gcAcctJob.me().name === 'Office Demo'), null, 40000); await H.sleep(3000); }
const job = (id) => A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || null)), id);
const cloudJob = id => (H.cget('projects') || []).find(p => p.id === id);
const cloudInv = () => (H.cget('invoices') || []).concat(H.cget('invs') || []);
const box = () => A.ev(() => { const b = document.querySelector('main .gcacct:not([data-field])'); return b ? { t: b.innerText, pid: b.getAttribute('data-acct-pid') } : null; });
const click = (sel) => A.ev(sel => { const e = document.querySelector(sel); if (!e) return false; e.click(); return true; }, sel);
await A.ev(id => window._navToJob(id), 'P_ACCT');
let bx = await H.waitFor(A, () => { const b = document.querySelector('main .gcacct:not([data-field])'); return b && /Make this an account/.test(b.innerText) ? b.innerText : null; }, null, 20000);
ok('B1 the job page offers "🏢 Make this an account — running list of small jobs" (the office)', !!bx, await box());
await click('main .gcacct [data-acct-a="make"]'); await sleep(900);
bx = await H.waitFor(A, () => { const b = document.querySelector('main .gcacct:not([data-field])'); return b && /Account — running list of small jobs/.test(b.innerText) && b.querySelector('[data-acct-a="new"]') ? b.innerText : null; }, null, 10000);
const j1 = await (async () => { for (let i = 0; i < 60; i++) { const c = cloudJob('P_ACCT'); if (c && c.acctJob) return c; await sleep(500); } return cloudJob('P_ACCT'); })();
ok('B2 made an account: saved to the cloud; the existing job keeps everything (contract, notes, PO, its invoice)', !!bx && j1 && j1.acctJob === true && j1.acctBy === 'Office Demo' && j1.contract === 1500 && j1.notes === 'gate code in the office' && j1.autoPO === 'A777' && cloudInv().some(i => i.id === 'INV_OLD' && i.pid === 'P_ACCT'), j1 && { a: j1.acctJob, by: j1.acctBy });
/* ＋ Add work order (the inline form) */
await click('main .gcacct [data-acct-a="new"]'); await sleep(300);
await A.ev(() => { const f = document.querySelector('main .gcacct [data-acct-form="new"]'); const set = (k, v) => { const e = f.querySelector('[data-f="' + k + '"]'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  set('title', 'Leaky kitchen faucet'); set('unit', 'Unit 4B'); set('what', 'Drips under the sink'); set('requestedBy', 'Tenant Demo · 901-555-0909'); set('crew', 'Demo Plumbing Sub'); set('notes', 'INTERNAL dog in unit'); });
await click('main .gcacct [data-acct-form="new"] [data-acct-a="save"]'); await sleep(800);
let j = await job('P_ACCT'), w1 = (j.workOrders || [])[0];
ok('B3 ＋ Add work order → WO-1: title, unit, what, who asked, today, the job\'s PM, status New; the price stays BLANK (never invented)', w1 && w1.id === 'WO-1' && w1.title === 'Leaky kitchen faucet' && w1.unit === 'Unit 4B' && w1.requestedBy === 'Tenant Demo · 901-555-0909' && w1.pm === 'Demo PM' && w1.status === 'new' && w1.price === '' && w1.createdBy === 'Office Demo', w1);
bx = (await box()).t;
ok('B4 its row: "WO-1 · Leaky kitchen faucet", New, "Price: not entered yet"', /WO-1 · Leaky kitchen faucet/.test(bx) && /New/.test(bx) && /Price: not entered yet/.test(bx), bx.slice(0, 500));
await click('main .gcacct [data-acct-a="invoice"][data-wo="WO-1"]'); await sleep(500);
let msg = await A.ev(() => (document.querySelector('main .gcacct [data-acct-msg="WO-1"]') || {}).textContent || '');
ok('B5 🧾 Invoice this with no price → refused inline ("Type its price first — the CRM never guesses labor"), no invoice made', /Type its price first/.test(msg) && !(await A.ev(() => (window._crm.invoices || []).some(i => i.woId))), msg);
/* ✏️ Edit: the price */
await click('main .gcacct [data-acct-a="edit"][data-wo="WO-1"]'); await sleep(300);
await A.ev(() => { const e = document.querySelector('main .gcacct [data-acct-form="WO-1"] [data-f="price"]'); e.value = '240'; });
await click('main .gcacct [data-acct-form="WO-1"] [data-acct-a="save"]'); await sleep(700);
j = await job('P_ACCT');
ok('B6 ✏️ Edit → price $240 saved (everything else kept)', j.workOrders[0].price === 240 && j.workOrders[0].unit === 'Unit 4B' && j.workOrders[0].log.length >= 2, j.workOrders[0]);
await click('main .gcacct [data-acct-a="invoice"][data-wo="WO-1"]'); await sleep(1200);
let inv1 = await A.ev(() => JSON.parse(JSON.stringify((window._crm.invoices || []).find(i => i.woId === 'WO-1') || null)));
ok('B7 🧾 Invoice this → a normal client DRAFT invoice on the account job (PO, client), tagged WO-1, its line = the work order; nothing sent', inv1 && inv1.type === 'client' && inv1.pid === 'P_ACCT' && inv1.status === 'draft' && inv1.amt === 240 && inv1.po === 'A777' && inv1.woTitle === 'Leaky kitchen faucet' && inv1.lines[0].woId === 'WO-1' && /Work order WO-1/.test(inv1.drawType), inv1);
msg = await A.ev(() => (document.querySelector('main .gcacct [data-acct-msg="WO-1"]') || {}).textContent || '');
ok('B8 …it says so inline (a draft, nothing sent) and the row reads Invoiced', /Draft invoice \$240\.00.*nothing was sent/.test(msg) && /Invoiced/.test((await box()).t), msg);
/* WO-2 and WO-3 (API, the same code the buttons use) */
const r2 = await A.ev(() => window._gcAcctJob.add('P_ACCT', { title: 'Broken window latch', unit: 'Apt 12', what: 'latch snapped', price: '180' }));
const r3 = await A.ev(() => window._gcAcctJob.add('P_ACCT', { title: 'Hallway light out', unit: 'Bldg A' }));
const r4 = await A.ev(() => window._gcAcctJob.add('P_ACCT', { title: 'Replace all stair treads', unit: 'Bldg C', price: '650' }));
await sleep(500);
const i2 = await A.ev(() => window._gcAcctJob.invoice('P_ACCT', 'WO-2'));
await sleep(800);
const invsNow = await A.ev(() => (window._crm.invoices || []).filter(i => i.pid === 'P_ACCT' && i.woId).map(i => i.woId + ':' + i.amt));
ok('B9 each work order invoices separately (two invoices: WO-1 $240, WO-2 $180) — the old invoice untouched', r2.id === 'WO-2' && r3.id === 'WO-3' && i2.ok && invsNow.sort().join() === 'WO-1:240,WO-2:180' && (await A.ev(() => (window._crm.invoices || []).find(i => i.id === 'INV_OLD').amt)) === 1500, invsNow);
const again = await A.ev(() => window._gcAcctJob.invoice('P_ACCT', 'WO-2'));
ok('B10 a second "Invoice this" while one is open → refused (never twice)', !again.ok && /already has an open invoice/.test(again.error), again);
/* progress per work order: 📅 → ▶ → ✓ */
for (const st of ['scheduled', 'in_progress', 'done']) { await H.waitFor(A, st => !!document.querySelector('main .gcacct [data-acct-a="step"][data-wo="WO-3"][data-st="' + st + '"]'), st, 8000); await click('main .gcacct [data-acct-a="step"][data-wo="WO-3"]'); await sleep(600); }
j = await job('P_ACCT'); const w3 = j.workOrders.find(w => w.id === 'WO-3');
ok('B11 📅 Scheduled → ▶ Start → ✓ Done on WO-3 only (one tap each; done date stamped; the others unchanged)', w3.status === 'done' && !!w3.doneAt && j.workOrders.find(w => w.id === 'WO-1').status === 'done' && j.workOrders.find(w => w.id === 'WO-2').status === 'done', j.workOrders.map(w => w.id + ':' + w.status));
/* 💵 a cost on WO-1 */
const tc = await A.ev(() => window._gcAcctJob.tagCost('EXP1', 'P_ACCT', 'WO-1')); await sleep(600);
const tot = await A.ev(() => window._gcAcctJob.totals('P_ACCT'));
ok('B12 💵 a bill tagged to WO-1 → its cost; the account totals = the sum of its work orders', tc.ok && tot.byWo['WO-1'].cost === 42.5 && tot.cost === 42.5 && tot.invoiced === 420 && tot.price === 1070, tot);
/* ↗ Split WO-4 (an unpaid invoice) — inline confirm, the invoice moves only when ticked */
await A.ev(() => window._gcAcctJob.invoice('P_ACCT', 'WO-4')); await sleep(800);
await click('main .gcacct [data-acct-a="splitask"][data-wo="WO-4"]'); await sleep(400);
const conf = await A.ev(() => { const c = document.querySelector('main .gcacct [data-acct-conf="WO-4"]'); return c ? { t: c.innerText, box: !!c.querySelector('[data-acct-moveinv]') } : null; });
ok('B13 ↗ Split into its own job → an inline confirm (no pop-up) with "Also move its unpaid invoice … ($650.00)"', conf && /Make “Replace all stair treads” its own job\?/.test(conf.t) && conf.box && /\$650\.00/.test(conf.t), conf);
await A.ev(() => { document.querySelector('main .gcacct [data-acct-conf="WO-4"] [data-acct-moveinv]').checked = true; });
await click('main .gcacct [data-acct-conf="WO-4"] [data-acct-a="split"]');
/* wait for the split to land (poll, not a fixed sleep) */
await H.waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P_ACCT'); const w = p && (p.workOrders || []).find(x => x.id === 'WO-4'); return !!(w && w.movedTo && (window._crm.projects || []).some(x => x.id === w.movedTo.pid)); }, null, 15000);
j = await job('P_ACCT'); const w4 = j.workOrders.find(w => w.id === 'WO-4');
const nj = w4 && w4.movedTo ? await job(w4.movedTo.pid) : null;
if (!nj) console.log('   (split: WO-4 is ' + JSON.stringify(w4).slice(0, 400) + ')');
const inv4 = await A.ev(() => JSON.parse(JSON.stringify((window._crm.invoices || []).find(i => i.woId === 'WO-4') || null)));
ok('B14 a new normal job: same customer, address (+ Bldg C), PM; linked back to WO-4; not an account', nj && nj.client === ACCT0.client && /100 Annandale Pkwy.*Bldg C/.test(nj.address) && nj.pm === 'Demo PM' && nj.fromWorkOrder.woId === 'WO-4' && nj.fromWorkOrder.pid === 'P_ACCT' && !nj.acctJob, nj);
ok('B15 WO-4 kept as "moved to job …" (archived, never deleted); its unpaid invoice moved to the new job (ticked)', w4.movedTo && w4.archived === true && j.workOrders.length === 4 && inv4.pid === nj.id && inv4.movedFrom.pid === 'P_ACCT', { w4, inv4: inv4 && inv4.pid });
ok('B15b the split job is its own job on purpose — never offered back as "Add as a work order"', (await A.ev(id => window._gcAcctJob.offerFor((window._crm.projects || []).find(p => p.id === id)), nj && nj.id)) === null);
await sleep(1500);
bx = (await box()).t;
ok('B16 the account page: open work orders only (moved one hidden until "Show all"), totals line', !/WO-4 ·/.test(bx) && /open/.test(bx) && /invoiced \$420\.00/.test(bx), bx.slice(0, 400));
/* ✏️ Edit Project's save keeps the work orders; the tick is there */
const em = await A.ev(() => { const X = window._gcEditMix; const j = (window._crm.projects || []).find(p => p.id === 'P_ACCT'); if (!X) return null; const z = Object.assign({}, j); delete z.workOrders; const out = X.save(j, z); return out ? { a: out.acctJob, n: (out.workOrders || []).length } : 'null'; });
const tg = await A.ev(() => { const el = window._gcAcctJob.editToggle({ jsx: (t, p) => ({ t, p }), jsxs: (t, p) => ({ t, p }) }, (window._crm.projects || []).find(p => p.id === 'P_ACCT'), { acctJob: true }, () => {}); return el && el.p && el.p['data-acct-edit']; });
ok('B17 ✏️ Edit Project: the "🏢 Account" tick is offered (the office); its save never drops the work orders', tg === '1' && (em === null || (em.a === true && em.n === 4)), { em, tg });
/* a new lead at the account (the office types it from a call) → not merged; offered on the lead page */
await A.ev(() => { const at = new Date().toISOString(); window._setLeads(p => [{ id: 'L_TEN', name: 'Tenant Demo', client: 'Tenant Demo', phone: '901-555-0909', address: '100 Annandale Parkway Apt 7, Demo City, TN', scope: 'Dryer vent clogged', stage: 'New Lead', source: 'phone', createdAt: at, updatedAt: at, createdBy: 'Office Demo', createdByKind: 'admin' }].concat(p || [])); });
await sleep(9000);
const lt = await A.ev(async () => { let L = null; window._setLeads(p => { L = p; return p; }); for (let i = 0; i < 40 && !L; i++) await new Promise(r => setTimeout(r, 50)); const l = (L || []).find(x => x.id === 'L_TEN'); return l ? JSON.parse(JSON.stringify(l)) : null; });
ok('B18 a new lead at the account\'s address (another unit) is NOT merged into the account by itself (LEADSRC2 leaves it)', lt && !lt.mergedInto && !lt.archived, lt && lt.mergedInto);
await A.ev(() => window._setView('leads')); await sleep(2500);
await A.ev(() => window._gcLeadsHub.open('L_TEN')); await sleep(1500);
const lo = await A.ev(() => { const b = document.querySelector('#gcl-drawer [data-acct-lead]'); return b ? b.innerText : null; });
ok('B19 the lead page: "🏢 This looks like work at the account Demo Annandale Apartments … — Add as a work order" (inline, one tap)', lo && /work at the account Demo Annandale Apartments/.test(lo) && /Add as a work order on Demo Annandale Apartments/.test(lo), lo);
await click('#gcl-drawer [data-acct-lead] [data-acct-a="intake"]'); await sleep(1500);
j = await job('P_ACCT'); const w5 = j.workOrders.find(w => w.id === 'WO-5');
const lt2 = await A.ev(async () => { let L = null; window._setLeads(p => { L = p; return p; }); for (let i = 0; i < 40 && !L; i++) await new Promise(r => setTimeout(r, 50)); const l = (L || []).find(x => x.id === 'L_TEN'); return l ? JSON.parse(JSON.stringify(l)) : null; });
ok('B20 → WO-5 "Dryer vent clogged" (Apt 7, who asked), the lead archived as "added as a work order" (kept, not deleted)', w5 && w5.title === 'Dryer vent clogged' && w5.unit === 'Apt 7' && /Tenant Demo/.test(w5.requestedBy) && w5.from.id === 'L_TEN' && lt2 && lt2.archived === true && lt2.mergedAs === 'work order' && lt2.woId === 'WO-5', { w5, l: lt2 && [lt2.archived, lt2.mergedAs] });
/* a job from an import / paste at the account → offered on its page */
await A.ev(() => { const at = new Date().toISOString(); window._setProjects(p => p.concat([{ id: 'P_ZIP', name: 'Demo Annandale – Leak', client: 'Demo Annandale Property Mgmt', address: '100 Annandale Pkwy, Bldg D', scope: 'Roof leak over unit 22', type: 'Commercial', status: 'Bidding', createdAt: at, updatedAt: at, createdBy: 'Office Demo', createdFrom: 'zip import', pm: 'Demo PM' }])); });
await sleep(1500);
await A.ev(() => window._navToJob('P_ZIP'));
const zo = await H.waitFor(A, () => { const b = document.querySelector('main .gcacct:not([data-field])'); return b && b.getAttribute('data-acct-pid') === 'P_ZIP' && b.querySelector('[data-acct-a="intake"]') ? b.innerText : null; }, null, 20000);
ok('B21 a new job (ZIP / paste intake) at the account → its page offers "🏢 Add as a work order on Demo Annandale Apartments"', !!zo && /same address/.test(zo), zo || await box());
await click('main .gcacct [data-acct-a="intake"]'); await sleep(1500);
const zj = await job('P_ZIP'); j = await job('P_ACCT');
ok('B22 → WO-6 on the account; the job archived "added as a work order" (kept)', zj.archived === true && zj.mergedAs === 'work order' && zj.mergedInto === 'P_ACCT' && j.workOrders.some(w => w.id === 'WO-6' && w.title === 'Roof leak over unit 22'), { a: zj.archived, s: zj.status, ws: j.workOrders.map(w => w.id) });
/* an e-mailed PM invoice (the server's read) booked by the page → the work order it names */
const SI = require(path.join(FN, '_lib/subinv.js'));
const data = { projects: await A.ev(() => JSON.parse(JSON.stringify(window._crm.projects))), invs: [], invoices: [], subs: [], vendors: [] };
const si = await SI.analyze({ from: { email: 'pm@grayco-cs.com', name: 'Demo PM' }, subject: 'Invoice 1401', text: 'Invoice 1401\nAnnandale Apartments\nApt 7 dryer vent cleaned\nTotal $95.00', date: new Date().toISOString() }, [],
  { data, read: { vendor: 'GrayCo Construction Services', customer: 'Annandale Apartments', total: 95, invoiceNumber: '1401', lines: [{ desc: 'Apt 7 dryer vent cleaned' }], isInvoice: true, weOwe: true } });
const mrec = { id: 'MM-00000000000000d1', kind: 'client_invoice', at: new Date().toISOString(), from: 'pm@grayco-cs.com', fromName: 'Demo PM', via: 'invoices@', subject: 'Invoice 1401', files: [{ name: 'Invoice 1401.pdf', ref: 'sb:crm-files/' + 'f'.repeat(64) + '.pdf', type: 'application/pdf' }], si };
const bk = await A.ev(rec => { const P = window._gcMoney.state(); P.list = P.list.concat([rec]); const r = window._gcMoney.bookOne(rec, 'test'); return r ? JSON.parse(JSON.stringify(r)) : null; }, mrec);
await sleep(1200);
j = await job('P_ACCT');
ok('B23 an e-mailed PM invoice to the account naming "Apt 7" → filed as a client invoice on the account, on WO-5 (the work order shows it)', si.job.wo && si.job.wo.id === 'WO-5' && bk && bk.pid === 'P_ACCT' && bk.type === 'client' && bk.woId === 'WO-5' && (j.workOrders.find(w => w.id === 'WO-5').invoiceIds || []).includes(bk.id), { wo: si.job.wo, route: si.route, why: si.why, bk });
for (let i = 0; i < 60 && cloudInv().filter(i => i.woId).length < 3; i++) await sleep(500);
const cinv = cloudInv().filter(i => i.woId);
ok('B24 the work-order invoices are in the cloud\'s invoice list like any other (A/R, payments, QuickBooks read the same list)', ['WO-1', 'WO-2', 'WO-5'].every(k => cinv.some(i => i.woId === k && i.pid === 'P_ACCT' && i.type === 'client')), cinv.map(i => i.woId + ':' + i.pid));
await A.ev(() => { document.querySelectorAll('#gcl-drawer,.gcl-drawer-ov').forEach(x => x.remove()); window._setView('projects'); }); await sleep(800);
await A.ev(() => window._navToJob('P_ACCT')); await sleep(3000);
await A.ev(() => { const b = document.querySelector('main .gcacct'); if (b) b.scrollIntoView({ block: 'start' }); }); await sleep(400); await shot(A, 'acctjob_b_desk');
ok('B25 no page errors, no pop-ups (office)', !A.errs.length && !A.dialogs.length, { e: A.errs.slice(0, 3), d: A.dialogs });
await A.close();

/* ════ C. the PM in GrayCo Field (phone) ════ */
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
const C = await H.computer('pm', { build: BUILD, mobile: true, init: IPHONE });
ok('C0 signed in as the PM (phone)', await H.signIn(C, PMAIL, 25000));
await H.waitFor(C, () => !!(window._gcAcctJob && window._gcJobDashboard && window._crm && (window._crm.projects || []).length >= 3), null, 45000); await H.sleep(3000);
await C.ev(() => { document.querySelectorAll('#_gcJobPick,._gcSheetOv,.gc-ra-sheet,.gcfp-sheet,#_gcJobDash').forEach(o => o.remove()); window._gcJobDashboard('P_ACCT'); });
const fb = await H.waitFor(C, () => { const b = document.querySelector('#_gcJobDash .gcacct[data-field]'); return b && b.querySelector('[data-acct-a="new"]') ? { t: b.innerText, h: Math.round(b.querySelector('[data-acct-a="new"]').getBoundingClientRect().height) } : null; }, null, 20000);
ok('C1 the Field job page: 🏢 the account\'s work orders with big buttons (＋ Add ≥ 48 px tall)', fb && /Account — running list/.test(fb.t) && /WO-5 · Dryer vent clogged/.test(fb.t) && fb.h >= 48, fb);
const ctap = async sel => { const L = C.page().locator(sel).first(); await L.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await L.click({ timeout: 3000 }).catch(() => L.evaluate(e => e.click()).catch(() => {})); await sleep(700); };   /* a real tap: the phone's field guard sends only what a person changed */
await ctap('#_gcJobDash .gcacct [data-acct-a="new"]');
await C.ev(() => { const f = document.querySelector('#_gcJobDash .gcacct [data-acct-form="new"]'); f.querySelector('[data-f="title"]').value = 'Toilet runs'; f.querySelector('[data-f="unit"]').value = 'Unit 9C'; });
await ctap('#_gcJobDash .gcacct [data-acct-form="new"] [data-acct-a="save"]');
await ctap('#_gcJobDash .gcacct [data-acct-a="step"][data-wo="WO-7"]');   /* 📅 */
await ctap('#_gcJobDash .gcacct [data-acct-a="step"][data-wo="WO-7"]');   /* ▶ */
const midSt = await C.ev(() => (window._crm.projects.find(p => p.id === 'P_ACCT').workOrders.find(w => w.id === 'WO-7') || {}).status);
await ctap('#_gcJobDash .gcacct [data-acct-a="step"][data-wo="WO-7"]');   /* ✓ */
const w7 = await C.ev(() => JSON.parse(JSON.stringify(window._crm.projects.find(p => p.id === 'P_ACCT').workOrders.find(w => w.id === 'WO-7') || null)));
ok('C2 the PM on the phone: ＋ Add "Toilet runs" (Unit 9C) → ▶ Start → ✓ Done in a few taps (no price invented)', w7 && w7.title === 'Toilet runs' && w7.unit === 'Unit 9C' && midSt === 'in_progress' && w7.status === 'done' && w7.price === '' && w7.createdBy === 'Demo PM', { w7, midSt });
await C.ev(() => { const b = document.querySelector('#_gcJobDash .gcacct[data-field]'); if (b) b.scrollIntoView({ block: 'start' }); }); await sleep(400); await shot(C, 'acctjob_c_field');
for (let i = 0; i < 60 && !((cloudJob('P_ACCT') || {}).workOrders || []).some(w => w.id === 'WO-7' && w.status === 'done'); i++) await sleep(500);
ok('C2b …saved to the cloud from the phone (the desk and the portal see it)', ((cloudJob('P_ACCT') || {}).workOrders || []).some(w => w.id === 'WO-7' && w.status === 'done'));
ok('C3 no page errors, no pop-ups (PM phone)', !C.errs.length && !C.dialogs.length, { e: C.errs.slice(0, 3), d: C.dialogs });
await C.close();
await sleep(1500);

/* ════ D. the customer portal ════ */
const PW = await import(pathToFileURL(path.join(BUILD, 'tools/tests/custportal_world.mjs')).href);
PW.setAt(new Date(PW.realNow()).toISOString());
const LINK = PW.tok();
/* the CRM's cloud → the portal world; the office sent WO-1's invoice (as Invoices → Send would) */
const pj = H.cget('projects'), iv = cloudInv().map(i => i.woId === 'WO-1' || i.woId === 'WO-2' ? Object.assign({}, i, { status: i.woId === 'WO-2' ? 'paid' : 'sent', sentDate: new Date().toISOString().slice(0, 10), invNum: i.woId === 'WO-1' ? '1501' : '1502' }) : i);
PW.put('projects', pj); PW.put('invs', iv); PW.put('users', H.cget('users')); ['schedule', 'punch', 'customers', 'projectDocs', 'estimates', 'cos'].forEach(k => PW.put(k, []));
PW.put('gc_portal_gate', [{ id: '_meta', since: '2026-10-24T00:00:00Z', gf: {} }]);
PW.TABLES.gc_portal = [{ token: LINK, project_id: 'P_ACCT', revoked: false, created_at: new Date().toISOString() }];
PW.resetCaches();
const srv = await PW.startServer(); const browser = await PW.launch(); const perrs = [];
try {
  const v = (await PW.handlerCall('portal', { action: 'view' }, { 'x-portal-token': LINK })).data;
  const wos = (v && v.workOrders) || [];
  const W1 = wos.find(w => w.id === 'WO-1') || {}, W2 = wos.find(w => w.id === 'WO-2') || {}, W3 = wos.find(w => w.id === 'WO-3') || {}, W4 = wos.find(w => w.id === 'WO-4') || {};
  ok('D1 the portal: the account\'s work orders, each with its own status and invoice (WO-1 Invoiced #1501, WO-2 Paid, WO-3 Done, WO-4 moved to its own project)',
    W1.status === 'Invoiced' && W1.invoices[0].number === '1501' && (wos.find(w => w.id === 'WO-7') || {}).status === 'Done' && W2.status === 'Paid' && W3.status === 'Done' && /Moved/.test(W4.status) && !!W4.movedTo, wos.map(w => [w.id, w.status, (w.invoices || []).map(i => i.number)]));
  ok('D2 …customer-safe only: never a price not invoiced, a note, the crew, a cost or a sub', !/INTERNAL|Demo Plumbing Sub|42\.5|Demo Supply|price|crew|notes/i.test(JSON.stringify(wos)), JSON.stringify(wos).slice(0, 600));
  ok('D3 a draft invoice is not in the portal (WO-4\'s, moved with it); a sent one says which work order it is for (WO-1; the e-mailed PM invoice → WO-5)', !v.money.invoices.some(i => i.woId === 'WO-4') && v.money.invoices.some(i => i.woId === 'WO-1' && /Leaky kitchen faucet/.test(i.woTitle)) && v.money.invoices.some(i => i.woId === 'WO-5' && i.number === '1401'), v.money.invoices);
  const ctx = await PW.context(browser, 'phone'); const p = await ctx.newPage(); p.on('pageerror', e => perrs.push(String(e.message).slice(0, 200)));
  await p.goto('http://' + PW.HOST + ':' + srv.PORT + '/#t=' + LINK, { waitUntil: 'domcontentloaded' });
  const card = await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 30000) { const c = await p.evaluate(() => { const c = document.getElementById('gcWorkOrders'); return c ? c.innerText : null; }).catch(() => null); if (c) return c; await sleep(300); } return null; })();
  ok('D4 the customer\'s page shows "🧰 Small jobs" with each one\'s status and invoice', !!card && /Small jobs/.test(card) && /WO-1 · Leaky kitchen faucet/.test(card) && /Invoiced/.test(card) && /#1501/.test(card) && /Paid/.test(card), card);
  if (SHOTS) { await p.evaluate(() => { const c = document.getElementById('gcWorkOrders'); if (c) c.scrollIntoView({ block: 'start' }); }); await p.screenshot({ path: path.join(SHOTS, 'acctjob_d_portal.png') }).catch(() => {}); }
  const body = await p.evaluate(() => document.body.innerText);
  ok('D5 …nothing internal on the page', !/INTERNAL|Demo Plumbing Sub|Demo Supply/.test(body));
  await ctx.close();
} catch (e) { ok('D crashed: ' + (e && e.stack || e), false); }
ok('D6 no page errors (portal)', perrs.length === 0, perrs.slice(0, 5));
try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {}

const pass = R.filter(Boolean).length;
console.log((pass === R.length ? 'ACCTJOB OK ' : 'ACCTJOB FAILED ') + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
