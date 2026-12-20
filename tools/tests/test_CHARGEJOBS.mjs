// test_CHARGEJOBS.mjs <repo> [shot-dir] — patch CHARGEJOBS (owner 12/20: charges with no receipt → suggested jobs; the 100% rule = job name,
// address, customer name and PO; PMs post their receipts; a lost receipt can be posted as an expense). Made-up jobs, cards and charges only.
//   A. node: the block = tools/chargejobs.js word for word, once; patch re-run "already patched"; no alert / confirm / prompt, no QuickBooks
//      wording, no model names, no navy colors.
//   B. node (pure): all 4 → filed by itself · 3 of 4 (no PO) → suggestion only · two jobs that fit → not filed · normalizing (St/Street,
//      P.O. #, case) · the PO on the matched receipt counts · suggestions ranked with the right chips (active dates, runner, PO, near).
//   C. browser: an Admin opens 💳 Charges with no receipt → "📋 Charges not on a job (N)", the 100% one auto-filed "✅ 100% match …", the others
//      not; the chips; File to this job (in-page confirm) → filed → Undo → back; "👤 Receipts missing by PM"; no pop-ups; desktop + 390 px
//      screenshots (no sideways scroll). A PM: 🧾 Receipts to post (oldest first, days waiting), the receipt menu has 📝 Lost receipt, the
//      job's P&L warning; 📝 Lost receipt posted (amount typed by the PM) → matched to the charge → off the PM list and off Charges with no
//      receipt, "Matched to lost-receipt expense", counted per PM. A PM never sees the office section.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_CHARGEJOBS.mjs <repo> [shot-dir]
import fs from 'fs'; import os from 'os'; import path from 'path'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || path.join(process.env.TMPDIR || os.tmpdir(), 'gc-shots', 'chargejobs');
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

const HTML = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
const rd = f => { const p = path.join(REPO, 'tools', f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/\n+$/, '') : ''; };
const JS = rd('chargejobs.js'), CMJS = rd('cardmatch.js');
console.log('A. node');
ok(HTML.split('<script id="gc-patch-chargejobs">').length === 2 && !!JS && HTML.indexOf('<script id="gc-patch-chargejobs">\n' + JS + '\n</script><!-- /CHARGEJOBS -->') >= 0, 'the CHARGEJOBS block is on the page once, word for word tools/chargejobs.js');
ok(!!JS && !/\b(alert|confirm|prompt)\s*\(/.test(JS), 'no alert / confirm / prompt');
ok(!!JS && !/quickbooks/i.test(JS) && !/claude|sonnet|opus|haiku|gpt-|gemini/i.test(JS), 'no QuickBooks wording, no model names');
ok(!!JS && !/navy|#0f2440|#1e3a5f|#0a1628|#1e40af|#1e3a8a|#172554|#000080/i.test(JS), 'no navy colors');
ok(!!JS && !/setInterval/.test(JS), 'no new repeating timer');
{
  const py = path.join(REPO, 'tools', 'patch_CHARGEJOBS.py');
  const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'cj-')); fs.copyFileSync(path.join(REPO, 'index.html'), path.join(d, 'index.html'));
  let out = ''; try { out = execFileSync('python3', ['-B', py, path.join(d, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out), 'patch re-run: "already patched"', out);
  fs.rmSync(d, { recursive: true, force: true });
}

/* ── the made-up company ── */
const JOBS = [
  { id: 'PJ1', autoPO: 'C7001', name: 'Sample Office - CDI', client: 'Sample Corp', address: '11 Sample St, Memphis TN 38103', pm: 'Demo PM', status: 'active', startDate: '2026-12-01', contract: 250000, type: 'Commercial', createdAt: '2026-11-20T12:00:00Z' },
  { id: 'PJ2', autoPO: 'R7002', name: 'Sample Deck Job', client: 'Lou Sample', address: '12 Oak Ave, Germantown TN 38138', pm: 'Other Sample', apm: 'Demo PM', status: 'active', startDate: '2026-12-05', contract: 20000, type: 'Residential Reno', createdAt: '2026-11-25T12:00:00Z' },
  { id: 'PJ3', autoPO: 'R7003', name: 'Sample Roof Repair', client: 'Pat Example', address: '40 Pine Rd, Collierville TN 38017', pm: 'Other Sample', status: 'Complete', startDate: '2026-10-01', completedAt: '2026-11-15', contract: 9000, type: 'Residential Reno', createdAt: '2026-09-25T12:00:00Z' },
  { id: 'PJ4', autoPO: 'C7004', name: 'Twin Sample Shop', client: 'Twin Corp', address: '77 Twin St, Memphis TN 38104', pm: 'Other Sample', status: 'active', startDate: '2026-12-01', contract: 50000, type: 'Commercial', createdAt: '2026-11-20T12:00:00Z' },
  { id: 'PJ5', po: 'C-7004', name: 'Twin Sample Shop', client: 'Twin Corp', address: '77 Twin Street, Memphis TN 38104', pm: 'Other Sample', status: 'active', startDate: '2026-12-01', contract: 1000, type: 'Commercial', createdAt: '2026-11-21T12:00:00Z' }
];
const CH = (id, date, vendor, amount, extra) => Object.assign({ id: 'CARD:' + id, date, vendor, payee: vendor, desc: vendor, amt: amount, amount, status: 'paid', method: 'Credit Card', source: 'creditcard', cardId: 'card_1', card: 'Sample Visa ····1234', pid: '' }, extra || {});
const CHARGES = [
  CH('A1', '2026-12-09', 'SAMPLE SUPPLY CO MEMPHIS TN', 210.00, { desc: 'SAMPLE SUPPLY CO — P.O. #c-7001 Sample Office CDI / sample corp / 11 Sample Street' }),
  CH('B1', '2026-12-10', 'SAMPLE SUPPLY CO MEMPHIS TN', 95.50, { desc: 'SAMPLE SUPPLY CO — Sample Office - CDI, Sample Corp, 11 Sample St' }),
  CH('C1', '2026-12-11', 'SAMPLE TILE BARN', 130.00, { desc: 'SAMPLE TILE BARN — PO C7004 Twin Sample Shop Twin Corp 77 Twin St' }),
  CH('D1', '2026-12-12', 'LOWES #01234 GERMANTOWN TN', 61.25, { desc: 'LOWES #01234 GERMANTOWN TN PO R7002' }),
  CH('E1', '2026-12-08', 'SAMPLE FUEL STOP 0042 MEMPHIS TN', 61.10, { pid: 'PJ1' }),
  CH('F1', '2026-12-14', 'SAMPLE LUMBER YARD', 44.00, { pid: 'PJ2' })
];

console.log('B. node: the 100% rule and the suggestions');
{
  const sameBuy = (HTML.match(/<script id="gc-patch-samebuy">([\s\S]*?)<\/script>/) || [])[1] || '';
  const win = { console, setTimeout, setInterval: () => 0, localStorage: { getItem: () => '' }, MutationObserver: function(){ this.observe = () => {}; } };
  win.window = win; win.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener(){}, documentElement: {}, hidden: false, head: { appendChild(){} }, body: { appendChild(){} } };
  const ctx = vm.createContext(win);
  try { if (sameBuy) vm.runInContext(sameBuy, ctx); vm.runInContext(CMJS, ctx); vm.runInContext(JS, ctx); } catch (e) { ok(false, 'the blocks run in node: ' + e.message); }
  const J = win._gcChargeJobs;
  if (!J) ok(false, 'window._gcChargeJobs is there');
  else {
    const c = id => CHARGES.find(x => x.id === 'CARD:' + id);
    const a = J.sure(c('A1'), null, JOBS);
    ok(a.pid === 'PJ1', 'all four (job name, address "11 Sample Street" ↔ "11 Sample St", customer, "P.O. #c-7001" ↔ C7001) → filed by itself to that one job', a);
    const b = J.sure(c('B1'), null, JOBS), bf = J.four(c('B1'), null, JOBS[0]);
    ok(!b.pid && bf.name && bf.address && bf.customer && !bf.po, '3 of 4 (no PO) → NOT filed', { b, bf });
    const bs = J.suggest(c('B1'), null, JOBS, { holder: 'Demo PM', schedule: [] });
    ok(bs[0] && bs[0].pid === 'PJ1', '… it stays a suggestion, PJ1 first', bs.map(x => x.pid));
    const cc = J.sure(c('C1'), null, JOBS);
    ok(!cc.pid && cc.n === 2, 'two jobs that both have all four (C7004 and "C-7004") → NOT filed', cc);
    ok(J.poNorm('P.O. #c-7001') === 'C7001' && J.poNorm('PO: R7002') === 'R7002' && J.norm('11 Sample St.') === J.norm('11 SAMPLE STREET'), 'normalizing: PO prefixes, case, St / Street');
    const rcp = { id: 'R9', vendor: 'Sample Supply Co', po: 'PO C7001', desc: 'Receipt' };
    ok(J.four(c('B1'), rcp, JOBS[0]).po === true && J.sure(c('B1'), rcp, JOBS).pid === 'PJ1', 'the PO on its matched receipt counts (with the other three on the charge → 100%)');
    const ds = J.suggest(c('D1'), null, JOBS, { holder: 'Demo PM', schedule: [] });
    const chip = (x, k) => (x.chips.find(y => y.k === k) || {}).ok;
    const top = ds[0] || { chips: [] };
    ok(top.pid === 'PJ2' && chip(top, 'active') && chip(top, 'runner') && chip(top, 'po') && chip(top, 'near') && !chip(top, 'name'), 'suggestions ranked: the Lowe\'s charge → PJ2 first with ✓ active 12/12, ✓ runner (Demo PM is its APM), ✓ PO R7002, ✓ store in Germantown; ✗ job name', ds.map(x => ({ p: x.pid, s: x.score, c: x.chips.map(y => y.k + (y.ok ? '+' : '-')).join(' ') })));
    const pj3 = ds.find(x => x.pid === 'PJ3');
    ok(!pj3 || !chip(pj3, 'active'), 'a job completed 11/15 is not "active" on 12/12', pj3 && pj3.chips);
    ok(ds.length <= 3 && ds.every((x, i) => !i || ds[i - 1].score >= x.score), 'top 3 at most, best first');
    /* a lost receipt texted in (the text-receipt branch's fields: lostReceipt, source 'text', textedIn, paidWith, cardLast4, memo, postedBy, postedAt, mailId) counts as a receipt */
    const TX = { id: 'EXP-TX-1', pid: 'PJ2', type: 'expense', vendor: 'Sample Lumber Yard', desc: 'No receipt (lost) — boards', amt: 44, amount: 44, date: '2026-12-15', status: 'approved', lostReceipt: true, source: 'text', textedIn: true, paidWith: 'card', cardLast4: '1234', memo: 'boards', postedBy: 'Demo PM', postedAt: '2026-12-15T18:00:00Z', mailId: 'MM-sample-1' };
    win._crm = { projects: JOBS, expenses: CHARGES.concat([TX]) };
    const mv = J.model(true);
    ok(!mv.noReceipt.some(c => c.id === 'CARD:F1') && mv.rOf['CARD:F1'] && mv.rOf['CARD:F1'].id === 'EXP-TX-1', 'a texted lost-receipt expense (lostReceipt / mailId) is matched to the $44.00 charge a day apart → off "no receipt"', mv.noReceipt.map(c => c.id));
    const TX2 = Object.assign({}, TX, { id: 'EXP-TX-2', mailId: '', source: 'text' });
    win._crm = { projects: JOBS, expenses: CHARGES.concat([TX2]) };
    const mv2 = J.model(true);
    ok(mv2.rOf['CARD:F1'] && mv2.rOf['CARD:F1'].id === 'EXP-TX-2', '… and with only the lostReceipt flag (no mailId) too');
    win._crm = undefined;
  }
}

console.log('C. the browser');
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, waitFor } = H;
const ADM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');   /* picked by ROLE */
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
function world(){
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Other Sample', email: 'other@example.com', role: 'Project Manager', active: true }]);
  cset('projects', JOBS.map(j => Object.assign({ contractSigned: true, updatedAt: '2026-12-15T12:00:00Z' }, j)));
  ['subs', 'vendors', 'invs', 'timesheets', 'projectDocs', 'customers', 'dailyLogs', 'estimates', 'punch', 'schedule', 'leads', 'gc_office_tasks'].forEach(k => cset(k, []));
  cset('expenses', CHARGES);
  cset('gc_company_cards', { items: { card_1: { id: 'card_1', type: 'Visa', last4: '1234', nickname: 'Sample Visa', holder: 'Demo PM', company: 'construction', upd: '2026-12-01T12:00:00Z' } } });
  cset('gc_automation_pause', { on: false });
}
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR/i;
const errsOf = A => A.errs.filter(e => !NOISE.test(e));
async function boot(who, email, vp){
  const A = await H.computer(who, { build: REPO, init: [NOWRONG, SEEN], viewport: vp || { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await H.signIn(A, email, 30000);
  await waitFor(A, () => !!(window._setView && window._crm && (window._crm.projects || []).length >= 5 && (window._crm.expenses || []).length >= 6 && window._gcChargeJobs && window._gcCardMatch), null, 120000);
  await sleep(2500);
  await A.ev(() => window._gcChargeJobs.loadCards());
  return A;
}
const shot = async (A, n, sel) => { try { if (sel) await A.ev(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'start' }); }, sel); await sleep(300); await A.page().screenshot({ path: path.join(SHOTS, n), fullPage: false }); } catch (e) { console.log('shot', e.message); } return path.join(SHOTS, n); };
const sec = A => A.ev(() => { const o = document.getElementById('gc-cj-sec'); if (!o) return null; const t = el => el.innerText.replace(/\s+/g, ' ').trim();
  return { head: (o.querySelector('[data-cj-sec="nojob"]') || {}).textContent || '', noJob: [...o.querySelectorAll('[data-cj-charge]')].map(r => ({ id: r.getAttribute('data-cj-charge'), sg: [...r.querySelectorAll('[data-cj-sg]')].map(x => ({ pid: x.getAttribute('data-cj-sg'), ok: [...x.querySelectorAll('[data-cj-chip][data-ok="1"]')].map(c => c.getAttribute('data-cj-chip')) })) })),
    filed: [...o.querySelectorAll('[data-cj-filed]')].map(r => ({ id: r.getAttribute('data-cj-filed'), how: r.getAttribute('data-how'), t: t(r) })), bypm: [...o.querySelectorAll('[data-cj-pm]')].map(t) }; });
const exp = (A, id) => A.ev(i => (window._crm.expenses || []).find(e => e.id === i), id);
try {
  world();
  const A = await boot('admin-desk', ADM);
  await A.ev(() => window._gcChargeJobs.open());
  await waitFor(A, () => { const e = (window._crm.expenses || []).find(x => x.id === 'CARD:A1'); return e && e.pid === 'PJ1' && document.querySelector('#gc-cj-sec [data-cj-filed]'); }, null, 15000);
  await sleep(1500);
  let p = await sec(A);
  const a1 = await exp(A, 'CARD:A1');
  ok(!!a1 && a1.pid === 'PJ1' && a1.jobFiled && a1.jobFiled.how === 'auto' && a1.po === 'C7001' && a1.matchedAt && (a1.jobFiledLog || []).length === 1, 'all four → filed to PJ1 by itself (pid, PO, who / when, log)', a1 && { pid: a1.pid, f: a1.jobFiled, po: a1.po });
  ok(!!p && p.filed.some(f => f.id === 'CARD:A1' && f.how === 'auto' && /✅ 100% match \(job, address, name, PO\)/.test(f.t)), 'shown as "✅ 100% match (job, address, name, PO)" with Undo', p && p.filed);
  const b1 = await exp(A, 'CARD:B1'), c1 = await exp(A, 'CARD:C1');
  ok(!!b1 && !b1.pid && !b1.jobFiled && !!c1 && !c1.pid && !c1.jobFiled, '3 of 4 (no PO) and two jobs that fit → NOT filed', { b: b1 && b1.pid, c: c1 && c1.pid });
  ok(!!p && /📋 Charges not on a job \(3\)/.test(p.head) && p.noJob.length === 3, '"📋 Charges not on a job (3)" heading count', p && { h: p.head, n: p.noJob.map(x => x.id) });
  const d1 = p && p.noJob.find(x => x.id === 'CARD:D1');
  ok(!!d1 && d1.sg[0] && d1.sg[0].pid === 'PJ2' && ['active', 'runner', 'po', 'near'].every(k => d1.sg[0].ok.includes(k)), 'the Lowe\'s charge: PJ2 first, ✓ active, ✓ runner, ✓ PO, ✓ near', d1);
  const b1r = p && p.noJob.find(x => x.id === 'CARD:B1');
  ok(!!b1r && b1r.sg[0] && b1r.sg[0].pid === 'PJ1' && ['name', 'address', 'customer'].every(k => b1r.sg[0].ok.includes(k)) && !b1r.sg[0].ok.includes('po'), 'the no-PO charge: PJ1 suggested with ✓ name, address, customer and ✗ PO', b1r);
  ok(!!p && p.bypm.some(t => /Demo PM/.test(t)), '"👤 Receipts missing by PM" lists the card holder', p && p.bypm);
  const s1 = await shot(A, 'chargejobs_desktop.png', '#gc-cj-sec');
  /* the office files the no-PO one (its own pick, in-page confirm) and undoes it */
  await A.page().click('[data-cj-charge="CARD:B1"] [data-cj="file"][data-pid="PJ1"]');
  await sleep(500);
  const sheet = await A.ev(() => { const s = document.getElementById('gc-cj-confirm'); return s ? s.innerText : ''; });
  const b1mid = await exp(A, 'CARD:B1');
  ok(/File this charge to Sample Office - CDI\?/.test(sheet) && !b1mid.pid, 'File to this job → an in-page confirm sheet first (nothing filed yet)', sheet);
  await A.page().click('#gc-cj-confirm [data-cjc="yes"]');
  await waitFor(A, () => { const e = (window._crm.expenses || []).find(x => x.id === 'CARD:B1'); return e && e.pid === 'PJ1'; }, null, 10000); await sleep(800);
  const b1f = await exp(A, 'CARD:B1'); p = await sec(A);
  ok(b1f.pid === 'PJ1' && b1f.jobFiled.how === 'office' && /Demo Owner/.test(b1f.jobFiled.by) && p.filed.some(f => f.id === 'CARD:B1' && /Filed by Demo Owner/.test(f.t)), 'office File → on PJ1, "Filed by" the office person', b1f.jobFiled);
  await A.page().click('[data-cj-filed="CARD:B1"] [data-cj="undo"]');
  await waitFor(A, () => { const e = (window._crm.expenses || []).find(x => x.id === 'CARD:B1'); return e && !e.pid; }, null, 10000); await sleep(800);
  const b1u = await exp(A, 'CARD:B1'); p = await sec(A);
  ok(!b1u.pid && !b1u.jobFiled && (b1u.jobFiledArchive || []).length === 1 && (b1u.jobFiledLog || []).map(x => x.act).join(',') === 'file,undo' && p.noJob.some(x => x.id === 'CARD:B1'), 'Undo → off the job, back on the list, the filing kept in the archive and the log', { pid: b1u.pid, ar: b1u.jobFiledArchive, log: b1u.jobFiledLog });
  ok(errsOf(A).length === 0 && !A.dialogs.length, 'admin: no page errors, no pop-ups', [errsOf(A).slice(0, 4), A.dialogs]);
  await A.close();

  /* a PM: 🧾 Receipts to post, the receipt menu's 📝 Lost receipt, the job P&L warning, posting a lost receipt */
  world();
  const P = await boot('pm-phone', PM, { width: 390, height: 844 });
  const pmSec = await P.ev(() => ({ open: !!window._gcChargeJobs.open(), sec: !!document.getElementById('gc-cj-sec') }));
  ok(!pmSec.open && !pmSec.sec, 'a PM: the office section does not open (money roles only)', pmSec);
  await P.ev(() => window._gcChargeJobs.openPM()); await sleep(1200);
  const pl = await P.ev(() => [...document.querySelectorAll('#gc-cj-pm [data-cjp-charge]')].map(r => ({ id: r.getAttribute('data-cjp-charge'), t: r.innerText.replace(/\s+/g, ' ') })));
  const ids = pl.map(x => x.id);
  ok(pl.length === 6 && ids[0] === 'CARD:E1' && ids[ids.length - 1] === 'CARD:F1' && pl.every(x => /\d+ days? waiting/.test(x.t)), '🧾 Receipts to post: the 6 charges on the PM\'s card, oldest first, with days waiting', ids);
  ok(/Add receipt/.test(pl[0] && pl[0].t) && /Lost receipt/.test(pl[0].t) && /Which job was it for\?/.test((pl.find(x => x.id === 'CARD:D1') || {}).t), 'a charge on a job → 🧾 Add receipt / 📝 Lost receipt; a charge with no job → "Which job was it for?" with suggestions', pl.map(x => x.t.slice(0, 120)));
  const wide = async Q => Q.ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#gc-cj-pm,#gc-cm-ov,#gc-cj-lost')].every(o => o.scrollWidth <= innerWidth + 1));
  const s2 = await shot(P, 'chargejobs_pm_receipts_390.png');
  ok(await wide(P), 'the PM list at 390 px: no sideways scroll [' + s2 + ']');
  /* tap "🧾 Add receipt" → the receipt menu on that job, with 📝 Lost receipt */
  await P.page().click('[data-cjp-charge="CARD:E1"] [data-cjp="add"]'); await sleep(800);
  const menu = await P.ev(() => { const o = document.getElementById('gc-pf-ov'); return o ? { pid: o.getAttribute('data-gc-rcmenu'), t: o.innerText.replace(/\s+/g, ' '), lost: !!o.querySelector('[data-cj-lost]') } : null; });
  ok(!!menu && menu.pid === 'PJ1' && /Take photo/.test(menu.t) && /Choose photo/.test(menu.t) && /Choose file/.test(menu.t) && menu.lost && /Lost receipt — post the expense/.test(menu.t), 'tap → the receipt menu on the right job (Take photo / Choose photo / Choose file … + 📝 Lost receipt)', menu);
  await P.page().click('#gc-pf-ov [data-cj-lost]'); await sleep(600);
  const form = await P.ev(() => { const o = document.getElementById('gc-cj-lost'); return o ? { amt: o.querySelector('#cj-l-amt').value, job: o.querySelector('#cj-l-job').value, paid: [...o.querySelectorAll('#cj-l-paid option')].map(x => x.textContent) } : null; });
  ok(!!form && form.amt === '' && form.job === 'PJ1' && form.paid.some(t => /Sample Visa ····1234/.test(t)) && form.paid.some(t => /Cash/.test(t)) && form.paid.some(t => /bank/i.test(t)), '📝 Lost receipt form: amount left empty, the job filled, paid with card / bank / cash / own', form);
  await P.page().fill('#cj-l-amt', '61.10'); await P.page().fill('#cj-l-date', '2026-12-08'); await P.page().fill('#cj-l-vendor', 'Sample Fuel Stop'); await P.page().fill('#cj-l-what', 'Fuel for the job truck');
  await P.page().selectOption('#cj-l-paid', 'card:card_1');
  const s3 = await shot(P, 'chargejobs_lost_receipt_390.png');
  ok(await wide(P), 'the lost-receipt form at 390 px: no sideways scroll [' + s3 + ']');
  await P.page().click('#gc-cj-lost [data-cjl="save"]');
  await waitFor(P, () => (window._crm.expenses || []).some(e => e.lostReceipt === true), null, 10000); await sleep(1200);
  const lr = await P.ev(() => (window._crm.expenses || []).find(e => e.lostReceipt === true));
  ok(!!lr && lr.amt === 61.1 && lr.pid === 'PJ1' && /^No receipt \(lost\) — Fuel for the job truck/.test(lr.desc) && lr.paidWith === 'card' && lr.cardId === 'card_1' && lr.source === 'field' && /Demo PM/.test(lr.by) && /Demo PM/.test(lr.postedBy) && !!lr.postedAt, 'posted: a job expense marked "No receipt (lost)", lostReceipt, paid with the card', lr);
  const mm = await P.ev(() => { const m = window._gcCardMatch.match(window._crm.expenses, window._crm.expenses); const x = m.matched.find(y => y.charge.id === 'CARD:E1'); return { r: x && x.receipt && x.receipt.lostReceipt, noR: m.noReceipt.map(c => c.id) }; });
  ok(mm.r === true && !mm.noR.includes('CARD:E1'), 'card matching treats it like a receipt: the $61.10 charge is matched to the lost-receipt expense, off Charges with no receipt', mm);
  await P.ev(() => { const o = document.getElementById('gc-cj-lost'); if (o) o.remove(); window._gcChargeJobs.openPM(); }); await sleep(800);
  const pl2 = await P.ev(() => [...document.querySelectorAll('#gc-cj-pm [data-cjp-charge]')].map(r => r.getAttribute('data-cjp-charge')));
  ok(pl2.length === 5 && !pl2.includes('CARD:E1'), '… and off the PM\'s Receipts to post', pl2);
  /* the job's 📊 Job P&L and a My-day / home host */
  const plw = await P.ev(() => { document.getElementById('gc-cj-pm').remove(); const m = document.querySelector('main') || document.body; const d = document.createElement('div'); d.id = 'cj-test-pl'; d.innerHTML = '<b>📊 Job P&L</b> · Contract $1.00'; m.appendChild(d); const h = document.createElement('div'); h.setAttribute('data-cj-host', '1'); h.id = 'cj-test-host'; m.appendChild(h); window._gcCurrentJob = { id: 'PJ2' }; window._gcChargeJobs.paint(); return { pl: (d.querySelector('[data-cj-pl]') || {}).textContent || '', card: (h.querySelector('[data-cj-pmcard]') || {}).textContent || '' }; });
  ok(/⚠ 1 charge with no receipt/.test(plw.pl) && /🧾 Receipts to post \(5\)/.test(plw.card), 'the job\'s P&L says "⚠ 1 charge with no receipt"; the home / My day card says "🧾 Receipts to post (5)"', plw);
  ok(errsOf(P).length === 0 && !P.dialogs.length, 'PM: no page errors, no pop-ups', [errsOf(P).slice(0, 4), P.dialogs]);
  const after = await P.ev(() => window._crm.expenses);
  console.log('    (PM world charges: ' + after.filter(e => /^CARD:/.test(e.id)).map(e => e.id + '→' + (e.pid || '-') + (e.postedHow ? ' [' + e.postedHow + ']' : '')).join(', ') + ')');
  await P.close();
  cset('expenses', after);   /* the office sees what the PM posted (the cloud copy) */

  /* the office on a phone after the lost receipt: matched label, per-PM counts, 390 px */
  const Q = await boot('admin-phone', ADM, { width: 390, height: 844 });
  await Q.ev(() => window._gcChargeJobs.open());
  await waitFor(Q, () => !!document.querySelector('#gc-cj-sec [data-cj-filed]'), null, 15000); await sleep(1500);
  const q = await Q.ev(() => ({ lostm: !!document.querySelector('#gc-cm-ov [data-cm-matched="CARD:E1"] [data-cj-lostm]'), noR: [...document.querySelectorAll('#gc-cm-ov [data-cm-charge]')].map(r => r.getAttribute('data-cm-charge')), pm: [...document.querySelectorAll('[data-cj-pm]')].map(r => [...r.cells].map(c => c.textContent)) }));
  ok(q.lostm && !q.noR.includes('CARD:E1'), 'the office: the charge says "Matched to lost-receipt expense", not on Charges with no receipt', q);
  const dpm = q.pm.find(r => r[0] === 'Demo PM');
  ok(!!dpm && dpm[1] === '5' && dpm[3] === '1', '"👤 Receipts missing by PM": Demo PM · 5 with no receipt · 1 lost receipt', q.pm);
  const s4 = await shot(Q, 'chargejobs_office_390.png', '#gc-cj-sec');
  ok(await wide(Q), 'the office list at 390 px: no sideways scroll [' + s4 + ']');
  console.log('    screenshots: ' + [s1, s2, s3, s4].join(' · '));
  await Q.close();
} catch (e) { ok(false, 'the walk stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }

console.log('\nCHARGEJOBS ' + pass + ' pass, ' + fail + ' fail · screenshots: ' + SHOTS);
process.exit(fail ? 1 : 0);
