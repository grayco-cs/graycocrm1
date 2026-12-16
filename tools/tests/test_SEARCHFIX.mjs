// test_SEARCHFIX.mjs <build-dir> — patch SEARCHFIX (owner 12/9, desktop, live r172): "Search bar isn't working to search
//   for jobs and click them to open". The top search bar (#_masterSearch, "Search jobs, subs, invoices, customers, POs,
//   addresses..."). Offline harness (GC_HARNESS, default wN/harness_N.mjs), made-up people and jobs only, 1440×900.
//   For the Owner, the office and a PM: type a job's name / customer / address / PO with the keyboard → the job is listed;
//   nothing (the app-wide name autocomplete) covers the results; a real mouse click on the result opens that job page
//   (← All Projects, the open job is that job); ↓ + Enter opens it too, from the Dashboard. A PM is offered only the jobs
//   they may open (another PM's job is not listed). No dialogs, no page errors.
// Usage: node tools/tests/test_SEARCHFIX.mjs <dir with index.html>
import path from 'path'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const OWNER = 'owner.searchfix@grayco-cs.com', OFFICE = 'office.searchfix@grayco-cs.com', PM = 'pm.searchfix@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-sfown', name: 'Demo Owner SF', role: 'admin' };
ACCOUNTS[OFFICE] = { id: 'u-sfoff', name: 'Demo Office SF', role: 'office' };
ACCOUNTS[PM] = { id: 'u-sfpm', name: 'Demo PM SF', role: 'staff' };
const PROJECTS = [
  { id: 'PRJSF1', name: 'Demo Maple Kitchen', client: 'Demo Alice Client', address: '12 Demo Maple St, Memphis TN', autoPO: 'C201', status: 'active', contract: 50000, pm: 'Demo PM SF', type: 'Residential Reno', createdAt: '2026-11-01T00:00:00Z' },
  { id: 'PRJSF2', name: 'Demo Oak Office', client: 'Demo Bob Co', address: '99 Demo Oak Ave, Memphis TN', autoPO: 'C202', status: 'active', contract: 90000, pm: 'Demo Other PM', type: 'Commercial Reno', createdAt: '2026-11-02T00:00:00Z' },
  { id: 'PRJSF3', name: 'Demo Pine Deck', client: 'Demo Carol Home', address: '7 Demo Pine Rd, Memphis TN', autoPO: 'C203', status: 'estimating', contract: 0, pm: 'Demo PM SF', type: 'Residential Reno', createdAt: '2026-11-03T00:00:00Z' }
];
function seed(){
  resetCloud();
  cset('users', [
    { id: 'u-sfown', name: 'Demo Owner SF', email: OWNER, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-sfoff', name: 'Demo Office SF', email: OFFICE, role: 'Office Manager', active: true },
    { id: 'u-sfpm', name: 'Demo PM SF', email: PM, role: 'Project Manager', active: true },
    { id: 'u-sfpm2', name: 'Demo Other PM', email: 'pm2.searchfix@grayco-cs.com', role: 'Project Manager', active: true }]);
  cset('projects', PROJECTS);
  ['invs', 'expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'customers', 'cos', 'changeOrders', 'estimates'].forEach(k => cset(k, []));
}
async function boot(name, email){
  const A = await computer(name, { build });
  await signIn(A, email, 30000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 1 && !!document.querySelector('#_masterSearch input') && typeof window._navToJob === 'function' && typeof window._setView === 'function', null, 120000);
  await sleep(5000);
  await A.page().setViewportSize({ width: 1440, height: 900 });
  return A;
}
const jobOpen = A => A.ev(() => ({ back: [...document.querySelectorAll('main button')].some(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')), pid: (window._gcOpenProject && window._gcOpenProject.id) || '', view: localStorage.getItem('grayco_view') || '' }));
async function dash(A){
  await A.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^\s*←\s*All Projects\s*$/.test(x.textContent || '')); if (b) b.click(); });
  await sleep(400); await A.ev(() => window._setView('dashboard')); await sleep(1500);
}
async function type(A, q){
  const p = A.page();
  await A.ev(() => { const r = document.querySelector('#_masterSearch input'); if (r) { r.value = ''; r.dispatchEvent(new Event('input', { bubbles: true })); } });
  const box = await p.locator('#_masterSearch input').boundingBox();
  await p.mouse.click(box.x + 40, box.y + box.height / 2);
  await p.keyboard.type(q, { delay: 70 }); await sleep(900);
  return A.ev(() => [...document.querySelectorAll('#_masterSearch [data-idx]')].filter(x => x.offsetParent).map(x => x.innerText.replace(/\s+/g, ' ').slice(0, 160)));
}
/* the result for a job, and what is on top at its middle */
async function itemFor(A, name){
  return A.ev(name => {
    const it = [...document.querySelectorAll('#_masterSearch [data-idx]')].find(x => x.offsetParent && x.innerText.includes(name) && /◫/.test(x.innerText));
    if (!it) return null; const r = it.getBoundingClientRect(); const x = r.left + Math.min(r.width / 2, 300), y = r.top + Math.min(r.height / 2, 14);
    const top = document.elementFromPoint(x, y);
    return { x, y, onTop: !!(top && it.contains(top)), top: top ? (top.id || top.className || top.tagName) + '' : '' };
  }, name);
}

const OPEN = [];
try {
  seed();
  for (const [who, email, sees] of [['Owner', OWNER, ['PRJSF1', 'PRJSF2', 'PRJSF3']], ['Office', OFFICE, ['PRJSF1', 'PRJSF2', 'PRJSF3']], ['PM', PM, ['PRJSF1', 'PRJSF3']]]) {
    console.log('— ' + who);
    const A = await boot(who, email); OPEN.push(A); const p = A.page();
    ok(await A.ev(() => !!document.querySelector('#_masterSearch input') && !!document.querySelector('#_masterSearch input').offsetParent), who + ': the top search bar is there');
    const target = who === 'PM' ? PROJECTS[0] : PROJECTS[1];
    /* name, customer, address, PO → the job is listed */
    for (const [what, q] of [['name', target.name.split(' ').slice(1).join(' ')], ['customer', target.client], ['address', target.address.split(',')[0].replace(/^\d+\s*/, '')], ['PO', target.autoPO]]) {
      await dash(A);
      const res = await type(A, q);
      ok(res.some(t => t.includes(target.name)), who + ': typing the ' + what + ' "' + q + '" lists ' + target.name, res);
    }
    /* nothing covers the results; a real mouse click opens the job page */
    await dash(A);
    await type(A, target.name.split(' ')[1]);
    const it = await itemFor(A, target.name);
    ok(it && it.onTop, who + ': nothing covers the result (no name dropdown on top)', it);
    const acShown = await A.ev(() => [...document.querySelectorAll('._ac-list.show')].some(l => l._acInput && l._acInput.closest && l._acInput.closest('#_masterSearch')));
    ok(!acShown, who + ': the app-wide name autocomplete never opens under the search bar');
    if (it) await p.mouse.click(it.x, it.y);
    let jo = await waitFor(A, pid => { const b = [...document.querySelectorAll('main button')].some(x => /^\s*←\s*All Projects\s*$/.test(x.textContent || '')); const o = window._gcOpenProject && window._gcOpenProject.id; return b && o === pid ? { b, o } : null; }, target.id, 10000);
    ok(!!jo, who + ': clicking the result opens the ' + target.name + ' job page', jo || await jobOpen(A));
    ok(await A.ev(() => { const i = document.querySelector('#_masterSearch input'); const r = document.getElementById('_masterSearchResults') || document.querySelector('#_masterSearch > div'); return i.value === '' && (!r || r.style.display === 'none'); }), who + ': the box is cleared and the results closed');
    /* the keyboard: ↓ + Enter from the Dashboard */
    await dash(A);
    await type(A, target.autoPO);
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
    jo = await waitFor(A, pid => { const b = [...document.querySelectorAll('main button')].some(x => /^\s*←\s*All Projects\s*$/.test(x.textContent || '')); const o = window._gcOpenProject && window._gcOpenProject.id; return b && o === pid ? 1 : null; }, target.id, 10000);
    ok(!!jo, who + ': ↓ + Enter opens the job page', jo || await jobOpen(A));
    /* which jobs are offered */
    await dash(A);
    const all = await type(A, 'Demo');
    const listed = PROJECTS.filter(j => all.some(t => t.includes(j.name) && /◫/.test(t))).map(j => j.id);
    ok(JSON.stringify(listed.sort()) === JSON.stringify(sees.slice().sort()), who + ': "Demo" lists ' + (who === 'PM' ? 'only the PM\'s own jobs' : 'every job') + ' (' + sees.join(', ') + ')', { listed, all });
    await A.ev(() => { const i = document.querySelector('#_masterSearch input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
    ok(!A.dialogs.length && !A.errs.filter(e => !/ResizeObserver/.test(e)).length, who + ': no dialogs, no page errors', { d: A.dialogs, e: A.errs });
    await A.close(); OPEN.pop();
  }
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
for (const A of OPEN) { try { await A.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
