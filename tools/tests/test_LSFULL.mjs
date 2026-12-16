// test_LSFULL.mjs <build-dir> — patch LSFULL (perf reports 12/1): A) the desk freeze on Projects / Dashboard (LoAF "TimerHandler:setTimeout",
//   pos 8520 = RESUME's timer wrapper) was the sub-invoice router matching every open sub bill against every job in one task;
//   B) the owner's iPhone with a full localStorage (1,970 refused writes in 10 min, gc_doc_snap 1,930 of them, gc_ta_rec not saved).
// Offline harness, made-up data only (leadperf_world seed 7: 550 jobs, 130 subs … + 600 open sub bills; phone: made-up big caches).
//   A. node: the patch is in (markers, the layer order).
//   B. desk, the CRM opened on Projects with 550 jobs and 600 open sub bills (100 s): no task from RESUME's timer wrapper (pos 8520)
//      over 200 ms; the router's longest slice under 60 ms; the longest task on Projects under LONG_MS; bills with a sure job / sub are
//      still routed (pid + subId), guesses still stamped.
//   C. iPhone (390 px, touch), localStorage capped at 2.5 M characters (Safari's ~5 MB) and seeded nearly full with made-up big caches:
//      the big caches leave localStorage (gcLDEL_cache, gc_decisions_v1, gc_sched_history, gc_td2_seen, gc_speedlog_v1, gc_doc_snap),
//      every seeded entry is still read back (IndexedDB), > 1 M characters freed; no key offered to the full store more than 3 times;
//      300 writes of a record into a full store reach the browser at most twice, the page reads the newest, IndexedDB keeps it, a reload
//      still reads it, and it lands in localStorage once there is room; the app works (jobs loaded, no page errors), no "could not be
//      kept" note while IndexedDB works — and the note shows when IndexedDB refuses too.
// Usage: node tools/tests/test_LSFULL.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs; LONG_MS default 1500)
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { settled, lsInit } = await import(pathToFileURL(path.join(HERE, 'leadperf_world.mjs')).href);
const build = path.resolve(process.argv[2] || '.');
const LONG_MS = +(process.env.LONG_MS || 1500);
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley');

console.log('A. node');
const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(t.includes('<script id="gc-patch-lsfull">') && t.indexOf('<script id="gc-patch-lsfull">') < t.indexOf('<script id="gc-patch-saves-lsheld">') && t.indexOf('<script id="gc-patch-lsfull">') > t.indexOf('<script id="gc-patch-lsguard">'),
  'the refused-key layer sits right above the storage guard, under every other localStorage layer');
ok(/var MOVE = \{ gcLDEL_cache: 'ldel'/.test(t) && /function mergeMove\(k, base, add\)/.test(t), 'LSSIDE: the big caches and their merge rules');
ok(/_lfPd\(p\)/.test(t) && /_gcAutoRouteSubInvoices\.state=function/.test(t) && /_lfImPd\(p\)/.test(t), 'the router / job finder: names once per record, the walk yields');
ok(!/localStorage\.setItem\('gc_doc_snap'/.test(t) && !/localStorage\.setItem\('gc_doc_seen'/.test(t), 'the documents\' fingerprints / stamps are no longer written to localStorage');

const INIT_LOAF = `(() => { const P = window.__pp = { loaf: [], lt: [] };
  try { new PerformanceObserver(l => l.getEntries().forEach(e => P.lt.push({ s: e.startTime, d: e.duration }))).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(l => l.getEntries().forEach(e => P.loaf.push({ s: Math.round(e.startTime), d: Math.round(e.duration), sc: (e.scripts || []).map(x => ({ d: Math.round(x.duration), inv: x.invoker, pos: x.sourceCharPosition })) }))).observe({ type: 'long-animation-frame', buffered: true }); } catch (e) {} })();`;

try {
  console.log('B. desk: Projects with 550 jobs and 600 open sub bills');
  const W = await settled(H, build, 7, process.env.LEADPERF_CACHE || undefined /* os.tmpdir() (was an old session folder) */);
  const invs = H.cget('invs'), subs = H.cget('subs'), P = H.cget('projects'), N = 600;
  for (let i = 0; i < N; i++) { const s = subs[i % subs.length], p = P[(i * 7) % P.length];
    invs.push({ id: 'SINV' + i, num: 'B' + (5000 + i), type: 'sub', sub: i % 50 === 0 ? s.name : (i % 3 ? s.name.split(' ')[0] + ' Services' : ''), desc: 'Made-up bill ' + i + ' for work at the site, labor and materials per proposal' + (i % 50 === 0 ? ' PO ' + p.autoPO : ''),
      po: i % 50 === 0 ? p.autoPO : '', address: i % 50 === 0 ? p.address : '', client: i % 7 === 0 ? p.client : '', amt: 100 + i, date: '2026-10-01', status: 'Open' }); }
  H.cset('invs', invs);
  const A = await H.computer('desk', { build, init: [INIT_LOAF, lsInit(W)], viewport: { width: 1440, height: 900 } });
  await H.signIn(A, ADMIN, 25000);
  await A.ev(() => window._setView('projects'));
  await A.page().reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await H.waitFor(A, () => window._crm && (window._crm.projects || []).length >= 500 && typeof window._setView === 'function', null, 60000);
  await A.ev(() => window._setView('projects'));
  const t0 = await A.ev(() => performance.now());
  await H.waitFor(A, n => window._crm && (window._crm.invoices || []).filter(x => x && x.type === 'sub').length >= n, N, 60000);
  await H.sleep(100000);
  const R = await A.ev(t0 => ({ view: localStorage.getItem('grayco_view'), lt: window.__pp.lt.filter(x => x.s >= t0).map(x => Math.round(x.d)).sort((a, b) => b - a).slice(0, 6),
    resume: window.__pp.loaf.filter(x => x.s >= t0 && x.sc.some(s => s.inv === 'TimerHandler:setTimeout' && s.pos === 8520 && s.d > 200)),
    st: window._gcAutoRouteSubInvoices.state ? window._gcAutoRouteSubInvoices.state() : null,
    routed: (window._crm.invoices || []).filter(x => x && /^SINV/.test(x.id) && x.pid && x.subId && x._subRouted).length,
    guessed: (window._crm.invoices || []).filter(x => x && /^SINV/.test(x.id) && !x.pid && (x._jobGuess || x._jobConf)).length }), t0);
  console.log('    longest tasks on Projects: ' + R.lt.join(', ') + ' ms · router ' + JSON.stringify(R.st));
  ok(R.view === 'projects', 'the CRM was on Projects', R.view);
  ok(!R.resume.length, 'no task from RESUME\'s timer wrapper (LoAF pos 8520) over 200 ms', R.resume);
  ok(R.st && R.st.runs >= 1 && R.st.bills >= N && R.st.maxSliceMs < 60, 'the sub-invoice router ran over every open bill in slices of < 60 ms', R.st);
  ok(R.lt.length === 0 || R.lt[0] < LONG_MS, 'the longest task on Projects is under ' + LONG_MS + ' ms', R.lt);
  ok(R.routed >= 10, 'bills with a sure job and sub are still routed (' + R.routed + ')', R);
  ok(R.guessed >= 1, 'guesses are still stamped for the office (' + R.guessed + ')', R);
  ok(!A.errs.length, 'no page errors (desk)', A.errs);
  await A.close();

  console.log('C. iPhone, localStorage capped at 2.5 M characters, nearly full');
  const LIM = 2500000;
  /* the browser's quota, before the page's own scripts: a write over the cap throws QuotaExceededError like Safari */
  const SHIM = `(() => { const LIM = ${LIM}, P = Storage.prototype, nSet = P.setItem, nGet = P.getItem, nRem = P.removeItem, nClr = P.clear, nKey = P.key, LS = localStorage;
    let used = 0; for (let i = 0; i < LS.length; i++) { const k = nKey.call(LS, i); used += k.length + (nGet.call(LS, k) || '').length; }
    const Q = window.__qa = { tries: {}, refused: {}, lim: LIM, used: () => used, raw: k => nGet.call(LS, k), rawSet: (k, v) => { const o = nGet.call(LS, k); nSet.call(LS, k, v); used += (k.length + v.length) - (o == null ? 0 : k.length + o.length); }, rawDel: k => { const o = nGet.call(LS, k); if (o != null) { nRem.call(LS, k); used -= k.length + o.length; } } };
    P.setItem = function(k, v){ if (this !== LS) return nSet.apply(this, arguments); k = String(k); v = String(v); Q.tries[k] = (Q.tries[k] || 0) + 1;
      const o = nGet.call(LS, k), d = (k.length + v.length) - (o == null ? 0 : k.length + o.length);
      if (used + d > LIM) { Q.refused[k] = (Q.refused[k] || 0) + 1; throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); }
      nSet.call(LS, k, v); used += d; };
    P.removeItem = function(k){ if (this === LS) { const o = nGet.call(LS, String(k)); if (o != null) used -= String(k).length + o.length; } return nRem.apply(this, arguments); };
    P.clear = function(){ if (this === LS) used = 0; return nClr.apply(this, arguments); };
  })();`;
  /* made-up big caches like the phone's (seeded once, straight into the store) */
  const iso = h => new Date(Date.now() - h * 3600e3).toISOString();
  const seed = {};
  const ldel = { v: 1, leads: {}, rs: {} }; for (let i = 0; i < 460; i++) ldel.leads['LX' + i] = { rec: { id: 'LX' + i, name: 'Made-up deleted lead ' + i, notes: 'Made-up lead notes. '.repeat(45), stage: 'Lost' }, deletedAt: iso(i + 1), by: 'Demo Person' };
  seed.gcLDEL_cache = JSON.stringify(ldel);
  const dd = { invs: {}, expenses: {} }; for (let i = 0; i < 1300; i++) dd[i % 2 ? 'invs' : 'expenses']['DX' + i] = { status: { at: iso(i), by: 'Demo Person', src: 'person', v: 'Paid' }, memo: { at: iso(i), by: 'Demo Person', src: 'person', v: 'Made-up memo ' + i + ' for testing the ledger' } };
  seed.gc_decisions_v1 = JSON.stringify({ d: dd, dirty: false, at: iso(0) });
  seed.gc_sched_history = JSON.stringify(Array.from({ length: 700 }, (_, i) => ({ id: 'HX' + i, at: iso(i), by: 'Demo Person', byEmail: 'office@grayco-cs.com', title: 'Made-up crew day ' + i, kind: 'changed', text: 'moved a day '.repeat(6) })));
  const tds = {}; for (let i = 0; i < 300; i++) tds['tdx' + i] = { t: 'Made-up To-Do ' + i, last: Date.now() - i * 60000 }; seed.gc_td2_seen = JSON.stringify(tds);
  seed.gc_speedlog_v1 = JSON.stringify({ at: Date.now(), lt: { n: 5, over200: 1, over1000: 0, worst: 300, since: Date.now() - 864e5 }, log: Array.from({ length: 200 }, (_, i) => ({ at: Date.now() - (i + 1) * 60000, kind: 'timer', ms: 250, what: 'made-up slow thing ' + i })) });
  const snapd = {}; for (let i = 0; i < 1500; i++) snapd['dx' + i] = 'fp' + i + '-' + 'x'.repeat(80); seed.gc_doc_snap = JSON.stringify(snapd);
  const ot = []; for (let i = 0; ot.length < 2300; i++) ot.push({ id: 'OTX' + i, label: 'Made-up office task ' + i, note: 'Demo notes for a made-up task. '.repeat(6), done: i % 3 === 0, addedBy: 'Office Demo', addedAt: iso(i), updatedAt: iso(i), assignee: 'Office Demo' });
  seed.gc_office_tasks = JSON.stringify(ot);
  const tomb = {}; for (let i = 0; i < 3500; i++) tomb['projects:TX' + i] = iso(i); seed.gc_tombstones = JSON.stringify(tomb);
  const seedChars = Object.keys(seed).reduce((n, k) => n + k.length + seed[k].length, 0);
  const movedChars = ['gcLDEL_cache', 'gc_decisions_v1', 'gc_sched_history', 'gc_td2_seen', 'gc_speedlog_v1', 'gc_doc_snap'].reduce((n, k) => n + k.length + seed[k].length, 0);
  const SEED = `(() => { try { if (window.__qa.raw('__lsfull_seeded')) return; const S = ${JSON.stringify(seed)}; for (const k in S) window.__qa.rawSet(k, S[k]); window.__qa.rawSet('__lsfull_seeded', '1'); } catch (e) { console.warn('seed', e); } })();`;
  const MOVED = ['gcLDEL_cache', 'gc_decisions_v1', 'gc_sched_history', 'gc_td2_seen', 'gc_speedlog_v1', 'gc_doc_snap'];
  H.cset('invs', W.invs || H.cget('invs'));
  const F = await H.computer('phone', { build, mobile: true, init: [SHIM, SEED] });
  console.log('    seeded ' + seedChars + ' characters of made-up caches (' + movedChars + ' of them in the big caches) into a ' + LIM + '-character store');
  await H.signIn(F, ADMIN, 30000);
  await H.waitFor(F, () => window._crm && (window._crm.projects || []).length >= 500 && window.__gcLsSide && window.__gcLsSide.state().ready, null, 90000);
  await H.sleep(25000);
  const C1 = await F.ev(MOVED => ({ raw: MOVED.map(k => [k, window.__qa.raw(k) == null ? 0 : window.__qa.raw(k).length]), used: window.__qa.used(), side: window.__gcLsSide.state(), full: window.__gcLsFull && window.__gcLsFull.state() }), MOVED);
  console.log('    after open: localStorage ' + C1.used + ' characters; still there: ' + JSON.stringify(C1.raw.filter(x => x[1])) + ' · side early ' + (C1.side.early || 0));
  ok(C1.raw.every(x => !x[1]), 'the big caches left localStorage (' + MOVED.join(', ') + ')', C1.raw);
  ok(movedChars > 1000000 && C1.raw.every(x => !x[1]), 'more than 1 M characters freed (' + movedChars + ')', { movedChars, used: C1.used });
  const C2 = await F.ev(async () => {
    const j = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const L = j('gcLDEL_cache'), D = j('gc_decisions_v1'), Hh = j('gc_sched_history'), T = j('gc_td2_seen'), S = j('gc_speedlog_v1');
    let snap = null; try { snap = await window.idbGet('gc_doc_snap_idb'); } catch (e) {}
    const n = (o, re) => o ? Object.keys(o).filter(k => re.test(k)).length : 0;
    return { ldel: L && n(L.leads, /^LX\d+$/), dec: D && D.d ? n(D.d.invs, /^DX/) + n(D.d.expenses, /^DX/) : 0, sched: Array.isArray(Hh) ? Hh.filter(x => x && /^HX/.test(x.id)).length : 0,
      td: n(T, /^tdx/), tdAll: T ? Object.keys(T).length : 0, speed: S && Array.isArray(S.log) ? S.log.filter(x => /^made-up slow thing/.test(x.what)).length : 0, snap: n(snap, /^dx\d+$/) };
  });
  ok(C2.ldel === 460 && C2.dec === 1300 && C2.sched === 700 && (C2.td === 300 || C2.tdAll >= 1500) && C2.snap === 1500, 'every seeded entry is still read back (from IndexedDB): nothing lost in the move (the To-Do keeps its newest 1,500 itself)', C2);
  ok(C2.speed >= 150, 'the speed log kept its history (it keeps the newest entries itself)', C2.speed);

  /* a retry storm: the store full, a record written 300 times */
  await F.ev(() => { const q = window.__qa, room = q.lim - q.used() - 500; if (room > 0) q.rawSet('__qa_filler', 'f'.repeat(room)); });
  const today = await F.ev(() => { const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(p => { o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; });
  const S1 = await F.ev(([today, email]) => {
    const q = window.__qa, t0 = q.tries.gc_admin_tasks || 0, r0 = q.tries.gc_ta_rec || 0;
    const padT = (localStorage.getItem('gc_admin_tasks') || '').length + 6000, padR = (localStorage.getItem('gc_ta_rec') || '').length + 6000;   /* bigger than what is there: it cannot fit */
    let last = '', lastT = '';
    for (let i = 0; i < 300; i++) {
      lastT = JSON.stringify([{ id: 'QA-LSFULL-1', label: 'Made-up admin task written into a full store ' + i, done: false, addedBy: 'QA', addedAt: new Date().toISOString(), pad: 'p'.repeat(padT) }]);
      try { localStorage.setItem('gc_admin_tasks', lastT); } catch (e) {}
      last = JSON.stringify({ day: today, email, m: [1, 2, 3, i % 1000 + 100], op: 1, si: 0, sv: i, er: 0, sl: 0, ev: [[1, 'made-up QA mark']], pad: 'r'.repeat(padR) });
      try { localStorage.setItem('gc_ta_rec', last); } catch (e) {}
    }
    return { triesT: (q.tries.gc_admin_tasks || 0) - t0, triesR: (q.tries.gc_ta_rec || 0) - r0, readT: localStorage.getItem('gc_admin_tasks') === lastT, readR: localStorage.getItem('gc_ta_rec') === last, last, lastT };
  }, [today, ADMIN]);
  ok(S1.triesT <= 2 && S1.triesR <= 2, '300 writes of a record into the full store reach the browser at most twice each (' + S1.triesT + ' / ' + S1.triesR + ')', S1);
  ok(S1.readT && S1.readR, 'the page reads the newest value of each', { readT: S1.readT, readR: S1.readR });
  await H.sleep(1500);
  const K1 = await F.ev(() => new Promise(res => { const r = indexedDB.open('gc_lsfull'); r.onsuccess = () => { try { const os = r.result.transaction('held').objectStore('held'), a = os.get('gc_admin_tasks'), b = os.get('gc_ta_rec'); a.transaction.oncomplete = () => res({ t: a.result && a.result.v, r: b.result && b.result.v }); } catch (e) { res({ err: String(e) }); } }; r.onerror = () => res({ err: 'open' }); }));
  ok(K1.t === S1.lastT && K1.r === S1.last, 'IndexedDB keeps the newest value of both records (gc_lsfull / held)', { t: K1.t && K1.t.length, r: K1.r && K1.r.length, err: K1.err });
  await F.page().reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await H.waitFor(F, () => window._crm && (window._crm.projects || []).length >= 500 && window.__gcLsFull, null, 90000);
  await H.sleep(6000);
  const S2 = await F.ev(lastT => { const v = localStorage.getItem('gc_admin_tasks') || ''; return { has: v.indexOf('QA-LSFULL-1') >= 0, same: v === lastT, raw: (window.__qa.raw('gc_admin_tasks') || '').indexOf('QA-LSFULL-1') >= 0, st: window.__gcLsFull.state() }; }, S1.lastT);
  ok(S2.has, 'after a reload (store still full) the page still reads the record (from IndexedDB)', S2);
  const cloudT = H.cget('gc_admin_tasks');
  await F.ev(() => { window.__qa.rawDel('__qa_filler'); window.__gcLsFull.retry(); });
  await H.sleep(1500);
  const S3 = await F.ev(() => ({ raw: (window.__qa.raw('gc_admin_tasks') || '').indexOf('QA-LSFULL-1') >= 0, held: window.__gcLsFull.state().held }));
  ok(S3.raw || (Array.isArray(cloudT) && JSON.stringify(cloudT).indexOf('QA-LSFULL-1') >= 0), 'with room again it is in localStorage (or the cloud has it)', { S3, cloud: Array.isArray(cloudT) ? cloudT.length : cloudT });
  const C3 = await F.ev(() => ({ tries: window.__qa.tries, refused: window.__qa.refused, note: !!document.getElementById('gc-lsfull-note'), jobs: (window._crm.projects || []).length }));
  const storm = Object.keys(C3.refused).filter(k => !/^gc_admin_tasks$|^gc_ta_rec$/.test(k) && C3.refused[k] > 3).map(k => k + ' ×' + C3.refused[k]);
  ok(!storm.length, 'no key offered to the full store more than 3 times over the whole session', { storm, refused: C3.refused });
  ok(!C3.tries.gc_doc_snap && !C3.tries.gc_doc_seen, 'the documents\' fingerprints are never written to localStorage', { snap: C3.tries.gc_doc_snap, seen: C3.tries.gc_doc_seen });
  ok(C3.jobs >= 500 && !C3.note, 'the app works (jobs loaded) and no "could not be kept" note while IndexedDB works', C3);
  ok(!F.errs.length, 'no page errors (iPhone)', F.errs);
  await F.close();

  console.log('C2. IndexedDB refuses too: one small note');
  const NOIDB = `(() => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function(n){ if (String(n) === 'gc_lsfull') throw new DOMException('refused', 'UnknownError'); return o.apply(this, arguments); }; })();`;
  const G = await H.computer('phone2', { build, mobile: true, init: [SHIM, NOIDB] });
  await H.signIn(G, ADMIN, 30000);
  await H.waitFor(G, () => window._crm && (window._crm.projects || []).length >= 1 && window.__gcLsFull, null, 90000);
  await G.ev(() => { const q = window.__qa, room = q.lim - q.used() - 200; if (room > 0) q.rawSet('__qa_filler', 'f'.repeat(room)); try { localStorage.setItem('gc_ta_rec', 'x'.repeat(5000)); } catch (e) {} });
  ok(!!(await H.waitFor(G, () => !!document.getElementById('gc-lsfull-note'), null, 8000)), 'a record kept nowhere: the small "could not be kept on this device" note shows');
  await G.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('LSFULL ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
