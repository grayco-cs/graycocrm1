// test_DLFIX.mjs <build-dir> [shot-dir] — patch DLFIX (owner 12/16: "this portal bids better be working, I keep getting errors from people trying to
// download" · "on portal if they can't download plans and they get an error make that error say to message the project manager and estimator for
// the plans or any questions"). The BUILT bid site (subportal/) in desktop Chromium, an iPhone-sized and an Android-sized phone, on the REAL
// subportal.js over qaa_world's in-memory Supabase. Made-up people, jobs and files only; nothing leaves this computer.
//   1. a file-url call that fails once (a cold function / dropped signal) is retried quietly — the file still downloads, no error shown
//   2. a file-url that keeps failing (502): tried twice, then ONE box: "We couldn't download this file. Please message Gus Estimator (estimator)
//      for the plans or any questions." (while a job is bid the PM is never shown to subs — owner 12/9), 💬 Message them + ↻ Try again;
//      old code: a red toast with the server's words and nothing to do
//   3. 💬 Message them → the job's message box, prefilled "I couldn't download <file> — can you send the plans?", To: the names; nothing is sent
//      until the sub presses Send; then it is a normal job message (no e-mail, no text)
//   4. ↻ Try again asks for a fresh link again
//   5. a job with nobody set → "Please message GrayCo"
//   6. the failure is logged to the bid-site error digest (gc_bidsite_errdigest) with kind 'download'
//   7. several addendum files: saved one after another, no pop-up windows opened after a timer (old code: blocked pop-ups on iOS / Chrome)
//   8. no page errors, no sideways scroll on the phones; screenshots of the box (desktop + phone 2x)
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(200); } return null; };
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (/api\.resend\.com|api\.twilio\.com/.test(u)) { MAIL.push(u); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '{}' }; } return f0(url, init); };
const F = W.fns(BUILD);
/* forced failures: file-url for a ref with "flaky1" fails once, "broken" always (502, like a function that timed out) */
const FU = []; let flakyN = 0;
{ const h0 = F.sp.handler; F.sp.handler = async ev => { let b = {}; try { b = JSON.parse(ev.body || '{}'); } catch (e) {}
  if (b.action === 'file-url') { FU.push(b.fileRef); if (/broken/.test(b.fileRef) || (/flaky1/.test(b.fileRef) && flakyN++ === 0)) return { statusCode: 502, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Bad gateway' }) }; }
  return h0(ev); }; }

/* ── made-up GrayCo people (roles decide) ── */
const OWN = 'owner@grayco-cs.com', GUS = 'gus.est@grayco-cs.com', PAT = 'pat.pm@grayco-cs.com';
W.H.resetCloud(); W.H.cset('projects', []); W.H.cset('leads', []); W.H.cset('gc_job_messages', []); W.H.cset('gc_office_tasks', []);
W.H.cset('users', [{ id: 'U_w', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }, { id: 'U_est', name: 'Gus Estimator', email: GUS, role: 'Estimator', active: true },
  { id: 'U_pm', name: 'Pat Planner', email: PAT, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: GUS, name: 'Gus Estimator', role: 'staff', active: true }, { email: PAT, name: 'Pat Planner', role: 'pm', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true }, { user_id: 'st_own', email: OWN });
putRow('users', 'st_gus', { id: 'st_gus', email: GUS, name: 'Gus Estimator', role: 'admin', approved: true }, { user_id: 'st_gus', email: GUS });
putRow('users', 'st_pat', { id: 'st_pat', email: PAT, name: 'Pat Planner', role: 'admin', approved: true }, { user_id: 'st_pat', email: PAT });
const SUBE = 'sam@sampledrywall.test';
putRow('users', 'u_sam', { id: 'u_sam', role: 'sub', approved: true, email: SUBE, name: 'Sam Sample', company: 'Sample Drywall LLC', trades: ['Drywall'], profileDone: true, serviceArea: 'Memphis', authUserId: 'auth-sam', emailVerifiedAt: now }, { user_id: 'u_sam', email: SUBE });
putRow('subdocs', 'u_sam', { items: [{ id: 'd1', type: 'w9', fileRef: 'u/u_sam/w9.pdf' }, { id: 'd2', type: 'insurance_general', expirationDate: DAY(200), fileRef: 'u/u_sam/gl.pdf' }, { id: 'd3', type: 'insurance_workers_comp', expirationDate: DAY(150), fileRef: 'u/u_sam/wc.pdf' }] }, { user_id: 'u_sam' });
ACC[SUBE] = { pw: 'Sub-Pass-123', id: 'auth-sam' };
['flaky1', 'ok'].forEach(k => STORE.set('subportal-files/staff/dl/' + k + '.pdf', W.PDF(k, 3000)));   /* 'broken' is gone from the store too: the link the page holds is dead */
const plansOf = (tag) => ({ items: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/dl/' + tag + '.pdf', category: 'Plans' }] });
const JOB = (id, title, extra) => putRow('jobs', id, Object.assign({ id, title, address: '1 Demo Rd', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), tradesSought: 'Drywall', postedAt: now, createdAt: now,
  plans: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', category: 'Plans' }] }, extra), { job_id: id });
JOB('J_FLAKY', 'Sample Clinic Remodel', { estimatorId: 'st_gus', pmId: 'st_pat', pmName: 'Pat Planner', pmEmail: PAT, contacts: { estName: 'Gus Estimator', estEmail: GUS, pmName: 'Pat Planner', pmEmail: PAT } }); putRow('plans', 'J_FLAKY', plansOf('flaky1'), { job_id: 'J_FLAKY' });
JOB('J_BROKEN', 'Sample Daycare Addition', { estimatorId: 'st_gus', pmId: 'st_pat', pmName: 'Pat Planner', pmEmail: PAT, contacts: { estName: 'Gus Estimator', estEmail: GUS, pmName: 'Pat Planner', pmEmail: PAT } }); putRow('plans', 'J_BROKEN', plansOf('broken'), { job_id: 'J_BROKEN' });
JOB('J_NOBODY', 'Sample Warehouse Fit-out', { projectType: 'residential' });   /* residential: no Senior Estimator default (patch BIDEST) */ putRow('plans', 'J_NOBODY', plansOf('broken'), { job_id: 'J_NOBODY' });
JOB('J_DRIVE', 'Sample Library Reroof', { estimatorId: 'st_gus', plansLinks: [{ id: 'pl1', url: 'https://drive.google.com/file/d/1DemoPrivateSetCCCCC/view', label: 'Full plan set (Drive)', vis: 'subs' }] }); putRow('plans', 'J_DRIVE', { items: [] }, { job_id: 'J_DRIVE' });
TOK['tk-sam'] = SUBE;

let chromium = null;
try { ({ chromium } = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'))); } catch (e) { try { ({ chromium } = require('playwright')); } catch (e2) { chromium = null; } }
if (!chromium) { console.log('no playwright'); process.exit(1); }
const browser = await chromium.launch();
const errs = [];
const UA_IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const UA_AN = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
const PROFILES = [['desktop', 'desktop', {}], ['iPhone', 'phone', { userAgent: UA_IP, deviceScaleFactor: 2 }], ['Android', 'phone', { userAgent: UA_AN, viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 }]];
async function openJob(p, title){
  if (await p.$('[data-plan-save="0"], [data-plan-dl="0"]')) await p.goto('https://bids.test/');   /* back to the job list (still signed in) */
  await p.waitForSelector('text=' + title, { timeout: 30000 }); await p.click('text=' + title);
  await p.waitForSelector('[data-plan-save="0"], [data-plan-dl="0"]', { timeout: 20000 });
}
for (const [label, kind, extra] of PROFILES.filter(x => !process.env.DLFIX_ONLY || x[0] === process.env.DLFIX_ONLY)) {   /* DLFIX_ONLY=Android: one screen size, to run them side by side */
  const ctx = await W.bidsCtx(browser, BUILD, F, kind, Object.assign({ acceptDownloads: true }, extra));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(label + ': ' + String(e.message).slice(0, 200))); p.on('dialog', d => { errs.push(label + ': dialog'); d.dismiss().catch(() => {}); });
  await p.goto('https://bids.test/'); await W.bidsLogin(p, SUBE, 'Sub-Pass-123');
  const saveBtn = '[data-plan-save="0"]';
  try {

  /* 1 — a single failure is retried quietly */
  flakyN = 0; FU.length = 0;
  await openJob(p, 'Sample Clinic Remodel');
  const dl1 = p.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await p.click(saveBtn);
  const d1 = await dl1;
  ok(label + ' 1 a file-url that fails once is retried quietly — the plan still downloads', !!d1 && FU.length === 2, { calls: FU.length, dl: !!d1 });
  ok(label + ' 1 …and no error box is shown', !(await p.$('[data-dlfail]')));

  /* 2 — a link that keeps failing: two tries, then the named box */
  FU.length = 0;
  await openJob(p, 'Sample Daycare Addition');
  await p.click(saveBtn);
  const box = await until(() => p.$('[data-dlfail]'));
  const txt = box ? await p.textContent('[data-dlfail-msg]') : '';
  if (!box) throw new Error('no download error box (old code: a toast at most)');
  ok(label + ' 2 a failing download is tried twice, then the box shows', !!box && FU.length === 2, { calls: FU.length });
  ok(label + ' 2 the box names the estimator (the PM is never shown to subs while the job is bid)', txt === "We couldn't download this file. Please message Gus Estimator (estimator) for the plans or any questions.", txt);
  ok(label + ' 2 …with the file name, 💬 Message them and ↻ Try again', /A-101 Floor Plan\.pdf/.test(await p.textContent('[data-dlfail]')) && !!(await p.$('[data-dlfail-msgbtn]')) && !!(await p.$('[data-dlfail-retry]')));
  const wide = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok(label + ' 2 no sideways scroll with the box open', wide);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'dlfix_box_' + label + '.png') });

  /* 4 — Try again asks for a fresh link again */
  FU.length = 0;
  await p.click('[data-dlfail-retry]');
  await until(() => FU.length >= 2 && p.$('[data-dlfail]'));
  ok(label + ' 4 ↻ Try again asks the server again (and shows the box again when it still fails)', FU.length >= 1 && !!(await p.$('[data-dlfail]')), { calls: FU.length });

  /* 3 — Message them → the job's thread, prefilled, To: the names; nothing sent until Send */
  const msgsBefore = rowsOf('messages').length, mailBefore = MAIL.length;
  await p.click('[data-dlfail-msgbtn]');
  const draft = await until(async () => { const v = await p.inputValue('[data-msg="draft"]').catch(() => ''); return v ? v : null; }, 8000);
  const to = await p.textContent('[data-dl-msgto]').catch(() => '');
  ok(label + ' 3 💬 Message them opens the job\'s message box with the file name', draft === "I couldn't download A-101 Floor Plan.pdf — can you send the plans?", draft);
  ok(label + ' 3 …addressed to the estimator', /To: Gus Estimator \(estimator\)/.test(to || ''), to);
  ok(label + ' 3 …and nothing was sent by itself', rowsOf('messages').length === msgsBefore && MAIL.length === mailBefore);
  if (SHOTS) { await p.evaluate(() => { const d = document.querySelector('[data-msg="draft"]'); if (d) d.scrollIntoView({ block: 'center' }); }); await sleep(300); await p.screenshot({ path: path.join(SHOTS, 'dlfix_message_' + label + '.png') }); }
  if (label === 'desktop') {
    await p.click('[data-msg="send"]');
    const sent = await until(() => rowsOf('messages').find(r => /couldn't download A-101/.test(JSON.stringify(r.data))), 15000);
    ok(label + ' 3 Send → a normal job message from the sub (no e-mail, no text)', !!sent && MAIL.length === mailBefore, { sent: !!sent, mail: MAIL.length - mailBefore });
  }

  /* 11 — FAILMAIL (owner 12/22: "when something fails for a sub on site have them email the estimator in the project") */
  { const dec = h => decodeURIComponent(String(h || '')); const x = await p.$('[data-dlfail-x]'); if (x) await x.click();
    await openJob(p, 'Sample Daycare Addition'); await p.click(saveBtn); await until(() => p.$('[data-dlfail-mail]'));
    const m1 = dec(await p.getAttribute('[data-dlfail-mail]', 'href')); ok(label + ' 11 a failed download also has ✉️ E-mail the estimator, with the project and the file', /^mailto:gus\.est@grayco-cs\.com\?/.test(m1) && /Sample Daycare Addition/.test(m1) && /A-101 Floor Plan\.pdf/.test(m1) && !/pat\.pm/.test(m1), m1);
    await p.click('[data-dlfail-x]');
    let hit = 0; const calls = []; const fail = async route => { const q = route.request(), d = q.method() === 'POST' ? (q.postData() || '') : ''; if (/"action":"(save|bid-ask|message)/.test(d)) { hit++; calls.push(d.slice(0, 160)); return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Something went wrong on our side.' }) }); } return route.fallback(); };
    await p.route('**/*', fail);
    await p.fill('[data-msg="draft"]', 'Is there an elevator?'); await p.click('[data-msg="send"]'); await until(() => p.$('[data-failmail]'));
    const box = await p.textContent('[data-failmail]').catch(() => ''), m2 = dec(await p.getAttribute('[data-failmail-go]', 'href').catch(() => ''));
    ok(label + ' 11 a message that will not send → the bar names the estimator; ✉️ is filled in', hit > 0 && /Something went wrong/.test(box) && /Gus Estimator \(estimator\)/.test(box) && /^mailto:gus\.est@grayco-cs\.com\?subject=Bid site problem: Sample Daycare Addition/.test(m2) && /Sam Sample/.test(m2), { hit, box, m2 });
    ok(label + ' 11 …the red pop-up does not say it a second time, no sideways scroll', await p.evaluate(() => (document.body.innerText.match(/Something went wrong on our side/g) || []).length === 1 && document.documentElement.scrollWidth <= window.innerWidth + 1));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'failmail_' + label + '.png') });
    await p.click('[data-failmail-x]'); ok(label + ' 11 …✕ closes it', !(await p.$('[data-failmail]')));
    const FB = p.locator('[data-bid-form="1"]'); await FB.locator('[data-bid-amount]').fill('14250'); await FB.locator('[data-bid-scope]').fill('Drywall'); await FB.locator('[data-bid-exclusions]').fill('Paint'); await FB.locator('[data-bid-submit]').click();
    await until(() => p.$('[data-bid-err-mailto]')); const m3 = dec(await p.getAttribute('[data-bid-err-mailto]', 'href').catch(() => ''));
    ok(label + ' 11 a bid that will not go → e-mail it to the estimator, the bids mailbox gets a copy; one message only', /^mailto:gus\.est@grayco-cs\.com\?cc=bids@grayco-cs\.com&subject=Bid: Sample Daycare Addition/.test(m3) && !(await p.$('[data-failmail]')), { m3: m3.slice(0, 60), bar: await p.textContent('[data-failmail-msg]').catch(() => ''), calls });
    await p.unroute('**/*', fail); }

  /* 5 — nobody set → "message GrayCo" */
  await p.evaluate(() => { const x = document.querySelector('[data-dlfail-x]'); if (x) x.click(); });
  await openJob(p, 'Sample Warehouse Fit-out');
  await p.click(saveBtn);
  await until(() => p.$('[data-dlfail]'));
  const t5 = await p.textContent('[data-dlfail-msg]').catch(() => '');
  ok(label + ' 5 no estimator / PM on the job → "Please message GrayCo"', t5 === "We couldn't download this file. Please message GrayCo for the plans or any questions.", t5);
  /* 10 — a Google Drive link nobody made public yet: the not-shared box, never Google's sign-in */
  if (await p.$('[data-dlfail-x]')) await p.click('[data-dlfail-x]');
  await p.goto('https://bids.test/'); await p.waitForSelector('text=Sample Library Reroof', { timeout: 30000 }); await p.click('text=Sample Library Reroof');
  await p.waitForSelector('[data-planlink-a="0"]', { timeout: 20000 });
  await p.click('[data-planlink-a="0"]');
  await until(() => p.$('[data-dlfail-drive]'), 10000);
  const t10 = await p.textContent('[data-dlfail-msg]').catch(() => '');
  ok(label + ' 10 a private Drive link → "This file is a Google Drive link that isn\'t shared yet — message Gus Estimator (estimator) for the plans." + 💬 Message them', t10 === "This file is a Google Drive link that isn't shared yet — message Gus Estimator (estimator) for the plans." && !!(await p.$('[data-dlfail-msgbtn]')), t10);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'dlfix_drive_' + label + '.png') });
  await sleep(300);
  ok(label + ' 8 no pop-up windows were left open', ctx.pages().length === 1, ctx.pages().length);
  } catch (e) { ok(label + ' the steps ran to the end', false, String(e && e.message || e).split('\n')[0]); }
  await ctx.close();
}
/* 9 — the GrayCo portal's box (portal-app.js's own functions in a page; made-up bid job) — desktop + phone 2x */
{
  const APP = fs.readFileSync(path.join(BUILD, 'portal-app.js'), 'utf8');
  const grab = name => { const i = APP.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0, j = APP.indexOf('{', i); for (let k = j; k < APP.length; k++) { if (APP[k] === '{') d++; else if (APP[k] === '}') { d--; if (!d) return APP.slice(i, k + 1); } } return ''; };
  const mL = /Object\.assign\(L\.en, \{ dlFail:[\s\S]*?\}\);/.exec(APP);
  const js = 'var L = { en: { close: "Close" }, es: {} }; var LANG = "en"; function t(k){ return L.en[k] || k; } function safeUrl(){ return true; } var JOB = null, JTAB = "", JSEC = null, JSEC_LAST = null; var DLE = [];\n'
    + 'var BIDS = { jobs: [{ id: "J1", title: "Sample Clinic Remodel", plan: { role: "estimator", name: "Gus Estimator" }, details: { contacts: { pmName: "Pat Planner" } } }] };\n'
    + 'function api(a, b){ DLE.push(a); return Promise.resolve({ ok: true }); } function toast(){} function drawJob(){}\n'
    + 'function bidSheet(j){ var d = document.createElement("div"); d.innerHTML = "<h2>❓ Ask GrayCo</h2><textarea id=bidQ rows=3 style=\'width:100%\'></textarea>"; document.body.appendChild(d); }\n'
    + (mL ? mL[0] : '') + '\n' + ['h', 'dlNames', 'dlWho', 'dlBidJob', 'dlFail', 'dlMessage'].map(grab).join('\n')
    + '\nvar DL_BOX = null; window.__go = function(){ dlFail({ name: "A-101 Floor Plan.pdf", jobId: "J1", retry: function(){ window.__retried = (window.__retried || 0) + 1; }, reason: "test" }); };';
  for (const [label, opts] of [['portal-desktop', { viewport: { width: 1366, height: 860 } }], ['portal-phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA_IP }]]) {
    const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.on('pageerror', e => errs.push(label + ': ' + String(e.message).slice(0, 200)));
    try {
    await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui;margin:16px;background:#f7f5ef}.btn{padding:10px 14px;border-radius:8px;border:1px solid #ccc;background:#fff;font-weight:700}.btn.gold{background:#D4A017;border:0}</style><h1>📋 Jobs to bid</h1><p>Sample Clinic Remodel · Plans</p><script>' + js.replace(/<\/script/g, '<\\/script') + '</script>');
    await p.evaluate(() => window.__go());
    const m = await p.textContent('[data-dlfail-msg]');
    ok(label + ' 9 the GrayCo portal box names the estimator and the PM', m === "We couldn't download this file. Please message Gus Estimator (estimator) and Pat Planner (project manager) for the plans or any questions.", m);
    const logged = await p.evaluate(() => DLE.slice());
    ok(label + ' 9 …and logs it (p-dl-error)', logged.includes('p-dl-error'), logged);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'dlfix_box_' + label + '.png') });
    await p.click('[data-dlfail-msgbtn]'); await sleep(200);
    const q = await p.evaluate(() => ({ v: (document.getElementById('bidQ') || {}).value || '', to: (document.querySelector('[data-dl-msgto]') || {}).textContent || '' }));
    ok(label + ' 9 💬 Message them → the job\'s ❓ Ask GrayCo box, prefilled, To: both names (not sent)', q.v === "I couldn't download A-101 Floor Plan.pdf — can you send the plans?" && /Gus Estimator \(estimator\) and Pat Planner \(project manager\)/.test(q.to) && !logged.includes('p-bid-ask'), q);
    await p.evaluate(() => window.__go()); await p.click('[data-dlfail-retry]');
    ok(label + ' 9 ↻ Try again runs the download again', await p.evaluate(() => window.__retried === 1));
    } catch (e) { ok(label + ' 9 the portal steps ran to the end', false, String(e && e.message || e).split('\n')[0]); }
    await ctx.close();
  }
}
/* 6 — the digest */
const dg = W.H.cloud.get('gc_bidsite_errdigest'); let dv = dg && dg.value; if (typeof dv === 'string') { try { dv = JSON.parse(dv); } catch (e) { dv = null; } }
const g = dv && (dv.groups || []).find(x => x.kind === 'download');
ok('6 the failed downloads are in the bid-site error digest with kind "download"', !!g, dv && (dv.groups || []).map(x => x.kind));
const lg = W.H.cloud.get('gc_bidsite_errlog'); ok('6 …and the log never holds an e-mail', !!lg && !/@/.test(JSON.stringify(lg.value)));
/* 7 — several addendum files are saved, never opened in timed pop-ups (source of the built app: the doc pills) */
let APPSRC = ''; try { APPSRC = fs.readFileSync(path.join(BUILD, 'subportal-app/src/App.jsx'), 'utf8'); } catch (e) {}
ok('7 several addendum files are SAVED one after another (no window.open after a timer — blocked as pop-ups on iOS / Chrome)', /files\.forEach\(f => setTimeout\(\(\) => downloadPlan\(f, true\)/.test(APPSRC) && !/files\.forEach\(f => setTimeout\(\(\) => downloadPlan\(f\), 450/.test(APPSRC));
ok('8 no page errors or dialogs', errs.length === 0, errs);
await browser.close();
const n = R.filter(Boolean).length; console.log('DLFIX ' + n + '/' + R.length);
process.exit(n === R.length ? 0 : 1);
