// test_FINDALL.mjs <build> [pictures] — owner 12/29: "everything should be able to be found in search". Types the name of every menu tab, 💎 item,
// Systems tile, payroll / accounting / marketing page and Admin settings section and wants it in the list; opens one of each kind. Made-up data.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 900))); };
const ME = Object.keys(ACCOUNTS).find(k => ACCOUNTS[k].role === 'admin'), PM = Object.keys(ACCOUNTS).find(k => ACCOUNTS[k].id === 'u-pm');
resetCloud(); cset('users', [{ id: 'u1', name: 'Owner One', email: ME, role: 'Admin', active: true }, { id: 'u3', name: 'Pat Manager', email: PM, role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Deck', client: 'Sample Client', status: 'active', pm: 'Owner One' }]); cset('estimates', [{ id: 'E1', name: 'Quillfeather Porch', client: 'Sample Client', status: 'Draft', lines: [] }]);
const type = async (P, t) => { const i = P.locator('#_masterSearch input:visible').first(); await i.click(); await i.fill(''); await i.pressSequentially(t, { delay: 15 }); await sleep(1200); };
const list = A => A.ev(() => ((document.querySelector('#_masterSearchResults') || {})._gcHits || []).map(h => (h.group || h.type) + ' | ' + h.label));
const pick = async (A, re) => { const i = (await list(A)).findIndex(x => re.test(x)); if (i < 0) return false; await A.page().locator('#_masterSearchResults [data-idx="' + i + '"]').click(); return true; };
const start = async (name, email) => { const A = await computer(name, { build, viewport: { width: 1440, height: 900 } }); ok(await signIn(A, email, 60000), name + ': signed in'); await waitFor(A, () => !!(window._gcFeatSearch && window._crm && !document.getElementById('gc-boot-cover')), null, 60000); await sleep(5000); return A; };
await Promise.all([async () => {
  const A = await start('owner', ME), P = A.page();
  const r = await A.ev(() => { const F = window._gcFeatSearch, bare = t => String(t).replace(/\s+/g, ' ').trim().replace(/^[^A-Za-z0-9]+/, '').replace(/\s*\(\d[\d,]*\)\s*$/, '').trim(), all = F.all(), miss = [], kinds = {};
    all.forEach(x => { kinds[x.page || x.kind] = (kinds[x.page || x.kind] || 0) + 1; const n = bare(x.t), top = F.merge([{ type: 'project', label: 'x' }], n).filter(h => h.feat).map(h => h.label.toLowerCase()); if (top.indexOf(n.toLowerCase()) < 0) miss.push((x.page || x.kind) + ': ' + n); });
    const known = {}; all.forEach(x => known[bare(x.t).toLowerCase()] = 1); const out = [];
    (window._gcSys.tileList() || []).forEach(t => { if (!known[bare(t.b).toLowerCase()]) out.push('tile ' + t.b); }); (window._gcMkt.secs() || []).forEach(t => { const n = bare(t.l).toLowerCase(); if (!known[n] && !known['marketing: ' + n]) out.push('mkt ' + t.l); });
    return { n: all.length, kinds, miss, out }; });
  console.log('found by name: ' + r.n + ' ' + JSON.stringify(r.kinds)); ok(r.n > 120 && !r.miss.length, 'every one is found by its own name', r.miss); ok(!r.out.length, 'no Systems tile or marketing page left out', r.out);
  for (const [q, re] of [['paid through', /Payroll settings/], ['print checks', /Sub check run/], ['bank statement', /Match/], ['p&l', /Profit & loss/], ['door hangers', /Neighborhood/], ['billing', /\| Invoices/], ['calendar', /\| Schedule/], ['how to', /Training/], ['quillfeather', /Estimates \| Quillfeather/]]) { await type(P, q); const h = await list(A); ok(h.some(x => re.test(x)), 'typing "' + q + '"', h.slice(0, 8)); if (SHOTS && q === 'print checks') await P.screenshot({ path: SHOTS + '/find_payroll.png' }); }
  await type(P, 'payroll settings'); await pick(A, /Payroll settings/); ok(await waitFor(A, () => { const b = document.querySelector('[data-tab="settings"]'); return !!(b && b.getClientRects().length); }, null, 15000), 'a click opens Payroll');
  await type(P, 'job profit'); await pick(A, /Job profit/); ok(await waitFor(A, () => window._gcAcctUI.state().cur === 'jobs' && !!document.getElementById('gck-root'), null, 20000), 'a click opens Accounting at Job profit');
  await type(P, 'neighborhood'); await pick(A, /Neighborhood/); ok(await waitFor(A, () => !!document.querySelector('#_gcMktOv [data-gmt-sec="neighbors"]'), null, 10000), 'a click opens that marketing page'); await A.ev(() => window._gcMkt.close());
  await type(P, 'sub portal accounts'); ok(await pick(A, /Sub portal accounts/), 'a Systems tile can be clicked'); await sleep(1500);
  ok(!A.errs.length, 'no page errors', A.errs.slice(0, 3)); await A.close();
}, async () => {
  const A = await start('pm', PM); await A.ev(() => { document.querySelector('#_masterSearch input').focus(); }); await sleep(800);
  const r = await A.ev(() => { const all = window._gcFeatSearch.all(); return { bad: all.filter(x => x.page === 'payroll' || x.page === 'acct' || /^(sec|row)$/.test(x.kind) || /Supabase|Netlify|Google Admin|Connect Google/.test(x.t)).map(x => (x.page || x.kind) + ' ' + x.t), est: window._gcFeatSearch.merge([], 'quillfeather').length, n: all.length }; });
  ok(!r.bad.length && !r.est, 'a PM gets no payroll, accounting, admin pages or estimates this way', r); await A.close();
}].map(f => f().catch(e => ok(false, 'stopped: ' + String(e.message).split('\n')[0]))));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
