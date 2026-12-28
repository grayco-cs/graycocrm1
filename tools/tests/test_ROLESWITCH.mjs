// test_ROLESWITCH.mjs <worktree> [shots] — somebody's position is changed, or somebody is switched off, while their CRM is open; and the 🏖 Away switch, set on
// the computer, seen on the phone, ended with I'm back. The Away answers come from the real server code (appr-away.js) over a made-up store. Made-up people.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url';
const require = createRequire(import.meta.url), HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), SH = process.argv[3] || '', H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const E = k => k + '.demo@grayco-cs.com', T0 = Date.now(), at = () => Math.round((Date.now() - T0) / 1000) + ' s', PART = process.env.PART || 'role,off,away';
const U = [['own', 'Olive Owner', 'Admin'], ['two', 'Nico Second', 'Admin'], ['pm', 'Pat Pm', 'Project Manager'], ['sup', 'Sam Super', 'Superintendent']];
U.forEach(u => { H.ACCOUNTS[E(u[0])] = { id: 'u-' + u[0], name: u[1], role: u[2] === 'Admin' ? 'admin' : 'staff' }; });
const users = o => U.map(u => Object.assign({ id: 'u-' + u[0], name: u[1], email: E(u[0]), role: u[2], active: true, payType: u[2] === 'Admin' ? 'owner' : 'salary', updatedAt: new Date().toISOString() }, (o || {})[u[0]] || {}));
H.resetCloud(); H.cset('users', users()); const day = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Zed Homeowner', address: '100 Demo St', city: 'Memphis', state: 'TN', pm: 'Pat Pm', superintendent: 'Sam Super', status: 'active', contractStatus: 'signed', contract: 25750, pct: 40, type: 'Residential', createdAt: new Date(Date.now() - 9e8).toISOString(), updatedAt: new Date().toISOString() }]);
H.cset('invs', [{ id: 'I1', pid: 'P1', type: 'client', num: '2001', amt: 10300, status: 'sent', date: day(-3), client: 'Zed Homeowner' }]);
/* the real Away code over a made-up store; nothing of the server code reaches the network */
const out = []; globalThis.fetch = async (u, o) => { out.push(((o || {}).method || 'GET') + ' ' + String(u).slice(0, 60)); return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }); };
const C = require(path.join(BUILD, 'netlify/functions/portal.js'))._core, KV = {}; C.crmData = async () => ({ users: users(), projects: H.cget('projects') }); C.adminEmails = () => [E('own'), E('two')]; C.kvRead = async ks => { const o = {}; ks.forEach(k => { o[k] = KV[k]; }); return o; };
C.kvListRead = async k => ({ list: JSON.parse(JSON.stringify(KV[k] || [])) }); C.kvListUpdate = async (k, f) => { const r = f(JSON.parse(JSON.stringify(KV[k] || []))); if (r) KV[k] = r.list; return { ok: true, result: r && r.result }; };
require(path.join(BUILD, 'netlify/functions/_lib/vacation.js')).set = async () => ({ ok: false, needReconnect: true, error: 'Reconnect Google to turn on the auto-reply.' });
const act = require(path.join(BUILD, 'netlify/functions/appr-away.js'))._act;
H.onFn('appr-away', async ({ body, A }) => { const e = A.name.replace(/ph$/, ''), adm = /^(own|two)$/.test(e); const r = await act(body || {}, { ok: true, email: E(e), name: e, admin: adm, role: adm ? 'admin' : 'staff' }); return { status: r.status, body: r.out }; });
const init = [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }];
const open = async (k, m) => { const c = await H.computer(k, { build: BUILD, mobile: !!m, viewport: m ? undefined : { width: 1366, height: 768 }, init }); await H.signIn(c, E(k.replace(/ph$/, '')), 60000); await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.users || []).length && window._gcAway), null, 90000); await H.sleep(3500); return c; };
const shot = async (c, f) => { if (SH) await c.page().screenshot({ path: path.join(SH, f), type: 'jpeg', quality: 60, scale: 'css' }).catch(() => {}); };
const money = c => c.ev(() => { const m = /[^\n]{0,30}(25,?750|10,?300)[^\n]{0,20}/.exec(document.body.innerText || ''); return { m: m && m[0], state: window._gcSeesMoney.state(), role: window._gcSeesMoney.role && window._gcSeesMoney.role(), menu: [...document.querySelectorAll('aside nav button, aside button')].filter(b => b.offsetParent).map(b => b.innerText.replace(/\s+/g, ' ').trim()).slice(0, 40).join(' | '), gate: !!document.getElementById('gc-auth-gate'), msg: (document.getElementById('gc-auth-msg') || {}).textContent || '' }; }).catch(e => ({ err: String(e.message) }));

if (/role/.test(PART)) {
  const p = await open('pm'), q = await open('supph', true); await p.ev(() => window._setView('projects')); await H.sleep(2500);
  let a = await money(p); ok('the PM sees the contract of the own job', a.state === 'yes' && !!a.m, a); console.log('  menu before: ' + a.menu); await shot(p, 'switch_pm_before.jpg');
  H.cset('users', users({ pm: { role: 'Superintendent' }, sup: { role: 'Project Manager' } })); const t = Date.now(); let left = null; console.log('  roles changed at ' + at());
  while (Date.now() - t < 100e3) { a = await money(p); if (a.state !== 'yes' && !a.m) { left = Math.round((Date.now() - t) / 1000); break; } await H.sleep(2500); }
  ok('PM made a superintendent while the page is open: the amounts are gone by themselves (after ' + left + ' s)', left !== null, a); console.log('  menu after: ' + a.menu); await shot(p, 'switch_pm_after.jpg');
  let b = await money(q); console.log('  superintendent made a PM, phone still open: ' + JSON.stringify(b).slice(0, 300));
  await p.page().reload({ waitUntil: 'domcontentloaded' }); await H.waitFor(p, () => !!(window._setView && window._crm && (window._crm.users || []).length), null, 60000); await H.sleep(5000); a = await money(p); ok('after opening it again: no amounts, the superintendent\'s menu', a.state === 'no' && !a.m && !/Invoices|Estimates/.test(a.menu), a); await shot(p, 'switch_pm_reload.jpg');
  await q.page().reload({ waitUntil: 'domcontentloaded' }); await H.waitFor(q, () => !!(window._setView && window._crm && (window._crm.users || []).length), null, 60000); await H.sleep(5000); b = await money(q); ok('the new PM sees amounts after opening it again', b.state === 'yes', b); await shot(q, 'switch_sup_reload.jpg');
  await p.close(); await q.close(); H.cset('users', users()); }

if (/off/.test(PART)) {
  const p = await open('pm'); for (let i = 0; i < 3; i++) { if (await p.ev(() => { window._setView('projects'); return true; }).catch(() => false)) break; await H.sleep(4000); } await H.sleep(1500);
  H.cset('users', users({ pm: { active: false } })); H.SS.staff[E('pm')] = { mkt: true }; H.onFn('texts', () => ({ status: 403, body: { ok: false, error: 'This account is not on the GrayCo staff list.' } }));
  const t = Date.now(); let left = null, a = null; while (Date.now() - t < 90e3) { a = await money(p); if (a.gate) { left = Math.round((Date.now() - t) / 1000); break; } await H.sleep(2500); }
  ok('switched off while the page is open: the sign-in screen comes by itself (after ' + left + ' s)', left !== null, a); await shot(p, 'off_open.jpg');
  await p.page().reload({ waitUntil: 'domcontentloaded' }); await H.waitFor(p, () => !!document.getElementById('gc-auth-gate'), null, 30000); await H.sleep(1500); a = await money(p); ok('opened again: the sign-in screen, no job behind it', a.gate && !a.m, a); await H.signIn(p, E('pm'), 12000).catch(() => {}); await H.waitFor(p, () => /staff list/i.test((document.getElementById('gc-auth-msg') || {}).textContent || ''), null, 20000).catch(() => {}); a = await money(p); ok('signs in again: he stays out and is told why', a.gate && /staff list/i.test(a.msg), a); await shot(p, 'off_reload.jpg');
  delete H.SS.staff[E('pm')]; H.cset('users', users()); await p.close(); }

if (/away/.test(PART)) {
  const c = await open('own'); const back = [day(1), day(6)];
  /* the way in a person uses: 💎 menu or My Profile; the panel itself by its button */
  const way = await c.ev(() => { const hit = [...document.querySelectorAll('button,a')].filter(b => /away/i.test(b.innerText || '')).map(b => b.innerText.trim().slice(0, 40)); return hit; }); console.log('  buttons that say Away on the first screen: ' + JSON.stringify(way));
  await c.ev(() => window._gcAway.open()); await H.waitFor(c, () => !!document.querySelector('#gc-away-panel [data-gcaway-f="from"]'), null, 20000);
  const P = c.page(); await P.fill('#gc-away-panel [data-gcaway-f="from"]', back[0]); await P.fill('#gc-away-panel [data-gcaway-f="to"]', back[1]); await H.sleep(1200);
  const words = await c.ev(() => document.querySelector('#gc-away-panel [data-gcaway-f="reply"]').value); await shot(c, 'away_form.jpg');
  await P.click('#gc-away-panel [data-gcaway="on"]'); const said = await H.waitFor(c, () => { const m = document.querySelector('[data-gcaway-msg]'); return m && /Saved|⚠/.test(m.textContent) ? m.textContent : ''; }, null, 15000); ok('Away saved: from tomorrow for six days, the other admin covers', /Saved/.test(said) && /Nico is covering/.test(said), said);
  ok('the auto-reply words name who to ask and the day', /Nico/.test(words) || /office/i.test(words), words.slice(0, 200)); console.log('  auto-reply: ' + words.replace(/\n/g, ' ').slice(0, 260));
  await H.sleep(2500); let now = await c.ev(() => (document.querySelector('[data-gcaway-now]') || {}).innerText || ''); ok('the panel says it is planned and when it starts', /Planned/.test(now) && now.includes(back[0]), now); await shot(c, 'away_planned.jpg');
  const ph = await open('ownph', true); await ph.ev(() => window._gcAway.open()); await H.waitFor(ph, () => !!document.querySelector('[data-gcaway-now]'), null, 20000); now = await ph.ev(() => (document.querySelector('[data-gcaway-now]') || {}).innerText || ''); ok('the owner\'s phone shows the same', now.includes(back[0]), now); await shot(ph, 'away_phone.jpg');
  ok('no sideways scroll in the panel on the phone', await ph.ev(() => { const m = document.querySelector('.gc-away-modal'); return m.scrollWidth - m.clientWidth < 4; }));
  /* today: Away from today */
  await P.fill('#gc-away-panel [data-gcaway-f="from"]', day(0)); await P.click('#gc-away-panel [data-gcaway="on"]'); await H.sleep(3500); now = await c.ev(() => (document.querySelector('[data-gcaway-now]') || {}).innerText || ''); ok('changed to start today: it is on now', /🏖/.test(now) && !/Planned/.test(now), now);
  const AW = require(path.join(BUILD, 'netlify/functions/_lib/away.js')); AW.reset(); const box = AW.routeBox({ [E('own')]: [{ key: 'k1' }], [E('two')]: [{ key: 'k2' }] }, await AW.activeNow()); ok('what waits on the away owner alone goes to the one who covers', !box[E('own')] && box[E('two')].length === 2, box);
  await P.click('#gc-away-panel [data-gcaway="off"]'); await H.sleep(3500); const off = await c.ev(() => [(document.querySelector('[data-gcaway-now]') || {}).innerText || '', (document.querySelector('[data-gcaway-msg]') || {}).textContent || '', (document.querySelector('[data-gcaway="on"]') || {}).textContent]); ok('I\'m back ends it', !off[0] && /Turn Away on/.test(off[2]), off); AW.reset(); ok('and notifications are back on the server', !Object.keys(await AW.activeNow()).length);
  /* a wrong date is said in plain words */
  await P.fill('#gc-away-panel [data-gcaway-f="from"]', day(5)); await P.fill('#gc-away-panel [data-gcaway-f="to"]', day(2)); await P.click('#gc-away-panel [data-gcaway="on"]'); await H.sleep(1200); const w = await c.ev(() => document.querySelector('[data-gcaway-msg]').textContent); ok('end before start is refused in plain words', /before the first day/.test(w), w);
  await P.click('.gc-away-modal [data-gcaway-x]'); ok('the window closes', await c.ev(() => !document.querySelector('.gc-away-modal')));
  /* a superintendent opens the same window: the phone part, no Away part */
  const su = await open('sup'); await su.ev(() => window._gcAway.open()); await H.sleep(2500); const st = await su.ev(() => [!!document.querySelector('#gc-away-panel [data-gcaway="pushon"]'), !!document.querySelector('#gc-away-panel [data-gcaway-f="from"]')]); ok('a superintendent gets notifications, not the Away switch', st[0] && !st[1], st); }
console.log('ROLESWITCH: ' + (n - bad) + '/' + n + '  ' + at()); process.exit(bad ? 1 : 0);
