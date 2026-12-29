// test_SWITCHOFF.mjs [build] [picture folder] — an owner opens Admin → Employees and presses Disable on somebody who left. Before: only the record was
// switched off and the person could go on signing in. Now it asks once, and the same press ends the sign-in; Cancel changes nothing; a server that says no
// is told as "NOT ended yet" plus the admins' To-Do; himself is refused; Enable ends nothing. Fake cloud, made-up people.
import path from 'path'; import fs from 'fs'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3]; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
let bad = 0, n = 0; const ok = (w, c, g) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + w + (c || g === undefined ? '' : '  ' + JSON.stringify(g).slice(0, 500))); };
const OWN = 'olive.owner@example.test', iso = d => new Date(Date.now() - d * 864e5).toISOString(); H.ACCOUNTS[OWN] = { id: 'u-own', name: 'Olive Owner', role: 'admin' };
const CALLS = []; let no = false;
H.onFn('staff-admin', ({ body }) => { if (body && body.action === 'remove') { CALLS.push(body.email); return no ? { status: 502, body: { error: 'Could not remove from the list (502).' } } : { status: 200, body: { ok: true, email: body.email, removed: true, signInBlocked: true } }; } return { status: 200, body: { staff: [] } }; });
H.resetCloud(); const U = (id, name, x) => Object.assign({ id, name, email: name.toLowerCase().replace(' ', '.') + '@example.test', role: 'Project Manager', payType: 'salary', active: true, updatedAt: iso(1) }, x);
H.cset('users', [U('u1', 'Olive Owner', { role: 'Admin', payType: 'owner' }), U('u4', 'Lee Marsh'), U('u5', 'Pat Leaving'), U('u6', 'Gil Second')]);
H.cset('projects', [{ id: 'P1', name: 'Mock Job', client: 'Avery Sample', address: '1 Mock St, Memphis, TN', pm: 'Lee Marsh', status: 'active', createdAt: iso(9), updatedAt: iso(1) }]);
['leads', 'subs', 'vendors', 'customers', 'estimates', 'invs', 'cos', 'punch', 'expenses', 'timesheets', 'schedule', 'projectDocs', 'gc_office_tasks'].forEach(k => H.cset(k, [])); H.cset('gc_automation_pause', { on: false });
const cloud = k => { const v = H.cget(k); return typeof v === 'string' ? JSON.parse(v) : v || []; }, wait = async f => { const t = Date.now(); while (Date.now() - t < 70000) { if (await f()) return true; await H.sleep(300); } return false; };
const A = await H.computer('off', { build: BUILD, mobile: false, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] });
await H.signIn(A, OWN, 90000); await H.waitFor(A, () => !!(window._setView && window._gcPeople && (window._crm.users || []).length > 3), null, 120000);
const pg = A.page(), pic = async f => { if (OUT) await pg.screenshot({ path: path.join(OUT, f + '.png'), timeout: 20000 }).catch(() => {}); };
await A.ev(() => window._setView('admin')); await H.sleep(2500);
const row = 'tr:has(button:text-is("Disable")), tr:has(button:text-is("Enable"))';
for (let i = 0; i < 6 && !(await pg.locator(row).count()); i++) { await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /Employees$/.test((x.innerText || '').trim()) && x.getClientRects().length); if (b) b.click(); }); await H.sleep(1500); }
ok('Admin → Employees: the list with Disable', await pg.locator(row).count() > 3, await pg.locator(row).count());
const press = (who, what) => pg.locator('tr', { hasText: who }).locator('button:text-is("' + what + '")').first().click({ timeout: 15000 });
const seen = []; await pg.exposeFunction('__saw', x => { seen.push(x); }); await A.ev(() => { new MutationObserver(() => { const m = (document.body.innerText.match(/[^\n]*(sign-in (has|is NOT)|No sign-in|new sign-in|switch yourself)[^\n]*/g) || []); m.forEach(x => window.__saw(x)); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
const said = re => seen.some(x => re.test(x)), on = who => A.ev(w => window._crm.users.filter(u => u.name === w)[0].active, who), ask = () => pg.locator('#gc-fa-ask');
await press('Pat Leaving', 'Disable'); await ask().waitFor({ timeout: 8000 }).catch(() => {}); const q = await ask().innerText().catch(() => ''); await pic('1-question');
ok('it asks once and says the sign-in ends', /Disable Pat Leaving\? Their sign-in ends right away/.test(q), q);
await ask().getByText('Cancel').click().catch(() => {}); await H.sleep(700); ok('Cancel: still on, nothing sent', await on('Pat Leaving') === true && !CALLS.length, CALLS);
await press('Pat Leaving', 'Disable'); await ask().locator('button:text-is("Disable")').click({ timeout: 8000 }).catch(() => {});
await wait(() => said(/Pat Leaving is switched off\. Their sign-in has ended/)); await pic('2-ended');
ok('Disable: switched off and the sign-in ended in the same press, and it says so', await on('Pat Leaving') === false && CALLS.join() === 'pat.leaving@example.test' && said(/Their sign-in has ended/), { CALLS, seen: seen.slice(-3) });
await wait(() => cloud('users').some(u => u.name === 'Pat Leaving' && u.active === false)); ok('saved: the person stays on the list, switched off', cloud('users').length >= 4 && cloud('users').some(u => u.name === 'Pat Leaving' && u.active === false));
no = true; await press('Gil Second', 'Disable'); await ask().locator('button:text-is("Disable")').click({ timeout: 8000 }).catch(() => {}); await wait(() => said(/Gil Second is switched off\. The sign-in is NOT ended yet/));
await pic('3-not-ended');
ok('the server says no: it says "NOT ended yet"', said(/NOT ended yet: Could not remove/), seen.slice(-3)); await wait(() => cloud('gc_office_tasks').some(t => /Gil Second/.test(t.label)));
ok('… and the admins get a To-Do', cloud('gc_office_tasks').filter(t => /End the sign-in of Gil Second/.test(t.label)).length === 1, cloud('gc_office_tasks'));
const c = CALLS.length; await press('Pat Leaving', 'Enable'); await wait(() => said(/They need a new sign-in/)); ok('Enable: on again, nobody is taken off, and it says a new sign-in is needed', await on('Pat Leaving') === true && CALLS.length === c && said(/They need a new sign-in/), seen.slice(-3));
await press('Olive Owner', 'Disable'); await wait(() => said(/cannot switch yourself off/)); ok('himself: refused', await on('Olive Owner') === true && CALLS.length === c && said(/cannot switch yourself off/), seen.slice(-3));
console.log('SWITCHOFF: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
