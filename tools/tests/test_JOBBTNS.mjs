// test_JOBBTNS.mjs <build-dir> — patch JOBBTNS (weekly role sweep, 12/7): dead taps and a page error on the estimator's phone
// Job page, and desk lag on 📐 PlanBuilder / ◫ Projects / ▥ Invoices. Offline harness, made-up data only.
//   A. an estimator on an iPhone (390x844, touch):
//      · 📈 Update Progress opened again while the first copy is still in the page (the phone's Home / ‹ Back leaves it there):
//        one copy; a tap on 25% moves THAT copy's number (it moved the hidden copy's: a dead tap);
//      · ✏️ Job info opened again the same way: one copy; 📲 Text Address hands the phone an sms: link; 💬 Post Update with
//        nothing typed says so in the page; with a line typed it posts it on the job;
//      · ✨ New change order after the ‹ Back helper took the form off the page: opens, no page error (was innerHTML of null);
//      · no blocking dialogs, no page errors.
//   B. the owner at a desk (1440x900, CPU x2, a company-sized made-up data set): the left menu's 📐 PlanBuilder opens with
//      no long task over 2 s (JB_PBMAX); ◫ Projects and ▥ Invoices answer a tap in under 1.5 s (JB_TAPMAX).
// Usage: node test_JOBBTNS.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs; JB_ONLY=A|B)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_JOBBTNS.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const ONLY = process.env.JB_ONLY || '';
const iso = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => iso(d).slice(0, 10);
const EST = 'est.jobbtns@grayco-cs.com', OWNER = 'owner.jobbtns@grayco-cs.com';
H.ACCOUNTS[EST] = { id: 'u-jbest', name: 'Demo Estimator', role: 'staff' };
H.ACCOUNTS[OWNER] = { id: 'u-jbown', name: 'Demo Owner', role: 'admin' };

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.1 Mobile/15E148 Safari/604.1';
/* the phone: an iPhone's user agent; a link the page hands the phone (tel: / sms:) is written down, not followed */
const PHONE_INIT = `(() => { try { localStorage.setItem('gc_help_welcomed', '1'); localStorage.setItem('gc_help_welcomed_at', String(Date.now() - 864e5)); } catch (e) {}   /* not the first day: no Welcome card */
  const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', ${JSON.stringify(IPHONE)}); d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5);
  window.__jbLinks = [];
  document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href') || ''; if (/^(tel|sms|mailto):/i.test(h)) { window.__jbLinks.push(h); e.preventDefault(); } }, true);
  try { const la = Location.prototype.assign; Location.prototype.assign = function(u){ if (/^(tel|sms|mailto):/i.test(u)) { window.__jbLinks.push(String(u)); return; } return la.call(this, u); }; } catch (e) {}
})()`;

function seedPhone(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Demo Owner', email: OWNER, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true, phone: '9015550102' }]);
  H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen Job', autoPO: 'C901', client: 'Demo Client', clientPhone: '9015550113', address: '1 Demo St, Memphis TN', pm: 'Demo Owner', estimator: 'Demo Estimator', status: 'active', type: 'Residential Reno', contract: 20000, contractSigned: true, pct: 0, createdAt: iso(9), updatedAt: iso(1) }]);
  H.cset('customers', [{ id: 'CU1', name: 'Demo Client', phone: '9015550113' }]);
  ['estimates', 'invs', 'expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'projectDocs'].forEach(k => H.cset(k, []));
}

/* B: the desk, measured the way DESKTAPS does (long tasks + Event Timing), with made-up company-sized data */
const CPU = +(process.env.JB_CPU || 2), PBMAX = +(process.env.JB_PBMAX || 2000), TAPMAX = +(process.env.JB_TAPMAX || 1500);
const DESK_INIT = `(() => { const Q = window.__jb = { lt: [], ev: [] };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) Q.lt.push({ t: e.startTime, ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) Q.ev.push({ n: e.name, t: e.startTime, ms: Math.round(e.duration) }); }).observe({ type: 'event', durationThreshold: 16, buffered: true }); } catch (e) {}
  Q.lf = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration > 700) Q.lf.push({ t: e.startTime, ms: Math.round(e.duration), s: (e.scripts || []).filter(x => x.duration > 100).map(x => x.invoker + '@' + x.sourceCharPosition + ' ' + Math.round(x.duration) + (x.forcedStyleAndLayoutDuration > 50 ? ' (forced layout ' + Math.round(x.forcedStyleAndLayoutDuration) + ')' : '')).concat(e.renderStart ? ['render ' + Math.round(e.startTime + e.duration - e.renderStart) + ' (style+layout ' + Math.round(e.startTime + e.duration - e.styleAndLayoutStart) + ')'] : []) }); }).observe({ type: 'long-animation-frame', buffered: true }); } catch (e) {}
})()`;
async function quietFor(pg, t0, minMs){   /* until no long task for 1 s (at most 20 s more) */
  const w0 = Date.now(); await sleep(minMs);
  while (Date.now() - w0 < minMs + 20000) { const last = await pg.evaluate(t => { const Q = window.__jb; if (!Q) return 1e9; const l = Q.lt.filter(x => x.t >= t); const e = l[l.length - 1]; return e ? performance.now() - (e.t + e.ms) : performance.now() - t; }, t0).catch(() => 1e9); if (last > 1000) break; await sleep(300); }
}
function seedDesk(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }]);
  const pj = [], es = [], iv = [], sc = [];
  for (let i = 0; i < 480; i++) pj.push({ id: 'PB' + i, name: 'Demo Job ' + i, client: 'Demo Client ' + i, address: i + ' Demo St', autoPO: 'A' + (100 + i), pm: 'Demo Owner', estimator: 'Demo Estimator', status: i % 3 ? 'completed' : 'active', contract: 10000 + i * 10, type: 'Residential Reno', createdAt: iso(i % 300), updatedAt: iso(i % 300) });
  for (let i = 0; i < 600; i++) es.push({ id: 'E' + i, name: 'Demo estimate ' + i, pid: 'PB' + (i % 480), status: i % 2 ? 'Sent' : 'Draft', lines: [{ id: 'l' + i, desc: 'Demo line', qty: 1, cost: 100, price: 150 }], totalCost: 100, totalCharge: 150, createdAt: iso(i % 200), updatedAt: iso(i % 200) });
  for (let i = 0; i < 900; i++) iv.push({ id: 'I' + i, type: i % 3 ? 'client' : 'sub', pid: 'PB' + (i % 480), client: 'Demo Client ' + (i % 480), invNum: String(7000 + i), amt: 1000 + i, date: day(i % 300), dueDate: day((i % 300) - 30), status: i % 2 ? 'paid' : 'sent' });
  for (let i = 0; i < 1000; i++) sc.push({ id: 'SB' + i, pid: 'PB' + (i % 480), date: day(60 - (i % 120)), title: 'Demo work ' + i });
  H.cset('projects', pj); H.cset('estimates', es); H.cset('invs', iv); H.cset('schedule', sc);
  ['expenses', 'leads', 'subs', 'vendors', 'punch', 'projectDocs', 'customers'].forEach(k => H.cset(k, []));
}

const OPEN = [];
try {
  /* ── A. the estimator's phone ── */
  if (ONLY !== 'B') {
    console.log('A. an estimator on an iPhone');
    seedPhone();
    const A = await H.computer('EstPhone', { build, mobile: true, init: PHONE_INIT }); OPEN.push(A);
    ok(await H.signIn(A, EST, 30000), 'the estimator signs in on the phone');
    await H.waitFor(A, () => (window._crm && window._crm.projects || []).some(p => p && p.id === 'P1') && typeof window._gcOpenFieldProgress === 'function' && typeof window._gcOpenJobProfile === 'function' && window.gcAddCO, null, 90000);
    await sleep(2500);
    const pg = A.page();
    const visTap = async (sel) => {   /* a finger on the visible one (the last in the page when there are two) */
      const at = await A.ev(s => { const l = [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }); const e = l[l.length - 1]; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
      if (!at) return false; await pg.touchscreen.tap(at.x, at.y); return true;
    };

    // 📈 Update Progress, opened again while the first copy is in the page
    await A.ev(() => window._gcOpenFieldProgress('P1')); await sleep(1200);
    await A.ev(() => window._gcOpenFieldProgress('P1')); await sleep(1500);
    const pc = await A.ev(() => ({ n: document.querySelectorAll('[id="_fpPctBig"]').length, big: [...document.querySelectorAll('[id="_fpPctBig"]')].map(e => e.textContent) }));
    ok(pc.n === 1, '📈 Update Progress opened again: one copy in the page (the earlier one is replaced)', pc);
    ok(await visTap('._fpQuick[data-v="25"]'), '… the 25% button is there'); await sleep(700);
    const pc2 = await A.ev(() => { const b = [...document.querySelectorAll('[id="_fpPctBig"]')]; const v = b.filter(e => e.getBoundingClientRect().height > 0); return { shown: v.map(e => e.textContent), bar: (document.getElementById('_fpBar') || {}).style ? document.getElementById('_fpBar').style.width : '' }; });
    ok(pc2.shown.length === 1 && pc2.shown[0] === '25' && pc2.bar === '25%', '… a tap on 25% moves the number and bar on the screen (was a dead tap)', pc2);
    await A.ev(() => document.querySelectorAll('[data-gc-fprog]').forEach(o => o.remove()));

    // ✏️ Job info, opened again the same way
    await A.ev(() => window._gcOpenJobProfile('P1')); await sleep(1500);
    await A.ev(() => window._gcOpenJobProfile('P1')); await sleep(2000);
    const jc = await A.ev(() => ({ ta: document.querySelectorAll('[id="_jpTextAddr"]').length, up: document.querySelectorAll('[id="_jpUpdateSave"]').length, box: document.querySelectorAll('[id="_jpUpdateText"]').length }));
    ok(jc.ta === 1 && jc.up === 1 && jc.box === 1, '✏️ Job info opened again: one copy (Text Address, Post Update and its box once each)', jc);
    const l0 = await A.ev(() => window.__jbLinks.length);
    ok(await visTap('#_jpTextAddr'), '… 📲 Text Address is there'); await sleep(800);
    const links = await A.ev(n => window.__jbLinks.slice(n), l0);
    ok(links.length === 1 && /^sms:/.test(links[0]) && /Demo%20Kitchen%20Job/.test(links[0]) && /1%20Demo%20St/.test(links[0]), '… a tap hands the phone a text message with the job and its address (was a dead tap)', links);
    ok(await visTap('#_jpUpdateSave'), '… 💬 Post Update is there'); await sleep(700);
    const hint = await A.ev(() => { const h = document.getElementById('_jpUpdateHint'); return { t: h ? h.textContent : '', vis: !!(h && h.getBoundingClientRect().height > 0), focus: document.activeElement && document.activeElement.id }; });
    ok(/Type the update first/.test(hint.t) && hint.vis, '… with nothing typed it says "Type the update first" in the page (was a dead tap)', hint);
    await pg.locator('#_jpUpdateText').fill('Demo update from the phone');
    await A.ev(() => { window.__jbBtn = []; const t0 = Date.now(); (function look(){ const b = document.getElementById('_jpUpdateSave'); if (b) window.__jbBtn.push(b.textContent); if (Date.now() - t0 < 6000) requestAnimationFrame(look); })(); });   /* "✓ Posted" shows for 0.9 s: every frame's text */
    ok(await visTap('#_jpUpdateSave'), '… typed, then Post Update'); await sleep(1500);
    const posted = await A.ev(() => ({ btn: window.__jbBtn, on: ((window._crm.projects || []).find(p => p.id === 'P1') || {}).updates }));
    ok(posted.btn.some(x => /Posted/.test(x)) && Array.isArray(posted.on) && posted.on.some(u => u && u.text === 'Demo update from the phone'), '… "✓ Posted" and the update is on the job', posted);
    await A.ev(() => document.querySelectorAll('[data-gc-jprof]').forEach(o => o.remove()));

    // ✨ New change order after the ‹ Back helper took the form off the page
    const e0 = A.errs.length;
    await A.ev(() => window.gcAddCO.open('P1', 'Demo Kitchen Job', 'C901', 'Demo Client', 'Demo Owner')); await sleep(800);
    ok(await A.ev(() => { const o = document.getElementById('gc-addco-overlay'); return !!(o && o.classList.contains('visible') && document.getElementById('gc-co-desc')); }), '✨ New change order: the form opens');
    await A.ev(() => { const o = document.getElementById('gc-addco-overlay'); o.classList.remove('visible'); o.remove(); });   /* what the ‹ Back helper does to a screen whose own close did not hide it */
    await sleep(400);
    const r2 = await A.ev(() => { try { window.gcAddCO.open('P1', 'Demo Kitchen Job', 'C901', 'Demo Client', 'Demo Owner'); return 'ok'; } catch (e) { return String(e && e.message || e); } }); await sleep(800);
    const co = await A.ev(() => { const o = document.getElementById('gc-addco-overlay'); const d = document.getElementById('gc-co-desc'); return { on: !!(o && o.isConnected && o.classList.contains('visible')), desc: !!(d && d.getBoundingClientRect().height > 0), title: o ? /Add Change Order/.test(o.textContent) : false }; });
    ok(r2 === 'ok' && co.on && co.desc && co.title, '… opened again after the ‹ Back helper took it off the page: it opens (was "innerHTML of null")', { r2, co });
    ok(A.errs.length === e0, '… no page error', A.errs.slice(e0));
    await A.ev(() => window.gcAddCO.close());
    ok(!A.dialogs.length, 'no blocking dialogs (alert / confirm / prompt / leave page)', A.dialogs);
    const errs = A.errs.filter(e => !/ResizeObserver/.test(e) && !/unstable_scheduleCallback.*react-dom\.production/.test(e));
    ok(!errs.length, 'no page errors', errs.slice(0, 4));
    await A.close(); OPEN.pop();
  }
  /* ── B. the owner at a desk: 📐 PlanBuilder, ◫ Projects, ▥ Invoices ── */
  if (ONLY !== 'A') {
    console.log('B. the owner at a desk (1440x900, CPU x' + CPU + ', made-up data: 480 jobs, 900 invoices, 600 estimates)');
    seedDesk();
    const B = await H.computer('Desk', { build, viewport: { width: 1440, height: 900 }, init: [DESK_INIT] }); OPEN.push(B);
    const pg = B.page(), cdp = await B.ctx.newCDPSession(pg);
    ok(await H.signIn(B, OWNER, 90000), 'the owner signs in at a desk');
    await H.waitFor(B, () => typeof window._setView === 'function' && !!document.querySelector('#root *') && (window._crm && window._crm.invoices || []).length > 100, null, 180000);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    await quietFor(pg, 0, 30000);
    const menuAt = (rx) => pg.evaluate(rxs => { const rx = new RegExp(rxs); const e = [...document.querySelectorAll('aside nav button, aside nav [role=button], aside nav a[href], nav button, aside button')].find(x => rx.test((x.innerText || '').replace(/\s+/g, ' ').trim())); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const x = r.left + Math.min(r.width / 2, 80), y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return { x, y, covered: h && (h === e || e.contains(h)) ? '' : String(h && (h.id || h.className || h.tagName)).slice(0, 80) }; }, rx.source);
    const tapTab = async (rx, waitFn, waitArg) => {
      let at = null;   /* the menu is there and nothing (a start-up notice) is over it */
      for (let i = 0; i < 40; i++) { at = await menuAt(rx); if (at && !at.covered) break; if (at && at.covered) await pg.keyboard.press('Escape').catch(() => {}); await sleep(1500); }
      if (!at || at.covered) return at && { covered: at.covered };
      const t0 = await pg.evaluate(() => performance.now()); await pg.mouse.click(at.x, at.y);
      if (waitFn) await H.waitFor(B, waitFn, waitArg, 240000).catch(() => {});
      await quietFor(pg, t0, 1500);
      return pg.evaluate(t => { const Q = window.__jb; const lt = Q.lt.filter(x => x.t >= t), ev = Q.ev.filter(x => x.t >= t - 5 && /^(click|pointerdown|pointerup|mousedown|mouseup)$/.test(x.n));
        return { worst: lt.reduce((a, b) => Math.max(a, b.ms), 0), n1s: lt.filter(x => x.ms > 1000).length, tap: ev.reduce((a, b) => Math.max(a, b.ms), 0), view: localStorage.getItem('grayco_view'), why: (Q.lf || []).filter(x => x.t >= t).map(x => x.ms + ' ' + x.s.join(', ')).slice(0, 4) }; }, t0);
    };
    // 📐 PlanBuilder: open it, until PlanBuilder has read the CRM prices (its first time in this browser)
    const pb = await tapTab(/^📐\s*PlanBuilder/, () => { try { const f = document.querySelector('#gc-pb-mount iframe'); return localStorage.getItem('pb.pref.pbest.autolinked') === 'true' && f && f.contentWindow && !!(f.contentWindow.PlanBuilder && f.contentWindow.PlanBuilder.crm && f.contentWindow.PlanBuilder.crm.found); } catch (e) { return false; } });
    ok(pb && pb.view === 'planbuilder', '📐 PlanBuilder: the tab opens', pb);
    ok(pb && pb.worst <= PBMAX, `… no long task over ${PBMAX} ms while it opens and reads the CRM prices (was 8.5-13 s, its first price match)`, pb);
    const st = await pg.evaluate(() => { let cat = []; try { cat = JSON.parse(localStorage.getItem('pb.catalog.v1') || '[]'); } catch (e) {} const f = document.querySelector('#gc-pb-mount iframe');
      return { done: localStorage.getItem('pb.pref.pbest.autolinked'), n: cat.length, links: cat.filter(p => p && p.crm).reduce((a, p) => a + ['mat', 'lab'].filter(k => p.crm[k] && p.crm[k].auto).length, 0), frame: !!f };
    });
    ok(st.done === 'true' && st.n > 100 && st.links > 0 && st.frame, '… PlanBuilder is on the page with its products matched to the CRM prices (done once, remembered)', st);
    // the same matches PlanBuilder makes itself: its own modules on the same price data, outside the page
    try {
      const page = await pg.evaluate(() => window._gcPBEST.priceData());
      const PBD = path.join(path.resolve(build), 'planbuilder');
      const C = await import(pathToFileURL(path.join(PBD, 'js/crm.js')).href), K = await import(pathToFileURL(path.join(PBD, 'js/catalog.js')).href);
      const base = JSON.parse(fs.readFileSync(path.join(PBD, 'data/crm-products.json'), 'utf8'));
      const crm = C.buildCRM({ rateBook: page.rateBook || [], custom: page.custom || [], edits: page.edits || {}, laborRates: page.laborRates || [], settings: page.settings || null }, base, true);
      const want = {}; K.DEFAULT_CATALOG.forEach(p => { if (p.category === 'furniture') return; ['mat', 'lab'].forEach(k => { const l = C.autoLink(p, crm, k); if (l) want[p.id + '|' + k] = l.key; }); });
      const got = await pg.evaluate(() => { const o = {}; JSON.parse(localStorage.getItem('pb.catalog.v1') || '[]').forEach(p => { if (p && p.crm) ['mat', 'lab'].forEach(k => { if (p.crm[k] && p.crm[k].auto) o[p.id + '|' + k] = p.crm[k].key; }); }); return o; });
      const diff = Object.keys(Object.assign({}, want, got)).filter(k => want[k] !== got[k]);
      ok(Object.keys(want).length > 0 && !diff.length, `… the same ${Object.keys(want).length} matches PlanBuilder's own first read makes`, diff.slice(0, 6).map(k => [k, want[k], got[k]]));
    } catch (e) { ok(false, '… the same matches PlanBuilder makes (could not compare)', String(e && e.message || e)); }
    // ◫ Projects and ▥ Invoices: a tap answers
    const pj = await tapTab(/^◫\s*Projects/);
    ok(pj && pj.view === 'projects' && pj.tap > 0 && pj.tap < TAPMAX, `◫ Projects: the tap answers in under ${TAPMAX} ms (was 1.7-4.5 s)`, pj);
    const iv = await tapTab(/^▥\s*Invoices/);
    ok(iv && iv.view === 'invoices' && iv.tap > 0 && iv.tap < TAPMAX, `▥ Invoices: the tap answers in under ${TAPMAX} ms (was 1.3-3.3 s)`, iv);
    const errs = B.errs.filter(e => !/ResizeObserver/.test(e) && !/unstable_scheduleCallback.*react-dom\.production/.test(e));
    ok(!errs.length, 'no page errors', errs.slice(0, 4));
    ok(!B.dialogs.length, 'no blocking dialogs', B.dialogs);
    await B.close(); OPEN.pop();
  }
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const c of OPEN) await c.close().catch(() => {});
console.log((fail ? 'FAILED ' : 'PASSED ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
