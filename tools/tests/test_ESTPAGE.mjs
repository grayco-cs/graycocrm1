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
    ok(L.btns.length <= 4 && ['All estimates', 'Send', 'PDF', 'More'].every(w => L.btns.some(b => b.includes(w))), 'only Send, PDF and More (and the way back)', L.btns);
    ok(!L.dim.length, 'every word on the bar is easy to read', L.dim);
    ok(L.pads.type >= 10 && (L.pads.strip === null || L.pads.strip >= 10), 'the boxes have their spacing', L.pads);
    ok(!L.twice, 'no second top strip', L.twice);
    ok(L.seen[0] && L.seen[1] && L.seen[2] < 130, 'the name is on the screen, nothing covers it', L.seen); ok(L.edit === 'solid', 'the Edit button by "Bidding to" looks like the others', L.edit);
    ok(!L.off.length && L.wide <= 1, 'nothing runs off the side', [L.off, L.wide]);
    /* patch ESTSIMPLE (owner 12/22: "way too much going on here, simplify" · "don't have that autosave is on thing"): used like an estimator */
    const see = () => A.ev(() => { const v = e => !!e && e.getClientRects().length > 0, $ = i => document.getElementById(i); const o = document.getElementById('gc-est-overlay');
      return { ids: ['ej-name', 'ej-gc', 'ej-cphone', 'ej-address', 'ej-due', 'nl-desc', 'nl-qty', 'nl-cost'].filter(i => !v($(i))), folded: ['ej-num', 'ej-est', 'ej-status', 'ej-type', 'ej-po', 'job-mb', 'nl-mult', 'bi-panel', 'gc-lb-panel', 'gc-own-paste'].filter(i => v($(i))), heads: [...o.querySelectorAll('.ep-h')].filter(v).map(e => e.innerText.replace(/\s+/g, ' ')),
        words: /autosave|saves by itself|saved ✓|price log sav/i.test(o.innerText) || [...document.querySelectorAll('body *')].some(e => !e.children.length && /shared with the company/.test(e.textContent) && v(e) && e.tagName !== 'SCRIPT'), line: [...document.querySelector('#est-lines .el[data-lineid]').querySelectorAll('input,select')].filter(v).length, total: ($('est-summary') || {}).innerText, tabs: Math.round(o.querySelector('.tabs').getBoundingClientRect().height), n: [...o.querySelectorAll('button')].filter(v).length }; });
    const had = await A.ev(() => window._gcEST3.list().find(x => x.id === 'E1').lines.length);   /* the phone opens what the computer saved */
    let q = await see(); console.log('  (' + q.n + ' buttons on the page)');
    ok(!q.ids.length, 'the job, address, due date and add-a-line boxes show', q.ids); ok(!q.folded.length, 'the rest is folded', q.folded); ok(!q.words, 'nothing about autosave', q.words);
    const out = await A.ev(() => [...document.querySelectorAll('#est-lines .elm')].map(e => { const r = e.getBoundingClientRect(); return [...e.children].filter(c => c.getClientRects().length && c.scrollWidth && c.getBoundingClientRect().left + Math.max(c.scrollWidth, c.offsetWidth) > r.right + 1).map(c => c.textContent.trim().slice(0, 20)); }).flat()); ok(!out.length, 'nothing in a line runs past its box', out);
    ok(q.heads.some(h => /Estimate type Residential/.test(h)) && q.heads.some(h => /More job details Draft/.test(h)) && q.heads.some(h => /^Pricing /.test(h)), 'each closed line says what is set', q.heads);
    ok(q.line === 2, 'a line shows how many and its cost', q.line); ok(/Total charge/.test(q.total) && !/By category/i.test(q.total), 'the total shows, the breakdown is folded', q.total); ok(q.tabs < 70, 'the tabs are one row', q.tabs);
    const tap = sel => A.ev(q => { const b = document.querySelector(q); if (!b) return false; b.click(); return true; }, sel), nap = ms => new Promise(r => setTimeout(r, ms));
    await tap('#gc-est3-acts [data-a="more"]'); await nap(300);
    const menu = await A.ev(() => { const m = document.getElementById('gc-est3-more'), r = m && m.getBoundingClientRect(); return m ? { t: [...m.querySelectorAll('button')].map(b => b.firstChild.textContent), in: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth } : null; });
    await A.page().screenshot({ path: path.join(SHOTS, 'estpage_' + nm + '_more.png') }).catch(() => {});
    ok(menu && menu.in && ['New estimate', 'Duplicate', 'Send as a bid', 'bidding to', 'Materials', 'Bid items', 'Low-bid', 'Paste', 'bid portal', 'Quick Build', 'Print', 'Delete'].every(w => menu.t.some(x => x.includes(w))), 'every other button is in More, and the menu fits', menu);
    await A.ev(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); await nap(200); ok(await A.ev(() => !document.getElementById('gc-est3-more')), 'More closes');
    await A.ev(() => window._gcEST3.open('E2')); await nap(1500); await A.ev(() => window._gcEST3.open('E1')); await H.waitFor(A, () => document.getElementById('ej-name').value === 'Sample E1' && !!document.querySelector('#est-lines .ep-ln'), null, 8000); await nap(800);
    await tap('#gc-est-overlay [data-ep-key="job"]'); await nap(150); const jd = await A.ev(() => ['ej-num', 'ej-est', 'ej-status', 'ej-type', 'ej-po'].filter(i => !document.getElementById(i).closest('.f').getClientRects().length).concat(document.querySelector('.ep-job').getAttribute('data-ep') === '1' ? [] : ['closed'])); ok(!jd.length, 'More job details opens them all', jd);
    await A.ev(() => { const e = document.getElementById('ej-po'); e.value = 'PO-77'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    await tap('#gc-est-overlay [data-ep-key="job"]'); await tap('#est-lines .ep-ln'); await nap(150);
    const ln = await A.ev(() => { const el = document.querySelector('#est-lines .el[data-lineid]'), v = e => !!e && e.getClientRects().length > 0; const i = [...el.querySelectorAll('input')].filter(v)[1]; i.value = '650'; i.dispatchEvent(new Event('change', { bubbles: true })); return [v(el.querySelector('.elb select')), v(el.querySelector('[data-bi-toggle]'))]; });
    ok(ln[0] && ln[1], '⋯ on a line opens its margin and Bid item', ln); await nap(500);
    ok(await A.ev(() => { const el = document.querySelector('#est-lines .el[data-lineid]'); return el.hasAttribute('data-ep-on') && el.querySelector('.elb').getClientRects().length > 0; }), 'the line stays open after a price is changed');
    await A.ev(() => { const s = (i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; s('nl-desc', 'Ridge vent'); s('nl-qty', '2'); s('nl-cost', '40'); [...document.querySelectorAll('#add-line-form .btn')].find(b => /Add line/.test(b.textContent)).click(); });
    await tap('#gc-est-overlay [data-ep-key="type"]'); await nap(150); ok(await A.ev(() => document.querySelector('[data-etc-type="Commercial"]').getClientRects().length > 0), 'the estimate type can be changed here too'); await tap('[data-etc-type="Commercial"]'); await nap(1500);
    const com = await A.ev(() => { const v = e => !!e && e.getClientRects().length > 0; return { b: [...document.querySelectorAll('#gc-est3-acts button')].filter(v).map(b => b.textContent.trim()), strip: v(document.getElementById('gcbs-est-strip')), to: v(document.getElementById('ej-subto-company')) }; });
    ok(com.b.some(b => /Send bid/.test(b)) && com.b.length === 3 && com.strip && com.to, 'a commercial one: Send bid, who we bid to and the GC boxes show', com);
    await tap('#gc-est-overlay [data-ep-key="type"]'); await nap(100); await tap('[data-etc-type="Residential"]'); await nap(200);
    await A.ev(() => window._gcEST3.save && window._gcEST3.save()); await nap(1500);
    const kept = await A.ev(() => { const e = window._gcEST3.list().find(x => x.id === 'E1'); return { n: e.lines.length, c: e.lines.map(l => l.cost).sort((a, b) => a - b), po: e.po || e.poNum || JSON.stringify(e).includes('PO-77') }; });
    ok(kept.n === had + 1 && kept.c.includes(650) && kept.c.includes(40) && kept.po, 'all of it saved', kept);
    if (nm === 'computer') { await A.ev(() => { window.__un = window._gcUnsent; window._gcUnsent = () => [{ key: 'estimates' }]; }); ok(await H.waitFor(A, () => /Not sent to the CRM yet/.test((document.getElementById('gc-rp-saved') || {}).textContent || ''), null, 45000), 'a save that does not land says so'); await A.ev(() => { window._gcUnsent = window.__un; }); }
    /* the way back: the list again, the estimate still there with its lines */
    const how = await A.ev(() => { const v = e => e && e.getClientRects().length, own = [...document.querySelectorAll('#gc-est-bar>button')].find(b => /All estimates/.test(b.textContent)); const at = document.elementFromPoint(40, 28), b = v(own) ? own : at && at.closest('button,a,[role=button]') || at; if (!b) return ''; b.click(); return (b.id || b.className) + ' ' + b.textContent.trim(); });
    const back = await H.waitFor(A, () => { const l = document.querySelector('#gc-est3-list'), e = window._gcEST3.list().find(x => x.id === 'E1'); return l && l.getClientRects().length && !document.getElementById('gc-est-bar').getClientRects().length ? (e && e.lines || []).length : 0; }, null, 6000);
    ok(back === had + 1, 'Back goes to the estimates list, nothing lost', [how, back, await A.ev(() => window._view || location.hash)]);
  }
} catch (e) { ok(false, 'the run finished', String(e && e.stack || e)); }
console.log('\nESTPAGE ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
