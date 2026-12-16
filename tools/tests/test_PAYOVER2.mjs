// test_PAYOVER2.mjs [build-dir] — patch PAYOVER, part 2 (owner 12/11, Q&A bills #1530 / #1531 "214 Lakeview rd Somerville tn 38068":
// "those jobs are for ceilings somerville and that job won't even pop up like it's not in there"; "⚠ Pay check: No COI … for <contact>").
// MADE-UP data only; nothing leaves the computer.
//   F. server: the one job matcher (_lib/jobmatch.js) lists a job whose NAME carries the invoice's city (completed too) ahead of the job the
//      bill was guessed onto, never as certain; two such jobs → both, neither certain; _lib/subinv.js best guess likes the same job.
//   P. the CRM (office): ✅ Approvals "❓ Pick the job" — every job (completed marked, after the active ones), a search ("ceil",
//      "Somerville"), nothing picked by itself; the 🧾 card — the best guess and "Or another job" have it too; the pay check reads the sub
//      COMPANY's COI: coi flag / uploaded COI with no date → not blocked; expired → blocked; none → blocked; the company named, never the contact.
//   Z. no page errors, no alert / confirm / prompt; a screenshot of the approval card.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const HARN = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';   /* harness_PS.mjs no longer exists; harness_N has the same API */
const SHOT = process.env.GC_SHOT2 || (process.env.TMPDIR || '/tmp') + '/payover/approval-card.png';   // screenshots: the temp folder
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const clone = v => JSON.parse(JSON.stringify(v));
const JM = require(FN + '/_lib/jobmatch.js'), SI = require(FN + '/_lib/subinv.js');

const PROJECTS = [
  { id: 'PJc', name: 'Demo Cordova Hall', client: 'Demo School', pm: 'Demo PM', address: 'Cordova, TN', status: 'active', autoPO: 'T724' },     // a city only (the guess)
  { id: 'PJs', name: 'Somerville ceilings', client: 'Demo Owner', pm: 'Demo PM', address: 'Somerville, TN', status: 'completed', autoPO: 'T610' },
  { id: 'PJk', name: 'Demo Kitchen', client: 'Pat Demo', pm: 'Demo PM', address: '12 Demo St, Memphis, TN 38117', status: 'active', autoPO: 'T601' },
  { id: 'PJa', name: 'Aaron Demo Bath', client: 'Aaron Demo', pm: 'Demo PM', address: '9 Elm Demo Dr, Bartlett, TN 38133', status: 'active', autoPO: 'T602' },
  { id: 'PJz', name: 'Zulu Demo Deck', client: 'Zed Demo', pm: 'Demo PM', address: '7 Oak Demo Ln, Arlington, TN 38002', status: 'completed', autoPO: 'T500' }];
const ADDR = '214 Lakeview rd Somerville tn 38068';
const BILL = { id: 'INV-1530', type: 'sub', subId: 'SUBqa01', sub: 'Q&A Construction LLC', pid: 'PJc', po: 'T724', autoLinked: true, source: 'quickbooks', qbKey: 'QB:bill:1530',
  desc: 'QuickBooks bill #1530 — ' + ADDR, address: ADDR, amt: 100, status: 'received', recvDate: '2026-12-09', payDate: '2026-12-18' };

console.log('F. server');
{
  const r = JM.check(clone(BILL), 'PJc', clone(PROJECTS), {});
  const c = r.match.cands;
  ok(r.state === 'conflict' && r.unset && c[0] && c[0].pid === 'PJs' && /city Somerville is in the job name \(completed job\)/.test(c[0].why) && !r.match.certain,
    'F1 bill #1530 ("' + ADDR + '") on Demo Cordova Hall: "❓ Pick the job", Somerville ceilings (completed) is the first likely job — not certain', c.map(x => [x.pid, x.score, x.why]));
  ok(c.findIndex(x => x.pid === 'PJs') < c.findIndex(x => x.pid === 'PJc'), 'F2 Somerville ceilings ahead of the guessed job (Demo Cordova Hall)', c.map(x => x.pid));
  const two = clone(PROJECTS).concat([{ id: 'PJs2', name: 'Somerville Demo Church', address: 'Somerville, TN', status: 'active' }]);
  const r2 = JM.match(clone(BILL), two, {});
  const sc = r2.cands.filter(x => /Somerville/.test(x.why));
  ok(!r2.certain && !r2.pid && sc.length === 2 && sc.some(x => x.pid === 'PJs') && sc.some(x => x.pid === 'PJs2'), 'F3 two jobs named Somerville …: both offered, neither picked', r2.cands.map(x => [x.pid, x.score]));
  const many = clone(PROJECTS).concat([1, 2, 3].map(i => ({ id: 'PJm' + i, name: 'Job ' + i, address: (10 + i) + ' Demo Rd, Somerville, TN 38068', status: 'active' })));
  const r3 = JM.match({ desc: 'Bill 9', address: '500 Other Demo Rd, Somerville, TN 38068' }, many, {});
  ok(!r3.cands.some(x => /city Somerville/.test(x.why)), 'F4 a city 4+ jobs share means nothing: no city guesses', r3.cands.map(x => [x.pid, x.why]));
  const g = SI.guessJobs({ projects: clone(PROJECTS) }, ADDR, 'QuickBooks bill #1530 ' + ADDR);
  ok(g[0] && g[0].pid === 'PJs' && g[0].guess && /\(completed\)/.test(g[0].name) && g[0].conf < 50 && !g.some(x => x.pid === 'PJc'), 'F5 the 🧾 best guess (server): Somerville ceilings (completed), a suggestion (< 50 %)', g);
}

console.log('P. the CRM (office)');
const H = await import(pathToFileURL(HARN).href);
H.resetCloud();
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = acct('u-wesley'), OFFICE = acct('u-office'), PMM = acct('u-pm');
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true },
  { id: 'u3', name: 'Demo PM', email: PMM, role: 'Project Manager', active: true }]);
H.cset('projects', PROJECTS.map(p => Object.assign({ created: '2026-11-20', createdAt: '2026-11-20T12:00:00.000Z' }, p)));
/* the live shape: the record's name is the CONTACT person, the company in company; coi / w9 flags set by the upload, no expiry date read */
const QA = { id: 'SUBqa01', name: 'Jose Demo', company: 'Q&A Construction LLC', contact: 'Jose Demo', isSub: true, coi: true, w9: true, coiFileName: 'coi.pdf', coiUploadedAt: '2026-11-02T10:00:00Z' };
const EXP = { id: 'SUBex01', name: 'Expired Demo LLC', company: 'Expired Demo LLC', isSub: true, coi: true, insExp: '2025-06-30', w9: true };
const NONE = { id: 'SUBno01', name: 'Nora Demo', company: 'No COI Demo LLC', isSub: true, w9: true };
H.cset('subs', [QA, EXP, NONE]);
const INVS = [BILL, Object.assign({}, BILL, { id: 'INV-ex', subId: 'SUBex01', sub: 'Expired Demo LLC', qbKey: 'QB:bill:9001', pid: 'PJk' }), Object.assign({}, BILL, { id: 'INV-no', subId: 'SUBno01', sub: 'No COI Demo LLC', qbKey: 'QB:bill:9002', pid: 'PJk' })];
H.cset('invs', INVS); H.cset('expenses', []); H.cset('gc_automation_pause', { paused: false });
const MAIL = [{ id: 'MM-000000000000bb01', kind: 'sub_invoice', at: '2026-12-10T15:00:00.000Z', from: 'qa.demo@gmail.com', fromName: 'Jose Demo', subject: 'Bill 1531', via: 'invoices@', text: '',
  files: [{ name: 'invoice.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'bb01'.padEnd(64, '0') + '.pdf' }], si: { payee: 'sub', route: 'match', why: 'no job matched', read: { vendor: 'Q&A Construction LLC', total: 100, invoiceNumber: '1531', jobAddress: ADDR }, sub: { id: 'SUBqa01', name: 'Q&A Construction LLC', conf: 100 }, top: [], payDate: '2026-12-18', payRule: 'rule' } }];
H.cset('gc_mail_money', MAIL); H.cset('gc_mail_money_done', {});
H.onFn('bid-inbox', ({ query }) => query.moneymail ? { ok: true, list: clone(MAIL), done: {} } : { ok: true, items: [], list: [] });
const A = await H.computer('office', { build: BUILD, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
ok(await H.signIn(A, OFFICE, 30000), 'P0 the office signed in');
await H.waitFor(A, () => !!(window._crm && window._gcJobMatchUI && window._gcSubPayCheck && window._gcSubInv && window._gcPayOver && (window._crm.projects || []).length >= 5 && (window._crm.invoices || []).length >= 3 && (window._crm.subs || []).length >= 3), null, 150000);
await H.sleep(2000);
await A.ev(inv => { const q = inv.map(i => ({ invId: i.id, id: i.id, status: 'pending_pm', pid: i.pid, sub: i.sub, subId: i.subId, amt: i.amt, desc: i.desc, src: 'sub' })); localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); }, INVS);

/* the pay check */
const pc = await A.ev(() => ['INV-1530', 'INV-ex', 'INV-no'].map(id => { const r = window._gcSubPayCheck(id); return { coi: r.coi, p: r.problems, w: r.warnings }; }));
ok(!pc[0].p.some(x => /COI/.test(x)) && pc[0].coi === 'on file' && pc[0].w.some(x => /COI on file for Q&A Construction LLC/.test(x)) && !JSON.stringify(pc[0]).includes('Jose'),
  'P1 Q&A (coi on file, uploaded, no expiry date read): NOT blocked for COI; named as the company, never the contact person', pc[0]);
ok(pc[1].coi === 'expired' && pc[1].p.some(x => /COI for Expired Demo LLC expired on 2025-06-30/.test(x)), 'P2 an expired COI still blocks', pc[1]);
ok(pc[2].coi === 'missing' && pc[2].p.some(x => /No COI \(insurance certificate\) on file for No COI Demo LLC\./.test(x)) && !JSON.stringify(pc[2]).includes('Nora'), 'P3 no COI at all blocks — "No COI … for No COI Demo LLC" (the company)', pc[2]);

/* ✅ Approvals: "❓ Pick the job" */
await A.ev(() => { const a = JSON.parse(localStorage.getItem('gc_sub_approvals'))[0]; const c = window._gcJobMatchUI.card(a); const d = document.createElement('div'); d.id = 'gcpo2-card';
  d.style.cssText = 'position:fixed;left:24px;top:24px;width:560px;z-index:2147483600;background:#111;color:#f3f4f6;border-radius:12px;padding:14px;font:13px Arial,sans-serif';
  d.innerHTML = '<div data-sub="INV-1530"><div style="display:flex;justify-content:space-between;font-weight:800"><span>🔧 Sub invoice — Q&amp;A Construction LLC · QuickBooks bill #1530 — 214 Lakeview rd Somerville tn 38068</span>' + c.badge + '</div>' + c.body + '</div>';
  document.body.appendChild(d); });
const jp = () => A.ev(() => { const d = document.getElementById('gcpo2-card'), sel = d.querySelector('select[data-jm-sel]');
  return { text: d.innerText.replace(/\s+/g, ' '), val: sel ? sel.value : null, find: !!d.querySelector('input[data-jm-find]'), opts: sel ? [...sel.options].map(o => [o.value, o.text, o.hidden, o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '']) : [] }; });
let j = await jp();
const iS = j.opts.findIndex(o => o[0] === 'PJs'), firstDoneRest = j.opts.findIndex(o => o[3] === 'Completed jobs'), lastOpenRest = j.opts.map(o => o[3]).lastIndexOf('Other open jobs');
ok(/❓ Pick the job/.test(j.text) && j.val === '' && j.find, 'P4 the approval card: "❓ Pick the job", nothing picked by itself, a job search', { val: j.val, find: j.find });
ok(iS === 1 && /Somerville ceilings.*\(completed\)/.test(j.opts[1][1]) && /city Somerville/.test(j.opts[1][1]), 'P5 Somerville ceilings (completed) is the first job offered, with why', j.opts.slice(0, 3));
ok(j.opts.some(o => o[0] === 'PJz' && /\(completed\)/.test(o[1]) && o[3] === 'Completed jobs') && lastOpenRest < firstDoneRest && j.opts.some(o => o[0] === 'PJa' && o[3] === 'Other open jobs'), 'P6 every other job is listed — the active ones first, then "Completed jobs" marked (completed)', j.opts.map(o => [o[0], o[3]]));
for (const [q, n] of [['ceil', 'P7'], ['Somerville', 'P8']]) {
  await A.ev(q => { const d = document.getElementById('gcpo2-card'), s = d.querySelector('select[data-jm-sel]'); s.value = ''; const i = d.querySelector('input[data-jm-find]'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, q);
  j = await jp();
  const vis = j.opts.filter(o => o[0] && !o[2]).map(o => o[0]);
  ok(j.val === 'PJs' && vis.includes('PJs') && !vis.includes('PJk') && !vis.includes('PJc'), n + ' typing "' + q + '" finds Somerville ceilings (picked in the list; Use this job still needed)', { val: j.val, vis });
}
await A.ev(() => { const i = document.querySelector('#gcpo2-card input[data-jm-find]'); i.value = 'Somerville ceil'; i.dispatchEvent(new Event('input', { bubbles: true })); });
const shot = await A.page().$('#gcpo2-card');
if (shot) { try { fs.mkdirSync(path.dirname(SHOT), { recursive: true }); await shot.screenshot({ path: SHOT }); } catch (e) { console.log('  (screenshot: ' + e.message + ')'); } }
await A.ev(() => document.getElementById('gcpo2-card').remove());

/* the 🧾 card */
await A.ev(() => window._gcMoneyMail && window._gcMoneyMail.pull());
await H.waitFor(A, () => window._gcSubInv.state().list.some(x => x.id === 'MM-000000000000bb01'), null, 30000);
await A.ev(id => window._gcSubInv.open(id), 'MM-000000000000bb01');
const mc = await A.ev(() => { const o = document.querySelector('.gc-si-ov'); if (!o) return null; const s = o.querySelector('[data-si="job"]');
  return { radios: [...o.querySelectorAll('input[name="gcsi-j"]')].map(r => [r.value, r.checked, r.closest('label').innerText.replace(/\s+/g, ' ')]), opts: [...s.options].map(x => [x.value, x.text]), find: !!o.querySelector('input[data-jm-find="si"]') }; });
ok(mc && mc.radios[0] && mc.radios[0][0] === 'PJs' && !mc.radios[0][1] && /Best guess: Somerville ceilings \(completed\)/.test(mc.radios[0][2]) && !mc.radios.some(r => r[0] === 'PJc'),
  'P9 the 🧾 card: "Best guess: Somerville ceilings (completed)" first, not ticked; Demo Cordova Hall not guessed', mc && mc.radios);
const oi = id => mc.opts.findIndex(o => o[0] === id);
ok(mc && mc.find && oi('PJs') > 0 && /\(completed\)/.test(mc.opts[oi('PJs')][1]) && oi('PJa') < oi('PJs') && oi('PJk') < oi('PJz'), 'P10 "Or another job" has every job, completed marked and after the active ones, and a search', mc && mc.opts);
await A.ev(() => { const i = document.querySelector('.gc-si-ov input[data-jm-find="si"]'); i.value = 'ceil'; i.dispatchEvent(new Event('input', { bubbles: true })); });
const mv = await A.ev(() => { const s = document.querySelector('.gc-si-ov [data-si="job"]'); return [s.value, [...s.options].filter(o => o.value && !o.hidden).map(o => o.value)]; });
ok(mv[0] === 'PJs' && mv[1].length === 1, 'P11 typing "ceil" on the 🧾 card finds Somerville ceilings', mv);
await A.ev(() => { const o = document.querySelector('.gc-si-ov'); if (o) o.remove(); });

console.log('Z. clean');
ok(!A.errs.length, 'Z1 no page errors', A.errs.slice(0, 3));
ok(!A.dialogs.length, 'Z2 no alert / confirm / prompt', A.dialogs.slice(0, 3));
ok(fs.existsSync(SHOT), 'Z3 the approval card screenshot: ' + SHOT);
console.log((fail ? 'FAILED ' : '') + 'PAYOVER2 ' + pass + '/' + (pass + fail));
await A.close(); process.exit(fail ? 1 : 0);
