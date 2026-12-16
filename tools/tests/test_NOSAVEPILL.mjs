// test_NOSAVEPILL.mjs <build-dir> — patch NOSAVEPILL (owner 12/9: "don't show it moving, delete the all sent thing, just do it").
// Offline harness, made-up people / jobs. On an emulated iPhone (390 x 844, deviceScaleFactor 2, Field home) and on a Desk computer:
//   1. an edit + save: sampled every 100 ms while it saves, no "All sent" / "Sent ✓" / "Saving" / "Sending" text and no save
//      pill / note is visible anywhere; the save reaches the cloud
//   2. (phone) the red ❓ in the Field header keeps exactly the same box the whole time
//   3. the cloud does not answer for more than 60 s: nothing before 60 s, then ONE small fixed red "⚠ Not saved yet — will retry"
//      (no popup, no dialog); the cloud answers again → the save goes through and the notice clears by itself
//   4. no page errors
// SHOT=<dir> saves the phone screenshot taken mid-save as <dir>/nosavepill_<SHOTNAME|after>.png.  ONLY=phone|desk runs one.
// Usage: node tools/tests/test_NOSAVEPILL.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import path from 'path'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
const SHOT = process.env.SHOT || '', ONLY = process.env.ONLY || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA');
const RX = /supabase\.co|sb\.test/;
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' }]);
  cset('projects', [
    { id: 'P1', name: 'Sample Deck', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contractSigned: true, updatedAt: ago(1) },
    { id: 'P2', name: 'Sample Porch', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contractSigned: true, updatedAt: ago(1) }]);
  cset('schedule', [{ id: 'SCH1', pid: 'P1', title: 'Framing', date: ymd(0), time: '8:00 AM', assignee: 'Nick Gray', type: 'work', scope: 'company', updatedAt: ago(1) }]);
  cset('leads', [{ id: 'L1', name: 'Sample Lead', client: 'Sample City', type: 'Commercial', pm: 'Nick Gray', stage: 'Bidding', address: '5 Demo Way', createdAt: ago(3) }]);
  cset('invoices', []); cset('projectDocs', []); cset('punch', []); cset('timesheets', []);
}
const INIT_PHONE = () => {
  try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }); Object.defineProperty(navigator, 'standalone', { get: () => true });
    const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} } : mm(q); } catch (e) {}
  try { localStorage.setItem('gc_away_push_later', String(Date.now())); localStorage.setItem('gc_away_home_later', String(Date.now())); } catch (e) {}
};
/* in the page: every 100 ms, any visible save / sync status (words, known pills and notes), the ❓'s box, the red notice */
const startWatch = A => A.ev(() => {
  const M = window.__nsp = { on: true, n: 0, hits: [], q: new Set(), warn: [], top: new Set() };
  const RXW = /All sent|Sent ✓|Sent ✓|Saving|Sending|Saved on (this|phone)|Synced with|Not sent yet|Cloud synced/i;
  const vis = e => { if (!e || !e.isConnected) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const loop = () => {
    if (!M.on) return; M.n++;
    ['gc-fh-sync', 'gc-save-note', 'gc-sync-status', 'gc-unsent-note', '_jmNotSent', 'gc-fq-info'].forEach(id => { const e = document.getElementById(id); if (vis(e)) M.hits.push('#' + id + ': ' + (e.textContent || '').slice(0, 60)); });
    const top = document.querySelector('#_gcJobPick.gc-fh .fh-top'); if (top && vis(top)) { const t = top.innerText.replace(/\s+/g, ' '); if (RXW.test(t)) M.hits.push('header: ' + t.slice(0, 80)); M.top.add(Math.round(top.getBoundingClientRect().height)); }
    document.querySelectorAll('body > *').forEach(e => { if (e.id === 'gc-nsp-warn') return; const cs = getComputedStyle(e); if (!/fixed|absolute|sticky/.test(cs.position) || !vis(e)) return; const t = (e.innerText || '').slice(0, 400); if (t.length < 200 && RXW.test(t)) M.hits.push('note ' + (e.id || e.className || e.nodeName) + ': ' + t.slice(0, 80)); });
    const q = document.getElementById('gc-rpb-q'); if (q && vis(q)) { const r = q.getBoundingClientRect(); M.q.add([r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10).join(',')); }
    const w = document.getElementById('gc-nsp-warn'); if (vis(w)) M.warn.push(w.textContent);
    setTimeout(loop, 100);
  };
  loop();
});
const stopWatch = A => A.ev(() => { const M = window.__nsp; M.on = false; return { n: M.n, hits: [...new Set(M.hits)].slice(0, 12), q: [...M.q], warn: M.warn.length, top: [...M.top] }; });
const warnBox = A => A.ev(() => { const all = [...document.querySelectorAll('#gc-nsp-warn')].filter(e => getComputedStyle(e).display !== 'none'); const e = all[0]; if (!e) return { n: 0 };
  const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { n: all.length, text: e.textContent, pos: cs.position, bg: cs.backgroundColor, w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, box: [r.left, r.top].map(Math.round).join(',') }; });
/* an edit: a schedule item saved through the app's own save (as the Field's 📅 and the Desk schedule do) */
const save = (A, id, title) => A.ev(([id, title]) => window._gcPmField.saveSched([{ id, pid: 'P1', title, date: new Date().toLocaleDateString('en-CA'), time: '3:00 PM', assignee: 'Nick Gray', type: 'work', scope: 'company', by: 'Nick Gray', updatedAt: new Date().toISOString() }], []), [id, title]);
const has = id => (cget('schedule') || []).some(x => x && x.id === id);
/* the CRM sends a waiting list at a tab change and on its own timers: on the phone a tab is tapped now and then (as test_FIELDQUIET) */
const nudge = async A => { await A.ev(() => { try { window.dispatchEvent(new Event('online')); } catch (e) {} });
  if (!A.phone) return;
  await A.page().locator('#gc-fh-tabs [data-t="ra-sched"]').first().tap({ timeout: 5000 }).catch(() => {}); await sleep(1500);
  await A.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-to-ov,.gc-fh-sheet,._gcSheetOv,.gcfp-sheet,#gcpd-sheet').forEach(o => o.remove()); try { window._gcField.open(); } catch (e) {} }); };
const inCloud = async (A, id, ms) => { const t = Date.now(); let n = 0; while (Date.now() - t < ms) { if (has(id)) return Math.round((Date.now() - t) / 1000) + 1; if (Date.now() - t > n * 20000 + 3000) { n++; await nudge(A); } await sleep(500); } return 0; };

async function run(kind){
  seed();
  console.log('· ' + kind);
  const A = await computer('Nick', kind === 'phone' ? { build, mobile: true, init: INIT_PHONE } : { build });
  const p = A.page(); A.phone = kind === 'phone';
  ok(await signIn(A, NICK, 20000), kind + ': signed in');
  if (kind === 'phone') ok(!!(await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh .fh-top') && !!document.getElementById('gc-rpb-q'), null, 60000)), 'phone: the Field home opens with its ❓');
  else ok(!!(await waitFor(A, () => !!window._gcPmField && !!window._gcPmField.saveSched && !document.querySelector('#_gcJobPick.gc-fh'), null, 60000)), 'desk: the Desk view opens');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 2, null, 30000);
  await sleep(6000);   /* the start-up pulls settle */

  /* 1 + 2: an edit and save, sampled every 100 ms */
  await startWatch(A);
  await save(A, 'S1', 'An edit from the ' + kind);
  if (kind === 'phone' && SHOT) { await sleep(300); await p.screenshot({ path: path.join(SHOT, 'nosavepill_' + (process.env.SHOTNAME || 'after') + '.png') }); }
  const s1 = await inCloud(A, 'S1', 180000);
  await sleep(4000);   /* after it is through ("Sent ✓" used to show here) */
  const m1 = await stopWatch(A);
  ok(s1 > 0, kind + ': the save reaches the cloud (' + s1 + ' s)');
  ok(m1.n > 30 && !m1.hits.length, kind + ': no "All sent" / "Sent ✓" / "Saving" text or pill at any point (' + m1.n + ' samples)', m1.hits);
  if (kind === 'phone') {
    ok(m1.q.length === 1, 'phone: the ❓ keeps the same box during the save (' + m1.q.join(' ') + ')', m1.q);
    ok(m1.top.length === 1, 'phone: the header keeps its height', m1.top);
    ok(!(await A.ev(() => !!document.getElementById('gc-fh-sync'))), 'phone: no sync pill in the header at all');
  }

  /* 3: the cloud does not answer for more than 60 s */
  /* start from a calm state: nothing waiting (a list another save left in the queue would start the 60 s earlier) */
  const calm = await waitFor(A, () => { const st = window._gcNoSavePill && window._gcNoSavePill.check(); return !!st && st.waiting === 0 && st.calm; }, null, 90000);
  if (!calm) console.log('  (still waiting before the test: ' + JSON.stringify(await A.ev(() => window._gcNoSavePill.state())) + ')');
  await startWatch(A);
  let down = true; await p.route(RX, r => down ? r.abort('failed') : r.fallback());
  const t0 = Date.now();
  await save(A, 'S2', 'Saved while the office database did not answer (' + kind + ')');
  const early = await waitFor(A, () => !!document.querySelector('#gc-nsp-warn:not([hidden])'), null, 50000);
  const tEarly = Math.round((Date.now() - t0) / 1000);
  ok(!early, kind + ': nothing shows before 60 s (looked for ' + tEarly + ' s)');
  const pend = await A.ev(() => window._gcNoSavePill ? window._gcNoSavePill.state() : null);
  ok(pend && pend.waiting > 0 && !has('S2'), kind + ': the save is known to be waiting', pend);
  const on = await waitFor(A, () => !!document.querySelector('#gc-nsp-warn:not([hidden])'), null, 40000);
  const tOn = Math.round((Date.now() - t0) / 1000);
  console.log('  (notice state: ' + JSON.stringify(await A.ev(() => window._gcNoSavePill.state())) + ', the failed save at ' + new Date(t0).toISOString() + ')');
  const wb = await warnBox(A);
  ok(!!on && tOn >= 59, kind + ': past 60 s the notice shows (' + tOn + ' s)', wb);
  ok(wb.n === 1 && wb.text === '⚠ Not saved yet — will retry' && wb.pos === 'fixed' && /rgb\(185, 28, 28\)/.test(wb.bg) && wb.h <= 40 && wb.w < wb.vw, kind + ': ONE small fixed red "⚠ Not saved yet — will retry"', wb);
  await sleep(3000);
  const wb2 = await warnBox(A);
  ok(wb2.box === wb.box, kind + ': the notice does not move', { wb, wb2 });
  if (kind === 'phone' && SHOT) await p.screenshot({ path: path.join(SHOT, 'nosavepill_' + (process.env.SHOTNAME || 'after') + '_stuck.png') });
  down = false; await p.unroute(RX);
  const s2 = await inCloud(A, 'S2', 120000);
  ok(s2 > 0, kind + ': the database answers again → the save goes through (' + s2 + ' s)');
  const off = await waitFor(A, () => !document.querySelector('#gc-nsp-warn:not([hidden])'), null, 30000);
  ok(!!off, kind + ': the notice clears by itself');
  const m2 = await stopWatch(A);
  ok(!m2.hits.length, kind + ': no other save notes / pills while it waited', m2.hits);
  if (kind === 'phone') ok(m2.q.length === 1 && m2.q[0] === m1.q[0], 'phone: the ❓ never moved (also while the notice showed)', { m1: m1.q, m2: m2.q });
  ok(!A.dialogs.length, kind + ': no popup / dialog', A.dialogs);
  ok(!A.errs.length, kind + ': no page errors', A.errs);
  await A.close();
}
try {
  if (ONLY !== 'desk') await run('phone');
  if (ONLY !== 'phone') await run('desk');
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('NOSAVEPILL ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
