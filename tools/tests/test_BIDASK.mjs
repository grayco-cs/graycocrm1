// test_BIDASK.mjs <build-dir> — ✅ Approvals: Open · Clear · Delete on every card, computer and phone (owner 12/28: "need to be able to get things off
// this", "clear, open and delete", "clear means come back in 24 hours"). Offline harness, made-up people, jobs and amounts only.
//   SCEN=desk   the owner's computer: his exact "Plan / info request" card, a sub bill, an e-mail; Clear + Undo, Delete + Put it back, Delete all
//   SCEN=phone  the same on an iPhone; what was cleared / deleted on the computer holds there    SCEN=other  the other owner still sees a cleared card
//   BASE=1 = only the pictures of the old page.  SHOTS = folder for screenshots
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const build = path.resolve(process.argv[2] || '.'), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..'), SHOTS = process.env.SHOTS || '', BASE = !!process.env.BASE, SCEN = process.env.SCEN || '', want = n => !SCEN || SCEN.split(',').includes(n);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(ROOT, 'tools/tests/lib/wN/harness_demo.mjs')).href), sleep = H.sleep, ACC = H.ACCOUNTS;
const [ADM, ADM2] = Object.keys(ACC).filter(k => ACC[k].role === 'admin'); ACC[ADM].name = 'Demo Owner'; ACC[ADM2].name = 'Demo Owner Two';
const ago = h => new Date(Date.now() - h * 36e5).toISOString(), T1 = 'Made Up Visitor Center';
const q = (id, kind, title, x) => Object.assign({ id, kind, title, jobId: 'P1', jobName: 'Made Up Kitchen', pm: '', pmEmail: '', channel: 'email', to: 'pat@example.com', subject: title, html: '<p>Made-up text.</p>', text: 'Made-up text.', attachments: [], steps: ['admin'], step: 'admin', approvals: [], status: 'waiting', createdAt: ago(5), updatedAt: ago(5), meta: {} }, x || {});
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Owner Two', email: ADM2, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Made Up Kitchen', client: 'Pat Example', address: '100 Example St', autoPO: 'T100', pm: 'Demo Owner', status: 'Active', commissionSource: 'company', createdAt: ago(900), updatedAt: ago(50) }]);
H.cset('gc_approval_queue', [q('a1', 'final_invoice', 'Final invoice for Pat Example'), q('a2', 'lead_first_contact', 'First e-mail to Pat Example'), q('a3', 'payment_reminder', 'Payment reminder for Pat Example')]);
H.cset('invs', [1, 2, 3].map(i => ({ id: 'SI' + i, type: 'sub', pid: 'P1', sub: 'Sample Sub ' + i + ' LLC', amt: 500 + i, status: 'received', createdAt: ago(20) })));
H.cset('gc_sub_approvals', [1, 2, 3].map(i => ({ id: 'invId:SI' + i, invId: 'SI' + i, amt: 500 + i, pid: 'P1', sub: 'Sample Sub ' + i + ' LLC', desc: 'Framing labor', pmName: 'Demo Owner', status: 'pending_pm', matched: true, createdAt: Date.now() - 20 * 36e5, updatedAt: ago(20) })));
const JOB = { id: 'J1', title: T1, status: 'open', visibility: 'public', due: '', invited: 2, bids: 0, plans: 0, openReq: 1, openAsk: 2, reqSince: ago(96), pmName: 'Demo Pm', crmProjectId: '' }, OPS = [];
const rd = k => { const v = H.cget(k); return typeof v === 'string' ? JSON.parse(v) : v || []; };
const HUB = [];
async function open(who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile }), J = (r, b) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
  await c.ctx.route('**/.netlify/functions/bid-hub*', r => { if (r.request().method() === 'POST') { try { HUB.push(JSON.parse(r.request().postData() || '{}')); } catch (e) {} return J(r, { ok: true }); } const u = new URL(r.request().url()).searchParams; if (u.get('jobs')) return J(r, { ok: true, jobs: [JOB], me: { email: who, admin: true, canInvite: true } });
    if (u.get('manage')) return J(r, { ok: true, job: { id: 'J1', title: T1, contacts: {}, tradeScopes: [], plansLinks: [], addenda: [], posts: [], log: [] }, plans: [], planreqs: [{ id: 'J1__u1', company: 'Sample Drywall LLC', name: 'Sam Sample', needs: ['plans'], note: 'Need the full set.', at: ago(96), open: true, to: [] }], questions: [], asks: [{ kind: 'message', id: 'M9', company: 'Sample Paint Co', text: 'Can we see it Friday?', at: ago(4), pid: 'bidjob:J1', msgId: 'M_1', to: 'Demo Estimator' }], acks: [], activity: [], audience: [] }); return J(r, { ok: true, subs: [], bids: [] }); });
  await c.ctx.route('**/.netlify/functions/portal**', r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {} if (b.action !== 'approval') return J(r, { ok: true }); const l = rd('gc_approval_queue'), x = l.find(y => y.id === b.id), t = new Date().toISOString(); if (b.op !== 'list') OPS.push(b.op + ':' + b.id);
    if (b.op === 'list') return J(r, { ok: true, items: l }); if (!x) return J(r, { ok: false, error: 'gone' });
    if (b.op === 'delete') { x.status = 'removed'; x.removed = { by: ACC[who].name, email: who, at: t }; } else if (b.op === 'putback') { x.status = 'waiting'; delete x.removed; } x.updatedAt = t; H.cset('gc_approval_queue', l); return J(r, { ok: true, item: x }); });
  await H.signIn(c, who, 30000);
  if (ACC[who].role !== 'admin') { await H.waitFor(c, () => !!window._gcTD2 && !!window._gcBidAsk, null, 60000); await sleep(5000); return c; }
  await H.waitFor(c, () => window._gcApprovalCurrent && window._gcApprovalCurrent().total >= 1 && window._gcBpAppr, null, 60000);
  let last = '', same = 0; for (let k = 0; k < 14 && same < 3; k++) { await sleep(2000); const t = await c.ev(() => String(window._gcApprovalCurrent().total)); same = t === last ? same + 1 : 0; last = t; } return c;
}
const shot = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, (BASE ? 'before_' : 'after_') + n + '.png') }); };
const go = async c => { await c.ev(() => window._gcAPX.open('')); await H.waitFor(c, () => document.querySelectorAll('#gc-apx-mount .apx-row').length >= 1, null, 15000); await sleep(1200); };
const rows = c => c.ev(() => ({ total: window._gcApprovalCurrent().total, keys: [...document.querySelectorAll('#gc-apx-mount .apx-row')].map(e => e.getAttribute('data-k')), del: (document.querySelector('#gc-apx-mount .gc-aw-dl summary') || {}).textContent || '', toast: [...document.querySelectorAll('.gc-aw-toast')].map(e => e.textContent).join(' | ') }));
const bts = (c, k) => c.ev(k => { const e = document.querySelector('#gc-apx-mount .apx-row[data-k="' + k + '"]'); return e ? [...e.querySelectorAll('.apx-bs button,.apx-bs summary')].filter(b => b.tagName === 'SUMMARY' || !b.closest('details:not([open])')).map(b => b.textContent.trim()) : null; }, k);
const press = async (c, k, l) => { const L = c.page().locator('#gc-apx-mount .apx-row[data-k="' + k + '"] .apx-bs button', { hasText: new RegExp('^' + l + '$') }).first(); await L.click({ timeout: 5000 }); await sleep(900); };
const undo = async c => { await c.page().locator('[data-aw-undo]').last().click({ timeout: 5000 }); await sleep(900); };
const HIS = 'bp:pr:J1', PR = 'ap2:a3', openBox = [];
const see = async (c, sel) => c.ev(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel);
try {
if (want('desk')) {
  console.log('A. the owner on a computer'); const c = await open(ADM); openBox.push(c); await go(c); await see(c, '#gc-apx-mount [data-k="' + PR + '"]'); await sleep(400); await shot(c, 'computer_his_card');
  await see(c, '#gc-apx-mount [data-k="sub:SI1"]'); await sleep(400); await shot(c, 'computer_bills');
  let r = await rows(c); const n0 = r.total; console.log('    ' + JSON.stringify(r)); ok(r.keys.includes(BASE ? HIS : PR) && r.keys.filter(k => /^sub:/.test(k)).length === 3 && r.keys.includes('ap2:a1'), 'three sub bills and the e-mails are on the page', r);
  if (!BASE) {
    ok(!r.keys.includes(HIS) && !await c.ev(() => /plan \/ info request/i.test(document.getElementById('gc-apx-mount').textContent)), 'his card, a plan / info request, is not on Approvals at all', r.keys);
    const sb = await bts(c, 'sub:SI1'); ok(sb.includes('Open') && sb.includes('Clear') && sb.includes('Delete') && sb.some(x => /Deny/.test(x)), 'a sub bill: Approve, Open, Clear, Delete, Deny', sb); const ab = await bts(c, 'ap2:a3'); ok(['Open', 'Clear', 'Delete'].every(w => ab.includes(w)), 'an e-mail too', ab);
    /* Clear: mine alone, 24 hours */
    await press(c, PR, 'Clear'); r = await rows(c); ok(!r.keys.includes(PR) && /Back tomorrow at \d/.test(r.toast) && /Undo/.test(r.toast), 'Clear: gone, and it says when it is back', r); await shot(c, 'computer_cleared');
    await undo(c); r = await rows(c); ok(r.keys.includes(PR), 'Undo: it is back', r); await press(c, PR, 'Clear');
    await press(c, 'ap2:a1', 'Clear'); r = await rows(c); ok(r.total === n0 - 2 && !r.keys.includes('ap2:a1'), 'an e-mail cleared: the count goes down too', [n0, r]);
    ok(await c.ev(() => { const el = document.querySelector('.apx-nb'); return !el || +el.textContent === window._gcApprovalCount(); }), 'the number in the menu is the same');
    /* back by itself: the clock is moved 24 hours, nothing else */
    const bk = await c.ev(() => { const o = Date.now, t = o() + 864e5 + 6e4; Date.now = () => t; try { return [window._gcApprClear.hidden('ap2:a1'), window._gcApprClear.hidden('bp:pr:J1', { src: 'bp', title: '📩 1 plan / info request waiting — Made Up Visitor Center' })]; } finally { Date.now = o; } }); ok(bk[0] === false && bk[1] === false, '24 hours later both are back by themselves', bk);
    ok(await c.ev(() => !window._gcApprClear.hidden('bp:pr:J1', { src: 'bp', title: '📩 2 plan / info requests waiting — Made Up Visitor Center' })), 'a second question on it brings it back at once');
    /* Delete: a money card asks once, in the page */
    await press(c, 'sub:SI1', 'Delete'); r = await rows(c); const ask = await c.ev(() => (document.querySelector('#gc-apx-mount [data-k="sub:SI1"] .gc-aw-ask') || {}).textContent || ''); ok(/Delete without deciding\? It stays on the job, nothing is paid or sent\./.test(ask) && r.keys.includes('sub:SI1'), 'a sub bill asks once, in the page itself', ask); await see(c, '#gc-apx-mount [data-k="sub:SI1"]'); await shot(c, 'computer_ask');
    await press(c, 'sub:SI1', 'Delete'); r = await rows(c); ok(!r.keys.includes('sub:SI1') && r.total === n0 - 3 && /Deleted \(1\)/.test(r.del), 'deleted: gone from the list and the count, and in "Deleted (1)"', r);
    ok(rd('gc_sub_approvals').find(a => a.invId === 'SI1').status === 'pending_pm', 'the bill itself is not decided');
    await press(c, 'ap2:a2', 'Delete'); await sleep(800); r = await rows(c); ok(rd('gc_approval_queue').find(x => x.id === 'a2').status === 'removed' && !r.keys.includes('ap2:a2') && /Deleted \(2\)/.test(r.del) && !OPS.some(o => /^(approve|reject|record)/.test(o)), 'an e-mail deleted: the server keeps it as deleted, nothing is sent or declined', { OPS, r });
    await sleep(1500); const kv = JSON.stringify(H.cget('gc_apx_decided_approvals')); ok(/dx:sub:SI1/.test(kv) && new RegExp('ax:' + ADM).test(kv) && !/501/.test(kv), 'saved in the cloud, with no amount in it', kv.slice(0, 600));
    /* put back */
    await c.page().locator('#gc-apx-mount .gc-aw-dl > summary').click(); await sleep(500); await see(c, '#gc-apx-mount .gc-aw-dl'); await sleep(300); await shot(c, 'computer_deleted_list');
    await c.page().locator('#gc-apx-mount .gc-aw-dr', { hasText: 'Sample Sub 1' }).locator('button').click(); await sleep(1200); r = await rows(c); ok(r.keys.includes('sub:SI1') && /Deleted \(1\)/.test(r.del), 'Put it back: the bill waits again', r);
    /* three of a kind */
    const gb = await c.ev(() => [...document.querySelectorAll('#gc-apx-mount .slim-g>summary')].map(e => e.textContent)); ok(gb.some(t => /Bills & receipts/.test(t) && /Clear all/.test(t) && /Delete all/.test(t)), 'three bills: "Clear all" and "Delete all" in their header', gb);
    await c.page().locator('#gc-apx-mount .slim-g>summary', { hasText: 'Bills' }).locator('button', { hasText: 'Delete all' }).click(); await sleep(700); await shot(c, 'computer_delete_all'); await c.page().locator('#gc-apx-mount .slim-g>summary .gc-aw-ask button', { hasText: 'Delete all' }).click(); await sleep(1200);
    r = await rows(c); ok(!r.keys.some(k => /^sub:/.test(k)) && /Deleted \(4\)/.test(r.del), 'Delete all: asked once, all three are off', r); await undo(c); r = await rows(c); ok(r.keys.filter(k => /^sub:/.test(k)).length === 3, 'Undo brings the three back', r);
    await press(c, 'sub:SI2', 'Delete'); await press(c, 'sub:SI2', 'Delete'); await sleep(2500);
    ok(!c.dialogs.length && !c.errs.length, 'no pop-up, no page error', [c.dialogs, c.errs.slice(0, 3)]);
  }
  await c.close(); openBox.pop();
}
if (want('phone')) {
  console.log('B. the owner on his phone'); const c = await open(ADM, true); openBox.push(c); const PG = 'document.querySelector(\'body > [data-gc-ap2="green"]\')';
  await c.page().locator('#gc-fh-tabs button[data-t="appr"]').tap(); await H.waitFor(c, p => !!eval(p), PG, 15000); await sleep(1500); await shot(c, 'phone_page'); const lk = () => c.ev(p => { const o = eval(p); return { total: window._gcApprovalCurrent().total, ids: [...o.querySelectorAll('[data-aps-c]')].map(e => e.getAttribute('data-aps-c')), bars: [...o.querySelectorAll('[data-aps-c]')].map(e => [...e.querySelectorAll('.gc-aw-bar button')].map(b => b.textContent).join(',')), txt: o.innerText.slice(0, 4000), over: o.scrollWidth - o.clientWidth, toast: [...document.querySelectorAll('.gc-aw-toast')].map(e => e.textContent).join('|') }; }, PG);
  let r = await lk(); console.log('    ' + JSON.stringify({ ...r, txt: '' }));
  if (!BASE) {
    if (want('desk')) ok(!r.ids.includes('ap2:a1') && !r.ids.includes('ap2:a2') && !r.ids.some(i => /SI2$/.test(i)), 'what he cleared and deleted on the computer is not here', r.ids);
    ok(r.ids.length && r.bars.every(b => b === 'Open,Clear,Delete') && r.over <= 1, 'every card has Open, Clear, Delete', r); const id = r.ids.find(i => /SI3$/.test(i)), B = w => c.page().locator('[data-aps-c="' + id + '"] .gc-aw-bar button', { hasText: new RegExp('^' + w + '$') });
    await B('Clear').tap(); await sleep(900); r = await lk(); ok(!r.ids.includes(id) && /Back /.test(r.toast), 'Clear on the phone: gone, with when it is back', r.toast); await shot(c, 'phone_cleared'); await c.page().locator('[data-aw-undo]').last().tap(); await sleep(900);
    await B('Delete').tap(); await sleep(700); ok(/Delete without deciding/.test((await lk()).txt), 'a bill asks once'); await shot(c, 'phone_ask'); await c.page().locator('[data-aps-c="' + id + '"] .gc-aw-ask button', { hasText: 'Delete' }).tap(); await sleep(1000); r = await lk(); ok(!r.ids.includes(id) && /Deleted \(\d\)/.test(r.txt), 'deleted, and in the Deleted list', r.txt.slice(-300)); await see(c, '.gc-aw-dl'); await sleep(300); await shot(c, 'phone_deleted'); await sleep(2500);
    ok(!c.dialogs.length && !c.errs.length, 'no pop-up, no page error', [c.dialogs, c.errs.slice(0, 3)]);
  }
  await c.close(); openBox.pop();
}
if (want('other') && !BASE && want('desk')) {
  console.log('C. the other owner'); const c = await open(ADM2); openBox.push(c); await go(c); const r = await rows(c); ok(r.keys.includes(PR) && r.keys.includes('ap2:a1'), 'what the first one cleared is still there for him', r); ok(!r.keys.includes('sub:SI2') && !r.keys.includes('ap2:a2'), 'what was deleted is gone for him too', r); await c.close(); openBox.pop();
}
if (want('ask')) {
  /* D. part 2: the question goes to the bid's estimator as ONE To-Do that opens that very question; the PM and the owner have nothing */
  console.log('D. a question from a sub: the estimator, the PM, the owner'); const [EST, PMX] = Object.keys(ACC).filter(k => ACC[k].role === 'staff'); ACC[EST].name = 'Demo Estimator'; ACC[PMX].name = 'Demo Pm';
  H.cset('users', rd('users').concat([{ id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', payType: 'salary', active: true }, { id: 'u4', name: 'Demo Pm', email: PMX, role: 'Project Manager', payType: 'salary', active: true }]));
  const tk = (id, kind, co, note) => ({ id, kind: 'bidask', askKind: kind, askId: id.replace(/^(planreq_|sf_[a-z]+_)/, ''), askUser: 'u1', company: co, text: note, label: 'Question from ' + co + ' - ' + T1, note, bidJobId: 'J1', assignees: [EST], assignee: 'Demo Estimator', personal: true, prio: 'high', due: ago(5).slice(0, 10), addedBy: 'Bid site', addedAt: ago(5), updatedAt: ago(5), done: false });
  H.cset('gc_office_tasks', [tk('planreq_J1__u1', 'planreq', 'Sample Drywall LLC', 'Needs: Plans'), tk('sf_message_M9', 'message', 'Sample Paint Co', 'Can we see it Friday?')]);
  const list = c => c.ev(() => { const st = window._gcTD2.state(); return (st.all || st.items).filter(x => x.visible !== false && /^Question from/.test(x.title || '')).map(x => x.title); });
  for (const [who, name, n] of [[EST, 'estimator', 2], [PMX, 'PM', 0], [ADM, 'owner', 0]]) {
    const c = await open(who); openBox.push(c); let l = []; for (let i = 0; i < 10; i++) { l = await list(c); if (l.length >= n && n) break; await sleep(800); if (!n && i > 3) break; } ok(l.length === n, 'the ' + name + ' has ' + n + ' question row' + (n === 1 ? '' : 's') + ' in the To-Do', l);
    if (who === EST) {
      await c.ev(() => { if (window._setView) window._setView('todo'); }); await sleep(2500); const R = c.page().locator('.td2-row', { hasText: 'Question from Sample Drywall LLC - ' + T1 }).first(); if (!await R.isVisible()) await c.page().getByText('overdue & due today').first().click(); await R.scrollIntoViewIfNeeded({ timeout: 8000 }); await shot(c, 'estimator_todo');
      await R.locator('button', { hasText: /^\s*Answer/ }).first().click({ timeout: 6000 }); ok(await H.waitFor(c, () => { const a = document.activeElement; return !!a && a.tagName === 'TEXTAREA' && !!a.closest('[data-planreq="J1__u1"]'); }, null, 9000), 'Answer opens that very question with the cursor in its box'); await sleep(700); await shot(c, 'estimator_question');
      await c.page().locator('[data-ask="M9"] textarea').fill('Yes, Friday at 9.'); await c.page().locator('[data-ask="M9"] button').first().click(); await sleep(1500); ok(HUB.some(b => b.op === 'subreply' && b.kind === 'message' && b.id === 'M9' && /Friday at 9/.test(b.text)), 'a message is answered in its own box, to that sub alone', HUB);
      l = await list(c); ok(l.length === 1, 'answered: its To-Do is gone at once', l); ok(!c.dialogs.length && !c.errs.length, 'no pop-up, no page error', [c.dialogs, c.errs.slice(0, 3)]);
    }
    await c.close(); openBox.pop();
  }
  const c = await open(EST, true); openBox.push(c); await c.ev(() => window._gcTD2.openField()); await sleep(2500); const R = c.page().locator('#_gcTD2Ov .td2-row', { hasText: 'Question from Sample Drywall LLC - ' + T1 }).first();
  if (!await R.isVisible()) await c.page().locator('#_gcTD2Ov').getByText('overdue & due today').first().click(); await sleep(500); await shot(c, 'estimator_phone_todo'); await R.locator('button', { hasText: /^\s*Answer/ }).first().click({ timeout: 6000 });
  ok(await H.waitFor(c, () => { const a = document.querySelector('[data-planreq="J1__u1"] textarea'), b = a && a.getBoundingClientRect(); return !!b && b.width > 200 && b.top > 0 && b.bottom < innerHeight && document.elementFromPoint(b.left + 20, b.top + 10) === a; }, null, 9000), 'on his phone Answer opens the same question, the box on screen'); await sleep(600); await shot(c, 'estimator_phone_question'); await c.close(); openBox.pop();
}
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + String(e && e.stack || e).slice(0, 700)); if (openBox[0]) await shot(openBox[0], 'stopped').catch(() => {}); }
console.log(`${fail ? '✗' : '✓'} BIDASK ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
