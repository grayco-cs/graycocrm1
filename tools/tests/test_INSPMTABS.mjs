// test_INSPMTABS.mjs <build-dir> [pictures] — somebody whose position the office typed as "Insurance PM" (12/27: 7 tabs, no Insurance tab) has the same menu as the position "Insurance". Made-up people only.
import { H, P, part, ok, note, step, open, rows, sleep, iso, day } from './wholepath_world.mjs';
await part('INSPMTABS', '', async () => {
  const seen = {}; for (const role of ['Insurance', ...(process.env.ROLES || 'Insurance PM,Insurance Project Manager').split(',')]) {
    H.cset('users', (H.cget('users') || []).map(u => u.email === P.ipm[0] ? Object.assign({}, u, { role, title: role }) : u));
    const c = await open('ipm', { settle: 9000 }); step(role); const g = await c.ev(() => ({ tabs: [...new Set([...document.querySelectorAll('aside button,nav button,.sidebar button,[data-view]')].filter(__vis).map(b => (b.innerText || '').replace(/[^\w &]/g, '').trim()).filter(x => x && x.length < 30))], ins: !!window._gcViewAllowed && window._gcViewAllowed('insurance'), pay: !!window._gcViewAllowed && window._gcViewAllowed('payroll') }));
    await c.shot('tabs_' + role.replace(/\W+/g, '')); await c.done(); seen[role] = g; note(role + ': ' + JSON.stringify(g)); if (role !== 'Insurance') { ok(role + ': the Insurance tab is there', g.ins && g.tabs.some(t => /^Insurance/.test(t)), g); ok(role + ': as many tabs as the position "Insurance", no payroll', g.tabs.length === seen.Insurance.tabs.length && !g.pay, [g.tabs.length, seen.Insurance.tabs.length]); } }
});
