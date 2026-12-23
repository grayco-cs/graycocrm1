// test_VENDSEED.mjs <build-dir> — the app's built-in starter supplier list (Home Depot Pro, Lowe's Pro …) is never written over the company's own suppliers.
// Found 12/23: a device shows the starter list until the real one arrives; something saved in that moment renamed the shared supplier V1 and brought back deleted ones.
// Here: a new computer (nothing on it yet) saves a supplier change the moment the page can. Made-up data only.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]); ['customers', 'leads', 'expenses', 'invs'].forEach(k => H.cset(k, []));
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'T2001', status: 'active', type: 'Residential', createdAt: ago(300), updatedAt: ago(5) }]);
H.cset('vendors', [{ id: 'V1', name: 'Demo Lumber Supply', phone: '555-0100', type: 'supplier', category: 'Lumber', updatedAt: ago(30) }, { id: 'V900', name: 'Demo Tile Co', isSub: true, trade: 'Tile', updatedAt: ago(30) }]);
H.cset('ccCards', [{ id: 'CC1', name: 'Demo card', bank: 'chase', last4: '0000', active: true, updatedAt: ago(30) }]);
const c = await H.computer('New', { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => {
  window.confirm = () => true; window.alert = () => {}; window.__seen = 0; window.__did = '';
  const t = setInterval(() => { try { const v = (window._crm && window._crm.vendors) || []; if (v.some(x => x && x.name === 'Home Depot Pro')) window.__seen++;
    if (!window.__did && window._setVendors && v.length) { window.__did = v[0].name; window._setVendors(p => p.map((x, i) => i ? x : Object.assign({}, x, { note: 'account rep called', updatedAt: new Date().toISOString() }))); } } catch (e) {} }, 60); }] });
const names = () => (H.cget('vendors') || []).filter(x => x && !x.deleted).map(x => x.id + ':' + x.name).sort().join();
try {
  await H.signIn(c, ADMIN, 60000); await H.waitFor(c, () => !!(window._crm && (window._crm.projects || []).length && window.__did), null, 60000); await H.sleep(15000);
  const d = await c.ev(() => ({ did: window.__did, seen: window.__seen }));
  ok(!d.seen, 'the starter list is never shown as if it were ours', d); ok(d.did === 'Demo Lumber Supply', 'the first thing that can be changed is our own supplier', d);
  ok(names() === 'V1:Demo Lumber Supply,V900:Demo Tile Co', 'the shared list keeps our names, and nothing is added', names().slice(0, 300));
  ok((H.cget('vendors') || []).some(v => v.id === 'V1' && v.phone === '555-0100' && v.note), 'the change itself is saved, the rest of the record kept', (H.cget('vendors') || [])[0]);
  const us = (H.cget('users') || []).filter(u => u && !u.deleted && !u._seed && !/^(U5|UOFFICE)$/.test(u.id)) /* the shared office login is always there on purpose; _seed = the signed-in admin until their record arrives, it gives way by itself */.map(u => u.id + ':' + (u.active !== false)); ok(us.length === 1, 'nor is anyone added to the team list', us);
  const cu = H.cget('customers') || [], pr = (H.cget('projects') || []).length; ok(!cu.length && pr === 1, 'nor customers or jobs', { cu: cu.length, pr });
  const cc = (H.cget('ccCards') || []).filter(x => x && !x.deleted); ok(cc.length === 1 && cc[0].name === 'Demo card' && cc[0].last4 === '0000', 'the company cards are ours too (no built-in ones)', cc);
  ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`VENDSEED ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
