// test_ESTCALL.mjs <build-dir> [shots dir] [prefix] — patch ESTCALL (owner 12/28, pick 5) on the screen: the PM opens the CRM in the morning, sees
// one line (phone Home, My day, computer To-Do), taps it, taps 📞 Call: the call is on the job and the line is gone. Another PM and a
// superintendent see nothing. Made-up people, offline harness. EC_ONLY=phone|computer runs one half.
import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs', build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', PRE = process.argv[4] || 'pick5_after', ONLY = process.env.EC_ONLY || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = await import(pathToFileURL(HARNESS).href), mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const day = n => new Date(Date.now() + n * 864e5).toISOString(); let back = 0, wd = 0; while (wd < 3) { const d = new Date(Date.now() - back * 864e5).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short' }); if (!/Sat|Sun/.test(d)) wd++; back++; } back += 3;   /* 3 to 6 working days ago, whatever today is */
resetCloud();
cset('users', [{ id: 'u-wesley', name: 'Owner One', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', payType: 'salary_commission', active: true }]);
cset('projects', [{ id: 'P1', autoPO: 'A1001', name: 'Kitchen on Elm', client: 'Casey Newperson', clientPhone: '(901) 555-0171', address: '88 Birch Rd', pm: 'Demo PM', status: 'estimating', createdAt: day(-20), updatedAt: day(-8) }, { id: 'P2', autoPO: 'A1002', name: 'Roof on Oak', client: 'Robin Repeat', pm: 'Second Manager', status: 'estimating', createdAt: day(-20), updatedAt: day(-8) }]);
cset('estimates', [{ id: 'E1', pid: 'P1', name: 'Kitchen', status: 'sent', sentAt: day(-back), totalCharge: 48250 }, { id: 'E2', pid: 'P2', name: 'Roof', status: 'sent', sentAt: day(-back), totalCharge: 9900 }]);
cset('leads', []); cset('schedule', []); cset('customers', []);
const OPEN = [], shot = async (A, n) => { if (SHOTS) { await sleep(400); await A.page().screenshot({ path: SHOTS + '/' + PRE + '_' + n + '.png' }).catch(() => {}); } }, LINE = /Call Casey Newperson about the estimate — sent \d working days ago/;
const until = async (f, ms) => { const t = Date.now(); let v; while (Date.now() - t < (ms || 30000)) { try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(400); } return null; };
async function start(label, id, mobile){ const A = await computer(label, { build, mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 } }); OPEN.push(A); ok(await signIn(A, mail(id), 25000), label + ': signed in'); await waitFor(A, () => !!(window._crm && (window._crm.projects || []).length && (window._crm.users || []).length && window._gcAutoIdeasUI && window._gcPmField), null, 90000); await A.ev(() => { const n = new Date(); const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(n) % 24; window.__GC_AI_NOW__ = Date.now() + (h < 7 ? (8 - h) * 3600e3 : 0); }); await sleep(3000); return A; }
try {
  if (ONLY !== 'computer') {
    const P = await start('PM phone', 'u-pm', true);
    const row = await until(() => P.ev(() => { const b = [...document.querySelectorAll('[data-pmf-a="estcall"]')].filter(x => x.getClientRects().length)[0]; if (b) b.scrollIntoView({ block: 'center' }); return b ? b.innerText : ''; }), 45000); ok(LINE.test(row || '') && !/\$/.test(row || ''), 'phone Home: one line, no amount', row); await shot(P, 'home_phone');
    const day1 = await P.ev(async () => { const d = await window._gcAutoIdeasUI.open(); const t = (document.getElementById('gc-ai-day') || {}).innerText || ''; return { n: d.estimates.length, t }; }); ok(day1.n === 1 && LINE.test(day1.t) && !/Robin/.test(day1.t), 'My day: the same line; not another PM\'s job', day1); await shot(P, 'myday_phone'); await P.ev(() => window._gcAutoIdeasUI.close());
    await P.page().locator('[data-pmf-a="estcall"]:visible').first().click({ timeout: 6000 }).catch(() => {}); await sleep(900); await shot(P, 'list_phone');
    ok(await P.ev(() => { const a = document.querySelector('[data-gcai-dial]'); if (!a) return false; a.addEventListener('click', e => e.preventDefault()); return /^tel:/.test(a.getAttribute('href')); }), 'the list has 📞 Call with the number'); await P.page().locator('[data-gcai-dial]').first().click({ timeout: 5000 }).catch(() => {});
    const pj = await until(() => { const p = (cget('projects') || []).find(x => x.id === 'P1'); return p && p.lastCallAt ? p : null; }, 30000); ok(!!pj && (pj.activity || []).some(a => a.type === 'call' && /estimate/.test(a.text)), 'tapping Call notes it on the job by itself', pj && pj.activity);
    ok(await until(() => P.ev(() => window._gcAutoIdeasUI.calls().length === 0), 15000), 'and the line is gone'); ok(!P.dialogs.length, 'phone: no pop-ups', P.dialogs); await P.close(); OPEN.length = 0;
    cset('projects', (cget('projects') || []).map(p => p.id === 'P1' ? Object.assign({}, p, { lastCallAt: '', activity: [] , updatedAt: new Date().toISOString() }) : p));
  }
  if (ONLY !== 'phone') {
    const C = await start('PM computer', 'u-pm', false); await C.ev(() => { try { window._setView('todo'); } catch (e) {} });
    const t = await until(() => C.ev(() => { const g = [...document.querySelectorAll('#root main *, main *')].filter(e => /^\W*Today — overdue/.test((e.textContent || '').trim()) && e.children.length <= 4 && e.getClientRects().length).pop(); if (g && !window.__opened) { window.__opened = 1; g.click(); } const x = [...document.querySelectorAll('body *')].filter(e => !/SCRIPT|STYLE/.test(e.tagName) && e.children.length < 3 && /about the estimate — sent/.test(e.textContent) && e.getClientRects().length)[0]; if (x) x.scrollIntoView({ block: 'center' }); return x ? x.textContent : ''; }), 40000); ok(LINE.test(t || ''), 'computer To-Do: the line', { t, calls: await C.ev(() => window._gcAutoIdeasUI.calls().length) }); await shot(C, 'todo_computer');
    ok(!(await C.ev(() => /Call Robin Repeat about/.test(document.body.innerText))), 'not another PM\'s job'); ok(!C.dialogs.length, 'computer: no pop-ups', C.dialogs); await C.close(); OPEN.length = 0;
  }
} catch (e) { ok(false, 'the run finished', String(e && e.stack || e).slice(0, 500)); } finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\nESTCALL: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
