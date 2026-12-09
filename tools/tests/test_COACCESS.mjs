// test_COACCESS.mjs <build-dir> — owner 12/9 (a PM seen through "view as": the logo menu listed every company and Company settings):
// "this pm doesnt have access to mit or env company only emplyees with access can see theres other comapnies on this button and cant
// edit company settings". The owner sees every company + Company settings; a PM with no companies on the record (= Construction only)
// sees no company switch, no Company settings, cannot open the settings window or save them, and no other company's name anywhere
// checked; a person in 2 companies sees those 2 + "All companies" (= their two); "view as" the PM shows exactly the PM's menu.
// Made-up people and jobs only.
import { computer, signIn, sleep, cset, cget, resetCloud, waitFor } from '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); };
const BUILD = process.argv[2];
resetCloud(); const at = new Date().toISOString();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u7', name: 'Pmzz Solo', email: 'pm@grayco-cs.com', role: 'Project Manager', payType: 'salary', active: true },
  { id: 'u8', name: 'Twozz Both', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', payType: 'salary', active: true, companies: ['construction', 'mitigation'] },
  { id: 'u9', name: 'Envzz Tech', email: 'envzz@example.test', role: 'Field', payType: 'hourly', active: true, companies: ['environmental'] }]);
cset('projects', [{ id: 'C1', name: 'Conzz Alpha', client: 'Conzz Client', contract: 7000, status: 'active', pm: 'Pmzz Solo', createdAt: at, updatedAt: at },
  { id: 'M1', name: 'Mitzz Beta', client: 'Mitzz Client', contract: 5000, status: 'active', companyId: 'mitigation', pm: 'Pmzz Solo', createdAt: at, updatedAt: at },
  { id: 'E1', name: 'Envzz Gamma', client: 'Envzz Client', contract: 3000, status: 'active', companyId: 'environmental', pm: 'Pmzz Solo', createdAt: at, updatedAt: at }]);
cset('leads', [{ id: 'L1', client: 'Conzz Kitchen', name: 'Conzz Kitchen', type: 'Residential Reno', scope: 'Kitchen remodel', stage: 'New', pm: 'Pmzz Solo', createdAt: at, updatedAt: at },
  { id: 'L2', client: 'Mitzz Flood', name: 'Mitzz Flood', type: 'Mitigation', companyId: 'mitigation', scope: 'Water mitigation', stage: 'New', pm: 'Pmzz Solo', createdAt: at, updatedAt: at }]);
const errs = [];
async function as(email){ const A = await computer(email, { build: BUILD }); A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200))); await signIn(A, email, 15000); await sleep(6000); return A; }
/* the logo menu as this person sees it */
async function menu(A){
  return A.ev(async () => {
    document.getElementById('gc-co-pop') && document.getElementById('gc-co-pop').remove();
    const b = document.querySelector('[data-gc-co-brand]') || document.querySelector('#gc-co-sw [data-co-menu]');
    const label = b ? b.textContent.replace(/\s+/g, ' ').trim() : '', title = b ? b.getAttribute('title') || '' : '';
    if (b) b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 600));
    const p = document.getElementById('gc-co-pop');
    const out = { label, title, open: !!p, text: p ? p.innerText : '', cos: p ? [...p.querySelectorAll('[data-co-f]')].map(x => x.getAttribute('data-co-f')) : [], settings: !!(p && p.querySelector('[data-co-set]')), tabs: !!(p && p.querySelector('[data-co-tabs]')) };
    if (p) p.remove();
    return out;
  });
}
const OTHER = /GrayCo Mitigation|GrayCo Environmental|💧 Mitigation|☢️ Environmental|Mitzz|Envzz/;
const OTHER_NAMES = /GrayCo Mitigation|GrayCo Environmental|💧 Mitigation|☢️ Environmental/;
async function leaks(A, views){
  const out = {};
  for (const v of views) {
    await A.ev(v => window._setView && window._setView(v), v); await sleep(3000);
    const t = await A.ev(() => document.body.innerText + '\n' + [...document.querySelectorAll('select option')].filter(o => !o.hidden).map(o => o.textContent).join('\n'));
    const hit = t.split('\n').filter(l => OTHER.test(l)).slice(0, 4); if (hit.length) out[v] = hit;
  }
  return out;
}

/* 1. the owner: every company, All, Company settings */
let A = await as('wjohnson@grayco-cs.com');
let m = await menu(A);
ok('owner: the menu lists All + Construction + Mitigation + Environmental and Company settings', m.cos.join() === 'all,construction,mitigation,environmental' && m.settings && /Switch company/i.test(m.text), m);
await A.ev(() => window._gcCo.openSettings()); await sleep(500);
ok('owner: the Company settings window opens', await A.ev(() => !!document.getElementById('gc-co-modal')));
await A.ev(() => { const o = document.getElementById('gc-co-modal'); if (o) o.remove(); });
ok('owner: window._gcCo.list() = all three', (await A.ev(() => window._gcCo.list().map(c => c.id))).join() === 'construction,mitigation,environmental');

/* 2. the owner "views as" the PM (💎 menu → View as → Project Manager) */
await A.ev(() => window._gcVAS.set('Project Manager')); await sleep(2500);
const vaWho = await A.ev(() => window._gcVAS.who());
const mva = await menu(A);
const vaState = await A.ev(() => ({ f: window._gcCo.filter(), can: window._gcCo.canSwitch(), edit: window._gcCo.canEdit(), list: window._gcCo.list().map(c => c.id), badge: window._gcCo.badge('mitigation') }));
ok('view as the PM: shows the PM (Pmzz Solo)', /Pmzz Solo/.test(vaWho), vaWho);
ok('view as the PM: no company switch, no Company settings, no other company in the menu', !mva.cos.length && !mva.settings && !/Switch company/i.test(mva.text) && !OTHER_NAMES.test(mva.text) && !/▾/.test(mva.label) && !/switch company/i.test(mva.title), mva);
ok('view as the PM: locked to Construction, cannot edit company settings, sees Construction only, no Mitigation chip', vaState.f === 'construction' && !vaState.can && !vaState.edit && vaState.list.join() === 'construction' && vaState.badge === '', vaState);
await A.ev(() => window._gcCo.openSettings()); await sleep(400);
ok('view as the PM: the Company settings window refuses to open', await A.ev(() => !document.getElementById('gc-co-modal')));
await A.ev(() => window._gcVAS.set('')); await sleep(2000);
ok('owner again after View as: every company + settings', await A.ev(() => window._gcCo.canSwitch() && window._gcCo.canEdit() && window._gcCo.list().length === 3));
/* …and Admin → Employees → 👁 View App on the PM's row */
await A.ev(() => window._setView('admin')); await sleep(3000);
const clicked = await A.ev(() => { const rows = [...document.querySelectorAll('tr, div')].filter(r => /Pmzz Solo/.test(r.textContent || '') && r.querySelector('button')); rows.sort((a, b) => a.textContent.length - b.textContent.length);
  for (const r of rows) { const b = [...r.querySelectorAll('button')].find(x => /View App|View as/i.test(x.textContent || '')); if (b) { b.click(); return true; } } return false; });
await sleep(2500);
const app = await A.ev(() => ({ who: window._gcVAApp && window._gcVAApp.name, f: window._gcCo.filter(), can: window._gcCo.canSwitch(), edit: window._gcCo.canEdit(), list: window._gcCo.list().map(c => c.id) }));
const mapp = await menu(A);
ok('👁 View App on the PM: the PM\'s access (Construction only, no switch, no Company settings)', clicked && app.who === 'Pmzz Solo' && app.f === 'construction' && !app.can && !app.edit && app.list.join() === 'construction' && !mapp.cos.length && !mapp.settings && !OTHER_NAMES.test(mapp.text), { clicked, app, mapp });
await A.close();

/* 3. the PM signed in (no companies on the record = Construction only) */
A = await as('pm@grayco-cs.com');
await A.ev(() => { try { localStorage.setItem('gc_co_filter', 'mitigation'); } catch (e) {} }); await sleep(1200);
m = await menu(A);
const st = await A.ev(() => ({ f: window._gcCo.filter(), can: window._gcCo.canSwitch(), edit: window._gcCo.canEdit(), list: window._gcCo.list().map(c => c.id), mine: window._gcCo.mine() }));
ok('PM: locked to Construction whatever this computer had picked; sees Construction only', st.f === 'construction' && !st.can && !st.edit && st.list.join() === 'construction' && st.mine.join() === 'construction', st);
ok('PM: the menu has no company switch, no Company settings and names no other company (Edit my tabs stays)', !m.cos.length && !m.settings && !/Switch company/i.test(m.text) && !OTHER_NAMES.test(m.text) && !/▾/.test(m.label) && /Construction/.test(m.label) && !/All companies|Mitigation|Environmental/.test(m.label), m);
ok('view as the PM matched the PM\'s own menu', JSON.stringify([mva.cos, mva.settings, mva.label]) === JSON.stringify([m.cos, m.settings, m.label]), { mva, m });
await A.ev(() => window._gcCo.setFilter('mitigation')); await sleep(600);
ok('PM: switching to Mitigation is ignored', await A.ev(() => window._gcCo.filter()) === 'construction');
await A.ev(() => window._gcCo.openSettings()); await sleep(400);
ok('PM: the Company settings window refuses to open', await A.ev(() => !document.getElementById('gc-co-modal')));
const before = JSON.stringify(cget('gc_companies') || null);
const saved = await A.ev(() => Promise.resolve(window._gcCo.save(window._gcCo.listAll().map(c => Object.assign({}, c, { ein: '99-9999999' })))));
await sleep(800);
ok('PM: window._gcCo.save refuses (nothing written to the cloud)', saved === false && JSON.stringify(cget('gc_companies') || null) === before, { saved });
const lk = await leaks(A, ['projects', 'leads', 'schedule', 'dashboard']);
ok('PM: Projects, Leads, Schedule and Dashboard (and their drop-downs) show no other company\'s name or record', !Object.keys(lk).length, lk);
await A.close();

/* 4. a person in 2 companies (Construction + Mitigation) */
A = await as('sbiffle@grayco-cs.com');
await A.ev(() => window._gcCo.setFilter('all')); await sleep(800);
m = await menu(A);
const two = await A.ev(() => { const C = window._gcCo, P = window._crm.projects; const by = id => P.find(p => p.id === id);
  return { f: C.filter(), can: C.canSwitch(), edit: C.canEdit(), list: C.list().map(c => c.id), c1: C.passJob(by('C1')), m1: C.passJob(by('M1')), e1: C.passJob(by('E1')),
    jobs: (window._gcCoJobs(P) || []).map(p => p.id).join(), envUser: C.passUser(window._crm.users.find(u => u.id === 'u9')), envBadge: C.badge('environmental') }; });
ok('2 companies: the menu lists All + Construction + Mitigation (no Environmental), no Company settings', m.cos.join() === 'all,construction,mitigation' && !m.settings && !/Environmental/.test(m.text), m);
ok('2 companies: "All companies" = their two (no Environmental job, person or chip)', two.f === 'all' && two.can && !two.edit && two.list.join() === 'construction,mitigation' && two.c1 && two.m1 && !two.e1 && two.jobs === 'C1,M1' && !two.envUser && two.envBadge === '', two);
await A.ev(() => window._gcCo.setFilter('environmental')); await sleep(600);
ok('2 companies: picking Environmental is refused', await A.ev(() => window._gcCo.filter()) !== 'environmental');
await A.ev(() => window._gcCo.setFilter('all')); await A.close();

ok('no page errors', !errs.length, errs);
const n = R.filter(Boolean).length; console.log('COACCESS ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
