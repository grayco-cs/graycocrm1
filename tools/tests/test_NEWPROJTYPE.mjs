// test_NEWPROJTYPE.mjs <build-dir> — owner's photo 12/23: on Owner 2's computer, Projects → Completed → + New Project: the cursor is in Name
// but nothing he types shows up (Name, Client). This does the same: real clicks, real keys, on every status box, with background syncs running.
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'));
const { computer, signIn, sleep, cset, cget, resetCloud } = H;
import path from 'path';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.env.GC_SHOTS || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const P = cget('projects') || []; const st = ['completed', 'active', 'bidding', 'lost', 'approved'];
for (let i = 0; i < 120; i++) P.push({ id: 'NPT' + i, po: 'N' + (4000 + i), name: 'Demo Job ' + i, client: 'Demo Client ' + (i % 40), address: (100 + i) + ' Demo St, Memphis, TN 38104', status: st[i % 5], type: 'Residential Reno', pm: 'Demo PM', contract: 1000 + i, createdAt: '2026-0' + (1 + i % 9) + '-10T15:00:00Z', clientPhone: '901555' + String(1000 + i) });
cset('projects', P); cset('customers', Array.from({ length: 150 }, (_, i) => ({ id: 'CN' + i, name: 'Demo Client ' + i, phone: '901555' + String(2000 + i) })));
const c = await computer('own2', { build }); await signIn(c, process.env.WHO || 'demo_29@example.com', 14000); const p = c.page(), errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
await p.evaluate(() => window._setView('projects')); await sleep(5000);
const boxOf = lab => p.evaluateHandle(lab => { const L = [...document.querySelectorAll('label,div,span')].filter(x => x.children.length === 0 && x.offsetParent && (x.textContent || '').trim().toLowerCase() === lab); for (const l of L) { let q = l; for (let i = 0; i < 4 && q; i++, q = q.parentElement) { const n = q.querySelector('input'); if (n && n.offsetParent) return n; } } return null; }, lab);
const val = lab => boxOf(lab).then(h => h.evaluate(n => n && n.value)).catch(() => null);
for (const tab of ['Completed', 'All', 'Active']) {
  await p.getByText(tab, { exact: false }).locator('visible=true').filter({ hasText: new RegExp(tab + '$') }).first().click({ timeout: 5000 }).catch(() => {}); await sleep(1500);
  await p.locator('button:visible').filter({ hasText: /\+ New Project/ }).first().click({ timeout: 8000 }).catch(e => console.log('   no New Project button', String(e).slice(0, 120))); await sleep(1500);
  for (const [lab, txt] of [['name', 'Demo Typed Roof'], ['client', 'Demo Typed Owner'], ['address', '12 Typed Oak St']]) {
    const h = (await boxOf(lab)).asElement(); if (!h) { ok(false, tab + ': the ' + lab + ' box is there'); continue; }
    const b = await h.boundingBox(); await p.mouse.click(b.x + 40, b.y + b.height / 2); await sleep(250);
    await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await sleep(200);   /* Cancel keeps the draft on purpose */
    const t0 = Date.now(); await p.keyboard.type(txt, { delay: 55 }); await sleep(500); const v = await val(lab);
    ok(v === txt, tab + ': he clicks ' + lab + ' and types, and every letter is there', { v, ms: Date.now() - t0, focus: await p.evaluate(() => { const a = document.activeElement; return a && (a.tagName + ' ' + (a.id || a.placeholder || a.type || '')); }) }); }
  if (SHOTS) await p.screenshot({ path: SHOTS + '/npt_' + tab + '.png' });
  await sleep(12000);   /* the page syncs in the background while he looks at his papers */
  ok(await val('name') === 'Demo Typed Roof', tab + ': still there 12 seconds later', await val('name'));
  await p.locator('button:visible').filter({ hasText: /^Cancel$/ }).first().click({ timeout: 4000 }).catch(() => {}); await sleep(600);
}
/* a slow computer: every letter shows right away (it was 0.5–2 s a letter) */
{ const cdp = await c.ctx.newCDPSession(p);
  await p.locator('button:visible').filter({ hasText: /\+ New Project/ }).first().click(); await sleep(1500);
  const h = (await boxOf('name')).asElement(), b = await h.boundingBox(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await p.mouse.click(b.x + 40, b.y + b.height / 2); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await sleep(1500);
  await p.evaluate(() => { window.__see = []; const n = document.activeElement; n.addEventListener('keydown', () => { const t0 = performance.now(); requestAnimationFrame(() => setTimeout(() => window.__see.push(Math.round(performance.now() - t0)), 0)); }); });
  await p.keyboard.type('Demo Slow Roof', { delay: 90 }); await sleep(1500);
  const see = await p.evaluate(() => window.__see), mid = see.slice().sort((a, b) => a - b)[Math.floor(see.length / 2)];
  ok(await val('name') === 'Demo Slow Roof' && mid < 250, 'a slow computer: every letter shows right away', { mid, see });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await sleep(1500);
  /* and Create makes the job with exactly what he typed, clicking Create right after the last letter */
  const put = async (lab, txt) => { const x = await (await boxOf(lab)).asElement().boundingBox(); await p.mouse.click(x.x + 40, x.y + x.height / 2); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await p.keyboard.type(txt, { delay: 25 }); };
  await put('client phone', '9015550177');   /* patch NEWJOBPHONE: in view, not behind More details */ await put('client', 'Demo Fast Owner'); await put('address', '77 Fast St, Memphis, TN 38104'); await put('name', 'Demo Fast Job');
  await p.locator('button:visible').filter({ hasText: /^Create$/ }).first().click(); await sleep(4000);
  const mk = await p.evaluate(() => { try { return (window._crm.projects || []).filter(x => x && x.name === 'Demo Fast Job').map(x => ({ c: x.client, a: x.address, ph: x.clientPhone })); } catch (e) { return String(e); } });
  if (SHOTS) await p.screenshot({ path: SHOTS + '/npt_made.png' });
  ok(mk.length === 1 && /9015550177/.test(String(mk[0].ph).replace(/\D/g, '')) && mk[0].c === 'Demo Fast Owner' && /77 Fast St/.test(mk[0].a || ''), 'Create right after the last letter: the job has exactly what he typed', mk); }
ok(!errs.length, 'no page errors', errs);
console.log('NEWPROJTYPE: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
