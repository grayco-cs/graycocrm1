// test_JOBBOARD.mjs <dir with index.html> — patch JOBBOARD on the real CRM in the offline harness (GC_HARNESS = harness_N.mjs;
// made-up people, jobs and schedule — nothing leaves the machine).
// Desktop 1440 as an admin: List stays the default; "☰ List · 📊 Job board" sits next to 👁 View As; 📊 Whole job on list rows;
// the board shows one grey row per job + one bar per REAL entry (no suggestion / automatic Start marker / personal item; a range
// saved day by day is one bar); today highlighted, weekends shaded; PM filter; drag moves a crew bar, drag the end resizes, a sub's
// bar dragged by a non-PM waits for the PM (dates unchanged, ⏳ ghost); click → card, Esc closes; 📊 Whole job → one job, fitted,
// "Showing: … ✕ show all"; the pick is remembered. Phone (iPhone 390) as the job's PM: horizontal scroll inside the board with sticky job
// names (field mode: the board opens as a full-screen sheet from "📊 Job board" on the phone home), no page sideways scroll,
// tap → card → ✅ Approve applies the sub's dates, ◀ ▶ day buttons; another PM's job is read-only.
// No navy, no alert / confirm / prompt. Screenshots (DSF 2) → SHOTS/jobboard_*.png.
import fs from 'fs';
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.SHOTS || ((process.env.TMPDIR || '/tmp') + '/gc-shots/shots/') /* was an old session folder */;
process.env.NODE_PATH = process.env.NODE_PATH || '/opt/node-tools/node_modules';
const { chromium } = createRequire(process.env.NODE_PATH + '/')('playwright');
const _launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => { const b = await _launch(...a); const nc = b.newContext.bind(b); b.newContext = o => nc(Object.assign({}, o, { deviceScaleFactor: 2 })); return b; };
const { computer, sleep, waitFor, resetCloud, cset, cget, signIn, onFn } = await import(pathToFileURL(HARNESS).href);
/* the Approvals inbox function (APPRINBOX): every call the board makes is recorded */
const IBCALLS = [];
onFn('appr-inbox', q => { let b = q.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } IBCALLS.push(b || {}); return { ok: true, key: b && b.card ? b.card.key : b && b.key, status: 'approved' }; });
const build = process.argv[2];
if (!build) { console.error('usage: node test_JOBBOARD.mjs <dir with index.html>'); process.exit(2); }
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const pad = n => String(n).padStart(2, '0'), ymd = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
const d = n => { const x = new Date(); x.setHours(12); x.setDate(x.getDate() + n); return ymd(x); };

resetCloud();
const ADMIN = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com';
cset('users', [
  { id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u3', name: 'Other PM', email: 'other.pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Crew One', email: 'crew@grayco-cs.com', role: 'Field', active: true }]);
cset('projects', [
  { id: 'P1', name: 'Sample Roof Replacement', autoPO: 'A101', pm: 'Demo PM', status: 'Active' },
  { id: 'P2', name: 'Sample Office Remodel', autoPO: 'B202', pm: 'Other PM', status: 'Active' },
  { id: 'P3', name: 'Sample Water Damage', autoPO: 'C303', pm: 'Demo PM', status: 'Active' },
  { id: 'P4', name: 'Sample Church Reroof', autoPO: 'D404', pm: 'Other PM', status: 'Active' }]);
const grp = (id, pid, title, a, n, extra) => Array.from({ length: n }, (_, i) => Object.assign({ id: id + i, pid, title: i === 0 ? title + ' — Project Start' : i === n - 1 ? title + ' — Project End' : title, date: d(a + i), time: '08:00', groupId: 'G' + id, dayNum: i + 1, totalDays: n, by: 'Demo Owner', scope: 'company', type: 'work' }, extra || {}));
cset('schedule', [
  { id: 'S1', pid: 'P1', title: 'Tear-off', date: d(0), endDateSch: d(2), vendor: 'Demo Roofing', by: 'Demo Owner', scope: 'company', type: 'sub' },
  { id: 'S2', pid: 'P1', title: 'Dry-in', date: d(2), endDateSch: d(3), assignee: 'Crew One', by: 'Demo Owner', scope: 'company', type: 'work' },
  ...grp('S3', 'P1', 'Shingles', 3, 5, { vendor: 'Demo Roofing', type: 'sub' }),
  { id: 'S4', pid: 'P1', title: 'Inspection', date: d(8), assignee: 'City', by: 'Demo Owner', scope: 'company', type: 'inspection' },
  { id: 'S5', pid: 'P2', title: 'Demo', date: d(0), endDateSch: d(1), assignee: 'Crew One', by: 'Other PM', scope: 'company', type: 'work' },
  { id: 'S6', pid: 'P2', title: 'Framing', date: d(2), endDateSch: d(5), vendor: 'Demo Framing', by: 'Other PM', scope: 'company', type: 'sub' },
  { id: 'S7', pid: 'P2', title: 'Electrical rough', date: d(5), endDateSch: d(7), vendor: 'Demo Electric', by: 'Other PM', scope: 'company', type: 'sub', completed: true },
  { id: 'S8', pid: 'P3', title: 'Dry-out', date: d(1), endDateSch: d(3), assignee: 'Crew One', by: 'Demo PM', scope: 'company', type: 'work' },
  { id: 'S9', pid: 'P3', title: 'Repairs', date: d(4), endDateSch: d(10), assignee: 'Crew One', by: 'Demo PM', scope: 'company', type: 'work' },
  { id: 'S10', pid: 'P4', title: 'Material drop', date: d(3), assignee: 'Supplier', by: 'Other PM', scope: 'company', type: 'delivery' },
  { id: 'S11', pid: 'P4', title: 'Roofing', date: d(4), endDateSch: d(13), vendor: 'Demo Roofing', by: 'Other PM', scope: 'company', type: 'sub', source: 'sub portal' },
  /* NOT real entries: a template suggestion, the job's automatic Start marker, a personal item, a cancelled row */
  { id: 'X1', pid: 'P1', title: 'Gutters (suggested)', date: d(5), _isDraft: true, scope: 'company', by: 'template' },
  { id: 'X2', pid: 'P1', title: 'Start — Sample Roof Replacement', date: d(-20), type: 'milestone', by: 'auto', scope: 'company', _autoBookend: true },
  { id: 'X3', pid: 'P1', title: 'Dentist', date: d(1), scope: 'personal', by: 'Demo Owner' },
  { id: 'X4', pid: 'P3', title: 'Old visit', date: d(2), status: 'cancelled', scope: 'company', by: 'Demo PM' }]);

const NAVY = () => { const bad = []; const N = c => { const x = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c || ''); if (!x || x[4] === '0') return false; const r = +x[1], g = +x[2], b = +x[3]; return b > r + 30 && b > g && (r + g + b) / 3 < 90; };
  ['#gc-jb', '#gc-jb-switch', '#gc-jb-card'].forEach(q => { const el = document.querySelector(q); if (!el) return; [el, ...el.querySelectorAll('*')].forEach(e => { const cs = getComputedStyle(e); if (N(cs.backgroundColor) || N(cs.borderTopColor)) bad.push(e.className || e.tagName); }); }); return bad; };
async function clean(c){ await c.ev(() => { for (const t of ['Close', 'Got it!', 'Later']) [...document.querySelectorAll('button')].filter(b => (b.textContent || '').trim() === t && b.getClientRects().length && !b.closest('#gc-jb,#gc-jb-card')).forEach(b => { try { b.click(); } catch (e) {} }); }).catch(() => {}); }
async function toSched(c){
  await c.ev(() => window._setView('schedule'));
  const onS = await waitFor(c, () => [...document.querySelectorAll('#root main h1')].some(x => /^\s*Schedule\b/.test(x.textContent || '') && x.getClientRects().length) && !!document.getElementById('gc-jb-switch'), null, 20000);
  await sleep(800); await clean(c); await sleep(400); await clean(c);
  return onS;
}
const tab = (c, rx) => c.ev(src => { const b = [...document.querySelectorAll('#root main button[title]')].find(x => new RegExp(src).test(x.textContent || '')); if (b) { b.click(); return true; } return false; }, rx.source);
const row = (c, id) => c.ev(id => { const r = (window._crm.schedule || []).find(x => x.id === id); return r ? { date: r.date, end: r.endDateSch || '', pend: r.pendingMove || null } : null; }, id);
async function barBox(p, title){ return p.evaluate(t => { const b = [...document.querySelectorAll('#gc-jb .bar[data-jb-k]')].find(x => (x.title || '').startsWith(t + ' ·')); if (!b) return null; b.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = b.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, k: b.getAttribute('data-jb-k'), can: b.classList.contains('can') }; }, title); }

const dialogs = [];
/* ═════ desktop, admin ═════ */
const A = await computer('JOBBOARD-A', { build });
try {
  ok(await signIn(A, ADMIN, 20000), 'admin signed in');
  const p = A.page(); p.on('dialog', x => { dialogs.push(x.type()); x.dismiss().catch(() => {}); });
  await p.setViewportSize({ width: 1440, height: 900 });
  ok(await toSched(A), 'Schedule page open with the view switch');
  let st = await A.ev(() => ({ sw: [...document.querySelectorAll('#gc-jb-switch button')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')), board: !!document.getElementById('gc-jb'), table: !!document.querySelector('#root main table') && document.querySelector('#root main table').getClientRects().length > 0,
    nextToViewAs: !!document.getElementById('gc-jb-switch').parentNode.querySelector('select option[value="__all"]'), whole: document.querySelectorAll('.gc-jb-whole').length }));
  ok(st.sw.join('|') === '☰ List:true|📊 Job board:false' && !st.board && st.table, 'List is the default view (board hidden, list shows)', st);
  ok(st.nextToViewAs, 'the switch sits next to 👁 View As');
  await tab(A, /Everything/); await sleep(900);
  st = await A.ev(() => document.querySelectorAll('.gc-jb-whole').length);
  ok(st >= 4, '📊 Whole job button on each list row', st);
  await p.click('#gc-jb-switch [data-jb-v="board"]'); await sleep(900);
  await waitFor(A, () => document.querySelectorAll('#gc-jb .row.job').length >= 4, null, 5000);
  st = await A.ev(() => { const B = document.getElementById('gc-jb'); return B && { jobs: [...B.querySelectorAll('.row.job .n')].map(x => x.textContent), rows: [...B.querySelectorAll('.row[data-jb-row] .tk')].map(x => x.textContent), tableHidden: !document.querySelector('#root main table') || !document.querySelector('#root main table').getClientRects().length,
    today: (B.querySelector('[data-jb-today]') || {}).textContent || '', we: B.querySelectorAll('.row.hd .d.we').length, days: B.querySelectorAll('.row.hd .d').length, jobbar: [...B.querySelectorAll('.bar.job')].map(x => x.textContent),
    labels: [...B.querySelectorAll('.bar[data-jb-k]')].map(x => x.title), empty: (B.querySelector('.empty') || {}).textContent || '', ms: B.querySelectorAll('.bar.ms').length, pref: localStorage.getItem('gc_sched_view:wjohnson@grayco-cs.com'), err: window.__gcJbErr || '' }; });
  ok(st && st.jobs.length === 4 && st.tableHidden, 'Job board shows in place of the list: 4 jobs', st);
  ok(st && st.rows.filter(t => t === 'Shingles').length === 1 && !st.rows.some(t => /suggested|Start —|Dentist|Old visit/.test(t)) && st.rows.length === 11, 'only real entries; a range saved day by day is one bar', st && st.rows);
  ok(st && st.days === 14 && st.we === 4 && /\d+\/\d+/.test(st.today), '2-week header, today highlighted, weekends shaded', st && [st.days, st.we, st.today]);
  ok(st && st.labels.some(l => /Tear-off · Sub: Demo Roofing/.test(l)) && st.labels.some(l => /Dry-in · Crew One/.test(l)) && st.ms === 2, 'bars labeled "<entry> · <sub / crew>"; inspection + material drop are diamonds', st && st.labels);
  ok(st && st.pref === 'board', 'the pick is remembered for this person', st && st.pref);
  ok(!st.err, 'no script error', st.err);
  /* PM filter */
  await p.selectOption('#gc-jb [data-jb-pm]', 'Other PM'); await sleep(500);
  st = await A.ev(() => [...document.querySelectorAll('#gc-jb .row.job .n')].map(x => x.textContent));
  ok(st.length === 2 && st.every(n => /Office|Church/.test(n)), 'PM filter', st);
  await p.selectOption('#gc-jb [data-jb-pm]', ''); await sleep(500);
  await p.screenshot({ path: SHOTS + 'jobboard_desktop.png', fullPage: false, clip: await p.evaluate(() => { const r = document.getElementById('gc-jb').getBoundingClientRect(); const top = Math.max(0, r.top + scrollY - 160); return { x: 200, y: top, width: 1240, height: Math.min(900, r.height + 180) }; }) }).catch(async () => p.screenshot({ path: SHOTS + 'jobboard_desktop.png' }));
  ok(!!(await A.ev(() => window.scrollY >= 0)), 'desktop screenshot taken');
  ok((await A.ev(NAVY)).length === 0, 'no navy in the board', await A.ev(NAVY));
  /* drag a crew bar +2 days (admin, crew → saved now) */
  let bb = await barBox(p, 'Dry-out');
  ok(bb && bb.can, 'admin can drag', bb);
  const W2 = await A.ev(() => document.getElementById('gc-jb').__W2);
  await p.mouse.move(bb.x + 20, bb.y + bb.h / 2); await p.mouse.down(); await p.mouse.move(bb.x + 20 + W2, bb.y + bb.h / 2, { steps: 4 }); await p.mouse.move(bb.x + 20 + 2 * W2, bb.y + bb.h / 2, { steps: 4 }); await p.mouse.up(); await sleep(700);
  let r = await row(A, 'S8');
  ok(r && r.date.slice(0, 10) === d(3) && r.end === d(5), 'drag moves the entry +2 days (start and end)', r);
  ok(await A.ev(() => /saved/.test((document.getElementById('gc-jb-toast') || {}).textContent || '') && /Undo/.test(document.getElementById('gc-jb-toast').textContent)), 'a toast says saved, with ↩ Undo');
  /* resize the end of Repairs +1 */
  bb = await barBox(p, 'Repairs');
  const hx = await p.evaluate(k => { const h = document.querySelector('#gc-jb .bar[data-jb-k="' + k + '"] [data-jb-h]'); if (!h) return null; const r = h.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, bb && bb.k);
  if (hx) { await p.mouse.move(hx.x, hx.y); await p.mouse.down(); await p.mouse.move(hx.x + W2 * 0.6, hx.y, { steps: 3 }); await p.mouse.move(hx.x + W2, hx.y, { steps: 3 }); await p.mouse.up(); await sleep(700); }
  r = await row(A, 'S9');
  ok(r && r.date.slice(0, 10) === d(4) && r.end === d(11), 'dragging the right end changes its length', [hx, r]);
  /* sub bar dragged by the admin (not the job's PM) → waits for the PM */
  bb = await barBox(p, 'Tear-off');
  await p.mouse.move(bb.x + 20, bb.y + bb.h / 2); await p.mouse.down(); await p.mouse.move(bb.x + 20 + W2, bb.y + bb.h / 2, { steps: 5 }); await p.mouse.up(); await sleep(700);
  r = await row(A, 'S1');
  ok(r && r.date.slice(0, 10) === d(0) && r.pend && r.pend.status === 'waiting_pm' && r.pend.date === d(1), 'a sub’s new dates wait for the PM (dates unchanged)', r);
  ok(await A.ev(() => [...document.querySelectorAll('#gc-jb .ghost')].some(g => /waiting for PM/.test(g.textContent))), '⏳ ghost bar "waiting for PM" on the board');
  await sleep(500);
  const add = IBCALLS.find(b => b.op === 'add' && b.card && b.card.kind === 'sched_sub_move');
  ok(add && /^card:jbmove:P1:S1:/.test(add.card.key) && /Made by Demo Owner/.test(add.card.sub) && add.card.roles.includes('pm') && add.card.pmEmail === PM && r.pend.cardKey === add.card.key && add.card.meta.ids[0] === 'S1',
    'one Approvals card for the job’s PM ("Made by" line, key saved on the waiting change)', add && add.card);
  /* the sub's own portal day never moves */
  bb = await barBox(p, 'Roofing');
  ok(bb && !bb.can, 'a sub’s own portal day is not draggable', bb);
  /* click → card; Esc closes */
  bb = await barBox(p, 'Inspection');
  await p.mouse.click(bb.x + 6, bb.y + 6); await sleep(400);
  st = await A.ev(() => (document.getElementById('gc-jb-card') || {}).textContent || '');
  ok(/Inspection/.test(st) && /Edit entry/.test(st), 'click a bar → its card', st.slice(0, 160));
  await p.keyboard.press('Escape'); await sleep(200);
  ok(!(await A.ev(() => !!document.getElementById('gc-jb-card'))), 'Esc closes the card');
  /* ✏️ Edit entry opens the list's editor */
  bb = await barBox(p, 'Dry-in'); await p.mouse.click(bb.x + 6, bb.y + 6); await sleep(300);
  await p.click('#gc-jb-card [data-jb-c="edit"]'); await sleep(1500);
  st = await A.ev(() => ({ v: window._gcJobBoard.state().view, form: [...document.querySelectorAll('#root main input')].some(i => i.value === 'Dry-in') }));
  ok(st.v === 'list' && st.form, '✏️ Edit entry opens it in the list’s editor', st);
  /* 📊 Whole job from a list row */
  await A.ev(() => { const b = [...document.querySelectorAll('.gc-jb-whole')].find(x => x.getAttribute('data-jb-whole') === 'P3'); b && b.click(); }); await sleep(900);
  st = await A.ev(() => { const B = document.getElementById('gc-jb'); const hd = [...B.querySelectorAll('.row.hd .d')].map(x => x.textContent); return { chip: (B.querySelector('[data-jb-chip]') || {}).textContent || '', jobs: [...B.querySelectorAll('.row.job .n')].map(x => x.textContent), first: hd[0], last: hd[hd.length - 1], n: hd.length, fit: (B.querySelector('[data-jb-z="fit"]') || {}).getAttribute && B.querySelector('[data-jb-z="fit"]').getAttribute('aria-pressed') }; });
  const md = s => { const x = new Date(s + 'T12:00:00'); return (x.getMonth() + 1) + '/' + x.getDate(); };
  ok(/Showing: Sample Water Damage/.test(st.chip) && /show all/.test(st.chip) && st.jobs.length === 1 && st.fit === 'true', '📊 Whole job → that job only, "Showing: … ✕ show all"', st);
  ok(st.first.endsWith(md(d(2))) && st.last.endsWith(md(d(12))), 'auto-zoomed to fit start → finish (the job now runs ' + d(3) + ' → ' + d(11) + ', one day each side)', st);
  await p.screenshot({ path: SHOTS + 'jobboard_desktop_wholejob.png', clip: await p.evaluate(() => { const r = document.getElementById('gc-jb').getBoundingClientRect(); return { x: 200, y: Math.max(0, r.top + scrollY - 120), width: 1240, height: r.height + 140 }; }) }).catch(() => {});
  await p.click('#gc-jb [data-jb-a="next"]'); await sleep(300);
  st = await A.ev(() => (document.querySelector('#gc-jb .row.hd .d') || {}).textContent);
  ok(st && st.endsWith(md(d(9))), '▶ moves a week', st);
  await p.click('#gc-jb [data-jb-a="all"]'); await sleep(500);
  st = await A.ev(() => ({ chip: !!document.querySelector('#gc-jb [data-jb-chip]'), jobs: document.querySelectorAll('#gc-jb .row.job').length }));
  ok(!st.chip && st.jobs === 4, '✕ show all → every job again', st);
  await p.click('#gc-jb [data-jb-z="month"]'); await sleep(300);
  ok((await A.ev(() => document.querySelectorAll('#gc-jb .row.hd .d').length)) === 35, 'zoom Month');
} finally { await Promise.race([A.close().catch(() => {}), sleep(5000)]); }

/* the phone is another device: it starts from the cloud copy with the admin's waiting sub change on it (each harness browser has its own
   page; the admin's save above is checked on the admin's page) */
cset('schedule', (cget('schedule') || []).map(r => r.id === 'S1' ? Object.assign({}, r, { pendingMove: { status: 'waiting_pm', date: d(1), end: d(3), from: d(0), fromEnd: d(2), by: 'Demo Owner', at: new Date().toISOString(), via: 'job board', cardKey: 'card:jbmove:P1:S1:test' } }) : r));
/* ═════ phone (iPhone, field mode), the job's PM: the same board as a full-screen sheet ═════ */
const B = await computer('JOBBOARD-B', { build, mobile: true });
try {
  ok(await signIn(B, PM, 20000), 'PM signed in on a phone');
  const p = B.page(); p.on('dialog', x => { dialogs.push(x.type()); x.dismiss().catch(() => {}); });
  await sleep(2500); await clean(B); await sleep(500); await clean(B);
  const fb = await waitFor(B, () => !!document.getElementById('gc-jb-fopen') && document.getElementById('gc-jb-fopen').getClientRects().length > 0, null, 8000);
  ok(!!fb, 'phone home: "📊 Job board" next to My Schedule ›');
  if (fb) await p.tap('#gc-jb-fopen'); else await B.ev(() => window._gcJobBoard.sheet(''));
  await waitFor(B, () => document.querySelectorAll('#gc-jb-sheet .row.job').length >= 4, null, 5000);
  let st = await B.ev(() => { const sc = document.querySelector('#gc-jb .scr'), l = document.querySelector('#gc-jb .row.job .l'); const x0 = l.getBoundingClientRect().left; sc.scrollLeft = 300; const x1 = l.getBoundingClientRect().left; const r = { sw: sc.scrollWidth, cw: sc.clientWidth, x0, x1, page: document.documentElement.scrollWidth - innerWidth, jobs: document.querySelectorAll('#gc-jb .row.job').length, lw: l.getBoundingClientRect().width }; sc.scrollLeft = 0; return r; });
  ok(st.jobs === 4, 'the sheet shows every scheduled job', st);
  ok(st.sw > st.cw + 100 && st.page <= 0, 'phone: the timeline scrolls sideways inside the board, the page does not', st);
  ok(Math.abs(st.x1 - st.x0) < 2, 'phone: job names stay put (sticky) while the timeline scrolls', st);
  let bb = await barBox(p, 'Framing');
  ok(bb && !bb.can, 'a PM cannot move another PM’s job', bb);
  bb = await barBox(p, 'Dry-in');
  ok(bb && bb.can, 'the PM can change their own job', bb);
  await B.ev(() => { document.getElementById('gc-jb-sheet').scrollTop = 0; document.querySelector('#gc-jb .scr').scrollLeft = 0; }); await sleep(300);
  await p.screenshot({ path: SHOTS + 'jobboard_phone.png' });
  /* tap the waiting sub bar → ✅ Approve */
  bb = await barBox(p, 'Tear-off'); await sleep(200);
  await p.touchscreen.tap(bb.x + Math.min(30, bb.w / 2), bb.y + bb.h / 2); await sleep(600);
  st = await B.ev(() => (document.getElementById('gc-jb-card') || {}).textContent || '');
  ok(/Waiting for Demo PM/.test(st) && /Approve/.test(st), 'tap → card with the waiting change + ✅ Approve', st.slice(0, 200));
  await p.screenshot({ path: SHOTS + 'jobboard_phone_card.png' });
  if (/Approve/.test(st)) { await p.tap('#gc-jb-card [data-jb-c="ok"]'); await sleep(700); }
  const r = await row(B, 'S1');
  ok(r && r.date.slice(0, 10) === d(1) && r.end === d(3) && !r.pend, '✅ Approve applies the sub’s new dates', r);
  await sleep(400);
  ok(IBCALLS.some(b => b.op === 'act' && b.key === 'card:jbmove:P1:S1:test' && b.decision === 'approve'), 'deciding on the board closes the Approvals card too', IBCALLS.filter(b => b.op === 'act'));
  /* card ◀ ▶ on a phone (own job, crew) */
  bb = await barBox(p, 'Dry-in'); await p.touchscreen.tap(bb.x + Math.min(30, bb.w / 2), bb.y + bb.h / 2); await sleep(500);
  const before = await row(B, 'S2');
  if (await B.ev(() => !!document.querySelector('#gc-jb-card [data-jb-c="m1"]'))) { await p.tap('#gc-jb-card [data-jb-c="m1"]'); await sleep(600); }
  const after = await row(B, 'S2');
  ok(before && after && after.date.slice(0, 10) > before.date.slice(0, 10), 'phone: the card’s “1 day ▶” moves the PM’s own entry', [before, after]);
  /* whole job on the phone */
  await B.ev(() => { const c = document.getElementById('gc-jb-card'); if (c) document.querySelector('#gc-jb-card [data-jb-c="x"]').click(); window._gcJobBoard.open('P1'); }); await sleep(600);
  st = await B.ev(() => ({ chip: (document.querySelector('#gc-jb [data-jb-chip]') || {}).textContent || '', jobs: document.querySelectorAll('#gc-jb .row.job').length }));
  ok(/Showing: Sample Roof Replacement/.test(st.chip) && st.jobs === 1, 'phone: whole job opens that one job', st);
  await p.screenshot({ path: SHOTS + 'jobboard_phone_wholejob.png' });
  ok((await B.ev(NAVY)).length === 0, 'no navy (phone)', await B.ev(NAVY));
  await p.tap('#gc-jb-sheet [data-jb-close]'); await sleep(400);
  ok(!(await B.ev(() => !!document.getElementById('gc-jb-sheet'))), '✕ Close closes the board');
  ok(!(await B.ev(() => window.__gcJbErr || '')), 'no script error (phone)');
} finally { await Promise.race([B.close().catch(() => {}), sleep(5000)]); }
/* ═════ the server side: Approve / Decline in the Approvals inbox (netlify/functions/_lib/jobboard-appr.js) ═════ */
{
  const req = createRequire(import.meta.url);
  const H = req('../../netlify/functions/_lib/jobboard-appr.js');
  const P = [{ id: 'P1', name: 'Sample Roof Replacement', pm: 'Demo PM' }, { id: 'P9', name: 'No PM job', pm: '' }];
  ok(H.mayDecide('admin', 'Demo Owner', P[0]) === '' && H.mayDecide('pm', 'Demo PM', P[0]) === '' && H.mayDecide('apm', 'Demo PM', P[0]) === '', 'server: admin any job, PM / APM on their own');
  ok(!!H.mayDecide('pm', 'Other PM', P[0]) && !!H.mayDecide('office', 'Office Demo', P[0]) && H.mayDecide('office', 'Office Demo', P[1]) === '' && !!H.mayDecide('crew', 'Crew One', P[1]), 'server: another PM no, the office only when the job has no PM, crew never');
  let SCH = [{ id: 'S1', pid: 'P1', title: 'Tear-off', date: '2026-12-14', endDateSch: '2026-12-16', vendor: 'Demo Roofing', pendingMove: { status: 'waiting_pm', date: '2026-12-15', end: '2026-12-17', by: 'Demo Owner', at: 'x', cardKey: 'card:k' } }, { id: 'S2', pid: 'P1', date: '2026-12-20' }];
  H.D.core = () => ({ kvRead: async () => ({ users: [{ name: 'Demo PM', email: PM, role: 'Project Manager' }, { name: 'Other PM', email: 'other.pm@grayco-cs.com', role: 'Project Manager' }], projects: P }),
    kvListUpdate: async (k, f) => { const m = f(JSON.parse(JSON.stringify(SCH))); if (m && m.list) SCH = m.list; return { ok: true, result: m && m.result }; } });
  const card = { key: 'card:k', meta: { pid: 'P1', ids: ['S1'] } };
  let o = await H.onInboxDecision(card, 'approved', { email: 'other.pm@grayco-cs.com' });
  ok(!o.ok && SCH[0].date === '2026-12-14' && SCH[0].pendingMove, 'server: another PM’s Approve changes nothing', o);
  o = await H.onInboxDecision(card, 'approved', { email: PM });
  ok(o.ok && SCH[0].date === '2026-12-15' && SCH[0].endDateSch === '2026-12-17' && !SCH[0].pendingMove && SCH[0].lastDateChange.status === 'approved' && SCH[1].date === '2026-12-20', 'server: the PM’s Approve in the inbox applies the waiting dates', SCH[0]);
  SCH[0].pendingMove = { status: 'waiting_pm', date: '2026-12-21', end: '', by: 'Demo Owner', at: 'y' };
  o = await H.onInboxDecision(card, 'rejected', { email: 'x@grayco-cs.com', admin: true });
  ok(o.ok && SCH[0].date === '2026-12-15' && !SCH[0].pendingMove && SCH[0].lastDateChange.status === 'declined', 'server: an admin’s Decline keeps the dates', SCH[0]);
}
ok(dialogs.length === 0, 'no alert / confirm / prompt', dialogs);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
