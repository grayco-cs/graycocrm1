// test_INVROWS.mjs <build-dir> [shot-dir] — three of the owner's screenshots, 12/21, as he had them. Offline, made-up data.
//   1. "this is on every page": 🙏 Resend invites, seen on Approvals, then another page opened → it must not follow.
//   2. "buttons should all be same and use cursor hand": the buttons on an invoice row, before any sheet was opened.
//   3. a bill from "Q&A construction" with "Q & A Construction, LLC" on the list "is not in your sub list".
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const OWN = 'owner.ivr@grayco-cs.com'; ACCOUNTS[OWN] = { id: 'u-ivr', name: 'Demo Owner IR', role: 'admin' };
const at = '2026-12-01T12:00:00.000Z', inv = (id, x) => Object.assign({ id, type: 'sub', pid: 'P1', amt: 1000, date: '2026-12-01', recvDate: '2026-12-01', status: 'sent', po: 'T1', desc: id }, x);
resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner IR', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Customer', autoPO: 'T1', status: 'active', type: 'Residential', createdAt: at, updatedAt: at }]);
cset('invs', [inv('S1', { sub: 'Q&A construction' }), inv('S2', { sub: 'Demo Unknown Drywall' }), inv('S3', { sub: 'Demo Plumbing LLC' }), inv('C1', { type: 'client', client: 'Demo Customer', invNum: '1050' })]);
cset('subs', [{ id: 'V1', name: 'Q & A Construction, LLC', isSub: true, portal: { status: 'approved' } }, { id: 'V2', name: 'Demo Plumbing LLC', isSub: true }, { id: 'V3', name: 'Q&A Roofing', isSub: true }]);
['expenses', 'leads', 'customers', 'gc_approval_queue', 'schedule', 'estimates'].forEach(k => cset(k, []));
H.onFn('portal', () => ({ ok: true, items: [], list: [] }));
H.onFn('subportal', () => ({ ok: true, waiting: 7, days: 7, failed: 0, jobs: [{ job: 'Demo Bid Job', waiting: 7 }], people: [], preview: 'Demo apology text' }));
const A = await computer('ir', { build }), p = A.page();
const ev = async (f, a) => { for (let i = 0; ; i++) { try { return await A.ev(f, a); } catch (e) { if (i > 5 || !/context was destroyed|navigation/i.test(String(e))) throw e; await sleep(1500); } } };
const until = async (f, a, t) => { const t0 = Date.now(); while (Date.now() - t0 < (t || 20000)) { const v = await ev(f, a).catch(() => null); if (v) return v; await sleep(400); } return null; };
const seen = () => { const c = document.querySelector('[data-apology]'); return !!(c && c.isConnected && c.getClientRects().length); };
try {
  ok(await signIn(A, OWN, 30000), 'the owner signs in');
  await until(() => (window._crm && (window._crm.invoices || []).length >= 4 && window._gcPayDetail && window._gcApology && window._gcSubMatch) ? 1 : 0, null, 60000); await sleep(1500);
  await ev(() => window._setView('approvals')); ok(await until(seen), 'on Approvals the 🙏 card shows');
  await ev(() => window._setView('invoices')); await until(() => !!document.querySelector('main tr .gc-pd-btn')); await sleep(1200);
  ok(!await ev(seen), 'on Invoices it is gone');
  await ev(() => window._setView('accounting')); await sleep(2500); ok(!await ev(seen), 'on Accounting it is gone');
  await ev(() => window._setView('approvals')); ok(await until(seen), 'back on Approvals it is there again');
  await ev(() => window._setView('invoices')); await until(() => !!document.querySelector('main tr .gc-pd-btn')); await sleep(1000);
  const look = () => { const tr = document.querySelector('main tr .gc-pd-btn').closest('td'); return [...tr.querySelectorAll('button')].map(b => { const c = getComputedStyle(b); return { t: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height), fs: c.fontSize, bg: c.backgroundColor, bd: c.borderTopColor + c.borderTopWidth, r: c.borderTopLeftRadius, cur: c.cursor, tt: c.textTransform }; }); };
  const b = await ev(look), k = b.map(x => JSON.stringify(Object.assign({}, x, { t: 0 })));
  ok(b.length >= 6 && new Set(k).size === 1, 'every button on the row looks the same (' + b.map(x => x.t).join(' · ') + ')', b);
  ok(b.every(x => x.cur === 'pointer'), 'every one has the hand cursor', b.filter(x => x.cur !== 'pointer'));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'rows_client.png') });
  await ev(() => { const b = [...document.querySelectorAll('main button')].find(b => b.textContent.trim().startsWith('Sub Invoices')); if (b) b.click(); }); await sleep(2500);
  const rows = await ev(() => [...document.querySelectorAll('main tr')].filter(r => r.querySelector('select')).map(r => ({ text: r.innerText.replace(/\s+/g, ' ').slice(0, 200), warn: /not in your sub list/.test(r.textContent), val: [...r.querySelectorAll('select')].map(s => s.selectedOptions[0] && s.selectedOptions[0].textContent) })));
  const row = d => rows.find(r => new RegExp('\\b' + d + '\\b').test(r.text)) || {};
  ok(row('S1').warn === false && (row('S1').val || []).some(v => /^Q & A Construction, LLC/.test(v)), '"Q&A construction" is the portal’s "Q & A Construction, LLC": no warning, picked', row('S1'));
  ok(row('S2').warn === true, 'a name nobody has is still flagged', row('S2')); ok(row('S3').warn === false, 'an exact name still matches', row('S3'));
  ok((cget('invs') || []).find(x => x.id === 'S1').sub === 'Q&A construction', 'the bill itself is not changed');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'rows_sub.png') });
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
try { await A.close(); } catch (e) {}
console.log(`INVROWS ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
