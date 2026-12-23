// test_SENTBACK.mjs <build-dir> — patch SENTBACK (owner 12/11, the ✅ Approvals "↩ Sent back — needs a fix" list: "need to be able to be used
// easier im confused and im not trying to send old stuff again"; a small "Open / Later" bar sat over the cards bottom-left).
// Made-up people, jobs and addresses only; nothing leaves this computer: the REAL portal function (approvalAction) runs in node on the
// harness's in-memory cloud (Resend / Twilio recorded, never sent); the browser is the offline harness (Chromium).
//  node:
//   1. patch idempotent; the new page code has no alert / confirm / prompt, no setInterval, no navy, no model names
//   2. op archive / unarchive: the PM / the office / an admin; another staff member → 403; a waiting item → 409; archived = who + when,
//      kept on the list; resubmit of an archived one → 409; restore keeps archivedHistory; ids (bulk); nothing sent
//  browser (the office, desktop 1280 x 900):
//   3. before (origin/main) screenshot; after: "↩ Sent back — not sent yet" + the plain line; ⛔ Not sent and the age on each card;
//      older than 14 days folded into "Older (N)"; ✏️ Fix & resend and 🗄 Don't send — archive on each card
//   4. 🗄 archive: the card leaves, a toast with ↩ Undo; the cloud record archived by the office (who + when); its To-Do ticked;
//      ↩ Undo puts it back (cloud: not archived, history kept)
//   5. 🗄 Archived (N) lists it; ↩ Restore puts it back
//   6. Older (N) → 🗄 Archive all older → an in-page confirm row (Cancel / Yes) → all older archived in the cloud; no pop-ups
//   7. the "🏷 Lead source to confirm · Open / Later" bar shows on other pages, not over ✅ Approvals; Open still opens its panel
//   8. no page errors, no e-mail / text to anyone; screenshots (deviceScaleFactor 2)
import path from 'path'; import fs from 'fs'; import os from 'os'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const SP0 = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, cget, cloud, resetCloud, sleep } = H;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/sentback';
fs.mkdirSync(SHOTS, { recursive: true });
const T0 = Date.now();

/* ── node side: every fetch answered from the harness cloud ── */
const MAILS = [], SMS = []; let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => 'application/json' }, arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { try { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => MAILS.push(x)); } catch (e) {} return res(200, { id: 'em_' + MAILS.length }); }
  if (/api\.twilio\.com/.test(url)) { SMS.push(Object.fromEntries(new URLSearchParams(o.body || ''))); return res(201, { sid: 'SM' + SMS.length }); }
  if (/anthropic\.com/.test(url)) return res(500, { error: 'offline' });
  const u = new URL(url);
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = u.searchParams.get('key') || '';
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => cloud.set(x.key, { key: x.key, value: x.value, updated_at: new Date(Date.now() + (++tick)).toISOString() })); return res(201, {}); }
    const keys = k.startsWith('in.') ? dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => cloud.has(x)).map(x => cloud.get(x)));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://ieeonhpfahmwwecizdut.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', RESEND_API_KEY: 're_test_only',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-sentback', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', SPAM_AI_OFF: '1' });
const FN = path.join(BUILD, 'netlify/functions');
const C = require(FN + '/portal.js')._core;

const USERS = [
  { id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true },
  { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true }];
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ITEMS = [
  ['R1', 'portal_link', '🔗 Portal link — Sample Porch Repair', 'Sample Porch Repair', 2, 'Wrong link, use the new portal'],
  ['R2', 'final_invoice', 'Your final invoice from GrayCo — Sample Boardwalk Redecking', 'Sample Boardwalk Redecking', 43, 'test crm'],
  ['R3', 'portal_docs', '📄 New papers notice — Sample Kitchen', 'Sample Kitchen', 36, 'test'],
  ['R4', 'lead_first_contact', 'GrayCo Construction — we received your request', 'Website lead — Sample Lead', 22, 'old test lead']];
function qItem([id, kind, title, job, d, why], extra){
  return Object.assign({ id, kind, title, status: 'rejected', step: 'admin', steps: ['admin'], pm: 'Demo PM', pmEmail: 'pm@grayco-cs.com', jobId: 'P1', jobName: job, to: 'customer' + id + '@sample-customer.test',
    subject: title, html: '<p>Hi</p>', text: 'Hi Sample', attachments: [], meta: {}, createdAt: ago(d + 0.1), updatedAt: ago(d), rejectedBy: 'Wesley Johnson', rejectedEmail: 'wjohnson@grayco-cs.com', rejectedAt: ago(d), reason: why,
    log: [{ at: ago(d), by: 'Wesley Johnson', what: 'sent back' }] }, extra || {});
}
const denyTask = ([id, , title, , d, why], done) => ({ id: 'DENY' + id, label: '↩ Fix and resend: ' + title, assignee: 'Demo PM', pid: 'P1', addedBy: 'Wesley Johnson', addedAt: ago(d), at: ago(d), done: !!done,
  _deny: { key: 'ap2:' + id, src: 'queue', id, title, pid: 'P1', by: 'Wesley Johnson', at: ago(d), reason: why, to: 'Demo PM' } });
function seed(){
  resetCloud(); MAILS.length = 0; SMS.length = 0;
  cset('users', USERS);
  const P = [{ id: 'P1', name: 'Sample Boardwalk Redecking', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active', autoPO: 'T101', createdAt: ago(1), updatedAt: ago(1) },
    { id: 'P2', name: 'Sample Porch Repair', client: 'Lee Sample', clientEmail: 'lee@sample-customer.test', address: '2 Sample Ln', pm: 'Demo PM', status: 'Active', autoPO: 'T102', createdAt: ago(1), updatedAt: ago(1) }];
  cset('projects', P);
  ['leads', 'customers', 'subs', 'expenses', 'schedule', 'estimates', 'vendors', 'invoices'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
  cset('gc_approval_queue', ITEMS.map(x => qItem(x)).concat([qItem(['W1', 'portal_link', '🔗 Portal link — waiting', 'Sample Porch Repair', 0.1, ''], { status: 'waiting', rejectedAt: '', reason: '', rejectedBy: '', rejectedEmail: '' })]));
  cset('gc_office_tasks', ITEMS.map((x, i) => denyTask(x, i >= 2)));
}
const pj = v => typeof v === 'string' ? JSON.parse(v) : v;
const list = () => pj(cget('gc_approval_queue')) || [];
const item = id => list().find(x => x.id === id);
const ADM = { email: 'wjohnson@grayco-cs.com', role: 'admin', name: 'Wesley Johnson', admin: true };
const OFF = { email: 'office@grayco-cs.com', role: 'office', name: 'Office Demo', office: true };
const PMW = { email: 'pm@grayco-cs.com', role: 'staff', name: 'Demo PM' };
const EST = { email: 'sbiffle@grayco-cs.com', role: 'staff', name: 'Demo Estimator' };
const act = (who, op, id, extra) => C.approvalAction(Object.assign({ op, id }, extra || {}), who).catch(e => ({ status: 'threw', out: { error: String(e && e.stack || e) } }));

/* ═════ 1. static ═════ */
const py = f => { try { return execFileSync('python3', [path.join(BUILD, 'tools', f), path.join(BUILD, 'index.html')], { encoding: 'utf8' }).trim(); } catch (e) { return 'ERR ' + e.message; } };
ok('1a. patch_SENTBACK: a rerun says "already patched" (page and portal.js)', /index\.html: already patched/.test(py('patch_SENTBACK.py')) && /portal\.js: already patched/.test(py('patch_SENTBACK.py')));
const part = fs.readFileSync(path.join(BUILD, 'tools/sentback_part.js'), 'utf8'), html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const pyS = fs.readFileSync(path.join(BUILD, 'tools/patch_SENTBACK.py'), 'utf8');
ok('1b. the new page code is in the page; no alert / confirm / prompt, no setInterval, no navy, no model names', html.includes(part.trim().slice(0, 400)) && !/\b(alert|confirm|prompt)\s*\(/.test(part) && !/setInterval/.test(part) && !/navy|#0f2440|#1e3a8a|#000080|#0f1d2f/i.test(part + pyS) && !/\b(claude|opus|sonnet|haiku|gpt-?\d)/i.test(part + pyS));
const ls2 = fs.readFileSync(path.join(BUILD, 'tools/leadsrc2_tail.js'), 'utf8');
ok('1c. tools/leadsrc2_tail.js is still the page\'s LEADSRC2 copy word for word', html.includes(ls2.trim().slice(-3000)) && /patch SENTBACK/.test(ls2));

/* ═════ 2. server ops ═════ */
seed();
let r = await act(EST, 'archive', 'R1');
ok('2a. another staff member (not the PM, not who sent it back, not office / admin) → 403, unchanged', r.status === 403 && !item('R1').archived, r);
r = await act(PMW, 'archive', 'W1');
ok('2b. a waiting item cannot be archived (409), still waiting', r.status === 409 && item('W1').status === 'waiting' && !item('W1').archived, r);
r = await act(PMW, 'archive', 'R1');
const a1 = item('R1');
ok('2c. the job\'s PM archives a sent-back item: kept on the list, still rejected, archived = who + when, nothing sent', r.status === 200 && r.out.ok && r.out.sent === false && a1 && a1.status === 'rejected' && a1.archived && a1.archived.by === 'Demo PM' && a1.archived.email === 'pm@grayco-cs.com' && !!Date.parse(a1.archived.at) && list().length === 5 && MAILS.length === 0, { r: r.out, a1: a1 && a1.archived });
r = await act(ADM, 'resubmit', 'R1', { edit: { subject: 'Changed subject' } });
ok('2d. an archived item never goes back on Approvals (resubmit with an edit → 409)', r.status === 409 && item('R1').status === 'rejected', r);
r = await act(OFF, 'unarchive', 'R1');
ok('2e. the office restores it: not archived, the archive kept in archivedHistory with who restored it', r.status === 200 && !item('R1').archived && (item('R1').archivedHistory || []).length === 1 && item('R1').archivedHistory[0].restoredBy === 'Office Demo', { r: r.out, h: item('R1').archivedHistory });
r = await act(ADM, 'archive', '', { ids: ['R2', 'R3', 'W1', 'R4'] });
ok('2f. bulk (ids): the sent-back ones archived by the admin, the waiting one skipped and untouched', r.status === 200 && ['R2', 'R3', 'R4'].every(i => item(i).archived && item(i).archived.role === 'admin') && !item('W1').archived && item('W1').status === 'waiting' && r.out.skipped.length === 1, r.out);
r = await act(ADM, 'unarchive', '', { ids: ['R2', 'R3', 'R4'] });
ok('2g. bulk restore; nothing went to anyone', r.status === 200 && ['R2', 'R3', 'R4'].every(i => !item(i).archived) && MAILS.length === 0 && SMS.length === 0, r.out);

/* ═════ browser ═════ */
const whoOf = e => { const a = H.ACCOUNTS[e] || {}; return { email: e, name: a.name, role: a.role === 'staff' ? 'staff' : a.role, admin: a.role === 'admin', office: a.role === 'office' }; };
const CALLS = [];
H.onFn('portal', async ({ body, A }) => {
  const b = body || {}; if (b.action !== 'approval') return { ok: true };
  if (b.op !== 'list') CALLS.push(Object.assign({ who: A.name }, b));
  const o = await C.approvalAction(b, whoOf(A.name)); return { status: o.status, body: o.out };
});
H.onFn('automation-pause', async () => ({ ok: true, paused: false, flag: { on: false } }));
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
async function openOffice(dir){
  const O = await H.computer('office@grayco-cs.com', { build: dir, viewport: { width: 1280, height: 900 } });
  await H.signIn(O, 'office@grayco-cs.com', 20000);
  await H.waitFor(O, () => !!(window._crm && (window._crm.users || []).length >= 3 && window._gcApprovalsRefresh), null, 90000);
  await sleep(3000);
  await O.ev(tasks => { localStorage.setItem('gc_office_tasks', JSON.stringify(tasks)); }, pj(cget('gc_office_tasks')));
  const cdp = await O.ctx.newCDPSession(O.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });
  await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
  await H.waitFor(O, () => document.querySelector('[data-apx-sb-h]') ? true : null, null, 30000);
  await sleep(1500);
  return O;
}
async function shotSection(O, file){
  await O.ev(() => { const h = document.querySelector('[data-apx-sb-h]'); if (h) h.scrollIntoView({ block: 'start' }); window.scrollBy(0, -20); });
  await sleep(400);
  await O.page().screenshot({ path: path.join(SHOTS, file) }).catch(e => console.log('shot: ' + e.message.slice(0, 120)));
}
/* 3. before: origin/main */
seed();
const baseDir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'sentback-base-'));
try {
  fs.writeFileSync(path.join(baseDir, 'index.html'), execFileSync('git', ['-C', BUILD, 'show', (process.env.SENTBACK_BASE || 'origin/main') + ':index.html'], { encoding: 'utf8', maxBuffer: 256 << 20 }));
  for (const n of fs.readdirSync(BUILD)) { if (n === 'index.html' || n === '.git') continue; fs.symlinkSync(path.join(BUILD, n), path.join(baseDir, n)); }
  const B = await openOffice(baseDir);
  await B.ev(() => { try { window._gcLeadSrc2 && window._gcLeadSrc2.bar(); } catch (e) {} });
  await sleep(500);
  const bb = await B.ev(() => { const b = document.getElementById('gc-ls2-bar'); return { bar: !!b, txt: document.querySelector('[data-apx-sb-h]') ? document.querySelector('[data-apx-sb-h]').textContent : '' }; });
  console.log('before: ' + JSON.stringify(bb));
  await shotSection(B, 'sentback_before.png');
  await B.close();
} catch (e) { console.log('before: ' + String(e && e.message).slice(0, 300)); }
finally { fs.rmSync(baseDir, { recursive: true, force: true }); }

/* 3. after */
seed();
const O = await openOffice(BUILD);
const v3 = await O.ev(() => {
  const h = document.querySelector('[data-apx-sb-h]'), hint = document.querySelector('[data-apx-sb-hint]');
  const card = id => { const c = document.querySelector('[data-apx-sb="' + id + '"]'); return c ? { txt: c.innerText, btns: [...c.querySelectorAll('button')].map(b => b.textContent.trim()) } : null; };
  const tg = document.querySelector('[data-apx-sb-older]');
  return { h: h && h.textContent, hint: hint && hint.textContent, r1: card('R1'), r2: card('R2'), r3: card('R3'), tg: tg && tg.textContent, all: !!document.querySelector('[data-apx-sb-allold]') };
});
ok('3a. title "↩ Sent back — not sent yet" and the plain line', /^↩ Sent back — not sent yet/.test(v3.h || '') && v3.hint === 'These were stopped before sending. Fix one to send it, or archive it if you don\'t need it.', v3);
ok('3b. a recent card: ⛔ Not sent, "2 days ago", ✏️ Fix & resend and 🗄 Don\'t send — archive', v3.r1 && /⛔ Not sent/.test(v3.r1.txt) && /2 days ago/.test(v3.r1.txt) && v3.r1.btns.includes('✏️ Fix & resend') && v3.r1.btns.includes('🗄 Don\'t send — archive'), v3.r1);
ok('3c. older than 14 days folded: "▸ Older (3)" with 🗄 Archive all older; their cards hidden until opened', /Older \(3\)/.test(v3.tg || '') && v3.all && !v3.r2 && !v3.r3, v3);
await shotSection(O, 'sentback_after.png');
await O.ev(() => document.querySelector('[data-apx-sb-older]').click());
const v3d = await H.waitFor(O, () => { const c = document.querySelector('[data-apx-sb="R2"]'); return c ? c.innerText : null; }, null, 5000);
ok('3d. opened: the old final invoice card says ⛔ Not sent and "6 weeks ago"', /⛔ Not sent/.test(v3d || '') && /6 weeks ago/.test(v3d || '') && /test crm/.test(v3d || ''), v3d);
await shotSection(O, 'sentback_after_older_open.png');
await O.ev(() => document.querySelector('[data-apx-sb-older]').click());

/* 4. archive one + undo */
await O.ev(() => document.querySelector('[data-apx-sb-arch1="R1"]').click());
const gone = await H.waitFor(O, () => !document.querySelector('[data-apx-sb="R1"]') && document.querySelector('[data-apx-sb-toast]') ? document.querySelector('[data-apx-sb-toast]').innerText : null, null, 8000);
for (let i = 0; i < 40 && !(item('R1') || {}).archived; i++) await sleep(250);
const tk = await O.ev(() => (JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').find(t => t.id === 'DENYR1') || {}).done);
ok('4a. 🗄 archive: the card leaves at once, a toast "Archived — it will not be sent" with ↩ Undo; in the cloud: archived by Office Demo (who + when), still on the list; its To-Do ticked; nothing sent',
  /Archived/.test(gone || '') && /Undo/.test(gone || '') && item('R1').archived && item('R1').archived.by === 'Office Demo' && item('R1').status === 'rejected' && tk === true && MAILS.length === 0, { gone, a: item('R1').archived, tk });
await O.page().screenshot({ path: path.join(SHOTS, 'sentback_archived_toast.png') }).catch(() => {});
await O.ev(() => document.querySelector('[data-apx-sb-undo]').click());
for (let i = 0; i < 40 && (item('R1') || {}).archived; i++) await sleep(250);
const back = await H.waitFor(O, () => document.querySelector('[data-apx-sb-arch1="R1"]') ? true : null, null, 8000);
const tk2 = await O.ev(() => (JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').find(t => t.id === 'DENYR1') || {}).done);
ok('4b. ↩ Undo: the card is back, not archived in the cloud (history kept), its To-Do open again', back && !item('R1').archived && (item('R1').archivedHistory || []).length === 1 && tk2 === false, { back, h: item('R1').archivedHistory, tk2 });

/* 5. archived list + restore */
await O.ev(() => document.querySelector('[data-apx-sb-arch1="R1"]').click());
for (let i = 0; i < 40 && !(item('R1') || {}).archived; i++) await sleep(250);
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} });
const lk = await H.waitFor(O, () => { const b = document.querySelector('[data-apx-sb-archlist]'); return b ? b.textContent : null; }, null, 8000);
ok('5a. "🗄 Archived (1)" link', lk === '🗄 Archived (1)', lk);
await O.ev(() => document.querySelector('[data-apx-sb-archlist]').click());
const al = await H.waitFor(O, () => { const c = document.querySelector('[data-apx-sb-a="R1"]'); return c && c.querySelector('[data-apx-sb-restore]') ? c.innerText : null; }, null, 8000);
ok('5b. the archived list shows it: ⛔ Not sent, "Archived by Office Demo", ↩ Restore', /Not sent/.test(al || '') && /Archived by Office Demo/.test(al || '') && /Restore/.test(al || ''), al);
await shotSection(O, 'sentback_archived_list.png');
await O.ev(() => document.querySelector('[data-apx-sb-restore="R1"]').click());
for (let i = 0; i < 40 && (item('R1') || {}).archived; i++) await sleep(250);
const rb = await H.waitFor(O, () => document.querySelector('[data-apx-sb-arch1="R1"]') && !document.querySelector('[data-apx-sb-archlist]') ? true : null, null, 8000);
ok('5c. ↩ Restore: back in Sent back, not archived in the cloud, the Archived link gone', rb && !item('R1').archived, { rb, a: item('R1').archived });

/* 6. archive all older */
await O.ev(() => document.querySelector('[data-apx-sb-allold]').click());
const cf = await H.waitFor(O, () => { const c = document.querySelector('[data-apx-sb-conf]'); return c ? c.innerText : null; }, null, 5000);
ok('6a. 🗄 Archive all older asks in the page (no pop-up): "Archive 3 older items? They will not be sent."', /Archive 3 older items\? They will not be sent/.test(cf || '') && !O.dialogs.length, cf);
await O.page().screenshot({ path: path.join(SHOTS, 'sentback_confirm_older.png') }).catch(() => {});
await O.ev(() => document.querySelector('[data-apx-sb-allno]').click());
const cn = await O.ev(() => !document.querySelector('[data-apx-sb-conf]'));
ok('6b. Cancel: the confirm row closes, nothing archived', cn && ['R2', 'R3', 'R4'].every(i => !item(i).archived), cn);
await O.ev(() => document.querySelector('[data-apx-sb-allold]').click());
await H.waitFor(O, () => document.querySelector('[data-apx-sb-allgo]') ? true : null, null, 5000);
await O.ev(() => document.querySelector('[data-apx-sb-allgo]').click());
for (let i = 0; i < 40 && !['R2', 'R3', 'R4'].every(x => (item(x) || {}).archived); i++) await sleep(250);
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} });
const v6 = await H.waitFor(O, () => { const b = document.querySelector('[data-apx-sb-archlist]'); return b && !document.querySelector('[data-apx-sb-older]') ? { lk: b.textContent, r1: !!document.querySelector('[data-apx-sb="R1"]') } : null; }, null, 10000);
ok('6c. Yes: the 3 older ones archived in the cloud (one call), the Older group gone, "🗄 Archived (3)", the recent one untouched',
  ['R2', 'R3', 'R4'].every(i => item(i).archived && item(i).status === 'rejected') && !item('R1').archived && v6 && v6.lk === '🗄 Archived (3)' && v6.r1 && CALLS.filter(c => c.op === 'archive' && Array.isArray(c.ids) && c.ids.length === 3).length === 1, { v6, calls: CALLS.map(c => c.op + ':' + (c.ids || []).join(',')) });
await shotSection(O, 'sentback_after_archive_all.png');

/* 7. the Open / Later bar */
const b7 = await O.ev(async () => {
  const L = window._gcLeadSrc2; if (!L) return { none: true };
  const w = ms => new Promise(r => setTimeout(r, ms));
  L.bar(); await w(200); const onAppr = !!document.getElementById('gc-ls2-bar');
  window._setView('leads'); await w(800); L.bar(); await w(200);   /* patch QUIETPAGES: the Leads page only */
  const el = document.getElementById('gc-ls2-bar'), txt = el ? el.innerText : '';
  if (el) el.querySelector('[data-a="open"]').click(); await w(400);
  const panel = !!document.getElementById('gc-ls2-panel'); const p = document.getElementById('gc-ls2-panel'); if (p) p.remove();
  window._setView('approvals'); await w(800); L.bar(); await w(200);
  return { onAppr, other: !!el, txt, panel, back: !!document.getElementById('gc-ls2-bar'), counts: L.counts() };
});
ok('7a. the "Open / Later" bar is not drawn over ✅ Approvals; on another page it shows and Open still opens its panel', !b7.none && !b7.onAppr && b7.other && /Open/.test(b7.txt) && /Later/.test(b7.txt) && b7.panel && !b7.back, b7);
ok('8a. no pop-ups, no page errors; nothing went to anyone', !O.dialogs.length && !errsOf(O).length && MAILS.length === 0 && SMS.length === 0, { d: O.dialogs, e: errsOf(O).slice(0, 5), m: MAILS.length });
await O.close();
const n = R.filter(Boolean).length; console.log('SENTBACK ' + n + '/' + R.length + ' in ' + Math.round((Date.now() - T0) / 1000) + ' s · shots: ' + SHOTS); process.exit(n === R.length ? 0 : 1);
