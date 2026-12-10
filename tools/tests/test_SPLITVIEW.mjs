// test_SPLITVIEW.mjs <build-dir> — patch SPLITVIEW (owner 12/10: "Let's make a split-screen CRM too, in the diamond, as a tool. If
// someone wanted to see projects and estimates next to each other, etc. Be able to open 2 separate tabs.")
// The offline harness (made-up people, jobs and estimates; nothing leaves this computer; nothing live is written):
//   1. 💎 → ⧉ Split screen (clicked with the mouse): Projects and Estimates side by side in the ONE app (no iframe), a job open on
//      the left and an estimate open on the right; the divider drags; ⇄ Swap; the picks are remembered per person; ✕ Close split.
//   2. an edit made in one pane (✏️ Edit Project → Save in the right pane) shows in the other pane (the Projects list) at once,
//      and goes to the cloud once.
//   3. role gating per pane: a Project Manager's pickers list only their tabs; a tab off their list is refused on either side, and
//      a remembered pick they may not open falls back.
//   4. ↗ Open in new tab (the job header, in the split): a new browser tab opens straight to that job; #tab=estimates&est= opens
//      the estimate.
//   5. two tabs of the CRM: exactly one sync leader; the other tab sends no gc_kv reads or uploads while idle (held, counted); no
//      list is written by both tabs; the person using the other tab makes it the leader (and it catches up once); PHONESAVE /
//      PEOPLEKEEP still hold (a stale people list in the cloud does not take the phone off the page, no tab re-uploads it).
//   6. a phone (390 px): the 💎 item says "Split screen needs a wider screen" and the split does not draw.
//   7. no alert / confirm, no page errors, no navy in the split's own chrome, no model names.
// Usage: node tools/tests/test_SPLITVIEW.mjs <build-dir>   (GC_HARNESS = the offline harness_N.mjs; SHOTS=<dir> → screenshots)
import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const shot = async (pg, name) => { if (SHOTS) { try { await pg.screenshot({ path: path.join(SHOTS, name + '.png') }); console.log('    📸 ' + path.join(SHOTS, name + '.png')); } catch (e) {} } };

console.log('0. the page');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.includes('<script id="gc-patch-splitview">') && T.includes('__GC_PATCH_SPLITVIEW__'), 'the SPLITVIEW block is in index.html');
ok(/L\.enterCtx\(\); \/\* SPLITVIEW \*\//.test(T) && /window\._gcSplitLens\.register\(\{ch:ch,/.test(T) && /e\.jsx\(window\._gcSplitLens\.Root,\{\}\):ch\(\)/.test(T), 'one app: the screen wrapper, the main component and its content go through the lens');
ok(!/<iframe[^>]*gc-sv/i.test(T) && !/gc-sv[^"']*iframe/i.test(T), 'no iframes');
const blk = T.slice(T.indexOf('<script id="gc-patch-splitview">'));
ok(!/\b(alert|confirm|prompt)\s*\(/.test(blk.replace(/\/\*[\s\S]*?\*\//g, '')), 'the block has no alert / confirm / prompt');
ok(!/claude|gpt|sonnet|opus|haiku|gemini/i.test(blk), 'no model names in the block');
ok(!/setInterval/.test(blk), 'the block starts no interval timer');

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const isNavy = `(c => { const m = /rgba?\\((\\d+), (\\d+), (\\d+)/.exec(c || ''); if (!m) return false; const r = +m[1], g = +m[2], b = +m[3]; return b >= 60 && b <= 160 && r < 60 && g < 80 && b - r > 40; })`;
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true, phone: '9015550001' },
    { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
    { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true, phone: '(901) 555-0104', phoneAt: ago(2), updatedAt: ago(2) }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-1001', autoPO: 'A101', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St', type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 18000, createdAt: ago(20), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-1002', autoPO: 'A102', name: 'Demo Kitchen', client: 'Demo Client B', address: '2 Demo St', type: 'Remodel', pm: 'Demo PM', status: 'Active', contract: 42000, createdAt: ago(30), updatedAt: ago(2) }]);
  H.cset('estimates', [
    { id: 'E1', name: 'Demo Roof Estimate', client: 'Demo Client A', pid: 'P1', status: 'draft', priceType: 'margin', priceVal: '30', mats: [], labor: [], updatedAt: ago(1) },
    { id: 'E2', name: 'Demo Kitchen Estimate', client: 'Demo Client B', pid: 'P2', status: 'draft', priceType: 'margin', priceVal: '30', mats: [], labor: [], updatedAt: ago(1) }]);
  H.cset('leads', [{ id: 'L1', name: 'Demo Lead', phone: '9015550101', stage: 'New Lead', status: 'new', pm: 'Demo PM', source: 'Website', createdAt: ago(1), updatedAt: ago(1) }]);
}
async function boot(who, acct, opt){
  opt = opt || {};
  const A = await H.computer(who, { build, viewport: opt.viewport || (opt.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }), mobile: !!opt.mobile });
  if (opt.access) await A.ctx.route(u => /\/rest\/v1\/rpc\/gc_my_access/.test(String(u.href || u)), r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(Object.assign({ sec2: true, admin: false, payroll: false, office: false }, opt.access)) }));
  A.acceptConfirm = false;
  ok(await H.signIn(A, mail(acct), 25000), who + ': signed in');
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 2 && window._gcSplit && window._gcSplitLens.reg && window._gcToggleHub && (window._gcEstimatesState || []).length >= 2), null, 90000);
  await sleep(6000);
  await A.ev(() => { try { window._gcRA && window._gcRA.hide && window._gcRA.hide(); } catch (e) {} try { window._setView('dashboard'); } catch (e) {} });
  await sleep(800);
  await clearCards(A);
  return A;
}
async function openHub(A){
  await A.ev(() => { if (window._gcCloseHub) window._gcCloseHub(); });
  const vis = await A.ev(() => { const b = document.getElementById('gc-hub-btn'); return !!(b && b.getClientRects().length && getComputedStyle(b).display !== 'none' && getComputedStyle(b).visibility !== 'hidden'); });
  if (vis) await A.page().locator('#gc-hub-btn').click({ timeout: 4000 }).catch(() => A.ev(() => document.getElementById('gc-hub-btn').click()));
  else await A.page().locator('#gc-topbar [data-tb="hub"]').first().click({ timeout: 4000 }).catch(() => A.ev(() => window._gcToggleHub && window._gcToggleHub()));
  await sleep(900);
  return A.ev(() => { const p = [...document.querySelectorAll('.gc-hub-panel')].filter(x => x.getClientRects().length).pop(); if (!p) return null;
    const it = id => { const e = p.querySelector('#' + id); return e ? { text: e.textContent.replace(/\s+/g, ' ').trim(), off: e.getAttribute('aria-disabled') === 'true', vis: !!e.getClientRects().length } : null; };
    return { split: it('gc-sv-hub-split'), newtab: it('gc-sv-hub-newtab') }; });
}
const st = A => A.ev(() => window._gcSplit.state());
/* the app's own notice cards (a price change, a tip) sit over the page bottom-right; out of the way of the mouse */
const clearCards = A => A.ev(() => { if (!document.getElementById('t-sv-nocards')) { const x = document.createElement('style'); x.id = 't-sv-nocards'; x.textContent = '#gcn-card{display:none!important}'; document.head.appendChild(x); } });
const paneText = (A, p) => A.ev(p => { const e = document.querySelector('[data-gc-sv-pane="' + p + '"]'); return e ? e.innerText : ''; }, p);
const errsOf = A => A.errs.filter(e => !/favicon|ERR_|net::|Failed to load resource|ResizeObserver/i.test(String(e)));

/* ═══ 1–2, 4–5: the admin on a desk ═══ */
world();
console.log('1. 💎 → ⧉ Split screen (admin, desk)');
const A = await boot('admin', 'u-wesley');
const pg = A.page();
let hub = await openHub(A);
ok(hub && hub.split && /Split screen/.test(hub.split.text) && !hub.split.off && hub.split.vis, 'the 💎 menu has ⧉ Split screen', hub);
ok(hub && hub.newtab && /Open in new tab/.test(hub.newtab.text), 'the 💎 menu has ↗ Open in new tab', hub);
if (SHOTS) { await pg.locator('.gc-hub-panel #gc-sv-hub-split').last().scrollIntoViewIfNeeded().catch(() => {}); await shot(pg, 'splitview_diamond_menu'); }
await pg.locator('.gc-hub-panel #gc-sv-hub-split').last().click({ timeout: 5000 }).catch(e => console.log('   click: ' + e.message.slice(0, 120)));
await sleep(1500);
let s1 = await st(A);
const panes = await A.ev(() => { const a = document.querySelector('[data-gc-sv-pane="A"]'), b = document.querySelector('[data-gc-sv-pane="B"]'); if (!a || !b) return null; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  return { a: [ra.left, ra.width], b: [rb.left, rb.width], top: ra.top === rb.top, frames: document.querySelectorAll('iframe[data-gc-sv], .gc-sv-b iframe').length, menu: [...document.querySelectorAll('.gc-hub-panel')].some(x => x.getClientRects().length) }; });
ok(s1.live && panes && panes.b[0] > panes.a[0] + panes.a[1] - 2 && panes.a[1] > 300 && panes.b[1] > 300 && panes.top && !panes.menu, 'the split opens: two panes side by side, the menu closed', { s1, panes });
ok(panes && panes.frames === 0, 'no iframes — both panes are the one app');
/* Projects on the left with a job, Estimates on the right with an estimate — picked with the pickers */
await pg.locator('[data-gc-sv-tab="A"]').selectOption('projects'); await sleep(700);
await pg.locator('[data-gc-sv-item="A"]').selectOption('P1'); await sleep(700);
await pg.locator('[data-gc-sv-tab="B"]').selectOption('estimates'); await sleep(700);
await pg.locator('[data-gc-sv-item="B"]').selectOption('E1'); await sleep(1500);
s1 = await st(A);
const tA = await paneText(A, 'A'), tB = await paneText(A, 'B');
ok(s1.a.v === 'projects' && s1.a.item && s1.a.item.id === 'P1' && /Demo Roof Job/.test(tA) && /Edit Project/.test(tA), 'left: Projects → the job Demo Roof Job', { a: s1.a, t: tA.slice(0, 160) });
ok(s1.b.v === 'estimates' && s1.b.item && s1.b.item.id === 'E1' && /Demo Roof Estimate/.test(tB) && /Back/.test(tB) && !/Edit Project/.test(tB), 'right: Estimates → the estimate Demo Roof Estimate (its own open item)', { b: s1.b, t: tB.slice(0, 160) });
ok(await A.ev(() => window._gcSplitLens.cur === 'main' && window._gcSplitLens.main.P === 'projects' && localStorage.getItem('grayco_view') === 'projects'), 'outside the right pane the app sees its own (left) state');
await shot(pg, 'splitview_projects_estimates');
ok(await A.ev(() => { const b = document.querySelector('[data-gc-sv-pane="B"] [data-gc-sv-newtab="est"]'); return !!b && /Open in new tab/.test(b.textContent); }), 'the estimate header (right pane) has ↗ Open in new tab');
/* the right pane's own ← Back closes ITS estimate, not the left's job */
await pg.locator('[data-gc-sv-pane="B"] button:has-text("← Back")').first().click({ timeout: 4000 }).catch(e => console.log('   back: ' + e.message.slice(0, 100)));
await sleep(1000);
s1 = await st(A);
ok(!s1.b.item && s1.a.item && s1.a.item.id === 'P1', 'a tap in the right pane (← Back) acts on the right pane only', s1);
/* the divider drags */
const dv = await pg.locator('[data-gc-sv-divider]').boundingBox();
if (dv) { await pg.mouse.move(dv.x + dv.width / 2, dv.y + dv.height / 2); await pg.mouse.down(); await pg.mouse.move(dv.x - 200, dv.y + dv.height / 2, { steps: 8 }); await pg.mouse.up(); }
await sleep(600);
s1 = await st(A);
ok(s1.ratio < 0.45 && s1.ratio >= 0.2, 'the divider drags (left side narrower)', s1.ratio);
/* the last two picks are remembered */
await pg.locator('[data-gc-sv-item="B"]').selectOption('E2'); await sleep(1000);
s1 = await st(A);
const pr = s1.prefs;
ok(pr && pr.a && pr.a.v === 'projects' && pr.a.id === 'P1' && pr.b && pr.b.v === 'estimates' && pr.b.id === 'E2' && Math.abs(pr.r - s1.ratio) < 0.01, 'the last two picks are remembered for this person', pr);
/* ⇄ Swap (the left side opens an estimate the app's own way: the Estimates builder tab, where the main screen edits estimates) */
await pg.locator('[data-gc-sv-swap]').click(); await sleep(1500);
s1 = await st(A);
const swA = await A.ev(() => ({ txt: (document.querySelector('[data-gc-sv-pane="A"]') || {}).innerText || '', ov: !!document.querySelector('[data-gc-sv-pane="A"] #gc-rp-estb-mount, [data-gc-sv-pane="A"] #gc-est-overlay') }));
ok(/^est/.test(s1.a.v) && s1.b.v === 'projects' && s1.b.item && s1.b.item.id === 'P1' && (/Demo Kitchen Estimate/.test(swA.txt) || swA.ov), '⇄ Swap trades the two sides (left: the estimate, right: the job)', { s1, ov: swA.ov, t: swA.txt.slice(0, 120) });
await pg.locator('[data-gc-sv-swap]').click(); await sleep(1500);
s1 = await st(A);
ok(s1.a.v === 'projects' && s1.a.item && s1.a.item.id === 'P1' && /^est/.test(s1.b.v), '⇄ Swap again: the job is back on the left', s1);
ok(await A.ev(() => Object.keys(localStorage).some(k => k === 'gc_splitview_v1:' + window.__GC_AUTH__.email().toLowerCase())), '… under their own e-mail');

console.log('2. an edit in one pane shows in the other');
await pg.locator('[data-gc-sv-tab="A"]').selectOption('projects'); await sleep(900);   /* left: the Projects list */
await pg.locator('[data-gc-sv-item="B"]').selectOption('E2').catch(() => {});
await pg.locator('[data-gc-sv-tab="B"]').selectOption('projects'); await sleep(700);
await pg.locator('[data-gc-sv-item="B"]').selectOption('P2'); await sleep(1500);
s1 = await st(A);
ok(s1.a.v === 'projects' && !s1.a.item && s1.b.v === 'projects' && s1.b.item && s1.b.item.id === 'P2', 'left: the Projects list; right: the job Demo Kitchen', s1);
ok(/Demo Kitchen/.test(await paneText(A, 'A')), '(the list on the left shows Demo Kitchen)');
const w0 = H.writes.length;
await pg.locator('[data-gc-sv-pane="B"] button:has-text("Edit Project")').first().click({ timeout: 5000 }).catch(e => console.log('   edit: ' + e.message.slice(0, 120)));
await sleep(1200);
const nameBox = await A.ev(() => { const b = document.querySelector('[data-gc-sv-pane="B"]'); const i = [...b.querySelectorAll('input')].find(x => x.value === 'Demo Kitchen' && x.getClientRects().length); if (!i) return false; i.setAttribute('data-t-name', '1'); return true; });
ok(nameBox, 'right pane: ✏️ Edit Project shows the Name box (in the right pane)');
if (nameBox) {
  await pg.locator('[data-t-name]').fill('Demo Kitchen Remodel');
  await clearCards(A); await pg.locator('[data-gc-sv-pane="B"] button').filter({ hasText: /^\W*Save( changes| project)?\s*$/i }).first().click({ timeout: 20000 }).catch(async e => console.log('   save: ' + e.message.slice(0, 120) + ' | buttons: ' + JSON.stringify(await A.ev(() => [...document.querySelectorAll('[data-gc-sv-pane="B"] button')].map(x => x.textContent.trim().slice(0, 24)).slice(0, 40)))));
}
const seen = await H.waitFor(A, () => /Demo Kitchen Remodel/.test((document.querySelector('[data-gc-sv-pane="A"]') || {}).innerText || ''), null, 8000);
ok(!!seen, 'the left pane (Projects list) shows the new name at once');
s1 = await st(A);
ok(s1.a.v === 'projects' && !s1.a.item && s1.b.item && s1.b.item.id === 'P2', 'the save (which finishes after the network) stayed in the right pane: the left is still the list', s1);
ok(await A.ev(() => ((window._crm.projects || []).find(p => p.id === 'P2') || {}).name === 'Demo Kitchen Remodel' && window._gcSplit.state().b.item.id === 'P2'), 'the one copy of the jobs has it; the right pane is still on the job');
const up = await (async () => { for (let i = 0; i < 30; i++) { const p = (H.cget('projects') || []).find(x => x.id === 'P2'); if (p && p.name === 'Demo Kitchen Remodel') return true; await sleep(1000); } return false; })();
ok(up, 'and it reaches the cloud');
const pw = H.writes.slice(w0).filter(w => w.key === 'projects' && JSON.stringify(w.value || '').includes('Demo Kitchen Remodel'));
/* the unpatched r205 build, the same save on the normal screen: 2 jobs uploads, both new content. Split: no more new-content uploads than
   that (one sync, not one per pane); an identical re-send now and then is the app's own retry, seen once in several runs */
ok(pw.length >= 1 && pw.filter(w => !w.same).length <= 2, 'the jobs list went up with the change, no more often than on one screen (one sync, not one per pane)', pw.map(w => [w.same, w.len]));

console.log('4. ↗ Open in new tab');
await pg.locator('[data-gc-sv-item="B"]').selectOption('P1'); await sleep(1200);
const hdr = await A.ev(() => { const b = document.querySelector('[data-gc-sv-pane="B"] [data-gc-sv-newtab="job"]'); return !!b && /Open in new tab/.test(b.textContent); });
ok(hdr, 'the job header has ↗ Open in new tab');
const [B2] = await Promise.all([A.ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), pg.locator('[data-gc-sv-pane="B"] [data-gc-sv-newtab="job"]').first().click().catch(() => {})]);
ok(!!B2, 'a new browser tab opened');
const last = await A.ev(() => window.__gcSvLastUrl || '');
ok(/#tab=projects&job=P1$/.test(last), 'its address: #tab=projects&job=P1', last);
let B2errs = [];
if (B2) {
  B2.on('pageerror', e => B2errs.push(String(e && e.message || e).slice(0, 200)));
  B2.on('dialog', d => { B2errs.push('dialog ' + d.type()); d.dismiss().catch(() => {}); });
  await B2.waitForLoadState('domcontentloaded', { timeout: 120000 }).catch(() => {});
  const got = await (async () => { for (let i = 0; i < 120; i++) { const r = await B2.evaluate(() => { try { const m = window._gcSplitLens && window._gcSplitLens.main; return m && m.P === 'projects' && m.be && m.be.id === 'P1' && /Demo Roof Job/.test((document.querySelector('main') || document.body).innerText) ? { v: m.P, id: m.be.id } : null; } catch (e) { return null; } }).catch(() => null); if (r) return r; await sleep(500); } return null; })();
  ok(!!got, 'the new tab opens straight to the job (Projects → Demo Roof Job)', got);
  ok(await B2.evaluate(() => !/[#&]job=/.test(location.hash)).catch(() => false), 'the link is cleared once used');
}
/* the 💎 item: this screen (left: the Projects list) in a new tab */
hub = await openHub(A);
const [B3] = await Promise.all([A.ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), pg.locator('.gc-hub-panel #gc-sv-hub-newtab').last().click().catch(() => {})]);
ok(!!B3 && /#tab=projects$/.test(await A.ev(() => window.__gcSvLastUrl || '')), '💎 → ↗ Open in new tab opens this screen (#tab=projects)', await A.ev(() => window.__gcSvLastUrl || ''));
if (B3) await B3.close().catch(() => {});
/* an estimate link */
const B4 = await A.ctx.newPage();
await B4.goto('http://app.local/#tab=estimates&est=E1', { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
/* the app opens an estimate in its Estimates builder (patch EST3 sends the old editor there) — either screen counts, on E1 */
const gotE = await (async () => { for (let i = 0; i < 260; i++) { const r = await B4.evaluate(() => { try {
  const m = window._gcSplitLens && window._gcSplitLens.main, x = window._gcEST3 && window._gcEST3.status();
  const old = m && m.P === 'estimates' && m.ee === 'edit' && m.be && m.be.id === 'E1';
  const eb = x && x.view === 'estbuilder' && x.mode === 'edit' && x.session && x.session.id === 'E1';
  return (old || eb) && /Demo Roof Estimate/.test(document.body.innerText) && !location.hash ? (eb ? 'builder' : 'editor') : null; } catch (e) { return null; } }).catch(() => null); if (r) return r; await sleep(500); } return null; })();
ok(!!gotE, '#tab=estimates&est=E1 opens straight to that estimate (' + gotE + ')');
let ebBtn = false; for (let i = 0; i < 20 && !ebBtn; i++) { ebBtn = await B4.evaluate(() => { const b = document.querySelector('[data-gc-sv-newtab="est"]'); return !!b && /Open in new tab/.test(b.textContent) && (b.getAttribute('data-id') || 'E1') === 'E1'; }).catch(() => false); if (!ebBtn) await sleep(500); }
ok(ebBtn, 'that estimate\'s header has ↗ Open in new tab');
await B4.bringToFront().catch(() => {}); await sleep(1500);
let B5 = null;
for (let i = 0; i < 3 && !B5; i++) [B5] = await Promise.all([A.ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), B4.locator('[data-gc-sv-newtab="est"]').first().click({ timeout: 10000 }).catch(e => console.log('   est ↗: ' + e.message.slice(0, 120)))]);
ok(!!B5 && /#tab=estimates&est=E1$/.test(await B4.evaluate(() => window.__gcSvLastUrl || '').catch(() => '')), 'and it opens #tab=estimates&est=E1', await B4.evaluate(() => window.__gcSvLastUrl || '').catch(() => ''));
if (B5) await B5.close().catch(() => {});
await B4.close().catch(() => {});

console.log('5. two tabs, one sync');
/* the first tab and the job tab (B2) — the person last used the first tab */
const tabs2 = [pg, B2].filter(Boolean);
const tsOf = p => p.evaluate(() => window._gcTabSync && window._gcTabSync.state()).catch(() => null);
await pg.bringToFront().catch(() => {}); await pg.mouse.click(720, 12).catch(() => {}); await sleep(800);
let sA = await tsOf(pg), sB = await tsOf(B2);
ok(sA && sB && sA.live && sA.leaderId === sB.leaderId && sA.leader !== sB.leader, 'exactly one sync leader between the two tabs', { sA, sB });
ok(sA && sA.leader && sA.leaderId === sA.id, 'the tab the person used is the leader');
/* count what each tab sends to the cloud while both sit idle */
const NET = { A: { r: 0, w: [] }, B: { r: 0, w: [] } };
const watch = (p, k) => p.on('request', rq => { const u = rq.url(); if (!/\/rest\/v1\/gc_kv/.test(u)) return; if (rq.method() === 'GET' || rq.method() === 'HEAD') { NET[k].r++; if (/leads/.test(decodeURIComponent(u))) NET[k].leads = (NET[k].leads || 0) + 1; (NET[k].u = NET[k].u || []).push(u.replace(/^.*gc_kv/, '').slice(0, 90) + ' @' + (p.__svT0 ? Date.now() - p.__svT0 : 0)); } else { let ks = []; try { ks = [].concat(JSON.parse(rq.postData() || 'null')).map(x => x && x.key); } catch (e) {} NET[k].w.push(...ks); } });
pg.__svT0 = B2.__svT0 = Date.now(); watch(pg, 'A'); watch(B2, 'B');
const hB0 = (await tsOf(B2)).held;
/* a change from another computer lands in the cloud meanwhile (the leader pulls it; only the leader) */
H.cset('leads', (H.cget('leads') || []).concat([{ id: 'L2', name: 'Demo Lead Two', stage: 'New Lead', status: 'new', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]));
await sleep(40000);
const hB1 = (await tsOf(B2)).held;
ok(NET.A.r > 0, 'the leader tab keeps syncing (gc_kv reads: ' + NET.A.r + ')');
/* older layers that keep their own copy of fetch (below this gate: the deletion list gc_tombstones, a read before an upload) may still read one list */
const preW = (NET.B.u || []).filter(x => /^\?key=eq\.[^&]+&select=value(&| |$)/.test(x));
console.log('    other tab, reads that went out: ' + JSON.stringify(NET.B.u || []).slice(0, 600) + '\n    first tab: ' + JSON.stringify(await tsOf(pg)) + '\n    other tab: ' + JSON.stringify(await tsOf(B2)) + '\n    now ' + new Date().toISOString().slice(11, 19));
ok(NET.B.r - preW.length === 0 && preW.length <= 6 && (hB1.reads - hB0.reads) > 0, 'the other tab sends no background gc_kv reads (held instead: ' + (hB1.reads - hB0.reads) + '; single-list reads by older layers below the gate: ' + preW.length + ')', { net: NET.B.r, held: hB1, urls: NET.B.u, state: await tsOf(B2) });
/* (the app's cloud health check writes a scratch _probe_ key; it is let through so the other tab does not think the cloud is down) */
ok(NET.B.w.filter(k => !/^_probe/.test(String(k))).length === 0, 'the other tab sends no background uploads (data lists)', NET.B.w);
const both = NET.A.w.filter(k => NET.B.w.indexOf(k) >= 0);
ok(!both.length, 'no list is written by both tabs', both);
/* the app pulls changed lists on a realtime nudge or a tab change (the sync governor; no realtime offline): run that pull in each tab */
const hP0 = (await tsOf(B2)).held.reads;
await B2.evaluate(() => { try { return Promise.resolve(window._gcPullChanged && window._gcPullChanged()).catch(() => {}); } catch (e) {} }).catch(() => {});
await sleep(3000);
const hP1 = (await tsOf(B2)).held.reads;
ok(hP1 > hP0 && !(await B2.evaluate(() => (window.__gcLeadsLive || window._crm.leads || []).some(l => l && l.id === 'L2')).catch(() => true)), 'the other tab\'s own pull is held too (held: ' + (hP1 - hP0) + '), so it does not have the new lead yet');
/* the leader's own pull goes to the cloud (not held) and reads the lead list. (Whether a pulled lead shows at once is the app's own
   rule: on the unpatched r205 build with two tabs open the new lead does not show in the first tab either — not tested here.) */
const rA0 = NET.A.r, lA0 = NET.A.leads || 0;
await pg.bringToFront().catch(() => {}); await pg.mouse.click(720, 12).catch(() => {});
await pg.evaluate(() => { try { return Promise.resolve(window._gcPullNow && window._gcPullNow(true)).catch(() => {}); } catch (e) {} }).catch(() => {});
await sleep(8000);
ok(NET.A.r > rA0 && (NET.A.leads || 0) > lA0 && (await tsOf(pg)).held.reads === 0, 'the leader\'s pull goes to the cloud and reads the lead list (' + ((NET.A.leads || 0) - lA0) + ' lead reads, none held)');
/* PHONESAVE / PEOPLEKEEP: a stale people list (no phone, newer stamp) in the cloud — no tab re-uploads it, the page keeps the number */
const stale = (H.cget('users') || []).map(u => Object.assign({}, u, { phone: u.email === mail('u-pm') ? '' : u.phone, phoneAt: undefined, updatedAt: new Date().toISOString() }));
H.cset('users', stale);
await pg.evaluate(() => window._gcPullNow && window._gcPullNow(true)).catch(() => {}); await sleep(6000);
const keep = await pg.evaluate(e => { const l = (window._crm.users || []).filter(u => u && String(u.email).toLowerCase() === e); return l.some(u => String(u.phone || '').replace(/\D/g, '').length === 10); }, mail('u-pm')).catch(() => null);
ok(keep === true, 'PHONESAVE / PEOPLEKEEP hold: the stale cloud copy does not take the phone off the page');
const mg = await B2.evaluate(() => { const L = [{ id: 'u4', email: 'x@grayco-cs.com', phone: '(901) 555-0104', phoneAt: '2026-12-09T10:00:00.000Z', updatedAt: '2026-12-09T10:00:00.000Z' }];
  const s = [{ id: 'u4', email: 'x@grayco-cs.com', phone: '', updatedAt: '2026-12-09T11:00:00.000Z' }]; return window._gcUnionMerge('users', L, s)[0].phone; }).catch(() => null);
ok(mg === '(901) 555-0104', 'the other tab\'s merge rule keeps the number too', mg);
ok(!NET.B.w.includes('users'), 'the other tab never uploaded its (older) people list', NET.B.w);
/* the person turns to the other tab: it becomes the leader and catches up once */
const cu0 = (await tsOf(B2)).catchups;
await B2.bringToFront().catch(() => {}); await B2.mouse.click(720, 12).catch(() => {}); await sleep(3000);
sA = await tsOf(pg); sB = await tsOf(B2);
ok(sB.leader && !sA.leader && sA.leaderId === sB.id, 'using the other tab makes it the leader (the first tab stands down)', { sA, sB });
ok(sB.catchups === cu0 + 1, 'it catches up once (one pull, no timer)', sB);
const nB = NET.B.r; await sleep(15000);
ok(NET.B.r > nB, 'the new leader syncs', NET.B.r - nB);
ok(!B2errs.length, 'the second tab: no page errors, no dialogs', B2errs);
await B2.close().catch(() => {});
await sleep(600);
sA = await tsOf(pg);
ok(sA && sA.leader, 'the leader tab closed: the first tab leads again', sA);

console.log('1b. ✕ Close split');
await pg.bringToFront().catch(() => {});
const navy = await A.ev(`(() => { const r = document.getElementById('gc-sv-root'); if (!r) return -1; const els = [r, ...r.querySelectorAll('.gc-sv-top, .gc-sv-top *, .gc-sv-bar, .gc-sv-bar *, .gc-sv-div')]; return els.map(e => getComputedStyle(e)).filter(st => ${isNavy}(st.backgroundColor) || ${isNavy}(st.color) || ${isNavy}(st.borderTopColor)).length; })()`);
ok(navy === 0, 'no navy in the split\'s own bars and buttons', navy);
await pg.locator('[data-gc-sv-close]').click(); await sleep(1000);
s1 = await st(A);
ok(!s1.live && !(await A.ev(() => !!document.querySelector('#gc-sv-root.on, [data-gc-sv-pane="B"]'))) && s1.a.v === 'projects', '✕ Close split: back to one screen (the left side\'s)', s1);
hub = await openHub(A);
ok(hub && hub.split && /^⧉ ?Split screen$/.test(hub.split.text), 'the 💎 says ⧉ Split screen again', hub);
await A.ev(() => window._gcCloseHub && window._gcCloseHub());
ok(!A.dialogs.length, 'admin: no alert / confirm', A.dialogs);
ok(!errsOf(A).length, 'admin: no page errors', errsOf(A));
await A.close();

/* ═══ 3: role gating per pane (Project Manager) ═══ */
console.log('3. role gating per pane (Project Manager)');
world();
const P = await boot('pm', 'u-pm');
const ppg = P.page();
const pmFor = await P.ev(() => ['taxcenter', 'payroll', 'pnl', 'admin', 'cctrans', 'invoices', 'payments', 'reports', 'officemanager'].filter(v => !window._gcViewAllowed(v)));
ok(pmFor.length > 0, '(the PM has tabs they may not open: ' + pmFor.join(', ') + ')');
const bad = pmFor[0];
/* a remembered pick they may not open (e.g. from before a role change) */
await P.ev(b => { localStorage.setItem('gc_splitview_v1:' + window.__GC_AUTH__.email().toLowerCase(), JSON.stringify({ a: { v: 'projects' }, b: { v: b }, r: 0.5 })); }, bad);
hub = await openHub(P);
ok(hub && hub.split && !hub.split.off, 'the PM has ⧉ Split screen too');
await ppg.locator('.gc-hub-panel #gc-sv-hub-split').last().click({ timeout: 5000 }).catch(() => {});
await sleep(1500);
let ps = await P.ev(() => window._gcSplit.state());
ok(ps.live && ps.b.v && ps.b.v !== bad && await P.ev(v => window._gcViewAllowed(v), ps.b.v), 'a remembered tab they may not open falls back to one they may (' + ps.b.v + ')', ps);
const opts = await P.ev(() => ['A', 'B'].map(p => [...document.querySelectorAll('[data-gc-sv-tab="' + p + '"] option')].filter(o => !o.disabled).map(o => o.value)));
const notAllowed = await P.ev(o => o.map(l => l.filter(v => !window._gcViewAllowed(v))), opts);
ok(opts[0].length > 3 && opts[1].length === opts[0].length && !notAllowed[0].length && !notAllowed[1].length && opts[0].indexOf(bad) < 0, 'both pickers list only the PM\'s own tabs', { n: opts.map(l => l.length), notAllowed });
await P.ev(b => window._gcSplit.pick('B', b), bad); await sleep(800);
ps = await P.ev(() => window._gcSplit.state());
ok(ps.b.v !== bad, 'right pane: a tab off their list is refused', ps.b);
await P.ev(b => window._gcSplit.pick('A', b), bad); await sleep(1200);
ps = await P.ev(() => window._gcSplit.state());
ok(ps.a.v !== bad, 'left pane: refused too', ps.a);
await P.ev(b => window._gcSplitLens.B && window._gcSplitLens.B.D(b), bad); await sleep(800);
ps = await P.ev(() => window._gcSplit.state());
ok(ps.b.v !== bad, 'a screen in the right pane asking for it (its own setView) is refused as well', ps.b);
await shot(ppg, 'splitview_pm');
ok(!P.dialogs.length, 'PM: no alert / confirm', P.dialogs);
ok(!errsOf(P).length, 'PM: no page errors', errsOf(P));
await P.close();

/* ═══ 6: a phone ═══ */
console.log('6. a phone (390 px)');
world();
const M = await boot('phone', 'u-wesley', { mobile: true });
ok(await M.ev(() => window.innerWidth) < 500, 'the phone page is phone-wide (' + await M.ev(() => window.innerWidth) + ' px)');
const mh = await openHub(M);
ok(mh && mh.split && /needs a wider screen/.test(mh.split.text) && mh.split.off, 'the 💎 says "Split screen needs a wider screen" (not tappable)', mh);
if (mh && mh.split) { await M.ev(() => { const e = document.querySelector('.gc-hub-panel #gc-sv-hub-split'); if (e) e.scrollIntoView({ block: 'center' }); }); await sleep(400); await shot(M.page(), 'splitview_phone_menu'); }
await M.ev(() => { const e = document.querySelector('.gc-hub-panel #gc-sv-hub-split'); if (e) e.click(); });
await sleep(800);
ok(!(await M.ev(() => window._gcSplit.open())) && !(await M.ev(() => !!document.querySelector('#gc-sv-root.on'))) && !(await M.ev(() => window._gcSplit.isOn())), 'and the split does not draw on a phone');
ok(!M.dialogs.length && !errsOf(M).length, 'phone: no dialogs, no page errors', { d: M.dialogs, e: errsOf(M) });
await M.close();

console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
