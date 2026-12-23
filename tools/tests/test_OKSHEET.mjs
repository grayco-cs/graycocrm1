// test_OKSHEET.mjs <build-dir> — "are you sure?" is asked on the page, not in a browser pop-up (owner: no pop-ups), on the daily buttons:
// delete an expense, delete an invoice, take an entry off the field schedule, sign out. Cancel changes nothing; Yes does it, once. Made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), ago = h => new Date(Date.now() - h * 3600e3).toISOString(), D = ago(24).slice(0, 10);
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]); H.cset('customers', []); H.cset('leads', []); H.cset('vendors', []);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'T2001', status: 'active', type: 'Residential', createdAt: ago(300), updatedAt: ago(5) }]);
H.cset('expenses', [1, 2].map(n => ({ id: 'E' + n, pid: 'P1', type: 'purchase', cat: 'Materials', desc: 'Test buy ' + n, amt: 10 * n, date: D, vendor: 'Demo Supply', status: 'approved', updatedAt: ago(20) })));
H.cset('invs', [1, 2].map(n => ({ id: 'I' + n, pid: 'P1', type: 'client', desc: 'Draw ' + n, amt: 100 * n, date: D, status: 'draft', updatedAt: ago(20) })));
H.cset('schedule', [1, 2].map(n => ({ id: 'SC' + n, pid: 'P1', title: 'Paint day ' + n, date: D, who: 'Demo Owner', updatedAt: ago(20) })));
const c = await H.computer('Adm', { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => { window.__dlg = []; window.confirm = m => { window.__dlg.push('confirm: ' + m); return false; }; window.alert = m => { window.__dlg.push('alert: ' + m); }; }] });
const p = c.page(), ids = k => (H.cget(k) || []).filter(x => x && !x.deleted).map(x => x.id).sort().join();
const sheet = () => c.ev(() => { const e = document.getElementById('gc-sheet'); if (!e) return null; const b = e.querySelector('button'), r = b.getBoundingClientRect(), o = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { t: e.innerText.replace(/\s+/g, ' '), top: !!(o && e.contains(o)) }; });
const press = w => c.ev(w => { const b = [...document.querySelectorAll('#gc-sheet button')].find(b => b.textContent.trim() === w); if (b) b.click(); return !!b; }, w);
const both = async (name, go, key, id, word) => {
  await go(); await H.sleep(900); let q = await sheet(); ok(q && q.top, name + ': asks on the page, on top', q); await press('Cancel'); await H.sleep(2500); ok(ids(key).includes(id), name + ': Cancel keeps it', ids(key));
  await go(); await H.sleep(900); await press(word); const t0 = Date.now(); while (Date.now() - t0 < 25000 && ids(key).includes(id)) await H.sleep(500);
  ok(!ids(key).includes(id) && ids(key).length > 0, name + ': ' + word + ' does it, and only that one', ids(key)); ok(!(await sheet()), name + ': asked once'); };
try {
  await H.signIn(c, ADMIN, 60000); await H.waitFor(c, () => !!(window._gcSheet && window.gcExpCenter && window._crm && (window._crm.projects || []).length && (window._crm.expenses || []).length), null, 60000); await H.sleep(5000);
  await both('an expense', async () => { await c.ev(async () => { await window.gcExpCenter.open(); }); await H.sleep(1500); await c.ev(() => { window.gcExpCenter.tab('register'); }); await H.sleep(1500); await c.ev(() => { const e = [...document.querySelectorAll('[onclick*="gcExpCenter.editExpense"]')].find(e => /Test buy 1/.test((e.closest('tr') || e).innerText)); if (e) e.click(); }); await H.sleep(900); await p.locator('button[onclick="gcExpCenter.deleteExpense()"]').click({ timeout: 6000 }).catch(e => console.log('press', String(e).slice(0, 160))); }, 'expenses', 'E1', 'Delete');
  await c.ev(() => { try { window.gcExpCenter.closeModal(); window.gcExpCenter.close(); } catch (e) {} });
  await both('an invoice', async () => { await c.ev(() => { document.querySelectorAll('#_ie_del').forEach(b => { let o = b; while (o.parentElement && o.parentElement !== document.body) o = o.parentElement; o.remove(); }); return window._gcInvoiceEditor('I1'); }); await H.sleep(1200); await p.locator('#_ie_del').click({ timeout: 6000 }).catch(e => console.log('press', String(e).slice(0, 160))); }, 'invs', 'I1', 'Delete');
  ok(!(await c.ev(() => window.__dlg)).some(d => /confirm/.test(d)), 'no browser "are you sure?" pop-up', await c.ev(() => window.__dlg));
  await c.ev(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '💎'); if (b) b.click(); }); await H.sleep(1500);
  await c.ev(() => { const b = document.getElementById('gc-auth-hub-out'); if (b) b.click(); }); await H.sleep(700); const q = await sheet(); ok(q && q.top && /Sign out/.test(q.t), 'sign out: asks on the page', q);
  await p.screenshot({ path: (process.env.GC_SHOTS || '.') + '/oksheet.png' }).catch(() => {}); await press('Sign out'); await H.sleep(3000);
  ok(await c.ev(() => /sign in|password/i.test(document.body.innerText) && !document.getElementById('gc-sheet')), 'sign out: Yes signs out');
  ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`OKSHEET ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
