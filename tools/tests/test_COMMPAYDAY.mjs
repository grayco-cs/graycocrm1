// test_COMMPAYDAY.mjs [build-dir] — patch COMMPAYDAY. Owner: "Commission comes on the next real payday for adp turn in by
// Wednesday paid next Friday if that falls on the same week and the following if it's the next week."
// patch PAYREL (owner 12/28): the paydays are the 1st and the 15th; the approval Wednesday before a payday is the last day to turn one in.
// Before that: a staff (W-2) commission is paid on the first biweekly payday Friday whose Wednesday cut-off (2 days before) is on or after the
// day it was turned in. A 1099 contractor keeps the weekly rule (that week's Friday). Sub bills are unchanged.
// Made-up people and dates only; nothing leaves this computer.
//   A. the pay calendar used here (an admin-set first period start → known paydays)
//   B. staff: Mon–Wed of a payday week → that Friday; Mon–Wed of an off week → next Friday; Thu–Sat → from next Wednesday
//   C. a saved check-run setting "weeks after = 1" (shared with sub check runs) never moves a staff commission
//   D. a 1099 contractor → that week's Friday; a sub bill (no person) keeps the saved check-run timing
//   E. the explanation words; staff screens with no person (the Pay structures sample, a job's commission) show the payday
//   F. every caller in index.html hands (turned-in date, person) in that order; the old (name, period end) copy never wins
//   G. copies in sync, no alert / confirm / prompt, the patch is idempotent
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import os from 'os';
import { execFileSync } from 'child_process';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..'));
let pass = 0, fail = 0;
const out = (...a) => process.stdout.write(a.join(' ') + '\n');
const ok = (c, m, info) => { if (c) { pass++; out('  ✓ ' + m); } else { fail++; out('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 300) : '')); } };
const tryIt = (f, d) => { try { return f(); } catch (e) { return d === undefined ? { error: String(e && e.message || e) } : d; } };

const html = fs.readFileSync(BUILD + '/index.html', 'utf8');
const PR = require(BUILD + '/netlify/functions/_lib/payreview.js');
const ANCHOR = '2026-12-24';            /* a Thursday: work weeks Thu–Wed, the first period paid Friday 2027-01-08 */
const dow = d => new Date(d + 'T12:00:00Z').getUTCDay();

function block(marker){
  const i = html.indexOf(marker); if (i < 0) return '';
  const a = html.lastIndexOf('<script', i), b = html.indexOf('</script>', i);
  return html.slice(html.indexOf('>', a) + 1, b);
}
const PAYRULES = block("if(window.__GC_PAYRULES__) return;");
const NPF = block('__GC_NOPAYFRIDAY__ — patch NOPAYFRIDAY');

function page(opts){
  const store = Object.assign({ gc_pay_anchor: JSON.stringify({ payAnchorStart: ANCHOR, payAnchorConfirmed: true }) }, opts.ls || {});
  const dialogs = [];
  const stub = () => ({ style: {}, remove(){}, appendChild(){}, setAttribute(){}, querySelector: () => null, querySelectorAll: () => [] });
  const doc = { hidden: true, createElement: stub, head: { appendChild(){} }, body: { appendChild(){}, classList: { add(){} } },
    querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
  const W = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: doc, console: { log(){}, warn(){} }, setTimeout: () => 0, setInterval: () => 0, clearInterval(){}, fetch: () => Promise.reject(new Error('no network')),
    alert: m => dialogs.push(['alert', m]), confirm: m => { dialogs.push(['confirm', m]); return false; }, prompt: m => { dialogs.push(['prompt', m]); return null; },
    Intl, Date, JSON, Math, Promise, Object, Array, String, Number, RegExp, isNaN, isFinite, parseFloat, parseInt };
  W.window = W;
  W._crm = { users: opts.users || [], projects: [] };
  W.__GC_PAY = { canSee: () => true, isAdmin: () => true, profiles: async () => [], saveProfiles: async () => true, settings: async () => ({}) };
  const ctx = vm.createContext(W);
  const run = (src, name) => { try { vm.runInContext(src, ctx, { filename: name }); } catch (e) { out('    (' + name + ' did not run: ' + String(e && e.message || e).slice(0, 160) + ')'); } };
  run(fs.readFileSync(BUILD + '/paydays-core.js', 'utf8'), 'paydays-core.js'); run(fs.readFileSync(BUILD + '/payreview-core.js', 'utf8'), 'payreview-core.js');
  if (PAYRULES) run(PAYRULES, 'payrules');
  if (NPF) run(NPF, 'nopayfriday');
  run(fs.readFileSync(BUILD + '/payreview-ui.js', 'utf8'), 'payreview-ui.js'); run(fs.readFileSync(BUILD + '/tools/oweonce_block.js', 'utf8'), 'oweonce');
  return { W, store, dialogs };
}
const USERS = [{ id: 'U1', name: 'Pat Demo', role: 'Project Manager' }, { id: 'U2', name: 'Ola Office', role: 'Office Manager' },
  { id: 'U3', name: 'Cy Contract', role: 'Project Manager', payType: 'contractor_1099' }];

out('A. the pay calendar');
const pg = page({ users: USERS });
ok(tryIt(() => pg.W._gcPayPeriodFor('2026-12-28').payday, '') === '2026-12-31' && tryIt(() => pg.W._gcPayPeriodFor('2027-01-09').payday, '') === '2027-01-15', 'A1 the page: paydays Thu 2026-12-31 and Fri 2027-01-15');
/* turned in → expected staff payday */
const CASES = [
  ['2026-12-28', '2026-12-31', 'Mon before New Year'], ['2026-12-30', '2026-12-31', 'the approval Wednesday of Dec 31'], ['2026-12-31', '2027-01-15', 'the payday itself'],
  ['2027-01-05', '2027-01-15', 'the first week of January'], ['2027-01-13', '2027-01-15', 'the approval Wednesday'], ['2027-01-14', '2027-02-01', 'Thu after it'], ['2027-01-15', '2027-02-01', 'the payday Friday'],
  ['2027-01-27', '2027-02-01', 'the Wednesday of the week before a Monday payday'], ['2027-01-28', '2027-02-12', 'Thu after it'], ['2027-02-10', '2027-02-12', 'the Wednesday before Fri Feb 12 (Feb 15 is a holiday)']
];
/* the same, worked out on its own: the 1st or the 15th or the business day before; its approval is the last Wednesday whose work week was over and before the payday */
const PDT = require(BUILD + '/netlify/functions/_lib/paydate.js'), ruleOf = t => { for (let m = 0; m < 4; m++) for (const g of ['01', '15']) { const x = PDT.adjust(['2027-01-', '2027-02-', '2027-03-', '2027-04-'][m] + g); let w = PR.addDays(x, -1); while (dow(w) !== 3) w = PR.addDays(w, -1); if (w >= t) return x; } };
ok(CASES.every(c => ruleOf(c[0]) === c[1]), 'A3 the expected dates below match the owner\'s rule worked out on its own', CASES.filter(c => ruleOf(c[0]) !== c[1]).map(c => [c, ruleOf(c[0])]));

function staffBlock(label, W){
  CASES.forEach(([t, want, what]) => {
    const r = tryIt(() => W._gcCommissionPayDate(t, 'Pat Demo'));
    ok(r && r.payDate === want, label + ' ' + what + ': turned in ' + t + ' → paid ' + want, r && (r.payDate || r.error));
  });
}
out('B. a staff member (W-2), nothing saved');
staffBlock('B', pg.W);

out('C. with the sub check-run setting "weeks after = 1" saved');
const pgC = page({ users: USERS, ls: { gc_checkrun_settings: JSON.stringify({ cutoffDay: 3, payDay: 5, weeksAfter: 1 }) } });
staffBlock('C', pgC.W);
const office = tryIt(() => pgC.W._gcCommissionPayDate('2027-01-05', 'Ola Office'));
ok(office.payDate === '2027-01-15', 'C-office another W-2 (office) turned in Tue 2027-01-05 → 2027-01-15', office);

out('D. 1099 and subs');
[['2027-01-05', '2027-01-08'], ['2027-01-12', '2027-01-15'], ['2027-01-07', '2027-01-15']].forEach(([t, want]) => {
  const a = tryIt(() => pg.W._gcCommissionPayDate(t, 'Cy Contract')), b = tryIt(() => pgC.W._gcCommissionPayDate(t, 'Cy Contract'));
  ok(a.payDate === want && b.payDate === want, 'D1 a 1099 contractor turned in ' + t + ' → that week\'s Friday ' + want + ' (also with weeks after = 1 saved)', [a.payDate, b.payDate]);
});
const sub0 = tryIt(() => pg.W._gcCommissionPayDate('2027-01-12'));
ok(sub0.payDate === '2027-01-15', 'D2 a sub bill (no person) in by Wed 2027-01-13, nothing saved → that Friday 2027-01-15 (unchanged)', sub0);
const sub1 = tryIt(() => pgC.W._gcCommissionPayDate('2027-01-12'));
ok(sub1.payDate === '2027-01-22', 'D3 a sub bill with weeks after = 1 saved → still follows the saved setting, 2027-01-22 (unchanged)', sub1);
const subThu = tryIt(() => pg.W._gcCommissionPayDate('2027-01-07'));
ok(subThu.payDate === '2027-01-15', 'D4 a sub bill in Thursday 2027-01-07 → the next Wednesday, paid Friday 2027-01-15 (unchanged)', subThu);

out('E. the words and the staff screens');
const rs = CASES.map(c => String(tryIt(() => pgC.W._gcCommissionPayDate(c[0], 'Pat Demo').rule, '')));
ok(rs.every(r => r && !/following Friday/i.test(r)), 'E1 no staff explanation says "following Friday"', rs.filter(r => /following Friday/i.test(r)));
ok(rs.every((r, i) => r.includes(new Date(CASES[i][1] + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })) && /next payday/i.test(r)), 'E2 each staff explanation names the payday and says it is the next payday', rs.slice(0, 2));
const r1 = String(tryIt(() => pg.W._gcCommissionPayDate('2027-01-12', 'Pat Demo').rule, ''));
ok(/Turned in Tue Jan 12, 2027, so it is paid Fri Jan 15, 2027, the next payday/.test(r1), 'E3 the words: "Turned in Tue Jan 12, 2027, so it is paid Fri Jan 15, 2027, the next payday"', r1);
const r2 = String(tryIt(() => pg.W._gcCommissionPayDate('2027-01-14', 'Pat Demo').rule, ''));
ok(/Turned in Thu Jan 14, 2027, so it is paid Mon Feb 1/.test(r2), 'E4 Thursday after the approval: the next one, Mon Feb 1', r2);
const rsub = String(tryIt(() => pg.W._gcCommissionPayDate('2027-01-05').rule, ''));
ok(rsub && !/following Friday/i.test(rsub) && /2027-01-08/.test(rsub), 'E5 the weekly (sub / 1099) words do not say "following Friday" either', rsub);
const sf = pgC.W._gcStaffCommissionPayDate;
ok(typeof sf === 'function', 'E6 a staff commission date with no person is available (window._gcStaffCommissionPayDate)');
const smp = tryIt(() => sf('2027-01-12')), smp2 = tryIt(() => sf('2027-01-14'));
ok(smp.payDate === '2027-01-15' && smp2.payDate === '2027-02-01', 'E7 with weeks after = 1 saved, the staff date with no person is the payday (Tue 2027-01-12 → 2027-01-15, Thu 2027-01-14 → 2027-02-01)', [smp.payDate, smp2.payDate]);
ok(tryIt(() => sf('2027-01-05', 'Cy Contract').payDate, '') === '2027-01-08' && tryIt(() => sf('2027-01-12', 'Cy Contract').payDate, '') === '2027-01-15', 'E8 …and with a 1099 person, that week\'s Friday');
const pgJ = page({ users: USERS, ls: { gc_checkrun_settings: JSON.stringify({ weeksAfter: 1 }) } });
const job = tryIt(() => pgJ.W._gcCommissionForJob({ id: 'J1', name: 'Demo job', pm: 'Pat Demo', contractAmount: 10000 }, { turnedIn: '2027-01-05', pm: 'Pat Demo', revenue: 10000 }));
ok(job && job.payDate === '2027-01-15', 'E9 a job\'s commission (turned in Tue 2027-01-05, weeks after = 1 saved) worked out on the Pay structures side is dated the payday 2027-01-15', job && (job.payDate || job.error));
ok(/_gcStaffCommissionPayDate\(today\(\)\)/.test(PAYRULES), 'E10 the Pay structures "turned in today" sample uses the staff date');

out('F. callers');
const defs = [...html.matchAll(/window\._gcCommissionPayDate\s*=\s*(async\s+)?function\s*\(([^)]*)\)/g)].map(m => ({ at: m.index, args: m[2].replace(/\s/g, '') }));
const last = defs[defs.length - 1] || {};
ok(defs.length >= 1 && last.args === 'turnedIn,who', 'F1 the copy defined last (the one that wins at load) takes (turned-in date, person)', defs);
const old = defs.find(d => d.args === 'pmName,periodEnd');
ok(!old || old.at < last.at, 'F2 the old (name, period end) copy comes earlier in the page, so it is replaced at load', defs);
/* every call: the name (or the local _cpd alias), then its arguments read with brackets balanced */
const calls = [];
for (const m of html.matchAll(/(?:_gc(?:Staff)?CommissionPayDate\)?|\b_cpd)\s*\(/g)) {
  let i = m.index + m[0].length, depth = 1, j = i;
  while (j < html.length && depth) { const ch = html[j]; if (ch === '(') depth++; else if (ch === ')') depth--; j++; }
  const args = html.slice(i, j - 1).replace(/\s/g, '');
  if (/^(turnedIn,who|pmName,periodEnd|turnedIn|turnedIn,true)$/.test(args) || /^function/.test(args)) continue;
  calls.push(args);
}
const bad = calls.filter(a => { const first = a.split(',')[0]; return /^(pm|pmName|who|name|proj\.pm|_bring\.bringer|myName\(\))/.test(first); });
ok(calls.length >= 6 && bad.length === 0, 'F3 no caller hands the person first (' + calls.length + ' calls checked)', bad.length ? bad : calls);
const staffCalls = ['window._gcCommissionPayDate(opts.turnedIn||today(), pm)', 'window._gcCommissionPayDate(closedOn, proj.pm||\'\')', '_gcCommissionPayDate(opts.turnedIn||today(), _bring.bringer)'];
ok(staffCalls.every(c => !html.includes(c)), 'F4 the staff commission callers (job queue, check draft, handoff) use the staff date', staffCalls.filter(c => html.includes(c)));
ok(/window\._gcPayDateFor = function\(recvDate, o\)\{[^\n]*\/subpay-core\.js/.test(html), 'F5 the sub invoice pay date has its own rule (/subpay-core.js), never the staff one');

out('G. the patch');
ok(pg.dialogs.length === 0 && pgC.dialogs.length === 0, 'G1 no alert / confirm / prompt');
const blk = fs.existsSync(BUILD + '/tools/nopayfriday_block.js') ? fs.readFileSync(BUILD + '/tools/nopayfriday_block.js', 'utf8') : '';
ok(!!blk && html.includes('<script id="gc-patch-nopayfriday">\n' + blk.replace(/\n+$/, '') + '\n</script>'), 'G2 the page carries tools/nopayfriday_block.js word for word');
ok(/COMMPAYDAY/.test(PAYRULES) && !/\b(claude|gpt|opus|sonnet|haiku|gemini)\b/i.test(PAYRULES + blk), 'G3 the change is marked COMMPAYDAY; no model names');
const pf = BUILD + '/tools/patch_COMMPAYDAY.py';
if (fs.existsSync(pf)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'commpay-'));
  try {
    fs.mkdirSync(path.join(tmp, 'tools'));
    ['patch_COMMPAYDAY.py', 'nopayfriday_block.js'].forEach(f => fs.copyFileSync(BUILD + '/tools/' + f, path.join(tmp, 'tools', f)));
    fs.copyFileSync(BUILD + '/index.html', path.join(tmp, 'index.html'));
    const o = execFileSync('python3', [path.join(tmp, 'tools/patch_COMMPAYDAY.py'), path.join(tmp, 'index.html')]).toString().trim();
    ok(o === 'already patched' && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === html, 'G4 a rerun says "already patched" and changes nothing', o);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
} else ok(false, 'G4 tools/patch_COMMPAYDAY.py exists');

out('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
