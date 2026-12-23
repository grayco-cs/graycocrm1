// test_JOBMORE.mjs <build-dir> — patch JOBMORE (owner 12/22: "on that project page I want edit project, Grayco photos, generate proposal, customer
// portal, give to a sub, the rest of those buttons I want in a more button" + change orders and expenses stay out as tabs). Made-up data only.
//   For an admin and the job's PM on a computer, the PM and an APM on a phone: the header shows only those five and ⋯ More, in that order; ⋯ More holds
//   every other button and each one does what it did; the tabs that stay, and every tab under ⋯ More opens; Escape / a tap outside closes it.
import { pathToFileURL } from 'url'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = process.argv[2] || '.', SH = process.env.GC_SHOTS || '';
let bad = 0, n = 0; const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = acct('u-wesley'), PM = acct('u-pm'), APM = acct('u-sbiffle');
H.resetCloud();
H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: ADMIN, role: 'Admin', active: true, payType: 'owner' }, { id: 'U3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'U4', name: 'Demo Apm', email: APM, role: 'Assistant Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Bath Remodel', autoPO: 'I586', client: 'Demo Client', email: 'c@demo.test', clientEmail: 'c@demo.test', address: '1 Demo Rd', pm: 'Demo PM', pmEmail: PM, apm: 'Demo Apm', apmEmail: APM, status: 'Active', contract: 0, subs: [] }]);
H.cset('estimates', []); H.cset('subs', []); H.cset('projectDocs', []); H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [] })); H.onFn('portal-access', () => ({ ok: true, account: false }));
const shot = async (c, x) => { if (SH) { fs.mkdirSync(SH, { recursive: true }); await c.page().screenshot({ path: SH + '/jobmore_' + x + '.png' }); } };
const WANT = ['Edit Project', 'GrayCo Photos', 'Generate Proposal', 'Customer portal', 'Give to a sub', '⋯ More'], strip = t => t.replace(/[^\x20-\x7e⋯]/g, '').trim();
const head = c => c.ev(() => { const r = document.querySelector('main .gc-jobhead .gc-toprow'); if (!r) return null; return [...r.querySelectorAll('button,a,label')].filter(b => b.getClientRects().length).map(b => { const q = b.getBoundingClientRect(); return { t: b.textContent.trim(), x: q.left, y: Math.round(q.top / 12) }; }).sort((a, b) => a.y - b.y || a.x - b.x); });
const tabs = c => c.ev(() => [...document.querySelectorAll('main button[data-jt]')].filter(b => b.getClientRects().length).map(b => b.getAttribute('data-jt')));
const items = c => c.ev(() => [...document.querySelectorAll('#gc-jobmore button')].map(b => b.textContent.trim()));
const openHead = async c => { await c.ev(() => document.querySelector('main [data-jmk=more]').click()); await H.sleep(250); return items(c); };
const press = async (c, re) => { await openHead(c); return c.ev(r => { const b = [...document.querySelectorAll('#gc-jobmore button')].find(x => new RegExp(r).test(x.textContent)); if (!b) return false; b.click(); return true; }, re); };
async function start(name, who, phone){
  const c = await H.computer(name, phone ? { build, mobile: true } : { build }); await H.signIn(c, who, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && window._gcJobMore ? 1 : 0, null, 60000);
  await c.ev(() => { const st = document.createElement('style'); st.textContent = '#gcn-card{display:none!important}'; document.head.appendChild(st); window._navToJob('P1'); }); await H.sleep(1500);
  if (await c.ev(() => !document.querySelector('main .gc-jobhead .gc-toprow'))) await c.ev(() => { window._setView('projects'); }), await H.sleep(1200), await c.ev(() => { const b = [...document.querySelectorAll('main b, main td, main a')].find(x => x.textContent.trim() === 'Demo Bath Remodel'); if (b) b.click(); });
  await H.waitFor(c, () => document.getElementById('gcgs-head') && document.querySelector('main [data-jmk=more]') ? 1 : 0, null, 20000); await H.sleep(2500); return c;
}
async function look(c, who, money){
  const h = await head(c); if (!h) { ok(false, who + ': the job page opened'); return false; }
  const t = h.map(x => strip(x.t)); ok(t.join('|') === WANT.join('|'), who + ': the header shows exactly those five and More, in that order', t);
  const s = await tabs(c), must = ['overview', 'schedule', 'projfiles', 'photos', 'projsubs', 'cos']; ok(must.every(x => s.includes(x)) && s.includes(':more') && !s.some(x => ['scope', 'punch', 'bidding', 'materials', 'logs', 'docs', 'payments', 'warranties'].includes(x)), who + ': the everyday tabs stay out, the rest are under More', s);
  if (money) ok(['expenses', 'projectinvoices', 'projestimates'].every(x => s.includes(x)), who + ': Expenses, Invoices & Payments and Estimates stay out', s);
  const w = await c.ev(() => document.documentElement.scrollWidth <= innerWidth + 1); ok(w, who + ': no sideways scroll'); return true;
}
console.log('A. the owner on a computer');
const a = await start('jm-admin', ADMIN); await look(a, 'admin', true); await shot(a, 'admin');
const it = (await openHead(a)).map(strip); console.log('    More: ' + it.join(' · ')); await shot(a, 'admin_open');
ok(['Put on bid portal', 'Upload plan set', 'Archive job', 'Got a check', 'Email', 'Request a COI'].every(x => it.some(y => y.includes(x))) && !it.some(x => WANT.includes(x)), 'More holds every other button, none twice', it);
await a.page().keyboard.press('Escape'); await H.sleep(150); ok((await items(a)).length === 0, 'Escape closes it');
await openHead(a); await a.page().mouse.click(700, 700); await H.sleep(200); ok((await items(a)).length === 0, 'a click anywhere else closes it');
await press(a, 'Got a check'); ok(await H.waitFor(a, () => !!document.getElementById('gc-chk-ov'), null, 8000), 'Got a check opens its form'); await a.ev(() => { const o = document.getElementById('gc-chk-ov'); if (o) o.remove(); });
await press(a, 'Put on bid portal'); ok(await H.waitFor(a, () => [...document.querySelectorAll('body *')].some(e => /^(📢 )?Put .* on (the )?bid portal/i.test((e.textContent || '').trim()) && e.getClientRects().length && !e.closest('main,#gc-jobmore')) || !!document.querySelector('[class*=gcbp-ov],[id*=gcbp-ov],[class*=gcbp-sheet]'), null, 8000), 'Put on bid portal opens its sheet', await a.ev(() => [...document.body.children].slice(-4).map(e => e.id + '.' + e.className))); await a.page().keyboard.press('Escape'); await a.ev(() => document.querySelectorAll('[class*=gcbp-ov],[id*=gcbp-ov]').forEach(e => e.remove()));
await a.ev(() => { const m = document.getElementById('gcbp-modal'), x = m && [...m.querySelectorAll('button')].find(b => /^[×✕✖]$/.test(b.textContent.trim())); if (x) x.click(); }); await H.sleep(300);
{ const fc = a.page().waitForEvent('filechooser', { timeout: 6000 }).catch(() => null); await openHead(a); await a.page().locator('#gc-jobmore button', { hasText: 'Upload plan set' }).click(); ok(!!(await fc), 'Upload plan set asks for the file'); }
const cnt = () => a.ev(() => [...document.querySelectorAll('body > div')].filter(e => e.getClientRects().length && /fixed/.test(getComputedStyle(e).position)).map(e => e.id + '.' + String(e.className).slice(0, 30)));
for (const [re, name] of [['Request a COI', 'Request a COI'], ['Email', 'Email']]) { const b0 = await cnt(); await a.ev(() => { window.__wo = []; ['_gcGmail', '_gcCompose'].forEach(k => { const f = window[k]; if (typeof f === 'function' && !f.__t) { window[k] = function(x){ window.__wo.push(String(x && x.to)); return f.apply(this, arguments); }; window[k].__t = 1; } }); }); await press(a, re); await H.sleep(1500); const b1 = await cnt(), cmp = await a.ev(() => [...document.querySelectorAll('input,textarea')].filter(e => e.getClientRects().length && /c@demo\.test/.test(e.value)).length || (window.__wo || []).filter(u => /c(@|%40)demo\.test/.test(u)).length); ok(b1.length > b0.length || cmp, name + ' opens', { b0, b1, cmp }); await shot(a, name.replace(/ /g, '_')); await a.page().keyboard.press('Escape'); await a.ev(p => [...document.querySelectorAll('body > div')].forEach(e => { if (/fixed/.test(getComputedStyle(e).position) && !p.includes(e.id + '.' + String(e.className).slice(0, 30))) e.remove(); }), b0); await H.sleep(200); }
await press(a, 'Archive job'); ok(await H.waitFor(a, () => { const e = document.querySelector('#gc-bp-card [data-bp-arc]'); return !!e; }, null, 8000), 'Archive job opens its panel (nothing archived by the click)'); 
console.log('  every tab under More opens');
await a.ev(() => document.querySelectorAll('#gcjtb-bd').forEach(e => e.click()));
await H.sleep(1200);   /* the Archive panel scrolls the page first */
await a.page().locator('main button[data-jt=":more"]').click(); await H.waitFor(a, () => document.querySelector('#gc-jobmore button') ? 1 : 0, null, 4000); const tl = await items(a); await shot(a, 'admin_tabs'); console.log('    More tabs: ' + tl.join(' · ')); await a.page().keyboard.press('Escape');
const miss = []; for (const t of tl) { await a.ev(() => document.querySelector('main button[data-jt=":more"]').click()); await H.sleep(150); await a.ev(x => { const b = [...document.querySelectorAll('#gc-jobmore button')].find(y => y.textContent.trim() === x); if (b) b.click(); }, t); await H.waitFor(a, x => { const b = document.querySelector('main button[data-jt-on]'); return b && b.getClientRects().length && b.textContent.trim() === x ? 1 : 0; }, t, 3000); /* a busy computer */ const on = await a.ev(() => { const b = document.querySelector('main button[data-jt-on]'); return b && b.getClientRects().length ? b.textContent.trim() : ''; }); if (on !== t) miss.push([t, on]); }
ok(tl.length >= 8 && !miss.length, 'each of the ' + tl.length + ' tabs under More opens and shows as the open tab', miss);
await a.ev(() => document.querySelector('main button[data-jt=cos]').click()); await H.sleep(400); ok((await tabs(a)).length === 10 || (await tabs(a)).length === 11, 'back on Change orders: the extra tab is under More again', await tabs(a));
await a.ev(() => document.querySelector('main [data-jmk=edit]').click()); ok(await H.waitFor(a, () => [...document.querySelectorAll('main b')].some(b => b.textContent.trim() === 'Edit Project'), null, 6000), 'Edit Project still opens');
ok(!(a.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', a.errs); await a.close?.();
console.log('B. the PM on a computer'); const b = await start('jm-pm', PM); await look(b, 'PM', true); await shot(b, 'pm'); const pi = (await openHead(b)).map(strip); console.log('    More: ' + pi.join(' · ')); ok(pi.some(x => /Got a check/.test(x)) && pi.some(x => /bid portal/.test(x)), 'the PM\'s More has Got a check and the bid portal', pi); await b.close?.();
console.log('C. phones');
for (const [nm, w] of [['PM', PM], ['APM', APM]]) { const p = await H.computer('jm-' + nm, { build, mobile: true }); await H.signIn(p, w, 9000); await H.waitFor(p, () => (window._crm && window._crm.projects || []).length >= 1 && window._gcJobMore ? 1 : 0, null, 60000); await p.ev(() => window._navToJob('P1')); await H.sleep(4000); await shot(p, nm + '_phone');
  const r = await p.ev(() => ({ wide: document.documentElement.scrollWidth <= innerWidth + 1, field: document.documentElement.classList.contains('_fieldmode'), desk: !!document.querySelector('main .gc-jobhead .gc-toprow') && !!document.querySelector('main .gc-jobhead').getClientRects().length })); ok(r.wide, nm + ' on a phone: no sideways scroll', r); if (r.desk && !r.field) { const h = await head(p); ok(h.map(x => strip(x.t)).join('|') === WANT.join('|'), nm + ' phone: the same five and More', h); } await p.close?.(); }
console.log(bad ? 'JOBMORE ' + (n - bad) + '/' + n + ' — ' + bad + ' FAILED' : 'JOBMORE ALL ' + n + ' PASSED'); process.exit(bad ? 1 : 0);
