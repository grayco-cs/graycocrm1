// test_LAGFIX.mjs <build-dir> — patch LAGFIX (training day 12/4): "Biffle clicked field view Annandale and it lagged back";
// the Projects page froze 12-51 s on Glenn's / Nick's computers; Biffle's iPhone re-saved whole lists every 1-2 minutes.
// Offline harness (harness_N), made-up data at the live office's size (counts / record shapes measured, content invented):
// 492 jobs, 2,273 job documents (483 of them copies of job records, QuickBooks / invoice entries, papers with a job, a few with
// the file inside), 84 estimates, 298 invoices, 131 subs, 129 vendors, 84 customers, 225 leads, 549 register rows, 62 schedule
// items, 1,500 office to-dos (~0.9 MB in localStorage), and the stale chunked copies the live cloud still has.
//   A. the desk (an estimator, like Glenn): Projects is opened and left open 75 s (the contact sync runs at 20 s and every 30 s,
//      the contract amounts from signed papers as the list is drawn): no main-thread task over 1.5 s;
//   B. the iPhone (a PM in GrayCo Field, like Biffle), CPU 4x slower: nothing is edited, a finger taps now and then for 3.5 min
//      after the open has settled: no synced list is uploaded again unchanged, no list goes up more than once, and the two
//      localStorage logs (gc_kept_log, gc_person_edits) are not rewritten every few seconds;
//   C. the same iPhone: the Annandale job is tapped on the Field home: its job page opens and stays (it does not jump back to
//      the home or to another job) for 12 s, and no task over 1.5 s blocks it;
//   D. no page errors, no blocking dialogs.
// Usage: node test_LAGFIX.mjs <dir with index.html>   (GC_HARNESS = harness_N.mjs; LAGFIX_ONLY=A, B, C or e.g. BC)
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_LAGFIX.mjs <dir with index.html>'); process.exit(2); }
const ONLY = process.env.LAGFIX_ONLY || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1500) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);

/* ── the world (made up; sizes and shapes as the live office has them) ── */
function world(){
  const ago = d => new Date(Date.now() - d * 864e5).toISOString();
  const day = d => ago(d).slice(0, 10);
  const pad = n => 'Demo text '.repeat(Math.ceil(n / 10)).slice(0, n);
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', active: true },
    { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Project Manager', payType: 'overhead_split', active: true },
    { id: 'u6', name: 'Demo PM', email: mail('u-pm'), role: 'Estimator', active: true },
    { id: 'u7', name: 'Office Demo', email: mail('u-office'), role: 'Office', active: true }]);
  const NP = 492, P = [];
  for (let i = 0; i < NP; i++) P.push({ id: 'P' + i, po: 'PO-' + (1000 + i), autoPO: 'D' + (100 + i), name: i === 7 ? 'Annandale Demo Remodel' : 'Demo Job ' + i, client: 'Demo Client ' + (i % 90), address: i + ' Demo St, Memphis TN',
    type: ['Residential Reno', 'Commercial Reno', 'Commercial TI'][i % 3], pm: i % 3 ? 'Demo Estimator' : 'Wesley Johnson', estimator: 'Demo PM', status: ['active', 'complete', 'estimating', 'Active', 'on_hold', 'Completed'][i % 6],
    contract: 1000 + i * 10, contractSigned: i % 2 === 0, created: day(300 - i % 300), jobYear: 2026, jobYearFrom: 'created', leadSource: 'Referral', commissionSource: 'company', source: 'manual',
    customerNotes: pad(120), ccamUrl: 'https://example.test/p/' + i, ccamId: 'cc' + i, _autoAssignChecked: true, clientPhone: '9015550' + String(100 + (i % 800)).padStart(3, '0'),
    notes: pad(300), scope: pad(400), checklist: Array.from({ length: 6 }, (_, k) => ({ id: 'c' + k, t: 'Step ' + k, done: k < 3 })), subs: i % 4 ? [] : ['SB' + (i % 131)],
    photos: [], crew: ['Demo Crew'], createdAt: ago(300 - i % 300), savedAt: ago(i % 30 + 1), updatedAt: ago(i % 30 + 1), startDate: day(20 - i % 40), endDate: day(-(i % 40)) });
  H.cset('projects', P);
  const D = [];
  for (let i = 0; i < 483; i++) D.push(Object.assign({}, P[i % NP], { savedAt: ago(i % 60 + 1), updatedAt: ago(i % 60 + 1) }));
  for (let i = 0; i < 455; i++) D.push({ id: 'QB' + i, _id: 'q' + i, type: 'expense', source: i % 2 ? 'QuickBooks' : 'quickbooks', category: 'Materials', desc: 'Demo expense ' + i, amt: 10 + i, date: day(i % 300), projPO: 'PO-' + (1000 + i % NP), projName: 'Demo Job ' + (i % NP), savedAt: ago(i % 90 + 1), updatedAt: ago(i % 90 + 1) });
  for (let i = 0; i < 221; i++) D.push({ id: 'SI' + i, type: 'sub', source: 'subinvoice', srcInvId: 'I' + i, status: 'paid', name: 'Demo Sub ' + (i % 131), amt: 100 + i, paidDate: day(i % 200), date: day(i % 200), projPO: 'PO-' + (1000 + i % NP), projName: 'Demo Job ' + (i % NP), projAddr: (i % NP) + ' Demo St', savedAt: ago(i % 90 + 1), updatedAt: ago(i % 90 + 1) });
  for (let i = 0; i < 403; i++) D.push({ id: 'CI' + i, type: i % 3 ? 'income' : 'client', source: 'clientinvoice', srcInvId: 'I' + (i % 298), status: 'paid', client: 'Demo Client ' + (i % 90), amt: 500 + i, date: day(i % 200), projPO: 'PO-' + (1000 + i % NP), projName: 'Demo Job ' + (i % NP), savedAt: ago(i % 90 + 1), updatedAt: ago(i % 90 + 1) });
  for (let i = 0; i < 711; i++) { const big = i % 120 === 0; D.push({ id: 'DOC' + i, pid: 'P' + (i < 62 ? 3 : (i % 134) * 3), name: 'Demo doc ' + i + (i % 9 === 0 ? ' signed contract' : '') + '.pdf', fileName: 'demo' + i + '.pdf', type: i % 3 ? 'application/pdf' : 'image/jpeg', source: ['companycam', 'zip-import', 'estimate_builder', 'manual'][i % 4], cat: ['Photos', 'Contracts', 'Permits', 'Estimates'][i % 4],
    date: day(i % 300), desc: pad(150), savedAt: ago(i % 100 + 1), updatedAt: ago(i % 100 + 1), url: 'https://example.test/f/' + i, data: big ? 'data:application/pdf;base64,' + 'QUJD'.repeat(9000) : undefined }); }
  H.cset('projectDocs', D);
  const L = (id, k) => ({ id, desc: 'Line ' + k, cost: 10 + k, qty: 2, type: k % 3 ? 'material' : 'labor', cat: 'Paint', mult: 'type' });
  const E = []; for (let i = 0; i < 84; i++) E.push({ id: 'E' + i, name: 'Demo Est ' + i, gc: 'Demo Client ' + i, pid: 'P' + i, status: 'Draft', savedAt: ago(i % 40 + 1), updatedAt: ago(i % 40 + 1), createdAt: ago(50), source: 'estimate_builder',
    lines: Array.from({ length: 25 }, (_, k) => L('l' + i + '_' + k, k)), scope: { text: pad(400) }, totalCost: 1000, totalCharge: 1500 });
  H.cset('estimates', E); H.cset('__est__gc_ests_v2', JSON.stringify(E));
  H.cset('invs', Array.from({ length: 298 }, (_, i) => ({ id: 'I' + i, type: i % 3 ? 'client' : 'sub', pid: 'P' + (i % NP), client: 'Demo Client ' + (i % 90), invNum: String(7000 + i), amt: 500 + i, date: day(i % 200), dueDate: day(i % 200 - 30), status: i % 3 ? 'paid' : 'sent', notes: pad(200), savedAt: ago(i % 50 + 1), updatedAt: ago(i % 50 + 1) })));
  const S = Array.from({ length: 131 }, (_, i) => ({ id: 'SB' + i, name: 'Demo Sub ' + i, company: 'Demo Sub Co ' + i, trade: ['Electrical', 'Plumbing', 'Flooring'][i % 3], isSub: true, notes: pad(200), savedAt: ago(i % 50 + 1), updatedAt: ago(i % 50 + 1) }));
  H.cset('subs', S); H.cset('vendors', S.slice(0, 129).map(x => Object.assign({}, x)));
  /* the customer record's phone differs from its jobs' phone (as on many live jobs): AUT1's contact sync files a to-do per job */
  H.cset('customers', Array.from({ length: 84 }, (_, i) => ({ id: 'CU' + i, name: 'Demo Client ' + i, phone: '9015551' + String(100 + i).padStart(3, '0'), notes: pad(300),savedAt: ago(i % 50 + 1), updatedAt: ago(i % 50 + 1) })));
  H.cset('leads', Array.from({ length: 225 }, (_, i) => ({ id: 'L' + i, name: 'Demo lead ' + i, client: 'Demo Lead ' + i, type: 'Residential Reno', stage: ['New Lead', 'Estimate Scheduled', 'Won', 'Lost'][i % 4], estimator: 'Demo Estimator', notes: pad(1500),
    activity: Array.from({ length: 8 }, (_, k) => ({ id: 'a' + i + '_' + k, at: ago(k + 1), text: pad(80) })), createdAt: ago(i % 90 + 1), savedAt: ago(i % 60 + 1), updatedAt: ago(i % 60 + 1) })));
  H.cset('gcAcctRegister', Array.from({ length: 549 }, (_, i) => ({ id: 'AR' + i, date: day(i % 300), desc: 'Demo entry ' + i, amt: 10 + i, cat: 'Materials', pid: 'P' + (i % NP), memo: pad(150) })));
  const T = new Date().toLocaleDateString('en-CA');
  H.cset('schedule', Array.from({ length: 62 }, (_, i) => ({ id: 'S' + i, pid: 'P' + i, projectId: 'P' + i, date: T, start: day(i % 10), end: day(i % 10 - 3), title: 'Demo work ' + i, crew: 'Demo Crew', assignee: 'Demo Estimator', type: 'work', scope: 'company' })));
  H.cset('expenses', Array.from({ length: 300 }, (_, i) => ({ id: 'X' + i, pid: 'P' + (i % NP), amt: 20 + i, date: day(i % 200), vendor: 'Demo Vendor', cat: 'Materials', desc: pad(100), savedAt: ago(i % 50 + 1), updatedAt: ago(i % 50 + 1) })));
  H.cset('gc_office_tasks', JSON.stringify(Array.from({ length: 1500 }, (_, i) => ({ id: 'T' + i, text: 'Demo task ' + i + ' ' + pad(300), done: i % 2 === 0, createdAt: ago(i % 60 + 1), updatedAt: ago(i % 60 + 1), assignee: 'Demo Estimator', pid: 'P' + (i % NP) }))));
  /* the stale chunked copies the live cloud still has next to the plain rows (Sept / Dec) */
  const ch = D.slice(0, 61).map(d => Object.assign({}, d, { updatedAt: '2026-09-20T00:00:00.000Z', name: (d.name || '') + ' (old)' }));
  H.cset('projectDocs__chunk0', ch.slice(0, 30)); H.cset('projectDocs__chunk1', ch.slice(30)); H.cset('projectDocs__manifest', { chunked: true, count: 2, total: 61, at: '2026-09-22T14:42:22.811Z' });
  H.cset('subs__chunk0', S.slice(0, 60)); H.cset('subs__chunk1', S.slice(60)); H.cset('subs__manifest', { chunked: true, count: 2, total: 131, at: '2026-12-01T18:38:08.370Z' });
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.1 Mobile/15E148 Safari/604.1';
const INIT = phone => `(() => {
  const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  if (${phone}) { d(Navigator.prototype, 'userAgent', ${JSON.stringify(IPHONE)}); d(Navigator.prototype, 'platform', 'iPhone'); d(Navigator.prototype, 'maxTouchPoints', 5); d(Navigator.prototype, 'standalone', true);
    const mm = window.matchMedia; window.matchMedia = function(q){ if (/display-mode:\\s*standalone/.test(q)) return { matches: true, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }; return mm.call(window, q); }; }
  const P = window.__lf = { lt: [], ls: {} };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) P.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  const si = Storage.prototype.setItem; Storage.prototype.setItem = function(k, v){ try { if (k === 'gc_kept_log' || k === 'gc_person_edits') { const o = P.ls[k] || (P.ls[k] = []); o.push([Math.round(performance.now()), String(v).length]); } } catch (e) {} return si.apply(this, arguments); };
})()`;
const LISTS = /^(projects|invs|estimates|expenses|schedule|subs|vendors|customers|leads|gcAcctRegister|projectDocs|cos|changeOrders|projectPayments|scopes|users)(__chunk\d+|__manifest)?$/;

/* ═════ A. the desk: Projects stays open ═════ */
if (!ONLY || ONLY.includes('A')) {
  console.log('== A. the desk: Projects open for 75 s');
  world();
  const A = await H.computer('desk', { build, init: INIT(false) });
  try {
    ok(await H.signIn(A, mail('u-pm'), 30000), 'an estimator signs in on a computer');
    await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 400 && typeof window._setView === 'function'), null, 120000);
    await sleep(3000);
    const t0 = await A.ev(() => { window._setView('projects'); return Math.round(performance.now()); });
    await sleep(75000);
    const r = await A.ev(t => ({ view: localStorage.getItem('grayco_view'), lt: window.__lf.lt.filter(x => x[0] >= t) }), t0);
    const worst = Math.max(0, ...r.lt.map(x => x[1]));
    console.log('    long tasks over 300 ms (s after open, ms): ' + JSON.stringify(r.lt.filter(x => x[1] > 300).map(x => [+((x[0] - t0) / 1000).toFixed(1), x[1]])));
    ok(r.view === 'projects', 'Projects is the page on screen', r.view);
    ok(worst < 1500, 'no main-thread task over 1.5 s while Projects is open (worst ' + worst + ' ms)', r.lt.filter(x => x[1] >= 1000));
    ok(!A.errs.length, 'no page errors (desk)', A.errs);
    ok(!A.dialogs.length, 'no blocking dialogs (desk)', A.dialogs);
  } finally { await A.close(); }
}

/* ═════ B + C. the iPhone, GrayCo Field ═════ */
if (!ONLY || ONLY.includes('B') || ONLY.includes('C')) {
  world();
  const A = await H.computer('phone', { build, mobile: true, init: INIT(true) });
  const page = A.page();
  try {
    ok(await H.signIn(A, mail('u-sbiffle'), 30000), 'a PM signs in on an iPhone');
    await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 400), null, 120000);
    await A.ev(() => { try { if (!document.documentElement.classList.contains('_fieldmode') && window._gcSetFieldMode) window._gcSetFieldMode(true); } catch (e) {} try { window._gcField && window._gcField.open(); } catch (e) {} });
    ok(!!(await H.waitFor(A, () => document.documentElement.classList.contains('_fieldmode') && !!document.querySelector('#_gcJobPick'), null, 60000)), 'GrayCo Field is open (home)');
    const cdp = await A.ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    /* the open settles: the first pulls / uploads of the open are done */
    await sleep(+(process.env.LAGFIX_SETTLE || 180000));
    /* the open's one-time catch-up (the register sweep posting paid invoices of the made-up data, invoice terms filled in)
       can take a few minutes on a slowed CPU: 3 minutes, then until no synced list has gone up for 75 s (at most 6 more) */
    { const s0 = Date.now(); while (Date.now() - s0 < 360000) { const lw = H.writes.filter(w => LISTS.test(w.key)).reduce((a, w) => Math.max(a, w.at), 0); if (Date.now() - lw > 75000) break; await sleep(5000); }
      console.log('    settled after ' + Math.round((Date.now() - s0) / 1000) + ' s more'); }

    if (!ONLY || ONLY.includes('B')) {
      console.log('== B. nothing edited for 3.5 minutes: nothing is uploaded again');
      const at = async l => console.log('    ' + l + ': ' + JSON.stringify(await A.ev(() => { return { url: location.pathname + location.search + location.hash, app: typeof window.idbGet === 'function', field: document.documentElement.classList.contains('_fieldmode'), home: !!document.querySelector('#_gcJobPick'), dialog: [...document.querySelectorAll('[role=dialog]')].filter(d => d.getBoundingClientRect().height > 50).map(d => d.getAttribute('aria-label') || d.id || 'dialog') }; })));
      await at('before the taps');
      /* "a person uses the phone now and then": a short swipe on the screen (touch events, never a click -- a tap lands on
         whatever is under it: a job card, the ＋ New project button, the test site's wrong-site bar) */
      let sw = 1;
      const swipe = async () => { sw = -sw; try { const y0 = 480; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: y0 }] });
        for (let k = 1; k <= 6; k++) { await sleep(16); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: y0 + sw * 12 * k }] }); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } catch (e) {} };
      const w0 = Date.now(), l0 = await A.ev(() => Math.round(performance.now()));
      for (let i = 0; i < 21; i++) { await sleep(10000); await swipe(); }
      await at('after the taps');
      const W = H.writes.filter(w => w.at >= w0 && LISTS.test(w.key));
      const by = {}; W.forEach(w => { const o = by[w.key] || (by[w.key] = { n: 0, same: 0, kb: 0 }); o.n++; o.same += w.same ? 1 : 0; o.kb += Math.round(w.len / 1024); });
      console.log('    synced-list uploads in 3.5 min: ' + JSON.stringify(by));
      ok(!W.some(w => w.same), 'no synced list is uploaded again unchanged', Object.keys(by).filter(k => by[k].same));
      ok(!Object.keys(by).some(k => by[k].n > 1), 'no synced list goes up more than once with nothing edited', by);
      if (Object.keys(by).some(k => by[k].n > 1)) for (const w of W.slice(0, 8)) {   /* what changed in each (made-up data) */
        const P = Array.isArray(w.prev) ? w.prev : [], N = Array.isArray(w.value) ? w.value : [], key = r => String(r && (r._id || r.id || r.srcInvId));
        const pm = new Map(P.map(r => [key(r), r])), ch = {}; let add = 0;
        for (const r of N) { const o = pm.get(key(r)); if (!o) { add++; continue; } for (const f of new Set([...Object.keys(o), ...Object.keys(r)])) if (JSON.stringify(o[f]) !== JSON.stringify(r[f])) ch[f] = (ch[f] || 0) + 1; }
        console.log('      ' + w.key + ' ' + P.length + ' -> ' + N.length + ' rows, new ' + add + ', fields changed ' + JSON.stringify(ch));
      }
      const ls = await A.ev(t => { const o = {}; Object.keys(window.__lf.ls).forEach(k => { const l = window.__lf.ls[k].filter(x => x[0] >= t); o[k] = { n: l.length, chars: l.reduce((a, x) => a + x[1], 0) }; }); return o; }, l0);
      console.log('    localStorage rewrites in 3.5 min: ' + JSON.stringify(ls));
      ok(!(ls.gc_kept_log && ls.gc_kept_log.n > 7), 'gc_kept_log is written at most every 30 s', ls.gc_kept_log);
      ok(!(ls.gc_person_edits && ls.gc_person_edits.n > 4), 'gc_person_edits is not rewritten every few seconds', ls.gc_person_edits);
      /* and a real edit still goes up (nothing above passes because saving stopped) */
      const e0 = Date.now(), mark = 'LAGFIX edit ' + e0;
      await swipe();
      await A.ev(async m => { const L = await window.idbGet('projects'); const j = L.find(x => x && x.id === 'P9'); j.notes = m; j.updatedAt = new Date().toISOString(); await window.idbSet('projects', L); }, mark);
      let up = null; for (let k = 0; k < 45 && !up; k++) { await sleep(2000); if (((H.cget('projects') || []).find(x => x && x.id === 'P9') || {}).notes === mark) up = { at: Date.now() }; }
      ok(!!up, 'a real edit (a job\'s notes) still uploads' + (up ? ' (' + Math.round((up.at - e0) / 1000) + ' s)' : ''));
    }

    if (!ONLY || ONLY.includes('C')) {
      console.log('== C. the Annandale job opens on the Field home and stays');
      await A.ev(() => { window.__lf.t2 = performance.now(); });
      const open = await A.ev(() => {
        const vis = e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 20 && getComputedStyle(e).visibility !== 'hidden'; };
        const c = [...document.querySelectorAll('#_gcJobPick [data-pid="P7"],#_gcJobPick [data-id="P7"],#_gcJobPick [data-job="P7"]')].filter(vis)
          .find(e => /Annandale/.test(e.textContent || '') && !e.closest('a'));
        if (c) { c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 30), how: c.tagName + '.' + c.className }; }
        return null;
      });
      let tapped = false;
      if (open) { await page.touchscreen.tap(open.x, open.y); tapped = true; }
      else { /* not on Home: ◫ Jobs, then the job */
        await A.ev(() => { const b = document.querySelector('#gc-fh-tabs [data-t="jobs"]'); if (b) b.click(); else if (window._gcJobPicker) { window.__gcFhAll = true; window._gcJobPicker(); } });
        await sleep(1500);
        const o2 = await A.ev(() => { const c = [...document.querySelectorAll('#_gcJobPick [data-id="P7"],#_gcJobPick [data-pid="P7"]')].find(e => e.getBoundingClientRect().height > 20); if (!c) return null; c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 30) }; });
        if (o2) { await page.touchscreen.tap(o2.x, o2.y); tapped = true; }
      }
      ok(tapped, 'the Annandale job is on the Field home (or ◫ Jobs) and is tapped', tapped ? open : await A.ev(() => ({ field: document.documentElement.classList.contains('_fieldmode'), pick: document.querySelectorAll('#_gcJobPick').length,
        ids: [...document.querySelectorAll('#_gcJobPick [data-id],#_gcJobPick [data-pid]')].slice(0, 12).map(e => (e.dataset.id || e.dataset.pid) + ':' + Math.round(e.getBoundingClientRect().height)),
        tabs: !!document.querySelector('#gc-fh-tabs [data-t="jobs"]'), p7: ((window._crm && window._crm.projects) || []).filter(p => p.id === 'P7').map(p => p.status + '|' + p.pm + '|' + p.name) })));
      const seen = [];
      for (let k = 0; k < 24; k++) { await sleep(500); seen.push(await A.ev(() => { const d = document.getElementById('_gcJobDash'); const j = window._gcCurrentJob; return (d ? 'job:' : 'home:') + (j ? j.id : '-') + (d && /Annandale/.test(d.innerText || '') ? ':A' : ''); })); }
      console.log('    what the screen showed, every 0.5 s: ' + [...new Set(seen)].join(' → '));
      const first = seen.findIndex(x => x === 'job:P7:A');
      ok(first >= 0 && first <= 8, 'the Annandale job page opens within 4 s', seen.slice(0, 10));
      ok(first >= 0 && seen.slice(first).every(x => x === 'job:P7:A'), 'it stays on the Annandale job (no jump back to the home or another job) for the 12 s', seen);
      const lt = await A.ev(() => window.__lf.lt.filter(x => x[0] >= window.__lf.t2));
      const worst = Math.max(0, ...lt.map(x => x[1]));
      ok(worst < 1500, 'no task over 1.5 s while the job opens (iPhone CPU, worst ' + worst + ' ms)', lt.filter(x => x[1] > 500));
    }
    ok(!A.errs.length, 'no page errors (phone)', A.errs);
    ok(!A.dialogs.length, 'no blocking dialogs (phone)', A.dialogs);
  } finally { await A.close(); }
}

console.log(`\nLAGFIX ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
