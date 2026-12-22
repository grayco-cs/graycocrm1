// test_ESTPAGE.mjs <repo> — patch ESTPAGE (owner 12/22): "The estimate builder, I don't like the look that makes it feel like a pop up with
// the navy up top. Make it look more like it's the right page" (the manual estimate builder). An estimator opens a saved estimate on a
// computer and on a phone: no dark bar or frame, the heading is the estimate's name, every button still there and readable, boxes keep
// their spacing, nothing runs off the side. Made-up data. Screenshots → $GC_SHOTS/estpage_*.png
import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.env.GC_SHOTS || '/tmp/shots'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), ADM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley');
const line = (d, c) => ({ id: 'L' + d, desc: d, cat: 'Roofing', qty: 1, unit: 'LS', cost: c, mult: 1.4, type: 'labor' });
const look = () => {
  const $ = q => document.querySelector(q), cs = q => { const e = $(q); return e ? getComputedStyle(e) : null; };
  const lum = c => { const m = (c || '').match(/[\d.]+/g); if (!m || (m.length > 3 && +m[3] === 0)) return null; const f = m.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const bg = e => { for (; e; e = e.parentElement) { const l = lum(getComputedStyle(e).backgroundColor); if (l !== null) return l; } return 1; };
  const bar = $('#gc-est-bar'), vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const words = [...bar.querySelectorAll('button,span,small'), ...document.querySelectorAll('#gcbs-est-strip *')].filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
  const dim = words.map(e => { const a = lum(getComputedStyle(e).color), b = bg(e); return [e.textContent.trim().slice(0, 30), +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(1)]; }).filter(x => x[1] < 4.5);
  const off = [...bar.querySelectorAll('button')].filter(vis).filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).map(e => e.textContent);
  const pad = q => { const c = cs(q); return c ? parseFloat(c.paddingLeft) : null; };
  return { bar: bg(bar), strip: $('#gcbs-est-strip') ? bg($('#gcbs-est-strip')) : 1, shadow: cs('#gc-est-overlay').boxShadow, round: cs('#gc-est-overlay').borderTopLeftRadius, tab: cs('#gc-est-overlay .tab.active').backgroundColor,
    pads: { strip: pad('#gcbs-est-strip'), type: pad('#gc-est-overlay .etc-strip'), chip: pad('#gc-est-overlay .etc-chip') }, dim, off, wide: document.documentElement.scrollWidth - innerWidth,
    seen: (() => { const e = bar.querySelector(':scope>span'), r = e.getBoundingClientRect(), hit = y => { const h = document.elementFromPoint(r.left + 12, y); return !!h && (h === e || e.contains(h)); }; return [hit(r.top + 3), hit(r.bottom - 3), Math.round(r.top)]; })(), edit: $('#gcbs-est-strip button') ? getComputedStyle($('#gcbs-est-strip button')).borderTopStyle : 'solid',
    twice: (e => e && vis(e) ? e.textContent : '')($('#gc-est-overlay > .gc-pu-bar')),
    title: [...bar.querySelectorAll(':scope>span')].map(e => [e.textContent, parseFloat(getComputedStyle(e).fontSize)])[0], btns: [...bar.querySelectorAll('button')].filter(vis).map(e => e.textContent.trim()) };
};
let A = null;
try {
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true }]);
  H.cset('projects', [{ id: 'P1', po: 'PO-P1', autoPO: 'PO-P1', name: 'Sample Roof', client: 'Sample Homeowner', address: '123 Sample St, Memphis TN 38117', type: 'Residential Reno', status: 'Estimate', pm: 'Demo Owner', updatedAt: ago(1) }]);
  H.cset('estimates', ['E1', 'E2'].map(id => ({ id, pid: 'P1', name: 'Sample ' + id, num: 'N-' + id, client: 'Sample Homeowner', address: '123 Sample St, Memphis TN', status: 'Draft', date: '2026-12-08', createdAt: ago(12), firstSavedAt: ago(12), savedAt: ago(9), updatedAt: ago(9), lines: [line('Tear off', 500), line('Shingles', 900)] })));
  for (const k of ['customers', 'invs', 'leads', 'cos', 'changeOrders', 'gc_sign_requests', 'projectDocs']) H.cset(k, []);
  H.onFn('portal', () => ({ ok: true }));
  for (const [nm, o] of [['computer', { viewport: { width: 1366, height: 900 } }], ['phone', { mobile: true, viewport: { width: 390, height: 844 } }]]) {
    console.log(nm);
    A = await H.computer('EP' + nm, Object.assign({ build }, o)); await H.signIn(A, ADM, 9000);
    await H.waitFor(A, () => !!(window._gcEST3 && (window._crm && window._crm.projects || []).length && window._gcEST3.list().length > 1), null, 60000);
    let L = null;
    for (let k = 0; k < 6 && !L; k++) {
      await A.ev(() => { window._setView('estbuilder'); }).catch(() => {}); await new Promise(r => setTimeout(r, 1200));
      await A.ev(() => { window._gcEST3.open('E1'); }).catch(() => {});
      if (await H.waitFor(A, () => /Sample E1/.test((document.getElementById('gc-est-bar') || {}).textContent || '') && !!document.querySelector('#gc-est3-acts') && !!document.querySelector('#gc-est-overlay .etc-chip'), null, 6000)) { await new Promise(r => setTimeout(r, 2500)); L = await A.ev(look); }
    }
    await A.page().screenshot({ path: path.join(SHOTS, 'estpage_' + nm + '.png') }).catch(() => {});
    if (!L) { ok(false, 'the estimate opened'); continue; }
    ok(L.bar > .85 && L.strip > .85, 'no dark bar on top', [L.bar, L.strip]);
    ok(L.shadow === 'none' && parseFloat(L.round) === 0, 'no pop-up frame or shadow', [L.shadow, L.round]);
    ok(/Sample E1/.test(L.title[0]) && L.title[1] >= (nm === 'phone' ? 16.5 : 20), 'the estimate’s name is the page heading', L.title);
    ok(L.tab === 'rgb(36, 25, 104)', 'the open tab is the CRM’s purple, not navy', L.tab);
    ok(['All estimates', 'New', 'PDF', 'Duplicate', 'Delete', 'More'].every(w => L.btns.some(b => b.includes(w))) && L.btns.some(b => /Send/.test(b)), 'every button is still there', L.btns);
    ok(!L.dim.length, 'every word on the bar is easy to read', L.dim);
    ok(L.pads.type >= 10 && L.pads.chip >= 10 && (L.pads.strip === null || L.pads.strip >= 10), 'the boxes have their spacing', L.pads);
    ok(!L.twice, 'no second top strip', L.twice);
    ok(L.seen[0] && L.seen[1] && L.seen[2] < 130, 'the name is on the screen, nothing covers it', L.seen); ok(L.edit === 'solid', 'the Edit button by "Bidding to" looks like the others', L.edit);
    ok(!L.off.length && L.wide <= 1, 'nothing runs off the side', [L.off, L.wide]);
    /* the way back: the list again, the estimate still there with its lines */
    const how = await A.ev(() => { const v = e => e && e.getClientRects().length, own = [...document.querySelectorAll('#gc-est-bar>button')].find(b => /All estimates/.test(b.textContent)); const at = document.elementFromPoint(40, 28), b = v(own) ? own : at && at.closest('button,a,[role=button]') || at; if (!b) return ''; b.click(); return (b.id || b.className) + ' ' + b.textContent.trim(); });
    const back = await H.waitFor(A, () => { const l = document.querySelector('#gc-est3-list'), e = window._gcEST3.list().find(x => x.id === 'E1'); return l && l.getClientRects().length && !document.getElementById('gc-est-bar').getClientRects().length ? (e && e.lines || []).length : 0; }, null, 6000);
    ok(back === 2, 'Back goes to the estimates list, nothing lost', [how, back, await A.ev(() => window._view || location.hash)]);
  }
} catch (e) { ok(false, 'the run finished', String(e && e.stack || e)); }
console.log('\nESTPAGE ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
