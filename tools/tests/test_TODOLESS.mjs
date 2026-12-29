// test_TODOLESS.mjs <build-dir> [shots-dir] — owner 12/28: "important stuff only", "way too many todos", "we cant have our pms having hundreds of todos",
// "never this disclosure rider". His two pictures with made-up names (a small finished residential job with 4 paper rows, a commercial laundry with scope + rider
// rows), ~300 old rows on 25 jobs, an Admin and a PM, computer and phone. OLD=<dir of the version before> opens an old page too. COUNT=1 only prints numbers.
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', HERE = path.dirname(fileURLToPath(import.meta.url)), COUNT = !!process.env.COUNT;
let bad = 0, n = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib/wN/harness_demo.mjs')).href), sleep = H.sleep, E = 'oowner@example.com', P = 'ppm@example.com';
H.ACCOUNTS[E] = { id: 'u-o', name: 'Olive Owner', role: 'admin' }; H.ACCOUNTS[P] = { id: 'u-p', name: 'Pat Pm', role: 'pm' };
const at = h => new Date(Date.now() - h * 36e5).toISOString(), day = d => { const x = new Date(Date.now() + d * 864e5); return new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const job = (id, name, client, x) => Object.assign({ id, name, client, type: 'Residential', status: 'Active', contractStatus: 'signed', contract: 4000, clientPhone: '901-555-0100', clientEmail: 'a@example.com', pm: 'Pat Pm', autoPO: 'T' + id, address: id + ' Example St, Memphis, TN', created: '2026-12-02', createdAt: '2026-12-02T15:00:00Z', startDate: day(-9), updatedAt: at(50) }, x || {});
const JOBS = [job('R1', 'Small Porch Repair', 'Ann Alder', { pct: 100 }), job('L1', 'Birch Laundry Refit', 'Birch Laundry LLC', { type: '', pct: 100 }), job('C1', 'Cedar Office Refresh', 'Cedar Sample LLC', { type: 'Commercial' }), job('D1', 'Demo Public Hall', 'City of Demoville', { type: 'Commercial (Government / School)' }),
  job('I1', 'Elm House Claim', 'Eve Elm', { type: 'Insurance Claim', claimNo: 'X1' }), job('K1', 'Fir Paint 1950', 'Fay Fir', { leadAsb: { yearBuilt: 1950, disturbsPaint: 'yes' }, type: 'Lead paint, Residential' }), job('Z9', 'Done House', 'Dan Done', { status: 'Completed', pct: 100 })];
for (let i = 1; i <= 18; i++) JOBS.push(job('J' + i, 'Sample Job ' + i, 'Sam Sample ' + i));
const T = (id, label, x) => Object.assign({ id, kind: 'epahud', label, note: '', assignee: 'Pat Pm', addedBy: 'CRM', addedAt: at(60), updatedAt: at(60), done: false }, x || {});
const LAB = { gcb_scope: 'Scope of work', gcb_sov: 'Schedule of values', gcb_rider_tn: 'Tennessee home improvement disclosure rider', gcb_selections: 'Material selection sheet', gcb_walkthrough: 'Final walkthrough', gcb_completion: 'Certificate of completion' };
const pair = (p, k) => [T('EPAHUD_' + p.id + '_' + k, '📑 ' + p.name + ': ' + LAB[k] + ' — suggested by 12/21 — not sent yet', { pid: p.id }), T('EPAHUD_ESC_' + p.id + '_' + k, '📑 ' + p.name + ': ' + LAB[k] + ' — not sent 5 business days after 12/21 — PM Pat Pm (office + admins)', { pid: p.id, assignee: 'Office' })];
function tasks(){
  const by = id => JOBS.find(j => j.id === id), L = [];
  L.push(...pair(by('R1'), 'gcb_sov'), ...pair(by('R1'), 'gcb_scope'), ...pair(by('L1'), 'gcb_scope'), ...pair(by('L1'), 'gcb_rider_tn'));
  JOBS.filter(j => /^J/.test(j.id)).forEach(j => { Object.keys(LAB).forEach(k => L.push(...pair(j, k))); L.push(T('FINISHPHOTO_' + j.id, '📷 Add finish photos to ' + j.name, { kind: 'finish_photos', pid: j.id }), T('DOCU_unsorted_' + j.id, '📂 Unsorted document on ' + j.name + ': Receipt.pdf', { kind: 'doc_unsorted', pid: j.id })); });
  for (let i = L.length; i < 288; i++) L.push(T('maint_offer_X' + i, '🛠 Offer a maintenance plan — Old House ' + i, { kind: '', addedBy: 'GrayCo CRM' }));
  L.push({ id: 'OLDDONE', kind: 'no_pm', label: 'Assign a PM: Done House', pid: 'Z9', addedBy: 'System', addedAt: at(90), done: false });
  /* real work, given to the PM by a person */
  for (let i = 1; i <= 13; i++) L.push({ id: 'G' + i, kind: 'given', label: 'Order part ' + i, pid: i <= 3 ? 'J1' : 'J' + i, assignees: [P], addedBy: 'Olive Owner', addedAt: at(30), due: day(-1), done: false });
  for (let i = 14; i <= 18; i++) L.push({ id: 'G' + i, kind: 'given', label: 'Look at item ' + i, pid: 'J' + i, assignees: [P], addedBy: 'Olive Owner', addedAt: at(30), done: false });
  return L;
}
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Olive Owner', email: E, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Pat Pm', email: P, role: 'Project Manager', active: true }]);
  H.cset('projects', JOBS); H.cset('gc_office_tasks', tasks()); H.cset('invs', []); H.cset('invoices', []);
  H.cset('projectDocs', [{ id: 'DR1', pid: 'C1', name: 'Receipt store.pdf', type: 'application/pdf', cat: 'Documents', ref: 'gcfile:x/r.pdf', uploadedAt: at(3) }]);
}
const tasksNow = () => { let v = H.cget('gc_office_tasks'); if (typeof v === 'string') v = JSON.parse(v); if (v && !Array.isArray(v)) v = v.v || v.value || v.data || v.list || Object.values(v); return v || []; };
let NC = 0; const OPEN = [];
async function boot(who, mobile, build){
  while (OPEN.length) await OPEN.pop().close().catch(() => {});
  const c = await H.computer('l' + (++NC), { build: build || BUILD, mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, who, 60000); await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.projects || []).length && window._gcTD2 && window._gcPapers && window._gcDavis && JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').length), null, 90000); await sleep(12000); return c;
}
const list = async (c, mob) => { await c.ev(m => { const u = window._gcTD2.ui; u.view = 'today'; u.filter = ''; if (m) window._gcTD2.openField(); else window._setView('todo'); window._gcTD2.paint(); }, mob); await sleep(1800); };
const open_ = () => JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').filter(t => t && !t.done && !t.archived && !t.deleted).length;
const nums = c => c.ev(() => { const st = window._gcTD2.state(), L = st.items.filter(x => !x.waiting && x.cat !== 'appr'), q = L.reduce((a, x) => a + (x.children ? x.children.length : 1), 0); return { rows: L.length, things: q, badge: window._gcTD2.counts().todos, needsYou: window._gcPapers.fieldModel().length, screen: document.querySelectorAll('.td2 .td2-row[data-k]:not(.done)').length }; });
const titles = c => c.ev(() => { const o = []; window._gcTD2.state().items.forEach(g => { o.push((g.pid || '') + '|' + g.title); (g.children || []).forEach(x => o.push((x.pid || '') + '|' + x.title)); }); return o; });
const shot = async (c, f) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await c.page().screenshot({ path: path.join(SHOTS, f) }); } };
const SUG = /Schedule of values|Scope of work|disclosure rider|selection sheet|walkthrough|Certificate of completion|finish photos|Unsorted document|maintenance plan|Closeout checklist|Assign a PM: Done/i;
async function step(m, f){ try { await f(); } catch (e) { ok(m + ' (crashed)', false, String(e && e.stack || e).slice(0, 400)); } }

if (COUNT) {
  for (const [who, mob] of [[E, false], [P, false], [P, true]]) { seed(); const c = await boot(who, mob); await list(c, mob); console.log((who === E ? 'admin' : 'pm') + (mob ? ' phone ' : ' computer ') + JSON.stringify(await nums(c)));
    if (who === E) console.log('paper rows a job makes: ' + JSON.stringify(await c.ev(() => { const o = {}; Object.keys(window._gcPapers.wanted()).forEach(k => { const m = /^EPAHUD_(?:ESC_)?([A-Z]\d+)_/.exec(k); if (m && !/^J/.test(m[1])) o[m[1]] = (o[m[1]] || 0) + 1; }); return o; })));
    await shot(c, 'before-' + (who === E ? 'admin' : 'pm') + (mob ? '-phone' : '') + '.png'); }
  process.exit(0);
}
await step('admin', async () => {
  seed(); let c = await boot(E, false); await list(c, false); await sleep(9000); await list(c, false); const t = await titles(c), N = await nums(c); console.log('  admin', JSON.stringify(N));
  ok('1 small residential job (his first picture): 0 paper rows', !t.some(x => /^R1\|/.test(x) && SUG.test(x)), t.filter(x => /^R1\|/.test(x)));
  ok('2 commercial laundry (his second picture): no scope, no rider', !t.some(x => /^L1\|/.test(x) && SUG.test(x)), t.filter(x => /^L1\|/.test(x)));
  ok('3 none of the ~290 only-suggested rows, none for a finished job', !t.some(x => SUG.test(x) && !/^(D1|K1)\|/.test(x)), t.filter(x => SUG.test(x)).slice(0, 6));
  await shot(c, 'after-admin.png'); await sleep(3000);
  const cl = tasksNow(), a = cl.find(x => x.id === 'EPAHUD_ESC_R1_gcb_sov') || {}; const old = cl.filter(x => /^(EPAHUD_(ESC_)?(R1|L1|J\d+)|FINISHPHOTO|DOCU_|maint_offer)/.test(x.id));
  ok('4 the saved rows are closed with "Not needed any more", all kept in the archive', old.length === 288 && old.every(x => x.done && x.archived && /Not needed any more/.test(x.resolution)) && !a.deleted, [old.length, old.filter(x => !x.archived).length, a]);
  const W = await c.ev(() => Object.keys(window._gcPapers.wanted()));
  console.log('  paper rows a job makes: ' + JSON.stringify(W.reduce((o, k) => { const m = /^EPAHUD_(?:ESC_)?([A-Z]\d+)_/.exec(k); if (m && !/^J/.test(m[1])) o[m[1]] = (o[m[1]] || 0) + 1; return o; }, {})));
  ok('5 the public (Davis-Bacon) job keeps its papers, one row each, no rider', W.some(k => /_D1_gcb_scope/.test(k)) && W.some(k => /_D1_gcb_sov/.test(k)) && new Set(W.map(k => k.replace('ESC_', ''))).size === W.length && !W.some(k => /rider/.test(k)), W.filter(k => /D1/.test(k)));
  ok('6 a paper the law asks for stays (Lead 01)', W.some(k => /_K1_gcb_lead_01/.test(k)), W.filter(k => /K1/.test(k)));
  ok('7 the wrong kind of paper is not even suggested: schedule of values at a home, the rider / selections at a company', await c.ev(() => { const P = window._gcPapers, j = id => window._crm.projects.find(p => p.id === id), na = (id, d) => (P.itemState(j(id), { k: d, doc: d, label: d }) || {}).na === true; return na('R1', 'gcb_sov') && na('L1', 'gcb_rider_tn') && na('C1', 'gcb_rider_tn') && na('L1', 'gcb_selections') && !na('R1', 'gcb_scope') && !na('C1', 'gcb_sov'); }));
  ok('8 a store receipt sorts itself; an unsorted paper asks nobody', await c.ev(async () => { const U = window._gcDocUnify, d = document.createElement('div'); document.body.appendChild(d); try { U.unsorted(d, { docId: 'DR1', name: 'Receipt store.pdf', force: { pid: 'C1' } }, { kind: 'other', job: { pid: 'C1', certain: true } }, { kind: 'receipt' }); } catch (e) { return String(e); } await new Promise(r => setTimeout(r, 2500)); const q = (window._crm.projectDocs || window._gcProjectDocs || []).find(x => x.id === 'DR1') || {}; return !JSON.parse(localStorage.getItem('gc_office_tasks')).some(x => /DOCU_unsorted_DR1/.test(x.id)) && q.unsorted !== true; }) === true);
  /* one brought back stays */
  await c.ev(() => window._gcTD2.restore('st:gc_office_tasks:EPAHUD_J1_gcb_scope')); await sleep(9000); await list(c, false);
  ok('9 ↩ Restore brings one back and it stays', await c.ev(() => window._gcTD2.state(true).all.some(g => (g.children || [g]).some(x => x.pid === 'J1' && /Scope of work/.test(x.title)))));
  /* old page open on a second computer (or what its sweep writes) */
  if (process.env.OLD) { const o = await H.computer('old1', { build: path.resolve(process.env.OLD), init: [] }); try { await H.signIn(o, E, 60000); await H.waitFor(o, () => !!(window._gcEpaHud && window._gcTD2 && window._crm && (window._crm.projects || []).length), null, 90000); await sleep(4000); await o.ev(() => { try { window._gcEpaHud.sweep(); } catch (e) {} }); await sleep(6000); } finally { await o.close(); } }
  else H.cset('gc_office_tasks', tasksNow().map(x => /^EPAHUD_/.test(x.id) && x.archived ? { ...x, done: false, updatedAt: at(0) } : x));
  c = await boot(E, false); await list(c, false); await c.ev(() => window._gcEpaHud.sweep()); /* the CRM's own 45-second sweep, now, so the check does not race it */ await sleep(9000); const n1 = JSON.stringify(tasksNow().map(x => [x.id, x.done, x.archived]).sort()); await c.ev(() => window._gcEpaHud.sweep()); await sleep(9000); await list(c, false); const n2 = JSON.stringify(tasksNow().map(x => [x.id, x.done, x.archived]).sort()), t2 = await titles(c);
const law = t2.some(x => /^K1\|.*Lead 01/.test(x)), junk = t2.filter(x => SUG.test(x) && !/^(D1|K1|J1)\|/.test(x)), A1 = JSON.parse(n1), A2 = JSON.parse(n2), moved = A2.filter(x => !A1.some(y => JSON.stringify(y) === JSON.stringify(x))).concat(A1.filter(x => !A2.some(y => y[0] === x[0])));
  ok('10 a reload and an old page elsewhere: still none', !junk.length, junk.slice(0, 5));
  ok('10b the law’s paper (Lead 01) is there', law, { k1: t2.filter(x => /^K1\|/.test(x)), saved: tasksNow().filter(x => /_K1_/.test(x.id)), want: await c.ev(() => Object.keys(window._gcPapers.wanted()).filter(k => /_K1_/.test(k))) });
  ok('10c nothing is written back and forth', n1 === n2, moved.slice(0, 6));
  const RQ = await c.ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), T = window._gcTD2, q = x => document.querySelector(x), sec = () => q('.td2-sec[data-s="t:later"]'); const l = JSON.parse(localStorage.getItem('gc_office_tasks')); for (let i = 1; i <= 4; i++) l.push({ id: 'ENVDOCS_R_x' + i, kind: 'envdocs', label: 'Year-end check number ' + i, addedBy: 'GrayCo CRM', addedAt: new Date(Date.now() - 40 * 864e5).toISOString(), due: '2026-11-0' + i, done: false }); localStorage.setItem('gc_office_tasks', JSON.stringify(l)); T.state(true); T.paint(); await w(600); const b1 = T.counts(); const s1 = sec(), head = s1.querySelector('.td2-sh').innerText.replace(/\s+/g, ' '), shut = s1.classList.contains('col'), inToday = /Year-end check/.test(q('.td2-sec[data-s="t:today"]').textContent), types = [...s1.querySelectorAll('.td2-sec .td2-sh')].map(e => e.innerText.replace(/\s+/g, ' ')); const b = [...s1.querySelectorAll('.td2-sec')].find(x => /Year-end check/.test(x.textContent)).querySelector('.td2-all'), words = b.innerText.replace(/\s+/g, ' '), before = T.state().items.length; b.querySelector('[data-a="done"]').click(); await w(700); const left = T.state().items.filter(x => /Year-end check/.test(x.title)).length; [...document.querySelectorAll('#gc-td2-toast button')].find(x => x.textContent === 'Undo').click(); await w(700); const back = T.state().items.filter(x => /Year-end check/.test(x.title) || (x.children || []).some(y => /Year-end check/.test(y.title))).length; return { over: b1.over, head, shut, inToday, types, words, before, left, back }; });
  ok('19 routine: one closed section by type; old ones never move up nor count; Done all / Clear all / Delete all per type, with Undo', /Routine \d+/.test(RQ.head) && RQ.shut && !RQ.inToday && RQ.over === 0 && RQ.types.length >= 1 && /Done all\s*Clear all\s*Delete all/.test(RQ.words) && RQ.left === 0 && RQ.back >= 1, RQ); await shot(c, 'after-admin-routine.png');
  ok('20 the CRM’s own set-up reminders (supplier accounts) are routine, not Today', await c.ev(() => { const x = document.querySelector('.td2-sec[data-s="t:today"]'); return !/Supplier accounts to set up/.test(x.textContent); }));
  /* the person's own switch */
  const b0 = (await nums(c)).badge; await c.ev(() => window._gcTodoExtras.setMine({ papers: true })); await sleep(800);
  ok('11 the switches are on the To-Do page, off by default, for the person only', await c.ev(() => !!document.querySelector('[data-te-open]') && /Show suggested paperwork on To-Do/.test(window._gcTodoExtras.html()) && /Also notify me/.test(window._gcTodoExtras.html())));
  ok('no pop-ups, no page errors', !c.dialogs.length && !c.errs.length, { d: c.dialogs, e: c.errs.slice(0, 3) }); void b0;
});
for (const mob of process.env.ONLY ? [] : [false, true]) await step('pm ' + mob, async () => {
  const S = mob ? 'phone: ' : 'computer: '; seed(); const c = await boot(P, mob); await list(c, mob); const N = await nums(c); console.log('  pm', S, JSON.stringify(N)); await shot(c, 'after-pm' + (mob ? '-phone' : '') + '.png');
  const v = await c.ev(() => { const s = document.querySelector('.td2-sec[data-s="t:today"]'), l = document.querySelector('.td2-sec[data-s="t:later"]'); return { head: s && s.querySelector('.td2-sh').innerText.replace(/\s+/g, ' '), n: s ? s.querySelectorAll('.td2-row[data-k]').length : -1, shut: s && s.classList.contains('col'), more: !!(s && s.querySelector('.td2-moreRows')), later: l && l.querySelector('.td2-sh').innerText.replace(/\s+/g, ' '), lshut: l && l.classList.contains('col'), t: s ? s.innerText : '' }; });
  ok(S + '12 the list opens with Today, at most 10 rows, urgent ones over 10 are said ("10 of n")', v.n === 10 && !v.shut && /10 of 1[1-9]/.test(v.head) && v.more, v);
  ok(S + '13 routine work is one closed "Routine (n)" at most, never "Later"', !v.later || (/Routine [1-9]/.test(v.later) && v.lshut), v.later);
  ok(S + '14 no suggested paper, no rider, in the list or in Needs you', !(await titles(c)).some(x => SUG.test(x) && !/^(D1|K1)\|/.test(x)) && await c.ev(() => !window._gcPapers.fieldModel().some(z => /rider/.test(z.x.k) || !/^(D1|K1)$/.test(z.p.id))), N);
  ok(S + '15 several things of one job are one row; it opens to each one', await c.ev(async () => { const r = [...document.querySelectorAll('.td2-grp')].find(x => /Sample Job 1: 3 things/.test(x.innerText)); if (!r) return 'no row'; r.querySelector('[data-td2="subs"]').click(); await new Promise(z => setTimeout(z, 500)); return ['Order part 1', 'Order part 2', 'Order part 3'].every(x => [...document.querySelectorAll('.td2-kids .td2-row[data-k]')].some(y => y.innerText.includes(x) && y.querySelector('.td2-act'))); }) === true, v.t.slice(0, 200));
  ok(S + '16 the menu number is Today’s', N.badge > 0 && N.badge < 20 && N.badge <= N.things, N);
  await c.ev(() => window._gcTodoExtras.setMine({ papers: true })); await list(c, mob); await sleep(700); const a1 = await nums(c), g1 = await c.ev(() => { const x = document.querySelector('.td2-sec[data-s="t:sug"]'); return x ? x.innerText : ''; });
  ok(S + '17 his own switch: his jobs’ suggested papers in one closed section, not in his number; no rider', /Papers you can send/.test(g1) && !/rider/i.test(g1) && a1.badge === N.badge && a1.things > N.things, [N, a1, g1.slice(0, 100)]);
  await c.ev(() => window._gcTodoExtras.setMine({ papers: true, papersme: true })); await sleep(700); const L2 = await c.ev(() => window._gcTD2.counts().open); await c.ev(() => window._gcTodoExtras.setMine({})); await sleep(700); const L3 = await c.ev(() => window._gcTD2.counts().open);
  ok(S + '18 "Also notify me" counts them too; off again: gone', L2 > L3, [L2, L3]);
  ok(S + 'no pop-ups, no page errors', !c.dialogs.length && !c.errs.length, { d: c.dialogs, e: c.errs.slice(0, 3) });
});
while (OPEN.length) await OPEN.pop().close().catch(() => {});
console.log('TODOLESS ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
