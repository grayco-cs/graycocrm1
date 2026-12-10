// test_PLANFIX2.mjs <build-dir> [shot-dir] — patch PLANFIX2, the CRM page (browser, offline harness; the server is a fake bid-inbox
// ?planpick=1 — its own tests: test_PLANFIX2_fn.mjs). Made-up leads only.
//   1. a lead's 📐 Plans shows WHY there are no plans instead of nothing: "Needs MR Plan Room login — add it in 📐 Plans rooms",
//      "Plan room asks for a person — a captcha …", "Not run yet — next run about 5:15 AM Central", "Open in PlanHub to download" (+ why,
//      no 🔄 Check), "No plan-room link on this lead yet — 🔄 Re-read the bid e-mail …"
//   2. 🔄 Re-read the bid e-mail sends op 'reread' for the lead's inbox item and says what it found (no popup)
//   3. ⚙ / Leads → 📐 Plan rooms: PlanHub and BuildingConnected rows say "link only" with why — no Add login / Test buttons
//   4. no popups, no page errors; phone width (📐 Plan rooms with the link-only rows): no sideways scrolling
import path from 'path'; import fs from 'fs';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const { computer, signIn, sleep, cset, resetCloud, onFn } = await import(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const at = new Date(Date.now() - 864e5).toISOString(), due = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
const L = (id, name, url, ib) => ({ id, name, type: 'Commercial Reno', leadKind: 'Commercial', stage: 'New Lead', source: 'MR plan room', origin: 'watch', inboxId: ib, bidDue: due, plansLinks: url ? [{ url, label: 'Plans' }] : [], createdAt: at, updatedAt: at });
resetCloud();
cset('leads', [L('LEADIN-pf2a', 'Demo Hangar Demolition', 'https://www.mrplanroom.com/projects/1/details/demo-hangar', 'LI-pf2a'), L('LEADIN-pf2b', 'Demo Captcha Clinic', 'https://www.a2hplanroom.com/projects/2/details/x', 'LI-pf2b'),
  L('LEADIN-pf2c', 'Demo Waiting School', 'https://www.mrplanroom.com/projects/3/details/y', 'LI-pf2c'), L('LEADIN-pf2d', 'Walkway Addition Demo Fish Hatchery', 'https://url3665.planhubprojects.com/ls/click?upn=u001.AAA', 'LI-pf2d'),
  L('LEADIN-pf2e', 'Demo Digest Lead', '', 'LI-pf2e')]);
const OWNER = 'wjohnson@grayco-cs.com';
const MR = { key: 'MR', name: 'MR Plan Room (Memphis Reprographics)', userVar: 'PLANROOM_MR_USER', passVar: 'PLANROOM_MR_PASS' };
const PH_WHY = 'PlanHub’s terms of use forbid robots, scrapers and any other automated tool on the platform — open the project in PlanHub to download the plans.';
const ANS = {
  'LI-pf2a': { site: Object.assign({ set: false, src: '' }, MR), status: { state: 'needs-login', msg: 'Needs the MR Plan Room (Memphis Reprographics) login', site: 'MR Plan Room (Memphis Reprographics)' } },
  'LI-pf2b': { site: { key: 'A2H', name: 'A2H Plan Room', set: true, src: 'crm' }, status: { state: 'captcha', msg: 'Captcha — needs a person: A2H Plan Room shows an "are you human?" check at sign-in.', site: 'A2H Plan Room' } },
  'LI-pf2c': { site: Object.assign({ set: true, src: 'env' }, MR), status: null },
  'LI-pf2d': { site: { key: 'PLANHUB', name: 'PlanHub', set: false, src: '', kind: 'linkonly', blocked: PH_WHY }, status: null, canCheck: false },
  'LI-pf2e': { site: null, status: null }
};
const POSTS = [];
const SITES = [{ key: 'MR', name: 'MR Plan Room (Memphis Reprographics)', login: 'https://www.mrplanroom.com/auth/login', set: true, src: 'env', userVar: 'PLANROOM_MR_USER', passVar: 'PLANROOM_MR_PASS' },
  { key: 'PLANHUB', name: 'PlanHub', kind: 'linkonly', blocked: PH_WHY, login: 'https://app.planhub.com/login', set: false, src: '' },
  { key: 'BC', name: 'BuildingConnected', kind: 'linkonly', blocked: 'BuildingConnected signs in through Autodesk (single sign-on with a robot check) and its robots.txt shuts out every automated visitor.', login: 'https://app.buildingconnected.com/login', set: false, src: '' }];
onFn('bid-inbox', async ({ query, body, method }) => {
  if (!query.planpick) return { ok: true, items: [], lite: true, leads: [] };
  if (method === 'GET') {
    if (query.ready) return { ok: true, drafts: [] };
    if (query.admin) return { ok: true, sites: SITES, can: { add: true, change: true, test: true, request: false }, log: [], notes: [], questions: [], leads: [] };
    const a = ANS[query.id] || { site: null, status: null };
    return { ok: true, id: query.id, files: [], hidden: 0, listed: [], status: a.status, site: a.site, canCheck: a.canCheck !== false, notes: [], can: { add: true, change: true, test: true }, addRoom: null, nextRun: 'about 5:15 AM Central', open: true, mails: 1, canReread: true };
  }
  POSTS.push(JSON.parse(JSON.stringify(body)));
  if (body.op === 'reread') return body.id === 'LI-pf2e' ? { ok: true, read: 1, found: 2, added: [{ url: 'https://url3665.planhubprojects.com/ls/click?upn=u001.CCC', label: 'PlanHub project page (e-mail link)', board: 'PlanHub' }] } : { ok: true, read: 1, found: 0, added: [], why: 'The stored copy of the e-mail holds no project link (only its text part was kept).' };
  return { ok: true };
});
const wait = async (c, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const card = async (C, id, re) => { await C.ev(i => window._gcLeadsHub.open(i), id); return wait(C, r => { const x = document.getElementById('gcpp-lead'); if (!x) return null; const st = x.querySelector('[data-ppstatus]'), why = x.querySelector('[data-ppwhy]'); const t = st ? st.textContent : ''; return new RegExp(r).test(t) ? { st: t, why: why ? why.textContent : '', check: !!x.querySelector('[data-pp="check"]'), rr: !!x.querySelector('[data-pp="reread"]'), txt: x.textContent } : null; }, re, 25000); };

const C = await computer(OWNER, { build: BUILD });
await signIn(C, OWNER, 15000); await sleep(5000);
await C.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1500);
const a = await card(C, 'LEADIN-pf2a', 'Needs');
ok('1a no login → "Needs MR Plan Room login — add it in 📐 Plan rooms"', !!a && a.st === 'Needs MR Plan Room login — add it in 📐 Plan rooms', a);
if (SHOTS) await C.page().screenshot({ path: SHOTS + '/planfix2_needslogin.png' });
const b = await card(C, 'LEADIN-pf2b', 'asks for a person');
ok('1b a captcha → "Plan room asks for a person — a captcha …" with what the plan room said', !!b && /^Plan room asks for a person — a captcha/.test(b.st) && /are you human/.test(b.why), b);
const c = await card(C, 'LEADIN-pf2c', 'Not run yet');
ok('1c login set, never run → "Not run yet — next run about 5:15 AM Central (or 🔄 Check for new plans now)"', !!c && /^Not run yet — next run about 5:15 AM Central/.test(c.st) && c.check, c);
const d = await card(C, 'LEADIN-pf2d', 'Open in');
ok('1d a PlanHub lead → "Open in PlanHub to download" + why (terms of use), no 🔄 Check for new plans', !!d && d.st === 'Open in PlanHub to download' && /terms of use/.test(d.why) && !d.check, d);
if (SHOTS) await C.page().screenshot({ path: SHOTS + '/planfix2_planhub.png' });
const e = await card(C, 'LEADIN-pf2e', 'No plan-room link');
ok('1e no link at all → "No plan-room link on this lead yet — 🔄 Re-read the bid e-mail to look for it", with the button', !!e && /Re-read the bid e-mail to look for it/.test(e.st) && e.rr, e);
const n0 = POSTS.length;
await C.ev(() => document.querySelector('#gcpp-lead [data-pp="reread"]').click());
for (let i = 0; i < 40 && !POSTS.slice(n0).some(p => p.op === 'reread'); i++) await sleep(250);
await sleep(600);
ok('2a 🔄 Re-read the bid e-mail sends op reread for the lead\'s inbox item', POSTS.slice(n0).some(p => p.op === 'reread' && p.id === 'LI-pf2e'), POSTS.slice(n0));
await C.ev(() => document.querySelector('[data-gcppl-leads]') && document.querySelector('[data-gcppl-leads]').click());
const lp = await wait(C, () => { const p = document.getElementById('gcppl-leads'); const r = p && p.querySelector('[data-gcppl-site="PLANHUB"]'); return r ? { ph: r.textContent, btn: r.querySelectorAll('button').length, bc: (p.querySelector('[data-gcppl-site="BC"]') || {}).textContent || '', bcBtn: p.querySelector('[data-gcppl-site="BC"]') ? p.querySelector('[data-gcppl-site="BC"]').querySelectorAll('button').length : -1, mrBtn: p.querySelector('[data-gcppl-site="MR"] button') ? 1 : 0 } : null; }, null, 20000);
ok('3a 📐 Plan rooms: PlanHub and BuildingConnected "link only" with why, no Add login / Test buttons (MR still has its buttons)', !!lp && /link only/.test(lp.ph) && /terms of use/.test(lp.ph) && lp.btn === 0 && /Autodesk/.test(lp.bc) && lp.bcBtn === 0 && lp.mrBtn === 1, lp);
if (SHOTS) await C.page().screenshot({ path: SHOTS + '/planfix2_rooms.png' });
ok('4a no popups, no page errors', C.dialogs.length === 0 && C.errs.length === 0, { d: C.dialogs, e: C.errs.slice(0, 3) });
await C.close();
const M = await computer(OWNER, { build: BUILD, mobile: true });
await signIn(M, OWNER, 15000).catch(() => {}); await sleep(5000);
await M.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1500);
await wait(M, () => document.querySelector('[data-gcppl-leads]'));
await M.ev(() => document.querySelector('[data-gcppl-leads]').click());
const dm = await wait(M, () => { const r = document.querySelector('#gcppl-leads [data-gcppl-site="PLANHUB"]'); return r ? r.textContent : null; });
const wide = await M.ev(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
ok('4b phone width: 📐 Plan rooms with the link-only PlanHub row fits, nothing scrolls sideways', !!dm && /link only/.test(dm) && wide.sw <= wide.w + 1, [dm, wide]);
if (SHOTS) await M.page().screenshot({ path: SHOTS + '/planfix2_phone.png' });
ok('4c no popups, no page errors (phone)', M.dialogs.length === 0 && M.errs.length === 0, { d: M.dialogs, e: M.errs.slice(0, 3) });
await M.close();
const pass = R.filter(Boolean).length; console.log('\n' + pass + ' / ' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
