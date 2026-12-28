/* The Marketing Manager opened Marketing > Connect and read "Not part of the Marketing Manager profile. Try again", and the same on Monthly plan, Jobs & LSA leads and Trends & timing.
   The server lets that position in; the page itself turned the calls back before they left. This test takes the page's own list and asks the real server as the Marketing Manager.
   Run from the repo root: node tools/tests/test_MMDOORS_fn.mjs <repo folder>   (made-up people only, no browser) */
import fs from 'fs'; import path from 'path';
const ROOT = path.resolve(process.argv[2] || '.'); const { call, P, H, DBT } = await import('./wholepath_world.mjs'); let ok = 0, bad = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('ok  ', n); } else { bad++; console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
{ const m = DBT('gc_staff').get(P.mkt[0]); Object.assign(m, { active: false, profile: 'marketing', mkt_active: true }); }   /* the seat as it is kept: no staff row that is on, only the marketing one */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), at = html.indexOf('var MM_FNS = {'), src = html.slice(at, html.indexOf('function mmFeedDrop', at));
const refused = new Function('location', 'mmAnswer', src + '; return mmFnRefused;')({ href: 'https://crm.example.test/' }, code => code), F = n => refused('/.netlify/functions/' + n);
const code = ['mkt-plan.js', 'mkt-trends.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n') + html.slice(html.indexOf('<script id="gc-patch-mktlink">'), html.indexOf('</script>', html.indexOf('<script id="gc-patch-mktlink">')));
const used = [...new Set([...code.matchAll(/(?:post|X\.api)\('([\w-]+)/g)].map(m => m[1]))];
T('the pages found and the functions they ask', ['mkt-connect', 'gcal-oauth', 'mkt-plan', 'mkt-trends', 'soc'].every(n => used.includes(n)), used);
for (const [n, body, hd, page] of [['mkt-connect', { op: 'status' }, null, 'Connect'], ['gcal-oauth', {}, { $q: '?op=status' }, 'Connect, the Google row'], ['mkt-plan', { op: 'view', month: '' }, null, 'Monthly plan'], ['mkt-plan', { op: 'mm_view' }, null, 'Jobs & LSA leads'], ['mkt-trends', { op: 'view' }, null, 'Trends & timing']]) {
  const r = await call(n, body, 'mkt', hd); T(page + ': the server answers the Marketing Manager', (r.status || r.code) === 200 && r.d !== null, r); T(page + ': the page lets the call out', F(n) === null, F(n)); T('   … and no contract, invoice or pay amount is in the answer', !/"(contract|contractAmount|invoiced|balance|commission|rate)":/.test(JSON.stringify(r)), Object.keys(r)); }
{ /* the admins' switch "Marketing Manager sees sold values" also counts on Trends & timing (made-up won lead) */
  const at = new Date(Date.now() - 20 * 864e5).toISOString(); H.cset('leads', [{ id: 'L9', name: 'Lee Example', source: 'Website', stage: 'Won', type: 'Roof', wonAmount: 21507, value: 21507, projectId: 'P9', createdAt: at, updatedAt: at }]); H.cset('projects', [{ id: 'P9', name: 'Lee Example', leadId: 'L9', status: 'Active', contract: 21507, type: 'Roof', createdAt: at }]);
  const view = async () => JSON.stringify((await call('mkt-trends', { op: 'view', fresh: true }, 'mkt')).data), on = await view(); H.cset('gc_mkt_admin', { mm: { soldValues: false } }); const off = await view();
  T('Trends: sold amounts as on "My leads" while the switch is on', /21507/.test(on), on.slice(0, 200)); T('   … and none when an admin turned it off (the counts stay)', !/21507/.test(off) && /"won":1/.test(off), off.slice(0, 200)); }
for (const n of ['staff-admin', 'invoice-send', 'payroll', 'portal', 'texts', 'lead-intake', 'users']) T(n + ' stays closed for the Marketing Manager', F(n) === 403, F(n));
console.log((bad ? 'RED ' : '') + 'MMDOORS_fn: ' + ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
