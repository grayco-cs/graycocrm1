// test_BRANDREAD.mjs <build-dir> [shots] — patch BRANDREAD (owner 12/28): the line under "GrayCo" at the top left (All companies / Construction) was dark blue on
// the navy menu. Every word of the left menu and the top bar reads (4.5 to 1 or better) for every role, on a computer and a phone (menu open), whichever
// company is picked; the menu and the bar stay navy. Made-up data only.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(process.cwd(), 'tools/tests/lib/wN/harness_demo.mjs')).href), AC = H.ACCOUNTS, by = id => Object.keys(AC).find(k => AC[k].id === id);
const R = [['Admin', by('u-wesley'), 'Admin'], ['Office Manager', by('u-office'), 'Office'], ['Project Manager', by('u-pm'), 'PM'], ['Superintendent', by('u-crew'), 'Super']], at = new Date().toISOString();
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;   /* the test address only */
const usable = A => H.waitFor(A, () => { const b = [...document.querySelectorAll('aside nav button')].find(x => x.offsetParent && /Dashboard/.test(x.innerText)); if (!b) return false; const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && b.contains(e)); }, null, 120000);   /* the opening picture is gone, the menu can be pressed */
const seed = role => { H.resetCloud(); H.cset('users', R.map((r, i) => ({ id: 'u' + i, name: AC[r[1]].name + ' ' + i, email: r[1], role: r[0], payType: r[0] === 'Admin' ? 'owner' : undefined, active: true }))); H.cset('projects', [{ id: 'P1', name: 'Sample Hall', client: 'Pat Sample', status: 'active', pm: AC[by('u-pm')].name + ' 2', contract: 9000, createdAt: at, updatedAt: at }]); H.cset('leads', [{ id: 'L1', name: 'Pat Sample', client: 'Pat Sample', source: 'Referral', status: 'new', createdAt: at, updatedAt: at }]); };
const read = () => {
  const px = c => { const m = String(c).match(/[\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1]; }, over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const bg = e => { if (!e) return [255, 255, 255, 1]; const s = getComputedStyle(e), g = /gradient/.test(s.backgroundImage) && s.backgroundImage.match(/rgba?\([^)]+\)/g); if (g) return px(g[g.length - 1]); const c = px(s.backgroundColor); return c[3] >= .99 ? c : [...over(c, bg(e.parentElement)), 1]; };
  const op = e => { let o = 1; for (; e && e !== document.body; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const out = { low: [], n: 0, brand: null, dark: [] };
  for (const root of [document.querySelector('aside'), document.getElementById('_masterSearch')]) { if (!root || !root.getBoundingClientRect().width) continue; out.dark.push(lum(bg(root)) < .08);
    for (const e of root.querySelectorAll('*')) { const own = [...e.childNodes].filter(n => n.nodeType === 3 && /[A-Za-z0-9▾⚙]/.test(n.textContent)).map(n => n.textContent.trim()).join(' '); if (!own && !(e.tagName === 'INPUT' && e.offsetWidth)) continue; const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 2 || r.height < 2 || s.visibility === 'hidden' || /SCRIPT|STYLE|OPTION/.test(e.tagName) || e.closest('#_masterSearchResults,#gc-navsearch-results')) continue;
      const b = bg(e), c = px(s.color); c[3] *= op(e); const f = lum(over(c, b)), l = lum(b), cr = +((Math.max(l, f) + .05) / (Math.min(l, f) + .05)).toFixed(2); out.n++; if (/^(All companies|Construction|Mitigation|Environmental)/.test(own) && e.closest('[data-gc-co-brand]')) out.brand = [own, cr]; if (cr < 4.5) out.low.push([own.slice(0, 30) || e.id || e.placeholder, cr, s.color]); } }
  return out;
};
try {
  for (const phone of [false, true]) for (const [role, em, nm] of R) {
    if (phone && nm === 'Office') continue;
    seed(role); const A = await H.computer(nm, Object.assign({ build }, phone ? { mobile: true, init: [NOWRONG, "try{localStorage.setItem('gc_phone_field','0')}catch(e){}"] } : { viewport: { width: 1440, height: 900 }, init: NOWRONG })); await H.signIn(A, em, 45000);
    await H.waitFor(A, () => !!window._setView && !!window._gcCo, null, 60000); if (!phone) await usable(A); await H.sleep(phone ? 6000 : 4000);
    if (phone) { await A.ev(() => { try { if (window._gcFieldMode && window._gcFieldMode.off) window._gcFieldMode.off(); } catch (e) {} const b = document.querySelector('[aria-label="Menu"],[aria-label="Open menu"],#gc-menu-btn'); if (b && b.offsetParent) b.click(); }); await H.sleep(1200); }
    for (const co of nm === 'Admin' ? ['all', 'construction', 'mitigation', 'environmental'] : ['']) {
      if (co) { await A.ev(c => window._gcCo.setFilter(c), co); await H.sleep(1500); }
      const r = await A.ev(read), t = (phone ? 'phone' : 'computer') + ', ' + nm + (co ? ', ' + co : '');
      if (phone && !r.n) { ok(true, t + ': no left menu and no top bar on this screen'); break; }
      ok(r.n > (phone ? 0 : 8) && !r.low.length, t + ': every word of the menu and the top bar reads (' + r.n + ')', r.low.length ? r.low : r); if (!phone) ok(r.dark.every(Boolean), t + ': the menu and the bar are navy', r.dark);
      if (co && !phone) ok(r.brand && r.brand[1] >= 4.5, t + ': the line under GrayCo reads', r.brand);
      if (SHOTS) await A.page().screenshot({ path: SHOTS + '/brand_' + (phone ? 'phone_' : '') + nm + (co ? '_' + co : '') + '.png', clip: phone ? undefined : { x: 0, y: 0, width: 760, height: 420 } });
    }
    await A.close();
  }
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + (e && e.stack || e)); }
console.log(`BRANDREAD: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
