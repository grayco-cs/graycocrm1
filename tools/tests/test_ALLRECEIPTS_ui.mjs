/* patch ALLRECEIPTS tests (browser): node tools/tests/test_ALLRECEIPTS_ui.mjs [build-dir] [shot-dir] — made-up data only.
   index.html's OWN 📧 Receipts e-mailed in code (arFrom … openReceipts, jobOptions, poMatch — cut from the OWNERTODO block) in a stubbed
   page: "from Pat's e-mail", ❓ Maybe personal, 🚫 Not a GrayCo purchase → archived (never deleted) → ↩ Undo, the suggested job selected,
   ↪ Move to another job (the old placement kept in e.moves), phone width with no sideways scroll, no navy. Playwright: NODE_PATH. */
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const PW = require('playwright');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); if (i < 0) return ''; const j = html.indexOf(b, i); return j < 0 ? '' : html.slice(i, j + b.length); };
const AR = cut('/* patch ALLRECEIPTS: which GrayCo mailbox', 'function si0(x){ return !!(x && x.si && x.si.read && x.si.read.total > 0); }');
const JO = cut('function jobOptions(sel){\n  return \'<option value="">— pick the job —</option>\'', "}).join('');\n}");
const PO = cut('function poMatch(text){', '  return best;\n}');
console.log('ALLRECEIPTS (browser)');
ok('index.html has the ALLRECEIPTS receipts code', AR.length > 3000 && JO && PO);

const STUB = `
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); } function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var CRM = window.__CRM; function crm(){ return CRM; } function projects(){ return arr(CRM.projects); }
function myName(){ return 'Brittany Demo'; } function nowIso(){ return new Date().toISOString(); } function today(){ return nowIso().slice(0, 10); }
function later(f, ms){ setTimeout(f, ms); } function paintMM(){}
var MM = { list: window.__LIST, done: {} };
function mapWrite(k, id, v){ window.__writes.push([k, id, v]); var m = Object.assign({}, MM.done); m[id] = v; return Promise.resolve(m); }
W._setExpenses = function(f){ CRM.expenses = f(CRM.expenses); };
`;
const LIST = [
  { id: 'MM-a1', kind: 'receipt', at: '2026-12-11T10:00:00Z', from: 'homedepotreceipt@order.homedepot.com', fromName: 'The Home Depot', subject: 'your Home Depot receipt for # H0202-303030 is here', text: '',
    files: [{ name: 'r.pdf', type: 'application/pdf', ref: 'sb:crm-files/a.pdf' }], cameTo: ['pat@grayco-cs.com', 'receipts@grayco-cs.com'], vias: ['pat@grayco-cs.com mailbox', 'receipts@'],
    si: { route: 'match', why: 'the job is not certain (best 70%)', read: { vendor: 'The Home Depot', total: 42.77, invoiceDate: '2026-12-11' }, top: [{ pid: 'P2', name: 'Brent Kitchen', po: 'T724', conf: 70 }] } },
  { id: 'MM-a2', kind: 'receipt', at: '2026-12-11T11:00:00Z', from: 'hello@baittown.test', fromName: 'Bait Town', subject: 'Your receipt from Bait Town', text: '', maybePersonal: true,
    files: [{ name: 'r.pdf', type: 'application/pdf', ref: 'sb:crm-files/b.pdf' }], cameTo: ['zed@grayco-cs.com'], vias: ['zed@grayco-cs.com mailbox'],
    si: { route: 'match', why: '❓ Maybe personal — place it on its job, or 🚫 Not a GrayCo purchase', read: { total: 5.35 }, top: [] } },
  { id: 'MM-a3', kind: 'receipt', at: '2026-12-10T09:00:00Z', from: 'homedepotreceipt@order.homedepot.com', fromName: 'The Home Depot', subject: 'your Home Depot receipt for # H0101-202020 is here', text: '',
    files: [{ name: 'r.pdf', type: 'application/pdf', ref: 'sb:crm-files/c.pdf' }], cameTo: ['pat@grayco-cs.com'], vias: ['pat@grayco-cs.com mailbox'],
    si: { route: 'book', job: { pid: 'P1', name: 'Hollis Reroof' }, placedBy: 'Placed by PO A101', read: { total: 81.23 }, top: [{ pid: 'P1', name: 'Hollis Reroof', conf: 97 }] } }
];
const CRM = { users: [{ name: 'Pat Mason', email: 'pat@grayco-cs.com', role: 'Project Manager' }],
  projects: [{ id: 'P1', name: 'Hollis Reroof', autoPO: 'A101', status: 'Active' }, { id: 'P2', name: 'Brent Kitchen', autoPO: 'T724', status: 'Active' }, { id: 'P3', name: 'Quill Porch', autoPO: 'K552', status: 'Active' }],
  expenses: [{ id: 'EXPM-a3', mailId: 'MM-a3', pid: 'P1', po: 'A101', amt: 81.23, status: 'pending', matchWhy: 'Placed by PO A101' }] };

const browser = await PW.chromium.launch();
for (const vp of [{ width: 1280, height: 860 }, { width: 390, height: 844 }]) {
  const P = await browser.newPage({ viewport: vp }); const errs = []; P.on('pageerror', e => errs.push(String(e.message)));
  await P.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>.gc-mm-ov{position:fixed;inset:0;background:rgba(15,23,42,.5);display:flex;justify-content:center;align-items:flex-start;padding:12px;overflow:auto}.gc-mm-card{background:#fff;color:#0f172a;border-radius:12px;max-width:640px;width:100%;padding:16px;font-size:14px;box-sizing:border-box}.gc-mm-row{border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-top:10px}.gc-mm-row label{display:block;margin-top:6px}.gc-mm-row input,.gc-mm-row select{width:100%;box-sizing:border-box}</style></head><body></body></html>');
  await P.evaluate(([l, c]) => { window.__LIST = l; window.__CRM = c; window.__writes = []; }, [JSON.parse(JSON.stringify(LIST)), JSON.parse(JSON.stringify(CRM))]);
  await P.addScriptTag({ content: '(function(){' + STUB + JO + '\n' + PO + '\n' + AR + '\nwindow.__open = openReceipts; window.__arFrom = arFrom; })();' });
  await P.evaluate(() => window.__open());
  const tag = vp.width < 500 ? ' (phone)' : '';
  const rows = await P.$$eval('.gc-mm-row', r => r.map(x => x.innerText));
  ok('Waiting lists the 2 unplaced receipts' + tag, rows.length === 2, rows);
  ok('"from Pat\'s e-mail, receipts@" (the CRM user list by e-mail)' + tag, /from Pat's e-mail, receipts@/.test(rows[0]), rows[0]);
  ok('an unknown user\'s mailbox shows the address' + tag, /from zed@grayco-cs\.com/.test(rows[1]), rows[1]);
  ok('❓ Maybe personal chip + 🚫 Not a GrayCo purchase' + tag, /Maybe personal/.test(rows[1]) && /Not a GrayCo purchase/.test(rows[1]));
  const sel = await P.$eval('.gc-mm-row[data-i="0"] [data-f="pid"]', s => s.value);
  ok('the job picker starts on the suggestion' + tag, sel === 'P2', sel);
  const wide = await P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok('no sideways scroll' + tag, wide);
  const navy = await P.evaluate(() => /#(1e3a8a|172554|0b1a2e|241968|1e40af|0a1f44|001f3f|000080)/i.test(document.body.innerHTML));
  ok('no navy' + tag, !navy);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'receipts' + (tag ? '-phone' : '') + '.png'), fullPage: true });
  if (!tag) {
    await P.click('.gc-mm-row[data-i="1"] [data-ar-notours]');
    await P.waitForTimeout(100);
    const w = await P.evaluate(() => window.__writes);
    ok('🚫 → archived (done + skip + archived, never deleted)', w.length === 1 && w[0][0] === 'gc_mail_money_done' && w[0][2].skip && w[0][2].archived && /not a GrayCo purchase/.test(w[0][2].why), w);
    await P.click('[data-ar-tab="arch"]');
    const ar = await P.$$eval('.gc-mm-row', r => r.map(x => x.innerText));
    ok('🚫 Archived tab shows it with ↩ Undo', ar.length === 1 && /Undo/.test(ar[0]) && /Bait Town/.test(ar[0]), ar);
    await P.click('[data-ar-undo]'); await P.waitForTimeout(100);
    const w2 = await P.evaluate(() => window.__writes);
    ok('↩ Undo → back to Waiting (done false)', w2.length === 2 && w2[1][2].done === false, w2);
    await P.click('[data-ar-tab="placed"]');
    const pl = await P.$$eval('.gc-mm-row', r => r.map(x => x.innerText));
    ok('Placed tab: the PO-placed receipt with why', pl.length === 1 && /On Hollis Reroof/.test(pl[0]) && /Placed by PO A101/.test(pl[0]), pl);
    if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'receipts-placed.png'), fullPage: true });
    await P.selectOption('[data-ar-to]', 'P3'); await P.click('[data-ar-move]');
    const e = await P.evaluate(() => window.__CRM.expenses[0]);
    ok('↪ Move to another job → on Quill Porch, the old placement kept in e.moves', e.pid === 'P3' && e.po === 'K552' && e.moves.length === 1 && e.moves[0].from === 'P1' && e.moves[0].fromPo === 'A101', e);
    /* ✅ Confirm on a waiting one → an expense with the mailbox it came from */
    await P.click('[data-ar-tab="wait"]');
    await P.click('.gc-mm-row[data-i="0"] [data-mm-read]');
    await P.click('.gc-mm-row[data-i="0"] [data-mm-ok]');
    const e2 = await P.evaluate(() => window.__CRM.expenses.find(x => x.id === 'EXPM-a1'));
    ok('✅ Confirm → the expense (amount read, suggested job, source names the mailbox)', e2 && e2.pid === 'P2' && e2.amt === 42.77 && /Pat's e-mail/.test(e2.source), e2);
  }
  ok('no page errors' + tag, errs.length === 0, errs);
  await P.close();
}
await browser.close();
const f = R.filter(x => !x).length;
console.log((R.length - f) + ' passed, ' + f + ' failed');
if (f) process.exitCode = 1;
