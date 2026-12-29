// test_ACCTUI.mjs [build-dir] [shot-dir] — patch ACCTUI, in the browser (owner 12/9 on the desktop Accounting page: "This needs a
// reworking. Nothing makes sense, hard to navigate, and ugly."). Offline harness (stubbed cloud), made-up data only (acctsimple_world.mjs).
//   N. ONE navigation: one header row (search · year · ➕ Add) and one tab bar (Home · Money in · Money out · Match · Job profit ·
//      Profit & loss · Next 8 weeks · Tools); the old tiles / tabs / "Also:" / "More tools" rows / navy card are not shown.
//   R. every old tool is still reachable from the new layout (the real button, or the same function), and does its thing.
//   C. ONE match count: the tab badge, the Questions filter and the Home card show the same number as ✅ Match & approve's questions.
//   S. no unstyled browser-default button, no navy, on every tab.
//   G. by role: the office sees the same layout (its buttons by its role, as before); a phone keeps the simple version.  Z. no pop-ups, no page errors.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
import * as WD from './acctsimple_world.mjs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); } };
const OFFICE = 'office@grayco-cs.com', ADMIN = 'wjohnson@grayco-cs.com';
H.resetCloud();
H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
H.cset('projects', WD.PROJECTS()); H.cset('customers', WD.CUSTOMERS()); H.cset('subs', WD.SUBS()); H.cset('vendors', WD.VENDORS()); H.cset('invs', WD.INVS());
H.cset('expenses', []); H.cset('gc_automation_pause', { paused: false });
H.onFn('bid-inbox', ({ query }) => query.moneymail ? { ok: true, list: [], done: {} } : { ok: true, configured: false, items: [], rows: [], list: [] });

/* what a person can see in #gck-root */
const VIS = () => { window.__vis = el => { if (!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden]'); }; };
async function openAcct(A){
  await H.waitFor(A, () => !!(window._crm && window._setView && window._gcAcctSimple && window._gcAcctUI), null, 90000);
  await A.ev(() => window._setView('taxcenter'));
  await H.waitFor(A, () => !!document.getElementById('acu-nav') && !!document.getElementById('mok-btn') && document.getElementById('gck-root').classList.contains('acu-on'), null, 40000);
  await A.ev(VIS); await H.sleep(2500);
}
const go = (A, k) => A.ev(k => window._gcAcctUI.go(k), k).then(() => H.sleep(700));
const sub = (A, k) => A.ev(k => window._gcAcctUI.sub(k), k).then(() => H.sleep(900));
const click = async (A, sel) => { await A.page().click(sel, { timeout: 8000 }); await H.sleep(600); };
const state = A => A.ev(() => window._gcAcctUI.state());
/* every visible button: browser default look? navy anywhere? */
const look = A => A.ev(() => {
  const r = document.getElementById('gck-root'), bad = [], navy = [];
  const rgb = c => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || ''); return m && (m[4] === undefined || +m[4] > 0.3) ? [+m[1], +m[2], +m[3]] : null; };
  const isNavy = c => { const x = rgb(c); return !!x && (0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]) < 70 && x[2] - x[0] > 40 && x[2] - x[1] > 20; };
  r.querySelectorAll('button').forEach(b => { if (!window.__vis(b)) return; const cs = getComputedStyle(b); if (cs.backgroundColor === 'rgb(239, 239, 239)' || /outset/.test(cs.borderTopStyle)) bad.push((b.textContent || '').trim().slice(0, 40)); });
  [r].concat([...r.querySelectorAll('*')]).forEach(el => { if (!window.__vis(el)) return; const cs = getComputedStyle(el); if (isNavy(cs.backgroundColor) || /gradient/.test(cs.backgroundImage) && /rgb\((1[0-9]|[0-9]|2[0-9]|3[0-9]), (2[0-9]|3[0-9]|4[0-9]|5[0-9]), (5[0-9]|6[0-9]|7[0-9])\)/.test(cs.backgroundImage)) navy.push(el.tagName + '#' + el.id + '.' + String(el.className).slice(0, 30) + ' ' + (el.textContent || '').trim().slice(0, 30)); });
  return { bad, navy };
});

console.log('N. one navigation (admin, desktop 1440)');
const A = await H.computer('admin', { build: BUILD });
await H.signIn(A, ADMIN, 60000);
await openAcct(A);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctui_after_home.png' });
const nav = await A.ev(() => {
  const v = window.__vis, r = document.getElementById('gck-root'), t = s => (s.textContent || '').trim().replace(/\s+/g, ' ');
  const shown = sel => [...r.querySelectorAll(sel)].filter(v).map(t);
  return { tabs: shown('#acu-nav .acu-t').map(x => x.replace(/\s*\d+$/, '')), navs: [...r.querySelectorAll('[role="tablist"]')].filter(v).length,
    old: { bar: v(document.getElementById('gas-bar')), ktabs: v(document.getElementById('gck-tabs')), also: v(document.getElementById('gas-more')), more: v(document.getElementById('gck-more')), oh: v(document.getElementById('_gcOhCard')),
      lump: shown('.gc-lumpbar button').length, csv: shown('.gck-tools [data-act="csv"],.gck-tools [data-act="print"]').length, mok: v(document.getElementById('mok-btn')) },
    words: shown('button,span,div').filter(x => /^(More tools|Also:|⬆ Upload from QuickBooks · receipts)/.test(x)).length,
    head: { q: v(document.getElementById('gck-q')), y: v(document.getElementById('gck-range')), add: v(document.getElementById('acu-addbtn')), imports: shown('#gc-money-acct button,#gc-ss-acct,#gc-bulkdrop-acct,#acu-add-up').length,
      row: (() => { const ys = ['gck-q', 'gck-range', 'acu-addbtn'].map(id => Math.round(document.getElementById(id).getBoundingClientRect().top)); return ys.every(y => Math.abs(y - ys[0]) < 4); })() },
    cards: shown('#gck-body .gck-grid > .gck-card h3') };
});
/* patch CASHFLOW added 📈 Cash forecast (admins and, by OFFICEFULL, the office) between Next 8 weeks and Tools */
ok(JSON.stringify(nav.tabs) === JSON.stringify(['🏠 Home', '⬇ Money in', '⬆ Money out', '✅ Match', '🏗 Job profit', '💰 Profit & loss', '📈 Cash forecast', '💰 Budgets', '🧰 Tools']) && nav.navs === 1, 'N1 one tab bar: Home · Money in · Money out · Match · Job profit · Profit & loss · Cash forecast · Budgets · Tools (Next 8 weeks: hidden, patch MENUTIDY — Search tabs opens it)', nav);
ok(Object.values(nav.old).every(x => !x) && !nav.words, 'N2 the old layers are not shown: big tiles, the old tabs, "Also:", "More tools:", the navy overhead card, the unstyled row, CSV / Print in the header', nav.old);
ok(nav.head.q && nav.head.y && nav.head.add && nav.head.row && nav.head.imports === 0, 'N3 one header row: search · year · ➕ Add (its menu closed)', nav.head);
ok(nav.cards.length === 6 && /Cash today/i.test(nav.cards[0]) && /Money coming in/i.test(nav.cards[1]) && /Collections/i.test(nav.cards[2]) && /Bills due/i.test(nav.cards[3]) && /Match queue/i.test(nav.cards[4]) && /Monthly overhead/i.test(nav.cards[5]), 'N4 Home: 6 clean cards — Cash today · Money coming in · Collections · Bills due · Match queue · Monthly overhead', nav.cards);

console.log('C. one match count');
const counts = async () => A.ev(() => {
  const q = window._gcMatchOkUI.questions().filter(x => !x.skipped).length;
  const shown = [...document.querySelectorAll('#gck-root [data-acu-n]')].filter(window.__vis).map(e => +e.textContent);
  const other = [...document.querySelectorAll('#gck-matchcnt,#mok-btn,[data-gas-n],[data-gas-a],#mok .mok-tabs')].filter(window.__vis).length;
  return { q, shown, other };
});
/* ✅ Match & approve keeps its count for up to 20 s between reads: wait for it to settle, then every number shown must agree */
await H.waitFor(A, () => { const q = window._gcMatchOkUI.questions().filter(x => !x.skipped).length; return q > 0 && [...document.querySelectorAll('#gck-root [data-acu-n]')].filter(window.__vis).every(e => +e.textContent === q); }, null, 30000);
let C = await counts();
ok(C.q > 0 && C.shown.length === 2 && C.shown.every(n => n === C.q) && !C.other, 'C1 Home: the tab badge and the Match queue card show the same number as the questions waiting (' + C.q + ')', C);
await click(A, '#acu-nav [data-acu-go="match"]');
C = await counts();
const m1 = await A.ev(() => ({ mok: window.__vis(document.getElementById('mok')), st: window._gcAcctUI.state(), on: [...document.querySelectorAll('#acu-msub .acu-f.on')].map(b => b.getAttribute('data-acu-sub')), f: [...document.querySelectorAll('#acu-msub .acu-f')].filter(window.__vis).map(b => b.getAttribute('data-acu-sub')) }));
ok(m1.mok && m1.st.cur === 'match' && m1.on[0] === 'q' && C.shown.length === 2 && C.shown.every(n => n === C.q) && !C.other, 'C2 Match opens the one queue (Questions); its filter and the tab badge show the same count', { m1, C });
ok(JSON.stringify(m1.f) === JSON.stringify(['q', 'done', 'wrong', 'auto', 'old', 'classic', 'rules', 'pnl']), 'C3 the old lists are filters inside Match: Questions · Filed by the CRM · Wrong job? (QBJOB) · Upload review (auto-matched) · Upload rows (old list) · Duplicates & approvals · Rules · P&L check', m1.f);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctui_after_match.png' });
const L1 = await look(A); ok(!L1.bad.length && !L1.navy.length, 'S1 Match: no unstyled button, no navy', L1);
/* each filter shows its list */
const fl = {};
for (const k of ['done', 'auto', 'old', 'classic', 'rules', 'pnl', 'q']) {
  await click(A, '#acu-msub [data-acu-sub="' + k + '"]');
  fl[k] = await A.ev(() => { const v = window.__vis; let mt = ''; try { mt = window._gcMatchOkUI.state().UI.tab; } catch (e) {} return { st: window._gcAcctUI.state(), mok: v(document.getElementById('mok')) && document.getElementById('gck-root').classList.contains('mok-on'), mt, gas: v(document.getElementById('gas-needs')) ? (document.querySelector('#gas-needs [data-gas-tab].on') || {}).getAttribute?.('data-gas-tab') || 'x' : '', body: v(document.getElementById('gck-body')), ktab: (document.querySelector('#gck-tabs .gck-tab.on') || {}).getAttribute?.('data-tab'), n: [...document.querySelectorAll('#gck-root [data-acu-n]')].filter(window.__vis).map(e => +e.textContent) }; });
}
ok(fl.done.mok && fl.done.mt === 'done' && fl.rules.mok && fl.rules.mt === 'rules' && fl.pnl.mok && fl.pnl.mt === 'pnl' && fl.q.mok && fl.q.mt === 'q', 'R1 Match → Filed by the CRM · Rules · P&L check · Questions open those parts of ✅ Match & approve', fl);
ok(fl.auto.gas === 'auto' && !fl.auto.body && fl.old.gas === 'needs' && !fl.old.body && fl.auto.st.sub === 'auto' && fl.old.st.sub === 'old', 'R2 Match → Upload review / Upload rows open the auto-matched review and the old Needs a match list (inline)', { auto: fl.auto, old: fl.old });
ok(fl.classic.body && fl.classic.ktab === 'k_match' && !fl.classic.mok && fl.classic.st.sub === 'classic', 'R3 Match → Duplicates & approvals opens the classic To Match list', fl.classic);
ok(Object.values(fl).every(x => x.n.every(n => n === C.q)), 'C4 on every filter, every count shown is the same number', Object.fromEntries(Object.entries(fl).map(([k, x]) => [k, x.n])));
await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(800);
ok((await state(A)).cur === 'match', 'C5 another screen that opens the old list (a link, a button elsewhere) lands on the Match tab', await state(A));

console.log('R. every old tool reachable');
/* spies: the functions the old buttons call */
await A.ev(() => {
  window.__calls = [];
  const spy = (o, k, n) => { if (o && typeof o[k] === 'function') { o[k] = function(){ window.__calls.push(n); }; o[k].__qbcsv = true; } };   /* __qbcsv: QBCSV's hook re-wraps an unmarked _gcOpenQbCsvImport (the real button opens its sheet picker) and would replace the spy */
  spy(window._gcQbCheck, 'open', 'qbcheck'); spy(window, '_gcOpenQbCsvImport', 'qbpreview'); spy(window._gcSupStmt, 'open', 'stmts'); spy(window, '_gcOpenOverhead', 'overhead');
  spy(window.gcExpCenter, 'open', 'expcenter'); spy(window._gcVendorAcct, 'list', 'accts'); spy(window._gcVendorAcct, 'week', 'week');
  window.print = () => window.__calls.push('print');
});
const calls = () => A.ev(() => window.__calls.slice());
/* Money in / Money out: the tab's own buttons */
await click(A, '#acu-nav [data-acu-go="in"]');
const tin = await A.ev(() => ({ st: window._gcAcctUI.state(), tab: (document.querySelector('#gck-tabs .gck-tab.on') || {}).getAttribute?.('data-tab'), body: window.__vis(document.getElementById('gck-body')), b: [...document.querySelectorAll('#gck-root .gc-lumpbar button, #acu-acts button')].filter(window.__vis).map(b => b.textContent.trim()) }));
ok(tin.st.cur === 'in' && tin.tab === 'k_in' && tin.body && tin.b.some(t => /Record one payment for several invoices/.test(t)) && tin.b.some(t => /Lump-sum payments/.test(t)) && tin.b.some(t => /Invoices page/.test(t)) && tin.b.length === 3, 'R4 Money in: the money-in list + 💰 Record one payment for several invoices · 🗂 Lump-sum payments · 📄 Invoices page', tin);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctui_after_moneyin.png' });
const L2 = await look(A); ok(!L2.bad.length && !L2.navy.length, 'S2 Money in: no unstyled button, no navy', L2);
await click(A, '#gck-root .gc-lumpbar [data-lump="receive"]');
const recv = await A.ev(() => [...document.querySelectorAll('h2')].filter(window.__vis).map(h => h.textContent).join(' | '));
ok(/Record one payment for several invoices/.test(recv), 'R6 💰 Record one payment for several invoices opens', recv);
await A.page().keyboard.press('Escape'); await A.ev(() => document.querySelectorAll('.lp-ov,.gc-lp-ov,[data-lp-ov]').forEach(x => x.remove()));
await A.ev(() => { [...document.querySelectorAll('[data-lp="close"],[data-lp="x"]')].forEach(b => b.click()); }); await H.sleep(400);
await go(A, 'out');
const tout = await A.ev(() => ({ st: window._gcAcctUI.state(), tab: (document.querySelector('#gck-tabs .gck-tab.on') || {}).getAttribute?.('data-tab'), body: window.__vis(document.getElementById('gck-body')), b: [...document.querySelectorAll('#gck-root .gc-lumpbar button, #acu-acts button')].filter(window.__vis).map(b => b.textContent.trim()) }));
ok(tout.st.cur === 'out' && tout.tab === 'k_out' && tout.body && ['Pay several invoices at once', "This week's supplier checks", 'Vendor accounts', 'Lump-sum payments'].every(w => tout.b.some(t => t.includes(w))) && tout.b.length === 4, 'R7 Money out: the bills + 💵 Pay several invoices at once · 🧾 This week\'s supplier checks · 📒 Vendor accounts · 🗂 Lump-sum payments', tout);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctui_after_moneyout.png' });
const L3 = await look(A); ok(!L3.bad.length && !L3.navy.length, 'S3 Money out: no unstyled button, no navy', L3);
await click(A, '#gck-root .gc-lumpbar [data-lump="accts"]'); await click(A, '#gck-root .gc-lumpbar [data-lump="week"]');
ok((await calls()).includes('accts') && (await calls()).includes('week'), 'R8 📒 Vendor accounts and 🧾 This week\'s supplier checks open', await calls());
await A.ev(() => { [...document.querySelectorAll('[data-lp="close"],[data-lp="x"]')].forEach(b => b.click()); }); await H.sleep(300);
/* the other tabs */
for (const [k, t] of [['jobs', 'k_jobs'], ['pnl', 'k_pnl'], ['w8', 'k_w8'], ['home', 'k_home']]) {
  if (k === 'w8') { await A.ev(() => window._gcTabVisOpen('dom:tidy:acct:k_w8')); await H.sleep(1200); } else await click(A, '#acu-nav [data-acu-go="' + k + '"]');   /* MENUTIDY: Next 8 weeks opens from Search tabs */
  const x = await A.ev(() => ({ st: window._gcAcctUI.state(), tab: (document.querySelector('#gck-tabs .gck-tab.on') || {}).getAttribute?.('data-tab'), body: window.__vis(document.getElementById('gck-body')) }));
  ok(x.st.cur === k && x.tab === t && x.body, 'R9 ' + k + ' → the ' + t + ' section', x);
  const Lk = await look(A); ok(!Lk.bad.length && !Lk.navy.length, 'S4 ' + k + ': no unstyled button, no navy', Lk);
}
/* a Home card still opens its section */
await click(A, '#gck-body .gck-card[data-tab="k_in"]');
ok((await state(A)).cur === 'in', 'R10 a Home card (Money coming in) opens Money in, and the tab bar follows', await state(A));
await go(A, 'home');
await click(A, '#acu-mcard');
ok((await state(A)).cur === 'match' && (await state(A)).sub === 'q', 'R11 the Match queue card opens Match', await state(A));
await go(A, 'home');
await click(A, '#acu-ohcard');
ok((await calls()).includes('overhead'), 'R12 the Monthly overhead card opens the overhead detail (as the navy card did)', await calls());
await A.ev(() => { const x = document.getElementById('_gcOhOverlay') || document.querySelector('[id*="Overhead"][style*="fixed"]'); if (x) x.remove(); });
/* ➕ Add: the real import buttons, inline */
await click(A, '#acu-addbtn');
const add = await A.ev(() => { const v = window.__vis, tools = document.querySelector('#gck-root .gck-tools'); const items = ['#acu-add-up', '#gc-bulkdrop-acct', '#gc-money-acct [data-mn="import"]', '#gc-money-acct [data-mn="bank"]', '#gc-ss-acct'].map(s => { const e = document.querySelector(s); return { s, v: v(e), inRow: !!(e && tools.contains(e)), pos: e ? getComputedStyle(e).position : '' }; });
  return { items, txt: items.map(i => (document.querySelector(i.s) || {}).textContent), view: localStorage.getItem('grayco_view') }; });
ok(add.items.every(i => i.v && i.inRow && i.pos !== 'fixed' && i.pos !== 'absolute'), 'R13 ➕ Add opens inline (no pop-up): ⬆ Upload from QuickBooks · 📥 Drop invoices & receipts · 💳 Import card statement · 🏦 Import bank statement · 🧾 Supplier statement', add);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctui_after_add.png' });
const L4 = await look(A); ok(!L4.bad.length && !L4.navy.length, 'S5 ➕ Add: no unstyled button, no navy', L4);
const [fc] = await Promise.all([A.page().waitForEvent('filechooser', { timeout: 8000 }).catch(() => null), A.page().click('#acu-add-up')]);
ok(!!fc && fc.isMultiple(), 'R14 ⬆ Upload from QuickBooks opens the file picker (many files)', { fc: !!fc });
await H.sleep(500);
ok(!(await state(A)).add, 'R15 a pick closes the ➕ Add menu', await state(A));
await click(A, '#acu-addbtn'); await click(A, '#gc-money-acct [data-mn="import"]');
const card = await A.ev(() => [...document.querySelectorAll('b,h2,h3')].filter(window.__vis).some(b => /Import card statement/.test(b.textContent) && !b.closest('#gck-root')));
ok(card, 'R16 💳 Import card statement opens its window');
await A.page().keyboard.press('Escape'); await A.ev(() => { [...document.querySelectorAll('[data-c="x"]')].forEach(b => b.click()); }); await H.sleep(400);
const reach = await A.ev(() => ({ bank: !!document.querySelector('#gc-money-acct [data-mn="bank"]'), ss: !!document.getElementById('gc-ss-acct'), drop: !!document.getElementById('gc-bulkdrop-acct') }));
ok(reach.bank && reach.ss && reach.drop, 'R17 🏦 Import bank statement · 🧾 Supplier statement · 📥 Drop invoices & receipts are the same buttons as before (kept in the ➕ Add menu)', reach);
/* Tools: everything rare */
await click(A, '#acu-nav [data-acu-go="tools"]');
const tl = await A.ev(() => ({ st: window._gcAcctUI.state(), b: [...document.querySelectorAll('#acu-tools button')].filter(window.__vis).map(b => b.textContent.trim()), body: window.__vis(document.getElementById('gck-body')) }));
const want = ['QuickBooks import with preview', 'QuickBooks ↔ CRM', 'Supplier statements', 'Statement e-mails', 'Reports', 'Est vs Actual', 'Tax Center', 'Expense Center', 'CSV', 'Print'], old = ['Classic overview', 'Classic P&L', 'Transactions'];   /* the 3 old screens: hidden (patch MENUTIDY), Search tabs opens them */
ok(tl.st.cur === 'tools' && !tl.body && want.every(w => tl.b.some(t => t.includes(w))) && !old.some(w => tl.b.includes(w)), 'R18 Tools lists every rare tool: QuickBooks import with preview · QuickBooks ↔ CRM · Supplier statements · Statement e-mails · Reports · Est vs Actual · Tax Center · Expense Center · CSV · Print', tl);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/acctui_after_tools.png' });
const L5 = await look(A); ok(!L5.bad.length && !L5.navy.length, 'S6 Tools: no unstyled button, no navy', L5);
for (const [sel, want] of [['[data-acu-do="gas:qbpreview"]', 'qbpreview'], ['[data-acu-do="gas:qbcheck"]', 'qbcheck'], ['[data-acu-do="gas:stmts"]', 'stmts'], ['[data-more="gcexpenses"]', 'expcenter']]) {
  await click(A, '#acu-tools ' + sel);
  ok((await calls()).includes(want), 'R19 Tools → ' + want + ' opens', await calls());
}
await click(A, '#acu-tools [data-act="print"]');
ok((await calls()).includes('print'), 'R20 Tools → 🖨 Print prints', await calls());
const [dl] = await Promise.all([A.page().waitForEvent('download', { timeout: 8000 }).catch(() => null), A.page().click('#acu-tools [data-act="csv"]')]);
ok(!!dl, 'R21 Tools → ⬇ CSV downloads the spreadsheet', { dl: !!dl });
await click(A, '#acu-tools [data-acu-do="gas:senders"]');
const snd = await A.ev(() => ({ st: window._gcAcctUI.state(), ta: window.__vis(document.getElementById('gas-senders')) }));
ok(snd.ta && snd.st.cur === 'tools', 'R22 Tools → 📧 Statement e-mails shows the list of statement e-mails (inline, Tools stays)', snd);
for (const k of ['overview', 'pnl', 'cctrans', 'reports', 'estvactual', 'tax']) {
  if (/^(overview|pnl|cctrans)$/.test(k)) { await A.ev(k => window._gcTabVisOpen('dom:tidy:acct:' + k), k); await H.sleep(1200); } else await click(A, '#acu-tools [data-more="' + k + '"]');
  const x = await A.ev(k => ({ st: window._gcAcctUI.state(), on: !!document.querySelector('#gck-more .gck-mt.on[data-more="' + k + '"]'), btn: !!document.querySelector('#acu-tools [data-more="' + k + '"].on') }), k);
  ok(x.st.cur === 'tools' && x.on && x.btn, 'R23 Tools → ' + k + ' opens that classic screen (Tools stays the tab)', x);
}
await go(A, 'home');
ok((await state(A)).cur === 'home' && (await A.ev(() => window.__vis(document.querySelector('#gck-body .gck-grid')))), 'R24 Home brings the cards back', await state(A));
/* last (it leaves Accounting): 📄 Invoices page = the old "Invoices" tile */
await go(A, 'in');
await click(A, '#acu-acts [data-acu-do="gas:invoices"]'); await H.sleep(800);
ok(await A.ev(() => localStorage.getItem('grayco_view') === 'invoices'), 'R5 Money in → 📄 Invoices page opens the Invoices page (the old "Invoices" tile)', await A.ev(() => localStorage.getItem('grayco_view')));
ok(!A.dialogs.length && !A.errs.length, 'Z1 no pop-ups, no page errors (admin)', { d: A.dialogs, e: A.errs.slice(0, 3) });

console.log('G. by role and size');
const B = await H.computer('office', { build: BUILD });
await H.signIn(B, OFFICE, 60000);
await openAcct(B);
const ob = await B.ev(() => ({ tabs: [...document.querySelectorAll('#acu-nav .acu-t')].filter(window.__vis).length, cash: window.__vis(document.getElementById('gck-cash')), cards: [...document.querySelectorAll('#gck-body .gck-grid > .gck-card')].filter(window.__vis).length, add: !!document.getElementById('acu-add-up') }));
ok(ob.tabs === 8 /* incl. 📈 Cash forecast (patch CASHFLOW + OFFICEFULL); Next 8 weeks is hidden (MENUTIDY) */ && ob.cash && ob.cards === 6 && ob.add, 'G1 the office: the same tab bar, ➕ Add and the same 6 cards (💵 Cash today is for the owners and the office, as before)', ob);
const LB = await B.ev(() => { const q = window._gcMatchOkUI.questions().filter(x => !x.skipped).length; return { q, n: [...document.querySelectorAll('#gck-root [data-acu-n]')].filter(window.__vis).map(e => +e.textContent) }; });
ok(LB.n.length === 2 && LB.n.every(n => n === LB.q), 'G2 the office sees one match count too', LB);
ok(!B.dialogs.length && !B.errs.length, 'Z2 no pop-ups, no page errors (office)', { d: B.dialogs, e: B.errs.slice(0, 3) });
await B.close();
const P = await H.computer('phone', { build: BUILD, mobile: true });
await H.signIn(P, OFFICE, 60000);
await H.waitFor(P, () => !!(window._crm && window._setView && window._gcAcctUI), null, 90000);
await P.ev(() => window._setView('taxcenter'));
await H.waitFor(P, () => !!document.getElementById('gas-bar'), null, 40000); await H.sleep(2500); await P.ev(VIS);
const ph = await P.ev(() => ({ on: document.getElementById('gck-root').classList.contains('acu-on'), nav: window.__vis(document.getElementById('acu-nav')), bar: window.__vis(document.getElementById('gas-bar')) }));
ok(!ph.on && !ph.nav && ph.bar, 'G3 a phone keeps its simple version (the new layout is desktop only)', ph);
if (SHOTS) await P.page().screenshot({ path: SHOTS + '/acctui_after_phone.png' });
await P.close();
await A.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
