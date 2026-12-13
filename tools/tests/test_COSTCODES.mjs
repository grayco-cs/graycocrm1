// test_COSTCODES.mjs <build-dir> [shot-dir] — patch COSTCODES: cost codes on jobs, budget vs committed vs actual, early warning.
// Offline harness, made-up people / jobs / money only (example.test accounts); nothing leaves this computer.
//   A. node: the page carries tools/costcodes_core.js + tools/costcodes_tail.js word for word; the seeded list (codes + names, no prices);
//      the math (budget = estimate line COST + approved CO cost budget, committed = awarded subs + material POs, actual = spend, open
//      commitment, remaining, % used); amber at the threshold, amber when % spent runs ahead of % complete, red over budget; nothing
//      without a code disappears (Unassigned); a QuickBooks class that starts with a code counts as that code; the CSV; no navy, no
//      model names, no alert / confirm / prompt in the new code; the patch says "already patched" on a second run.
//   B. an owner (admin) on the desk: 🧰 Job tools → 💲 Cost codes with a red badge; Budget vs actual; Assign a code to a cost and a cost
//      budget to an approved change order → saved on the job (ccMap / ccCoCost), nothing else rewritten; ⬇ CSV downloads; 💎 → Jobs over
//      budget lists both flagged jobs; 🏷 Code list: add a code, change the threshold, 💾 Save → gc_cost_codes in the cloud.
//   C. a PM on the phone: his own job only (the other PM's job is not in his list and will not open); no Save on the code list.
//   D. a superintendent: no 💲 button, the screens refuse. No page errors from this patch, no browser dialogs.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_cc.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = H.sleep;
const shot = async (A, name) => { if (SHOTS) await A.ev(() => document.querySelectorAll('.gccc-toast').forEach(x => x.remove())).catch(() => {}); if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }).catch(() => {}); };
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const CORE_SRC = fs.readFileSync(path.join(BUILD, 'tools/costcodes_core.js'), 'utf8'), TAIL_SRC = fs.readFileSync(path.join(BUILD, 'tools/costcodes_tail.js'), 'utf8');
const C = require(path.join(BUILD, 'tools/costcodes_core.js'));
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* ── the made-up world ── */
const P1 = { id: 'P1', name: 'Demo Clinic Build-out', client: 'Sample Clinic LLC', address: '10 Demo Way', type: 'Commercial', status: 'active', pm: 'Demo PM', pct: 30, contract: 60000, updatedAt: ago(2),
  subs: [{ id: 'PSB1', subId: 'SUB1', name: 'Sample Drywall Co', trade: 'Drywall', bidAmt: '18000', status: 'Awarded' }, { id: 'PSB2', subId: 'SUB2', name: 'Sample Paint Co', trade: 'Paint', bidAmt: '', status: 'Awarded' }],
  ccMap: { 'est:E1:L1': '09 29 00', 'est:E1:L2': '09 91 00', 'est:E1:L3': '09 22 16', 'sub:PSB1': '09 29 00' } };
const P2 = { id: 'P2', name: 'Demo Office Refresh', client: 'Sample Office Inc', address: '20 Demo Ave', type: 'Commercial', status: 'active', pm: 'Other PM', pct: 80, contract: 9000, updatedAt: ago(2) };
const P3 = { id: 'P3', name: 'Demo Bid Only', client: 'Sample Prospect', status: 'bidding', pm: 'Demo PM', updatedAt: ago(2) };
const ESTS = [
  { id: 'E1', pid: 'P1', name: 'Clinic estimate', status: 'won', winning: true, lines: [
    { id: 'L1', desc: 'Hang + finish 5/8 board', cat: 'Drywall', cost: 2, qty: 10000, type: 'sub' },
    { id: 'L2', desc: 'Paint walls 2 coats', cat: 'Paint', cost: 0.5, qty: 12000, type: 'sub' },
    { id: 'L3', desc: 'Metal stud partitions', cat: 'Framing', cost: 6, qty: 1000, type: 'material' },
    { id: 'L4', desc: 'Final clean', cat: 'General', cost: 800, qty: 1, type: 'labor' }] },
  { id: 'E2', pid: 'P2', name: 'Office estimate', status: 'signed', lines: [{ id: 'M1', desc: 'Carpet tile', cat: 'Flooring', cost: 5000, qty: 1 }] }];
const COS = [{ id: 'CO1', pid: 'P1', desc: 'Add soffit at lobby', amt: 3200, status: 'approved', date: ago(5).slice(0, 10) }, { id: 'CO2', pid: 'P1', desc: 'Pending idea', amt: 999, status: 'pending' }];
const EXPS = [
  { id: 'X1', pid: 'P1', vendor: 'Sample Drywall Co', subId: 'SUB1', amt: 9000, date: ago(10).slice(0, 10), desc: 'Pay app 1', category: 'Subcontractor', status: 'approved' },
  { id: 'X2', pid: 'P1', vendor: 'Demo Supply', amt: 5800, date: ago(8).slice(0, 10), desc: 'studs + track', category: 'Materials', status: 'approved', qbClass: '09 22 16 Non-Structural Metal Framing' },
  { id: 'X3', pid: 'P1', vendor: 'Demo Hardware', amt: 120, date: ago(3).slice(0, 10), desc: 'misc fasteners', category: 'Materials', status: 'approved' },
  { id: 'X4', pid: 'P1', vendor: 'Demo Lumber', amt: 400, date: ago(2).slice(0, 10), desc: 'pending receipt', category: 'Materials', status: 'pending' },
  { id: 'X5', pid: 'P2', vendor: 'Demo Floors', amt: 6200, date: ago(4).slice(0, 10), desc: 'carpet tile', category: 'Materials', status: 'approved', costCode: '09 68 00' },
  { id: 'PO1', pid: 'P1', type: 'mpo', vendor: 'Demo Paint Supply', amt: 1500, desc: 'paint order', date: ago(6).slice(0, 10) }];

/* ════ A. node ════ */
{
  const between = (a, b) => { const i = T.indexOf(a); if (i < 0) return null; const j = T.indexOf(b, i + a.length); return T.slice(i + a.length, j); };
  ok('A1 the page carries the two files word for word', between('<script id="gc-patch-costcodes-core">\n', '\n</script>') === CORE_SRC.replace(/\n+$/, '') && between('<script id="gc-patch-costcodes">\n', '\n</script>') === TAIL_SRC.replace(/\n+$/, ''));
  ok('A2 the page key classes: gc_cost_codes is admin-written', /'gc_bid_fit_profile', 'gc_cost_codes'\]/.test(T));
  const sd = C.seedDoc();
  ok('A3 seeded list: CSI-style codes + names only, no prices', sd.codes.length > 60 && sd.codes.every(c => /^\d{2} \d{2} \d{2}$/.test(c.code) && c.name && Object.keys(c).join() === 'code,name') && sd.warnPct === 90 && sd.aheadPts === 10);
  ok('A4 code formats', C.fmtCode('092900') === '09 29 00' && C.fmtCode('09-29-00 Gypsum') === '09 29 00' && C.fmtCode('Materials') === '' && C.fmtCode('9 29') === '');
  const data = { estimates: ESTS, changeOrders: COS, expenses: EXPS, isSpend: e => e.type !== 'mpo' && e.status !== 'pending' };
  let r = C.report(P1, data, sd);
  const by = k => r.codes.find(b => b.code === k) || {};
  ok('A5 budget = estimate line cost (qty × unit cost); a CO with no cost budget is not guessed', by('09 29 00').budget === 20000 && by('09 91 00').budget === 6000 && by('09 22 16').budget === 6000 && by('').budget === 800 && r.notes.some(n => /change order.*no cost budget/.test(n)), r.codes.map(b => [b.code, b.budget]));
  ok('A6 committed: awarded sub with an amount + the material PO; a sub with no amount is asked for, not invented', by('09 29 00').committed === 18000 && r.total.committed === 19500 && r.notes.some(n => /no contract amount/.test(n)));
  ok('A7 actual: the sub bill follows its sub contract code; QuickBooks class → code; the pending receipt is not a cost', by('09 29 00').actual === 9000 && by('09 22 16').actual === 5800 && by('').actual === 120 && r.total.actual === 14920);
  ok('A8 open commitment = committed − billed; remaining = budget − actual − open', by('09 29 00').open === 9000 && by('09 29 00').remaining === 2000 && by('09 29 00').pctUsed === 90);
  ok('A9 flags: 09 29 00 amber at 90 %, 09 22 16 amber (96.7 % used), the unassigned bucket never flagged', by('09 29 00').flag === 'amber' && by('09 22 16').flag === 'amber' && by('').flag === '' && r.flag === 'amber');
  const r2 = C.report(Object.assign({}, P1, { pct: 10 }), data, Object.assign({}, sd, { warnPct: 120 }));
  ok('A10 spent ahead of complete: 45 % spent at 10 % complete → amber even under the threshold', (r2.codes.find(b => b.code === '09 29 00') || {}).flag === 'amber' && /complete/.test((r2.codes.find(b => b.code === '09 29 00') || {}).why));
  const rP2 = C.report(P2, data, sd);
  ok('A11 over budget → red; a cost on a code with no budget → red', rP2.flag === 'red' && rP2.codes.find(b => b.code === '09 68 00').why === 'cost with no budget' && rP2.codes.find(b => b.code === '').budget === 5000);
  const r3 = C.report(Object.assign({}, P1, { ccCoCost: { CO1: 2500 }, ccMap: Object.assign({}, P1.ccMap, { 'co:CO1': '09 22 16', 'exp:X3': '09 22 16' }) }), data, sd);
  ok('A12 an approved CO cost budget typed on the job adds to its code; the pending CO never does', r3.codes.find(b => b.code === '09 22 16').budget === 8500 && r3.codes.find(b => b.code === '09 22 16').actual === 5920 && !r3.notes.some(n => /change order/.test(n)));
  const noCodes = C.report({ id: 'P1', name: 'x', subs: P1.subs }, data, sd);
  ok('A13 existing data with no codes: everything in Unassigned (only the QuickBooks-coded bill finds its code), totals intact', noCodes.codes.length === 2 && noCodes.codes[1].code === '' && noCodes.codes[1].actual === 9120 && noCodes.total.actual === 14920 && noCodes.total.budget === 32800, noCodes.codes.map(b => [b.code, b.budget, b.actual]));
  const csv = C.csvJob(r);
  ok('A14 CSV: summary + detail, Unassigned row, formula-safe', /^Job,Demo Clinic Build-out/.test(csv) && /\r\nUnassigned,Unassigned,800\.00/.test(csv) && /09 29 00,Gypsum Board,20000\.00,18000\.00,9000\.00,9000\.00,2000\.00,90/.test(csv) && /Detail,Cost code,Kind/.test(csv) && C.csvList([rP2]).split('\r\n').length === 2);
  ok('A15 suggestions from the trade (only when a person presses ✨)', C.suggest('Drywall hang', sd) === '09 29 00' && C.suggest('Carpet tile', sd) === '09 68 00' && C.suggest('zzz', sd) === '');
  const both = CORE_SRC + TAIL_SRC;
  ok('A16 no navy, no model names, no alert / confirm / prompt, no setInterval in the new code', !/#0f2440|#1e3a5f|#0a1628|#241968|navy/i.test(both) && !/claude|gpt-|sonnet|opus|haiku/i.test(both) && !/\b(alert|confirm|prompt)\s*\(/.test(both.replace(/W\._gcToast|toast\(/g, '')) && !/setInterval/.test(both) && !/_gcSpendDedupe\(|data\.dedupe/.test(both));
  let again = ''; try { again = execFileSync('python3', [path.join(BUILD, 'tools/patch_COSTCODES.py'), path.join(BUILD, 'index.html')]).toString(); } catch (e) { again = String(e); }
  ok('A17 the patch is idempotent', /already patched/.test(again), again);
  const sql = fs.readFileSync(path.join(BUILD, 'docs/costcodes.sql'), 'utf8');
  ok('A18 docs/costcodes.sql: idempotent guard, adminwrite, OK check lines', /position\('''gc_cost_codes''' in d\) = 0/.test(sql) && /'adminwrite' then 'OK'/.test(sql) && !/drop table|delete from|truncate/i.test(sql));
}

/* ════ the browsers ════ */
const OW = 'owner-a@example.test', PM = 'pm-c@example.test', SU = 'super-e@example.test';
H.ACCOUNTS[OW] = { id: 'u-owna', name: 'Owner Alpha', role: 'admin' };
H.ACCOUNTS[PM] = { id: 'u-pmc', name: 'Demo PM', role: 'staff' };
H.ACCOUNTS[SU] = { id: 'u-supe', name: 'Demo Super', role: 'staff' };
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Owner Alpha', email: OW, role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true },
    { id: 'u4', name: 'Other PM', email: 'pm-o@example.test', role: 'Project Manager', active: true },
    { id: 'u5', name: 'Demo Super', email: SU, role: 'Superintendent', payType: 'hourly', active: true }]);
  H.cset('projects', [P1, P2, P3]);
  H.cset('estimates', ESTS); H.cset('cos', COS); H.cset('changeOrders', COS); H.cset('expenses', EXPS);
  ['invoices', 'invs', 'projectDocs', 'punch', 'timesheets', 'schedule', 'leads', 'subs'].forEach(k => H.cset(k, []));
}
const INIT = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build: BUILD, mobile: !!mobile, dsf: 2, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, init: INIT }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._gcCostCodes && window._crm && (window._crm.projects || []).length >= 3 && (window._crm.expenses || []).length >= 5 && ((window._gcEstimatesState || []).length >= 2 || (window._crm.estimates || []).length >= 2) && (window._crm.changeOrders || []).length >= 2 && window._gcMeNow && window._gcMeNow.name), null, 90000);
  await sleep(3000);
  return c;
}
const mine = errs => errs.filter(e => /costcode|gccc|_gcCostCodes/i.test(e));
try {
  /* ════ B. the owner on the desk ════ */
  world();
  const A = await computer(OW, 'owner');
  ok('B1 the owner sees everything', await A.ev(() => { const s = window._gcCostCodes.state(); return s.allowed && s.all && s.admin; }), await A.ev(() => window._gcCostCodes.state()));
  await A.ev(() => window._navToJob('P1'));
  const btn = await H.waitFor(A, () => { const b = document.querySelector('.gc-a8-bar [data-mkt2="costcodes"] button'); return b ? { t: b.textContent, f: b.getAttribute('data-ccflag') } : null; }, null, 30000);
  ok('B2 🧰 Job tools → 💲 Cost codes with the amber badge', btn && /Cost codes/.test(btn.t) && btn.f === 'amber', btn);
  await A.ev(() => document.querySelector('.gc-a8-bar [data-mkt2="costcodes"] button').click());
  await H.waitFor(A, () => !!document.querySelector('#gccc-job .gccc-sumtable tbody tr'), null, 10000); await sleep(600);
  const sum = await A.ev(() => ({ rows: [...document.querySelectorAll('#gccc-job .gccc-sumtable tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ')), txt: document.querySelector('#gccc-job').innerText }));
  ok('B3 Budget vs actual by code, Unassigned row, totals, the same Spent as the job', sum.rows.some(r => /^09 29 00 Gypsum Board \$20,000\.00 \$18,000\.00/.test(r)) && sum.rows.some(r => /^Unassigned/.test(r)) && sum.rows.some(r => /^Total \$32,800\.00/.test(r)) && /same \$14,920\.00 as the job's Spent/.test(sum.txt), sum.rows);
  await shot(A, 'desktop-1-job-budget-vs-actual');
  await A.ev(() => document.querySelector('[data-cctab="asg"]').click()); await sleep(400);
  const asg = await A.ev(() => ({ sels: document.querySelectorAll('#gccc-job select[data-cckey]').length, co: !!document.querySelector('#gccc-job input[data-ccco="CO1"]'), qb: /from QuickBooks/.test(document.querySelector('#gccc-job').innerText), via: /from its sub contract/.test(document.querySelector('#gccc-job').innerText) }));
  ok('B4 Assign: estimate lines, the approved CO, sub contracts / POs and costs each have a code picker; where a code came from is shown', asg.sels >= 4 + 1 + 3 + 3 && asg.co && asg.qb && asg.via, asg);
  await shot(A, 'desktop-2-job-assign');
  const before = H.cget('projects').find(p => p.id === 'P1');
  await A.page().selectOption('#gccc-job select[data-cckey="exp:X3"]', '09 22 16');
  await A.page().selectOption('#gccc-job select[data-cckey="co:CO1"]', '09 22 16');
  await A.page().fill('#gccc-job input[data-ccco="CO1"]', '2500'); await A.page().press('#gccc-job input[data-ccco="CO1"]', 'Tab');
  const saved = await H.waitFor(A, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && p.ccMap && p.ccMap['exp:X3'] === '09 22 16' && p.ccMap['co:CO1'] === '09 22 16' && p.ccCoCost && p.ccCoCost.CO1 === 2500 ? true : null; }, null, 8000);
  if (!saved) console.log('  (local after picks)', JSON.stringify(await A.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return { m: p.ccMap, c: p.ccCoCost, aut: !!(window._gcAut && window._gcAut.saveProject) }; })));
  let cloudP1 = {};
  for (let i = 0; i < 100; i++) { cloudP1 = H.cget('projects').find(p => p.id === 'P1') || {}; if (cloudP1.ccMap && cloudP1.ccMap['exp:X3'] && cloudP1.ccCoCost) break; await sleep(300); }
  const core4 = l => JSON.stringify((l || []).map(x => [x.id, x.pid, x.amt, x.status, x.costCode || '', Object.keys(x).filter(k => /^cc/.test(k)).join()]));   /* the CRM's own automations may stamp other fields (_docFiled …) */
  ok('B5 picks saved on the job (ccMap, ccCoCost) and reach the cloud; the job\'s other fields untouched; expenses / COs not rewritten', saved && cloudP1.ccMap && cloudP1.ccMap['exp:X3'] === '09 22 16' && cloudP1.ccCoCost && cloudP1.ccCoCost.CO1 === 2500
    && cloudP1.contract === before.contract && JSON.stringify(cloudP1.subs) === JSON.stringify(before.subs) && core4(H.cget('expenses')) === core4(EXPS) && core4(H.cget('cos')) === core4(COS), { saved, ccMap: cloudP1.ccMap, ccCoCost: cloudP1.ccCoCost });
  const rep1 = await A.ev(() => { const r = window._gcCostCodes.report('P1'); const b = r.codes.find(x => x.code === '09 22 16'); return { budget: b.budget, actual: b.actual, un: r.codes.find(x => !x.code).actual }; });
  ok('B6 the report follows: 09 22 16 budget 8,500 (incl. the CO), actual 5,920; Unassigned emptied of that cost', rep1.budget === 8500 && rep1.actual === 5920 && rep1.un === 0, rep1);
  const [dl] = await Promise.all([A.page().waitForEvent('download', { timeout: 8000 }).catch(() => null), A.ev(() => document.querySelector('#gccc-job [data-cccsv="job"]').click())]);
  let csvTxt = ''; if (dl) { const p = await dl.path().catch(() => null); if (p) csvTxt = fs.readFileSync(p, 'utf8'); }
  ok('B7 ⬇ CSV downloads the job report', dl && /cost-codes-Demo-Clinic-Build-out\.csv/.test(dl.suggestedFilename()) && /09 22 16,Non-Structural Metal Framing,8500\.00/.test(csvTxt), dl && dl.suggestedFilename());
  /* 💎 → Jobs over budget */
  const hub = await A.ev(() => { try { document.dispatchEvent(new CustomEvent('gc-hub-open', { detail: { panel: (function(){ var p = document.createElement('div'); p.className = 'gc-hub-panel'; p.id = 'gccc-test-panel'; document.body.appendChild(p); return p; })() } })); } catch (e) {} return !!document.querySelector('#gccc-test-panel [data-gccc-hub="list"]'); });
  ok('B8 💎 menu carries "Jobs over budget" and the code list', hub);
  await A.ev(() => { document.querySelector('#gccc-test-panel [data-gccc-hub="list"]').click(); document.getElementById('gccc-test-panel').remove(); });
  await H.waitFor(A, () => !!document.querySelector('#gccc-list'), null, 5000); await sleep(500);
  const lst = await A.ev(() => document.querySelector('#gccc-list').innerText);
  ok('B9 company-wide list: both flagged jobs (P2 red first), the bid-only job not counted', /Demo Office Refresh/.test(lst) && /Demo Clinic Build-out/.test(lst) && lst.indexOf('Demo Office Refresh') < lst.indexOf('Demo Clinic Build-out') && !/Demo Bid Only/.test(lst) && /2 flagged/.test(lst), lst.slice(0, 600));
  await shot(A, 'desktop-3-jobs-over-budget');
  /* 🏷 the code list */
  await A.ev(() => document.querySelector('#gccc-list [data-cccodes]').click());
  await H.waitFor(A, () => !!document.querySelector('#gccc-codes [data-ccnewc]'), null, 6000); await sleep(800);
  await A.page().fill('#gccc-codes [data-ccnewc]', '099100'); await A.page().fill('#gccc-codes [data-ccnewn]', 'Painting');
  await A.ev(() => document.querySelector('#gccc-codes [data-ccadd]').click()); await sleep(200);
  const dup = await A.ev(() => document.querySelector('#gccc-codes .gccc-note').innerText);
  await A.page().fill('#gccc-codes [data-ccnewc]', '09 97 00'); await A.page().fill('#gccc-codes [data-ccnewn]', 'Special Wall Surfacing');
  await A.ev(() => document.querySelector('#gccc-codes [data-ccadd]').click()); await sleep(200);
  await A.page().fill('#gccc-codes [data-ccwarn]', '85'); await A.page().press('#gccc-codes [data-ccwarn]', 'Tab'); await sleep(200);
  await A.ev(() => document.querySelector('#gccc-codes [data-ccarc="13 00 00"]').click()); await sleep(200);
  await shot(A, 'desktop-4-code-list');
  await A.ev(() => document.querySelector('#gccc-codes [data-ccsave]').click());
  const doc = await (async () => { for (let i = 0; i < 40; i++) { const d = H.cget('gc_cost_codes'); if (d) return d; await sleep(200); } return null; })();
  ok('B10 a duplicate code is refused in the page', /already on the list/.test(dup), dup);
  ok('B11 💾 Save → gc_cost_codes: the new code, the 85 % threshold, the archived code kept (never deleted)', doc && doc.codes.some(c => c.code === '09 97 00' && c.name === 'Special Wall Surfacing') && doc.warnPct === 85 && doc.codes.some(c => c.code === '13 00 00' && c.archived === true) && doc.codes.length === C.SEED.length + 1, doc && { n: doc.codes.length, w: doc.warnPct });
  ok('B12 owner: no page errors from this patch, no browser dialogs', mine(A.errs).length === 0 && A.dialogs.length === 0, { e: mine(A.errs), d: A.dialogs });
  await A.close();

  /* ════ C. the PM on the phone ════ */
  const P = await computer(PM, 'pm', true);
  const st = await P.ev(() => window._gcCostCodes.state());
  ok('C1 the PM is allowed, not company-wide, not an admin; he reads the saved list (85 %)', st.allowed && !st.all && !st.admin, st);
  await P.ev(() => window._gcCostCodes.load(true)); await sleep(500);
  ok('C2 …the saved list reaches him', await P.ev(() => window._gcCostCodes.doc().warnPct === 85 && window._gcCostCodes.doc().codes.some(c => c.code === '09 97 00')));
  const can = await P.ev(() => ({ p1: window._gcCostCodes.canJob(window._crm.projects.find(p => p.id === 'P1')), p2: window._gcCostCodes.canJob(window._crm.projects.find(p => p.id === 'P2')), open2: !!window._gcCostCodes.open('P2') }));
  ok('C3 his own job yes; the other PM\'s job no (and it will not open)', can.p1 && !can.p2 && !can.open2, can);
  await P.ev(() => { window._gcCostCodes.open('P1'); }); await H.waitFor(P, () => !!document.querySelector('#gccc-job .gccc-cards .gccc-card'), null, 8000); await sleep(600);
  const ph = await P.ev(() => ({ cards: document.querySelectorAll('#gccc-job .gccc-cards .gccc-card').length, wide: document.documentElement.scrollWidth <= window.innerWidth + 1, box: document.querySelector('#gccc-job .gccc-box').getBoundingClientRect().width }));
  ok('C4 phone: one card per code, no sideways scroll', ph.cards >= 3 && ph.wide && ph.box <= 390, ph);
  await shot(P, 'phone-1-job-cost-codes');
  await P.ev(() => document.querySelector('[data-cctab="asg"]').click()); await sleep(400);
  await shot(P, 'phone-2-assign');
  await P.ev(() => { document.querySelector('#gccc-job').remove(); window._gcCostCodes.openList(); }); await sleep(600);
  const pl = await P.ev(() => document.querySelector('#gccc-list').innerText);
  ok('C5 his over-budget list: his job only', /your jobs/.test(pl) && /Demo Clinic Build-out/.test(pl) && !/Demo Office Refresh/.test(pl), pl.slice(0, 400));
  await shot(P, 'phone-3-jobs-over-budget');
  await P.ev(() => window._gcCostCodes.openCodes()); await sleep(800);
  ok('C6 the code list is read-only for him (no Save, no Add)', await P.ev(() => !!document.querySelector('#gccc-codes') && !document.querySelector('#gccc-codes [data-ccsave]') && !document.querySelector('#gccc-codes [data-ccadd]')));
  ok('C7 PM: no page errors from this patch, no browser dialogs', mine(P.errs).length === 0 && P.dialogs.length === 0, { e: mine(P.errs), d: P.dialogs });
  await P.close();

  /* ════ D. a superintendent ════ */
  const S = await computer(SU, 'super');
  const ss = await S.ev(() => ({ st: window._gcCostCodes.state(), o: !!window._gcCostCodes.open('P1'), l: !!window._gcCostCodes.openList(), c: window._gcCostCodes.canJob(window._crm.projects.find(p => p.id === 'P1')) }));
  ok('D1 a superintendent: not allowed, nothing opens', !ss.st.allowed && !ss.o && !ss.l && !ss.c, ss);
  ok('D2 no page errors from this patch, no browser dialogs', mine(S.errs).length === 0 && S.dialogs.length === 0, { e: mine(S.errs), d: S.dialogs });
  await S.close();
} catch (e) { ok('no exception', false, String(e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
const pass = R.filter(Boolean).length; console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
