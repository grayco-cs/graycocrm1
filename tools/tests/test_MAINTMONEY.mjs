// test_MAINTMONEY.mjs <repo> [shots-dir] — patch MAINTMONEY: the 🛠 Maintenance tab with the server's shorter answer, as a PM, an Assistant PM (phone) and a
// superintendent: it opens without errors, shows only their jobs, and no $ for the last two; also the job's 🛠 Maintenance window. The real server code on
// the made-up cloud; made-up people.
import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', H = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib/wN/harness_N_dsf2.mjs')).href), { cset, cloud } = H;
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const require = createRequire(import.meta.url), res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }), row = k => { const r = cloud.get(k); return r ? [{ key: k, value: r.value, updated_at: r.updated_at }] : []; };
globalThis.fetch = async (url, o) => { url = String(url); o = o || {}; if (!/\/rest\/v1\/gc_kv/.test(url)) return res(200, []);
  if ((o.method || 'GET') === 'POST') { [].concat(JSON.parse(o.body)).forEach(x => { let v = x.value; try { if (typeof v === 'string') v = JSON.parse(v); } catch (e) {} cset(x.key, v); }); return res(201, {}); }
  const eq = /key=eq\.([^&]+)/.exec(url), inn = /key=in\.\(([^)]*)\)/.exec(url); return res(200, eq ? row(decodeURIComponent(eq[1])) : inn ? decodeURIComponent(inn[1]).split(',').map(k => k.replace(/"/g, '')).flatMap(row) : []); };
Object.assign(process.env, { SUPABASE_URL: 'https://fake-mm.supabase.co', SUPABASE_SERVICE_KEY: 'sb_test_only_not_a_key', PORTAL_MAIL_OFF: '1' });
const X = require(path.join(build, 'netlify/functions/portal-plus.js'))._x9, P = { pm: ['Demo Pm', 'Project Manager'], apm: ['Demo Apm', 'Assistant Project Manager'], super: ['Demo Super', 'Superintendent'] }; let WHO = null;
for (const k of Object.keys(P)) H.ACCOUNTS[k + '@example.test'] = { id: 'u-' + k, name: P[k][0], role: 'staff' };
H.onFn('portal-plus', async ({ body }) => (await X.staffAct(body || {}, WHO)).out);
H.resetCloud(); const at = new Date().toISOString();
cset('users', Object.keys(P).map(k => ({ id: 'u-' + k, name: P[k][0], email: k + '@example.test', role: P[k][1], active: true })).concat([{ id: 'u9', name: 'Other Pm', email: 'o@example.test', role: 'Project Manager', active: true }]));
const J = (id, name, pm, x) => Object.assign({ id, name, client: name + ' LLC', type: 'Commercial', status: 'active', contractStatus: 'signed', pm, address: '1 Demo St, Memphis, TN 38103', createdAt: at, updatedAt: at }, x);
cset('projects', [J('MM1', 'Alder Plaza', 'Demo Pm', { apm: 'Demo Apm', superintendent: 'Demo Super' }), J('MM2', 'Birch Tower', 'Other Pm')]);
const C = (id, pid, price) => ({ id, pid, planId: 'c_roof', planName: 'Roof Maintenance ' + pid, status: 'signed', market: 'commercial', freq: 'twice', visitsPerYear: 2, price, cost: 900, soldBy: 'Demo Pm', signName: 'Demo Signer', signedAt: at, nextVisit: '2027-02-02', invoices: [{ year: '1.1', status: 'paid', amount: price / 2, paidAt: at }], visits: [] });
cset('gc_maint', [C('c1', 'MM1', 4100), C('c2', 'MM2', 6300)]); cset('gc_maint_visits', ['1', '2'].map(i => ({ id: 'v' + i, contractId: 'c' + i, pid: 'MM' + i, planName: 'Roof', property: i === '1' ? 'Alder' : 'Birch', date: '2027-02-02', status: 'planned' })));
cset('gc_maint_props', { MM1: { emready: { building: 'Flat roof', contacts: [{ name: 'Site Contact', phone: '9015550111' }], shutoffs: [{ what: 'Water', location: 'Basement door' }] } } });
for (const [k, mobile] of [['pm', false], ['apm', true], ['super', false]]) {
  WHO = { ok: true, email: k + '@example.test', name: P[k][0], role: 'staff' }; const c = await H.computer('MM-' + k, { build, mobile });
  await H.signIn(c, k + '@example.test', 20000); await H.waitFor(c, () => !!(window._setView && window._gcMaintTab && window._gcMaintCanSee && window._gcX9 && (window._crm.projects || []).length >= 2), null, 60000, 300); await H.sleep(3500); const dlg = []; c.page().on('dialog', d => { dlg.push(d.message()); d.dismiss(); });
  const see = await c.ev(() => window._gcMaintCanSee()); ok(k + ': the tab is ' + (k === 'super' ? 'not offered, as today' : 'offered'), see === (k !== 'super'), see);
  if (see) await c.ev(() => window._setView('maint')); else await c.ev(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff;overflow:auto'; document.body.appendChild(d); window._gcMaintTab.mount(d); });
  await H.waitFor(c, () => !!document.querySelector('#gcmt [data-sec="active"]'), null, 30000, 200); await H.sleep(800);
  const secs = await c.ev(() => [...document.querySelectorAll('#gcmt [data-sec]')].map(b => b.getAttribute('data-sec'))), all = {};
  for (const x of secs) { await c.ev(x => document.querySelector('#gcmt [data-sec="' + x + '"]').click(), x); await H.sleep(250); all[x] = await c.ev(() => document.getElementById('gcmt').innerText); if (SHOTS && x === 'active') await c.page().screenshot({ path: path.join(SHOTS, 'maint_' + k + '.png') }); }
  const t = Object.values(all).join('\n');
  ok(k + ': every part draws', !/could not draw|undefined|NaN/.test(t), (t.match(/.{40}(could not draw|undefined|NaN).{40}/) || [])[0]); ok(k + ': his job is there, the other one is not', /Alder/.test(all.sched) && /Roof Maintenance MM1/.test(all.active) && !/Birch|MM2/.test(all.active + all.sched + (all.pri || '')), all.active.slice(0, 300));
  if (k === 'pm') { ok('pm: his price and his commission show', /\$4,100\.00/.test(all.active) && /commission/i.test(all.active)); ok('pm: all parts of the tab', secs.length === 9, secs); }
  else { ok(k + ': no $ and no "commission" anywhere', !/\$|commission/i.test(t.replace(/Everything a customer sees[^\n]*/g, '')), (t.match(/.{30}(\$|commission).{30}/i) || [])[0]); ok(k + ': plans, schedule, priority list only', secs.join() === 'active,sched,pri', secs); }
  await c.ev(() => document.querySelector('#gcmt [data-sec="active"]').click()); await c.ev(() => document.querySelector('#gcmt [data-a="emready"]').click()); await H.sleep(500);
  ok(k + ': the Emergency Ready file opens with the shutoff and the contact', await c.ev(() => { const o = document.querySelector('.gcmt-ov'); return !!o && [...o.querySelectorAll('input')].some(i => i.value === 'Basement door') && [...o.querySelectorAll('input')].some(i => i.value === 'Site Contact'); })); await c.ev(() => document.querySelector('.gcmt-ov [data-x]').click());
  if (k !== 'pm') { await c.ev(() => { window._gcX9.maint.open('MM1'); }); await H.sleep(2500); const b = await c.ev(() => { const x = document.querySelector('.gcx9-plan'); return x ? x.parentNode.innerText : ''; }); ok(k + ': the job\'s 🛠 Maintenance: the signed plan and its next visit, no price, no quote, no "End the plan"', /Signed by Demo Signer/.test(b) && /Next visit/.test(b) && !/\$|Send quote|End the plan|Quote more/.test(b), b.slice(0, 300)); if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'maintjob_' + k + '.png') }); }
  const errs = (c.errs || []).filter(e => !/ResizeObserver/.test(e)); ok(k + ': no page error, no pop-up', !errs.length && !dlg.length, [errs.slice(0, 3), dlg]); await c.close();
}
console.log((bad ? 'FAILED ' : 'ALL PASS ') + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
