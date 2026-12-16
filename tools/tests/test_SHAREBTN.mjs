// test_SHAREBTN.mjs <build-dir> — patch SHAREBTN (owner, job page header): "don't have the share button here, have that in the
//   edit part only". Desk (1440x900) as an admin, made-up jobs: the job page header (Customer portal / PO row) has no 🏢 ▾;
//   ✏️ Edit Project has "Shared with" (patch NOPART: no more "➕ Mitigation part" / "➕ Environmental part"), and the form's Save
//   keeps sharedWith. No page errors.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_SHAREBTN.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
H.resetCloud();
H.cset('users', [{ id: 'U2', name: 'Owner Sample', email: 'wjohnson@grayco-cs.com', role: 'Admin', active: true, payType: 'owner' }]);
const J = (id, po, name, status) => ({ id, autoPO: po, name, client: 'Sample Client', address: '1 Demo Ln, Lakeland, TN', type: 'Residential', status, contract: 10000, startDate: '2026-03-05' });
H.cset('projects', [J('P1', 'Q032', 'Sample Porch', 'active'), J('P2', 'Q033', 'Sample Deck', 'bidding')]);
let c;
try {
  c = await H.computer('DESK', { build });
  await H.signIn(c, 'wjohnson@grayco-cs.com', 9000);
  await H.waitFor(c, () => window._crm && (window._crm.projects || []).length >= 2 && window._gcCoLink && window._gcCoShareField ? 1 : 0, null, 60000);
  await c.ev(() => { window.__prompts = 0; window.prompt = function(){ window.__prompts++; return null; }; });
  await c.ev(() => window._setView('projects')); await H.sleep(2000);
  await c.ev(() => { const j = window._crm.projects.find(x => x && x.id === 'P1'); window._openJobDetail(j); });
  await H.waitFor(c, () => [...document.querySelectorAll('main button')].some(x => /Edit Project/.test(x.textContent)) && /All Projects/.test(document.querySelector('main').textContent) ? 1 : 0, null, 20000);
  await H.sleep(2500);
  const hdr = await c.ev(() => ({ menu: document.querySelectorAll('[data-co-jobmenu]').length, po: /Q032/.test((document.querySelector('main') || {}).textContent || ''), pill: [...document.querySelectorAll('main button')].filter(b => /🏢\s*▾/.test(b.textContent)).length }));
  ok(hdr.po,'the job page shows its PO (Q032)', hdr);
  ok(hdr.menu === 0 && hdr.pill === 0, 'no 🏢 ▾ share button in the job header', hdr);
  await c.ev(() => { const bt = [...document.querySelectorAll('main button')].find(x => /Edit Project/.test(x.textContent)); bt && bt.click(); }); await H.sleep(1000);
  const ed = await c.ev(() => ({ share: [...document.querySelectorAll('main input[data-co-sharefield]')].map(x => x.getAttribute('data-co-sharefield')), parts: [...document.querySelectorAll('main [data-co-editpart]')].map(x => x.getAttribute('data-co-editpart')), bill: (document.querySelector('main [data-co-partbill]') || {}).value }));
  ok(ed.share.includes('environmental') && ed.share.includes('mitigation'), 'Edit Project has "Shared with" Mitigation / Environmental', ed);
  /* patch NOPART (owner): "Split work to another company" (➕ Mitigation part / ➕ Environmental part) is gone from Edit Project */
  ok(!ed.parts.length && !ed.bill, 'Edit Project has no ➕ Mitigation part / ➕ Environmental part (patch NOPART)', ed);
  ok(await c.ev(() => window.__prompts === 0), 'no prompt popup');
  /* "Shared with" still works: tick Mitigation, Save → the job keeps sharedWith */
  await c.page().locator('main input[data-co-sharefield="mitigation"]').first().check({ timeout: 5000 }).catch(() => {});
  await c.ev(() => { const bt = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Save'); bt && bt.click(); });
  const p1 = await H.waitFor(c, () => { const p = window._crm.projects.find(x => x.id === 'P1'); return p && (p.sharedWith || []).includes('mitigation') ? { sw: p.sharedWith, parts: p.parts || [] } : 0; }, null, 8000).catch(() => 0);
  ok(p1 && !p1.parts.length, 'Save keeps sharedWith on the job (and makes no part)', p1);
  await c.ev(() => { const j = window._crm.projects.find(x => x && x.id === 'P2'); window._openJobDetail(j); }); await H.sleep(2500);
  ok(await c.ev(() => document.querySelectorAll('[data-co-jobmenu]').length === 0), 'no 🏢 ▾ on another job\'s header either');
  const errs = c.errs || []; ok(!errs.length, 'no page errors', errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { try { await c.b.close(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
