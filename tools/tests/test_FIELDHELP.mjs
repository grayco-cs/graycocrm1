// test_FIELDHELP.mjs <build-dir> [shot-dir] — patch FIELDHELP: GrayCo Field's red ❓ → "❓ How do I…?" (a bottom sheet) on a phone
// (390x844, touch; the offline harness: made-up people / jobs / leads, nothing leaves this computer):
//   1. nothing on page load: the how-to list is not built and the sheet's style is not there before ❓ is tapped
//   2. ❓ opens the sheet (not the old 🆘 form, no dim layer): the search box, the role's common questions as chips
//   3. typing "receipt", "add lead", "time off" and the typo "scedule" each puts the right answer on top, with its steps + Show me
//   4. every "Show me" of every topic opens something (a sheet, a screen, the job pick list → the job) with no page error, no dialog —
//      for each role: admin, office, estimator, PM
//   5. role filter: each role only gets what it can do (PM: no View as / Send to PM; office: no Update job / Bid portal; estimator:
//      Site visit and New estimate, no Update job …); ≥ 25 topics in all
//   6. no match → "Didn't find it?" → Send this question to the office: a ❓ Question in 🆘 Problem reports (gc_problem_reports),
//      the staff notice to the admins / office only — no text / e-mail function, nothing else written
//   7. the sheet fits 390 px (no sideways scroll); ✕ and Escape close it
//   8. no page errors
// Usage: node tools/tests/test_FIELDHELP.mjs <dir with index.html> [shot-dir]   (GC_HARNESS = the offline harness_N.mjs)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn, writes } = H;
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ADM = byId('u-wesley'), OFF = byId('u-office'), EST = byId('u-sbiffle'), PM = byId('u-pm');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const today = new Date().toISOString().slice(0, 10);
function world(){
  resetCloud();
  cset('users', [
    { id: 'u1', name: 'Wesley Johnson', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Office Demo', email: OFF, role: 'Office', payType: 'hourly', active: true },
    { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', payType: 'commission', active: true },
    { id: 'u4', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'commission', active: true }]);
  cset('projects', [
    { id: 'P1', po: 'PO-1001', autoPO: 'PO-1001', name: 'Sample Kitchen', client: 'Sample Homeowner', address: '100 Demo St', pm: 'Demo PM', status: 'Active', contract: 20000, contractSigned: true, createdAt: ago(9), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-1002', autoPO: 'PO-1002', name: 'Sample Deck', client: 'Other Sample', address: '2 Demo Rd', pm: 'Demo PM', status: 'Active', contractSigned: true, createdAt: ago(5), updatedAt: ago(2) }]);
  cset('leads', [{ id: 'L1', name: 'Sample Lead', client: 'Lead Person', address: '5 Lead Ln', type: 'Roof', stage: 'new', createdAt: ago(1), assignedTo: 'Demo Estimator' }]);
  cset('schedule', [{ id: 'S1', pid: 'P1', title: 'Demo', date: today, assignee: 'Demo PM', updatedAt: ago(1) }]);
  cset('projectDocs', []); cset('estimates', []); cset('invs', []); cset('cos', []); cset('punch', []); cset('timesheets', []);
}
world();
onFn('appr-away', ({ body }) => (body && body.op === 'notify') ? { ok: true, to: body.to, pushed: 0 } : { ok: true, me: {}, away: [], admins: [], push: { ready: false, key: '', devices: 0, on: false, list: [] }, covered: {} });

async function phone(email){
  const A = await computer(email, { build, mobile: true });
  await signIn(A, email, 20000);
  await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh') && !!(window._gcRA && window._gcRA.app()), null, 60000);
  await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh .fh-top #gc-rpb-q'), null, 20000);
  return A;
}
const home = A => A.ev(() => { try { window._gcField.open(); } catch (e) {} });
async function tapQ(A){ await home(A); await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh .fh-top #gc-rpb-q'), null, 10000); await A.page().tap('#gc-rpb-q'); return waitFor(A, () => !!document.getElementById('gc-fhelp'), null, 5000); }
async function ask(A, q){ await A.page().fill('#gc-fhelp .fhh-in', q); return A.ev(() => { const a = [...document.querySelectorAll('#gc-fhelp [data-fh-topic]')].map(e => e.getAttribute('data-fh-topic')); const top = document.querySelector('#gc-fhelp .fhh-a.top'); return { ids: a, top: top ? top.getAttribute('data-fh-topic') : '', steps: top ? top.querySelectorAll('ol li').length : 0, showMe: !!(top && top.querySelector('[data-fh-go]')), none: !!document.querySelector('#gc-fhelp [data-fh-none]') }; }); }

/* "Show me" for one topic: what is on screen before / after (new body layers, the view, the Field home, the sheet's job list) */
async function showMe(A, id){
  await A.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-fh-sheet,.gc-rpb-ov,#_gcJobDash').forEach(o => o.remove()); window._gcCurrentJob = null; document.documentElement.classList.remove('gcu-open', '_gcNavLayer', '_gcNavSheet'); try { window._gcField.open(); } catch (e) {} });   /* back on the Field home, no job page under it */
  await sleep(150);
  await A.ev(() => { const vis0 = e => { try { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getClientRects().length > 0; } catch (x) { return false; } }; window.__fhBase = new Map([...document.body.children].map(e => [e, vis0(e)])); window.__fhView = localStorage.getItem('grayco_view') || ''; window.__fhToasts = []; });
  const e0 = A.errs.length, d0 = A.dialogs.length;
  await A.ev(i => { window._gcFieldHelp.open(); window._gcFieldHelp.show(i); }, id);
  const look = () => A.ev(() => {
    const vis = e => { try { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getClientRects().length > 0; } catch (x) { return false; } };
    const fh = document.getElementById('gc-fhelp'); const jobs = fh ? fh.querySelectorAll('[data-fh-job]').length : 0; const bad = fh ? (fh.querySelector('.fhh-msg.bad') || {}).textContent || '' : '';
    const fresh = [...document.body.children].filter(e => !window.__fhBase.get(e) && e.id !== 'gc-fhelp' && !/toast/i.test((e.id || '') + ' ' + (typeof e.className === 'string' ? e.className : '')) && !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName) && vis(e)).map(e => e.id || (typeof e.className === 'string' ? e.className : '') || e.tagName);
    const v = localStorage.getItem('grayco_view') || '';
    const anyNew = [...document.body.children].filter(e => !window.__fhBase.has(e) && !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName)).map(e => (e.id || e.className) + ':' + (vis(e) ? 'v' : 'h') + ':' + getComputedStyle(e).display + '/' + getComputedStyle(e).visibility + '/' + e.getClientRects().length);
    return { jobs, bad, fresh, anyNew, view: v !== window.__fhView ? v : '', home: !!document.querySelector('#_gcJobPick.gc-fh'), fhOpen: !!fh };
  });
  let r = null; const t0 = Date.now();
  while (Date.now() - t0 < 4000) { r = await look(); if (r.bad || r.jobs || r.fresh.length || r.view || !r.home) break; await sleep(200); }
  let picked = false;
  if (r && r.jobs && !r.bad) {   /* the job list in the sheet → the first job */
    picked = true; await A.ev(() => document.querySelector('#gc-fhelp [data-fh-job]').click());
    const t1 = Date.now(); while (Date.now() - t1 < 4000) { r = await look(); if (r.bad || r.fresh.length || r.view || !r.home) break; await sleep(200); }
  }
  const opened = !!r && !r.bad && (r.fresh.length > 0 || !!r.view || !r.home);
  const res = { id, opened, picked, r, errs: A.errs.slice(e0), dialogs: A.dialogs.slice(d0) };
  await A.ev(() => { try { if (window._gcPhotos && document.getElementById('gcuOv')) window._gcPhotos.close(); } catch (e) {} });   /* GrayCo Photos closed its own way (it hides the rest while open) */
  await sleep(100);
  await A.ev(() => { [...document.body.children].forEach(e => { if (/^(SCRIPT|STYLE|LINK)$/.test(e.tagName)) return; if (!window.__fhBase.has(e)) e.remove(); else if (window.__fhBase.get(e) === false && getComputedStyle(e).display !== 'none') e.style.display = 'none'; }); document.querySelectorAll('.gc-ra-sheet,.gc-fh-sheet,.gc-rpb-ov,#gc-fhelp').forEach(o => o.remove()); window.__gcFhAll = false; try { window._gcField.open(); } catch (e) {} });
  await sleep(150);
  return res;
}
async function allShowMe(A, who){
  const T = await A.ev(() => window._gcFieldHelp.topics());
  const out = [];
  for (const t of T) out.push(await showMe(A, t.id));
  const bad = out.filter(x => !x.opened || x.errs.length || x.dialogs.length);
  ok(T.length >= 15 && !bad.length, who + ': every "Show me" (' + T.length + ' topics) opens its screen / action, no error, no dialog', bad.map(x => ({ id: x.id, r: x.r, errs: x.errs, dialogs: x.dialogs })));
  return T.map(t => t.id);
}

const ROLES = {};
try {
  /* ── the PM ── */
  console.log('1 · PM phone: page load, ❓, search, chips, fit');
  let A = await phone(PM);
  const s0 = await A.ev(() => ({ api: !!window._gcFieldHelp, st: window._gcFieldHelp && window._gcFieldHelp.state(), css: !!document.getElementById('gc-fhelp-css'), sheet: !!document.getElementById('gc-fhelp'), app: window._gcRA.app() }));
  ok(s0.api && s0.st.built === false && s0.st.n === 0 && !s0.css && !s0.sheet, 'page load: nothing built, no style, no sheet before ❓ is tapped', s0);
  ok(s0.app === 'pm', 'the PM is in the PM app', s0.app);
  ok(!!(await tapQ(A)), 'tapping ❓ opens the "How do I…?" sheet');
  const s1 = await A.ev(() => { const fh = document.getElementById('gc-fhelp'), r = fh.getBoundingClientRect(), cs = getComputedStyle(fh);
    return { built: window._gcFieldHelp.state().built, chips: fh.querySelectorAll('.fhh-chip').length, ph: fh.querySelector('.fhh-in').placeholder, title: fh.querySelector('.fhh-hd b').textContent, oldForm: !!document.querySelector('.gc-rpb-ov'),
      bottom: Math.round(r.bottom), top: Math.round(r.top), w: Math.round(r.width), left: Math.round(r.left), pos: cs.position, sw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight,
      overflow: [...fh.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }).length }; });
  ok(s1.built && s1.chips >= 6 && /Ask how to do something/.test(s1.ph) && /How do I/.test(s1.title) && !s1.oldForm, 'the sheet: the search box, ' + s1.chips + ' common-question chips (built on the tap), not the old 🆘 form', s1);
  ok(s1.pos === 'fixed' && s1.bottom === s1.ih && s1.top > 100, 'a bottom sheet (fixed at the bottom; the page shows above it, no dim layer)', s1);
  ok(s1.w <= 390 && s1.left >= 0 && s1.sw <= 390 && s1.overflow === 0, 'it fits 390 px (no sideways scroll, nothing sticks out)', s1);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await A.page().screenshot({ path: path.join(SHOTS, 'fieldhelp_1_sheet_chips.png') }); }
  /* a chip opens its answer */
  const ch = await A.ev(() => { const c = document.querySelector('#gc-fhelp .fhh-chip'); const id = c.getAttribute('data-fh-pick'); c.click(); const top = document.querySelector('#gc-fhelp .fhh-a.top'); return { id, top: top && top.getAttribute('data-fh-topic'), go: !!(top && top.querySelector('[data-fh-go]')) }; });
  ok(ch.top === ch.id && ch.go, 'a chip shows its answer with Show me', ch);
  const Q = { receipt: 'receipt', 'add lead': 'lead', 'time off': 'timeoff', scedule: 'sched', 'how do i get my pto': 'timeoff', 'take pics of the job': 'photo' };
  for (const [q, want] of Object.entries(Q)) {
    const r = await ask(A, q);
    ok(r.top === want && r.steps >= 2 && r.steps <= 5 && r.showMe, '"' + q + '" → ' + want + ' on top (' + r.steps + ' steps + Show me)', r);
    if (q === 'receipt' && SHOTS) await A.page().screenshot({ path: path.join(SHOTS, 'fieldhelp_2_search_receipt.png') });
  }
  const t0 = Date.now(); await A.ev(() => { for (let i = 0; i < 50; i++) window._gcFieldHelp.search('how do i scedule a sub for tommorow'); }); const ms = (Date.now() - t0) / 50;
  ok(ms < 30, 'matching is instant on the phone (' + ms.toFixed(1) + ' ms a search, no network)', ms);
  await A.page().keyboard.press('Escape');
  ok(!(await A.ev(() => !!document.getElementById('gc-fhelp'))), 'Escape closes it');
  await tapQ(A); await A.page().tap('#gc-fhelp [data-fh-close]');
  ok(!(await A.ev(() => !!document.getElementById('gc-fhelp'))), '✕ closes it');

  console.log('2 · no match → send the question to the office (PM)');
  await tapQ(A);
  const nm = await ask(A, 'how do I fly the company drone');
  ok(nm.none && !nm.ids.length, 'no match: "Didn\'t find it?" with Send this question to the office', nm);
  const w0 = writes.length, f0 = A.fn.length;
  await A.ev(() => document.querySelector('#gc-fhelp [data-fh-ask]').click());
  const said = await waitFor(A, () => { const m = document.querySelector('#gc-fhelp [data-fh-askmsg]'); return m && /Sent|Saved/.test(m.textContent) ? m.textContent : ''; }, null, 15000);
  ok(!!said, 'it says it was sent: ' + said);
  await sleep(1500);
  const list = (() => { let v = cget('gc_problem_reports'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; })();
  const rec = list.find(x => x && x.text === 'how do I fly the company drone');
  ok(!!rec && rec.type === 'question' && rec.status === 'open' && rec.by && rec.by.email === PM && /How do I/.test(rec.screen), 'a ❓ Question in 🆘 Problem reports (gc_problem_reports), from the PM, open', rec);
  const wk = [...new Set(writes.slice(w0).map(w => w.key))];
  ok(wk.length && wk.every(k => k === 'gc_problem_reports' || /^gc_problem_detail_/.test(k)), 'nothing else written (only the report and its detail row)', wk);
  const fcalls = A.fn.slice(f0);
  /* the page's own background polls (texts, mail, comms …) run all the time; what carries the question is what counts */
  const QT = 'fly the company drone';
  const carry = fcalls.filter(c => JSON.stringify(c.body || '').includes(QT) || JSON.stringify(c.query || '').includes(QT));
  const notes = fcalls.filter(c => c.name === 'appr-away' && c.body && c.body.op === 'notify');
  ok(!carry.some(c => !(c.name === 'appr-away' && c.body.op === 'notify')) && !fcalls.some(c => c.method === 'POST' && /text|sms|mail|twilio|email|send/i.test(c.name)), 'no text / e-mail sent — the question goes nowhere but the report and the staff notice', fcalls.map(c => c.name + ':' + c.method + ':' + (c.body && c.body.op)));
  const staff = await A.ev(() => (window._crm.users || []).filter(u => u && u.active !== false && (/^admin$/i.test(u.role) || /office/i.test(u.role) || u.payType === 'owner')).map(u => String(u.email).toLowerCase()));
  ok(notes.length >= 1 && notes.every(c => [].concat(c.body.to).every(t => staff.includes(String(t).toLowerCase()) && t !== PM)), 'the staff notice goes to the admins and the office only (' + [].concat(notes[0] && notes[0].body.to).length + ' people, all staff)', { to: notes.map(c => c.body.to), staff });
  await A.ev(() => window._gcFieldHelp.close());

  console.log('3 · PM: every Show me');
  ROLES.pm = await allShowMe(A, 'PM');
  ok(!A.errs.length, 'no page errors (PM)', A.errs);
  await A.close();

  for (const [who, em, key] of [['Admin', ADM, 'admin'], ['Office', OFF, 'office'], ['Estimator', EST, 'est']].filter(x => !process.env.ONLY || process.env.ONLY === x[2])) {
    console.log('4 · ' + who + ' phone');
    const B = await phone(em);
    const app = await B.ev(() => window._gcRA.app());
    ok(app === key, who + ' is in the ' + key + ' app', app);
    ok(!!(await tapQ(B)), who + ': ❓ opens the sheet');
    const r = await ask(B, 'receipt'); ok(r.top === 'receipt', who + ': "receipt" → Snap a receipt', r);
    const r2 = await ask(B, 'time off'); ok(r2.top === 'timeoff', who + ': "time off" → Ask for time off', r2);
    await B.ev(() => window._gcFieldHelp.close());
    ROLES[key] = await allShowMe(B, who);
    ok(!B.errs.length, 'no page errors (' + who + ')', B.errs);
    await B.close();
  }

  console.log('5 · the role filter');
  const has = (k, id) => (ROLES[k] || []).includes(id);
  ok(has('pm', 'update') && has('pm', 'appt') && has('pm', 'work') && has('pm', 'docs') && has('pm', 'newest') && !has('pm', 'viewas') && !has('pm', 'sendpm') && !has('pm', 'match'), 'PM: Update job, appointments, schedule work, job documents, New estimate — no View as / Send to PM / Match invoices', ROLES.pm);
  ok(has('office', 'sendpm') && has('office', 'match') && has('office', 'lead') && !has('office', 'update') && !has('office', 'bidportal') && !has('office', 'newest') && !has('office', 'viewas'), 'Office: Send to PM, Match invoices, New lead — no Update job / Bid portal / New estimate / View as', ROLES.office);
  ok(has('est', 'visit') && has('est', 'newest') && has('est', 'measure') && !has('est', 'update') && !has('est', 'sendpm') && !has('est', 'work') && !has('est', 'docs'), 'Estimator: Site visit, New estimate, Measure — no Update job / Send to PM / Schedule work / Job documents', ROLES.est);
  ok(has('admin', 'viewas') && has('admin', 'update') && has('admin', 'sendpm') && has('admin', 'bidportal'), 'Admin: View as, Update job, Send to PM, Bid portal', ROLES.admin);
  const allIds = [...new Set(Object.values(ROLES).flat())];
  ok(allIds.length >= 25, allIds.length + ' how-to topics across the four roles (≥ 25)', allIds);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('FIELDHELP ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
