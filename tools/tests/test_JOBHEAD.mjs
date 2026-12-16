// test_JOBHEAD.mjs [build-dir] [shots-dir] — patch JOBHEAD, the job page header (owner 12/16: "this is kinda ugly compared to the
// rest of the CRM, make it a little nicer on this part" + "GrayCo Photos and Customer Portal buttons should be far right with the others").
// Offline harness, made-up people and job only. An admin opens a job whose name is just its PO, with a customer, a type, a long
// address and a PM:
//   1. desktop: the title is dark slate (not grey, not navy), the PO is a small pill
//   2. the details row is chips (customer · type · 📍 address link · PM); "PM: <name>" is on ONE line; 👉 Nudge is small and inline
//      at the end of that row (not its own row)
//   3. 📸 GrayCo Photos and 🏠 Customer portal are in the right-hand button group (right of center), the same height as ✏️ Edit Project
//   4. clicks still work: Nudge opens its menu, Customer portal opens its card, GrayCo Photos opens, the address link goes to the map
//   5. phone (390 px): no sideways page scroll, PM on one line, the two buttons wrap under with the others
//   6. no page errors
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_JOBHEAD.mjs [build-dir] [shots-dir]
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const WES = byId('u-wesley'), PM = byId('u-pm');
const at = new Date(Date.now() - 3 * 864e5).toISOString();
const ADDR = '4417 Sampleton Ridge Road, Testville County, TN 38000';
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: WES, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Dana Pmexample', email: PM, role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'PQ1', name: 'PO Q457', autoPO: 'Q457', client: 'Casey Samplecustomer', type: 'Residential Reno', address: ADDR, pm: 'Dana Pmexample', status: 'active', companyId: 'construction', createdAt: at, updatedAt: at }]);
cset('gc_office_tasks', []);
const shot = async (A, name) => {   /* a 2× picture of the top of the screen */
  if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const p = A.page(), vp = p.viewportSize();
  const cdp = await p.context().newCDPSession(p);
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: vp.width, height: Math.min(vp.height, vp.width < 600 ? 844 : 520), scale: 2 } });
  fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); await cdp.detach().catch(() => {});
};
const errsOf = A => A.errs.filter(e => !/ResizeObserver/.test(e));
async function openJob(A){
  await signIn(A, WES, 15000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 1 && (window._crm.users || []).length >= 2, null, 60000);
  await sleep(2500);
  /* the app's own To-Do notice card (a built-in setup To-Do) floats over the header: out of the way for this test */
  await A.ev(() => { const st = document.createElement('style'); st.textContent = '#gcn-card{display:none!important}'; document.head.appendChild(st); });
  await A.ev(() => window._navToJob('PQ1'));
  await waitFor(A, () => !!document.querySelector('.gcn-job [data-gcn-open]') && !!document.getElementById('gcCustPortalBtn'), null, 20000);
  await waitFor(A, () => ![...document.querySelectorAll('body *')].some(e => /^Loading the CRM/.test((e.textContent || '').trim()) && e.offsetParent !== null && e.children.length < 6), null, 30000);
  /* the phone's GrayCo Field home can draw itself once the app has loaded: open the job again so it is the screen */
  await A.ev(() => window._navToJob('PQ1'));
  await waitFor(A, () => { const h = document.querySelector('main .gc-jobhead h1'); return !!h && h.getClientRects().length && !!document.querySelector('.gc-jh-meta'); }, null, 20000);
  await sleep(2500);
}
/* everything the checks need, measured in the page */
const measure = A => A.ev(() => {
  const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) }; };
  const hd = document.querySelector('main .gc-jobhead'), h1 = hd && hd.querySelector('h1'), row = document.querySelector('main .gcn-job');
  const pmEl = row && [...row.querySelectorAll('*')].find(e => /^\s*PM:/.test(e.textContent || '') && e.children.length <= 2 && !e.querySelector('button'));
  let pmLines = 0;
  if (pmEl) {   /* the text's line boxes: one line = every piece of text starts within a few px of the same top */
    const tops = []; const tw = document.createTreeWalker(pmEl, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const rg = document.createRange(); rg.selectNodeContents(n); [...rg.getClientRects()].filter(x => x.width > 1).forEach(x => tops.push((x.top + x.bottom) / 2)); }
    pmLines = 0; tops.sort((a, b) => a - b).forEach((t, i) => { if (!i || t - tops[i - 1] > 8) pmLines++; }); }
  const nudge = row && row.querySelector('[data-gcn-open^="job|"]');
  const top = document.querySelector('main .gc-toprow'), edit = top && [...top.querySelectorAll('button')].find(b => /Edit Project/.test(b.textContent));
  const ph = document.getElementById('_gcGPOpenBtn'), cp = document.getElementById('gcCustPortalBtn');
  const addr = row && row.querySelector('a[href*="maps.google.com"]');
  const po = hd && hd.querySelector('[title^="PO number"]');
  const visible = e => !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden';
  /* the raw React line ("client · type · 📍 … · PM: …") is not shown twice */
  let lines = 0; if (hd) { const tw = document.createTreeWalker(hd, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) if (/PM:/.test(n.nodeValue) && n.parentElement && n.parentElement.getClientRects().length) lines++; }
  return {
    vw: innerWidth, sw: document.documentElement.scrollWidth, bodySw: document.body.scrollWidth,
    h1: h1 ? { text: h1.textContent, color: getComputedStyle(h1).color, r: R(h1) } : null,
    po: po ? { text: po.textContent, bg: getComputedStyle(po).backgroundColor, radius: parseFloat(getComputedStyle(po).borderTopLeftRadius), size: parseFloat(getComputedStyle(po).fontSize), r: R(po) } : null,
    row: R(row), rowText: row ? row.textContent : '', pm: pmEl ? { text: pmEl.textContent, lines: pmLines, r: R(pmEl) } : null,
    nudge: nudge ? { r: R(nudge), inRow: !!row && row.contains(nudge), text: nudge.textContent } : null,
    chips: row ? row.querySelectorAll('.gc-jh-it').length : 0,
    addr: addr ? { href: addr.getAttribute('href'), target: addr.getAttribute('target'), r: R(addr) } : null,
    ph: ph ? { inTop: !!top && top.contains(ph), r: R(ph), vis: visible(ph) } : null,
    cp: cp ? { inTop: !!top && top.contains(cp), r: R(cp), vis: visible(cp) } : null,
    edit: R(edit), top: R(top), pmLinesShown: lines, left: R(hd && hd.firstElementChild), mid: hd ? Math.round((hd.getBoundingClientRect().left + hd.getBoundingClientRect().right) / 2) : 0
  };
});
const lum = c => { const m = /(\d+),\s*(\d+),\s*(\d+)/.exec(c || ''); return m ? (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) : 255; };
const navy = c => { const m = /(\d+),\s*(\d+),\s*(\d+)/.exec(c || ''); return !!m && +m[3] - +m[1] > 35 && +m[3] < 90; };   /* a dark blue like #0f2440 */

try {
  console.log('1-3 · desktop (1440 px)');
  const A = await computer('admin', { build, viewport: { width: 1440, height: 900 } });
  await openJob(A);
  await shot(A, 'desktop.png');
  const m = await measure(A);
  ok(m.h1 && m.h1.text === 'PO Q457' && lum(m.h1.color) < 60 && !navy(m.h1.color), 'the title is dark slate, not grey or navy', m.h1);
  ok(m.po && /Q457/.test(m.po.text) && m.po.size <= 13 && m.po.radius >= 8 && m.po.bg !== 'rgba(0, 0, 0, 0)', 'the PO is a small pill', m.po);
  ok(m.row && m.chips >= 4 && /Casey Samplecustomer/.test(m.rowText) && /Residential Reno/.test(m.rowText), 'the details row is chips (customer, type, address, PM)', { chips: m.chips, text: m.rowText });
  ok(m.pm && /PM:\s*Dana Pmexample/.test(m.pm.text.replace(/\s+/g, ' ')) && m.pm.lines === 1, '"PM: Dana Pmexample" on one line', m.pm);
  ok(m.addr && m.addr.href === 'https://maps.google.com/?q=' + encodeURIComponent(ADDR) && m.addr.target === '_blank', 'the 📍 address is still the map link', m.addr);
  ok(m.nudge && m.nudge.inRow && m.nudge.r.h <= 28 && m.row && m.nudge.r.t >= m.row.t - 1 && m.nudge.r.b <= m.row.b + 1 && m.pm && Math.abs((m.nudge.r.t + m.nudge.r.b) / 2 - (m.pm.r.t + m.pm.r.b) / 2) <= 6, '👉 Nudge is small and inline in the details row, by the PM', { n: m.nudge, row: m.row, pm: m.pm && m.pm.r });
  ok(m.pmLinesShown <= 1, 'the details are shown once (the old grey line is not shown too)', m.pmLinesShown);
  ok(m.ph && m.ph.inTop && m.ph.vis && m.ph.r.l > m.vw * 0.4 && m.left && m.ph.r.l >= m.left.r, '📸 GrayCo Photos is in the right-hand button group (right of the details, not under the title)', m.ph);
  ok(m.cp && m.cp.inTop && m.cp.vis && m.cp.r.l > m.vw * 0.4 && m.left && m.cp.r.l >= m.left.r, '🏠 Customer portal is in the right-hand button group (right of the details, not under the title)', m.cp);
  ok(m.edit && m.ph && m.cp && Math.abs(m.ph.r.h - m.edit.h) <= 1 && Math.abs(m.cp.r.h - m.edit.h) <= 1, '…the same height as ✏️ Edit Project', { e: m.edit, ph: m.ph && m.ph.r, cp: m.cp && m.cp.r });
  ok(m.sw <= m.vw, 'no sideways scroll (desktop)', { sw: m.sw, vw: m.vw });
  /* it stays put: the header painters run again (2 s loops) and nothing jumps back */
  await sleep(4500);
  const m2 = await measure(A);
  ok(m2.ph && m2.ph.inTop && m2.cp && m2.cp.inTop && m2.nudge && m2.nudge.inRow && m2.pm && m2.pm.lines === 1, '…and it stays that way over the header\'s repaint loops', { ph: m2.ph, cp: m2.cp, n: m2.nudge });

  console.log('4 · clicks still work');
  await A.page().click('.gcn-job [data-gcn-open="job|PQ1"]'); await sleep(600);
  const menu = await A.ev(() => { const x = document.getElementById('gcn-menu'); return x ? [...x.querySelectorAll('[data-gcn-r]')].map(b => b.textContent) : null; });
  ok(menu && menu.includes('Call the customer'), '👉 Nudge opens its menu', menu);
  await A.ev(() => { const x = document.getElementById('gcn-menu'); if (x) x.remove(); });
  await A.page().click('#gcCustPortalBtn'); await sleep(800);
  ok(await A.ev(() => !!document.querySelector('[data-gcsj-sheet="cust"]')), '🏠 Customer portal opens its card');
  await A.ev(() => document.querySelectorAll('[data-gcsj-sheet]').forEach(e => e.remove())); await sleep(300);
  await A.page().click('#_gcGPOpenBtn'); await sleep(1500);
  const gp = await A.ev(() => { const o = document.getElementById('gcuOv'); return !!o && o.isConnected && getComputedStyle(o).display !== 'none'; });
  ok(gp, '📸 GrayCo Photos opens');
  ok(!errsOf(A).length, 'no page errors (desktop)', errsOf(A));
  await A.close();

  console.log('5 · phone (390 px)');
  const P = await computer('phone', { build, mobile: true });
  await openJob(P);
  await shot(P, 'phone.png');
  const q = await measure(P);
  ok(q.sw <= q.vw && q.bodySw <= q.vw, 'no sideways page scroll on a phone', { sw: q.sw, body: q.bodySw, vw: q.vw });
  ok(q.pm && q.pm.lines === 1 && q.pm.r.r <= q.vw, 'phone: "PM: name" on one line, on screen', q.pm);
  ok(q.ph && q.ph.inTop && q.ph.vis && q.ph.r.r <= q.vw && q.cp && q.cp.inTop && q.cp.vis && q.cp.r.r <= q.vw && q.h1 && q.ph.r.t > q.h1.r.b, 'phone: the two buttons wrap under, with the others, on screen', { ph: q.ph, cp: q.cp, h1: q.h1 && q.h1.r });
  ok(q.addr && q.addr.r.r <= q.vw + 1, 'phone: the address fits the screen', q.addr);
  ok(!errsOf(P).length, 'no page errors (phone)', errsOf(P));
  await P.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('JOBHEAD ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
