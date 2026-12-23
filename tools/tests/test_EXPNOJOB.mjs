// test_EXPNOJOB.mjs <build-dir> — Accounting → ✏️ Manual Entry, the way the office types it (12/23): an expense with no job picked and a payee
// nobody has on the list. Before: three browser pop-ups in a row; "create a project" wrote the job into this computer's store only (never
// to the cloud, the expense never on it), and "add them as a sub" the same. Now: it saves, says where it is, and one button adds the payee
// to the shared list. Made-up data only.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office'), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
H.resetCloud(); H.cset('users', [{ id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]); H.cset('customers', []); H.cset('leads', []); H.cset('expenses', []);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'T2001', status: 'active', type: 'Residential', createdAt: ago(300), updatedAt: ago(5) },
  /* ACTIVELOW: a maintenance job saved as "Active" is a real job; an imported customer with the same word is not */
  { id: 'MT1', name: 'Sample Apartments unit 4', autoPO: 'T2002', status: 'Active', source: 'Maintenance', keepAsJob: true, createdAt: ago(50), updatedAt: ago(5) },
  { id: 'QB1', name: 'Old Import Person', status: 'Active', source: 'QuickBooks', createdAt: ago(900), updatedAt: ago(900) }]);
H.cset('vendors', [{ id: 'S1', name: 'Known Drywall', company: 'Known Drywall', trade: 'Drywall', createdAt: ago(300), updatedAt: ago(300) }]);
const c = await H.computer('Off', { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => { window.__dlg = []; window.confirm = m => { window.__dlg.push(m); return true; }; window.prompt = m => { window.__dlg.push(m); return 'New Typed Job'; }; window.alert = m => { window.__dlg.push(m); }; }] });
try {
  await H.signIn(c, OFFICE, 60000); await H.waitFor(c, () => !!(window.gcExpCenter && window._crm && (window._crm.projects || []).length && window._setVendors), null, 60000); await H.sleep(4000);
  const enter = async (o) => { await c.ev(() => window.gcExpCenter.open()); await H.sleep(1500); await c.ev(() => window.gcExpCenter.tab('manual')); await H.sleep(500);
    await c.ev(o => { const v = (i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      v('gc-man-amt', o.amt); v('gc-man-desc', o.desc); v('gc-man-job', o.job); const p = [...document.querySelectorAll('#gc-exc-f-payee')].pop(); p.value = o.payee; }, o);
    await c.ev(() => document.querySelector('button[onclick="gcExpCenter.saveManual()"]').click()); await H.sleep(6000); };
  await enter({ amt: '41.25', desc: 'Screws and tape', job: '', payee: 'Brand New Supply' });
  const st = () => c.ev(() => (document.getElementById('gc-man-status') || {}).innerText || '');
  const s1 = await st(), dlg = await c.ev(() => window.__dlg);
  ok(!dlg.length, 'no browser pop-ups', dlg);
  ok(/saved/i.test(s1) && /no job/i.test(s1), 'the form says it is saved, with no job, and where to pick one', s1);
  ok((H.cget('expenses') || []).some(e => /Screws and tape/.test(e.desc)), 'the expense reached the shared books', (H.cget('expenses') || []).length);
  ok(await c.ev(() => !(window._crm.projects || []).some(p => /New Typed Job/.test(p.name || ''))), 'no half-made job appears on this computer');
  const add = await c.ev(() => { const b = document.querySelector('#gc-man-status [data-exp-addpayee]'); if (b) b.click(); return !!b; }); await H.sleep(9000);
  const vs = (H.cget('vendors') || []).filter(v => /Brand New Supply/.test(v.name || ''));
  ok(add && vs.length === 1, 'one press adds the payee to the shared Subs / Vendors list', { add, n: vs.length, st: await st() });
  await c.page().screenshot({ path: (process.env.GC_SHOTS || '.') + '/expnojob.png' }).catch(() => {});
  const jobs = await c.ev(() => [...document.querySelectorAll('#gc-man-job option')].map(o => o.value));
  ok(jobs.includes('P1') && jobs.includes('MT1') && !jobs.includes('QB1'), 'the job list has the maintenance job, not the imported customer', jobs);
  await enter({ amt: '12.50', desc: 'Paint', job: 'P1', payee: 'Known Drywall' }); const s2 = await st();
  ok(!/no job/i.test(s2) && !(await c.ev(() => !!document.querySelector('#gc-man-status [data-exp-addpayee]'))) && !(await c.ev(() => window.__dlg)).length, 'a job and a known payee → just saved', s2);
  ok((H.cget('expenses') || []).some(e => e.desc === 'Paint' && e.pid === 'P1'), 'it is on the job');
  ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`EXPNOJOB ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
