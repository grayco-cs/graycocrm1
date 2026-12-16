// test_ACCTSIMPLE.mjs [build-dir] [shot-dir] — patch ACCTSIMPLE, in the browser, signed in as the OFFICE (owner 12/4: "so many shiny buttons
// on accounting can it be easier to use … she will be entering pdfs and csvs from quickbooks and what she enters need to automatically match";
// "all of accounting should be automatically matching in every way possible and approvals from office is double checking and fixing mistakes").
// Offline harness (stubbed cloud), made-up data only (tools/tests/acctsimple_world.mjs, tools/tests/fixtures/acctsimple/*).
//   L. the simple layout: 5 main actions + More tools (closed, remembered per person); nothing removed; admin the same.
//   U. every QuickBooks file through the ONE upload button: Invoice List, Transaction List by Customer, Received Payments, A/R Aging Summary,
//      Bill List, Unpaid Bills, a QuickBooks invoice PDF — matched by itself; re-uploading adds nothing; a part payment lands on its invoice;
//      a payment the Invoice List already counted is not counted twice; an overpayment waits.
//   N. Needs a match: pick a job / ✓ Confirm links it; ↩ Undo archives (never deletes) and puts it back; ✎ Fix is learned for next time.
//   S. supplier statements: PDF and CSV → drafts with lines matched to bills, the unmatched line in Needs a match, the same statement again →
//      nothing new, an e-mailed statement → a draft "📧 from e-mail", Pay statement marks each bill paid with one check #.
//   F. the monthly-statement check: never a sub (Q&A Construction), a supplier's statement-bill flagged INLINE (no overlay), "It is a real
//      separate bill" sticks.
//   Z. no pop-ups (alert / confirm), no page errors.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
import * as WD from './acctsimple_world.mjs';
import { pdfOf, ABC_STMT, QB_INV } from './acctsimple_pdf.mjs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } };
const FX = f => fs.readFileSync(path.join(BUILD, 'tools/tests/fixtures/acctsimple', f));
const OFFICE = 'office@grayco-cs.com', ADMIN = 'wjohnson@grayco-cs.com';

function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
  H.cset('projects', WD.PROJECTS()); H.cset('customers', WD.CUSTOMERS()); H.cset('subs', WD.SUBS()); H.cset('vendors', WD.VENDORS()); H.cset('invs', WD.INVS());
  H.cset('expenses', []); H.cset('gc_automation_pause', { paused: false });
}
async function openAcct(A){
  await H.waitFor(A, () => !!(window._crm && window._setView && window._gcAcctSimple), null, 90000);
  await A.ev(() => window._setView('taxcenter'));
  await H.waitFor(A, () => !!document.querySelector('#gas-bar [data-gas="upload"]') && !!document.getElementById('gas-panel'), null, 30000);
  await A.ev(() => window._gcAcctSimple.pull(true)); await H.sleep(400);
}
const vis = sel => { const out = []; document.querySelectorAll(sel).forEach(b => { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); if (r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none') out.push((b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50)); }); return out; };
async function upload(A, name, buf, type){
  const prev = await A.ev(() => (window._gcAcctSimple.last() || {}).at || '');
  await A.page().setInputFiles('#gas-file', { name, mimeType: type || (/\.pdf$/.test(name) ? 'application/pdf' : 'text/csv'), buffer: Buffer.from(buf) });
  await H.waitFor(A, p => { const l = window._gcAcctSimple.last(); return !!l && l.at !== p && !!(l.kind || l.error); }, prev, 30000);
  await H.sleep(600);
  return A.ev(() => { const l = window._gcAcctSimple.last(); return JSON.parse(JSON.stringify(l)); });
}
const invs = A => A.ev(() => { const c = window._crm; return JSON.parse(JSON.stringify(((c.invs && c.invs.length ? c.invs : c.invoices) || []).filter(x => x))); });
const needs = A => A.ev(() => window._gcAcctSimple.needs().map(x => ({ id: x.id, src: x.src, kind: x.kind, title: x.title, why: x.why, sug: x.sug || null, invId: x.invId || '' })));
const autos = A => A.ev(() => window._gcAcctSimple.auto().map(x => ({ id: x.id, title: x.title, why: x.why, pid: x.pid, ref: x.ref, created: x.created, rec: x.rec })));
const byNum = (L, n) => L.filter(x => String(x.invNum) === String(n));
const live = x => x && !x.deleted && !x.archived;
/* patch MATCHOK (owner 12/8: "CRM should do it but office will approve things that have questions — no guessing to match"): a row matched
   only by an address, a customer / job name or a learned name waits with its likely job; the office approves it (✓ Confirm). */
async function approveSug(A, re, pid){ const N = await needs(A); const n = N.find(x => re.test(x.title)); if (!n) return { ok: false, error: 'no question for ' + re, titles: N.map(x => x.title) }; const r = await A.ev(([id, pid]) => window._gcAcctSimple.confirm(id, { pid }), [n.id, pid]); await H.waitFor(A, id => !window._gcAcctSimple.needs().some(x => x.id === id), n.id, 8000).catch(() => {}); await H.sleep(1500); return Object.assign({ sug: n.sug && n.sug.pid, why: n.why }, r || {}); }

seed();
/* the office reads the money mailbox through bid-inbox (as on the live site) */
H.onFn('bid-inbox', ({ query }) => query.moneymail ? { ok: true, list: H.cget('gc_mail_money') || [], done: H.cget('gc_mail_money_done') || {} } : { ok: true, configured: false, items: [], rows: [], list: [] });
console.log('L. the simple layout (office)');
/* patch ACCTUI (owner 12/9): on a desktop Accounting is ONE tab bar (tools/tests/test_ACCTUI.mjs); the simple layout this test checks
   (⬆ Upload · ✅ Match & approve · … · More tools) is the narrow-screen / phone version — so this computer is a narrow one */
const A = await H.computer('office', { build: BUILD, viewport: { width: 740, height: 900 } });
await H.signIn(A, OFFICE, 60000);
await openAcct(A);
/* ACCTHOME: clicking Accounting opens its home page (summary cards + tabs), not Needs a match */
const home = await A.ev(vis => { const v = eval(vis); return { open: document.getElementById('gck-root').classList.contains('gas-open'), tabs: v('#gck-root .gck-tabs .gck-tab').length, needs: !!document.querySelector('#gas-needs'), bar: v('#gas-bar [data-gas]').length, mok: v('#gas-bar #mok-btn').length }; }, vis.toString());
ok(home.open && home.tabs > 0 && !home.needs && home.bar === 5 && home.mok === 1, 'H1 Accounting opens on its home page (cards and tabs showing); the questions wait behind ✅ Match & approve (patch MATCHOK: it replaces the Needs a match button)', home);
/* the rest of this test checks the closed (simple) layout: this person closes More tools, then opens Needs a match */
await A.page().click('#gas-bar [data-gas="more"]'); await H.sleep(400);
await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(400);   /* MATCHOK: the old list is under More tools → "Needs a match (old list)" */
const lay = await A.ev(vis => {
  const v = eval(vis);
  return { bar: v('#gas-bar [data-gas]'), mok: v('#gas-bar #mok-btn'), tabs: v('#gck-root .gck-tabs .gck-tab'), more: v('#gas-more button'), lump: v('#gck-root .gc-lumpbar button'),
    tools: v('#gck-root .gck-tools > button, #gck-root .gck-tools > label, #gck-root .gck-tools > a, #gck-root .gck-tools [data-mn], #gck-root [data-ss-open], #gck-root .gc-bulkdrop-btn'),
    other: v('#gck-root button').filter(t => !/^(⬆ Upload from QuickBooks|✅ Match & approve|Needs a match|Money in \/ Payments|Invoices|Bills|More tools|🏪 Supplier accounts|💵 Pay back)/.test(t)),   /* patches SUPPLIERS / PAYBACK put their own buttons in the top bar */ key: Object.keys(localStorage).filter(k => /^gc_acct_more_/.test(k)) };
}, vis.toString());
ok(lay.bar.length === 5 && /Upload from QuickBooks/.test(lay.bar[0]) && lay.bar[1] === 'Money in / Payments' && lay.bar[2] === 'Invoices' && lay.bar[3] === 'Bills' && /More tools ▾/.test(lay.bar[4]) && lay.mok.length === 1 && /✅ Match & approve/.test(lay.mok[0]), 'L1 the top shows only: ⬆ Upload from QuickBooks · ✅ Match & approve (N) · Money in / Payments · Invoices · Bills · More tools ▾ (patch MATCHOK: ✅ Match & approve replaces Needs a match)', lay);
ok(!lay.tabs.length && !lay.more.length && !lay.lump.length && !lay.tools.length, 'L2 everything else is folded under More tools (tabs, card / bank import, statements, bulk drop, lump-sum bar)', lay);
ok(lay.other.length <= 4 && !lay.other.some(t => /Money coming in|Collections|Job profit|Profit & loss/.test(t)), 'L3 the summary cards wait under More tools too — the closed screen is the review lists (Needs a match / Auto-matched)', lay.other);
ok(await A.ev(() => !!document.querySelector('#gas-needs [data-gas-tab="needs"].on')), 'L3b Needs a match is what the office sees first');
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/1_office_closed.png' });
await A.page().click('#gas-bar [data-gas="more"]'); await H.sleep(500);
const opened = await A.ev(vis => { const v = eval(vis); return { tabs: v('#gck-root .gck-tabs .gck-tab').length, more: v('#gas-more button'), lumpDupStmt: v('#gck-root .gc-lumpbar [data-ss-open]').length, lumpFlags: v('#gck-root .gc-lumpbar [data-lump="flags"]').length, toolStmt: v('#gck-root .gck-tools [data-ss-open]').length, key: localStorage.getItem('gc_acct_more_office@grayco-cs.com'), t: document.querySelector('[data-gas="more"]').textContent }; }, vis.toString());
ok(opened.tabs >= 5 && opened.more.length === 6 && opened.more.some(t => /Needs a match \(old list\)/.test(t)) && opened.key === '1' && /▴/.test(opened.t), 'L4 More tools opens: the old tabs + Auto-matched (review), QuickBooks ↔ CRM, import with preview, Supplier statements, Statement e-mails — remembered for this person', opened);
ok(opened.toolStmt === 1 && opened.lumpDupStmt === 0 && opened.lumpFlags === 0, 'L5 duplicate buttons removed: one "🧾 Supplier statement" (the lump-sum bar\'s copy hidden), the old flags pop-up button folded into Needs a match', opened);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/2_office_more.png' });
await A.page().reload(); await openAcct(A);
ok(await A.ev(() => document.getElementById('gck-root').classList.contains('gas-open')), 'L6 after a reload More tools is still open (per person, this computer)');
await A.page().click('#gas-bar [data-gas="more"]'); await H.sleep(300);
ok(await A.ev(() => localStorage.getItem('gc_acct_more_office@grayco-cs.com') === '0' && !document.getElementById('gck-root').classList.contains('gas-open')), 'L7 and closes again (remembered closed)');

await A.page().click('#gas-bar [data-gas="money"]'); await H.sleep(600);
const money = await A.ev(() => { const b = document.getElementById('gck-body'), t = document.querySelector('#gck-root .gck-tab.on'); return { tab: t && t.getAttribute('data-tab'), body: !!b && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().height > 20 }; });
await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(600);
const back2 = await A.ev(() => { const b = document.getElementById('gck-body'); return { body: getComputedStyle(b).display !== 'none', needs: !!document.querySelector('#gas-needs') }; });
ok(money.tab === 'k_in' && money.body && !back2.body && back2.needs, 'L8 Money in / Payments opens the money-in list; Needs a match brings the review lists back', { money, back2 });
console.log('U. QuickBooks files, one upload button');
let L = await upload(A, 'invoice_list.csv', FX('invoice_list.csv'));
ok(!L.error && L.auto >= 1 && L.need === 3, 'U1 Invoice List: #1042 (its QuickBooks #) matched by itself; #1044 (an address), #1045 (a customer) and #1046 (nobody known) wait — nothing guessed (MATCHOK)', { auto: L.auto, need: L.need, have: L.have, err: L.error });
const ap44 = await approveSug(A, /1044/, 'PJ2'), ap45 = await approveSug(A, /1045/, 'PJ4');
ok(ap44.sug === 'PJ2' && ap45.sug === 'PJ4' && ap44.ok !== false && ap45.ok !== false, 'U1b each waits with its likely job suggested (Lee Bath by the address, Ann Lake Deck by the customer); the office approves them', { ap44, ap45 });
let I = await invs(A);
const i1044 = byNum(I, '1044')[0], i1045 = byNum(I, '1045')[0], i1042 = I.find(x => x.id === 'I1');
ok(i1044 && i1044.pid === 'PJ2' && i1045 && i1045.pid === 'PJ4' && i1042.openBalance === 3000 && i1042.amountPaid === 2000 && i1042.qbListPaid === 2000, 'U2 #1044 → Lee Bath (the address in the memo), #1045 → Ann Lake Deck (the customer), #1042 open balance $3,000 (paid $2,000)', { i1044: i1044 && i1044.pid, i1045: i1045 && i1045.pid, i1042: [i1042.openBalance, i1042.amountPaid, i1042.qbListPaid] });
let N = await needs(A);
ok(N.some(x => /1046/.test(x.title) && /Zed Unknown/.test(x.title)), 'U3 #1046 (a customer nobody knows) waits in Needs a match — not guessed', N.map(x => x.title));
const nI = I.length, nN = N.length;
L = await upload(A, 'invoice_list.csv', FX('invoice_list.csv'));
I = await invs(A); N = await needs(A);
ok(I.length === nI && L.auto === 0 && N.length === nN && byNum(I, '1044').length === 1, 'U4 the same Invoice List again → nothing new, nothing doubled, no new questions', { before: nI, after: I.length, auto: L.auto, needs: [nN, N.length] });
L = await upload(A, 'txn_by_customer.csv', FX('txn_by_customer.csv'));
I = await invs(A);
let i2 = I.find(x => x.id === 'I2'), i1 = I.find(x => x.id === 'I1');
ok(!L.error && i2.amountPaid === 1000 && i2.status === 'partial' && i1.amountPaid === 2000 && i1.openBalance === 3000, 'U5 Transaction List by Customer: Lee\'s $1,000 → #1043 (part paid); Pat\'s $2,000 the Invoice List already counted → NOT added again', { L: { auto: L.auto, need: L.need, have: L.have, err: L.error }, i2: [i2.amountPaid, i2.status], i1: [i1.amountPaid, i1.openBalance] });
L = await upload(A, 'payments.csv', FX('payments.csv'));
I = await invs(A); N = await needs(A);
i2 = I.find(x => x.id === 'I2'); i1 = I.find(x => x.id === 'I1');
ok(i2.amountPaid === 2200 && i2.openBalance === 800 && i2.status === 'partial', 'U6 Received Payments: the $1,200 part payment (memo "Invoice #1043") → #1043 paid $2,200, still owes $800', [i2.amountPaid, i2.openBalance, i2.status]);
ok(i1.amountPaid === 2000 && N.some(x => /9,999/.test(x.title) && /more than/.test(x.why)) && N.some(x => /Nobody Known/.test(x.title)), 'U7 the $9,999 payment (more than #1042 owes) is NOT applied — it waits; the payment from nobody known waits', N.map(x => x.title + ' | ' + x.why));
L = await upload(A, 'payments.csv', FX('payments.csv'));
I = await invs(A);
ok(I.find(x => x.id === 'I2').amountPaid === 2200 && L.auto === 0 && I.find(x => x.id === 'I2').qbMemo === 'Bath draw 1', 'U8 the same payments again → #1043 still paid $2,200 (counted once), its own memo kept', { paid: I.find(x => x.id === 'I2').amountPaid, memo: I.find(x => x.id === 'I2').qbMemo, auto: L.auto, L });
L = await upload(A, 'ar_aging_summary.csv', FX('ar_aging_summary.csv'));
N = await needs(A);
ok(!L.error && L.kind === 'aging' && L.have === 3 && L.need === 1 && N.some(x => x.src === 'aging' && /Kim Past — QuickBooks says they owe \$4,000\.00, the CRM says \$0\.00/.test(x.title)), 'U9 A/R Aging Summary: Lee, Pat and Ann agree with QuickBooks; Kim Past (a 2025 QuickBooks invoice the CRM counts as paid by its date) is flagged, not changed', { L, aging: N.filter(x => x.src === 'aging').map(x => x.title) });
L = await upload(A, 'bill_list.csv', FX('bill_list.csv'));
I = await invs(A); N = await needs(A);
const ap720 = await approveSug(A, /2345720/, 'PJ4'); I = await invs(A); N = await needs(A);
const b720 = byNum(I, '2345720')[0];
ok(!L.error && L.need === 2 && ap720.sug === 'PJ4' && b720 && b720.pid === 'PJ4' && byNum(I, '2345678').length === 1 && N.some(x => /DP-77/.test(x.title)), 'U10 Bill List: #2345720 waits with Ann Lake Deck suggested (5 Shore Rd — an address, MATCHOK) and the office approves it, #2345678 already in the CRM (not doubled), DP-77 (no job named) waits', { b720: b720 && b720.pid, dup: byNum(I, '2345678').length, L: { auto: L.auto, need: L.need, have: L.have } });
L = await upload(A, 'QB_Invoice_1047.pdf', pdfOf(QB_INV));
const ap47 = await approveSug(A, /1047/, 'PJ1');
I = await invs(A);
ok(!L.error && L.need === 1 && ap47.sug === 'PJ1' && byNum(I, '1047').length === 1 && byNum(I, '1047')[0].pid === 'PJ1' && byNum(I, '1047')[0].amt === 1200, 'U11 a QuickBooks invoice PDF → #1047 $1,200, Demo Kitchen Remodel suggested (100 Demo St) and approved', { L, inv: byNum(I, '1047') });
L = await upload(A, 'QB_Invoice_1047.pdf', pdfOf(QB_INV));
ok(byNum(await invs(A), '1047').length === 1, 'U12 the same invoice PDF again → still one #1047');
if (SHOTS) { await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(300); await A.page().screenshot({ path: SHOTS + '/3_needs.png', fullPage: true }); }

console.log('N. Needs a match: pick / confirm / undo / fix');
await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(300);
N = await needs(A);
const n1046 = N.find(x => /1046/.test(x.title));
await A.page().selectOption('[data-need="' + n1046.id + '"] select[data-gas-pick="pid"]', 'PJ2'); await H.sleep(1500);
I = await invs(A); N = await needs(A);
ok(byNum(I, '1046').length === 1 && byNum(I, '1046')[0].pid === 'PJ2' && !N.some(x => x.id === n1046.id), 'N1 picking the job for #1046 links it (made on Lee Bath) and it leaves Needs a match', { inv: byNum(I, '1046').map(x => x.pid), left: !N.some(x => x.id === n1046.id) });
const csv2 = 'Demo Builders LLC\nInvoice List\nDecember 2026\n\nDate,Transaction type,No.,Customer full name,Memo/Description,Due date,Amount,Open balance\n12/01/2026,Invoice,1048,Zed Unknown Person,,12/31/2026,300.00,300.00\n';
L = await upload(A, 'invoice_list_dec.csv', csv2);
I = await invs(A); N = await needs(A);
const n1048 = N.find(x => /1048/.test(x.title));
ok(L.auto === 0 && L.need === 1 && !byNum(I, '1048').length && n1048 && n1048.sug && n1048.sug.pid === 'PJ2', 'N2 learned: the next invoice for that customer waits with the same job suggested — a learned name is never filed by itself (MATCHOK)', { L: { auto: L.auto, need: L.need }, n1048 });
await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(300);
await A.page().click('[data-need="' + n1048.id + '"] [data-gas-do="confirm"]'); await H.sleep(1500);
I = await invs(A);
ok(byNum(I, '1048').filter(live).length === 1 && byNum(I, '1048').filter(live)[0].pid === 'PJ2', 'N3 ✓ Confirm puts #1048 on Lee Bath', byNum(I, '1048').map(x => x.pid));
const csvPO = (n, memo, amt) => csv2.replace('1048', n).replace('Zed Unknown Person,,', 'Zed Unknown Person,' + memo + ',').replace('300.00,300.00', amt + ',' + amt);
L = await upload(A, 'invoice_list_dec2.csv', csvPO('1049', 'Bath extra B202', '310.00'));
I = await invs(A);
let AU = await autos(A);
const a1049 = AU.find(x => /1049/.test(x.title));
ok(L.auto === 1 && byNum(I, '1049')[0] && byNum(I, '1049')[0].pid === 'PJ2' && a1049 && /B202/.test(a1049.why), 'N3b the job number written on it (B202) → filed by itself, listed under ✓ Auto-matched (review) with its reason', { L: { auto: L.auto, need: L.need }, a1049 });
await A.ev(() => window._gcAcctSimple.open('auto')); await H.sleep(300);
await A.page().selectOption('[data-auto="' + a1049.id + '"] select[data-gas-pick="fix"]', 'PJ4'); await H.sleep(1800);
I = await invs(A);
const all1049 = byNum(I, '1049');
ok(all1049.filter(live).length === 1 && all1049.filter(live)[0].pid === 'PJ4' && all1049.some(x => x.archived && x.deleted && x.id === a1049.ref.id), '✎ N4 Fix → the wrong one archived (kept, not deleted), #1049 now on Ann Lake Deck', all1049.map(x => [x.id, x.pid, !!x.archived]));
L = await upload(A, 'invoice_list_dec3.csv', csvPO('1050', '', '320.00'));
N = await needs(A);
const n1050 = N.find(x => /1050/.test(x.title));
ok(L.auto === 0 && n1050 && n1050.sug && n1050.sug.pid === 'PJ4', 'N5 the fix is learned: the next one waits with Ann Lake Deck suggested', { L: { auto: L.auto, need: L.need }, n1050 });
L = await upload(A, 'invoice_list_dec4.csv', csvPO('1051', 'Deck rail D404', '330.00'));
AU = await autos(A);
const a1051 = AU.find(x => /1051/.test(x.title));
await A.ev(() => window._gcAcctSimple.open('auto')); await H.sleep(300);
await A.page().click('[data-auto="' + a1051.id + '"] [data-gas-do="undo"]'); await H.sleep(1500);
I = await invs(A); N = await needs(A);
const u1051 = byNum(I, '1051'), back = N.find(x => /1051/.test(x.title));
ok(u1051.length === 1 && u1051[0].archived && u1051[0].deleted && back && back.sug && back.sug.pid === 'PJ4', 'N6 ↩ Undo: the invoice is archived (still there, never deleted) and back in Needs a match with its suggestion', { u1051: u1051.map(x => [x.id, !!x.archived]), back });
await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(300);
await A.page().click('[data-need="' + back.id + '"] [data-gas-do="confirm"]'); await H.sleep(1500);
I = await invs(A); N = await needs(A);
ok(byNum(I, '1051').filter(live).length === 1 && byNum(I, '1051').filter(live)[0].pid === 'PJ4' && !N.some(x => x.id === back.id), 'N7 ✓ Confirm links it again (one live invoice on Ann Lake Deck) and it leaves the list', byNum(I, '1051').map(x => [x.id, x.pid, !!x.archived]));
const nOver = N.find(x => /9,999/.test(x.title));
const rc = await A.ev(id => window._gcAcctSimple.confirm(id, { inv: 'I1' }), nOver.id);
ok(!rc.ok && /more than/.test(rc.error) && (await invs(A)).find(x => x.id === 'I1').amountPaid === 2000, 'N8 even when picked by hand, a payment above what the invoice owes is refused (inline message, nothing changed)', rc);

console.log('S. supplier statements');
const ssList = () => A.ev(() => JSON.parse(JSON.stringify(window._gcSupStmt.list())));
L = await upload(A, 'ABC_Statement_Nov.pdf', pdfOf(ABC_STMT));
let SS = await ssList();
const st1 = SS.find(x => x.id === L.stmtId);
const v1 = st1 && await A.ev(id => JSON.parse(JSON.stringify(window._gcSupStmt.view(id).V.map(v => ({ id: v.id, invNo: v.invNo, invId: v.invId, st: v.st, pid: v.pid, amount: v.amount })))), st1.id);
ok(!L.error && st1 && /^ABC Supply( Co)?$/.test(st1.supplier) && st1.origin && st1.origin.how === 'upload', 'S1 an ABC-style statement PDF → a DRAFT statement for ABC Supply Co (⬆ upload)', { L, st1: st1 && { s: st1.supplier, o: st1.origin } });
ok(v1 && ['AB1', 'AB2', 'AB3'].every(id => v1.some(v => v.invId === id)) && v1.filter(v => !v.invId).length === 1, 'S2 its lines matched to the bills already in the CRM (#2345678, #2345690, #2345701); one line has no bill', v1);
N = await needs(A);
ok(N.some(x => x.src === 'stmtline' && /2345777/.test(x.title)), 'S3 the line it could not place waits in Needs a match', N.filter(x => x.src === 'stmtline').map(x => x.title));
ok(!(await invs(A)).some(x => /2345777/.test(x.invNum)), 'S4 a statement is never a new cost by itself (no bill made for its lines)');
L = await upload(A, 'abc_statement.csv', FX('abc_statement.csv'));
ok(L.dup && (await ssList()).length === SS.length, 'S5 the same statement as a CSV → "already in the CRM", nothing new', { L, n: (await ssList()).length });
L = await upload(A, 'abc_statement_dec.csv', FX('abc_statement.csv').toString().replace('11/30/2026', '12/31/2026'));
SS = await ssList();
const st2 = SS.find(x => x.id === L.stmtId);
const v2 = st2 && await A.ev(id => window._gcSupStmt.view(id).V.map(v => v.invId), st2.id);
ok(!L.error && !L.dup && st2 && v2.filter(Boolean).length === 3, 'S6 a statement CSV → a draft too, its lines matched to the bills', { L, v2 });
L = await upload(A, 'unpaid_bills.csv', FX('unpaid_bills.csv'));
ok(!L.error && (L.vendors || []).some(v => v.name === 'ABC Supply Co' && v.n === 3), 'S7 Unpaid Bills → offers "🧾 Make a statement for ABC Supply Co (3 bills)"', L.vendors);
await A.page().click('[data-gas-stmt="ABC Supply Co"]'); await H.sleep(1500);
const SS3 = await ssList();
ok(SS3.length === SS.length + 1 && SS3.some(x => /^ABC Supply( Co)?$/.test(x.supplier) && x.lines.length === 3 && x.origin && x.origin.file === 'QuickBooks Unpaid Bills'), 'S8 … which makes the statement from those bills', SS3.map(x => [x.supplier, x.lines.length, x.origin && x.origin.file]));
const mtext = ['ABC Supply Co', 'STATEMENT', 'Statement Date: 10/31/2026', 'Balance Forward 0.00', '10/03/2026 2345601-00 T601 100 Demo St 88.00', '10/10/2026 2345602-00 ZZ12 9 Nowhere Rd 42.00', 'Amount Due $130.00'].join('\n');
const mrec = id => ({ id, kind: 'statement', at: '2026-11-01T14:00:00Z', from: 'statements@abcsupply.example.test', fromName: 'ABC Supply Co', subject: 'October statement', files: [{ name: 'stmt_oct.pdf', ref: 'sb:crm-files/x.pdf' }], stmt: { text: mtext, stmtDate: '2026-10-31', total: 130, lines: 2 } });
H.cset('gc_mail_money', [mrec('MM1')]);
const made = await A.ev(() => window._gcAcctSimple.mailed(true));
SS = await ssList();
const st4 = SS.find(x => x.origin && x.origin.mailId === 'MM1');
ok(made === 1 && st4 && st4.origin.how === 'email' && /^ABC Supply( Co)?$/.test(st4.supplier) && st4.lines.length === 2, 'S9 a statement e-mailed to invoices@ → a draft by itself (from e-mail)', { made, st4: st4 && { o: st4.origin, n: st4.lines.length } });
await A.ev(() => window._gcSupStmt.open({})); await H.sleep(800);
const chips = await A.ev(() => document.body.innerText.match(/📧 from e-mail[^\n]{0,20}|⬆ upload/g) || []);
ok(chips.some(t => /📧 from e-mail/.test(t)) && chips.some(t => /⬆ upload/.test(t)), 'S10 the statements list shows where each came from (📧 from e-mail <date> / ⬆ upload)', chips.slice(0, 6));
await A.ev(() => { try { window._gcSupStmt.close(); } catch (e) {} }); await H.sleep(300);
H.cset('gc_mail_money', [mrec('MM1'), mrec('MM2')]);
await A.ev(() => window._gcAcctSimple.mailed(true));
ok((await ssList()).length === SS.length, 'S11 the same statement e-mailed again → no second draft');
N = await needs(A);
ok(N.some(x => x.src === 'stmtline' && /2345602/.test(x.title)), 'S12 the e-mailed statement\'s unmatched line waits in Needs a match', N.filter(x => x.src === 'stmtline').map(x => x.title));
const unl = v1.find(v => !v.invId);
await A.ev(([id, l]) => window._gcSupStmt.pick(id, l, 'inc', false), [st1.id, unl.id]);
const tot = await A.ev(id => window._gcSupStmt.view(id).inc.total, st1.id);
const pr = await A.ev(([id, t]) => window._gcSupStmt.pay(id, { date: '2026-12-04', method: 'check', checkNo: '5005', amount: t }), [st1.id, tot]);
await H.sleep(1200);
I = await invs(A);
const paidAB = ['AB1', 'AB2', 'AB3'].map(id => I.find(x => x.id === id));
ok(pr && pr.ok !== false && tot === 767.6 && paidAB.every(b => /paid/i.test(b.status) && (b.payments || []).some(p => String(p.checkNo || p.ref || '') === '5005' || JSON.stringify(p).includes('5005'))), 'S13 Pay statement ($767.60, check #5005) → each of the 3 bills marked paid with that one check #', { pr, tot, b: paidAB.map(b => [b.id, b.status, (b.payments || []).length]) });

console.log('F. the monthly-statement check');
N = await needs(A);
const flags = N.filter(x => x.src === 'stmtflag');
ok(!flags.some(x => /Q&A|QA/i.test(x.title)), 'F1 a SUB (Q&A Construction: one bill = the sum of two others) is never flagged as a monthly statement', flags.map(x => x.title));
ok(flags.some(x => x.invId === 'LYS'), 'F2 a supplier\'s bill that is exactly the sum of its other open bills (Demo Lumber Yard) is flagged — inline in Needs a match', { flags: flags.map(x => x.title), diag: await A.ev(() => { try { const c = window._crm; const L0 = (c.invs && c.invs.length ? c.invs : c.invoices); return { d: window._gcLumpSum.core.dupStatements(L0).map(f => f.id), ly: L0.filter(x => /^LY/.test(x.id)).map(x => [x.id, x.status, x.date, x.amt, x.openBalance, x.notStatement, x.deleted, x.pid, x.payeeType, x.sub]), ns: Object.keys(window._gcAcctSimple.state().notstmt), n: L0.length, sv: L0.filter(x => /^LY/.test(x.id)).map(x => window._gcAcctSimpleCore.stmtVendor(x, { subs: c.subs || [], vendors: c.vendors || [], subMatch: window._gcSubMatch, isSupplierInv: window._gcIsSupplierInv })), isSub: window._gcAcctSimpleCore.isSubName('Demo Lumber Yard', { subs: c.subs || [], subMatch: window._gcSubMatch }), subs: (c.subs || []).filter(x => /lumber|demo/i.test(x.name)).map(x => x.name), sm: window._gcSubMatch && window._gcSubMatch.match ? JSON.stringify(window._gcSubMatch.match({ company: 'Demo Lumber Yard' }, c.subs || [])).slice(0, 200) : '' }; } catch (e) { return 'ERR ' + e.message + ' ' + String(e.stack).slice(0, 300); } }) });
const overlay = await A.ev(() => [...document.querySelectorAll('div')].some(d => { const cs = getComputedStyle(d), r = d.getBoundingClientRect(); return cs.position === 'fixed' && r.width > innerWidth * 0.6 && r.height > innerHeight * 0.6 && /monthly statement/i.test(d.innerText || ''); }));
ok(!overlay, 'F3 no full-screen overlay about monthly statements');
await A.ev(() => window._gcAcctSimple.open('needs')); await H.sleep(300);
await A.page().click('[data-need="stmt:LYS"] [data-gas-do="notstmt"]'); await H.sleep(1500);
await A.page().reload(); await openAcct(A); await H.sleep(800);
N = await needs(A);
ok(!N.some(x => x.invId === 'LYS'), 'F4 "It is a real separate bill" sticks (after a reload it is not asked again)');

console.log('Z. admin + no pop-ups');
const office = { dialogs: A.dialogs.filter(d => d.type !== 'beforeunload'),   /* the test's own page reloads */ errs: A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::|Load failed/i.test(e)) };
const offSend = await A.ev(() => window._gcAcctSimple.setSenders([{ email: 'x@example.test' }]));
ok(!offSend.ok, 'Z1 only an admin can change the statement e-mail list (the office is told so)', offSend);
await A.close();
const B = await H.computer('admin', { build: BUILD, viewport: { width: 740, height: 900 } });   /* STALE (ACCTUI): the simple bar is the narrow-screen layout — a desktop has one tab bar instead */
await H.signIn(B, ADMIN, 60000);
await openAcct(B);
const adm = await B.ev(vis => { const v = eval(vis); return { bar: v('#gas-bar [data-gas]'), tabs: v('#gck-root .gck-tabs .gck-tab').length }; }, vis.toString());
ok(adm.bar.length === 5 && adm.tabs > 0, 'Z2 the admin sees the same top bar, opening on the Accounting home page (their own More tools choice is separate)', adm);
await B.ev(() => window._gcAcctSimple.open('senders')); await H.sleep(400);
const sendUi = await B.ev(() => ({ box: !!document.getElementById('gas-senders'), addr: /invoices@grayco-cs\.com/.test(document.getElementById('gas-panel').innerText) }));
const adSend = await B.ev(() => window._gcAcctSimple.setSenders([{ email: 'ar@lumber.example.test', vendor: 'Demo Lumber Yard' }]));
ok(sendUi.box && sendUi.addr && adSend.ok && JSON.stringify(H.cget('gc_stmt_senders')).includes('ar@lumber.example.test'), 'Z3 the admin lists the e-mails that send statements and is told the address to give suppliers', { sendUi, adSend });
if (SHOTS) await B.page().screenshot({ path: SHOTS + '/4_admin_senders.png' });
const admin = { dialogs: B.dialogs.filter(d => d.type !== 'beforeunload'), errs: B.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::|Load failed/i.test(e)) };
await B.close();
ok(!office.dialogs.length && !admin.dialogs.length, 'Z4 no alert / confirm pop-ups', { office: office.dialogs, admin: admin.dialogs });
ok(!office.errs.length && !admin.errs.length, 'Z5 no page errors', { office: office.errs.slice(0, 5), admin: admin.errs.slice(0, 5) });
console.log((fail ? 'FAIL' : 'PASS') + ' test_ACCTSIMPLE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
