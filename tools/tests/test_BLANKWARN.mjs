// test_BLANKWARN.mjs <build-dir> — patch BLANKWARN (owner 12/16, iPhone, staff phone app on "Pick a Job"): a white box with only ⚠,
// an empty white pill by the Menu tab, and the gold "❓ Bid questions" chip floating over the job cards.
// Root cause: the phone app's light theme (PHONEUI) turns every dark-blue (#0f2440 / #0a1628) box white but only darkened the white text of
// its children — a dark-blue toast / pill whose OWN text is white ("⚠ …", "Updating…") became white on white: only the colour ⚠ emoji showed.
//   A. node: the patch is in index.html once, tools/phoneui_block.html carries the light-theme fix too; the patch is idempotent.
//   B. owner on an iPhone (390x844, safe-area insets, standalone / Home Screen app), Jobs tab:
//      · no visible floating toast / pill / notice has text the same colour as its background (every one reads), none is icon-only;
//      · the "Updating…" pill (CTRFIX2) reads, and is off the bottom bar (not on the Menu tab) and off the cards;
//      · a dark-blue app toast ("⚠ Could not save …", built the way the app builds them) reads; an icon-only notice never shows;
//      · ❓ Bid questions is docked in the picker header: it overlaps no job card and nothing covers the job list;
//      · no page errors.
// Usage: node test_BLANKWARN.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const build = process.argv[2];
if (!build) { console.error('usage: node test_BLANKWARN.mjs <dir with index.html>'); process.exit(2); }
const HARNESS = process.env.GC_HARNESS || path.resolve(build) + '/tools/tests/lib/wN/harness_N.mjs';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SHOTS = process.env.GC_SHOTS || (process.env.TMPDIR || '/tmp') + '/blankwarn/';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

console.log('A. node');
{
  const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(t.split('if (W.__GC_PATCH_BLANKWARN__) return;').length === 2, 'the BLANKWARN block is in index.html once');
  const SELF = '[style*="background: rgb(15, 36, 64)"][style*="color: rgb(255, 255, 255)"]:not(button)';
  ok(t.includes(SELF), 'the light theme darkens a dark-blue box\'s own white text');
  const src = path.join(build, 'tools', 'phoneui_block.html');
  if (fs.existsSync(src)) ok(fs.readFileSync(src, 'utf8').includes(SELF), 'tools/phoneui_block.html carries it too');
  ok(!/position:fixed;left:12px;bottom:calc\(84px \+ env\(safe-area-inset-bottom,0px\)\);z-index:99990/.test(t), 'the ❓ Bid questions chip no longer floats over the list');
}

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
  const pr = [];
  for (let i = 0; i < 10; i++) pr.push({ id: 'P' + i, po: 'PO-' + i, name: 'Sample Job ' + i, client: 'Sample Customer ' + i, address: i + ' Sample St', pm: 'Demo Owner', status: 'Active', type: 'Remodel', contract: 1000, contractSigned: true, updatedAt: ago(i) });
  H.cset('projects', pr);
  for (const k of ['leads', 'vendors', 'subs', 'projectDocs', 'punch', 'timesheets', 'schedule']) H.cset(k, []);
  H.onFn('subportal', () => ({ ok: true, data: { questions: [{ id: 'q1', jobId: 'j1', q: 'Which paint?', answer: '' }], jobs: [{ id: 'j1', title: 'Sample bid' }], planreqs: [] } }));
}
const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
/* the Home Screen app: navigator.standalone and (display-mode: standalone) */
const INIT = `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => ${JSON.stringify(IPH)} }); Object.defineProperty(navigator, 'standalone', { get: () => true });
  const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode: *standalone/.test(q) ? { matches: true, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } } : mm(q); } catch (e) {} })()`;

/* every visible floating thing over the page that is not a page / the bottom bar: its text, colours, rectangle */
const FLOATS = () => {
  const lum = c => { const m = String(c).match(/[\d.]+/g); if (!m) return null; const [r, g, b] = m.slice(0, 3).map(v => { v = +v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return { L: 0.2126 * r + 0.7152 * g + 0.0722 * b, a: m.length > 3 ? +m[3] : 1 }; };
  const bgOf = e => { for (let x = e; x; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; const l = lum(b); if (l && l.a > 0.5) return b; } return 'rgb(255, 255, 255)'; };
  const out = [];
  document.querySelectorAll('body *').forEach(e => {
    const s = getComputedStyle(e); if (s.position !== 'fixed') return;
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.1) return;
    if (e.matches('#_gcJobPick,#_gcJobDash,#gc-fh-tabs,#gc-fh-tabs *,.gc-pu-page,#_v,#gc-pu-sat') || e.closest('#gc-fh-tabs')) return;
    const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
    const txt = (e.innerText || '').replace(/\s+/g, ' ').trim();
    const words = txt.replace(/[☀-➿️\u{1f000}-\u{1faff}\s•·.…!?]/gu, '');
    /* the colour of the words: the first text-bearing element inside */
    let te = null; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (n.nodeValue.replace(/[☀-➿️\u{1f000}-\u{1faff}\s]/gu, '').length) { te = n.parentElement; break; } }
    const fg = te ? getComputedStyle(te).color : s.color, bg = te ? bgOf(te) : bgOf(e);
    const a = lum(fg), b = lum(bg); const cr = a && b ? (Math.max(a.L, b.L) + 0.05) / (Math.min(a.L, b.L) + 0.05) : 21;
    out.push({ id: e.id, cls: String(e.className).slice(0, 40), txt: txt.slice(0, 60), words: words.length, fg, bg, cr: Math.round(cr * 10) / 10, r: [r.left, r.top, r.right, r.bottom].map(Math.round), hasImg: !!e.querySelector('img,svg,canvas,input,video'), btn: e.matches('button,a,[role=button]') });
  });
  return out;
};

const OPEN = [];
try {
  seed();
  console.log('B. owner on an iPhone (Home Screen app), Pick a Job');
  const c = await H.computer('OWNER', { build, mobile: true, init: INIT }); OPEN.push(c);
  try { const cdp = await c.ctx.newCDPSession(c.page()); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } }); await c.goto(); } catch (e) { console.log('    (no safe-area override: ' + String(e).slice(0, 80) + ')'); }
  ok(await H.signIn(c, ADMIN, 20000), 'signs in');
  for (let i = 0, last = -1; i < 20; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  ok(!!(await H.waitFor(c, () => !!document.querySelector('#gc-fh-tabs [data-t]') && (window._crm && window._crm.projects || []).length >= 10, null, 60000)), 'the phone app opens with the bottom bar');
  /* the whole page is in (a 30 MB page keeps parsing after the app is on screen; a reload starts it again) */
  for (let i = 0; i < 6; i++) { await H.waitFor(c, () => document.readyState === 'complete', null, 90000).catch(() => {}); const o1 = await c.ev(() => performance.timeOrigin).catch(() => -1); await sleep(3000); const o2 = await c.ev(() => document.readyState === 'complete' ? performance.timeOrigin : -2).catch(() => -3); if (o1 === o2 && o1 > 0) break; }
  await H.waitFor(c, () => !!document.querySelector('#gc-fh-tabs [data-t]'), null, 45000);
  await sleep(2000);
  await c.ev(() => { const t = document.querySelector('#gc-fh-tabs [data-t="jobs"]'); if (t) t.click(); });
  await H.waitFor(c, () => document.querySelectorAll('#_gcJobPick ._jpItem').length >= 10, null, 20000);
  await c.ev(() => window._gcSubHub && window._gcSubHub.loadBidQ()).catch(() => {});
  await H.waitFor(c, () => !!document.getElementById('gcsub-bidq-btn'), null, 15000);
  /* the "Updating…" pill CTRFIX2 shows while this copy is behind the live build (made here so the test does not depend on timing) */
  ok(await c.ev(() => document.readyState === 'complete'), 'the whole page has loaded', await c.ev(() => ({ rs: document.readyState, bw: !!window.__GC_PATCH_BLANKWARN__ })));
  await c.ev(() => { const o = document.getElementById('gc-ctr-updating'); if (o) o.remove(); { const n = document.createElement('div'); n.id = 'gc-ctr-updating'; n.setAttribute('data-gc-keep', '1'); n.setAttribute('role', 'status'); n.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483646;background:#0f2440;color:#fff;padding:6px 12px;border-radius:999px;font:600 12px/1.3 -apple-system,Segoe UI,Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25)'; n.textContent = 'Updating…'; document.body.appendChild(n); } });
  /* a dark-blue app toast built the way the app builds them (AWAY, file notice, reload ask …) */
  await c.ev(() => { const d = document.createElement('div'); d.id = 'bw-test-toast'; d.setAttribute('data-gc-keep', '1'); d.textContent = '⚠ Could not save — try again.'; d.style.cssText = 'position:fixed;bottom:84px;left:50%;transform:translateX(-50%);background:#0f2440;color:#fff;padding:10px 16px;border-radius:10px;z-index:2147483600;font:600 14px Inter,Arial,sans-serif;max-width:92vw'; document.body.appendChild(d); });
  /* an icon-only notice (a message lost somewhere) */
  await c.ev(() => { const d = document.createElement('div'); d.id = 'bw-test-empty'; d.setAttribute('role', 'status'); d.setAttribute('data-gc-keep', '1'); d.textContent = '⚠️ '; d.style.cssText = 'position:fixed;top:40%;left:50%;transform:translateX(-50%);background:#fff;color:#0f172a;padding:14px 18px;border-radius:12px;z-index:2147483600;min-width:120px;min-height:40px'; document.body.appendChild(d); });
  await sleep(1200);
  await c.page().screenshot({ path: SHOTS + 'blankwarn_jobs.png', timeout: 15000 }).catch(() => {});
  const F = await c.ev(FLOATS);
  const tTop = await c.ev(() => Math.round(document.getElementById('gc-fh-tabs').getBoundingClientRect().top));
  const unread = F.filter(f => f.words > 0 && f.cr < 3);
  ok(unread.length === 0, 'no floating toast / pill / notice is white on white (every one reads)', unread);
  const iconOnly = F.filter(f => f.words === 0 && !f.hasImg && !f.btn && f.txt.length > 0);   /* (an icon button — 🎤, 🔔 — is fine) */
  ok(iconOnly.length === 0, 'no floating box shows only an icon (⚠) with no words', iconOnly);
  ok(!F.some(f => f.id === 'bw-test-empty'), 'an icon-only notice never shows', F.filter(f => f.id === 'bw-test-empty'));
  const up = F.find(f => f.id === 'gc-ctr-updating');
  ok(up && up.cr >= 4.5 && /Updating/.test(up.txt), '"Updating…" reads (not an empty white pill)', up);
  ok(up && up.r[3] <= tTop, '"Updating…" is off the bottom bar (not on the Menu tab)', { up, tTop });
  const tt = F.find(f => f.id === 'bw-test-toast');
  ok(tt && tt.cr >= 4.5, 'a dark-blue "⚠ Could not save" toast reads on the phone app', tt);
  /* the bid questions chip and the job list */
  const B = await c.ev(() => {
    const b = document.getElementById('gcsub-bidq-btn'), pk = document.getElementById('_gcJobPick'); if (!b || !pk) return null;
    const br = b.getBoundingClientRect(), list = pk.lastElementChild;
    const cards = [...pk.querySelectorAll('._jpItem')].filter(x => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    const hit = cards.filter(x => { const r = x.getBoundingClientRect(); return !(r.right <= br.left || r.left >= br.right || r.bottom <= br.top || r.top >= br.bottom); }).map(x => x.getAttribute('data-id'));
    const tTop = document.getElementById('gc-fh-tabs').getBoundingClientRect().top;
    const covered = cards.filter(x => { const r = x.getBoundingClientRect(); const ys = [r.top + 8, (r.top + r.bottom) / 2, r.bottom - 8].filter(y => y > 0 && y < tTop - 2); return ys.some(y => [r.left + 10, (r.left + r.right) / 2, r.right - 10].some(xx => { const h = document.elementFromPoint(xx, y); return h && !x.contains(h); })); }).map(x => x.getAttribute('data-id'));
    const h = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
    return { pos: getComputedStyle(b).position, inHeader: pk.firstElementChild.contains(b), hit, covered, tap: !!h && b.contains(h), txt: b.textContent.trim(), n: cards.length };
  });
  ok(B && /Bid questions/.test(B.txt), '❓ Bid questions shows on Pick a Job', B);
  ok(B && B.hit.length === 0, '❓ Bid questions overlaps no job card', B);
  ok(B && B.inHeader && B.pos !== 'fixed', '❓ Bid questions is docked in the Pick a Job header', B);
  ok(B && B.tap, '❓ Bid questions takes a tap', B);
  /* scroll the list: still no card under the chip */
  await c.ev(() => { const l = document.getElementById('_gcJobPick').lastElementChild; l.scrollTop = 160; });
  await sleep(300);
  const B2 = await c.ev(() => { const b = document.getElementById('gcsub-bidq-btn'), br = b.getBoundingClientRect(); const cards = [...document.querySelectorAll('#_gcJobPick ._jpItem')]; const lr = document.getElementById('_gcJobPick').lastElementChild.getBoundingClientRect(); return cards.filter(x => { const q = x.getBoundingClientRect(), r = { left: q.left, right: q.right, top: Math.max(q.top, lr.top), bottom: Math.min(q.bottom, lr.bottom) }; if (r.bottom <= r.top) return false; return !(r.right <= br.left || r.left >= br.right || r.bottom <= br.top || r.top >= br.bottom); }).length; });   /* (the part of a card the list shows) */
  ok(B2 === 0, 'scrolled, still no job card under ❓ Bid questions', B2);
  await c.ev(() => { document.getElementById('_gcJobPick').lastElementChild.scrollTop = 0; ['bw-test-toast'].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); }); });
  await sleep(300);
  /* nothing blank or floating-by-mistake covers the cards: a real notice with words and its own buttons (a 📋 New To-Do card) may */
  const B3 = await c.ev(() => {
    const pk = document.getElementById('_gcJobPick'), tTop = document.getElementById('gc-fh-tabs').getBoundingClientRect().top, out = [];
    const root = h => { let x = h; while (x && x !== document.body && getComputedStyle(x).position !== 'fixed') x = x.parentElement; return x; };
    const real = r => !!r && r.querySelector('button') && (r.innerText || '').replace(/[^A-Za-z]/g, '').length >= 12 && !r.matches('#gcsub-bidq-btn,#gc-ctr-updating');
    [...pk.querySelectorAll('._jpItem')].forEach(x => { const r = x.getBoundingClientRect(); if (r.bottom <= 0 || r.top >= tTop) return;
      const ys = [r.top + 8, (r.top + r.bottom) / 2, Math.min(r.bottom, tTop) - 8].filter(y => y > r.top && y < tTop - 2);
      ys.forEach(y => [r.left + 10, (r.left + r.right) / 2, r.right - 10].forEach(xx => { const h = document.elementFromPoint(xx, y); if (!h || x.contains(h)) return; const rt = root(h); if (real(rt)) return; out.push(x.getAttribute('data-id') + ' ← ' + (rt && (rt.id || rt.className) || h.tagName)); })); });
    return [...new Set(out)];
  });
  ok(B3.length === 0, 'nothing covers the job list on Pick a Job', B3);
  ok(c.errs.length === 0, 'no page errors', c.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`\nBLANKWARN: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
