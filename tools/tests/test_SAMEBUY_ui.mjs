/* patch SAMEBUY tests (browser): node tools/tests/test_SAMEBUY_ui.mjs [build-dir] [shot-dir] — made-up data only.
   index.html's OWN gc-patch-samebuy (window._gcSameBuy) + the 📧 Receipts code (cut from the OWNERTODO block) in a stubbed page:
   the same-purchase sweep archives the SURE second copy (kept, linked: _dupOf) and flags the MAYBE one; "⚠ Same purchase?" tab →
   Not the same (remembered) / ↩ restore; with ⚡ off nothing is archived (flag only); the page carries samebuy.js word for word. */
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const PW = require('playwright');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const lib = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/samebuy.js'), 'utf8').trimEnd();
const sup = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/suppliers.js'), 'utf8').trimEnd();
console.log('SAMEBUY (browser)');
ok('the page carries samebuy.js word for word (gc-patch-samebuy)', html.indexOf('<script id="gc-patch-samebuy">\n' + lib + '\n</script>') >= 0);
ok('the page carries suppliers.js word for word (gc-patch-suppliers)', html.indexOf('<script id="gc-patch-suppliers">\n' + sup + '\n</script>') >= 0);
ok('a bank statement never becomes a supplier statement draft', /x\.kind === 'statement' && x\.stmt && !x\.bank/.test(html));
const cut = (a, b) => { const i = html.indexOf(a); if (i < 0) return ''; const j = html.indexOf(b, i); return j < 0 ? '' : html.slice(i, j + b.length); };
const AR = cut('/* patch ALLRECEIPTS: which GrayCo mailbox', 'function si0(x){ return !!(x && x.si && x.si.read && x.si.read.total > 0); }');
const JO = cut('function jobOptions(sel){\n  return \'<option value="">— pick the job —</option>\'', "}).join('');\n}");
const PO = cut('function poMatch(text){', '  return best;\n}');
ok('index.html has the receipts + same-purchase code', /function sbSweep\(\)/.test(AR) && JO && PO);
const STUB = `
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); } function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var CRM = window.__CRM; function crm(){ return CRM; } function projects(){ return arr(CRM.projects); }
function myName(){ return 'Brittany Demo'; } function nowIso(){ return new Date().toISOString(); } function today(){ return nowIso().slice(0, 10); }
function later(f, ms){ setTimeout(f, ms); } function paintMM(){} function moneyPerson(){ return true; }
var MM = { list: [], done: {} };
function mapWrite(k, id, v){ return Promise.resolve(null); }
W._setExpenses = function(f){ CRM.expenses = f(CRM.expenses); };
W._gcAutoOn = function(k){ return window.__AUTO && k === 'mailed_invoice_booking'; };
`;
const EXPS = [
  { id: 'EXPM-1', vendor: 'The Home Depot', amt: 81.23, date: '2026-12-10', invNum: 'H0101-202020', pid: 'P1', status: 'pending', enteredAt: '2026-12-10T10:00:00Z', source: 'email:pat@grayco-cs.com mailbox' },
  { id: 'E-photo', vendor: 'HOME DEPOT #0999', amt: 81.23, date: '2026-12-10', ticketNo: 'H0101-202020', pid: 'P1', status: 'pending', enteredAt: '2026-12-10T12:00:00Z', source: 'receipt photo' },
  { id: 'E-lw1', vendor: 'Lowe\'s', amt: 21.88, date: '2026-12-11', pid: 'P2', status: 'pending', enteredAt: '2026-12-11T10:00:00Z', source: 'GrayCo Field' },
  { id: 'E-lw2', vendor: 'LOWES #0777', amt: 21.88, date: '2026-12-11', pid: 'P2', status: 'pending', enteredAt: '2026-12-11T11:00:00Z', source: 'QuickBooks' }
];
const CRM = { users: [], projects: [{ id: 'P1', name: 'Hollis Reroof', autoPO: 'A101', status: 'Active' }, { id: 'P2', name: 'Brent Kitchen', autoPO: 'T724', status: 'Active' }], expenses: EXPS };
const browser = await PW.chromium.launch();
async function pageWith(auto){
  const P = await browser.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; P.on('pageerror', e => errs.push(String(e.message)));
  await P.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>.gc-mm-ov{position:fixed;inset:0;display:flex;justify-content:center;align-items:flex-start;padding:12px;overflow:auto}.gc-mm-card{background:#fff;max-width:640px;width:100%;padding:16px;box-sizing:border-box}.gc-mm-row{border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-top:10px}</style></head><body></body></html>');
  await P.evaluate(([c, a]) => { window.__CRM = c; window.__AUTO = a; }, [JSON.parse(JSON.stringify(CRM)), auto]);
  await P.addScriptTag({ content: lib });
  await P.addScriptTag({ content: '(function(){' + STUB + JO + '\n' + PO + '\n' + AR + '\nwindow.__open = openReceipts; window.__sweep = sbSweep; window.__tab = function(t){ AR_TAB = t; }; })();' });
  return { P, errs };
}
{ const { P, errs } = await pageWith(true);
  await P.evaluate(() => window.__sweep());
  const E = await P.evaluate(() => window.__CRM.expenses);
  const ph = E.find(e => e.id === 'E-photo'), k = E.find(e => e.id === 'EXPM-1'), l2 = E.find(e => e.id === 'E-lw2');
  ok('⚡ on: the snapped photo of the e-mailed receipt (same #) → archived, linked to the first (kept, not counted twice)', ph.archived === true && ph._dupOf === 'EXPM-1' && ph.status === 'duplicate' && ph.statusWas === 'pending', ph);
  ok('the kept one notes the copy (sameAs)', (k.sameAs || []).some(x => x.id === 'E-photo'), k);
  ok('the QuickBooks copy (same vendor, amount, date; no #) → only flagged, never archived', l2.maybeDupOf === 'E-lw1' && !l2.archived, l2);
  ok('nothing deleted', E.length === 4);
  await P.evaluate(() => window.__open());
  await P.click('[data-ar-tab="same"]');
  const rows = await P.$$eval('.gc-mm-row', r => r.map(x => x.innerText));
  ok('⚠ Same purchase? lists the archived pair and the flagged pair', rows.length === 2 && rows.some(t => /Linked as the same purchase/.test(t)) && rows.some(t => /Same purchase\?/.test(t) && /QuickBooks/.test(t)), rows);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'same-purchase-phone.png'), fullPage: true });
  const idxMaybe = rows.findIndex(t => /QuickBooks/.test(t)), idxArch = rows.findIndex(t => /Linked as/.test(t));
  await P.click('.gc-mm-row[data-i="' + idxMaybe + '"] [data-sb-no]');
  await P.click('.gc-mm-row[data-i="' + idxArch + '"] [data-sb-undo]');
  const E2 = await P.evaluate(() => window.__CRM.expenses);
  const l2b = E2.find(e => e.id === 'E-lw2'), l1b = E2.find(e => e.id === 'E-lw1'), phb = E2.find(e => e.id === 'E-photo');
  ok('Not the same → remembered on both, the flag cleared', !l2b.maybeDupOf && l2b.notSameAs.includes('E-lw1') && l1b.notSameAs.includes('E-lw2'), [l2b, l1b]);
  ok('↩ restore → counted again, status back, never re-archived', phb.archived === false && !phb._dupOf && phb.status === 'pending' && phb.notSameAs.includes('EXPM-1'), phb);
  await P.evaluate(() => { window.__sweep(); });
  const ok2 = await P.evaluate(() => { const e = window.__CRM.expenses.find(x => x.id === 'E-photo'); return !e.archived; });
  ok('the next sweep leaves a restored pair alone', ok2);
  const wide = await P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok('phone width: no sideways scroll', wide);
  ok('no page errors', errs.length === 0, errs);
  await P.close(); }
{ const { P, errs } = await pageWith(false);
  await P.evaluate(() => window.__sweep());
  const ph = await P.evaluate(() => window.__CRM.expenses.find(e => e.id === 'E-photo'));
  ok('⚡ off: even a sure copy is only flagged for the office (nothing archived by itself)', !ph.archived && ph.maybeDupOf === 'EXPM-1' && /sure/.test(ph.maybeDupWhy), ph);
  ok('no page errors (⚡ off)', errs.length === 0, errs);
  await P.close(); }
await browser.close();
const f = R.filter(x => !x).length;
console.log((R.length - f) + ' passed, ' + f + ' failed');
if (f) process.exitCode = 1;
