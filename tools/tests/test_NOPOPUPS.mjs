// test_NOPOPUPS.mjs <dir with index.html> — no browser pop-up on the delete buttons people use (patch NOPOPUPS): the CRM's own sheet asks,
// Cancel keeps the thing, the green button removes it; a new template asks its name in the same sheet. Made-up data, offline.
import path from 'path'; import { pathToFileURL } from 'url';
const B = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 300)); } };
H.ACCOUNTS['pop@example.com'] = { id: 'u-pop', name: 'Ada Admin', role: 'admin' }; H.resetCloud(); const at = new Date().toISOString();
H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: 'pop@example.com', role: 'Admin', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Kitchen', client: 'Sample C', status: 'active', pm: 'Ada Admin', autoPO: 'A101', createdAt: at, updatedAt: at }]);
H.cset('punch', [{ id: 'PU1', pid: 'P1', title: 'Touch up paint', item: 'Touch up paint', status: 'Open', createdAt: at }, { id: 'PU2', pid: 'P1', title: 'Fix trim', item: 'Fix trim', status: 'Open', createdAt: at }]);
H.cset('estimates', [{ id: 'E1', name: 'Sample estimate one', pid: 'P1', by: 'Ada Admin', status: 'draft', mats: [], labor: [], updatedAt: at, date: at.slice(0, 10) }]);
['leads', 'vendors', 'subs', 'timesheets', 'expenses', 'projectDocs', 'invoices', 'schedule'].forEach(k => H.cset(k, []));
const c = await H.computer('nopop', { build: B }), p = () => c.page(); const seen = []; await H.signIn(c, 'pop@example.com', 4000);
p().on('dialog', d => { seen.push(d.message()); d.dismiss().catch(() => {}); });
await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.projects || []).length && window._gcFoAsk), null, 60000);
const go = async v => { await c.ev(v => window._setView(v), v); await H.sleep(1800); };
const sheet = () => c.ev(() => { const o = document.getElementById('gc-fa-ask'); return o ? o.innerText : ''; });
const press = t => c.ev(t => { const b = [...document.querySelectorAll('#gc-fa-ask button')].find(x => x.textContent.includes(t)); if (b) b.click(); return !!b; }, t);
const n = () => c.ev(() => ['Touch up paint', 'Fix trim'].filter(t => [...document.querySelectorAll('td,div,span')].some(e => e.getClientRects().length && e.textContent.trim() === t)).length);   /* rows a person sees */
const bin = () => c.ev(() => { const b = [...document.querySelectorAll('button')].find(x => x.getClientRects().length && x.textContent.trim() === '🗑' && x.title === 'Delete' && !x.closest('nav')); if (b) b.click(); return !!b; });
await go('punchlist'); const n0 = await n(); ok('both items are listed', n0 === 2, n0);
ok('the punch list has a bin', await bin(), n0); await H.sleep(500); ok('… it asks in the CRM sheet', /Delete\?/.test(await sheet()), await sheet());
await press('Cancel'); await H.sleep(400); ok('Cancel: nothing removed', await n('punch') === n0, await n('punch'));
await bin(); await H.sleep(500); await press('🗑 Delete'); await H.sleep(1200); ok('🗑 Delete: exactly one removed', await n('punch') === n0 - 1, [n0, await n('punch')]);
const r = c.ev(() => window._gcFoPrompt('Name it:', 'Old', 'Save')); await H.sleep(400); await p().fill('#gc-fa-ask input', 'New name'); await p().keyboard.press('Enter'); ok('the text box gives back what was typed (Enter works)', await r === 'New name');
const r2 = c.ev(() => window._gcFoPrompt('Name it:', 'Old')); await H.sleep(300); await p().keyboard.press('Escape'); ok('Escape = nothing', await r2 === null);
await c.ev(() => window.alert('Pick a job first.')); ok('a short alert is a note on the page', await c.ev(() => !!([...document.querySelectorAll('.gc-nb-alert')].find(x => x.textContent === 'Pick a job first.'))));
await c.ev(() => window.alert('Line one\n\nLine two of a long answer')); ok('a long one is a sheet with OK', await c.ev(() => { const o = document.querySelector('.gc-note-sheet'), b = o && o.querySelector('button'); if (b) b.click(); return !!b && !document.querySelector('.gc-note-sheet'); }));
ok('no browser pop-up at any point', !seen.length, seen);
console.log(`NOPOPUPS: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
