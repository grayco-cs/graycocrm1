// test_CARDMATCH.mjs <repo> [shot-dir] — patch CARDMATCH (owner 12/19: "Match expenses from credit cards and bank etc with amounts not
// receipts in accounts and on cards"). Made-up statements, made-up receipts only.
//   A. node: the block = tools/cardmatch.js word for word, once; patch re-run "already patched"; no alert / confirm / prompt.
//   B. node: window._gcCardMatch.match() on a made-up card + bank statement:
//      exact match (same amount, same day, the store written differently) · tip match (48.00 charge, 40.00 receipt, same place) ·
//      date-off match (2 days apart) · a charge with no receipt · a receipt with no charge · 6 days apart = no match ·
//      a bigger charge at ANOTHER store = no match · a cash receipt is never "no charge".
//   C. the browser (offline harness): an Admin on a computer → Accounting → "💳 Charges with no receipt (2)" → the list (card, who holds
//      it, date, vendor, amount, Match to receipt, 📷 Add receipt) and 🧾 Receipts with no charge; Match to receipt → gone from the list;
//      📷 Add receipt → the picture is on the charge and the job's Documents → "Every card and bank charge has a receipt ✓";
//      the same list at 390 px; a PM never sees it.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_CARDMATCH.mjs <repo> [shot-dir]
import fs from 'fs'; import os from 'os'; import path from 'path'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || path.join(process.env.TMPDIR || os.tmpdir(), 'gc-shots', 'cardmatch');
const TAG = process.env.CARDMATCH_TAG || 'after';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

const HTML = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
const jsP = path.join(REPO, 'tools', 'cardmatch.js');
const JS = fs.existsSync(jsP) ? fs.readFileSync(jsP, 'utf8').replace(/\n+$/, '') : '';
console.log('A. node');
ok(HTML.split('<script id="gc-patch-cardmatch">').length === 2 && !!JS && HTML.indexOf('<script id="gc-patch-cardmatch">\n' + JS + '\n</script><!-- /CARDMATCH -->') >= 0, 'the CARDMATCH block is on the page once, word for word tools/cardmatch.js');
ok(!!JS && !/\b(alert|confirm|prompt)\s*\(/.test(JS), 'no alert / confirm / prompt in the block');
ok(!!JS && !/quickbooks/i.test(JS.replace(/\/\*[\s\S]*?\*\//g, '')), 'no QuickBooks wording on screen');
{
  const py = path.join(REPO, 'tools', 'patch_CARDMATCH.py');
  if (fs.existsSync(py)) {
    const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'cm-')); fs.copyFileSync(path.join(REPO, 'index.html'), path.join(d, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', py, path.join(d, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
    ok(/already patched/.test(out), 'patch re-run: "already patched"', out);
    fs.rmSync(d, { recursive: true, force: true });
  } else ok(false, 'tools/patch_CARDMATCH.py is there');
}

/* ── the made-up month ── */
const CH = (id, date, vendor, amount, extra) => Object.assign({ id: 'CARD:' + id, date, vendor, payee: vendor, desc: vendor, amt: amount, amount, status: 'paid', method: 'Credit Card', source: 'creditcard', cardId: 'card_1', card: 'Chase Ink ····1234', pid: 'PJ1' }, extra || {});
const BK = (id, date, vendor, amount) => ({ id, date, vendor, desc: vendor, amt: amount, amount, status: 'paid', source: 'bank-statement', bankAcct: 'Operating ····9876', pid: 'PJ1', direction: 'out' });
const RC = (id, date, vendor, amount, extra) => Object.assign({ id, pid: 'PJ1', type: 'expense', vendor, desc: 'Receipt - ' + vendor, amt: amount, category: 'Materials', status: 'approved', date, source: 'field', receipt: true, receiptRef: 'sb:crm-files/' + id.toLowerCase().padEnd(64, '0').slice(0, 64) + '.jpg', by: 'Demo PM' }, extra || {});
const MONTH = [
  CH('C1', '2026-12-10', 'THE HOME DEPOT #0999 MEMPHIS TN', 124.53), RC('R1', '2026-12-10', 'Home Depot', 124.53),
  CH('C2', '2026-12-11', 'SQ *SAMPLE GRILL MEMPHIS', 48.00), RC('R2', '2026-12-11', 'Sample Grill', 40.00, { category: 'Meals' }),
  BK('B3', '2026-12-14', 'LOWES #01234 MEMPHIS', 86.20), RC('R3', '2026-12-12', "Lowe's", 86.20),
  CH('C4', '2026-12-15', 'SAMPLE FUEL STOP 0042', 61.10),
  RC('R5', '2026-12-13', 'Sample Paint Store', 77.00),
  CH('C6', '2026-12-02', 'ACE HARDWARE 555', 30.00), RC('R6', '2026-12-08', 'Ace Hardware', 30.00),
  CH('C7', '2026-12-16', 'OTHER TOOL CO', 55.00), RC('R7', '2026-12-16', 'Sample Lumber Yard', 50.00),
  RC('R8', '2026-12-12', 'Sample Corner Store', 9.99, { paidWith: 'cash' }),
  { id: 'X1', pid: 'PJ1', type: 'expense', vendor: 'Typed by hand, no receipt', amt: 15, date: '2026-12-12', status: 'approved', source: 'manual' }
];

console.log('B. node: the matching');
{
  const sameBuy = (HTML.match(/<script id="gc-patch-samebuy">([\s\S]*?)<\/script>/) || [])[1] || '';
  const win = { console, setTimeout, setInterval: () => 0, localStorage: { getItem: () => '' } };
  win.window = win; win.document = { querySelector: () => null, getElementById: () => null, hidden: false, head: { appendChild(){} }, body: { appendChild(){} } };
  const ctx = vm.createContext(win);
  try { if (sameBuy) vm.runInContext(sameBuy, ctx); vm.runInContext(JS, ctx); } catch (e) { ok(false, 'the block runs in node: ' + e.message); }
  const M = win._gcCardMatch;
  if (!M) ok(false, 'window._gcCardMatch is there');
  else {
    const r = M.match(MONTH, MONTH);
    const pair = id => r.matched.find(x => x.charge.id === id);
    const p1 = pair('CARD:C1'), p2 = pair('CARD:C2'), p3 = pair('B3');
    ok(!!p1 && p1.receipt.id === 'R1' && p1.kind === 'exact', 'exact match: $124.53 "THE HOME DEPOT #0999" ↔ the Home Depot receipt', p1 && { k: p1.kind, r: p1.receipt.id });
    ok(!!p2 && p2.receipt.id === 'R2' && p2.kind === 'tip', 'tip match: a $48.00 charge ↔ the $40.00 receipt at the same grill', p2 && { k: p2.kind, r: p2.receipt.id });
    ok(!!p3 && p3.receipt.id === 'R3' && p3.days === 2, 'date-off match: a bank line 2 days after the Lowe\'s receipt', p3 && { k: p3.kind, d: p3.days, r: p3.receipt.id });
    const noR = r.noReceipt.map(c => c.id).sort(), noC = r.noCharge.map(x => x.id).sort();
    ok(noR.includes('CARD:C4'), 'a charge with no receipt: $61.10 fuel stop → 💳 Charges with no receipt', noR);
    ok(noC.includes('R5'), 'a receipt with no charge: the $77.00 paint store receipt → 🧾 Receipts with no charge', noC);
    ok(noR.includes('CARD:C6') && noC.includes('R6'), '6 days apart is not a match (the charge and the receipt stay on their lists)', { noR, noC });
    ok(noR.includes('CARD:C7') && noC.includes('R7'), 'a bigger charge at ANOTHER store is not a "tip" match', { noR, noC });
    ok(!noC.includes('R8') && !noC.includes('X1'), 'a cash receipt and a hand-typed expense with no receipt are never "receipt with no charge"', noC);
    ok(noR.length === 3 && noC.length === 3 && r.matched.length === 3, 'totals: 3 matched · 3 charges with no receipt · 3 receipts with no charge', { m: r.matched.length, noR, noC });
    /* a person's own link and a receipt put on the charge count as matched */
    const linked = MONTH.map(e => e.id === 'CARD:C4' ? Object.assign({}, e, { receiptMatchId: 'R5' }) : e.id === 'CARD:C6' ? Object.assign({}, e, { receiptRef: 'sb:crm-files/' + 'a'.repeat(64) + '.jpg' }) : e);
    const r2 = M.match(linked, linked);
    ok(!r2.noReceipt.some(c => c.id === 'CARD:C4' || c.id === 'CARD:C6') && !r2.noCharge.some(x => x.id === 'R5'), 'Match to receipt / 📷 Add receipt → off the lists', r2.noReceipt.map(c => c.id));
  }
}

console.log('C. the browser');
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;
const ADM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');   /* picked by ROLE */
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
function world(){
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  cset('projects', [{ id: 'PJ1', autoPO: 'C7001', name: 'Sample Office - CDI', client: 'Sample Corp', address: '11 Sample St, Memphis TN', pm: 'Demo PM', status: 'active', contract: 250000, contractSigned: true, type: 'Commercial', createdAt: ago(20), updatedAt: ago(1) },
    { id: 'PJ2', autoPO: 'R7002', name: 'Sample Deck Job', client: 'Lou Sample', address: '12 Sample St, Memphis TN', pm: 'Demo PM', status: 'active', contract: 20000, contractSigned: true, type: 'Residential Reno', createdAt: ago(10), updatedAt: ago(2) }]);
  ['subs', 'vendors', 'invs', 'timesheets', 'projectDocs', 'customers', 'dailyLogs', 'estimates', 'punch', 'schedule', 'leads', 'gc_office_tasks'].forEach(k => cset(k, []));
  cset('expenses', MONTH);
  cset('gc_company_cards', { items: { card_1: { id: 'card_1', type: 'Visa', last4: '1234', nickname: 'Chase Ink', holder: 'Demo Card Holder', company: 'construction', upd: ago(3) } } });
  cset('gc_automation_pause', { on: false });
}
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR/i;
const errsOf = A => A.errs.filter(e => !NOISE.test(e));
async function boot(who, email, vp){
  const A = await H.computer(who, { build: REPO, init: [NOWRONG, SEEN], viewport: vp || { width: 1440, height: 900 } });
  await H.signIn(A, email, 30000);
  await waitFor(A, () => !!(window._setView && window._crm && (window._crm.projects || []).length >= 2 && (window._crm.expenses || []).length >= 10), null, 120000);
  await sleep(3000);
  return A;
}
const shot = async (A, n) => { try { await A.page().screenshot({ path: path.join(SHOTS, TAG + '_' + n), fullPage: false }); } catch (e) {} return TAG + '_' + n; };
const panel = A => A.ev(() => { const o = document.getElementById('gc-cm-ov'); if (!o) return null; const rows = sel => [...o.querySelectorAll(sel)].map(r => r.innerText.replace(/\s+/g, ' ').trim());
  return { noR: rows('[data-cm-charge]'), noC: rows('[data-cm-receipt]'), matched: [...o.querySelectorAll('[data-cm-matched]')].map(r => r.getAttribute('data-cm-matched') + ':' + r.getAttribute('data-kind')), head: (o.querySelector('[data-cm-sec="noreceipt"]') || {}).textContent || '', txt: o.innerText.slice(0, 400),
    opts: [...o.querySelectorAll('select[data-cm="link"]')].map(sl => ({ id: sl.getAttribute('data-id'), n: sl.options.length, first: (sl.options[1] || {}).textContent || '' })) }; });
const PIX = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'cm-fx-')), 'receipt.jpg');
execFileSync('python3', ['-I', '-c', 'import sys\nfrom PIL import Image, ImageDraw\nim = Image.new("RGB", (900, 1400), (240, 238, 230)); ImageDraw.Draw(im).text((100, 200), "SAMPLE FUEL STOP 61.10", fill=(0, 0, 0)); im.save(sys.argv[1], quality=85)', PIX]);
try {
  world();
  const A = await boot('admin-desk', ADM);
  await A.ev(() => window._setView('taxcenter'));
  const btn = await waitFor(A, () => { const b = document.getElementById('gc-cm-btn'); return b && b.getClientRects().length ? b.textContent : null; }, null, 30000);
  if (!btn) console.log('    (no button: ' + JSON.stringify(await A.ev(() => ({ view: localStorage.getItem('grayco_view'), root: !!document.getElementById('gck-root'), tools: !!document.querySelector('#gck-root .gck-tools'), host: !!document.getElementById('gc-money-acct'), cm: !!window._gcCardMatch, role: (window._crm && window._crm.currentUser || {}).role, me: window._gcMeNow ? { role: window._gcMeNow.role, pay: window._gcMeNow.payType } : null, ro: window._gcRoleOf && window._gcMeNow ? window._gcRoleOf(window._gcMeNow) : null, gm: typeof window._gcMe, gmv: typeof window._gcMe === 'function' ? JSON.stringify(window._gcMe()).slice(0, 120) : '', vas: !!(window._gcVAS && window._gcVAS.active && window._gcVAS.active()), paint: (() => { try { window._gcCardMatch.paint(); return !!document.getElementById('gc-cm-btn'); } catch (e) { return String(e); } })() }))) + ')'); console.log('    ' + A.errs.filter(e => /CARDMATCH|cardmatch/i.test(e)).slice(0, 3).join(' | '));
  ok(/Charges with no receipt \(3\)/.test(btn || ''), 'Accounting (the money area) has "💳 Charges with no receipt (3)" next to the statement imports', btn);
  await A.page().click('#gc-cm-btn').catch(() => {}); await sleep(2500);
  let p = await panel(A);
  const sh1 = await shot(A, 'charges_no_receipt_desk.png');
  const c4 = (p && p.noR.find(t => /SAMPLE FUEL STOP/.test(t))) || '';
  ok(!!p && p.noR.length === 3 && /Chase Ink ····1234/.test(c4) && /held by Demo Card Holder/.test(c4) && /2026-12-15/.test(c4) && /\$61\.10/.test(c4) && /Match to receipt/.test(c4) && /Add receipt/.test(c4), 'the list: card, who holds it, date, vendor, amount, Match to receipt, 📷 Add receipt [' + sh1 + ']', p);
  ok(!!p && p.noR.some(t => /ACE HARDWARE/.test(t)) && p.noR.some(t => /OTHER TOOL CO/.test(t)) && !p.noR.some(t => /HOME DEPOT|GRILL|LOWES/.test(t)), 'matched charges (exact, tip, 2 days off) are not on it', p && p.noR);
  ok(!!p && p.noC.length === 3 && p.noC.some(t => /Sample Paint Store/.test(t) && /\$77\.00/.test(t)) && !p.noC.some(t => /Corner Store/.test(t)), '🧾 Receipts with no charge: the paint store receipt (not the cash one)', p && p.noC);
  ok(!!p && p.matched.includes('CARD:C1:exact') && p.matched.includes('CARD:C2:tip') && p.matched.includes('B3:exact'), '✓ Matched: exact · tip · date-off', p && p.matched);
  /* Match to receipt: the fuel stop charge ↔ the paint store receipt (picked by a person) */
  const o4 = p && p.opts.find(x => x.id === 'CARD:C4');
  ok(!!o4 && o4.n > 2, 'Match to receipt offers the receipts with no charge', o4);
  await A.page().selectOption('select[data-cm="link"][data-id="CARD:C4"]', 'R5').catch(e => console.log('select', e.message)); await sleep(2500);
  p = await panel(A);
  const e4 = await A.ev(() => (window._crm.expenses || []).find(e => e.id === 'CARD:C4'));
  ok(!!p && !p.noR.some(t => /SAMPLE FUEL STOP/.test(t)) && !p.noC.some(t => /Paint Store/.test(t)) && p.matched.includes('CARD:C4:linked') && e4 && e4.receiptMatchId === 'R5', 'Match to receipt → the charge and the receipt leave both lists (kept as "matched by hand")', { p, e4 });
  /* 📷 Add receipt on the Ace Hardware charge */
  const fc = A.page().waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
  await A.page().click('[data-cm-charge="CARD:C6"] [data-cm="add"]').catch(() => {});
  const ch = await fc; if (ch) await ch.setFiles(PIX);
  await waitFor(A, () => { const e = (window._crm.expenses || []).find(x => x.id === 'CARD:C6'); return e && e.receiptRef; }, null, 15000);
  await sleep(1500);
  p = await panel(A);
  const e6 = await A.ev(() => (window._crm.expenses || []).find(e => e.id === 'CARD:C6'));
  const d6 = await A.ev(() => (window._crm.projectDocs || window._gcProjectDocs || []).filter(d => d && d.cat === 'receipt' && d.pid === 'PJ1').length);
  ok(!!ch && !!e6 && !!e6.receiptRef && e6.receipt === true && d6 >= 1 && !!p && !p.noR.some(t => /ACE HARDWARE/.test(t)), '📷 Add receipt → the picture is on the charge and the job\'s Documents; off the list', { e6, d6, p: p && p.noR });
  const amts = await A.ev(() => (window._crm.expenses || []).filter(e => e.pid === 'PJ1').reduce((a, e) => a + (+e.amt || 0), 0));
  ok(Math.abs(amts - MONTH.filter(e => e.pid === 'PJ1').reduce((a, e) => a + e.amt, 0)) < 0.01, 'nothing booked: the job\'s expense total is the same as before', amts);
  ok(errsOf(A).length === 0 && !A.dialogs.length, 'admin: no page errors, no pop-ups', [errsOf(A).slice(0, 4), A.dialogs]);
  await A.close();

  /* the same list on a phone (390 px) */
  world();
  const Q = await boot('admin-phone', ADM, { width: 390, height: 844 });
  await Q.ev(() => window._gcCardMatch && window._gcCardMatch.open()); await sleep(2500);
  p = await panel(Q);
  const sh2 = await shot(Q, 'charges_no_receipt_390.png');
  const wide = await Q.ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && (() => { const o = document.getElementById('gc-cm-ov'); return !o || o.scrollWidth <= innerWidth + 1; })());
  ok(!!p && p.noR.length === 3 && wide, 'the list at 390 px: all three, no sideways scroll [' + sh2 + ']', { n: p && p.noR.length, wide });
  await Q.close();

  /* a PM never sees it */
  world();
  const P = await boot('pm-desk', PM);
  await P.ev(() => window._setView('taxcenter')); await sleep(5000);
  const pm = await P.ev(() => ({ btn: !!document.getElementById('gc-cm-btn'), open: !!(window._gcCardMatch && window._gcCardMatch.open()), ov: !!document.getElementById('gc-cm-ov') }));
  ok(!pm.btn && !pm.open && !pm.ov, 'a PM: no button, the list does not open (money roles only)', pm);
  await P.close();
} catch (e) { ok(false, 'the walk stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }

console.log('\nCARDMATCH ' + pass + ' pass, ' + fail + ' fail · screenshots: ' + SHOTS);
process.exit(fail ? 1 : 0);
