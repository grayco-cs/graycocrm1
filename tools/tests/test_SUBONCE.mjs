// test_SUBONCE.mjs <dir with index.html> [shots] — Schedule › "✅ Complete & Invoice" on the real page (offline harness, made-up people, jobs and amounts):
// a sub with a $5,000 bid and two items on the schedule: the first asks what is due for this part, the last suggests the rest, together $5,000 and never $10,000;
// "↩ Undo complete" makes the amount free again; the bills wait in Approvals; the Data check lists "Billed more than the bid"; the same step on a PM's phone.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_SUBONCE.mjs <repo> [dir for pictures]     The rule itself: test_SUBONCE_fn.mjs
import { pathToFileURL } from 'url'; import fs from 'fs'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), { computer, sleep, waitFor, resetCloud, cset, signIn, ACCOUNTS } = H;
const build = process.argv[2] || '.', SH = process.argv[3] || ''; if (SH) fs.mkdirSync(SH, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || info === undefined ? '' : '  ' + String(JSON.stringify(info)).slice(0, 700))); };
const pad = n => String(n).padStart(2, '0'), d = n => { const x = new Date(); x.setHours(12); x.setDate(x.getDate() + n); if (!x.getDay()) x.setDate(x.getDate() + 1); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
const ME = Object.keys(ACCOUNTS), AD = ME.find(e => ACCOUNTS[e].role === 'admin'), PM = ME.find(e => ACCOUNTS[e].role === 'staff'), at = new Date(Date.now() - 864e5).toISOString();
const row = (id, name, bid, trade) => ({ id: 'R' + id, subId: id, name, trade, bidAmt: String(bid), status: 'Awarded' });
const item = (id, pid, title, n, vendor) => ({ id, pid, title, date: d(n), time: '08:00', vendor, by: 'Demo Pm', assignee: 'Demo Pm', scope: 'company', type: 'work', updatedAt: at });
const oldBill = (id, n) => ({ id, pid: 'P2', type: 'sub', sub: 'Bob Tile', subId: 'SB2', po: 'D202', amt: 4000, desc: 'Tile part ' + n + ' — Demo Bathroom — from schedule', recvDate: d(-3), status: 'approved', approved: true, by: 'system', files: [], updatedAt: at });
function seed() {
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Pm', email: PM, role: 'Project Manager', active: true }]);
  cset('vendors', [{ id: 'SB1', name: "Ann's Drywall", isSub: true, trade: 'Drywall', w9: true, coi: true }, { id: 'SB2', name: 'Bob Tile', isSub: true, trade: 'Tile', w9: true, coi: true }]);
  cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'D101', pm: 'Demo Pm', client: 'Demo Customer', status: 'Active', contract: 20000, contractAmount: 20000, pct: 40, subs: [row('SB1', "Ann's Drywall", 5000, 'Drywall')], updatedAt: at },
    { id: 'P2', name: 'Demo Bathroom', autoPO: 'D202', pm: 'Demo Pm', client: 'Demo Customer', status: 'Active', contract: 15000, contractAmount: 15000, pct: 50, subs: [row('SB2', 'Bob Tile', 4000, 'Tile')], updatedAt: at }]);
  cset('schedule', [item('S1', 'P1', 'Drywall hang', 0, "Ann's Drywall"), item('S2', 'P1', 'Drywall finish', 0, 'Anns Drywall LLC'), item('S3', 'P1', 'Paint touch up', 0, '')]);
  cset('invs', [oldBill('INVold1', 1), oldBill('INVold2', 2)]);
}
const seen = A => A.ev(() => [...document.querySelectorAll('#root main button')].map(b => (b.title || b.textContent || '').trim().slice(0, 24)).filter(Boolean).slice(0, 60));
const shot = async (A, n) => { if (SH) { await sleep(400); await A.ev(() => [...document.body.children].forEach(e => { if (/^\W*WRONG SITE/.test(e.textContent || '') && getComputedStyle(e).position === 'fixed') e.style.display = 'none'; })); await A.page().screenshot({ path: path.join(SH, n + '.png') }); } };
const step = A => A.ev(() => { const e = document.getElementById('gc-subonce'); return e ? { t: e.querySelector('[data-so-say]').textContent, v: e.querySelector('[data-so-amt]').value, b: [...e.querySelectorAll('button')].map(b => b.textContent), r: e.querySelector('.so-c').getBoundingClientRect().toJSON(), w: innerWidth, h: innerHeight } : null; });
const bills = A => A.ev(() => (window._crm.invoices || []).filter(i => i.type === 'sub' && i.pid === 'P1').map(i => ({ id: i.id, amt: i.amt, st: i.status, sub: i.sub })));
const sum = b => b.filter(x => x.st !== 'void').reduce((n, x) => n + x.amt, 0), done = (A, id) => A.ev(i => !!(window._crm.schedule.find(r => r.id === i) || {}).completed, id);
/* open the schedule, the item's ✏️, then the button */
async function press(A, title, re) {
  await A.ev(() => window._setView('schedule'));
  await waitFor(A, () => [...document.querySelectorAll('#root main h1')].some(x => /^\s*Schedule\b/.test(x.textContent || '')), null, 20000); await sleep(1200);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /Everything/.test(x.textContent || '')); if (b) b.click(); }); await sleep(900);
  const e = await A.ev(t => { const all = [...document.querySelectorAll('#root main button[title="Edit"]')]; let best = null, len = 1e9;
    all.forEach(b => { let x = b; for (let k = 0; k < 7 && x; k++) { x = x.parentElement; const s = x ? x.textContent || '' : ''; if (s.includes(t)) { if (s.length < len) { best = b; len = s.length; } break; } } }); if (best) best.click(); return !!best; }, title); await sleep(700);
  const p = await A.ev(s => { const b = [...document.querySelectorAll('#root button')].find(x => new RegExp(s).test(x.textContent || '')); if (b) b.click(); return !!b; }, re || 'Complete & Invoice'); await sleep(700); return e && p;
}
const pick = async (A, k, amt) => { if (amt) await A.page().fill('#gc-subonce [data-so-amt]', String(amt)); await A.page().click('#gc-subonce [data-so="' + k + '"]'); await sleep(900); };
const ready = A => waitFor(A, () => !!window._crm && (window._crm.schedule || []).length >= 3 && (window._crm.projects || []).length >= 2 && (window._crm.invoices || []).length >= 2 && !!window._gcSeesMoney && window._gcSeesMoney.yes(), null, 60000);
seed();
{
  const A = await computer('SUBONCE', { build, viewport: { width: 1440, height: 900 } }); await signIn(A, AD, 45000); ok(!!(await ready(A)), 'an admin is signed in');
  const nd = A.dialogs.length;
  const p1 = await press(A, 'Drywall hang'); ok(p1, 'the first item is opened and "✅ Complete & Invoice" pressed', p1 || await seen(A)); const s1 = await step(A);
  ok(s1 && s1.t === "Ann's Drywall: bid $5,000, billed so far $0, left $5,000. This sub has 1 more item on the schedule. How much is due for this part?", 'it asks what is due for this part', s1 || await bills(A)); ok(!(await bills(A)).length && !(await done(A, 'S1')), 'nothing is booked yet', await bills(A)); await shot(A, '1_step_computer');
  if (s1) await pick(A, 'amt', 2000); const b1 = await bills(A); ok(await done(A, 'S1') && b1.length === 1 && b1[0].amt === 2000, 'the part he typed: one bill of $2,000, the item is complete', b1);
  await press(A, 'Drywall finish'); const s2 = await step(A); ok(s2 && /billed so far \$2,000, left \$3,000/.test(s2.t) && s2.v === '3000', 'the last item: $3,000 is suggested', s2); await shot(A, '2_last_item_computer'); if (s2) await pick(A, 'all');
  const b2 = await bills(A); ok(sum(b2) === 5000 && b2.length === 2 && await done(A, 'S2'), 'both items done: $5,000 together, never $10,000', b2);
  ok(await press(A, 'Drywall hang', 'Undo complete'), '"↩ Undo complete" is there on a complete item'); const b3 = await bills(A); ok(!(await done(A, 'S1')) && sum(b3) === 3000 && b3.length === 2, 'opened again: its $2,000 is free, the bill is kept as void', b3);
  await press(A, 'Drywall hang'); const s3 = await step(A); ok(s3 && /left \$2,000/.test(s3.t), 'pressed again: $2,000 is left', s3); if (s3) await pick(A, 'all'); const b4 = await bills(A); ok(sum(b4) === 5000, '$5,000 again', b4);
  await A.ev(() => window._gcQueueSubApprovals()); const q = await A.ev(() => JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').filter(a => a.pid === 'P1').map(a => [a.amt, a.status])); ok(q.filter(x => x[1] === 'pending_pm').reduce((n, x) => n + x[0], 0) === 5000, 'they wait in Approvals, the void one does not', q);
  ok(A.dialogs.length === nd, 'no browser pop-up', A.dialogs.slice(nd));
  /* what the two jobs cost: one booked the old way (the bid twice), one the new way */
  await A.ev(() => { const ids = (window._crm.invoices || []).filter(i => i.pid === 'P1' && i.type === 'sub' && i.status !== 'void').map(i => i.id); window._setInvoices(l => l.map(i => ids.includes(i.id) ? Object.assign({}, i, { status: 'approved', approved: true }) : i)); const q = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').map(a => ids.includes(a.invId) ? Object.assign({}, a, { status: 'approved' }) : a); localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); }); await sleep(1500);
  const cost = p => A.ev(i => { const O = window.GCOneSrc, c = window._crm; return O.jobCostTotal(O.norm({ projects: c.projects, invoices: c.invoices, expenses: c.expenses, gcAcctRegister: window._gcCostRegister ? window._gcCostRegister() : [] }), c.projects.find(x => x.id === i)); }, p); ok(await cost('P1') === 5000, 'the job costs $5,000 once the bills are approved', await cost('P1'));
  await A.ev(() => window._setView('projects')); await sleep(1500); await A.ev(() => window._openJobDetail(window._crm.projects.find(x => x.id === 'P1'))); await sleep(3000);
  const pend = await A.ev(() => { const e = [...document.querySelectorAll('#root span')].find(x => x.textContent === 'Pending Invoices'); return e && e.parentElement.textContent; }); ok(/\$5,000\.00/.test(pend || ''), 'the job page: Pending Invoices leaves the void bill out', pend);
  if (SH) for (const [p, n] of [['P2', '3_job_costs_before'], ['P1', '4_job_costs_after']]) { await A.ev(() => window._setView('projects')); await sleep(1500); await A.ev(i => window._openJobDetail(window._crm.projects.find(x => x.id === i)), p); await sleep(3000); await shot(A, n); }
  await A.ev(() => { location.hash = '#onesource'; }); await waitFor(A, () => !!document.querySelector('[data-os-modal="admin"]'), null, 15000); await sleep(1500);
  const f = await A.ev(() => [...document.querySelectorAll('[data-os-flag="sub_over_po"]')].map(e => e.innerText)); ok(f.length === 1 && /Billed more than the bid: Bob Tile · bid \$4,000\.00 · billed \$8,000\.00 · \$4,000\.00 too much/.test(f[0]) && /Demo Bathroom/.test(f[0]) && /Open the bills/.test(f[0]), 'Data check: one line "Billed more than the bid" with the numbers and a link; the job done right is not there', f);
  if (SH) { await A.ev(() => { const e = document.querySelector('[data-os-flag="sub_over_po"]'); if (e) e.scrollIntoView({ block: 'center' }); }); await shot(A, '5_billed_more_than_the_bid'); }
  await A.ev(() => { const b = document.querySelector('[data-os-flag="sub_over_po"] [data-os-fix]'); if (b) b.click(); }); await sleep(2500); ok(await A.ev(() => !document.querySelector('[data-os-modal="admin"]') && /Tile part 1/.test(document.querySelector('#root').innerText)), 'the link opens the sub bills'); ok((await A.ev(() => window._crm.invoices.filter(i => i.pid === 'P2' && i.status !== 'void').length)) === 2, 'nothing was changed by itself');
  ok(!A.errs.length, 'no page errors', A.errs.slice(0, 3)); await Promise.race([A.close().catch(() => {}), sleep(5000)]);
}
seed();
{
  const B = await computer('SUBONCEPM', { build, mobile: true, init: IPHONE }); await signIn(B, PM, 45000); ok(!!(await ready(B)), 'the job\'s PM on a phone'); const q1 = await press(B, 'Drywall hang'); ok(q1, 'the item and the button work on the phone', q1 || await seen(B));
  const s = await step(B); ok(s && /left \$5,000/.test(s.t) && s.r.left >= 0 && s.r.right <= s.w + 1 && s.r.bottom <= s.h + 1, 'the step fits the phone', s); await shot(B, '6_step_phone');
  if (s) { await pick(B, 'none'); ok(await done(B, 'S1') && !(await bills(B)).length, '"No bill now": complete, no bill', await bills(B)); await press(B, 'Drywall finish'); await shot(B, '7_last_item_phone'); await pick(B, 'all'); ok(sum(await bills(B)) === 5000, 'the last one takes all $5,000', await bills(B)); }
  ok(!B.errs.length, 'no page errors on the phone', B.errs.slice(0, 3)); await Promise.race([B.close().catch(() => {}), sleep(5000)]);
}
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
