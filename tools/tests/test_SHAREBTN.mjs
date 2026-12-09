// test_SHAREBTN.mjs <build-dir> — patch SHAREBTN (owner, job page header): "don't have the share button here, have that in the
//   edit part only". Desk (1440x900) as an admin, made-up jobs: the job page header (Customer portal / PO row) has no 🏢 ▾;
//   ✏️ Edit Project has "Shared with" and "➕ Mitigation part" / "➕ Environmental part"; a part made there (bill-to from the box,
//   no prompt) is a new job linked to this one, and the form's Save keeps sharedWith + parts. No page errors.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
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
  ok(ed.parts.includes('environmental') && ed.parts.includes('mitigation'), 'Edit Project has ➕ Mitigation part / ➕ Environmental part', ed);
  ok(!!ed.bill, 'the bill-to box is filled with the job\'s company', ed.bill);
  await c.ev(() => { const i = document.querySelector('main [data-co-partbill]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'Sample GC LLC'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await c.ev(() => { const b = document.querySelector('main [data-co-editpart="mitigation"]'); b && b.click(); });
  const kid = await H.waitFor(c, () => { const k = window._crm.projects.find(x => x && x.parentJobId === 'P1' && x.companyId === 'mitigation'); return k ? { id: k.id, billTo: k.billTo } : 0; }, null, 8000).catch(() => 0);
  ok(kid && kid.billTo === 'Sample GC LLC', 'the part is a new Mitigation job under this one, billed to the typed contractor', kid);
  ok(await c.ev(() => window.__prompts === 0), 'no prompt popup');
  await c.ev(() => { const bt = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Save'); bt && bt.click(); });
  await H.sleep(1500);
  const p1 = await c.ev(() => { const p = window._crm.projects.find(x => x.id === 'P1'); return p && { sw: p.sharedWith, parts: p.parts }; });
  ok(p1 && (p1.sw || []).includes('mitigation') && kid && (p1.parts || []).includes(kid.id), 'Save keeps sharedWith + parts on the job', p1);
  await c.ev(() => { const j = window._crm.projects.find(x => x && x.id === 'P2'); window._openJobDetail(j); }); await H.sleep(2500);
  ok(await c.ev(() => document.querySelectorAll('[data-co-jobmenu]').length === 0), 'no 🏢 ▾ on another job\'s header either');
  const errs = c.errs || []; ok(!errs.length, 'no page errors', errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { try { await c.b.close(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
