// test_PAYOVER.mjs [build-dir] — patch PAYOVER (owner 12/11: "sometimes we get an invoice and we pay the Friday. It says wait till 12/18
// but we can pay tomorrow. Make exceptions here.") + the 🧾 card's Sub pick + Sub ↔ Supplier. MADE-UP data only; nothing leaves the computer.
//   F. server (_lib/subinv.js, portal.js kvRead): a sub list stored in pieces (subs__manifest + chunks, an older single row), "Q&amp;A" in the
//      name and the sender's e-mail only in contacts[] → that sub at 100 %; a job with no address → "Best guess" (never booked); a shingles
//      bill billed to GrayCo → a SUPPLIER invoice with the right vendor (or "vendor unknown"); a sub's labor bill stays a sub invoice; a GrayCo
//      PO on a material order → its job; the hand-set pay date beats the rule (payDateFor / payDateOf).
//   P. the CRM (office): the 🧾 card — no sub preselected for an unknown vendor, Book refused until a sub is picked, ＋ Add <vendor> as a
//      new sub; 📅 This Friday on the card → the invoice, the ✅ Approvals card, ▥ Invoices; the check drafted on approval has that date;
//      ↺ Back to the rule; Save the job's address (+ Undo); a known sub (e-mail in contacts[]) preselected; Change type → Supplier invoice.
//   R. a Project Manager cannot set a pay date.   Z. no page errors, no alert / confirm / prompt.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const HARN = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';   /* harness_PS.mjs no longer exists; harness_N has the same API */
const SHOT = process.env.GC_SHOT || (process.env.TMPDIR || '/tmp') + '/payover/card.png';   // screenshots: the temp folder
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const clone = v => JSON.parse(JSON.stringify(v));
const SI = require(FN + '/_lib/subinv.js'), SP = require(FN + '/_lib/subpay.js');

/* ── the made-up CRM ── */
const PROJECTS = [
  { id: 'PJb', name: 'Brinkley - CDI', client: 'Demo CDI', pm: 'Demo PM', status: 'active', contract: 20000 },                                   // no address on file
  { id: 'PJk', name: 'Demo Kitchen', client: 'Pat Demo', pm: 'Demo PM', address: '12 Demo St, Memphis, TN 38117', status: 'active', autoPO: 'T601', contract: 9000 },
  { id: 'PJr', name: 'Roof House', client: 'Ria Demo', pm: 'Demo PM', address: '418 Demo Cove, Cordova, TN 38016', status: 'active', autoPO: 'R505', contract: 15000 }];
const CIRCLE = { id: 'SUBcc01', name: 'Circle C Farms, LLC', company: 'Circle C Farms, LLC', contact: 'Quinn Demo', email: 'farm@circlec-demo.test', isSub: true, trade: 'Grading' };
const QA = { id: 'SUBqa01', name: 'Q&amp;A Construction LLC', company: 'Q&amp;A Construction LLC', email: '', isSub: true, trade: 'Roofing',
  contacts: [{ name: 'Quinn Demo', email: 'QA.Demo.Billing@gmail.com', role: 'billing' }] };
const NOID = { name: 'Aardvark Demo Roofing', company: 'Aardvark Demo Roofing', isSub: true };                                                   // a sub with no id
const FILLER = Array.from({ length: 12 }, (_, i) => ({ id: 'SUBf' + i, name: 'Filler Demo Sub ' + i, email: 'f' + i + '@filler-demo.test', isSub: true }));
const SUBS = [CIRCLE, NOID].concat(FILLER.slice(0, 6), [QA], FILLER.slice(6));
const VENDORS = [{ id: 'V-rs', name: 'Demo Roofing Supply', email: 'ar@demoroofsupply.test', isSub: false, type: 'supplier' }];
const ORDERS = [{ id: 'ORD-demo1', pid: 'PJr', poRef: '1895', orderNo: 'SO-5501', supplier: 'Demo Roofing Supply', status: 'matched' }];
const TODAYC = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });   /* not approved before today: the first payroll Friday whose approval day is still ahead (the shared rule says which) */
const NOW = Date.parse('2026-12-10T16:00:00Z');   // a Thursday: the rule says the payday of Friday 2027-01-01, a bank holiday, so 2026-12-31

console.log('F. server');
/* F1: the sub list as the live one is kept — in pieces, with an older single row that does not have Q&A */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc', SUPABASE_SERVICE_ROLE_KEY: 'svc' });
const KV = { subs: { value: [CIRCLE], updated_at: '2026-11-01T00:00:00Z' }, subs__manifest: { value: { chunked: true, count: 2, total: SUBS.length }, updated_at: '2026-12-09T00:00:00Z' },
  subs__chunk0: { value: SUBS.slice(0, 7) }, subs__chunk1: { value: SUBS.slice(7) } };
global.fetch = async (url) => {
  const u = new URL(String(url)); const q = decodeURIComponent(u.searchParams.get('key') || '');
  const keys = q.startsWith('in.') ? q.slice(3).replace(/[()"]/g, '').split(',') : q.startsWith('eq.') ? [q.slice(3)] : [];
  const rows = keys.filter(k => KV[k]).map(k => ({ key: k, value: clone(KV[k].value), updated_at: KV[k].updated_at || '2026-12-09T00:00:00Z' }));
  return { ok: true, status: 200, json: async () => rows, text: async () => JSON.stringify(rows) };
};
const core = require(FN + '/portal.js')._core;
const got = await core.kvRead(['subs']);
ok(Array.isArray(got.subs) && got.subs.length === SUBS.length && got.subs.some(x => x.id === 'SUBqa01'), 'F1 the server reads the chunked sub list (manifest newer than the old single row): ' + (got.subs || []).length + ' subs', (got.subs || []).length);
const m1 = SI.matchSub(got.subs, { email: 'qa.demo.billing@gmail.com', name: 'Quinn Demo', vendor: 'Q&A Construction LLC' });
ok(m1 && m1.id === 'SUBqa01' && m1.conf === 100, 'F2 sender e-mail only in contacts[] (other case) + "Q&amp;A" on the record → Q&A Construction LLC at 100 %', m1);
const m2 = SI.matchSub(got.subs, { email: 'someone@gmail.com', name: 'Nobody', vendor: 'Q & A Construction, L.L.C.' });
ok(m2 && m2.id === 'SUBqa01' && m2.conf >= 90, 'F3 "Q & A Construction, L.L.C." = "Q&amp;A Construction LLC" by the company name', m2);
const DATA = { projects: PROJECTS, subs: got.subs, vendors: VENDORS, ccw_suppliers: [], invs: [], invoices: [], gc_deleted_projects: [], gc_orders: ORDERS, payrollSettings: { payAnchorStart: '2026-12-10' }, gc_checkrun_settings: null };
const qaText = 'Q&A Construction LLC\nInvoice 1001\nBill To: GrayCo Construction Services\nJob: 551 Floyd Brown Rd, Brinkley, AR 72021\nLabor: tear off and install shingles, 30 squares\nTotal due $4,500.00\n';
const rQA = await SI.analyze({ from: { email: 'QA.Demo.Billing@gmail.com', name: 'Quinn Demo' }, subject: 'Invoice 1001', text: qaText, date: '2026-12-10T15:00:00Z' }, [], { data: DATA, now: NOW });
ok(rQA.payee === 'sub' && rQA.sub.id === 'SUBqa01' && rQA.sub.conf === 100, 'F4 the owner\'s invoice: a sub invoice from Q&A Construction LLC (not Circle C Farms)', rQA.sub);
const g = (rQA.top || []).find(t => t.pid === 'PJb');
ok(rQA.route === 'match' && !rQA.certain && g && g.guess && /Best guess: Brinkley - CDI \(job has no address on file\)/.test(g.why), 'F5 no job has 551 Floyd Brown Rd → "Best guess: Brinkley - CDI (job has no address on file)", a suggestion only (not booked)', { route: rQA.route, top: rQA.top });
ok(rQA.payDate === '2026-12-31' && /in by Wednesday Dec 30, 2 PM: paid Thursday Dec 31/.test(rQA.payRule), 'F6 the rule date: received Thursday 12/10 → the payday of the 1st, a bank holiday, so 2026-12-31', [rQA.payDate, rQA.payRule]);
const shingles = 'INVOICE 55120\nSold To: GrayCo Construction Services\nShip To: 551 Floyd Brown Rd, Brinkley, AR 72021\nPO 1895\nItem  Qty  Unit Price\nArchitectural shingles  30 bundles\nStarter strip  2 bundles\nCoil nails  2 boxes\nTotal $1,512.40';
const readGC = { vendor: 'GrayCo Construction Services', total: 1512.4, invoiceNumber: '55120', po: '1895', jobAddress: '551 Floyd Brown Rd, Brinkley, AR 72021', lines: [{ desc: 'Architectural shingles', qty: 30, amount: 1230 }, { desc: 'Coil nails', qty: 2, amount: 98 }], isInvoice: true, weOwe: true };
const rS1 = await SI.analyze({ from: { email: 'ar@demoroofsupply.test', name: 'Accounts Receivable' }, subject: 'Invoice 55120', text: shingles, date: '2026-12-10T15:00:00Z' }, [], { data: DATA, read: clone(readGC), now: NOW });
ok(rS1.payee === 'supplier' && rS1.read.vendor === 'Demo Roofing Supply' && rS1.read.vendorRead === 'GrayCo Construction Services', 'F7 a shingles bill read with GrayCo as the vendor → a SUPPLIER invoice from Demo Roofing Supply (the sender\'s domain on the vendors list)', { payee: rS1.payee, read: rS1.read.vendor });
ok(rS1.certain && rS1.job && rS1.job.pid === 'PJr' && /material order SO-5501/.test(rS1.job.why), 'F8 PO 1895 is no job\'s PO but a material order\'s → its job (Roof House)', rS1.job);
const rS2 = await SI.analyze({ from: { email: 'billing@unknown-yard.test', name: 'Billing' }, subject: 'Invoice 9', text: shingles.replace('PO 1895\n', ''), date: '2026-12-10T15:00:00Z' }, [], { data: DATA, read: Object.assign(clone(readGC), { po: '' }), now: NOW });
ok(rS2.payee === 'supplier' && rS2.read.vendor === '' && rS2.read.vendorUnknown === true && !/gray\s*co/i.test(rS2.sub.name + rS2.read.vendor), 'F9 an unknown sender: still a supplier invoice (shingles, bundles …) and "vendor unknown" — never GrayCo', { payee: rS2.payee, v: rS2.read.vendor, why: rS2.read.supplierWhy });
const subLabor = await SI.analyze({ from: { email: 'f3@filler-demo.test', name: 'Filler 3' }, subject: 'Invoice 77', text: 'Filler Demo Sub 3\nInvoice 77\nBill To: GrayCo Construction Services\nJob: 12 Demo St, Memphis, TN 38117\nLabor: install shingles and drip edge, 18 squares\nTotal $2,100.00', date: '2026-12-10T15:00:00Z' }, [], { data: DATA, now: NOW });
ok(subLabor.payee === 'sub' && subLabor.sub.id === 'SUBf3', 'F10 a sub\'s labor invoice (shingles / squares named, a sub on the list) stays a sub invoice', { payee: subLabor.payee, sub: subLabor.sub });
const pd = SI.payDateFor('2026-12-10', { payDateOverride: '2026-12-11', payOverBy: 'Office Manager', payOverWhy: 'paid early' }, SI.calOf(DATA));
ok(pd.payDate === '2026-12-11' && pd.ruleDate === '2026-12-31' && pd.byHand && SI.payDateOf({ payDateOverride: '2026-12-11', payDate: '2026-12-31' }) === '2026-12-11' && SI.payDateOf({ payDate: '2026-12-31' }) === '2026-12-31',
  'F11 the server honours the hand-set date (payDateFor / payDateOf); without it, the rule', pd);

/* the stored e-mails the CRM reads (gc_mail_money), shaped by the server above */
const rec = (id, r, o) => Object.assign({ id, kind: 'sub_invoice', at: '2026-12-10T15:00:00.000Z', from: r.fromEmail, fromName: r.fromName, subject: r.subject, via: 'invoices@', text: '', files: [{ name: 'invoice.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + id.slice(3).padEnd(64, '0') + '.pdf' }], si: r }, o || {});
const zText = 'Zephyr Demo Builders LLC\nInvoice 88\nBill To: GrayCo Construction Services\nJob: 551 Floyd Brown Rd, Brinkley, AR 72021\nLabor: framing\nTotal $3,300.00';
const rZ = await SI.analyze({ from: { email: 'zephyr.demo.builders@gmail.com', name: 'Quinn Demo' }, subject: 'Invoice 88', text: zText, date: '2026-12-10T15:00:00Z' }, [],
  { data: DATA, now: NOW, read: { vendor: 'Zephyr Demo Builders LLC', total: 3300, invoiceNumber: '88', jobAddress: '551 Floyd Brown Rd, Brinkley, AR 72021', lines: [{ desc: 'Framing labor', amount: 3300 }], isInvoice: true, weOwe: true } });
ok(rZ.payee === 'sub' && rZ.route === 'match' && !(rZ.sub.conf >= 80), 'F12 an unknown sub (gmail, not on the list) waits for 🧾 Match', rZ.sub);
const OLDQA = Object.assign(clone(rQA), { sub: { id: 'SUBcc01', name: 'Circle C Farms, LLC', conf: 70, why: 'the contact\'s name' }, route: 'match', why: 'the sub is not on the CRM\'s sub list ("Q&A Construction LLC")' });   // a record read before this fix (as live)
const RZ = rec('MM-000000000000aa01', Object.assign(clone(rZ), { sub: { id: 'SUBcc01', name: 'Circle C Farms, LLC', conf: 70, why: 'the contact\'s name' } }));   // the weak guess the old card preselected
const RQ = rec('MM-000000000000aa02', clone(rQA));
const RO = rec('MM-000000000000aa03', OLDQA);
const RT = rec('MM-000000000000aa04', clone(rZ), { id: 'MM-000000000000aa04', subject: 'Invoice 89' });
const RS = rec('MM-000000000000aa05', clone(rS2));
const MAIL = [RZ, RQ, RO, RT, RS];
const MMK = require(FN + '/_lib/money-mail.js');
{ const l = clone(MAIL), r = MMK.setType(l, RT.id, 'supplier', 'Office Manager'), r2 = MMK.setType(l, RT.id, 'supplier', 'x');
  ok(r.ok && l.find(x => x.id === RT.id).si.payee === 'supplier' && l.find(x => x.id === RT.id).si.typeLog[0].from === 'sub' && r2.same && !MMK.setType(l, RT.id, 'client', 'x').ok, 'F13 the server\'s Change type (bid-inbox op "type"): payee sub → supplier, who / what it was kept; once; only sub / supplier'); }

/* ── P. the page ── */
const H = await import(pathToFileURL(HARN).href);
H.resetCloud();
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = acct('u-wesley'), OFFICE = acct('u-office'), PMM = acct('u-pm');
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true },
  { id: 'u3', name: 'Demo PM', email: PMM, role: 'Project Manager', active: true }]);
H.cset('projects', PROJECTS.map(p => Object.assign({ created: '2026-11-20', createdAt: '2026-11-20T12:00:00.000Z' }, p)));
H.cset('subs', SUBS); H.cset('vendors', VENDORS);
H.cset('invs', []); H.cset('expenses', []); H.cset('gc_automation_pause', { paused: false });
H.cset('payrollSettings', { payAnchorStart: '2026-12-10' }); H.cset('gc_mail_money', MAIL); H.cset('gc_mail_money_done', {});
let DONE = {};
H.onFn('bid-inbox', ({ query, method, body }) => {
  if (!query.moneymail) return { ok: true, items: [], list: [] };
  if (method === 'POST' && body && body.op === 'done') { DONE[body.id] = body.val; return { ok: true, done: DONE }; }
  if (method === 'POST' && body && body.op === 'type') { const r = MMK.setType(MAIL, body.id, body.payee, body.by); return r.ok ? { ok: true } : { status: 400, body: { error: r.error } }; }
  return { ok: true, list: clone(MAIL), done: clone(DONE) };
});
const ready = () => !!(window._crm && window._gcSubInv && window._gcPayOver && window._gcMoney && window._gcMoneyMail && window._gcSubInv.__gcMoney && (window._crm.projects || []).length >= 3 && (window._crm.subs || []).length >= 10);
const A = await H.computer('office', { build: BUILD, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
ok(await H.signIn(A, OFFICE, 30000), 'P0 the office signed in');
await H.waitFor(A, ready, null, 150000);
await H.sleep(2500);
await A.ev(() => window._gcMoneyMail.pull());   /* OWNERTODO reads the e-mailed invoices when the To-Do opens */
await H.waitFor(A, () => window._gcSubInv.state().list.length >= 4, null, 30000);
const st0 = await A.ev(() => ({ n: window._gcSubInv.state().list.length, ids: window._gcSubInv.state().list.map(x => x.id), can: window._gcPayOver.canSet(), tf: window._gcPayOver.thisFriday(), nf: window._gcPayOver.nextFriday() }));
ok(st0.n >= 4 && st0.can, 'P1 the e-mailed sub invoices are waiting; the office may set pay dates', st0);
const TF = st0.tf, NF = st0.nf;

console.log('P. the 🧾 card — an unknown vendor');
const card = () => A.ev(() => { const o = document.querySelector('.gc-si-ov'); if (!o) return null; const sel = o.querySelector('[data-si="sub"]');
  return { sub: sel ? sel.value : null, subText: sel ? sel.options[sel.selectedIndex].text : '', opts: sel ? [...sel.options].slice(0, 3).map(x => [x.value, x.text]) : [], text: o.innerText.replace(/\s+/g, ' '), msg: (o.querySelector('[data-si="msg"]') || {}).textContent || '',
    newsub: (o.querySelector('[data-si="newsub"]') || {}).style ? o.querySelector('[data-si="newsub"]').style.display : '', addr: (o.querySelector('[data-si="addrrow"]') || { style: {} }).style.display,
    radios: [...o.querySelectorAll('input[name="gcsi-j"]')].map(r => [r.value, r.checked, r.closest('label').innerText.replace(/\s+/g, ' ')]) }; });
await A.ev(id => window._gcSubInv.open(id), RZ.id);
let c = await card();
ok(c && c.sub === '' && c.subText === '— pick the sub —' && !/Circle C Farms/.test(c.subText), 'P2 Zephyr Demo Builders (gmail, not on the list): the Sub is NOT preselected (was Circle C Farms) — "— pick the sub —"', c && { sub: c.sub, t: c.subText });
ok(c && c.opts[1] && c.opts[1][0] === '__new' && c.opts[1][1] === '＋ Add Zephyr Demo Builders LLC as a new sub', 'P3 "＋ Add Zephyr Demo Builders LLC as a new sub" is offered', c && c.opts);
const gb = c && c.radios.find(r => r[0] === 'PJb');
ok(gb && !gb[1] && /Best guess: Brinkley - CDI \(job has no address on file\)/.test(gb[2]), 'P4 "Best guess: Brinkley - CDI (job has no address on file)" — offered, not ticked', c && c.radios);
ok(c && /Pays: 2026-12-31/.test(c.text) && /📅|Pay date:/.test(c.text) && c.text.includes('Friday (' + TF + ')'), 'P5 the card shows Pays: 2026-12-31 (the rule) and the Pay date control', c && c.text.slice(0, 600));
const invN = () => A.ev(() => (window._crm.invoices || []).length);
const n0 = await invN();
await A.ev(() => { const o = document.querySelector('.gc-si-ov'); o.querySelector('input[name="gcsi-j"][value="PJb"]').click(); o.querySelector('[data-si="ok"]').click(); });
await H.sleep(400);
c = await card();
ok(c && /Pick the sub first — or ＋ Add Zephyr Demo Builders LLC as a new sub\./.test(c.msg) && (await invN()) === n0, 'P6 Book is refused until a sub is picked (nothing booked)', c && c.msg);
ok(c && c.addr === 'block', 'P7 the picked job has no address → "Save 551 … as this job\'s address" (ticked) is offered', c && c.addr);
/* the pay date: This Friday, with a reason */
await A.ev(() => { const o = document.querySelector('.gc-si-ov'); o.querySelector('[data-gcpo="why"]').value = 'Owner: pay it this week'; });
await A.ev(tf => { const b = [...document.querySelectorAll('.gc-si-ov [data-gcpo="fri"]')].find(x => x.getAttribute('data-d') === tf); b.click(); }, TF);
await H.sleep(300);
c = await card();
ok(c && c.text.includes('Pays: ' + TF) && /📌 Pay date set by Office[^—]* — Owner: pay it this week/.test(c.text) && /Back to the rule \(2026-12-31\)/.test(c.text), 'P8 This Friday on the card → "Pays: ' + TF + '" + "📌 Pay date set by Office Manager — Owner: pay it this week" + ↺ Back to the rule (2026-12-31)', c && c.text.slice(0, 700));
await A.ev(() => { const o = document.querySelector('.gc-si-ov'); const s = o.querySelector('[data-si="sub"]'); s.value = '__new'; s.dispatchEvent(new Event('change', { bubbles: true })); });
await H.sleep(200);
c = await card();
const pre = await A.ev(() => { const o = document.querySelector('.gc-si-ov'); return [o.querySelector('[data-si="ns-name"]').value, o.querySelector('[data-si="ns-email"]').value]; });
ok(c && c.newsub === 'block' && pre[0] === 'Zephyr Demo Builders LLC' && pre[1] === 'zephyr.demo.builders@gmail.com', 'P9 ＋ Add … opens the new sub prefilled from the invoice (name, e-mail)', pre);
const box = await A.page().$('.gc-si-ov > div');
if (box) { try { fs.mkdirSync(path.dirname(SHOT), { recursive: true }); await box.screenshot({ path: SHOT }); } catch (e) { console.log('  (screenshot: ' + e.message + ')'); } }
await A.ev(() => document.querySelector('.gc-si-ov [data-si="ok"]').click());
await H.sleep(1500);
let inv = await H.waitFor(A, id => (window._crm.invoices || []).find(i => i.mailId === id) || null, RZ.id, 15000);
const newSub = await H.waitFor(A, () => (window._crm.subs || []).find(z => z.name === 'Zephyr Demo Builders LLC') || null, null, 10000);
ok(inv && newSub && inv.subId === newSub.id && inv.sub === 'Zephyr Demo Builders LLC' && newSub.email === 'zephyr.demo.builders@gmail.com' && newSub.isSub === true, 'P10 booked with the NEW sub (added to the sub list from the invoice)', { inv: inv && [inv.sub, inv.subId], newSub });
ok(inv && inv.payDateOverride === TF && inv.payDate === TF && inv.payOver === true && /^Office/.test(inv.payOverBy) && inv.payOverWhy === 'Owner: pay it this week' && inv.payOverAt && inv.payOverRule === '2026-12-31' && inv.status === 'received',
  'P11 the invoice carries This Friday (who / when / why kept, the rule date 2026-12-31 remembered) and is still "received" — approval required', inv && { o: inv.payDateOverride, by: inv.payOverBy, st: inv.status });
c = await card();
ok(c && c.text.includes('pays ' + TF + ' after approval') && /📌 Pay date set by Office/.test(c.text), 'P12 the card confirms: pays ' + TF + ' after approval, 📌 set by Office Manager', c && c.text);
let pj = await A.ev(() => (window._crm.projects || []).find(p => p.id === 'PJb'));
ok(pj && pj.address === '551 Floyd Brown Rd, Brinkley, AR 72021' && pj._fe && pj._fe.address && pj._fe.address.v === pj.address && pj.addressFrom === 'invoice', 'P13 the job\'s address saved through the job save, stamped as a person\'s edit (_fe.address)', pj && { a: pj.address, fe: pj._fe && pj._fe.address });
await A.ev(() => document.querySelector('.gc-si-ov [data-si="undoaddr"]').click());
await H.sleep(500);
pj = await A.ev(() => (window._crm.projects || []).find(p => p.id === 'PJb'));
ok(pj && pj.address === '' && (pj.addressLog || []).length === 2, 'P14 Undo puts the job back with no address (both changes kept in addressLog)', pj && { a: pj.address, log: pj.addressLog });
await A.ev(() => { const o = document.querySelector('.gc-si-ov'); if (o) o.remove(); });

console.log('P. ✅ Approvals, the check, ▥ Invoices, back to the rule');
const iid = inv && inv.id;
const RULE = SP.where(SP.cal({ payAnchorStart: '2026-12-10' }, null), { recv: '2026-12-10', isApproved: false, today: TODAYC }).payDate;
const row = await A.ev(id => { const d = document.createElement('div'); d.innerHTML = window._gcPayOverRow({ src: 'sub', id: id }); return d.innerText.replace(/\s+/g, ' '); }, iid);
ok(row.includes('Pays: ' + TF) && /📌 Pay date set by Office[^—]* — Owner: pay it this week/.test(row) && row.includes('Back to the rule (' + RULE + ')'), 'P15 the sub-invoice approval card shows Pays: ' + TF + ' and 📌 who / why', row);
const due = await A.ev(async d => { const r = await window._gcChecksDue(d); return r.subs.concat(r.blocked).filter(x => x.sub === 'Zephyr Demo Builders LLC').map(x => [x.payDate, x.why || 'ok']); }, TF);
ok(due.length === 1 && due[0][0] === TF, 'P16 the ' + TF + ' pay list (_gcChecksDue) has it on ' + TF + ' (' + (due[0] ? due[0][1] : '') + ')', due);
/* no papers yet: approving is stopped and says which are missing; with COI + W-9 on the sub it goes through */
await A.ev(id => window._gcPmDecideSub(id, true, ''), iid); await H.sleep(1500);
const stop = await A.ev(() => { const o = document.querySelector('.gc-a6-ov'), t = o ? o.innerText.replace(/\s+/g, ' ') : ''; if (o) o.remove(); return t; });
ok(/COI/.test(stop) && /W-9/.test(stop) && !(await A.ev(id => JSON.parse(localStorage.getItem('gc_check_queue') || '[]').some(c => c.subInvId === id), iid)), 'P16b no COI / W-9: the approval stops, names both papers and drafts no check', stop);
await A.ev(() => window._setSubs(l => l.map(x => /Zephyr/.test(x.name || x.company || '') ? Object.assign({}, x, { w9: true, coi: true, insExp: '2027-12-31', wcExp: '2027-12-31', updatedAt: new Date().toISOString() }) : x))); await H.sleep(1500);
await A.ev(id => window._gcPmDecideSub(id, true, ''), iid); await H.sleep(1500);
const stop2 = await A.ev(() => { const o = document.querySelector('.gc-a6-ov'), t = o ? o.innerText.replace(/\s+/g, ' ') : ''; if (o) o.remove(); return t; }); if (stop2) console.log('  (still stopped: ' + stop2.slice(0, 300) + ')');
const chk = await A.ev(id => { try { return JSON.parse(localStorage.getItem('gc_check_queue') || '[]').filter(c => c.subInvId === id); } catch (e) { return []; } }, iid);
ok(chk.length === 1 && chk[0].payDate === TF && chk[0].checkDate === TF && /^Office/.test(chk[0].payDateBy) && chk[0].status === 'entered', 'P17 approved → the check is drafted for ' + TF + ' (the hand-set date)', chk);
/* ▥ Invoices: the sub tab shows the pay date on the row */
await A.ev(() => { window.__GC_INV_TAB__ = { tab: 'sub' }; window._setView('invoices'); });
const cell = await H.waitFor(A, id => { const el = document.querySelector('[data-gcpo-cell="' + id + '"]'); return el ? el.innerText.replace(/\s+/g, ' ') : ''; }, iid, 20000);
ok(cell && cell.includes('Pays: ' + TF) && /📌 Pay date set by Office/.test(cell), 'P18 ▥ Invoices (Sub invoices) shows Pays: ' + TF + ' and 📌 on the invoice', cell);
/* ↺ Back to the rule — one tap */
const tapped = await A.ev(id => { let b = [...document.querySelectorAll('[data-gcpo="reset"]')].find(x => x.getAttribute('data-k') === 'inv:' + id);
  if (!b) { const d = document.createElement('div'); d.id = 'gcpo-test'; d.innerHTML = window._gcPayOver.invBox(id, false); document.body.appendChild(d); b = d.querySelector('[data-gcpo="reset"]'); } if (!b) return false; b.click(); return true; }, iid);
await H.sleep(600);
inv = await A.ev(id => (window._crm.invoices || []).find(i => i.id === id), iid);
ok(tapped && inv && !inv.payDateOverride && inv.payOver === false && inv.payDate === RULE && (inv.payOverLog || []).length === 2 && inv.payOverLog[1].reset, 'P19 ↺ Back to the rule (one tap): pays ' + RULE + ' again; both changes kept in payOverLog', inv && { o: inv.payDateOverride, pd: inv.payDate, log: inv.payOverLog });
const chk2 = await A.ev(id => JSON.parse(localStorage.getItem('gc_check_queue') || '[]').filter(c => c.subInvId === id).map(c => c.payDate), iid);
ok(chk2.length === 1 && chk2[0] === RULE, 'P20 the drafted (not written) check follows it back to ' + RULE, chk2);
/* Next Friday + Pick a date from the approval card */
const nx = await A.ev(([id, nf]) => { window._gcPayOver.apply('inv:' + id, nf, 'picked'); const i = (window._crm.invoices || []).find(x => x.id === id); return window._gcPayOver.effective(Object.assign({}, i, window._gcPayOver.state().LOCAL[id])); }, [iid, NF]);
ok(nx === NF || NF === '2026-12-31', 'P21 Next Friday (' + NF + ') / a picked date work the same way', nx);
await A.ev(id => window._gcPayOver.reset(id), iid);

console.log('P. a known sub is preselected; Change type');
await A.ev(id => window._gcSubInv.open(id), RQ.id);
c = await card();
ok(c && c.sub === 'SUBqa01' && /Q&A Construction LLC/.test(c.subText), 'P22 Q&A Construction LLC (e-mail in contacts[]) is preselected', c && [c.sub, c.subText]);
await A.ev(() => document.querySelector('.gc-si-ov').remove());
await A.ev(id => window._gcSubInv.open(id), RO.id);
c = await card();
ok(c && c.sub === 'SUBqa01', 'P23 a record read before this fix (the server guessed Circle C Farms at 70 %) → the card picks Q&A by the sender\'s e-mail', c && [c.sub, c.subText]);
await A.ev(() => document.querySelector('.gc-si-ov').remove());
await A.ev(id => window._gcSubInv.open(id), RT.id);
await A.ev(() => { const s = document.querySelector('.gc-si-ov [data-si="type"]'); s.value = 'supplier'; s.dispatchEvent(new Event('change', { bubbles: true })); });
await H.sleep(800);
const ty = await A.ev(id => ({ items: window._gcSubInv.items().some(i => i.id === 'subinv:' + id), need: (window._gcMoney.needs ? window._gcMoney.needs() : []).filter(n => n.id === id).map(n => [n.k, n.what]), card: (document.querySelector('.gc-si-ov') || {}).innerText || '' }), RT.id);
const tyRec = (MAIL.find(x => x.id === RT.id) || {}).si || {};
ok(!ty.items && ty.need.length === 1 && ty.need[0][0] === 'supplier' && ty.need[0][1] === 'Supplier invoice' && tyRec.payee === 'supplier' && /^Office/.test(tyRec.typeBy), 'P24 Change type → Supplier invoice: off the sub list, in 📥 Needs a job as "Supplier invoice", saved on the stored e-mail (bid-inbox op "type")', { ty, rec: [tyRec.payee, tyRec.typeBy] });
await A.ev(() => { const o = document.querySelector('.gc-si-ov'); if (o) o.remove(); });
const sup = await A.ev(id => (window._gcMoney.needs ? window._gcMoney.needs() : []).filter(n => n.id === id).map(n => [n.k, n.what, n.who]), RS.id);
ok(sup.length === 1 && sup[0][0] === 'supplier' && sup[0][1] === 'Supplier invoice' && sup[0][2] === 'vendor unknown — pick', 'P25 the shingles bill billed to GrayCo: "Supplier invoice: vendor unknown — pick" (never "Sub invoice: GrayCo …")', sup);

console.log('R. a Project Manager cannot set a pay date');
const B = await H.computer('pm', { build: BUILD });
ok(await H.signIn(B, PMM, 30000), 'R0 the PM signed in');
await H.waitFor(B, () => !!(window._gcPayOver && window._crm && (window._crm.users || []).length), null, 120000);
await B.ev(id => { window._crm.invoices = (window._crm.invoices || []).concat([{ id: id, type: 'sub', sub: 'Demo Sub', amt: 100, status: 'received', recvDate: '2026-12-10', payDate: '2026-12-25' }]); }, 'INV-pm-test');
const pmv = await B.ev(() => { const P = window._gcPayOver; const r = P.set('INV-pm-test', P.thisFriday(), 'x'); const h = P.invBox('INV-pm-test', false, { id: 'INV-pm-test', type: 'sub', sub: 'Demo Sub', amt: 100, status: 'received', recvDate: '2026-12-10', payDate: '2026-12-25' }); const m = P.apply('inv:INV-pm-test', P.thisFriday(), ''); const i = (window._crm.invoices || []).find(x => x.id === 'INV-pm-test');
  return { can: P.canSet(), set: r, ctl: /data-gcpo="(fri|toggle|pick|reset)"/.test(h), shows: /Pays: 2026-12-25/.test(h.replace(/<[^>]+>/g, '')), msg: m, o: i && i.payDateOverride }; });
ok(!pmv.can && !pmv.set.ok && !pmv.ctl && pmv.shows && /Admin or the Office/.test(pmv.msg) && !pmv.o, 'R1 a PM sees "Pays: 2026-12-25" but has no Pay date control, and set() is refused', pmv);
await B.close();

console.log('Z. clean');
ok(!A.errs.length, 'Z1 no page errors', A.errs.slice(0, 3));
ok(!A.dialogs.length && !B.dialogs.length, 'Z2 no alert / confirm / prompt', A.dialogs.concat(B.dialogs).slice(0, 3));
ok(fs.existsSync(SHOT), 'Z3 the card screenshot: ' + SHOT);
console.log((fail ? 'FAILED ' : '') + 'PAYOVER ' + pass + '/' + (pass + fail));
await A.close(); process.exit(fail ? 1 : 0);
