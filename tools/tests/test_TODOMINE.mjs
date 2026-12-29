// test_TODOMINE.mjs <build-dir> [shots-dir] — owner 12/28: "i should only have my jobs, pms have their own jobs". Every kind of To-Do on every kind of job
// (an Admin's own, two PMs', a PM who left, no PM), looked at by the Admin, both PMs and the office: each is on somebody's list, a PM's on his only.
// Made-up data. COUNT=1 only prints the numbers and pictures (for the version before).
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', HERE = path.dirname(fileURLToPath(import.meta.url)), COUNT = !!process.env.COUNT, TAG = COUNT ? 'mine-before-' : 'mine-after-';
let bad = 0, n = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib/wN/harness_demo.mjs')).href), sleep = H.sleep;
const WHO = { admin: ['oowner@example.com', 'Olive Owner', 'admin', 'Admin'], pat: ['ppm@example.com', 'Pat Pm', 'pm', 'Project Manager'], quin: ['qpm@example.com', 'Quin Pm', 'pm', 'Project Manager'], office: ['foffice@example.com', 'Fran Office', 'office', 'Office'] };
Object.keys(WHO).forEach((k, i) => { H.ACCOUNTS[WHO[k][0]] = { id: 'u-' + i, name: WHO[k][1], role: WHO[k][2] }; });
const at = h => new Date(Date.now() - h * 36e5).toISOString(), day = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const JOBS = [['A1', 'Olive Owner'], ['P1', 'Pat Pm'], ['P2', 'Pat Pm'], ['P3', 'Pat Pm'], ['P4', 'Pat Pm'], ['Q1', 'Quin Pm'], ['Q2', 'Quin Pm'], ['G1', 'Gus Gone'], ['N1', '']].map(a => ({ id: a[0], name: 'Demo Job ' + a[0], pm: a[1], client: 'Client ' + a[0], type: 'Residential', status: 'active', contractStatus: 'pending', contract: 4000, clientPhone: '901-555-0100', clientEmail: 'c@example.com', autoPO: 'T' + a[0], address: a[0] + ' Example St', created: '2026-12-02', createdAt: '2026-12-02T15:00:00Z', startDate: day(3), updatedAt: at(50) }));
/* id, kind, words, extra → what must happen: pm (moves to the job's PM) or stay (office / Admins) */
const KIND = [['EPAHUD_%_gcb_lead_01', 'epahud', '📑 %: Lead 01 notice — required by 1/2', 'pm'], ['EPAHUD_ESC_%_gcb_lead_02', 'epahud', '📑 %: Lead 02 notice — not sent 5 business days after 12/21', 'stay', { assignee: 'Office' }], ['portal_sign_REQ%', '', '✍️ Ask Client % to sign: change order', 'pm'], ['portal_link_%', '', '🔗 Send the portal link — %', 'pm'], ['ENVDOCS_E_%', 'envdocs', '☣ % needs its asbestos survey', 'pm'],
  ['appt_call_%', 'appt', '📞 Set the visit with Client %', 'pm'], ['cust_missed_%', '', '📞 Missed call from Client %', 'pm'], ['insp_fail_%', '', '🔎 Inspection failed on %', 'pm'], ['scope_%', 'scope_review', '📋 The scope of % changed', 'pm'], ['portal_wait_%', 'portal_wait', '💬 Client % has waited 24 hours for an answer', 'stay'],
  ['subbill_esc_%', '', '⏫ Sub bill waits on %', 'stay'], ['pay_%', 'payopts_reported', 'Client % says they paid by Venmo', 'stay', { ppId: 'x' }], ['retrel_%', '', 'Invoice the retainage of %', 'stay'], ['HAND_%', '', 'Look at the gate at %', 'stay', { addedBy: 'Olive Owner' }], ['GIVE_%', 'given', 'Bring tape to %', 'stay', { addedBy: 'Olive Owner', assignees: ['foffice@example.com'] }]];
const lbl = (k, j) => k[2].replace('%', j.name);
const tasks = () => JOBS.flatMap(j => KIND.map(k => Object.assign({ id: k[0].replace('%', j.id), kind: k[1], label: lbl(k, j), note: '', pid: j.id, addedBy: 'GrayCo CRM', addedAt: at(5), updatedAt: at(5), done: false }, k[4] || {})));
function seed(){
  H.resetCloud(); H.cset('users', Object.values(WHO).map((w, i) => ({ id: 'u' + i, name: w[1], email: w[0], role: w[3], active: true })).concat([{ id: 'u9', name: 'Gus Gone', email: 'gone@example.com', role: 'Project Manager', active: false }]));
  H.cset('projects', JOBS); H.cset('gc_office_tasks', tasks()); H.cset('invoices', []); H.cset('invs', JOBS.filter(j => /1$/.test(j.id)).map(j => ({ id: 'IV' + j.id, pid: j.id, type: 'client', amt: 100, status: 'sent', date: day(-45), sentDate: day(-45), due: day(-15), dueDate: day(-15), invNum: '9' + j.id, client: j.client, confirmed: true }))); H.cset('projectDocs', []);
}
const OPEN = [];
async function look(k, mob, shot){
  while (OPEN.length) await OPEN.pop().close().catch(() => {});
  seed(); const c = await H.computer('m' + k + (mob ? 'm' : ''), { build: BUILD, mobile: mob, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, WHO[k][0], 60000); await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.projects || []).length && window._gcTD2 && window._gcDavis && JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').length), null, 90000); await sleep(11000);
  await c.ev(m => { window._gcTD2.ui.view = 'today'; if (m) window._gcTD2.openField(); else window._setView('todo'); window._gcTD2.paint(); }, mob); await sleep(1800);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await c.page().screenshot({ path: path.join(SHOTS, TAG + k + (mob ? '-phone' : '') + '.png') }); }
  const r = await c.ev(() => { const st = window._gcTD2.state(true), o = [], all = []; const f = (l, out) => l.forEach(g => { const ms = g.children ? g.children : [g]; ms.forEach(x => { const id = x.rec ? x.rec.id : x.thing; out.push([id, x.title, x.pid]); }); }); f(st.items.filter(x => x.src !== 'wait' && x.cat !== 'appr'), o); f(st.all.filter(x => x.src !== 'wait' && x.cat !== 'appr'), all); return { rows: o, all, c: { badge: st.counts.todos, over: st.counts.over, open: st.counts.open }, errs: 0 }; });
  r.page = c; return r;
}
const kindOf = id => { const k = KIND.find(k => new RegExp('^' + k[0].replace('%', '[A-Z]\\d') + '$').test(id)); return k ? k[0].replace('%', '…') : /^(contract|ar|bill|info)\|/.test(id) ? id.split('|')[0] : ''; }, jobOf = (id, p) => p || (/\|(?:IV)?([A-Z]\d)$/.exec(id) || [])[1] || '';
const table = R => { const o = {}; R.rows.forEach(r => { const k = kindOf(r[0]); if (k) o[k] = (o[k] || 0) + 1; }); return o; };
const A = await look('admin', false); console.log('admin', JSON.stringify(A.c), JSON.stringify(table(A)));
if (COUNT) { const P = await look('pat', true); console.log('pat', JSON.stringify(P.c), JSON.stringify(table(P))); process.exit(0); }
const other = A.rows.filter(r => /^[PQ]\d$/.test(jobOf(r[0], r[2])) && kindOf(r[0]));
const must = JOBS.flatMap(j => KIND.map(k => [k[0].replace('%', j.id), k[3], j]));
ok('1 the Admin: nothing of another PM’s job but what must stay with him', !other.some(r => { const m = must.find(x => x[0] === r[0]); return !m || m[1] === 'pm' || /retrel_/.test(r[0]); }), other.map(r => r[0]));
ok('2 the Admin: every kind of the job he runs himself, of the job with no PM and of the one whose PM left', ['A1', 'G1', 'N1'].every(j => KIND.every(k => /^GIVE/.test(k[0]) || A.rows.some(r => r[0] === k[0].replace('%', j)))), ['A1', 'G1', 'N1'].flatMap(j => KIND.filter(k => !A.rows.some(r => r[0] === k[0].replace('%', j))).map(k => k[0].replace('%', j))));
await A.page.ev(() => { window._gcTD2.ui.view = 'team'; window._gcTD2.paint(); }); await sleep(700);
const tm = await A.page.ev(() => [...document.querySelectorAll('.td2-sec[data-s^="tm:"]')].map(s => ({ t: s.querySelector('.td2-sh').innerText.replace(/\s+/g, ' '), shut: s.classList.contains('col') }))); if (SHOTS) await A.page.page().screenshot({ path: path.join(SHOTS, 'mine-after-team.png') });
ok('3 the Team view has the rest, by PM with the number, closed', tm.some(x => /Pat Pm \d+/.test(x.t) && x.shut) && tm.some(x => /Quin Pm \d+/.test(x.t) && x.shut), tm); const aErr = A.page.errs.length + A.page.dialogs.length; A.page = null;
const O = await look('office', false); console.log('office', JSON.stringify(O.c), JSON.stringify(table(O)));
const Q = await look('quin', false); console.log('quin', JSON.stringify(Q.c), JSON.stringify(table(Q)));
const P = await look('pat', true); console.log('pat', JSON.stringify(P.c), JSON.stringify(table(P)));
const mineOk = (R, js) => { const miss = []; js.forEach(j => { KIND.filter(k => k[3] === 'pm').forEach(k => { if (!R.rows.some(r => r[0] === k[0].replace('%', j))) miss.push(k[0].replace('%', j)); }); if (!R.rows.some(r => r[0] === 'contract|' + j)) miss.push('contract|' + j); }); const alien = R.rows.filter(r => jobOf(r[0], r[2]) && !js.includes(jobOf(r[0], r[2]))); return { miss, alien: alien.map(r => r[0]) }; };
const pj = mineOk(P, ['P1', 'P2', 'P3', 'P4']), qj = mineOk(Q, ['Q1', 'Q2']); ok('4 each PM has all of his own jobs’ to-dos (phone and computer) and nobody else’s', !pj.miss.length && !pj.alien.length && !qj.miss.length && !qj.alien.length, { pj, qj });
const seen = [A, O, Q, P], lost = must.filter(m => !seen.some(R => R.rows.some(r => r[0] === m[0]))).map(m => m[0]), gen = [...new Set(A.all.concat(O.all).map(r => r[0]).filter(id => /^(contract|ar|bill|info)\|/.test(id)))].filter(id => !seen.some(R => R.rows.some(r => r[0] === id)));
ok('5 never lost: all ' + must.length + ' saved ones and every one the CRM works out is on at least one person’s list', !lost.length && !gen.length, { lost, gen });
ok('6 the office keeps the money and what came up to it', ['ar|IVP1', 'ar|IVQ1', 'bill|P2', 'bill|Q2'].every(k => O.rows.some(r => r[0] === k)) && !A.rows.some(r => /^(ar\|IV[PQ]|bill\|[PQ])/.test(r[0])) && O.rows.some(r => /portal_wait_P1/.test(r[0])) && O.rows.some(r => /EPAHUD_ESC_P1/.test(r[0])) && O.rows.some(r => /retrel_P1/.test(r[0])), table(O));
const can = await P.page.ev(async () => { const st = window._gcTD2.state(true); const out = []; const l = []; st.items.forEach(g => (g.children || [g]).forEach(x => l.push(x))); for (const x of l) { const t = window._gcTD2.target(x.key); if (!(x.act && x.act.f) && !(t && (t.f || t.html || t.gone || t.k))) out.push(x.key); } return out; });
ok('7 the PM can open and do each one of his', !can.length, can);
await P.page.ev(() => { const st = window._gcTD2.state(true), l = []; st.items.forEach(g => (g.children || [g]).forEach(x => l.push(x))); const x = l.find(x => x.rec && x.rec.id === 'insp_fail_P1'); window._gcTD2.ui.view = 'everything'; window._gcTD2.ui.groupBy = 'due'; window._gcTD2.paint(); document.querySelectorAll('.td2 .td2-sec.col > .td2-sh').forEach(b => b.click()); document.querySelectorAll('.td2-moreRows').forEach(b => b.click()); const r = [...document.querySelectorAll('.td2-row[data-k]')].find(r => r.getAttribute('data-k') === x.key); r.querySelector('.td2-ck').click(); }); await sleep(3500);
let cl = H.cget('gc_office_tasks'); if (typeof cl === 'string') cl = JSON.parse(cl); const d = cl.find(t => t.id === 'insp_fail_P1') || {}; ok('8 done by the PM is done for everybody; no other saved to-do was rewritten', d.done === true && cl.filter(t => t.id !== 'insp_fail_P1' && KIND.some(k => k[3] === 'pm' && t.id === k[0].replace('%', t.pid)) && (t.assignees || t.assignee)).length === 0, d);
ok('no pop-ups, no page errors', !aErr && !P.page.errs.length && !P.page.dialogs.length, [aErr, P.page.errs.slice(0, 3)]);
while (OPEN.length) await OPEN.pop().close().catch(() => {});
console.log('TODOMINE ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
