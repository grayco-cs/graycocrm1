// test_NEWDRAWS.mjs <build-dir> — owner 12/23: "Be able to create our own draw schedules on here when we are creating jobs" and "make sure it works
// with % in CRM". + New Project → Draw schedule → Custom, type the %, Create; the job's progress then makes the right draw due. Made-up data.
const H = await import(process.env.GC_HARNESS || (process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs')); const { computer, signIn, sleep, cset, cget, resetCloud } = H;
import path from 'path'; const build = path.resolve(process.argv[2] || '.'), SHOTS = process.env.GC_SHOTS || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 800) : '')); } };
resetCloud(); cset('users', [{ id: 'u-own', name: H.ACCOUNTS['demo_29@example.com'].name, email: 'demo_29@example.com', role: 'Admin', payType: 'owner', active: true }]); for (const k of ['projects', 'customers', 'leads', 'invs', 'cos', 'estimates']) cset(k, []);
const c = await computer('own', { build, viewport: { width: 1440, height: 900 } }); await signIn(c, 'demo_29@example.com', 9000); const p = c.page(), errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
const boxOf = lab => p.evaluateHandle(lab => { const L = [...document.querySelectorAll('label,div,span')].filter(x => x.children.length === 0 && x.offsetParent && (x.textContent || '').trim().toLowerCase() === lab); for (const l of L) { let q = l; for (let i = 0; i < 4 && q; i++, q = q.parentElement) { const n = q.querySelector('input'); if (n && n.offsetParent) return n; } } return null; }, lab);
const put = async (lab, txt) => { const h = (await boxOf(lab)).asElement(); if (!h) { ok(false, 'the ' + lab + ' box is there'); return; } await h.scrollIntoViewIfNeeded(); await h.click(); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await p.keyboard.type(txt, { delay: 15 }); await sleep(150); };
try {
  await p.evaluate(() => window._setView('projects')); await sleep(4000); await p.locator('button:visible').filter({ hasText: /\+ New Project/ }).first().click(); await sleep(1500);
  await put('name', 'Demo Draw Job'); await put('client', 'Demo Draw Owner'); await put('address', '77 Draw St, Memphis, TN 38104');
  await p.getByText('More details (optional)').first().click(); await sleep(1200); await put('client phone', '9015550177').catch(() => {});
  const lab = await p.evaluate(() => [...document.querySelectorAll('label,div,span')].filter(x => x.children.length === 0 && x.offsetParent && /contract/i.test(x.textContent || '') && x.textContent.length < 40).map(x => x.textContent.trim())); console.log('   labels', lab.join(' | ').slice(0, 200));
  await put((lab.find(x => /^contract( amount| value| \$)?/i.test(x)) || 'contract').toLowerCase(), '20000');
  const sel = p.locator('select[aria-label="Draw schedule"]:visible').first(); await sel.scrollIntoViewIfNeeded(); await sel.selectOption('custom'); await sleep(900);
  const hs = '[data-ps-host="newjob"] '; ok(await p.locator(hs).count() === 1, 'Custom opens the schedule right there');
  /* four equal payments: signing, 30%, 60%, completion */
  await p.locator(hs + '[data-ps-a="add"]').first().click(); await sleep(500);
  const rows = await p.evaluate(() => window.__gcNJ.rows.map(r => [r.when, r.type, r.v, r.atPct])); console.log('   rows', JSON.stringify(rows));
  const n = rows.length; const set = async (sl, i, v) => { const f = p.locator(hs + '[data-ps-f="' + sl + '"][data-i="' + i + '"]'); if (!(await f.count())) return false; if (sl === 'when' || sl === 'type') await f.selectOption(v); else { await f.fill(v); await f.press('Tab'); } await sleep(250); return true; };
  /* before it adds up: Create says so and makes nothing */
  await set('v', 0, '25'); await sleep(1500); if (SHOTS) await p.screenshot({ path: SHOTS + '/newdraws_bad.png' });
  await p.locator('button:visible').filter({ hasText: /^Create$/ }).first().click(); await sleep(1500);
  ok(await p.evaluate(() => !(window._crm.projects || []).some(x => x && x.name === 'Demo Draw Job') && /Draw schedule:/.test(document.body.innerText)), 'a schedule that does not add up to 100% is not made: it says so');
  const ats = ['', '30', '60', '']; let mid = 0;
  for (let i = 0; i < n; i++) { const w = await p.evaluate(i => window.__gcNJ.rows[i].when, i); if (i > 0 && w !== 'final') { await set('when', i, 'mark'); await set('type', i, 'pct'); mid++; await set('at', i, ats[mid]); } await set('v', i, '25'); }
  const now = await p.evaluate(() => window.__gcNJ.rows.map(r => [r.when, r.type, r.v, r.atPct])); await sleep(1500); if (SHOTS) await p.screenshot({ path: SHOTS + '/newdraws.png' });
  ok(now.length === 4 && now.reduce((a, r) => a + +r[2], 0) === 100, 'typed 25/25/25/25 with 30% and 60%', now);
  await p.locator('button:visible').filter({ hasText: /^Create$/ }).first().click(); await sleep(4000); if (SHOTS) await p.screenshot({ path: SHOTS + '/newdraws_made.png' });
  const j = await p.evaluate(() => { const x = (window._crm.projects || []).find(x => x && x.name === 'Demo Draw Job'); if (!x) return null; const D = pct => window._gcPropTerms.drawsDue(x, pct).map(d => d.amount); return { mode: x.drawMode, key: x.drawPlan && x.drawPlan.key, left: Object.keys(x).filter(k => /^_cd/.test(k)), rows: x.drawPlan && x.drawPlan.rows.map(r => [r.when, r.v, r.atPct]), d0: D(0), d29: D(29), d30: D(30), d60: D(60), d100: D(100) }; });
  ok(j && j.mode === 'plan' && j.key === 'custom' && !j.left.length, 'the job is made with that schedule', j);
  ok(j && j.d0.length === 1 && j.d0[0] === 5000 && j.d29.length === 1, 'at 0% and 29%: only the 25% at signing is due', j && [j.d0, j.d29]);
  ok(j && j.d30.length === 2 && j.d60.length === 3 && j.d100.length === 4 && j.d100.every(x => x === 5000), 'at 30%, 60% and 100% the next one comes due, $5,000 each', j && [j.d30, j.d60, j.d100]);
  let cl = null; for (let i = 0; i < 40 && !cl; i++) { let v = cget('projects'); if (typeof v === 'string') v = JSON.parse(v); cl = (v || []).find(x => x && x.name === 'Demo Draw Job' && x.drawPlan); if (!cl) await sleep(1200); } ok(!!cl && cl.drawPlan.rows.length === 4, 'saved for every computer');
} catch (e) { ok(false, 'crashed', String(e && e.stack || e)); if (SHOTS) await p.screenshot({ path: SHOTS + '/newdraws_crash.png' }).catch(() => {}); }
ok(!errs.length, 'no page errors', errs); console.log('NEWDRAWS: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
