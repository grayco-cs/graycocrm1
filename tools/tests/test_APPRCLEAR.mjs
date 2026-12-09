// test_APPRCLEAR.mjs <build-dir> — patch APPRCLEAR (owner 12/9, a photo of Owner 2's ✅ My Approvals: "I already cleared these
// this is in nicks"). Offline harness (GC_HARNESS, default the session scratchpad's wN/harness_N.mjs: one fake gc_kv shared by
// every browser context), made-up leads / jobs only; the portal function's approval answers are faked on the same cloud with the
// server's rule (an item that is not waiting is refused, 409) and every customer send is counted.
//   A. node: re-running tools/patch_APPRCLEAR.py says "already patched"; no alert / confirm / prompt, no repeating timer, no navy,
//      no model names in what the patch adds; tools/apprsmooth_block.js = the page's block.
//   B. Owner 2 (computer N1) has ✅ My Approvals open with the cards. Owner 1 (computer W) decides each kind: ✅ Approve,
//      ✅ Approve — don't send, ✕ Don't approve, record-only, and one decision whose answer never comes (a gateway error): it stays
//      off Owner 1's list (also after a reload) and goes through by itself on a later read — once.
//   C. Owner 2's stale card: ✅ Approve on the card Owner 1 already approved → "✓ Already handled by Wesley Johnson (admin) at …"
//      in the card (no pop-up), the card leaves, the customer got ONE e-mail.
//   D. Owner 2 after a reload, and on a second computer (N2): none of the decided items, nor the one Owner 1 denied earlier whose
//      deny never reached the list (its "↩ Fix and resend" To-Do is open); "Approvals waiting on you (N)" = the "N to approve"
//      set's customer e-mails; no "for you to approve" notice for a decided item; the escalation To-Do is closed.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

/* ── A. node ── */
console.log('A. node');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
{
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'apprclear-'));
  fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_APPRCLEAR.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === T, 're-running the patch: "already patched", nothing changed', out);
  fs.rmSync(tmp, { recursive: true, force: true });
  const py = fs.readFileSync(path.join(ROOT, 'tools/patch_APPRCLEAR.py'), 'utf8');
  const added = py.slice(py.indexOf('OUTBOX = r"""'), py.indexOf('def main'));
  ok(!/(^|[^.\w$])(alert|confirm|prompt)\s*\(/.test(added) && !/setInterval|RI\.call/.test(added), 'no alert / confirm / prompt and no new repeating timer in what the patch adds');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(added) && !/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1e40af/i.test(added), 'no model names, no navy');
  const m = T.match(/<script id="gc-patch-apprsmooth">\n([\s\S]*?)<\/script>/);
  ok(m && m[1] === fs.readFileSync(path.join(ROOT, 'tools/apprsmooth_block.js'), 'utf8') && /adminSince \|\| \(pa && pa\.at\)/.test(m[1]), 'the phone page\'s "escalated" badge uses the server\'s clock (adminSince); tools/apprsmooth_block.js = the page\'s block');
}

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const W = 'wjohnson@grayco-cs.com', N = 'ngray@grayco-cs.com';
const WN = H.ACCOUNTS[W].name, NN = H.ACCOUNTS[N].name;
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const rd = k => { const v = H.cget(k); if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; };
const q = () => rd('gc_approval_queue');
const it = id => q().find(x => x.id === id) || {};
function lead(id, extra){
  return Object.assign({ id, kind: 'lead_first_contact', title: '', jobId: 'LEADIN-' + id, jobName: 'Website lead — Sample Lead ' + id, pm: '', pmEmail: '', channel: 'email', to: 'lead.' + id.toLowerCase() + '@sample-customer.test',
    subject: 'GrayCo Construction — we received your request', html: '<p>Thanks for reaching out.</p>', text: 'Thanks for reaching out.', attachments: [], steps: ['admin'], step: 'admin', approvals: [],
    status: 'waiting', createdAt: ago(70), updatedAt: ago(70), adminSince: ago(70), meta: {} }, extra || {});
}
const IDS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'];
function seed(){
  H.resetCloud();
  const projects = []; for (let i = 0; i < 6; i++) projects.push({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Sample Customer ' + i, address: (100 + i) + ' Demo St', pm: 'Demo PM', status: 'Active', commissionSource: 'company' });
  H.cset('projects', projects);
  H.cset('users', [{ id: 'u1', name: WN, email: W, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: NN, email: N, role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true }, { id: 'u4', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
  H.cset('gc_approval_queue', [lead('L1', { escalated: { at: ago(40), why: 'Owner 1 and Owner 2 did not answer in 24 hours' } }), lead('L2'), lead('L3'), lead('L4'), lead('L5'), lead('L6'), lead('L7', { createdAt: ago(1), updatedAt: ago(1), adminSince: ago(1) })]);
  H.cset('gc_office_tasks', [
    { id: 'appr_esc_L1', label: '⏫ Approve: First e-mail to a new lead — Website lead — Sample Lead L1', note: 'Owner 1 and Owner 2 did not answer in 24 hours.', addedBy: 'Customer portal', addedAt: ago(40), updatedAt: ago(40), done: false },
    { id: 'DENYL6', label: '↩ Fix and resend: First e-mail to a new lead — Sample Lead L6 (from ' + WN + ')', note: 'Sent back from Approvals by ' + WN + '.', addedBy: WN, addedAt: ago(5), updatedAt: ago(5), done: false,
      _deny: { key: 'ap2:L6', src: 'queue', id: 'L6', title: 'First e-mail to a new lead', pid: '', by: WN, at: ago(5), reason: '', to: 'the office' } }
  ]);
  H.cset('gc_appr_notices', [{ id: 'esc_admins_L1', to: 'admins', itemId: 'L1', at: ago(0.2), text: '⏫ Sent to the office after 24h: Sample Lead L1. You can still approve it.' }]);
  ['subs', 'expenses', 'customers', 'schedule', 'estimates', 'vendors', 'leads', 'invoices', 'gc_expense_approvals', 'gc_sub_approvals'].forEach(k => H.cset(k, []));
}
/* the portal function's approval door on the same cloud (portal.js approvalAction): not waiting → 409; every send counted */
const SENDS = {}, POSTS = [], FAIL = new Set();
const WHO = {};
H.onFn('portal', ({ body, A }) => {
  const b = body || {};
  if (b.action !== 'approval') return { ok: true };
  if (b.op === 'list') return { ok: true, items: q() };
  if (!/^(approve|reject|record)$/.test(b.op)) return { ok: true };
  POSTS.push(A.name + ':' + b.op + (b.noSend ? '-nosend' : '') + ':' + b.id);
  if (FAIL.has(b.id)) { FAIL.delete(b.id); return { status: 504, body: '<html><body>Gateway Time-out</body></html>' }; }   /* no answer from the function */
  const l = q(), x = l.find(y => y.id === b.id), t = new Date().toISOString(), me = WHO[A.name];
  if (!x) return { status: 404, body: { ok: false, error: 'That approval is not on the list any more.' } };
  if (x.status !== 'waiting') return { status: 409, body: { ok: false, error: 'Already ' + x.status + '.', item: x } };
  x.approvals = (x.approvals || []).concat([{ step: x.step, by: me.name, email: me.email, role: 'admin', at: t }]); x.updatedAt = t;
  if (b.op === 'reject') { x.status = 'rejected'; x.rejectedBy = me.name; x.rejectedAt = t; x.reason = String(b.reason || ''); x.approvals.pop(); }
  else if (b.op === 'record' || b.noSend) { x.status = 'recorded'; x.recordedBy = me.name; x.recordedAt = t; if (b.noSend) { x.noSendBy = me.name; x.noSendAt = t; } }
  else { x.status = 'sent'; x.sentBy = me.name; x.sentAt = t; SENDS[x.id] = (SENDS[x.id] || 0) + 1; }
  H.cset('gc_approval_queue', l);
  /* the server closes the escalation's To-Do with the decision (portal.js apprCloseCopies) */
  const ot = rd('gc_office_tasks'); ot.forEach(k => { if (k.id === 'appr_esc_' + x.id && !k.done) { k.done = true; k.doneAt = t; k.doneBy = me.name; k.updatedAt = t; } }); H.cset('gc_office_tasks', ot);
  return { ok: true, item: x, sent: x.status === 'sent', noSend: x.status === 'recorded' };
});

const OPEN = [];
async function desk(label, email){
  const c = await H.computer(label, { build });
  OPEN.push(c); WHO[label] = { name: H.ACCOUNTS[email].name, email };
  await H.signIn(c, email, 30000);
  await H.waitFor(c, () => { const a = window._gcCustApprovals && window._gcCustApprovals(); return a && (a.all || []).length >= 7; }, null, 90000);
  await sleep(6000);
  return c;
}
async function openMine(c){
  for (let i = 0; i < 3; i++) {
    if (!(await c.ev(() => !!document.querySelector('[data-gc-ap2="green"]')))) await c.ev(() => { if (window._gcOpenPmApprovals) window._gcOpenPmApprovals(); });
    if (await H.waitFor(c, () => document.querySelectorAll('[data-gc-ap2="green"] ._ap2Card').length > 0, null, 20000)) break;
  }
  await sleep(1500);
}
const view = c => c.ev(() => {
  const pg = [...document.querySelectorAll('[data-gc-ap2="green"]')].pop();
  const cards = pg ? [...pg.querySelectorAll('._ap2Card[data-id]')].map(x => x.getAttribute('data-id')) : [];
  const hd = pg && pg.querySelector('._gcAp2Sec'); const m = hd && /Approvals waiting on you \((\d+)\)|Waiting on you \((\d+)\)/.exec(hd.textContent || '');
  const set = window._gcApprovalCurrent ? window._gcApprovalCurrent() : null;
  const tot = pg && pg.querySelector('[data-gc-appr-total]');
  const mine = ((window._gcCustApprovals && window._gcCustApprovals().mine) || []).map(x => x.id);
  return { cards, n: m ? +(m[1] || m[2]) : (cards.length ? -1 : 0), email: set ? (set.groups.email || []).length : null, total: set ? set.total : null, totalLine: tot ? tot.textContent : '', mine, ap2: (window._gcAp2Items ? window._gcAp2Items() : []).map(x => x.id) };
});

try {
  seed();
  console.log('B. Owner 2 has the cards open; Owner 1 decides each kind');
  const N1 = await desk('N1', N);
  await openMine(N1);
  const v0 = await view(N1);
  ok(['L1', 'L2', 'L3', 'L4', 'L5', 'L7'].every(id => v0.cards.includes(id)), 'Owner 2 sees the waiting cards (L1–L5, L7) on ✅ My Approvals', v0);
  ok(!v0.cards.includes('L6') && v0.n === v0.email && v0.n === v0.ap2.length, 'the card Owner 1 denied earlier (its "↩ Fix and resend" To-Do is open) is not among them, and "Approvals waiting on you (N)" = the set\'s customer e-mails (' + v0.n + ')', v0);

  const Wc = await desk('W', W);
  FAIL.add('L5');
  const res = await Wc.ev(async () => {
    const A = window._gcApprovalAct, out = {};
    out.L1 = await A('L1', 'approve');
    out.L2 = await A('L2', 'approve', { noSend: true });
    out.L3 = await A('L3', 'reject', { reason: '' });
    out.L4 = await A('L4', 'record');
    out.L5 = await A('L5', 'approve');
    return Object.fromEntries(Object.entries(out).map(([k, j]) => [k, { ok: j && j.ok, st: j && j.__status, queued: j && j.queued, say: j && (j.queuedSay || j.alreadySay || j.error) }]));
  });
  /* C. right away: Owner 2's stale card */
  console.log('C. Owner 2\'s stale card');
  const d0 = N1.dialogs.length;
  await N1.page().click('[data-gc-ap2="green"] ._ap2Card[data-id="L1"] ._ap2Yes').catch(e => console.log('    click: ' + e.message.slice(0, 120)));
  const stale = await H.waitFor(N1, () => { const c = document.querySelector('[data-gc-ap2="green"] ._ap2Card[data-id="L1"]'); const t = c && (c.innerText || '').replace(/\s+/g, ' '); return t && /Already handled/.test(t) ? t : null; }, null, 8000);
  ok(stale && new RegExp('✓ Already handled by ' + WN + ' \\(admin\\) at .+ — approved').test(stale), 'the stale card says "✓ Already handled by ' + WN + ' (admin) at …" in the card', stale);
  await sleep(7000);
  const v1 = await view(N1);
  ok(!v1.cards.includes('L1') && SENDS.L1 === 1 && N1.dialogs.length === d0, '…then leaves quietly: no pop-up, the customer got ONE e-mail', { v1, SENDS, dialogs: N1.dialogs.slice(d0) });

  ok(res.L1.ok && res.L2.ok && res.L3.ok && res.L4.ok && it('L1').status === 'sent' && it('L2').status === 'recorded' && it('L3').status === 'rejected' && it('L4').status === 'recorded', 'Owner 1: L1 approved (sent), L2 approved — don\'t send, L3 not approved, L4 record-only', { res, st: IDS.map(i => i + ':' + it(i).status) });
  ok(!res.L5.ok && res.L5.queued && /Kept on this device/.test(res.L5.say || '') && it('L5').status === 'waiting', 'L5: the answer never came (gateway error) — kept on Owner 1\'s computer, not a failure', res.L5);
  const w1 = await view(Wc);
  ok(!w1.mine.includes('L5') && !w1.ap2.includes('L5'), 'L5 is off Owner 1\'s list while it is on its way', w1);
  await Wc.page().reload({ waitUntil: 'domcontentloaded' });
  await H.waitFor(Wc, () => { const a = window._gcCustApprovals && window._gcCustApprovals(); return a && a.loadedAt && (a.all || []).length >= 7; }, null, 90000);
  const w2 = await view(Wc);
  const ob = await Wc.ev(() => (window._gcApprPending ? window._gcApprPending.list() : []).map(e => e.id + ':' + e.op));
  ok(!w2.mine.includes('L5') && ob.includes('L5:approve') && SENDS.L5 === undefined, '…also after Owner 1\'s reload (kept in this computer\'s outbox, not sent yet)', { w2, ob, SENDS });
  /* 30 s after the tap it goes again on the next read of the list (here: made older, then one read) */
  await Wc.ev(() => { const l = JSON.parse(localStorage.getItem('gc_appr_outbox') || '[]'); l.forEach(e => { e.at = new Date(Date.now() - 60000).toISOString(); }); localStorage.setItem('gc_appr_outbox', JSON.stringify(l)); });
  await Wc.ev(() => window._gcApprovalsRefresh());
  await H.waitFor(Wc, () => !(window._gcApprPending.list() || []).length, null, 15000);
  await Wc.ev(() => window._gcApprovalsRefresh()); await sleep(1500);
  await Wc.ev(() => window._gcApprovalsRefresh()); await sleep(1500);
  ok(it('L5').status === 'sent' && SENDS.L5 === 1 && POSTS.filter(p => /:approve:L5$/.test(p)).length === 2, 'the kept decision went through by itself on a later read — once (two tries, one e-mail); further reads send nothing', { st: it('L5').status, SENDS, posts: POSTS.filter(p => /L5/.test(p)) });

  console.log('D. Owner 2 after a reload and on a second computer');
  ok(rd('gc_office_tasks').find(t => t.id === 'appr_esc_L1').done === true, 'the escalation To-Do ("⏫ Approve: … L1") is closed with the decision');
  await N1.page().reload({ waitUntil: 'domcontentloaded' });
  await H.waitFor(N1, () => { const a = window._gcCustApprovals && window._gcCustApprovals(); return a && a.loadedAt && (a.all || []).length >= 7; }, null, 90000);
  await sleep(4000);
  await openMine(N1);
  const N2 = await desk('N2', N);
  await openMine(N2);
  for (const [lab, c] of [['reloaded', N1], ['second computer', N2]]) {
    const v = await view(c);
    ok(IDS.every(id => !v.cards.includes(id) && !v.ap2.includes(id)) && ['L1', 'L2', 'L3', 'L4', 'L5'].every(id => !v.mine.includes(id)) && v.cards.includes('L7'), 'Owner 2 (' + lab + '): none of L1–L6, only the one still waiting (L7)', v);
    ok(v.n === 1 && v.email === 1 && v.ap2.length === 1, 'Owner 2 (' + lab + '): "Approvals waiting on you (1)" = the set\'s 1 customer e-mail', v);
    const toast = await c.ev(async () => { localStorage.removeItem('gc_appr_notices_seen'); const o = document.getElementById('_gcAp4Toast'); if (o) o.remove(); if (window._gcAp4Notices) window._gcAp4Notices(); await new Promise(r => setTimeout(r, 2000)); const t = document.getElementById('_gcAp4Toast'); return t ? t.textContent : ''; });
    ok(!/Sample Lead L1/.test(toast), 'Owner 2 (' + lab + '): no "sent to the office / for you to approve" notice for the decided L1', toast);
    ok(!c.errs.length, 'Owner 2 (' + lab + '): no page errors', c.errs.slice(0, 3));
  }
  ok(SENDS.L1 === 1 && !SENDS.L2 && !SENDS.L3 && !SENDS.L4 && SENDS.L5 === 1 && !SENDS.L6, 'customer sends in all: L1 once, L5 once, nothing else', SENDS);
  ok(![N1, N2, Wc].some(c => c.dialogs.length), 'no alert / confirm / prompt anywhere', [N1, N2, Wc].map(c => c.dialogs));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of OPEN) await c.close().catch(() => {});
console.log(`APPRCLEAR ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
