// test_ASKAI.mjs [build-dir] — patch ASKAI (owner 12/18): "✨ Ask AI" — a small uniform button that LINKS to the company's own ChatGPT / Claude
//   accounts, plus "📋 Copy this job for AI" (a compact, role-scoped summary put on the clipboard; nothing is sent anywhere by the CRM).
//   Owner: "Make ChatGPT in the CRM too, it does good design work." → "The ask ai button can be our Claude account link or a link to our chat gpt account".
// Offline: the harness (tools/tests/lib/wN/harness_N.mjs) — made-up people, jobs and leads only; no real site is opened.
//   NODE:    askai-core.js — the default settings (both links, all staff), only https links, the role keys, who sees the button, the summary
//            (notes / schedule / open items / change orders; no prices for a role that can't see money; never phone, e-mail, tax or bank numbers).
//   BROWSER: desktop admin: the button in the top bar → the menu with the two links (target=_blank, rel=noopener); ⚙ Admin settings → ✨ Ask AI:
//            hide Claude, take the Field role off → saved; a PM on a job: "📋 Copy this job for AI" → "Copied — paste it into the chat", the text has
//            the notes and no prices; the lead copy; a Field (super) person: no button; a phone at 390 px: ☰ More → ✨ Ask AI → the sheet fits.
//            No alert / confirm / prompt anywhere. Screenshots (scratch only).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const build = path.resolve(process.argv[2] || ROOT);
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/askai';
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } }
function done(){ console.log('\nASKAI: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }

/* made-up record (a phone, an e-mail, a tax id and a bank number are planted in the notes: none may come out) */
const NOTES = 'Remove old cabinets; owner wants white shaker doors and a quartz top. Budget $45,000. Call 901-555-0144 or pat.demo@example.com. EIN 12-3456789, acct 000123456789.';
const JOB = { id: 'PAI1', name: 'Demo Kitchen Remodel', autoPO: 'K101', client: 'Demo Pat Owner', clientPhone: '901-555-0144', clientEmail: 'pat.demo@example.com', address: '12 Demo Lane, Memphis, TN 38117', pm: 'Demo PM', status: 'active', stage: 'In progress', type: 'Residential', jobType: 'Kitchen remodel', notes: NOTES, scope: 'Full kitchen: cabinets, counters, backsplash, LVP floor.', contract: 45000, contractAmount: 45000, taxId: '98-7654321' };
const SCHED = [{ id: 'SAI1', pid: 'PAI1', date: '2026-12-22', title: 'Cabinet demo', type: 'work', assignee: 'Demo PM' }, { id: 'SAI2', pid: 'OTHER', date: '2026-12-23', title: 'Someone else job', type: 'work' }];
const COS = [{ id: 'COAI1', pid: 'PAI1', desc: 'Add pantry cabinet', amt: 2150, amount: 2150, status: 'approved' }];
const PUNCH = [{ id: 'PLAI1', pid: 'PAI1', item: 'Pick backsplash tile', status: 'open' }, { id: 'PLAI2', pid: 'PAI1', item: 'Old closed item', status: 'done', done: true }];   /* the punch list's own fields (item / status) */
const LEAD = { id: 'LAI1', name: 'Demo Lead Person', address: '5 Lead St, Memphis, TN', status: 'New', stage: 'New Lead', jobType: 'Bathroom remodel', notes: 'Wants a walk-in shower, quoted $9,800 elsewhere. Text 901-555-0199.', phone: '901-555-0199', email: 'lead.demo@example.com', createdAt: '2026-12-15T15:00:00Z' };

console.log('— NODE: askai-core.js —');
let C = null;
try { C = require(path.join(build, 'askai-core.js')); } catch (e) { ok(false, 'askai-core.js exists and loads', String(e && e.message).slice(0, 160)); }
if (C) {
  const d = C.normCfg(null);
  ok(d.links.chatgpt.on === true && d.links.claude.on === true && d.links.chatgpt.url === 'https://chatgpt.com' && d.links.claude.url === 'https://claude.ai' && d.roles === 'all', 'default: both links (chatgpt.com, claude.ai), all staff', d);
  const bad = C.normCfg({ links: { chatgpt: { on: true, url: 'javascript:alert(1)' }, claude: { on: true, url: 'https://claude.ai/project/team-demo' } } });
  ok(bad.links.chatgpt.url === 'https://chatgpt.com' && bad.links.claude.url === 'https://claude.ai/project/team-demo', 'only https links are kept (a team workspace link is fine)', bad.links);
  ok(C.roleKey({}) === '' && !C.canSee(C.normCfg(null), '') && C.roleKey({ role: 'Project Manager' }) === 'pm' && C.roleKey({ role: 'Assistant Project Manager' }) === 'apm' && C.roleKey({ role: 'Superintendent' }) === 'field' && C.roleKey({ role: 'Office Manager' }) === 'office' && C.roleKey({ role: 'Estimator' }) === 'estimator' && C.roleKey({ role: 'Project Manager' }, true) === 'admin',
    'role keys by role words (admin from the sign-in, never a name)', ['Project Manager', 'Superintendent'].map(r => C.roleKey({ role: r })));
  const cfg = C.normCfg({ roles: ['admin', 'office', 'pm'] });
  ok(C.canSee(cfg, 'pm') && !C.canSee(cfg, 'field') && C.canSee(C.normCfg(null), 'crew') && C.canSee(cfg, 'admin'), 'who sees the button follows the roles setting (admins always)', cfg.roles);
  const t0 = C.summary({ kind: 'job', rec: JOB, schedule: SCHED, cos: COS, punch: PUNCH, money: false });
  ok(/Remove old cabinets/.test(t0) && /Full kitchen/.test(t0) && /Cabinet demo/.test(t0) && /Add pantry cabinet/.test(t0) && /Pick backsplash tile/.test(t0) && /Kitchen remodel/.test(t0) && /Memphis/.test(t0), 'the job summary: notes, scope, schedule, open items, change orders, type, area', t0);
  ok(!/\$|45,?000|2,?150/.test(t0), 'no money for a role that cannot see prices (no $, no contract, no CO amount)', t0);
  ok(!/901-555|example\.com|12-3456789|98-7654321|000123456789/.test(t0) && !/Someone else job|Old closed item/.test(t0), 'never a phone, e-mail, tax id or bank number; nothing from another job; closed items left out', t0);
  const t1 = C.summary({ kind: 'job', rec: JOB, schedule: SCHED, cos: COS, punch: PUNCH, money: true });
  ok(/45,000/.test(t1) && /2,150/.test(t1) && !/901-555|example\.com|12-3456789/.test(t1), 'an admin / office copy has the contract and CO amounts (still no phone / e-mail / tax id)', t1);
  ok(/check the estimate/i.test(t0) && /never (state|guess|invent)/i.test(t0), 'the copy tells the AI never to invent prices, labor or quantities', t0.slice(-300));
  const tl = C.summary({ kind: 'lead', rec: LEAD, money: false });
  ok(/walk-in shower/.test(tl) && /Bathroom remodel/.test(tl) && !/\$|9,800|901-555|example\.com/.test(tl), 'the lead summary: notes, type, stage; no price, phone or e-mail', tl);
}

/* ── BROWSER ── */
const H = await import(pathToFileURL(path.join(ROOT, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { computer, sleep, waitFor, cset, cget, signIn, ACCOUNTS } = H;
fs.mkdirSync(SHOTS, { recursive: true });
const ADMIN = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com', SUPER = 'crew@grayco-cs.com';
const iso = new Date().toISOString();
function world(){
  cset('users', [{ id: 'U1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', active: true }, { id: 'U2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'U3', name: 'Demo Crew', email: SUPER, role: 'Superintendent', active: true }]);
  cset('projects', [Object.assign({ createdAt: iso, savedAt: iso, updatedAt: iso }, JOB)]);
  cset('schedule', SCHED); cset('cos', COS); cset('changeOrders', COS); cset('punch', PUNCH.filter(x => !x.done));   /* (the CRM folds two items of one job together on its own; the closed one is checked in the NODE part) */
  cset('leads', [LEAD]); cset('invoices', []); cset('projectDocs', []); cset('customers', []);
}
world();
const CLEAN = [];
const allDialogs = [];
const hideNoise = A => A.ev(() => { [...document.querySelectorAll('body > *, body > * > *')].forEach(x => { try { if (getComputedStyle(x).position === 'fixed' && !/gc-askai|gcl-drawer|gc-fh|gc-adm/.test(x.id + ' ' + x.className) && /New To-Do|Owner 1 \(not set|Welcome,|Take the tour/.test(x.textContent || '') && (x.textContent || '').length < 900) x.style.display = 'none'; } catch (e) {} }); document.querySelectorAll('#_hwTour, #_hwDismiss').forEach(b => { try { if (/Later/.test(b.textContent)) b.click(); } catch (e) {} }); document.querySelectorAll('[id*="toast" i], #gc-hw-card, .gc-hw').forEach(x => { x.style.display = 'none'; }); });
async function boot(name, email, opt){
  const A = await computer(name, Object.assign({ build }, opt || {})); CLEAN.push(A);
  await signIn(A, email, 20000);
  await waitFor(A, () => !!window._crm && (!!document.querySelector('#root aside') || document.documentElement.classList.contains('_fieldmode')), null, 60000);
  await sleep(4000); await hideNoise(A);
  return A;
}
const menuLinks = A => A.ev(() => [...document.querySelectorAll('#gc-askai-menu a[data-askai-link]')].filter(a => a.getClientRects().length).map(a => ({ k: a.getAttribute('data-askai-link'), href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'), text: a.textContent.trim() })));
const btnSel = '#gc-topbar [data-tb="askai"]';
try {
  console.log('\n— BROWSER 1 · an admin on the desktop: the button and the menu —');
  const A = await boot('admin-desk', ADMIN);
  const b = await waitFor(A, s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(), o = [...document.querySelectorAll('#gc-topbar .tb-b')].find(x => x !== e && x.getClientRects().length), ro = o && o.getBoundingClientRect(); return { text: e.textContent.trim(), cls: e.className, h: Math.round(r.height), oh: ro ? Math.round(ro.height) : 0 }; }, btnSel, 60000);
  ok(b && /✨\s*Ask AI/.test(b.text) && /\btb-b\b/.test(b.cls), 'the "✨ Ask AI" button is in the desktop top bar, the same button style (tb-b)', b);
  ok(b && b.oh && Math.abs(b.h - b.oh) <= 2, 'the same height as the other top-bar buttons (uniform)', b);
  const home = await A.ev(() => [...document.querySelectorAll('#root main *')].filter(e => e.getClientRects().length && /Ask AI/.test(e.textContent || '') && !e.closest('#gc-topbar,#gc-askai-menu')).length);
  ok(home === 0, 'no big Ask AI button on the Home / dashboard', home);
  await A.page().locator(btnSel).click(); await sleep(500);
  let L = await menuLinks(A);
  ok(L.length === 2 && L[0].href === 'https://chatgpt.com' && L[1].href === 'https://claude.ai' && /Open ChatGPT/.test(L[0].text) && /Open Claude/.test(L[1].text), 'the menu: "Open ChatGPT" (chatgpt.com) and "Open Claude" (claude.ai)', L);
  ok(L.length === 2 && L.every(x => x.target === '_blank' && /noopener/.test(x.rel || '')), 'each opens in a new tab (target=_blank, rel=noopener)', L);
  const noCopy = await A.ev(() => !document.querySelector('#gc-askai-menu [data-askai-copy]') || !document.querySelector('#gc-askai-menu [data-askai-copy]').getClientRects().length);
  ok(noCopy, 'no "Copy this job" on the dashboard (no job or lead open)');
  await hideNoise(A); await sleep(200);
  if (!(await A.ev(() => !!document.getElementById('gc-askai-menu')))) { await A.page().locator(btnSel).click(); await sleep(400); }   /* (closing the welcome card closed the menu) */
  await A.page().screenshot({ path: path.join(SHOTS, 'askai_desktop_menu.png') });

  console.log('\n— BROWSER 2 · ⚙ Admin settings → ✨ Ask AI —');
  await A.page().keyboard.press('Escape'); await sleep(200);
  await A.ev(() => { window._setView('admin'); });
  ok(!!(await waitFor(A, () => !!document.querySelector('#gc-adm-hub [data-adm-sec="askai"]'), null, 20000)), 'the admin hub has the ✨ Ask AI card');
  await A.page().locator('#gc-adm-hub [data-adm-sec="askai"]').click();
  ok(!!(await waitFor(A, () => !!document.querySelector('#gc-adm-hub [data-askai-set]'), null, 10000)), 'the settings open');
  const st0 = await A.ev(() => { const c = document.querySelector('#gc-adm-hub [data-askai-set]'); return { gpt: c.querySelector('[data-askai-on="chatgpt"]').checked, cl: c.querySelector('[data-askai-on="claude"]').checked, gu: c.querySelector('[data-askai-url="chatgpt"]').value, cu: c.querySelector('[data-askai-url="claude"]').value, all: c.querySelector('[data-askai-allroles]').checked }; });
  ok(st0.gpt && st0.cl && st0.gu === 'https://chatgpt.com' && st0.cu === 'https://claude.ai' && st0.all, 'defaults shown: both links on, the two addresses, all staff', st0);
  await A.ev(() => { const c = document.querySelector('#gc-adm-hub [data-askai-set]'); c.querySelector('[data-askai-on="claude"]').click(); c.querySelector('[data-askai-allroles]').click(); });
  await sleep(200);
  await A.ev(() => { const c = document.querySelector('#gc-adm-hub [data-askai-set]'); const f = c.querySelector('[data-askai-role="field"]'); if (f && f.checked) f.click(); const u = c.querySelector('[data-askai-url="chatgpt"]'); u.value = 'https://chatgpt.com/g/demo-team'; u.dispatchEvent(new Event('input', { bubbles: true })); });
  await A.ev(() => document.querySelector('#gc-adm-hub [data-askai-save]').click());
  const saved = await waitFor(A, () => { const m = document.querySelector('#gc-adm-hub [data-askai-msg]'); return m && /Saved/.test(m.textContent) ? m.textContent : null; }, null, 10000);
  const cfg = cget('gc_askai_cfg') || {};
  ok(saved && cfg.links && cfg.links.claude && cfg.links.claude.on === false && cfg.links.chatgpt.on === true && cfg.links.chatgpt.url === 'https://chatgpt.com/g/demo-team', 'Claude hidden and the team ChatGPT link saved (gc_kv gc_askai_cfg)', { saved, cfg });
  ok(Array.isArray(cfg.roles) && cfg.roles.indexOf('pm') >= 0 && cfg.roles.indexOf('field') < 0, 'the roles list saved without Field', cfg.roles);
  await hideNoise(A); await A.ev(() => { const c = document.querySelector('#gc-adm-hub [data-askai-set]'); if (c) c.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await A.page().screenshot({ path: path.join(SHOTS, 'askai_settings.png') });
  await A.ev(() => { window._setView('dashboard'); }); await sleep(800);
  await A.page().locator(btnSel).click(); await sleep(400);
  L = await menuLinks(A);
  ok(L.length === 1 && L[0].k === 'chatgpt' && L[0].href === 'https://chatgpt.com/g/demo-team', 'the menu now shows only ChatGPT, with the team link', L);
  allDialogs.push(...A.dialogs); await A.close();

  console.log('\n— BROWSER 3 · a PM on a job: 📋 Copy this job for AI —');
  const P = await boot('pm-desk', PM);
  await waitFor(P, s => !!document.querySelector(s), btnSel, 20000);
  const punchIn = await waitFor(P, async () => { try { const l = window.idbGet ? await window.idbGet('punch') : null; return Array.isArray(l) && l.some(x => x && x.id === 'PLAI1' && x.status === 'open' && !x.done); } catch (e) { return false; } }, null, 30000);   /* the punch list has reached this device */
  /* open the job the way a PM does: Projects → the job's name */
  await P.ev(() => { window._setView('projects'); }); await sleep(2000);
  await P.page().locator('#root main >> text=Demo Kitchen Remodel').first().click();
  ok(!!(await waitFor(P, () => { const w = document.getElementById('gc-job-widgets'); return !!(w && w.getClientRects().length); }, null, 15000)), 'the job page is open');
  await sleep(1000); await hideNoise(P);
  await P.page().locator(btnSel).click(); await sleep(500);
  const cp = await P.ev(() => { const c = document.querySelector('#gc-askai-menu [data-askai-copy]'); return c && c.getClientRects().length ? c.textContent.trim() : null; });
  ok(cp && /Copy this job for AI/.test(cp), 'on a job the menu has "📋 Copy this job for AI"', cp || await P.ev(() => ({ menu: !!document.getElementById('gc-askai-menu'), op: window._crm.openProject && window._crm.openProject.id, rec: window._gcAskAI && window._gcAskAI.record(), punch: 0 })));
  const share = await P.ev(() => (document.querySelector('#gc-askai-menu [data-askai-share]') || {}).textContent || '');
  ok(/notes/i.test(share) && /schedule/i.test(share), 'it says what is shared ("this job\'s notes and schedule …")', share);
  await P.ev(() => document.querySelector('#gc-askai-menu [data-askai-copy]').click());
  const msg = await waitFor(P, () => { const m = document.querySelector('#gc-askai-menu [data-askai-msg]'); return m && /Copied/.test(m.textContent) ? m.textContent.trim() : null; }, null, 5000);
  ok(msg && /Copied — paste it into the chat/.test(msg), '"Copied — paste it into the chat"', msg);
  const txt = await P.ev(() => window._gcAskAI && window._gcAskAI.lastCopy && window._gcAskAI.lastCopy());
  if (!/Pick backsplash/.test(txt || '')) console.log('    (punch on device: ' + punchIn + ', idb now: ' + JSON.stringify(await P.ev(async () => { try { return await window.idbGet('punch'); } catch (e) { return String(e); } })).slice(0, 300) + ')');
  ok(txt && /Remove old cabinets/.test(txt) && /Cabinet demo/.test(txt) && /Add pantry cabinet/.test(txt) && /Pick backsplash tile/.test(txt), 'the copied text has the job\'s notes, schedule, change order and open item', txt);
  ok(txt && !/\$|45,?000|2,?150/.test(txt), 'a PM (cannot see company money) gets no prices', txt);
  ok(txt && !/901-555|example\.com|12-3456789|98-7654321|000123456789/.test(txt), 'no phone, e-mail, tax id or bank number', txt);
  const sent = P.fn.filter(x => /Remove old cabinets|job summary/.test(JSON.stringify(x.body || '') + JSON.stringify(x.query || '')));
  ok(sent.length === 0, 'nothing is sent anywhere by the copy (no call carries the summary)', sent.map(x => x.name));
  await P.ev(() => { const d = document.querySelector('#gc-askai-menu details'); if (d) d.open = true; }); await hideNoise(P); await sleep(200);
  await P.page().screenshot({ path: path.join(SHOTS, 'askai_desktop_job_copied.png') });
  await P.page().keyboard.press('Escape'); await sleep(200);
  await P.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1500);
  await P.ev(() => window._gcOpenLead && window._gcOpenLead('LAI1')); await sleep(2500); await hideNoise(P);
  const lb = await waitFor(P, () => { const b = document.querySelector('#gcl-drawer [data-askai-open]'); return b && b.getClientRects().length ? b.textContent.trim() : null; }, null, 8000);
  ok(lb && /Ask AI/.test(lb), 'the open lead (its drawer covers the top bar) has the same small ✨ Ask AI in its header', lb);
  if (lb) await P.page().locator('#gcl-drawer [data-askai-open]').click(); await sleep(500);
  const cpl = await P.ev(() => { const c = document.querySelector('#gc-askai-menu [data-askai-copy]'); return c && c.getClientRects().length ? c.textContent.trim() : null; });
  ok(cpl && /Copy this lead for AI/.test(cpl), 'on a lead the menu has "📋 Copy this lead for AI"', cpl);
  if (cpl) { await P.ev(() => document.querySelector('#gc-askai-menu [data-askai-copy]').click()); await sleep(400); }
  await P.page().screenshot({ path: path.join(SHOTS, 'askai_desktop_lead_copied.png') });
  const tl = await P.ev(() => window._gcAskAI && window._gcAskAI.lastCopy && window._gcAskAI.lastCopy());
  ok(tl && /walk-in shower/.test(tl) && !/\$|9,800|901-555|example\.com/.test(tl), 'the lead copy: notes, no price / phone / e-mail', tl);
  allDialogs.push(...P.dialogs); await P.close();

  console.log('\n— BROWSER 4 · a Field (super) role, taken off in Settings: no button —');
  const S = await boot('super-desk', SUPER);
  await sleep(3000);
  const sb = await S.ev(s => { const e = document.querySelector(s); return !!(e && e.getClientRects().length); }, btnSel);
  const sbm = await S.ev(() => [...document.querySelectorAll('[data-askai-open]')].filter(e => e.getClientRects().length).length);
  ok(!sb && sbm === 0, 'a role that is not allowed does not see the button', { sb, sbm });
  allDialogs.push(...S.dialogs); await S.close();

  console.log('\n— BROWSER 5 · a PM on a phone (390 px): ☰ More → ✨ Ask AI —');
  const M = await boot('pm-phone', PM, { mobile: true });
  /* open the job from the phone home (the job card), then ☰ More */
  await waitFor(M, () => !!document.querySelector('.fh-job[data-job="PAI1"]'), null, 20000);
  await M.ev(() => { const c = document.querySelector('.fh-job[data-job="PAI1"] .fh-n') || document.querySelector('.fh-job[data-job="PAI1"]'); if (c) c.click(); });
  ok(!!(await waitFor(M, () => { const d = document.getElementById('_gcJobDash'); return !!(d && d.getClientRects().length); }, null, 15000)), 'the phone job page is open');
  await sleep(800); await hideNoise(M);
  const more = await waitFor(M, () => { const b = document.querySelector('#gc-fh-tabs [data-t="more"]'); return !!(b && b.getClientRects().length); }, null, 20000);
  ok(more, 'the phone has ☰ More');
  if (more) await M.ev(() => document.querySelector('#gc-fh-tabs [data-t="more"]').click());
  const row = await waitFor(M, () => { const r = document.querySelector('.gc-fh-sheet [data-askai-open]'); return r && r.getClientRects().length ? r.textContent.trim() : null; }, null, 8000);
  ok(row && /✨\s*Ask AI/.test(row), '☰ More has "✨ Ask AI"', row);
  await M.page().screenshot({ path: path.join(SHOTS, 'askai_phone_more.png') });
  if (row) await M.ev(() => { const r = document.querySelector('.gc-fh-sheet [data-askai-open]'); r.scrollIntoView({ block: 'center' }); r.click(); });
  await sleep(600);
  const ph = await M.ev(() => { const m = document.getElementById('gc-askai-menu'); if (!m || !m.getClientRects().length) return null; const r = m.getBoundingClientRect(); const links = [...m.querySelectorAll('a[data-askai-link]')].filter(a => a.getClientRects().length); return { l: Math.round(r.left), r: Math.round(r.right), b: Math.round(r.bottom), w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, links: links.map(a => ({ k: a.getAttribute('data-askai-link'), hgt: Math.round(a.getBoundingClientRect().height) })) }; });
  ok(ph && ph.l >= 0 && ph.r <= ph.w && ph.b <= ph.h + 1 && ph.sw <= ph.w, 'the sheet fits the 390 px phone (no sideways scroll)', ph);
  ok(ph && ph.links.length === 1 && ph.links[0].k === 'chatgpt' && ph.links[0].hgt >= 40, 'the configured link shows as a full-size tap target', ph && ph.links);
  const pc = await M.ev(() => { const c = document.querySelector('#gc-askai-menu [data-askai-copy]'); return c && c.getClientRects().length ? Math.round(c.getBoundingClientRect().height) : 0; });
  ok(pc >= 40, 'on the phone job, "📋 Copy this job for AI" is there too (full-size)', pc);
  if (pc) { await M.page().locator('#gc-askai-menu [data-askai-copy]').click(); await sleep(400); }
  const pt = await M.ev(() => window._gcAskAI && window._gcAskAI.lastCopy && window._gcAskAI.lastCopy());
  ok(pt && /Remove old cabinets/.test(pt) && !/\$|45,?000|901-555|example\.com/.test(pt), 'the phone copy: notes, no prices / phone / e-mail', pt);
  await M.page().screenshot({ path: path.join(SHOTS, 'askai_phone_sheet.png') });
  allDialogs.push(...M.dialogs); await M.close();
} catch (e) { ok(false, 'browser part ran', String(e && e.stack || e).slice(0, 600)); }
ok(allDialogs.length === 0, 'no alert / confirm / prompt anywhere', allDialogs);

console.log('\n— FILES —');
{
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(/<script src="askai-core\.js" id="gc-patch-askai-core" defer><\/script>/.test(html) && /<script src="askai-ui\.js" id="gc-patch-askai-ui" defer><\/script>/.test(html), 'index.html loads askai-core.js and askai-ui.js');
  const files = ['askai-core.js', 'askai-ui.js', 'tools/patch_ASKAI.py'].map(f => path.join(build, f));
  const src = files.filter(f => fs.existsSync(f)).map(f => fs.readFileSync(f, 'utf8')).join('\n');
  ok(files.every(f => fs.existsSync(f)) && !/sk-[A-Za-z0-9]{16,}|OPENAI_API_KEY|api\.openai\.com|\balert\(|\bconfirm\(|\bprompt\(/.test(src), 'no key, no API call, no alert / confirm / prompt in the new files');
  ok(!fs.existsSync(path.join(build, 'netlify/functions/askai.js')), 'no server function (links + copy only)');
  /* idempotent patch, on a copy */
  try {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'askai-')), cp = path.join(tmp, 'index.html');
    fs.copyFileSync(path.join(build, 'index.html'), cp);
    const o1 = execFileSync('python3', [path.join(build, 'tools/patch_ASKAI.py'), cp]).toString();
    ok(/already patched/.test(o1), 'tools/patch_ASKAI.py on the patched page says "already patched"', o1);
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch (e) { ok(false, 'tools/patch_ASKAI.py runs', String(e && e.message).slice(0, 200)); }
}
for (const A of CLEAN) { try { await A.close(); } catch (e) {} }
done();
