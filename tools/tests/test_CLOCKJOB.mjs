// test_CLOCKJOB.mjs <build-dir> [shot-dir] — "Which job are you on today?" is part of the daily clock-in (patch CLOCKJOB, owner 12/28, from a photo of the
// round "Which job are you on? · Pick" button on the Estimator's computer). Made-up people and jobs only (example.test); nothing leaves this computer.
//   D. what the owner did: the Estimator on a computer → the round button (not over the name / Sign Out) → the list: no leads, no bids, nothing twice.
//      The same for a menu closed to a narrow strip.   O. an office person: no round button.
//   P. a superintendent's phone, first opening of the day at 7:02: one card on top of Home with today's jobs; one tap = the day is on that job from the
//      clock-in; "On: … · Switch"; the clock tile first; no signal; one job scheduled = by itself; a first pick 5 hours later = from now; hours unchanged.
// Usage: bash /dev/shm/night.sh node tools/tests/test_CLOCKJOB.mjs <dir> [shots]     ONLY=NDOP picks parts
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', ONLY = process.env.ONLY || 'NDOP'; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (n, c, i) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const T0 = Date.now(), TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

if (ONLY.includes('N')) {   /* node: the page carries the file, the patch twice, what a day's time is worth on a job */
  const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8'), L = fs.readFileSync(path.join(BUILD, 'tools/costcodes_labor.js'), 'utf8').replace(/\n+$/, '');
  const has = T.includes('patch CLOCKJOB: which job today?'); ok('N1 the page carries tools/costcodes_labor.js word for word', has && T.includes('<script id="gc-patch-costcodes-labor">\n' + L + '\n</script>'));
  let r = 'not on this page yet'; if (has) try { r = execFileSync('python3', [path.join(BUILD, 'tools/patch_CLOCKJOB.py'), path.join(BUILD, 'index.html')]).toString(); } catch (e) { r = String(e).slice(0, 300); }
  ok('N2 the patch a second time: already patched', /already patched/.test(r), r);
  ok('N3 no browser dialogs, no repeating timer, no amounts in the job picker', !/\b(alert|confirm|prompt)\s*\(/.test(L) && !/setInterval/.test(L) && !/\$\s*\d|usd\(|contractAm|payRate|hourlyRate/.test(L));
}

if (ONLY.includes('N')) {   /* the rules alone, with a made-up time clock: which job the time is on, never how long it is */
  const vm = require('vm'), C = require(path.join(BUILD, 'tools/costcodes_core.js')), CL = require(path.join(BUILD, 'netlify/functions/_lib/costlabor.js'));
  const src = fs.readFileSync(path.join(BUILD, 'tools/costcodes_labor.js'), 'utf8');
  const world = (role, now, sched, punch, o = {}) => {
    const st = { now, list: punch ? [Object.assign({ id: 'T1', user: 'Demo Person', date: '2026-03-02', clockOut: '', manual: false }, punch)] : [], ls: {} }, mk = () => ({ style: {}, setAttribute(){}, appendChild(){}, remove(){}, classList: { contains: () => false } });
    const P = (id, name, status, x) => Object.assign({ id, name, address: id + ' Demo St, Memphis', status, superintendent: 'Demo Person' }, x || {});
    const W = { console: { log(){}, warn(){} }, innerWidth: 1200, navigator: { onLine: false }, setTimeout: (f, ms) => { if (ms < 1000) setTimeout(f, 0); }, addEventListener(){}, localStorage: { getItem: k => k in st.ls ? st.ls[k] : null, setItem: (k, v) => { st.ls[k] = String(v); }, removeItem: k => { delete st.ls[k]; } },
      document: { head: mk(), body: mk(), documentElement: mk(), addEventListener(){}, getElementById: () => null, querySelector: () => null, createElement: mk }, _gcCostCodesCore: C, _gcMeNow: { name: 'Demo Person', role },
      _gcTimeClock: { user: () => 'Demo Person', today: () => '2026-03-02', nowHM: () => st.now, list: async () => JSON.parse(JSON.stringify(st.list)), save: async l => { st.list = JSON.parse(JSON.stringify(l)); } },
      _crm: { users: [{ name: 'Demo Person', role, payType: 'hourly' }], schedule: sched.map((pid, i) => ({ id: 'S' + i, pid, date: '2026-03-02', assignee: 'Demo Person' })), projects: [P('A', 'Job A', 'active'), P('B', 'Job B', 'In Progress'), P('C', 'Job B', 'active', { address: 'B Demo St, Memphis' }), P('L', 'Lead L', 'new'), P('Q', 'Bid Q', 'bidding'), P('E', 'Empty E', ''), P('D', 'Done D', 'completed')] } };
    W._gcClockInNow = async () => { if (!st.list.length) st.list.push({ id: 'T1', user: 'Demo Person', date: '2026-03-02', clockIn: st.now, actualIn: st.now, clockOut: '', manual: false }); };
    W.window = W; vm.runInNewContext(src, W); return { st, J: W._gcClockJob, W };
  };
  const seg = w => (w.st.list[0] || {}).jobSegs || [];
  let w = world('Superintendent', '07:20', ['A', 'B', 'C', 'Q'], { clockIn: '07:00' }); ok('N4 the list: today first, each once, no lead, bid, blank or finished job', w.J.choices('').map(c => c.pid).join() === 'A,B' && w.J.choices('q').length === 0 && w.J.choices('lead').length === 0, w.J.choices(''));
  await w.J.ensure(); ok('N5 two jobs today: nothing is guessed', seg(w).length === 0, w.st.list);
  await w.J.pick('B'); ok('N6 first pick 20 minutes after the clock-in: from the clock-in', seg(w).length === 1 && seg(w)[0].at === '07:00' && seg(w)[0].pid === 'B', w.st.list);
  w.st.now = '12:00'; await w.J.pick('A'); ok('N7 the next one is a switch: from now', seg(w).length === 2 && seg(w)[1].at === '12:00' && w.st.list.length === 1 && w.st.list[0].clockIn === '07:00' && !w.st.list[0].clockOut, w.st.list);
  w = world('Superintendent', '10:00', ['A', 'B'], { clockIn: '07:00' }); await w.J.pick('A'); const a3 = seg(w)[0].at; w = world('Superintendent', '10:01', ['A', 'B'], { clockIn: '07:00' }); await w.J.pick('A'); ok('N8 the limit: 3 hours to the minute, then from now', a3 === '07:00' && seg(w)[0].at === '10:01', [a3, seg(w)]);
  w = world('Laborer', '06:58', [], null); await w.J.pick(''); ok('N9 not clocked in yet, No job: one tap clocks in, on no job', w.st.list.length === 1 && w.st.list[0].clockIn === '06:58' && seg(w).length === 1 && seg(w)[0].pid === '' && !Object.keys(w.st.ls).length, [w.st.list, w.st.ls]);
  w = world('Superintendent', '07:00', ['A', 'Q'], { clockIn: '07:00' }); await w.J.ensure(); ok('N10 one real job today (the bid visit is not a job): by itself', seg(w).length === 1 && seg(w)[0].pid === 'A' && seg(w)[0].by === 'schedule', w.st.list);
  w = world('Superintendent', '15:00', ['A', 'B'], { clockIn: '07:00', clockOut: '14:00' }); await w.J.pick('A'); ok('N11 clocked out: nothing changes', !seg(w).length && w.st.list[0].clockOut === '14:00', w.st.list);
  /* the wrong button on the first pick, 2 h 30 after the clock-in, put right 3 minutes later: those hours move too; 6 minutes later it is a switch */
  w = world('Superintendent', '09:30', ['A', 'B'], { clockIn: '07:00' }); await w.J.pick('A'); w.st.now = '09:33'; await w.J.pick('B'); ok('N13 the wrong button put right at once: the whole time is on the right job', seg(w).length === 1 && seg(w)[0].pid === 'B' && seg(w)[0].at === '07:00' && w.st.list[0].clockIn === '07:00', w.st.list);
  w = world('Superintendent', '09:30', ['A', 'B'], { clockIn: '07:00' }); await w.J.pick('A'); w.st.now = '09:36'; await w.J.pick('B'); ok('N14 more than 5 minutes later it is a switch, from now', seg(w).length === 2 && seg(w)[0].pid === 'A' && seg(w)[1].at === '09:36', w.st.list);
  /* the server's own split of the day: the same hours with and without a pick */
  const day = s => Object.assign({ id: 'T1', user: 'Demo Person', date: '2026-03-02', clockIn: '07:00', clockOut: '15:30' }, s ? { jobSegs: s } : {}), sum = p => { const r = CL.segsOf(p); return r.noJob + r.segs.reduce((n, x) => n + x.mins, 0); };
  ok('N12 the server splits the same 8.5 hours, with a pick or without', sum(day()) === 510 && sum(day([{ pid: 'B', at: '07:00' }])) === 510 && sum(day([{ pid: 'B', at: '10:01' }])) === 510 && CL.segsOf(day([{ pid: 'B', at: '07:00' }])).noJob === 0 && CL.segsOf(day([{ pid: 'B', at: '10:01' }])).noJob === 181, [CL.segsOf(day([{ pid: 'B', at: '10:01' }]))]);
}

const EST = 'est-h@example.test', OFF = 'off-j@example.test', SUP = 'super-k@example.test';
const J = (id, name, address, status, o) => Object.assign({ id, name, client: 'Sample Client', address, type: 'Remodel', status, createdAt: ago(20), updatedAt: ago(3) }, o || {});
const me = { estimator: 'Demo Estimator', superintendent: 'Demo Super' };
const PROJ = [
  J('P1', 'Demo Kitchen Job', '1 Demo St, Memphis, TN 38103', 'active', me), J('P2', 'Demo Clinic Job', '2 Demo Ave, Memphis, TN 38104', 'In Progress', me),
  J('P3', 'Demo Porch Job', '3 Demo Rd, Memphis, TN 38105', 'approved', me), J('P3B', 'Demo Porch Job', '3 Demo Rd, Memphis, TN 38105', 'approved', me),   /* the same job twice */
  J('L1', 'Commercial bid inquiry - Sample Co', '4 Demo Ln', 'lead', me), J('L2', 'Free estimate - Google Sample caller', '', 'new', me), J('L3', 'Demo School Bid', '5 Demo Ln', 'bidding', me), J('L4', 'Demo Old Quote', '6 Demo Ln', '', me), J('L5', 'Demo Done Job', '7 Demo Ln', 'completed', me),
  J('P9', 'Demo Warehouse Job', '9 Demo Blvd, Memphis, TN 38106', 'active', { superintendent: 'Someone Else' })];
const BAD = /bid|Free estimate|Quote|Done Job/i;
const sch = (id, pid, title) => ({ id, pid, date: TODAY, title, trade: 'Drywall', assignee: 'Demo Super', start: '07:00' });
/* the page's own clock says 7:02 AM on this day when it opens */
const CLOCK = `(() => { const R = Date, n = new R(), w = new R(n.getFullYear(), n.getMonth(), n.getDate(), 7, 2, 5).getTime(); let b; try { b = +sessionStorage.getItem('__off'); } catch (e) {} if (!b) { b = w - R.now(); try { sessionStorage.setItem('__off', b); } catch (e) {} }
  const F = function(...a){ return new.target ? (a.length ? new R(...a) : new R(R.now() + b)) : new R(R.now() + b).toString(); }; F.prototype = R.prototype; F.now = () => R.now() + b; F.parse = R.parse; F.UTC = R.UTC; window.Date = F; })();`;
const QUIET = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
try {
  if (/[DOP]/.test(ONLY)) {
    const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_cc.mjs').href), sleep = H.sleep;
    H.ACCOUNTS[EST] = { id: 'u-esth', name: 'Demo Estimator', role: 'staff' }; H.ACCOUNTS[OFF] = { id: 'u-offj', name: 'Demo Office', role: 'staff' }; H.ACCOUNTS[SUP] = { id: 'u-supk', name: 'Demo Super', role: 'staff' };
    const world = sched => { H.resetCloud();
      H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'owner-z@example.test', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', payType: 'salary', active: true },
        { id: 'u3', name: 'Demo Office', email: OFF, role: 'Office Manager', payType: 'hourly', active: true }, { id: 'u4', name: 'Demo Super', email: SUP, role: 'Superintendent', payType: 'hourly', active: true }]);
      H.cset('projects', PROJ); ['invoices', 'invs', 'projectDocs', 'punch', 'timesheets', 'leads', 'subs', 'estimates', 'cos', 'changeOrders', 'expenses'].forEach(k => H.cset(k, [])); H.cset('schedule', sched); };
    const open = async (email, who, mobile) => { const c = await H.computer(who, { build: BUILD, mobile: !!mobile, dsf: mobile ? 2 : 1, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, init: CLOCK + QUIET }); await H.signIn(c, email, 9000);
      await H.waitFor(c, () => !!(window._gcClockJob && window._crm && (window._crm.projects || []).length >= 8 && window._gcMeNow && window._gcMeNow.name), null, 90000); return c; };
    const shot = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n + '.jpg'), type: 'jpeg', quality: 78 }).catch(() => {}); };
    const pill = c => H.waitFor(c, () => { const p = document.getElementById('gccl-pill'); return p && p.offsetParent !== undefined && p.getClientRects().length ? { t: p.innerText.replace(/\s+/g, ' '), r: p.getBoundingClientRect().toJSON() } : null; }, null, 40000);
    const punch = c => c.ev(() => window._gcClockJob.punch());

    if (ONLY.includes('D')) {
      world([]); const c = await open(EST, 'est'); const p = await pill(c); ok('D1 the Estimator keeps the round button on the computer', !!p, p); await sleep(1500);
      const over = await c.ev(() => { const p = document.getElementById('gccl-pill'), a = document.querySelector('aside'); if (!p || !a) return 'no menu'; const r = p.getBoundingClientRect(), hit = [];
        for (const e of a.querySelectorAll('*')) { if (e.children.length || !(e.textContent || '').trim()) continue; const q = e.getBoundingClientRect(); if (q.width && q.height && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) hit.push(e.textContent.trim().slice(0, 30)); } return hit; });
      ok('D2 it covers nothing in the left menu (the name, Sign Out)', Array.isArray(over) && !over.length, over); await shot(c, 'desk_estimator_button');
      await c.page().click('#gccl-pill'); await H.waitFor(c, () => !!document.querySelector('#gccl-sheet [data-gccljob]'), null, 8000); await sleep(400);
      const l = await c.ev(() => [...document.querySelectorAll('#gccl-sheet [data-gccljob]')].filter(b => b.getAttribute('data-gccljob')).map(b => b.innerText.replace(/\s+/g, ' ')));
      ok('D3 the list: no leads, no bids, no old quotes, no finished job', l.length > 0 && !l.some(t => BAD.test(t)), l); ok('D4 each job once (the same job is in the CRM twice)', l.filter(t => /Demo Porch Job/.test(t)).length === 1, l); await shot(c, 'desk_estimator_list');
      await c.page().fill('#gccl-sheet [data-gcclq]', 'demo'); await sleep(500); const f = await c.ev(() => [...document.querySelectorAll('#gccl-sheet [data-gccljob]')].map(b => b.innerText)); ok('D5 the search offers active jobs only', !f.some(t => BAD.test(t)), f);
      ok('D6 no page errors, no dialogs', !c.errs.filter(e => /gccl|ClockJob/i.test(e)).length && !c.dialogs.length, c.errs.slice(0, 3)); await c.close();
    }
    if (ONLY.includes('O')) {
      world([]); const c = await open(OFF, 'off'); await H.waitFor(c, async () => { const r = await window._gcClockJob.punch(); return !!r; }, null, 40000); await sleep(5000);
      const r = await punch(c); ok('O1 the office person is clocked in as before', r && r.clockIn && !r.clockOut, r); ok('O2 and has no round button', !(await c.ev(() => !!document.getElementById('gccl-pill')))); await shot(c, 'desk_office_no_button');
      await c.ev(() => { window._gcOpenTimesheets(); }); const b = await H.waitFor(c, () => !!document.querySelector('[data-gcclsheetout] button'), null, 8000); ok('O3 Clock out for today is on Timesheets for them (it was only behind the round button)', !!b); await shot(c, 'desk_office_clock_out');
      if (b) await c.page().click('[data-gcclsheetout] button'); await sleep(1200); const x = await punch(c); ok('O4 and it clocks out', x && x.clockOut && x.clockOutBy === 'tap' && !(await c.ev(() => !!document.querySelector('#_tsClose'))), x); await c.close();
    }
    if (ONLY.includes('P')) {
      world([sch('S1', 'P2', 'Drywall hang'), sch('S2', 'P1', 'Drywall finish'), sch('S3', 'L3', 'Walk the site')]);
      const c = await open(SUP, 'sup', true), pg = c.page();
      const card = await H.waitFor(c, () => { const e = document.querySelector('#_gcJobPick.gc-fh #gccl-card [data-gccl-ask]'); return e && e.getClientRects().length ? { t: document.getElementById('gccl-card').innerText, j: [...document.querySelectorAll('#gccl-card [data-gccl1]')].filter(b => b.getAttribute('data-gccl1')).map(b => b.innerText.replace(/\s+/g, ' ')), h: [...document.querySelectorAll('#gccl-card button')].map(b => Math.round(b.getBoundingClientRect().height)), y: document.getElementById('gccl-card').getBoundingClientRect().top } : null; }, null, 60000);
      ok('P1 first opening of the day: "Which job are you on today?" on top of Home', card && /Which job are you on today\?/.test(card.t) && card.y < 200, card);
      if (!card) { await shot(c, 'phone_no_question'); throw new Error('the phone never asks which job'); }
      ok('P2 today\'s two jobs as big buttons, then Another job, then No job; no bid on it', card && card.j.length === 2 && /Demo Clinic/.test(card.j[0]) && /Demo Kitchen/.test(card.j[1]) && /Another job/.test(card.t) && /No job \(shop/.test(card.t) && !BAD.test(card.t) && card.h.every(h => h >= 48), card);
      /* Home draws itself again many times while the day loads: the question may never be missing on the screen */
      await c.ev(() => { window.__gone = { n: 0, all: 0 }; const f = () => { const h = document.querySelector('#_gcJobPick.gc-fh'); if (h && h.children.length) { window.__gone.all++; const e = document.getElementById('gccl-card'); if (!e || !e.getClientRects().length) window.__gone.n++; } requestAnimationFrame(f); }; requestAnimationFrame(f); });
      ok('P3 nothing popped up over the screen', !(await c.ev(() => !!document.querySelector('.gccl-ov,#gccl-sheet'))) && !c.dialogs.length);
      await H.waitFor(c, async () => !!(await window._gcClockJob.punch()), null, 40000); await sleep(13000); await shot(c, 'phone_1_which_job');
      let r = await punch(c); ok('P4 the automatic clock-in ran; two jobs today: it asks, it does not guess', r && /^07:0\d$/.test(r.clockIn) && !(r.jobSegs || []).length, r); const cin = r && r.clockIn;
      const gone = await c.ev(() => window.__gone); ok('P4b it stays on Home while the day loads (never gone from the screen)', gone.all > 20 && gone.n === 0, gone);
      await pg.tap('#gccl-card [data-gccl1="P1"]'); await H.waitFor(c, () => !!document.querySelector('#gccl-card [data-gccl-on]'), null, 12000); await sleep(600); r = await punch(c);
      ok('P5 one tap: the day is on that job from the clock-in; the clock-in itself did not change', r && (r.jobSegs || []).length === 1 && r.jobSegs[0].pid === 'P1' && r.jobSegs[0].at === cin && r.clockIn === cin && !r.clockOut, r);
      const ln = await c.ev(() => { const e = document.getElementById('gccl-card'); return { t: e.innerText.replace(/\s+/g, ' '), h: e.getBoundingClientRect().height, pill: (() => { const p = document.getElementById('gccl-pill'); return !!(p && p.getClientRects().length); })() }; });
      ok('P6 one quiet line: On: Demo Kitchen Job since 7:02 · Switch (and no second button under it)', /On: Demo Kitchen Job since 7:0\d AM · Switch/.test(ln.t) && ln.h < 70 && !ln.pill, ln); await sleep(4500); await shot(c, 'phone_2_on_the_job');
      let own = null; const ck = 'gc_timeclock_super_k_example_test'; for (let i = 0; i < 40; i++) { own = (H.cget(ck) || []).find(x => x.id === r.id); if (own && (own.jobSegs || []).length) break; await sleep(250); } ok('P7 saved in the cloud on his own time sheet', own && own.jobSegs[0].pid === 'P1', own);

      /* test helper: today's punch put back to "no job picked", with this clock-in */
      const again = (inHM, o) => c.ev(async ([h, o]) => { const tc = window._gcTimeClock, l = await tc.list(), x = l.find(q => q.user === tc.user() && q.date === tc.today() && !q.manual); x.clockIn = x.actualIn = h || x.clockIn; delete x.jobSegs; delete x.jobPickDone; Object.assign(x, o || {}); x.updatedAt = new Date().toISOString(); await tc.save(l); window._gcClockJob.paint(); }, [inHM, o]);
      const asked = () => H.waitFor(c, () => { const e = document.querySelector('#gccl-card [data-gccl-ask]'); return !!(e && e.getClientRects().length); }, null, 12000);
      /* the clock tile first */
      await again(''); await asked(); const hrs0 = await c.ev(async () => { const x = await window._gcClockJob.punch(); return window._gcTimeClock.hoursOf(Object.assign({}, x, { clockOut: '15:32' })); });
      await pg.tap('#_gcJobPick.gc-fh [data-hq="clock"]'); const tq = await H.waitFor(c, () => { const o = document.getElementById('gccl-sheet'); return o && o.querySelector('[data-gccljob]') ? { t: o.innerText, j: [...o.querySelectorAll('[data-gccljob]')].map(b => b.getAttribute('data-gccljob')) } : null; }, null, 8000);
      ok('P8 the clock tile first: it asks the same thing, the same jobs first', tq && /Which job are you on today\?/.test(tq.t) && tq.j[0] === 'P2' && tq.j[1] === 'P1' && tq.j[tq.j.length - 1] === '' && !BAD.test(tq.t), tq); await sleep(300); await shot(c, 'phone_3_clock_tile_asks');
      if (tq) await pg.tap('#gccl-sheet [data-gccljob="P2"]'); await H.waitFor(c, async () => { const x = await window._gcClockJob.punch(); return x && (x.jobSegs || []).length ? 1 : null; }, null, 15000); r = await punch(c);
      ok('P9 …and the day is on that job from the clock-in', r && (r.jobSegs || []).length === 1 && r.jobSegs[0].pid === 'P2' && r.jobSegs[0].at === r.clockIn && r.clockIn === cin, r); await sleep(1500);
      await c.ev(() => { document.querySelectorAll('.gc-fh-sheet,.gc-ra-sheet,.gccl-ov,._gcSheetOv').forEach(x => x.remove()); if (!document.querySelector('#_gcJobPick.gc-fh')) window._gcField.open(); });
      const hrs1 = await c.ev(async () => { const x = await window._gcClockJob.punch(); return window._gcTimeClock.hoursOf(Object.assign({}, x, { clockOut: '15:32' })); }); ok('P10 the hours of the day are the same with and without a job', hrs0 === hrs1 && hrs1 > 8, [hrs0, hrs1]);
      /* another job, found by search, with no signal */
      await again(''); await asked(); await pg.context().setOffline(true); await sleep(500);
      await pg.tap('#gccl-card [data-gccl-more]'); await H.waitFor(c, () => !!document.querySelector('#gccl-sheet [data-gcclq]'), null, 8000); await pg.fill('#gccl-sheet [data-gcclq]', 'warehouse'); await sleep(600); await pg.tap('#gccl-sheet [data-gccljob="P9"]').catch(() => {});
      await H.waitFor(c, () => /Demo Warehouse Job/.test((document.querySelector('#gccl-card [data-gccl-on]') || {}).innerText || ''), null, 10000); await sleep(500); r = await punch(c); const up0 = (H.cget(ck) || []).find(x => x.id === (r || {}).id);
      ok('P11 no signal: Another job → search → the pick is kept on the phone', r && (r.jobSegs || []).length === 1 && r.jobSegs[0].pid === 'P9' && r.jobSegs[0].at === r.clockIn && ((up0 && up0.jobSegs || [])[0] || {}).pid !== 'P9', { r, up0 }); await shot(c, 'phone_4_no_signal');
      await pg.context().setOffline(false); let up = null; for (let i = 0; i < 160; i++) { up = (H.cget(ck) || []).find(x => x.id === r.id); if (up && (up.jobSegs || []).some(x => x.pid === 'P9')) break; await sleep(250); } ok('P12 …and it goes up when the signal is back', up && (up.jobSegs || []).some(x => x.pid === 'P9'), up);
      /* the first pick of the day comes 5 hours after the clock-in: from now, as always */
      await again('02:00'); await asked(); await pg.tap('#gccl-card [data-gccl1="P2"]'); await H.waitFor(c, () => !!document.querySelector('#gccl-card [data-gccl-on]'), null, 12000); await sleep(400); r = await punch(c);
      ok('P13 a first pick 5 hours after the clock-in counts from now; the time before stays no job', r && r.jobSegs && r.jobSegs[0].pid === 'P2' && r.jobSegs[0].at > '07:00' && r.clockIn === '02:00', r);
      /* Switch: the last job ends now */
      await again('06:30', { jobSegs: [{ pid: 'P1', at: '06:30', by: 'first-pick' }], jobPickDone: true }); await sleep(800); await pg.tap('#gccl-card [data-gccl-switch]'); await H.waitFor(c, () => !!document.querySelector('#gccl-sheet [data-gccljob=""]'), null, 8000); await sleep(300); await pg.tap('#gccl-sheet [data-gccljob=""]'); await sleep(1800); r = await punch(c);
      ok('P14 Switch → No job: the first job ends now, the punch stays one', r && r.jobSegs.length === 2 && r.jobSegs[0].at === '06:30' && r.jobSegs[1].pid === '' && r.jobSegs[1].at > '07:00' && /No job/.test(await c.ev(() => document.getElementById('gccl-card').innerText)), r);
      /* one job on the schedule: by itself, and the card says so */
      H.cset('schedule', [sch('S1', 'P2', 'Drywall hang'), sch('S3', 'L3', 'Walk the site')]); H.cset(ck, []); await c.ev(() => { localStorage.removeItem('gc_timeclock_mine_v1'); });
      await pg.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); const one = await H.waitFor(c, async () => { const e = document.querySelector('#gccl-card [data-gccl-on]'); if (!e || !window._gcClockJob) return null; const x = await window._gcClockJob.punch(); return x && (x.jobSegs || []).length ? { t: e.innerText.replace(/\s+/g, ' '), s: x.jobSegs, i: x.clockIn } : null; }, null, 90000);
      ok('P15 one job today: clocked in on it by itself, the card says so, with Switch', one && one.s.length === 1 && one.s[0].pid === 'P2' && one.s[0].at === one.i && /On: Demo Clinic Job since/.test(one.t) && /schedule/i.test(one.t) && /Switch/.test(one.t), one); await sleep(5000); await shot(c, 'phone_5_one_job_by_itself');
      ok('P16 no page errors from this, no dialogs, no amounts on the card', !c.errs.filter(e => /gccl|ClockJob/i.test(e)).length && !c.dialogs.length && !/\$/.test(await c.ev(() => document.getElementById('gccl-card').innerText)), c.errs.slice(0, 3)); await c.close();
    }
  }
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + (e && e.stack || e)); }
console.log(`CLOCKJOB: ${pass} passed, ${fail} failed (${Math.round((Date.now() - T0) / 1000)} s)`); process.exit(fail ? 1 : 0);
