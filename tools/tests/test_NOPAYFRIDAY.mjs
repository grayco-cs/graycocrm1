// test_NOPAYFRIDAY.mjs [build-dir] — patch NOPAYFRIDAY (owner 12/18: "Remove that pay on Fridays").
// W-2 pay goes out every 2 weeks (ADP), so the per-person "Always pay this Friday" choice is gone. Made-up people and amounts only;
// nothing leaves this computer.
//   A. the Pay structures screen has no "Always pay this Friday" choice
//   B. a PM who had it ON is paid on the biweekly payday (not an off-week Friday): the page's commission date, the server draft,
//      the PM pay check and the cash forecast
//   C. the admins' one-time notice (by role) until "Got it"
//   D. subs: the weekly Friday rule and their own "always this Friday" are unchanged; 1099 weekly unchanged
//   E. no alert / confirm / prompt; no navy, no model names in the new part; copies in sync; the patch is idempotent
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import os from 'os';
import { execFileSync } from 'child_process';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..'));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test' });
let pass = 0, fail = 0;
const out = (...a) => process.stdout.write(a.join(' ') + '\n');
const ok = (c, m, info) => { if (c) { pass++; out('  ✓ ' + m); } else { fail++; out('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 300) : '')); } };
const tryIt = (f, d) => { try { return f(); } catch (e) { return d === undefined ? { error: String(e && e.message || e) } : d; } };

const html = fs.readFileSync(BUILD + '/index.html', 'utf8');
const PR = require(BUILD + '/netlify/functions/_lib/payreview.js');
const SC = PR.sched({ payPaidThrough: '2026-12-26' });   /* patch PAYREL (owner 12/28): the paydays are the 1st and the 15th; "biweekly payday" below = that calendar */
const ID = d => d;
const payday = d => PR.periodFor(SC, d, ID).payday;
const add = (d, n) => PR.addDays(d, n);
const dow = d => new Date(d + 'T12:00:00Z').getUTCDay();

/* a Thursday whose next day (Friday) is an off-week Friday (not a payday) */
let THU = '2027-01-07'; while (!(dow(THU) === 4 && payday(add(THU, 1)) !== add(THU, 1))) THU = add(THU, 1);
const OFF_FRI = add(THU, 1), PAYDAY = payday(add(THU, 8));
/* a Monday whose Friday is an off-week Friday (the sub weekly check) */
let MON = '2027-01-04'; while (!(dow(MON) === 1 && payday(add(MON, 4)) !== add(MON, 4))) MON = add(MON, 1);

/* the page's script blocks */
function block(marker){
  const i = html.indexOf(marker); if (i < 0) return '';
  const a = html.lastIndexOf('<script', i), b = html.indexOf('</script>', i);
  return html.slice(html.indexOf('>', a) + 1, b);
}
const PAYRULES = block("if(window.__GC_PAYRULES__) return;");
const NPF = block('__GC_NOPAYFRIDAY__ — patch NOPAYFRIDAY');

function page(opts){
  const store = Object.assign({}, opts.ls || {});
  const dialogs = [];
  let shown = '';
  const stubEl = () => ({ textContent: '', value: '', checked: false, onclick: null, onchange: null, style: {}, getAttribute: () => '', remove(){} });
  const doc = {
    hidden: true,
    createElement: () => { const el = { style: {}, id: '', remove(){}, appendChild(){}, setAttribute(){}, querySelector: () => stubEl(), querySelectorAll: () => [] };
      Object.defineProperty(el, 'innerHTML', { get: () => shown, set: v => { shown = String(v); } }); return el; },
    head: { appendChild(){} }, body: { appendChild(){}, classList: { add(){} } }, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null
  };
  const W = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: doc, console: { log(){}, warn(){} }, setTimeout: () => 0, setInterval: () => 0, clearInterval(){}, fetch: () => Promise.reject(new Error('no network')),
    alert: m => dialogs.push(['alert', m]), confirm: m => { dialogs.push(['confirm', m]); return false; }, prompt: m => { dialogs.push(['prompt', m]); return null; },
    Intl, Date, JSON, Math, Promise, Object, Array, String, Number, RegExp, isNaN, isFinite, parseFloat, parseInt };
  W.window = W;
  W._crm = { users: opts.users || [], projects: [] };
  W.__GC_PAY = { canSee: () => true, isAdmin: () => !!opts.admin, profiles: async () => [], saveProfiles: async () => true, settings: async () => ({}) };
  const ctx = vm.createContext(W);
  const run = (src, name) => { try { vm.runInContext(src, ctx, { filename: name }); return true; } catch (e) { out('    (' + name + ' did not run: ' + String(e && e.message || e).slice(0, 160) + ')'); return false; } };
  run(fs.readFileSync(BUILD + '/paydays-core.js', 'utf8'), 'paydays-core.js'); run(fs.readFileSync(BUILD + '/payreview-core.js', 'utf8'), 'payreview-core.js');
  if (PAYRULES) run(PAYRULES, 'payrules');
  if (NPF) run(NPF, 'nopayfriday');
  run(fs.readFileSync(BUILD + '/payreview-ui.js', 'utf8'), 'payreview-ui.js'); run(fs.readFileSync(BUILD + '/tools/oweonce_block.js', 'utf8'), 'oweonce');   /* patch PAYREL: the commission date is the payday of the 1st / 15th rule */
  return { W, store, dialogs, shown: () => shown };
}
const USERS = [{ id: 'U1', name: 'Pat Demo', role: 'Project Manager' }, { id: 'U2', name: 'Quin Demo', role: 'Project Manager' }, { id: 'U3', name: 'Ola Office', role: 'Office Manager' },
  { id: 'U4', name: 'Cy Contract', role: 'Project Manager', payType: 'contractor_1099' }];
const FLAGS = JSON.stringify({ 'pat demo': true, 'quin demo': true, 'acme demo subs': true });

out('A. the Pay structures screen');
ok(!!PAYRULES, 'A0 the commission-timing / Pay structures part is in the page');
const pgA = page({ admin: true, users: USERS, ls: { gc_always_this_friday: FLAGS } });
await tryIt(() => pgA.W._gcOpenPayRules(), Promise.resolve());
const scr = pgA.shown();
ok(/How often each person is paid/.test(scr) && /Pat Demo/.test(scr), 'A1 the screen opens and lists the people (made-up)', scr.length);
ok(scr && !/Always pay this Friday/i.test(scr) && !/_prFri/.test(scr), 'A2 no "Always pay this Friday" checkbox on the screen');
ok(!/class="_prFri"|Always pay this Friday<\/label>/.test(html) && !/is always paid this Friday\./.test(html), 'A3 the checkbox and its words are gone from index.html');

out('B. a PM who had it ON is paid on the biweekly payday');
const W = pgA.W;
const flagged = tryIt(() => W._gcCommissionPayDate(THU, 'Pat Demo'));
const plain = tryIt(() => W._gcCommissionPayDate(THU, 'Ola Office'));
ok(flagged.payDate === PAYDAY && flagged.payDate !== OFF_FRI, 'B1 page: turned in Thursday ' + THU + ', the PM had it ON → paid on the payday ' + PAYDAY + ', not the off-week Friday ' + OFF_FRI, flagged);
ok(plain.payDate === PAYDAY && flagged.payDate === plain.payDate, 'B2 page: the same date as someone who never had it on', [flagged.payDate, plain.payDate]);
ok(!/always paid this Friday/i.test(String(flagged.rule || '')), 'B3 page: the explanation does not say "always paid this Friday"', flagged.rule);
const onMon = tryIt(() => W._gcCommissionPayDate(MON, 'Pat Demo'));
ok(onMon.payDate === payday(add(MON, 4)) && onMon.payDate !== add(MON, 4), 'B4 page: a PM\'s commission is never dated on an off-week Friday (turned in Monday ' + MON + ' → ' + payday(add(MON, 4)) + ')', onMon);
ok(tryIt(() => W._gcAlwaysThisFriday('Pat Demo'), null) !== null && JSON.parse(pgA.store.gc_always_this_friday)['pat demo'] === true, 'B5 the stored setting is kept (archive, never purge) — it is only not read for staff');

const SRV = require(BUILD + '/netlify/functions/_lib/payreview-srv.js');
const p0 = PR.periodFor(SC, THU);
const PMP = { name: 'Pat Demo', userId: 'U1', payType: 'salary_commission', annualSalary: 52000, period: 'biweekly', alwaysThisFriday: true };
const dr = tryIt(() => SRV.buildDraft({ settings: { payPaidThrough: '2026-12-26' }, profiles: [Object.assign({}, PMP)], runs: [], users: [USERS[0]], lists: [], data: { projects: [], gc_always_this_friday: { 'pat demo': true } }, pays: [], plans: {}, tba: {}, paidLog: {} }, p0, THU + 'T12:00:00Z'));
const drLine = (dr.lines || []).find(l => /Pat Demo/.test(l.name));
ok(dr.payDate === p0.payday && dr.frequency === 'semimonthly' && !!drLine, 'B6 server draft: the PM is on the biweekly draft, pay date ' + p0.payday + ' (the period\'s payday)', { payDate: dr.payDate, err: dr.error });

const tail = fs.readFileSync(BUILD + '/tools/pmpaycheck_tail.js', 'utf8').replace(/^<script>/, '').replace(/<\/script>\s*$/, '');
const wPM = {}; tryIt(() => new Function('window', tail)(wPM), null);
const PMC = wPM._gcPmPayCheck;
const prevPay = add(PAYDAY, -14);
const pcIn = (extra) => Object.assign({ users: [{ id: 'U1', name: 'Pat Demo', role: 'Project Manager', payType: 'salary_commission', payMatrix: { demo: true } }],
  profiles: [{ name: 'Pat Demo', userId: 'U1', payType: 'salary_commission', annualSalary: 52000 }],
  runs: [{ id: 'R1', payDate: prevPay, from: add(prevPay, -15), to: add(prevPay, -2), status: 'paid', lines: [{ empId: 'U1', name: 'Pat Demo', gross: 2000, commission: 0, grossParts: [] }] }],
  ledger: { P9: { pm: 'Pat Demo', amount: 1234.5, payDate: OFF_FRI } }, projects: [{ id: 'P9', name: 'Demo job' }], checks: [], checkQueue: [], today: add(OFF_FRI, 2),
  payday: (d, prof) => payday(String(d).slice(0, 10)) }, extra || {});
const pc = tryIt(() => PMC.compute(pcIn()), { flags: [{ kind: 'error' }] });
const lateF = (pc.flags || []).filter(f => /\|open$/.test(String(f.id)));
ok(PMC && pc.flags && lateF.length === 0, 'B7 PM pay check: a commission stored for the off-week Friday ' + OFF_FRI + ' (old setting) is due on the payday ' + PAYDAY + ' — not "owed but not paid" two days later', lateF.map(f => f.reason));
const pc2 = tryIt(() => PMC.compute(pcIn({ today: add(PAYDAY, 2) })), { flags: [] });
ok((pc2.flags || []).some(f => /\|open$/.test(String(f.id)) && f.payDate === PAYDAY), 'B8 PM pay check: once the payday ' + PAYDAY + ' passes with no run, it is flagged as owed (dated the payday)', (pc2.flags || []).map(f => [f.id, f.payDate]));
const pmLine = (tail.match(/^.*NOPAYFRIDAY.*$/m) || [''])[0];
ok(!!pmLine && html.includes(pmLine), 'B9 the PM pay check change is the same in the page and tools/pmpaycheck_tail.js');
ok(/payday:\s*function\(d, prof\)/.test(tail) && /payday:\s*function\(d, prof\)/.test(html), 'B10 the page hands the PM pay check the biweekly pay calendar');

const CF = require(BUILD + '/cashflow-core.js'); const PDS = (a, b) => { const o = []; for (let d = a; d <= b; d = add(d, 1)) if (payday(d) === d) o.push({ payday: d, weeks: 2 }); return o; };
const T0 = add(THU, -3);
const col = tryIt(() => CF.collect({ today: T0, payrollProfiles: [Object.assign({ id: 'pm1' }, PMP)] }, { payAnchor: () => payday(T0), paydays: PDS }));
const est = (col.items || []).filter(i => i.cat === 'payroll' && String(i.key).indexOf('payest:pm1:') === 0).map(i => i.date);
ok(est.length > 1 && est.every(d => payday(d) === d) && est.indexOf(OFF_FRI) < 0, 'B11 cash forecast: the PM\'s pay is on the real paydays only (never ' + OFF_FRI + ')', est.slice(0, 3));

out('C. the admins\' one-time notice');
const nf = W._gcNoPayFri || {};
const nh = String(tryIt(() => nf.noticeHtml(), ''));
ok(nh.includes('\u2018Pay this Friday\u2019 was removed \u2014 2 PMs are now paid on the regular payday.') && /Got it/.test(nh), 'C1 an admin sees "\'Pay this Friday\' was removed — 2 PMs are now paid on the regular payday." (a sub on the same list is not counted)', nh.slice(0, 220));
ok(/data-nopayfri/.test(scr), 'C2 it shows on the Pay structures screen');
ok(html.includes("window._gcNoPayFri.noticeHtml()") && (html.match(/window\._gcNoPayFri\.noticeHtml\(\)/g) || []).length >= 2, 'C3 it also shows on the payroll Employees list');
const again = String(tryIt(() => nf.noticeHtml(), ''));
ok(again === nh, 'C4 it stays until someone taps "Got it"');
tryIt(() => nf.done(null), null);
ok(tryIt(() => nf.noticeHtml(), 'x') === '', 'C5 after "Got it" it is not shown again');
const pgN = page({ admin: false, users: USERS, ls: { gc_always_this_friday: FLAGS } });
ok(!!pgN.W._gcNoPayFri && tryIt(() => pgN.W._gcNoPayFri.noticeHtml(), 'x') === '', 'C6 not an admin (by role) → no notice');
const pgE = page({ admin: true, users: USERS, ls: { gc_always_this_friday: JSON.stringify({ 'acme demo subs': true }) } });
ok(!!pgE.W._gcNoPayFri && tryIt(() => pgE.W._gcNoPayFri.noticeHtml(), 'x') === '', 'C7 nobody on staff had it on → no notice');

out('D. subs and 1099s unchanged');
const sub = tryIt(() => W._gcCommissionPayDate(MON));
ok(sub.payDate === add(MON, 4), 'D1 a sub bill (no person) in by Wednesday is paid that Friday ' + add(MON, 4) + ', weekly as before', sub);
const subThu = tryIt(() => W._gcCommissionPayDate(THU));
ok(subThu.payDate === add(THU, 8), 'D2 a sub bill in Thursday waits for the next Wednesday and is paid the Friday after', subThu);
ok(tryIt(() => W._gcAlwaysThisFriday('Acme Demo Subs'), false) === true, 'D3 a sub marked "always this Friday" still is');
ok((html.match(/window\._gcAlwaysThisFriday && window\._gcAlwaysThisFriday\(inv\.sub\)/g) || []).length === 1 && html.includes('W._gcAlwaysThisFriday(iv.sub)') && (html.match(/window\._gcAlwaysThisFriday && window\._gcAlwaysThisFriday\(iv\.sub\)/g) || []).length === 1, 'D4 the sub pay rules still read it (one of them is in the sub rule of PAYFULL now)');
const c1099 = tryIt(() => W._gcCommissionPayDate(MON, 'Cy Contract'));
ok(c1099.payDate === add(MON, 4), 'D5 a 1099 contractor keeps the weekly Friday', c1099);

out('E. the page part');
const blk = fs.existsSync(BUILD + '/tools/nopayfriday_block.js') ? fs.readFileSync(BUILD + '/tools/nopayfriday_block.js', 'utf8') : '';
ok(!!blk && html.includes('<script id="gc-patch-nopayfriday">\n' + blk.replace(/\n+$/, '') + '\n</script>'), 'E1 the page carries tools/nopayfriday_block.js word for word');
ok(pgA.dialogs.length === 0 && pgN.dialogs.length === 0 && !/\b(alert|confirm|prompt)\s*\(/.test(blk), 'E2 no alert / confirm / prompt', pgA.dialogs);
ok(!/navy|#1e3a8a|#172554|#1e40af/i.test(blk) && !/\b(claude|gpt|opus|sonnet|haiku|gemini)\b/i.test(blk) && !/quickbooks|\bqbo?\b/i.test(blk) && !/\bsteven\b/i.test(blk), 'E3 no navy, no model names, no QuickBooks words, no names in the new part');
const pf = BUILD + '/tools/patch_NOPAYFRIDAY.py';
if (fs.existsSync(pf)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nopayfri-'));
  try {
    fs.mkdirSync(path.join(tmp, 'tools'));
    ['patch_NOPAYFRIDAY.py', 'nopayfriday_block.js', 'pmpaycheck_tail.js'].forEach(f => fs.copyFileSync(BUILD + '/tools/' + f, path.join(tmp, 'tools', f)));
    fs.copyFileSync(BUILD + '/index.html', path.join(tmp, 'index.html'));
    const o = execFileSync('python3', [path.join(tmp, 'tools/patch_NOPAYFRIDAY.py'), path.join(tmp, 'index.html')]).toString().trim();
    ok(o === 'already patched' && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === html && fs.readFileSync(path.join(tmp, 'tools/pmpaycheck_tail.js'), 'utf8') === fs.readFileSync(BUILD + '/tools/pmpaycheck_tail.js', 'utf8'), 'E4 a rerun says "already patched" and changes nothing', o);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
} else ok(false, 'E4 tools/patch_NOPAYFRIDAY.py exists');

out('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
