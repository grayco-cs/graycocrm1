// test_MATCHOK_fn.mjs [build-dir] — patch MATCHOK, the ONE certain-match rule (netlify/functions/_lib/matchok.js = index.html's
// <script id="gc-patch-matchok">) and the finders that follow it (owner 12/8: "CRM should do it but office will approve things that have
// questions — no guessing to match"). MADE-UP names and data only; nothing leaves the computer.
//   A. auto only on: an exact job number / PO, an exact invoice number, an office-approved rule (vendor + words → job).
//   B. a question (with the likely jobs and why, none picked) on: the job / customer name, the customer's only job, a street address
//      (one letter off too), the vendor's usual job, a near PO (letters dropped), two jobs' numbers.
//   C. split sums (to the cent), remember → a rule (off / archived rules file nothing), the plain question, duplicates, the effect on profit,
//      the P&L check (clean when all zero).
//   D. the finders: BILLMATCH ok(), the server (_lib/subinv.js: address / customer / the sub's only open job → 'match'; PO → book; a rule
//      → book), QBCSV's matcher (name / address / remembered memo → no job, the job in cands; exact PO / QuickBooks # → job),
//      ACCTSIMPLE tier (job name / learned name → Needs a match; a payment without its invoice # → waits), MONEY's card suggestions
//      (usual job / address / vendor rule → "maybe", PO → placed).
//   E. the page: the patch is idempotent, the screen script is there, the page's copies of the rule = the server's files.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const FN = path.join(BUILD, 'netlify/functions/_lib');
const MO = require(FN + '/matchok.js'), BM = require(FN + '/billmatch.js'), SI = require(FN + '/subinv.js');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');

const KIT = { id: 'P_KIT', name: 'Zedd Kitchen Remodel', address: '123 Demo St, Memphis, TN 38117', autoPO: 'T501', client: 'Zedd Quinlan', contract: 20000, status: 'active' };
const BATH = { id: 'P_BATH', name: 'Lee Bath', address: '200 Sample Ave, Memphis, TN', autoPO: 'B202', client: 'Lee Sample', contract: 9000, status: 'active' };
const ONLY = { id: 'P_ONLY', name: 'Velquist Office Roof', address: '9 Orchard Ln, Demoville, TN', autoPO: 'K513', client: 'Velquist Holdings', status: 'active', type: 'Water mitigation' };
const LOST = { id: 'P_LOST', name: 'Old Lost Job', address: '5 Gone Rd', autoPO: 'L900', client: 'Nobody Demo', status: 'lost' };
const JOBS = [KIT, BATH, ONLY, LOST];
const ctx = (o) => Object.assign({ jobs: JOBS, rules: [] }, o || {});

console.log('A. auto only on an exact number / invoice # / approved rule');
let d = MO.decide({ vendor: 'Demo Depot', memo: 'PO# T-501 lumber', amount: 214.37 }, ctx());
ok(d.auto && d.pid === 'P_KIT' && d.how === 'po', 'A1 the job number / PO written on it (PO# T-501) → filed by itself', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'lumber', po: 'B202', amount: 50 }, ctx());
ok(d.auto && d.pid === 'P_BATH', 'A2 its own PO field → filed', d);
d = MO.decide({ kind: 'payment', name: 'Lee Sample', invRef: '1043', amount: 1000 }, ctx({ invs: [{ id: 'I1', type: 'client', invNum: '1043', pid: 'P_BATH', amt: 3000 }] }));
ok(d.auto && d.pid === 'P_BATH' && d.how === 'invnum', 'A3 a payment naming its exact invoice number → its invoice\'s job', d);
d = MO.decide({ kind: 'payment', name: 'Lee Sample', invRef: '1043', amount: 5000 }, ctx({ invs: [{ id: 'I1', type: 'client', invNum: '1043', pid: 'P_BATH', amt: 3000 }] }));
ok(!d.auto && /more than invoice #1043/.test(d.why), 'A4 …but not when it is more than the invoice still owes', d);
const rule = MO.makeRule({ vendor: 'Demo Depot #4412' }, 'P_KIT', '123 Demo St', 'Office Demo');
d = MO.decide({ vendor: 'DEMO DEPOT #0099', memo: 'delivered to 123 Demo St Memphis', amount: 80 }, ctx({ rules: [rule] }));
ok(rule && rule.vendorKey === 'demo depot' && d.auto && d.pid === 'P_KIT' && d.how === 'approved', 'A5 a rule the office approved (vendor + address) → filed', { rule, d });
d = MO.decide({ vendor: 'Other Supply', memo: 'delivered to 123 Demo St', amount: 80 }, ctx({ rules: [rule] }));
ok(!d.auto, 'A6 the rule needs the vendor too (another vendor at that address is a question)', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'misc', amount: 80 }, ctx({ rules: [rule] }));
ok(!d.auto, 'A7 the rule needs its words too (the vendor alone is a question)', d);
ok(!MO.decide({ vendor: 'Demo Depot', memo: 'to 123 Demo St' }, ctx({ rules: [Object.assign({}, rule, { on: false })] })).auto && !MO.decide({ vendor: 'Demo Depot', memo: 'to 123 Demo St' }, ctx({ rules: [Object.assign({}, rule, { archived: true })] })).auto, 'A8 a rule turned off or archived files nothing');
const r2 = MO.makeRule({ vendor: 'Demo Depot' }, 'P_BATH', 'Demo St', 'x');
ok(!MO.decide({ vendor: 'Demo Depot', memo: 'to 123 Demo St' }, ctx({ rules: [rule, r2] })).auto, 'A9 two rules naming two jobs → a question');
ok(!MO.decide({ vendor: 'Demo Depot', memo: 'PO L900' }, ctx()).auto, 'A10 a lost / closed job\'s number does not file it');

console.log('B. everything else is a question, with the likely jobs and why');
d = MO.decide({ vendor: 'Demo Depot', memo: 'Zedd Kitchen Remodel cabinets', amount: 99 }, ctx());
ok(!d.auto && !d.pid, 'B1 the job name → a question', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'for Zedd Quinlan', amount: 99 }, ctx());
ok(!d.auto && d.cands[0] && d.cands[0].pid === 'P_KIT' && /customer Zedd Quinlan/.test(d.cands[0].why), 'B2 the customer\'s name → a question, that job a candidate with why', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'ship to 123 Demo St', amount: 99 }, ctx());
ok(!d.auto && d.cands[0] && d.cands[0].pid === 'P_KIT' && /street address 123 Demo St/.test(d.cands[0].why), 'B3 the street address → a candidate, never filed by itself', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'ship to 123 Demi St', amount: 99 }, ctx());
ok(!d.auto && d.cands[0] && d.cands[0].pid === 'P_KIT' && /one letter differs/.test(d.cands[0].why), 'B4 a one-letter spelling difference → a weaker candidate, never filed', d);
d = MO.decide({ vendor: 'Velquist Holdings', memo: 'roof work', amount: 99 }, ctx());
ok(!d.auto && !d.pid, 'B5 the customer\'s only job (the vendor\'s name = the customer) → a question', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'lumber', amount: 99 }, ctx({ usual: { 'demo depot': { P_BATH: 5, P_KIT: 1 } } }));
ok(!d.auto && d.cands[0] && d.cands[0].pid === 'P_BATH' && /usual job/.test(d.cands[0].why), 'B6 the vendor\'s usual job → a candidate only', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'job 501 lumber', amount: 99 }, ctx());
ok(!d.auto, 'B7 a number with the job\'s letters dropped ("501" for T501) is not the job number', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'T501 and B202', amount: 99 }, ctx());
ok(!d.auto && d.cands.length === 2, 'B8 two jobs\' numbers on it → a question with both', d);
d = MO.decide({ vendor: 'Demo Depot', memo: 'total $1,501.00 on 12/05/2026', amount: 1501 }, ctx({ jobs: JOBS.concat([{ id: 'P_N', name: 'Numeric', autoPO: '15010', status: 'active' }]) }));
ok(!d.auto, 'B9 an amount or a date is never read as a job number', d);

console.log('C. split, remember, question words, duplicates, effect, P&L check');
ok(MO.splitCheck(100, [{ pid: 'A', amount: 60 }, { pid: 'B', amount: 40 }]).ok, 'C1 a split that adds up to the cent is OK');
let sc = MO.splitCheck(100, [{ pid: 'A', amount: 60 }, { pid: 'B', amount: 39.99 }]);
ok(!sc.ok && /add up to \$99\.99 — they must add up to \$100\.00 \(\$0\.01 short\)/.test(sc.error), 'C2 a split a cent short says so', sc);
ok(!MO.splitCheck(100, [{ pid: 'A', amount: 100 }]).ok && !MO.splitCheck(100, [{ pid: 'A', amount: 50 }, { pid: 'A', amount: 50 }]).ok && !MO.splitCheck(100, [{ pid: 'A', amount: 100 }, { pid: '', amount: 0 }]).ok, 'C3 one job, the same job twice, a part with no job → refused');
ok(MO.splitCheck(-100, [{ pid: 'A', amount: 70 }, { pid: 'B', amount: 30 }]).ok, 'C4 a refund splits by its size');
ok(MO.patternFor({ vendor: 'Demo Depot', memo: 'delivered 123 Demo St Memphis' }) === '123 demo', 'C5 "remember this" uses the street address on it', MO.patternFor({ vendor: 'Demo Depot', memo: 'delivered 123 Demo St Memphis' }));
ok(MO.patternFor({ vendor: 'Demo Depot', memo: 'Demo Depot kitchen cabinets order' }) === 'kitchen cabinets order', 'C6 …or the memo\'s first words (not the vendor)', MO.patternFor({ vendor: 'Demo Depot', memo: 'Demo Depot kitchen cabinets order' }));
ok(MO.makeRule({ vendor: '' }, 'P_KIT', '123 demo') === null && MO.makeRule({ vendor: 'X Co' }, 'P_KIT', 'ab') === null, 'C7 no rule without a vendor and real words');
ok(MO.question({ kind: 'card', amount: 214.37, vendor: 'Demo Depot', date: '2026-12-03' }) === 'Which job is this $214.37 Demo Depot charge from 12/3 for?', 'C8 the question in plain words (card)');
ok(/^Which invoice is this \$1,800\.00 payment from Lee Sample/.test(MO.question({ kind: 'pay', amount: 1800, vendor: 'Lee Sample', date: '2026-12-01' })), 'C9 … (payment)');
const dups = MO.dupGroups([{ id: 1, vendor: 'Demo Depot #1', amount: 50, date: '2026-12-01' }, { id: 2, vendor: 'DEMO DEPOT', amount: 50, date: '2026-12-03' }, { id: 3, vendor: 'Demo Depot', amount: 50, date: '2026-12-10' }, { id: 4, vendor: 'Other', amount: 50, date: '2026-12-01' }]);
ok(dups.length === 1 && dups[0].map(x => x.id).join() === '1,2', 'C10 duplicates: same vendor + amount within 3 days (not 9 days apart, not another vendor)', dups);
const ef = MO.effect({ contract: 20000, co: 0, billed: 5000, cost: 12000 }, 214.37, 'cost');
ok(ef.profitBefore === 8000 && ef.profitAfter === 7785.63 && ef.marginBefore === 40 && ef.marginAfter === 39 && ef.costAfter === 12214.37, 'C11 the effect on the job\'s profit (before → after)', ef);
let pc = MO.pnlCheck({ questions: [], uncategorized: [], billedNoCost: [], dups: [] });
ok(pc.clean && pc.open === 0 && pc.lines.find(l => l.k === 'qb').later, 'C12 the P&L check is clean when all zero (QuickBooks line comes later)', pc);
pc = MO.pnlCheck({ questions: [{ amount: 10, company: 'Mitigation' }, { amount: 5, company: '' }], uncategorized: [{ amount: 3, company: 'Construction' }], billedNoCost: [], dups: [] });
ok(!pc.clean && pc.by.Mitigation.questions.n === 1 && pc.by.Total.questions.n === 2 && pc.by.Total.questions.amt === 15 && pc.by.Construction.uncat.n === 1, 'C13 counts per company (class) and in total', pc.by);
ok(MO.companyOf(ONLY) === 'Mitigation' && MO.companyOf(KIT) === 'Construction', 'C14 a job\'s company (class)');

console.log('D. the finders follow the one rule');
ok(BM.ok({ desc: 'x', po: 'T501' }, KIT) && BM.ok('Invoice for PO T501', KIT), 'D1 BILLMATCH: the PO → placed');
let b = BM.basis({ desc: 'work at 123 Demo St' }, KIT);
ok(!b.ok && b.by.includes('address') && b.cands.includes('address'), 'D2 BILLMATCH: the street address → a likely job only', b);
b = BM.basis({ desc: 'for Zedd Quinlan', customer: 'Zedd Quinlan' }, KIT);
ok(!b.ok && b.by.includes('customer'), 'D3 BILLMATCH: the customer name → a likely job only', b);
ok(!BM.ok({ desc: 'for Zed Quinlan' }, KIT), 'D4 BILLMATCH: a one-letter difference → never placed');
MO.setRules([rule]);
ok(BM.ok({ sub: 'Demo Depot', desc: 'delivered to 123 Demo St' }, KIT) && !BM.ok({ sub: 'Demo Depot', desc: 'delivered to 123 Demo St' }, BATH), 'D5 BILLMATCH: an approved rule places it (on its job only)');
MO.setRules([]);
/* the server: an e-mailed sub invoice */
const subs = [{ id: 'S1', name: 'Q&Z Demo Plumbing LLC', email: 'bills@qz-demo.test', isSub: true }];
const PROJ = [Object.assign({}, KIT, { subs: [{ subId: 'S1', name: 'Q&Z Demo Plumbing LLC' }] }), BATH, ONLY];
async function server(text, extra){
  const mail = { from: { email: 'bills@qz-demo.test', name: 'Q&Z Demo Plumbing' }, subject: 'Invoice 702', text, date: '2026-12-08T12:00:00Z' };
  return SI.analyze(mail, [], Object.assign({ data: { projects: PROJ, subs, vendors: [], invs: [] }, now: Date.parse('2026-12-08T12:00:00Z'), ai: null }, extra || {}));
}
const INV = (body) => 'INVOICE\nQ&Z Demo Plumbing LLC\nInvoice #: 702\nDate: 12/01/2026\nBill To: GrayCo\n' + body + '\nAmount due: $1,250.00\nTotal: $1,250.00\nPlease pay GrayCo owes this invoice.';
let sv;
try {
  sv = await server(INV('Job: 123 Demo St, Memphis TN 38117\nRough-in plumbing'));
  ok(sv && sv.certain && sv.route === 'book' && sv.job && sv.job.pid === 'P_KIT', 'D6 server: the exact street address of ONE job → booked on it (JOBMATCH, owner 12/9: "matching from address pos and dates")', sv && { route: sv.route, why: sv.why, certain: sv.certain, job: sv.job && sv.job.pid });
  sv = await server(INV('PO #: T501\nRough-in plumbing'));
  ok(sv && sv.certain && sv.job && sv.job.pid === 'P_KIT', 'D7 server: the PO → certain', sv && { route: sv.route, why: sv.why, certain: sv.certain });
  sv = await server(INV('Rough-in plumbing'));
  ok(sv && !sv.certain && sv.route === 'match', 'D8 server: the sub\'s only open job → a question', sv && { route: sv.route, why: sv.why });
  const rl = MO.makeRule({ vendor: 'Q&Z Demo Plumbing LLC' }, 'P_BATH', 'rough-in plumbing', 'Office Demo');
  sv = await server(INV('Rough-in plumbing'), { data: { projects: PROJ, subs, vendors: [], invs: [], gc_match_rules: { items: { [rl.id]: rl } } } });
  ok(sv && sv.certain && sv.job && sv.job.pid === 'P_BATH' && /remembered rule/.test(sv.job.why), 'D9 server: the office\'s rule → certain', sv && { route: sv.route, why: sv.why, job: sv.job });
} catch (e) { ok(false, 'D6-D9 server analyze ran', String(e && e.stack || e).slice(0, 600)); }

/* the page's own code in node */
function script(id){ const m = new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>').exec(html); return m ? m[1] : ''; }
const moPage = script('gc-patch-matchok'), bmPage = script('gc-patch-billmatch');
ok(moPage.trim() === fs.readFileSync(FN + '/matchok.js', 'utf8').trim() && bmPage.trim() === fs.readFileSync(FN + '/billmatch.js', 'utf8').trim(), 'E1 the page\'s copies of the rule are the server\'s files, word for word');
ok(html.indexOf('<script id="gc-patch-matchok">') < html.indexOf('<script id="gc-patch-billmatch">'), 'E2 the rule loads before BILLMATCH (which calls it)');
ok(html.includes('__GC_PATCH_MATCHOK__') && html.includes('W._gcMatchOkUI = {'), 'E3 the ✅ Match & approve screen is in the page');
const W = { console: { log(){} } }; W.window = W; vm.createContext(W);
vm.runInContext(moPage + '\n' + bmPage, W);
/* QBCSV's matcher, as the page has it */
const qb0 = html.indexOf('/* ════════ the job index + THE MATCHER ════════ */');
ok(qb0 > 0, 'E4 QBCSV\'s matcher found in the page');
const qbSrc = html.slice(qb0, html.indexOf('/* ════════ duplicates + the plan', qb0));
const QW = Object.assign(vm.createContext({ console }), {});
vm.runInContext('var W = this; W._gcMatchOk = null; function s(v){ return v == null ? "" : String(v).trim(); } function low(v){ return s(v).toLowerCase(); } function nk(t){ return low(t).replace(/&amp;/g, "&").replace(/[\'‘’`]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ").replace(/\\s+/g, " ").trim(); } function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === "object"; }) : []; }\n' + qbSrc + '\n;this.matchJob = matchJob; this.jobIndex = jobIndex;', QW);
vm.runInContext(moPage + '\n' + bmPage, QW); QW._gcMatchOk = QW.window ? QW.window._gcMatchOk : QW._gcMatchOk;
const PJ = [KIT, BATH, ONLY].map(p => Object.assign({ qbInvoiceNums: p.id === 'P_BATH' ? ['1043'] : [] }, p));
const mj = (inp, mm) => QW.matchJob(inp, { projects: PJ, memoMap: mm || {} });
let m = mj({ memo: 'Zedd Kitchen Remodel - cabinets', side: 'cost' });
ok(!m.pid && m.cands[0] && m.cands[0].pid === 'P_KIT', 'E5 QBCSV: the job name → no job, that job first in cands', m);
m = mj({ memo: 'Rough-in T501', side: 'cost' });
ok(m.pid === 'P_KIT' && m.how === 'po', 'E6 QBCSV: the exact job number → the job', m);
m = mj({ memo: 'job 501 rough-in', side: 'cost' });
ok(!m.pid, 'E7 QBCSV: "job 501" (the letters dropped) → no job', m);
m = mj({ memo: '200 Sample Ave repaint', side: 'cost' });
ok(m.pid === 'P_BATH' && m.how === 'address', 'E8 QBCSV: the address of exactly one job → that job (QBJOB, owner 12/28: was a candidate)', m);
m = mj({ memo: '200 Sample Ave repaint', side: 'cost', kind: 'expense' });
ok(!m.pid && m.cands[0] && m.cands[0].pid === 'P_BATH', 'E8b QBCSV: the same on a store purchase → a candidate only (it may be the store\'s address)', m);
m = mj({ memo: 'cabinets', side: 'cost' }, { cabinets: { pid: 'P_KIT' } });
ok(!m.pid && m.cands[0] && m.cands[0].pid === 'P_KIT', 'E9 QBCSV: a memo remembered from before → a candidate (was filed by itself)', m);
m = mj({ memo: 'Lee Sample', name: 'Lee Sample', side: 'income', num: '1043' });
ok(m.pid === 'P_BATH' && m.how === 'qbnum', 'E10 QBCSV: money in — the exact QuickBooks invoice # → the job', m);
m = mj({ memo: 'Lee Sample bath', name: 'Lee Sample', cust: 'Lee Sample', side: 'income' });
ok(!m.pid, 'E11 QBCSV: money in — the customer\'s name → no job (a question)', m);
QW._gcMatchOk.setRules([MO.makeRule({ vendor: 'Demo Depot' }, 'P_BATH', 'tile order', 'x')]);
m = mj({ memo: 'tile order 44', name: 'Demo Depot', side: 'cost' });
ok(m.pid === 'P_BATH' && m.how === 'approved', 'E12 QBCSV: the office\'s rule → the job', m);
/* ACCTSIMPLE's tier, as the page has it */
const as0 = html.indexOf('/* ── the confidence tier of one planned importer row ── */');
const asSrc = html.slice(as0, html.indexOf('/* an invoice # written in a payment', as0));
const TW = vm.createContext({});
vm.runInContext('function s(v){ return v == null ? "" : String(v).trim(); } function num(v){ return typeof v === "number" ? v : parseFloat(s(v)) || 0; } function c(v){ return Math.round(num(v) * 100); }\n' + asSrc + '\nthis.tier = tier;', TW);
const T = TW.tier;
ok(T({ action: 'new', make: 'bill', pid: 'P_KIT', match: { conf: 93, how: 'address' }, rec: {} }, { pastJob: () => false }).t === 'auto', 'E13 ACCTSIMPLE: a QuickBooks bill placed by the address of one job → applied (QBJOB, owner 12/28: waited since 12/8)');
ok(T({ action: 'new', make: 'invoice', pid: 'P_KIT', match: { conf: 89, how: 'name' }, rec: {} }, { pastJob: () => false }).t === 'need', 'E14 ACCTSIMPLE: by the job name → waits');
ok(T({ action: 'new', make: 'invoice', pid: 'P_KIT', match: { conf: 90, how: 'rule' }, rec: {} }, { pastJob: () => false }).t === 'need', 'E15 ACCTSIMPLE: a learned customer name → job → waits');
ok(T({ action: 'new', make: 'bill', pid: 'P_KIT', match: { conf: 97, how: 'po' }, rec: {} }, { pastJob: () => false }).t === 'auto', 'E16 ACCTSIMPLE: by the job number / PO → applied');
ok(T({ action: 'new', make: 'bill', pid: 'P_KIT', match: { conf: 99, how: 'approved' }, rec: {} }, { pastJob: () => false }).t === 'auto', 'E17 ACCTSIMPLE: by an approved rule → applied');
ok(T({ action: 'update', set: { pid: 'P_KIT' }, match: { conf: 92, how: 'customer' }, rec: {} }, {}).dropPid === true, 'E18 ACCTSIMPLE: an update never puts a guessed job on a record');
ok(T({ action: 'pay', rec: { amount: 100 }, target: { invNum: '1043', amt: 500 } }, { openOf: () => 500 }).t === 'need', 'E19 ACCTSIMPLE: a payment with no invoice # waits');
ok(T({ action: 'pay', rec: { amount: 100, invRef: '1043' }, target: { invNum: '1043', amt: 500 } }, { openOf: () => 500 }).t === 'auto', 'E20 ACCTSIMPLE: a payment naming its invoice # → applied');
/* MONEY's suggestions, as the page has them */
const mo0 = html.indexOf('/* patch MATCHOK (owner 12/8: "no guessing to match"): only a PO written exactly');
const moSrc = html.slice(mo0, html.indexOf('/* patch INBOXNEWJOB: the PO on a bill', mo0));
const MW = vm.createContext({});
MW.W = MW; vm.runInContext(moPage, Object.assign(MW, { window: undefined }));
const EXP = [{ id: 'e1', pid: 'P_KIT', vendor: 'Demo Depot', date: '2026-12-01' }, { id: 'e2', pid: 'P_KIT', vendor: 'Demo Depot', date: '2026-12-02' }, { id: 'e3', pid: 'P_KIT', vendor: 'Demo Depot', date: '2026-12-03' }];
vm.runInContext('var W = this; function s(v){ return v == null ? "" : String(v).trim(); } function low(v){ return s(v).toLowerCase(); } function arr(v){ return Array.isArray(v) ? v : []; } var R = { rules: { "other supply": { pid: "P_BATH" } } };' +
  'function projects(){ return PJS; } function proj(id){ return PJS.filter(function(p){ return p.id === id; })[0] || null; } function openJob(p){ return !!p && !/lost|complete/.test(s(p.status)); } function crm(){ return { expenses: EXPS }; }' +
  'function vendorKey(v){ return low(v).replace(/[^a-z ]/g, "").split(" ").slice(0, 2).join(" ").trim(); } function poOf(p){ return s(p.autoPO || p.po).toUpperCase(); } function addrKey(a){ var m = /\\b(\\d{2,6})\\s+((?:[nsew]\\.?\\s+)?[a-z0-9\'.-]+(?:\\s+[a-z0-9\'.-]+){0,2}?)\\s+(cove|cv|drive|dr|street|st|road|rd|lane|ln|avenue|ave|court|ct|circle|cir|place|pl|way)\\b/i.exec(low(a)); return m ? m[1] + " " + m[2].replace(/^[nsew]\\.?\\s+/, "").replace(/[^a-z0-9 ]/g, "") : ""; }\n' + moSrc + '\nthis.suggest = suggest;', Object.assign(MW, { PJS: PJ, EXPS: EXP.map(e => Object.assign({}, e, { date: new Date().toISOString().slice(0, 10) })) }));
let sg = MW.suggest({ vendor: 'Demo Depot', memo: 'lumber' });
ok(!sg.pid && sg.cand === 'P_KIT' && sg.how === 'usual' && /^maybe:/.test(sg.why), 'E21 MONEY: the vendor\'s usual job → a "maybe", not placed', sg);
sg = MW.suggest({ vendor: 'Demo Depot', memo: 'delivered 200 Sample Ave' });
ok(!sg.pid && sg.cand === 'P_BATH', 'E22 MONEY: the address in the memo → a "maybe"', sg);
sg = MW.suggest({ vendor: 'Other Supply', memo: 'x' });
ok(!sg.pid && sg.cand === 'P_BATH', 'E23 MONEY: a vendor → job rule learned by itself → a "maybe"', sg);
sg = MW.suggest({ vendor: 'Demo Depot', memo: 'PO B202' });
ok(sg.pid === 'P_BATH' && sg.how === 'po', 'E24 MONEY: the PO in the memo → placed', sg);
ok(html.includes("&& (!W._gcMatchOk || W._gcMatchOk.certain(top.how))) { out.pid = top.pid;"), 'E25 card hints (who had the card, the store\'s town, an earlier charge) never place a charge');
/* the patch: idempotent */
import { execFileSync } from 'child_process';
let out = ''; try { out = execFileSync('python3', [path.join(BUILD, 'tools/patch_MATCHOK.py'), path.join(BUILD, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e.message); }
ok(/already patched/.test(out), 'E26 the patch says "already patched" on a rerun', out);
console.log((fail ? 'FAILED ' : 'OK ') + 'MATCHOK_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
