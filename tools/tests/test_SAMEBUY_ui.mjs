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
ok('index.html has the receipts + same-purchase code', /function sbSweep\(force\)/.test(AR) && JO && PO);
const STUB = `
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); } function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var CRM = window.__CRM; function crm(){ return CRM; } function projects(){ return arr(CRM.projects); }
function myName(){ return 'Brittany Demo'; } function nowIso(){ return new Date().toISOString(); } function today(){ return nowIso().slice(0, 10); }
function later(f, ms){ return setTimeout(f, ms); } function paintMM(){} function moneyPerson(){ return window.__MP !== false; }
function me(){ return window.__ME || { name: 'Brittany Demo', role: 'Office' }; } function isMM(){ return false; } function css(){}
var MM = { list: [], done: {} };
function mapWrite(k, id, v){ return Promise.resolve(null); }
W._setExpenses = function(f){ window.__W = (window.__W || 0) + 1; CRM.expenses = f(CRM.expenses); };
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
  await P.addScriptTag({ content: '(function(){' + STUB + JO + '\n' + PO + '\n' + AR + '\nwindow.__open = openReceipts; window.__sweep = sbSweep; window.__tab = function(t){ AR_TAB = t; }; window.__move = openMove; window.__movable = arMovable; window.__staff = arStaff; })();' });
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
  await P.evaluate(() => { window.__sweep(true); });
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

/* ── patch SAMEBUY2: no timer — on change / on open; any staff ↪ Move; the old detector folded in (archive, never delete); dropped statements ── */
const LOOP = cut('function loop(){\n  try {\n    if (D.hidden) return;', 'RI.call(W, loop, 1500);');
ok('no timer: the To-Do tick no longer runs the same-purchase check, and no 30-second throttle is left', LOOP && !/sbSweep/.test(LOOP) && !/SB_AT/.test(html), LOOP.slice(0, 200));
ok('it is wired to the CRM\'s own state-change hook (window.__gcCrmBox) and to opening 📧 Receipts', /W\.__gcCrmBox = function\(o\)\{ var r = typeof prev === 'function' \? prev\(o\) : o; try \{ if \(o && o\.expenses && o\.expenses !== SB_LAST\)/.test(AR) && /function openReceipts\(\)\{\n  try \{ sbSweep\(true\); \}/.test(AR));
{ const { P, errs } = await pageWith(true);
  await P.evaluate(() => window.__gcCrmBox({ expenses: window.__CRM.expenses }));
  await P.waitForTimeout(700);
  let E = await P.evaluate(() => window.__CRM.expenses);
  ok('a change to the expenses (the state hook) → the check runs: the sure copy archived, linked', E.find(e => e.id === 'E-photo').archived === true && E.find(e => e.id === 'E-photo')._dupOf === 'EXPM-1', E.find(e => e.id === 'E-photo'));
  const w1 = await P.evaluate(() => window.__W);
  await P.evaluate(() => { window.__gcCrmBox({ expenses: window.__CRM.expenses }); window.__gcCrmBox({ expenses: window.__CRM.expenses.slice() }); });
  await P.waitForTimeout(700);
  ok('its own write does not start it again (no loop: nothing left to change → no write)', (await P.evaluate(() => window.__W)) === w1, [w1, await P.evaluate(() => window.__W)]);
  await P.evaluate(() => { window.__CRM.expenses = window.__CRM.expenses.concat([{ id: 'E-qb', vendor: 'The Home Depot', amt: 81.23, date: '2026-12-10', invNum: 'H0101-202020', pid: 'P1', status: 'pending', enteredAt: '2026-12-13T10:00:00Z', source: 'QuickBooks' }]); window.__gcCrmBox({ expenses: window.__CRM.expenses }); });
  await P.waitForTimeout(700);
  E = await P.evaluate(() => window.__CRM.expenses);
  ok('a later save (a QuickBooks import of the same receipt #) → archived on that change', E.find(e => e.id === 'E-qb').archived === true && E.find(e => e.id === 'E-qb')._dupOf === 'EXPM-1' && E.length === 5, E.find(e => e.id === 'E-qb'));
  ok('no page errors (state hook)', errs.length === 0, errs);
  await P.close(); }
{ const { P, errs } = await pageWith(true);
  ok('nothing runs before a change or an open (no timer)', await P.evaluate(() => new Promise(r => setTimeout(() => r(!window.__W), 1200))));
  await P.evaluate(() => window.__open());
  const ph = await P.evaluate(() => window.__CRM.expenses.find(e => e.id === 'E-photo'));
  ok('opening 📧 Receipts runs the check once', ph.archived === true, ph);
  ok('no page errors (open)', errs.length === 0, errs);
  await P.close(); }
{ const { P, errs } = await pageWith(true);
  const today = new Date().toISOString().slice(0, 10);
  await P.evaluate(([d]) => { window.__MP = false; window.__ME = { name: 'Fran Field', role: 'Field' };
    window.__CRM.expenses = [{ id: 'EXPM-m1', mailId: 'MM-m1', vendor: 'The Home Depot', amt: 81.23, date: d, pid: 'P1', status: 'pending', matchWhy: 'Placed by PO A101' },
      { id: 'EXPM-m2', mailId: 'MM-m2', vendor: 'Corner Store', amt: 12.00, date: d, pid: '', status: 'pending' },
      { id: 'E-hand', vendor: 'Lowe\'s', amt: 5, date: d, pid: 'P1', status: 'pending' },
      { id: 'EXPM-m3', mailId: 'MM-m3', vendor: 'Old Store', amt: 9, date: '2025-01-02', pid: 'P1', status: 'pending' }]; }, [today]);
  ok('a field person (role) may move; a sub may not', await P.evaluate(() => { const a = window.__staff(); window.__ME = { name: 'Sam Sub', role: 'Sub' }; const b = window.__staff(); window.__ME = { name: 'Fran Field', role: 'Field' }; return a && !b; }));
  await P.evaluate(() => window.__move());
  const rows = await P.$$eval('[data-ar-moveov] .gc-mm-row', r => r.map(x => x.innerText));
  ok('↪ E-mailed receipts on jobs: the e-mailed ones of the last 45 days only', rows.length === 2 && /Placed by PO A101/.test(rows.join('\n')) && /No job yet/.test(rows.join('\n')), rows);
  ok('no amounts for staff outside the office', !/\$/.test(rows.join('\n')), rows);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'staff-move-phone.png'), fullPage: true });
  await P.selectOption('[data-ar-moveov] .gc-mm-row[data-i="0"] [data-ar-to]', 'P2');
  await P.click('[data-ar-moveov] .gc-mm-row[data-i="0"] [data-ar-move]');
  const m = await P.evaluate(() => window.__CRM.expenses.find(e => e.id === 'EXPM-m1'));
  ok('↪ Move → on the new job, the old job kept in its history', m.pid === 'P2' && m.moves.length === 1 && m.moves[0].from === 'P1' && m.moves[0].to === 'P2', m);
  ok('the row says so', /Moved to Brent Kitchen/.test(await P.$eval('[data-ar-moveov] .gc-mm-row[data-i="0"] [data-mm-msg]', n => n.textContent)));
  await P.evaluate(() => { document.querySelector('[data-ar-moveov]').remove(); window.__ME = { name: 'Sam Sub', role: 'Sub' }; window.__move(); });
  ok('a sub gets no move window', !(await P.$('[data-ar-moveov]')));
  ok('phone width: no sideways scroll (move)', await P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  ok('no page errors (move)', errs.length === 0, errs);
  await P.close(); }
const OLD = cut('/* ===== Duplicate expense/charge detector', "console.log('[GC] Duplicate charge detector ready.');\n})();");
ok('the old duplicate detector: no Delete button, no navy, folded into the one check', OLD && !/>Delete</.test(OLD) && !/#0f1d2f/i.test(OLD) && /window\._gcSameBuy/.test(OLD), OLD.length);
{ const P = await browser.newPage(); const errs = []; P.on('pageerror', e => errs.push(String(e.message)));
  await P.setContent('<!doctype html><html><body></body></html>');
  await P.evaluate(c => { window._crm = c; window._setExpenses = function(f){ window._crm.expenses = typeof f === 'function' ? f(window._crm.expenses) : f; }; window._gcMeUser = function(){ return { name: 'Brittany Demo' }; }; }, JSON.parse(JSON.stringify(CRM)));
  await P.addScriptTag({ content: lib }); await P.addScriptTag({ content: OLD });
  const sets = await P.evaluate(() => window._gcFindDuplicateExpenses().map(s => s.map(e => e.id)));
  ok('its look-alike list comes from the one check (the sure pair + the maybe pair)', sets.length === 2 && sets.some(s => s.join() === 'EXPM-1,E-photo') && sets.some(s => s.join() === 'E-lw1,E-lw2'), sets);
  await P.evaluate(() => window._gcDeleteDuplicate('E-photo'));
  let E = await P.evaluate(() => window._crm.expenses);
  ok('its "Delete" now ARCHIVES (kept, linked to the one kept) — never deleted', E.length === 4 && E.find(e => e.id === 'E-photo').archived === true && E.find(e => e.id === 'E-photo')._dupOf === 'EXPM-1' && E.find(e => e.id === 'E-photo').status === 'duplicate', E.find(e => e.id === 'E-photo'));
  await P.evaluate(() => window._gcMergeDuplicateSet(encodeURIComponent(JSON.stringify(['E-lw1', 'E-lw2']))));
  E = await P.evaluate(() => window._crm.expenses);
  ok('its merge keeps one and archives the other (nothing dropped)', E.length === 4 && E.find(e => e.id === 'E-lw2').archived === true && E.find(e => e.id === 'E-lw2')._dupOf === 'E-lw1' && !E.find(e => e.id === 'E-lw1').archived, E.filter(e => /lw/.test(e.id)));
  ok('the count is 0 once both are settled', await P.evaluate(() => window._gcDuplicateExpenseCount()) === 0);
  ok('no page errors (old detector)', errs.length === 0, errs);
  await P.close(); }
ok('the dashboard\'s 👯 duplicate-charges alert opens ⚠ Same purchase? and says archive', /a\._action==="dupes"\?'onclick="\(window\._gcOpenSameBuy\|\|window\._gcOpenDuplicates\)\(\)" '/.test(html) && /Tap to review — archive the extra or keep both/.test(html) && !/delete the extra or merge into one/.test(html));
ok('📥 a dropped statement goes as kind "statement" and shows as 🏦 kept, never booked', /kind: it\.aiKind === 'statement' \? 'statement' : it\.read \? it\.kind : 'other'/.test(html) && /if \(rec && rec\.kind === 'statement'\) return stmtOut\(rec\);/.test(html) && /\['statement', '🏦'\]/.test(html));
await browser.close();
const f = R.filter(x => !x).length;
console.log((R.length - f) + ' passed, ' + f + ' failed');
if (f) process.exitCode = 1;
