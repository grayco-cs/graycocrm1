// tools/tests/test_POPAPER.mjs — patch POPAPER: the supplier PO paper (rules, PDF, approve-send, the staff function, the page dialog)
// + QBRETIRE (QuickBooks sync retired). Local fixtures only — nothing reaches the network or the live database.
//   node tools/tests/test_POPAPER.mjs [screenshot dir]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.argv[2] || '/tmp/claude-0/s/056645135592/scratchpad/popaper';
let pass = 0, fail = 0;
function ok(c, msg){ if (c) pass++; else { fail++; console.log('FAIL:', msg); } }

const P = require(ROOT + '/netlify/functions/_lib/popaper.js');
const PDF = require(ROOT + '/netlify/functions/_lib/po-pdf.js');
const PS = require(ROOT + '/netlify/functions/_lib/po-send.js');
const FN = require(ROOT + '/netlify/functions/popaper.js');
const F = require(ROOT + '/features-core.js');
const A = require(ROOT + '/netlify/functions/_lib/automations.js');

/* ── fixtures ── */
const job = { id: 'J1', name: 'Clarendon Medical — Suite 200', address: '100 Test Plaza, Memphis, TN 38103', autoPO: 'Q4821', type: 'Commercial', isCommercial: true, pm: 'PM One' };
const vendor = { id: 'V1', name: 'Test Supply Co', orderEmail: 'orders@testsupply.example', phone: '(901) 555-0100', contact: 'Counter desk' };
function mkPo(){ return { id: 'PO_E1_test', pid: 'J1', estimateId: 'E1', poNo: 'Q4821-1', supplier: 'Test Supply Co', supplierEmail: 'orders@testsupply.example', vendorId: 'V1', status: 'waiting',
  items: [{ desc: '5/8" Type X gypsum board', qty: 120, unit: 'SHEET', spec: 'ASTM C1396, 4x12', sheet: 'A-501', cost: 14.25 }, { desc: '3-5/8" 20ga studs', qty: null, unit: 'EA', sheet: 'A-501', cost: 6.1 }, { desc: 'Joint compound', qty: 30, unit: 'BOX', cost: null }],
  neededBy: '2026-12-18', siteContact: { name: 'Site Super', phone: '(901) 555-0199' }, taxExempt: { on: true, cert: 'TN-EX-0001' }, createdAt: '2026-12-13T15:00:00Z' }; }

/* 1. the rules */
let po = mkPo();
ok(P.status(po) === 'draft' && P.status({ status: 'needs-supplier' }) === 'draft' && P.status({ status: 'cancelled' }) === 'void', 'old words read as draft / void');
ok(P.blankQty(po) === 1 && P.blockers(po).some(b => /no quantity/.test(b)), 'a blank quantity blocks');
const cm = P.committed(Object.assign({}, po, { status: 'sent' }));
ok(cm.amount === 1710 && cm.missingCost === 2 && cm.counts, 'committed = qty x internal cost only (120 x 14.25), blanks counted as missing');
ok(!P.counts(po) && !P.counts({ status: 'void' }), 'drafts / voids are not committed');
const all = [po, { id: 'x2', pid: 'J1', poNo: 'Q4821-2' }, { id: 'x3', pid: 'J1', poNo: 'Q4821-7', status: 'void' }, { id: 'x4', pid: 'J2', poNo: 'Q4821-9' }];
ok(P.mint(all, 'J1', job) === 'Q4821-8', 'a new number is one past the highest ever used on the job (voided count)');
ok(P.numberFor(po, all, job) === 'Q4821-1', 'a unique number is kept');
ok(P.numberFor({ id: 'dup', pid: 'J1', poNo: 'Q4821-2' }, all, job) === 'Q4821-8', 'a clashing number gets a fresh one');
ok(P.numberFor({ id: 'z', pid: 'J1', poNo: 'Q4821-2', paperNo: 'Q4821-5' }, all, job) === 'Q4821-5', 'a locked number never changes');
const nc = P.noCost(po);
ok(nc.items.every(i => !('cost' in i)) && !JSON.stringify(nc).includes('14.25'), 'noCost strips every cost');
const sent = Object.assign(mkPo(), { status: 'sent', items: mkPo().items.map(i => Object.assign({}, i, { qty: i.qty || 10 })) });
let r = P.applyReceive(sent, [{ i: 0, qty: 100 }], 'PM', '2026-12-14T10:00:00Z');
ok(r.changed && r.state === 'partial' && r.po.status === 'partial' && r.po.items[0].received === 100, 'part received → partial');
r = P.applyReceive(r.po, [{ i: 0, qty: 20 }, { i: 1, qty: 10 }, { i: 2, qty: 30 }], 'PM', '2026-12-15T10:00:00Z');
ok(r.state === 'delivered' && r.po.status === 'delivered' && r.po.receipts.length === 2, 'all received → delivered');
ok(P.canMove({ status: 'sent' }, 'confirmed') && !P.canMove({ status: 'draft' }, 'sent') && !P.canMove({ status: 'closed' }, 'void'), 'status moves');
const est = { lines: [{ type: 'material', desc: 'Board', qty: '', unit: 'SHEET', cost: 12 }, { type: 'labor', desc: 'Hang', qty: 10 }, { type: 'material', desc: 'Screws', qty: 4, unit: 'BOX' }] };
const ei = P.estimateItems(est);
ok(ei.length === 2 && ei[0].qty === null && ei[0].cost === 12 && ei[1].cost === null, 'estimate material lines: blank qty stays blank, no invented cost');
const ti = P.takeoffItems({ trades: { drywall: { materials: [{ item: 'Board', qty: 50, unit: 'SHEET', sheets: ['A-101', 'A-102'], unitPrice: 13, priceApproved: true }, { item: 'Tape', qty: 3, unit: 'ROLL', suggested: { unitPrice: 4 } }] } } });
ok(ti.length === 2 && ti[0].sheet === 'A-101, A-102' && ti[0].cost === 13 && ti[1].cost === null, 'takeoff list → PO lines (approved price only)');

/* 2. the paper: supplier copy (no prices), owner-opted agreed prices, internal copy */
const company = { name: 'GrayCo Construction Services', address: '4007 Broadway Rd, Bartlett, TN 38135', phone: '(901) 585-0944', email: 'orders@grayco-cs.com', licenses: 'TN #85034 BCB' };
const ctx = { job, vendor, company, all: [po] };
const ms = P.model(po, ctx, { copy: 'supplier', today: '2026-12-13' });
ok(ms.items.every(i => i.price === undefined) && !ms.priced && !ms.total, 'supplier copy: no prices');
ok(/Tax-exempt job/.test(ms.taxNote) && /TN-EX-0001/.test(ms.taxNote), 'tax-exempt commercial job prints the certificate note');
ok(P.model(po, { job: Object.assign({}, job, { isCommercial: false, type: 'Residential' }), vendor, company }, {}).taxNote === '', 'no tax note on a residential job');
const hs = P.html(ms);
ok(!/\$\d/.test(hs) && /enter qty/.test(hs) && /A-501/.test(hs) && /Accepted by supplier/.test(hs) && /SUPPLIER COPY/.test(hs), 'supplier HTML: no $, blank qty shown, sheet ref, signature line');
const po2 = Object.assign(mkPo(), { includePrices: true }); po2.items[0].agreedPrice = 13.9;
const ma = P.model(po2, ctx, { copy: 'supplier' });
ok(ma.priced && ma.items[0].price === 13.9 && ma.items[1].price === null && !JSON.stringify(ma).includes('14.25'), 'owner-opted: agreed price only, never the internal cost');
const mi = P.model(po, ctx, { copy: 'internal' });
ok(mi.priced && mi.items[0].price === 14.25 && mi.items[0].ext === 1710 && mi.total.incomplete && /INTERNAL/.test(mi.copyLabel), 'internal copy: costs + extended + total');

/* 3. the PDF */
const bs = PDF.build(ms), bi = PDF.build(mi);
const ts = bs.toString('latin1'), tI = bi.toString('latin1');
ok(ts.startsWith('%PDF-1.4') && ts.includes('%%EOF') && ts.includes('PURCHASE ORDER  Q4821-1'), 'supplier PDF is a PDF with the PO number');
ok(!/\(\$[0-9]/.test(ts) && !/\$14\.25|\$1,710/.test(ts) && ts.includes('enter qty') && ts.includes('Exemption certificate'), 'supplier PDF: no prices, blank qty, tax note');
ok(tI.includes('$14.25') && tI.includes('$1,710.00') && tI.includes('INTERNAL COPY'), 'internal PDF: costs');

/* 4. a fake portal core (in-memory gc_kv) */
function fakeCore(){
  const kv = { gc_supplier_pos: [mkPo(), { id: 'PO_old', pid: 'J1', poNo: 'Q4821-3', status: 'void', items: [] }], vendors: [vendor], gc_approval_queue: [{ id: 'appr_supplier_po_J1_PO_E1_test', kind: 'supplier_po', meta: { poId: 'PO_E1_test' } }],
    estimates: [{ id: 'E1', pid: 'J1', status: 'signed', lines: [{ type: 'material', desc: 'Board', qty: 10, unit: 'SHEET', cost: 12 }] }], gc_sign_requests: [] };
  const users = [{ email: 'owner@grayco.test', role: 'Admin', name: 'Owner' }, { email: 'pm@grayco.test', role: 'Project Manager', name: 'PM One' }, { email: 'office@grayco.test', role: 'Office Manager', name: 'Office' }];
  const queued = [];
  return { kv, queued, AQ_KEY: 'gc_approval_queue',
    crmData: async () => ({ projects: [job], users, estimates: kv.estimates }),
    kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = JSON.parse(JSON.stringify(kv[k] == null ? null : kv[k])); }); return o; },
    kvListUpdate: async (key, fn) => { const m = fn(JSON.parse(JSON.stringify(kv[key] || []))); if (!m || !m.list) return { ok: true, unchanged: true }; kv[key] = m.list; return { ok: true, list: m.list }; },
    findProject: (d, pid) => (d.projects || []).find(p => p.id === pid) || null,
    gcCors: () => ({}), approvalAction: async (b) => { queued.push(b); return { status: 200, out: { ok: true } }; } };
}
let C = fakeCore();
PS._D.store = async buf => ({ ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', sha256: 'a'.repeat(64), size: buf.length });
PS._D.company = () => company;

/* approve-send: blank qty refused; after filling → PDF attached, number locked, sent, PDF kept */
const item = { id: 'appr_supplier_po_J1_PO_E1_test', kind: 'supplier_po', to: 'orders@testsupply.example', html: '<p>old</p>', meta: { poId: 'PO_E1_test' }, approvals: [{ by: 'PM One' }] };
let b = await PS.before(C, item);
ok(!b.ok && b.blocked && /no quantity/.test(b.error), 'approve with a blank qty: refused, nothing sent');
C.kv.gc_supplier_pos[0].items[1].qty = 200;
b = await PS.before(C, item);
ok(b.ok && b.att && /^PO-Q4821-1\.pdf$/.test(b.att.filename) && Buffer.from(b.att.content, 'base64').toString('latin1').startsWith('%PDF'), 'approve: the supplier PDF is attached');
ok(b.html && /attached as a PDF/.test(b.html) && !/14\.25/.test(b.html) && C.kv.gc_supplier_pos[0].paperNo === 'Q4821-1', 'fresh e-mail body without prices; the number is locked');
const af = await PS.after(C, item, '2026-12-13T16:00:00Z', b);
const sp = C.kv.gc_supplier_pos[0];
ok(af.ok && sp.status === 'sent' && sp.sentBy === 'PM One' && sp.paper && /^sb:crm-files\//.test(sp.paper.ref), 'after send: PO sent, PDF kept for the job documents');
b = await PS.before(C, item);
ok(!b.ok && /already sent/.test(b.error), 'a second approve never sends twice');

/* 5. the staff function (roles, never names) */
FN._t.D.core = () => C;
const who = e => ({ ok: true, email: e, role: 'staff', name: '' });
let g = await FN._t.act({ action: 'get', poId: 'PO_E1_test' }, who('pm@grayco.test'));
ok(g.ok && !g.internal && !g.can.cost && !JSON.stringify(g).includes('14.25'), 'PM: no internal copy, no cost anywhere in the answer');
g = await FN._t.act({ action: 'get', apprId: 'ap2:appr_supplier_po_J1_PO_E1_test' }, who('office@grayco.test'));
ok(g.ok && g.internal && g.can.cost && g.internal.items[0].price === 14.25, 'office: internal copy with costs (from the Approvals card id)');
let x = await FN._t.act({ action: 'pdf', poId: 'PO_E1_test', copy: 'internal' }, who('pm@grayco.test'));
ok(!x.ok && x.code === 403, 'PM asking for the internal PDF: 403');
x = await FN._t.act({ action: 'pdf', poId: 'PO_E1_test', copy: 'supplier' }, who('pm@grayco.test'));
ok(x.ok && Buffer.from(x.base64, 'base64').toString('latin1').startsWith('%PDF'), 'PM: supplier PDF');
x = await FN._t.act({ action: 'save', poId: 'PO_E1_test', patch: { includePrices: true } }, who('pm@grayco.test'));
ok(!x.ok && x.code === 403, 'only an Owner / Admin opts prices onto the supplier copy');
x = await FN._t.act({ action: 'save', poId: 'PO_E1_test', patch: { items: [{ i: 0, qty: 5 }] } }, who('pm@grayco.test'));
ok(!x.ok && /sent PO/.test(x.error), 'lines of a sent PO are not changed');
x = await FN._t.act({ action: 'status', poId: 'PO_E1_test', to: 'confirmed' }, who('pm@grayco.test'));
ok(x.ok && x.po.statusNow === 'confirmed', 'mark confirmed');
x = await FN._t.act({ action: 'receive', poId: 'PO_E1_test', lines: [{ i: 0, qty: 120 }] }, who('pm@grayco.test'));
ok(x.ok && x.state === 'partial', 'received from the phone → partly delivered');
x = await FN._t.act({ action: 'create', pid: 'J1', source: 'estimate', estimateId: 'E1', vendorId: 'V1' }, who('pm@grayco.test'));
ok(x.ok && x.po.paperNo === 'Q4821-4' && C.queued.length === 0 && x.card === false && x.po.statusNow === 'draft', 'new PO from the estimate: next unused number (void -3 counted), a draft — no Approvals card (CLOSEOUT2b: a person taps 📨 Send)');
x = await FN._t.act({ action: 'list', pid: 'J1' }, who('pm@grayco.test'));
ok(x.ok && x.pos.length === 3 && !JSON.stringify(x.pos).includes('"cost"'), 'list: PM sees no cost fields');

/* 6. QBRETIRE */
ok(!F.isOn(null, 'quickbooks') && F.why(null, 'quickbooks') === 'retired', 'QuickBooks module off with no plan record');
ok(!F.isOn({ company_id: 'grayco', tier: 'enterprise', default_on: true, modules: { quickbooks: true } }, 'quickbooks'), 'no switch turns it back on');
ok(F.isOn(null, 'accounting') && !F.tabOn(null, 'qbimport') && F.tabOn(null, 'expenses') && F.serverModule('qb-proxy') === 'quickbooks', 'accounting stays on; only the QuickBooks tab / function are off');
ok(!('quickbooks' in F.apply(null, { modules: { quickbooks: true } }).modules), 'apply ignores a switch for a retired module');
ok(A.valueOf({ quickbooks_sync: true }, 'quickbooks_sync') === false && A.before().quickbooks_sync === false && /retired — owner 12\/13/i.test(A.BY.quickbooks_sync.desc) && A.valueOf({}, 'money_intake') === true, 'automations: retired row always OFF, not in turn-on-everything; money intake stays');
const idx = fs.readFileSync(ROOT + '/index.html', 'utf8');
ok(idx.includes("['quickbooks_sync', 'sync', 'D', 0, 0, 'server', 'QuickBooks sync'") && idx.includes('retired: !!r[10]') && idx.includes('window.__GC_QB_RETIRED__ = true;'), 'index.html: registry copy + retired flag');
ok(idx.includes('<script id="gc-patch-popaper-core">') && idx.includes('<script id="gc-patch-popaper">') && (idx.match(/data-popaper="open"/g) || []).length >= 3, 'index.html: PO paper scripts + buttons');
const mi2 = fs.readFileSync(ROOT + '/netlify/functions/money-intake.js', 'utf8');
ok(/isOn\('quickbooks'\)/.test(mi2) && /retired: true/.test(mi2), 'money intake: QuickBooks events ignored, e-mail intake untouched');
for (const f of ['qb-proxy.js', 'qb-files.js', 'qb-callback.js']) ok(/gate\('quickbooks'/.test(fs.readFileSync(ROOT + '/netlify/functions/' + f, 'utf8')), f + ' gated by the retired module');

/* 7. the page dialog (Playwright) — the real core + tail, the function answers from step 5 */
const { chromium } = require('playwright');
fs.mkdirSync(SHOTS, { recursive: true });
C = fakeCore(); C.kv.gc_supplier_pos[0].items[1].qty = 200; FN._t.D.core = () => C;
const answers = { owner: await FN._t.act({ action: 'get', poId: 'PO_E1_test' }, who('owner@grayco.test')) };
C.kv.gc_supplier_pos[0].items[1].qty = null;
answers.draftPm = await FN._t.act({ action: 'get', poId: 'PO_E1_test' }, who('pm@grayco.test'));
const logo = 'data:image/jpeg;base64,' + fs.readFileSync(ROOT + '/grayco-logo-wide.jpg').toString('base64');
const coreJs = fs.readFileSync(ROOT + '/netlify/functions/_lib/popaper.js', 'utf8'), tailJs = fs.readFileSync(ROOT + '/tools/popaper_tail.js', 'utf8');
const pageHtml = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#eef0f3;font-family:sans-serif"><div style="padding:20px">CRM</div><script>' + coreJs + '<\/script><script>' + tailJs + '<\/script></body></html>';
const browser = await chromium.launch();
async function shot(vp, name, ans, fn){
  const pg = await browser.newPage({ viewport: vp, deviceScaleFactor: 2 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/grayco-logo-wide.jpg', rt => rt.fulfill({ status: 200, contentType: 'image/jpeg', body: fs.readFileSync(ROOT + '/grayco-logo-wide.jpg') }));
  await pg.route('**/.netlify/functions/popaper', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ans) }));
  await pg.route('http://crm.test/', rt => rt.fulfill({ status: 200, contentType: 'text/html', body: pageHtml }));
  await pg.goto('http://crm.test/');
  await pg.evaluate(() => window._gcPoPaper.open('PO_E1_test'));
  await pg.waitForSelector('#gcpo-ov .gcpo-paper');
  if (fn) await fn(pg);
  await pg.waitForTimeout(150);
  await pg.screenshot({ path: path.join(SHOTS, name), fullPage: true });
  const txt = await pg.textContent('#gcpo-ov');
  await pg.close();
  return { txt, errs };
}
let s1 = await shot({ width: 1440, height: 1000 }, 'po_supplier_desktop.png', answers.owner);
ok(/SUPPLIER COPY/.test(s1.txt) && !/\$14\.25/.test(s1.txt) && /Internal copy/.test(s1.txt) && !s1.errs.length, 'desktop supplier copy: no prices; owner sees the internal toggle ' + s1.errs.join(';'));
let s2 = await shot({ width: 1440, height: 1000 }, 'po_internal_desktop.png', answers.owner, pg => pg.click('[data-po="copy"][data-v="internal"]'));
ok(/INTERNAL COPY/.test(s2.txt) && /\$14\.25/.test(s2.txt) && /Committed/.test(s2.txt), 'desktop internal copy: costs + committed total');
let s3 = await shot({ width: 390, height: 844 }, 'po_supplier_phone.png', answers.draftPm);
ok(/enter qty/.test(s3.txt) && /not sendable/.test(s3.txt) && !/Internal copy/.test(s3.txt) && !/\$/.test(s3.txt), 'phone (PM, draft): blank qty blocks, no internal copy, no $');
let s4 = await shot({ width: 390, height: 844 }, 'po_internal_phone.png', answers.owner, pg => pg.click('[data-po="copy"][data-v="internal"]'));
ok(/INTERNAL COPY/.test(s4.txt), 'phone internal copy');
await shot({ width: 390, height: 844 }, 'po_receive_phone.png', Object.assign({}, answers.owner, { po: Object.assign({}, answers.owner.po, { statusNow: 'sent' }) }), pg => pg.click('[data-po="recv"]'));
await browser.close();
fs.writeFileSync(path.join(SHOTS, 'po_supplier_sample.pdf'), PDF.build(ms));
fs.writeFileSync(path.join(SHOTS, 'po_internal_sample.pdf'), PDF.build(mi));

console.log(`POPAPER: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
