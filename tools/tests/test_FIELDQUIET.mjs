// test_FIELDQUIET.mjs <build-dir> — patch FIELDQUIET: GrayCo Field saves silently (owner 12/1: "The saved on phone / sent button
// is making it lag. Don't show that action, just do it … Stop switching the buttons").
// Offline harness, made-up people / jobs; an emulated iPhone (390 x 844, deviceScaleFactor 2, installed app) with a 4x CPU throttle:
//   1. saves on the Field home (schedule items through the Field's own save, a job note, a tile tap): no status text in the
//      header during / after them, the header box and every part keep their size, no "☁ Sent ✓" / "Saved on this phone"
//      note anywhere, layout shifts (CLS) ~0, the saves reach the cloud
//   2. the cloud cannot be reached: nothing shows before the limit; past it ONE fixed-size ⚠ (the same box as before) that
//      opens the details when tapped (not a blocking popup); the network comes back → sent by itself → the ⚠ goes silently
//   3. no page errors
// Prints the numbers (long tasks, CLS, header changes) so the same file measures main.  SHOT=<dir> saves header screenshots.
// Usage: node tools/tests/test_FIELDQUIET.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import path from 'path'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
const SHOT = process.env.SHOT || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA');
resetCloud();
cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true, phone: '9015550111' }]);
cset('projects', [
  { id: 'P1', name: 'Sample Deck', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contractSigned: true, updatedAt: ago(1) },
  { id: 'P2', name: 'Sample Porch', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contractSigned: true, updatedAt: ago(1) }]);
cset('schedule', [{ id: 'SCH1', pid: 'P1', title: 'Framing', date: ymd(0), time: '8:00 AM', assignee: 'Nick Gray', type: 'work', scope: 'company', updatedAt: ago(1) },
  { id: 'SCH2', pid: 'P2', title: 'Demo', date: ymd(1), time: '9:00 AM', assignee: 'Demo PM', type: 'work', scope: 'company', updatedAt: ago(1) }]);
cset('leads', [{ id: 'L1', name: 'Sample Lead', client: 'Sample City', type: 'Commercial', pm: 'Nick Gray', stage: 'Bidding', address: '5 Demo Way', createdAt: ago(3) }]);
cset('invoices', []); cset('projectDocs', []); cset('punch', []); cset('timesheets', []);

const INIT = () => {
  try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }); Object.defineProperty(navigator, 'standalone', { get: () => true });
    const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} } : mm(q); } catch (e) {}
  try { localStorage.setItem('gc_away_push_later', String(Date.now())); localStorage.setItem('gc_away_home_later', String(Date.now())); } catch (e) {}
  const M = window.__fq = { lt: [], ls: [], notes: [], on: false };
  try { new PerformanceObserver(l => { if (M.on) l.getEntries().forEach(e => M.lt.push(Math.round(e.duration))); }).observe({ type: 'longtask', buffered: false }); } catch (e) {}
  try { new PerformanceObserver(l => { if (M.on) l.getEntries().forEach(e => { if (e.hadRecentInput) return; const top = document.querySelector('#_gcJobPick .fh-top'); M.ls.push({ v: +e.value.toFixed(4), src: (e.sources || []).map(s => s.node ? (s.node.id || s.node.className || s.node.nodeName || '').toString().slice(0, 40) : '').join('+'), head: (e.sources || []).some(s => s.node && top && (top === s.node || top.contains(s.node))) }); }); }).observe({ type: 'layout-shift', buffered: false }); } catch (e) {}
  /* any save note shown (the bottom "☁ Saved on this phone / ☁ Sent ✓", the amber "Not sent yet" pill) */
  const watch = () => { try { new MutationObserver(() => { if (!M.on) return; ['gc-save-note', 'gc-unsent-note'].forEach(id => { const el = document.getElementById(id); if (el && el.style.display !== 'none' && el.textContent && !el.hasAttribute('data-gc-keep')) M.notes.push(el.textContent.slice(0, 80)); }); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style'] }); } catch (e) {} };
  if (document.documentElement) watch(); else document.addEventListener('readystatechange', watch, { once: true });
};
/* the header row: its box, each part's box, and its words */
const head = A => A.ev(() => { const t = document.querySelector('#_gcJobPick.gc-fh .fh-top'); if (!t) return null; const r = t.getBoundingClientRect(); const s = document.getElementById('gc-fh-sync');
  return { w: Math.round(r.width), h: Math.round(r.height), kids: [...t.children].map(c => { const b = c.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width), Math.round(b.height)].join(','); }).join('|'), text: t.innerText.replace(/\s+/g, ' ').trim(),
    icon: s ? { vis: getComputedStyle(s).visibility, w: Math.round(s.getBoundingClientRect().width), h: Math.round(s.getBoundingClientRect().height), text: s.textContent, k: s.getAttribute('data-k') } : null }; });
/* a watcher in the page: the header sampled every 100 ms */
const startWatch = A => A.ev(() => { const M = window.__fq; M.lt = []; M.ls = []; M.notes = []; M.on = true; M.heads = new Set(); M.texts = new Set(); M.samples = 0;
  const loop = () => { if (!M.on) return; const t = document.querySelector('#_gcJobPick.gc-fh .fh-top'); if (t) { M.samples++; const r = t.getBoundingClientRect(); M.heads.add(Math.round(r.width) + 'x' + Math.round(r.height) + '|' + [...t.children].map(c => Math.round(c.getBoundingClientRect().width)).join(',')); M.texts.add(t.innerText.replace(/\s+/g, ' ').trim()); } setTimeout(loop, 100); };
  loop(); });
const stopWatch = A => A.ev(() => { const M = window.__fq; M.on = false; const cls = M.ls.reduce((a, b) => a + b.v, 0); return { longTasks: M.lt.length, longMs: M.lt.reduce((a, b) => a + b, 0), worst: Math.max(0, ...M.lt), cls: +cls.toFixed(4), headShifts: M.ls.filter(x => x.head).length, shiftSrc: [...new Set(M.ls.map(x => x.src))].slice(0, 8), heads: [...M.heads], texts: [...M.texts], notes: [...new Set(M.notes)], samples: M.samples }; });
const shot = async (A, name) => { if (!SHOT) return; const t = await A.page().$('#_gcJobPick.gc-fh .fh-top'); if (t) await t.screenshot({ path: path.join(SHOT, name + '.png') }); };
const sched = (A, id, pid, title) => A.ev(([id, pid, title]) => window._gcPmField.saveSched([{ id, pid, title, date: new Date().toLocaleDateString('en-CA'), time: '3:00 PM', assignee: 'Nick Gray', type: 'work', scope: 'company', by: 'Nick Gray', updatedAt: new Date().toISOString() }], []), [id, pid, title]);
const tabChange = async A => { await A.page().locator('#gc-fh-tabs [data-t="ra-sched"]').first().tap({ timeout: 5000 }).catch(() => {}); await sleep(1500);
  await A.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-to-ov,.gc-fh-sheet,._gcSheetOv,.gcfp-sheet,#gcpd-sheet').forEach(o => o.remove()); try { window._gcField.open(); } catch (e) {} }); };
/* the CRM sends waiting lists at a tab change (and on its own timers): tap one now and then until they are in the cloud */
const sentSoon = async (A, ids, ms) => { const t = Date.now(); let n = 0; while (Date.now() - t < (ms || 120000)) { const c = (cget('schedule') || []).map(x => x && x.id); if (ids.every(id => c.includes(id))) return Math.round((Date.now() - t) / 1000) + 1; if (Date.now() - t > n * 20000) { n++; await tabChange(A); } await sleep(500); } return 0; };
const inCloud = async (id, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if ((cget('schedule') || []).some(x => x && x.id === id)) return true; await sleep(500); } return false; };

try {
  const A = await computer('Nick', { build, mobile: true, init: INIT });
  const p = A.page();
  const cdp = await A.ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await signIn(A, NICK, 20000);
  /* as test_SCHEDFREEZE: a short network drop while the app opens, then the app goes to the background and comes back */
  { let drop = true; const RX = /supabase\.co|sb\.test|\.netlify\//; await p.route(RX, r => drop ? r.abort('failed') : r.fallback()); await sleep(2500); drop = false;
    await A.ev(() => { window.dispatchEvent(new Event('online')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(1500);
    await A.ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
  }
  ok(!!(await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh .fh-top') && !!document.querySelector('#gc-fh-tabs[data-ra-bar]'), null, 60000)), 'the Field home opens on the iPhone');
  await waitFor(A, () => (window._crm && window._crm.schedule || []).length >= 2 && (window._crm.leads || []).length >= 1, null, 30000);
  await sleep(8000);   /* the start-up redraws and pulls settle */
  const quiet = await A.ev(() => !!document.querySelector('#gc-fh-sync[data-quiet]') || !!window._gcNoSavePill);   /* NOSAVEPILL: no pill at all */
  const nsp = await A.ev(() => !!window._gcNoSavePill);
  console.log('  (build: ' + (quiet ? 'FIELDQUIET' : 'before FIELDQUIET') + ')');
  const h0 = await head(A);
  await shot(A, quiet ? 'after_header' : 'before_header');

  console.log('1 · saves on the Field home (4x CPU throttle)');
  await startWatch(A);
  const t0 = Date.now();
  for (let i = 1; i <= 3; i++) {
    await sched(A, 'SCHQ' + i, 'P1', 'Field save ' + i);
    if (i === 2) await A.ev(() => window._gcField.saveProject('P1', q => { q.fqNote = 'A note from the phone'; }));
    await sleep(700);
    if (i === 2) await shot(A, (quiet ? 'after' : 'before') + '_header_saving');
    await sleep(1300);
  }
  await A.ev(() => { const b = document.querySelector('#_gcJobPick.gc-fh .fh-tile'); if (b) b.click(); });   /* a Home tile */
  await sleep(1500);
  await A.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-to-ov,.gc-fh-sheet,._gcSheetOv,.gcfp-sheet,#gcpd-sheet').forEach(o => o.remove()); try { window._gcField.open(); } catch (e) {} });
  await sleep(6000);
  const m1 = await stopWatch(A);
  const sent = await sentSoon(A, ['SCHQ1', 'SCHQ2', 'SCHQ3']);
  const h1 = await head(A);
  console.log('  numbers: ' + JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), longTasks: m1.longTasks, longMs: m1.longMs, worst: m1.worst, cls: m1.cls, shiftSrc: m1.shiftSrc, headerShifts: m1.headShifts, headerBoxes: m1.heads, headerTexts: m1.texts, notes: m1.notes }));
  ok(sent, 'the saves reach the cloud (' + sent + ' s)');
  ok(m1.texts.length === 1 && !/All sent|Saved on|Sending|Sent|Loading/i.test(m1.texts[0] || ''), 'no status text in the Field header during / after the saves', m1.texts);
  ok(m1.heads.length === 1 && h0 && h1 && h0.w === h1.w && h0.h === h1.h && h0.kids === h1.kids, 'the header box and its parts keep their size', { heads: m1.heads, h0, h1 });
  ok(!m1.notes.length, 'no "☁ Sent ✓" / "Saved on this phone" notes pop up', m1.notes);
  ok(m1.headShifts === 0, 'no layout shift in the header (CLS of the whole page ' + m1.cls + ')', m1);

  console.log('2 · offline: one small ⚠, only past the limit');
  await A.ev(() => { window.__gcFieldQuietMs = 8000; window.__gcNoSaveMs = 8000; });   /* NOSAVEPILL: its notice's limit too */
  const warnVis = () => A.ev(() => { const w = document.querySelector('#gc-nsp-warn:not([hidden])'); if (!w || !w.getClientRects().length) return null; const r = w.getBoundingClientRect(); return { text: w.textContent, w: Math.round(r.width), h: Math.round(r.height), pos: getComputedStyle(w).position }; });
  await A.ctx.setOffline(true); await A.ev(() => window.dispatchEvent(new Event('offline')));
  await startWatch(A);
  await sched(A, 'SCHnet', 'P1', 'Saved while the network was down');
  const pend = await waitFor(A, () => { const s = window._gcField.sync(); return s.k !== 'ok' ? s : null; }, null, 60000);
  ok(!!pend, 'offline is known', pend);
  const e1 = await head(A);
  if (nsp) ok(!e1.icon && !(await warnVis()), 'before the limit nothing shows (NOSAVEPILL: no pill in the header)', e1.icon);   /* NOSAVEPILL */
  else ok(e1.icon && e1.icon.vis === 'hidden', 'before the limit nothing shows', e1.icon);
  const on = nsp ? await waitFor(A, () => !!document.querySelector('#gc-nsp-warn:not([hidden])'), null, 60000)   /* NOSAVEPILL: the one red notice */
    : await waitFor(A, () => { const s = document.getElementById('gc-fh-sync'); return s && getComputedStyle(s).visibility === 'visible'; }, null, 60000);
  const e2 = await head(A);
  if (nsp) { const wv = await warnVis(); ok(!!on && wv && wv.text === '⚠ Not saved yet — will retry' && wv.pos === 'fixed' && wv.h <= 40, 'past the limit: one small fixed red "⚠ Not saved yet — will retry" (NOSAVEPILL)', wv); }   /* NOSAVEPILL */
  else ok(!!on && e2.icon && e2.icon.text === '⚠' && e2.icon.w <= 24 && e2.icon.h <= 24, 'past the limit: one small ⚠ shows', e2.icon);
  ok(e2.w === h0.w && e2.h === h0.h && e2.kids === h0.kids, 'the ⚠ takes the same box (nothing in the header moves)', { h0, e2 });
  await shot(A, quiet ? 'after_header_stuck' : 'before_header_stuck');
  if (nsp) {   /* NOSAVEPILL: no details card — a tap on the notice only tries again, no popup */
    if (on && !process.env.NOTAP) await p.click('#gc-nsp-warn');
    await sleep(1500);
    ok(!A.dialogs.length && !(await A.ev(() => { const d = document.getElementById('gc-fq-info'); return !!d && d.getClientRects().length > 0; })), 'a tap opens no popup (NOSAVEPILL)');
  } else {
  if (on && !process.env.NOTAP) await p.click('#gc-fh-sync');
  const info = await waitFor(A, () => { const d = document.getElementById('gc-fq-info'); return d && d.getClientRects().length ? d.innerText : ''; }, null, 5000);
  ok(/not sent|kept on this phone/i.test(info || '') && /trying/i.test(info || ''), 'a tap opens the details', info);
  const block = await A.ev(() => { const d = document.getElementById('gc-fq-info'); if (!d) return null; const r = d.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight }; });
  ok(!A.dialogs.length && block && block.w < block.vw && block.h < block.vh / 2, 'the details are a small card, not a blocking popup', block);
  }
  await A.ctx.setOffline(false);
  await A.ev(() => window.dispatchEvent(new Event('online')));
  const back = await sentSoon(A, ['SCHnet']);
  ok(back, 'the network is back: sent (' + back + ' s)');
  const off = nsp ? await waitFor(A, () => !document.querySelector('#gc-nsp-warn:not([hidden])'), null, 45000)   /* NOSAVEPILL */
    : await waitFor(A, () => { const s = document.getElementById('gc-fh-sync'); return s && getComputedStyle(s).visibility === 'hidden' && !document.getElementById('gc-fq-info'); }, null, 45000);
  ok(!!off, 'the ⚠ (and its details) go away silently');
  const m2 = await stopWatch(A);
  const e3 = await head(A);
  ok(e3.w === h0.w && e3.h === h0.h && e3.kids === h0.kids && m2.heads.length === 1, 'the header never changed size', { m2: m2.heads, e3 });
  ok(!m2.notes.length, 'no notes / toasts while it was not sent', m2.notes);
  ok(!A.errs.length, 'no page errors', A.errs);
  await A.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
if (process.env.TRACE) console.log('WRITES ' + JSON.stringify(H.writes.filter(w => !/_probe|gc_adm_dev|activity/.test(w.key)).map(w => [w.key, w.len, w.same])) + ' KEYS ' + [...H.cloud.keys()].join(','));
console.log('FIELDQUIET ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
