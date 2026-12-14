// test_SUPPLIERBILLS.mjs <build-dir> [shot-dir] — patch SUPPLIERBILLS: Supplier bills → Accounts lists suppliers only; no navy.
// Offline harness (GC_HARNESS = harness_N.mjs), made-up companies only.
//   A. patch is idempotent; supplierbills.js has no timers / dialogs / network.
//   B. Owner: Accounts = portal supplier + CRM-entered supplier + an untyped company that already has a supplier bill; subs,
//      people, a marketing vendor and an employee are not there. Header / Close are light (not navy); green Add a bill kept.
//   C. Show all companies lists the non-sub companies (never subs / employees); ⋯ → Mark as supplier saves on the record;
//      ⋯ → Not a supplier takes it back; ＋ Add supplier account saves a Supplier record. No browser dialogs.
//   D. A non-office staff member sees the list but no ⋯ / ＋ Add supplier account.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. the files');
{ const tmp = path.join(process.env.TMPDIR || '/dev/shm', 'sb_' + process.pid + '.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), tmp);
  const rerun = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUPPLIERBILLS.py'), tmp]).toString(); fs.unlinkSync(tmp);
  ok(/already patched/.test(rerun), 'patch_SUPPLIERBILLS.py again: "already patched"', rerun); }
const JS = fs.readFileSync(path.join(BUILD, 'supplierbills.js'), 'utf8');
ok(!/setInterval\(|setTimeout\(|\balert\(|\bconfirm\(|\bprompt\(|fetch\(/.test(JS), 'supplierbills.js: no timers, dialogs or network');
const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const blk = HTML.slice(HTML.indexOf('window._gcOpenSupplierBills = async function'), HTML.indexOf("console.log('[GC] Supplier bills ready"));
ok(!/#0f2440/.test(blk) && !/\bprompt\(|\bconfirm\(/.test(blk), 'the Supplier bills screens: no navy, no prompt / confirm');

const H = await import(pathToFileURL(HARNESS).href);
const { sleep } = H;
const OWNER = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');
const STAFF = 'pm@grayco-cs.com';
H.resetCloud();
H.cset('users', [{ id: H.ACCOUNTS[OWNER].id, name: H.ACCOUNTS[OWNER].name, email: OWNER, role: 'Admin', payType: 'owner', active: true },
  { id: 'u-pm', name: 'Demo PM', email: STAFF, role: 'Project Manager', active: true },
  { id: 'u-emp', name: 'Sample Employee', email: 'emp@example.test', role: 'Field', active: true }]);
const V = [
  { id: 'v1', name: 'Demo Framing Crew', isSub: true, trade: 'Framing' },
  { id: 'v2', name: 'Demo Drywall LLC', trade: 'Drywall' },                                   /* sub by trade */
  { id: 'v3', name: 'Pat Example', isSub: true, trade: 'Flooring' },                          /* a person, a sub */
  { id: 'v4', name: 'Sample Builders Association', cat: 'Membership' },                      /* other */
  { id: 'v5', name: 'Demo Marketing Co', cat: 'Marketing' },                                  /* other */
  { id: 'v6', name: 'Portal Lumber Demo', portal: { role: 'supplier', status: 'approved' } }, /* portal supplier sign-up */
  { id: 'v7', name: 'CRM Supply Demo', vendorType: 'Supplier', isSub: false, account: 'A-1' },/* entered as Supplier */
  { id: 'v8', name: 'Billed Rental Demo', cat: 'Equipment' },                                 /* untyped, has a bill */
  { id: 'v9', name: 'Sample Employee' },                                                      /* an employee */
  { id: 'v10', name: 'Demo Roofing Supply', isSub: true, trade: 'Roofing' }                   /* a sub whose name reads like a supplier */
];
H.cset('vendors', V);
H.cset('invs', [
  { id: 'SUP1', type: 'supplier', supplier: 'Billed Rental Demo', amt: 10, status: 'paid', billDate: '2026-11-01', dueDate: '2026-12-01' },
  { id: 'SUP2', type: 'supplier', supplier: 'CRM Supply Demo', amt: 20, status: 'open', billDate: '2026-12-01', dueDate: '2026-12-31' }]);
['projects', 'leads', 'invoices', 'estimates', 'schedule', 'customers', 'expenses', 'changeOrders', 'cos'].forEach(k => H.cset(k, []));

const W = [];
const cards = c => c.ev(() => [...document.querySelectorAll('#_sbOv [data-sb-card]')].map(x => ({ n: x.getAttribute('data-sb-card'), k: x.getAttribute('data-sb-kind'), menu: !!x.querySelector('[data-sb-act="menu"]') })));
const open = async c => { await c.ev(() => { const o = document.getElementById('_sbOv'); if (o) o.remove(); window._gcOpenSupplierBills(); }); await H.waitFor(c, () => !!document.querySelector('#_sbOv [data-sb-accts]'), null, 10000); await sleep(250); };
const rec = (c, n) => c.ev(nm => { const r = (window._crm.vendors || []).find(x => x && (x.name === nm)); return r ? JSON.parse(JSON.stringify(r)) : null; }, n);
try {
  console.log('B. Owner — the Accounts grid');
  const O = await H.computer('OWNER', { build: BUILD }); W.push(O);
  await H.signIn(O, OWNER, 9000);
  await H.waitFor(O, () => (window._crm && window._crm.vendors || []).some(v => v && v.name === 'Portal Lumber Demo') && window._gcSB && window._gcOpenSupplierBills ? 1 : 0, null, 60000);
  await sleep(1500);
  await open(O);
  let cs = await cards(O), nm = cs.map(x => x.n).sort();
  ok(JSON.stringify(nm) === JSON.stringify(['Billed Rental Demo', 'CRM Supply Demo', 'Portal Lumber Demo']), 'Accounts: the portal supplier, the CRM supplier and the company with a bill — nothing else', nm);
  const st = await O.ev(() => { const h = document.querySelector('#_sbOv [data-sb-head]'), c = document.getElementById('_sbClose'), a = document.getElementById('_sbNew');
    const g = e => getComputedStyle(e).backgroundColor; return { head: g(h), close: g(c), add: g(a), hide: (document.querySelector('#_sbOv [data-sb-act="showall"]').parentNode.textContent) }; });
  const navy = c => /rgb\(15, 36, 64\)/.test(c);
  ok(!navy(st.head) && !navy(st.close) && st.head === 'rgb(248, 250, 252)', 'header and Close are light, not navy', st);
  ok(st.add === 'rgb(34, 197, 94)', 'the green ＋ Add a bill stays', st.add);
  ok(/2 not suppliers/.test(st.hide), 'Show all companies says how many are hidden (marketing, membership)', st.hide);
  if (SHOTS) { await O.page().setViewportSize({ width: 1440, height: 900 }); await sleep(300); await O.page().screenshot({ path: path.join(SHOTS, 'supplierbills.png') }); }

  console.log('C. Show all · Mark as supplier · Not a supplier · Add supplier account');
  await O.ev(() => { const b = document.querySelector('#_sbOv [data-sb-act="showall"]'); b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); });
  await H.waitFor(O, () => document.querySelectorAll('#_sbOv [data-sb-card]').length > 3 ? 1 : 0, null, 8000); await sleep(200);
  cs = await cards(O); nm = cs.map(x => x.n);
  ok(nm.includes('Demo Marketing Co') && nm.includes('Sample Builders Association') && !nm.some(n => /Framing|Drywall|Pat Example|Roofing|Sample Employee/.test(n)), 'Show all: other companies too — never subs or employees', nm);
  await O.ev(() => { document.querySelector('#_sbOv [data-sb-card="Demo Marketing Co"] [data-sb-act="menu"]').click(); });
  await O.ev(() => { document.querySelector('#_sbOv [data-sb-card="Demo Marketing Co"] [data-sb-act="mksup"]').click(); });
  await H.waitFor(O, () => { const c = document.querySelector('#_sbOv [data-sb-card="Demo Marketing Co"]'); return c && c.getAttribute('data-sb-kind') === 'supplier' ? 1 : 0; }, null, 8000);
  let r = await rec(O, 'Demo Marketing Co');
  ok(r && r.payeeKind === 'supplier' && r.isSupplier === true && r.vendorType === 'Supplier', 'Mark as supplier: saved on the company record', r);
  await O.ev(() => { document.querySelector('#_sbOv [data-sb-card="Demo Marketing Co"] [data-sb-act="menu"]').click(); });
  await O.ev(() => { document.querySelector('#_sbOv [data-sb-card="Demo Marketing Co"] [data-sb-act="notsup"]').click(); });
  await H.waitFor(O, () => { const c = document.querySelector('#_sbOv [data-sb-card="Demo Marketing Co"]'); return c && c.getAttribute('data-sb-kind') === 'other' ? 1 : 0; }, null, 8000);
  r = await rec(O, 'Demo Marketing Co');
  ok(r && r.isSupplier === false && r.supplierNo === true && r.vendorType === '', 'Not a supplier: saved on the record', r);
  await O.ev(() => { const b = document.querySelector('#_sbOv [data-sb-act="showall"]'); b.checked = false; b.dispatchEvent(new Event('change', { bubbles: true })); });
  await H.waitFor(O, () => document.querySelectorAll('#_sbOv [data-sb-card]').length === 3 ? 1 : 0, null, 8000);
  await O.ev(() => document.querySelector('#_sbOv [data-sb-act="addacct"]').click());
  await H.waitFor(O, () => !!document.querySelector('[data-sb-modal] [data-sb-f="name"]'), null, 5000);
  await O.ev(() => { const f = k => document.querySelector('[data-sb-modal] [data-sb-f="' + k + '"]'); f('name').value = 'New Concrete Demo'; f('account').value = 'X-9'; f('terms').value = 'Net 15';
    document.querySelector('[data-sb-modal] [data-sb-yes]').click(); });
  await H.waitFor(O, () => !!document.querySelector('#_sbOv [data-sb-card="New Concrete Demo"]'), null, 8000);
  r = await rec(O, 'New Concrete Demo');
  ok(r && r.type === 'Supplier' && r.isSupplier === true && r.isSub === false && r.account === 'X-9' && r.terms === 'Net 15', '＋ Add supplier account: a Supplier company record', r);
  const pick = await O.ev(async () => { document.getElementById('_sbNew').click(); for (let i = 0; i < 40 && !document.getElementById('_sb_sups'); i++) await new Promise(r => setTimeout(r, 100));
    const l = [...document.querySelectorAll('#_sb_sups option')].map(o => o.value); document.getElementById('_sb_cancel').click(); return l; });
  ok(pick.includes('New Concrete Demo') && pick.includes('Billed Rental Demo') && !pick.some(n => /Framing|Marketing|Pat Example|Sample Employee/.test(n)), 'Add a bill picker: suppliers + billed names only', pick);
  await sleep(500);
  const errs = O.errs.filter(e => !/ResizeObserver|Script error/i.test(e));
  ok(!errs.length && !O.dialogs.length, 'no page errors, no browser dialogs', { errs, d: O.dialogs });

  console.log('D. A staff member (not office)');
  const S = await H.computer('STAFF', { build: BUILD }); W.push(S);
  await H.signIn(S, STAFF, 9000);
  await H.waitFor(S, () => (window._crm && window._crm.vendors || []).some(v => v && v.name === 'Portal Lumber Demo') && window._gcSB && window._gcOpenSupplierBills ? 1 : 0, null, 60000);
  await sleep(1500); await open(S);
  const sc = await cards(S), add = await S.ev(() => !!document.querySelector('#_sbOv [data-sb-act="addacct"]'));
  ok(sc.length >= 3 && !sc.some(x => x.menu) && !add, 'staff: sees the suppliers, no ⋯ and no ＋ Add supplier account', { sc, add });
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { for (const c of W) await c.b.close().catch(() => {}); }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
