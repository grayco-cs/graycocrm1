// test_NOJOBFIX.mjs <build-dir> [shot-dir] [before-build-dir] — patch NOJOBFIX (owner 12/14): "this isn't a schedule entry, it says
// review bid and it's due in 40 days, why am I seeing this". Offline harness, made-up people / jobs / schedule only.
//   0 · server: the 📋 Review bid row is written as a deadline / to-do on the bid (type reminder, kind deadline, todo, deadline =
//       the due day, bidJobId + link kept); an old "meeting" review row is turned into the deadline once; a 2nd run changes nothing;
//   1 · (optional) the old build: a Review bid row synced in → the dark full-screen "No job linked" box (the "before" shot);
//   2 · this build: Review bid / deadline / pre-bid / lead rows at load and synced in later → no box, no note; they are not in
//       🔧 Fix schedule items or the To-Do "not tied to a job" count; a stale old box put on the page is taken down at once;
//   3 · a person's own Save of a no-job row → the staff-palette note (no navy), Create project shows a name box in the note (no
//       prompt()), Skip is remembered per row (no second ask, out of 🔧 Fix schedule items); the fixer is the staff palette and
//       "Pick a job first" is in-page; desktop 1440 + phone 390 shots; no page errors, no dialogs.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.NODE_PATH = process.env.NODE_PATH || '/opt/node-tools/node_modules';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
const BEFORE = process.argv[4] ? path.resolve(process.argv[4]) : '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

/* ── 0. server ── */
console.log('0. server: the review row is a deadline on the bid');
{
  const IO = require(path.join(build, 'netlify/functions/_lib/planscope-io.js'));
  const D = IO._D, NOW = Date.parse('2026-12-14T15:00:00Z'), OA = 'owner-a@example.test';
  let SCHED = [{ id: IO.schedId('BJOLD', OA), pid: '', date: '2027-01-08', type: 'meeting', title: '📋 Review bid: Demo Plaza — due 2027-01-11', bidJobId: 'BJOLD', link: 'x', source: IO.SCHED_SRC, assigneeEmail: OA }];
  const KV = { redateWeekendV1: 'done', done: {} };
  Object.assign(D, { now: () => NOW, people: async () => ({}), index: async () => ({ byEmail: { [OA]: { name: 'Owner Alpha' } }, uid: {} }), owners: async () => ({ owner1: OA, owner2: '' }),
    kvRead: async k => ({ [k[0]]: KV }), kvCas: async (k, f) => { const v = f(JSON.parse(JSON.stringify(KV))); if (v) Object.assign(KV, v); return true; },
    post: async () => true, text: async () => ({ sent: 0, why: 'test' }),
    schedUpd: async m => { const r = m(JSON.parse(JSON.stringify(SCHED))); if (r) SCHED = r.list; return { ok: true }; } });
  const jobs = [{ id: 'BJ1', title: 'Demo Armory', ourDue: '2027-01-28', status: 'open' }];
  const o1 = await IO.sweep({ jobs, leads: [] });
  const r = SCHED.find(x => x.bidJobId === 'BJ1');
  ok(r && r.type === 'reminder' && r.kind === 'deadline' && r.todo === true && r.deadline === '2027-01-28', 'Review bid row: type reminder, kind deadline, todo, deadline = due day', r && { type: r.type, kind: r.kind, todo: r.todo, deadline: r.deadline });
  ok(r && r.bidJobId === 'BJ1' && /#bidreview=BJ1/.test(r.link) && r.internal === true && r.system === true && r.source === IO.SCHED_SRC, '…linked to the bid, internal, system source', r && { link: r.link, src: r.source });
  ok(r && /^📋 Review bid: Demo Armory — due 2027-01-28$/.test(r.title) && r.date === IO.reviewDay('2027-01-28'), '…on the work day before the due day (still shows on calendars)', r && { t: r.title, d: r.date });
  const jobs2 = jobs.concat([{ id: 'BJOLD', title: 'Demo Plaza', ourDue: '2027-01-11', status: 'open' }]);
  await IO.sweep({ jobs: jobs2, leads: [] });
  const old = SCHED.find(x => x.bidJobId === 'BJOLD');
  ok(old && old.type === 'reminder' && old.kind === 'deadline' && old.deadline === '2027-01-11', 'an old "meeting" review row becomes the deadline', old && { type: old.type, kind: old.kind });
  const snap = JSON.stringify(SCHED); const o3 = await IO.sweep({ jobs: jobs2, leads: [] });
  ok(JSON.stringify(SCHED) === snap && !o3.sched, 'a second run changes nothing', o3);
  ok(o1.sched >= 1 && !o1.schedError, 'first run wrote the row', o1);
}

const H = await import(pathToFileURL(HARNESS).href);
/* STOREPRICES (owner 12/15): the made-up company already connected every supplier account, so no SUPACCT_* To-Do card covers the page */
(await import('./lib/slice2/supacct.mjs')).supplierAccountsConnected(H.onFn, process.argv[2] || process.cwd());
const sleep = H.sleep;
const NICK = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === 'Nick Gray');
const ago = new Date(Date.now() - 864e5).toISOString();
const REVIEW = { id: 'SCH_bidreview_live', source: 'planscope-review', bidJobId: 'BJ1', link: 'https://example.test/#bidreview=BJ1', title: '📋 Review bid: Demo Armory — due 2027-01-28', date: '2027-01-27', time: '08:00', type: 'meeting', createdBy: 'Bid review', by: 'Bid review', pid: '', internal: true, staffOnly: true, assignee: 'Nick Gray', assigneeEmail: NICK };
function world(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }]);
  H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen Job', client: 'Sample Homeowner A', address: '101 Demo St', pm: 'Nick Gray', status: 'Active', contractSigned: true, updatedAt: ago }]);
  H.cset('leads', []);
  H.cset('schedule', [{ id: 'S_P1WORK', pid: 'P1', title: 'Hang drywall', date: '2026-12-15', time: '09:00', scope: 'company', type: 'work', updatedAt: ago },
    Object.assign({}, REVIEW, { id: 'SCH_bidreview_atload', bidJobId: 'BJ0', title: '📋 Review bid: Demo Depot — due 2027-01-20' })]);
  ['invoices', 'projectDocs', 'punch', 'timesheets', 'customers'].forEach(k => H.cset(k, []));
}
const INIT = `try{localStorage.setItem('gc_gdrive_connected','1')}catch(e){}` + `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const OPEN = [];
async function open(b, mobile){
  const c = await H.computer(mobile ? 'phone' : 'desk', { build: b, mobile, viewport: mobile ? { width: 390, height: 780 } : { width: 1440, height: 900 }, init: INIT }); OPEN.push(c);
  await H.signIn(c, NICK, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.schedule || []).length >= 2, null, 90000);
  await sleep(5000);
  try { const cdp = await c.page().context().newCDPSession(c.page()); await cdp.send('Emulation.setDeviceMetricsOverride', mobile ? { width: 390, height: 780, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); } catch (e) {}
  await c.ev(() => { window.__add = rows => { try { if (window._setSchedule) window._setSchedule(prev => (prev || []).concat(rows)); } catch (e) {} try { window._crm.schedule = (window._crm.schedule || []).concat(rows); } catch (e) {} }; });
  return c;
}
const SHOT = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n) }); };
const bigBox = c => c.ev(() => [...document.body.children].some(d => { const r = d.getBoundingClientRect(); return getComputedStyle(d).position === 'fixed' && r.width >= innerWidth - 2 && r.height >= innerHeight - 2 && /No job linked/.test(d.textContent || ''); }));
const NAVY = /rgb\((15, 36, 64|30, 58, 95|10, 22, 40)\)/;
const navyIn = (c, sel) => c.ev(([sel, rx]) => { const r = new RegExp(rx); const el = document.querySelector(sel); if (!el) return null; return [el, ...el.querySelectorAll('*')].some(x => { const s = getComputedStyle(x); return r.test(s.backgroundColor) || r.test(s.borderTopColor); }); }, [sel, NAVY.source]);

try {
  if (BEFORE) {
    console.log('1. before (old build)');
    for (const mobile of [false, true]) {
      world(); const c = await open(BEFORE, mobile);
      await c.ev(r => window.__add([r]), REVIEW);
      await H.waitFor(c, () => /without a project/.test(document.body.innerText), null, 15000);
      const bx = await bigBox(c); if (!mobile) ok(bx, 'desktop: the old build boxes a synced Review bid row'); else console.log('    phone, old build: box ' + (bx ? 'shown' : 'not shown in this run'));
      await SHOT(c, mobile ? 'before_phone.png' : 'before_desktop.png');
      await c.close(); OPEN.pop();
    }
  }

  for (const mobile of [false, true]) {
    const W = mobile ? 'phone' : 'desktop';
    console.log((BEFORE ? '2' : '1') + '. after — ' + W);
    world(); const c = await open(build, mobile);
    ok(!(await bigBox(c)) && !(await c.ev(() => !!document.getElementById('gc-nojob-note'))), W + ': Review bid row at load → no box, no note');
    await c.ev(r => window.__add([r,
      { id: 'S_DL', kind: 'deadline', deadline: '2027-02-01', title: 'Bid package due', date: '2027-02-01', createdBy: 'Nick Gray' },
      { id: 'S_PB', source: 'prebid', prebidKey: 'lead:L1', leadId: 'L1', title: 'Pre-bid meeting — Demo Armory', date: '2027-01-05', createdBy: 'Pre-bid meetings' },
      { id: 'S_AUTO', title: 'Follow up on bid board item', date: '2027-01-06', createdBy: 'Automation' }]), REVIEW);
    await sleep(6500);
    ok(!(await bigBox(c)) && !(await c.ev(() => !!document.getElementById('gc-nojob-note'))), W + ': Review bid / deadline / pre-bid / automation rows synced in → no box, no note');
    /* a person taps Save, but the new row is a system row → nothing */
    await c.ev(r => { const b = document.createElement('button'); b.id = 'nj-t-save'; b.textContent = 'Save'; b.style.cssText = 'position:fixed;top:70px;right:10px;z-index:100100';
      b.onclick = () => window.__add([Object.assign({}, r, { id: 'SCH_bidreview_x' + Date.now() })]); document.body.appendChild(b); }, REVIEW);
    await c.page().click('#nj-t-save'); await sleep(4500);
    ok(!(await c.ev(() => !!document.getElementById('gc-nojob-note'))), W + ': a Review bid row right after a Save → no note');
    const orph = await c.ev(() => window._gcOrphanSchedule().map(e => e.id));
    ok(orph.length === 0, W + ': none of them in 🔧 Fix schedule items / the To-Do count', orph);
    /* a stale old box (a saved copy of an older build) comes down at once */
    await c.ev(() => { const ov = document.createElement('div'); ov.id = 'old-box'; ov.style.cssText = 'position:fixed;inset:0;background:rgba(6,12,20,.9)'; ov.innerHTML = '<div>No job linked<button id="_npYes">Create project</button><button id="_npNo">Skip — just a meeting</button></div>'; document.body.appendChild(ov); });
    await sleep(150);
    ok(!(await c.ev(() => !!document.getElementById('old-box'))), W + ': a stale old box is taken down');

    /* the person's own no-job row → the note */
    const MINE = 'S_MINE_' + W;
    await c.ev(id => { document.getElementById('nj-t-save').onclick = () => window.__add([{ id, title: 'Coffee with the supplier', date: '2027-01-07', time: '08:00', type: 'meeting', createdBy: 'Nick Gray' }]); }, MINE);
    await c.page().click('#nj-t-save');
    await H.waitFor(c, () => !!document.getElementById('gc-nojob-note'), null, 6000);
    const nt = await c.ev(() => { const n = document.getElementById('gc-nojob-note'); if (!n) return null; const r = n.getBoundingClientRect(); return { h: r.height, w: r.width, l: r.left, iw: innerWidth, t: n.innerText, bg: getComputedStyle(n).backgroundColor }; });
    ok(nt && nt.h < 220 && nt.bg === 'rgb(255, 255, 255)' && /No job linked/.test(nt.t) && /Create project/.test(nt.t) && /Skip/.test(nt.t), W + ': my own Save of a no-job row → a white in-page note with Create project / Skip', nt);
    ok(nt && nt.l >= 15 && nt.l + nt.w <= nt.iw - 15, W + ': fits the screen with a 16px gutter', nt);
    ok((await navyIn(c, '#gc-nojob-note')) === false, W + ': no navy in the note');
    ok(!(await bigBox(c)), W + ': no full-screen box');
    await c.ev(() => document.querySelector('#gc-nojob-note [data-nj-create]').click());
    const fm = await c.ev(() => { const f = document.querySelector('#gc-nojob-note [data-nj-form]'); const i = document.querySelector('#gc-nojob-note [data-nj-name]'); return f && !f.hidden && i ? i.value : null; });
    ok(fm === 'Coffee with the supplier', W + ': Create project → a name box in the note (no prompt())', fm);
    await SHOT(c, mobile ? 'after_phone.png' : 'after_desktop.png');
    await c.ev(() => document.querySelector('#gc-nojob-note [data-nj-skip]').click());
    const sk = await c.ev(id => ({ note: !!document.getElementById('gc-nojob-note'), ls: !!JSON.parse(localStorage.getItem('gc_nojob_skip') || '{}')[id], orph: window._gcOrphanSchedule().map(e => e.id) }), MINE);
    ok(!sk.note && sk.ls && sk.orph.indexOf(MINE) < 0, W + ': Skip is remembered for that row and it leaves 🔧 Fix schedule items', sk);
    ok(await c.ev(id => !window._gcNoJobCheck.handMade((window._crm.schedule || []).find(e => e.id === id)), MINE), W + ': that row is never asked about again');

    /* 🔧 Fix schedule items: staff palette, in-page "Pick a job first" */
    await c.ev(() => window.__add([{ id: 'S_ORPH', title: 'Walk the site', date: '2027-01-09', createdBy: 'Nick Gray' }]));
    await c.ev(() => window._gcOpenFixSchedule());
    await sleep(300);
    const fx = await c.ev(() => { const h = [...document.querySelectorAll('h2')].find(x => /Fix schedule items/.test(x.textContent)); const card = h && h.parentNode && h.parentNode.parentNode; if (!card) return null; card.id = 'nj-fix-card';
      return { bg: getComputedStyle(card).backgroundColor, rows: card.querySelectorAll('._fxAssign').length, txt: card.innerText }; });
    ok(fx && fx.bg === 'rgb(255, 255, 255)' && fx.rows === 1 && /Walk the site/.test(fx.txt) && !/Review bid/.test(fx.txt), W + ': 🔧 Fix schedule items: white, only the hand-made orphan', fx);
    ok((await navyIn(c, '#nj-fix-card')) === false, W + ': no navy in the fixer');
    await c.ev(() => document.querySelector('#nj-fix-card ._fxAssign').click());
    await sleep(200);
    ok(await c.ev(() => /Pick a job first/.test(document.getElementById('nj-fix-card').innerText)), W + ': "Pick a job first" shown in the page');
    if (!mobile) await SHOT(c, 'after_fixer_desktop.png'); else await SHOT(c, 'after_fixer_phone.png');
    ok(c.dialogs.length === 0, W + ': no browser dialogs', c.dialogs);
    ok(c.errs.length === 0, W + ': no page errors', c.errs);
    await c.close(); OPEN.pop();
  }
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
finally { for (const c of OPEN) try { await c.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
