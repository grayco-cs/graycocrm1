// test_MSGOWNER.mjs <build-dir> [shot-dir] — patch MSGCLEAR, part 2 (owner 12/17 on an Estimator's screen, 💬 Messages: "This is lagging,
// and why would he have these messages at all? And they don't even notify. He doesn't need extra stuff on his screen. Those are
// messages for Owner 1."). Offline harness, made-up company: 300 jobs, 200 leads, 60 unfiled robot items (Portal watch alerts that
// @-tag Owner 1, the office and Owner 2 with made-up sub names, Plan pickup, a GrayCo auto-answer text with a made-up customer text).
//   - an Estimator: no 📥 Unsorted, no Move, none of those items in his For you, and the sub names / customer text are not in the page
//   - Owner 1 (Team roles → the "Owner 1" title): sees them, Move files one onto a job; the robot items count in his For you / 💬 badge
//   - the office: the @Office Portal-watch alert is in its For you (it is tagged), but no Unsorted box
//   - the time to draw the Unsorted part of the page (build + put on the page + the job-dropdown relabel sweep) stays small
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MSGOWNER.mjs <dir with index.html> [shot dir]
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOT = process.argv[3] || process.env.GC_SHOT || '';
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const O1 = mail('u-wesley'), O2 = mail('u-nick'), OFF = mail('u-office'), EST = mail('u-sbiffle');
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const SUBS = ['Zephyr Demo Siding LLC', 'Quartzline Demo Roofing Inc'];
const CUST = 'Sample customer reply about the porch texts ZQX';
const USERS = [
  { id: 'mcu1', name: 'Demo Owner One', email: O1, role: 'Admin', title: 'Owner 1', payType: 'owner', active: true },
  { id: 'mcu2', name: 'Demo Owner Two', email: O2, role: 'Admin', title: 'Owner 2', payType: 'owner', active: true },
  { id: 'mcu3', name: 'Office Demo', email: OFF, role: 'Office Admin', title: 'office manager', active: true },
  { id: 'mcu4', name: 'Demo Estimator', email: EST, role: 'Estimator', title: 'Commercial Estimator', active: true }];
const JOBS = Array.from({ length: 300 }, (_, i) => ({ id: 'PJ' + i, autoPO: 'D' + (1000 + i), name: 'Demo Job ' + i, client: 'Demo Client ' + i, address: (100 + i) + ' Demo Street', pm: i % 3 ? 'Demo Owner One' : 'Demo Owner Two', estimator: i === 7 ? 'Demo Estimator' : '', status: 'active', contractSigned: true }));
const LEADS = Array.from({ length: 200 }, (_, i) => ({ id: 'LD' + i, name: 'Demo Lead ' + i, stage: 'New Lead', city: 'Memphis', createdAt: ago(100 + i), updatedAt: ago(100 + i) }));
const TO3 = [{ id: 'mcu1', e: O1, n: 'Demo Owner One', why: 'mention' }, { id: 'mcu3', e: OFF, n: 'Office Demo', why: 'mention' }, { id: 'mcu2', e: O2, n: 'Demo Owner Two', why: 'mention' }];
const MSGS = [];
for (let i = 0; i < 56; i++) MSGS.push({ id: 'PW' + i, pid: '', authorId: 'portal-watch', authorName: 'Portal watch ' + (i < 30 ? '2026-12-15' : '2026-12-16'), text: 'Portal: 2 subs got an error from the bid site (save) — no answer · ' + SUBS.join(', ') + ' · ⚙ Admin settings → 🌐 Portal health. @Demo Owner One @Office @Demo Owner Two', tags: ['mcu1', 'mcu3', 'mcu2'], notify: TO3, at: ago(60 - i) });
MSGS.push({ id: 'PP1', pid: '', authorId: 'plan-pickup', authorName: 'Plan pickup 2026-12-11', text: 'Which lead are these plans for? From ' + SUBS[1] + ' — 3 sheets', at: ago(70) });
MSGS.push({ id: 'PP2', pid: '', authorId: 'plan-pickup', authorName: 'Plan pickup 2026-12-11', text: 'Which lead are these plans for? 2 sheets', at: ago(71) });
MSGS.push({ id: 'AA1', pid: '', authorId: 'sms:9015550188', authorName: 'GrayCo auto-answer (text) 2026-10-28', text: CUST, source: 'sms', channel: 'sms', dir: 'in', smsFrom: '+19015550188', at: ago(80) });
MSGS.push({ id: 'AA2', pid: '', authorId: 'sms:9015550189', authorName: 'GrayCo auto-answer (text) 2026-10-28', text: 'Another sample customer text', source: 'sms', channel: 'sms', dir: 'in', smsFrom: '+19015550189', at: ago(81) });
/* his own: a message on his job that tags him */
MSGS.push({ id: 'EST1', pid: 'PJ7', authorId: 'mcu1', authorName: 'Demo Owner One', authorEmail: O1, text: '@Demo Estimator please price the siding', tags: ['mcu4'], notify: [{ id: 'mcu4', e: EST, n: 'Demo Estimator', why: 'mention' }], at: ago(1) });

H.resetCloud();
H.cset('users', USERS);
H.cset('projects', JOBS);
H.cset('leads', LEADS);
H.cset('gc_job_messages', JSON.stringify(MSGS));
H.cset('gc_office_tasks', JSON.stringify([]));
/* Owner 1 / Owner 2 saved in Team roles (server kv gc_owner_roles) — the title says the same */
H.cset('gc_owner_roles', { owner1: O1, owner2: O2 });

const W = []; const close = async () => { for (const c of W) await c.b.close().catch(() => {}); };
const ready = c => H.waitFor(c, () => (window._crm && (window._crm.users || []).length >= 4 && (window._crm.projects || []).length >= 300 && window._gcJM && window._gcMeUser && (window._gcMeUser() || {}).email && window._gcMsgUnsortedHtml) ? 1 : 0, null, 120000);
const open = async (name, email, opt) => { const c = await H.computer(name, Object.assign({ build, viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 }, opt || {})); W.push(c); await H.signIn(c, email, 9000); await ready(c); await c.ev(() => window._setView && window._setView('messages')); await H.waitFor(c, () => document.getElementById('gc-rp-msg') ? 1 : 0, null, 20000); await sleep(4000); return c; };
const view = c => c.ev(([SUBS, CUST]) => {
  const root = document.getElementById('gc-rp-msg'); const html = root ? root.innerHTML : '';
  const fy = [...document.querySelectorAll('#gc-rp-msg .gcjm-fyi')].map(b => b.getAttribute('data-mid'));
  const head = (((document.querySelector('#gc-rp-msg .gcjm-fy') || {}).textContent || '').match(/For you \((\d+)\)/) || [])[1];
  return { unsorted: !!document.querySelector('.gc-qa-unsorted'), rows: document.querySelectorAll('.gc-qa-urow').length, move: document.querySelectorAll('[data-qa-move]').length,
    subs: SUBS.filter(x => document.body.innerHTML.indexOf(x) >= 0), cust: document.body.innerHTML.indexOf(CUST) >= 0,
    pw: /Portal watch|Plan pickup|auto-answer/.test(html), fy, head: head == null ? 0 : +head, count: window._gcJobMsgForMeCount ? window._gcJobMsgForMeCount() : -1,
    opts: root ? root.querySelectorAll('.gc-qa-unsorted option:not([value=""])').length : 0, more: !!document.querySelector('[data-qa-more]') };
}, [SUBS, CUST]);
try {
  // ══════════ the Estimator ══════════
  const E = await open('EST', EST);
  ok(!!(await E.ev(() => (window._gcMeUser() || {}).email)), 'the Estimator is signed in, 💬 Messages open');
  let v = await view(E);
  ok(!v.unsorted && v.move === 0, 'Estimator: no 📥 Unsorted box, no Move buttons', v);
  ok(!v.pw, 'Estimator: no Portal watch / Plan pickup / auto-answer items on his Messages page', v);
  ok(v.subs.length === 0 && !v.cust, 'Estimator: the sub company names and the customer text are not in the page at all', v);
  ok(v.fy.length === 1 && v.fy[0] === 'EST1' && v.count === 1, 'Estimator: For you has only what names him (1)', v);
  if (SHOT) await E.page().screenshot({ path: SHOT + '/estimator_messages.png' });

  // ══════════ the office ══════════
  const F = await open('OFFICE', OFF);
  v = await view(F);
  ok(v.fy.some(id => /^PW/.test(id)) && v.count === 56, 'the office: the @Office Portal-watch alerts are in its For you (56)', { n: v.count, first: v.fy.slice(0, 3) });
  ok(!v.unsorted && v.move === 0 && !v.cust, 'the office: no Unsorted box / Move, no customer text', v);

  // ══════════ Owner 1 ══════════
  const O = await open('OWNER1', O1);
  v = await view(O);
  ok(v.unsorted && v.move >= 1 && v.subs.length === 2 && v.cust, 'Owner 1: 📥 Unsorted with the robot items and Move', v);
  ok(v.count === 60 && v.head === 60 && ['PP1', 'AA1'].every(id => v.fy.includes(id) || v.count > 30), 'Owner 1: all 60 count in his For you (the plan pickups and the auto-answer texts too)', { count: v.count, head: v.head });
  const badge = await O.ev(() => { const b = [...document.querySelectorAll('.gcjm-nb')].filter(x => /Messages/.test(x.parentElement ? x.parentElement.textContent : '')).map(x => x.textContent); const tb = document.querySelector('#gc-topbar [data-tb="msg"] .tb-n'); return b.length ? +b[0] : (tb && !tb.hidden ? +tb.textContent : 0); });
  ok(badge === 60, 'Owner 1: his 💬 badge counts them (60)', badge);
  ok(v.rows <= 30 && v.more, 'Owner 1: Unsorted shows 30 at a time with "Show more"', { rows: v.rows, more: v.more });
  ok(v.opts === 0, 'Owner 1: no job / lead options are built until a picker is opened (was every job + lead in every row)', v.opts);
  /* the time to draw the Unsorted part (what the page redraws every 1.2 s) + the job-dropdown relabel after a click */
  const T = await O.ev(() => {
    const runs = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const html = window._gcMsgUnsortedHtml();
      const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:-9999px;top:0;width:1200px'; d.innerHTML = html; document.body.appendChild(d); void d.offsetHeight;
      if (window._gcJobSelectSweep) window._gcJobSelectSweep();
      d.remove(); runs.push(performance.now() - t0);
    }
    runs.sort((a, b) => a - b);
    return { median: Math.round(runs[2]), runs: runs.map(Math.round), len: window._gcMsgUnsortedHtml().length, options: (window._gcMsgUnsortedHtml().match(/<option/g) || []).length };
  });
  console.log('    render (300 jobs, 200 leads, 60 unfiled): median ' + T.median + ' ms, runs ' + T.runs.join('/') + ', html ' + T.len + ' chars, ' + T.options + ' <option>s');
  ok(T.median < 150 && T.options <= 31, 'the Unsorted part draws in ' + T.median + ' ms (< 150 ms) with ' + T.options + ' options on the page', T);
  /* Move: open a row's picker (it fills then), pick a job, Move */
  const row = O.page().locator('.gc-qa-urow').filter({ hasText: 'Plan pickup' }).first();
  const pick = row.locator('select[data-qa-pick]');
  await pick.scrollIntoViewIfNeeded(); await pick.focus(); await sleep(200);
  const n = await pick.evaluate(s => s.options.length);
  ok(n >= 300, 'opening the picker fills it with the jobs and leads (' + n + ' options)', n);
  const mid = await pick.getAttribute('data-qa-pick');
  await pick.selectOption('PJ43');
  await row.locator('[data-qa-move]').click(); await sleep(2500);
  const mv = await O.ev(id => { const m = JSON.parse(localStorage.getItem('gc_job_messages') || '[]').find(x => x.id === id); return m && m.pid; }, mid);
  ok(mv === 'PJ43', 'Move files it on the job (' + mid + ' → ' + mv + ')', mv);
  if (SHOT) await O.page().screenshot({ path: SHOT + '/owner1_messages.png' });
  await O.page().locator('[data-qa-more]').click().catch(() => {}); await sleep(800);
  ok((await O.ev(() => document.querySelectorAll('.gc-qa-urow').length)) > 30, 'Show more draws the next 30');

  /* Owner 2 (an admin, but not Owner 1): no Unsorted */
  const T2 = await open('OWNER2', O2);
  v = await view(T2);
  ok(!v.unsorted && !v.cust, 'Owner 2 (admin, not Owner 1): no Unsorted, no customer text', v);
  ok(v.count === 56, 'Owner 2: only the Portal-watch alerts that tag him (56)', v.count);

  const errs = W.flatMap(c => c.errs).filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::/.test(e));
  ok(errs.length === 0, 'no page errors', errs.slice(0, 5));
  ok(W.every(c => !c.dialogs.length), 'no dialogs', W.map(c => c.dialogs));
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
finally { await close(); }
console.log('\nMSGOWNER: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
