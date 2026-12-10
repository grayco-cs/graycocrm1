// test_FEATSEARCH.mjs [build-dir] — patch FEATSEARCH (owner 12/10: "I want to be able to search different features up here. I can't find
// team roles." · "just make the entire bubble a button, and no Open button on the right. Just click it and it opens." · "The ones with
// multiple buttons can still have them."). Offline harness (made-up people, nothing leaves the machine), 1440×900:
//   • the top search box: "team roles" → a "Features & settings" group with 👥 Team roles & Senior PM first (not "No results for");
//     picking it opens ⚙ Admin → Admin settings → 👥 Team roles (👑 Owner 1 / Owner 2, 🦺 Safety Coordinator in it);
//   • "phones" → 📱 Text alerts to cell phones (opens that section); "on call" → 📟 On call (opens its window); "tv" → 📺 TVs;
//     "archive" → 🗄 Year-end archive; Enter on the highlighted result opens it too;
//   • a PM (role Project Manager): no Admin settings / Admin cards in the results ("team roles", "on call", "tv", "archive", "phones");
//     his own menu still is found ("schedule" → the Schedule tab, which opens);
//   • a one-button card (📟 On call, 🗓 Schedule templates …) is the button: role="button", focusable, pointer, no visible Open
//     button; a click on the card and Enter on it open the same window; an Admin settings row with one Open / Go › is the same;
//   • a card with several controls (📺 TVs, 🗄 Year-end archive) keeps them, on the right side of the card; a click on its select /
//     button is that control's own (the card opens nothing);
//   • no alert / confirm, no page errors, the patch is idempotent ("already patched").
// Env: SHOTS=<dir> → featsearch_team_roles.png (the results for "team roles"), featsearch_settings.png (the Admin cards).
//      GC_HARNESS (default: the scratchpad harness).
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL, fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || ROOT);
const SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;

/* the patch: idempotent on this build */
{ const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'fs_')) + '/idx.html';
  fs.copyFileSync(path.join(build, 'index.html'), tmp);
  const r = execFileSync('python3', [path.join(ROOT, 'tools/patch_FEATSEARCH.py'), tmp]).toString();
  const same = fs.readFileSync(tmp).equals(fs.readFileSync(path.join(build, 'index.html'))); fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  ok(/already patched/.test(r) && same, 'patch_FEATSEARCH.py on this build: "already patched", nothing changed', r); }

H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', phone: '901-555-0102', active: true },
  { id: 'u3', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Roof Job', client: 'Sample Client', address: '12 Sample St', pm: 'Demo PM', status: 'In Progress', contract: 12000 }]);

/* ── helpers ── */
async function type(A, q){
  const p = A.page();
  await p.evaluate(() => { const r = document.getElementById('_masterSearchResults'); if (r) r.style.display = 'none'; });
  await p.click('#_masterSearch input'); await p.fill('#_masterSearch input', ''); await p.type('#_masterSearch input', q, { delay: 15 });
  await H.waitFor(A, () => { const r = document.getElementById('_masterSearchResults'); return r && r.style.display === 'block' && r.innerText.length > 3; }, null, 5000);
  await sleep(250);
  return A.ev(() => { const r = document.getElementById('_masterSearchResults'), hits = r.querySelector('[data-idx]') ? r._gcHits || [] : [];
    return { text: r.innerText, groups: [...r.querySelectorAll('[data-gc-grp]')].map(g => g.textContent),
      feats: hits.filter(h => h.type === 'feature').map(h => ({ label: h.label, kind: h.feat.kind, sec: h.feat.sec || '' })), n: hits.length }; });
}
async function clickHit(A, label){
  const i = await A.ev(l => { const r = document.getElementById('_masterSearchResults'); return (r._gcHits || []).findIndex(h => h.type === 'feature' && h.label === l); }, label);
  if (i < 0) return false;
  await A.page().click(`#_masterSearchResults [data-idx="${i}"]`); return true;
}
const closeDlgs = A => A.ev(() => { document.querySelectorAll('.gcx9-ov,[role="dialog"].gcx9-ov').forEach(x => x.remove()); document.querySelectorAll('[role="dialog"]').forEach(d => { const x = d.querySelector('.gcx9-x,.gcx10-x,[data-close],button[aria-label="Close"]'); if (x) x.click(); }); });
const view = A => A.ev(() => window._gcAdm && window._gcAdm.state().view);

/* ════ an admin ════ */
console.log('FEATSEARCH — admin');
const A = await H.computer('admin', { build });
ok(await H.signIn(A, 'wjohnson@grayco-cs.com', 15000), 'admin signed in');
await sleep(8000);
await A.ev(() => window._setView('dashboard')); await sleep(1500);

let r = await type(A, 'team roles');
ok(r.groups[0] === 'Features & settings' && r.feats.length && /^Team roles/.test(r.feats[0].label) && r.feats[0].sec === 'pmg' && !/No results for/.test(r.text),
  '"team roles": Features & settings, 👥 Team roles & Senior PM first (no "No results for")', r);
ok(r.feats.some(f => /Owner 1 \/ Owner 2/.test(f.label)) && r.feats.some(f => /Safety Coordinator/.test(f.label)), '… with 👑 Owner 1 / Owner 2 seats and 🦺 Safety Coordinator seat', r.feats);
if (SHOTS) { await A.page().screenshot({ path: path.join(SHOTS, 'featsearch_team_roles.png') }); console.log('    screenshot → ' + path.join(SHOTS, 'featsearch_team_roles.png')); }
await clickHit(A, r.feats[0].label);
let open = await H.waitFor(A, () => { const b = document.querySelector('#gc-adm-hub [data-adm-open="pmg"]'); return b && /Owner 1 \/ Owner 2/.test(b.innerText) && /Safety Coordinator/.test(b.innerText) ? b.innerText.slice(0, 80) : null; }, null, 12000);
ok(open && await view(A) === 'admin', 'picking it opens ⚙ Admin → Admin settings → 👥 Team roles (Owner 1 / Owner 2 and the Safety Coordinator seat are in it)', { open, view: await view(A) });

r = await type(A, 'owner 1');
ok(r.feats.length && /Owner 1 \/ Owner 2/.test(r.feats[0].label), '"owner 1" → 👑 Owner 1 / Owner 2 seats', r.feats);
await clickHit(A, r.feats[0].label);
open = await H.waitFor(A, () => { const f = document.querySelector('.gcfs-flash'); return f && /Owner 1 \/ Owner 2/.test(f.textContent) ? true : null; }, null, 8000);
ok(open, '… opens 👥 Team roles at the 👑 Owner 1 / Owner 2 seats (scrolled to, highlighted)');

await A.ev(() => window._setView('dashboard')); await sleep(1200);
r = await type(A, 'phones');
ok(r.feats.length && /Text alerts to cell phones/.test(r.feats[0].label), '"phones" → 📱 Text alerts to cell phones first', r.feats);
await clickHit(A, r.feats[0].label);
open = await H.waitFor(A, () => !!document.querySelector('#gc-adm-hub [data-adm-open="smsalerts"]'), null, 12000);
ok(open, '… opens that Admin settings section');

await A.ev(() => window._setView('dashboard')); await sleep(1200);
r = await type(A, 'on call');
ok(r.feats.length && /On call/.test(r.feats[0].label) && r.feats[0].kind === 'card', '"on call" → 📟 On call (the Admin card) first', r.feats);
await A.page().keyboard.press('ArrowDown'); await A.page().keyboard.press('Enter');   /* Enter on the highlighted (first) result */
open = await H.waitFor(A, (t) => [...document.querySelectorAll('[role="dialog"]')].some(d => d.getClientRects().length > 0 && (d.getAttribute('aria-label') || '').includes(t)), 'On call', 12000);
ok(open && await view(A) === 'admin', '… Enter on it: ⚙ Admin, the 📟 On call window opens', { view: await view(A) });
await closeDlgs(A); await sleep(400);

for (const [q, want] of [['tv', /TVs/], ['archive', /Year-end archive/], ['permissions', /Team|tabs|access/i], ['templates', /templates?/i]]) {
  r = await type(A, q);
  ok(r.feats.length && want.test(r.feats[0].label), `"${q}" → ${r.feats[0] ? r.feats[0].label : '—'}`, r.feats.slice(0, 4));
}
await A.page().keyboard.press('Escape');

/* the Admin cards */
await A.ev(() => window._setView('admin')); await sleep(3500);
await H.waitFor(A, () => document.querySelectorAll('main .gcfs-card').length >= 4 && document.querySelector('#gc-otv-lobbycard.gcfs-multi'), null, 8000);   /* drawn by the page watcher by itself */
const cards = await A.ev(() => {
  const card = t => { let c = null; document.querySelectorAll('main div > span:first-child > b:first-child').forEach(b => { if (b.textContent.trim() === t) c = b.parentElement.parentElement; }); return c; };
  const info = t => { const c = card(t); if (!c) return null; const cr = c.getBoundingClientRect(), cs = getComputedStyle(c);
    const vis = [...c.querySelectorAll('button,select,input')].filter(x => x.offsetParent !== null && !c.firstElementChild.contains(x));   /* the controls (not an input inside the card's words) */
    const right = vis.length ? Math.max(...vis.map(x => x.getBoundingClientRect().right)) : 0, left = vis.length ? Math.min(...vis.map(x => x.getBoundingClientRect().left)) : 0;
    return { cls: c.className, role: c.getAttribute('role'), tab: c.getAttribute('tabindex'), cursor: cs.cursor, vis: vis.length, w: Math.round(cr.width), cardRight: Math.round(cr.right), cardLeft: Math.round(cr.left), right: Math.round(right), left: Math.round(left), bl: cs.borderLeftColor }; };
  return { oc: info('📟 On call'), fleet: info('🚚 Vehicles & gas'), sched: info('🗓 Schedule templates'), ja: info('⚡ Customer features by job type'), comms: info('💬 E-mail & chat history'),
    tvs: info('📺 TVs'), arch: info('🗄 Year-end archive'), goals: info('🏁 Team goals') };
});
const one = c => c && /gcfs-card/.test(c.cls) && c.role === 'button' && c.tab === '0' && c.cursor === 'pointer' && c.vis === 0;   /* no visible button */
ok(one(cards.oc) && one(cards.fleet) && one(cards.sched) && one(cards.ja) && one(cards.comms), 'one-button cards (On call, Vehicles & gas, Schedule templates, Customer features by job type, E-mail & chat history) are the button: role=button, focusable, pointer, no visible Open', cards);
ok(cards.oc && cards.oc.bl === 'rgb(220, 38, 38)', '… the card keeps its own colored left edge', cards.oc && cards.oc.bl);
const rightSide = c => c && /gcfs-multi/.test(c.cls) && c.vis >= 1 && c.cardRight - c.right < 40 && c.left > c.cardLeft + 150;
ok(rightSide(cards.tvs) && rightSide(cards.arch) && rightSide(cards.goals), 'cards with several controls (📺 TVs, 🗄 Year-end archive, 🏁 Team goals) keep them — on the right side of the card', { tvs: cards.tvs, arch: cards.arch, goals: cards.goals });
if (SHOTS) { await A.ev(() => { const h = document.getElementById('gc-x10-admin'); if (h) h.scrollIntoView({ block: 'start' }); }); await sleep(400); await A.page().screenshot({ path: path.join(SHOTS, 'featsearch_settings.png') }); console.log('    screenshot → ' + path.join(SHOTS, 'featsearch_settings.png')); }

/* a click on the card (on its words) opens it */
const cardSel = t => A.page().locator('main div.gcfs-card', { hasText: t }).first();
await cardSel('On call').locator('span').first().click();
ok(await H.waitFor(A, t => [...document.querySelectorAll('[role="dialog"]')].some(d => d.getClientRects().length > 0 && (d.getAttribute('aria-label') || '').includes(t)), 'On call', 6000), 'a click on the 📟 On call card opens the On call window');
await closeDlgs(A); await sleep(400);
/* Enter on the focused card */
await cardSel('Vehicles').focus(); await A.page().keyboard.press('Enter');
ok(await H.waitFor(A, () => [...document.querySelectorAll('[role="dialog"]')].some(d => d.getClientRects().length > 0 && /Vehicles/.test(d.getAttribute('aria-label') || d.innerText || '')), null, 6000), 'Enter on the focused 🚚 Vehicles & gas card opens it');
await closeDlgs(A); await sleep(400);
await cardSel('On call').focus(); await A.page().keyboard.press(' ');
ok(await H.waitFor(A, t => [...document.querySelectorAll('[role="dialog"]')].some(d => d.getClientRects().length > 0 && (d.getAttribute('aria-label') || '').includes(t)), 'On call', 6000), 'Space on the focused card opens it too');
await closeDlgs(A); await sleep(400);

/* a multi-control card: its controls are their own */
const before = await A.ev(() => ({ dl: document.querySelectorAll('[role="dialog"]').length, fn: 0 }));
const fnBefore = A.fn.length;
await A.page().locator('#gc-auto5-year').click(); await A.page().keyboard.press('Escape'); await sleep(600);
const after = await A.ev(() => ({ dl: document.querySelectorAll('[role="dialog"]').length, st: (document.getElementById('gc-auto5-st') || {}).textContent || '' }));
ok(after.dl === before.dl && !after.st && A.fn.slice(fnBefore).every(f => !/archive|auto5/i.test(f.name)), 'a click on 🗄 Year-end archive\'s year select is the select\'s own (no Download, nothing opens)', { before, after });
const tvsCard = await A.ev(() => { const c = document.getElementById('gc-otv-lobbycard'); return c ? { card: /gcfs-card/.test(c.className), role: c.getAttribute('role') } : null; });
ok(tvsCard && !tvsCard.card && !tvsCard.role, 'the 📺 TVs card is not itself a button (its buttons are)', tvsCard);
await A.page().locator('#gc-otv-lobbycard [data-tvm-adm]').click(); await sleep(800);
const tvAfter = await A.ev(() => ({ oc: [...document.querySelectorAll('[role="dialog"]')].some(d => /On call/.test(d.getAttribute('aria-label') || '')), view: window._gcAdm.state().view }));
ok(!tvAfter.oc && tvAfter.view === 'admin', 'a click on 📺 TVs → 🎵 Music runs that button only (no other card opens, still on ⚙ Admin)', tvAfter);
await A.ev(() => { document.querySelectorAll('body > div').forEach(d => { const cs = getComputedStyle(d); if (cs.position === 'fixed' && d.offsetWidth > innerWidth * 0.5 && d.offsetHeight > innerHeight * 0.5 && d.id !== 'root') { const x = d.querySelector('button'); if (/close|✕|×/i.test(x && x.textContent || '')) x.click(); } }); }); await sleep(300);
await A.page().keyboard.press('Escape'); await sleep(300);

/* an Admin settings row with one Open / Go › is a button too */
await A.ev(() => window._gcAdm.open('team')); await sleep(1500);
const row = await A.ev(() => { const rs = [...document.querySelectorAll('#gc-adm-hub .gc-adm-row')]; const c = rs.filter(r => /gcfs-card/.test(r.className)); return { n: rs.length, cards: c.length, vis: c.filter(r => [...r.querySelectorAll('button')].some(b => b.offsetParent !== null)).length, t: c.map(r => r.innerText.split('\n')[0]).slice(0, 4) }; });
ok(row.cards > 0 && row.vis === 0, 'Admin settings → 👥 Team & sign-in: rows with one Open / Go › are clickable rows (no visible button)', row);
await A.ev(() => window._gcAdm.back());

ok(!A.dialogs.length, 'no alert / confirm / prompt (admin)', A.dialogs);
ok(!A.errs.length, 'no page errors (admin)', A.errs);
await A.close();

/* ════ a PM ════ */
console.log('FEATSEARCH — PM (role Project Manager)');
const P = await H.computer('pm', { build });
ok(await H.signIn(P, 'pm@grayco-cs.com', 15000), 'PM signed in');
await sleep(8000);
ok(!(await P.ev(() => window._gcAdmCanOpen && window._gcAdmCanOpen())), '⚙ Admin does not open for a PM');
const leaks = {};
for (const q of ['team roles', 'on call', 'tv', 'archive', 'phones', 'owner 1', 'safety coordinator', 'schedule templates']) {
  const x = await type(P, q); const bad = x.feats.filter(f => /sec|row|card/.test(f.kind)); if (bad.length) leaks[q] = bad;
}
ok(!Object.keys(leaks).length, 'no ⚙ Admin settings / Admin cards in a PM\'s results (team roles, on call, tv, archive, phones, owner 1, safety coordinator, schedule templates)', leaks);
r = await type(P, 'team roles');
ok(/No results for/.test(r.text) && !r.feats.length, '"team roles" for a PM: nothing he cannot open ("No results for")', r);
r = await type(P, 'schedule');
ok(r.groups[0] === 'Features & settings' && r.feats.some(f => f.kind === 'tab' && f.label === 'Schedule'), 'a PM\'s own menu is found: "schedule" → the Schedule tab', r.feats);
await clickHit(P, 'Schedule');
ok(await H.waitFor(P, () => window._gcAdm && window._gcAdm.state().view === 'schedule', null, 8000), '… which opens');
r = await type(P, 'credit');
ok(r.feats.some(f => f.kind === 'hub' && /Credit Cards/.test(f.label)), 'his 💎 menu items are found too ("credit" → 💳 Credit Cards)', r.feats);
const adminOnlyHub = await P.ev(() => window._gcFeatSearch.find('cash flow').concat(window._gcFeatSearch.find('pay structure templates')).map(x => x.t));
ok(!adminOnlyHub.length, 'admin-only 💎 items (Cash Flow, Pay Structure Templates) are not offered to a PM', adminOnlyHub);
ok(!P.dialogs.length, 'no alert / confirm / prompt (PM)', P.dialogs);
ok(!P.errs.length, 'no page errors (PM)', P.errs);
await P.close();

console.log((fail ? 'FAILED ' : 'FEATSEARCH OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
