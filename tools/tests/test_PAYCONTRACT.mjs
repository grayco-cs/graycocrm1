// test_PAYCONTRACT.mjs [build-dir] — patch PAYCONTRACT (owner 12/11): "Make sure when I put employee contracts in here their pay structures
// sometimes can be unique and they need to be read by CRM and acted correctly everytime it's very important to be able to read and figure out how
// and what we are paying someone and why". MADE-UP names, numbers and e-mails only. Node only (no browser), no network.
//   A. the reader's NO-GUESSING rules (mocked AI answers): a good answer → read; a quote without the number → check; words vs figures → check;
//      two rates for the same pay → conflict (neither chosen); "profit" not defined / overtime not stated / no start date → "Needs your answer";
//      a term that fits no type → "other", never dropped.
//   OWNER ANSWERS 12/13: (1) the office sees payroll like the admins and may add a paper; confirm / fix / answers / TBA stay admin-only;
//   (2) no estimator on a job → "Estimator TBA — owner assigns" (never sold-by, never paid until an admin assigns or skips); (3) monthly items
//   paid once, in full, on the first payroll of the month; (4) commission on gross profit paid per customer payment, refunds reverse.
//   E. the owner answers + the ADP hand-off.
//   B. the server (netlify/functions/pay-contract.js): admins + the office see (PM, crew, Marketing → 403); read → a new version; confirm is
//      refused on "check"; confirming one side of a conflict sets the other aside; ✏ fix (with a note) → confirm; answers saved; every version kept.
//   C. the calculator: hourly + OT, probation → raise on a date, salary split by a raise, day rate, piece rate, per diem, allowance, mileage,
//      commission (signed / completed / collected / paid in full → pending), tiered (bands / whole), draw recovery, minimum, cap, holdback,
//      clawback, bonuses (retention vesting, performance), split pay, versions by date (a full contract vs a raise letter), unconfirmed and
//      unanswered parts never used, the mismatch warnings.
//   D. the page patch: idempotent; the new code has no pop-ups, no timers, no navy, no model names, no secrets; screens gated by the admin role.
// Usage: node tools/tests/test_PAYCONTRACT.mjs [repo dir]
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
for (const k of ['SUPABASE_SERVICE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'OWNER_EMAILS']) delete process.env[k];
const PP = require(path.join(BUILD, 'netlify/functions/_lib/payplan.js'));
const FNP = path.join(BUILD, 'netlify/functions/pay-contract.js');
const AIM = require(path.join(BUILD, 'netlify/functions/_lib/ai.js'));
const FN = require(FNP);
const AT = '2026-12-11T15:00:00.000Z';
const C = (c) => Object.assign({ confirm: { by: 'Owner Demo', at: AT }, state: 'read', numbersOk: true }, c);
const V = (o) => Object.assign({ id: 'v' + (o.version || 1), version: 1, kind: 'replaces', status: 'active', questions: [] }, o);
const near = (a, b) => Math.abs(a - b) < 0.005;
const sum = (r, t) => r.lines.filter(l => !t || l.type === t).reduce((s, l) => s + l.amount, 0);

/* a tiny real PDF (its words are what pdftext reads) */
function pdfLines(lines){
  const st = 'BT /F1 10 Tf 14 TL 72 740 Td ' + lines.map(l => '(' + l.replace(/[()]/g, m => '\\' + m) + ') Tj 0 -14 Td').join(' ') + ' ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const DOC = ['EMPLOYMENT AGREEMENT - Demo Worker', 'Employee will be paid Twenty-Two Dollars ($22.00) per hour, overtime at 1.5x over 40 hours per week.',
  'During the 90-day probation the rate is $20.00 per hour. After probation the rate is $22.00 per hour.',
  'Commission: 5% of gross profit on jobs sold by Employee, earned when the job is completed.',
  'Truck allowance $300 per month. Per diem $50 per day when working out of town.',
  'Employee is classified as W-2 and paid weekly. Start date January 4, 2027.', 'Employee may receive a spot award at the discretion of management.',
  'Tool allowance of One Hundred Dollars ($150.00) per month.', 'Elsewhere: base rate is $24.00 per hour.'].join('\n');
let docText = '';
try { docText = require(path.join(BUILD, 'netlify/functions/_lib/pdftext.js')).text(pdfLines(DOC.split('\n')), { maxChars: 80000 }); } catch (e) { docText = DOC; }
if (docText.length < 200) docText = DOC;

console.log('A. the reader — no guessing');
const GOOD = { document_kind: 'contract',
  terms: { worker_type: { value: 'W-2', quote: 'Employee is classified as W-2 and paid weekly.', page: 1 }, pay_frequency: { value: 'weekly', quote: 'Employee is classified as W-2 and paid weekly.', page: 1 },
    start_date: { value: '2027-01-04', quote: 'Start date January 4, 2027.', page: 1 } },
  components: [
    { type: 'hourly', label: 'Probation rate', quote: 'During the 90-day probation the rate is $20.00 per hour.', page: 1, confident: true, params: { rate: 20 }, end_date: '2027-04-03' },
    { type: 'hourly', label: 'Base rate', quote: 'Employee will be paid Twenty-Two Dollars ($22.00) per hour, overtime at 1.5x over 40 hours per week.', page: 1, confident: true, params: { rate: 22, ot_multiplier: 1.5, ot_after_weekly: 40 }, effective_date: '2027-04-04' },
    { type: 'commission', label: 'Commission', quote: 'Commission: 5% of gross profit on jobs sold by Employee, earned when the job is completed.', page: 1, confident: true, params: { pct: 5, basis: 'gross_profit', jobs: 'sold', earned: 'completed' } },
    { type: 'vehicle_allowance', label: 'Truck allowance', quote: 'Truck allowance $300 per month.', page: 1, confident: true, params: { amount: 300, per: 'month' } },
    { type: 'per_diem', label: 'Per diem', quote: 'Per diem $50 per day when working out of town.', page: 1, confident: true, params: { rate: 50, per: 'day_worked' } },
    { type: 'spot_award', label: 'Spot award', quote: 'Employee may receive a spot award at the discretion of management.', page: 1, confident: true, params: {} }] };
const g = PP.judge(GOOD, docText);
const byL = l => g.components.find(c => c.label === l);
ok(byL('Probation rate').state === 'read' && byL('Base rate').state === 'read' && byL('Per diem').state === 'read', 'A1 numbers that stand in the quoted words → read', g.components.map(c => [c.label, c.state, c.why]));
ok(byL('Truck allowance').type === 'allowance' && byL('Truck allowance').params.kind === 'vehicle', 'A2 a vehicle allowance is an allowance (kind vehicle)');
ok(byL('Spot award').type === 'other' && byL('Spot award').state === 'other' && /spot award/.test(byL('Spot award').quote), 'A3 a term that fits no type → "other" with its words (never dropped)');
ok(byL('Probation rate').group === undefined && byL('Base rate').group === undefined, 'A4 probation then a raise (one ends before the other starts) is not a conflict');
ok(g.questions.some(q => /profit/.test(q.q) && q.compId === byL('Commission').id), 'A5 commission on "profit" with no definition → a "Needs your answer" question on that part', g.questions);
ok(g.effective === '2027-01-04' && g.components.some(c => c.type === 'terms' && c.params.worker_type === 'W-2' && c.params.pay_frequency === 'weekly'), 'A6 W-2 / weekly / start date are read as terms with their words');
const BAD = { components: [
  { type: 'hourly', label: 'Rate', quote: 'Employee will be paid Twenty-Two Dollars ($22.00) per hour', page: 1, confident: true, params: { rate: 25 } },
  { type: 'allowance', label: 'Tools', quote: 'Tool allowance of One Hundred Dollars ($150.00) per month.', page: 1, confident: true, params: { amount: 150, per: 'month', kind: 'tool' } },
  { type: 'hourly', label: 'Other rate', quote: 'Elsewhere: base rate is $24.00 per hour.', page: 1, confident: true, params: { rate: 24 } },
  { type: 'day_rate', label: 'Day', quote: 'a day rate of $250 per day', page: 2, confident: true, params: { rate: 250 } }] };
const b = PP.judge(BAD, docText);
const bl = l => b.components.find(c => c.label === l);
ok(bl('Rate').numbersOk === false && /do not say 25/.test(bl('Rate').why), 'A7 a number that is not in the quoted words → not read ("the quoted words do not say 25")', bl('Rate'));
ok(bl('Tools').state === 'check' && /words say 100/.test(bl('Tools').why), 'A8 One Hundred Dollars ($150.00) — words and figures disagree → check, not chosen', bl('Tools'));
ok(bl('Rate').state === 'conflict' && bl('Other rate').state === 'conflict' && bl('Rate').group === bl('Other rate').group, 'A9 two different hourly rates for the same time → both flagged conflict, neither chosen', [bl('Rate').state, bl('Other rate').state]);
ok(bl('Day').state === 'check' && /not found in the paper/.test(bl('Day').why), 'A10 quoted words that are not in the paper → check', bl('Day'));
ok(b.questions.some(q => /start \/ effective date/.test(q.q)) && b.questions.some(q => /overtime/i.test(q.q)), 'A11 no start date, no overtime rule → questions, never assumed', b.questions);
const unsure = PP.judge({ components: [{ type: 'mileage', quote: 'Mileage is paid at $0.67 per mile.', confident: false, params: { rate: 0.67 } }] }, '');
ok(unsure.components[0].state === 'check' && /not sure/.test(unsure.components[0].why), 'A12 the reader is not sure → check');
const conf = PP.judge({ components: [{ type: 'commission', quote: 'Commission 6% of contract on jobs sold; see schedule B for 7%.', confident: true, conflict: true, params: { pct: 6, basis: 'contract', jobs: 'sold', earned: 'signed' } }] }, '');
ok(conf.components[0].state === 'conflict', 'A13 the reader says the paper states another number → conflict');

console.log('B. the server — admins only, versions, confirm, fix, answers');
const DB = { exists: false, v: null, at: '' };
FN._store = { async read(){ return JSON.parse(JSON.stringify(DB)); }, async write(cur, v){ if (cur.at !== DB.at) return false; DB.exists = true; DB.v = JSON.parse(JSON.stringify(v)); DB.at = String(Date.now()) + Math.random(); return true; } };
const WHO = { admin: { ok: true, email: 'owner@example.test', name: 'Owner Demo', role: 'admin' }, owner: { ok: true, email: 'o2@example.test', name: 'Owner Two', role: 'Owner/Admin' },
  office: { ok: true, email: 'office@example.test', name: 'Office Demo', role: 'office' }, officeadmin: { ok: true, email: 'oa@example.test', name: 'Office Admin', role: 'Office Admin' },
  pm: { ok: true, email: 'pm@example.test', name: 'Demo PM', role: 'project manager' }, crew: { ok: true, email: 'crew@example.test', name: 'Demo Crew', role: 'staff' },
  mkt: { ok: true, email: 'mm@example.test', name: 'Demo MM', role: 'admin', marketing: true } };
FN._auth = async ev => WHO[(ev.headers || {}).who] || { ok: false, statusCode: 401, error: 'Sign in' };
const call = async (who, method, body, qs) => { const r = await FN.handler({ httpMethod: method, headers: { who }, body: body ? JSON.stringify(body) : '', queryStringParameters: qs || {} }); return { code: r.statusCode, j: JSON.parse(r.body || '{}') }; };
let AICALLS = 0, NEXT = GOOD;
AIM.ready = () => true; AIM.ask = async (o) => { AICALLS++; return { ok: true, out: JSON.parse(JSON.stringify(NEXT)), text: '' }; };
FN._t.fileBuf = async () => ({ buf: pdfLines(DOC.split('\n')), ext: 'pdf' });
const REF = 'sb:crm-files/' + 'a'.repeat(64) + '.pdf';
for (const k of ['pm', 'crew', 'mkt']) {
  const r1 = await call(k, 'GET', null, { person: 'u-demo' }), r2 = await call(k, 'POST', { action: 'read', person: 'u-demo', ref: REF });
  ok(r1.code === 403 && r2.code === 403, 'B1 ' + k + ' → 403 (pay from contracts is for admins and the office)', [r1.code, r2.code]);
}
ok((await call('nobody', 'GET', null, { person: 'u-demo' })).code === 401, 'B2 not signed in → 401');
ok(AICALLS === 0, 'B3 a refused caller never reaches the reader');
const rd = await call('admin', 'POST', { action: 'read', person: 'u-demo', name: 'Demo Worker', ref: REF, fileName: 'Demo contract.pdf' });
ok(rd.code === 200 && rd.j.plan && rd.j.plan.version === 1 && rd.j.plan.file.ref === REF && rd.j.plan.components.every(c => !c.confirm), 'B4 admin: read → version 1, the file kept, nothing confirmed', rd.j);
const plan1 = rd.j.plan, cid = l => plan1.components.find(c => c.label === l).id;
ok((await call('owner', 'GET', null, { person: 'u-demo' })).j.versions.length === 1, 'B5 an Owner/Admin role is an admin too (by role, never a name)');
NEXT = BAD;
const rd2 = await call('admin', 'POST', { action: 'read', person: 'u-demo', name: 'Demo Worker', ref: REF, fileName: 'Second paper.pdf' });
ok(rd2.j.plan.version === 2 && (await call('admin', 'GET', null, { person: 'u-demo' })).j.versions.length === 2, 'B6 a second paper → version 2; version 1 kept');
const p2 = rd2.j.plan, cid2 = l => p2.components.find(c => c.label === l).id;
const cf = await call('admin', 'POST', { action: 'confirm', person: 'u-demo', plan: p2.id, comp: cid2('Tools') });
ok(cf.code === 409 && /Fix/.test(cf.j.error), 'B7 confirm is refused while the numbers are not in the words (words vs figures)', cf);
const cc = await call('admin', 'POST', { action: 'confirm', person: 'u-demo', plan: p2.id, comp: cid2('Other rate') });
const rate = cc.j.plan.components.find(c => c.label === 'Rate'), other = cc.j.plan.components.find(c => c.label === 'Other rate');
ok(cc.code === 200 && other.confirm && rate.setAside && !rate.confirm, 'B8 a conflict: the side whose numbers are in its words can be chosen; the other is set aside', [cc.code, other && other.confirm, rate && rate.setAside]);
const fx0 = await call('admin', 'POST', { action: 'fix', person: 'u-demo', plan: p2.id, comp: cid2('Tools'), params: { amount: 150, per: 'month', kind: 'tool' } });
ok(fx0.code === 400, 'B9 an admin fix needs a note (why)');
const fx = await call('admin', 'POST', { action: 'fix', person: 'u-demo', plan: p2.id, comp: cid2('Tools'), params: { amount: 150, per: 'month', kind: 'tool' }, note: 'Signed page 2 initials $150 — confirmed with employee' });
const tools = fx.j.plan.components.find(c => c.label === 'Tools');
ok(tools.state === 'admin' && tools.adminFix.by === 'Owner Demo' && tools.adminFix.was.amount === 150 && !tools.confirm, 'B10 ✏ fix: the admin\'s numbers, who, the note and what the reader had are kept; still needs ✅', tools);
const cf2 = await call('admin', 'POST', { action: 'confirm', person: 'u-demo', plan: p2.id, comp: cid2('Tools') });
ok(cf2.code === 200 && cf2.j.plan.components.find(c => c.label === 'Tools').confirm.by === 'Owner Demo', 'B11 then ✅ confirm records who / when');
const q1 = plan1.questions.find(q => /profit/.test(q.q));
const an = await call('admin', 'POST', { action: 'answer', person: 'u-demo', plan: plan1.id, q: q1.id, answer: 'Profit = contract minus materials, labor and subs; no overhead.' });
ok(an.code === 200 && an.j.plan.questions.find(q => q.id === q1.id).answer.startsWith('Profit =') && an.j.plan.questions.find(q => q.id === q1.id).by === 'Owner Demo', 'B12 the admin\'s answer is saved with the plan (addendum: who, when)');
const ef = await call('admin', 'POST', { action: 'effective', person: 'u-demo', plan: p2.id, date: '2027-02-01' });
ok(ef.j.plan.effective === '2027-02-01' && ef.j.plan.questions.find(q => /start \/ effective/.test(q.q)).answer === 'From 2027-02-01', 'B13 the effective date is set (and answers the start-date question)');
const arch = await call('admin', 'POST', { action: 'archive', person: 'u-demo', plan: p2.id });
const after = (await call('admin', 'GET', null, { person: 'u-demo' })).j.versions;
ok(arch.j.plan.status === 'archived' && after.length === 2 && after.find(v => v.id === p2.id).components.length === 4, 'B14 archive keeps the version and every part (never purged)');
ok(after.find(v => v.id === p2.id).log.length >= 4, 'B15 every admin step is logged on the version (who / when)');
/* owner answer 1: the office sees it all and may add a paper (prepares payroll); deciding stays with the admins */
for (const k of ['office', 'officeadmin']) {
  const g1 = await call(k, 'GET', null, { person: 'u-demo' }), ga = await call(k, 'GET', null, { all: '1' });
  /* CONTRACTADMIN (owner 12/14, replaces answer 1): contracts are admin only — the office gets 403 on a contract, the list without contracts */
  ok(g1.code === 403 && ga.code === 200 && ga.j.adminOnly === true && !Object.keys(ga.j.people || {}).length, 'E1 ' + k + ' cannot open a contract (admin only); the list has no contracts', [g1.code, ga.code]);
  const cf3 = await call(k, 'POST', { action: 'confirm', person: 'u-demo', plan: p2.id, comp: cid2('Rate') }), fx3 = await call(k, 'POST', { action: 'fix', person: 'u-demo', plan: p2.id, comp: cid2('Rate'), params: { rate: 99 }, note: 'x' });
  const tb3 = await call(k, 'POST', { action: 'tba', job: 'J9', decision: 'skip' });
  ok(cf3.code === 403 && fx3.code === 403 && tb3.code === 403, 'E2 ' + k + ' cannot confirm, fix or decide an Estimator TBA (403)', [cf3.code, fx3.code, tb3.code]);
}
const ofr = await call('office', 'POST', { action: 'read', person: 'u-office', name: 'Demo Worker 2', ref: REF, fileName: 'Offer.pdf' });
ok(ofr.code === 403, 'E3 the office cannot add a contract paper (CONTRACTADMIN: admins only)', ofr.code);
ok((await call('admin', 'GET', null, { all: '1' })).j.canAct === true, 'E4 an admin gets canAct true');
/* owner answer 2: the TBA decision (admin) is kept with its history */
const tb1 = await call('admin', 'POST', { action: 'tba', job: 'J9', jobName: 'Demo Fence', decision: 'assign', person: 'u-demo', personName: 'Demo Worker' });
const tb2 = await call('admin', 'POST', { action: 'tba', job: 'J9', decision: 'skip' });
const tbAll = (await call('admin', 'GET', null, { all: '1' })).j.tba;
ok(tb1.code === 200 && tb2.code === 200 && tbAll.J9.decision === 'skip' && tbAll.J9.history.length === 2 && tbAll.J9.jobName === 'Demo Fence' && tbAll.J9.by === 'Owner Demo', 'E5 Estimator TBA: an admin assigns, then skips — the latest decision rules, every change kept', tbAll);
ok((await call('admin', 'POST', { action: 'tba', job: 'J9', decision: 'assign' })).code === 400, 'E6 assigning needs a person');
AIM.ready = () => false;
const nk = await call('admin', 'POST', { action: 'read', person: 'u-demo', ref: REF });
ok(nk.code === 200 && nk.j.read.state === 'nokey' && after.length === 2, 'B16 no reader key → said plainly, nothing stored');
const src = fs.readFileSync(FNP, 'utf8');
ok(!/console\.(log|info|warn|error)/.test(src), 'B17 the server never logs (no pay in logs)');

console.log('C. the calculator');
const T = { id: 'ct', type: 'terms', quote: 'paid weekly', params: { worker_type: 'W-2', pay_frequency: 'weekly' } };
/* hourly + OT */
const H1 = [V({ effective: '2026-01-01', components: [C({ id: 'h', type: 'hourly', quote: '$20.00 per hour, 1.5x over 40', page: 1, params: { rate: 20, ot_multiplier: 1.5, ot_after_weekly: 40 } }), C(T)] })];
const days5 = (start, h) => Array.from({ length: 5 }, (_, i) => ({ date: new Date(Date.parse(start + 'T12:00:00Z') + i * 864e5).toISOString().slice(0, 10), hours: h }));
const r1 = PP.calc(H1, { from: '2026-12-07', to: '2026-12-13', days: days5('2026-12-07', 9) });
ok(near(sum(r1), 40 * 20 + 5 * 30) && r1.lines.find(l => l.ot).why.includes('5 overtime hours × $20.00 × 1.5'), 'C1 hourly: 45 h in a week → 40 × $20 + 5 × $30, each with its why', r1.lines);
ok(r1.lines.every(l => /\$20\.00 per hour/.test(l.words)), 'C2 every line cites the contract words');
/* probation → raise on a date */
const PR = [V({ effective: '2026-01-01', components: [C({ id: 'p', type: 'hourly', quote: 'probation $20.00 per hour, 1.5x over 40', params: { rate: 20, ot_multiplier: 1.5, ot_after_weekly: 40 }, end: '2026-12-09' }),
  C({ id: 'r', type: 'hourly', quote: 'after probation $22.00 per hour, 1.5x over 40', params: { rate: 22, ot_multiplier: 1.5, ot_after_weekly: 40 }, effective: '2026-12-10' })] })];
const r2 = PP.calc(PR, { from: '2026-12-07', to: '2026-12-13', days: days5('2026-12-07', 8) });
ok(near(sum(r2), 3 * 8 * 20 + 2 * 8 * 22), 'C3 probation → raise on 12/10: Mon–Wed at $20, Thu–Fri at $22', r2.lines);
const RA = [V({ effective: '2026-01-01', components: [C({ id: 'h', type: 'hourly', quote: '$20.00 per hour', params: { rate: 20, exempt: true } }), C({ id: 'x', type: 'raise', quote: 'raise to $25.00 per hour effective 12/10', params: { applies_to: 'hourly', rate: 25 }, effective: '2026-12-10' })] })];
const r2b = PP.calc(RA, { from: '2026-12-07', to: '2026-12-13', days: days5('2026-12-07', 8) });
ok(near(sum(r2b), 24 * 20 + 16 * 25) && r2b.lines.some(l => /raise/.test(l.why)), 'C4 a raise component on a date changes the rate from that day (cited)', r2b.lines);
/* salary split by a raise version (versioning by date: a raise letter amends only the salary) */
const SAL = [V({ version: 1, effective: '2026-01-01', components: [C({ id: 's', type: 'salary', quote: '$52,000 per year', params: { annual: 52000, exempt: true } }), C({ id: 'a', type: 'allowance', quote: 'phone $50 per pay period', params: { amount: 50, per: 'period', kind: 'phone' } }), C(T)] }),
  V({ id: 'v2', version: 2, kind: 'amends', effective: '2026-12-10', components: [C({ id: 's', type: 'salary', quote: 'raised to $62,400 per year', params: { annual: 62400, exempt: true } })] })];
const r3 = PP.calc(SAL, { from: '2026-12-07', to: '2026-12-13' });
ok(near(sum(r3, 'salary'), Math.round(52000 / 52 * 3 / 7 * 100) / 100 + Math.round(62400 / 52 * 4 / 7 * 100) / 100), 'C5 salary: 3 days of v1, 4 days of the v2 raise letter, ÷ 52 weekly (contract)', r3.lines);
ok(r3.lines.some(l => l.type === 'allowance' && near(l.amount, 50)), 'C6 the raise letter changes only the salary — the phone allowance from v1 still applies');
const SAL3 = SAL.concat([V({ id: 'v3', version: 3, kind: 'replaces', effective: '2026-12-12', components: [C({ id: 'd', type: 'day_rate', quote: '$300 per day', params: { rate: 300 } })] })]);
const r3b = PP.calc(SAL3, { from: '2026-12-14', to: '2026-12-20', daysWorked: ['2026-12-14', '2026-12-15'] });
ok(near(sum(r3b), 600) && !r3b.lines.some(l => l.type === 'allowance' || l.type === 'salary'), 'C7 a new full contract replaces everything before it from its date (day rate 2 days = $600)', r3b.lines);
/* day rate · piece · per diem · allowance · mileage */
const MIX = [V({ effective: '2026-01-01', components: [C({ id: 'd', type: 'day_rate', quote: '$250 per day', params: { rate: 250 } }), C({ id: 'pc', type: 'piece_rate', quote: '$45 per square', params: { rate: 45, unit: 'square' } }),
  C({ id: 'pd', type: 'per_diem', quote: '$50 per day', params: { rate: 50, per: 'day_worked' } }), C({ id: 'al', type: 'allowance', quote: 'truck $300 per month', params: { amount: 300, per: 'month', kind: 'vehicle' } }),
  C({ id: 'mi', type: 'mileage', quote: '$0.67 per mile', params: { rate: 0.67 } }), C(T)] })];
const r4 = PP.calc(MIX, { from: '2026-12-07', to: '2026-12-13', daysWorked: ['2026-12-07', '2026-12-08', '2026-12-09'], units: [{ unit: 'squares', qty: 30 }], miles: 120 });
ok(near(sum(r4, 'day_rate'), 750) && near(sum(r4, 'piece_rate'), 1350) && near(sum(r4, 'per_diem'), 150) && near(sum(r4, 'mileage'), 80.4), 'C8 day rate 3 × $250, 30 squares × $45, per diem 3 × $50, 120 mi × $0.67', r4.lines);
ok(sum(r4, 'allowance') === 0 && r4.info.some(n => /\$300\.00 a month — paid on the first payroll of December 2026/.test(n)), 'C9 owner answer 3: a monthly allowance is not split — the check paid 12/13 is not the first of December, so none (said why)', [r4.lines, r4.info]);
const r4m = PP.calc(MIX, { from: '2026-11-23', to: '2026-11-29', payDate: '2026-12-04', daysWorked: ['2026-11-24'] });
ok(near(sum(r4m, 'allowance'), 300) && /once a month, in full, on the first payroll of December 2026/.test(r4m.lines.find(l => l.type === 'allowance').why) && r4m.firstOfMonth === true, 'C9b the first payroll of the month (pay date 12/04, the week before was paid in November) pays the whole $300', r4m.lines);
const MIXB = [V({ effective: '2026-01-01', components: [C({ id: 'al', type: 'allowance', quote: 'phone $80 per month', params: { amount: 80, per: 'month' } }), C({ id: 'mb', type: 'bonus', quote: '$200 bonus per month', params: { kind: 'fixed', amount: 200, per: 'month' } }), C({ id: 'tb', type: 'terms', quote: 'paid biweekly', params: { pay_frequency: 'biweekly' } })] })];
const mb1 = PP.calc(MIXB, { from: '2026-12-21', to: '2027-01-03', payDate: '2027-01-08' }), mb2 = PP.calc(MIXB, { from: '2027-01-04', to: '2027-01-17', payDate: '2027-01-22' });
ok(near(mb1.total, 280) && mb2.total === 0 && mb2.info.length === 2, 'C9c biweekly: the 1/08 check pays the $80 allowance + $200 monthly bonus in full; the 1/22 check pays neither (once a month)', [mb1.lines, mb2.info]);
const r4b = PP.calc(MIX, { from: '2026-12-07', to: '2026-12-13', daysWorked: ['2026-12-07'] });
ok(r4b.notes.some(n => /squares|square/.test(n)) && r4b.notes.some(n => /miles/.test(n)), 'C10 units / miles not entered → "could not figure", never a guess', r4b.notes);
/* commission */
const JOBS = [{ id: 'J1', name: 'Demo Roof', roles: ['sold'], contract: 20000, gp: 6000, signedAt: '2026-11-01', completedAt: '2026-12-08', collections: [{ date: '2026-11-02', amount: 5000 }, { date: '2026-12-09', amount: 15000 }] },
  { id: 'J2', name: 'Demo Deck', roles: ['pm'], contract: 10000, gp: 3000, signedAt: '2026-12-08', completedAt: '', collections: [{ date: '2026-12-10', amount: 4000 }] },
  { id: 'J3', name: 'Other Bath', roles: [], contract: 8000, gp: 2000, signedAt: '2026-12-08', completedAt: '2026-12-09', collections: [] }];
const CM = (params, extra) => [V(Object.assign({ effective: '2026-01-01', components: [C({ id: 'cm', type: 'commission', quote: 'commission ' + params.pct + '%', params })] }, extra || {}))];
const c1 = PP.calc(CM({ pct: 5, basis: 'gross_profit', jobs: 'sold', earned: 'completed' }), { from: '2026-12-07', to: '2026-12-13', jobs: JOBS });
ok(near(sum(c1), 300) && /Demo Roof completed 2026-12-08/.test(c1.lines[0].why), 'C11 5% of GP on jobs they SOLD, earned at completion → $300 on Demo Roof (role field, not the PM job, not someone else\'s)', c1.lines);
const c2 = PP.calc(CM({ pct: 3, basis: 'contract', jobs: 'pm', earned: 'collected' }), { from: '2026-12-07', to: '2026-12-13', jobs: JOBS });
ok(near(sum(c2), 120) && c2.pending.some(p => p.job === 'J2' && near(p.amount, 180) && /as the customer pays/.test(p.trigger)), 'C12 3% of cash collected on PM jobs: $120 now; $180 pending "earned as the customer pays"', [c2.lines, c2.pending]);
const c3 = PP.calc(CM({ pct: 10, basis: 'contract', jobs: 'sold_or_pm', earned: 'signed', pay_when: 'paid_in_full' }), { from: '2026-12-07', to: '2026-12-13', jobs: JOBS.map(j => Object.assign({}, j, { paidInFullAt: j.id === 'J1' ? '2026-12-09' : '' })) });
ok(near(sum(c3), 2000) && c3.pending.some(p => p.job === 'J2' && /paid in full/.test(p.trigger)), 'C13 earned at signing, paid once paid in full: J1 paid in full this week → $2,000; J2 pending with the trigger', [c3.lines, c3.pending]);
/* owner answer 4: commission on gross profit is paid when the customer pays — per payment, in proportion */
const GPC = CM({ pct: 5, basis: 'gross_profit', jobs: 'sold' });
const g1 = PP.calc(GPC, { from: '2026-12-07', to: '2026-12-13', jobs: JOBS });
ok(near(sum(g1), 225) && /\$6,000\.00 gross profit × \$15,000\.00 collected 2026-12-09 ÷ \$20,000\.00 contract/.test(g1.lines[0].why) && !g1.pending.some(p => p.job === 'J1'), 'C11b GP commission as collected: 5% × $6,000 GP × $15,000 paid ÷ $20,000 = $225 (the November $5,000 was paid in its own period); nothing left pending', [g1.lines, g1.pending]);
const g2 = PP.calc(GPC, { from: '2026-10-26', to: '2026-11-08', jobs: JOBS });
ok(near(sum(g2), 75) && g2.pending.some(p => p.job === 'J1' && near(p.amount, 225)), 'C11c a partial payment pays a partial commission: $5,000 of $20,000 → $75; $225 waits for the rest', [g2.lines, g2.pending]);
const g3 = PP.calc(GPC, { from: '2026-12-14', to: '2026-12-20', jobs: [Object.assign({}, JOBS[0], { collections: JOBS[0].collections.concat([{ date: '2026-12-16', amount: -2000 }]) })] });
ok(near(sum(g3), -30) && /refund \/ chargeback \$2,000\.00/.test(g3.lines[0].why) && g3.pending.some(p => near(p.amount, 30)), 'C11d a $2,000 refund / chargeback reverses its share: −$30, and $30 is pending again', [g3.lines, g3.pending]);
const g4 = PP.calc(CM({ pct: 3, basis: 'contract', jobs: 'sold', earned: 'collected' }), { from: '2026-12-14', to: '2026-12-20', jobs: [Object.assign({}, JOBS[0], { collections: [{ date: '2026-12-16', amount: -1000 }] })] });
ok(near(sum(g4), -30), 'C11e a refund also reverses commission on cash collected (3% × −$1,000)', g4.lines);
ok(/as the customer pays \(company rule/.test(PP.ruleText(GPC[0].components[0])), 'C11f the rule text says GP commission is paid as the customer pays');
const c4 = PP.calc(CM({ pct: 5, basis: 'gross_profit', jobs: 'sold', earned: 'completed' }), { from: '2026-12-07', to: '2026-12-13', jobs: [Object.assign({}, JOBS[0], { gp: null })] });
ok(c4.lines.length === 0 && c4.notes.some(n => /gross profit is not entered/.test(n)), 'C14 GP not entered → not figured (said), never guessed');
/* open question blocks; unconfirmed never used */
const blocked = CM({ pct: 5, basis: 'gross_profit', jobs: 'sold', earned: 'completed' }, { questions: [{ id: 'q1', q: 'How is profit figured?', compId: 'cm', answer: '' }] });
const c5 = PP.calc(blocked, { from: '2026-12-07', to: '2026-12-13', jobs: JOBS });
ok(c5.lines.length === 0 && c5.notes.some(n => /waiting on your answer/.test(n)), 'C15 a part with an open "Needs your answer" question is not used', c5.notes);
blocked[0].questions[0].answer = 'contract minus materials, labor, subs'; blocked[0].questions[0].by = 'Owner Demo';
ok(near(sum(PP.calc(blocked, { from: '2026-12-07', to: '2026-12-13', jobs: JOBS })), 300), 'C16 answered → used');
const unconf = [V({ effective: '2026-01-01', components: [Object.assign(C({ id: 'h', type: 'hourly', quote: '$20.00 per hour', params: { rate: 20, exempt: true } }), { confirm: null })] })];
ok(PP.calc(unconf, { from: '2026-12-07', to: '2026-12-13', days: days5('2026-12-07', 8) }).lines.length === 0, 'C17 nothing the reader returned is used until an admin confirms it');
const noDate = [V({ effective: '', components: [C({ id: 'h', type: 'hourly', quote: '$20.00 per hour', params: { rate: 20, exempt: true } })] })];
ok(PP.calc(noDate, { from: '2026-12-07', to: '2026-12-13', days: days5('2026-12-07', 8) }).lines.length === 0, 'C18 a version without an effective date is not used');
const archived = [V({ effective: '2026-01-01', status: 'archived', components: [C({ id: 'h', type: 'hourly', quote: '$20.00 per hour', params: { rate: 20, exempt: true } })] })];
ok(PP.calc(archived, { from: '2026-12-07', to: '2026-12-13', days: days5('2026-12-07', 8) }).lines.length === 0, 'C19 an archived version is kept but never used');
/* tiered */
const TI = (mode) => [V({ effective: '2026-01-01', components: [C({ id: 'tc', type: 'tiered_commission', quote: '5% on the first $50,000, 7% from $50,000 to $100,000, 10% over $100,000', params: { basis: 'contract', jobs: 'sold', earned: 'signed', mode, measure: 'year', tiers: [{ from: 0, to: 50000, pct: 5 }, { from: 50000, to: 100000, pct: 7 }, { from: 100000, pct: 10 }] } })] })];
const TJ = [{ id: 'T1', name: 'Demo Big', roles: ['sold'], contract: 40000, signedAt: '2026-12-08' }];
const t1 = PP.calc(TI('marginal'), { from: '2026-12-07', to: '2026-12-13', jobs: TJ, tierPrior: { tc: 30000 } });
ok(near(sum(t1), 20000 * 0.05 + 20000 * 0.07) && /\$20,000.00 × 5% \+ \$20,000.00 × 7%/.test(t1.lines[0].why), 'C20 tiered (bands): $30k already this year + $40k → $20k at 5% + $20k at 7%', t1.lines);
const t2 = PP.calc(TI('whole'), { from: '2026-12-07', to: '2026-12-13', jobs: TJ, tierPrior: { tc: 70000 } });
ok(near(sum(t2), 4000), 'C21 tiered (whole): $110k reached → 10% on this period\'s $40k', t2.lines);
/* draw */
const DR = (recoverable) => [V({ effective: '2026-01-01', components: [C({ id: 'cm', type: 'commission', quote: '10% of contract', params: { pct: 10, basis: 'contract', jobs: 'sold', earned: 'signed' } }), C({ id: 'dr', type: 'draw', quote: '$1,000 per week draw', params: { amount: 1000, per: 'period', recoverable } })] })];
const DJ = c => [{ id: 'D1', name: 'Demo Job', roles: ['sold'], contract: c, signedAt: '2026-12-08' }];
const d1 = PP.calc(DR(true), { from: '2026-12-07', to: '2026-12-13', jobs: DJ(4000), drawBalance: 0 });
ok(near(d1.total, 1000) && near(d1.drawBalance, 600), 'C22 draw: $400 commission < $1,000 draw → $600 top-up; recoverable → $600 owed back', [d1.lines, d1.drawBalance]);
const d2 = PP.calc(DR(true), { from: '2026-12-14', to: '2026-12-20', jobs: [{ id: 'D2', name: 'Demo Big', roles: ['sold'], contract: 25000, signedAt: '2026-12-15' }], drawBalance: 600 });
ok(near(d2.total, 2500 - 600) && near(d2.drawBalance, 0) && d2.lines.some(l => l.amount === -600 && /paid back/.test(l.why)), 'C23 next week $2,500 commission → $600 of the earlier draw recovered', [d2.lines, d2.drawBalance]);
const d3 = PP.calc(DR(false), { from: '2026-12-07', to: '2026-12-13', jobs: DJ(4000), drawBalance: 0 });
ok(near(d3.total, 1000) && near(d3.drawBalance, 0), 'C24 a non-recoverable draw is never owed back');
/* minimum · cap · holdback · clawback */
const MC = [V({ effective: '2026-01-01', components: [C({ id: 'cm', type: 'commission', quote: '10% of contract', params: { pct: 10, basis: 'contract', jobs: 'sold', earned: 'signed' } }),
  C({ id: 'mn', type: 'minimum', quote: 'guaranteed $800 per week', params: { amount: 800, per: 'week' } }), C({ id: 'cp', type: 'cap', quote: 'commission capped at $3,000 per pay period', params: { amount: 3000, applies_to: 'commission' } })] })];
ok(near(PP.calc(MC, { from: '2026-12-07', to: '2026-12-13', jobs: DJ(5000) }).total, 800), 'C25 guaranteed minimum: $500 earned → $300 more to reach $800');
const cap = PP.calc(MC, { from: '2026-12-07', to: '2026-12-13', jobs: DJ(50000) });
ok(near(cap.total, 3000) && cap.lines.some(l => l.type === 'cap' && near(l.amount, -2000)), 'C26 cap: $5,000 commission capped at $3,000', cap.lines);
const HB = [V({ effective: '2026-01-01', components: [C({ id: 'cm', type: 'commission', quote: '10% of contract', params: { pct: 10, basis: 'contract', jobs: 'sold', earned: 'signed' } }), C({ id: 'hb', type: 'holdback', quote: '20% held back until 30 days after completion', params: { pct: 20, release_days: 30 } }),
  C({ id: 'cb', type: 'clawback', quote: 'callbacks within 60 days of completion forfeit 100% of the commission', params: { days: 60, pct: 100 } })] })];
const hb = PP.calc(HB, { from: '2026-12-07', to: '2026-12-13', jobs: DJ(10000), allJobs: [{ id: 'OLD', name: 'Demo Old', completedAt: '2026-11-01' }, { id: 'OLD2', name: 'Demo Older', completedAt: '2026-08-01' }],
  callbacks: [{ jobId: 'OLD', date: '2026-12-09', paidCommission: 450 }, { jobId: 'OLD2', date: '2026-12-09', paidCommission: 999 }] });
ok(hb.lines.some(l => l.type === 'holdback' && near(l.amount, -200)) && hb.pending.some(p => p.type === 'holdback' && near(p.amount, 200) && /30 days/.test(p.trigger)), 'C27 holdback: 20% of $1,000 held, listed as pending with the release trigger', [hb.lines, hb.pending]);
ok(hb.lines.some(l => l.type === 'clawback' && near(l.amount, -450) && /38 days after completion/.test(l.why)) && !hb.lines.some(l => near(l.amount, -999)), 'C28 clawback: callback 38 days after completion takes back $450; one 130 days after does not', hb.lines);
/* bonuses */
const BO = [V({ effective: '2026-01-01', components: [C({ id: 'rb', type: 'bonus', quote: 'retention bonus $1,000 on 2026-12-10 and $2,000 on 2027-06-10', params: { kind: 'retention', dates: [{ date: '2026-12-10', amount: 1000 }, { date: '2027-06-10', amount: 2000 }] } }),
  C({ id: 'pb', type: 'bonus', quote: '$500 bonus when 95% on-time completion', params: { kind: 'performance', amount: 500, target_metric: 'on-time %', target_value: 95 } })] })];
const b1 = PP.calc(BO, { from: '2026-12-07', to: '2026-12-13', metrics: { 'on-time %': 97 } });
ok(near(sum(b1), 1500) && b1.pending.some(p => near(p.amount, 2000) && /2027-06-10 if still employed/.test(p.trigger)), 'C29 retention vests 12/10 ($1,000) + performance met ($500); the 2027 vest is pending', [b1.lines, b1.pending]);
const b2 = PP.calc(BO, { from: '2026-12-07', to: '2026-12-13', employed: false });
ok(sum(b2) === 0 && b2.pending.some(p => /on-time/.test(p.trigger)), 'C30 not employed on the vest date → not paid; performance with no result entered → pending, not paid');
/* split pay */
const SP = [V({ effective: '2026-01-01', components: [C({ id: 'h', type: 'hourly', quote: '$18.00 per hour, 1.5x over 40', params: { rate: 18, ot_multiplier: 1.5, ot_after_weekly: 40 } }), C({ id: 'cm', type: 'commission', quote: '2% of contract on jobs sold, earned when signed', params: { pct: 2, basis: 'contract', jobs: 'sold', earned: 'signed' } }), C(T)] })];
const sp = PP.calc(SP, { from: '2026-12-07', to: '2026-12-13', days: days5('2026-12-07', 8), jobs: DJ(30000) });
ok(near(sp.total, 40 * 18 + 600) && sp.lines.length === 2, 'C31 split pay: 40 h × $18 + 2% of a $30,000 sale = $1,320', sp.lines);
/* mismatch */
const w1 = PP.compare(sp, { gross: 720 }, { hourlyRate: 17, payType: 'hourly' });
ok(w1.some(x => /\$720\.00 gross — the contract works out to \$1,320\.00/.test(x)) && w1.some(x => /\$17\.00\/hr — the contract says \$18\.00\/hr/.test(x)), 'C32 mismatch warnings: the check vs the contract, the Payroll setup rate vs the contract', w1);
ok(PP.compare(sp, { gross: 1320 }, { hourlyRate: 18, payType: 'hourly' }).length === 0, 'C33 no warning when they agree');
ok(PP.compare(sp, { gross: 1320 }, { hourlyRate: 18, payType: 'contractor_1099' }).some(x => /W-2/.test(x)), 'C34 the contract says W-2 but Payroll pays 1099 → warned');
ok(PP.profileCheck(SP, { hourlyRate: 17 }, '2026-12-11').length === 1, 'C35 the profile page check: Payroll setup $17 vs contract $18');
/* summary */
const sm = PP.summary(blocked, 'Demo Worker', '2026-12-11');
ok(sm.title === 'How we pay Demo Worker and why' && sm.now[0].answers[0].includes('contract minus materials') && /commission 5%/.test(sm.now[0].words) && sm.versions.length === 1, 'C36 "How we pay Demo Worker and why": the rule, the words, the admin\'s answer', sm);
ok(PP.canSee({ role: 'Admin' }) && PP.canSee({ role: 'owner' }) && PP.canSee({ role: 'Office Manager' }) && PP.canSee({ role: 'staff', profile: 'office' }) && PP.canSee({ email: 'office@example.test' }) && !PP.canSee({ role: 'Project Manager' }) && !PP.canSee({ role: 'crew' }) && !PP.canSee({ role: 'admin', marketing: true }), 'C37 owner answer 1: admins AND the office see payroll from contracts (by role); PM / crew / Marketing do not');
ok(PP.canAct({ role: 'Admin' }) && !PP.canAct({ role: 'Office Manager' }) && !PP.canAct({ role: 'Office Admin' }) && !PP.canAct({ email: 'office@example.test', office: true }), 'C38 confirming / deciding stays with admins (the office cannot)');
/* owner answer 2: estimator TBA */
const U = { id: 'u1', email: 'est@example.test', name: 'Demo Estimator' };
ok(PP.jobRoles({ id: 'a', estimator: 'Demo Estimator' }, U).includes('sold') && PP.jobRoles({ id: 'b', estimatorEmail: 'est@example.test' }, U).includes('sold'), 'E7 the estimator on the job gets the estimator commission (by the job\'s estimator field)');
ok(!PP.jobRoles({ id: 'c', soldByEmail: 'est@example.test', soldById: 'u1' }, U).includes('sold') && !PP.jobRoles({ id: 'd', estimator: 'Someone Else', soldByEmail: 'est@example.test' }, U).includes('sold'), 'E8 never a fall-back to sold-by: no estimator → not theirs; another estimator → not theirs');
ok(PP.jobRoles({ id: 'c' }, U, { c: { decision: 'assign', person: 'u1' } }).includes('sold') && !PP.jobRoles({ id: 'c' }, U, { c: { decision: 'skip' } }).includes('sold'), 'E9 a job with no estimator counts only once an admin assigns it to that person; skipped → nobody');
const TJOBS = [{ id: 'N1', name: 'Demo Fence', noEstimator: true, contract: 10000, gp: 3000, collections: [{ date: '2026-12-09', amount: 4000 }] }, { id: 'N2', name: 'Quiet Job', noEstimator: true, collections: [{ date: '2026-10-01', amount: 100 }] }, { id: 'N3', name: 'Has Est', noEstimator: false, collections: [{ date: '2026-12-09', amount: 100 }] }];
const tl = PP.estimatorTba(TJOBS, '2026-12-07', '2026-12-13', {});
ok(tl.length === 1 && tl[0].job === 'N1' && tl[0].label === 'Estimator TBA — owner assigns' && /needs an admin decision/.test(tl[0].status) && /\$4,000\.00 collected/.test(tl[0].why), 'E10 the payroll draft lists "Estimator TBA — owner assigns" for a job with no estimator and money in the period — needs an admin decision', tl);
const tl2 = PP.estimatorTba(TJOBS, '2026-12-07', '2026-12-13', { N1: { decision: 'assign', person: 'u1', personName: 'Demo Estimator', by: 'Owner Demo' } });
ok(/assigned to Demo Estimator by Owner Demo/.test(tl2[0].status), 'E11 once decided the line says who and by whom');
const tc0 = PP.calc(GPC, { from: '2026-12-07', to: '2026-12-13', jobs: [], allJobs: TJOBS });
ok(tc0.total === 0, 'E12 an unassigned TBA job is never paid automatically (not in anyone\'s jobs)');
const tc1 = PP.calc(GPC, { from: '2026-12-07', to: '2026-12-13', jobs: [Object.assign({}, TJOBS[0], { roles: ['sold'], estimatorAssigned: { by: 'Owner Demo', at: AT } })] });
ok(near(tc1.total, 60) && /estimator assigned by Owner Demo 2026-12-11/.test(tc1.lines[0].why), 'E13 assigned by an admin → paid as collected (5% × $3,000 × $4,000 ÷ $10,000 = $60), the why says who assigned it', tc1.lines);
/* the ADP hand-off */
const adp = PP.adpHandoff(sp), adp2 = PP.adpHandoff(r4m);
ok(adp.regHours === 40 && near(adp.hourlyAmount, 720) && near(adp.commission, 600) && adp2.allowance === 300 && adp2.notes.some(n => /ADP earnings code/.test(n)) && near(adp2.days, 1), 'E14 the ADP hand-off: hours, commission, allowance (code picked by the admin) — the CRM figures, ADP pays', [adp, adp2]);
const LIBT = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/payplan.js'), 'utf8');
ok(!/fetch\(|sendPay|\bach\b|wire transfer/i.test(LIBT.slice(LIBT.indexOf('function adpHandoff'), LIBT.indexOf('function isMkt'))), 'E15 the hand-off only figures numbers — it sends nothing');

console.log('D. the page patch');
const tail = fs.readFileSync(path.join(BUILD, 'tools/paycontract_tail.js'), 'utf8'), lib = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/payplan.js'), 'utf8');
const NEW = tail + lib + src;
ok(!/\b(alert|confirm|prompt)\s*\(/.test(NEW.replace(/data-pc-confirm|action: 'confirm'|'confirm'/g, '')), 'D1 no alert / confirm / prompt in the new code');
ok(!/setInterval|setTimeout\s*\(/.test(tail + lib), 'D2 no timers in the screens or the rules (the server is asked only when a screen opens or an admin taps)');
ok(!/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1e3a5f|#0a1628/i.test(tail), 'D3 no navy in the new staff screens');
ok(!/claude-|opus|sonnet|haiku|gpt-/i.test(NEW), 'D4 no model names in the new code');
ok(!/sk-ant|eyJhbGci|service_role\s*[:=]\s*['"]/i.test(NEW), 'D5 no secrets in the new files');
ok(/isAdmin\(\)/.test(tail) && /_gcPayrollIsAdmin/.test(tail) && /_gcPayrollCanSee/.test(tail) && /canConfirm = adm &&/.test(tail) && !/Nick|Wesley|Gray\b/.test(tail + src), 'D6 the screens: seen by the payroll rule (admins + the office), actions by the admin role (never a name)');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'paycontract-'));
try {
  const idx = path.join(tmp, 'index.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), idx);
  const before = fs.readFileSync(idx, 'utf8');
  if (before.includes('__GC_PATCH_PAYCONTRACT__')) { ok(true, 'D7 index.html already carries the patch'); }
  else {
    const o1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_PAYCONTRACT.py'), idx]).toString().trim(), o2 = execFileSync('python3', [path.join(BUILD, 'tools/patch_PAYCONTRACT.py'), idx]).toString().trim();
    const out = fs.readFileSync(idx, 'utf8');
    ok(o1 === 'patched PAYCONTRACT' && o2 === 'already patched', 'D7 the patch applies once, then says "already patched"', [o1, o2]);
    ok(out.includes('<script id="gc-patch-payplan">') && out.includes('_gcPcMount') && out.includes('_gcPcRun') && out.split('__GC_PATCH_PAYCONTRACT__').length === 2, 'D8 the rules, the profile card and the run view are in the page');
  }
  const out = fs.readFileSync(idx, 'utf8');
  ok(/\+\(window\._gcPayContract && P\.canSee\(\) \? '<div id="_gcPcMount">/.test(out), 'D9 the profile card\'s place is drawn for admins and the office (the payroll rule)');
  const o3 = execFileSync('python3', [path.join(BUILD, 'tools/patch_PAYCONTRACT.py'), idx]).toString().trim();
  ok(o3 === 'already patched', 'D10 a rerun on the patched page says "already patched"', o3);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
