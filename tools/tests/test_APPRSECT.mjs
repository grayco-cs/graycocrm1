// test_APPRSECT.mjs <build-dir> — patch APPRPHONESEC (owner 12/23, on his phone: "approvals needs to be grouped together in sections right so I can
// find what I need to approve easier, same as notifications was made to do, we can't be overloading this CRM and making it freeze").
// Offline harness, made-up data only. Does what the owner does: opens ✅ Approvals on a phone, looks at the sections, opens a group, approves,
// undoes, searches a job, scrolls down to "Setup & records".
//   SCEN=node   the block is tools/apprphonesec_block.js word for word, a second patch run says "already patched", no pop-ups, no cloud timer
//   SCEN=phone  34 approvals of every kind on an iPhone          SCEN=few  5 approvals: every group is open
//   SCEN=pm     a PM on a phone has the same sections             SCEN=desk the computer's "All" / "Waiting on a PM" lists use the groups
//   SCEN=speed  400 approvals, 300 jobs, 2,000 invoices, the phone's processor slowed 4 times: opening, a group, the search
// Usage: GC_HARNESS=…/harness_demo.mjs node test_APPRSECT.mjs <dir with index.html>   (SHOTS = a folder for screenshots; BASE=1 = only measure)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const build = path.resolve(process.argv[2] || '.'), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const SHOTS = process.env.SHOTS || '', BASE = !!process.env.BASE, SCEN = process.env.SCEN || '', want = n => !SCEN || SCEN.split(',').includes(n);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };

if (want('node') && !BASE) {
  console.log('A. the files');
  const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8'), B = fs.readFileSync(path.join(ROOT, 'tools/apprphonesec_block.js'), 'utf8').replace(/\n+$/, '');
  ok(T.includes('<script id="gc-patch-apprphonesec">\n' + B + '\n</script><!-- /APPRPHONESEC -->'), 'the block is in index.html word for word');
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'apprsect-')); fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_APPRPHONESEC.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === T, 'a second run: "already patched", nothing changed', out); fs.rmSync(tmp, { recursive: true, force: true });
  ok(!/(^|[^.\w$])(alert|confirm|prompt)\s*\(/.test(B) && !/fetch\s*\(|XMLHttpRequest|setInterval/i.test(B), 'no pop-ups, no cloud call, no repeating timer in the block');
  ok(!/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1e40af/i.test(B), 'no navy');
  ok(!/TYPES\s*=|function typeOf|function classOf/.test(B) && /_gcApprSlimCore/.test(B), 'the types and the rules are apprslim-core\'s (no second set)');
}
const need = ['phone', 'few', 'pm', 'desk', 'speed'].some(want);
if (need) {
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(ROOT, 'tools/tests/lib/wN/harness_demo.mjs')).href), sleep = H.sleep, ACC = H.ACCOUNTS;
const ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), AN = ACC[ADM].name, PMM = 'demo.pm@example.com', PMN = 'Demo Pm'; ACC[PMM] = { id: 'uid-pm', name: PMN, role: 'staff' };
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const q = (id, kind, n, x) => Object.assign({ id, kind, jobId: 'P' + n, jobName: 'Demo Job ' + n, pm: '', pmEmail: '', channel: 'email', to: 'customer' + n + '@example.com', subject: 'Made-up subject ' + id, html: '<p>Made-up text.</p>', text: 'Made-up text.', attachments: [], steps: ['admin'], step: 'admin', approvals: [], status: 'waiting', createdAt: ago(2 + n % 9), updatedAt: ago(2), meta: {} }, x || {});
/* n: how many of each kind; the jobs run by the admin himself (his own bills stay his), every third by the PM */
const KQ = [['invoice', 'Invoice'], ['weekly_update', 'Weekly update'], ['lead_first_contact', 'First e-mail'], ['proposal_send', 'Proposal'], ['lien_waiver', 'Lien waiver'], ['thank_you', 'Thank you'], ['mkt_campaign', 'Campaign']];
function seed(o){
  H.resetCloud();
  const users = [{ id: 'u1', name: AN, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: PMN, email: PMM, role: 'Project Manager', payType: 'salary', active: true }];
  for (let i = 0; i < (o.staff || 0); i++) users.push({ id: 'us' + i, name: 'Demo Staff ' + i, email: 'staff' + i + '@example.com', role: 'Crew', active: true });
  H.cset('users', users);
  const projects = []; for (let i = 0; i < o.jobs; i++) projects.push({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Sample Customer ' + i, address: (100 + i) + ' Example St', autoPO: 'T' + (1000 + i), pm: i % 3 === 2 ? PMN : AN, status: i === 11 ? 'Complete' : 'Active', ...(i % 5 === 4 ? {} : { commissionSource: 'company' }) /* no source yet = no field */, createdAt: ago(900), updatedAt: ago(50) });
  H.cset('projects', projects);
  const Q = []; KQ.forEach(([k, t]) => { for (let i = 0; i < (o.q || 0); i++) { const n = (i * 3) % o.jobs; Q.push(q('appr_' + k + '_' + i, k, n, { title: t + ' ' + i + ' — Demo Job ' + n })); } });
  for (let i = 0; i < (o.hist || 0); i++) Q.push(q('appr_old_' + i, 'weekly_update', i % o.jobs, { status: 'sent', sentAt: ago(300) }));
  H.cset('gc_approval_queue', Q);
  const inv = [], sa = [], ex = [], xs = [], own = i => { const n = (i * 3) % o.jobs; return n; };
  for (let i = 0; i < o.sub; i++) { inv.push({ id: 'SI' + i, type: 'sub', pid: 'P' + own(i), sub: 'Sample Sub ' + i + ' LLC', amt: 500 + i, status: 'received', createdAt: ago(20) }); sa.push({ id: 'invId:SI' + i, invId: 'SI' + i, amt: 500 + i, pid: 'P' + own(i), sub: 'Sample Sub ' + i + ' LLC', desc: 'Bill #' + (7000 + i), pmName: AN, status: 'pending_pm', matched: true, createdAt: Date.now() - 36e5 * (3 + i % 20) }); }
  for (let i = 0; i < (o.pmsub || 0); i++) { const n = 2 + 3 * i; inv.push({ id: 'SP' + i, type: 'sub', pid: 'P' + n, sub: 'Other Sub ' + i, amt: 900 + i, status: 'received', createdAt: ago(5) }); sa.push({ id: 'invId:SP' + i, invId: 'SP' + i, amt: 900 + i, pid: 'P' + n, sub: 'Other Sub ' + i, desc: 'Bill #' + (8000 + i), pmName: PMN, status: 'pending_pm', matched: true, createdAt: Date.now() - 36e5 * 5 }); }
  for (let i = 0; i < o.inv; i++) inv.push({ id: 'CI' + i, type: 'client', pid: 'P' + own(i + 5), amt: 1500 + i, status: 'draft', desc: 'Draw ' + i, createdAt: ago(9) });
  for (let i = 0; i < (o.paid || 0); i++) inv.push({ id: 'OI' + i, type: i % 2 ? 'client' : 'sub', pid: 'P' + i % o.jobs, sub: i % 2 ? '' : 'Sample Sub ' + i % 80 + ' LLC', invNum: String(30000 + i), amt: 100 + i, status: 'paid', date: ago(2000).slice(0, 10), createdAt: ago(2000) });
  for (let i = 0; i < o.exp; i++) { const n = own(i + 1); xs.push({ id: 'EX' + i, pid: 'P' + n, jobId: 'P' + n, amt: 40 + i, vendor: 'Sample Supply ' + i, desc: 'Lumber ' + i, date: ago(20).slice(0, 10) }); ex.push({ id: 'expId:EX' + i, expId: 'EX' + i, jobId: 'P' + n, amount: 40 + i, payee: 'Sample Supply ' + i, desc: 'Lumber ' + i, pm: AN, status: 'pending_pm', matched: true, enteredAt: ago(6 + i % 9) }); }
  H.cset('invoices', inv); H.cset('invs', inv); H.cset('gc_sub_approvals', sa); H.cset('gc_expense_approvals', ex); H.cset('expenses', xs);
  ['subs', 'customers', 'schedule', 'estimates', 'vendors', 'leads'].forEach(k => H.cset(k, []));
}
const DEC = [];
H.onFn('portal', ({ body }) => { const b = body || {}; if (b.action !== 'approval') return { ok: true }; const l = H.cget('gc_approval_queue') || [], x = l.find(y => y.id === b.id); if (b.op === 'list') return { ok: true, items: l }; if (!x) return { ok: false, error: 'gone' }; DEC.push(b.op + ':' + b.id); x.status = b.op === 'reject' ? 'rejected' : 'sent'; x.updatedAt = new Date().toISOString(); H.cset('gc_approval_queue', l); return { ok: true, sent: b.op !== 'reject', item: x }; });
const PG = `(() => [...document.body.children].filter(k => k.getAttribute && k.getAttribute('data-gc-ap2') === 'green').pop())()`;
async function phone(email, n){
  const c = await H.computer('ph', { build, mobile: true, viewport: { width: 390, height: 844 }, dsf: 2 });
  await H.signIn(c, email, 60000); await H.waitFor(c, () => !!document.querySelector('#gc-fh-tabs button[data-t="appr"]'), null, 90000);
  await H.waitFor(c, n => { const s = window._gcApprovalCurrent && window._gcApprovalCurrent(); return s && s.total >= n; }, n, 90000);
  let last = '', same = 0; for (let k = 0; k < 20 && same < 3; k++) { await sleep(2500); const t = await c.ev(() => JSON.stringify([window._gcApprovalCurrent().total, (window._crm.invoices || []).length])); same = t === last ? same + 1 : 0; last = t; }
  console.log('    settled: ' + last); return c;
}
async function tap(c, sel){ const L = c.page().locator(sel).first(); if (!(await L.count())) return false; await L.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {}); await sleep(200); const b = await L.boundingBox(); if (!b) return false; await c.page().touchscreen.tap(b.x + Math.min(b.width / 2, 120), b.y + b.height / 2); return true; }
const openPage = async c => { await tap(c, '#gc-fh-tabs button[data-t="appr"]'); await H.waitFor(c, p => !!eval(p), PG, 15000); await sleep(1200); };
const read = c => c.ev(p => { const o = eval(p); if (!o) return null; const T = e => (e && e.textContent || '').replace(/\s+/g, ' ').trim(), vis = e => !!e && e.getClientRects().length > 0;
  const g = [...o.querySelectorAll('[data-aps-g]')].filter(vis).map(e => ({ id: e.getAttribute('data-aps-g'), label: T(e.querySelector('.aps-gl')), n: +T(e.querySelector('.aps-gn')), open: e.querySelector('.aps-gh').getAttribute('aria-expanded') === 'true', cards: e.querySelectorAll('[data-aps-c]').length, more: T(e.querySelector('[data-aps-more]')), y: Math.round(e.getBoundingClientRect().top) }));
  const set = window._gcApprovalCurrent();
  return { total: set.total, badge: T(document.querySelector('#gc-fh-tabs [data-t="appr"]')), head: T(o.querySelector('[data-gc-appr-total]')), secs: [...o.querySelectorAll('[data-aps-sec]')].filter(vis).map(e => [e.getAttribute('data-aps-sec'), T(e.querySelector('.aps-sh'))]), g, sum: g.filter(x => /^(only|shared):/.test(x.id)).reduce((a, x) => a + x.n, 0), chips: [...o.querySelectorAll('[data-aps-chip]')].map(T), src: o.querySelectorAll('[data-srcpid]').length, nodes: o.querySelectorAll('*').length, over: o.scrollWidth - o.clientWidth, top: Math.round(o.scrollTop) }; }, PG);
const shot = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n + '.png') }); };
const MOST = { jobs: 40, q: 3, sub: 6, exp: 4, inv: 3, pmsub: 4 };
const OPEN = [];
try {
if (want('phone')) {
  console.log('B. an iPhone, the owner, 34 approvals of every kind'); seed(MOST);
  const c = await phone(ADM, 30); OPEN.push(c); await openPage(c); await shot(c, (BASE ? 'before' : 'after') + '_phone');
  if (BASE) { await c.ev(p => { eval(p).scrollTop = 1e6; }, PG); await sleep(500); await shot(c, 'before_phone_bottom'); }
  else {
    let r = await read(c); console.log('    ' + JSON.stringify(r));
    ok(r.secs[0] && /^only$/.test(r.secs[0][0]) && /Only you/.test(r.secs[0][1]), '"Only you" is the first section', r.secs);
    ok(!r.secs.some(s => s[0] === 'shared') || r.secs[1][0] === 'shared', '"Shared" comes second', r.secs);
    ok(r.g.length >= 6 && r.g.every(x => !x.open && x.cards === 0 && x.n > 0), 'more than 8 waiting: every type is one closed line with its count, no card is built yet', r.g);
    ok(r.sum === r.total && r.badge.includes(String(r.total)) && r.head.startsWith(r.total + ' to approve'), 'nothing disappears: the groups add up to the badge (' + r.sum + ' / ' + r.badge + ')', r);
    const K = await c.ev(() => window._gcApprSlimCore.TYPES.map(t => t[1])); const lab = r.g.filter(x => /^only:/.test(x.id)).map(x => x.label);
    ok(lab.every(l => K.includes(l)) && lab.join() === K.filter(k => lab.includes(k)).join(), 'the same types in the same order as the computer', lab);
    const desk = await c.ev(() => { const o = {}; const set = window._gcApprovalCurrent(); return Object.keys(set.groups).reduce((a, k) => a + set.groups[k].length, 0); }); const all = await c.ev(() => { const s = window._gcApprovalCurrent(); return [s.total, s.routineN, s.all]; }); ok(desk === all[2] && all[0] === r.total && all[0] + all[1] === desk && all[1] === 6, 'the set itself adds up: Important + Routine (owner 12/29: only Important is counted)', [desk, all]);
    const setup = r.g.find(x => x.id === 'setup:src'); ok(setup && !setup.open && r.src === 0 && r.g[r.g.length - 1].id === 'setup:src', '"Jobs still need a source" is a closed group at the very bottom', setup);
    ok(r.over <= 1, 'nothing sticks out sideways', r.over);
    /* what the page listed before (every waiting bill, expense, invoice, whoever has it) is still on it: open every group and look */
    const aw = r.g.find(x => x.id === 'away'); ok(aw && !aw.open && aw.n === 4, 'the PM\'s bills (one on a finished job) are in one closed group at the end, outside the count', aw);
    const miss = await c.ev(async p => { const o = eval(p), Z = t => new Promise(r => setTimeout(r, t)), st = window._gcApprPhoneSec; const was = [...o.querySelectorAll('.aps-gh[aria-expanded="true"]')].length;
      const ids = new Set(), look = () => o.querySelectorAll('[data-aps-c]').forEach(e => { const b = e.querySelector('[data-sub]'); ids.add((e.getAttribute('data-aps-c') || '').replace(/^(\w+):(?:expId|invId):/, '$1:')); if (b) ids.add('sub:' + b.getAttribute('data-sub')); });
      for (let k = 0; k < 40; k++) { const h = [...o.querySelectorAll('.aps-gh[aria-expanded="false"]')].find(x => !x.closest('[data-aps-g^="setup"]')), m = [...o.querySelectorAll('[data-aps-more]')].find(b => b.getClientRects().length); if (!h && !m) break; (h || m).click(); await Z(150); } look();
      for (const h of [...o.querySelectorAll('.aps-gh[aria-expanded="true"]')]) h.click(); await Z(200); o.scrollTop = 0;
      const L = k => JSON.parse(localStorage.getItem(k) || '[]'), want = L('gc_sub_approvals').filter(a => a.status === 'pending_pm').map(a => 'sub:' + a.invId).concat(L('gc_expense_approvals').filter(a => /^(pending_pm|escalated)$/.test(a.status)).map(a => 'exp:' + a.expId), window._crm.invoices.filter(i => i.type === 'client' && /^(draft|pending|pm_review)$/.test(i.status || '')).map(i => 'inv:' + i.id));
      return { want: want.length, seen: ids.size, was, miss: want.filter(x => !ids.has(x)) }; }, PG); ok(miss.want >= 17 && !miss.miss.length, 'every bill, expense and invoice still waiting can be found on the page (' + miss.want + ')', miss);
    /* a chip opens its group and scrolls to it */
    ok(await tap(c, '[data-aps-chip="bills"]'), 'the "Bills to pay" chip can be tapped'); await sleep(700); r = await read(c); let b = r.g.find(x => /:bills$/.test(x.id));
    ok(b.open && b.cards === Math.min(20, b.n) && b.y > 0 && b.y < 420, 'the chip opens that group and brings it up', b); await shot(c, 'after_phone_open');
    ok(r.g.filter(x => x.open).length === 1, 'the other groups stay closed', r.g.filter(x => x.open));
    /* every bill card keeps its buttons */
    const cards = await c.ev(p => [...eval(p).querySelectorAll('[data-aps-g$=":bills"] [data-aps-c]')].map(e => [e.getAttribute('data-aps-c'), [...e.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.textContent.trim()).join('|')]), PG);
    ok(cards.filter(x => /^sub:/.test(x[0])).every(x => /Approve/.test(x[1]) && /Deny/.test(x[1])) && cards.filter(x => /^exp:/.test(x[0])).every(x => /View details/.test(x[1]) && /Approve/.test(x[1]) && /Reject/.test(x[1])), 'sub bills keep Approve / Deny, expenses keep Details / Approve / Reject', cards);
    /* pick the expense's job: the list is filled when it is touched */
    const sel = await c.ev(p => { const s = eval(p).querySelector('[data-aps-c^="exp:"] ._eaJobSel'); const n0 = s.options.length, v0 = s.value; s.dispatchEvent(new Event('pointerdown', { bubbles: true })); return [n0, s.options.length, v0, s.value, (window._crm.projects || []).length]; }, PG);
    ok(sel[1] >= sel[4] && sel[2] === sel[3] && sel[2], 'the expense\'s job list has every job when touched, on its job', sel);
    /* approve a sub bill */
    const sid = cards.find(x => /^sub:/.test(x[0]))[0]; const t0 = r.total; await c.ev(() => { window._gcIn = () => ''; });
    /* no COI / W-9 on file: the pay check asks first, and until then nothing is approved and nothing leaves */
    await tap(c, `[data-aps-c="${sid}"] ._pcSubY`); await sleep(7000); r = await read(c); const pay = await c.ev(i => ({ win: !!document.getElementById('gc-a6-x'), card: !!document.querySelector(`[data-aps-c="${i}"]`), st: (JSON.parse(localStorage.getItem('gc_sub_approvals')).find(a => 'sub:' + a.id === i || 'sub:' + a.invId === i) || {}).status }), sid);
    ok(pay.win && pay.card && pay.st === 'pending_pm' && r.total === t0, 'the pay check stops a bill with no papers: its window opens, the card stays, the count stays', { pay, total: r.total, t0 }); await shot(c, 'after_phone_paycheck');
    await tap(c, '#gc-a6-x'); await sleep(500); await tap(c, `[data-aps-c="${sid}"] ._pcSubY`); await sleep(1500); await c.page().locator('#gc-a6-note').fill('Papers are in the mail'); await tap(c, '#gc-a6-ov'); await sleep(2500); r = await read(c); b = r.g.find(x => /:bills$/.test(x.id));
    ok(r.total === t0 - 1 && r.sum === r.total && b.open && !(await c.ev(i => !!document.querySelector(`[data-aps-c="${i}"]`), sid)), 'a bill approved: it leaves, the count drops by one, the group stays open', { was: t0, now: r.total, b });
    const st = await c.ev(i => (JSON.parse(localStorage.getItem('gc_sub_approvals')).find(a => 'sub:' + a.id === i || 'sub:' + a.invId === i) || {}).status, sid); ok(/approved/.test(st || ''), 'the approval is saved', st);
    const eid = cards.find(x => /^exp:/.test(x[0]))[0]; await tap(c, `[data-aps-c="${eid}"] ._eaApprove`); await sleep(2500); const r2 = await read(c); ok(r2.total === r.total - 1 && r2.g.find(x => /:bills$/.test(x.id)).open, 'an expense approved from its card leaves too', [r.total, r2.total]);
    /* a customer e-mail: approve → undo → approve */
    await tap(c, '[data-aps-g="only:leads"] .aps-gh'); await sleep(600); const cid = await c.ev(p => { const e = eval(p).querySelector('[data-aps-g="only:leads"] ._ap2Card'); return e && e.getAttribute('data-id'); }, PG); await shot(c, 'after_phone_customer');
    ok(!!cid, 'the Leads group (the first e-mail to a new lead) opens with its cards', cid); await tap(c, `._ap2Card[data-id="${cid}"] ._ap2Yes`); await sleep(400);
    const fold = await c.ev(i => (document.querySelector(`._ap2Card[data-id="${i}"]`) || {}).innerText || '', cid); ok(/✓ Approved/.test(fold) && /Undo/.test(fold), 'approving folds the card with ↩ Undo', fold);
    await tap(c, `._ap2Card[data-id="${cid}"] .gc-as-undo`); await sleep(6000); ok(!DEC.some(x => x.endsWith(cid)), 'Undo: nothing was sent', DEC);
    await tap(c, `._ap2Card[data-id="${cid}"] ._ap2Yes`); await sleep(13000); r = await read(c); ok(DEC.includes('approve:' + cid) && r.g.find(x => x.id === 'only:leads').open && r.sum === r.total && !(await c.ev(i => !!document.querySelector(`._ap2Card[data-id="${i}"]`), cid)), 'approved again: it goes through and the card leaves; the group stays open', { DEC, r });
    /* search: a job's address, a PO, a name */
    const find = async t => { await c.page().locator('[data-aps-q]').fill(t); await sleep(500); return c.ev(p => { const o = eval(p); return { ids: [...o.querySelectorAll('[data-aps-c]')].filter(e => e.getClientRects().length).map(e => e.getAttribute('data-aps-c')), txt: (o.querySelector('[data-aps-found]') || {}).textContent, focus: document.activeElement && document.activeElement.hasAttribute('data-aps-q') }; }, PG); };
    const sPid = await c.ev(() => { const a = JSON.parse(localStorage.getItem('gc_sub_approvals')).filter(a => a.status === 'pending_pm' && a.pmName !== 'Demo Pm')[0]; return a.pid.slice(1); });
    let f = await find((100 + +sPid) + ' example'); const jobN = f.ids.length; ok(jobN >= 1 && f.ids.some(x => /^sub:/.test(x)), 'search by address finds that job\'s cards, opened', f); await shot(c, 'after_phone_search');
    f = await find('t' + (1000 + +sPid)); ok(f.ids.length === jobN, 'the PO finds the same cards', f); f = await find('zzz nothing'); ok(!f.ids.length && /Nothing/.test(f.txt || ''), 'no match says so', f); await c.page().locator('[data-aps-q]').fill(''); await sleep(500); r = await read(c); ok(r.sum === r.total, 'the box emptied: everything is back', r.sum);
    /* setup: the source list still works */
    await tap(c, '[data-aps-g="setup:src"] .aps-gh'); await sleep(600); const so = await c.ev(p => { const s = eval(p).querySelectorAll('[data-srcpid]'); if (s[0]) s[0].dispatchEvent(new Event('pointerdown', { bubbles: true })); return [s.length, s[0] && s[0].options.length]; }, PG); await shot(c, 'after_phone_setup');
    ok(so[0] === 8 && so[1] >= 3, 'the source list opens with its pull-downs', so); const pid = await c.ev(p => { const s = eval(p).querySelector('[data-srcpid]'); s.value = '__grayco__'; s.onchange ? s.onchange() : s.dispatchEvent(new Event('change', { bubbles: true })); return s.getAttribute('data-srcpid'); }, PG); await sleep(1500);
    /* the stored job: with or without this patch the list on the screen can lose commissionSource again a second later (the lead-credit rules), the stored one is right */
    const sv = await H.waitFor(c, async i => ((await window.idbGet('projects') || []).find(p => p.id === i) || {}).commissionSource === 'company', pid, 12000); ok(sv, 'and setting one is stored on the job', await c.ev(i => { const p = window._crm.projects.find(p => p.id === i) || {}, s = document.querySelector('[data-srcpid="' + i + '"]'); return [i, p.commissionSource, p.leadSource, p.updatedAt, s && s.disabled, typeof window._setProjects]; }, pid));
    /* closed and opened again: what was open stays open */
    await tap(c, '#gc-fh-tabs button[data-t="home"]'); await sleep(1500); await openPage(c); r = await read(c); ok(r.g.find(x => /:bills$/.test(x.id)).open && r.g.some(x => !x.open), 'back on the page: what was opened is still open, the rest closed', r.g);
    ok(!c.dialogs.length, 'no pop-up dialog the whole time', c.dialogs); ok(!c.errs.length, 'no page errors', c.errs.slice(0, 3));
  }
  await c.close(); OPEN.pop();
}
if (want('few') && !BASE) {
  console.log('C. only a few'); seed({ jobs: 6, q: 0, sub: 3, exp: 0, inv: 2 }); const c = await phone(ADM, 4); OPEN.push(c); await openPage(c); const r = await read(c); await shot(c, 'after_phone_few');
  ok(r.g.filter(x => /^(only|shared):/.test(x.id)).every(x => x.open && x.cards === x.n) && r.sum === r.total, 'up to 8 cards: every group is open with its cards', r.g); await c.close(); OPEN.pop();
}
if (want('pm') && !BASE) {
  console.log('D. a PM on a phone'); seed(MOST); const c = await phone(PMM, 3); OPEN.push(c); await openPage(c); const r = await read(c); console.log('    ' + JSON.stringify(r)); await shot(c, 'after_phone_pm');
  ok(r.secs.length >= 1 && r.sum === r.total && r.total >= 3 && (r.g.find(x => x.id === 'away') || {}).n === 1 && !r.g.some(x => x.id === 'setup:src'), 'his own approvals in the same sections; no source list (admins and the office only)', r);
  await tap(c, '[data-aps-g="away"] .aps-gh'); await sleep(700);   /* his 4th bill: its job is finished */
  const s = await c.ev(p => [...eval(p).querySelectorAll('[data-sub]')].map(e => e.innerText.replace(/\s+/g, ' ')), PG); ok(s.length === 4 && s.every(x => /Other Sub/.test(x)), 'only his own bills', s); await c.close(); OPEN.pop();
}
if (want('desk') && !BASE) {
  console.log('E. the computer'); seed(MOST); const c = await H.computer('desk', { build, viewport: { width: 1360, height: 900 } }); OPEN.push(c); await H.signIn(c, ADM, 60000); await H.waitFor(c, () => { const s = window._gcApprovalCurrent && window._gcApprovalCurrent(); return s && s.total >= 30; }, null, 90000); await sleep(5000);
  await c.ev(() => window._setView('approvals')); await H.waitFor(c, () => !!document.querySelector('#gc-apx-mount .apx-chips'), null, 20000); await sleep(2500);
  const st = () => c.ev(() => { const m = document.getElementById('gc-apx-mount'); return { on: (m.querySelector('.apx-chip.on') || {}).textContent, g: [...m.querySelectorAll('[data-slim-g]')].map(e => [e.getAttribute('data-slim-g'), +(e.querySelector('summary b') || {}).textContent, e.open]), rows: m.querySelectorAll('.apx-row').length, flat: m.querySelectorAll('.apx > .apx-list').length }; });
  const d0 = await st(); ok(d0.g.some(x => /^only:/.test(x[0])) && !d0.flat, 'the default view is as it was: Only you / Shared', d0.g); await shot(c, 'after_desk_default');
  await c.page().locator('#gc-apx-mount .apx-chip[data-apx-f="all"]').click(); await sleep(1500); const d1 = await st(), nAll = +(/\d+/.exec(d1.on || '') || [0])[0]; await shot(c, 'after_desk_all');
  ok(/All/.test(d1.on) && d1.g.length >= 5 && !d1.flat && d1.g.reduce((a, x) => a + x[1], 0) === nAll, '"All": a group per type, adding up to the chip (' + nAll + ')', d1);
  await c.page().locator('#gc-apx-mount .apx-chip[data-apx-f="pm"]').click(); await sleep(1500); const d2 = await st(); ok(/Waiting on a PM/.test(d2.on) && d2.g.length >= 1 && !d2.flat && d2.g.reduce((a, x) => a + x[1], 0) === +/\d+/.exec(d2.on)[0], '"Waiting on a PM": the same', d2);
  ok(!c.errs.length, 'no page errors', c.errs.slice(0, 3)); await c.close(); OPEN.pop();
}
if (want('speed')) {
  console.log('F. speed: 400 approvals, 300 jobs, 2,000 invoices, processor slowed 4 times' + (BASE ? ' (before)' : ''));
  seed({ jobs: 300, staff: 150, q: 35, hist: 600, sub: 90, exp: 50, inv: 20, pmsub: 20, paid: 1870 }); const c = await phone(ADM, 380); OPEN.push(c); await sleep(8000);
  const cdp = await c.ctx.newCDPSession(c.page()); if (process.env.CPUTIME) await cdp.send('Performance.setTimeDomain', { timeDomain: 'threadTicks' }).catch(e => console.log('    (no CPU clock: ' + e.message + ')')); await cdp.send('Performance.enable');   /* CPUTIME=1: the page's own processor time, for a busy test machine */ await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await c.ev(() => { window.__lt = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask' }); window.__ev = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (/pointerup|click|input|keydown/.test(e.name)) window.__ev.push([e.name, Math.round(e.duration), Math.round(e.processingEnd - e.processingStart)]); }).observe({ type: 'event', durationThreshold: 16 }); } catch (e) {} });
  /* what the page does by itself is taken off: the same time window without a tap, before it */
  const work = async f => { const T = async () => { const m = (await cdp.send('Performance.getMetrics')).metrics; return m.find(x => x.name === 'TaskDuration').value * 1000; }; await c.ev(() => { window.__lt.length = 0; window.__ev.length = 0; window.__t0 = 0; });
    const a = await T(); await sleep(1500); const b = await T(); await c.ev(() => { window.__lt.length = 0; window.__t0 = performance.now(); }); const s0 = await T();
    /* the page's own processor time per task (thread time): other programs on the test machine do not count */
    const tr = []; let more = d => tr.push(...d.value); cdp.on('Tracing.dataCollected', more); await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'], excludedCategories: ['*'] } });
    await f(); await sleep(1500); const e = await T(); const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; cdp.off('Tracing.dataCollected', more);
    const dsp = tr.filter(x => x.name === 'EventDispatch' && x.args && x.args.data && /^(click|input)$/.test(x.args.data.type)), tid = (dsp[0] || {}).tid, own = tr.filter(x => x.name === 'RunTask' && x.tid === tid && x.tdur > 0), cms = x => Math.round(x / 1000);
    const cpu = { tap: cms(Math.max(0, ...dsp.map(x => x.tdur || 0))), tasks: own.map(x => cms(x.tdur)).filter(x => x > 40).sort((a, b) => b - a).slice(0, 6) }; cpu.longest = cpu.tasks[0] || 0; const L = await c.ev(() => ({ lt: window.__lt.filter(x => x[0] >= window.__t0 - 5), ev: window.__ev.slice() }));
    return { cpu, ms: Math.round(e - s0 - (b - a)), idle: Math.round(b - a), longest: Math.max(0, ...L.lt.map(x => x[1])), tasks: L.lt.map(x => x[1]).slice(0, 8), handler: Math.max(0, ...L.ev.map(x => x[2])), answer: Math.max(0, ...L.ev.map(x => x[1])) }; };
  const pt = async sel => c.ev(s => { const b = document.querySelector(s); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.left + 60 > r.right ? r.left + r.width / 2 : r.left + 60, r.top + r.height / 2]; }, sel);
  let go = async (sel, k) => { const p = await pt(sel); await sleep(800); return work(async () => { if (p) await c.page().touchscreen.tap(p[0], p[1]); if (k) await k(); }); };
  let PROFR = null; if (process.env.PROF) { const { writeFileSync } = await import('node:fs'); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); const g0 = go; let k = 0; PROFR = async f => { await cdp.send('Profiler.start'); const r = await f(); const { profile } = await cdp.send('Profiler.stop'); writeFileSync(process.env.PROF + '.rest.json', JSON.stringify(profile)); return r; }; go = async (...a) => { await cdp.send('Profiler.start'); const r = await g0(...a); const { profile } = await cdp.send('Profiler.stop'); writeFileSync(process.env.PROF + '.' + (k++) + '.json', JSON.stringify(profile)); return r; }; }
  const R = {}; R.open = await go('#gc-fh-tabs button[data-t="appr"]'); await sleep(1500); const n = await c.ev(() => window._gcApprovalCurrent().total); console.log('    approvals: ' + n + ' · open ' + JSON.stringify(R.open)); await shot(c, (BASE ? 'before' : 'after') + '_phone_400');
  if (!BASE) {
    R.group = await go('[data-aps-g$=":bills"] .aps-gh'); await sleep(500); R.group2 = await go('[data-aps-g="only:leads"] .aps-gh'); await sleep(500); R.more = await go('[data-aps-g$=":bills"] [data-aps-more]'); await sleep(500); R.setup = await go('[data-aps-g="setup:src"] .aps-gh');
    await c.ev(() => { document.querySelector('[data-aps-q]').scrollIntoView({ block: 'center' }); document.querySelector('[data-aps-q]').focus(); }); await sleep(800); R.type = await work(async () => { await c.page().keyboard.type('130 exam', { delay: 90 }); });
    const r = await read(c); console.log('    ' + JSON.stringify(R)); console.log('    page size: ' + r.nodes + ' parts, ' + r.g.length + ' groups');
    await c.ev(() => { const q = document.querySelector('[data-aps-q]'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); q.blur(); }); await sleep(1500); R.rest = await (PROFR || (f => f()))(() => work(async () => sleep(4000))); console.log('    left open 5.5 s: ' + JSON.stringify(R.rest));
    ok(n >= 380, 'about 400 approvals are waiting', n);
    ok(R.open.cpu.tap > 0 && R.open.cpu.longest < 300, 'opening the page: under 300 ms of work (tap ' + R.open.cpu.tap + ', longest piece ' + R.open.cpu.longest + ')', R.open); ok([R.group, R.group2].every(x => x.cpu.tap > 0 && x.cpu.longest < 300), 'opening a group: under 300 ms (' + R.group.cpu.longest + ' / ' + R.group2.cpu.longest + ')', [R.group, R.group2]);
    ok(Object.values(R).every(x => x.cpu.longest < 1000), 'nothing blocks for a second', R); ok(R.type.cpu.longest < 200, 'typing in the search never blocks (' + R.type.cpu.longest + ' ms at most)', R.type);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await c.close(); OPEN.pop();
}
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of OPEN) await c.close().catch(() => {});
}
console.log(`APPRSECT ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
