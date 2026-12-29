// test_TODOEXTRAS.mjs <repo> [shots-dir] — owner 12/22: the naggy to-dos are OFF for everyone; one admin button turns them all on; a PM can
// turn them on for themselves on the profile panel (also the first-day step); a person's own choice wins. Made-up data only.
import path from 'path'; import fs from 'fs'; import { pathToFileURL, fileURLToPath } from 'url'; import { createRequire } from 'module';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', HERE = path.dirname(fileURLToPath(import.meta.url));
const AUTO = createRequire(import.meta.url)(path.join(BUILD, 'netlify/functions/_lib/automations.js'));
let bad = 0, n = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
const E = { admin: 'oowner@example.com', pm: 'ppm@example.com' };
H.ACCOUNTS[E.admin] = { id: 'u-o', name: 'Olive Owner', role: 'admin' }; H.ACCOUNTS[E.pm] = { id: 'u-pm', name: 'Pat Pm', role: 'staff' };
const old = new Date(Date.now() - 9 * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Olive Owner', email: E.admin, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Pat Pm', email: E.pm, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'PRJ1', name: 'Mine Alder', client: 'Alder LLC', type: 'Residential', status: 'active', contractStatus: 'signed', pm: 'Pat Pm', progress: 30, contract: 9000, autoPO: 'Z101', address: '1 Demo St, Memphis, TN', createdAt: old, updatedAt: old, progressAt: old }]);
H.cset('gc_office_tasks', [{ id: 'TT1', label: 'Call the Alder customer back', assignees: [E.pm], assignee: 'Pat Pm', addedBy: 'Olive Owner', addedAt: old, updatedAt: old, done: false }]);
['leads', 'vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'changeOrders', 'estimates', 'schedule'].forEach(k => H.cset(k, []));
let ROW = {}; const all = () => { const o = {}; Object.keys(AUTO.BY).forEach(k => { o[k] = AUTO.valueOf(ROW, k); }); return o; };
const auto = admin => async r => { if (r.request().method() === 'POST') { const b = JSON.parse(r.request().postData() || '{}'); if (b.set) { if (!admin) return r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"Admins only."}' }); Object.assign(ROW, b.set); } }
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ settings: all(), row: ROW, admin, log: [] }) }); };
const OPEN = [];
async function boot(k, mobile){
  const c = await H.computer(k + (mobile ? 'm' : '') + OPEN.length, { build: BUILD, mobile: !!mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c);
  await c.page().route('**/.netlify/functions/automations**', auto(k === 'admin'));
  await H.signIn(c, E[k], 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.projects || []).length && window._gcTD2 && window._gcMyAuto && window._gcTodoExtras), null, 60000);
  await c.ev(() => window._gcAutomations.load()); await H.sleep(2500); return c;
}
/* the whole list, sorted by kind; the raw kinds come from the real generators */
const look = c => c.ev(() => { const X = window._gcTodoExtras, st = window._gcTD2.state(), o = {}; st.items.forEach(g => (g.members && g.members.length ? g.members : [g]).concat(g.children || []).forEach(m => { const k = X.kindOf(m); if (k) o[k] = 1; })); return { extras: Object.keys(o).sort(), mine: st.items.some(g => /Alder customer/.test(g.title)), titles: st.items.map(g => g.title) }; });
const panel = async (c, f) => { await c.ev(() => window._gcMyAuto.open()); await H.waitFor(c, () => !!document.querySelector('#gc-myauto [data-ma-sec="todo"]'), null, 12000); await H.sleep(400); if (SHOTS && f) { fs.mkdirSync(SHOTS, { recursive: true }); await c.page().screenshot({ path: path.join(SHOTS, f) }); } };
const boxes = c => c.ev(() => [...document.querySelectorAll('#gc-myauto [data-te-kind]')].map(i => i.checked));
const tap = (c, q) => c.ev(x => document.querySelector(x).click(), q);
try {
  const [c, a] = await Promise.all([boot('pm'), boot('admin')]);
  let v = await look(c);
  ok('1 PM: no extra reminder, the to-do an admin gave is there', !v.extras.length && v.mine, v);
  await c.ev(() => window._setView('todo')); await H.sleep(2500);
  ok('2 To-Do page has the choice link', await c.ev(() => !!document.querySelector('.td2 [data-te-open]')));
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await c.page().screenshot({ path: path.join(SHOTS, 'pm-todo.png') }); }
  await tap(c, '.td2 [data-te-open]'); await panel(c, 'pm-panel.png');
  let b = await boxes(c); ok('3 panel: eight kinds, all off; no "for everyone" button for a PM', b.length === 8 && b.every(x => !x) && !(await c.ev(() => !!document.querySelector('#gc-myauto [data-te="all"]'))), b);
  await tap(c, '#gc-myauto [data-te="mine"]'); b = await boxes(c); ok('4 "Turn all on for me" ticks them all', b.every(x => x), b);
  await tap(c, '#gc-myauto [data-ma="ok"]'); await H.waitFor(c, () => !document.getElementById('gc-myauto'), null, 12000); await H.sleep(800);
  v = await look(c); ok('5 PM: the progress and training reminders show', v.extras.includes('progress') && v.extras.includes('training') && v.mine, v);
  /* the admin: the company is still off for everyone else */
  v = await look(a); ok('6 admin: still none', !v.extras.length, v);
  await panel(a, 'admin-panel.png'); await tap(a, '#gc-myauto [data-te="all"]'); await H.waitFor(a, () => window._gcAutoOn('todo_extras') === true, null, 10000); await H.sleep(600);
  const m = await a.ev(() => ({ msg: document.querySelector('[data-te-msg]').textContent, on: window._gcTodoExtras.on('scope'), b: document.querySelector('[data-te="all"]').textContent })); b = await boxes(a);
  ok('7 one button turns all on for everyone', ROW.todo_extras === true && m.on && /On for everyone/.test(m.msg) && /off/.test(m.b) && b.slice(0, 6).every(x => x) && !b[6] && !b[7], { m, b });
  const k = await a.ev(() => window._gcTodoExtras.filter([{ key: 'om:1', src: 'om', title: 'No scope written: X' }, { key: 'om:2', src: 'om', title: 'Estimate expiring: X' }, { key: 'om:3', src: 'om', title: 'Follow up on bid: X' }, { key: 'om:4', src: 'om', title: 'Weekly backup pending' }]).length); ok('8 every kind shows when on', k === 4, k);
  /* the PM turns one off: own choice beats the company */
  await c.ev(() => window._gcAutomations.load()); await panel(c); await c.ev(() => document.querySelector('#gc-myauto [data-te-kind="progress"]').click()); await tap(c, '#gc-myauto [data-ma="ok"]'); await H.waitFor(c, () => !document.getElementById('gc-myauto'), null, 12000); await H.sleep(800);
  v = await look(c); ok('9 PM\'s own "off" wins over the company\'s "on"', !v.extras.includes('progress') && v.extras.includes('training'), v);
  /* everyone off again; a new phone: the PM's choice came from the cloud */
  await tap(a, '#gc-myauto [data-te="all"]'); await H.waitFor(a, () => window._gcAutoOn('todo_extras') === false, null, 10000); v = await look(a); ok('10 the same button turns it off again', ROW.todo_extras === false && !v.extras.length, v);
  await c.ev(() => window._gcAutomations.load()); await panel(c); await c.ev(() => { const i = document.querySelector('#gc-myauto [data-te-kind="progress"]'); if (!i.checked) i.click(); }); await tap(c, '#gc-myauto [data-ma="ok"]'); await H.waitFor(c, () => !document.getElementById('gc-myauto'), null, 12000);
  const p = await boot('pm', true); await H.waitFor(p, () => { window._gcTD2.state(); return window._gcTodoExtras.on('progress'); }, null, 15000); ok('11 phone: the saved choice is read once from the cloud', await p.ev(() => window._gcTodoExtras.on('progress') && !window._gcTodoExtras.on('scope')));
  await panel(p, 'pm-phone-panel.png'); ok('12 phone: no sideways scroll', await p.ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok('13 an admin-asked training reminder and typed to-dos are never extras', await a.ev(() => { const K = window._gcTodoExtras.kindOf; return K({ key: 'train:me:x', src: 'ext', title: '🎓 Finish your training — 2 parts left (Olive asked)' }) === '' && K({ src: 'st', title: 'Follow up on bid: X' }) === ''; }));
  /* 12/22: "I can as admin edit all special things for each employee from their profile" */
  await a.ev(() => { const x = document.getElementById('gc-myauto'); if (x) x.remove(); document.body.insertAdjacentHTML('beforeend', '<button id="tfor" data-ma-for="ppm@example.com">x</button>'); });
  await tap(a, '#tfor'); await H.waitFor(a, () => !!document.querySelector('#gc-myauto'), null, 12000); await H.sleep(400);
  const his = await a.ev(() => ({ t: document.querySelector('#gc-myauto').innerText.slice(0, 60), p: document.querySelector('#gc-myauto [data-te-kind="progress"]').checked, s: document.querySelector('#gc-myauto [data-te-kind="scope"]').checked }));
  ok('15 admin opens the PM\'s own choices', /Pat Pm/.test(his.t) && his.p && !his.s, his); if (SHOTS) await a.page().screenshot({ path: path.join(SHOTS, 'admin-edits-pm.png') });
  await a.ev(() => document.querySelector('#gc-myauto [data-te-kind="progress"]').click()); await tap(a, '#gc-myauto [data-ma="ok"]'); await H.waitFor(a, () => !document.getElementById('gc-myauto'), null, 12000); await H.sleep(500);
  const cv = H.cget('gc_myauto_ppm_example_com'), row = typeof cv === 'string' ? JSON.parse(cv) : cv;
  ok('16 saved on the PM\'s row, not the admin\'s', row && row.email === E.pm && !(row.todo || {}).progress && !H.cget('gc_myauto_oowner_example_com') && await a.ev(() => window._gcMyAuto.state().row === null), row);
  ok('17 a PM cannot open someone else\'s', await c.ev(() => window._gcMyAuto.openFor('oowner@example.com').then(r => r === false && !document.getElementById('gc-myauto'))));
  /* 📣 News & offers */
  const P = []; await a.page().route('**/.netlify/functions/app-news**', r => { const b = r.request().postData(); if (b) P.push(JSON.parse(b)); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, phones: 2, ready: true, sent: 2, list: P.map(x => ({ id: x.id, title: x.title, text: x.text, at: new Date().toISOString(), status: 'sent', phones: 2 })) }) }); });
  await a.ev(() => { const d = document.createElement('div'); d.id = 'tnews'; d.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:2147483600;padding:20px;overflow:auto'; document.body.appendChild(d); window._gcAppNews.render(d); }); await H.waitFor(a, () => !!document.querySelector('#tnews [data-an-go]'), null, 8000);
  await a.ev(() => { document.querySelector('#tnews [data-an-t]').value = 'Spring roof check'; document.querySelector('#tnews [data-an-m]').value = 'Free check in March.'; }); await tap(a, '#tnews [data-an-go]'); const one = P.length; await tap(a, '#tnews [data-an-go]'); await H.sleep(700);
  ok('18 news: asks once more, then sends one', one === 0 && P.length === 1 && P[0].op === 'send' && /Sent to 2 phones/.test(await a.ev(() => document.querySelector('#tnews').innerText)), P); if (SHOTS) await a.page().screenshot({ path: path.join(SHOTS, 'admin-news.png') });
  ok('14 no alert / confirm / prompt', ![...c.dialogs || [], ...a.dialogs || []].length);
} catch (e) { bad++; console.log('FAIL crash ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`\nTODOEXTRAS ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
