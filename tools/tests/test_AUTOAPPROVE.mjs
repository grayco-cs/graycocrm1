// test_AUTOAPPROVE.mjs <build-dir> [--node-only] — patch AUTOAPPROVE (owner 12/2: "Feb 1 let's start doing automatically after 24 hours
// with no approval by admin or office"). Made-up people, jobs and customers; nothing leaves this computer: the REAL portal function
// (approvalAction, autoApproveDue) runs in node on the harness's in-memory cloud with a mocked clock, Resend is only counted, and the
// browser part (offline harness, Chromium) talks to that same function. The sending rules in detail: test_AUTOAPPROVE_fn.mjs.
//  node (mocked clock):
//   1. before Feb 1 nothing is auto-sent; 2. after Feb 1 an item 25 h old on a weekday is sent and logged — an item made BEFORE
//      Feb 1 never goes by itself, the thank-you + review request never (patch GOLIVE2, owner 12/4);
//   3. due on a Saturday → Monday 8:00; 4. after hours → the next weekday 8:00; 5. price change, paid ads, Hold never;
//   6. data-entry mode holds; 7. the reminder fires once per batch.
//  browser:
//   8. before the start date: the banner "From Feb 1, items go out after 24 h without an answer (only items that come in from then on).", no per-item line;
//   9. the page's time rules = the server's (Saturday → Mon 8:00 AM, after hours, before 8, the labels, the exclusions);
//  10. Admin settings → ✅ Approvals: defaults (Feb 1 2027, 24 h, every exclusion on); Save → the server has it (admin);
//  11. from the start date: "⏰ Goes out automatically <day time>" + ⏸ Hold on an e-mail row; "✋ Needs a person" on a price change /
//      paid ads; ⏸ Hold → the server holds it (no popup), the row says On hold + ▶ Release hold; the old ✅ Approvals list too;
//  12. the office can hold; no page errors.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), NODE_ONLY = process.argv.includes('--node-only');
const SP = (process.env.TMPDIR || '/tmp') /* MISSING FILE: old scratch dir gone; output goes to the temp dir */;
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, cget, cloud, resetCloud, sleep } = H;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };

/* ── the node side: every fetch the function makes is answered here, from the harness cloud ── */
const SENT = [];
let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/api\.twilio\.com/.test(url)) { SENT.push({ sms: true }); return res(201, {}); }
  const u = new URL(url);
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => cloud.set(x.key, { key: x.key, value: x.value, updated_at: new Date(Date.now() + (++tick)).toISOString() })); return res(201, {}); }
    const k = u.searchParams.get('key') || '';
    const keys = k.startsWith('in.') ? dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => cloud.has(x)).map(x => cloud.get(x)));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://ieeonhpfahmwwecizdut.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS;
const FN = path.join(BUILD, 'netlify/functions');
require(FN + '/_lib/pause.js').install();
const portal = require(FN + '/portal.js'); const C = portal._core;
const AA = require(FN + '/_lib/autoappr.js');
const PZ = require(FN + '/_lib/pause.js');

const USERS = [
  { id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true },
  { id: 'u3', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true }];
const old = new Date(Date.now() - 50 * 864e5).toISOString();
function seed(){
  resetCloud(); SENT.length = 0;
  cset('users', USERS);
  cset('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active', autoPO: 'T101', createdAt: old, updatedAt: old }]);
  cset('gc_automation_pause', { on: false }); PZ.reset();
  cset('gc_approval_queue', '[]');
  cset('gc_appr_trust', { pm: { 'pm@grayco-cs.com': { mode: {}, office: true, admin: false } } });   /* APPRTRUST (owner 12/16): the office acts on a PM's job cards only when that PM lets it — this PM does (12a) */
}
const ADM = { email: 'wjohnson@grayco-cs.com', role: 'admin', name: 'Wesley Johnson' };
const OFF = { email: 'office@grayco-cs.com', role: 'office', name: 'Office Demo' };
const list = () => { const v = cget('gc_approval_queue'); return typeof v === 'string' ? JSON.parse(v) : (v || []); };
const item = id => list().find(x => x.id === id);
const CT = (y, mo, d, h, mi) => AA.atCentral(y, mo, d, h, mi || 0);
async function q(id, made, o){
  /* patch GOLIVE2: a plain customer e-mail (the thank-you is never auto-sent now — checked on its own below)
     STALE (patch APPRINBOX, owner decision 12/13): customer items never go by themselves except apprrisk AUTO_OK_CUSTOMER
     (lead_good_text) — the timing rules are checked on that kind. */
  await C.queueApproval(Object.assign({ id, kind: 'lead_good_text', pid: 'P1', jobName: 'Sample Reroof', pm: null, to: 'pat@sample-customer.test', subject: 'Your papers from GrayCo', html: '<p>Here they are.</p>' }, o || {}));
  const l = list(); const x = l.find(y => y.id === id); x.createdAt = new Date(made).toISOString(); x.updatedAt = x.createdAt; cset('gc_approval_queue', JSON.stringify(l));
}
const run = ms => C.autoApproveDue({ now: ms });

/* ═════ node, mocked clock ═════ */
seed();
await q('N1', CT(2027, 1, 30, 10)); await q('N2', CT(2027, 2, 2, 10));
let r = await run(CT(2027, 1, 31, 15));
ok('1. before Feb 1: nothing is auto-sent', r.notYet && SENT.length === 0 && item('N1').status === 'waiting', r);
r = await run(CT(2027, 2, 3, 11));   /* Wed 11 AM: N2 is 25 h old; N1 (Jan 30) was made before Feb 1 → never by itself (patch GOLIVE2) */
const n2 = item('N2');
ok('2. after Feb 1: an item 25 h old on a weekday is sent and logged', n2.status === 'sent' && n2.autoApproved && n2.approvals.slice(-1)[0].by === 'Auto-approved after 24 h (no answer)' && (n2.log || []).some(l => /Auto-approved after 24 h \(no answer\)/.test(l.what)) && SENT.length === 1, { r, n2 });
ok('2b. an item made before Feb 1 (Jan 30) is not sent by itself — it waits for a person (patch GOLIVE2)', item('N1').status === 'waiting' && !item('N1').autoApproved && AA.dueAt(item('N1'), AA.cfgOf(null)) === 0, item('N1'));
await q('TY', CT(2027, 2, 2, 10), { kind: 'thank_you', title: '🎉 Thank-you — Sample Reroof', subject: 'Thank you from GrayCo' });
r = await run(CT(2027, 2, 12, 11));
ok('2c. the thank-you + review request made Feb 2 is never sent by itself (patch GOLIVE2)', item('TY').status === 'waiting' && !item('TY').autoApproved && SENT.length === 1 && AA.excluded(item('TY'), AA.cfgOf(null)) === 'review', { r, ty: item('TY') && item('TY').status });
seed();
await q('SA', CT(2027, 2, 5, 11));   /* Fri 11 AM → Sat 11 AM → Mon 8 AM */
await run(CT(2027, 2, 6, 11, 15)); await run(CT(2027, 2, 8, 7, 50));
const satWait = item('SA').status === 'waiting';
await run(CT(2027, 2, 8, 8, 5));
ok('3. due on a Saturday: not on the weekend, sent Monday 8:00', satWait && item('SA').status === 'sent' && SENT.length === 1);
seed();
await q('AH', CT(2027, 2, 9, 18, 30));   /* Tue 6:30 PM → Wed 6:30 PM → Thu 8 AM */
await run(CT(2027, 2, 10, 18, 45));
const ahWait = item('AH').status === 'waiting';
await run(CT(2027, 2, 11, 8, 2));
ok('4. after hours: shifted to the next weekday 8:00', ahWait && item('AH').status === 'sent');
seed();
await q('PC', CT(2027, 2, 2, 9), { kind: 'price_change', title: '💲 Price change' });
await q('AD', CT(2027, 2, 2, 9), { kind: 'mkt_addraft', title: 'Paid ads draft', flags: ['ad-spend'] });
await q('HO', CT(2027, 2, 2, 9));
await C.approvalAction({ op: 'hold', id: 'HO' }, ADM);
r = await run(CT(2027, 2, 9, 12));
ok('5. price change, paid ads and Hold are never auto-sent', r.sent === 0 && SENT.length === 0 && ['PC', 'AD', 'HO'].every(id => item(id).status === 'waiting'), r);
seed();
await q('DE', CT(2027, 2, 2, 9));
cset('gc_automation_pause', { on: true }); PZ.reset();
r = await run(CT(2027, 2, 3, 12));
ok('6. data-entry mode holds it', r.paused && item('DE').status === 'waiting' && SENT.length === 0, r);
cset('gc_automation_pause', { on: false }); PZ.reset();
seed();
for (const id of ['R1', 'R2', 'R3']) await q(id, CT(2027, 2, 9, 14));
const r1 = await run(CT(2027, 2, 10, 10, 1)), r2 = await run(CT(2027, 2, 10, 10, 16)), r3 = await run(CT(2027, 2, 10, 12, 1));
const nts = (() => { const v = cget('gc_appr_notices'); return (typeof v === 'string' ? JSON.parse(v) : v || []).filter(n => /^autoap_/.test(n.id)); })();
ok('7. the reminder fires once: "3 items go out automatically at 2:00 PM unless you stop them"', r1.remind.batches === 1 && r1.remind.texts[0] === '3 items go out automatically at 2:00 PM unless you stop them' && !r2.remind.reminded && !r3.remind.reminded && nts.length === 2, { r1: r1.remind, r2: r2.remind, nts });

if (NODE_ONLY) { const n = R.filter(Boolean).length; console.log('AUTOAPPROVE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1); }

/* ═════ the browser ═════ */
seed();
const NOW = Date.now();
await q('BT1', NOW - 2 * 3600e3, { title: '📄 Papers — Sample Reroof' });
await q('BT2', NOW - 3 * 3600e3, { kind: 'lead_good_text', title: '💬 Lead text — Sample Reroof' });   /* STALE (APPRINBOX 12/13): a portal link is a customer item → never automatic; the second auto row uses the allowed kind */
await q('BPC', NOW - 3 * 3600e3, { kind: 'price_change', title: '💲 Price change — shingles' });
await q('BAD', NOW - 3 * 3600e3, { kind: 'mkt_addraft', title: '📣 Paid ads draft', flags: ['ad-spend'] });
const whoOf = e => { const a = H.ACCOUNTS[e] || {}; return { email: e, name: a.name, role: a.role === 'staff' ? 'staff' : a.role }; };
const CALLS = [];
H.onFn('portal', async ({ body, A }) => {
  if (body && body.action === 'approval') { CALLS.push(Object.assign({ who: A.name }, body)); const o = await C.approvalAction(body, whoOf(A.name)); return { status: o.status, body: o.out }; }
  return { ok: true };
});
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
const A = await H.computer('wjohnson@grayco-cs.com', { build: BUILD });
await H.signIn(A, 'wjohnson@grayco-cs.com', 20000);
await H.waitFor(A, () => !!(window._gcAutoAp && window._gcAutoAp.load && window._gcApprRisk), null, 120000);   /* TIMING: the big page is still parsing after sign-in — poll for the block and apprrisk-core.js (APPRINBOX) instead of a fixed 5 s */
await A.ev(() => window._gcAutoAp.load(true));
await A.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); try { window._gcAPX.open('all'); } catch (e) {} });   /* APPRSLIM (owner 12/21): a PM's card is under "Waiting on a PM", not on the owner's own list */
const ban = await H.waitFor(A, () => { const b = document.querySelector('[data-autoap-banner]'); return b ? b.textContent.trim() : null; }, null, 40000);
ok('8a. before the start date: the banner "From Feb 1, items go out after 24 h without an answer (only items that come in from then on)."', /From Feb 1, items go out after 24 h without an answer \(only items that come in from then on\)\./.test(ban || ''), ban);
const rowsB = await H.waitFor(A, () => document.querySelector('.apx-row[data-k="ap2:BT1"]') ? { line: document.querySelectorAll('.gc-autoap').length } : null, null, 30000);
ok('8b. no per-item auto-send line before the start date', rowsB && rowsB.line === 0, rowsB);

/* 9. the page's rules = the server's (mocked times) */
const cases = [CT(2027, 2, 2, 10), CT(2027, 2, 5, 10), CT(2027, 2, 5, 17, 30), CT(2027, 2, 2, 19, 30), CT(2027, 2, 3, 6), CT(2027, 1, 12, 9), CT(2027, 3, 13, 12), CT(2027, 11, 6, 9)];
const kinds = ['thank_you', 'price_change', 'mkt_addraft', 'refund', 'payment_reminder', 'portal_signup', 'sign_insurance_auth', 'offer_letter', 'staff_access', 'invoice', 'lien_waiver', 'sub_lien_request', 'contract'];
const NOWS = CT(2027, 2, 5, 12);
const page9 = await A.ev(([cases, kinds, nowS]) => { const G = window._gcAutoAp, c = G.cfgOf({}); return { due: cases.map(t => G.dueAt({ status: 'waiting', kind: 'lead_good_text', createdAt: new Date(t).toISOString() }, c)), lab: cases.map(t => { const d = G.dueAt({ status: 'waiting', kind: 'lead_good_text', createdAt: new Date(t).toISOString() }, c); return G.whenL(d, nowS); }), ex: kinds.map(k => G.excluded({ status: 'waiting', kind: k }, c)) }; }, [cases, kinds, NOWS]);
const srv9 = { due: cases.map(t => AA.dueAt({ status: 'waiting', kind: 'lead_good_text', createdAt: new Date(t).toISOString() }, AA.cfgOf({}))), ex: kinds.map(k => AA.excluded({ status: 'waiting', kind: k }, AA.cfgOf({}))) };
srv9.lab = srv9.due.map(d => AA.whenL(d, NOWS));
ok('9a. the page and the server agree on every due time and label', JSON.stringify(page9.due) === JSON.stringify(srv9.due) && JSON.stringify(page9.lab) === JSON.stringify(srv9.lab), { page9, srv9 });
ok('9b. Fri 10 AM → due Sat → "Mon 8:00 AM"; Tue 7:30 PM → Thu 8:00 AM; Wed 6 AM → Thu 8:00 AM', page9.due[1] === CT(2027, 2, 8, 8) && page9.lab[1] === 'Mon 8:00 AM' && page9.due[3] === CT(2027, 2, 4, 8) && page9.due[4] === CT(2027, 2, 4, 8), page9.lab);
const tyPage = await A.ev(([cases]) => { const G = window._gcAutoAp, c = G.cfgOf({}); return cases.map(t => G.dueAt({ status: 'waiting', kind: 'thank_you', createdAt: new Date(t).toISOString() }, c)).concat([G.excluded({ status: 'waiting', kind: 'lead_first_contact' }, c)]); }, [cases]);
ok('9d. page = server: the thank-you never has a due time; an item made before Feb 1 (Jan 12) has none; a lead\'s first e-mail is never late (patch GOLIVE2)', tyPage.slice(0, -1).every(d => d === 0) && tyPage[tyPage.length - 1] === 'late' && page9.due[5] === 0 && srv9.due[5] === 0 && cases.every(t => AA.dueAt({ status: 'waiting', kind: 'thank_you', createdAt: new Date(t).toISOString() }, AA.cfgOf({})) === 0), { tyPage, due5: [page9.due[5], srv9.due[5]] });
/* STALE (APPRINBOX 12/13): payment_reminder goes to a customer → 'customer' (was '') */
ok('9c. the page and the server agree on what never goes by itself', JSON.stringify(page9.ex) === JSON.stringify(srv9.ex) && page9.ex[0] === 'review' && page9.ex[1] === 'price' && page9.ex[2] === 'ads' && page9.ex[3] === 'payments' && page9.ex[4] === 'customer' && page9.ex[5] === 'security', { page: page9.ex, srv: srv9.ex });

/* 10. Admin settings → ✅ Approvals */
await A.ev(() => { window._setView('admin'); }); await sleep(2500);
await A.ev(() => window._gcAdm.open('autoappr'));
const adm = await H.waitFor(A, () => { const b = document.getElementById('gc-autoap-adm'); if (!b) return null; return { start: b.querySelector('[data-autoap-f="start"]').value, hours: b.querySelector('[data-autoap-f="hours"]').value, on: b.querySelector('[data-autoap-f="on"]').checked, ex: [...b.querySelectorAll('[data-autoap-x]')].map(x => x.getAttribute('data-autoap-x') + ':' + x.checked), txt: b.textContent }; }, null, 20000);
ok('10a. Admin settings → ✅ Approvals: start 2027-02-01, 24 h, on, every exclusion on', adm && adm.start === '2027-02-01' && adm.hours === '24' && adm.on && adm.ex.join() === 'price:true,ads:true,payments:true,security:true,legal:true', adm);
await A.ev(() => { const b = document.getElementById('gc-autoap-adm'); b.querySelector('[data-autoap-f="hours"]').value = '30'; b.querySelector('[data-autoap-x="legal"]').checked = true; b.querySelector('[data-autoap-save]').click(); });
await H.waitFor(A, () => /Saved/.test((document.querySelector('[data-autoap-msg]') || {}).textContent || ''), null, 10000);
const saved = cget(AA.KEY); const sv = typeof saved === 'string' ? JSON.parse(saved) : saved;
ok('10b. Save → the server keeps it (hours 30, saved by the admin)', sv && sv.hours === 30 && sv.updatedBy === 'Wesley Johnson' && sv.start === '2027-02-01', sv);

/* 11. from the start date (an admin set it to an earlier day) */
cset(AA.KEY, JSON.stringify(Object.assign({}, sv, { start: '2026-11-01', hours: 24 })));
await A.ev(() => window._gcAutoAp.load(true));
await A.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); try { window._gcAPX.open('all'); } catch (e) {} });   /* APPRSLIM (owner 12/21): a PM's card is under "Waiting on a PM", not on the owner's own list */
const expect = AA.whenL(AA.dueAt(item('BT1'), AA.cfgOf(cget(AA.KEY))), Date.now());
const line = await H.waitFor(A, () => { const r = document.querySelector('.apx-row[data-k="ap2:BT1"] .gc-autoap'); return r ? { t: r.textContent.trim(), hold: !!r.querySelector('[data-autoap-hold="BT1"]') } : null; }, null, 30000);
ok('11a. an e-mail row: "⏰ Goes out automatically ' + expect + '" + ⏸ Hold', line && line.t.indexOf('Goes out automatically ' + expect) >= 0 && line.hold && /^(Mon|Tue|Wed|Thu|Fri) \d{1,2}:\d\d (AM|PM)$/.test(expect), { line, expect });
const need = await A.ev(() => ['BPC', 'BAD'].map(id => { const r = document.querySelector('.apx-row[data-k="ap2:' + id + '"]'); if (!r) return 'no-row'; const n = r.querySelector('.gc-autoap.need'); return n ? n.textContent.trim() : (r.querySelector('[data-autoap-hold]') ? 'has-hold' : 'none'); }));
ok('11b. a price change / paid ads row: "✋ Needs a person", no Hold', need.every(t => t === 'no-row' || /Needs a person/.test(t)) && need.some(t => /price change/.test(t)) && need.some(t => /paid ads/.test(t)), need);
const nDlg = A.dialogs.length;
await A.ev(() => document.querySelector('[data-autoap-hold="BT1"]').click());
await H.waitFor(A, () => { const r = document.querySelector('.apx-row[data-k="ap2:BT1"] .gc-autoap.hold'); return r ? true : null; }, null, 20000);
const held = item('BT1');
const heldUi = await A.ev(() => { const r = document.querySelector('.apx-row[data-k="ap2:BT1"] .gc-autoap.hold'); return r ? { t: r.textContent, rel: !!r.querySelector('[data-autoap-unhold="BT1"]') } : null; });
ok('11c. ⏸ Hold → the server holds it (Wesley Johnson, admin), no popup', held.onHold && held.onHold.by === 'Wesley Johnson' && held.onHold.role === 'admin' && CALLS.some(c => c.op === 'hold' && c.id === 'BT1') && A.dialogs.length === nDlg, { held: held.onHold, d: A.dialogs.slice(nDlg) });
ok('11d. the row now says ⏸ On hold … + ▶ Release hold', heldUi && /On hold/.test(heldUi.t) && heldUi.rel, heldUi);
await A.ev(() => window._gcOpenApprovals());
const oldCard = await H.waitFor(A, () => { const c = document.querySelector('._apCard[data-id="BT2"] .gc-autoap'); return c ? c.textContent.trim() : null; }, null, 10000);
ok('11f. the old ✅ Approvals list shows it too', /Goes out automatically/.test(oldCard || ''), oldCard);
await A.ev(() => { const o = document.getElementById('_gcApprOv'); if (o) o.remove(); });

/* 12. the office */
const O = await H.computer('office@grayco-cs.com', { build: BUILD });
await H.signIn(O, 'office@grayco-cs.com', 20000);
await H.waitFor(O, () => !!(window._gcAutoAp && window._gcAutoAp.load && window._gcApprRisk), null, 120000);   /* TIMING: poll, not a fixed 5 s */
await O.ev(() => window._gcAutoAp.load(true));
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
const ob = await H.waitFor(O, () => document.querySelector('[data-autoap-hold="BT2"]') ? true : null, null, 40000);
if (ob) { await O.ev(() => document.querySelector('[data-autoap-hold="BT2"]').click()); await H.waitFor(O, () => document.querySelector('[data-autoap-unhold="BT2"]') ? true : null, null, 20000); }
ok('12a. the office holds an item (role office)', !!ob && item('BT2').onHold && item('BT2').onHold.role === 'office', item('BT2').onHold);
r = await run(Date.now() + 10 * 864e5);
ok('12c. later, the sweep never sends the held items, the price change or the paid ads', item('BT1').status === 'waiting' && !item('BT1').autoApproved && item('BT2').status === 'waiting' && item('BPC').status === 'waiting' && item('BAD').status === 'waiting', { r, st: list().map(x => x.id + ':' + x.status) });
ok('12b. no page errors', !errsOf(A).length && !errsOf(O).length, errsOf(A).concat(errsOf(O)));
await A.close(); await O.close();
const n = R.filter(Boolean).length; console.log('AUTOAPPROVE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
