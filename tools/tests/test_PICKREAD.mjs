// test_PICKREAD.mjs <build-dir> — patch PICKREAD: a PM opens Approvals, then Projects and Docs: "Past-due ranking" is on Approvals only; an admin reads every
// button of the one-time list on the To-Do; a job in the field view on a computer has no words that cannot be read. Made-up data, no live site.
import { pathToFileURL } from 'url'; import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), { sleep } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), now = new Date().toISOString(), ymd = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
function seed(){ H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: byId('u-wesley'), role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: byId('u-pm'), role: 'Project Manager', title: 'Project Manager', active: true }]);
  H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen Job', autoPO: 'R701', client: 'Pat Sample', address: '1 Demo St, Memphis, TN 38103', pm: 'Demo PM', status: 'active', type: 'Residential Reno', contract: 20000, createdAt: now, updatedAt: now }]);
  H.cset('invs', [{ id: 'I1', pid: 'P1', type: 'client', amt: 1234.5, invNum: '9001', desc: 'Draw 1', status: 'sent', date: ymd(-10), dueDate: ymd(-2), openBalance: 1234.5, client: 'Pat Sample' }]);
  for (const k of ['leads', 'estimates', 'subs', 'vendors', 'schedule', 'customers', 'projectDocs', 'punch', 'timesheets', 'gc_photos', 'expenses', 'cos']) H.cset(k, []); }
async function open(email){ seed(); const c = await H.computer('Desk', { build: BUILD }); await H.signIn(c, email, 45000);
  for (let i = 0, l = -1; i < 14; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === l && o > 0) break; l = o; await sleep(2500); }
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && !!window._setView && document.querySelectorAll('aside nav button').length > 8, null, 90000); await sleep(9000); return c; }
const press = (c, w) => c.ev(w => { const b = [...document.querySelectorAll('aside nav button')].find(b => b.innerText.replace(/[^A-Za-z ]/g, '').trim() === w); if (b) b.click(); return !!b; }, w), rank = c => c.ev(() => { const e = document.getElementById('gcln-rank'); return !!(e && e.getClientRects().length); });
const LOW = sel => { const px = c => { const m = String(c).match(/[\d.]+/g) || [0, 0, 0, 0]; return m.length > 3 ? m.map(Number) : [...m.map(Number), 1]; }, lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const bg = e => { for (; e; e = e.parentElement) { const c = px(getComputedStyle(e).backgroundColor); if (c[3] > .5) return c; } return [255, 255, 255, 1]; }, all = [...document.querySelectorAll(sel)].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()));
  return { n: all.length, low: all.map(e => { const a = lum(px(getComputedStyle(e).color)), b = lum(bg(e)); return [((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(1), e.textContent.slice(0, 30)]; }).filter(x => +x[0] < 3) }; };
try {
  let c = await open(byId('u-pm')); await press(c, 'Approvals'); let on = false; for (let i = 0; i < 15 && !on; i++) { await sleep(1000); on = await rank(c); }
  ok(on, 'A1 PM: the past-due ranking is on Approvals');
  for (const w of ['Projects', 'Docs']) { ok(await press(c, w), 'A2 he presses ' + w); await sleep(3500); ok(!await rank(c), 'A3 ' + w + ': no past-due ranking on it'); }
  await press(c, 'Approvals'); on = false; for (let i = 0; i < 15 && !on; i++) { await sleep(1000); on = await rank(c); } ok(on, 'A4 back on Approvals: it is there again'); await c.close();
  c = await open(byId('u-wesley')); await c.ev(() => window._setView('office')); await sleep(3500); await c.ev(() => window._setView('todo')); await sleep(5000); await c.ev(() => { const d = document.getElementById('gc-ot'); if (d) d.open = true; }); await sleep(400);
  let r = await c.ev(LOW, '#gc-ot .ot-b'); ok(r.n > 0 && !r.low.length, 'B1 one-time list: every button can be read (after the Office page was open)', r);
  await c.ev(() => window._gcJobDashboard('P1')); await sleep(5000); r = await c.ev(LOW, '#_gcJobDash .gcja-bar *,#_gcJobDash .gcsp-bar *'); ok(r.n > 0 && !r.low.length, 'C1 field view of a job on a computer: Automations and Templates can be read', r); await c.close();
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + (e && e.message || e)); }
console.log(`PICKREAD: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
